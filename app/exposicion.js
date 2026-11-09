/* Exposición: caracteriza frecuencia, duración y distribución. No infiere valores faltantes. */
export const ESTADO_DATO_EXPOSICION=Object.freeze({
 PENDIENTE:"PENDIENTE",DECLARADO:"DECLARADO",MEDIDO:"MEDIDO",CONFIRMADO:"CONFIRMADO",NO_DETERMINABLE:"NO_DETERMINABLE"
});
export function crearExposicion({tareaId=null,demandaId=null,factorCodigo=null}={}) {
 return {
  id:crypto.randomUUID(),schemaVersion:"1.0",tareaId,demandaId,factorCodigo,
  frecuencia:{valor:null,unidad:null,estado:ESTADO_DATO_EXPOSICION.PENDIENTE},
  duracionPorEvento:{valor:null,unidad:null,estado:ESTADO_DATO_EXPOSICION.PENDIENTE},
  tiempoAcumulado:{valor:null,unidad:null,estado:ESTADO_DATO_EXPOSICION.PENDIENTE},
  distribucion:null,pausas:null,periodoObservado:null,fuentes:[],observaciones:[],
  creadoEn:new Date().toISOString(),actualizadoEn:new Date().toISOString()
 };
}
export function validarExposicion(exposicion){
 const errores=[];
 if(!exposicion?.id)errores.push("Exposición sin identificador.");
 if(!exposicion?.tareaId)errores.push("Exposición sin tarea asociada.");
 if(exposicion?.frecuencia?.valor!=null && !Number.isFinite(Number(exposicion.frecuencia.valor)))errores.push("Frecuencia inválida.");
 if(exposicion?.duracionPorEvento?.valor!=null && !Number.isFinite(Number(exposicion.duracionPorEvento.valor)))errores.push("Duración por evento inválida.");
 if(exposicion?.tiempoAcumulado?.valor!=null && !Number.isFinite(Number(exposicion.tiempoAcumulado.valor)))errores.push("Tiempo acumulado inválido.");
 return {valida:errores.length===0,errores};
}
export function exportarExposicion(exposicion){return JSON.parse(JSON.stringify(exposicion));}
