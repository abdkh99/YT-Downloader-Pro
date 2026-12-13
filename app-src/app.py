from __future__ import annotations

import json
import os
import re
import shutil
import signal
import subprocess
import sys
import threading
from pathlib import Path
from typing import Any

from PySide6.QtCore import Qt, QThread, QTimer, Signal
from PySide6.QtGui import QFont
from PySide6.QtWidgets import (
    QApplication,
    QCheckBox,
    QComboBox,
    QFileDialog,
    QFrame,
    QHBoxLayout,
    QLabel,
    QLineEdit,
    QMainWindow,
    QMessageBox,
    QProgressBar,
    QListWidget,
    QListWidgetItem,
    QPushButton,
    QSizePolicy,
    QVBoxLayout,
    QWidget,
)

from core import human_bytes, is_youtube_video_url
from app_update import (
    check_latest_app_release, download_verified_app_update, launch_update_installer,
)
from version import APP_VERSION
from format_utils import (build_video_selector, format_compatibility, format_label, is_audio_only_format, is_stable_video_format, is_video_format)
from updater import check_latest_stable, install_verified_release, is_newer

APP_NAME = "YT Downloader Pro"
TEXT = {
    "en": {
        "subtitle": "A clean, reliable YouTube downloader for Windows",
        "url_label": "VIDEO URL",
        "url_placeholder": "Paste a YouTube video link here…",
        "metadata_wait": "Paste a video link. We will scan it and list its actual available resolutions (1080p, 720p, etc.).",
        "metadata_scanning": "Reading available formats from YouTube…",
        "metadata_ready": "Available formats loaded",
        "metadata_failed": "Could not read available formats. Check the link and connection.",
        "format_detail": "Choose a format to see its compatibility details.",
        "auto_stable": "AUTO • Stable MP4 (H.264 + AAC) — recommended",
        "auto_best": "AUTO • Best available quality (codec/container may vary)",
        "audio_auto": "AUTO • Best original audio",
        "no_formats": "No matching formats were reported for this video.",
        "updates": "Check yt-dlp updates",
        "checking_updates": "Checking official stable release…",
        "installing_update": "Downloading and verifying official update…",
        "up_to_date": "yt-dlp is already on the latest stable release.",
        "update_available": "A newer stable yt-dlp release is available.",
        "confirm_update": "Install this verified release now?",
        "updated": "yt-dlp was updated successfully.",
        "update_failed": "Update failed. The existing yt-dlp engine was left unchanged.",
        "engine_version": "Engine: yt-dlp {}",
        "release_source": "Official release source: github.com/yt-dlp/yt-dlp",
        "verification_title": "Stable release verification details",
        "stable_channel": "Channel: Official stable release (not prerelease)",
        "published": "Published: {}",
        "sha256": "SHA-256: {}",
        "asset_url": "Windows executable: {}",
        "app_update_note": "This button updates the yt-dlp engine only. Use Update app to update YT Downloader Pro itself.",
        "app_updates": "Update app",
        "checking_app_updates": "Checking the official YT Downloader Pro release…",
        "app_update_progress": "Downloading app update: {}% • {} / {}",
        "quality_help": "Paste a video link first. Resolutions are detected from that video; only available heights are listed.",
        "quality_wait": "Paste a video link to load available resolutions…",
        "audio_quality_wait": "Paste a video link to load audio quality options…",
        "app_up_to_date": "YT Downloader Pro is already up to date.",
        "app_update_available": "A newer stable version of YT Downloader Pro is available.",
        "app_update_confirm": "Download and install this verified app update now? The app will close and restart.",
        "downloading_app_update": "Downloading and verifying the app update…",
        "app_update_ready": "The app update package was downloaded and verified.",
        "app_update_install_prompt": "Version: {}\nSHA-256: {}\n\nThe app will close, update its files, and restart. Your settings, engine overrides, and tools folder will be preserved.\n\nContinue?",
        "app_update_source": "Official app releases: github.com/abdkh99/YT-Downloader-Pro",
        "app_update_version": "Current app: {}\nLatest stable app: {}",
        "app_update_not_frozen": "Self-updating is available in the packaged Windows version, not source mode.",
        "app_update_failed": "App update failed. The currently installed app was not replaced.",
        "open_release": "You can verify the version and release notes here:\n{}",
        "ffmpeg_needed": "This selected format needs FFmpeg to merge separate streams.",
        "no_engine": "yt-dlp engine was not found. Rebuild the portable package or update yt-dlp.",
        "paste": "Paste",
        "clear": "Clear",
        "mode_label": "DOWNLOAD TYPE",
        "video": "Video",
        "audio": "Audio",
        "quality": "VIDEO RESOLUTION",
        "video_quality": "Best Stable (H.264 / MP4)",
        "best_available": "Best Available",
        "2160": "Up to 2160p (4K)",
        "1440": "Up to 1440p",
        "1080": "Up to 1080p",
        "720": "Up to 720p",
        "480": "Up to 480p",
        "360": "Up to 360p",
        "video_stability": "FORMAT PREFERENCE",
        "format_stable": "Compatible (H.264 / MP4)",
        "format_all": "All formats (including HLS / DASH)",
        "resolution_best": "Best available (no limit)",
        "no_stable_formats": "No compatible H.264 / MP4 format is available at this resolution. Switch to All formats or choose another resolution.",
        "stable_needs_ffmpeg": "This resolution is available only as separate video/audio streams. Install FFmpeg to merge them, or choose a lower resolution.",
        "container": "VIDEO CONTAINER",
        "auto": "Automatic (recommended)",
        "mp4": "MP4",
        "mkv": "MKV",
        "audio_quality": "AUDIO QUALITY",
        "audio_best": "Best Original Audio",
        "audio_320": "320 kbps",
        "audio_256": "256 kbps",
        "audio_192": "192 kbps",
        "audio_128": "128 kbps",
        "audio_format": "AUDIO FORMAT",
        "mp3": "MP3",
        "m4a": "M4A",
        "wav": "WAV",
        "save_to": "SAVE TO",
        "choose_folder": "Choose folder",
        "open_folder": "Open folder",
        "overwrite": "Overwrite existing files",
        "start": "Start download",
        "cancel": "Cancel download",
        "ready": "Ready. Paste a single YouTube video URL to begin.",
        "waiting": "Waiting for download…",
        "starting": "Preparing download…",
        "downloading": "Downloading",
        "processing": "Processing media…",
        "success": "Download completed successfully.",
        "cancelled": "Download cancelled.",
        "failed": "Download failed",
        "missing_ffmpeg": "FFmpeg was not found. Some formats, high-quality video merging, and audio conversion need FFmpeg.",
        "ffmpeg_help": "Install FFmpeg (for example, with winget):\nwinget install --id Gyan.FFmpeg.Shared --exact",
        "bad_url": "Please enter a valid YouTube video URL. Playlist-only links are not supported.",
        "busy": "A download is already running.",
        "folder_title": "Choose download folder",
        "error_title": "Error",
        "notice_title": "Notice",
        "success_title": "Finished",
        "log_title": "ACTIVITY",
        "language": "العربية",
        "stable_note": "Recommended: H.264 video in MP4 for broad player support. Some resolutions need FFmpeg to merge separate streams; this does not describe internet stability.",
        "audio_note": "Uses the best source audio before exporting to the selected format. Conversion requires FFmpeg.",
        "playlist_note": "Single videos only • Playlists are disabled",
        "ffmpeg_ok": "FFmpeg detected",
        "ffmpeg_missing": "FFmpeg not detected",
        "deno_ok": "Deno detected",
        "deno_missing": "Deno not detected",
        "deno_help": "Install Deno 2.3 or newer:\nwinget install --id DenoLand.Deno --exact",
        "open_folder_error": "The download folder could not be opened.",
    },
    "ar": {
        "subtitle": "أداة بسيطة وموثوقة لتنزيل فيديوهات YouTube على Windows",
        "url_label": "رابط الفيديو",
        "url_placeholder": "الصق رابط فيديو YouTube هنا…",
        "metadata_wait": "الصق رابط الفيديو أولاً، وسنفحصه لعرض الدقات المتاحة فعلياً مثل 1080p و720p.",
        "metadata_scanning": "جارٍ قراءة الصيغ المتاحة من YouTube…",
        "metadata_ready": "تم تحميل الصيغ المتاحة",
        "metadata_failed": "تعذّر قراءة الصيغ المتاحة. تحقق من الرابط والاتصال.",
        "format_detail": "اختر صيغة لمشاهدة تفاصيل التوافق والاستقرار.",
        "auto_stable": "تلقائي • MP4 مستقر (H.264 + AAC) — موصى به",
        "auto_best": "تلقائي • أعلى جودة متاحة (قد يختلف الترميز والحاوية)",
        "audio_auto": "تلقائي • أفضل صوت أصلي",
        "no_formats": "لم يتم العثور على صيغ مطابقة لهذا الفيديو.",
        "updates": "فحص تحديثات yt-dlp",
        "checking_updates": "جارٍ فحص آخر إصدار مستقر من المصدر الرسمي…",
        "installing_update": "جارٍ تنزيل التحديث الرسمي والتحقق منه…",
        "up_to_date": "yt-dlp لديك محدث إلى آخر إصدار مستقر.",
        "update_available": "يوجد إصدار مستقر أحدث من yt-dlp.",
        "confirm_update": "هل تريد تثبيت هذا الإصدار بعد التحقق منه؟",
        "updated": "تم تحديث yt-dlp بنجاح.",
        "update_failed": "فشل التحديث. لم يتم استبدال محرك yt-dlp الحالي.",
        "engine_version": "المحرك: yt-dlp {}",
        "release_source": "مصدر الإصدار الرسمي: github.com/yt-dlp/yt-dlp",
        "verification_title": "تفاصيل التحقق من الإصدار المستقر",
        "stable_channel": "القناة: الإصدار المستقر الرسمي (ليس إصداراً تجريبياً)",
        "published": "تاريخ النشر: {}",
        "sha256": "بصمة SHA-256: {}",
        "asset_url": "ملف Windows الرسمي: {}",
        "app_update_note": "هذا الزر يحدّث محرك yt-dlp فقط. استخدم زر تحديث التطبيق لتحديث YT Downloader Pro نفسه.",
        "app_updates": "تحديث التطبيق",
        "checking_app_updates": "جارٍ فحص آخر إصدار رسمي من YT Downloader Pro…",
        "app_update_progress": "جارٍ تنزيل تحديث التطبيق: {}٪ • {} / {}",
        "quality_help": "الصق رابط الفيديو أولاً. يتم كشف الدقات من الفيديو نفسه، وتظهر الدقات المتاحة فقط.",
        "quality_wait": "الصق رابط فيديو لعرض الدقات المتاحة…",
        "audio_quality_wait": "الصق رابط فيديو لعرض خيارات جودة الصوت…",
        "app_up_to_date": "تطبيق YT Downloader Pro لديك محدث إلى آخر إصدار.",
        "app_update_available": "يوجد إصدار مستقر أحدث من YT Downloader Pro.",
        "app_update_confirm": "هل تريد تنزيل هذا التحديث والتحقق منه وتثبيته الآن؟ سيُغلق التطبيق ثم يُعاد تشغيله.",
        "downloading_app_update": "جارٍ تنزيل تحديث التطبيق والتحقق منه…",
        "app_update_ready": "تم تنزيل حزمة تحديث التطبيق والتحقق منها بنجاح.",
        "app_update_install_prompt": "الإصدار: {}\nبصمة SHA-256: {}\n\nسيتم إغلاق التطبيق وتحديث ملفاته ثم إعادة تشغيله. ستبقى إعداداتك ومحرك yt-dlp وأدواتك الإضافية محفوظة.\n\nهل تريد المتابعة؟",
        "app_update_source": "إصدارات التطبيق الرسمية: github.com/abdkh99/YT-Downloader-Pro",
        "app_update_version": "إصدار التطبيق الحالي: {}\nآخر إصدار مستقر: {}",
        "app_update_not_frozen": "التحديث الذاتي متاح في نسخة Windows المجمّعة، وليس عند التشغيل من ملفات المصدر.",
        "app_update_failed": "فشل تحديث التطبيق. لم يتم استبدال النسخة الحالية.",
        "open_release": "يمكنك التحقق من الإصدار وملاحظات التحديث هنا:\n{}",
        "ffmpeg_needed": "هذه الصيغة تحتاج FFmpeg لدمج مساري الفيديو والصوت المنفصلين.",
        "no_engine": "لم يتم العثور على محرك yt-dlp. أعد بناء النسخة المحمولة أو حدّث yt-dlp.",
        "paste": "لصق",
        "clear": "مسح",
        "mode_label": "نوع التنزيل",
        "video": "فيديو",
        "audio": "صوت",
        "quality": "دقة الفيديو",
        "video_quality": "أفضل جودة مستقرة (H.264 / MP4)",
        "best_available": "أفضل جودة متاحة",
        "2160": "حتى 2160p (4K)",
        "1440": "حتى 1440p",
        "1080": "حتى 1080p",
        "720": "حتى 720p",
        "480": "حتى 480p",
        "360": "حتى 360p",
        "video_stability": "تفضيل الصيغ",
        "format_stable": "متوافق (H.264 / MP4)",
        "format_all": "كل الصيغ (بما فيها HLS / DASH)",
        "resolution_best": "أفضل دقة متاحة (بدون حد)",
        "no_stable_formats": "لا توجد صيغة H.264 / MP4 متوافقة بهذه الدقة. اختر «كل الصيغ» أو جرّب دقة أخرى.",
        "stable_needs_ffmpeg": "هذه الدقة متاحة كمساري فيديو وصوت منفصلين فقط. ثبّت FFmpeg لدمجهما أو اختر دقة أقل.",
        "container": "حاوية الفيديو",
        "auto": "تلقائي (موصى به)",
        "mp4": "MP4",
        "mkv": "MKV",
        "audio_quality": "جودة الصوت",
        "audio_best": "أفضل جودة صوت أصلية",
        "audio_320": "320 kbps",
        "audio_256": "256 kbps",
        "audio_192": "192 kbps",
        "audio_128": "128 kbps",
        "audio_format": "صيغة الصوت",
        "mp3": "MP3",
        "m4a": "M4A",
        "wav": "WAV",
        "save_to": "مكان الحفظ",
        "choose_folder": "اختيار مجلد",
        "open_folder": "فتح المجلد",
        "overwrite": "استبدال الملفات الموجودة",
        "start": "بدء التنزيل",
        "cancel": "إلغاء التنزيل",
        "ready": "جاهز. الصق رابط فيديو واحداً من YouTube للبدء.",
        "waiting": "بانتظار التنزيل…",
        "starting": "جارٍ تجهيز التنزيل…",
        "downloading": "جارٍ التنزيل",
        "processing": "جارٍ معالجة الملف…",
        "success": "اكتمل التنزيل بنجاح.",
        "cancelled": "تم إلغاء التنزيل.",
        "failed": "فشل التنزيل",
        "missing_ffmpeg": "لم يتم العثور على FFmpeg. دمج الفيديو عالي الجودة وبعض الصيغ وتحويل الصوت تحتاج إليه.",
        "ffmpeg_help": "لتثبيت FFmpeg (مثلاً باستخدام winget):\nwinget install --id Gyan.FFmpeg.Shared --exact",
        "bad_url": "أدخل رابط فيديو صحيحاً من YouTube. روابط قوائم التشغيل وحدها غير مدعومة.",
        "busy": "يوجد تنزيل قيد التنفيذ حالياً.",
        "folder_title": "اختر مجلد التنزيل",
        "error_title": "خطأ",
        "notice_title": "تنبيه",
        "success_title": "اكتمل",
        "log_title": "النشاط",
        "language": "English",
        "stable_note": "موصى به: فيديو H.264 داخل MP4 لتوافق واسع مع المشغلات. بعض الدقات تحتاج FFmpeg لدمج مساري الصوت والفيديو؛ وهذا لا يعني استقرار اتصال الإنترنت.",
        "audio_note": "يستخدم أفضل صوت أصلي متاح ثم يصدّره بالصيغة المحددة. التحويل يحتاج إلى FFmpeg.",
        "playlist_note": "فيديوهات فردية فقط • قوائم التشغيل معطّلة",
        "ffmpeg_ok": "تم العثور على FFmpeg",
        "ffmpeg_missing": "لم يتم العثور على FFmpeg",
        "deno_ok": "تم العثور على Deno",
        "deno_missing": "لم يتم العثور على Deno",
        "deno_help": "لتثبيت Deno 2.3 أو أحدث:\nwinget install --id DenoLand.Deno --exact",
        "open_folder_error": "تعذر فتح مجلد التنزيل.",
    },
}

