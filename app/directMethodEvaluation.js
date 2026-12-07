import { REQUISITOS_RULA_OBSERVACION, transformarEntradaObservacionalRULA } from './rulaDatos.js';
import { calcularREBA } from './modules/reba.js';
import { calcularRULA } from './modules/rula.js';
import { calcularNIOSH } from './modules/niosh.js';
import { PROTOCOLO_886 } from './modules/protocolo886.js';

/** Devuelve propuestas pendientes relacionadas; no produce confirmaciones. */
export function confirmarPropuestasDelMetodo(state,metodo){
  const method=String(metodo||'').replace('_LEVANTAMIENTO','');
  const aliases=method==='NIOSH'?['NIOSH','NIOSH_LEVANTAMIENTO']:[method];
  const relacionados=value=>Array.isArray(value)?aliases.some(alias=>value.includes(alias)):typeof value==='string'&&aliases.includes(value);
  const observaciones=[];
  const factores=[];
  for(const item of Array.isArray(state?.observaciones)?state.observaciones:[]){
    const linked=relacionados(item.metodo)||relacionados(item.metodosRelacionados)||relacionados(item.metodos)||relacionados(item.metodoRelacionado)||relacionados(item.metodoSugerido)||relacionados(item.metodosSugeridos);
    if(!linked||item.estadoValidacion!=='PENDIENTE'||['NO_DETERMINABLE','NO DETERMINABLE'].includes(item.clasificacion))continue;
    observaciones.push(item);
  }
  for(const item of Array.isArray(state?.factores)?state.factores:[]){
    const catalog=PROTOCOLO_886.find(entry=>entry.codigo===item.codigo);
    const linked=relacionados(item.metodosRelacionados)||relacionados(catalog?.metodosRelacionados);
    if(!linked||!['PROPUESTA IA','PENDIENTE','POTENCIAL_PENDIENTE'].includes(item.estado))continue;
    factores.push(item);
  }
  return {metodo:method,observaciones,factores};
}

/** Aplica la confirmación únicamente tras el clic explícito del profesional. */
export function confirmarPropuestasRelacionadas(state,metodo,propuestas=confirmarPropuestasDelMetodo(state,metodo)){
  let observaciones=0,factores=0;
  for(const item of propuestas.observaciones||[]){
    if(!state.observaciones?.includes(item)||item.estadoValidacion!=='PENDIENTE')continue;
    item.clasificacion='OBSERVADO';item.estadoValidacion='CONFIRMADO';item.confirmado=true;item.confirmadoPor='PROFESIONAL';item.fechaConfirmacion=new Date().toISOString();observaciones++;
  }
  for(const item of propuestas.factores||[]){
    if(!state.factores?.includes(item)||!['PROPUESTA IA','PENDIENTE','POTENCIAL_PENDIENTE'].includes(item.estado))continue;
    item.estado='CONFIRMADO POR PROFESIONAL';item.confirmado=true;item.confirmadoPor='PROFESIONAL';item.fechaConfirmacion=new Date().toISOString();factores++;
  }
  return {observaciones,factores,metodo};
}

/** Etiqueta comparable, legible para seguimiento e informes sin recalcular el método. */
export function etiquetaRiesgoEvaluacion(evaluacion={}){
  const method=evaluacion.metodo?.id||evaluacion.metodo;
  const result=evaluacion.resultado||{};
  if(method==='NIOSH_LEVANTAMIENTO')return categoriaRiesgoNIOSH(result.detalle?.CLI??result.detalle?.LI??result.valorPrincipal);
  if(method==='REBA'){
    if(result.nivelRiesgo)return String(result.nivelRiesgo);
    const score=Number(result.valorPrincipal??result.valor);
    if(!Number.isFinite(score))return 'Riesgo no categorizado';
    return score===1?'Negligible':score<=3?'Bajo':score<=7?'Medio':score<=10?'Alto':'Muy alto';
  }
  if(method==='RULA')return String(result.interpretacion?.title||result.nivelAccion||'Riesgo no categorizado');
  return String(result.nivelRiesgo||result.nivelAccion||'Riesgo no categorizado');
}

export function etiquetaPuntajeEvaluacion(evaluacion={}){
  const method=evaluacion.metodo?.id||evaluacion.metodo;
  const result=evaluacion.resultado||{};
  if(method==='NIOSH_LEVANTAMIENTO'&&result.detalle?.CLI!==undefined)return 'CLI '+formatearNIOSH(result.detalle.CLI)+' · '+(result.detalle.tareas?.length||0)+' subtareas';
  if(method==='NIOSH_LEVANTAMIENTO')return 'LPR '+formatearNIOSH(result.detalle?.RWL)+' kg · LI '+formatearNIOSH(result.detalle?.LI??result.valorPrincipal);
  if(method==='REBA')return String(result.valorPrincipal??result.valor??'—')+'/15';
  if(method==='RULA')return String(result.valorPrincipal??result.valor??'—')+'/7';
  return String(result.valorPrincipal??result.valor??'resultado no disponible');
}

