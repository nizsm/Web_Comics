// Lo primero que se carga. Espera a sw.js, que da todos los archivos de una misma versión, y entonces arranca la web.
// No importa nada más que el botón de instalar: así funciona aunque la página haya llegado a medias.
import './instalar.js';

const sw = navigator.serviceWorker;
const $ = id => document.getElementById(id);

async function prepararSw() {
  if (sw.controller) {
    // Ha llegado una versión nueva: se vuelve a cargar, si no se está leyendo ni sacando las portadas por primera vez
    sw.addEventListener('controllerchange', () => { if (!$('lector').open && $('preparar').hidden) location.reload(); });
    sw.register('sw.js', { updateViaCache: 'none' }).catch(() => {}); // sin internet sigue la guardada
    return;
  }
  const registro = await sw.register('sw.js', { updateViaCache: 'none' });
  await new Promise((bien, mal) => {
    sw.ready.then(bien);
    const nuevo = registro.installing;
    nuevo?.addEventListener('statechange', () => { if (nuevo.state === 'redundant' && !registro.active) mal(new Error('versión a medias')); });
  });
  // La primera vez, o al recargar con Ctrl+F5, la página ha venido suelta de GitHub: se carga otra vez, ya desde sw.js
  if (sessionStorage.getItem('recargada')) return;
  sessionStorage.setItem('recargada', 'si');
  location.reload();
  await new Promise(() => {}); // hasta que se recargue
}

try {
  if (sw) await prepararSw();
  sessionStorage.removeItem('recargada');
  await import('./principal.js');
} catch (error) {
  console.error(error);
  $('empezar').hidden = false;
  $('elegir').hidden = true;
  $('empezar-error').textContent = 'La web no se ha podido cargar entera: puede que se esté actualizando o que no haya internet. Vuelve a abrirla dentro de unos minutos.';
}
