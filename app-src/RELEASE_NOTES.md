# YT Downloader Pro 1.4.0

## What's new
- Redesigned the dark interface with a deeper navy / indigo palette, cleaner cards, and visible hover, focus, and pressed states.
- Replaced raw video-format entries with a clear resolution selector: Best available plus only the resolutions detected for the current video (such as 1080p or 720p).
- Added a separate format preference: Compatible H.264 / MP4 or All formats, including HLS / DASH.
- A selected resolution is an exact target height; the app does not silently substitute a lower resolution.
- Compatibility information is shown separately from resolution so codec/player compatibility is not confused with internet stability.
- Preserved Arabic / English, audio downloads, settings, progress reporting, download history, yt-dlp stable updates, and application self-updates.
- Migrates existing 1.3.0 saved video-quality settings.

## Important notes
- A resolution appears only when the current video's metadata reports formats at that height.
- Compatible mode prefers direct H.264 / MP4 streams. It does not guarantee a stable internet connection.
- Separate video/audio streams require FFmpeg. Without FFmpeg, the app uses a progressive stream where possible or explains what is missing.
- All formats may include HLS / DASH streams or codecs with varying device compatibility.
- Download only content you own or are authorized to download. DRM and access restrictions are not bypassed.

# YT Downloader Pro 1.4.1

## Self-update reliability fixes
- Launches the external Windows installer from the per-user update cache, never from inside the application folder that it must replace.
- Keeps installer standard handles detached from the closing GUI process.
- Shows a Windows error dialog if the background installation fails and includes the log location.
- Attempts to restore the previous application folder if installing or restarting the new executable fails.
- Adds automated tests for the updater process working directory and failure-reporting safeguards.


# YT Downloader Pro 1.4.2

## Update reliability
- Adds bounded retries with exponential backoff for transient GitHub API and release-download timeouts.
- Raises the large portable ZIP read timeout from 120 to 240 seconds and reports actionable network errors after retries.
- Streams download progress to the application progress bar and verifies the final SHA-256 and ZIP contents before installing.
- Removes partial downloads after failures; the installed application remains untouched until the verified external installer is started.

## Video quality and interface
- Keeps resolution choices disabled until a video URL has been scanned; the selector lists only heights available in that video.
- Explains per-resolution options as direct MP4, FFmpeg merge, or other formats in both Arabic and English.
- Clears stale resolutions immediately when the user changes the URL.
- Makes the format detail preview use the exact selected resolution, matching the download selector.
- Clarifies that H.264 / MP4 is a playback-compatibility preference, not a promise of network stability.
