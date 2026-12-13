"""Verified self-update support for the portable Windows application.

Only stable GitHub Releases from the project's own repository are accepted.
The downloaded ZIP is SHA-256 checked and inspected before an external
PowerShell helper replaces the running one-folder installation.
"""
from __future__ import annotations

import hashlib
import json
import os
import re
import socket
import subprocess
import tempfile
import time
import urllib.error
import urllib.request
import zipfile
from pathlib import Path, PurePosixPath
from typing import Any, Callable

from version import APP_VERSION, GITHUB_REPOSITORY

API_URL = f"https://api.github.com/repos/{GITHUB_REPOSITORY}/releases/latest"
ASSET_NAME = "YTDownloaderPro_Portable.zip"
CHECKSUM_NAME = ASSET_NAME + ".sha256"
USER_AGENT = f"YTDownloaderPro/{APP_VERSION}"


def _request(url: str, timeout: int = 45, retries: int = 3) -> bytes:
    """Fetch a small GitHub response with bounded retries for transient network failures."""
    request = urllib.request.Request(
        url,
        headers={
            "User-Agent": USER_AGENT,
            "Accept": "application/vnd.github+json",
            "X-GitHub-Api-Version": "2022-11-28",
        },
    )
    last_error: Exception | None = None
    for attempt in range(max(1, retries)):
        try:
            with urllib.request.urlopen(request, timeout=timeout) as response:
                return response.read()
        except urllib.error.HTTPError as exc:
            if exc.code not in {408, 429, 500, 502, 503, 504}:
                raise RuntimeError(f"GitHub returned HTTP {exc.code}: {exc.reason}") from exc
            last_error = exc
        except (urllib.error.URLError, TimeoutError, socket.timeout, ConnectionError, OSError) as exc:
            last_error = exc

        if attempt + 1 < max(1, retries):
            time.sleep(min(2 ** attempt, 4))

    detail = str(last_error or "unknown network error")
    if isinstance(last_error, (TimeoutError, socket.timeout)):
        detail = "the server did not respond before the timeout"
    raise RuntimeError(
        f"Could not read the GitHub release information after {max(1, retries)} attempts: {detail}. "
        "Check your internet connection and try again."
    ) from last_error


def version_tuple(value: str) -> tuple[int, ...]:
    """Parse a stable x.y.z version; reject non-numeric/pre-release strings."""
    match = re.fullmatch(r"v?(\d+)\.(\d+)\.(\d+)", value.strip())
    if not match:
        raise ValueError(f"Unsupported stable application version: {value!r}")
    return tuple(int(part) for part in match.groups())


def is_newer(candidate: str, current: str = APP_VERSION) -> bool:
    return version_tuple(candidate) > version_tuple(current)


def check_latest_app_release() -> dict[str, Any]:
    """Read latest stable release metadata and its expected SHA-256 checksum."""
    try:
        payload = json.loads(_request(API_URL, timeout=45, retries=3).decode("utf-8"))
    except (UnicodeDecodeError, json.JSONDecodeError) as exc:
        raise RuntimeError("GitHub returned invalid release metadata. Please try again later.") from exc
    if payload.get("draft") or payload.get("prerelease"):
        raise RuntimeError("The app update endpoint returned a draft or prerelease; update rejected.")

    tag = str(payload.get("tag_name", "")).strip()
    version = tag.removeprefix("v")
    version_tuple(version)  # strict stable x.y.z validation

    assets = payload.get("assets") or []
    archive = next((a for a in assets if a.get("name") == ASSET_NAME), None)
    checksum_asset = next((a for a in assets if a.get("name") == CHECKSUM_NAME), None)
    if not archive or not archive.get("browser_download_url"):
        raise RuntimeError(f"The stable release does not contain {ASSET_NAME}.")

    digest = str(archive.get("digest") or "").strip().lower()
    if digest.startswith("sha256:"):
        sha256 = digest.split(":", 1)[1]
    else:
        if not checksum_asset or not checksum_asset.get("browser_download_url"):
            raise RuntimeError(f"The release is missing {CHECKSUM_NAME}.")
        checksum_text = _request(checksum_asset["browser_download_url"], timeout=45, retries=3).decode("utf-8", errors="strict")
        match = re.search(r"\b([0-9a-fA-F]{64})\b", checksum_text)
        if not match:
            raise RuntimeError("The release checksum file does not contain a valid SHA-256 digest.")
        sha256 = match.group(1).lower()

    if not re.fullmatch(r"[0-9a-f]{64}", sha256):
        raise RuntimeError("The release contains an invalid SHA-256 digest.")

    return {
        "version": version,
        "tag": tag,
        "published_at": payload.get("published_at", ""),
        "release_url": payload.get("html_url", f"https://github.com/{GITHUB_REPOSITORY}/releases"),
        "notes": payload.get("body", ""),
        "url": archive["browser_download_url"],
        "sha256": sha256,
        "asset_name": ASSET_NAME,
        "size": int(archive.get("size") or 0),
        "current_version": APP_VERSION,
        "update_available": is_newer(version),
    }


