"""Verified yt-dlp stable-channel updater (official GitHub releases only)."""
from __future__ import annotations

import hashlib
import json
import re
import subprocess
import urllib.error
import urllib.request
from pathlib import Path
from typing import Any

from version import APP_VERSION

API_URL = "https://api.github.com/repos/yt-dlp/yt-dlp/releases/latest"
USER_AGENT = f"YTDownloaderPro/{APP_VERSION} (+https://github.com/yt-dlp/yt-dlp)"


def _request(url: str, timeout: int = 30) -> bytes:
    request = urllib.request.Request(
        url,
        headers={
            "User-Agent": USER_AGENT,
            "Accept": "application/vnd.github+json",
            "X-GitHub-Api-Version": "2022-11-28",
        },
    )
    with urllib.request.urlopen(request, timeout=timeout) as response:
        return response.read()


def check_latest_stable() -> dict[str, Any]:
    """Return the latest non-prerelease GitHub release and trusted binary digest."""
    payload = json.loads(_request(API_URL).decode("utf-8"))
    if payload.get("draft") or payload.get("prerelease"):
        raise RuntimeError("The official latest-release endpoint returned a draft/prerelease.")

    tag = str(payload.get("tag_name", "")).strip()
    if not tag:
        raise RuntimeError("GitHub did not provide a release tag.")

    assets = payload.get("assets") or []
    exe_asset = next((a for a in assets if a.get("name", "").lower() == "yt-dlp.exe"), None)
    sums_asset = next((a for a in assets if a.get("name", "").upper() == "SHA2-256SUMS"), None)
    if not exe_asset or not exe_asset.get("browser_download_url"):
        raise RuntimeError("The official stable release has no yt-dlp.exe asset.")

    digest = exe_asset.get("digest") or ""
    if isinstance(digest, str) and digest.lower().startswith("sha256:"):
        expected_sha256 = digest.split(":", 1)[1].lower()
    else:
        # Older GitHub release metadata may omit asset digests. Fall back to the
        # checksum manifest shipped alongside the executable in the same release.
        if not sums_asset or not sums_asset.get("browser_download_url"):
            raise RuntimeError("No SHA-256 digest or official SHA2-256SUMS manifest was published.")
        sums = _request(sums_asset["browser_download_url"]).decode("utf-8", errors="strict")
        expected_sha256 = ""
        for line in sums.splitlines():
            match = re.match(r"^([0-9a-fA-F]{64})\s+\*?yt-dlp\.exe\s*$", line.strip())
            if match:
                expected_sha256 = match.group(1).lower()
                break
        if not expected_sha256:
            raise RuntimeError("Could not find yt-dlp.exe in the official SHA-256 manifest.")

    if not re.fullmatch(r"[0-9a-f]{64}", expected_sha256):
        raise RuntimeError("The release returned an invalid SHA-256 checksum.")

    return {
        "version": tag.lstrip("v"),
        "tag": tag,
        "url": exe_asset["browser_download_url"],
        "sha256": expected_sha256,
        "release_url": payload.get("html_url", "https://github.com/yt-dlp/yt-dlp/releases"),
        "published_at": payload.get("published_at", ""),
        "name": payload.get("name", tag),
    }


def version_tuple(value: str) -> tuple[int, ...]:
    """Extract numeric version segments for yt-dlp's YYYY.MM.DD-style tags."""
    return tuple(int(part) for part in re.findall(r"\d+", value))


def is_newer(candidate: str, current: str) -> bool:
    return version_tuple(candidate) > version_tuple(current)


def install_verified_release(release: dict[str, Any], destination: Path) -> str:
    """Download, hash-check, execute-check, then atomically install the binary."""
    destination.parent.mkdir(parents=True, exist_ok=True)
    temporary = destination.with_suffix(destination.suffix + ".part")
    digest = hashlib.sha256()
    try:
        request = urllib.request.Request(
            release["url"], headers={"User-Agent": USER_AGENT, "Accept": "application/octet-stream"}
        )
        with urllib.request.urlopen(request, timeout=60) as response, temporary.open("wb") as output:
            while True:
                chunk = response.read(1024 * 1024)
                if not chunk:
                    break
                digest.update(chunk)
                output.write(chunk)
        actual = digest.hexdigest().lower()
        if actual != release["sha256"].lower():
            raise RuntimeError(
                "SHA-256 verification failed. The downloaded file was rejected and not installed."
            )
        if temporary.stat().st_size < 1_000_000:
            raise RuntimeError("The downloaded yt-dlp.exe is unexpectedly small.")

        # A lightweight integrity/launch check; the version must match the release tag.
        completed = subprocess.run(
            [str(temporary), "--version"], capture_output=True, text=True,
            timeout=30, check=False, creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
        )
        reported = (completed.stdout or completed.stderr).strip().splitlines()
        if completed.returncode != 0 or not reported:
            raise RuntimeError("The downloaded executable did not pass its --version check.")
        reported_version = reported[-1].strip()
        if reported_version != release["version"]:
            raise RuntimeError(
                f"Version mismatch: release says {release['version']} but binary reports {reported_version}."
            )
        temporary.replace(destination)
        # The official Windows PyInstaller binary carries third-party code; keep
        # the matching upstream license inventory beside it in the portable app.
        license_url = f"https://raw.githubusercontent.com/yt-dlp/yt-dlp/{release['tag']}/THIRD_PARTY_LICENSES.txt"
        try:
            license_text = _request(license_url, timeout=30)
            (destination.parent / "yt-dlp_THIRD_PARTY_LICENSES.txt").write_bytes(license_text)
        except Exception:
            # The executable remains hash-verified; the app reports the upstream
            # license URL in its README so the document can still be obtained.
            pass
        return reported_version
    finally:
        try:
            temporary.unlink(missing_ok=True)
        except OSError:
            pass
