# YT Downloader Pro

Windows 10 / 11 x64 portable desktop downloader built with Python, PySide6, yt-dlp, and FFmpeg.

## 1.4.0 features
- Arabic / English interface with a refreshed dark UI and visible hover states.
- Paste a single YouTube video URL; playlists are disabled.
- Choose Best available or an actual resolution detected for that video (for example 1080p or 720p).
- Choose Compatible H.264 / MP4 or All formats (including HLS / DASH).
- Audio-only downloads with source-quality selection and MP3 / M4A / WAV output.
- Live download progress, speed, ETA, compatibility notes, and recent downloads.
- Separate official stable yt-dlp engine updates from YT Downloader Pro app updates.

## Build from source
1. Install Python 3.12 and Deno 2.x.
2. Install FFmpeg to merge separate video and audio streams or convert audio.
3. Run `build_windows.bat` on Windows.
4. The portable folder is written to `dist\YTDownloaderPro\`.

## Compatibility note
Compatible mode prefers direct H.264 / MP4 formats. It does not guarantee network stability. All formats exposes additional formats, which may include HLS / DASH streams or codecs with varying player support. Separate audio and video streams need FFmpeg.

## Use responsibly
Only download videos you own or are authorized to download. This tool does not bypass DRM or access restrictions.
