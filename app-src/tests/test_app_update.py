from __future__ import annotations

import hashlib
import io
import json
import os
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
            "tag_name": "v1.4.3",
            "draft": False,
            "prerelease": False,
            "published_at": "2026-12-13T10:00:00Z",
            "html_url": "https://github.com/abdkh99/YT-Downloader-Pro/releases/tag/v1.4.3",
            "body": "Release notes",
            "assets": [{
                "name": app_update.ASSET_NAME,
                "browser_download_url": "https://github.com/example/package.zip",
                "size": 150_000,
                "digest": "sha256:" + "a" * 64,
            }],
        }
        with patch.object(app_update, "_request", return_value=json.dumps(fake).encode()):
            result = app_update.check_latest_app_release()
        self.assertEqual(result["version"], "1.4.3")
        self.assertEqual(result["sha256"], "a" * 64)
        self.assertTrue(result["update_available"])
        self.assertGreater(result["size"], 0)

    def test_reads_checksum_asset_if_release_digest_missing(self):
        fake = {
            "tag_name": "v1.4.2", "draft": False, "prerelease": False,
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
        fake = {"tag_name": "v1.4.2", "draft": False, "prerelease": True, "assets": []}
        with patch.object(app_update, "_request", return_value=json.dumps(fake).encode()):
            with self.assertRaises(RuntimeError):
                app_update.check_latest_app_release()

    def test_rejects_missing_package_asset(self):
        fake = {"tag_name": "v1.4.2", "draft": False, "prerelease": False, "assets": []}
        with patch.object(app_update, "_request", return_value=json.dumps(fake).encode()):
            with self.assertRaises(RuntimeError):
                app_update.check_latest_app_release()


class MemoryResponse:
    def __init__(self, content: bytes):
        self._stream = io.BytesIO(content)
        self.headers = {"Content-Length": str(len(content))}

    def __enter__(self):
        return self

    def __exit__(self, *_args):
        self._stream.close()

    def read(self, size: int = -1) -> bytes:
        return self._stream.read(size)


class AppUpdateNetworkTests(unittest.TestCase):
    def test_release_request_retries_a_transient_timeout(self):
        with patch.object(
            app_update.urllib.request,
            "urlopen",
            side_effect=[TimeoutError("read timed out"), MemoryResponse(b'{"ok": true}')],
        ) as request, patch.object(app_update.time, "sleep"):
            self.assertEqual(app_update._request("https://example.invalid/release", retries=2), b'{"ok": true}')
        self.assertEqual(request.call_count, 2)

    def test_download_retries_timeout_reports_progress_and_verifies_zip(self):
        package = io.BytesIO()
        with zipfile.ZipFile(package, "w", compression=zipfile.ZIP_STORED) as archive:
            archive.writestr("YTDownloaderPro.exe", os.urandom(110_000))
        content = package.getvalue()
        release = {
            "version": "1.4.3",
            "url": "https://example.invalid/YTDownloaderPro_Portable.zip",
            "sha256": hashlib.sha256(content).hexdigest(),
            "size": len(content),
        }
        progress = []

        with tempfile.TemporaryDirectory() as directory, patch.dict(
            app_update.os.environ, {"LOCALAPPDATA": directory}
        ), patch.object(
            app_update.urllib.request,
            "urlopen",
            side_effect=[TimeoutError("read timed out"), MemoryResponse(content)],
        ) as request, patch.object(app_update.time, "sleep"):
            result = app_update.download_verified_app_update(
                release, lambda downloaded, total: progress.append((downloaded, total))
            )
            self.assertTrue(result.is_file())
            self.assertTrue(zipfile.is_zipfile(result))
            self.assertEqual(result.stat().st_size, len(content))
            self.assertEqual(request.call_count, 2)
            self.assertEqual(request.call_args.kwargs["timeout"], 240)
            self.assertTrue(any(downloaded == len(content) for downloaded, _ in progress))

    def test_download_failure_cleans_partial_package(self):
        release = {
            "version": "1.4.3",
            "url": "https://example.invalid/YTDownloaderPro_Portable.zip",
            "sha256": "a" * 64,
            "size": 200_000,
        }
        with tempfile.TemporaryDirectory() as directory, patch.dict(
            app_update.os.environ, {"LOCALAPPDATA": directory}
        ), patch.object(
            app_update.urllib.request, "urlopen", side_effect=TimeoutError("read timed out")
        ) as request, patch.object(app_update.time, "sleep"):
            with self.assertRaisesRegex(RuntimeError, "after 3 attempts"):
                app_update.download_verified_app_update(release)
            self.assertEqual(request.call_count, 3)
            cache = Path(directory) / "YTDownloaderPro" / "updates"
            self.assertFalse(any(cache.glob("*.part")))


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


class AppUpdateInstallerLaunchTests(unittest.TestCase):
    def test_powershell_helper_uses_working_directory_outside_install_dir(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            local_app_data = root / "LocalAppData"
            install_dir = root / "YTDownloaderPro"
            local_app_data.mkdir()
            install_dir.mkdir()
            archive = root / "update.zip"
            archive.write_bytes(b"placeholder")

            with patch.dict(app_update.os.environ, {"LOCALAPPDATA": str(local_app_data)}):
                with patch.object(app_update, "_is_windows", return_value=True):
                    with patch.object(app_update.subprocess, "Popen") as popen:
                        app_update.launch_update_installer(archive, install_dir, 1234)

            kwargs = popen.call_args.kwargs
            self.assertEqual(kwargs["cwd"], str(local_app_data / "YTDownloaderPro" / "updates"))
            self.assertNotEqual(Path(kwargs["cwd"]).resolve(), install_dir.resolve())
            self.assertIs(kwargs["stdin"], app_update.subprocess.DEVNULL)
            self.assertIs(kwargs["stdout"], app_update.subprocess.DEVNULL)
            self.assertIs(kwargs["stderr"], app_update.subprocess.DEVNULL)

    def test_powershell_installer_reports_failure_and_attempts_rollback(self):
        self.assertIn("YT Downloader Pro - Update failed", app_update.POWERSHELL_INSTALLER)
        self.assertIn("Previous application restored after update failure.", app_update.POWERSHELL_INSTALLER)
        self.assertIn("Update log:", app_update.POWERSHELL_INSTALLER)


if __name__ == "__main__":
    unittest.main()
