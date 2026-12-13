from __future__ import annotations

import json
import tempfile
import unittest
import zipfile
from pathlib import Path
from unittest.mock import patch

import app_update


class AppUpdateVersionTests(unittest.TestCase):
    def test_version_tuple_and_order(self):
        self.assertEqual(app_update.version_tuple("v1.3.0"), (1, 3, 0))
        self.assertTrue(app_update.is_newer("1.3.0", "1.2.9"))
        self.assertFalse(app_update.is_newer("1.3.0", "1.3.0"))

    def test_rejects_prerelease_version(self):
        with self.assertRaises(ValueError):
            app_update.version_tuple("1.4.0-beta.1")


class AppUpdateMetadataTests(unittest.TestCase):
    def test_reads_latest_release_asset_digest(self):
        fake = {
            "tag_name": "v1.4.1",
            "draft": False,
            "prerelease": False,
            "published_at": "2026-12-13T10:00:00Z",
            "html_url": "https://github.com/abdkh99/YT-Downloader-Pro/releases/tag/v1.4.1",
            "body": "Release notes",
            "assets": [{
                "name": app_update.ASSET_NAME,
                "browser_download_url": "https://github.com/example/package.zip",
                "digest": "sha256:" + "a" * 64,
            }],
        }
        with patch.object(app_update, "_request", return_value=json.dumps(fake).encode()):
            result = app_update.check_latest_app_release()
        self.assertEqual(result["version"], "1.4.1")
        self.assertEqual(result["sha256"], "a" * 64)
        self.assertTrue(result["update_available"])

    def test_reads_checksum_asset_if_release_digest_missing(self):
        fake = {
            "tag_name": "v1.4.1", "draft": False, "prerelease": False,
            "assets": [
                {"name": app_update.ASSET_NAME, "browser_download_url": "https://example.invalid/package.zip"},
                {"name": app_update.CHECKSUM_NAME, "browser_download_url": "https://example.invalid/package.zip.sha256"},
            ],
        }
        digest = "b" * 64
        with patch.object(app_update, "_request", side_effect=[json.dumps(fake).encode(), f"{digest}  {app_update.ASSET_NAME}".encode()]):
            result = app_update.check_latest_app_release()
        self.assertEqual(result["sha256"], digest)

    def test_rejects_prerelease_release(self):
        fake = {"tag_name": "v1.4.1", "draft": False, "prerelease": True, "assets": []}
        with patch.object(app_update, "_request", return_value=json.dumps(fake).encode()):
            with self.assertRaises(RuntimeError):
                app_update.check_latest_app_release()

    def test_rejects_missing_package_asset(self):
        fake = {"tag_name": "v1.4.1", "draft": False, "prerelease": False, "assets": []}
        with patch.object(app_update, "_request", return_value=json.dumps(fake).encode()):
            with self.assertRaises(RuntimeError):
                app_update.check_latest_app_release()


class AppUpdateArchiveTests(unittest.TestCase):
    def test_accepts_portable_zip_with_root_exe(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "app.zip"
            with zipfile.ZipFile(path, "w") as archive:
                archive.writestr("YTDownloaderPro.exe", "placeholder")
                archive.writestr("README.txt", "readme")
            app_update._validate_archive(path)

    def test_rejects_zip_path_traversal(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "app.zip"
            with zipfile.ZipFile(path, "w") as archive:
                archive.writestr("YTDownloaderPro.exe", "placeholder")
                archive.writestr("../evil.txt", "bad")
            with self.assertRaises(RuntimeError):
                app_update._validate_archive(path)

    def test_rejects_archive_without_application(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "app.zip"
            with zipfile.ZipFile(path, "w") as archive:
                archive.writestr("README.txt", "readme")
            with self.assertRaises(RuntimeError):
                app_update._validate_archive(path)


if __name__ == "__main__":
    unittest.main()
