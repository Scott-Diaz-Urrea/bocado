// Cálculos de energía y nutrientes.
// Gasto en reposo: ecuación de Mifflin-St Jeor (Am J Clin Nutr 1990;51:241-7).
// Es una estimación para personas adultas sanas; no reemplaza la indicación de un nutricionista.

export const ACTIVIDAD = [
  { id: 'sed', n: 'Sedentaria', d: 'Poco o nada de ejercicio', f: 1.2 },
  { id: 'lig', n: 'Ligera', d: 'Ejercicio 1-3 días a la semana', f: 1.375 },
  { id: 'mod', n: 'Moderada', d: 'Ejercicio 3-5 días a la semana', f: 1.55 },
  { id: 'alt', n: 'Alta', d: 'Ejercicio 6-7 días a la semana', f: 1.725 },
  { id: 'muy', n: 'Muy alta', d: 'Trabajo físico pesado o entrenas 2 veces al día', f: 1.9 },
];

export const METAS = [
  { id: 'bajar', n: 'Bajar de peso', d: 'Unos 500 kcal menos al día', delta: -500 },
  { id: 'mantener', n: 'Mantener mi peso', d: 'Comer lo que gastas', delta: 0 },
  { id: 'subir', n: 'Subir de peso', d: 'Unos 300 kcal más al día', delta: 300 },
];

// Reparto por defecto de las calorías: 25 % proteína, 45 % carbohidratos, 30 % grasa.
export const REPARTO = { p: 0.25, c: 0.45, g: 0.30 };

export function reposo(p) {
  const base = 10 * p.peso + 6.25 * p.altura - 5 * p.edad;
  return Math.round(p.sexo === 'h' ? base + 5 : base - 161);
}

export function objetivoDesde(p) {
  const act = ACTIVIDAD.find(a => a.id === p.actividad) || ACTIVIDAD[0];
  const meta = METAS.find(m => m.id === p.meta) || METAS[1];
  const gasto = Math.round(reposo(p) * act.f);
  const piso = p.sexo === 'h' ? 1500 : 1200;
  let kcal = gasto + meta.delta;
  const bajoPiso = kcal < piso;
  if (bajoPiso) kcal = piso;
  kcal = Math.round(kcal / 10) * 10;
  return { kcal, ...macrosDe(kcal), gasto, bajoPiso, manual: false };
}

export function macrosDe(kcal) {
  return {
    p: Math.round(kcal * REPARTO.p / 4),
    c: Math.round(kcal * REPARTO.c / 4),
    g: Math.round(kcal * REPARTO.g / 9),
  };
}

// Valores de un alimento (por 100 g) para una cantidad en gramos.
export function paraGramos(a, gramos) {
  const f = gramos / 100;
  const r = x => (x == null ? null : Math.round(x * f * 10) / 10);
  return { k: Math.round(a.k * f), p: r(a.p), c: r(a.c), g: r(a.g), f: r(a.f), a: r(a.a), na: a.na == null ? null : Math.round(a.na * f) };
}

export function sumar(items) {
  const t = { k: 0, p: 0, c: 0, g: 0 };
  for (const i of items) { t.k += i.k || 0; t.p += i.p || 0; t.c += i.c || 0; t.g += i.g || 0; }
  return t;
}

export function imc(peso, alturaCm) {
  const m = alturaCm / 100;
  return peso / (m * m);
}

// Clasificación de la OMS para adultos.
export function imcTexto(v) {
  if (v < 18.5) return 'bajo peso';
  if (v < 25) return 'normal';
  if (v < 30) return 'sobrepeso';
  return 'obesidad';
}
