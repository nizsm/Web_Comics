// La pantalla. Arriba, el comic que toca y los siguientes. Debajo, los grupos; al pulsar uno se abre su lista.
// El contenido y el progreso los da servidor.js; aquí solo se recuerda si ves solo la ruta esencial.

async function peticion(ruta, cuerpo) {
  const respuesta = await fetch(ruta, cuerpo && { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) })
    .catch(() => { throw new Error('la web está cerrada. Ábrela otra vez con el icono «Comics»'); });
  const datos = await respuesta.json();
  if (!respuesta.ok) throw new Error(datos.error);
  return datos;
}

const CLAVE_ESENCIAL = 'comics-solo-esencial';
const CUANTOS_DESPUES = 8;
// Estreno de «Avengers: Secret Wars» en EE. UU. (el de España aún no está confirmado): si cambia, se cambia aquí
const ESTRENO = '2027-12-17';
// La portada de cada grupo. Si aquí no está, sale la de su primer comic
const PORTADA_DE_GRUPO = {
  antecedentes: 'New-Avengers_v01_n038_2005',
  shield: 'SHIELD_v01_n003_2010',
  'secret-warriors': 'Secret-Warriors_v01_n018_2009',
  'fantastic-four': 'Fantastic-Four_v01_n573_1998',
  ultimate: 'Ultimate-Comics-Ultimates_v01_n001_2011',
  'avengers-world': 'Avengers_v05_n001_2012',
  infinity: 'Infinity_v01_n001_2013',
  incursiones: 'Avengers_v05_n025_2012',
  'time-runs-out': 'Avengers_v05_n035_2012',
  'last-days': 'Ms-Marvel_v03_n019_2014',
  'secret-wars': 'Secret-Wars_v03_n001_2015',
  battleworld: 'Thors_v01_n001_2015',
  warzones: 'A-Force_v01_n001_2015',
  despues: 'New-Avengers_v05_n001_2025',
};
const $ = id => document.getElementById(id);
const PRIORIDADES = { imprescindible: 'Imprescindible', recomendable: 'Recomendable', opcional: 'Opcional' };

let datos = null;          // lo que manda el servidor
let fichas = new Map();    // id → comic
let conPortada = new Set();
let rutaId = 'completa';
try { if (localStorage.getItem(CLAVE_ESENCIAL)) rutaId = 'esencial'; } catch { /* sin memoria */ }
let grupoAbierto = null;   // id del grupo cuya lista se ve; null = se ven las portadas de los grupos
let comicDelMenu = null;   // el comic del que se ha abierto el menú «⋯»

// ---------- Cálculos ----------

const leido = comic => Boolean(datos.leidos[comic.id]);
const falta = comic => comic.estado === 'falta' && !datos.tengo[comic.id];
const ruta = () => datos.rutas.find(r => r.id === rutaId) || datos.rutas[0];
// Los comics de la ruta, en su orden y con su número
const lista = () => ruta().comics.map(id => fichas.get(id)).filter(Boolean).map((comic, i) => ({ ...comic, orden: i + 1 }));
const siguiente = comics => comics.find(c => !leido(c) && !falta(c));
const sinTildes = texto => texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const rutaWindows = comic => `${datos.carpeta}\\${comic.archivo}`.replaceAll('/', '\\');

// Fechas como «2026-12-29», igual que las guarda el servidor. A mediodía, para que el cambio de hora no mueva el día
const comoTexto = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const comoFecha = texto => new Date(`${texto}T12:00`);
const hoy = () => comoTexto(new Date());
const diasEntre = (desde, hasta) => Math.round((comoFecha(hasta) - comoFecha(desde)) / 864e5);
function sumarDias(texto, dias) {
  const d = comoFecha(texto);
  d.setDate(d.getDate() + dias);
  return comoTexto(d);
}
const fechaCorta = texto => comoFecha(texto).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' });

