/*
 * Geometric 2D estimates from MediaPipe Pose landmarks.
 * These values are decision-support only: image-plane angles are not
 * biomechanical measurements and are never confirmed or scored here.
 */
export const POSTURE_ESTIMATOR_ID = 'MEDIAPIPE_POSE_2D_GEOMETRY';
export const POSTURE_ESTIMATOR_VERSION = '1.2';

export function ajustarEstimacionPosturalManualmente(estimacion,valor){
  const numeric=Number(valor);
  if(!estimacion||typeof estimacion!=='object'||String(valor).trim()===''||!Number.isFinite(numeric))throw new Error('Ingresá un ángulo válido.');
  estimacion.valorEstimadoOriginal??=Number(estimacion.valor);
  estimacion.valor=Math.max(0,Math.min(180,Math.round(numeric*10)/10));
  estimacion.ajustadaManualmente=true;
  estimacion.origen='MEDICION_PROFESIONAL';
  estimacion.estadoRevision='AJUSTADA_MANUALMENTE';
  estimacion.medicion={modo:'AJUSTE_MANUAL_TRANSPORTADOR',valorEstimado:estimacion.valorEstimadoOriginal,valorAjustado:estimacion.valor,unidad:estimacion.unidad||'°',landmarks:estimacion.landmarks};
  return estimacion;
}

const REQUIRED_POINTS = Object.freeze({
  trunk: [11, 12, 23, 24],
  leftUpperArm: [11, 13, 23],
  rightUpperArm: [12, 14, 24],
  leftForearm: [11, 13, 15],
  rightForearm: [12, 14, 16],
  leftWrist: [13, 15, 19],
  rightWrist: [14, 16, 20],
});

function pointMap(landmarks) {
  return new Map((Array.isArray(landmarks) ? landmarks : [])
    .filter(point => Number.isInteger(point?.index) &&
      Number.isFinite(point.x) && Number.isFinite(point.y) &&
      Number.isFinite(point.visibility) && point.visibility >= 0.5)
    .map(point => [point.index, point]));
}

