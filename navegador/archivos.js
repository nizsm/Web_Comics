// Lee las páginas de un comic (.cbr o .cbz) sin cargarlo entero: primero el índice y después solo la página que se pide.
// El nombre no dice cómo es por dentro (hay .cbr que son ZIP): se mira cómo empieza el archivo.
//   paginas(archivo) → lista ordenada de { nombre, … }      sacarPagina(archivo, pagina) → Blob con la imagen
import { createExtractorFromData } from './unrar/unrar.js';

const RAR4 = '526172211a0700';
const RAR5 = '526172211a0701';
// Principio y final de un RAR5 vacío. El principio de verdad no sirve: apunta a un índice que está al final del archivo
const RAR5_PRINCIPIO = new Uint8Array([0x52, 0x61, 0x72, 0x21, 0x1a, 0x07, 0x01, 0x00, 0xc5, 0x1a, 0x33, 0x32, 0x03, 0x01, 0x00, 0x00]);
const RAR5_FINAL = new Uint8Array([0x19, 0xb2, 0x3a, 0x35, 0x03, 0x05, 0x00, 0x00]);

const leer = async (archivo, desde, cuantos) => new Uint8Array(await archivo.slice(desde, desde + cuantos).arrayBuffer());
const numeros = bytes => new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
const texto = bytes => new TextDecoder().decode(bytes);

export async function paginas(archivo) {
  const firma = [...await leer(archivo, 0, 7)].map(b => b.toString(16).padStart(2, '0')).join('');
  let todas;
  if (firma.startsWith('504b')) todas = await indiceZip(archivo);
  else if (firma === RAR4) todas = await indiceRar4(archivo);
  else if (firma === RAR5) todas = await indiceRar5(archivo);
  else throw new Error('este archivo no es un comic o está estropeado');
  return todas
    .filter(p => /\.(jpe?g|png|webp)$/i.test(p.nombre) && !p.nombre.includes('__MACOSX')) // __MACOSX: restos ocultos de Mac
    .sort((a, b) => ordenNatural(a.nombre, b.nombre));
}

