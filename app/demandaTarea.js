/* Demanda de la tarea. Describe qué exige el trabajo; no calcula ni diagnostica. */
export const TIPOS_DEMANDA=Object.freeze([
 "POSTURAL","FUERZA","MOVIMIENTO","REPETICION","CARGA","ALCANCE",
 "DESPLAZAMIENTO","MANIPULACION","ORGANIZACION","AMBIENTAL","OTRA"
]);

export function crearDemanda({tareaId=null,tipo="OTRA",descripcion="",origen="OBSERVACION_PROFESIONAL",estado="PENDIENTE"}={}) {
 return {
  id:crypto.randomUUID(),schemaVersion:"1.0",tareaId,tipo,descripcion,
  origen,estado,condiciones:[],objetosRelacionados:[],evidencias:[],trazabilidad:[],
  creadoEn:new Date().toISOString(),actualizadoEn:new Date().toISOString()
 };
}
export function validarDemanda(demanda){
 const errores=[];
 if(!demanda?.id)errores.push("Demanda sin identificador.");
 if(!demanda?.tareaId)errores.push("Demanda sin tarea asociada.");
 if(!TIPOS_DEMANDA.includes(demanda?.tipo))errores.push("Tipo de demanda no reconocido.");
 if(!String(demanda?.descripcion||"").trim())errores.push("Demanda sin descripción.");
 return {valida:errores.length===0,errores};
}
export function exportarDemanda(demanda){return JSON.parse(JSON.stringify(demanda));}
