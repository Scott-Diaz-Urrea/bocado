import { S, load, save, replaceAll, COMIDAS, hoyStr, addDays, dia, uid, touchReciente } from './store.js';
import { ACTIVIDAD, METAS, objetivoDesde, macrosDe, paraGramos, sumar, imc, imcTexto, reposo } from './calc.js';
import { ALIMENTOS } from './alimentos.js';
import * as OFF from './off.js';
import { abrirEscaner, cerrarEscaner } from './scan.js';

const app = document.getElementById('app');
const BASE = new Map(ALIMENTOS.map(a => [a.id, a]));
const offCache = new Map();          // resultados de Open Food Facts aún no guardados
let fecha = hoyStr();                // día que se está viendo
let receta = null;                   // receta en preparación
let busqueda = { texto: '', online: [], estado: '', soloChile: true };

load();

// ---------- utilidades ----------
const h = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (n, d = 0) => (n == null ? '–' : Number(n).toLocaleString('es-CL', { maximumFractionDigits: d, minimumFractionDigits: 0 }));
const norm = s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const numIn = v => { const n = parseFloat(String(v).replace(',', '.')); return Number.isFinite(n) ? n : null; };
const comida = id => COMIDAS.find(c => c.id === id) || COMIDAS[0];
const go = r => { location.hash = r; };

function toast(msg) {
  const t = document.createElement('div');
  t.className = 'toast'; t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => t.classList.add('out'), 2200);
  setTimeout(() => t.remove(), 2700);
}

function guardar() { if (!save()) toast('No se pudo guardar: el almacenamiento del navegador está lleno.'); }

export function alimento(id) {
  return BASE.get(id) || S.mis.find(a => a.id === id) || offCache.get(id) || null;
}

function porcionesDe(a) {
  return [...(a.por || []), ...(S.porciones[a.id] || [])];
}

function fechaLarga(f) {
  const hoy = hoyStr();
  if (f === hoy) return 'Hoy';
  if (f === addDays(hoy, -1)) return 'Ayer';
  if (f === addDays(hoy, 1)) return 'Mañana';
  const [y, m, d] = f.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('es-CL', { weekday: 'long', day: 'numeric', month: 'long' });
}

function tabs(activa) {
  const t = [['hoy', '🍽️', 'Hoy'], ['progreso', '📈', 'Progreso'], ['mis', '⭐', 'Mis alimentos'], ['ajustes', '⚙️', 'Ajustes']];
  return '<nav class="tabs">' + t.map(([id, ic, n]) =>
    `<a href="#/${id}" class="${id === activa ? 'on' : ''}"><span>${ic}</span>${n}</a>`).join('') + '</nav>';
}

function top(titulo, atras) {
  return `<header class="top">${atras ? `<button class="back" data-act="atras" aria-label="Volver">‹</button>` : '<span class="logo">🥑</span>'}<h1>${h(titulo)}</h1></header>`;
}

// ---------- router ----------
function route() {
  cerrarEscaner();
  const parts = location.hash.replace(/^#\/?/, '').split('/').map(decodeURIComponent);
  const [r, a, b] = parts;
  if (!S.perfil && r !== 'perfil') return go('#/perfil');
  window.scrollTo(0, 0);
  switch (r) {
    case 'perfil': return vPerfil();
    case 'agregar': return vAgregar(a || 'desayuno');
    case 'alimento': return vAlimento(a, b || 'desayuno');
    case 'editar': return vEditar(a);
    case 'escanear': return vEscanear(a || 'desayuno');
    case 'rapido': return vRapido(a || 'desayuno');
    case 'nuevo': return vNuevo(a, b);
    case 'receta': return vReceta(a || 'almuerzo');
    case 'progreso': return vProgreso();
    case 'mis': return vMis();
    case 'ajustes': return vAjustes();
    default: return vHoy();
  }
}
window.addEventListener('hashchange', route);

// ---------- Perfil (primera vez o editar) ----------
function vPerfil() {
  const p = S.perfil || { sexo: 'm', edad: 30, peso: 70, altura: 165, actividad: 'lig', meta: 'mantener' };
  const nuevo = !S.perfil;
  app.innerHTML = top(nuevo ? 'Hola, esto es Bocado' : 'Mis datos', !nuevo) + `
  <main class="pad">
    ${nuevo ? `<p class="lead">Cuéntame un poco de ti para calcular cuántas calorías te convienen al día. Todo queda solo en este teléfono.</p>` : ''}
    <form id="fperfil" class="card form">
      <label>Sexo
        <div class="seg"><input type="radio" name="sexo" value="m" id="sm" ${p.sexo === 'm' ? 'checked' : ''}><label for="sm">Mujer</label>
        <input type="radio" name="sexo" value="h" id="sh" ${p.sexo === 'h' ? 'checked' : ''}><label for="sh">Hombre</label></div></label>
      <div class="row3">
        <label>Edad<input name="edad" inputmode="numeric" value="${p.edad}" required></label>
        <label>Peso (kg)<input name="peso" inputmode="decimal" value="${fmt(p.peso, 1)}" required></label>
        <label>Altura (cm)<input name="altura" inputmode="numeric" value="${p.altura}" required></label>
      </div>
      <label>¿Cuánto te mueves?</label>
      <div class="opts">${ACTIVIDAD.map(a => `<label class="opt"><input type="radio" name="actividad" value="${a.id}" ${p.actividad === a.id ? 'checked' : ''}><span><b>${a.n}</b><small>${a.d}</small></span></label>`).join('')}</div>
      <label>¿Qué quieres lograr?</label>
      <div class="opts">${METAS.map(m => `<label class="opt"><input type="radio" name="meta" value="${m.id}" ${p.meta === m.id ? 'checked' : ''}><span><b>${m.n}</b><small>${m.d}</small></span></label>`).join('')}</div>
      <button class="btn primary big">${nuevo ? 'Calcular mi meta' : 'Guardar'}</button>
      <p class="fine">El cálculo usa la ecuación de Mifflin-St Jeor y sirve para personas adultas. Si estás embarazada, amamantando, eres menor de edad o tienes una condición de salud, pide la meta a un nutricionista y escríbela en Ajustes.</p>
    </form>
  </main>`;
  app.querySelector('#fperfil').onsubmit = e => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const np = {
      sexo: fd.get('sexo'), edad: numIn(fd.get('edad')), peso: numIn(fd.get('peso')),
      altura: numIn(fd.get('altura')), actividad: fd.get('actividad'), meta: fd.get('meta'),
    };
    if (!np.edad || np.edad < 15 || np.edad > 100) return toast('Revisa la edad (15 a 100 años).');
    if (!np.peso || np.peso < 30 || np.peso > 300) return toast('Revisa el peso en kilos.');
    if (!np.altura || np.altura < 120 || np.altura > 230) return toast('Revisa la altura en centímetros.');
    const pesoCambio = !S.perfil || S.perfil.peso !== np.peso;
    S.perfil = np;
    if (!S.objetivo || !S.objetivo.manual) S.objetivo = objetivoDesde(np);
    if (pesoCambio) registrarPeso(np.peso);
    guardar();
    if (S.objetivo.bajoPiso) toast('Tu meta quedó en el mínimo recomendado para no comer de menos.');
    go('#/hoy');
  };
}

