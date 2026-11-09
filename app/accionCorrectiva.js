/* Acción correctiva/preventiva gestionable. La causa se investiga; la acción se ejecuta y verifica. */
export const ESTADOS_ACCION=Object.freeze(["PLANIFICADA","EN_CURSO","IMPLEMENTADA","VERIFICACION_PENDIENTE","EFICAZ","NO_EFICAZ","CERRADA","CANCELADA"]);
export function crearAccionCorrectiva({casoId=null,tareaId=null,medidaId=null,descripcion="",responsable=null,fechaRegistro=null,fechaCompromiso=null,fechaImplementacion=null,estado="PLANIFICADA",evaluacionBaseId=null,metodoBaseId=null,evidencias=[]}={}, {idFactory=()=>globalThis.crypto.randomUUID(),now=()=>new Date().toISOString()}={}) {
 const timestamp=now();
 const id=idFactory();
 const accion={
  id,schemaVersion:"1.0",casoId,tareaId,medidaId,descripcion,responsable,
  fechaRegistro:fechaRegistro||timestamp.slice(0,10),fechaCompromiso,fechaImplementacion,estado,
  evaluacionBaseId,metodoBaseId,evidencias:[...new Set(Array.isArray(evidencias)?evidencias:[])],
  recursos:[],prioridad:null,evidenciasImplementacion:[],verificacionId:null,observaciones:"",
  historial:[{id:id+':1',fecha:timestamp,tipo:'REGISTRADA',estado,descripcion,responsable:responsable||null,fechaRegistro:fechaRegistro||timestamp.slice(0,10),fechaCompromiso:fechaCompromiso||null,fechaImplementacion:fechaImplementacion||null,evaluacionBaseId:evaluacionBaseId||null}],
  creadoEn:timestamp,actualizadoEn:timestamp
 };
 const validation=validarAccionCorrectiva(accion);
 if(!validation.valida)throw new TypeError(validation.errores.join(' '));
 return accion;
}
export function validarAccionCorrectiva(accion){
 const errores=[];
 if(!accion?.id)errores.push("Acción sin identificador.");
 if(!String(accion?.descripcion||"").trim())errores.push("Acción sin descripción.");
 if(!ESTADOS_ACCION.includes(accion?.estado))errores.push("Estado de acción no reconocido.");
 if(accion?.fechaRegistro&&!/^\d{4}-\d{2}-\d{2}$/.test(accion.fechaRegistro))errores.push("La fecha de registro debe usar AAAA-MM-DD.");
 if(accion?.fechaCompromiso&&!/^\d{4}-\d{2}-\d{2}$/.test(accion.fechaCompromiso))errores.push("La fecha de vencimiento debe usar AAAA-MM-DD.");
 if(accion?.fechaImplementacion&&!/^\d{4}-\d{2}-\d{2}$/.test(accion.fechaImplementacion))errores.push("La fecha de implementación debe usar AAAA-MM-DD.");
 return {valida:errores.length===0,errores};
}
export function actualizarAccionCorrectiva(accion,cambios={}, {now=()=>new Date().toISOString()}={}){
 if(!accion||typeof accion!=="object")throw new TypeError("No se encontró la acción correctiva.");
 const timestamp=now(),history=Array.isArray(accion.historial)?accion.historial:[];
 const actualizado={...accion,...cambios,actualizadoEn:timestamp,historial:[...history,{id:accion.id+':'+(history.length+1),fecha:timestamp,tipo:'ACTUALIZACION',estadoAnterior:accion.estado,estado:cambios.estado??accion.estado,cambios:{...cambios}}]};
 const validation=validarAccionCorrectiva(actualizado);
 if(!validation.valida)throw new TypeError(validation.errores.join(" "));
 return actualizado;
}
export function exportarAccionCorrectiva(accion){return JSON.parse(JSON.stringify(accion));}
