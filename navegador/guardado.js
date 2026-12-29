// Lo que se guarda en este navegador (IndexedDB): la carpeta elegida, la lista de comics, lo leído y por qué página vas.
const base = new Promise((bien, mal) => {
  const abrir = indexedDB.open('comics', 1);
  abrir.onupgradeneeded = () => abrir.result.createObjectStore('datos');
  abrir.onsuccess = () => bien(abrir.result);
  abrir.onerror = () => mal(new Error('este navegador no deja guardar datos. ¿Es una ventana de incógnito?'));
});

// Lee, cambia y guarda de una vez, para que dos cambios seguidos no se pisen. Devuelve lo que devuelva «cambio»
export async function cambiarGuardado(clave, cambio) {
  const caja = (await base).transaction('datos', 'readwrite').objectStore('datos');
  return new Promise((bien, mal) => {
    let resultado;
    const pedido = caja.get(clave);
    pedido.onsuccess = () => {
      const { nuevo, devolver } = cambio(pedido.result);
      resultado = devolver;
      caja.put(nuevo, clave);
    };
    caja.transaction.oncomplete = () => bien(resultado);
    caja.transaction.onerror = caja.transaction.onabort = () => mal(new Error('no se ha podido guardar'));
  });
}
export const guardar = (clave, nuevo) => cambiarGuardado(clave, () => ({ nuevo }));

export async function leerGuardado(clave) {
  const pedido = (await base).transaction('datos').objectStore('datos').get(clave);
  return new Promise((bien, mal) => {
    pedido.onsuccess = () => bien(pedido.result);
    pedido.onerror = () => mal(new Error('no se ha podido leer lo guardado'));
  });
}
