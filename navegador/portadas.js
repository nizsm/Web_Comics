// Las portadas en pequeño, sacadas de los comics de la carpeta. Se guardan en el navegador y sw.js las sirve a la pantalla.
import { leerGuardado } from './guardado.js';
import { abrirArchivo } from './carpeta.js';
import { crearTrabajador } from './trabajo.js';

// Donde la portada no está en la página esperada: id → página buena (null: su archivo no trae portada). Igual que en web/portadas.js
const CORREGIDAS = {
  'Books-of-Doom_t01_2005': 2,
  'Infinity-Against-the-Tide_v01_n001-002_2013': null,
  'Avengers-World_v01_n019_2014': 2,
  'Avengers-World_v01_n020_2014': 2,
  'Secret-Wars_v03_n000_2015': 10,
  'Secret-Wars_v03_n001_2015': 21,
  'Secret-Wars_v03_n002_2015': 62,
  'Secret-Wars_v03_n003_2015': 110,
  'Secret-Wars_v03_n004_2015': 137,
  'Secret-Wars_v03_n005_2015': 164,
  'Secret-Wars_v03_n006_2015': 189,
  'Secret-Wars_v03_n007_2015': 218,
  'Secret-Wars_v03_n008_2015': 241,
  'Secret-Wars_v03_n009_2015': 266,
};

const caja = () => caches.open('portadas');
const direccion = id => `/comics-portadas/${encodeURIComponent(id)}.jpg`;

export async function idsConPortada() {
  const guardadas = await (await caja()).keys();
  return guardadas.map(({ url }) => decodeURIComponent(url.split('/').pop()).replace(/\.jpg$/, ''));
}

// Saca las que falten. avisar(hechas, total) se llama con cada una. Si se corta, otro día sigue por donde iba.
export async function sacarPortadas(avisar) {
  const tienen = new Set(await idsConPortada());
  const { comics } = await leerGuardado('lista');
  const todas = comics.filter(c => c.archivo && CORREGIDAS[c.id] !== null);
  const porArchivo = Map.groupBy(todas.filter(c => !tienen.has(c.id)), c => c.archivo);
  const cola = [...porArchivo.values()];
  const guardadas = await caja();
  let hechas = todas.length - cola.flat().length;
  avisar(hechas, todas.length);

  async function turno() {
    const pedir = crearTrabajador();
    for (let grupo = cola.shift(); grupo; grupo = cola.shift()) {
      try {
        const archivo = await abrirArchivo(grupo[0], false);
        for (const comic of grupo) {
          const imagen = await pedir('portada', { archivo, pagina: (CORREGIDAS[comic.id] || comic.pagina || 1) - 1 });
          await guardadas.put(direccion(comic.id), new Response(imagen));
        }
      } catch (error) {
        console.warn(`Sin portada: ${grupo[0].archivo} (${error.message})`); // la web enseña el título
      }
      hechas += grupo.length;
      avisar(hechas, todas.length);
    }
  }
  await Promise.all([turno(), turno()]); // de dos en dos: más ahogaría una tablet
}