// Cuántos leer al día para acabar antes del estreno (hoy cuenta; el día de la peli, no). Se reparte lo que quedaba al
// empezar el día, para que el objetivo no cambie al ir marcando. Si sale menos de uno al día, se cuenta por semanas.
function ritmo(comics) {
  const quedan = comics.filter(c => !leido(c) && !falta(c)).length;
  const dias = diasEntre(hoy(), ESTRENO);
  const leidosDesde = dia => comics.filter(c => leido(c) && datos.leidos[c.id] >= dia).length;
  const porDia = dia => (quedan + leidosDesde(dia)) / Math.max(1, diasEntre(dia, ESTRENO));
  const lunes = sumarDias(hoy(), -((new Date().getDay() + 6) % 7));
  const porSemana = porDia(hoy()) <= 6 / 7;
  const desde = porSemana ? lunes : hoy();
  const objetivo = Math.max(1, Math.ceil(porDia(desde) * (porSemana ? 7 : 1)));
  const llevas = leidosDesde(desde);
  // Cuándo acabas: lo que falte por leer hoy (o esta semana) y el resto a ese ritmo
  const despues = Math.max(0, quedan - Math.max(0, objetivo - llevas));
  const fin = porSemana
    ? sumarDias(lunes, 6 + Math.ceil(despues * 7 / objetivo))
    : sumarDias(hoy(), Math.ceil(despues / objetivo));
  return { quedan, dias, porSemana, objetivo, llevas, fin };
}

function crear(etiqueta, clase, texto) {
  const nodo = document.createElement(etiqueta);
  if (clase) nodo.className = clase;
  if (texto !== undefined) nodo.textContent = texto;
  return nodo;
}
function boton(clase, texto, alPulsar) {
  const nodo = crear('button', clase, texto);
  nodo.type = 'button';
  nodo.addEventListener('click', alPulsar);
  return nodo;
}
function barra(hechos, total) {
  const caja = crear('span', 'co-barra');
  const relleno = crear('i');
  relleno.style.width = `${total ? hechos / total * 100 : 0}%`;
  caja.appendChild(relleno);
  return caja;
}
// El aviso de abajo se quita solo a los pocos segundos. Con alDeshacer lleva el botón «Deshacer» y dura algo más
let quitarAviso;
function avisar(texto, alDeshacer) {
  $('comics-aviso').textContent = texto;
  if (alDeshacer) $('comics-aviso').appendChild(boton('co-deshacer', 'Deshacer', alDeshacer));
  clearTimeout(quitarAviso);
  quitarAviso = setTimeout(() => { $('comics-aviso').textContent = ''; }, alDeshacer ? 10000 : 6000);
}

// La portada como fondo (así la imagen se recorta sola). Sin portada, una tarjeta con el título
function portada(clase, comic) {
  const caja = crear('span', clase);
  if (conPortada.has(comic.id)) caja.style.backgroundImage = urlPortada(comic.id);
  else caja.append(crear('span', 'co-sin-portada', comic.titulo));
  return caja;
}
const urlPortada = id => `url("/portadas/${encodeURIComponent(id)}.jpg")`;

// ---------- Dibujo ----------

function pintar() {
  const comics = lista();
  const toca = siguiente(comics);
  const leidos = comics.filter(leido).length;
  $('comics-subtitulo').textContent = `${datos.saga} · orden de lectura`;
  document.querySelectorAll('[data-comics-ruta]').forEach(b => b.setAttribute('aria-pressed', b.dataset.comicsRuta === rutaId));

  const verLista = Boolean(grupoAbierto) || filtrando();
  $('vista-comics').classList.toggle('co-con-lista', verLista);
  pintarToca(comics, toca);
  $('comics-grupos').hidden = verLista;
  $('comics-lista').hidden = !verLista;
  if (verLista) pintarLista(comics, toca);
  else pintarGrupos(comics, toca);
}

