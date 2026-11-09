/* Medida de intervención. Puede proponerse o decidirse; no equivale automáticamente a una acción correctiva. */
export const TIPOS_MEDIDA=Object.freeze(["ELIMINACION","INGENIERIA","ADMINISTRATIVA","ORGANIZACIONAL","ADAPTACION","OTRA"]);
export const ESTADOS_MEDIDA=Object.freeze(["PROPUESTA","EVALUADA","SELECCIONADA","RECHAZADA","IMPLEMENTADA","NO_APLICA"]);
export function crearMedida({casoId=null,tareaId=null,descripcion="",tipo="OTRA",estado="PROPUESTA",fundamento=""}={}) {
 return {
  id:crypto.randomUUID(),schemaVersion:"1.0",casoId,tareaId,descripcion,tipo,estado,fundamento,
  causasRelacionadas:[],hallazgosRelacionados:[],riesgosResidualEsperado:null,
  responsableDecision:null,fechaDecision:null,evidencias:[],trazabilidad:[],
  creadoEn:new Date().toISOString(),actualizadoEn:new Date().toISOString()
 };
}
export function validarMedida(medida){
 const errores=[];
 if(!medida?.id)errores.push("Medida sin identificador.");
 if(!TIPOS_MEDIDA.includes(medida?.tipo))errores.push("Tipo de medida no reconocido.");
 if(!ESTADOS_MEDIDA.includes(medida?.estado))errores.push("Estado de medida no reconocido.");
 if(!String(medida?.descripcion||"").trim())errores.push("Medida sin descripción.");
 return {valida:errores.length===0,errores};
}
export function exportarMedida(medida){return JSON.parse(JSON.stringify(medida));}
