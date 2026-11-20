/*
 * Motor de aplicabilidad — Ergonomía Multimétodo
 *
 * No calcula riesgo ni decide el método. Orienta la pertinencia técnica
 * a partir de evidencia, observaciones, exposición, factores y datos.
 * Un factor 886 propuesto por IA NO bloquea ni habilita por sí solo un método.
 */
export const CATALOGO_METODOS = Object.freeze([
  {
    id:"RULA", nombre:"RULA", tipoResultado:"escala_riesgo",
    requiere:["postura_cuello","postura_tronco","postura_miembros_superiores","uso_muscular","fuerza_carga"],
    factores:["F","E"],
    senales:["POSTURA","MIEMBROS_SUPERIORES","REPETICION"],
    notas:["Evaluación postural de una posición representativa; la selección y confirmación de la postura corresponde al profesional."]
  },
  {
    id:"REBA", nombre:"REBA", tipoResultado:"escala_riesgo",
    requiere:["postura_cuello","postura_tronco","postura_miembros_inferiores","postura_miembros_superiores","fuerza_carga","reba_acoplamiento","actividad"],
    factores:["F"],
    senales:["POSTURA","ALCANCE","MIEMBROS_SUPERIORES"],
    notas:["La tarea debe representarse mediante postura(s) seleccionadas por duración, frecuencia o desviación; el método no sustituye la caracterización de exposición."]
  },
  {
    id:"NIOSH", nombre:"Ecuación NIOSH revisada", tipoResultado:"RWL_LI",
    requiere:["H","V","D","A","F","peso_carga","duracion","acoplamiento","una_mano","sentado_arrodillado","carga_inestable"],
    factores:["A"],
    exclusiones:["una_mano","sentado_arrodillado","carga_inestable"],
    senales:["LEVANTAMIENTO_CONFIRMADO"],
    notas:["Aplicar únicamente cuando se cumplen las condiciones de aplicabilidad de la ecuación; RWL y LI no son comparables como escala con RULA/REBA."]
  }
]);

const NIOSH_KEYS=Object.freeze({
  "niosh.H":"H","niosh.V":"V","niosh.D":"D","niosh.A":"A","niosh.F":"F",
  "niosh.peso_carga":"peso_carga","niosh.duracion":"duracion","niosh.acoplamiento":"acoplamiento",
  "niosh.una_mano":"una_mano","niosh.sentado_arrodillado":"sentado_arrodillado","niosh.carga_inestable":"carga_inestable"
});

export function adaptarDatosNIOSHParaAplicabilidad(datos={}){
  const normalizados={};
  for(const [origen,destino] of Object.entries(NIOSH_KEYS)){
    if(Object.prototype.hasOwnProperty.call(datos,origen)) normalizados[destino]=datos[origen];
  }
  const bandera=valor=>valor===true||valor===1||valor==="1";
  return {
    datos:normalizados,
    condiciones:{
      una_mano:bandera(normalizados.una_mano),
      sentado_arrodillado:bandera(normalizados.sentado_arrodillado),
      carga_inestable:bandera(normalizados.carga_inestable)
    }
  };
}

function textoSeñales({observaciones=[],exposiciones=[],evidencias=[],factores=[],demandas=[]}={}) {
  return [
    ...observaciones.map(x=>x?.descripcion||""),
    ...exposiciones.map(x=>JSON.stringify(x||{})),
    ...evidencias.map(x=>x?.descripcion||""),
    ...demandas.map(x=>x?.descripcion||""),
    ...factores.map(x=>x?.descripcion||"")
  ].join(" ").toLowerCase();
}

function detectarSenales(ctx={}){
  const t=textoSeñales(ctx);
  const señales=new Set();
  if(/flexi[oó]n|postura|tronco|cuello|agach|suelo|piso|alcanz|nivel de piso|miembros superiores|brazo/.test(t)) señales.add("POSTURA");
  if(/brazo|mano|miembro superior|alcanz|tomando|manipul/.test(t)) señales.add("MIEMBROS_SUPERIORES");
  if(/alcanz|suelo|piso|nivel de piso/.test(t)) señales.add("ALCANCE");
  if(/repet|ciclo|veces|frecuencia|duraci[oó]n/.test(t)) señales.add("REPETICION");
  if(/levantamiento|levantar|descenso|carga desde/.test(t)) señales.add("LEVANTAMIENTO");
  const sustituto=/sustitut|reproducir la postura|mochila.*sustit|objeto real/.test(t);
  if(/levantamiento|levantar|descenso|carga desde/.test(t) && !sustituto) señales.add("LEVANTAMIENTO_CONFIRMADO");
  return {señales,sustituto};
}

export function evaluarAplicabilidad({
  factores=[],datos={},condiciones={},observaciones=[],exposiciones=[],evidencias=[],demandas=[]
}={}){
  const ctx={factores,datos,condiciones,observaciones,exposiciones,evidencias,demandas};
  const activos=new Set(factores.filter(f=>f.estado==="CONFIRMADO POR PROFESIONAL").map(f=>f.codigo));
  const {señales,sustituto}=detectarSenales(ctx);

  return CATALOGO_METODOS.map(m=>{
    const faltantes=m.requiere.filter(k=>datos[k]===undefined||datos[k]===null||datos[k]==="");
    const exclusiones=m.exclusiones?.filter(k=>condiciones[k]===true)||[];
    const porFactor=m.factores.length===0||m.factores.some(f=>activos.has(f));
    const porSeñal=m.senales?.some(s=>señales.has(s))||false;

    let estado="NO_PRIORIZADO", motivo="";
    if(exclusiones.length){
      estado="NO_APLICABLE"; motivo="Exclusión declarada: "+exclusiones.join(", ")+".";
    } else if(m.id==="NIOSH" && sustituto && !activos.has("A")){
      estado="NO_PRIORIZADO";
      motivo="La evidencia identifica un sustituto para reproducir la postura; no se toma la mochila como carga real.";
    } else if(!porFactor && !porSeñal){
      estado="NO_PRIORIZADO";
      motivo="No hay evidencia, demanda, exposición o factor confirmado que sostenga su pertinencia preliminar.";
    } else if(faltantes.length){
      estado="POTENCIAL_PENDIENTE";
      motivo="Hay señales compatibles con el método; faltan datos para calcular: "+faltantes.join(", ")+".";
    } else {
      estado="POTENCIALMENTE_APLICABLE";
      motivo="Hay evidencia/señales y datos mínimos registrados; requiere decisión y validación profesional.";
    }

    return {
      metodo:m.id,nombre:m.nombre,estado,motivo,datosFaltantes:faltantes,
      requisitos:m.requiere,factoresRelacionados:m.factores,
      señalesRelacionadas:m.senales||[],factorConfirmado:porFactor,
      notas:m.notas
    };
  });
}