function pintarToca(comics, toca) {
  const caja = $('comics-toca');
  const textos = crear('div', 'co-toca-textos');
  textos.appendChild(crear('span', 'co-toca-etiqueta', 'Te toca leer'));
  const pendientes = comics.filter(c => !leido(c));
  if (!toca) {
    caja.style.removeProperty('--portada');
    textos.append(
      crear('h2', '', pendientes.length ? 'Solo te quedan los que no tienes' : '¡Ruta terminada!'),
      crear('p', '', pendientes.length ? `Te faltan por conseguir ${pendientes.length}. Están en «Me faltan».` : `Has leído los ${comics.length} comics.`));
    caja.replaceChildren(textos, tarjetaRitmo(comics));
    return;
  }
  caja.style.setProperty('--portada', conPortada.has(toca.id) ? urlPortada(toca.id) : 'none');
  const grupo = gruposDe(comics).find(g => g.id === toca.etapa);
  textos.append(
    crear('h2', '', toca.titulo),
    crear('p', '', [`${grupo.nombre} · ${grupo.leidos} de ${grupo.comics.length}`, toca.pagina && `pág. ${toca.pagina}`].filter(Boolean).join(' · ')));
  if (toca.nota) textos.appendChild(crear('p', '', toca.nota));
  if (!toca.archivo) textos.appendChild(crear('p', '', 'Lo tienes, pero la lista aún no sabe en qué archivo está.'));
  const saltados = comics.slice(0, toca.orden - 1).filter(c => !leido(c)).length;
  if (saltados) textos.appendChild(crear('p', 'co-salto', `Te saltas ${saltados} que aún no tienes`));

  const botones = crear('div', 'co-toca-botones');
  if (toca.archivo) botones.appendChild(boton('btn co-leer', 'Leer', () => abrir(toca)));
  const marcarEste = boton('btn co-marcar', 'Marcar leído', () => marcar([toca], true));
  marcarEste.dataset.zona = 'toca';
  botones.appendChild(marcarEste);
  const cuerpo = crear('div', 'co-toca-cuerpo');
  cuerpo.append(textos, botones);
  const ritmoPeli = tarjetaRitmo(comics);
  caja.replaceChildren(portada('co-toca-portada', toca), cuerpo, ritmoPeli);

  const despues = comics.filter(c => c.orden > toca.orden && !leido(c) && !falta(c)).slice(0, CUANTOS_DESPUES);
  if (!despues.length) return;
  const siguientes = crear('div', 'co-despues');
  const fichasDespues = crear('ul');
  fichasDespues.append(...despues.map(comic => {
    const li = crear('li');
    const leer = boton('co-despues-leer', undefined, () => abrir(comic));
    leer.setAttribute('aria-label', `Leer ${comic.titulo}`);
    leer.append(portada('co-despues-portada', comic), crear('span', 'co-despues-titulo', comic.titulo));
    leer.disabled = !comic.archivo;
    const hecho = boton('co-circulo', '✓', () => marcar([comic], true));
    hecho.setAttribute('aria-label', `Marcar como leído ${comic.titulo}`);
    hecho.title = 'Marcar como leído';
    hecho.dataset.zona = 'despues';
    li.append(leer, hecho);
    return li;
  }));
  siguientes.append(crear('h3', '', 'Después'), fichasDespues);
  ritmoPeli.before(siguientes);
}