function registrarPeso(kg, f = hoyStr()) {
  S.pesos = S.pesos.filter(x => x.f !== f);
  S.pesos.push({ f, kg });
  S.pesos.sort((a, b) => a.f.localeCompare(b.f));
}

// ---------- Hoy ----------
function anillo(consumido, meta) {
  const r = 70, L = 2 * Math.PI * r;
  const frac = meta > 0 ? Math.min(consumido / meta, 1) : 0;
  const pasado = consumido > meta;
  return `<svg viewBox="0 0 170 170" class="ring" aria-hidden="true">
    <circle cx="85" cy="85" r="${r}" class="ring-bg"/>
    <circle cx="85" cy="85" r="${r}" class="ring-fg ${pasado ? 'over' : ''}" stroke-dasharray="${L}" stroke-dashoffset="${L * (1 - frac)}" transform="rotate(-90 85 85)"/>
  </svg>`;
}

function barra(nombre, v, meta, cls) {
  const pct = meta ? Math.min(100, v / meta * 100) : 0;
  return `<div class="mac"><div class="mac-t"><span>${nombre}</span><b>${fmt(v)} / ${fmt(meta)} g</b></div>
    <div class="mac-bar"><i class="${cls}" style="width:${pct}%"></i></div></div>`;
}

function vHoy() {
  const d = dia(fecha), o = S.objetivo;
  const t = sumar(d.items);
  const resta = o.kcal - t.k;
  const vasos = Math.max(8, d.agua + 1);
  app.innerHTML = top('Bocado') + `
  <main class="pad">
    <div class="datebar">
      <button data-act="dia" data-d="-1" aria-label="Día anterior">‹</button>
      <b>${h(fechaLarga(fecha))}</b>
      <button data-act="dia" data-d="1" aria-label="Día siguiente" ${fecha >= hoyStr() ? 'disabled' : ''}>›</button>
    </div>
    <section class="card resumen">
      <div class="ring-wrap">${anillo(t.k, o.kcal)}
        <div class="ring-txt"><b>${fmt(Math.abs(resta))}</b><span>${resta >= 0 ? 'kcal disponibles' : 'kcal sobre tu meta'}</span></div>
      </div>
      <div class="nums">
        <div><span>Meta</span><b>${fmt(o.kcal)}</b></div>
        <div><span>Comido</span><b>${fmt(t.k)}</b></div>
      </div>
      <div class="macs">
        ${barra('Proteína', t.p, o.p, 'pr')}
        ${barra('Carbohidratos', t.c, o.c, 'ca')}
        ${barra('Grasa', t.g, o.g, 'gr')}
      </div>
    </section>
    ${COMIDAS.map(cm => {
      const it = d.items.filter(i => i.comida === cm.id);
      const kc = sumar(it).k;
      const ayer = (S.dias[addDays(fecha, -1)]?.items || []).filter(i => i.comida === cm.id);
      return `<section class="card meal">
        <div class="meal-h"><span class="mic">${cm.ic}</span><h2>${cm.n}</h2><span class="kc">${it.length ? fmt(kc) + ' kcal' : ''}</span>
          <a class="add" href="#/agregar/${cm.id}" aria-label="Agregar a ${cm.n}">+</a></div>
        ${it.length ? '<ul class="items">' + it.map(i => `<li><a href="#/editar/${i.id}"><span class="in">${h(i.n)}<small>${h(i.cant)}</small></span><b>${fmt(i.k)}</b></a></li>`).join('') + '</ul>'
          : (ayer.length ? `<button class="link" data-act="repetir" data-c="${cm.id}">↻ Repetir lo de ayer (${fmt(sumar(ayer).k)} kcal)</button>` : '')}
      </section>`;
    }).join('')}
    <section class="card agua">
      <div class="meal-h"><span class="mic">💧</span><h2>Agua</h2><span class="kc">${fmt(d.agua * S.vasoMl / 1000, 2)} L</span></div>
      <div class="vasos">${Array.from({ length: vasos }, (_, i) => `<button class="vaso ${i < d.agua ? 'lleno' : ''}" data-act="agua" data-n="${i + 1}" aria-label="Vaso ${i + 1}"></button>`).join('')}</div>
      <p class="fine">Toca un vaso para marcarlo (${S.vasoMl} ml cada uno).</p>
    </section>
    ${avisos()}
  </main>` + tabs('hoy');
}

function avisos() {
  let out = '';
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const instalada = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  if (ios && !instalada && !localStorage.getItem('bocado_ios_ok')) {
    out += `<section class="card tip"><b>Instálala en tu iPhone</b><p>Toca <b>Compartir</b> y luego <b>Añadir a pantalla de inicio</b>. Así se abre como app y Safari no borra tus datos si pasas días sin usarla.</p><button class="link" data-act="iosok">Entendido</button></section>`;
  }
  const dias = Object.keys(S.dias).filter(f => S.dias[f].items.length).length;
  const viejo = !S.respaldo || (Date.now() - new Date(S.respaldo).getTime()) > 30 * 864e5;
  if (dias >= 7 && viejo) out += `<section class="card tip"><b>Haz un respaldo</b><p>Tus datos viven solo en este teléfono. Guarda una copia en Ajustes por si cambias de equipo.</p><a class="link" href="#/ajustes">Ir a Ajustes</a></section>`;
  return out;
}

