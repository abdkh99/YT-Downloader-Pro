"""Fetch the latest official yt-dlp stable Windows binary and verify its SHA-256."""
from pathlib import Path

from updater import check_latest_stable, install_verified_release


def main() -> int:
    root = Path(__file__).resolve().parent
    release = check_latest_stable()
    target = root / "tools" / "yt-dlp.exe"
    version = install_verified_release(release, target)
    print(f"Installed official yt-dlp stable {version}")
    print(f"Verified SHA-256: {release['sha256']}")
    print(f"Release notes: {release['release_url']}")
    if not (target.parent / "yt-dlp_THIRD_PARTY_LICENSES.txt").exists():
        print("Warning: could not fetch the matching THIRD_PARTY_LICENSES.txt file.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
