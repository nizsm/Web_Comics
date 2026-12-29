// La pantalla de esta web es la sección Comics de App_MiSemana: allí se hacen los cambios y aquí se copian.
//   node herramientas/traer-de-la-app.js              → copia lo que haya cambiado
//   node herramientas/traer-de-la-app.js --comprobar  → solo dice si falta algo por copiar (lo usa publicar.js)
// Se copian comics.js, comics.css y el trozo de index.html con la sección. Lo demás es propio de esta web: el servidor,
// las actualizaciones, y api.js y fechas.js, que hacen lo mismo que los de la app con los mismos nombres.
// Si la app está en otra carpeta, se indica con la variable APP_MISEMANA.

const fs = require('fs');
const os = require('os');
const path = require('path');

const APP = path.join(process.env.APP_MISEMANA || path.join(os.homedir(), 'Documents', 'Claude', 'App_MiSemana'), 'public');
const WEB = path.join(__dirname, '..', 'web', 'publico');
const leer = (...sitio) => fs.readFileSync(path.join(...sitio), 'utf8').replace(/\r\n/g, '\n');
const SECCION = /[ ]*<section class="vista" id="vista-comics"[\s\S]*?<\/section>/;

function seccionDeLaApp() {
  const [seccion] = leer(APP, 'index.html').match(SECCION) || [];
  if (!seccion) throw new Error('No encuentro la sección Comics en el index.html de la app');
  // En la app empieza oculta (hay más secciones) y va 4 espacios más adentro
  return seccion.replace('id="vista-comics" hidden', 'id="vista-comics"').replace(/^ {4}/gm, '');
}

const nuevos = {
  'comics.js': leer(APP, 'js', 'comics.js'),
  'comics.css': leer(APP, 'css', 'comics.css'),
  'index.html': leer(WEB, 'index.html').replace(SECCION, () => seccionDeLaApp()),
  // La versión de navegador usa los mismos comics.js y comics.css; solo tiene su propia página, que empieza con la sección oculta
  '../../navegador/index.html': leer(WEB, '../../navegador/index.html')
    .replace(SECCION, () => seccionDeLaApp().replace('id="vista-comics"', 'id="vista-comics" hidden')),
};
const cambiados = Object.keys(nuevos).filter(nombre => !fs.existsSync(path.join(WEB, nombre)) || leer(WEB, nombre) !== nuevos[nombre]);

if (!cambiados.length) console.log('La web ya está igual que la app.');
else if (process.argv.includes('--comprobar')) {
  console.error(`La app ha cambiado (${cambiados.join(', ')}). Ejecuta «node herramientas/traer-de-la-app.js» y prueba la web antes de publicar.`);
  process.exitCode = 1;
} else {
  cambiados.forEach(nombre => fs.writeFileSync(path.join(WEB, nombre), nuevos[nombre]));
  console.log(`Copiado de la app: ${cambiados.join(', ')}. Falta probar la web.`);
}