// La tarjeta «Rumbo a Secret Wars»: cuántos leer para llegar al estreno con la ruta hecha
function tarjetaRitmo(comics) {
  const caja = crear('div', 'co-ritmo');
  const leidos = comics.filter(leido).length;
  const r = ritmo(comics);
  const linea = (...trozos) => { const p = crear('p'); p.append(...trozos); return p; };
  const negrita = texto => crear('b', '', texto);
  caja.appendChild(crear('h3', '', 'Rumbo a Secret Wars'));

  if (!r.quedan) caja.appendChild(crear('strong', '', '¡Listo!'));
  else if (r.dias > 0) {
    caja.appendChild(crear('strong', '', `${r.objetivo} ${r.porSemana ? 'por semana' : 'al día'}`));
    const hecho = linea(`${r.porSemana ? 'Esta semana' : 'Hoy'}: `);
    // Un círculo por comic; si son muchos, solo los números
    if (r.objetivo <= 7) {
      for (let i = 0; i < r.objetivo; i++) hecho.appendChild(crear('i', i < r.llevas ? 'co-punto hecho' : 'co-punto', i < r.llevas ? '✓' : ''));
    }
    hecho.append(r.llevas >= r.objetivo ? '¡hecho!' : `${r.llevas} de ${r.objetivo}`);
    caja.appendChild(hecho);
  }

  const progreso = crear('div', 'co-ritmo-progreso');
  progreso.append(linea(negrita(leidos), ` de ${comics.length} leídos`), barra(leidos, comics.length));
  caja.appendChild(progreso);

  const datosPeli = crear('div');
  datosPeli.appendChild(r.dias > 0
    ? linea('Estreno: ', negrita(fechaCorta(ESTRENO)), ` · ${r.dias === 1 ? 'mañana' : `faltan ${r.dias} días`}`)
    : linea('La peli ya se ha estrenado'));
  if (r.quedan && r.dias > 0) datosPeli.appendChild(linea('A este ritmo acabas el ', negrita(fechaCorta(r.fin))));
  const sinConseguir = comics.filter(c => !leido(c) && falta(c)).length;
  if (sinConseguir) datosPeli.appendChild(linea(`Sin contar ${sinConseguir === 1 ? 'el que te falta' : `los ${sinConseguir} que te faltan`}`));
  caja.appendChild(datosPeli);
  return caja;
}

// Los grupos que tienen comics en la ruta, con los suyos
const gruposDe = comics => datos.etapas.map(e => {
  const suyos = comics.filter(c => c.etapa === e.id);
  return { ...e, comics: suyos, leidos: suyos.filter(leido).length };
}).filter(g => g.comics.length);

function pintarGrupos(comics, toca) {
  const grupos = gruposDe(comics);
  const actual = grupos.find(g => g.id === toca?.etapa) || grupos[0];
  $('comics-titulo').textContent = 'Grupos';
  $('comics-cuantos').textContent = '';
  $('comics-abrir').textContent = `Ver los ${actual.comics.length} de ${actual.nombre}`;
  $('comics-abrir').onclick = () => abrirGrupo(actual.id);
  // En pantallas anchas, dos filas iguales (o una, si son pocos)
  $('comics-grupos').style.setProperty('--columnas', grupos.length > 7 ? Math.ceil(grupos.length / 2) : grupos.length);
  $('comics-grupos').replaceChildren(...grupos.map(g => {
    const b = boton('co-grupo', undefined, () => abrirGrupo(g.id));
    b.classList.toggle('actual', g === actual);
    const imagen = fichas.get(PORTADA_DE_GRUPO[g.id]) || g.comics[0];
    if (conPortada.has(imagen.id)) b.style.backgroundImage = urlPortada(imagen.id);
    const textos = crear('span', 'co-grupo-textos');
    textos.append(crear('b', '', g.nombre), crear('small', '', g.leidos === g.comics.length ? `✓ Los ${g.leidos} leídos` : `${g.leidos} de ${g.comics.length}`), barra(g.leidos, g.comics.length));
    b.appendChild(textos);
    return b;
  }));
}
function abrirGrupo(id) {
  grupoAbierto = id;
  pintar();
  $('comics-abrir').focus({ preventScroll: true });
}
function verGrupos() {
  grupoAbierto = null;
  $('comics-buscar').value = '';
  $('comics-filtro').value = 'todos';
  pintar();
}
const filtrando = () => $('comics-filtro').value !== 'todos' || Boolean($('comics-buscar').value.trim());

