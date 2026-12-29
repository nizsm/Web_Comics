// Las peticiones a servidor.js. Las usa comics.js, que viene de la app: allí hay otro api.js con estas mismas funciones.

async function peticion(ruta, cuerpo) {
  const respuesta = await fetch(ruta, cuerpo && { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) })
    .catch(() => { throw new Error('la web está cerrada. Ábrela otra vez con el icono «Comics»'); });
  const datos = await respuesta.json();
  if (!respuesta.ok) throw new Error(datos.error);
  return datos;
}

export const obtenerComics = () => peticion('/api/comics');
// Estas tres devuelven cómo queda cada comic: { id: fecha o null }
export const marcarComics = (ids, valor) => peticion('/api/leidos', { ids, valor });
export const tengoComic = (id, valor) => peticion('/api/tengo', { ids: [id], valor });
export const deshacerComics = (cual, fechas) => peticion('/api/deshacer', { cual, fechas }); // cual: 'leidos' o 'tengo'
export const leerComic = id => peticion('/api/abrir', { id });
