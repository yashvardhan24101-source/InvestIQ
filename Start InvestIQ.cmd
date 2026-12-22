@echo off
cd /d "%~dp0"
set "IQPY=%USERPROFILE%\.cache\codex-runtimes\codex-primary-runtime\dependencies\python\python.exe"
if not exist "%IQPY%" set "IQPY=python"
"%IQPY%" launch.py
if errorlevel 1 pause
