import json
import sys
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import updater


class UpdaterVersionTests(unittest.TestCase):
    def test_version_order(self):
        self.assertTrue(updater.is_newer("2026.12.12", "2026.12.06"))
        self.assertFalse(updater.is_newer("2026.12.06", "2026.12.12"))
        self.assertFalse(updater.is_newer("2026.12.12", "2026.12.12"))

    @patch.object(updater, "_request")
    def test_release_metadata_uses_official_stable_asset_digest(self, request_mock):
        payload = {
            "tag_name": "2026.12.12",
            "draft": False,
            "prerelease": False,
            "html_url": "https://github.com/yt-dlp/yt-dlp/releases/tag/2026.12.12",
            "published_at": "2026-12-13T00:16:35Z",
            "assets": [{
                "name": "yt-dlp.exe",
                "browser_download_url": "https://github.com/yt-dlp/yt-dlp/releases/download/2026.12.12/yt-dlp.exe",
                "digest": "sha256:" + "a" * 64,
            }],
        }
        request_mock.return_value = json.dumps(payload).encode("utf-8")
        result = updater.check_latest_stable()
        self.assertEqual(result["version"], "2026.12.12")
        self.assertEqual(result["sha256"], "a" * 64)
        self.assertIn("github.com/yt-dlp/yt-dlp/releases", result["release_url"])

    @patch.object(updater, "_request")
    def test_release_rejects_prerelease(self, request_mock):
        request_mock.return_value = b'{"tag_name":"2026.12.13","prerelease":true,"assets":[]}'
        with self.assertRaises(RuntimeError):
            updater.check_latest_stable()

    @patch.object(updater, "_request")
    def test_release_rejects_draft(self, request_mock):
        request_mock.return_value = b'{"tag_name":"2026.12.13","draft":true,"prerelease":false,"assets":[]}'
        with self.assertRaises(RuntimeError):
            updater.check_latest_stable()


if __name__ == "__main__":
    unittest.main()
