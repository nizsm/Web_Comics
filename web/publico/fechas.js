// alCambiarDeDia(funcion): la llama cuando ha pasado la medianoche, para volver a dibujar.
// Se mira cada 30 segundos y al volver a la página.

const avisarA = [];
let diaVisto = new Date().toDateString();

export function alCambiarDeDia(funcion) {
  avisarA.push(funcion);
}

function revisarDia() {
  const ahora = new Date().toDateString();
  if (document.hidden || ahora === diaVisto) return;
  diaVisto = ahora;
  avisarA.forEach(funcion => funcion());
}
setInterval(revisarDia, 30000);
document.addEventListener('visibilitychange', revisarDia);