export function compararEtiquetaRiesgo(base,posterior){
  const before=etiquetaRiesgoEvaluacion(base),after=etiquetaRiesgoEvaluacion(posterior);
  const scoreBefore=Number(base?.resultado?.detalle?.CLI??base?.resultado?.detalle?.LI??base?.resultado?.valorPrincipal??base?.resultado?.valor);
  const scoreAfter=Number(posterior?.resultado?.detalle?.CLI??posterior?.resultado?.detalle?.LI??posterior?.resultado?.valorPrincipal??posterior?.resultado?.valor);
  const niosh=(base?.metodo?.id||base?.metodo)==='NIOSH_LEVANTAMIENTO';
  const delta=Number.isFinite(scoreBefore)&&Number.isFinite(scoreAfter)?Number((scoreAfter-scoreBefore).toFixed(2)):null;
  const cambio=before!==after?' · riesgo '+before+' → '+after:'';
  const tipoNIOSH=base?.resultado?.detalle?.CLI!==undefined||posterior?.resultado?.detalle?.CLI!==undefined?'CLI/LI':'LI';
  const tendencia=delta===null?'Variación no disponible':niosh?(delta<0?'Mejora: el '+tipoNIOSH+' bajó '+Math.abs(delta).toFixed(2):delta>0?'Empeoró: el '+tipoNIOSH+' subió '+delta.toFixed(2):'Sin variación del '+tipoNIOSH+': 0.00')+cambio:(delta<0?'Reducción':delta>0?'Aumento':'Sin variación')+' de puntaje: '+(delta>0?'+':'')+delta.toFixed(2)+cambio;
  return {antes:before,despues:after,delta,tendencia};
}

/** Guarda una relación longitudinal sin modificar snapshots históricos ya persistidos. */
export function vincularEvaluacionExistente(state,{evaluacionBaseId,accionCorrectivaId,reevaluacionId,fecha=new Date().toISOString()}={}){
  if(!state||!evaluacionBaseId||!accionCorrectivaId||!reevaluacionId)throw new Error('Seleccioná evaluación base, acción y reevaluación.');
  const idFor=(item,index)=>item?.id||item?.evaluacionId||`historica:${state.id||'caso'}:${index+1}`;
  const baseIndex=(state.resultados||[]).findIndex((item,index)=>idFor(item,index)===evaluacionBaseId);
  const afterIndex=(state.resultados||[]).findIndex((item,index)=>idFor(item,index)===reevaluacionId);
  if(baseIndex<0||afterIndex<0)throw new Error('La evaluación base o la reevaluación ya no está disponible.');
  if(baseIndex===afterIndex)throw new Error('La evaluación Después debe ser distinta de la evaluación Antes.');
  const base=state.resultados[baseIndex],after=state.resultados[afterIndex],method=item=>item?.metodo?.id||item?.metodo;
  if(method(base)!==method(after))throw new Error('La evaluación Antes y Después deben pertenecer al mismo método.');
  const action=(state.accionesCorrectivas||[]).find(item=>item.id===accionCorrectivaId);
  if(!action)throw new Error('La acción seleccionada ya no está disponible.');
  if((action.evaluacionBaseId||action.evaluacionId)!==evaluacionBaseId)throw new Error('La acción debe estar vinculada a la evaluación Antes seleccionada.');
  if(action.metodoBaseId&&action.metodoBaseId!==method(base))throw new Error('La acción pertenece a otro método.');
  if(!Array.isArray(state.vinculosSeguimiento))state.vinculosSeguimiento=[];
  const link={reevaluacionId:reevaluacionId,evaluacionBaseId,accionCorrectivaId,fecha};
  const current=state.vinculosSeguimiento.findIndex(item=>item.reevaluacionId===reevaluacionId);
  if(current>=0)state.vinculosSeguimiento[current]=link;else state.vinculosSeguimiento.push(link);
  return link;
}

export function vinculoSeguimientoParaEvaluacion(state,reevaluacionId,evaluacion={}){
  const saved=(Array.isArray(state?.vinculosSeguimiento)?state.vinculosSeguimiento:[]).find(item=>item.reevaluacionId===reevaluacionId);
  if(saved)return saved;
  const baseId=evaluacion.metadata?.evaluacionBaseId||evaluacion.metadata?.reevaluacionDeId;
  return baseId?{reevaluacionId,evaluacionBaseId:baseId,accionCorrectivaId:evaluacion.metadata?.accionCorrectivaId||null}:null;
}

