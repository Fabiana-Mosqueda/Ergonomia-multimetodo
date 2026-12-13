// Maniquí 3D para el visor de postura.
// Convierte los puntos anatómicos (MediaPipe, ya rotados según la vista) en
// piezas con volumen —cabeza, cuello, tronco, brazos, piernas, manos y pies—
// y las dibuja en un canvas 2D con sombreado simple. Las piezas se ordenan por
// profundidad (las más lejanas primero) para que la figura se vea sólida al
// rotarla. Cambio hecho por Ivan con Claude — 13/12/2026.

const GRIS_MANIQUI = '#d5dbe2';

// Proporciones relativas al ancho de hombros (≈ 0,38 m en un adulto).
export const PROPORCIONES = Object.freeze({
  cabeza: 0.40,
  cuello: 0.15,
  tronco: 0.26,
  brazo: 0.16,
  antebrazo: 0.14,
  mano: 0.12,
  muslo: 0.24,
  pierna: 0.19,
  pie: 0.11
});

// Piezas cilíndricas: [punto A, punto B, segmento de riesgo, proporción].
const CAPSULAS = [
  [11, 13, 'Brazo', 'brazo'], [13, 15, 'Antebrazo', 'antebrazo'],
  [12, 14, 'Brazo', 'brazo'], [14, 16, 'Antebrazo', 'antebrazo'],
  [23, 25, 'Piernas', 'muslo'], [25, 27, 'Piernas', 'pierna'],
  [24, 26, 'Piernas', 'muslo'], [26, 28, 'Piernas', 'pierna'],
  [27, 31, 'Piernas', 'pie'], [28, 32, 'Piernas', 'pie']
];

// Articulaciones que se marcan con un punto sobre la figura.
export const ARTICULACIONES = Object.freeze([11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28]);

const medio = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2 });
const distancia = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

/**
 * Arma las piezas del maniquí.
 * @param {Map<number,{x:number,y:number,z:number}>} puntos  puntos ya rotados (y hacia arriba, z = profundidad)
 * @param {Map<number,{reconstructed?:boolean}>} [origen]  marca de puntos reconstruidos por simetría
 * @returns {Array<{tipo:string,segmento:string,radio:number,profundidad:number,reconstruido:boolean,a?:object,b?:object,centro?:object,poligono?:object[]}>}
 */
export function construirPiezasManiqui(puntos, origen = new Map()) {
  const p = (i) => puntos.get(i);
  const rec = (...ids) => ids.some((i) => Boolean(origen.get(i)?.reconstructed));
  const piezas = [];
  const hi = p(11), hd = p(12), ci = p(23), cd = p(24);
  if (!hi || !hd) return piezas;

  const anchoHombros = Math.max(distancia(hi, hd), 0.12);
  const r = (clave) => anchoHombros * PROPORCIONES[clave];
  const hombros = medio(hi, hd);

  // Tronco: contorno hombros-caderas con bordes redondeados.
  if (ci && cd) {
    const poligono = [hi, hd, cd, ci];
    const profundidad = poligono.reduce((s, q) => s + q.z, 0) / 4;
    // El tronco se ve sólido aunque falte un lado: el visible alcanza para ubicarlo.
    piezas.push({ tipo: 'tronco', segmento: 'Tronco', poligono, radio: r('tronco'), profundidad, reconstruido: false });
    piezas.push({ tipo: 'capsula', segmento: 'Piernas', a: ci, b: cd, radio: r('muslo') * 1.05, profundidad: (ci.z + cd.z) / 2 + 1e-4, reconstruido: rec(23, 24) });
  }

  // Cabeza: centro entre las orejas (o la nariz), sobre el cuello.
  const oi = p(7), od = p(8), nariz = p(0);
  let cabeza = oi && od ? medio(oi, od) : nariz || null;
  if (cabeza) {
    // Si la cabeza quedó demasiado cerca de los hombros, se eleva para que el cuello se vea.
    const minimo = r('cabeza') * 1.55;
    const d = distancia(cabeza, hombros);
    if (d < minimo) {
      const k = d > 1e-6 ? minimo / d : 0;
      cabeza = d > 1e-6
        ? { x: hombros.x + (cabeza.x - hombros.x) * k, y: hombros.y + (cabeza.y - hombros.y) * k, z: hombros.z + (cabeza.z - hombros.z) * k }
        : { x: hombros.x, y: hombros.y + minimo, z: hombros.z };
    }
    // El cuello lleva el color de riesgo; la cabeza queda gris, como un maniquí.
    // El cuello se dibuja detrás de la cabeza y del tronco para que no los tape.
    piezas.push({ tipo: 'capsula', segmento: 'Cuello', a: hombros, b: cabeza, radio: r('cuello'), profundidad: Math.max(cabeza.z, hombros.z, ...(ci && cd ? [ci.z, cd.z] : [])) + 0.05, reconstruido: rec(0, 7, 8) });
    piezas.push({ tipo: 'esfera', segmento: 'Cabeza', centro: cabeza, radio: r('cabeza'), profundidad: cabeza.z, reconstruido: rec(0, 7, 8) });
  }

  for (const [a, b, segmento, clave] of CAPSULAS) {
    const A = p(a), B = p(b);
    if (!A || !B) continue;
    piezas.push({ tipo: 'capsula', segmento, a: A, b: B, radio: r(clave), profundidad: (A.z + B.z) / 2, reconstruido: rec(a, b) });
  }

  // Manos: esfera un poco más allá de la muñeca, en la dirección del antebrazo.
  for (const [codo, muneca, dedo] of [[13, 15, 19], [14, 16, 20]]) {
    const C = p(codo), M = p(muneca), D = p(dedo);
    if (!M) continue;
    const centro = D ? medio(M, D) : C ? { x: M.x + (M.x - C.x) * 0.25, y: M.y + (M.y - C.y) * 0.25, z: M.z + (M.z - C.z) * 0.25 } : M;
    piezas.push({ tipo: 'esfera', segmento: 'Muñeca', centro, radio: r('mano'), profundidad: centro.z, reconstruido: rec(muneca) });
  }

  // Lo más lejano se dibuja primero.
  return piezas.sort((x, y) => y.profundidad - x.profundidad);
}

