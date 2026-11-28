@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo Starting NEXTGEN M.1 LAN Web Server...
node server.js
pause
