@echo off
title MUSKAN - Music ^& Starlight
cd /d "%~dp0"
echo Starting MUSKAN — Music ^& Starlight...
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0Start_MUSKAN.ps1"
if errorlevel 1 (
    echo.
    echo Could not start the local server. Press any key to close.
    pause >nul
)
