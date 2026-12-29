// El lector (diseño «Cine»): el comic a toda pantalla. Con la pantalla tumbada se ven dos páginas; de pie, una.
//   Pasar página: flechas, espacio, deslizar el dedo o tocar los lados. Tocar el centro enseña o esconde los botones,
//   que también se esconden solos.
import { abrirArchivo } from './carpeta.js';
import { guardar, leerGuardado } from './guardado.js';
import { marcarComics, obtenerComics } from './api.js';
import { crearTrabajador } from './trabajo.js';

const $ = id => document.getElementById(id);
const ESCONDER = 3500; // lo que tardan en esconderse los botones, en milisegundos
let pedir;             // el trabajador del lector, que se crea la primera vez
let abierto = null;    // { comic, archivo, inicio, fin, desde, hasta, imagenes }: «desde» y «hasta», lo que se ve ahora
let vez = 0;           // para no enseñar una página que ha llegado tarde
let esconder;

const sinAnio = comic => comic.titulo.replace(/ \(\d{4}\)$/, '');

export async function abrirLector(comic, comics) {
  if (!comic?.archivo) throw new Error('este comic no tiene archivo en la lista');
  const archivo = await abrirArchivo(comic);
  pedir ||= crearTrabajador();
  const cuantas = await pedir('cuantas', { archivo });
  if (!cuantas) throw new Error('no tiene páginas');
  // En un tomo, el comic va desde su página hasta donde empieza el siguiente
  const inicio = Math.min(comic.pagina || 1, cuantas) - 1;
  const siguientes = comics.filter(c => c.archivo === comic.archivo && c.pagina - 1 > inicio).map(c => c.pagina - 1);
  const fin = Math.min(cuantas, ...siguientes) - 1;
  const guardada = await leerGuardado(`pagina:${comic.id}`);
  soltarTodo();
  abierto = { comic, comics, archivo, inicio, fin, imagenes: new Map() };
  $('lector-titulo').textContent = sinAnio(comic);
  $('lector-barra').max = fin - inicio + 1;
  if (!$('lector').open) {
    $('lector').showModal();
    history.pushState({ lector: true }, ''); // así el botón «atrás» de la tablet cierra el lector y no la web
  }
  await saltarA(guardada >= inicio && guardada <= fin ? guardada : inicio);
  verBotones();
}

// ---------- Páginas ----------

// Cada página se saca una vez y queda lista para pintarse. Solo se guardan las de alrededor, para no llenar la memoria
function imagen(pagina) {
  const { imagenes, archivo } = abierto;
  if (!imagenes.has(pagina)) {
    imagenes.set(pagina, pedir('pagina', { archivo, pagina }).then(async contenido => {
      const img = new Image();
      img.src = URL.createObjectURL(contenido);
      img.draggable = false;
      await img.decode();
      return img;
    }));
  }
  return imagenes.get(pagina);
}
const soltar = promesa => promesa.then(img => URL.revokeObjectURL(img.src), () => {});
function soltarTodo() {
  vez++;
  abierto?.imagenes.forEach(soltar);
  $('lector-pagina').replaceChildren();
}

const tumbada = () => window.innerWidth > window.innerHeight * 1.15;
// ¿Van juntas esta página y la siguiente? La primera va sola, y también las que ya son dobles
async function vanJuntas(pagina) {
  const { inicio, fin } = abierto;
  if (!tumbada() || pagina <= inicio || pagina >= fin) return false;
  const dos = await Promise.all([imagen(pagina), imagen(pagina + 1)]);
  return dos.every(img => img.naturalWidth < img.naturalHeight);
}

async function irA(pagina, haciaAtras) {
  const mio = abierto, mia = ++vez;
  const { comic, inicio, fin } = mio;
  try {
    if (haciaAtras && pagina > inicio && await vanJuntas(pagina - 1).catch(() => false)) pagina--;
    if (mia !== vez) return;
    const hasta = await vanJuntas(pagina).catch(() => false) ? pagina + 1 : pagina;
    const imagenes = await Promise.all([pagina, hasta].slice(0, hasta - pagina + 1).map(imagen));
    if (mia !== vez) return;
    Object.assign(mio, { desde: pagina, hasta });
    imagenes.forEach((img, i) => { img.alt = `Página ${pagina + i - inicio + 1} de ${comic.titulo}`; });
    $('lector-pagina').replaceChildren(...imagenes);
    $('lector-error').textContent = '';
    guardar(`pagina:${comic.id}`, pagina).catch(() => {});
    for (let p = pagina - 2; p <= hasta + 2; p++) if (p >= inicio && p <= fin) imagen(p).catch(() => {});
    for (const [p, promesa] of mio.imagenes) if (p < pagina - 3 || p > hasta + 3) { mio.imagenes.delete(p); soltar(promesa); }
  } catch (error) {
    if (mia !== vez) return;
    mio.imagenes.delete(pagina); // para que se pueda volver a intentar
    Object.assign(mio, { desde: pagina, hasta: pagina });
    $('lector-pagina').replaceChildren();
    $('lector-error').textContent = `No se puede ver esta página: ${error.message || 'está estropeada'}`;
  }
  const [a, b] = [mio.desde, mio.hasta].map(p => p - inicio + 1);
  $('lector-numero').textContent = `${a === b ? a : `${a}-${b}`} de ${fin - inicio + 1}`;
  $('lector-barra').value = b;
  $('lector-barra').style.setProperty('--lleno', `${b / (fin - inicio + 1) * 100}%`);
}

// Al llegar de un salto (la barra, girar la tablet u otro día), se respetan las parejas del comic: 2-3, 4-5…
const saltarA = pagina => irA(pagina, (pagina - abierto.inicio) % 2 === 0);

