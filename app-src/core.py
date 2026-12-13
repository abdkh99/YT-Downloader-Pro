"""Small, dependency-free helpers shared by the desktop app and tests."""
from __future__ import annotations

import re
from urllib.parse import parse_qs, urlparse


def is_youtube_video_url(value: str) -> bool:
    """Accept individual YouTube watch, short, live, embed and youtu.be links."""
    try:
        parsed = urlparse(value.strip())
    except ValueError:
        return False
    host = (parsed.hostname or "").lower().removeprefix("www.")
    valid_hosts = {
        "youtube.com",
        "m.youtube.com",
        "music.youtube.com",
        "youtu.be",
        "youtube-nocookie.com",
    }
    if host not in valid_hosts or parsed.scheme not in {"http", "https"}:
        return False

    path = [part for part in parsed.path.split("/") if part]
    if host == "youtu.be":
        video_id = path[0] if path else ""
    elif path and path[0] in {"shorts", "live", "embed", "v"}:
        video_id = path[1] if len(path) > 1 else ""
    elif parsed.path.rstrip("/") == "/watch":
        video_id = parse_qs(parsed.query).get("v", [""])[0]
    else:
        video_id = ""
    return bool(re.fullmatch(r"[A-Za-z0-9_-]{11}", video_id or ""))


def human_bytes(value: float | int | None) -> str:
    if value is None or value < 0:
        return "—"
    amount = float(value)
    for unit in ("B", "KB", "MB", "GB", "TB"):
        if amount < 1024 or unit == "TB":
            return f"{amount:.1f} {unit}" if unit != "B" else f"{int(amount)} B"
        amount /= 1024
    return f"{amount:.1f} TB"
