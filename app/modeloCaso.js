/* Modelo de dominio base para el caso ergonómico. Sin cálculo ni UI. */
export const ESTADOS={
 PROPUESTA_IA:"PROPUESTA_IA", CONFIRMADO_PROFESIONAL:"CONFIRMADO_PROFESIONAL",
 MODIFICADO_PROFESIONAL:"MODIFICADO_PROFESIONAL", RECHAZADO:"RECHAZADO",
 NO_DETERMINABLE:"NO_DETERMINABLE", PENDIENTE:"PENDIENTE", CERRADO:"CERRADO"
};
export const CLASIFICACIONES_OBSERVACION=Object.freeze(["OBSERVADO","ESTIMADO","NO_DETERMINABLE","DESCONOCIDA"]);
export const ESTADOS_VALIDACION_OBSERVACION=Object.freeze(["PENDIENTE","CONFIRMADO","MODIFICADO","RECHAZADO"]);

const VALIDACION_LEGACY=Object.freeze({
 "CONFIRMADO POR PROFESIONAL":"CONFIRMADO", "CONFIRMADO":"CONFIRMADO",
 "MODIFICADO POR PROFESIONAL":"MODIFICADO", "MODIFICADO_PROFESIONAL":"MODIFICADO",
 "MODIFICADO":"MODIFICADO", "RECHAZADO":"RECHAZADO", "PENDIENTE":"PENDIENTE"
});

function validacionObservacion(value){
 const key=String(value||"").trim().toUpperCase();
 const normalized=VALIDACION_LEGACY[key]||key;
 return ESTADOS_VALIDACION_OBSERVACION.includes(normalized)?normalized:null;
}

export function normalizarObservacion(observacion={}){
 const original=observacion&&typeof observacion==="object"?observacion:{};
 const legacy=String(original.estado||"").trim().toUpperCase();
 const decisionExplicita=validacionObservacion(original.estadoValidacion);
 const decisionLegacy=validacionObservacion(legacy);
 const clasificacionExistente=CLASIFICACIONES_OBSERVACION.includes(original.clasificacion)?original.clasificacion:null;
 const clasificacionLegacy=CLASIFICACIONES_OBSERVACION.includes(legacy)&&legacy!=="DESCONOCIDA"?legacy:null;
 return {...original,clasificacion:clasificacionExistente||clasificacionLegacy||"DESCONOCIDA",estadoValidacion:decisionExplicita||decisionLegacy||"PENDIENTE"};
}

export function normalizarObservaciones(observaciones){
 return (Array.isArray(observaciones)?observaciones:[]).map(normalizarObservacion);
}

export const FACTORES_886=["A","B","C","D","E","F","G","H","I"];

/* Entidades relacionales: se mantienen fuera de TAREA para evitar objetos monolíticos.
   TAREA conserva referencias por ID; las colecciones viven a nivel de CASO. */
export function crearCaso(datos={}){
 return {
  schemaVersion:"0.3",
  id:datos.id||crypto.randomUUID(),
  creadoEn:new Date().toISOString(), actualizadoEn:new Date().toISOString(),
  identificacion:{nombre:datos.nombre||"", establecimiento:datos.establecimiento||"", puesto:datos.puesto||""},
  tareas:[],
  contexto:{jornada:null,turnos:null,pausas:null,organizacion:null,ritmo:null,ambiente:null,recursos:null,psicosocial:null},
  perfilIndividual:{antropometria:{},antecedentesDocumentados:[],limitacionesDeclaradas:[],adaptacionesEstrategias:[],manifestaciones:[]},
  evidencias:[], observaciones:[], dudas:[], factores886:[], condicionesSeguridad:[],
  demandas:[], exposiciones:[], causas:[], hallazgos:[],
  datosConfirmados:[], evaluaciones:[],
  medidas:[], accionesCorrectivas:[], verificaciones:[],
  seguimiento:[]
 };
}

export function crearTarea({id,nombre,descripcion}={}){
 return {
  id:id||crypto.randomUUID(),nombre:nombre||"",descripcion:descripcion||"",
  secuencia:[],demandaIds:[],exposicionIds:[],
  relacionesPersonTarea:[],matriz:[]
 };
}

export function crearSnapshotEvaluacion({metodo,version,entrada,resultado,fuentes=[],contexto={}}){
 return JSON.parse(JSON.stringify({
  id:crypto.randomUUID(),estado:"CERRADO",fecha:new Date().toISOString(),
  metodo:{id:metodo,version},entrada,resultado,fuentes,contexto
 }));
}

export function validarIntegridadCaso(caso){
 const errores=[];
 if(!caso?.id)errores.push("Caso sin identificador.");

 for(const f of caso?.factores886||[]){
  if(!FACTORES_886.includes(f.codigo))errores.push("Factor 886 desconocido: "+f.codigo);
 }
 for(const e of caso?.evaluaciones||[]){
  if(!e.metodo?.id||!e.metodo?.version)errores.push("Evaluación sin método/version.");
  if(!e.entrada||!e.resultado)errores.push("Evaluación sin snapshot completo.");
 }

 const ids=(items,nombre)=>{
  const vistos=new Set();
  for(const item of items||[]){
   if(!item?.id){errores.push(nombre+" sin identificador.");continue;}
   if(vistos.has(item.id))errores.push(nombre+" duplicado: "+item.id);
   vistos.add(item.id);
  }
 };
 ids(caso?.demandas,"Demanda");
 ids(caso?.exposiciones,"Exposición");
 ids(caso?.causas,"Causa");
 ids(caso?.medidas,"Medida");
 ids(caso?.accionesCorrectivas,"Acción correctiva");
 ids(caso?.verificaciones,"Verificación");

 return {valido:errores.length===0,errores};
}