function midpoint(a, b) {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

function angleBetween(a, vertex, c) {
  const first = { x: a.x - vertex.x, y: a.y - vertex.y };
  const second = { x: c.x - vertex.x, y: c.y - vertex.y };
  const denominator = Math.hypot(first.x, first.y) * Math.hypot(second.x, second.y);
  if (!denominator) return null;
  const cosine = Math.max(-1, Math.min(1,
    (first.x * second.x + first.y * second.y) / denominator));
  return Math.acos(cosine) * 180 / Math.PI;
}

function angleBetweenDirections(first, second) {
  const denominator = Math.hypot(first.x, first.y) * Math.hypot(second.x, second.y);
  if (!denominator) return null;
  const cosine = Math.max(-1, Math.min(1,
    (first.x * second.x + first.y * second.y) / denominator));
  return Math.acos(cosine) * 180 / Math.PI;
}

function angleFromVertical(top, bottom) {
  const dx = top.x - bottom.x;
  const dy = bottom.y - top.y;
  if (!Math.hypot(dx, dy)) return null;
  return Math.abs(Math.atan2(dx, dy) * 180 / Math.PI);
}

function estimate(points, indices, calculate, label, key, interpretation, referenciaGeometrica) {
  const selected = indices.map(index => points.get(index));
  if (selected.some(point => !point)) return null;
  const raw = calculate(...selected);
  if (!Number.isFinite(raw)) return null;
  return {
    key,
    label,
    valor: Math.round(raw * 10) / 10,
    unidad: '°',
    metodo: POSTURE_ESTIMATOR_ID,
    versionMetodo: POSTURE_ESTIMATOR_VERSION,
    visibilidadMinima: Math.min(...selected.map(point => point.visibility)),
    landmarks: indices,
    referenciaGeometrica,
    interpretacion: interpretation,
    estadoRevision: 'PENDIENTE_REVISION',
  };
}

export function estimarAngulosPosturales(deteccion, dimensiones = {}) {
  if (deteccion?.status !== 'DETECTED') return [];
  const ancho = Number(dimensiones?.ancho);
  const alto = Number(dimensiones?.alto);
  const escalaX = Number.isFinite(ancho) && ancho > 0 ? ancho : 1;
  const escalaY = Number.isFinite(alto) && alto > 0 ? alto : 1;
  const points = new Map([...pointMap(deteccion.landmarks)].map(([index, point]) => [index, {
    ...point,
    x: point.x * escalaX,
    y: point.y * escalaY,
  }]));
  const get = index => points.get(index);
  const shoulderMid = get(11) && get(12) ? midpoint(get(11), get(12)) : null;
  const hipMid = get(23) && get(24) ? midpoint(get(23), get(24)) : null;
  const estimates = [];

  if (shoulderMid && hipMid) {
    const trunk = estimate(points, REQUIRED_POINTS.trunk,
      () => angleFromVertical(shoulderMid, hipMid), 'Tronco — orientación respecto de la vertical',
      'rula.tronco.angulo', 'Magnitud 2D; la fotografía no determina de forma fiable flexión frente a extensión.',
      'Punto medio de hombros (11–12) respecto del punto medio de caderas (23–24) y la vertical de la imagen.');
    if (trunk) estimates.push(trunk);
  }

  const earsVisible = Boolean(get(7) && get(8));
  const headReference = earsVisible ? midpoint(get(7), get(8)) : get(0);
  const headLandmarks = earsVisible ? [7, 8] : [0];
  if (shoulderMid && hipMid && headReference) {
    const neck = estimate(points, [11, 12, 23, 24, ...headLandmarks],
      () => angleBetweenDirections(
        { x: shoulderMid.x - hipMid.x, y: shoulderMid.y - hipMid.y },
        { x: headReference.x - shoulderMid.x, y: headReference.y - shoulderMid.y }
      ), 'Cuello — ángulo entre el eje del tronco y el eje de la cabeza',
      'rula.cuello.angulo', 'Magnitud geométrica 2D entre tronco y cabeza; la fotografía no determina de forma fiable flexión frente a extensión.',
      'Eje del tronco entre punto medio de caderas (23–24) y hombros (11–12); eje cabeza-cuello desde hombros al punto medio de orejas (7–8), o a la nariz (0) si las orejas no son visibles.');
    if (neck) estimates.push(neck);
  }

  for (const side of [
    { name: 'izq', shoulder: 11, elbow: 13, wrist: 15, hip: 23, index: 19 },
    { name: 'der', shoulder: 12, elbow: 14, wrist: 16, hip: 24, index: 20 },
  ]) {
    const armKey = side.name === 'izq' ? 'left' : 'right';
    const upper = estimate(points, REQUIRED_POINTS[armKey + 'UpperArm'],
      (shoulder, elbow, hip) => angleBetween(hip, shoulder, elbow),
      'Brazo superior ' + side.name + ' — orientación 2D respecto del tronco',
      'rula.ua.' + side.name + '.angulo',
      'Magnitud en el plano de la imagen; no distingue flexión de abducción ni rotación.',
      `Ángulo en hombro (${side.shoulder}), entre cadera (${side.hip}) y codo (${side.elbow}), proyectado en el plano de la imagen.`);
    if (upper) estimates.push(upper);

    const forearm = estimate(points, REQUIRED_POINTS[armKey + 'Forearm'],
      (shoulder, elbow, wrist) => {
        const included = angleBetween(shoulder, elbow, wrist);
        return included === null ? null : 180 - included;
      },
      'Antebrazo ' + side.name + ' — flexión geométrica aproximada del codo',
      'rula.antebrazo.' + side.name + '.angulo',
      'Ángulo 2D derivado del codo; requiere confirmar postura y plano de observación.',
      `Ángulo interior en codo (${side.elbow}) formado por hombro (${side.shoulder}) y muñeca (${side.wrist}); se expresa como flexión geométrica 180° menos el ángulo interior.`);
    if (forearm) estimates.push(forearm);

    const wrist = estimate(points, REQUIRED_POINTS[armKey + 'Wrist'],
      (elbow, wristPoint, index) => {
        const included = angleBetween(elbow, wristPoint, index);
        return included === null ? null : 180 - included;
      },
      'Muñeca ' + side.name + ' — desviación geométrica aproximada',
      'rula.muneca.' + side.name + '.angulo',
      'Estimación 2D; no determina desviación radial/cubital ni pronación/supinación.',
      `Ángulo geométrico en muñeca (${side.wrist}) entre codo (${side.elbow}) e índice (${side.index}); no es una dirección anatómica de desviación.`);
    if (wrist) estimates.push(wrist);
  }

  return estimates;
}

export function registrarEstimacionPostural(state, registro) {
  if (!state || typeof state !== 'object' || !registro?.evidenciaId) {
    throw new TypeError('La estimación postural requiere estado y evidencia asociados.');
  }
  if (!Array.isArray(state.estimacionesPosturales)) state.estimacionesPosturales = [];
  registro.versionEstimacion ??= POSTURE_ESTIMATOR_VERSION;
  const index = state.estimacionesPosturales.findIndex(item =>
    item.evidenciaId === registro.evidenciaId &&
    item.modeloVersion === registro.modeloVersion &&
    (item.versionEstimacion ?? '1.0') === registro.versionEstimacion);
  const anterior = index < 0 ? null : state.estimacionesPosturales[index];
  if (Array.isArray(registro.angulos)) {
    registro.angulos = registro.angulos.map(estimate => {
      const previo = anterior?.angulos?.find(item => item.key === estimate.key);
      const mismoValor = previo && previo.valor === estimate.valor &&
        previo.referenciaGeometrica === estimate.referenciaGeometrica &&
        JSON.stringify(previo.landmarks) === JSON.stringify(estimate.landmarks);
      return mismoValor && previo.estadoRevision
        ? { ...estimate, estadoRevision: previo.estadoRevision, revisadaEn: previo.revisadaEn }
        : { ...estimate, estadoRevision: 'PENDIENTE_REVISION' };
    });
  }
  if (index < 0) {
    state.estimacionesPosturales.push(registro);
    return { registro, insertada: true };
  }
  state.estimacionesPosturales[index] = registro;
  return { registro, insertada: false };
}
