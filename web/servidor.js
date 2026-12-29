// Comics: la web para seguir el orden de lectura. Se abre con «Abrir Comics.cmd». No necesita instalar paquetes.
//   ../00_Guia/00_010_Checklist-comics.json → etapas, rutas y ficha de cada comic (no se modifica nunca)
//   datos/progreso.json → lo que has leído y los que has conseguido: { leidos: { id: fecha }, tengo: { id: fecha } }
//   version.json → qué versión es esta y de dónde salen las nuevas (lo escribe herramientas/publicar.js)
//   datos/portadas/<id>.jpg → las portadas en pequeño (las saca portadas.js de tus propios archivos)
// Solo responde a este ordenador (127.0.0.1): nadie más de tu red puede entrar.

const fs = require('fs');
const path = require('path');
const http = require('http');
const crypto = require('crypto');
const { spawn } = require('child_process');

const PUERTO = 3210;
const DIRECCION = `http://127.0.0.1:${PUERTO}/`;
const MARVEL = path.join(__dirname, '..');
const LISTA = path.join(MARVEL, '00_Guia', '00_010_Checklist-comics.json');
const PUBLICO = path.join(__dirname, 'publico');
const PORTADAS = path.join(__dirname, 'datos', 'portadas');
const PROGRESO = path.join(__dirname, 'datos', 'progreso.json');
const VERSION = path.join(__dirname, 'version.json');
const ANTERIOR = path.join(__dirname, 'datos', 'version-anterior'); // copia de la versión de antes de actualizar
const REINICIAR = 75; // con este código de salida, el vigilante vuelve a arrancar la web
const TIPOS = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.jpg': 'image/jpeg' };

// Un error que se le explica a quien usa la web
class Aviso extends Error {}

// ---------- Datos ----------

const leerLista = () => JSON.parse(fs.readFileSync(LISTA, 'utf8'));

// Solo empieza de cero si el archivo no existe. Si está estropeado da error, para no guardar encima y perderlo.
function leerProgreso() {
  const guardado = fs.existsSync(PROGRESO) ? JSON.parse(fs.readFileSync(PROGRESO, 'utf8')) : {};
  return { leidos: {}, tengo: {}, ...guardado };
}

function hoy() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// Todo lo que necesita la pantalla
function leerTodo() {
  const portadas = fs.existsSync(PORTADAS) ? fs.readdirSync(PORTADAS).map(nombre => path.basename(nombre, '.jpg')) : [];
  return { ...leerLista(), ...leerProgreso(), carpeta: MARVEL, portadas };
}

// Marca o desmarca comics en 'leidos' o en 'tengo'. Devuelve cómo queda cada uno: { id: fecha o null }
function marcar(cual, ids, valor) {
  const conocidos = new Set(leerLista().comics.map(c => c.id));
  if (!Array.isArray(ids) || !ids.length || ids.some(id => !conocidos.has(id))) throw new Aviso('Ese comic no está en la lista');
  const progreso = leerProgreso();
  ids.forEach(id => {
    if (!valor) delete progreso[cual][id];
    else if (!progreso[cual][id]) progreso[cual][id] = hoy();
  });
  fs.mkdirSync(path.dirname(PROGRESO), { recursive: true });
  fs.writeFileSync(PROGRESO, JSON.stringify(progreso, null, 2) + '\n');
  return Object.fromEntries(ids.map(id => [id, progreso[cual][id] || null]));
}

// Deshacer: deja cada comic con la fecha que tenía antes (null = sin marcar). fechas: { id: 'AAAA-MM-DD' o null }
function restaurar(cual, fechas) {
  const cambios = Object.entries(fechas || {});
  const conocidos = new Set(leerLista().comics.map(c => c.id));
  if (!['leidos', 'tengo'].includes(cual) || !cambios.length
    || cambios.some(([id, fecha]) => !conocidos.has(id) || (fecha !== null && !/^\d{4}-\d{2}-\d{2}$/.test(fecha)))) {
    throw new Aviso('No se puede deshacer eso');
  }
  const progreso = leerProgreso();
  cambios.forEach(([id, fecha]) => { if (fecha) progreso[cual][id] = fecha; else delete progreso[cual][id]; });
  fs.writeFileSync(PROGRESO, JSON.stringify(progreso, null, 2) + '\n');
  return Object.fromEntries(cambios);
}

