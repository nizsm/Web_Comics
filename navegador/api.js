// Lo mismo que web/publico/api.js, con los mismos nombres, pero sin servidor: todo sale de la carpeta y de lo guardado aquí.
// index.html hace que comics.js use este archivo en lugar del otro.
import { cambiarGuardado, leerGuardado } from './guardado.js';
import { idsConPortada } from './portadas.js';
import { abrirLector } from './lector.js';

function hoy() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export async function obtenerComics() {
  const progreso = await leerGuardado('progreso');
  return { ...await leerGuardado('lista'), leidos: {}, tengo: {}, ...progreso, carpeta: 'Marvel', portadas: await idsConPortada() };
}

// Cambia varios comics a la vez y devuelve cómo queda cada uno: { id: fecha o null }
const cambiar = (cual, ids, fechaDe) => cambiarGuardado('progreso', guardado => {
  const nuevo = { leidos: {}, tengo: {}, ...guardado };
  const devolver = {};
  for (const id of ids) {
    const fecha = fechaDe(id, nuevo[cual][id]);
    if (fecha) nuevo[cual][id] = fecha; else delete nuevo[cual][id];
    devolver[id] = fecha || null;
  }
  return { nuevo, devolver };
});

export const marcarComics = (ids, valor) => cambiar('leidos', ids, (id, antes) => valor && (antes || hoy()));
export const tengoComic = (id, valor) => cambiar('tengo', [id], (_, antes) => valor && (antes || hoy()));
export const deshacerComics = (cual, fechas) => cambiar(cual, Object.keys(fechas), id => fechas[id]);

export async function leerComic(id) {
  const { comics } = await leerGuardado('lista');
  await abrirLector(comics.find(c => c.id === id), comics);
  // comics.js avisa ahora de que se ha abierto en el PC; aquí ya se está viendo, así que sobra
  setTimeout(() => { document.getElementById('comics-aviso').textContent = ''; });
  return { enSuPagina: true };
}