// La lista de un grupo o, si se busca o se filtra, lo que salga en toda la ruta
function pintarLista(comics, toca) {
  const filtro = $('comics-filtro').value;
  const busqueda = sinTildes($('comics-buscar').value.trim());
  const pasa = c => (!busqueda || sinTildes(c.titulo).includes(busqueda))
    && (filtro === 'todos' || (filtro === 'pendientes' && !leido(c)) || (filtro === 'leidos' && leido(c)) || (filtro === 'faltan' && falta(c)));
  const bloques = gruposDe(comics)
    .filter(g => filtrando() || g.id === grupoAbierto)
    .map(g => ({ ...g, visibles: g.comics.filter(pasa) }))
    .filter(g => g.visibles.length);
  const cuantos = bloques.reduce((suma, g) => suma + g.visibles.length, 0);
  $('comics-titulo').textContent = filtrando() ? 'En toda la ruta' : bloques[0]?.nombre || '';
  $('comics-cuantos').textContent = filtrando() ? `${cuantos} ${cuantos === 1 ? 'comic' : 'comics'}` : `${bloques[0]?.leidos} de ${cuantos}`;
  $('comics-abrir').textContent = '‹ Volver a los grupos';
  $('comics-abrir').onclick = verGrupos;

  $('comics-lista').replaceChildren(...bloques.map(g => {
    const bloque = crear('section', 'co-bloque');
    const cabecera = crear('div', 'co-bloque-cabecera');
    if (filtrando()) cabecera.append(crear('h3', '', g.nombre), crear('span', '', `${g.leidos} de ${g.comics.length}`)); // si no, ya sale arriba
    if (g.visibles.some(c => c.prioridad === 'imprescindible')) cabecera.append(crear('span', 'co-leyenda', '★ Imprescindible'));
    const porMarcar = g.comics.filter(c => !leido(c) && !falta(c));
    if (porMarcar.length) cabecera.appendChild(boton('co-mini', 'Marcar grupo como leído', () => marcarVarios(porMarcar, `todo el grupo «${g.nombre}»`)));
    const ul = crear('ul');
    ul.append(...g.visibles.map(c => fila(c, c.id === toca?.id)));
    bloque.append(cabecera, ul);
    return bloque;
  }));
  if (!bloques.length) $('comics-lista').appendChild(crear('p', 'co-vacio', filtro === 'faltan' && !busqueda ? 'No te falta ninguno.' : 'No hay ningún comic así.'));
}

function fila(comic, esElQueToca) {
  const li = crear('li', 'co-fila');
  li.classList.toggle('leido', leido(comic));
  li.classList.toggle('toca', esElQueToca);

  // La casilla y el título van en un <label>: se marca pulsando en cualquiera de los dos (y con la barra espaciadora)
  const etiqueta = crear('label');
  const casilla = crear('input');
  casilla.type = 'checkbox';
  casilla.checked = leido(comic);
  casilla.dataset.zona = 'lista';
  casilla.dataset.id = comic.id;
  casilla.addEventListener('change', () => marcar([comic], casilla.checked));
  const textos = crear('span', 'co-fila-textos');
  textos.appendChild(crear('b', '', comic.titulo));
  if (comic.prioridad === 'imprescindible') {
    const estrella = crear('span', 'co-estrella', ' ★');
    estrella.title = 'Imprescindible';
    textos.appendChild(estrella);
  }
  if (comic.nota) textos.appendChild(crear('small', '', comic.nota));
  etiqueta.append(casilla, crear('span', 'co-fila-orden', comic.orden), textos);
  if (leido(comic)) etiqueta.title = `Leído el ${datos.leidos[comic.id].split('-').reverse().join('/')}`;
  li.appendChild(etiqueta);

  if (falta(comic)) {
    li.append(crear('span', 'co-falta', 'Falta'), boton('co-mini', 'Ya lo tengo', () => tengo(comic, true)));
  } else if (comic.archivo) {
    const leer = boton('co-mini', 'Leer', () => abrir(comic));
    leer.setAttribute('aria-label', `Leer ${comic.titulo}`);
    li.appendChild(leer);
  }
  const mas = boton('co-mas', '⋯', () => abrirMenu(comic, mas));
  mas.setAttribute('aria-label', `Más opciones de ${comic.titulo}`);
  li.appendChild(mas);
  return li;
}

