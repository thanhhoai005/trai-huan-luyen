@echo off
chcp 65001 >nul
echo Dang khoi dong Tram Tin Hieu Morse tai http://localhost:8080 ...
start "" "http://localhost:8080"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0server.ps1" -Port 8080
