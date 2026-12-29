// Trabaja aparte, para que la pantalla no se pare mientras se abre un comic o se encoge una portada.
import { paginas, sacarPagina } from './archivos.js';

let ultimo = {}; // el índice del último archivo, para no leerlo en cada página
const indice = archivo => {
  const clave = `${archivo.name}|${archivo.size}|${archivo.lastModified}`;
  if (ultimo.clave !== clave) ultimo = { clave, lista: paginas(archivo) };
  return ultimo.lista;
};

async function portada(imagen) {
  const mapa = await createImageBitmap(imagen);
  const doble = mapa.width > mapa.height; // portada doble: la delantera es la mitad derecha
  const x = doble ? Math.floor(mapa.width / 2) : 0, ancho = mapa.width - x;
  const escala = Math.min(1, 360 / ancho, 540 / mapa.height);
  const lienzo = new OffscreenCanvas(Math.max(1, Math.round(ancho * escala)), Math.max(1, Math.round(mapa.height * escala)));
  const pincel = lienzo.getContext('2d');
  pincel.imageSmoothingQuality = 'high';
  pincel.drawImage(mapa, x, 0, ancho, mapa.height, 0, 0, lienzo.width, lienzo.height);
  mapa.close();
  return lienzo.convertToBlob({ type: 'image/jpeg', quality: 0.82 });
}

const tareas = {
  cuantas: async ({ archivo }) => (await indice(archivo)).length,
  pagina: async ({ archivo, pagina }) => sacarPagina(archivo, (await indice(archivo))[pagina]),
  portada: async ({ archivo, pagina }) => {
    const lista = await indice(archivo);
    return portada(await sacarPagina(archivo, lista[Math.min(pagina, lista.length - 1)]));
  },
};

addEventListener('message', async ({ data: { numero, tarea, ...datos } }) => {
  try {
    postMessage({ numero, resultado: await tareas[tarea](datos) });
  } catch (error) {
    postMessage({ numero, error: error.message });
  }
});