/** Aclara (+) u oscurece (−) un color hexadecimal. */
/** Mezcla dos colores hexadecimales (t = 0 → a, t = 1 → b). */
export function mezclarColor(a, b, t) {
  const pa = String(a).replace('#', ''), pb = String(b).replace('#', '');
  if (!/^[0-9a-f]{6}$/i.test(pa) || !/^[0-9a-f]{6}$/i.test(pb)) return a;
  const c = (i) => Math.round(parseInt(pa.slice(i, i + 2), 16) * (1 - t) + parseInt(pb.slice(i, i + 2), 16) * t).toString(16).padStart(2, '0');
  return '#' + c(0) + c(2) + c(4);
}

export function ajustarColor(hex, cantidad) {
  const n = String(hex || '').replace('#', '');
  if (!/^[0-9a-f]{6}$/i.test(n)) return hex;
  const canal = (i) => {
    const v = parseInt(n.slice(i, i + 2), 16);
    const w = cantidad >= 0 ? v + (255 - v) * cantidad : v * (1 + cantidad);
    return Math.round(Math.max(0, Math.min(255, w))).toString(16).padStart(2, '0');
  };
  return '#' + canal(0) + canal(2) + canal(4);
}

function capsula(ctx, P, Q, ancho, color, alfa) {
  ctx.save();
  ctx.globalAlpha = alfa;
  ctx.lineCap = 'round';
  // Borde y cuerpo.
  ctx.strokeStyle = ajustarColor(color, -0.28);
  ctx.lineWidth = ancho;
  ctx.beginPath(); ctx.moveTo(P.x, P.y); ctx.lineTo(Q.x, Q.y); ctx.stroke();
  ctx.strokeStyle = color;
  ctx.lineWidth = ancho * 0.82;
  ctx.beginPath(); ctx.moveTo(P.x, P.y); ctx.lineTo(Q.x, Q.y); ctx.stroke();
  // Brillo desplazado hacia la luz (arriba a la izquierda).
  const dx = Q.x - P.x, dy = Q.y - P.y, L = Math.hypot(dx, dy) || 1;
  let nx = -dy / L, ny = dx / L;
  if (nx + ny > 0) { nx = -nx; ny = -ny; }
  const off = ancho * 0.18;
  ctx.strokeStyle = ajustarColor(color, 0.45);
  ctx.lineWidth = ancho * 0.3;
  ctx.beginPath(); ctx.moveTo(P.x + nx * off, P.y + ny * off); ctx.lineTo(Q.x + nx * off, Q.y + ny * off); ctx.stroke();
  ctx.restore();
}

