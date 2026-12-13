@echo off
setlocal
cd /d "%~dp0"
where py >nul 2>&1 || (echo Python is required. & pause & exit /b 1)
if not exist ".venv\Scripts\python.exe" py -3 -m venv .venv
call ".venv\Scripts\activate.bat"
where deno >nul 2>&1 || (echo Deno is required for full current YouTube support. Install it with: winget install --id DenoLand.Deno --exact & pause & exit /b 1)
python -m pip install -r requirements.txt
if errorlevel 1 pause & exit /b 1
python app.py