export function crearEntradaNIOSHDirecta(values={}){
  const required=['load','H','vertical','A','frequency','coupling'];
  const missing=required.filter(key=>values[key]===undefined||values[key]===null||String(values[key]).trim()==='');
  if(missing.length)throw new Error('Faltan datos NIOSH obligatorios: '+missing.join(', ')+'.');
  const [V,D]=String(values.vertical).split(',').map(Number);
  const [F,duration]=String(values.frequency).split('|');
  const numeric=[values.load,values.H,V,D,values.A,F].map(Number);
  if(numeric.some(value=>!Number.isFinite(value)))throw new Error('Los datos numéricos NIOSH deben ser válidos.');
  return {
    H:Number(values.H),V,D,A:Number(values.A),F:Number(F),
    load:Number(values.load),duration,coupling:values.coupling,
    unaMano:false,sentadoArrodillado:false,cargaInestable:false,
  };
}

export function normalizarSnapshotEvaluacionDirecta(snapshot={}){
  const metadata=snapshot?.metadata&&typeof snapshot.metadata==='object'?snapshot.metadata:{};
  const evidenciasIds=Array.isArray(snapshot.evidenciasIds)?snapshot.evidenciasIds:Array.isArray(snapshot.evidenciaIds)?snapshot.evidenciaIds:Array.isArray(metadata.evidenciaIds)?metadata.evidenciaIds:[];
  const ajustes=Array.isArray(snapshot.ajustes)?snapshot.ajustes:Array.isArray(snapshot.resultado?.ajustes)?snapshot.resultado.ajustes:[];
  const supuestos=Array.isArray(snapshot.supuestos)?snapshot.supuestos:Array.isArray(metadata.supuestosMetodo)?metadata.supuestosMetodo:[];
  const angulos=Array.isArray(snapshot.angulos)?snapshot.angulos:Array.isArray(metadata.angulos2D)?metadata.angulos2D:[];
  const evidenciasSnapshot=Array.isArray(snapshot.evidenciasSnapshot)?snapshot.evidenciasSnapshot:Array.isArray(metadata.evidenciasSnapshot)?metadata.evidenciasSnapshot:[];
  const posturasSnapshot=Array.isArray(snapshot.posturasSnapshot)?snapshot.posturasSnapshot:Array.isArray(metadata.posturasSnapshot)?metadata.posturasSnapshot:[];
  const posturaIds=Array.isArray(snapshot.posturaIds)?snapshot.posturaIds:Array.isArray(metadata.posturaIds)?metadata.posturaIds:[];
  const datosConfirmados=Array.isArray(snapshot.datosConfirmados)?snapshot.datosConfirmados:Array.isArray(metadata.datosConfirmados)?metadata.datosConfirmados:[];
  const datosCapturados=Array.isArray(snapshot.datosCapturados)?snapshot.datosCapturados:Array.isArray(metadata.datosCapturados)?metadata.datosCapturados:[];
  return {...snapshot,evidenciasIds,evidenciaIds:evidenciasIds,evidenciasSnapshot,posturasSnapshot,posturaIds,datosConfirmados,datosCapturados,ajustes,supuestos,angulos,
    metadata:{...metadata,evidenciasIds,evidenciaIds:evidenciasIds,evidenciasSnapshot,posturasSnapshot,posturaIds,datosConfirmados,datosCapturados,ajustes,supuestos,angulos}};
}

export function categoriaRiesgoNIOSH(li){
  if(li===null||li===undefined||li===''||!Number.isFinite(Number(li)))return 'No disponible';
  const valor=Number(li);
  if(valor<=1)return 'Riesgo bajo/aceptable';
  if(valor<=3)return 'Riesgo moderado — requiere rediseño';
  return 'Riesgo alto';
}

export function formatearNIOSH(valor){
  return valor===null||valor===undefined||valor===''||!Number.isFinite(Number(valor))?'No disponible':Number(valor).toFixed(2);
}

export function multiplicadoresNIOSH(detalle={}){
  return ['HM','VM','DM','AM','FM','CM'].map(codigo=>({codigo,valor:Number(detalle?.[codigo])}));
}

export function diagnosticoCuelloBotellaNIOSH(detalle={}){
  const multiplicadores=multiplicadoresNIOSH(detalle).filter(item=>Number.isFinite(item.valor));
  if(!multiplicadores.length)return null;
  const critico=multiplicadores.reduce((min,item)=>item.valor<min.valor?item:min);
  const sugerencias={HM:'Acercar la carga al cuerpo / reducir H.',VM:'Ajustar la altura inicial hacia la zona de cintura.',DM:'Reducir el recorrido vertical D.',AM:'Evitar el giro del tronco durante el levantamiento.',FM:'Reducir frecuencia o incorporar pausas/rotación.',CM:'Mejorar el agarre o el acoplamiento con la carga.'};
  const contexto={HM:`distancia horizontal H=${formatearNIOSH(detalle.H)} cm`,VM:`altura V=${formatearNIOSH(detalle.V)} cm`,DM:`recorrido D=${formatearNIOSH(detalle.D)} cm`,AM:`asimetría A=${formatearNIOSH(detalle.A)}°`,FM:`frecuencia F=${formatearNIOSH(detalle.F)} lev/min`,CM:`acoplamiento ${String(detalle.coupling||'no informado')}`};
  return {...critico,contexto:contexto[critico.codigo],sugerencia:sugerencias[critico.codigo]};
}