// ---------- Abrir en el lector ----------

// Arranca un programa y no lo espera
function arrancar(programa, argumentos) {
  return new Promise((bien, mal) => {
    const proceso = spawn(programa, argumentos, { detached: true, stdio: 'ignore' });
    proceso.once('error', mal);
    proceso.once('spawn', () => { proceso.unref(); bien(); });
  });
}

// Con SumatraPDF, que puede abrir un tomo por su página. Si no está, con el programa que Windows tenga para los .cbr y .cbz
async function abrir(id) {
  const comic = leerLista().comics.find(c => c.id === id);
  if (!comic || !comic.archivo) throw new Aviso('Este comic no tiene archivo en la lista');
  const ruta = path.join(MARVEL, comic.archivo);
  if (!fs.existsSync(ruta)) throw new Aviso(`No encuentro el archivo: ${ruta}`);
  const sumatra = [process.env.LOCALAPPDATA, process.env.ProgramFiles, process.env['ProgramFiles(x86)']]
    .filter(Boolean).map(base => path.join(base, 'SumatraPDF', 'SumatraPDF.exe')).find(sitio => fs.existsSync(sitio));
  if (sumatra) await arrancar(sumatra, [...(comic.pagina ? ['-page', String(comic.pagina)] : []), ruta]);
  else await arrancar('explorer.exe', [ruta]);
  return { enSuPagina: Boolean(sumatra && comic.pagina) };
}

// ---------- Actualizaciones ----------
// En GitHub, version.json de la rama «main» dice cuál es la última versión y la huella (sha256) de cada archivo.
// Los archivos se bajan de la etiqueta de esa versión («v1.2»). Solo se cambia algo si han llegado todos y bien.

const leerVersion = () => JSON.parse(fs.readFileSync(VERSION, 'utf8'));
const huella = contenido => crypto.createHash('sha256').update(contenido).digest('hex');

async function bajar(direccion) {
  const respuesta = await fetch(direccion, { signal: AbortSignal.timeout(15000), cache: 'no-store' });
  if (!respuesta.ok) throw new Aviso(`GitHub ha respondido ${respuesta.status}. Prueba dentro de unos minutos`);
  return Buffer.from(await respuesta.arrayBuffer());
}

// «1.10» es más nueva que «1.9»
function esMasNueva(a, b) {
  const [x, y] = [a, b].map(v => String(v).split('.').map(Number));
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
  }
  return false;
}

// La versión publicada, si es más nueva que esta; si no, null
async function buscarNueva() {
  const actual = leerVersion();
  const publicada = JSON.parse(await bajar(`${actual.origen}/main/web/version.json`));
  return esMasNueva(publicada.version, actual.version) ? publicada : null;
}

async function verVersion() {
  const { version, novedades } = leerVersion();
  const nueva = await buscarNueva().catch(() => null); // sin internet no pasa nada: ya se mirará otro día
  return { version, novedades, nueva: nueva && { version: nueva.version, novedades: nueva.novedades } };
}

async function actualizar() {
  const actual = leerVersion();
  const nueva = await buscarNueva();
  if (!nueva) throw new Aviso('Ya tienes la última versión');
  const archivos = Object.entries(nueva.archivos);
  // Solo archivos de la web: nunca los datos ni nada de fuera de esta carpeta
  if (!archivos.every(([nombre]) => /^(publico\/)?\w[\w .-]*$/.test(nombre))) throw new Aviso('La versión nueva no es válida');
  const bajados = await Promise.all(archivos.map(async ([nombre, suHuella]) => {
    const contenido = await bajar(`${actual.origen}/v${nueva.version}/web/${encodeURI(nombre)}`);
    if (huella(contenido) !== suHuella) throw new Aviso(`«${nombre}» no ha llegado bien. No se ha cambiado nada: prueba otra vez`);
    return [nombre, contenido];
  }));
  bajados.push(['version.json', Buffer.from(JSON.stringify({ ...nueva, origen: actual.origen }, null, 2) + '\n')]);

  fs.rmSync(ANTERIOR, { recursive: true, force: true });
  for (const nombre of [...Object.keys(actual.archivos), 'version.json']) {
    fs.mkdirSync(path.dirname(path.join(ANTERIOR, nombre)), { recursive: true });
    if (fs.existsSync(path.join(__dirname, nombre))) fs.copyFileSync(path.join(__dirname, nombre), path.join(ANTERIOR, nombre));
  }
  try {
    bajados.forEach(([nombre, contenido]) => fs.writeFileSync(path.join(__dirname, nombre), contenido));
  } catch (error) {
    volverALaAnterior();
    throw error;
  }
  setTimeout(() => process.exit(REINICIAR), 500); // da tiempo a responder al navegador
  return { version: nueva.version };
}