function esfera(ctx, C, radio, color, alfa) {
  ctx.save();
  ctx.globalAlpha = alfa;
  const g = ctx.createRadialGradient(C.x - radio * 0.35, C.y - radio * 0.4, radio * 0.1, C.x, C.y, radio);
  g.addColorStop(0, ajustarColor(color, 0.6));
  g.addColorStop(0.55, color);
  g.addColorStop(1, ajustarColor(color, -0.3));
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(C.x, C.y, radio, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function tronco(ctx, poligono, radio, color, alfa) {
  ctx.save();
  ctx.globalAlpha = alfa;
  ctx.lineJoin = 'round';
  const trazar = () => { ctx.beginPath(); poligono.forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y))); ctx.closePath(); };
  const xs = poligono.map((q) => q.x), ys = poligono.map((q) => q.y);
  const g = ctx.createLinearGradient(Math.min(...xs) - radio, Math.min(...ys) - radio, Math.max(...xs) + radio, Math.max(...ys) + radio);
  g.addColorStop(0, ajustarColor(color, 0.4));
  g.addColorStop(0.6, color);
  g.addColorStop(1, ajustarColor(color, -0.25));
  ctx.strokeStyle = ajustarColor(color, -0.28); ctx.lineWidth = radio * 2;
  trazar(); ctx.stroke();
  ctx.strokeStyle = g; ctx.fillStyle = g; ctx.lineWidth = radio * 1.7;
  trazar(); ctx.stroke(); ctx.fill();
  ctx.restore();
}

/**
 * Dibuja el maniquí.
 * @param {CanvasRenderingContext2D} ctx
 * @param {ReturnType<typeof construirPiezasManiqui>} piezas
 * @param {{aPantalla:(p:object)=>{x:number,y:number}, escala:number, colorSegmento:(s:string)=>string,
 *          puntos:Map<number,object>, origen?:Map<number,object>, suelo?:number}} opciones
 */
export function dibujarManiqui(ctx, piezas, { aPantalla, escala, colorSegmento, puntos, origen = new Map(), suelo, opacidad = 1, intensidad = null, articulaciones = true, sombra = true, colorArticulacion = null }) {
  const colorDe = (segmento) => {
    const c = colorSegmento(segmento);
    // Sin dato de riesgo, la pieza queda en el gris del maniquí.
    // Base gris de maniquí con un tinte del color de riesgo (verde suave, ámbar y rojo más marcados).
    if (!c || c === '#94a3b8') return GRIS_MANIQUI;
    return mezclarColor(GRIS_MANIQUI, c, intensidad ?? (c === '#16a34a' ? 0.35 : 0.65));
  };

  // Sombra en el piso, debajo de los pies.
  const pies = [27, 28, 31, 32].map((i) => puntos.get(i)).filter(Boolean).map(aPantalla);
  if (sombra && pies.length && Number.isFinite(suelo)) {
    const xs = pies.map((q) => q.x);
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2, ancho = Math.max(Math.max(...xs) - Math.min(...xs), 30);
    ctx.save(); ctx.fillStyle = 'rgba(15,23,42,.12)';
    ctx.beginPath(); ctx.ellipse(cx, suelo, ancho * 0.7, 6, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
  }

  for (const pieza of piezas) {
    const alfa = (pieza.reconstruido ? 0.55 : 1) * opacidad;
    const color = colorDe(pieza.segmento);
    const radio = Math.max(2, pieza.radio * escala);
    if (pieza.tipo === 'esfera') esfera(ctx, aPantalla(pieza.centro), radio, color, alfa);
    else if (pieza.tipo === 'tronco') tronco(ctx, pieza.poligono.map(aPantalla), radio, color, alfa);
    else capsula(ctx, aPantalla(pieza.a), aPantalla(pieza.b), radio * 2, color, alfa);
  }

  // Puntos de articulación encima de la figura, con el color de su segmento
  // (colorArticulacion devuelve null para no dibujar ese punto). Los
  // reconstruidos por simetría se ven huecos. Se agrega un punto en la base del cuello.
  if (!articulaciones) return;
  const lista = ARTICULACIONES.map((i) => [i, puntos.get(i)]).filter(([, q]) => q);
  const h1 = puntos.get(11), h2 = puntos.get(12);
  if (h1 && h2 && (puntos.get(0) || puntos.get(7))) lista.push(['cuello', { x: (h1.x + h2.x) / 2, y: (h1.y + h2.y) / 2, z: (h1.z + h2.z) / 2 }]);
  for (const [i, q] of lista) {
    const color = colorArticulacion ? colorArticulacion(i) : '#1e293b';
    if (!color) continue;
    const P = aPantalla(q);
    const reconstruido = typeof i === 'number' && Boolean(origen.get(i)?.reconstructed);
    const radio = colorArticulacion ? 5 : 3.2;
    ctx.save();
    ctx.globalAlpha = opacidad < 1 ? Math.min(1, opacidad + 0.4) : 1;
    ctx.beginPath(); ctx.arc(P.x, P.y, radio, 0, Math.PI * 2);
    ctx.fillStyle = reconstruido ? '#ffffff' : color;
    ctx.strokeStyle = reconstruido ? color : '#ffffff'; ctx.lineWidth = reconstruido ? 2 : 1.6;
    ctx.fill(); ctx.stroke();
    ctx.restore();
  }
}
