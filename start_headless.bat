@echo off
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0start_headless.ps1" %*
pause