VIDEO_QUALITY_KEYS = ["stable", "best", "2160", "1440", "1080", "720", "480", "360"]
AUDIO_QUALITY_KEYS = ["best", "320", "256", "192", "128"]


def app_directory() -> Path:
    """Directory beside the executable in a frozen build, or beside app.py in source mode."""
    if getattr(sys, "frozen", False):
        return Path(sys.executable).resolve().parent
    return Path(__file__).resolve().parent


def default_download_directory() -> Path:
    home = Path.home()
    candidate = home / "Downloads" / "YouTube Downloads"
    return candidate


def settings_path() -> Path:
    return app_directory() / "settings.json"


def load_settings() -> dict[str, Any]:
    defaults: dict[str, Any] = {
        "language": "ar",
        "download_dir": str(default_download_directory()),
        "mode": "video",
        "video_quality": "best",
        "video_stability": "stable",
        "video_container": "auto",
        "audio_quality": "auto",
        "audio_format": "mp3",
        "overwrite": False,
    }
    try:
        data = json.loads(settings_path().read_text(encoding="utf-8"))
        if isinstance(data, dict):
            defaults.update(data)
    except (OSError, json.JSONDecodeError):
        pass
    if defaults.get("language") not in TEXT:
        defaults["language"] = "en"
    return defaults


def save_settings(settings: dict[str, Any]) -> None:
    try:
        settings_path().write_text(
            json.dumps(settings, ensure_ascii=False, indent=2), encoding="utf-8"
        )
    except OSError:
        # The application can still run if its folder is read-only.
        pass



def engine_command() -> list[str]:
    """Prefer the separately updatable official binary; fall back to Python in source mode."""
    base = app_directory()
    candidates = [
        base / "updates" / "yt-dlp.exe",
        base / "yt-dlp.exe",
        base / "tools" / "yt-dlp.exe",
    ]
    meipass = getattr(sys, "_MEIPASS", None)
    if meipass:
        candidates.append(Path(meipass) / "yt-dlp.exe")
    for candidate in candidates:
        if candidate.is_file():
            return [str(candidate)]

    # Source-mode fallbacks: a pip-installed command or `python -m yt_dlp`.
    local_scripts = Path(sys.executable).resolve().parent
    for candidate in [local_scripts / "yt-dlp.exe", local_scripts / "yt-dlp"]:
        if candidate.is_file():
            return [str(candidate)]
    discovered = shutil.which("yt-dlp") or shutil.which("yt-dlp.exe")
    if discovered:
        return [discovered]
    if getattr(sys, "frozen", False):
        return []
    return [sys.executable, "-m", "yt_dlp"]


def engine_environment() -> dict[str, str]:
    env = os.environ.copy()
    base = app_directory()
    extra = [str(base), str(base / "tools")]
    meipass = getattr(sys, "_MEIPASS", None)
    if meipass:
        extra.append(str(meipass))
    env["PATH"] = os.pathsep.join(extra + [env.get("PATH", "")])
    return env


def current_engine_version() -> str:
    try:
        command = engine_command()
        if not command:
            return "not found"
        completed = subprocess.run(
            command + ["--version"], capture_output=True, text=True,
            encoding="utf-8", errors="replace", timeout=15, check=False,
            env=engine_environment(), creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
        )
        if completed.returncode == 0:
            return (completed.stdout or completed.stderr).strip().splitlines()[-1]
    except Exception:
        pass
    return "not found"


