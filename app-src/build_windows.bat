@echo off
setlocal
cd /d "%~dp0"
title Build YT Downloader Pro - Portable Windows

echo ================================================
echo       YT Downloader Pro - Windows Build
echo ================================================
echo.

where py >nul 2>&1
if errorlevel 1 (
  echo Python 3.12 or newer was not found.
  echo Install Python from https://www.python.org/downloads/windows/
  echo Make sure the Python Launcher is selected during installation.
  pause
  exit /b 1
)

if not exist ".venv\Scripts\python.exe" (
  py -3.12 -m venv .venv
  if errorlevel 1 py -3 -m venv .venv
  if errorlevel 1 goto BUILD_FAILED
)

call ".venv\Scripts\activate.bat"

where deno >nul 2>&1
if errorlevel 1 (
  echo Deno is recommended for current YouTube JavaScript challenges.
  echo Installing Deno using winget...
  where winget >nul 2>&1
  if errorlevel 1 (
    echo Install Deno first: winget install --id DenoLand.Deno --exact
    goto BUILD_FAILED
  )
  winget install --id DenoLand.Deno --exact --accept-source-agreements --accept-package-agreements
)

set "DENO_EXE="
for /f "delims=" %%I in ('where deno 2^>nul') do if not defined DENO_EXE set "DENO_EXE=%%I"
if not defined DENO_EXE if exist "%USERPROFILE%\.deno\bin\deno.exe" set "DENO_EXE=%USERPROFILE%\.deno\bin\deno.exe"
if not defined DENO_EXE if exist "%LOCALAPPDATA%\Microsoft\WinGet\Links\deno.exe" set "DENO_EXE=%LOCALAPPDATA%\Microsoft\WinGet\Links\deno.exe"
if not defined DENO_EXE (
  echo Deno was not found after installation. Restart the terminal and run this script again.
  goto BUILD_FAILED
)

python -m pip install --upgrade pip
if errorlevel 1 goto BUILD_FAILED
python -m pip install -r requirements.txt
if errorlevel 1 goto BUILD_FAILED

if not exist "tools" mkdir "tools"
echo Downloading the latest official yt-dlp stable Windows binary and verifying SHA-256...
python download_ytdlp_stable.py
if errorlevel 1 goto BUILD_FAILED

if exist "build" rmdir /s /q "build"
if exist "dist\YTDownloaderPro" rmdir /s /q "dist\YTDownloaderPro"

pyinstaller --noconfirm --clean --windowed --onedir --name YTDownloaderPro app.py
if errorlevel 1 goto BUILD_FAILED

if exist "tools\ffmpeg.exe" copy /y "tools\ffmpeg.exe" "dist\YTDownloaderPro\ffmpeg.exe" >nul
if exist "tools\ffprobe.exe" copy /y "tools\ffprobe.exe" "dist\YTDownloaderPro\ffprobe.exe" >nul
copy /y "tools\yt-dlp.exe" "dist\YTDownloaderPro\yt-dlp.exe" >nul
if exist "tools\yt-dlp_THIRD_PARTY_LICENSES.txt" copy /y "tools\yt-dlp_THIRD_PARTY_LICENSES.txt" "dist\YTDownloaderPro\yt-dlp_THIRD_PARTY_LICENSES.txt" >nul
copy /y "%DENO_EXE%" "dist\YTDownloaderPro\deno.exe" >nul
copy /y "README.md" "dist\YTDownloaderPro\README.txt" >nul

if exist "dist\YTDownloaderPro_Portable.zip" del /q "dist\YTDownloaderPro_Portable.zip"
powershell -NoProfile -ExecutionPolicy Bypass -Command "Compress-Archive -Path 'dist\YTDownloaderPro\*' -DestinationPath 'dist\YTDownloaderPro_Portable.zip' -Force"
if errorlevel 1 goto BUILD_FAILED
powershell -NoProfile -ExecutionPolicy Bypass -Command "$hash=(Get-FileHash 'dist\YTDownloaderPro_Portable.zip' -Algorithm SHA256).Hash.ToLowerInvariant(); ('{0}  YTDownloaderPro_Portable.zip' -f $hash) | Set-Content 'dist\YTDownloaderPro_Portable.zip.sha256' -Encoding ascii"
if errorlevel 1 goto BUILD_FAILED

echo.
echo Build completed.
echo Application: dist\YTDownloaderPro\YTDownloaderPro.exe
echo Portable ZIP: dist\YTDownloaderPro_Portable.zip
echo SHA-256: dist\YTDownloaderPro_Portable.zip.sha256
echo.
echo yt-dlp was downloaded from the official GitHub stable release and SHA-256 verified.
echo Note: For best-format merging and audio conversion, place ffmpeg.exe and ffprobe.exe in tools before building,
echo or install FFmpeg and add it to PATH. Deno is bundled automatically when detected.
pause
exit /b 0

:BUILD_FAILED
echo.
echo Build failed. Review the error messages above.
pause
exit /b 1
