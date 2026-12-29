// Comics (diseño «Aurora», 29/12). Arriba, el comic que toca y los siguientes. Debajo, los grupos; al pulsar uno salen sus comics.
// El contenido y el progreso los da el servidor; aquí solo se recuerda si ves solo la ruta esencial.
// Este archivo es el original: la web de comics independiente usa una copia idéntica, con su propio api.js y su fechas.js.

import { obtenerComics, marcarComics, tengoComic, deshacerComics, leerComic } from './api.js';
import { alCambiarDeDia } from './fechas.js';

const CLAVE_ESENCIAL = 'comics-solo-esencial';
const CUANTOS_DESPUES = 14; // se ven los que quepan: 8 como mucho, y todos en pantallas muy anchas
const POR_TANDA = 15; // los comics de un grupo se ven en cajas de 15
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
let grupoAbierto = null;   // id del grupo cuyos comics se ven; null = se ven las fichas de los grupos
let comicDelMenu = null;   // el comic del que se ha abierto el menú «⋯»

// ---------- Cálculos ----------

const leido = comic => Boolean(datos.leidos[comic.id]);
const falta = comic => comic.estado === 'falta' && !datos.tengo[comic.id];
const ruta = () => datos.rutas.find(r => r.id === rutaId) || datos.rutas[0];
// Los comics de la ruta, en su orden y con su número
const lista = () => ruta().comics.map(id => fichas.get(id)).filter(Boolean).map((comic, i) => ({ ...comic, orden: i + 1 }));
const siguiente = comics => comics.find(c => !leido(c) && !falta(c));
const sinTildes = texto => texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const sinAnio = comic => comic.titulo.replace(/ \(\d{4}\)$/, ''); // «New Avengers #4 (2005)» → «New Avengers #4»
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
// Solo dice 100 % cuando de verdad están todos
const porcentaje = (hechos, total) => `${hechos === total ? 100 : Math.min(99, Math.round(hechos / total * 100))}%`;
// Un círculo que se va llenando, con un texto dentro (lo dibuja comics.css a partir de --lleno)
function anillo(hechos, total, texto) {
  const caja = crear('span', 'co-anillo');
  caja.style.setProperty('--lleno', `${total ? Math.min(100, hechos / total * 100) : 0}%`);
  if (texto !== undefined) caja.appendChild(crear('b', '', texto));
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
const urlPortada = id => `url("/comics-portadas/${encodeURIComponent(id)}.jpg")`;

// ---------- Dibujo ----------

function pintar() {
  const comics = lista();
  const toca = siguiente(comics);
  const leidos = comics.filter(leido).length;
  const resumen = $('comics-resumen'); // el del menú de la app; la web independiente no tiene menú
  if (resumen) resumen.textContent = `${leidos} de ${comics.length}`;
  $('comics-subtitulo').textContent = `${datos.saga} · orden de lectura`;
  document.querySelectorAll('[data-comics-ruta]').forEach(b => b.setAttribute('aria-pressed', b.dataset.comicsRuta === rutaId));

  const verLista = Boolean(grupoAbierto) || filtrando();
  $('vista-comics').classList.toggle('co-con-lista', verLista);
  $('comics-grupos').hidden = verLista;
  $('comics-lista').hidden = !verLista;
  if (verLista) return pintarLista(comics, toca);
  pintarToca(comics, toca);
  pintarGrupos(comics, toca);
}

function pintarToca(comics, toca) {
  const caja = $('comics-banda');
  const textos = crear('div', 'co-toca-textos');
  const pendientes = comics.filter(c => !leido(c));
  if (!toca) {
    textos.append(
      crear('h2', '', pendientes.length ? 'Solo te quedan los que no tienes' : '¡Ruta terminada!'),
      crear('p', '', pendientes.length ? `Te faltan por conseguir ${pendientes.length}. Están en «Me faltan».` : `Has leído los ${comics.length} comics.`));
    caja.replaceChildren(textos, tarjetaRitmo(comics));
    return;
  }
  const grupo = gruposDe(comics).find(g => g.id === toca.etapa);
  textos.append(
    crear('span', 'co-toca-etiqueta', 'Te toca leer'),
    crear('h2', '', sinAnio(toca)),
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
  let grande = portada('co-toca-portada', toca);
  if (toca.archivo) { // al pulsar la portada también se abre
    const leer = boton('co-toca-leer', undefined, () => abrir(toca));
    leer.setAttribute('aria-label', `Leer ${toca.titulo}`);
    leer.appendChild(grande);
    grande = leer;
  }
  caja.replaceChildren(grande, cuerpo, ritmoPeli);

  const despues = comics.filter(c => c.orden > toca.orden && !leido(c) && !falta(c)).slice(0, CUANTOS_DESPUES);
  if (!despues.length) return;
  const siguientes = crear('div', 'co-despues');
  const fichasDespues = crear('ul');
  fichasDespues.append(...despues.map(comic => {
    const li = crear('li');
    const leer = boton('co-despues-leer', undefined, () => abrir(comic));
    leer.setAttribute('aria-label', `Leer ${comic.titulo}`);
    leer.append(portada('co-despues-portada', comic), crear('span', 'co-despues-titulo', sinAnio(comic)));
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

  if (r.quedan && r.dias > 0) {
    const cuando = r.porSemana ? 'por semana' : 'al día';
    caja.append(anillo(r.llevas, r.objetivo, r.objetivo),
      linea(negrita(r.llevas >= r.objetivo ? `${cuando}, ¡hecho!` : `${cuando} · llevas ${r.llevas}`)));
  } else {
    caja.appendChild(anillo(leidos, comics.length, r.quedan ? porcentaje(leidos, comics.length) : '✓'));
  }
  const datosPeli = crear('div');
  datosPeli.append(linea(negrita(leidos), ` de ${comics.length} leídos`));
  if (r.dias > 0) datosPeli.append(linea('Estreno: ', negrita(fechaCorta(ESTRENO))), linea(r.dias === 1 ? 'Es mañana' : `Faltan ${r.dias} días`));
  else datosPeli.append(linea('La peli ya se ha estrenado'));
  if (r.quedan && r.dias > 0) datosPeli.append(linea('Acabas el ', negrita(fechaCorta(r.fin))));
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

// Las tres portadas de la ficha de un grupo: la elegida delante y, asomando detrás, la de la mitad y la del final
function portadasDe(grupo) {
  const suyas = grupo.comics.filter(c => conPortada.has(c.id));
  const delante = fichas.get(PORTADA_DE_GRUPO[grupo.id]) || suyas[0] || grupo.comics[0];
  const detras = [suyas[Math.floor(suyas.length / 2)], suyas.at(-1)].filter(c => c && c.id !== delante.id);
  return [delante, ...new Set(detras)];
}

function pintarGrupos(comics, toca) {
  const grupos = gruposDe(comics);
  // En pantallas anchas, dos filas iguales (o una, si son pocos)
  $('comics-grupos').style.setProperty('--columnas', grupos.length > 7 ? Math.ceil(grupos.length / 2) : grupos.length);
  $('comics-grupos').replaceChildren(...grupos.map(g => {
    const b = boton('co-grupo', undefined, () => abrirGrupo(g.id));
    b.dataset.grupo = g.id;
    b.classList.toggle('actual', g.id === toca?.etapa);
    const portadas = crear('span', 'co-grupo-portadas');
    portadas.append(...portadasDe(g).map(c => portada('co-grupo-portada', c)));
    const progreso = crear('span', 'co-grupo-progreso');
    progreso.append(barra(g.leidos, g.comics.length), crear('small', '', g.leidos === g.comics.length ? `✓ ${g.leidos} leídos` : `${g.leidos} de ${g.comics.length}`));
    b.append(crear('b', '', g.nombre.replace('Antecedentes: ', 'Antes: ')), portadas, progreso);
    return b;
  }));
}
function abrirGrupo(id) {
  grupoAbierto = id;
  pintar();
  scrollTo(0, 0);
  $('comics-volver').focus({ preventScroll: true });
}
function verGrupos() {
  const estaba = grupoAbierto;
  grupoAbierto = null;
  $('comics-buscar').value = '';
  $('comics-filtro').value = 'todos';
  pintar();
  document.querySelector(`[data-grupo="${estaba}"]`)?.focus();
}
const filtrando = () => $('comics-filtro').value !== 'todos' || Boolean($('comics-buscar').value.trim());

// Los comics de un grupo, en tandas de 15 o, si se busca o se filtra, lo que salga en toda la ruta, por grupos
function pintarLista(comics, toca) {
  const filtro = $('comics-filtro').value;
  const busqueda = sinTildes($('comics-buscar').value.trim());
  const pasa = c => (!busqueda || sinTildes(c.titulo).includes(busqueda))
    && (filtro === 'todos' || (filtro === 'pendientes' && !leido(c)) || (filtro === 'leidos' && leido(c)) || (filtro === 'faltan' && falta(c)));
  const cajas = [];
  const grupos = gruposDe(comics);
  if (filtrando()) {
    for (const g of grupos) {
      const visibles = g.comics.filter(pasa);
      if (visibles.length) cajas.push(tanda(g.nombre, visibles, toca, true));
    }
    pintarBandaBusqueda(comics.filter(pasa));
  } else {
    const grupo = grupos.find(g => g.id === grupoAbierto);
    // Si casi todos son de la misma serie, basta con el número; si están mezcladas, se dice cuál es cada uno
    const cuantosDe = serie => grupo.comics.filter(c => c.serie === serie).length;
    const principal = grupo.comics.map(c => c.serie).find(serie => cuantosDe(serie) > grupo.comics.length * 0.6);
    for (let i = 0; i < grupo.comics.length; i += POR_TANDA) {
      const suyos = grupo.comics.slice(i, i + POR_TANDA);
      cajas.push(tanda(suyos.length === 1 ? `${i + 1}` : `${i + 1}–${i + suyos.length}`, suyos, toca, false, principal));
    }
    pintarBandaGrupo(grupo, toca);
  }
  $('comics-lista').classList.toggle('co-busqueda', filtrando());
  $('comics-lista').replaceChildren(...cajas);
  if (!cajas.length) $('comics-lista').appendChild(crear('p', 'co-vacio', filtro === 'faltan' && !busqueda ? 'No te falta ninguno.' : 'No hay ningún comic así.'));
}

function botonVolver() {
  const volver = boton('btn co-marcar', '‹ Volver', verGrupos);
  volver.id = 'comics-volver';
  return volver;
}

// La banda de arriba con un grupo abierto: cuánto llevas y el siguiente de ese grupo
function pintarBandaGrupo(grupo, toca) {
  const total = grupo.comics.length;
  const sigue = siguiente(grupo.comics);
  const textos = crear('div', 'co-toca-textos');
  const que = !sigue ? '' : ` · ${sigue.id === toca?.id ? 'te toca' : 'el siguiente es'} ${sinAnio(sigue)}`;
  textos.append(crear('h2', '', grupo.nombre), crear('p', '', `${grupo.leidos} de ${total} leídos${que}`));
  if (grupo.comics.some(c => c.prioridad === 'imprescindible')) textos.lastChild.append(' · ', crear('span', 'co-estrella', '★ Imprescindible'));
  const botones = crear('div', 'co-toca-botones');
  if (sigue?.archivo) botones.appendChild(boton('btn co-leer', `Leer ${sinAnio(sigue)}`, () => abrir(sigue)));
  if (sigue) {
    const marcarEste = boton('btn co-marcar', 'Marcar leído', () => marcar([sigue], true));
    marcarEste.dataset.zona = 'banda';
    const porMarcar = grupo.comics.filter(c => !leido(c) && !falta(c));
    botones.append(marcarEste, boton('btn co-marcar', 'Marcar todo el grupo', () => marcarVarios(porMarcar, `todo el grupo «${grupo.nombre}»`)));
  }
  botones.appendChild(botonVolver());
  $('comics-banda').replaceChildren(anillo(grupo.leidos, total, porcentaje(grupo.leidos, total)), textos, botones);
}
function pintarBandaBusqueda(encontrados) {
  const textos = crear('div', 'co-toca-textos');
  textos.append(crear('h2', '', 'En toda la ruta'), crear('p', '', `${encontrados.length} ${encontrados.length === 1 ? 'comic' : 'comics'}`));
  const botones = crear('div', 'co-toca-botones');
  botones.appendChild(botonVolver());
  $('comics-banda').replaceChildren(textos, botones);
}

// Una caja con comics: su círculo, su título y las portadas
function tanda(titulo, comics, toca, sinAnillo, principal) {
  const caja = crear('section', 'co-tanda');
  caja.classList.toggle('actual', comics.some(c => c.id === toca?.id));
  const leidos = comics.filter(leido).length;
  const cabecera = crear('div', 'co-tanda-cabecera');
  if (!sinAnillo) cabecera.appendChild(anillo(leidos, comics.length));
  cabecera.append(crear('h3', '', titulo), crear('span', '', sinAnillo ? `${comics.length} ${comics.length === 1 ? 'comic' : 'comics'}` : `${leidos} de ${comics.length}`));
  const ul = crear('ul');
  ul.append(...comics.map(c => fichaComic(c, c.id === toca?.id, principal)));
  caja.append(cabecera, ul);
  return caja;
}

// Un comic: al pulsar la portada se abre; el círculo lo marca y «⋯» saca el resto de opciones
function fichaComic(comic, esElQueToca, principal) {
  const li = crear('li', 'co-comic');
  li.classList.toggle('leido', leido(comic));
  li.classList.toggle('toca', esElQueToca);
  li.classList.toggle('falta', falta(comic));

  const leer = boton('co-comic-leer', undefined, () => abrir(comic));
  leer.setAttribute('aria-label', `Leer ${comic.titulo}`);
  leer.disabled = !comic.archivo || falta(comic);
  leer.appendChild(portada('co-comic-portada', comic));

  const hecho = boton('co-circulo', '✓', () => marcar([comic], !leido(comic)));
  hecho.setAttribute('aria-label', `Leído: ${comic.titulo}`);
  hecho.setAttribute('aria-pressed', leido(comic));
  hecho.title = leido(comic) ? 'Quitar de leídos' : 'Marcar como leído';
  hecho.dataset.zona = 'lista';
  hecho.dataset.id = comic.id;

  const mas = boton('co-mas', '⋯', () => abrirMenu(comic, mas));
  mas.setAttribute('aria-label', `Más opciones de ${comic.titulo}`);

  const imagen = crear('div', 'co-comic-imagen');
  imagen.append(leer, hecho, mas);
  const numero = sinAnio(comic).match(/#[^#]*$/)?.[0];
  const pie = crear('p');
  if (comic.prioridad === 'imprescindible') pie.appendChild(crear('span', 'co-estrella', '★ '));
  if (numero) pie.appendChild(crear('b', '', numero));
  // En un grupo de «New Avengers», «New Avengers Annual» se queda en «Annual»
  const serie = (comic.serie || comic.titulo).replace(/ \(.*\)$/, '').replace(`${principal} `, '');
  if (comic.serie !== principal || !numero) pie.appendChild(crear('small', '', serie));
  li.title = [comic.titulo, comic.nota, leido(comic) && `Leído el ${datos.leidos[comic.id].split('-').reverse().join('/')}`].filter(Boolean).join('\n');
  li.append(imagen, pie);
  if (falta(comic)) {
    imagen.appendChild(crear('span', 'co-falta', 'Falta'));
    li.appendChild(boton('co-mini', 'Ya lo tengo', () => tengo(comic, true)));
  }
  return li;
}

// ---------- Menú «⋯» de cada comic (uno para todas; al ser "popover", se cierra solo con Esc o pulsando fuera) ----------

function abrirMenu(comic, origen) {
  comicDelMenu = comic;
  const menu = $('comics-menu');
  $('comics-menu-datos').textContent = [comic.titulo, PRIORIDADES[comic.prioridad], comic.nota, comic.pagina && `pág. ${comic.pagina} del tomo`].filter(Boolean).join(' · ');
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
  return () => cambiar(async () => aplicar(datos[cual], await deshacerComics(cual, fechas)), 'Deshecho');
}

function marcar(comics, valor) {
  const que = comics.length === 1 ? comics[0].titulo : `${comics.length} comics`;
  return cambiar(async () => aplicar(datos.leidos, await marcarComics(comics.map(c => c.id), valor)),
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
  return cambiar(async () => aplicar(datos.tengo, await tengoComic(comic.id, valor)),
    valor ? `Ya tienes ${comic.titulo}` : `${comic.titulo} vuelve a «Me faltan»`, prepararDeshacer('tengo', [comic]));
}

async function abrir(comic) {
  avisar(`Abriendo ${comic.titulo}…`);
  try {
    const { enSuPagina } = await leerComic(comic.id);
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
    // Por http desde otro aparato no hay "clipboard": se copia a la antigua, desde un cuadro de texto
    const cuadro = crear('textarea', 'co-copia');
    cuadro.value = texto;
    $('vista-comics').appendChild(cuadro);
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

// Si la página se queda abierta de un día para otro, el objetivo se pone al día solo
alCambiarDeDia(() => { if (datos) pintar(); });

// Pulsar «Comics» en el menú de la app vuelve a la portada, con los grupos
document.addEventListener('vista-general', evento => {
  if (evento.detail === 'comics' && datos) verGrupos();
});

export async function cargarComics() {
  try {
    datos = await obtenerComics();
    fichas = new Map(datos.comics.map(c => [c.id, c]));
    conPortada = new Set(datos.portadas);
    pintar();
  } catch (error) {
    $('comics-subtitulo').textContent = 'Orden de lectura';
    avisar(`No se pudieron leer los comics: ${error.message}`);
  }
}