// ---------- Agregar (buscar) ----------
function itemLista(a, c, extra = '') {
  return `<li><a href="#/alimento/${encodeURIComponent(a.id)}/${c}"><span class="in">${h(a.n)}<small>${fmt(a.k)} kcal por 100 g${extra}</small></span><span class="chev">›</span></a></li>`;
}

function buscarLocal(texto) {
  const pal = norm(texto).split(/\s+/).filter(Boolean);
  if (!pal.length) return [];
  const todos = [...S.mis, ...ALIMENTOS];
  return todos.filter(a => { const n = norm(a.n); return pal.every(p => n.includes(p)); }).slice(0, 40);
}

function vAgregar(c) {
  const enReceta = c === 'receta';
  const titulo = enReceta ? 'Ingrediente para la receta' : 'Agregar a ' + comida(c).n;
  const rec = S.recientes.map(alimento).filter(Boolean).slice(0, 12);
  const fav = S.favoritos.map(alimento).filter(Boolean);
  app.innerHTML = top(titulo, true) + `
  <main class="pad">
    <div class="search"><input id="q" type="search" placeholder="Buscar: pan, palta, arroz…" value="${h(busqueda.texto)}" autocomplete="off" enterkeyhint="search"></div>
    ${enReceta ? '' : `<div class="quick">
      <a class="qbtn" href="#/escanear/${c}"><span>▥</span>Código de barras</a>
      <a class="qbtn" href="#/rapido/${c}"><span>⚡</span>Solo calorías</a>
      <a class="qbtn" href="#/nuevo/${c}"><span>✎</span>Crear alimento</a>
      <a class="qbtn" href="#/receta/${c}"><span>🥣</span>Receta</a>
    </div>`}
    <div id="res"></div>
  </main>`;
  const q = app.querySelector('#q'), res = app.querySelector('#res');
  const pintar = () => {
    const t = q.value.trim();
    busqueda.texto = t;
    if (!t) {
      res.innerHTML = (fav.length ? `<h3 class="sub">Favoritos</h3><ul class="list card">${fav.map(a => itemLista(a, c)).join('')}</ul>` : '') +
        (rec.length ? `<h3 class="sub">Recientes</h3><ul class="list card">${rec.map(a => itemLista(a, c)).join('')}</ul>` : '') +
        `<h3 class="sub">Explorar la base</h3><div class="grupos">${[...new Set(ALIMENTOS.map(a => a.gr))].map(g => `<button class="chip" data-act="grupo" data-g="${h(g)}">${h(g)}</button>`).join('')}</div>`;
      return;
    }
    const loc = buscarLocal(t);
    res.innerHTML = (loc.length ? `<ul class="list card">${loc.map(a => itemLista(a, c, a.code ? ' · envasado' : '')).join('')}</ul>` : `<p class="empty">No está en la base del teléfono.</p>`) +
      `<div class="online card">
        <div class="online-h"><b>Productos envasados</b><label class="sw"><input type="checkbox" id="cl" ${busqueda.soloChile ? 'checked' : ''}> Solo Chile</label></div>
        <p class="fine">Busca marcas en Open Food Facts (necesita internet).</p>
        <button class="btn" data-act="online">Buscar “${h(t)}” en internet</button>
        <div id="onres">${busqueda.estado}${busqueda.online.length ? '<ul class="list">' + busqueda.online.map(a => itemLista(a, c, ' · envasado')).join('') + '</ul>' : ''}</div>
      </div>`;
    res.querySelector('#cl').onchange = e => { busqueda.soloChile = e.target.checked; };
  };
  q.oninput = () => { busqueda.online = []; busqueda.estado = ''; pintar(); };
  pintar();
  res.addEventListener('click', async e => {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    if (b.dataset.act === 'grupo') { q.value = ''; mostrarGrupo(b.dataset.g, c, res); }
    if (b.dataset.act === 'online') {
      const t = q.value.trim();
      busqueda.estado = '<p class="fine">Buscando…</p>'; busqueda.online = []; pintar();
      try {
        const r = await OFF.buscar(t, busqueda.soloChile);
        r.forEach(a => offCache.set(a.id, a));
        busqueda.online = r;
        busqueda.estado = r.length ? '' : '<p class="fine">No encontré productos con ese nombre. Prueba otra palabra, quita “Solo Chile” o escanea el código de barras.</p>';
      } catch (err) {
        busqueda.estado = '<p class="fine">No pude conectarme. Revisa tu internet e inténtalo de nuevo.</p>';
      }
      if (q.value.trim() === t) pintar();
    }
  });
  if (!busqueda.texto) setTimeout(() => q.focus({ preventScroll: true }), 50);
}

function mostrarGrupo(g, c, res) {
  const l = ALIMENTOS.filter(a => a.gr === g);
  res.innerHTML = `<h3 class="sub">${h(g)}</h3><ul class="list card">${l.map(a => itemLista(a, c)).join('')}</ul>`;
}

// ---------- Detalle de alimento / cantidad ----------
function formCantidad(a, gramos, porSel) {
  const por = porcionesDe(a);
  return `<label>Cantidad
    <div class="cant"><input id="cant" inputmode="decimal" value="${fmt(gramos, 1)}">
    <select id="uni"><option value="g">gramos${a.gr === 'Bebidas' ? ' (≈ ml)' : ''}</option>
      ${por.map((p, i) => `<option value="${i}" ${porSel === i ? 'selected' : ''}>${h(p[0])} (${fmt(p[1], 1)} g)</option>`).join('')}
    </select></div></label>`;
}

function leerCantidad(a) {
  const v = numIn(app.querySelector('#cant').value);
  const u = app.querySelector('#uni').value;
  if (v == null || v <= 0) return null;
  if (u === 'g') return { gramos: v, cant: fmt(v, 1) + ' g' };
  const p = porcionesDe(a)[+u];
  return { gramos: v * p[1], cant: (v === 1 ? '' : fmt(v, 2) + ' × ') + p[0] };
}

function tablaNutri(a, gramos) {
  const v = paraGramos(a, gramos);
  const fila = (n, x, u = 'g', d = 1) => x == null ? '' : `<tr><td>${n}</td><td>${fmt(x, d)} ${u}</td></tr>`;
  return `<div class="big-k"><b>${fmt(v.k)}</b> kcal</div>
    <table class="nutri">${fila('Proteína', v.p)}${fila('Carbohidratos', v.c)}${fila('· de los cuales azúcares', v.a)}${fila('Grasa', v.g)}${fila('Fibra', v.f)}${fila('Sodio', v.na, 'mg', 0)}</table>`;
}

