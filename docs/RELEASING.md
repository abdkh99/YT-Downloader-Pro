# Releasing an update (in-app updates)

## One-time setup
1. Create a **public** GitHub repo that only holds releases, e.g. `mediadock-releases`
   (your source code can stay private somewhere else; release files are all the app needs).
2. In `electron-builder.yml` set `owner` (your GitHub username) and `repo`.
3. Build and install v0.3.0 once by hand (`npm run dist`, run the installer).
   This is the first version that contains the updater.

## Every new version
1. Change the code, test with `npm run dev`.
2. Raise `version` in `package.json` (e.g. 0.3.1). It must be higher than the installed one.
3. `npm run dist`
4. On GitHub: Releases -> Draft a new release -> tag `v0.3.1` (same number) -> upload these 3 files from `release/`:
   - `MediaDock-Setup-0.3.1.exe`
   - `MediaDock-Setup-0.3.1.exe.blockmap`
   - `latest.yml`
5. Publish the release (not a draft, not pre-release).
6. In the installed app: Settings -> App -> Check for updates -> Download -> Restart and install.

## Notes
- The installer is unsigned: the updater still verifies the file hash from `latest.yml`.
- Prefer another host? Replace the `publish` block with
  `provider: generic` and `url: https://your-host/path/` and upload the same 3 files there.
