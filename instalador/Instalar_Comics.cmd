@echo off
rem Instalador de la web de Comics: un solo archivo, sin descomprimir nada. Se puede repetir sin miedo.
rem Descarga la web de GitHub y los programas que falten. No toca los comics ni lo que lleves leido.
rem Las lineas de arriba abren PowerShell, que ejecuta lo que hay debajo de la marca.
title Instalar Comics
set "YO=%~f0"
powershell -NoProfile -ExecutionPolicy Bypass -STA -Command "$t = [IO.File]::ReadAllText($env:YO); & ([scriptblock]::Create($t.Substring($t.LastIndexOf('#POWERSHELL'))))"
set "SALIDA=%ERRORLEVEL%"
echo.
if not defined CO_PRUEBA pause
exit /b %SALIDA%

#POWERSHELL
$ErrorActionPreference = 'Stop'
# Las variables CO_… solo se usan en las pruebas
function Get-Ajuste($nombre, $normal) { $valor = [Environment]::GetEnvironmentVariable("CO_$nombre"); if ($valor) { $valor } else { $normal } }
$origen = Get-Ajuste 'ORIGEN' 'https://raw.githubusercontent.com/nizsm/Web_Comics'
$origenNode = Get-Ajuste 'ORIGEN_NODE' 'https://nodejs.org/dist/latest-v24.x'
$nodeInstalado = Get-Ajuste 'NODE' "$env:ProgramFiles\nodejs\node.exe"
$winget = Get-Ajuste 'WINGET' 'winget'
$escritorio = Get-Ajuste 'ESCRITORIO' ([Environment]::GetFolderPath('Desktop'))
$puerto = [int](Get-Ajuste 'PUERTO' 3210)

function Write-Paso($texto) { Write-Host "`n$texto" -ForegroundColor Cyan }
function Get-Huella($archivo) { (Get-FileHash -LiteralPath $archivo -Algorithm SHA256).Hash.ToLower() }
function Test-Marvel($carpeta) { $carpeta -and (Test-Path -LiteralPath (Join-Path $carpeta '00_Guia\00_010_Checklist-comics.json')) }
# Con el curl de Windows. Con -Barra se ve cuánto lleva
function Save-Archivo($direccion, $archivo, [switch]$Barra) {
  New-Item -ItemType Directory -Force (Split-Path $archivo -Parent) | Out-Null
  $modo = if ($Barra) { '--progress-bar' } else { '--silent' }
  & "$env:SystemRoot\System32\curl.exe" --fail --location --retry 2 $modo --output $archivo $direccion
  if ($LASTEXITCODE) { throw 'No se ha podido descargar. Comprueba que tienes internet y prueba otra vez.' }
}
# La carpeta Marvel: donde ya estuviera la web (lo dice el icono), cerca de este archivo o, si no, se pregunta
function Find-Marvel($icono, $shell) {
  if (Test-Path -LiteralPath $icono) {
    $destino = $shell.CreateShortcut($icono).TargetPath
    if ($destino -like '*\00_Web\Abrir Comics.cmd') {
      $carpeta = Split-Path (Split-Path $destino -Parent) -Parent
      if (Test-Marvel $carpeta) { return $carpeta }
    }
  }
  $mirar = Split-Path $env:YO -Parent
  while ($mirar) {
    foreach ($carpeta in $mirar, (Join-Path $mirar 'Marvel'), (Join-Path $mirar 'Marvel\Marvel')) { if (Test-Marvel $carpeta) { return $carpeta } }
    $mirar = Split-Path $mirar -Parent
  }
  if ($env:CO_PRUEBA) { throw 'No encuentro la carpeta Marvel.' }
  Write-Host 'Elige en la ventana la carpeta Marvel (la que tiene dentro 00_Guia). Puede estar detrás de esta.'
  Add-Type -AssemblyName System.Windows.Forms
  $ventana = New-Object System.Windows.Forms.FolderBrowserDialog
  $ventana.Description = 'Elige la carpeta Marvel ya descomprimida (la que tiene dentro 00_Guia)'
  $ventana.ShowNewFolderButton = $false
  $delante = New-Object System.Windows.Forms.Form -Property @{ TopMost = $true }
  while ($true) {
    if ($ventana.ShowDialog($delante) -ne 'OK') { throw 'No has elegido la carpeta. Abre este archivo otra vez cuando la tengas descomprimida.' }
    foreach ($carpeta in $ventana.SelectedPath, (Join-Path $ventana.SelectedPath 'Marvel')) { if (Test-Marvel $carpeta) { return $carpeta } }
    Write-Host 'Esa carpeta no es: no tiene dentro 00_Guia.' -ForegroundColor Yellow
  }
}
# Un programa que ayuda a la web. Si no se puede instalar, se avisa y se sigue: la web funciona sin él, aunque con menos cosas
function Install-Programa($nombre, $id, $sitios, $sinEl) {
  $puesto = { $sitios | Where-Object { Test-Path -LiteralPath $_ } | Select-Object -First 1 }
  if (& $puesto) { Write-Host "${nombre}: ya lo tienes"; return }
  Write-Host "${nombre}: instalando..."
  if (Get-Command $winget -ErrorAction SilentlyContinue) {
    & $winget install --id $id --exact --source winget --silent --accept-package-agreements --accept-source-agreements | Out-Host
  }
  if (-not (& $puesto)) { Write-Host "No se ha podido instalar $nombre. $sinEl" -ForegroundColor Yellow }
}

