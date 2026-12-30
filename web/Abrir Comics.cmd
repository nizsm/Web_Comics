@echo off
cd /d "%~dp0"
set "NODO=%ProgramFiles%\nodejs\node.exe"
if not exist "%NODO%" set "NODO=%~dp0node\node.exe"
if not exist "%NODO%" set "NODO=node"
"%NODO%" --version >nul 2>nul
if errorlevel 1 (
  echo Falta Node.js. Abre otra vez el instalador, "Instalar_Comics".
  pause
  exit /b 1
)
start "Comics - deja esta ventana abierta" /min "%NODO%" servidor.js
