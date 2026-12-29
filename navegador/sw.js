// Trabaja entre la página y la red: da la web y las portadas guardadas, y así también abre sin internet.
// Cada versión se guarda entera y comprobada (version.js) antes de usarla. Si le falta algo, sigue la anterior y se
// vuelve a intentar al abrir la web otro día: nunca se mezclan archivos de dos versiones.
importScripts('version.js');

const RAIZ = new URL('../', self.registration.scope).href; // …/Web_Comics/
const ESTA = `version-${VERSION}`;

async function bajar(archivo, huella) {
  // Con la versión en la dirección, GitHub no puede dar una copia antigua que tenga guardada
  const respuesta = await fetch(`${RAIZ}${archivo}?v=${VERSION}`, { cache: 'no-store' });
  const datos = await respuesta.clone().arrayBuffer();
  const suma = [...new Uint8Array(await crypto.subtle.digest('SHA-256', datos))].map(n => n.toString(16).padStart(2, '0')).join('');
  if (!respuesta.ok || suma !== huella) throw new Error(`${archivo} aún no es el de esta versión`);
  return [RAIZ + archivo, new Response(datos, { headers: { 'Content-Type': respuesta.headers.get('Content-Type') } })];
}

async function instalar() {
  const bajados = await Promise.all(Object.entries(ARCHIVOS).map(([archivo, huella]) => bajar(archivo, huella)));
  const caja = await caches.open(ESTA);
  await Promise.all(bajados.map(([direccion, respuesta]) => caja.put(direccion, respuesta)));
  await self.skipWaiting();
}
async function activar() {
  const viejas = (await caches.keys()).filter(nombre => nombre !== ESTA && (nombre === 'web' || nombre.startsWith('version-')));
  await Promise.all(viejas.map(nombre => caches.delete(nombre)));
  await self.clients.claim();
}
self.addEventListener('install', evento => evento.waitUntil(instalar()));
self.addEventListener('activate', evento => evento.waitUntil(activar()));

self.addEventListener('fetch', evento => {
  const { request } = evento;
  if (request.method !== 'GET' || !request.url.startsWith('http')) return;
  const url = new URL(request.url);
  if (url.origin !== location.origin) evento.respondWith(letra(request));
  else if (url.pathname.startsWith('/comics-portadas/')) evento.respondWith(portada(url.pathname));
  else evento.respondWith(deEstaVersion(request, url));
});

async function deEstaVersion(pedido, url) {
  const direccion = url.origin + url.pathname.replace(/\/$/, '/index.html');
  return await (await caches.open(ESTA)).match(direccion) || fetch(pedido);
}

async function portada(ruta) {
  return await (await caches.open('portadas')).match(ruta) || new Response('Sin portada', { status: 404 });
}

// El tipo de letra viene de Google: se guarda para cuando no haya internet
async function letra(pedido) {
  const guardado = await caches.open('letras');
  try {
    const respuesta = await fetch(pedido);
    if (respuesta.ok || respuesta.type === 'opaque') await guardado.put(pedido, respuesta.clone());
    return respuesta;
  } catch (error) {
    const antes = await guardado.match(pedido);
    if (antes) return antes;
    throw error;
  }
}
