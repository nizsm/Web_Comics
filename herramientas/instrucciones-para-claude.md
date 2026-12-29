# Web «Comics»: instrucciones para Claude

Quien te pasa este archivo quiere una web sencilla para su ordenador: seguir el orden de lectura de *Secret Wars*, ver sus comics con portada, abrirlos con «Leer» y marcar lo leído. **El código está terminado y probado, y va completo al final.** No hay que programar nada: tu trabajo es convertir este documento en un archivo `Web_Comics.zip` y dárselo para descargar.

## Qué tienes que hacer

1. Ejecuta el código de abajo («Montador») con tu herramienta de crear archivos y ejecutar código. Lee este documento y hace el `.zip` con los archivos exactos.
2. Comprueba que dice `11 archivos` y **dale el `.zip` para descargar**.
3. Explícale en pocas líneas qué hacer con él (está en «Qué decirle»).

## Normas

- Habla en español, corto y sin tecnicismos: seguramente no programa.
- **No reescribas, resumas ni «mejores» el código ni el diseño**, y no lo copies a mano: usa el montador, que lo saca tal cual.
- **No lo conviertas en un artifact ni en una página suelta.** Una página sola no puede leer su carpeta de comics ni abrirlos en el lector; por eso lleva un pequeño servidor que funciona en su ordenador.
- No le pidas los comics ni ningún otro archivo: con este documento basta.
- Si no puedes ejecutar código o crear archivos, díselo claramente y que active **Configuración → Capacidades → «Ejecución de código y creación de archivos»** (en inglés, *Settings → Capabilities → Code execution and file creation*). Viene incluido en el plan gratuito. Después, que lo pida otra vez.

## Montador

Cambia solo las dos rutas si hace falta: dónde está este documento y dónde dejas la descarga.

```python
import re, zipfile
DOCUMENTO = '/mnt/user-data/uploads/Web_Comics_Instrucciones-para-Claude.md'
SALIDA = '/mnt/user-data/outputs/Web_Comics.zip'

texto = open(DOCUMENTO, encoding='utf-8-sig').read().replace('\r\n', '\n')
archivos = re.findall(r'^### Archivo: `(.+?)`\n+````\w*\n(.*?)^````$', texto, re.M | re.S)
with zipfile.ZipFile(SALIDA, 'w', zipfile.ZIP_DEFLATED) as z:
    for nombre, contenido in archivos:
        if nombre.endswith('.cmd'):
            datos = contenido.replace('\n', '\r\n').encode('ascii')
        else:  # Windows necesita la marca BOM en los .ps1 para leer bien las tildes
            datos = contenido.encode('utf-8-sig' if nombre.endswith('.ps1') else 'utf-8')
        z.writestr('Web_Comics/' + nombre, datos)
print(len(archivos), 'archivos')
```

## Qué decirle

> 1. Ten descomprimida la carpeta **Marvel** (la que tiene dentro `00_Guia`).
> 2. Descarga **Web_Comics.zip**, ponlo **dentro de Marvel** y haz clic derecho → «Extraer todo».
> 3. En la carpeta que sale, haz doble clic en **Instalar**. Si Windows avisa de que no lo reconoce, pulsa «Más información» → «Ejecutar de todas formas».
> 4. Si pide permiso para instalar Node.js, SumatraPDF o 7-Zip, di que sí: son gratuitos. Si te pregunta dónde están los comics, elige la carpeta **Marvel**.
> 5. Al terminar, la web se abre sola. Para otros días tienes el icono **Comics** en el escritorio.

Solo funciona en Windows 10 u 11. Si tiene Mac, díselo antes de nada: el instalador no le sirve.

## Por si pregunta

| Pregunta o problema | Respuesta |
|---|---|
| ¿Qué hace «Instalar»? | Busca la carpeta Marvel, instala los programas que falten, copia la web en `Marvel\00_Web`, saca las portadas de sus propios comics y crea el icono. No modifica los comics |
| ¿Necesita Claude o internet para usarla? | Claude, no. Internet, solo para el tipo de letra y para saber si hay versión nueva (lo mira en GitHub; no envía nada suyo) |
| ¿Dónde se guarda lo leído? | En `Marvel\00_Web\datos\progreso.json`, solo en su ordenador |
| La ventana negra minimizada | Es la web funcionando. Al cerrarla, se cierra la web |
| La web no carga | Abrir «Comics» otra vez desde el escritorio |
| «No encuentro el archivo» | Ese comic no se descomprimió bien: extraerlo otra vez del `.rar` |
| ¿Cómo se actualiza? | La web avisa sola cuando hay una versión nueva: basta con pulsar «Actualizar». También vale abrir «Instalar» de un .zip más nuevo. No se pierde lo leído |
| No salen portadas, o ha movido la carpeta Marvel | Abrir «Instalar» otra vez (también está en `Marvel\00_Web`). No borra lo leído |
| Falla la instalación de un programa | Instalarlo a mano (nodejs.org, sumatrapdfreader.org, 7-zip.org) y abrir «Instalar» otra vez |

---

# Código completo

No hace falta que lo muestres ni que lo copies a mano: lo saca el montador.