/** Calcula CLI por la secuencia NIOSH de tareas: STLI descendente y FM acumulado. */
export function calcularNIOSHCompuesto(tareas,calcular=calcularNIOSH){
  if(!Array.isArray(tareas)||tareas.length<2)throw new Error('El cálculo compuesto CLI requiere al menos dos subtareas.');
  const calculadas=tareas.map((entrada,index)=>{
    const resultado=calcular(entrada),d=resultado.detalle||{};
    if(!resultado.aplicable||!(d.FM>0))throw new Error(`La subtarea ${index+1} no tiene un FM aplicable para calcular CLI.`);
    const FIRWL=Number(d.LC)*Number(d.HM)*Number(d.VM)*Number(d.DM)*Number(d.AM)*Number(d.CM);
    const STRWL=FIRWL*Number(d.FM),FILI=Number(entrada.load)/FIRWL,STLI=Number(entrada.load)/STRWL;
    if(!(FIRWL>0&&STRWL>0&&Number.isFinite(STLI)))throw new Error(`La subtarea ${index+1} produce un índice no válido para CLI.`);
    return {entrada:{...entrada},resultado,FIRWL,FILI,STRWL,STLI,indiceOriginal:index+1};
  }).sort((a,b)=>b.STLI-a.STLI||(Number(b.entrada.F)-Number(a.entrada.F))||a.indiceOriginal-b.indiceOriginal);
  let frecuenciaAcumulada=0,CLI=calculadas[0].STLI;
  calculadas.forEach((tarea,index)=>{
    const frecuenciaPrevia=frecuenciaAcumulada;
    frecuenciaAcumulada+=Number(tarea.entrada.F);
    const acumulada=calcular({...tarea.entrada,F:frecuenciaAcumulada});
    const fmAcumulado=Number(acumulada.detalle?.FM);
    if(!(fmAcumulado>0))throw new Error(`El FM acumulado de la subtarea ${index+1} es cero o no aplicable; no se puede estimar CLI.`);
    tarea.FM_acumulado=fmAcumulado;tarea.frecuenciaAcumulada=frecuenciaAcumulada;
    if(index>0){
      const previo=calcular({...tarea.entrada,F:frecuenciaPrevia});
      const fmPrevio=Number(previo.detalle?.FM);
      if(!(fmPrevio>0))throw new Error(`El FM previo acumulado de la subtarea ${index+1} es cero; no se puede estimar CLI.`);
      CLI+=tarea.FILI*(1/fmAcumulado-1/fmPrevio);
    }
  });
  const leader=calculadas[0];
  return {metodo:{id:'NIOSH_LEVANTAMIENTO',nombre:'Ecuación NIOSH revisada — levantamiento'},tipoResultado:'CLI',valorPrincipal:CLI,aplicable:true,motivoAplicabilidad:'Subtareas dentro de los rangos de aplicabilidad ingresados.',detalle:{CLI,tareas:calculadas,tareaCritica:leader.indiceOriginal,multiplicadores:leader.resultado.detalle}};
}

const angleFor=(angles,key)=>{
  const value=angles?.[key]?.valor;
  if(value===undefined||value===null||value===''||!Number.isFinite(Number(value))) {
    throw new Error('Falta un ángulo 2D para '+key+'. Revisá que la pose y ese segmento estén visibles en la evidencia.');
  }
  return Number(value);
};
const poseKey=(side,segment)=>`rula.${segment}.${side}.angulo`;
const toRulaForce=(value,activity)=>({
  LT2:'<2KG_INTERMITENTE',
  '2_10':activity==='OCASIONAL'?'2_10KG_INTERMITENTE':'2_10KG_ESTATICA_REPETITIVA',
  GT10:activity==='OCASIONAL'?'>10KG_INTERMITENTE':'>10KG_ESTATICA_REPETITIVA',
})[value];
const toRebaForce=value=>({LT2:1,'2_10':6,GT10:11})[value];
const toRulaLegs=value=>({BILATERAL_SIMETRICO:'DE_PIE_SIMETRICO',UNILATERAL_O_INESTABLE:'SIN_APOYO_O_ASIMETRICO',SENTADO:'SENTADO_APOYADO'})[value];
const toRebaLegs=value=>value==='CAMINANDO'?'CAMINANDO':value;