// ---------- Menú «⋯» de cada fila (uno para todas; al ser "popover", se cierra solo con Esc o pulsando fuera) ----------

function abrirMenu(comic, origen) {
  comicDelMenu = comic;
  const menu = $('comics-menu');
  $('comics-menu-datos').textContent = [PRIORIDADES[comic.prioridad], comic.pagina && `pág. ${comic.pagina} del tomo`].filter(Boolean).join(' · ');
  $('comics-menu-copiar').hidden = !comic.archivo;
  $('comics-menu-no-tengo').hidden = !(comic.estado === 'falta' && datos.tengo[comic.id]);
  menu.showPopover();
  const sitio = origen.getBoundingClientRect();
  menu.style.left = `${Math.max(8, sitio.right - menu.offsetWidth)}px`;
  const cabeDebajo = sitio.bottom + menu.offsetHeight + 8 < window.innerHeight;
  menu.style.top = `${cabeDebajo ? sitio.bottom + 4 : sitio.top - menu.offsetHeight - 4}px`;
  menu.querySelector('button:not([hidden])').focus();
}
function delMenu(accion) {
  return () => { $('comics-menu').hidePopover(); accion(comicDelMenu); };
}

// ---------- Acciones ----------

// Hace un cambio en el servidor y vuelve a dibujar sin perder el sitio del teclado:
// el foco vuelve al mismo comic o, si ya no está, al que ocupa su puesto en esa zona
async function cambiar(accion, hecho, alDeshacer) {
  const { zona, id } = document.activeElement?.dataset || {};
  const enZona = () => [...document.querySelectorAll(`#vista-comics [data-zona="${zona}"]`)];
  const puesto = zona ? enZona().indexOf(document.activeElement) : -1;
  const comics = lista();
  const seguia = grupoAbierto && grupoAbierto === siguiente(comics)?.etapa;
  try {
    await accion();
    avisar(hecho, alDeshacer);
    if (seguia) grupoAbierto = siguiente(comics)?.etapa || grupoAbierto; // al acabar un grupo, pasa solo al siguiente
  } catch (error) {
    avisar(`No se pudo guardar: ${error.message}`);
  }
  pintar();
  if (puesto < 0) return;
  const nuevos = enZona();
  (nuevos.find(n => id && n.dataset.id === id) || nuevos[Math.min(puesto, nuevos.length - 1)])?.focus({ preventScroll: true });
}

// El servidor devuelve cómo queda cada comic: { id: fecha o null }
function aplicar(guardados, cambios) {
  Object.entries(cambios).forEach(([id, fecha]) => { if (fecha) guardados[id] = fecha; else delete guardados[id]; });
}

// Prepara el «Deshacer» de un cambio: apunta cómo está ahora cada comic en 'leidos' o en 'tengo' y
// devuelve la función que lo deja igual, también el día en que se leyó
function prepararDeshacer(cual, comics) {
  const fechas = Object.fromEntries(comics.map(c => [c.id, datos[cual][c.id] || null]));
  return () => cambiar(async () => aplicar(datos[cual], await peticion('/api/deshacer', { cual, fechas })), 'Deshecho');
}