function vAlimento(id, c) {
  const a = alimento(id);
  if (!a) { toast('Ese alimento ya no está disponible.'); return go('#/agregar/' + c); }
  const enReceta = c === 'receta';
  if (enReceta && !receta) return go('#/receta/almuerzo');
  const por = porcionesDe(a);
  const ini = por.length ? por[0][1] : 100;
  const fav = S.favoritos.includes(a.id);
  app.innerHTML = top(a.n, true) + `
  <main class="pad">
    <section class="card form">
      ${formCantidad(a, por.length ? 1 : 100, por.length ? 0 : null)}
      ${enReceta ? '' : `<label>Comida<select id="com">${COMIDAS.map(x => `<option value="${x.id}" ${x.id === c ? 'selected' : ''}>${x.n}</option>`).join('')}</select></label>`}
      <div id="nut">${tablaNutri(a, ini)}</div>
      <button class="btn primary big" data-act="agregar">${enReceta ? 'Agregar a la receta' : 'Agregar'}</button>
      <div class="row2">
        <button class="btn" data-act="fav">${fav ? '★ En favoritos' : '☆ Favorito'}</button>
        <button class="btn" data-act="porcion">+ Mi porción</button>
      </div>
    </section>
    <p class="fine src">Fuente: ${h(a.src || 'Ingresado por ti')}${a.code ? ' · datos de la comunidad, revisa contra la etiqueta' : ''}</p>
  </main>`;
  const recalc = () => { const r = leerCantidad(a); if (r) app.querySelector('#nut').innerHTML = tablaNutri(a, r.gramos); };
  app.querySelector('#cant').oninput = recalc;
  app.querySelector('#uni').onchange = () => {
    app.querySelector('#cant').value = app.querySelector('#uni').value === 'g' ? '100' : '1';
    recalc();
  };
  app.querySelector('main').onclick = e => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    const act = b.dataset.act;
    if (act === 'fav') {
      S.favoritos = fav ? S.favoritos.filter(x => x !== a.id) : [a.id, ...S.favoritos];
      persistirAlimento(a); guardar(); vAlimento(id, c);
    }
    if (act === 'porcion') nuevaPorcion(a, () => vAlimento(id, c));
    if (act === 'agregar') {
      const r = leerCantidad(a);
      if (!r) return toast('Escribe una cantidad mayor que cero.');
      persistirAlimento(a);
      touchReciente(a.id);
      const v = paraGramos(a, r.gramos);
      if (enReceta) {
        receta.ings.push({ a: a.id, n: a.n, gramos: r.gramos, cant: r.cant, k: v.k, p: v.p, c: v.c, g: v.g });
        guardar(); busqueda = { ...busqueda, texto: '', online: [], estado: '' };
        return go('#/receta/' + receta.comida);
      }
      const cm = app.querySelector('#com').value;
      dia(fecha).items.push({ id: uid(), a: a.id, n: a.n, comida: cm, gramos: r.gramos, cant: r.cant, k: v.k, p: v.p, c: v.c, g: v.g });
      guardar();
      busqueda = { ...busqueda, texto: '', online: [], estado: '' };
      toast(`Agregado: ${fmt(v.k)} kcal`);
      go('#/hoy');
    }
  };
}

// Un producto de internet se copia al teléfono al usarlo, así queda disponible sin conexión.
function persistirAlimento(a) {
  if (BASE.has(a.id) || S.mis.some(x => x.id === a.id)) return;
  S.mis.push({ ...a });
  offCache.delete(a.id);
}

function nuevaPorcion(a, listo) {
  hoja(`<h2>Nueva porción</h2>
    <p class="fine">Por ejemplo “1 marraqueta” o “1 plato hondo”. Si tienes pesa de cocina, pésala una vez y anótala.</p>
    <form id="fp" class="form"><label>Nombre<input name="n" required placeholder="1 marraqueta"></label>
    <label>Peso en gramos<input name="g" inputmode="decimal" required></label>
    <button class="btn primary">Guardar porción</button></form>`, root => {
    root.querySelector('#fp').onsubmit = e => {
      e.preventDefault();
      const n = e.target.n.value.trim(), g = numIn(e.target.g.value);
      if (!n || !g || g <= 0) return toast('Completa el nombre y los gramos.');
      S.porciones[a.id] = [...(S.porciones[a.id] || []), [n, g]];
      persistirAlimento(a); guardar(); cerrarHoja(); listo();
    };
  });
}

// ---------- Editar un registro del día ----------
function buscarItem(itemId) {
  for (const f of Object.keys(S.dias)) {
    const it = S.dias[f].items.find(i => i.id === itemId);
    if (it) return { f, it };
  }
  return null;
}

function vEditar(itemId) {
  const r = buscarItem(itemId);
  if (!r) return go('#/hoy');
  const { f, it } = r;
  const a = alimento(it.a);
  app.innerHTML = top(it.n, true) + `
  <main class="pad"><section class="card form">
    ${a ? formCantidad(a, it.gramos, null) : `<label>Calorías<input id="kc" inputmode="numeric" value="${it.k}"></label>`}
    <label>Comida<select id="com">${COMIDAS.map(x => `<option value="${x.id}" ${x.id === it.comida ? 'selected' : ''}>${x.n}</option>`).join('')}</select></label>
    <div id="nut">${a ? tablaNutri(a, it.gramos) : ''}</div>
    <button class="btn primary big" data-act="ok">Guardar cambios</button>
    <button class="btn danger" data-act="del">Quitar de ${h(fechaLarga(f).toLowerCase())}</button>
  </section></main>`;
  if (a) app.querySelector('#cant').oninput = () => { const q = leerCantidad(a); if (q) app.querySelector('#nut').innerHTML = tablaNutri(a, q.gramos); };
  if (a) app.querySelector('#uni').onchange = () => { app.querySelector('#cant').value = app.querySelector('#uni').value === 'g' ? '100' : '1'; };
  app.querySelector('main').onclick = e => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    if (b.dataset.act === 'del') {
      S.dias[f].items = S.dias[f].items.filter(i => i.id !== itemId);
      guardar(); toast('Quitado'); return go('#/hoy');
    }
    it.comida = app.querySelector('#com').value;
    if (a) {
      const q = leerCantidad(a); if (!q) return toast('Escribe una cantidad mayor que cero.');
      Object.assign(it, { gramos: q.gramos, cant: q.cant }, (({ k, p, c, g }) => ({ k, p, c, g }))(paraGramos(a, q.gramos)));
    } else {
      const k = numIn(app.querySelector('#kc').value); if (k == null || k < 0) return toast('Revisa las calorías.');
      it.k = Math.round(k);
    }
    guardar(); go('#/hoy');
  };
}