function validateContext(context){
  for(const key of ['side','armSense','legs','activity','force','coupling'])if(!context?.[key])throw new Error('Completá las condiciones contextuales antes de calcular.');
  if(!['AMBOS','izq','der'].includes(String(context?.side||'')))throw new Error('Elegí el lado que vas a evaluar.');
}

function selectedSides(context){return context.side==='AMBOS'?['izq','der']:[context.side];}

export function crearEntradaRULADirecta(angles,context){
  validateContext(context);
  const sides=selectedSides(context),values={};
  for(const side of sides){
    for(const segment of ['ua','antebrazo','muneca'])values[poseKey(side,segment)]=angleFor(angles,poseKey(side,segment));
  }
  if(sides.length===1){
    const source=sides[0],target=source==='izq'?'der':'izq';
    for(const segment of ['ua','antebrazo','muneca'])values[poseKey(target,segment)]=values[poseKey(source,segment)];
  }
  values['rula.cuello.angulo']=angleFor(angles,'rula.cuello.angulo');
  values['rula.tronco.angulo']=angleFor(angles,'rula.tronco.angulo');
  const activity=context.activity;
  for(const side of ['izq','der']){
    Object.assign(values,{
      [`rula.ua.${side}.sentido`]:context.armSense,
      [`rula.ua.${side}.hombroElevado`]:false,
      [`rula.ua.${side}.abduccion`]:false,
      [`rula.ua.${side}.apoyo`]:false,
      [`rula.antebrazo.${side}.posicion`]:'NEUTRA',
      [`rula.muneca.${side}.desviacion`]:'NINGUNA',
      [`rula.giroMuneca.${side}`]:'MEDIA',
      [`rula.actividad.estatica`]:activity==='ESTATICA',
      [`rula.actividad.repetitiva`]:activity==='REPETITIVA',
      [`rula.fuerza`]:toRulaForce(context.force,activity),
    });
  }
  Object.assign(values,{
    'rula.cuello.sentido':context.neckSense||'FLEXION','rula.cuello.rotacion':false,'rula.cuello.lateral':false,
    'rula.tronco.sentido':context.trunkSense||'FLEXION','rula.tronco.rotacion':false,'rula.tronco.lateral':false,
    'rula.piernas':toRulaLegs(context.legs),
  });
  const observaciones=Object.fromEntries(REQUISITOS_RULA_OBSERVACION.map(req=>[req.key,{valor:values[req.key]}]));
  const transformed=transformarEntradaObservacionalRULA(observaciones);
  const advertencias=context.force==='LT2'&&activity!=='OCASIONAL'?['RULA no define <2 kg para actividad estática o repetitiva; se conserva la categoría <2KG_INTERMITENTE.']:[];
  return {entrada:transformed.entradaRULA,observaciones:values,entradaMotor:transformed.entradaRULA,ladosEvaluados:sides,ladoDuplicado:sides.length===1?(sides[0]==='izq'?'der':'izq'):null,advertencias};
}

export function calcularREBADirecto(angles,context){
  validateContext(context);
  const exactLoad=String(context.loadKg??'').trim()===''?null:Number(context.loadKg);
  if(exactLoad!==null&&(!Number.isFinite(exactLoad)||exactLoad<=0))throw new Error('El peso exacto REBA debe ser un valor mayor que cero.');
  const assumeBand=context.force==='2_10'&&exactLoad===null;
  const advertenciaCarga=assumeBand?'Sin kg exactos, REBA representa 2–10 kg con 6 kg; si la carga real es menor a 5 kg, el puntaje de carga puede quedar sobreestimado.':null;
  const sides=selectedSides(context), candidates=sides.map(side=>{
    const arm=angleFor(angles,poseKey(side,'ua'));
    const entrada={
      neckAngulo:angleFor(angles,'rula.cuello.angulo'),neckSentido:context.neckSense||'FLEXION',neckRotacion:false,neckLateral:false,
      trunkAngulo:angleFor(angles,'rula.tronco.angulo'),trunkSentido:context.trunkSense||'FLEXION',trunkRotacion:false,trunkLateral:false,
      legsApoyo:toRebaLegs(context.legs),legsFlexion:'NINGUNA',
      upperArmAngulo:arm,upperArmSentido:context.armSense,upperArmHombroElevado:false,upperArmAbduccion:false,upperArmApoyo:false,
      lowerArmAngulo:angleFor(angles,poseKey(side,'antebrazo')),wristAngulo:angleFor(angles,poseKey(side,'muneca')),wristDesviacion:'NINGUNA',
      cargaKg:exactLoad??toRebaForce(context.force),cargaBrusca:false,acoplamiento:context.coupling,
      actividad:{estatica:context.activity==='ESTATICA',repetitiva:context.activity==='REPETITIVA',cambiosRapidos:false},
    };
    return {lado:side,entrada,resultado:calcularREBA(entrada)};
  });
  candidates.sort((a,b)=>b.resultado.valorPrincipal-a.resultado.valorPrincipal);
  const winner=candidates[0];
  if(advertenciaCarga)winner.resultado={...winner.resultado,advertencias:[...(winner.resultado.advertencias||[]),advertenciaCarga]};
  return {...winner,ladosEvaluados:sides,candidatos:candidates,cargaKgAsumida:assumeBand,advertencias:advertenciaCarga?[advertenciaCarga]:[]};
}

