/* Modelo de postura confirmada.
   La postura es una representación común de evidencia + observaciones geométricas
   confirmadas por el profesional. No calcula RULA/REBA/NIOSH.
*/

export const ESTADO_POSTURA = Object.freeze({
  PROPUESTA: "PROPUESTA",
  CONFIRMADA: "CONFIRMADA",
  MODIFICADA: "MODIFICADA",
  NO_DETERMINABLE: "NO_DETERMINABLE"
});

export const SEGMENTOS_POSTURA = Object.freeze([
  "brazo_superior",
  "antebrazo",
  "muneca",
  "cuello",
  "tronco",
  "piernas"
]);

export function crearPosturaConfirmada({
  evidenciaId=null,
  tareaId=null,
  descripcion="",
  fecha=new Date().toISOString()
}={}) {
  return {
    id: crypto.randomUUID(),
    schemaVersion: "1.0",
    estado: ESTADO_POSTURA.CONFIRMADA,
    evidenciaId,
    tareaId,
    descripcion,
    fecha,
    segmentos: {},
    origen: "PROFESIONAL",
    trazabilidad: []
  };
}

export function registrarSegmento(postura, {
  segmento,
  lado=null,
  angulo=null,
  sentido=null,
  referencia=null,
  estado=ESTADO_POSTURA.CONFIRMADA,
  evidenciaId=null,
  medicion=null,
  fuente="OBSERVACION_CONFIRMADA"
}={}) {
  if (!postura || !segmento) throw new Error("Falta la postura o el segmento.");
  if (!SEGMENTOS_POSTURA.includes(segmento)) {
    throw new Error("Segmento postural no reconocido: "+segmento);
  }

  const clave = lado ? segmento+"."+lado : segmento;
  const anterior = postura.segmentos[clave];

  postura.segmentos[clave] = {
    segmento,
    lado,
    angulo: angulo===null || angulo===undefined || angulo==="" ? null : Number(angulo),
    sentido,
    referencia,
    estado,
    evidenciaId: evidenciaId || postura.evidenciaId || null,
    medicion: medicion ? JSON.parse(JSON.stringify(medicion)) : null,
    fuente,
    actualizadoEn: new Date().toISOString()
  };

  postura.trazabilidad.push({
    accion: anterior ? "MODIFICACION_SEGMENTO" : "ALTA_SEGMENTO",
    clave,
    anterior: anterior ? JSON.parse(JSON.stringify(anterior)) : null,
    nuevo: JSON.parse(JSON.stringify(postura.segmentos[clave])),
    fecha: new Date().toISOString()
  });

  return postura;
}

export function validarPosturaConfirmada(postura) {
  const errores=[];
  if(!postura?.id) errores.push("Postura sin identificador.");
  if(!postura?.evidenciaId) errores.push("Postura sin evidencia asociada.");
  for(const [clave,s] of Object.entries(postura?.segmentos||{})){
    if(!s.segmento) errores.push("Segmento sin tipo: "+clave);
    if(s.angulo!==null && !Number.isFinite(Number(s.angulo))) errores.push("Ángulo inválido: "+clave);
    if(s.estado===ESTADO_POSTURA.CONFIRMADA && s.angulo===null) {
      errores.push("Segmento confirmado sin ángulo: "+clave);
    }
  }
  return {valida:errores.length===0,errores};
}

export function exportarPostura(postura) {
  return JSON.parse(JSON.stringify(postura));
}
