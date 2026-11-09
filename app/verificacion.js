/* Verificación de eficacia: compara evidencia antes/después; no declara eficacia sin evidencia. */
export const RESULTADOS_VERIFICACION=Object.freeze(["PENDIENTE","EFICAZ","PARCIALMENTE_EFICAZ","NO_EFICAZ","NO_DETERMINABLE"]);
export function crearVerificacion({casoId=null,tareaId=null,accionId=null,objetivo="",criterio=""}={}) {
 return {
  id:crypto.randomUUID(),schemaVersion:"1.0",casoId,tareaId,accionId,objetivo,criterio,
  fechaProgramada:null,fechaRealizada:null,resultado:"PENDIENTE",
  evidenciaAntes:[],evidenciaDespues:[],datosAntes:[],datosDespues:[],
  comparacion:null,conclusiones:"",verificador:null,observaciones:"",
  creadoEn:new Date().toISOString(),actualizadoEn:new Date().toISOString()
 };
}
export function validarVerificacion(verificacion){
 const errores=[];
 if(!verificacion?.id)errores.push("Verificación sin identificador.");
 if(!RESULTADOS_VERIFICACION.includes(verificacion?.resultado))errores.push("Resultado de verificación no reconocido.");
 if(verificacion?.resultado!=="PENDIENTE" && !String(verificacion?.conclusiones||"").trim())errores.push("Verificación cerrada sin conclusiones.");
 return {valida:errores.length===0,errores};
}
export function exportarVerificacion(verificacion){return JSON.parse(JSON.stringify(verificacion));}
