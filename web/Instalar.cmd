@echo off
title Instalar Comics
powershell -NoProfile -ExecutionPolicy Bypass -STA -File "%~dp0instalar.ps1"
echo.
pause