function marcar(comics, valor) {
  const que = comics.length === 1 ? comics[0].titulo : `${comics.length} comics`;
  return cambiar(async () => aplicar(datos.leidos, await peticion('/api/leidos', { ids: comics.map(c => c.id), valor })),
    valor ? `Leído: ${que}` : `Sin leer: ${que}`, prepararDeshacer('leidos', comics));
}
function marcarVarios(comics, que) {
  if (confirm(`¿Marcar como leído ${que}? ${comics.length === 1 ? 'Se marcará 1 comic' : `Se marcarán ${comics.length} comics`}. Los que te faltan por conseguir se quedan sin marcar.`)) marcar(comics, true);
}
function marcarHasta(comic) {
  const porMarcar = lista().filter(c => c.orden <= comic.orden && !leido(c) && !falta(c));
  if (!porMarcar.length) return avisar('Ya estaban todos leídos hasta ahí');
  marcarVarios(porMarcar, `todo hasta «${comic.titulo}»`);
}
function tengo(comic, valor) {
  return cambiar(async () => aplicar(datos.tengo, await peticion('/api/tengo', { ids: [comic.id], valor })),
    valor ? `Ya tienes ${comic.titulo}` : `${comic.titulo} vuelve a «Me faltan»`, prepararDeshacer('tengo', [comic]));
}

async function abrir(comic) {
  avisar(`Abriendo ${comic.titulo}…`);
  try {
    const { enSuPagina } = await peticion('/api/abrir', { id: comic.id });
    avisar(`Abierto en tu PC: ${comic.titulo}${comic.pagina && !enSuPagina ? ` (ve a la pág. ${comic.pagina})` : ''}`);
  } catch (error) {
    avisar(`No se pudo abrir: ${error.message}`);
  }
}

async function copiar(comic) {
  const texto = rutaWindows(comic);
  try {
    await navigator.clipboard.writeText(texto);
  } catch {
    // Si el navegador no lo permite, se copia a la antigua, desde un cuadro de texto
    const cuadro = crear('textarea', 'co-copia');
    cuadro.value = texto;
    document.body.appendChild(cuadro);
    cuadro.select();
    const copiado = document.execCommand('copy');
    cuadro.remove();
    if (!copiado) return avisar(`No se pudo copiar. La ruta es: ${texto}`);
  }
  avisar('Ruta copiada');
}

// ---------- Arranque ----------

// Al buscar o filtrar se mira en toda la ruta
$('comics-buscar').addEventListener('input', () => { if (datos) pintar(); });
$('comics-filtro').addEventListener('change', () => { if (datos) pintar(); });
document.querySelectorAll('[data-comics-ruta]').forEach(b => b.addEventListener('click', () => {
  if (!datos) return;
  rutaId = b.dataset.comicsRuta;
  try {
    if (rutaId === 'esencial') localStorage.setItem(CLAVE_ESENCIAL, 'si');
    else localStorage.removeItem(CLAVE_ESENCIAL);
  } catch { /* sin memoria */ }
  if (grupoAbierto && !lista().some(c => c.etapa === grupoAbierto)) grupoAbierto = null; // ese grupo no está en esta ruta
  pintar();
}));
$('comics-menu-hasta').addEventListener('click', delMenu(marcarHasta));
$('comics-menu-copiar').addEventListener('click', delMenu(copiar));
$('comics-menu-no-tengo').addEventListener('click', delMenu(comic => tengo(comic, false)));

// Si la página se queda abierta de un día para otro, el objetivo se pone al día solo. Se mira cada 30 segundos y al volver a ella
let diaPintado = hoy();
function revisarDia() {
  if (document.hidden || !datos || diaPintado === hoy()) return;
  diaPintado = hoy();
  pintar();
}
setInterval(revisarDia, 30000);
document.addEventListener('visibilitychange', revisarDia);

async function cargarComics() {
  try {
    datos = await peticion('/api/comics');
    fichas = new Map(datos.comics.map(c => [c.id, c]));
    conPortada = new Set(datos.portadas);
    pintar();
  } catch (error) {
    $('comics-subtitulo').textContent = 'Orden de lectura';
    avisar(`No se pudieron leer los comics: ${error.message}`);
  }
}
cargarComics();
