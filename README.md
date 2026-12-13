# YT Downloader Pro

Windows 10 / 11 x64 portable desktop application.

## Version 1.4.2 — development branch
This branch contains updater reliability fixes and clearer per-video resolution selection. The Windows build and test workflow must pass before publishing the stable release.

## What's included
- Refreshed dark navy / indigo interface with card, button, input, and dropdown hover states.
- The video quality menu now shows Best available and only resolutions detected for the current video (for example 1080p and 720p).
- A separate preference lets you choose Compatible H.264 / MP4 or All formats (including HLS / DASH); the compatibility explanation is not presented as an internet-stability guarantee.
- App updates retry transient timeouts, show byte progress, and verify SHA-256 and ZIP structure before installation.
- Resolution selection and format preference are independent.
- Existing bilingual UI, audio mode, settings, progress display, history, stable yt-dlp updater, and app self-updater are preserved.

## Source and build
The editable Python source is in `app-src/`. GitHub Actions verifies the source layout, installs dependencies, runs tests, downloads and verifies the official stable yt-dlp binary, builds the Windows Portable ZIP, and publishes a release only from a matching `vX.Y.Z` tag or a manual release run.

## Responsible use
Only download videos you own or are authorized to download. DRM and access restrictions are not bypassed.
