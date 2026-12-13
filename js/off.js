// Open Food Facts: base libre de productos envasados (datos bajo licencia ODbL).
// Gratis y sin clave. Los datos los suben voluntarios desde la etiqueta: pueden tener errores.
const BASE = 'https://world.openfoodfacts.org';
const CAMPOS = 'code,product_name,product_name_es,brands,nutriments,serving_size,serving_quantity,quantity';

function num(v) {
  const n = typeof v === 'string' ? parseFloat(v.replace(',', '.')) : v;
  return Number.isFinite(n) ? n : null;
}

// Convierte un producto de Open Food Facts al formato de la app (valores por 100 g o 100 ml).
export function aAlimento(p) {
  const n = p.nutriments || {};
  let k = num(n['energy-kcal_100g']);
  if (k == null && num(n['energy_100g']) != null) k = Math.round(num(n['energy_100g']) / 4.184);
  if (k == null) return null;
  const nombre = (p.product_name_es || p.product_name || '').trim();
  if (!nombre) return null;
  const marcas = (Array.isArray(p.brands) ? p.brands : String(p.brands || '').split(','))
    .map(b => String(b).replace(/^[a-z]{2}:/, '').trim()).filter(Boolean);
  const sal = num(n['sodium_100g']);
  const a = {
    id: 'off' + p.code,
    n: nombre + (marcas.length && !nombre.toLowerCase().includes(marcas[0].toLowerCase()) ? ' · ' + marcas[0] : ''),
    gr: 'Productos envasados',
    src: 'Open Food Facts ' + p.code,
    code: p.code,
    k: Math.round(k),
    p: num(n['proteins_100g']) ?? 0,
    c: num(n['carbohydrates_100g']) ?? 0,
    g: num(n['fat_100g']) ?? 0,
    f: num(n['fiber_100g']),
    a: num(n['sugars_100g']),
    na: sal == null ? null : Math.round(sal * 1000),
    por: [],
  };
  const sq = num(p.serving_quantity);
  if (sq && sq > 0) a.por.push(['1 porción', sq]);
  return a;
}

async function getJSON(url, okEn404) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 15000);
  try {
    const r = await fetch(url, { signal: ctl.signal });
    if (r.status === 404 && okEn404) return {};
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return await r.json();
  } finally { clearTimeout(t); }
}

export async function porCodigo(code) {
  const d = await getJSON(BASE + '/api/v2/product/' + encodeURIComponent(code) + '.json?fields=' + CAMPOS, true);
  if (d.status !== 1 || !d.product) return null;
  return aAlimento({ ...d.product, code: d.product.code || code });
}

// Búsqueda por nombre: primero el buscador nuevo de Open Food Facts; si falla, el antiguo.
export async function buscar(texto, soloChile) {
  const limpio = texto.replace(/["\\:()]/g, ' ').trim();
  try {
    const q = limpio + (soloChile ? ' countries:"en:chile"' : '');
    const d = await getJSON('https://search.openfoodfacts.org/search?' + new URLSearchParams({ q, page_size: '30', fields: CAMPOS }));
    return (d.hits || []).map(aAlimento).filter(Boolean);
  } catch (e) {
    const q = new URLSearchParams({ search_terms: limpio, search_simple: '1', action: 'process', json: '1', page_size: '24', fields: CAMPOS });
    if (soloChile) { q.set('tagtype_0', 'countries'); q.set('tag_contains_0', 'contains'); q.set('tag_0', 'chile'); }
    const d = await getJSON(BASE + '/cgi/search.pl?' + q);
    return (d.products || []).map(aAlimento).filter(Boolean);
  }
}