export async function sacarPagina(archivo, pagina) {
  const tipo = { png: 'image/png', webp: 'image/webp' }[pagina.nombre.split('.').pop().toLowerCase()] || 'image/jpeg';
  if (pagina.zip) {
    // Los datos van detrás de una ficha que repite el nombre: hay que saltársela
    const ficha = numeros(await leer(archivo, pagina.desde, 30));
    const desde = pagina.desde + 30 + ficha.getUint16(26, true) + ficha.getUint16(28, true);
    const datos = archivo.slice(desde, desde + pagina.tamano);
    if (pagina.metodo === 0) return new Blob([datos], { type: tipo });
    if (pagina.metodo !== 8) throw new Error('esta página está comprimida de una forma que no conozco');
    return new Blob([await new Response(datos.stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()], { type: tipo });
  }
  if (pagina.sinComprimir) return new Blob([archivo.slice(pagina.datos, pagina.hasta)], { type: tipo });
  // Un RAR pequeño, con el principio del grande y solo esta página: así no hace falta tener el comic entero en memoria
  const bloque = archivo.slice(pagina.desde, pagina.hasta);
  const pequeno = await new Blob(pagina.rar5 ? [RAR5_PRINCIPIO, bloque, RAR5_FINAL] : [archivo.slice(0, pagina.finPrincipio), bloque]).arrayBuffer();
  const rar = await createExtractorFromData({ wasmBinary: await wasm(), data: pequeno });
  const [sacada] = [...rar.extract().files];
  if (!sacada?.extraction) throw new Error('no se ha podido sacar esta página');
  return new Blob([sacada.extraction], { type: tipo });
}

let wasmBajado;
const wasm = () => wasmBajado ||= fetch(new URL('./unrar/unrar.wasm', import.meta.url)).then(r => r.arrayBuffer());

// ---------- Índices ----------

async function indiceZip(archivo) {
  // El índice de un ZIP está al final
  const cola = await leer(archivo, Math.max(0, archivo.size - 65557), 65557);
  const final = numeros(cola);
  let p = cola.length - 22;
  while (p >= 0 && final.getUint32(p, true) !== 0x06054b50) p--;
  if (p < 0) throw new Error('el archivo está incompleto');
  const cuantas = final.getUint16(p + 10, true);
  const indice = await leer(archivo, final.getUint32(p + 16, true), final.getUint32(p + 12, true));
  const n = numeros(indice);
  const lista = [];
  for (let i = 0, o = 0; i < cuantas; i++) {
    const largo = n.getUint16(o + 28, true);
    lista.push({
      zip: true, metodo: n.getUint16(o + 10, true), tamano: n.getUint32(o + 20, true), desde: n.getUint32(o + 42, true),
      nombre: texto(indice.subarray(o + 46, o + 46 + largo)),
    });
    o += 46 + largo + n.getUint16(o + 30, true) + n.getUint16(o + 32, true);
  }
  return lista;
}

// Un RAR es una cadena de bloques: cada uno dice cuánto ocupa, y así se salta al siguiente sin leer las imágenes
async function indiceRar4(archivo) {
  const lista = [];
  let finPrincipio;
  for (let desde = 7; desde < archivo.size - 7;) {
    const b = await leer(archivo, desde, 1024);
    const n = numeros(b);
    const tipo = b[2], marcas = n.getUint16(3, true), cabecera = n.getUint16(5, true);
    if (cabecera < 7 || tipo === 0x7b) break; // 0x7b: el final
    let datos = marcas & 0x8000 || tipo === 0x74 ? n.getUint32(7, true) : 0;
    if ((tipo === 0x74 || tipo === 0x7a) && marcas & 0x100) datos += n.getUint32(32, true) * 2 ** 32;
    const hasta = desde + cabecera + datos;
    if (tipo === 0x73) {
      if (marcas & 0x08) throw new Error('este RAR está comprimido en bloque y no se puede abrir página a página');
      finPrincipio = hasta;
    }
    if (tipo === 0x74) {
      const nombre = b.subarray(marcas & 0x100 ? 40 : 32).subarray(0, n.getUint16(26, true));
      const cero = nombre.indexOf(0); // detrás del cero va el mismo nombre codificado de otra forma
      lista.push({ finPrincipio, desde, datos: desde + cabecera, hasta, sinComprimir: b[25] === 0x30, nombre: texto(cero < 0 ? nombre : nombre.subarray(0, cero)) });
    }
    desde = hasta;
  }
  return lista;
}

async function indiceRar5(archivo) {
  const lista = [];
  for (let desde = 8; desde < archivo.size - 7;) {
    const b = await leer(archivo, desde, 1024);
    let o = 4; // después de la comprobación
    const numero = () => { let r = 0, por = 1, byte; do { byte = b[o++]; r += (byte & 127) * por; por *= 128; } while (byte & 128); return r; };
    const largo = numero(), inicio = o, tipo = numero(), marcas = numero();
    if (marcas & 1) numero();
    const datos = marcas & 2 ? numero() : 0;
    const fin = inicio + largo;
    if (!largo || tipo === 5) break; // 5: el final
    const hasta = desde + fin + datos;
    if (tipo === 1 && numero() & 4) throw new Error('este RAR está comprimido en bloque y no se puede abrir página a página');
    if (tipo === 2) {
      const deArchivo = numero();
      numero(); numero(); // tamaño y atributos
      if (deArchivo & 2) o += 4;
      if (deArchivo & 4) o += 4;
      const compresion = numero();
      numero(); // sistema
      const letras = numero();
      lista.push({ rar5: true, desde, datos: desde + fin, hasta, sinComprimir: (compresion >> 7 & 7) === 0, nombre: texto(b.subarray(o, o + letras)) });
    }
    desde = hasta;
  }
  return lista;
}

// «pag2» antes que «pag10»: compara trozo a trozo, los números como números. Igual que en web/portadas.js
function ordenNatural(a, b) {
  const [x, y] = [a, b].map(t => t.toLowerCase().replaceAll('/', '\\').split(/(\d+)/));
  for (let i = 0; i < Math.min(x.length, y.length); i++) {
    if (i % 2 ? Number(x[i]) !== Number(y[i]) : x[i] !== y[i]) return i % 2 ? x[i] - y[i] : (x[i] < y[i] ? -1 : 1);
  }
  return x.length - y.length;
}
