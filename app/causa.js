/* Causa: hipótesis/explicación documentada de una condición. Nunca se presupone una causa única. */
export const TIPOS_CAUSA=Object.freeze([
 "DISENO","UBICACION","HERRAMIENTA","EQUIPO","MATERIAL","PROCEDIMIENTO",
 "ORGANIZACION","DOTACION","AMBIENTE","CAPACITACION","INTERACCION_PERSONA_TAREA","OTRA"
]);
export const ESTADOS_CAUSA=Object.freeze(["HIPOTESIS","EN_INVESTIGACION","CONFIRMADA","DESCARTADA","NO_DETERMINADA"]);
export function crearCausa({casoId=null,tareaId=null,tipo="OTRA",descripcion="",estado="HIPOTESIS",fundamento=""}={}) {
 return {
  id:crypto.randomUUID(),schemaVersion:"1.0",casoId,tareaId,tipo,descripcion,estado,fundamento,
  evidencias:[],hallazgosRelacionados:[],otrasCausasRelacionadas:[],responsableInvestigacion:null,
  trazabilidad:[],creadoEn:new Date().toISOString(),actualizadoEn:new Date().toISOString()
 };
}
export function validarCausa(causa){
 const errores=[];
 if(!causa?.id)errores.push("Causa sin identificador.");
 if(!TIPOS_CAUSA.includes(causa?.tipo))errores.push("Tipo de causa no reconocido.");
 if(!ESTADOS_CAUSA.includes(causa?.estado))errores.push("Estado de causa no reconocido.");
 if(!String(causa?.descripcion||"").trim())errores.push("Causa sin descripción.");
 return {valida:errores.length===0,errores};
}
export function exportarCausa(causa){return JSON.parse(JSON.stringify(causa));}
