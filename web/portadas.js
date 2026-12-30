// Saca la portada de cada comic de tus propios archivos y la guarda en pequeño en datos/portadas/<id>.jpg.
// No descarga nada ni toca los comics. Solo hace las que falten: para repetir una, borra su .jpg y ejecútalo otra vez.
//   node portadas.js        (necesita 7-Zip; sin portada, la web enseña el título)

const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFile, spawnSync } = require('child_process');

const MARVEL = path.join(__dirname, '..');
const SALIDA = path.join(__dirname, 'datos', 'portadas');
const SIETE_ZIP = [process.env.ProgramFiles, process.env['ProgramFiles(x86)'], process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'Programs')]
  .filter(Boolean).map(base => path.join(base, '7-Zip', '7z.exe')).find(sitio => fs.existsSync(sitio));
if (!SIETE_ZIP) { console.error('Falta 7-Zip: abre otra vez el instalador, «Instalar_Comics»'); process.exit(1); }

// Donde la portada no está en la página esperada: id → página buena (null: su archivo no trae portada)
const CORREGIDAS = {
  'Books-of-Doom_t01_2005': 2,
  'Infinity-Against-the-Tide_v01_n001-002_2013': null,
  'Avengers-World_v01_n019_2014': 2,
  'Avengers-World_v01_n020_2014': 2,
  'Secret-Wars_v03_n000_2015': 10,
  'Secret-Wars_v03_n001_2015': 21,
  'Secret-Wars_v03_n002_2015': 62,
  'Secret-Wars_v03_n003_2015': 110,
  'Secret-Wars_v03_n004_2015': 137,
  'Secret-Wars_v03_n005_2015': 164,
  'Secret-Wars_v03_n006_2015': 189,
  'Secret-Wars_v03_n007_2015': 218,
  'Secret-Wars_v03_n008_2015': 241,
  'Secret-Wars_v03_n009_2015': 266,
};
const sieteZip = argumentos => new Promise(listo => {
  execFile(SIETE_ZIP, argumentos, { encoding: 'utf8', maxBuffer: 1e8, windowsHide: true }, (error, salida) => listo(salida || ''));
});
// «pag2» antes que «pag10»: compara trozo a trozo, los números como números
function ordenNatural(a, b) {
  const [x, y] = [a, b].map(t => t.toLowerCase().split(/(\d+)/));
  for (let i = 0; i < Math.min(x.length, y.length); i++) {
    if (i % 2 ? Number(x[i]) !== Number(y[i]) : x[i] !== y[i]) return i % 2 ? x[i] - y[i] : (x[i] < y[i] ? -1 : 1);
  }
  return x.length - y.length;
}

fs.mkdirSync(SALIDA, { recursive: true });
const { comics } = JSON.parse(fs.readFileSync(path.join(MARVEL, '00_Guia', '00_010_Checklist-comics.json'), 'utf8'));
const porArchivo = new Map();
for (const comic of comics) {
  const pagina = comic.id in CORREGIDAS ? CORREGIDAS[comic.id] : comic.pagina || 1;
  if (!comic.archivo || !pagina || fs.existsSync(path.join(SALIDA, comic.id + '.jpg'))) continue;
  porArchivo.set(comic.archivo, [...(porArchivo.get(comic.archivo) || []), { id: comic.id, pagina }]);
}

// 1. Sacar de cada archivo solo las páginas que hacen falta, a una carpeta temporal (de 4 en 4 archivos, para ir más rápido)
const temporal = fs.mkdtempSync(path.join(os.tmpdir(), 'portadas-'));
const trabajos = [];
async function sacar([archivo, pedidos], numero) {
  const ruta = path.join(MARVEL, archivo);
  if (!fs.existsSync(ruta)) return console.log('No está:', archivo);
  const paginas = (await sieteZip(['l', '-slt', '-ba', '-sccUTF-8', ruta])).split(/\r?\n/)
    .filter(linea => /^Path = .*\.(jpe?g|png|webp)$/i.test(linea) && !linea.includes('__MACOSX')) // __MACOSX: restos ocultos de Mac
    .map(linea => linea.slice(7).trim()).sort(ordenNatural);
  if (!paginas.length) return console.log('Sin páginas:', archivo);
  const destino = path.join(temporal, String(numero));
  fs.mkdirSync(destino);
  const lista = path.join(destino, 'lista.txt');
  const elegidas = pedidos.map(p => ({ id: p.id, pagina: paginas[Math.min(p.pagina, paginas.length) - 1] }));
  fs.writeFileSync(lista, [...new Set(elegidas.map(e => e.pagina))].join('\n'));
  await sieteZip(['x', '-y', '-scsUTF-8', '-o' + destino, ruta, '@' + lista]);
  elegidas.forEach(e => trabajos.push(path.join(destino, e.pagina) + '|' + path.join(SALIDA, e.id + '.jpg')));
}

(async () => {
  const cola = [...porArchivo.entries()];
  let empezados = 0;
  async function turno() {
    while (empezados < cola.length) {
      const numero = empezados++;
      if (numero % 50 === 0) console.log(`${numero} de ${cola.length} archivos`);
      await sacar(cola[numero], numero);
    }
  }
  await Promise.all([turno(), turno(), turno(), turno()]);

  // 2. Reducirlas todas de una vez con Windows
  if (trabajos.length) {
    const lista = path.join(temporal, 'trabajos.txt');
    fs.writeFileSync(lista, trabajos.join('\n'));
    spawnSync('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(__dirname, 'reducir.ps1'), lista], { stdio: 'inherit' });
  }
  fs.rmSync(temporal, { recursive: true, force: true });
  console.log(`${fs.readdirSync(SALIDA).length} portadas en total (de ${comics.filter(c => c.archivo).length} comics con archivo)`);
})();
