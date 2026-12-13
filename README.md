# YT Downloader Pro

Windows 10 / 11 x64 portable desktop application.

## Version 1.4.0 — development branch
The updated release is being prepared on `feature/ui-resolution-redesign-1.4.0`; the current published release remains v1.3.0 until the new Windows build passes.

## What's changing
- Refreshed dark navy / indigo interface with card, button, input, and dropdown hover states.
- The video quality menu now shows Best available and only resolutions detected for the current video (for example 1080p and 720p).
- A separate preference lets you choose Compatible H.264 / MP4 or All formats (including HLS / DASH).
- Resolution controls are independent of compatibility preference.
- Existing bilingual UI, audio mode, settings, progress display, history, yt-dlp updater, and app self-updater are preserved.

## Build
GitHub Actions verifies the source archive SHA-256, runs unit tests on Windows, downloads and verifies the official stable yt-dlp binary, and builds the Portable ZIP. A release is published only from a matching `vX.Y.Z` tag or a manual release run.

## Responsible use
Only download videos you own or are authorized to download. DRM and access restrictions are not bypassed.