// ---------- Código de barras ----------
function vEscanear(c) {
  app.innerHTML = top('Código de barras', true) + `
  <main class="pad">
    <div class="card scan">
      <div id="cam" class="cam"><p class="fine">Abriendo la cámara…</p></div>
      <form id="fc" class="form inline"><input name="code" inputmode="numeric" placeholder="O escribe el número" pattern="[0-9]{6,14}">
      <button class="btn primary">Buscar</button></form>
      <p class="fine">Los productos vienen de Open Food Facts, una base libre hecha por voluntarios. Si tu producto no está, puedes crearlo copiando la etiqueta.</p>
    </div>
  </main>`;
  const buscarCodigo = async code => {
    cerrarEscaner();
    const cam = app.querySelector('#cam');
    if (cam) cam.innerHTML = '<p class="fine">Buscando ' + h(code) + '…</p>';
    const propio = S.mis.find(a => a.code === code);
    if (propio) return go('#/alimento/' + encodeURIComponent(propio.id) + '/' + c);
    try {
      const a = await OFF.porCodigo(code);
      if (a) { offCache.set(a.id, a); return go('#/alimento/' + encodeURIComponent(a.id) + '/' + c); }
      hoja(`<h2>No encontré ese producto</h2><p>El código ${h(code)} no está en Open Food Facts o no tiene calorías.</p>
        <a class="btn primary" href="#/nuevo/${c}/${h(code)}">Crearlo con la etiqueta</a>`, () => {});
    } catch (e) {
      toast('No pude conectarme. Revisa tu internet.');
    }
  };
  app.querySelector('#fc').onsubmit = e => { e.preventDefault(); const v = e.target.code.value.trim(); if (/^\d{6,14}$/.test(v)) buscarCodigo(v); else toast('El código son solo números (8 a 13 dígitos).'); };
  abrirEscaner(app.querySelector('#cam'), buscarCodigo);
}

// ---------- Solo calorías ----------
function vRapido(c) {
  app.innerHTML = top('Solo calorías', true) + `
  <main class="pad"><form id="fr" class="card form">
    <label>¿Qué comiste? (opcional)<input name="n" placeholder="Ej.: empanada de pino"></label>
    <label>Calorías<input name="k" inputmode="numeric" required></label>
    <div class="row3"><label>Proteína (g)<input name="p" inputmode="decimal"></label><label>Carbos (g)<input name="c" inputmode="decimal"></label><label>Grasa (g)<input name="g" inputmode="decimal"></label></div>
    <label>Comida<select name="com">${COMIDAS.map(x => `<option value="${x.id}" ${x.id === c ? 'selected' : ''}>${x.n}</option>`).join('')}</select></label>
    <button class="btn primary big">Agregar</button>
  </form></main>`;
  app.querySelector('#fr').onsubmit = e => {
    e.preventDefault();
    const f = e.target, k = numIn(f.k.value);
    if (k == null || k < 0 || k > 10000) return toast('Revisa las calorías.');
    dia(fecha).items.push({ id: uid(), a: null, n: f.n.value.trim() || 'Calorías rápidas', comida: f.com.value, gramos: null, cant: 'ingreso rápido',
      k: Math.round(k), p: numIn(f.p.value) || 0, c: numIn(f.c.value) || 0, g: numIn(f.g.value) || 0 });
    guardar(); toast('Agregado'); go('#/hoy');
  };
}

// ---------- Crear / editar alimento propio ----------
function vNuevo(c, arg) {
  const edit = c === 'editar' ? S.mis.find(a => a.id === arg) : null;
  const code = !edit && arg ? arg : (edit?.code || '');
  const a = edit || { n: '', k: '', p: '', c: '', g: '', f: '', a: '', na: '' };
  const porc = edit?.por?.[0];
  app.innerHTML = top(edit ? 'Editar alimento' : 'Crear alimento', true) + `
  <main class="pad"><form id="fn" class="card form">
    <p class="fine">Copia los datos de la etiqueta (la columna “100 g” o “100 ml”). Si la etiqueta solo dice “por porción”, elige esa opción.</p>
    <label>Nombre<input name="n" required value="${h(a.n)}" placeholder="Ej.: Yogur batido frutilla"></label>
    ${code ? `<label>Código de barras<input name="code" value="${h(code)}" inputmode="numeric"></label>` : ''}
    <div class="seg"><input type="radio" name="base" value="100" id="b100" checked><label for="b100">Por 100 g / ml</label>
      <input type="radio" name="base" value="por" id="bpor"><label for="bpor">Por porción</label></div>
    <label id="lpor" hidden>La porción pesa (g o ml)<input name="pg" inputmode="decimal" value="${porc ? porc[1] : ''}"></label>
    <div class="row2"><label>Calorías (kcal)<input name="k" inputmode="decimal" required value="${h(a.k)}"></label><label>Proteína (g)<input name="p" inputmode="decimal" value="${h(a.p)}"></label></div>
    <div class="row2"><label>Carbohidratos (g)<input name="c" inputmode="decimal" value="${h(a.c)}"></label><label>Azúcares (g)<input name="a" inputmode="decimal" value="${h(a.a ?? '')}"></label></div>
    <div class="row2"><label>Grasa (g)<input name="g" inputmode="decimal" value="${h(a.g)}"></label><label>Fibra (g)<input name="f" inputmode="decimal" value="${h(a.f ?? '')}"></label></div>
    <label>Sodio (mg)<input name="na" inputmode="decimal" value="${h(a.na ?? '')}"></label>
    <label>Porción habitual (opcional)<div class="row2"><input name="pn" placeholder="1 pote" value="${h(porc?.[0] || '')}"><input name="pgr" inputmode="decimal" placeholder="gramos" value="${porc ? porc[1] : ''}"></div></label>
    <button class="btn primary big">${edit ? 'Guardar' : (c && c !== 'editar' ? 'Guardar y agregar' : 'Guardar')}</button>
    ${edit ? '<button type="button" class="btn danger" data-act="del">Borrar alimento</button>' : ''}
  </form></main>`;
  const f = app.querySelector('#fn');
  f.querySelectorAll('[name=base]').forEach(r => r.onchange = () => { app.querySelector('#lpor').hidden = f.base.value !== 'por'; });
  f.onsubmit = e => {
    e.preventDefault();
    const k = numIn(f.k.value);
    if (!f.n.value.trim() || k == null || k < 0) return toast('Falta el nombre o las calorías.');
    let factor = 1;
    if (f.base.value === 'por') {
      const pg = numIn(f.pg.value);
      if (!pg || pg <= 0) return toast('Indica cuánto pesa la porción.');
      factor = 100 / pg;
    }
    const v = x => { const n = numIn(x); return n == null ? null : Math.round(n * factor * 100) / 100; };
    const nuevo = {
      id: edit?.id || 'mi' + uid(), n: f.n.value.trim(), gr: 'Mis alimentos', src: 'Ingresado por ti',
      k: Math.round(k * factor), p: v(f.p.value) ?? 0, c: v(f.c.value) ?? 0, g: v(f.g.value) ?? 0,
      a: v(f.a.value), f: v(f.f.value), na: v(f.na.value), por: [],
    };
    if (f.code?.value.trim()) nuevo.code = f.code.value.trim();
    const pn = f.pn.value.trim(), pgr = numIn(f.pgr.value);
    if (pn && pgr > 0) nuevo.por.push([pn, pgr]);
    else if (f.base.value === 'por') nuevo.por.push(['1 porción', numIn(f.pg.value)]);
    if (edit) Object.assign(edit, nuevo); else S.mis.push(nuevo);
    guardar();
    if (!edit && c && c !== 'editar') go('#/alimento/' + nuevo.id + '/' + c);
    else { toast('Guardado'); go('#/mis'); }
  };
  if (edit) f.querySelector('[data-act=del]').onclick = () => {
    if (!confirm('¿Borrar “' + edit.n + '”? Lo que ya anotaste en tus días no cambia.')) return;
    S.mis = S.mis.filter(x => x.id !== edit.id);
    S.favoritos = S.favoritos.filter(x => x !== edit.id);
    guardar(); go('#/mis');
  };
}

