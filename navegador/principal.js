// La web: la primera vez pide la carpeta y saca las portadas; las demás, abre la pantalla directamente. La carga inicio.js.
import { cargarComics } from '../web/publico/comics.js';
import { elegirCarpeta, refrescarLista, sePuede } from './carpeta.js';
import { leerGuardado } from './guardado.js';
import { sacarPortadas } from './portadas.js';
import './copias.js';

const $ = id => document.getElementById(id);
const verParte = cual => ['empezar', 'preparar', 'vista-comics'].forEach(id => { $(id).hidden = id !== cual; });

async function entrar() {
  verParte('vista-comics');
  await cargarComics();
}

$('elegir').addEventListener('click', async () => {
  $('empezar-error').textContent = '';
  try {
    await elegirCarpeta();
  } catch (error) {
    if (error.name !== 'AbortError') $('empezar-error').textContent = error.message; // AbortError: ha cerrado la ventana sin elegir
    return;
  }
  navigator.storage.persist(); // que el navegador no borre lo leído si falta sitio
  verParte('preparar');
  await sacarPortadas((hechas, total) => {
    $('preparar-barra').max = total;
    $('preparar-barra').value = hechas;
    $('preparar-numero').textContent = `${hechas} de ${total}`;
  });
  if ($('vista-comics').hidden) await entrar(); else await cargarComics();
});
$('entrar-ya').addEventListener('click', entrar);
document.addEventListener('progreso-cambiado', cargarComics);

(async () => {
  if (!sePuede || !navigator.serviceWorker) {
    verParte('empezar');
    $('elegir').hidden = true;
    $('empezar-error').textContent = 'Este navegador no puede abrir la carpeta de los comics. Abre esta misma página en Google Chrome actualizado.';
    return;
  }
  if (!await leerGuardado('lista')) return verParte('empezar');
  await entrar();
  // Si hay permiso, se ponen al día la lista y las portadas que falten
  await refrescarLista().then(() => sacarPortadas(() => {})).catch(() => {});
})();
