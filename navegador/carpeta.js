// La carpeta Marvel, que se elige una vez. Chrome la recuerda y solo la deja leer: aquí no se cambia ningún comic.
import { guardar, leerGuardado } from './guardado.js';

const LISTA = '00_Guia/00_010_Checklist-comics.json';
export const sePuede = 'showDirectoryPicker' in window;

async function archivoDe(carpeta, ruta) {
  const trozos = ruta.split('/');
  const nombre = trozos.pop();
  for (const trozo of trozos) carpeta = await carpeta.getDirectoryHandle(trozo);
  return (await carpeta.getFileHandle(nombre)).getFile();
}

const leerLista = async carpeta => JSON.parse(await (await archivoDe(carpeta, LISTA)).text());

export async function elegirCarpeta() {
  let carpeta = await window.showDirectoryPicker({ id: 'comics', mode: 'read' });
  let lista = await leerLista(carpeta).catch(() => null);
  if (!lista) { // al descomprimir, a veces queda Marvel dentro de Marvel
    const dentro = await carpeta.getDirectoryHandle('Marvel').catch(() => null);
    lista = dentro && await leerLista(dentro).catch(() => null);
    carpeta = dentro;
  }
  if (!lista) throw new Error('Esa carpeta no es: no tiene dentro «00_Guia». Elige la carpeta Marvel ya descomprimida.');
  await guardar('carpeta', carpeta);
  await guardar('lista', lista);
}

// Chrome puede volver a pedir permiso al abrirla otro día. Solo deja preguntar justo después de una pulsación
async function permisoDe(carpeta, preguntar) {
  let permiso = await carpeta.queryPermission({ mode: 'read' });
  if (permiso === 'prompt' && preguntar) permiso = await carpeta.requestPermission({ mode: 'read' });
  return permiso === 'granted';
}
export const hayPermiso = async preguntar => permisoDe(await leerGuardado('carpeta'), preguntar);

async function carpetaConPermiso(preguntar) {
  const carpeta = await leerGuardado('carpeta');
  if (!carpeta) throw new Error('elige antes la carpeta Marvel');
  if (!await permisoDe(carpeta, preguntar)) {
    throw Object.assign(new Error('Chrome necesita tu permiso para leer la carpeta'), { name: 'SinPermiso' });
  }
  return carpeta;
}

export async function abrirArchivo(comic, preguntar = true) {
  const carpeta = await carpetaConPermiso(preguntar);
  return archivoDe(carpeta, comic.archivo).catch(error => {
    throw new Error(error.name === 'NotFoundError' ? `no encuentro el archivo ${comic.archivo}` : error.message);
  });
}

// Si la lista de la carpeta ha cambiado, se guarda la nueva
export async function refrescarLista() {
  await guardar('lista', await leerLista(await carpetaConPermiso(false)));
}