class MetadataWorker(QThread):
    loaded = Signal(dict)
    failed = Signal(str)

    def __init__(self, url: str):
        super().__init__()
        self.url = url

    def run(self) -> None:
        try:
            base_command = engine_command()
            if not base_command:
                raise RuntimeError("yt-dlp engine is missing from this portable application.")
            command = base_command + [
                "--dump-single-json", "--skip-download", "--no-warnings",
                "--no-playlist", "--ignore-config", "--no-progress", self.url,
            ]
            completed = subprocess.run(
                command, capture_output=True, text=True, encoding="utf-8", errors="replace",
                timeout=180, check=False, env=engine_environment(),
                creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
            )
            if completed.returncode != 0:
                message = (completed.stderr or completed.stdout or "Could not inspect this video.").strip()
                raise RuntimeError(message[-1800:])
            info = None
            for line in reversed((completed.stdout or "").splitlines()):
                line = line.strip()
                if line.startswith("{") and line.endswith("}"):
                    info = json.loads(line)
                    break
            if not isinstance(info, dict):
                raise RuntimeError("yt-dlp returned no video information.")
            if info.get("_type") == "playlist":
                raise RuntimeError("Playlist links are not supported. Use a single video URL.")
            self.loaded.emit(info)
        except Exception as exc:
            self.failed.emit(str(exc).strip()[-1800:] or exc.__class__.__name__)


class DownloadWorker(QThread):
    progress = Signal(int, str)
    status = Signal(str)
    succeeded = Signal(str, str)
    failed = Signal(str)
    cancelled = Signal()

    def __init__(self, url: str, options: dict[str, Any], language: str, title: str):
        super().__init__()
        self.url = url
        self.options = options
        self.language = language
        self.title = title or "YouTube video"
        self._cancel_event = threading.Event()
        self._process: subprocess.Popen[str] | None = None

    def request_cancel(self) -> None:
        self._cancel_event.set()
        process = self._process
        if process and process.poll() is None:
            try:
                if os.name == "nt":
                    subprocess.run(
                        ["taskkill", "/PID", str(process.pid), "/T", "/F"],
                        capture_output=True, timeout=8, check=False,
                    )
                else:
                    process.terminate()
            except Exception:
                try:
                    process.kill()
                except Exception:
                    pass

    @staticmethod
    def _number(value: str) -> float | None:
        try:
            parsed = float(value)
            return parsed if parsed >= 0 else None
        except (TypeError, ValueError):
            return None

    def _parse_output_line(self, line: str) -> None:
        marker = "APP_PROGRESS|"
        position = line.find(marker)
        if position >= 0:
            parts = line[position + len(marker):].strip().split("|")
            if len(parts) >= 4:
                downloaded = self._number(parts[0]) or 0
                total = self._number(parts[1])
                speed = self._number(parts[2])
                eta = self._number(parts[3])
                percent = int(downloaded * 100 / total) if total else 0
                percent = max(0, min(100, percent))
                speed_text = f"{human_bytes(speed)}/s" if speed else "—"
                eta_text = f"{int(eta)}s" if eta is not None else "—"
                detail = f"{percent}%  •  {human_bytes(downloaded)} / {human_bytes(total)}  •  {speed_text}  •  ETA {eta_text}"
                self.progress.emit(percent, detail)
                self.status.emit(TEXT[self.language]["downloading"])
        elif "[Merger]" in line or "[ExtractAudio]" in line or "[VideoRemuxer]" in line:
            self.status.emit(TEXT[self.language]["processing"])

    def _build_command(self) -> list[str]:
        options = self.options
        command = engine_command() + [
            "--no-warnings", "--no-playlist", "--ignore-config", "--no-colors",
            "--windows-filenames", "--continue", "--retries", "10",
            "--fragment-retries", "10", "--file-access-retries", "3",
            "--socket-timeout", "30", "--newline",
            "--progress-template",
            "download:APP_PROGRESS|%(progress.downloaded_bytes)s|%(progress.total_bytes_estimate)s|%(progress.speed)s|%(progress.eta)s",
            "--output", str(Path(options["download_dir"]) / "%(title)s [%(id)s].%(ext)s"),
        ]
        command += ["--force-overwrites"] if options.get("overwrite") else ["--no-overwrites"]

        mode = options.get("mode", "video")
        selected = options.get("selected_format") or "auto_stable"
        fmt_info = options.get("selected_format_info") or {}
        if mode == "video":
            max_height = int(selected.split(":", 1)[1]) if selected.startswith("height:") else None
            stability = options.get("video_stability", "stable")
            ffmpeg_available = (
                (app_directory() / "ffmpeg.exe").exists()
                or (app_directory() / "tools" / "ffmpeg.exe").exists()
                or shutil.which("ffmpeg") is not None
            )
            command += ["--format", build_video_selector(max_height, stability, ffmpeg_available)]
            container = options.get("video_container", "auto")
            if container in {"mp4", "mkv"}:
                command += ["--merge-output-format", container]
        else:
            if selected.startswith("fmt:"):
                command += ["--format", selected.split(":", 1)[1]]
            else:
                command += ["--format", "bestaudio/best"]
            source_ext = str(fmt_info.get("ext") or "").lower()
            target_ext = str(options.get("audio_format") or "mp3").lower()
            if source_ext != target_ext:
                command += ["--extract-audio", "--audio-format", target_ext, "--audio-quality", "0"]

        return command + [self.url]

    def run(self) -> None:
        try:
            self.status.emit(TEXT[self.language]["starting"])
            args = self._build_command()
            creationflags = getattr(subprocess, "CREATE_NEW_PROCESS_GROUP", 0)
            self._process = subprocess.Popen(
                args, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                text=True, encoding="utf-8", errors="replace", bufsize=1,
                env=engine_environment(), creationflags=creationflags,
            )
            assert self._process.stdout is not None
            for line in iter(self._process.stdout.readline, ""):
                if self._cancel_event.is_set():
                    break
                self._parse_output_line(line.rstrip())
            return_code = self._process.wait()
            if self._cancel_event.is_set():
                self.cancelled.emit()
            elif return_code == 0:
                self.progress.emit(100, TEXT[self.language]["success"])
                self.succeeded.emit(str(self.options["download_dir"]), self.title)
            else:
                raise RuntimeError(f"yt-dlp exited with code {return_code}. Check the link, format, and FFmpeg availability.")
        except Exception as exc:
            if self._cancel_event.is_set():
                self.cancelled.emit()
            else:
                self.failed.emit(str(exc).strip()[-1800:] or exc.__class__.__name__)
        finally:
            self._process = None


class UpdateCheckWorker(QThread):
    checked = Signal(dict)
    failed = Signal(str)

    def run(self) -> None:
        try:
            result = check_latest_stable()
            result["current_version"] = current_engine_version()
            result["update_available"] = (
                result["current_version"] == "not found"
                or is_newer(result["version"], result["current_version"])
            )
            self.checked.emit(result)
        except Exception as exc:
            self.failed.emit(str(exc).strip()[-1200:] or exc.__class__.__name__)


class UpdateInstallWorker(QThread):
    installed = Signal(str)
    failed = Signal(str)

    def __init__(self, release: dict[str, Any]):
        super().__init__()
        self.release = release

    def run(self) -> None:
        try:
            destination = app_directory() / "updates" / "yt-dlp.exe"
            version = install_verified_release(self.release, destination)
            self.installed.emit(version)
        except Exception as exc:
            self.failed.emit(str(exc).strip()[-1200:] or exc.__class__.__name__)


class AppUpdateCheckWorker(QThread):
    checked = Signal(dict)
    failed = Signal(str)

    def run(self) -> None:
        try:
            self.checked.emit(check_latest_app_release())
        except Exception as exc:
            self.failed.emit(str(exc).strip()[-1200:] or exc.__class__.__name__)


class AppUpdateDownloadWorker(QThread):
    downloaded = Signal(str)
    progress = Signal(int, int)
    failed = Signal(str)

    def __init__(self, release: dict[str, Any]):
        super().__init__()
        self.release = release

    def run(self) -> None:
        try:
            archive = download_verified_app_update(self.release, self.progress.emit)
            self.downloaded.emit(str(archive))
        except Exception as exc:
            self.failed.emit(str(exc).strip()[-1200:] or exc.__class__.__name__)


