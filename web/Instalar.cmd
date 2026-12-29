@echo off
title Instalar Comics
if not exist "%~dp0instalar.ps1" (
  echo Primero hay que descomprimir el .zip:
  echo clic derecho sobre el archivo, "Extraer todo", y abre "Instalar" en la carpeta que sale.
  echo.
  pause
  exit /b 1
)
powershell -NoProfile -ExecutionPolicy Bypass -STA -File "%~dp0instalar.ps1"
echo.
pause
