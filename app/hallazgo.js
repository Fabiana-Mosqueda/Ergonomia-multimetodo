/* Hallazgo: síntesis profesional de una condición observada/evaluada.
   No determina por sí mismo una causa ni una acción. */
export const ESTADOS_HALLAZGO=Object.freeze([
 "PROPUESTO","CONFIRMADO","MODIFICADO","DESCARTADO","NO_DETERMINABLE","CERRADO"
]);
export function crearHallazgo({casoId=null,tareaId=null,descripcion="",estado="PROPUESTO",fundamento=""}={}) {
 return {
  id:crypto.randomUUID(),schemaVersion:"1.0",casoId,tareaId,descripcion,estado,fundamento,
  evidencias:[],observacionesRelacionadas:[],factoresRelacionados:[],
  evaluacionesRelacionadas:[],causasRelacionadas:[],trazabilidad:[],
  creadoEn:new Date().toISOString(),actualizadoEn:new Date().toISOString()
 };
}
export function validarHallazgo(hallazgo){
 const errores=[];
 if(!hallazgo?.id)errores.push("Hallazgo sin identificador.");
 if(!ESTADOS_HALLAZGO.includes(hallazgo?.estado))errores.push("Estado de hallazgo no reconocido.");
 if(!String(hallazgo?.descripcion||"").trim())errores.push("Hallazgo sin descripción.");
 return {valida:errores.length===0,errores};
}
export function exportarHallazgo(hallazgo){return JSON.parse(JSON.stringify(hallazgo));}