export function datosObservacionalesDirectos(metodo,angles,context,evidenciaId,resultado,{revisadaPorProfesional=false,fechaConfirmacion=null,sentidosPorDefecto={}}={}){
  const origenContexto='OBSERVACION_CONFIRMADA';
  const origenAngulo='ESTIMACION_2D_USADA_EN_EVALUACION';
  const out=[];
  const push=(variable,nombre,valor,unidad,origen=origenContexto,medicion=null)=>{
    const neutro=origen==='SUPUESTO_NEUTRO';
    const confirmado=!neutro&&(origen!==origenAngulo||revisadaPorProfesional===true);
    out.push({metodo,variable,nombre,valor,unidad,origen,confirmado,supuesto:neutro,evidencias:[evidenciaId],medicion,
      ...(confirmado?{confirmadoPor:'PROFESIONAL',fechaConfirmacion:fechaConfirmacion||new Date().toISOString()}:{})});
  };
  const sides=metodo==='REBA'?(context.side==='AMBOS'?['izq','der']:[resultado.lado]):selectedSides(context);
  const angleKeys=metodo==='RULA'?['rula.cuello.angulo','rula.tronco.angulo',...sides.flatMap(side=>[poseKey(side,'ua'),poseKey(side,'antebrazo'),poseKey(side,'muneca')])]:['rula.cuello.angulo','rula.tronco.angulo',...sides.flatMap(side=>[poseKey(side,'ua'),poseKey(side,'antebrazo'),poseKey(side,'muneca')])];
  for(const sourceKey of angleKeys){
    const item=angles[sourceKey];
    if(!item)continue;
    const med={modo:'POSE_LANDMARKER_2D',metodoEstimacion:item.metodo,versionMetodo:item.versionMetodo,angulo:Number(item.valor),unidad:item.unidad,evidenciaId,landmarks:item.landmarks,visibilidadMinima:item.visibilidadMinima,interpretacion:item.interpretacion,confirmadaEnCalculo:true};
    const variable=metodo==='REBA'?sourceKey.replace(/^rula\.cuello\./,'reba.cuello.').replace(/^rula\.tronco\./,'reba.tronco.').replace(/^rula\.ua\./,'reba.brazoSuperior.').replace(/^rula\.antebrazo\./,'reba.antebrazo.').replace(/^rula\.muneca\./,'reba.muneca.'):sourceKey;
    push(variable,variable,Number(item.valor),'°',origenAngulo,{...med,confirmadaEnCalculo:revisadaPorProfesional===true});
  }
  for(const [key,value] of Object.entries(context)){
    const sentidoDefault=key==='neckSense'&&sentidosPorDefecto.cuello===true||key==='trunkSense'&&sentidosPorDefecto.tronco===true;
    push('contexto.'+key,key,value,'categoría',sentidoDefault?'SUPUESTO_NEUTRO':origenContexto);
  }
  return out;
}

