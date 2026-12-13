"""Helpers for rendering and classifying yt-dlp's real per-video format list."""
from __future__ import annotations

from typing import Any


def _codec(value: Any) -> str:
    return str(value or "").lower()


def _number(value: Any) -> float:
    try:
        return float(value)
    except (TypeError, ValueError):
        return 0.0


def format_size(fmt: dict[str, Any]) -> str:
    size = fmt.get("filesize") or fmt.get("filesize_approx")
    if not size:
        return "size unknown"
    value = _number(size)
    if value <= 0:
        return "size unknown"
    for unit in ("B", "KB", "MB", "GB"):
        if value < 1024 or unit == "GB":
            return f"{value:.1f} {unit}"
        value /= 1024
    return f"{value:.1f} GB"


def is_video_format(fmt: dict[str, Any]) -> bool:
    return bool(fmt.get("format_id")) and _codec(fmt.get("vcodec")) not in {"", "none"} and bool(
        fmt.get("height") or fmt.get("resolution")
    )


def is_audio_only_format(fmt: dict[str, Any]) -> bool:
    return bool(fmt.get("format_id")) and _codec(fmt.get("acodec")) not in {"", "none"} and _codec(
        fmt.get("vcodec")
    ) in {"", "none"}



def is_stable_video_format(fmt: dict[str, Any]) -> bool:
    """A broadly compatible, non-fragmented H.264 MP4 video stream."""
    if not is_video_format(fmt):
        return False
    ext = _codec(fmt.get("ext"))
    vcodec = _codec(fmt.get("vcodec"))
    protocol = _codec(fmt.get("protocol"))
    fragmented = any(token in protocol for token in ("m3u8", "dash", "fragment")) or bool(fmt.get("fragments"))
    return ext == "mp4" and (vcodec.startswith("avc1") or "h264" in vcodec) and not fragmented


def build_video_selector(height: int | None, stability: str, ffmpeg_available: bool) -> str:
    """Build a yt-dlp selector with an optional maximum height."""
    cap = f"[height<={int(height)}]" if height else ""
    if stability == "all":
        return f"bv{cap}+ba/b{cap}" if ffmpeg_available else f"b{cap}"

    protocol_filter = "[protocol!*=m3u8][protocol!*=dash]"
    video = f"bv{cap}[ext=mp4][vcodec^=avc1]{protocol_filter}"
    audio = f"ba[ext=m4a]{protocol_filter}"
    progressive = f"b{cap}[ext=mp4][vcodec^=avc1][acodec^=mp4a]{protocol_filter}"
    return f"{video}+{audio}/{progressive}" if ffmpeg_available else progressive