class MainWindow(QMainWindow):
    def __init__(self) -> None:
        super().__init__()
        self.settings = load_settings()
        self.language = self.settings.get("language", "en")
        self.worker: DownloadWorker | None = None
        self.metadata_worker: MetadataWorker | None = None
        self.update_worker: UpdateCheckWorker | None = None
        self.install_worker: UpdateInstallWorker | None = None
        self.app_update_check_worker: AppUpdateCheckWorker | None = None
        self.app_update_download_worker: AppUpdateDownloadWorker | None = None
        self._pending_app_release: dict[str, Any] | None = None
        self.media_info: dict[str, Any] | None = None
        self.metadata_url = ""
        self.format_lookup: dict[str, dict[str, Any]] = {}
        self.history: list[str] = []
        self._close_after_cancel = False
        self._metadata_timer = QTimer(self)
        self._metadata_timer.setSingleShot(True)
        self._metadata_timer.setInterval(700)
        self._metadata_timer.timeout.connect(self._start_metadata_fetch)
        self.setWindowTitle(f"{APP_NAME} {APP_VERSION}")
        self.setMinimumSize(900, 760)
        self.resize(1060, 850)
        self.setObjectName("mainWindow")
        self._build_ui()
        for button in self.findChildren(QPushButton):
            button.setCursor(Qt.PointingHandCursor)
        self._apply_theme()
        self._retranslate()
        self._restore_settings()
        self._load_history()
        self._refresh_ffmpeg_status()
        self._refresh_engine_version()

    def tr(self, key: str) -> str:
        return TEXT[self.language].get(key, key)

    def _build_ui(self) -> None:
        central = QWidget()
        self.setCentralWidget(central)
        root = QVBoxLayout(central)
        root.setContentsMargins(30, 24, 30, 24)
        root.setSpacing(16)

        header = QHBoxLayout()
        brand = QHBoxLayout()
        self.logo = QLabel("YT")
        self.logo.setObjectName("logo")
        self.logo.setAlignment(Qt.AlignCenter)
        self.logo.setFixedSize(54, 54)
        titles = QVBoxLayout()
        titles.setSpacing(2)
        self.title_label = QLabel(APP_NAME)
        self.title_label.setObjectName("appTitle")
        self.subtitle_label = QLabel()
        self.subtitle_label.setObjectName("subtitle")
        titles.addWidget(self.title_label)
        titles.addWidget(self.subtitle_label)
        brand.addWidget(self.logo)
        brand.addLayout(titles)
        header.addLayout(brand)
        header.addStretch(1)
        self.language_button = QPushButton()
        self.language_button.setObjectName("languageButton")
        self.language_button.clicked.connect(self._toggle_language)
        header.addWidget(self.language_button)
        self.update_button = QPushButton()
        self.update_button.setObjectName("secondaryButton")
        self.update_button.clicked.connect(self._check_engine_updates)
        header.addWidget(self.update_button)
        self.app_update_button = QPushButton()
        self.app_update_button.setObjectName("secondaryButton")
        self.app_update_button.clicked.connect(self._check_app_updates)
        header.addWidget(self.app_update_button)
        root.addLayout(header)

        self.url_card = self._card()
        url_layout = QVBoxLayout(self.url_card)
        url_layout.setContentsMargins(20, 18, 20, 18)
        url_layout.setSpacing(10)
        self.url_label = self._field_label()
        url_layout.addWidget(self.url_label)
        url_row = QHBoxLayout()
        url_row.setSpacing(8)
        self.url_input = QLineEdit()
        self.url_input.setMinimumHeight(48)
        self.url_input.setClearButtonEnabled(True)
        self.url_input.returnPressed.connect(self._start_download)
        url_row.addWidget(self.url_input, 1)
        self.paste_button = QPushButton()
        self.paste_button.setObjectName("secondaryButton")
        self.paste_button.clicked.connect(self._paste_url)
        url_row.addWidget(self.paste_button)
        self.clear_button = QPushButton()
        self.clear_button.setObjectName("secondaryButton")
        self.clear_button.clicked.connect(self.url_input.clear)
        url_row.addWidget(self.clear_button)
        url_layout.addLayout(url_row)
        self.metadata_label = QLabel()
        self.metadata_label.setObjectName("hint")
        self.metadata_label.setWordWrap(True)
        url_layout.addWidget(self.metadata_label)
        self.url_input.textChanged.connect(self._schedule_metadata_fetch)
        root.addWidget(self.url_card)

        settings_card = self._card()
        settings_layout = QVBoxLayout(settings_card)
        settings_layout.setContentsMargins(20, 18, 20, 18)
        settings_layout.setSpacing(14)

        self.mode_label = self._field_label()
        settings_layout.addWidget(self.mode_label)
        mode_row = QHBoxLayout()
        mode_row.setSpacing(8)
        self.video_button = QPushButton()
        self.video_button.setCheckable(True)
        self.video_button.setObjectName("modeButton")
        self.video_button.clicked.connect(lambda: self._set_mode("video"))
        self.audio_button = QPushButton()
        self.audio_button.setCheckable(True)
        self.audio_button.setObjectName("modeButton")
        self.audio_button.clicked.connect(lambda: self._set_mode("audio"))
        mode_row.addWidget(self.video_button)
        mode_row.addWidget(self.audio_button)
        mode_row.addStretch(1)
        settings_layout.addLayout(mode_row)

        self.video_options = QWidget()
        video_grid = QHBoxLayout(self.video_options)
        video_grid.setContentsMargins(0, 0, 0, 0)
        video_grid.setSpacing(12)
        video_quality_col = QVBoxLayout()
        self.video_quality_label = self._field_label()
        self.video_quality_combo = QComboBox()
        self.video_quality_combo.setMinimumHeight(44)
        self.video_quality_combo.setToolTip(self.tr("quality_help"))
        self.video_quality_combo.currentIndexChanged.connect(self._update_video_controls)
        video_quality_col.addWidget(self.video_quality_label)
        video_quality_col.addWidget(self.video_quality_combo)
        video_container_col = QVBoxLayout()
        self.container_label = self._field_label()
        self.video_container_combo = QComboBox()
        self.video_container_combo.setMinimumHeight(44)
        video_container_col.addWidget(self.container_label)
        video_container_col.addWidget(self.video_container_combo)
        video_stability_col = QVBoxLayout()
        self.video_stability_label = self._field_label()
        self.video_stability_combo = QComboBox()
        self.video_stability_combo.setMinimumHeight(44)
        self.video_stability_combo.setObjectName("formatPreferenceCombo")
        self.video_stability_combo.currentIndexChanged.connect(self._update_format_detail)
        video_stability_col.addWidget(self.video_stability_label)
        video_stability_col.addWidget(self.video_stability_combo)
        video_grid.addLayout(video_quality_col, 2)
        video_grid.addLayout(video_container_col, 1)
        video_grid.addLayout(video_stability_col, 2)
        settings_layout.addWidget(self.video_options)

        self.audio_options = QWidget()
        audio_grid = QHBoxLayout(self.audio_options)
        audio_grid.setContentsMargins(0, 0, 0, 0)
        audio_grid.setSpacing(12)
        audio_quality_col = QVBoxLayout()
        self.audio_quality_label = self._field_label()
        self.audio_quality_combo = QComboBox()
        self.audio_quality_combo.setMinimumHeight(44)
        self.audio_quality_combo.currentIndexChanged.connect(self._update_format_detail)
        audio_quality_col.addWidget(self.audio_quality_label)
        audio_quality_col.addWidget(self.audio_quality_combo)
        audio_format_col = QVBoxLayout()
        self.audio_format_label = self._field_label()
        self.audio_format_combo = QComboBox()
        self.audio_format_combo.setMinimumHeight(44)
        audio_format_col.addWidget(self.audio_format_label)
        audio_format_col.addWidget(self.audio_format_combo)
        audio_grid.addLayout(audio_quality_col, 2)
        audio_grid.addLayout(audio_format_col, 1)
        settings_layout.addWidget(self.audio_options)

        note_row = QHBoxLayout()
        self.note_label = QLabel()
        self.note_label.setObjectName("hint")
        self.note_label.setWordWrap(True)
        note_row.addWidget(self.note_label, 1)
        settings_layout.addLayout(note_row)
        self.format_detail_label = QLabel()
        self.format_detail_label.setObjectName("hint")
        self.format_detail_label.setWordWrap(True)
        settings_layout.addWidget(self.format_detail_label)
        root.addWidget(settings_card)

        folder_card = self._card()
        folder_layout = QVBoxLayout(folder_card)
        folder_layout.setContentsMargins(20, 16, 20, 16)
        folder_layout.setSpacing(10)
        self.folder_label = self._field_label()
        folder_layout.addWidget(self.folder_label)
        folder_row = QHBoxLayout()
        self.folder_path_label = QLabel()
        self.folder_path_label.setObjectName("folderPath")
        self.folder_path_label.setTextInteractionFlags(Qt.TextSelectableByMouse)
        self.folder_path_label.setSizePolicy(QSizePolicy.Expanding, QSizePolicy.Preferred)
        folder_row.addWidget(self.folder_path_label, 1)
        self.choose_folder_button = QPushButton()
        self.choose_folder_button.setObjectName("secondaryButton")
        self.choose_folder_button.clicked.connect(self._choose_folder)
        folder_row.addWidget(self.choose_folder_button)
        self.open_folder_button = QPushButton()
        self.open_folder_button.setObjectName("secondaryButton")
        self.open_folder_button.clicked.connect(self._open_folder)
        folder_row.addWidget(self.open_folder_button)
        folder_layout.addLayout(folder_row)
        root.addWidget(folder_card)

        controls = QHBoxLayout()
        self.overwrite_checkbox = QCheckBox()
        controls.addWidget(self.overwrite_checkbox)
        controls.addStretch(1)
        self.cancel_button = QPushButton()
        self.cancel_button.setObjectName("secondaryButton")
        self.cancel_button.clicked.connect(self._cancel_download)
        self.cancel_button.setEnabled(False)
        controls.addWidget(self.cancel_button)
        self.start_button = QPushButton()
        self.start_button.setObjectName("primaryButton")
        self.start_button.setMinimumWidth(190)
        self.start_button.setMinimumHeight(48)
        self.start_button.clicked.connect(self._start_download)
        controls.addWidget(self.start_button)
        root.addLayout(controls)

        progress_card = self._card()
        progress_layout = QVBoxLayout(progress_card)
        progress_layout.setContentsMargins(20, 16, 20, 16)
        progress_layout.setSpacing(8)
        progress_header = QHBoxLayout()
        self.status_label = QLabel()
        self.status_label.setObjectName("statusLabel")
        self.progress_detail_label = QLabel("0%")
        self.progress_detail_label.setObjectName("progressDetail")
        progress_header.addWidget(self.status_label, 1)
        progress_header.addWidget(self.progress_detail_label)
        progress_layout.addLayout(progress_header)
        self.progress_bar = QProgressBar()
        self.progress_bar.setRange(0, 100)
        self.progress_bar.setValue(0)
        self.progress_bar.setTextVisible(False)
        self.progress_bar.setFixedHeight(10)
        progress_layout.addWidget(self.progress_bar)
        root.addWidget(progress_card)

        history_card = self._card()
        history_layout = QVBoxLayout(history_card)
        history_layout.setContentsMargins(20, 14, 20, 14)
        history_layout.setSpacing(8)
        self.history_title = self._field_label()
        history_layout.addWidget(self.history_title)
        self.history_list = QListWidget()
        self.history_list.setObjectName("historyList")
        self.history_list.setMaximumHeight(96)
        self.history_list.setMinimumHeight(54)
        history_layout.addWidget(self.history_list)
        root.addWidget(history_card)

        footer = QHBoxLayout()
        self.playlist_label = QLabel()
        self.playlist_label.setObjectName("footerNote")
        self.ffmpeg_label = QLabel()
        self.ffmpeg_label.setObjectName("footerNote")
        self.engine_label = QLabel()
        self.engine_label.setObjectName("footerNote")
        footer.addWidget(self.playlist_label)
        footer.addStretch(1)
        footer.addWidget(self.engine_label)
        footer.addWidget(self.ffmpeg_label)
        root.addLayout(footer)
        root.addStretch(1)

    @staticmethod
    def _card() -> QFrame:
        frame = QFrame()
        frame.setObjectName("card")
        frame.setFrameShape(QFrame.NoFrame)
        return frame

    @staticmethod
    def _field_label() -> QLabel:
        label = QLabel()
        label.setObjectName("fieldLabel")
        return label

    def _apply_theme(self) -> None:
        self.setStyleSheet("""
            QMainWindow#mainWindow { background: #0b1020; color: #eef2ff; }
            QWidget { color: #e8edfa; font-family: 'Segoe UI', 'Arial'; font-size: 10pt; }
            QFrame#card {
                background: qlineargradient(x1:0, y1:0, x2:1, y2:1, stop:0 #151d31, stop:1 #111827);
                border: 1px solid #26334c; border-radius: 18px;
            }
            QFrame#card:hover { background: #182238; border: 1px solid #526b9a; }
            QLabel#logo {
                background: qlineargradient(x1:0, y1:0, x2:1, y2:1, stop:0 #6d5dfc, stop:1 #16b8c5);
                color: white; border-radius: 16px; font-size: 19pt; font-weight: 850;
            }
            QLabel#appTitle { font-size: 20pt; font-weight: 800; color: #f7f8ff; }
            QLabel#subtitle, QLabel#hint, QLabel#footerNote { color: #94a3bd; }
            QLabel#fieldLabel { color: #b7c5df; font-size: 8.5pt; font-weight: 750; letter-spacing: 1px; }
            QLabel#folderPath { color: #dce7fa; padding: 7px 4px; }
            QLabel#statusLabel { color: #dbeafe; font-weight: 700; }
            QLabel#progressDetail { color: #a7b5cf; font-size: 9pt; }
            QLineEdit, QComboBox {
                background: #0d1527; color: #eef3ff; border: 1px solid #31415f;
                border-radius: 11px; padding: 11px 13px; selection-background-color: #6758f5;
            }
            QLineEdit:hover, QComboBox:hover { border: 1px solid #647ca8; background: #111d33; }
            QLineEdit:focus, QComboBox:focus { border: 1px solid #7d74ff; background: #111a30; }
            QComboBox::drop-down { border: 0px; width: 30px; }
            QComboBox QAbstractItemView {
                background: #151f34; color: #edf2ff; selection-background-color: #3e4c78;
                border: 1px solid #3b4e70; outline: 0px; padding: 5px;
            }
            QPushButton { border: 1px solid transparent; border-radius: 11px; padding: 10px 16px; font-weight: 700; }
            QPushButton#primaryButton {
                color: white; border: 1px solid #8178ff;
                background: qlineargradient(x1:0, y1:0, x2:1, y2:1, stop:0 #6658ed, stop:1 #287fbd);
            }
            QPushButton#primaryButton:hover {
                border: 1px solid #a9a2ff;
                background: qlineargradient(x1:0, y1:0, x2:1, y2:1, stop:0 #796dff, stop:1 #269bbf);
            }
            QPushButton#primaryButton:pressed { background: #5045c8; }
            QPushButton#primaryButton:disabled { background: #30394f; color: #8794ab; border-color: #3b455d; }
            QPushButton#secondaryButton, QPushButton#languageButton {
                background: #202c43; color: #dce8fb; border: 1px solid #354969;
            }
            QPushButton#secondaryButton:hover, QPushButton#languageButton:hover {
                background: #2b3c5b; border: 1px solid #657fac; color: white;
            }
            QPushButton#secondaryButton:pressed, QPushButton#languageButton:pressed { background: #17243b; }
            QPushButton#modeButton { background: #1a263c; color: #b9c9e2; border: 1px solid #344965; min-width: 115px; }
            QPushButton#modeButton:hover { background: #263754; border: 1px solid #607aa2; }
            QPushButton#modeButton:checked { background: #302d62; color: #c6c1ff; border: 1px solid #837aff; }
            QCheckBox { color: #bac9df; spacing: 8px; }
            QCheckBox::indicator { width: 17px; height: 17px; }
            QCheckBox::indicator:unchecked { background: #0d1527; border: 1px solid #526681; border-radius: 5px; }
            QCheckBox::indicator:checked { background: #7164f3; border: 1px solid #928aff; border-radius: 5px; }
            QProgressBar { background: #0c1424; border: 1px solid #293953; border-radius: 6px; }
            QProgressBar::chunk {
                background: qlineargradient(x1:0, y1:0, x2:1, y2:0, stop:0 #6b5cf6, stop:1 #18b6c4);
                border-radius: 5px;
            }
            QListWidget#historyList { background: #0d1527; color: #c5d2e8; border: 1px solid #293953; border-radius: 10px; padding: 5px; }
            QListWidget#historyList::item { padding: 5px 7px; border-radius: 6px; }
            QListWidget#historyList::item:hover { background: #1b2a43; }
            QMessageBox { background: #151d31; }
            QToolTip { color: #f6f7ff; background: #273653; border: 1px solid #5b6d91; padding: 6px; }
        """)

    def _retranslate(self) -> None:
        self.setLayoutDirection(Qt.RightToLeft if self.language == "ar" else Qt.LeftToRight)
        self.subtitle_label.setText(self.tr("subtitle"))
        self.url_label.setText(self.tr("url_label"))
        self.url_input.setPlaceholderText(self.tr("url_placeholder"))
        self.paste_button.setText(self.tr("paste"))
        self.clear_button.setText(self.tr("clear"))
        self.mode_label.setText(self.tr("mode_label"))
        self.video_button.setText(self.tr("video"))
        self.audio_button.setText(self.tr("audio"))
        self.video_quality_label.setText(self.tr("quality"))
        self.container_label.setText(self.tr("container"))
        self.video_stability_label.setText(self.tr("video_stability"))
        self.audio_quality_label.setText(self.tr("audio_quality"))
        self.audio_format_label.setText(self.tr("audio_format"))
        self.folder_label.setText(self.tr("save_to"))
        self.choose_folder_button.setText(self.tr("choose_folder"))
        self.open_folder_button.setText(self.tr("open_folder"))
        self.overwrite_checkbox.setText(self.tr("overwrite"))
        self.start_button.setText(self.tr("start"))
        self.cancel_button.setText(self.tr("cancel"))
        self.playlist_label.setText(self.tr("playlist_note"))
        self.history_title.setText(self.tr("log_title"))
        self.language_button.setText(self.tr("language"))
        self.update_button.setText(self.tr("updates"))
        self.app_update_button.setText(self.tr("app_updates"))
        self.metadata_label.setText(self.tr("metadata_wait") if not self.media_info else self.tr("metadata_ready"))
        self.video_quality_combo.setToolTip(self.tr("quality_help"))
        self._populate_combos()
        self._update_mode_ui()
        if not self.worker or not self.worker.isRunning():
            self.status_label.setText(self.tr("ready"))
        self._refresh_ffmpeg_status()
        self._refresh_engine_version()

    def _populate_combos(self) -> None:
        current_video = self.video_quality_combo.currentData() or self.settings.get("video_quality", "best")
        current_container = self.video_container_combo.currentData() or self.settings.get("video_container", "auto")
        current_audio = self.audio_quality_combo.currentData() or self.settings.get("audio_quality", "auto")
        current_audio_format = self.audio_format_combo.currentData() or self.settings.get("audio_format", "mp3")
        current_stability = self.video_stability_combo.currentData() or self.settings.get("video_stability", "stable")

        self.video_quality_combo.setToolTip(self.tr("quality_help"))
        self.video_quality_combo.blockSignals(True)
        self.video_quality_combo.clear()
        if self.media_info:
            self.video_quality_combo.addItem(self.tr("resolution_best"), "best")
            self._select_data(self.video_quality_combo, current_video if isinstance(current_video, str) else "best")
            self.video_quality_combo.setEnabled(True)
        else:
            self.video_quality_combo.addItem(self.tr("quality_wait"), current_video if isinstance(current_video, str) else "best")
            self.video_quality_combo.setEnabled(False)
        self.video_quality_combo.blockSignals(False)

        self.video_container_combo.blockSignals(True)
        self.video_container_combo.clear()
        for key, label in [("auto", self.tr("auto")), ("mp4", self.tr("mp4")), ("mkv", self.tr("mkv"))]:
            self.video_container_combo.addItem(label, key)
        self._select_data(self.video_container_combo, current_container)
        self.video_container_combo.blockSignals(False)

        self.video_stability_combo.blockSignals(True)
        self.video_stability_combo.clear()
        self.video_stability_combo.addItem(self.tr("format_stable"), "stable")
        self.video_stability_combo.addItem(self.tr("format_all"), "all")
        self._select_data(self.video_stability_combo, current_stability if current_stability in {"stable", "all"} else "stable")
        self.video_stability_combo.blockSignals(False)

        self.audio_quality_combo.blockSignals(True)
        self.audio_quality_combo.clear()
        if self.media_info:
            self.audio_quality_combo.addItem(self.tr("audio_auto"), "auto")
            self._select_data(self.audio_quality_combo, current_audio if isinstance(current_audio, str) else "auto")
            self.audio_quality_combo.setEnabled(True)
        else:
            self.audio_quality_combo.addItem(self.tr("audio_quality_wait"), current_audio if isinstance(current_audio, str) else "auto")
            self.audio_quality_combo.setEnabled(False)
        self.audio_quality_combo.blockSignals(False)

        self.audio_format_combo.blockSignals(True)
        self.audio_format_combo.clear()
        for key in ["mp3", "m4a", "wav"]:
            self.audio_format_combo.addItem(self.tr(key), key)
        self._select_data(self.audio_format_combo, current_audio_format)
        self.audio_format_combo.blockSignals(False)

        if self.media_info:
            self._populate_available_formats("video")
            self._populate_available_formats("audio")
            if isinstance(current_audio, str):
                self._select_data(self.audio_quality_combo, current_audio)
            self._select_data(self.video_stability_combo, current_stability if current_stability in {"stable", "all"} else "stable")

    @staticmethod
    def _select_data(combo: QComboBox, value: str) -> None:
        index = combo.findData(value)
        combo.setCurrentIndex(index if index >= 0 else 0)

    def _restore_settings(self) -> None:
        download_dir = Path(self.settings.get("download_dir", str(default_download_directory())))
        self.download_dir = download_dir
        self.folder_path_label.setText(str(download_dir))
        self.overwrite_checkbox.setChecked(bool(self.settings.get("overwrite", False)))
        self._set_mode(self.settings.get("mode", "video"), persist=False)
        saved_quality = self.settings.get("video_quality", "best")
        if saved_quality in {"auto_stable", "auto_best"}:
            saved_quality = "best"
        self._select_data(self.video_quality_combo, saved_quality)
        self._select_data(self.video_stability_combo, self.settings.get("video_stability", "stable"))
        self._select_data(self.video_container_combo, self.settings.get("video_container", "auto"))
        self._select_data(self.audio_quality_combo, self.settings.get("audio_quality", "auto"))
        self._select_data(self.audio_format_combo, self.settings.get("audio_format", "mp3"))
        self.status_label.setText(self.tr("ready"))
        self.start_button.setEnabled(False)
        self.metadata_label.setText(self.tr("metadata_wait"))
        self.format_detail_label.setText(self.tr("format_detail"))

    def _current_settings(self) -> dict[str, Any]:
        return {
            "language": self.language,
            "download_dir": str(self.download_dir),
            "mode": "audio" if self.audio_button.isChecked() else "video",
            "video_quality": self.video_quality_combo.currentData(),
            "video_stability": self.video_stability_combo.currentData(),
            "video_container": self.video_container_combo.currentData(),
            "audio_quality": self.audio_quality_combo.currentData(),
            "audio_format": self.audio_format_combo.currentData(),
            "overwrite": self.overwrite_checkbox.isChecked(),
        }

    def _save_current_settings(self) -> None:
        self.settings = self._current_settings()
        save_settings(self.settings)

    def _set_mode(self, mode: str, persist: bool = True) -> None:
        self.video_button.setChecked(mode == "video")
        self.audio_button.setChecked(mode == "audio")
        self._update_mode_ui()
        if persist:
            self._save_current_settings()

    def _update_mode_ui(self) -> None:
        is_video = self.video_button.isChecked()
        self.video_options.setVisible(is_video)
        self.audio_options.setVisible(not is_video)
        self.note_label.setText(self.tr("stable_note") if is_video else self.tr("audio_note"))
        self._update_format_detail()
        self._update_video_controls()

    def _update_video_controls(self, *_args: Any) -> None:
        selected = self.video_quality_combo.currentData()
        self.video_container_combo.setEnabled(bool(selected))
        self._update_format_detail()

    def _ffmpeg_available(self) -> bool:
        return ((app_directory() / "ffmpeg.exe").exists()
                or (app_directory() / "tools" / "ffmpeg.exe").exists()
                or shutil.which("ffmpeg") is not None)

    def _populate_available_formats(self, media_mode: str) -> None:
        if not self.media_info:
            return
        combo = self.video_quality_combo if media_mode == "video" else self.audio_quality_combo
        previous = combo.currentData()
        if previous is None:
            previous = self.settings.get("video_quality" if media_mode == "video" else "audio_quality", "best" if media_mode == "video" else "auto")
        combo.blockSignals(True)
        combo.clear()

        formats = self.media_info.get("formats") or []
        matching = [
            item for item in formats if isinstance(item, dict)
            and (is_video_format(item) if media_mode == "video" else is_audio_only_format(item))
        ]

        if media_mode == "video":
            combo.addItem(self.tr("resolution_best"), "best")
            heights = sorted({
                int(item.get("height")) for item in matching
                if item.get("height") and str(item.get("height")).isdigit()
            }, reverse=True)
            for height in heights:
                same_height = [item for item in matching if int(item.get("height") or 0) == height]
                compatible = [item for item in same_height if is_stable_video_format(item)]
                direct_count = sum(
                    1 for item in compatible
                    if str(item.get("acodec") or "none").lower() != "none"
                )
                merge_count = len(compatible) - direct_count
                other_count = len(same_height) - len(compatible)
                if self.language == "ar":
                    details = []
                    if direct_count:
                        details.append(f"{direct_count} مباشر MP4")
                    if merge_count:
                        details.append(f"{merge_count} يحتاج FFmpeg")
                    if other_count:
                        details.append(f"{other_count} صيغ أخرى")
                    availability = " • ".join(details) if details else "لا توجد صيغة H.264 / MP4"
                else:
                    details = []
                    if direct_count:
                        details.append(f"{direct_count} direct MP4")
                    if merge_count:
                        details.append(f"{merge_count} needs FFmpeg")
                    if other_count:
                        details.append(f"{other_count} other formats")
                    availability = " • ".join(details) if details else "No H.264 / MP4 option"
                label = f"{height}p  —  {availability}"
                combo.addItem(label, f"height:{height}")
            if not heights:
                combo.setToolTip(self.tr("no_formats"))
        else:
            combo.addItem(self.tr("audio_auto"), "auto")
            matching.sort(key=lambda f: (
                float(f.get("abr") or f.get("tbr") or 0),
                1 if str(f.get("ext", "")).lower() == "m4a" else 0,
            ), reverse=True)
            seen: set[str] = set()
            for fmt in matching:
                format_id = str(fmt.get("format_id") or "")
                if not format_id or format_id in seen:
                    continue
                seen.add(format_id)
                key = f"fmt:{format_id}"
                self.format_lookup[key] = dict(fmt)
                combo.addItem(format_label(fmt, media_mode, self.language, self._ffmpeg_available()), key)

        if media_mode == "video" and previous in {"auto_stable", "auto_best"}:
            previous = "best"
        index = combo.findData(previous)
        combo.setCurrentIndex(index if index >= 0 else 0)
        combo.blockSignals(False)
        combo.setEnabled(True)
        self._update_format_detail()

    def _update_format_detail(self, *_args: Any) -> None:
        media_mode = "video" if self.video_button.isChecked() else "audio"
        combo = self.video_quality_combo if media_mode == "video" else self.audio_quality_combo
        selected = combo.currentData()
        if not self.media_info or not selected:
            detail = self.tr("format_detail")
            color = "#94a3bd"
        elif media_mode == "video":
            all_video = [
                item for item in (self.media_info.get("formats") or [])
                if isinstance(item, dict) and is_video_format(item)
            ]
            max_height = int(selected.split(":", 1)[1]) if str(selected).startswith("height:") else None
            candidates = [
                item for item in all_video
                if max_height is None or int(item.get("height") or 0) == max_height
            ]
            stability = self.video_stability_combo.currentData() or "stable"
            preferred = [item for item in candidates if is_stable_video_format(item)] if stability == "stable" else candidates
            preferred.sort(key=lambda f: (
                int(f.get("height") or 0),
                float(f.get("fps") or 0),
                float(f.get("tbr") or 0),
            ), reverse=True)
            if stability == "stable" and not preferred:
                detail = self.tr("no_stable_formats")
                color = "#e5aa66"
            elif not preferred:
                detail = self.tr("no_formats")
                color = "#e5aa66"
            else:
                best = preferred[0]
                badge, explanation = format_compatibility(best, "video", self.language, self._ffmpeg_available())
                if stability == "stable" and not self._ffmpeg_available() and str(best.get("acodec") or "none").lower() == "none":
                    progressive_exists = any(str(item.get("acodec") or "none").lower() != "none" for item in preferred)
                    if not progressive_exists:
                        detail = self.tr("stable_needs_ffmpeg")
                        color = "#e5aa66"
                    else:
                        detail = f"{badge}: {explanation} " + (
                            "A progressive fallback will be used without FFmpeg." if self.language == "en"
                            else "سيُستخدم بديل مباشر أقل دقة عند عدم توفر FFmpeg."
                        )
                        color = "#78c99a"
                else:
                    detail = f"{badge}: {explanation}"
                    low = badge.lower()
                    color = "#78c99a" if ("stable" in low or "مستقر" in low) else "#e5aa66"
                if selected == "best":
                    detail += (" Best available resolution is not capped." if self.language == "en" else " لا يوجد حد أقصى للدقة.")
        else:
            if selected == "auto":
                detail = self.tr("audio_note")
                color = "#78c99a"
            else:
                fmt = self.format_lookup.get(str(selected), {})
                badge, explanation = format_compatibility(fmt, media_mode, self.language, self._ffmpeg_available())
                detail = f"{badge}: {explanation}"
                low = badge.lower()
                color = "#78c99a" if ("stable" in low or "مستقر" in low) else "#e5aa66"
        self.format_detail_label.setText(detail)
        self.format_detail_label.setStyleSheet(f"color: {color};")

    def _schedule_metadata_fetch(self, text: str) -> None:
        if self.worker and self.worker.isRunning():
            return
        value = text.strip().strip("\"'")
        if not is_youtube_video_url(value):
            self._metadata_timer.stop()
            self.media_info = None
            self.metadata_url = ""
            self.format_lookup.clear()
            self.start_button.setEnabled(False)
            self.metadata_label.setText(self.tr("metadata_wait"))
            self._populate_combos()
            self._update_format_detail()
            return
        if value != self.metadata_url:
            self.media_info = None
            self.format_lookup.clear()
            self.start_button.setEnabled(False)
            self.metadata_label.setText(self.tr("metadata_scanning"))
            self._populate_combos()
        self._metadata_timer.start()

    def _start_metadata_fetch(self) -> None:
        url = self.url_input.text().strip().strip("\"'")
        if not is_youtube_video_url(url):
            return
        if self.metadata_worker and self.metadata_worker.isRunning():
            return
        if self.media_info and self.metadata_url == url:
            return
        self.metadata_url = url
        if not self.media_info:
            self.video_quality_combo.setCurrentIndex(0)
            self.audio_quality_combo.setCurrentIndex(0)
        self.metadata_label.setText(self.tr("metadata_scanning"))
        self.status_label.setText(self.tr("metadata_scanning"))
        self.start_button.setEnabled(False)
        self.format_lookup.clear()
        self.metadata_worker = MetadataWorker(url)
        self.metadata_worker.loaded.connect(self._on_metadata_loaded)
        self.metadata_worker.failed.connect(self._on_metadata_failed)
        self.metadata_worker.finished.connect(self._on_metadata_worker_finished)
        self.metadata_worker.start()

    def _on_metadata_loaded(self, info: dict[str, Any]) -> None:
        current_url = self.url_input.text().strip().strip("\"'")
        if current_url != self.metadata_url:
            self._metadata_timer.start(150)
            return
        self.media_info = info
        title = str(info.get("title") or "YouTube video")
        duration = info.get("duration")
        duration_text = f" • {int(duration // 60)}:{int(duration % 60):02d}" if isinstance(duration, (int, float)) else ""
        raw_formats = info.get("formats") or []
        video_count = sum(1 for f in raw_formats if isinstance(f, dict) and is_video_format(f))
        audio_count = sum(1 for f in raw_formats if isinstance(f, dict) and is_audio_only_format(f))
        if self.language == "ar":
            self.metadata_label.setText(f"{title}{duration_text}  •  {video_count} صيغة فيديو  •  {audio_count} صيغة صوت")
        else:
            self.metadata_label.setText(f"{title}{duration_text}  •  {video_count} video formats  •  {audio_count} audio formats")
        self._populate_available_formats("video")
        self._populate_available_formats("audio")
        self.start_button.setEnabled(True)
        self.status_label.setText(self.tr("metadata_ready"))
        self._update_format_detail()

    def _on_metadata_failed(self, message: str) -> None:
        current_url = self.url_input.text().strip().strip("\"'")
        # Ignore a late failure for an older URL if the user has already pasted another one.
        if current_url != self.metadata_url:
            if current_url and is_youtube_video_url(current_url):
                self._metadata_timer.start(150)
            return
        self.media_info = None
        self.start_button.setEnabled(False)
        self.metadata_label.setText(self.tr("metadata_failed"))
        self.status_label.setText(self.tr("failed"))
        QMessageBox.warning(self, self.tr("error_title"), message)

    def _on_metadata_worker_finished(self) -> None:
        current_url = self.url_input.text().strip().strip("\"'")
        if current_url and current_url != self.metadata_url:
            self._metadata_timer.start(150)

    def _check_app_updates(self) -> None:
        if not getattr(sys, "frozen", False):
            QMessageBox.information(self, self.tr("notice_title"), self.tr("app_update_not_frozen"))
            return
        if self.worker and self.worker.isRunning():
            QMessageBox.information(self, self.tr("notice_title"), self.tr("busy"))
            return
        if self.app_update_check_worker and self.app_update_check_worker.isRunning():
            return
        if self.app_update_download_worker and self.app_update_download_worker.isRunning():
            return
        self.app_update_button.setEnabled(False)
        self.update_button.setEnabled(False)
        self.progress_bar.setRange(0, 0)
        self.progress_detail_label.setText("…")
        self.status_label.setText(self.tr("checking_app_updates"))
        self.app_update_check_worker = AppUpdateCheckWorker()
        self.app_update_check_worker.checked.connect(self._on_app_update_checked)
        self.app_update_check_worker.failed.connect(self._on_app_update_failed)
        self.app_update_check_worker.finished.connect(self._refresh_update_buttons)
        self.app_update_check_worker.start()

    def _on_app_update_checked(self, release: dict[str, Any]) -> None:
        self._pending_app_release = release
        current = release.get("current_version", APP_VERSION)
        latest = release.get("version", "unknown")
        published = str(release.get("published_at") or "unknown")
        if published != "unknown":
            published = published.replace("T", " ").replace("Z", " UTC")
        audit = (
            f"{self.tr('app_update_source')}\n"
            f"{self.tr('app_update_version').format(current, latest)}\n"
            f"Published: {published}\n"
            f"SHA-256: {release.get('sha256', 'unavailable')}\n"
            f"Package: {release.get('url', 'unavailable')}\n"
            f"Release notes: {release.get('release_url', 'unavailable')}"
        )
        if not release.get("update_available"):
            QMessageBox.information(
                self, self.tr("verification_title"), f"{self.tr('app_up_to_date')}\n\n{audit}"
            )
            self.status_label.setText(self.tr("ready"))
            return
        notes = str(release.get("notes") or "No release notes were supplied.").strip()
        answer = QMessageBox.question(
            self, self.tr("verification_title"),
            f"{self.tr('app_update_available')}\n\n{audit}\n\nRelease notes:\n{notes[:3000]}\n\n"
            f"{self.tr('app_update_confirm')}",
            QMessageBox.Yes | QMessageBox.No, QMessageBox.Yes,
        )
        if answer == QMessageBox.Yes:
            self._download_app_update(release)
        else:
            self.status_label.setText(self.tr("ready"))

    def _download_app_update(self, release: dict[str, Any]) -> None:
        self.app_update_button.setEnabled(False)
        self.update_button.setEnabled(False)
        self.status_label.setText(self.tr("downloading_app_update"))
        self.app_update_download_worker = AppUpdateDownloadWorker(release)
        self.app_update_download_worker.downloaded.connect(self._on_app_update_downloaded)
        self.app_update_download_worker.progress.connect(self._on_app_update_progress)
        self.app_update_download_worker.failed.connect(self._on_app_update_failed)
        self.app_update_download_worker.finished.connect(self._refresh_update_buttons)
        self.progress_bar.setRange(0, 100)
        self.progress_bar.setValue(0)
        self.progress_detail_label.setText("0%")
        self.app_update_download_worker.start()

    def _refresh_update_buttons(self) -> None:
        """Keep both updater controls locked while either update path is active."""
        workers = (
            self.app_update_check_worker,
            self.app_update_download_worker,
            self.update_worker,
            self.install_worker,
        )
        busy = any(worker is not None and worker.isRunning() for worker in workers)
        self.app_update_button.setEnabled(not busy)
        self.update_button.setEnabled(not busy)
        if not busy and self.progress_bar.minimum() == self.progress_bar.maximum():
            self.progress_bar.setRange(0, 100)
            self.progress_bar.setValue(0)
            self.progress_detail_label.setText("0%")

    def _on_app_update_progress(self, downloaded: int, total: int) -> None:
        if total <= 0:
            self.progress_bar.setRange(0, 0)
            self.progress_detail_label.setText(f"{downloaded / (1024 * 1024):.1f} MB")
            return
        percent = max(0, min(100, int(downloaded * 100 / total)))
        self.progress_bar.setRange(0, 100)
        self.progress_bar.setValue(percent)
        downloaded_mb = downloaded / (1024 * 1024)
        total_mb = total / (1024 * 1024)
        self.progress_detail_label.setText(
            self.tr("app_update_progress").format(percent, f"{downloaded_mb:.1f} MB", f"{total_mb:.1f} MB")
        )

    def _on_app_update_downloaded(self, archive_name: str) -> None:
        archive = Path(archive_name)
        answer = QMessageBox.question(
            self, self.tr("verification_title"),
            f"{self.tr('app_update_ready')}\n\n" + self.tr("app_update_install_prompt").format(
                self._pending_app_release.get('version', 'unknown') if self._pending_app_release else 'unknown',
                self._pending_app_release.get('sha256', 'unknown') if self._pending_app_release else 'unknown',
            ),
            QMessageBox.Yes | QMessageBox.No, QMessageBox.Yes,
        )
        if answer != QMessageBox.Yes:
            try:
                archive.unlink(missing_ok=True)
            except OSError:
                pass
            self.progress_bar.setRange(0, 100)
            self.progress_bar.setValue(0)
            self.progress_detail_label.setText("0%")
            self.status_label.setText(self.tr("ready"))
            return
        try:
            self._save_current_settings()
            launch_update_installer(archive, app_directory(), os.getpid())
            # Do not keep the installation directory as this process' working directory
            # while the external helper replaces the portable folder.
            try:
                os.chdir(Path.home())
            except OSError:
                pass
            self.status_label.setText(self.tr("downloading_app_update"))
            QApplication.quit()
        except Exception as exc:
            self._on_app_update_failed(str(exc))

    def _on_app_update_failed(self, message: str) -> None:
        self.progress_bar.setRange(0, 100)
        self.progress_bar.setValue(0)
        self.progress_detail_label.setText("0%")
        self.status_label.setText(self.tr("app_update_failed"))
        QMessageBox.critical(
            self, self.tr("error_title"), f"{self.tr('app_update_failed')}\n\n{message}"
        )

    def _refresh_engine_version(self) -> None:
        version = current_engine_version()
        self.engine_label.setText(self.tr("engine_version").format(version))
        self.engine_label.setToolTip(self.tr("release_source"))

    def _check_engine_updates(self) -> None:
        if self.worker and self.worker.isRunning():
            QMessageBox.information(self, self.tr("notice_title"), self.tr("busy"))
            return
        if self.update_worker and self.update_worker.isRunning():
            return
        self.update_button.setEnabled(False)
        self.app_update_button.setEnabled(False)
        self.status_label.setText(self.tr("checking_updates"))
        self.update_worker = UpdateCheckWorker()
        self.update_worker.checked.connect(self._on_update_checked)
        self.update_worker.failed.connect(self._on_update_failed)
        self.update_worker.finished.connect(self._refresh_update_buttons)
        self.update_worker.start()

    def _release_verification_text(self, release: dict[str, Any]) -> str:
        published_at = str(release.get("published_at") or "unknown")
        if published_at != "unknown":
            published_at = published_at.replace("T", " ").replace("Z", " UTC")
        return "\n".join([
            self.tr("stable_channel"),
            f"Version: {release.get('version', 'unknown')}",
            self.tr("published").format(published_at),
            self.tr("sha256").format(release.get("sha256", "unavailable")),
            self.tr("asset_url").format(release.get("url", "unavailable")),
            f"Release notes: {release.get('release_url', 'https://github.com/yt-dlp/yt-dlp/releases')}",
            "",
            self.tr("app_update_note"),
        ])

    def _on_update_checked(self, release: dict[str, Any]) -> None:
        current = release.get("current_version", "not found")
        latest = release.get("version", "unknown")
        self._latest_release = release
        audit = self._release_verification_text(release)
        if not release.get("update_available"):
            QMessageBox.information(
                self, self.tr("verification_title"),
                f"{self.tr('up_to_date')}\n\nCurrent: {current}\n\n{audit}",
            )
            self.status_label.setText(self.tr("metadata_ready") if self.media_info else self.tr("ready"))
            return
        answer = QMessageBox.question(
            self, self.tr("verification_title"),
            f"{self.tr('update_available')}\n\nCurrent: {current}\nLatest stable: {latest}\n\n"
            f"{self.tr('confirm_update')}\n\n{audit}",
            QMessageBox.Yes | QMessageBox.No, QMessageBox.Yes,
        )
        if answer == QMessageBox.Yes:
            self._install_engine_update(release)
        else:
            self.status_label.setText(self.tr("ready"))

    def _install_engine_update(self, release: dict[str, Any]) -> None:
        self.update_button.setEnabled(False)
        self.status_label.setText(self.tr("installing_update"))
        self.install_worker = UpdateInstallWorker(release)
        self.install_worker.installed.connect(self._on_engine_updated)
        self.install_worker.failed.connect(self._on_update_failed)
        self.install_worker.finished.connect(self._refresh_update_buttons)
        self.install_worker.start()

    def _on_engine_updated(self, version: str) -> None:
        self._refresh_engine_version()
        self.status_label.setText(self.tr("updated"))
        QMessageBox.information(
            self, self.tr("success_title"),
            f"{self.tr('updated')}\n\nVersion: {version}\n"
            f"{self.tr('sha256').format(self._latest_release.get('sha256', 'unavailable'))}\n\n"
            f"{self.tr('release_source')}\n{self._latest_release.get('release_url', '')}",
        )
        # Re-read formats using the new engine so the list reflects the new extractor.
        self.media_info = None
        if is_youtube_video_url(self.url_input.text().strip()):
            self._start_metadata_fetch()

    def _on_update_failed(self, message: str) -> None:
        self.status_label.setText(self.tr("update_failed"))
        QMessageBox.critical(self, self.tr("error_title"), f"{self.tr('update_failed')}\n\n{message}")

    def _toggle_language(self) -> None:
        self.language = "ar" if self.language == "en" else "en"
        self._retranslate()
        self._save_current_settings()

    def _paste_url(self) -> None:
        value = QApplication.clipboard().text().strip()
        if value:
            self.url_input.setText(value)
            self.url_input.setFocus()

    def _choose_folder(self) -> None:
        selected = QFileDialog.getExistingDirectory(self, self.tr("folder_title"), str(self.download_dir))
        if selected:
            self.download_dir = Path(selected)
            self.folder_path_label.setText(str(self.download_dir))
            self._save_current_settings()

    def _open_folder(self) -> None:
        self.download_dir.mkdir(parents=True, exist_ok=True)
        try:
            if sys.platform == "win32":
                os.startfile(str(self.download_dir))  # type: ignore[attr-defined]
            elif sys.platform == "darwin":
                import subprocess
                subprocess.Popen(["open", str(self.download_dir)])
            else:
                import subprocess
                subprocess.Popen(["xdg-open", str(self.download_dir)])
        except Exception:
            QMessageBox.warning(self, self.tr("error_title"), self.tr("open_folder_error"))

    def _load_history(self) -> None:
        try:
            data = json.loads((app_directory() / "history.json").read_text(encoding="utf-8"))
            if isinstance(data, list):
                self.history = [str(item) for item in data[:8]]
        except (OSError, json.JSONDecodeError):
            self.history = []
        self._render_history()

    def _render_history(self) -> None:
        self.history_list.clear()
        if not self.history:
            self.history_list.addItem("—")
        else:
            for item in self.history[:8]:
                self.history_list.addItem(QListWidgetItem(item))

    def _add_history(self, title: str) -> None:
        from datetime import datetime
        stamp = datetime.now().strftime("%Y-%m-%d %H:%M")
        mode = self.tr("video") if self.video_button.isChecked() else self.tr("audio")
        self.history.insert(0, f"{stamp}  •  {mode}  •  {title}")
        self.history = self.history[:8]
        try:
            (app_directory() / "history.json").write_text(
                json.dumps(self.history, ensure_ascii=False, indent=2), encoding="utf-8"
            )
        except OSError:
            pass
        self._render_history()

    def _refresh_ffmpeg_status(self) -> None:
        ffmpeg_detected = self._ffmpeg_available()
        deno_detected = ((app_directory() / "deno.exe").exists()
                         or (app_directory() / "tools" / "deno.exe").exists()
                         or shutil.which("deno") is not None)
        ffmpeg_text = self.tr("ffmpeg_ok") if ffmpeg_detected else self.tr("ffmpeg_missing")
        deno_text = self.tr("deno_ok") if deno_detected else self.tr("deno_missing")
        self.ffmpeg_label.setText(f"{ffmpeg_text}  •  {deno_text}")
        self.ffmpeg_label.setStyleSheet("color: #78c99a;" if ffmpeg_detected and deno_detected else "color: #d9a45e;")
        self._update_format_detail()

    def _start_download(self) -> None:
        if self.worker and self.worker.isRunning():
            QMessageBox.information(self, self.tr("notice_title"), self.tr("busy"))
            return
        url = self.url_input.text().strip().strip("\"'")
        if not is_youtube_video_url(url):
            QMessageBox.warning(self, self.tr("error_title"), self.tr("bad_url"))
            self.url_input.setFocus()
            return
        if not self.media_info or self.metadata_url != url:
            self._start_metadata_fetch()
            QMessageBox.information(self, self.tr("notice_title"), self.tr("metadata_scanning"))
            return

        try:
            self.download_dir.mkdir(parents=True, exist_ok=True)
        except OSError as exc:
            QMessageBox.critical(self, self.tr("error_title"), str(exc))
            return

        self._save_current_settings()
        options = self._current_settings()
        mode = options["mode"]
        combo = self.video_quality_combo if mode == "video" else self.audio_quality_combo
        selected = combo.currentData() or ("auto_stable" if mode == "video" else "auto")
        selected_info = self.format_lookup.get(str(selected), {}) 
        if mode == "video":
            max_height = int(selected.split(":", 1)[1]) if str(selected).startswith("height:") else None
            video_candidates = [
                item for item in (self.media_info.get("formats") or [])
                if isinstance(item, dict) and is_video_format(item)
                and (max_height is None or int(item.get("height") or 0) == max_height)
            ]
            stability = options.get("video_stability", "stable")
            if stability == "stable":
                video_candidates = [item for item in video_candidates if is_stable_video_format(item)]
                if not video_candidates:
                    QMessageBox.warning(self, self.tr("error_title"), self.tr("no_stable_formats"))
                    return
            if not self._ffmpeg_available() and not any(
                str(item.get("acodec") or "none").lower() != "none" for item in video_candidates
            ):
                message = self.tr("stable_needs_ffmpeg") if stability == "stable" else self.tr("ffmpeg_needed")
                QMessageBox.warning(self, self.tr("error_title"), message + "\n\n" + self.tr("ffmpeg_help"))
                return
        if mode == "audio" and selected_info and str(selected_info.get("ext") or "").lower() != str(options.get("audio_format", "mp3")).lower() and not self._ffmpeg_available():
            QMessageBox.warning(self, self.tr("error_title"), self.tr("missing_ffmpeg") + "\n\n" + self.tr("ffmpeg_help"))
            return
        if not engine_command():
            QMessageBox.critical(self, self.tr("error_title"), self.tr("no_engine"))
            return

        options["selected_format"] = selected
        options["selected_format_info"] = selected_info
        self.worker = DownloadWorker(url, options, self.language, str(self.media_info.get("title") or "YouTube video"))
        self.worker.progress.connect(self._on_progress)
        self.worker.status.connect(self.status_label.setText)
        self.worker.succeeded.connect(self._on_success)
        self.worker.failed.connect(self._on_failure)
        self.worker.cancelled.connect(self._on_cancelled)
        self.worker.finished.connect(self._on_worker_finished)
        self.start_button.setEnabled(False)
        self.cancel_button.setEnabled(True)
        self.progress_bar.setValue(0)
        self.progress_detail_label.setText("0%")
        self.status_label.setText(self.tr("starting"))
        self.worker.start()

    def _cancel_download(self) -> None:
        if self.worker and self.worker.isRunning():
            self.cancel_button.setEnabled(False)
            self.status_label.setText(self.tr("waiting"))
            self.worker.request_cancel()

    def _on_progress(self, percent: int, detail: str) -> None:
        self.progress_bar.setValue(percent)
        self.progress_detail_label.setText(detail)
        if percent < 100 and not (self.worker and self.worker.isFinished()):
            self.status_label.setText(self.tr("downloading"))

    def _on_success(self, directory: str, title: str) -> None:
        self._add_history(title)
        self.status_label.setText(self.tr("success"))
        self.progress_bar.setValue(100)
        self.progress_detail_label.setText("100%")
        # Keep the completion message concise; exact final filename can vary after remuxing.
        QMessageBox.information(self, self.tr("success_title"), f"{self.tr('success')}\n\n{directory}")

    def _on_failure(self, message: str) -> None:
        self.status_label.setText(self.tr("failed"))
        extra = ""
        lower = message.lower()
        if "ffmpeg" in lower or "ffprobe" in lower:
            extra = "\n\n" + self.tr("missing_ffmpeg") + "\n" + self.tr("ffmpeg_help")
        elif "deno" in lower or "javascript runtime" in lower or "js runtime" in lower:
            extra = "\n\n" + self.tr("deno_missing") + "\n" + self.tr("deno_help")
        QMessageBox.critical(self, self.tr("error_title"), f"{message}{extra}")

    def _on_cancelled(self) -> None:
        self.status_label.setText(self.tr("cancelled"))

    def _on_worker_finished(self) -> None:
        self.start_button.setEnabled(bool(self.media_info) and self.metadata_url == self.url_input.text().strip().strip("\"'"))
        self.cancel_button.setEnabled(False)
        self._refresh_ffmpeg_status()
        if self._close_after_cancel:
            self._close_after_cancel = False
            self.close()

    def closeEvent(self, event: Any) -> None:
        if self.worker and self.worker.isRunning():
            answer = QMessageBox.question(
                self,
                self.tr("notice_title"),
                self.tr("busy") + "\n\n" + self.tr("cancel") + "?",
                QMessageBox.Yes | QMessageBox.No,
                QMessageBox.No,
            )
            if answer == QMessageBox.Yes:
                self._close_after_cancel = True
                self.worker.request_cancel()
                self.status_label.setText(self.tr("waiting"))
                event.ignore()
                return
            event.ignore()
            return
        self._save_current_settings()
        event.accept()


def main() -> int:
    app = QApplication(sys.argv)
    app.setApplicationName(APP_NAME)
    app.setOrganizationName("YTDownloaderPro")
    app.setFont(QFont("Segoe UI", 10))
    window = MainWindow()
    window.show()
    return app.exec()


if __name__ == "__main__":
    raise SystemExit(main())
