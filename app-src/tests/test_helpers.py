import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from core import human_bytes, is_youtube_video_url


class URLValidationTests(unittest.TestCase):
    def test_watch_url(self):
        self.assertTrue(is_youtube_video_url("https://www.youtube.com/watch?v=dQw4w9WgXcQ"))

    def test_short_url(self):
        self.assertTrue(is_youtube_video_url("https://youtu.be/dQw4w9WgXcQ"))

    def test_shorts_url(self):
        self.assertTrue(is_youtube_video_url("https://youtube.com/shorts/dQw4w9WgXcQ"))

    def test_watch_url_with_playlist_still_single_video(self):
        self.assertTrue(is_youtube_video_url("https://youtube.com/watch?v=dQw4w9WgXcQ&list=PL123"))

    def test_playlist_only_rejected(self):
        self.assertFalse(is_youtube_video_url("https://youtube.com/playlist?list=PL123"))

    def test_non_youtube_rejected(self):
        self.assertFalse(is_youtube_video_url("https://vimeo.com/123456"))

    def test_invalid_id_rejected(self):
        self.assertFalse(is_youtube_video_url("https://youtube.com/watch?v=not-a-valid-id"))


class FormattingTests(unittest.TestCase):
    def test_byte_formatting(self):
        self.assertEqual(human_bytes(0), "0 B")
        self.assertEqual(human_bytes(1024), "1.0 KB")
        self.assertEqual(human_bytes(None), "—")


if __name__ == "__main__":
    unittest.main()
