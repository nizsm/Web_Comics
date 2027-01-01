// crearTrabajador() → pedir(tarea, datos), que devuelve el resultado cuando esté. pedir.terminar() lo cierra
export function crearTrabajador() {
  const trabajador = new Worker(new URL('./trabajador.js', import.meta.url), { type: 'module' });
  const esperando = new Map();
  let ultimo = 0;
  const fallar = texto => { esperando.forEach(({ mal }) => mal(new Error(texto))); esperando.clear(); };
  trabajador.addEventListener('message', ({ data }) => {
    const { bien, mal } = esperando.get(data.numero);
    esperando.delete(data.numero);
    if (data.error) mal(new Error(data.error)); else bien(data.resultado);
  });
  trabajador.addEventListener('error', () => fallar('no se ha podido abrir el comic. Recarga la página'));
  const pedir = (tarea, datos) => new Promise((bien, mal) => {
    esperando.set(++ultimo, { bien, mal });
    trabajador.postMessage({ numero: ultimo, tarea, ...datos });
  });
  pedir.terminar = () => trabajador.terminate();
  return pedir;
}
