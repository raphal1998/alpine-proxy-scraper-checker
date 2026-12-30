@echo off
cd /d "%~dp0"
where node >nul 2>nul || (echo Node.js est requis : https://nodejs.org & pause & exit /b 1)
if not exist node_modules (echo Installation des dependances... & call npm install || (pause & exit /b 1))
where python >nul 2>nul || (echo Python est requis : https://www.python.org & pause & exit /b 1)
python -c "import flask" >nul 2>nul || python -m pip install -r site\requirements.txt || (pause & exit /b 1)
start "Alpine-scrape - site local" /min cmd /c "python site\server.py || pause"
echo Le site demarre : le navigateur va s'ouvrir.