// ---------- Recetas ----------
function vReceta(c) {
  if (!receta || receta.comida !== c) receta = { comida: c, nombre: '', porciones: 4, ings: [] };
  const tot = sumar(receta.ings);
  const gramos = receta.ings.reduce((s, i) => s + i.gramos, 0);
  app.innerHTML = top('Nueva receta', true) + `
  <main class="pad"><section class="card form">
    <p class="fine">Anota los ingredientes de una preparación casera (pastel de choclo, porotos con riendas…) con la cantidad que usaste y en cuántas porciones la dividiste. Elige la versión del ingrediente que corresponda (cocido o crudo). La app calcula cada porción.</p>
    <label>Nombre<input id="rn" value="${h(receta.nombre)}" placeholder="Ej.: Porotos con riendas"></label>
    <label>¿En cuántas porciones la divides?<input id="rp" inputmode="numeric" value="${receta.porciones}"></label>
    <h3 class="sub">Ingredientes</h3>
    ${receta.ings.length ? '<ul class="list">' + receta.ings.map((i, n) => `<li><span class="in">${h(i.n)}<small>${h(i.cant)} · ${fmt(i.k)} kcal</small></span><button class="x" data-act="quitar" data-i="${n}" aria-label="Quitar">✕</button></li>`).join('') + '</ul>' : '<p class="empty">Aún no hay ingredientes.</p>'}
    <button class="btn" data-act="ing">+ Agregar ingrediente</button>
    ${receta.ings.length ? `<div class="big-k"><b>${fmt(tot.k / Math.max(1, receta.porciones))}</b> kcal por porción</div><p class="fine">Total ${fmt(tot.k)} kcal · ${fmt(gramos)} g de ingredientes.</p>` : ''}
    <button class="btn primary big" data-act="guardar" ${receta.ings.length ? '' : 'disabled'}>Guardar receta</button>
  </section></main>`;
  const sync = () => { receta.nombre = app.querySelector('#rn').value; receta.porciones = Math.max(1, Math.round(numIn(app.querySelector('#rp').value) || 1)); };
  app.querySelector('#rp').onchange = () => { sync(); vReceta(c); };
  app.querySelector('main').onclick = e => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    sync();
    if (b.dataset.act === 'ing') { busqueda = { ...busqueda, texto: '', online: [], estado: '' }; go('#/agregar/receta'); }
    if (b.dataset.act === 'quitar') { receta.ings.splice(+b.dataset.i, 1); vReceta(c); }
    if (b.dataset.act === 'guardar') {
      if (!receta.nombre.trim()) return toast('Ponle un nombre a la receta.');
      const G = receta.ings.reduce((s, i) => s + i.gramos, 0);
      if (!G) return;
      const f = 100 / G, r = x => Math.round(x * f * 100) / 100;
      const nuevo = {
        id: 'mi' + uid(), n: receta.nombre.trim(), gr: 'Mis recetas', src: 'Receta propia (' + receta.ings.length + ' ingredientes)',
        k: r(tot.k), p: r(tot.p), c: r(tot.c), g: r(tot.g), por: [['1 porción', Math.round(G / receta.porciones)]],
        ings: receta.ings.map(i => ({ a: i.a, n: i.n, gramos: i.gramos })), porciones: receta.porciones,
      };
      S.mis.push(nuevo); receta = null; guardar();
      go('#/alimento/' + nuevo.id + '/' + c);
    }
  };
}

// ---------- Mis alimentos ----------
function vMis() {
  const grupos = [['Mis recetas', 'Recetas'], ['Mis alimentos', 'Creados por ti'], ['Productos envasados', 'Productos envasados usados']];
  app.innerHTML = top('Mis alimentos') + `
  <main class="pad">
    <div class="quick"><a class="qbtn" href="#/nuevo/"><span>✎</span>Crear alimento</a><a class="qbtn" href="#/receta/almuerzo"><span>🥣</span>Nueva receta</a></div>
    ${S.mis.length ? grupos.map(([g, t]) => {
      const l = S.mis.filter(a => a.gr === g);
      return l.length ? `<h3 class="sub">${t}</h3><ul class="list card">${l.map(a => `<li><a href="#/nuevo/editar/${encodeURIComponent(a.id)}"><span class="in">${S.favoritos.includes(a.id) ? '★ ' : ''}${h(a.n)}<small>${fmt(a.k)} kcal por 100 g${a.por?.[0] ? ' · ' + h(a.por[0][0]) + ' = ' + fmt(paraGramos(a, a.por[0][1]).k) + ' kcal' : ''}</small></span><span class="chev">›</span></a></li>`).join('')}</ul>` : '';
    }).join('') : '<p class="empty">Aquí aparecerán los alimentos que crees, tus recetas y los productos que escanees.</p>'}
  </main>` + tabs('mis');
}

