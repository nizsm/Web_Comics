// Saca las portadas que faltan y lo va contando en un aviso, encima de los comics. Hace falta sobre todo en Android:
// al apagarse la pantalla Chrome lo corta, y al volver puede pedir otra vez permiso, que solo se da pulsando un botón.
import { cargarComics } from '../web/publico/comics.js';
import { hayPermiso, refrescarLista } from './carpeta.js';
import { guardar, leerGuardado } from './guardado.js';
import { cualesFaltan, sacarPortadas } from './portadas.js';

const $ = id => document.getElementById(id);
const CADA = 5000; // cada cuánto se enseñan las portadas nuevas, en milisegundos
const portadas = n => (n === 1 ? '1 portada' : `${n} portadas`);
let enMarcha = false;
let fallidas = []; // las que no se han podido sacar: [{ id, motivo }]

document.querySelector('#vista-comics .head').after($('faltan')); // esa sección se copia de la app: el aviso se pone desde aquí

function verAviso(titulo, texto = '', boton = '') {
  $('faltan-titulo').textContent = titulo;
  $('faltan-texto').textContent = texto;
  $('faltan-seguir').textContent = boton;
  $('faltan-seguir').hidden = !boton;
  $('faltan-cerrar').hidden = !fallidas.length;
  $('faltan').hidden = false;
}

// ---------- Que las portadas vayan saliendo solas ----------

// No se vuelve a dibujar mientras se lee, con un menú abierto o si se está usando el teclado: se perdería el sitio
const ocupada = () => $('vista-comics').hidden || $('lector').open || document.querySelector('#vista-comics :popover-open, #vista-comics button:focus-visible');
let pintadas = 0, sacadas = 0;
setInterval(() => {
  if (pintadas === sacadas || ocupada()) return;
  pintadas = sacadas;
  cargarComics();
}, CADA);

// ---------- Sacarlas ----------

// alAvanzar(hechas, total) es para la pantalla de la primera vez
export async function sacar(alAvanzar = () => {}) {
  if (enMarcha) return;
  enMarcha = true;
  fallidas = [];
  let pantalla; // que no se apague sola mientras tanto. Si se cambia de aplicación, Chrome la suelta y hay que pedirla otra vez
  const encender = async () => { if (!document.hidden) pantalla = await navigator.wakeLock?.request('screen').catch(() => null); };
  document.addEventListener('visibilitychange', encender);
  try {
    await encender();
    const conocidas = new Set(await leerGuardado('sin-portada')); // las que ya se sabe que fallan: se prueban sin decir nada
    const avisar = (await cualesFaltan()).some(c => !conocidas.has(c.id));
    const fallos = await sacarPortadas((hechas, total) => {
      sacadas++;
      alAvanzar(hechas, total);
      if (avisar) verAviso('Sacando las portadas', `${hechas} de ${total}. Puedes ir leyendo, pero no cierres la web.`);
    });
    fallidas = fallos.filter(f => !conocidas.has(f.id));
    if (fallidas.length) verAviso(`No se ${fallidas.length === 1 ? 'ha' : 'han'} podido sacar ${portadas(fallidas.length)}`, `Motivo: ${fallidas[0].motivo}`, 'Reintentar');
    else $('faltan').hidden = true;
  } catch (error) { // lo habitual: se ha quedado sin permiso
    verAviso('Faltan portadas por sacar', error.message, 'Seguir');
  } finally {
    enMarcha = false;
    document.removeEventListener('visibilitychange', encender);
    pantalla?.release();
  }
}

// Al abrir la web o al cerrar un comic: si Chrome deja leer la carpeta, sigue sin preguntar; si no, sale el aviso
export async function seguir() {
  if (enMarcha || fallidas.length) return;
  if (await hayPermiso(false)) {
    await refrescarLista().catch(() => {});
    if ((await cualesFaltan()).length) await sacar();
    return;
  }
  const conocidas = new Set(await leerGuardado('sin-portada'));
  const faltan = (await cualesFaltan()).filter(c => !conocidas.has(c.id)).length;
  if (faltan) verAviso(`Falta${faltan === 1 ? '' : 'n'} ${portadas(faltan)}`, 'Chrome necesita tu permiso para leer la carpeta y seguir.', 'Seguir');
}

$('faltan-seguir').addEventListener('click', async () => {
  if (await hayPermiso(true).catch(() => false)) return sacar();
  $('faltan-texto').textContent = 'Sin permiso no se pueden sacar. Pulsa otra vez y elige «Permitir».';
});
$('faltan-cerrar').addEventListener('click', async () => {
  $('faltan').hidden = true;
  const conocidas = await leerGuardado('sin-portada') || [];
  await guardar('sin-portada', [...conocidas, ...fallidas.map(f => f.id)]);
  fallidas = [];
});
$('lector').addEventListener('close', () => seguir().catch(() => {}));
