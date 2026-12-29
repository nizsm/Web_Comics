// Trabaja entre la página y la red: da las portadas guardadas y deja abrir la web sin internet.
// Con internet se usa siempre lo último publicado: por eso esta versión se actualiza sola.
const WEB = 'web';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', evento => evento.waitUntil(self.clients.claim()));

self.addEventListener('fetch', evento => {
  const { request } = evento;
  if (request.method !== 'GET' || !request.url.startsWith('http')) return;
  const { pathname } = new URL(request.url);
  if (pathname.startsWith('/comics-portadas/')) evento.respondWith(portada(pathname));
  else evento.respondWith(primeroLaRed(request));
});

async function portada(ruta) {
  return await (await caches.open('portadas')).match(ruta) || new Response('Sin portada', { status: 404 });
}

async function primeroLaRed(pedido) {
  const guardado = await caches.open(WEB);
  try {
    const deFuera = new URL(pedido.url).origin !== location.origin; // el tipo de letra
    const respuesta = await fetch(pedido, deFuera ? {} : { cache: 'no-cache' });
    if (respuesta.ok || respuesta.type === 'opaque') await guardado.put(pedido, respuesta.clone());
    return respuesta;
  } catch (error) {
    const antes = await guardado.match(pedido, { ignoreSearch: pedido.mode === 'navigate' });
    if (antes) return antes;
    throw error;
  }
}
