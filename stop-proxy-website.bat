@echo off
cd /d "%~dp0"
python site\server.py --stop
timeout /t 3 >nul
