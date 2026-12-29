// El botón «Instalar»: crea el icono y abre la web en su propia ventana. Solo sale cuando Chrome dice que se puede instalar.
const botones = document.querySelectorAll('.instalar');
let oferta = null; // lo que da Chrome para poder preguntar. Solo sirve una vez
const ver = si => botones.forEach(b => { b.hidden = !si; });

window.addEventListener('beforeinstallprompt', evento => {
  evento.preventDefault(); // que no salga solo el aviso de Chrome: ya está nuestro botón
  oferta = evento;
  ver(true);
});
window.addEventListener('appinstalled', () => ver(false));

botones.forEach(b => b.addEventListener('click', async () => {
  const esta = oferta;
  if (!esta) return;
  oferta = null;
  ver(false);
  try { await esta.prompt(); } catch { ver(true); oferta = esta; }
}));