$temporal = Join-Path ([IO.Path]::GetTempPath()) "Web_Comics_$PID"
try {
  Write-Paso '1 de 5. Buscando la carpeta Marvel'
  $shell = New-Object -ComObject WScript.Shell
  $icono = Join-Path $escritorio 'Comics.lnk'
  $marvel = Find-Marvel $icono $shell
  $web = Join-Path $marvel '00_Web'
  Write-Host "Encontrada: $marvel"

  Write-Paso '2 de 5. Descargando la web'
  # version.json dice cuál es la última versión y la huella de cada archivo: si alguno no llega bien, no se instala nada
  Save-Archivo "$origen/main/web/version.json" "$temporal\version.json"
  $version = [IO.File]::ReadAllText("$temporal\version.json") | ConvertFrom-Json
  foreach ($archivo in $version.archivos.PSObject.Properties) {
    if ($archivo.Name -notmatch '^(publico/)?\w[\w .-]*$') { throw 'La versión publicada no es válida.' }
    Save-Archivo "$origen/v$($version.version)/web/$([Uri]::EscapeUriString($archivo.Name))" "$temporal\$($archivo.Name)"
    if ((Get-Huella "$temporal\$($archivo.Name)") -ne $archivo.Value) { throw "«$($archivo.Name)» no ha llegado bien. No se ha cambiado nada: prueba otra vez." }
  }
  Write-Host "Versión $($version.version)"

  Write-Paso '3 de 5. Preparando los programas que falten (si Windows pide permiso, di que sí)'
  $nodePropio = Join-Path $web 'node\node.exe'
  if ((Test-Path -LiteralPath $nodeInstalado) -or (Test-Path -LiteralPath $nodePropio)) { Write-Host 'Node.js: ya lo tienes' }
  else {
    # La versión portátil: un solo archivo, dentro de la carpeta de la web. No se instala nada en Windows
    $tipo = if ($env:PROCESSOR_ARCHITECTURE -eq 'ARM64') { 'win-arm64' } else { 'win-x64' }
    Write-Host 'Node.js: descargándolo de nodejs.org (unos 90 MB)...'
    Save-Archivo "$origenNode/SHASUMS256.txt" "$temporal\huellas.txt"
    Save-Archivo "$origenNode/$tipo/node.exe" "$temporal\node.exe" -Barra
    $linea = Get-Content -LiteralPath "$temporal\huellas.txt" | Where-Object { $_ -match "\s$tipo/node\.exe$" }
    if (-not $linea -or (Get-Huella "$temporal\node.exe") -ne ($linea -split '\s+')[0]) { throw 'Node.js no ha llegado bien. Prueba otra vez.' }
    New-Item -ItemType Directory -Force (Split-Path $nodePropio -Parent) | Out-Null
    Move-Item -LiteralPath "$temporal\node.exe" -Destination $nodePropio
  }
  $node = if (Test-Path -LiteralPath $nodeInstalado) { $nodeInstalado } else { $nodePropio }
  $sumatra = @(Get-Ajuste 'SUMATRA' @("$env:LOCALAPPDATA\SumatraPDF\SumatraPDF.exe", "$env:ProgramFiles\SumatraPDF\SumatraPDF.exe"))
  Install-Programa 'SumatraPDF' 'SumatraPDF.SumatraPDF' $sumatra 'Sin él, los comics se abren con el programa que tengas para verlos. Puedes instalarlo desde sumatrapdfreader.org.'
  $sieteZip = @(Get-Ajuste '7ZIP' "$env:ProgramFiles\7-Zip\7z.exe")
  Install-Programa '7-Zip' '7zip.7zip' $sieteZip 'Sin él no hay portadas. Instálalo desde 7-zip.org y abre este archivo otra vez.'

  Write-Paso '4 de 5. Instalando'
  # Si la web está abierta, se cierra para poder cambiarla (solo la nuestra: node con servidor.js, y su vigilante)
  $abierta = Get-NetTCPConnection -LocalPort $puerto -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1
  if ($abierta) {
    $proceso = Get-CimInstance Win32_Process -Filter "ProcessId=$($abierta.OwningProcess)"
    foreach ($p in $proceso, (Get-CimInstance Win32_Process -Filter "ProcessId=$($proceso.ParentProcessId)")) {
      if ($p -and $p.Name -eq 'node.exe' -and $p.CommandLine -match 'servidor\.js') { Stop-Process -Id $p.ProcessId -Force -ErrorAction SilentlyContinue }
    }
    Start-Sleep 1
  }
  foreach ($nombre in @($version.archivos.PSObject.Properties.Name) + 'version.json') {
    $sitio = Join-Path $web $nombre
    New-Item -ItemType Directory -Force (Split-Path $sitio -Parent) | Out-Null
    Copy-Item -LiteralPath "$temporal\$nombre" -Destination $sitio -Force
  }
  $acceso = $shell.CreateShortcut($icono)
  $acceso.TargetPath = Join-Path $web 'Abrir Comics.cmd'
  $acceso.WorkingDirectory = $web
  $acceso.WindowStyle = 7
  $acceso.Save()
  Write-Host "La web está en: $web"

  Write-Paso '5 de 5. Sacando las portadas de tus comics (la primera vez tarda unos minutos)'
  if ($sieteZip | Where-Object { Test-Path -LiteralPath $_ }) { & $node (Join-Path $web 'portadas.js') | Out-Host }
  else { Write-Host 'Falta 7-Zip: de momento, la web enseña los títulos.' -ForegroundColor Yellow }

  Write-Host "`n¡Listo! Desde ahora, ábrela con el icono «Comics» del escritorio." -ForegroundColor Green
  if (-not $env:CO_PRUEBA) { Invoke-Item -LiteralPath $icono }
} catch {
  Write-Host "`nNo se ha podido terminar: $($_.Exception.Message)" -ForegroundColor Red
  exit 1
} finally {
  if (Test-Path -LiteralPath $temporal) { Remove-Item -LiteralPath $temporal -Recurse -Force }
}