const volverALaAnterior = () => fs.cpSync(ANTERIOR, __dirname, { recursive: true });

// ---------- Servidor ----------

async function leerCuerpo(req) {
  let texto = '';
  for await (const trozo of req) texto += trozo;
  return JSON.parse(texto || '{}');
}

async function api(req, ruta) {
  if (req.method === 'GET' && ruta === '/api/comics') return leerTodo();
  if (req.method === 'GET' && ruta === '/api/version') return verVersion();
  // Los cambios solo se aceptan en JSON: así otra página web no puede mandarlos a escondidas
  if (req.method !== 'PUT' || !String(req.headers['content-type']).startsWith('application/json')) throw new Aviso('Petición no válida');
  const { ids, valor, id, cual, fechas } = await leerCuerpo(req);
  if (ruta === '/api/leidos') return marcar('leidos', ids, Boolean(valor));
  if (ruta === '/api/tengo') return marcar('tengo', ids, Boolean(valor));
  if (ruta === '/api/deshacer') return restaurar(cual, fechas);
  if (ruta === '/api/abrir') return abrir(id);
  if (ruta === '/api/actualizar') return actualizar();
  throw new Aviso('Petición no válida');
}

// Los archivos de la web y las portadas. path.basename impide salirse de esas dos carpetas
function archivo(ruta, res) {
  const nombre = path.basename(ruta) || 'index.html';
  const esPortada = ruta.startsWith('/comics-portadas/');
  fs.readFile(path.join(esPortada ? PORTADAS : PUBLICO, nombre), (error, contenido) => {
    if (error) { res.writeHead(404); return res.end('No encontrado'); }
    res.writeHead(200, {
      'Content-Type': TIPOS[path.extname(nombre).toLowerCase()] || 'application/octet-stream',
      'Cache-Control': esPortada ? 'max-age=86400' : 'no-cache',
    });
    res.end(contenido);
  });
}

const servidor = http.createServer(async (req, res) => {
  const responder = (estado, datos) => {
    res.writeHead(estado, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify(datos));
  };
  try {
    const ruta = decodeURIComponent(new URL(req.url, DIRECCION).pathname);
    if (ruta.startsWith('/api/')) responder(200, await api(req, ruta));
    else archivo(ruta, res);
  } catch (error) {
    if (!(error instanceof Aviso)) console.error(error);
    responder(error instanceof Aviso ? 400 : 500, { error: error.message });
  }
});

const abrirNavegador = () => {
  if (!process.argv.includes('--sin-navegador')) return arrancar('explorer.exe', [DIRECCION]).catch(() => {});
};
servidor.on('error', async error => {
  if (error.code !== 'EADDRINUSE') throw error;
  console.log('La web ya estaba abierta.');
  await abrirNavegador();
  process.exit(0);
});

// El programa que se abre es un vigilante: arranca la web (este mismo archivo, con --web) y la vuelve a arrancar tras
// actualizarse. Si la versión nueva no consigue arrancar, recupera la anterior.
function vigilar(argumentos, recienActualizada = false) {
  const inicio = Date.now();
  const web = spawn(process.execPath, [__filename, '--web', ...argumentos], { stdio: 'inherit' });
  web.on('exit', codigo => {
    if (codigo === REINICIAR) {
      console.log('Actualizada. Volviendo a abrir...');
      return vigilar(['--sin-navegador'], true);
    }
    if (codigo && recienActualizada && Date.now() - inicio < 15000) {
      console.log('La versión nueva no arranca: se vuelve a la anterior.');
      volverALaAnterior();
      return vigilar(['--sin-navegador']);
    }
    process.exit(codigo ?? 1);
  });
}

if (!process.argv.includes('--web')) vigilar(process.argv.slice(2));
else {
  servidor.listen(PUERTO, '127.0.0.1', () => {
    console.log(`Comics en marcha: ${DIRECCION}\nDeja esta ventana abierta mientras uses la web.`);
    abrirNavegador();
  });
}
