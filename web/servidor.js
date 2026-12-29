// Comics: la web para seguir el orden de lectura. Se abre con «Abrir Comics.cmd». No necesita instalar paquetes.
//   ../00_Guia/00_010_Checklist-comics.json → etapas, rutas y ficha de cada comic (no se modifica nunca)
//   datos/progreso.json → lo que has leído y los que has conseguido: { leidos: { id: fecha }, tengo: { id: fecha } }
//   datos/portadas/<id>.jpg → las portadas en pequeño (las saca portadas.js de tus propios archivos)
// Solo responde a este ordenador (127.0.0.1): nadie más de tu red puede entrar.

const fs = require('fs');
const path = require('path');
const http = require('http');
const { spawn } = require('child_process');

const PUERTO = 3210;
const DIRECCION = `http://127.0.0.1:${PUERTO}/`;
const MARVEL = path.join(__dirname, '..');
const LISTA = path.join(MARVEL, '00_Guia', '00_010_Checklist-comics.json');
const PUBLICO = path.join(__dirname, 'publico');
const PORTADAS = path.join(__dirname, 'datos', 'portadas');
const PROGRESO = path.join(__dirname, 'datos', 'progreso.json');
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

// ---------- Servidor ----------

async function leerCuerpo(req) {
  let texto = '';
  for await (const trozo of req) texto += trozo;
  return JSON.parse(texto || '{}');
}

async function api(req, ruta) {
  if (req.method === 'GET' && ruta === '/api/comics') return leerTodo();
  // Los cambios solo se aceptan en JSON: así otra página web no puede mandarlos a escondidas
  if (req.method !== 'PUT' || !String(req.headers['content-type']).startsWith('application/json')) throw new Aviso('Petición no válida');
  const { ids, valor, id } = await leerCuerpo(req);
  if (ruta === '/api/leidos') return marcar('leidos', ids, Boolean(valor));
  if (ruta === '/api/tengo') return marcar('tengo', ids, Boolean(valor));
  if (ruta === '/api/abrir') return abrir(id);
  throw new Aviso('Petición no válida');
}

// Los archivos de la web y las portadas. path.basename impide salirse de esas dos carpetas
function archivo(ruta, res) {
  const nombre = path.basename(ruta) || 'index.html';
  const esPortada = ruta.startsWith('/portadas/');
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
servidor.listen(PUERTO, '127.0.0.1', () => {
  console.log(`Comics en marcha: ${DIRECCION}\nDeja esta ventana abierta mientras uses la web.`);
  abrirNavegador();
});
