# MediaDock

Personal Windows 11 app: video/audio downloader (yt-dlp + FFmpeg) and file manager.
Electron + React + TypeScript. Full plan in `docs/PLAN.md`.

## First run

```powershell
npm install
npm run fetch-binaries   # yt-dlp.exe, ffmpeg.exe, ffprobe.exe, deno.exe -> resources/binaries
npm run dev
```

Requirements: Node.js 20+ (22 LTS recommended), Windows 11.
`better-sqlite3` ships prebuilt binaries for Electron; if `npm install` tries to compile it,
install "Desktop development with C++" from the Visual Studio Build Tools.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Start app with hot reload |
| `npm run typecheck` | Type-check main/preload and renderer |
| `npm run build` | Typecheck + production build into `out/` |
| `npm run dist` | Build the NSIS installer into `release/` |
| `npm run fetch-binaries` | Download engines (`-- --force` to refresh) |

## Where things live

- Database + settings: `%APPDATA%\mediadock\mediadock.db`
- Engines (lookup order): `%APPDATA%\mediadock\binaries` -> bundled `resources/binaries` -> PATH
