# YT Downloader Pro

Windows 10 / 11 x64 portable desktop application.

## Version 1.4.0 — development branch
The updated release is prepared on `feature/ui-resolution-redesign-1.4.0`; v1.3.0 remains the current published release until the Windows build and tests pass.

## What's changing
- Refreshed dark navy / indigo interface with card, button, input, and dropdown hover states.
- The video quality menu now shows Best available and only resolutions detected for the current video (for example 1080p and 720p).
- A separate preference lets you choose Compatible H.264 / MP4 or All formats (including HLS / DASH).
- Resolution selection and format preference are independent.
- Existing bilingual UI, audio mode, settings, progress display, history, stable yt-dlp updater, and app self-updater are preserved.

## Source and build
The editable Python source is in `app-src/`. GitHub Actions verifies the source layout, installs dependencies, runs tests, downloads and verifies the official stable yt-dlp binary, builds the Windows Portable ZIP, and publishes a release only from a matching `vX.Y.Z` tag or a manual release run.

## Responsible use
Only download videos you own or are authorized to download. DRM and access restrictions are not bypassed.
