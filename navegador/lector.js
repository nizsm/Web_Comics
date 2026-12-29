// El lector: enseña las páginas de un comic a pantalla completa.
//   Pasar página: flechas, espacio, deslizar el dedo o tocar los lados. Tocar el centro enseña o esconde los botones.
import { abrirArchivo } from './carpeta.js';
import { guardar, leerGuardado } from './guardado.js';
import { marcarComics } from './api.js';
import { crearTrabajador } from './trabajo.js';

const $ = id => document.getElementById(id);
let pedir;       // el trabajador del lector, que se crea la primera vez
let abierto;     // { comic, archivo, inicio, fin, pagina, imagenes }
let vez = 0;     // para no enseñar una página que ha llegado tarde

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
  abierto = { comic, archivo, inicio, fin, imagenes: new Map(), pagina: guardada >= inicio && guardada <= fin ? guardada : inicio };
  $('lector-titulo').textContent = comic.titulo;
  $('lector-barra').max = fin - inicio + 1;
  $('lector').classList.remove('con-botones');
  $('lector').showModal();
  history.pushState({ lector: true }, ''); // así el botón «atrás» de la tablet cierra el lector y no la web
  await ensenar(abierto.pagina);
}

// Cada página se pide una vez. Se guardan la de ahora y las de al lado; las demás se sueltan para no llenar la memoria
function imagen(pagina) {
  const { imagenes, archivo } = abierto;
  if (!imagenes.has(pagina)) imagenes.set(pagina, pedir('pagina', { archivo, pagina }).then(URL.createObjectURL));
  return imagenes.get(pagina);
}
const soltar = promesa => promesa.then(URL.revokeObjectURL, () => {});

async function ensenar(pagina) {
  const { comic, inicio, fin, imagenes } = abierto;
  const mia = ++vez;
  $('lector-final').hidden = pagina <= fin;
  if (pagina > fin) return;
  abierto.pagina = pagina;
  $('lector-numero').textContent = `${pagina - inicio + 1} de ${fin - inicio + 1}`;
  $('lector-barra').value = pagina - inicio + 1;
  try {
    const direccion = await imagen(pagina);
    if (mia !== vez) return;
    $('lector-imagen').src = direccion;
    $('lector-imagen').alt = `Página ${pagina - inicio + 1} de ${comic.titulo}`;
    $('lector-error').textContent = '';
    guardar(`pagina:${comic.id}`, pagina).catch(() => {});
    [pagina + 1, pagina - 1].filter(p => p >= inicio && p <= fin).forEach(p => imagen(p).catch(() => {}));
    for (const [p, promesa] of imagenes) if (Math.abs(p - pagina) > 2) { imagenes.delete(p); soltar(promesa); }
  } catch (error) {
    if (mia === vez) { $('lector-imagen').removeAttribute('src'); $('lector-error').textContent = `No se puede ver esta página: ${error.message}`; }
  }
}

const estaEnFinal = () => !$('lector-final').hidden;
function pasar(cuantas) {
  if (!abierto) return;
  const destino = estaEnFinal() ? (cuantas < 0 ? abierto.fin : abierto.fin + 1) : abierto.pagina + cuantas;
  if (destino >= abierto.inicio) ensenar(destino);
}
const cerrar = () => $('lector').close();

$('lector').addEventListener('close', () => {
  abierto.imagenes.forEach(soltar);
  abierto = null;
  vez++;
  $('lector-imagen').removeAttribute('src');
  if (history.state?.lector) history.back();
});
window.addEventListener('popstate', () => { if ($('lector').open) cerrar(); });

$('lector-cerrar').addEventListener('click', cerrar);
$('lector-barra').addEventListener('input', () => ensenar(abierto.inicio + Number($('lector-barra').value) - 1));
$('lector-volver').addEventListener('click', () => pasar(-1));
$('lector-leido').addEventListener('click', async () => {
  try {
    await marcarComics([abierto.comic.id], true);
    await guardar(`pagina:${abierto.comic.id}`, null); // si lo relee, empieza por el principio
    cerrar();
    document.dispatchEvent(new Event('progreso-cambiado'));
  } catch (error) {
    $('lector-error').textContent = `No se pudo marcar: ${error.message}`;
  }
});

document.addEventListener('keydown', evento => {
  if (!abierto || evento.target === $('lector-barra')) return;
  const pasos = { ArrowRight: 1, PageDown: 1, ArrowLeft: -1, PageUp: -1, ...(evento.target.tagName !== 'BUTTON' && { ' ': 1 }) };
  if (!pasos[evento.key]) return;
  evento.preventDefault();
  pasar(pasos[evento.key]);
});

// Tocar o deslizar sobre la página
let donde;
$('lector-pagina').addEventListener('pointerdown', evento => { donde = evento.isPrimary ? evento : null; });
$('lector-pagina').addEventListener('pointerup', evento => {
  if (!donde || !evento.isPrimary) return;
  const x = evento.clientX - donde.clientX, y = evento.clientY - donde.clientY;
  donde = null;
  if (Math.abs(x) > 40 && Math.abs(x) > Math.abs(y)) return pasar(x < 0 ? 1 : -1);
  if (Math.hypot(x, y) > 12) return;
  const lado = evento.clientX / window.innerWidth;
  if (lado < 0.3) pasar(-1);
  else if (lado > 0.7) pasar(1);
  else $('lector').classList.toggle('con-botones');
});
