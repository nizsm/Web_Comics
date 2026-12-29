# Web de comics

Una web sencilla para seguir un orden de lectura de comics en tu ordenador: qué toca, con su portada, un botón para abrirlo en el lector y marcar lo leído. Funciona en Windows, solo para quien la usa: no envía nada a ningún sitio.

**Aquí solo está el código.** No incluye comics ni portadas, ni la lista de lectura: la web usa los archivos que ya tengas en tu ordenador.

- `web/`: lo que se instala. `servidor.js` da los datos y abre el lector; `publico/` es la pantalla.
- `NOVEDADES.md`: qué cambia en cada versión.
- `herramientas/publicar.js`: prepara y publica una versión.

Al abrirse, la web mira aquí si hay una versión nueva y, si la hay, ofrece actualizarse con un botón. Antes comprueba que cada archivo ha llegado bien y guarda la versión anterior.