const enElFinal = () => !$('lector-final').hidden;
function avanzar() {
  if (!abierto || enElFinal()) return;
  if (abierto.hasta < abierto.fin) irA(abierto.hasta + 1);
  else verFinal();
}
function retroceder() {
  if (!abierto) return;
  if (enElFinal()) $('lector-final').hidden = true;
  else if (abierto.desde > abierto.inicio) irA(abierto.desde - 1, true);
}

// ---------- Final: marcarlo y pasar al siguiente ----------

// El que tocará al marcar este: la misma cuenta que hace comics.js, con la ruta que se esté viendo
async function siguiente() {
  const datos = await obtenerComics();
  const cual = localStorage.getItem('comics-solo-esencial') ? 'esencial' : 'completa';
  const fichas = new Map(datos.comics.map(c => [c.id, c]));
  return datos.rutas.find(r => r.id === cual).comics.map(id => fichas.get(id))
    .find(c => c && c.id !== abierto.comic.id && !datos.leidos[c.id] && !(c.estado === 'falta' && !datos.tengo[c.id]));
}

async function verFinal() {
  const mio = abierto;
  const toca = await siguiente().catch(() => null);
  if (abierto !== mio) return;
  mio.toca = toca?.archivo ? toca : null;
  $('lector-terminado').textContent = `Has terminado ${sinAnio(mio.comic)}`;
  $('lector-ahora').replaceChildren(...mio.toca ? ['Ahora toca', document.createElement('br'), sinAnio(toca)] : ['¡Hecho!']);
  $('lector-final').style.setProperty('--portada', mio.toca ? `url("/comics-portadas/${encodeURIComponent(toca.id)}.jpg")` : 'none');
  $('lector-seguir').hidden = $('lector-portada').hidden = !mio.toca;
  $('lector-fallo').textContent = '';
  $('lector').classList.remove('con-botones');
  $('lector-final').hidden = false;
  $(mio.toca ? 'lector-seguir' : 'lector-leido').focus();
}

async function marcarEste(yDespues) {
  const { comic, comics, toca } = abierto;
  try {
    await marcarComics([comic.id], true);
    await guardar(`pagina:${comic.id}`, null); // si lo relee, empieza por el principio
    document.dispatchEvent(new Event('progreso-cambiado'));
    if (yDespues !== 'seguir') return $('lector').close();
    await abrirLector(toca, comics);
    $('lector-final').hidden = true;
  } catch (error) {
    $('lector-fallo').textContent = error.message;
  }
}
$('lector-seguir').addEventListener('click', () => marcarEste('seguir'));
$('lector-leido').addEventListener('click', () => marcarEste());
$('lector-repasar').addEventListener('click', retroceder);

// ---------- Botones, teclado y dedo ----------

function verBotones() {
  $('lector').classList.add('con-botones');
  clearTimeout(esconder);
  esconder = setTimeout(() => {
    if ($('lector').querySelector('.lector-botones:is(:hover, :has(:focus-visible))')) return verBotones(); // se están usando
    $('lector').classList.remove('con-botones');
  }, ESCONDER);
}

$('lector').addEventListener('close', () => {
  soltarTodo();
  abierto = null;
  clearTimeout(esconder);
  $('lector-final').hidden = true;
  $('lector-error').textContent = '';
  if (history.state?.lector) history.back();
});
window.addEventListener('popstate', () => { if ($('lector').open) $('lector').close(); });
$('lector-cerrar').addEventListener('click', () => $('lector').close());
$('lector-atras').addEventListener('click', () => { retroceder(); verBotones(); });
$('lector-alante').addEventListener('click', () => { avanzar(); if (!enElFinal()) verBotones(); });
$('lector-barra').addEventListener('input', () => { saltarA(abierto.inicio + Number($('lector-barra').value) - 1); verBotones(); });

// Al girar la tablet cambia cuántas páginas caben
let eraTumbada = tumbada();
window.addEventListener('resize', () => {
  if (tumbada() === eraTumbada) return;
  eraTumbada = tumbada();
  if (abierto) saltarA(abierto.desde);
});

document.addEventListener('keydown', evento => {
  if (!abierto || evento.target === $('lector-barra')) return;
  const enBoton = evento.target.tagName === 'BUTTON';
  if (['ArrowRight', 'PageDown'].includes(evento.key) || (evento.key === ' ' && !enBoton)) avanzar();
  else if (['ArrowLeft', 'PageUp'].includes(evento.key)) retroceder();
  else return;
  evento.preventDefault();
});

// Con ratón, moverlo enseña los botones. Con el dedo, tocar el centro
$('lector').addEventListener('pointermove', evento => { if (evento.pointerType === 'mouse' && !enElFinal()) verBotones(); });
let donde = null;
$('lector-pagina').addEventListener('pointerdown', evento => { donde = evento.isPrimary ? evento : null; }); // dos dedos: ampliar
$('lector-pagina').addEventListener('pointercancel', () => { donde = null; });
$('lector-pagina').addEventListener('pointerup', evento => {
  if (!donde || !evento.isPrimary) return;
  const x = evento.clientX - donde.clientX, y = evento.clientY - donde.clientY;
  donde = null;
  if (window.visualViewport.scale > 1.05) return; // ampliada: el dedo mueve la página
  if (Math.abs(x) > 40 && Math.abs(x) > Math.abs(y)) return x < 0 ? avanzar() : retroceder();
  if (Math.hypot(x, y) > 12) return;
  const lado = evento.clientX / window.innerWidth;
  if (lado < 0.3) retroceder();
  else if (lado > 0.7) avanzar();
  else if (evento.pointerType === 'mouse' || !$('lector').classList.contains('con-botones')) verBotones();
  else $('lector').classList.remove('con-botones');
});
