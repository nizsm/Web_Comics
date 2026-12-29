# Lo usa portadas.js: reduce cada imagen de la lista ("origen|destino" por linea) a 360x540 como mucho.
param([string]$Lista)
Add-Type -AssemblyName System.Drawing
$jpeg = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq 'image/jpeg' }
$calidad = New-Object System.Drawing.Imaging.EncoderParameters 1
$calidad.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter ([System.Drawing.Imaging.Encoder]::Quality), 82L
foreach ($linea in [System.IO.File]::ReadAllLines($Lista)) {
  $origen, $destino = $linea.Split('|')
  $imagen = $null; $chica = $null; $lienzo = $null
  try {
    $imagen = [System.Drawing.Image]::FromFile($origen)
    $x = 0; $ancho = $imagen.Width; $alto = $imagen.Height
    # Portada doble: la delantera es la mitad derecha
    if ($ancho -gt $alto) { $x = [int][Math]::Floor($ancho / 2); $ancho = $ancho - $x }
    $escala = [Math]::Min(1.0, [Math]::Min(360.0 / $ancho, 540.0 / $alto))
    $w = [Math]::Max(1, [int]($ancho * $escala)); $h = [Math]::Max(1, [int]($alto * $escala))
    $chica = New-Object System.Drawing.Bitmap $w, $h
    $lienzo = [System.Drawing.Graphics]::FromImage($chica)
    $lienzo.InterpolationMode = 'HighQualityBicubic'
    $lienzo.PixelOffsetMode = 'HighQuality'
    $lienzo.DrawImage($imagen, (New-Object System.Drawing.Rectangle 0, 0, $w, $h), $x, 0, $ancho, $alto, 'Pixel')
    $chica.Save($destino, $jpeg, $calidad)
  } catch {
    Write-Output "Sin portada: $destino"
  } finally {
    foreach ($o in $lienzo, $chica, $imagen) { if ($o) { $o.Dispose() } }
  }
}