def _validate_archive(path: Path) -> None:
    """Reject corrupt archives, path traversal, symlinks, and packages without the app."""
    try:
        with zipfile.ZipFile(path) as archive:
            members = archive.infolist()
            if not members:
                raise RuntimeError("The app update archive is empty.")
            names: set[str] = set()
            for member in members:
                name = member.filename.replace("\\", "/")
                parsed = PurePosixPath(name)
                if parsed.is_absolute() or ".." in parsed.parts or re.match(r"^[A-Za-z]:", name):
                    raise RuntimeError("The update archive contains an unsafe file path.")
                # Disallow Unix symbolic links in ZIP metadata.
                mode = (member.external_attr >> 16) & 0o170000
                if mode == 0o120000:
                    raise RuntimeError("The update archive contains an unexpected symbolic link.")
                names.add(name.lstrip("./"))
            if "YTDownloaderPro.exe" not in names:
                raise RuntimeError("The archive does not contain YTDownloaderPro.exe at its root.")
            bad_member = archive.testzip()
            if bad_member:
                raise RuntimeError(f"The update archive contains a damaged file: {bad_member}")
    except zipfile.BadZipFile as exc:
        raise RuntimeError("The downloaded app update is not a valid ZIP archive.") from exc


def download_verified_app_update(
    release: dict[str, Any],
    progress_callback: Callable[[int, int], None] | None = None,
) -> Path:
    """Download to the user's local cache, retry transient timeouts, then verify the exact release hash."""
    base = Path(os.environ.get("LOCALAPPDATA", Path.home() / "AppData" / "Local"))
    cache = base / "YTDownloaderPro" / "updates"
    cache.mkdir(parents=True, exist_ok=True)
    destination = cache / f"YTDownloaderPro-{release['version']}.zip"
    temporary = destination.with_suffix(destination.suffix + ".part")
    expected_size = int(release.get("size") or 0)
    last_error: Exception | None = None
    downloaded_ok = False

    for attempt in range(3):
        temporary.unlink(missing_ok=True)
        downloaded = 0
        try:
            request = urllib.request.Request(
                release["url"],
                headers={"User-Agent": USER_AGENT, "Accept": "application/octet-stream"},
            )
            with urllib.request.urlopen(request, timeout=240) as response:
                try:
                    total = int(response.headers.get("Content-Length") or expected_size)
                except (TypeError, ValueError):
                    total = expected_size
                if progress_callback:
                    progress_callback(0, max(0, total))
                with temporary.open("wb") as output:
                    while True:
                        chunk = response.read(1024 * 1024)
                        if not chunk:
                            break
                        output.write(chunk)
                        downloaded += len(chunk)
                        if progress_callback:
                            progress_callback(downloaded, max(0, total))
            if total > 0 and downloaded != total:
                raise TimeoutError(
                    f"The server closed the connection early ({downloaded} of {total} bytes received)."
                )
            downloaded_ok = True
            break
        except urllib.error.HTTPError as exc:
            if exc.code not in {408, 429, 500, 502, 503, 504}:
                raise RuntimeError(f"App update download returned HTTP {exc.code}: {exc.reason}") from exc
            last_error = exc
        except (urllib.error.URLError, TimeoutError, socket.timeout, ConnectionError, OSError) as exc:
            last_error = exc

        temporary.unlink(missing_ok=True)
        if attempt < 2:
            if progress_callback:
                progress_callback(0, max(0, expected_size))
            time.sleep(min(2 ** attempt, 4))

    if not downloaded_ok:
        detail = str(last_error or "unknown download error")
        if isinstance(last_error, (TimeoutError, socket.timeout)):
            detail = "the package download timed out"
        raise RuntimeError(
            f"Could not download the app update after 3 attempts: {detail}. "
            "The installed application was not changed; check your connection and retry."
        ) from last_error

    try:
        digest = hashlib.sha256()
        with temporary.open("rb") as source:
            for chunk in iter(lambda: source.read(1024 * 1024), b""):
                digest.update(chunk)
        actual = digest.hexdigest().lower()
        if actual != str(release["sha256"]).lower():
            raise RuntimeError("App update SHA-256 verification failed. The package was rejected.")
        if temporary.stat().st_size < 100_000:
            raise RuntimeError("The app update package is unexpectedly small.")
        _validate_archive(temporary)
        temporary.replace(destination)
        return destination
    finally:
        temporary.unlink(missing_ok=True)


