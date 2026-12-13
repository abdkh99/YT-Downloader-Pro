# YT Downloader Pro

Public source repository for the Windows portable desktop app.

## Source package

Download or inspect `YTDownloaderPro_1.3.0_SelfUpdate_Source.zip` in the repository root. It contains the full Python project, UI, downloader integration, updater, tests, and Windows build script. Its SHA-256 is checked by the release workflow before extraction.

## Automated Windows builds

GitHub Actions runs on version tags matching `vX.Y.Z` and can also be started manually from **Actions → Build and publish Windows Portable**.

The release workflow:
1. Checks the source ZIP against its pinned SHA-256.
2. Installs Python dependencies and Deno.
3. Runs the unit tests.
4. Downloads the official stable yt-dlp Windows binary and verifies its SHA-256.
5. Builds the Windows portable folder and ZIP.
6. Publishes `YTDownloaderPro_Portable.zip` and its SHA-256 checksum as a GitHub Release.

## Publishing a new stable app version

1. Download and extract the source ZIP.
2. Update `APP_VERSION` in `version.py`.
3. Update `RELEASE_NOTES.md`.
4. Build a fresh source ZIP, upload it to the repository root replacing the previous ZIP, and update the source SHA-256 in the workflow.
5. Push a tag that exactly matches the version, for example `v1.3.1`.

The app's **Update app** action checks the latest stable GitHub Release in this repository, verifies the portable package checksum, validates the ZIP, then installs it with a backup/rollback step. The app updater accepts stable releases only.

## Releases and artifacts

- Repository: `abdkh99/YT-Downloader-Pro`
- Windows 10/11 x64
- GitHub Actions build artifacts are available for 30 days.
- Stable GitHub Releases are persistent and are the source used by the app updater.

## Use

Only download videos you own or are authorized to download. This tool does not bypass DRM or access restrictions.