/** Caso sintético institucional reproducible con resultados reales de los motores. */
export function crearCasoDemoInstitucional({fecha=new Date().toISOString(),idFactory=()=>globalThis.crypto?.randomUUID?.()||`demo-${Date.now()}-${Math.random().toString(16).slice(2)}`}={}){
  const prefix=idFactory();
  const context={side:'AMBOS',armSense:'FLEXION',legs:'BILATERAL_SIMETRICO',activity:'OCASIONAL',force:'2_10',coupling:'REGULAR'};
  const angles={
    'rula.cuello.angulo':{valor:18},'rula.tronco.angulo':{valor:28},
    'rula.ua.izq.angulo':{valor:42},'rula.ua.der.angulo':{valor:48},
    'rula.antebrazo.izq.angulo':{valor:78},'rula.antebrazo.der.angulo':{valor:82},
    'rula.muneca.izq.angulo':{valor:12},'rula.muneca.der.angulo':{valor:16},
  };
  const directRula=crearEntradaRULADirecta(angles,context),rula=calcularRULA(directRula.entradaMotor);
  const reba=calcularREBADirecto(angles,context);
  const beforeTasks=[
    {H:40,V:50,D:40,A:30,F:1,load:10,duration:'Moderada (1-2h)',coupling:'Regular',unaMano:false,sentadoArrodillado:false,cargaInestable:false,nombre:'Nivel bajo de carro'},
    {H:45,V:145,D:55,A:45,F:.5,load:10,duration:'Moderada (1-2h)',coupling:'Regular',unaMano:false,sentadoArrodillado:false,cargaInestable:false,nombre:'Apilado en 2.º nivel alto'},
  ];
  const cli=calcularNIOSHCompuesto(beforeTasks);
  const afterTask={H:30,V:75,D:40,A:0,F:.2,load:10,duration:'Moderada (1-2h)',coupling:'Bueno',unaMano:false,sentadoArrodillado:false,cargaInestable:false,nombre:'Levantamiento a un solo nivel'};
  const after=calcularNIOSH(afterTask);
  const actionId=`${prefix}-action-cli`,beforeId=`${prefix}-eval-cli-before`,afterId=`${prefix}-eval-li-after`;
  const evidenceId=`${prefix}-evidence-synthetic`,postureId=`${prefix}-posture-synthetic`;
  const svg='<svg xmlns="http://www.w3.org/2000/svg" width="640" height="420" viewBox="0 0 640 420"><rect width="640" height="420" fill="#f1f5f9"/><text x="24" y="36" font-family="sans-serif" font-size="18" fill="#334155">ILUSTRACIÓN SINTÉTICA · NO ES UNA FOTOGRAFÍA</text><circle cx="285" cy="105" r="30" fill="#94a3b8"/><path d="M285 140 L285 250 M285 165 L210 220 L170 285 M285 165 L360 215 L410 270 M285 250 L230 345 M285 250 L345 345" fill="none" stroke="#475569" stroke-width="18" stroke-linecap="round"/><rect x="390" y="255" width="150" height="100" rx="8" fill="#cbd5e1" stroke="#64748b" stroke-width="4"/><text x="415" y="310" font-family="sans-serif" font-size="20" fill="#334155">CAJA DEMO</text></svg>';
  const dataUrl='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg);
  const original=new Blob([svg],{type:'image/svg+xml'});
  const evidence={id:evidenceId,descripcion:'Ilustración sintética de postura y caja; material generado para demostración, no representa a una persona real.',tipo:'IMAGEN',fecha,archivoNombre:'ilustracion-sintetica-demo.svg',mime:'image/svg+xml',mimeType:'image/svg+xml',archivoSize:original.size,archivoOriginal:original,dataUrl};
  const posture={id:postureId,evidenciaId:evidenceId,status:'CONFIRMED',estado:'CONFIRMADA',confirmado:true,confirmadoPor:'PROFESIONAL',fechaConfirmacion:fecha,versionMetodo:'1.1',metodo:'ESTIMACION_POSTURAL_2D',origen:'ESCENARIO_SINTETICO_DEMO',nota:'Postura sintética de demostración, confirmada para el escenario ficticio.'};
  const confirmedData=[{id:`${prefix}-dato-peso`,metodo:'NIOSH',variable:'niosh.peso_carga',nombre:'Peso de caja del escenario sintético',valor:10,unidad:'kg',origen:'OBSERVACION_CONFIRMADA',confirmado:true,confirmadoPor:'PROFESIONAL',fechaConfirmacion:fecha,fecha,evidencias:[evidenceId],posturaId:postureId,supuesto:false},{id:`${prefix}-dato-frecuencia`,metodo:'NIOSH',variable:'niosh.frecuencia',nombre:'Frecuencia de demostración',valor:0.2,unidad:'levantamientos/min',origen:'OBSERVACION_CONFIRMADA',confirmado:true,confirmadoPor:'PROFESIONAL',fechaConfirmacion:fecha,fecha,evidencias:[evidenceId],posturaId:postureId,supuesto:false}];
  const evidenceSnapshot=[{id:evidenceId,descripcion:evidence.descripcion,archivoNombre:evidence.archivoNombre,mime:evidence.mime,archivoSize:evidence.archivoSize,fecha}];
  const postureSnapshot=[JSON.parse(JSON.stringify(posture))];
  const snapshot=(id,method,entrada,resultado,metadata={})=>({id,reglasVersion:method?.version||method?.metodo?.version||'legacy',metodo:method.metodo||method,fecha,entrada,resultado,evidenciasIds:[evidenceId],evidenciaIds:[evidenceId],evidenciasSnapshot:evidenceSnapshot,posturasSnapshot:postureSnapshot,posturaIds:[postureId],datosConfirmados:confirmedData,datosCapturados:[],ajustes:[],supuestos:[],angulos:[],metadata:{evidenciasIds:[evidenceId],evidenciaId:evidenceId,evidenciaIds:[evidenceId],posturasIds:[postureId],posturaId:postureId,posturaIds:[postureId],posturasSnapshot:postureSnapshot,evidenciasSnapshot:evidenceSnapshot,datosConfirmados:confirmedData,ajustes:[],supuestos:[],angulos:[],...metadata}});
  const resultados=[
    snapshot(`${prefix}-eval-rula`,rula.metodo,directRula.entrada,rula,{condicionesDirectas:context}),
    snapshot(`${prefix}-eval-reba`,reba.resultado.metodo,reba.entrada,reba.resultado,{condicionesDirectas:context,ladoPuntuado:reba.lado}),
    snapshot(beforeId,cli.metodo,{tareas:beforeTasks},cli,{condicionesDirectasNIOSH:beforeTasks[0],subtareasNIOSH:beforeTasks}),
    snapshot(afterId,after.metodo,afterTask,after,{condicionesDirectasNIOSH:afterTask,evaluacionBaseId:beforeId,reevaluacionDeId:beforeId,accionCorrectivaId:actionId}),
  ];
  const catalogA=PROTOCOLO_886.find(item=>item.codigo==='A')||{},catalogF=PROTOCOLO_886.find(item=>item.codigo==='F')||{};
  const action={id:actionId,descripcion:'Eliminar el apilado en 2.º nivel del carro de picking, acercar la carga a H=30 cm y reorganizar la toma para reducir alcance y giro de tronco.',estado:'IMPLEMENTADA',fechaRegistro:fecha.slice(0,10),fechaImplementacion:fecha.slice(0,10),responsable:'Seguridad e Higiene — Supervisión de Depósito',fechaCompromiso:fecha.slice(0,10),evaluacionBaseId:beforeId,metodoBaseId:'NIOSH_LEVANTAMIENTO',evidencias:[evidenceId],historial:[]};
  return {
    id:prefix,esDemo:true,schemaVersion:'1.0',creadoEn:fecha,actualizadoEn:fecha,caso:'Logística Andina S.A. — Estiba manual de cajas de insumos en carro de picking',tarea:'Estiba y traslado manual de cajas de insumos en carro de picking',contexto:'Escenario industrial/logístico sintético para demostración y auditoría de campo. Verificar en sitio pesos, frecuencias, alturas, rutas, condiciones del carro y datos de identificación antes de usar como registro profesional.',empresa:'Logística Andina S.A.',cuit:'30-00000000-0 · DEMO',sector:'Depósito y Expedición',trabajador:'Operario/a de picking (identidad ficticia)',profesional:'Profesional Demo — Higiene y Seguridad',matricula:'Matrícula DEMO — no válida',
    evidencias:[evidence],manifestaciones:[],dudas:[],seguridad:[],datos:confirmedData,posturasConfirmadas:[posture],estimacionesPosturales:[],intentosNIOSH:[],analisisIniciado:true,aiAnalysis:null,perfil:{},organizacion:{},exposiciones:[],taskMatrix:[],medidas:[],seguimiento:[],corridasIA:[],accionesOcultas:[],comparacionesOcultas:[],
    observaciones:[{id:`${prefix}-obs-reach`,descripcion:'Hallazgo simulado: alcance horizontal de 40–45 cm al tomar cajas y giro de tronco; verificar peso y frecuencia reales en el puesto.',texto:'Hallazgo simulado: alcance horizontal de 40–45 cm al tomar cajas y giro de tronco; verificar peso y frecuencia reales en el puesto.',clasificacion:'OBSERVADO',estadoValidacion:'CONFIRMADO',confirmado:true,confirmadoPor:'PROFESIONAL',fecha,metodosRelacionados:['NIOSH','RULA','REBA']},{id:`${prefix}-obs-stack`,descripcion:'La estiba demostrativa incluye un nivel bajo y un segundo nivel alto del carro de picking; verificar alturas y recorrido vertical en campo.',texto:'La estiba demostrativa incluye un nivel bajo y un segundo nivel alto del carro de picking; verificar alturas y recorrido vertical en campo.',clasificacion:'OBSERVADO',estadoValidacion:'CONFIRMADO',confirmado:true,confirmadoPor:'PROFESIONAL',fecha,metodosRelacionados:['NIOSH','RULA','REBA']}],
    factores:[{...catalogA,id:`${prefix}-factor-A`,estado:'CONFIRMADO POR PROFESIONAL',confirmado:true,confirmadoPor:'PROFESIONAL',fecha},{...catalogF,id:`${prefix}-factor-F`,estado:'CONFIRMADO POR PROFESIONAL',confirmado:true,confirmadoPor:'PROFESIONAL',fecha}],resultados,accionesCorrectivas:[action],vinculosSeguimiento:[{reevaluacionId:afterId,evaluacionBaseId:beforeId,accionCorrectivaId:actionId,fecha}],
  };
}
