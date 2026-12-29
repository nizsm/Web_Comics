// Guardar una copia de lo leído en un archivo y traerlo de otro: una copia de aquí o el progreso.json de la web de Windows.
// Los dos son iguales: { leidos: { id: fecha }, tengo: { id: fecha } }
import { cambiarGuardado, leerGuardado } from './guardado.js';

const $ = id => document.getElementById(id);
const esGrupo = valor => Boolean(valor) && typeof valor === 'object' && !Array.isArray(valor);
const cuantos = n => (n === 1 ? '1 comic leído' : `${n} comics leídos`);

async function guardarCopia() {
  const { leidos = {}, tengo = {} } = await leerGuardado('progreso') || {};
  const enlace = document.createElement('a');
  enlace.href = URL.createObjectURL(new Blob([JSON.stringify({ leidos, tengo }, null, 2)], { type: 'application/json' }));
  enlace.download = `Comics-leidos-${new Date().toLocaleDateString('sv')}.json`; // «sv» escribe la fecha como 2026-12-29
  enlace.click();
  setTimeout(() => URL.revokeObjectURL(enlace.href), 60000);
  return `Copia con ${cuantos(Object.keys(leidos).length)}, en tus descargas.`;
}

// Suma lo del archivo a lo que ya hay: nunca desmarca nada. Si un comic está en los dos, vale la fecha más antigua
async function traer(archivo) {
  let copia;
  try { copia = JSON.parse(await archivo.text()); } catch { /* no es un archivo de los nuestros */ }
  if (!esGrupo(copia?.leidos)) throw new Error('Ese archivo no es una copia de lo leído. En Windows se llama «progreso.json».');
  const { comics } = await leerGuardado('lista');
  const conocidos = new Set(comics.map(c => c.id));
  const nuevos = await cambiarGuardado('progreso', guardado => {
    const nuevo = { leidos: {}, tengo: {}, ...guardado };
    const habia = Object.keys(nuevo.leidos).length;
    for (const cual of ['leidos', 'tengo']) {
      for (const [id, fecha] of Object.entries(esGrupo(copia[cual]) ? copia[cual] : {})) {
        if (!conocidos.has(id) || !/^\d{4}-\d\d-\d\d$/.test(fecha)) continue;
        if (!nuevo[cual][id] || fecha < nuevo[cual][id]) nuevo[cual][id] = fecha;
      }
    }
    return { nuevo, devolver: Object.keys(nuevo.leidos).length - habia };
  });
  document.dispatchEvent(new Event('progreso-cambiado'));
  return nuevos ? `Listo: se han añadido ${cuantos(nuevos)}.` : 'Ya lo tenías todo: no había nada nuevo.';
}

// Lo que ha pasado se dice en el mismo aviso que usa la pantalla de comics
let quitar;
async function hacer(tarea) {
  const aviso = $('comics-aviso');
  aviso.textContent = await tarea().catch(error => error.message);
  clearTimeout(quitar);
  quitar = setTimeout(() => { aviso.textContent = ''; }, 8000);
}

document.querySelector('.co-controles').append($('opciones'), $('opciones-menu'));
$('opciones').hidden = false;
$('opciones-menu').addEventListener('click', evento => { if (evento.target.tagName === 'BUTTON') $('opciones-menu').hidePopover(); });
$('copias-guardar').addEventListener('click', () => hacer(guardarCopia));
$('copias-traer').addEventListener('click', () => $('copias-archivo').click());
$('copias-archivo').addEventListener('change', async () => {
  const [archivo] = $('copias-archivo').files;
  if (archivo) await hacer(() => traer(archivo));
  $('copias-archivo').value = ''; // para poder elegir otra vez el mismo
});
