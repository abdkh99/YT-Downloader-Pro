import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from format_utils import (
    format_compatibility,
    format_label,
    format_size,
    is_audio_only_format,
    is_video_format,
    is_stable_video_format,
    build_video_selector,
)


class FormatClassificationTests(unittest.TestCase):
    def test_progressive_h264_mp4_is_stable(self):
        fmt = {
            "format_id": "18", "ext": "mp4", "height": 360,
            "vcodec": "avc1.42001E", "acodec": "mp4a.40.2", "protocol": "https",
        }
        self.assertTrue(is_video_format(fmt))
        label, explanation = format_compatibility(fmt, "video", "en", False)
        self.assertIn("Stable", label)
        self.assertIn("Single MP4", explanation)

    def test_adaptive_video_requires_ffmpeg(self):
        fmt = {
            "format_id": "137", "ext": "mp4", "height": 1080,
            "vcodec": "avc1.640028", "acodec": "none", "protocol": "https",
        }
        label, _ = format_compatibility(fmt, "video", "en", False)
        self.assertEqual(label, "Needs FFmpeg")
        label, _ = format_compatibility(fmt, "video", "en", True)
        self.assertEqual(label, "Stable with FFmpeg")

    def test_av1_is_not_mislabeled_unstable(self):
        fmt = {
            "format_id": "399", "ext": "mp4", "height": 1080,
            "vcodec": "av01.0.08M.08", "acodec": "none", "protocol": "https",
        }
        label, _ = format_compatibility(fmt, "video", "en", True)
        self.assertIn("lower device compatibility", label)
        # For combined formats, codec compatibility is distinct from network stability.
        fmt["acodec"] = "mp4a.40.2"
        label, _ = format_compatibility(fmt, "video", "en", True)
        self.assertIn("compatibility", label.lower())

    def test_audio_only_detection_and_arabic_label(self):
        fmt = {
            "format_id": "140", "ext": "m4a", "vcodec": "none",
            "acodec": "mp4a.40.2", "abr": 128, "protocol": "https",
        }
        self.assertTrue(is_audio_only_format(fmt))
        label = format_label(fmt, "audio", "ar", True)
        self.assertIn("مستقر / AAC", label)

    def test_unknown_sizes_and_non_numeric_bitrates_do_not_crash(self):
        fmt = {
            "format_id": "audio-x", "ext": "webm", "vcodec": "none",
            "acodec": "opus", "abr": "unknown", "filesize": "unknown",
        }
        self.assertEqual(format_size(fmt), "size unknown")
        self.assertIn("bitrate ?", format_label(fmt, "audio", "en", True))

    def test_hls_is_flagged_as_more_fragile(self):
        fmt = {
            "format_id": "hls-720", "ext": "mp4", "height": 720,
            "vcodec": "avc1", "acodec": "none", "protocol": "m3u8_native",
        }
        label, _ = format_compatibility(fmt, "video", "en", True)
        self.assertIn("HLS", label)



    def test_h264_mp4_direct_stream_is_compatible(self):
        fmt = {
            "format_id": "137", "ext": "mp4", "height": 1080,
            "vcodec": "avc1.640028", "acodec": "none", "protocol": "https",
        }
        self.assertTrue(is_stable_video_format(fmt))

    def test_hls_is_not_in_compatible_mode(self):
        fmt = {
            "format_id": "hls-720", "ext": "mp4", "height": 720,
            "vcodec": "avc1", "acodec": "none", "protocol": "m3u8_native",
        }
        self.assertFalse(is_stable_video_format(fmt))

    def test_all_formats_selector_caps_resolution(self):
        selector = build_video_selector(1080, "all", True)
        self.assertIn("[height<=1080]", selector)
        self.assertIn("bv", selector)
        self.assertIn("+ba", selector)

    def test_compatible_selector_prefers_mp4_h264_and_skips_hls_dash(self):
        selector = build_video_selector(720, "stable", True)
        self.assertIn("[height<=720]", selector)
        self.assertIn("[ext=mp4]", selector)
        self.assertIn("[vcodec^=avc1]", selector)
        self.assertIn("protocol!*=m3u8", selector)
        self.assertIn("protocol!*=dash", selector)

    def test_no_ffmpeg_uses_progressive_stream_only(self):
        self.assertEqual(build_video_selector(1080, "all", False), "b[height<=1080]")


if __name__ == "__main__":
    unittest.main()
