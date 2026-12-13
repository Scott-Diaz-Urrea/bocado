// Lector de código de barras con la cámara. Usa BarcodeDetector, que viene en Chrome de Android
// (y en otros navegadores modernos). Donde no existe (p. ej. Safari de iPhone) se escribe el número.
let stream = null, timer = null, activo = false;

export function cerrarEscaner() {
  activo = false;
  if (timer) { clearTimeout(timer); timer = null; }
  if (stream) { stream.getTracks().forEach(t => t.stop()); stream = null; }
}

export async function abrirEscaner(cont, alLeer) {
  cerrarEscaner();
  if (!('BarcodeDetector' in window) || !navigator.mediaDevices?.getUserMedia) {
    cont.innerHTML = '<p class="fine">Este navegador no puede leer códigos con la cámara. Escribe los números que aparecen bajo las barras.</p>';
    return;
  }
  let det;
  try {
    const fmts = await BarcodeDetector.getSupportedFormats();
    det = new BarcodeDetector({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e'].filter(f => fmts.includes(f)) });
  } catch (e) {
    cont.innerHTML = '<p class="fine">No pude activar el lector. Escribe el número del código.</p>';
    return;
  }
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
  } catch (e) {
    cont.innerHTML = '<p class="fine">Sin permiso para usar la cámara. Puedes escribir el número del código.</p>';
    return;
  }
  cont.innerHTML = '<video playsinline muted></video><div class="aim"></div>';
  const v = cont.querySelector('video');
  v.srcObject = stream;
  await v.play().catch(() => {});
  activo = true;
  const ciclo = async () => {
    if (!activo) return;
    try {
      const r = await det.detect(v);
      const c = r.find(x => /^\d{8,14}$/.test(x.rawValue));
      if (c) { navigator.vibrate?.(60); cerrarEscaner(); alLeer(c.rawValue); return; }
    } catch (e) { /* cuadro sin imagen todavía */ }
    timer = setTimeout(ciclo, 250);
  };
  ciclo();
}
