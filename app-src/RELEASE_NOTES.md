# YT Downloader Pro 1.4.0

## What's new
- Redesigned the dark interface with a deeper navy / indigo palette, cleaner cards, and visible hover, focus, and pressed states.
- Replaced raw video-format entries with a clear resolution selector: Best available plus only the resolutions detected for the current video (such as 1080p or 720p).
- Added a separate format preference: Compatible H.264 / MP4 or All formats, including HLS / DASH.
- The selected resolution is a maximum height; yt-dlp picks the best available video and audio streams up to that limit.
- Compatibility information is shown separately from resolution so codec/player compatibility is not confused with internet stability.
- Preserved Arabic / English, audio downloads, settings, progress reporting, download history, yt-dlp stable updates, and application self-updates.
- Migrates existing 1.3.0 saved video-quality settings.

## Important notes
- A resolution appears only when the current video's metadata reports formats at that height.
- Compatible mode prefers direct H.264 / MP4 streams. It does not guarantee a stable internet connection.
- Separate video/audio streams require FFmpeg. Without FFmpeg, the app uses a progressive stream where possible or explains what is missing.
- All formats may include HLS / DASH streams or codecs with varying device compatibility.
- Download only content you own or are authorized to download. DRM and access restrictions are not bypassed.