def format_compatibility(fmt: dict[str, Any], media_mode: str, language: str, ffmpeg_available: bool) -> tuple[str, str]:
    """Return (short label, explanation); compatibility is not a guarantee of network stability."""
    protocol = _codec(fmt.get("protocol"))
    ext = _codec(fmt.get("ext"))
    vcodec = _codec(fmt.get("vcodec"))
    acodec = _codec(fmt.get("acodec"))
    fragmented = any(token in protocol for token in ("m3u8", "dash", "fragment")) or bool(fmt.get("fragments"))

    if fragmented:
        return (
            "Fragmented / HLS" if language == "en" else "قد يكون أقل استقراراً / HLS",
            "Less stable under a weak connection: this is a segment-based HLS stream and may need extra retries."
            if language == "en" else "بث HLS مقسّم إلى أجزاء؛ قد يكون أكثر حساسية للاتصال الضعيف ويحتاج إلى إعادة محاولات.",
        )

    if media_mode == "video" and is_video_format(fmt):
        separate = acodec in {"", "none"}
        if separate:
            codec_is_heavy = any(codec in vcodec for codec in ("av01", "vp9", "vp09")) or ext == "webm"
            if codec_is_heavy:
                return (
                    ("FFmpeg merge • lower device compatibility" if ffmpeg_available else "Needs FFmpeg • lower compatibility") if language == "en"
                    else ("دمج FFmpeg • توافق أقل مع بعض الأجهزة" if ffmpeg_available else "يتطلب FFmpeg • توافق أقل"),
                    ("The audio/video streams must be merged with FFmpeg; AV1/VP9/WebM playback support varies by device."
                     if language == "en" else "يجب دمج مساري الصوت والفيديو بواسطة FFmpeg؛ كما يختلف دعم AV1/VP9/WebM حسب الجهاز."),
                )
            return (
                ("Stable with FFmpeg" if ffmpeg_available else "Needs FFmpeg") if language == "en"
                else ("مستقر مع FFmpeg" if ffmpeg_available else "يتطلب FFmpeg"),
                ("Video and audio are separate streams and must be merged with FFmpeg."
                 if language == "en" else "الفيديو والصوت مساران منفصلان ويجب دمجهما بواسطة FFmpeg."),
            )
        if ext == "mp4" and (vcodec.startswith("avc1") or "h264" in vcodec) and (
            acodec.startswith("mp4a") or "aac" in acodec
        ):
            return (
                "Stable / MP4 H.264" if language == "en" else "مستقر / MP4 H.264",
                "Single MP4 stream with H.264 video and AAC audio; broadly compatible."
                if language == "en" else "مسار MP4 واحد بترميز H.264 وصوت AAC؛ توافقه واسع مع الأجهزة.",
            )
        if any(codec in vcodec for codec in ("av01", "vp9", "vp09")) or ext == "webm":
            return (
                "Lower device compatibility" if language == "en" else "توافق أقل مع بعض الأجهزة",
                "The stream may download normally, but AV1/VP9/WebM playback support varies by device."
                if language == "en" else "قد يُنزّل بشكل طبيعي، لكن تشغيل AV1/VP9/WebM يختلف حسب الجهاز والبرنامج.",
            )
        return (
            "Available format" if language == "en" else "صيغة متاحة",
            "Compatibility depends on the codec and player installed on your device."
            if language == "en" else "التوافق يعتمد على الترميز ومشغّل الفيديو الموجود على جهازك.",
        )

    if media_mode == "audio" and is_audio_only_format(fmt):
        if ext in {"m4a", "mp4"} and ("mp4a" in acodec or "aac" in acodec):
            return (
                "Stable / AAC" if language == "en" else "مستقر / AAC",
                "Original AAC audio in M4A/MP4; broadly supported."
                if language == "en" else "صوت AAC الأصلي داخل M4A/MP4 ومتوافق مع معظم المشغلات.",
            )
        if "opus" in acodec or ext == "webm":
            return (
                "High quality / Opus" if language == "en" else "جودة عالية / Opus",
                "Opus is efficient and often high quality; support depends on the player."
                if language == "en" else "ترميز Opus فعّال وغالباً عالي الجودة، لكن دعمه يعتمد على المشغّل.",
            )

    return (
        "Check player support" if language == "en" else "تحقق من دعم المشغّل",
        "The extractor reports this format, but broad playback compatibility is not guaranteed."
        if language == "en" else "المستخرج يعرض هذه الصيغة، لكن لا يوجد ضمان لتوافقها مع كل المشغلات.",
    )


def format_label(fmt: dict[str, Any], mode: str, language: str, ffmpeg_available: bool) -> str:
    fid = str(fmt.get("format_id", "?"))
    ext = str(fmt.get("ext", "?" )).upper()
    if mode == "video":
        height = fmt.get("height")
        resolution = f"{height}p" if height else str(fmt.get("resolution") or "video")
        fps = fmt.get("fps")
        fps_text = f" • {fps:g} fps" if isinstance(fps, (float, int)) else ""
        codec = str(fmt.get("vcodec") or "").split(".")[0]
        codec_text = f" • {codec}" if codec and codec != "none" else ""
        label = f"{resolution} • {ext}{fps_text}{codec_text} • {format_size(fmt)} • ID {fid}"
    else:
        abr = fmt.get("abr") or fmt.get("tbr")
        rate = f"{abr:g} kbps" if isinstance(abr, (float, int)) else "bitrate ?"
        codec = str(fmt.get("acodec") or "").split(".")[0]
        label = f"{ext} • {rate} • {codec} • {format_size(fmt)} • ID {fid}"
    badge, _ = format_compatibility(fmt, mode, language, ffmpeg_available)
    return f"{label}   [{badge}]"