// ---------- Progreso ----------
function grafPeso() {
  const p = S.pesos.slice(-30);
  if (p.length < 2) return '<p class="empty">Anota tu peso un par de veces para ver la línea.</p>';
  const W = 320, H = 140, m = 24;
  const ks = p.map(x => x.kg), lo = Math.min(...ks) - 1, hi = Math.max(...ks) + 1;
  const ml = 40, x = i => ml + i * (W - ml - m) / (p.length - 1), y = v => H - m - (v - lo) / (hi - lo) * (H - 2 * m);
  const pts = p.map((v, i) => `${x(i).toFixed(1)},${y(v.kg).toFixed(1)}`).join(' ');
  return `<svg viewBox="0 0 ${W} ${H}" class="chart"><polyline points="${pts}" class="line"/>
    ${p.map((v, i) => `<circle cx="${x(i)}" cy="${y(v.kg)}" r="3.5" class="dot"/>`).join('')}
    <text x="${ml}" y="${H - 4}" class="ax">${h(p[0].f.slice(5).split('-').reverse().join('/'))}</text>
    <text x="${W - m}" y="${H - 4}" class="ax" text-anchor="end">${h(p[p.length - 1].f.slice(5).split('-').reverse().join('/'))}</text>
    <text x="4" y="${y(hi - 1) + 4}" class="ax">${fmt(hi - 1, 1)}</text><text x="4" y="${y(lo + 1) + 4}" class="ax">${fmt(lo + 1, 1)}</text></svg>`;
}

function grafSemana() {
  const hoy = hoyStr(), W = 320, H = 150, m = 20, meta = S.objetivo.kcal;
  const ds = Array.from({ length: 7 }, (_, i) => addDays(hoy, i - 6));
  const vals = ds.map(f => sumar(S.dias[f]?.items || []).k);
  const top = Math.max(meta * 1.25, ...vals);
  const bw = (W - 2 * m) / 7;
  const y = v => H - m - v / top * (H - 2 * m);
  const letra = f => { const [a, b, c] = f.split('-').map(Number); return 'DLMMJVS'[new Date(a, b - 1, c).getDay()]; };
  return `<svg viewBox="0 0 ${W} ${H}" class="chart">
    ${vals.map((v, i) => `<rect x="${m + i * bw + 6}" y="${y(v)}" width="${bw - 12}" height="${H - m - y(v)}" rx="5" class="bar ${v > meta ? 'over' : ''}"/>
      <text x="${m + i * bw + bw / 2}" y="${H - 5}" class="ax" text-anchor="middle">${letra(ds[i])}</text>`).join('')}
    <line x1="${m}" x2="${W - m}" y1="${y(meta)}" y2="${y(meta)}" class="meta"/>
    <text x="${W - m}" y="${y(meta) - 4}" class="ax" text-anchor="end">meta ${fmt(meta)}</text></svg>`;
}

function vProgreso() {
  const p = S.perfil, ultimo = S.pesos[S.pesos.length - 1]?.kg ?? p.peso;
  const v = imc(ultimo, p.altura);
  const ds = Array.from({ length: 7 }, (_, i) => addDays(hoyStr(), i - 6)).filter(f => S.dias[f]?.items.length);
  const prom = ds.length ? Math.round(ds.reduce((s, f) => s + sumar(S.dias[f].items).k, 0) / ds.length) : null;
  let racha = 0; for (let f = hoyStr(); S.dias[f]?.items.length; f = addDays(f, -1)) racha++;
  app.innerHTML = top('Progreso') + `
  <main class="pad">
    <div class="stats">
      <div class="card stat"><span>Racha</span><b>${racha}</b><small>${racha === 1 ? 'día anotando' : 'días anotando'}</small></div>
      <div class="card stat"><span>Promedio 7 días</span><b>${prom == null ? '–' : fmt(prom)}</b><small>kcal (días con registro)</small></div>
    </div>
    <section class="card"><h2>Calorías de la semana</h2>${grafSemana()}</section>
    <section class="card"><h2>Peso</h2>
      <div class="peso-h"><b>${fmt(ultimo, 1)} kg</b><span>IMC ${fmt(v, 1)} · ${imcTexto(v)}</span></div>
      ${grafPeso()}
      <form id="fw" class="form inline"><input name="kg" inputmode="decimal" placeholder="Peso de hoy (kg)"><button class="btn primary">Anotar</button></form>
      <p class="fine">El IMC es solo una referencia para adultos (clasificación de la OMS).</p>
    </section>
  </main>` + tabs('progreso');
  app.querySelector('#fw').onsubmit = e => {
    e.preventDefault();
    const kg = numIn(e.target.kg.value);
    if (!kg || kg < 30 || kg > 300) return toast('Revisa el peso en kilos.');
    registrarPeso(kg);
    S.perfil.peso = kg;
    if (!S.objetivo.manual) S.objetivo = objetivoDesde(S.perfil);
    guardar(); toast('Peso anotado'); vProgreso();
  };
}

