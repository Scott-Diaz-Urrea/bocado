// Estado y guardado. Todo vive en este dispositivo (localStorage); no hay cuentas ni servidor.
const KEY = 'bocado_v1';

export const COMIDAS = [
  { id: 'desayuno', n: 'Desayuno', ic: '☕' },
  { id: 'almuerzo', n: 'Almuerzo', ic: '🍲' },
  { id: 'once', n: 'Once', ic: '🍞' },
  { id: 'cena', n: 'Cena', ic: '🌙' },
  { id: 'colacion', n: 'Colaciones', ic: '🍎' },
];

function vacio() {
  return {
    version: 1,
    perfil: null,          // {sexo, edad, peso, altura, actividad, meta}
    objetivo: null,        // {kcal, p, c, g, manual}
    dias: {},              // 'AAAA-MM-DD' -> {items:[], agua:0}
    pesos: [],             // [{f:'AAAA-MM-DD', kg}]
    mis: [],               // alimentos propios, de Open Food Facts y recetas
    recientes: [],         // ids
    favoritos: [],         // ids
    porciones: {},         // id -> [[nombre, gramos]] porciones agregadas por la persona
    vasoMl: 250,
    respaldo: null,        // fecha del último respaldo
  };
}

export const S = vacio();

export function load() {
  try {
    const d = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (d && typeof d === 'object') Object.assign(S, vacio(), d);
  } catch (e) { /* datos dañados: se parte de cero */ }
}

export function save() {
  try { localStorage.setItem(KEY, JSON.stringify(S)); return true; }
  catch (e) { return false; }
}

export function replaceAll(d) {
  for (const k of Object.keys(S)) delete S[k];
  Object.assign(S, vacio(), d);
  save();
}

export function hoyStr(d = new Date()) {
  const z = n => String(n).padStart(2, '0');
  return d.getFullYear() + '-' + z(d.getMonth() + 1) + '-' + z(d.getDate());
}

export function addDays(f, n) {
  const [y, m, d] = f.split('-').map(Number);
  return hoyStr(new Date(y, m - 1, d + n));
}

export function dia(f) {
  if (!S.dias[f]) S.dias[f] = { items: [], agua: 0 };
  return S.dias[f];
}

export function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

export function touchReciente(id) {
  S.recientes = [id, ...S.recientes.filter(x => x !== id)].slice(0, 30);
}
