// Postura recomendada para el maniquí 3D.
// A partir de los puntos 3D de la postura actual, lleva a un rango aceptable
// los segmentos que el profesional debe corregir (tronco, cuello, brazos y
// antebrazos), rotando cada segmento alrededor de su articulación. Los
// segmentos que ya están bien no se tocan. Las metas son orientativas (rangos
// de RULA/REBA) y la corrección siempre requiere validación profesional.
// Cambio hecho por Ivan con Claude — 13/12/2026.

// Ángulo meta (grados) al que se lleva cada segmento cuando hay que corregirlo.
export const METAS = Object.freeze({ Tronco: 5, Cuello: 5, Brazo: 10, Antebrazo: 80 });

export const ACCIONES_CORRECTIVAS = Object.freeze({
  Tronco: 'Acercar la tarea al cuerpo y ajustar la altura de la superficie de trabajo para no inclinar el tronco; usar una silla con respaldo regulable.',
  Cuello: 'Ubicar la pantalla o la tarea a la altura de los ojos (a 50–70 cm) para trabajar con la cabeza erguida.',
  Brazo: 'Acercar los elementos de uso frecuente y bajar la superficie de trabajo para trabajar con los codos junto al cuerpo.',
  Antebrazo: 'Regular la altura de la mesa o de la silla para que el codo quede cerca de 90° con el antebrazo apoyado.'
});

const sub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const add = (a, b) => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z });
const mul = (a, k) => ({ x: a.x * k, y: a.y * k, z: a.z * k });
const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
const cross = (a, b) => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x });
const norma = (a) => Math.hypot(a.x, a.y, a.z);
const unit = (a) => { const n = norma(a); return n > 1e-9 ? mul(a, 1 / n) : null; };
const medio = (a, b) => mul(add(a, b), 0.5);
const RAD = Math.PI / 180;

/** Ángulo entre dos vectores, en grados. */
export function anguloEntre(a, b) {
  const ua = unit(a), ub = unit(b);
  if (!ua || !ub) return 0;
  return Math.acos(Math.max(-1, Math.min(1, dot(ua, ub)))) / RAD;
}

// Rotación de Rodrigues del punto p alrededor del eje unitario k que pasa por el pivote.
function rotar(p, pivote, k, angulo) {
  const v = sub(p, pivote), c = Math.cos(angulo), s = Math.sin(angulo);
  const r = add(add(mul(v, c), mul(cross(k, v), s)), mul(k, dot(k, v) * (1 - c)));
  return add(pivote, r);
}

// Lleva el vector (desde → hacia) a formar `meta` grados con `referencia`,
// rotando los índices indicados alrededor de `desde`. Devuelve el ángulo inicial.
function llevarA(puntos, desde, hacia, referencia, meta, indices, ejeAlternativo) {
  const actual = sub(hacia, desde);
  const angulo = anguloEntre(actual, referencia);
  let eje = unit(cross(referencia, actual));
  if (!eje) eje = unit(cross(referencia, ejeAlternativo)) || { x: 1, y: 0, z: 0 };
  // Rotar alrededor de (referencia × actual) por un ángulo positivo aleja el vector de la referencia.
  const giro = (meta - angulo) * RAD;
  for (const i of indices) if (puntos.has(i)) puntos.set(i, { ...puntos.get(i), ...rotar(puntos.get(i), desde, eje, giro) });
  return angulo;
}

const CABEZA = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const BRAZO = { izq: [13, 15, 17, 19, 21], der: [14, 16, 18, 20, 22] };
const ANTEBRAZO = { izq: [15, 17, 19, 21], der: [16, 18, 20, 22] };

/**
 * Calcula la postura recomendada.
 * @param {Map<number,{x:number,y:number,z:number}>} puntos  postura actual (y hacia arriba)
 * @param {{Tronco?:boolean,Cuello?:boolean,Brazo?:boolean,Antebrazo?:boolean}} corregir  segmentos a corregir
 * @returns {{puntos:Map<number,object>, cambios:Array<{segmento:string,antes:number,despues:number}>}}
 */
export function calcularPosturaCorregida(puntos, corregir = {}) {
  const P = new Map([...puntos].map(([i, p]) => [i, { ...p }]));
  const cambios = [];
  const arriba = { x: 0, y: 1, z: 0 }, adelante = { x: 0, y: 0, z: -1 };
  const g = (i) => P.get(i);
  if (!g(11) || !g(12)) return { puntos: P, cambios };
  const tieneCaderas = Boolean(g(23) && g(24));

  // Tronco: desde el centro de la cadera hacia el centro de los hombros, respecto de la vertical.
  if (corregir.Tronco && tieneCaderas) {
    const cadera = medio(g(23), g(24));
    const antes = anguloEntre(sub(medio(g(11), g(12)), cadera), arriba);
    if (antes > METAS.Tronco) {
      llevarA(P, cadera, medio(g(11), g(12)), arriba, METAS.Tronco, [...CABEZA, 11, 12, ...BRAZO.izq, ...BRAZO.der], adelante);
      cambios.push({ segmento: 'Tronco', antes, despues: METAS.Tronco });
    }
  }

  const hombros = () => medio(g(11), g(12));
  const ejeTronco = () => (tieneCaderas ? sub(hombros(), medio(g(23), g(24))) : arriba);

  // Cuello: desde los hombros hacia la cabeza, respecto del eje del tronco.
  const cabeza = () => (g(7) && g(8) ? medio(g(7), g(8)) : g(0));
  if (corregir.Cuello && cabeza()) {
    const antes = anguloEntre(sub(cabeza(), hombros()), ejeTronco());
    if (antes > METAS.Cuello) {
      llevarA(P, hombros(), cabeza(), ejeTronco(), METAS.Cuello, CABEZA, adelante);
      cambios.push({ segmento: 'Cuello', antes, despues: METAS.Cuello });
    }
  }

  // Brazos: del hombro al codo, respecto de la dirección "hacia abajo" del tronco.
  if (corregir.Brazo) {
    let peor = 0;
    for (const [lado, h, c] of [['izq', 11, 13], ['der', 12, 14]]) {
      if (!g(h) || !g(c)) continue;
      const abajo = mul(ejeTronco(), -1);
      const antes = anguloEntre(sub(g(c), g(h)), abajo);
      if (antes > METAS.Brazo) { llevarA(P, g(h), g(c), abajo, METAS.Brazo, BRAZO[lado], adelante); peor = Math.max(peor, antes); }
    }
    if (peor) cambios.push({ segmento: 'Brazo', antes: peor, despues: METAS.Brazo });
  }

  // Antebrazos: flexión del codo = ángulo entre brazo (hombro→codo) y antebrazo (codo→muñeca).
  if (corregir.Antebrazo) {
    let registrado = null;
    for (const [lado, h, c, m] of [['izq', 11, 13, 15], ['der', 12, 14, 16]]) {
      if (!g(h) || !g(c) || !g(m)) continue;
      const brazo = sub(g(c), g(h));
      const antes = anguloEntre(sub(g(m), g(c)), brazo);
      if (antes < 60 || antes > 100) {
        llevarA(P, g(c), g(m), brazo, METAS.Antebrazo, ANTEBRAZO[lado], adelante);
        if (!registrado || Math.abs(antes - METAS.Antebrazo) > Math.abs(registrado - METAS.Antebrazo)) registrado = antes;
      }
    }
    if (registrado !== null) cambios.push({ segmento: 'Antebrazo', antes: registrado, despues: METAS.Antebrazo });
  }

  return { puntos: P, cambios };
}