POWERSHELL_INSTALLER = r'''param(
    [Parameter(Mandatory=$true)][int]$WaitPid,
    [Parameter(Mandatory=$true)][string]$InstallDir,
    [Parameter(Mandatory=$true)][string]$ZipPath,
    [Parameter(Mandatory=$true)][string]$AppExe
)
$ErrorActionPreference = 'Stop'
$logRoot = Join-Path $env:LOCALAPPDATA 'YTDownloaderPro'
New-Item -ItemType Directory -Force -Path $logRoot | Out-Null
$logFile = Join-Path $logRoot 'app-update.log'
function Write-Log([string]$Message) { Add-Content -Path $logFile -Value ((Get-Date -Format o) + ' ' + $Message) }
$stage = $InstallDir + '.staging-' + [guid]::NewGuid().ToString('N')
$backup = $InstallDir + '.backup-' + (Get-Date -Format 'yyyyMMdd-HHmmss')
$movedOld = $false
try {
    Write-Log 'Waiting for the application to exit.'
    try { Wait-Process -Id $WaitPid -Timeout 120 -ErrorAction Stop } catch { }
    if (Get-Process -Id $WaitPid -ErrorAction SilentlyContinue) { throw 'The application did not close in time.' }
    New-Item -ItemType Directory -Force -Path $stage | Out-Null
    Expand-Archive -LiteralPath $ZipPath -DestinationPath $stage -Force
    if (-not (Test-Path (Join-Path $stage $AppExe) -PathType Leaf)) { throw 'The new package is missing the application executable.' }

    # Preserve user data and optional tools across updates.
    foreach ($item in @('settings.json', 'updates', 'tools')) {
        $source = Join-Path $InstallDir $item
        if (Test-Path $source) {
            Copy-Item -LiteralPath $source -Destination (Join-Path $stage $item) -Recurse -Force
        }
    }

    Write-Log 'Creating rollback backup.'
    Move-Item -LiteralPath $InstallDir -Destination $backup
    $movedOld = $true
    try {
        Move-Item -LiteralPath $stage -Destination $InstallDir
    } catch {
        if (Test-Path $InstallDir) { Remove-Item -LiteralPath $InstallDir -Recurse -Force }
        Move-Item -LiteralPath $backup -Destination $InstallDir
        $movedOld = $false
        throw
    }
    Write-Log 'Update installed. Restarting application.'
    Remove-Item -LiteralPath $ZipPath -Force -ErrorAction SilentlyContinue
    Start-Process -FilePath (Join-Path $InstallDir $AppExe) -WorkingDirectory $InstallDir
    Write-Log ('Previous version backup: ' + $backup)
} catch {
    $errorMessage = $_.Exception.Message
    Write-Log ('UPDATE FAILED: ' + $errorMessage)
    try {
        if ($movedOld -and (Test-Path $backup)) {
            if (Test-Path $InstallDir) {
                Remove-Item -LiteralPath $InstallDir -Recurse -Force
            }
            Move-Item -LiteralPath $backup -Destination $InstallDir
            $movedOld = $false
            Write-Log 'Previous application restored after update failure.'
        }
    } catch {
        Write-Log ('ROLLBACK FAILED: ' + $_.Exception.Message)
    }
    if (Test-Path $stage) {
        Remove-Item -LiteralPath $stage -Recurse -Force -ErrorAction SilentlyContinue
    }
    try {
        Add-Type -AssemblyName System.Windows.Forms -ErrorAction Stop
        $nl = [Environment]::NewLine
        $message = 'The application update failed.' + $nl + $nl + $errorMessage + $nl + $nl + 'The previous version was restored when possible.' + $nl + $nl + 'Update log: ' + $logFile
        [System.Windows.Forms.MessageBox]::Show(
            $message,
            'YT Downloader Pro - Update failed',
            [System.Windows.Forms.MessageBoxButtons]::OK,
            [System.Windows.Forms.MessageBoxIcon]::Error
        ) | Out-Null
    } catch {
        Write-Log ('Could not display the update error dialog: ' + $_.Exception.Message)
    }
    exit 1
}
'''


def _is_windows() -> bool:
    return os.name == "nt"


def launch_update_installer(archive_path: Path, install_dir: Path, wait_pid: int, app_exe: str = "YTDownloaderPro.exe") -> None:
    """Launch an external helper that waits for this process and applies the update."""
    if not _is_windows():
        raise RuntimeError("Self-updating the portable app is supported only on Windows.")
    script_dir = Path(os.environ.get("LOCALAPPDATA", Path.home() / "AppData" / "Local")) / "YTDownloaderPro" / "updates"
    script_dir.mkdir(parents=True, exist_ok=True)
    script_path = script_dir / "apply_app_update.ps1"
    script_path.write_text(POWERSHELL_INSTALLER, encoding="utf-8-sig")
    powershell = os.environ.get("SystemRoot", r"C:\Windows") + r"\System32\WindowsPowerShell\v1.0\powershell.exe"
    command = [
        powershell, "-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", str(script_path),
        "-WaitPid", str(wait_pid), "-InstallDir", str(install_dir), "-ZipPath", str(archive_path), "-AppExe", app_exe,
    ]
    flags = getattr(subprocess, "DETACHED_PROCESS", 0) | getattr(subprocess, "CREATE_NO_WINDOW", 0)
    # The helper must never inherit the application's install directory as its
    # working directory: it has to rename that directory during installation.
    subprocess.Popen(
        command,
        cwd=str(script_dir),
        stdin=subprocess.DEVNULL,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
        close_fds=True,
        creationflags=flags,
    )
