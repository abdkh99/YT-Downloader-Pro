# YT Downloader Pro

Public source repository for the Windows portable desktop app.

## Current source package

The complete 1.3.0 project source is stored in `YTDownloaderPro_1.3.0_SelfUpdate_Source.zip`. Extract it to work with the Python source files, tests, and local Windows build script.

## Automated Windows builds

GitHub Actions runs on version tags matching `vX.Y.Z` and can also be started manually from **Actions → Build and publish Windows Portable**.

The release workflow:
1. Extracts the source package.
2. Installs Python dependencies and Deno.
3. Runs the unit tests.
4. Downloads the official stable yt-dlp Windows binary and verifies its SHA-256.
5. Builds the one-folder Windows portable app.
6. Publishes `YTDownloaderPro_Portable.zip` and its SHA-256 checksum as a GitHub Release.

## Publishing a new stable app version

1. Update `APP_VERSION` in `version.py` inside the source package.
2. Update `RELEASE_NOTES.md`.
3. Rebuild and replace the source package in this repository.
4. Push a tag that exactly matches the version, for example `v1.3.1`.

The app's **Update app** action checks the latest stable GitHub Release in this repository, verifies the package checksum, validates the ZIP, then installs it with a backup/rollback step. The app updater accepts stable releases only.

## Notes

- Repository: `abdkh99/YT-Downloader-Pro`
- Windows 10/11 x64
- Only content you own or are authorized to download should be downloaded.
- This tool does not bypass DRM or access restrictions.
