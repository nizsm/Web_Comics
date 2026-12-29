# Instalador de la web de Comics. Se abre con «Instalar.cmd». Se puede repetir sin miedo: no toca los comics ni lo que llevas leído.
param([string]$Marvel, [string]$Escritorio = [Environment]::GetFolderPath('Desktop'), [switch]$SinAbrir)
$ErrorActionPreference = 'Stop'
$listaDeComics = '00_Guia\00_010_Checklist-comics.json'

function Test-Marvel($carpeta) { $carpeta -and (Test-Path -LiteralPath (Join-Path $carpeta $listaDeComics)) }
function Write-Paso($texto) { Write-Host "`n$texto" -ForegroundColor Magenta }
# Devuelve el primer sitio donde esté el programa, o nada
function Find-Programa($sitios) { $sitios | Where-Object { Test-Path -LiteralPath $_ } | Select-Object -First 1 }

try {
  Write-Paso '1 de 5. Buscando la carpeta Marvel'
  # Primero, esta carpeta y las de encima; si no, se pregunta
  $mirar = $PSScriptRoot
  while (-not (Test-Marvel $Marvel) -and $mirar) {
    foreach ($candidata in $mirar, (Join-Path $mirar 'Marvel'), (Join-Path $mirar 'Marvel\Marvel')) {
      if (Test-Marvel $candidata) { $Marvel = $candidata; break }
    }
    $mirar = Split-Path $mirar -Parent
  }
  # Si ya estaba instalada, el icono «Comics» del escritorio dice dónde: así se actualiza desde cualquier carpeta
  $icono = Join-Path $Escritorio 'Comics.lnk'
  if (-not (Test-Marvel $Marvel) -and (Test-Path -LiteralPath $icono)) {
    $destino = (New-Object -ComObject WScript.Shell).CreateShortcut($icono).TargetPath
    if ($destino -like '*\00_Web\Abrir Comics.cmd') { $Marvel = Split-Path (Split-Path $destino -Parent) -Parent }
  }
  while (-not (Test-Marvel $Marvel)) {
    Write-Host 'Elige en la ventana la carpeta Marvel (la que tiene dentro 00_Guia). Puede estar detrás de esta.'
    Add-Type -AssemblyName System.Windows.Forms
    $ventana = New-Object System.Windows.Forms.FolderBrowserDialog
    $ventana.Description = 'Elige la carpeta Marvel ya descomprimida (la que tiene dentro 00_Guia)'
    $ventana.ShowNewFolderButton = $false
    $delante = New-Object System.Windows.Forms.Form -Property @{ TopMost = $true }
    if ($ventana.ShowDialog($delante) -ne 'OK') { throw 'No has elegido la carpeta. Abre «Instalar» otra vez cuando la tengas descomprimida.' }
    $Marvel = $ventana.SelectedPath
    if (-not (Test-Marvel $Marvel) -and (Test-Marvel (Join-Path $Marvel 'Marvel'))) { $Marvel = Join-Path $Marvel 'Marvel' }
    if (-not (Test-Marvel $Marvel)) { Write-Host 'Esa carpeta no es: no tiene dentro 00_Guia.' -ForegroundColor Yellow }
  }
  Write-Host "Encontrada: $Marvel"

  Write-Paso '2 de 5. Instalando los programas que falten (si Windows pide permiso, di que sí)'
  $programas = @(
    @{ Nombre = 'Node.js'; Id = 'OpenJS.NodeJS.LTS'; Web = 'nodejs.org'; Sitios = @("$env:ProgramFiles\nodejs\node.exe") },
    @{ Nombre = 'SumatraPDF'; Id = 'SumatraPDF.SumatraPDF'; Web = 'sumatrapdfreader.org'; Sitios = @("$env:LOCALAPPDATA\SumatraPDF\SumatraPDF.exe", "$env:ProgramFiles\SumatraPDF\SumatraPDF.exe") },
    @{ Nombre = '7-Zip'; Id = '7zip.7zip'; Web = '7-zip.org'; Sitios = @("$env:ProgramFiles\7-Zip\7z.exe") }
  )
  foreach ($programa in $programas) {
    if (Find-Programa $programa.Sitios) { Write-Host "$($programa.Nombre): ya lo tienes"; continue }
    Write-Host "$($programa.Nombre): instalando..."
    if (Get-Command winget -ErrorAction SilentlyContinue) {
      & winget install --id $programa.Id --exact --source winget --silent --accept-package-agreements --accept-source-agreements | Out-Host
    }
    if (-not (Find-Programa $programa.Sitios)) {
      throw "No se pudo instalar $($programa.Nombre). Descárgalo de $($programa.Web), instálalo y abre «Instalar» otra vez."
    }
  }
  $node = Find-Programa $programas[0].Sitios

  Write-Paso '3 de 5. Copiando la web'
  $web = Join-Path $Marvel '00_Web'
  # Si la web está abierta, se cierra para poder cambiarla (solo la nuestra: node con servidor.js)
  $abierta = Get-NetTCPConnection -LocalPort 3210 -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1
  if ($abierta) {
    $proceso = Get-CimInstance Win32_Process -Filter "ProcessId=$($abierta.OwningProcess)"
    foreach ($p in $proceso, (Get-CimInstance Win32_Process -Filter "ProcessId=$($proceso.ParentProcessId)")) {
      if ($p -and $p.Name -eq 'node.exe' -and $p.CommandLine -match 'servidor\.js') { Stop-Process -Id $p.ProcessId -Force -ErrorAction SilentlyContinue }
    }
    Start-Sleep 1
  }
  if ($PSScriptRoot.TrimEnd('\') -ne $web) {
    New-Item -ItemType Directory -Force $web | Out-Null
    foreach ($nombre in 'version.json', 'servidor.js', 'portadas.js', 'reducir.ps1', 'instalar.ps1', 'Instalar.cmd', 'Abrir Comics.cmd', 'publico') {
      Copy-Item -LiteralPath (Join-Path $PSScriptRoot $nombre) -Destination $web -Recurse -Force
    }
  }
  Write-Host "Está en: $web"

  Write-Paso '4 de 5. Sacando las portadas de los comics (tarda unos minutos)'
  & $node (Join-Path $web 'portadas.js') | Out-Host

  Write-Paso '5 de 5. Creando el icono «Comics» en el escritorio'
  $acceso = (New-Object -ComObject WScript.Shell).CreateShortcut((Join-Path $Escritorio 'Comics.lnk'))
  $acceso.TargetPath = Join-Path $web 'Abrir Comics.cmd'
  $acceso.WorkingDirectory = $web
  $acceso.WindowStyle = 7
  $acceso.Save()

  Write-Host "`n¡Listo! Desde ahora, abre la web con el icono «Comics» del escritorio." -ForegroundColor Green
  if (-not $SinAbrir) { Invoke-Item -LiteralPath (Join-Path $Escritorio 'Comics.lnk') }
} catch {
  Write-Host "`nNo se ha podido terminar: $($_.Exception.Message)" -ForegroundColor Red
  exit 1
}
