// Prepara una versión nueva de la web:
//   1. Escribe lo que cambia en NOVEDADES.md, en un apartado «## 1.2».
//   2. node herramientas/publicar.js 1.2            → la prepara (commit, etiqueta y descargas/), sin publicar nada
//      node herramientas/publicar.js 1.2 --publicar → y además la sube a GitHub: a tus amigas les saldrá el aviso
// En descargas/ quedan Web_Comics-1.2.zip (para quien no la tenga) y el .md para pedírsela a Claude.

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execFileSync } = require('child_process');

const RAIZ = path.join(__dirname, '..');
const WEB = path.join(RAIZ, 'web');
const DESCARGAS = path.join(RAIZ, 'descargas');
const [version, opcion] = process.argv.slice(2);
const git = (...argumentos) => execFileSync('git', ['-C', RAIZ, ...argumentos], { encoding: 'utf8' }).trim();
const parar = motivo => { console.error(motivo); process.exit(1); };

// 1.5 para lo que se nota al usarla; 1.5.1 para un retoque pequeño
if (!/^\d+\.\d+(\.\d+)?$/.test(version || '')) parar('Falta el número de versión. Ejemplo: node herramientas/publicar.js 1.2');
const etiqueta = `v${version}`;
if (!git('tag', '-l', etiqueta)) preparar();
else console.log(`La ${version} ya estaba preparada.`);

if (opcion === '--publicar') {
  // Primero la etiqueta, con los archivos; después main, que es donde las webs miran si hay versión nueva
  git('push', 'origin', etiqueta);
  git('push', '-u', 'origin', 'main');
  console.log(`Publicada la ${version}.`);
}

function preparar() {
  // La pantalla sale de la app: si allí ha cambiado algo que aquí no está, se para
  try { execFileSync(process.execPath, [path.join(__dirname, 'traer-de-la-app.js'), '--comprobar'], { stdio: ['ignore', 'ignore', 'inherit'] }); } catch { process.exit(1); }

  const novedades = (fs.readFileSync(path.join(RAIZ, 'NOVEDADES.md'), 'utf8').split(/^## /m).find(t => t.split('\n')[0].trim() === version) || '')
    .split('\n').filter(linea => linea.startsWith('- ')).map(linea => linea.slice(2).trim());
  if (!novedades.length) parar(`Escribe antes las novedades de la ${version} en NOVEDADES.md`);

  const nombres = [...fs.readdirSync(WEB), ...fs.readdirSync(path.join(WEB, 'publico')).map(n => `publico/${n}`)]
    .filter(n => n !== 'version.json' && fs.statSync(path.join(WEB, n)).isFile());
  nombres.filter(n => n.endsWith('.js')).forEach(n => execFileSync(process.execPath, ['--check', path.join(WEB, n)]));
  const archivos = Object.fromEntries(nombres.map(n => [n, crypto.createHash('sha256').update(fs.readFileSync(path.join(WEB, n))).digest('hex')]));
  const { origen } = JSON.parse(fs.readFileSync(path.join(WEB, 'version.json'), 'utf8'));
  fs.writeFileSync(path.join(WEB, 'version.json'), JSON.stringify({ version, origen, novedades, archivos }, null, 2) + '\n');

  // El .zip para instalarla y el .md que lo lleva dentro como texto
  const carpeta = path.join(DESCARGAS, 'Web_Comics');
  fs.rmSync(carpeta, { recursive: true, force: true });
  const todos = [...nombres, 'version.json'];
  todos.forEach(n => {
    fs.mkdirSync(path.dirname(path.join(carpeta, n)), { recursive: true });
    fs.copyFileSync(path.join(WEB, n), path.join(carpeta, n));
  });
  const zip = path.join(DESCARGAS, `Web_Comics-${version}.zip`);
  fs.rmSync(zip, { force: true });
  execFileSync(path.join(process.env.SystemRoot, 'System32', 'tar.exe'), ['-a', '-c', '-f', zip, '-C', DESCARGAS, 'Web_Comics']);
  fs.rmSync(carpeta, { recursive: true });
  const bloques = todos.map(n => {
    const texto = fs.readFileSync(path.join(WEB, n), 'utf8').replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').trimEnd();
    return `### Archivo: \`${n}\`\n\n\`\`\`\`\n${texto}\n\`\`\`\`\n`;
  });
  const instrucciones = fs.readFileSync(path.join(__dirname, 'instrucciones-para-claude.md'), 'utf8').replace(/`\d+ archivos`/, `\`${todos.length} archivos\``);
  fs.writeFileSync(path.join(DESCARGAS, 'Web_Comics_Instrucciones-para-Claude.md'), instrucciones + bloques.join('\n'));

  git('add', '-A');
  git('commit', '-q', '-m', `Versión ${version}\n\n${novedades.map(n => `- ${n}`).join('\n')}\n\nCo-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>`);
  git('tag', etiqueta);
  console.log(`Preparada la ${version}: descargas/Web_Comics-${version}.zip`);
}
