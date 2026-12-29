// Antes de subir la versión de navegador: apunta en navegador/version.js la huella de cada archivo.
//   node herramientas/preparar-navegador.js               la escribe
//   node herramientas/preparar-navegador.js --comprobar   solo dice si está al día
// Con esa lista, sw.js no usa una versión nueva hasta tenerla entera: GitHub reparte los archivos poco a poco.
const fs = require('fs');
const path = require('path');
const { createHash } = require('crypto');

const RAIZ = path.join(__dirname, '..');
const DESTINO = path.join(RAIZ, 'navegador', 'version.js');
const NO_VAN = ['navegador/sw.js', 'navegador/version.js', 'navegador/unrar/LICENCIAS.txt'];
const DE_LA_WEB = ['comics.js', 'comics.css', 'estilos.css', 'fechas.js'].map(f => `web/publico/${f}`);

const propios = fs.readdirSync(path.join(RAIZ, 'navegador'), { recursive: true, withFileTypes: true })
  .filter(f => f.isFile())
  .map(f => path.relative(RAIZ, path.join(f.parentPath, f.name)).replaceAll('\\', '/'))
  .filter(f => !NO_VAN.includes(f));
const huella = datos => createHash('sha256').update(datos).digest('hex');
const archivos = Object.fromEntries([...propios, ...DE_LA_WEB].sort().map(f => [f, huella(fs.readFileSync(path.join(RAIZ, f)))]));
const texto = `// Lo escribe herramientas/preparar-navegador.js: no se cambia a mano
self.VERSION = '${huella(JSON.stringify(archivos)).slice(0, 12)}';
self.ARCHIVOS = ${JSON.stringify(archivos, null, 2)};
`;

const alDia = fs.existsSync(DESTINO) && fs.readFileSync(DESTINO, 'utf8') === texto;
if (process.argv.includes('--comprobar')) {
  console.log(alDia ? 'version.js está al día.' : 'Falta ejecutar: node herramientas/preparar-navegador.js');
  process.exitCode = alDia ? 0 : 1;
} else {
  fs.writeFileSync(DESTINO, texto);
  console.log(alDia ? 'version.js ya estaba al día.' : 'version.js escrito: ya se puede subir.');
}
