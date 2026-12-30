# Web de comics

Una web sencilla para seguir un orden de lectura de comics en tu ordenador: qué toca, con su portada, un botón para abrirlo en el lector y marcar lo leído. Funciona en Windows, solo para quien la usa: no envía nada a ningún sitio.

**Aquí solo está el código.** No incluye comics ni portadas, ni la lista de lectura: la web usa los archivos que ya tengas en tu ordenador.

## Instalarla

1. Ten descomprimida la carpeta `Marvel`, la que tiene dentro `00_Guia`.
2. Abre [Instalar_Comics.cmd](instalador/Instalar_Comics.cmd) y pulsa el botón de descargar («Download raw file»).
3. Abre el archivo descargado. Si Windows avisa de que no conoce al autor, es porque no está firmado: «Más información» y «Ejecutar de todas formas».
4. Desde entonces, ábrela con el icono «Comics» del escritorio.

Si te faltan, instala también SumatraPDF (el lector) y 7-Zip (para sacar las portadas), que son gratuitos.

## Qué hay aquí

- `web/`: lo que se instala. `servidor.js` da los datos y abre el lector; `publico/` es la pantalla.
- `instalador/`: el archivo que la instala.
- `NOVEDADES.md`: qué cambia en cada versión.
- `herramientas/publicar.js`: prepara y publica una versión.

Al abrirse, la web mira aquí si hay una versión nueva y, si la hay, ofrece actualizarse con un botón. Antes comprueba que cada archivo ha llegado bien y guarda la versión anterior.