// ---------- Ajustes ----------
function vAjustes() {
  const o = S.objetivo, p = S.perfil;
  const auto = objetivoDesde(p);
  app.innerHTML = top('Ajustes') + `
  <main class="pad">
    <section class="card">
      <h2>Mi meta diaria</h2>
      <p class="fine">${o.manual ? 'Meta escrita por ti.' : `Calculada: gastas unas ${fmt(auto.gasto)} kcal al día (en reposo ${fmt(reposo(p))}).`}</p>
      <form id="fo" class="form">
        <div class="row2"><label>Calorías<input name="k" inputmode="numeric" value="${o.kcal}"></label><label>Proteína (g)<input name="p" inputmode="numeric" value="${o.p}"></label></div>
        <div class="row2"><label>Carbohidratos (g)<input name="c" inputmode="numeric" value="${o.c}"></label><label>Grasa (g)<input name="g" inputmode="numeric" value="${o.g}"></label></div>
        <button class="btn primary">Guardar meta</button>
        ${o.manual ? '<button type="button" class="btn" data-act="auto">Volver a la meta calculada</button>' : ''}
      </form>
    </section>
    <section class="card list-btns">
      <a class="row-link" href="#/perfil">Mis datos (edad, peso, actividad) <span class="chev">›</span></a>
      <label class="row-link">Tamaño del vaso de agua <select id="vaso">${[200, 250, 300, 350, 500].map(n => `<option ${n === S.vasoMl ? 'selected' : ''} value="${n}">${n} ml</option>`).join('')}</select></label>
    </section>
    <section class="card">
      <h2>Respaldo</h2>
      <p class="fine">Tus datos viven solo en este teléfono. Guarda una copia para no perderlos o pasarlos a otro equipo.${S.respaldo ? ' Último respaldo: ' + new Date(S.respaldo).toLocaleDateString('es-CL') + '.' : ''}</p>
      <div class="row2"><button class="btn" data-act="exp">Guardar copia</button><label class="btn">Restaurar copia<input type="file" id="imp" accept="application/json,.json" hidden></label></div>
      <button class="btn danger" data-act="borrar">Borrar todos mis datos</button>
    </section>
    <section class="card">
      <h2>De dónde salen los datos</h2>
      <p class="fine">Alimentos básicos: USDA FoodData Central (SR Legacy), base pública del Departamento de Agricultura de EE. UU. Productos envasados: Open Food Facts, base libre con licencia ODbL, hecha por voluntarios (revisa siempre contra la etiqueta). Meta de calorías: ecuación de Mifflin-St Jeor. Esta app no es un consejo médico.</p>
    </section>
  </main>` + tabs('ajustes');
  app.querySelector('#fo').onsubmit = e => {
    e.preventDefault();
    const f = e.target, k = numIn(f.k.value);
    if (!k || k < 800 || k > 6000) return toast('La meta debe estar entre 800 y 6.000 kcal.');
    const cambioK = Math.round(k) !== o.kcal;
    const m = cambioK ? macrosDe(Math.round(k)) : { p: numIn(f.p.value), c: numIn(f.c.value), g: numIn(f.g.value) };
    S.objetivo = { kcal: Math.round(k), p: Math.round(m.p || 0), c: Math.round(m.c || 0), g: Math.round(m.g || 0), manual: true };
    guardar(); toast(cambioK ? 'Meta guardada; repartí los macros de nuevo' : 'Meta guardada'); vAjustes();
  };
  app.querySelector('#vaso').onchange = e => { S.vasoMl = +e.target.value; guardar(); };
  app.querySelector('#imp').onchange = e => restaurar(e.target.files[0]);
  app.querySelector('main').addEventListener('click', e => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    if (b.dataset.act === 'auto') { S.objetivo = objetivoDesde(S.perfil); guardar(); vAjustes(); }
    if (b.dataset.act === 'exp') exportar();
    if (b.dataset.act === 'borrar' && confirm('¿Borrar todo? Esto no se puede deshacer. Si no tienes respaldo, se pierde tu historial.')) {
      localStorage.removeItem('bocado_v1'); location.hash = ''; location.reload();
    }
  });
}

async function exportar() {
  S.respaldo = new Date().toISOString(); guardar();
  const blob = new Blob([JSON.stringify({ app: 'Bocado', ...S }, null, 1)], { type: 'application/json' });
  const nombre = 'bocado-respaldo-' + hoyStr() + '.json';
  const file = new File([blob], nombre, { type: 'application/json' });
  if (matchMedia('(pointer:coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: 'Respaldo de Bocado' }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = nombre; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

async function restaurar(file) {
  if (!file) return;
  try {
    const d = JSON.parse(await file.text());
    if (d.app !== 'Bocado' || typeof d.dias !== 'object' || !Array.isArray(d.mis)) throw new Error('formato');
    if (!confirm('Esto reemplaza los datos de este teléfono por los del respaldo. ¿Seguir?')) return;
    delete d.app;
    replaceAll(d); toast('Respaldo restaurado'); go('#/hoy'); route();
  } catch (e) { toast('Ese archivo no es un respaldo de Bocado.'); }
}

// ---------- hoja inferior (modal) ----------
function hoja(html, init) {
  cerrarHoja();
  const w = document.createElement('div');
  w.className = 'sheet-bg';
  w.innerHTML = `<div class="sheet" role="dialog"><button class="x close" aria-label="Cerrar">✕</button>${html}</div>`;
  w.onclick = e => { if (e.target === w || e.target.closest('.close') || e.target.closest('a')) cerrarHoja(); };
  document.body.appendChild(w);
  init(w);
}
function cerrarHoja() { document.querySelectorAll('.sheet-bg').forEach(x => x.remove()); }

// ---------- acciones globales ----------
app.addEventListener('click', e => {
  const b = e.target.closest('[data-act]'); if (!b) return;
  const act = b.dataset.act;
  if (act === 'atras') { history.length > 1 ? history.back() : go('#/hoy'); }
  if (act === 'dia') { const n = addDays(fecha, +b.dataset.d); if (n <= hoyStr()) { fecha = n; vHoy(); } }
  if (act === 'agua') { const d = dia(fecha), n = +b.dataset.n; d.agua = d.agua === n ? n - 1 : n; guardar(); vHoy(); }
  if (act === 'iosok') { localStorage.setItem('bocado_ios_ok', '1'); vHoy(); }
  if (act === 'repetir') {
    const c = b.dataset.c;
    const ayer = (S.dias[addDays(fecha, -1)]?.items || []).filter(i => i.comida === c);
    dia(fecha).items.push(...ayer.map(i => ({ ...i, id: uid() })));
    guardar(); toast('Copiado de ayer'); vHoy();
  }
});

document.addEventListener('visibilitychange', () => {
  // Si la app quedó abierta desde ayer, al volver muestra el día de hoy.
  if (!document.hidden && fecha < hoyStr() && (location.hash === '' || location.hash === '#/hoy')) { fecha = hoyStr(); vHoy(); }
});

if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
if (navigator.storage?.persist) navigator.storage.persist().catch(() => {});

route();
