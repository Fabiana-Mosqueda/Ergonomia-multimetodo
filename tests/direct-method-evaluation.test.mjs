import test from 'node:test';
import assert from 'node:assert/strict';
import { crearEntradaRULADirecta, calcularREBADirecto, crearEntradaNIOSHDirecta, datosObservacionalesDirectos, normalizarSnapshotEvaluacionDirecta, categoriaRiesgoNIOSH, formatearNIOSH, confirmarPropuestasDelMetodo, confirmarPropuestasRelacionadas, etiquetaPuntajeEvaluacion, etiquetaRiesgoEvaluacion, compararEtiquetaRiesgo,vincularEvaluacionExistente,vinculoSeguimientoParaEvaluacion } from '../app/directMethodEvaluation.js';
import { calcularRULA } from '../app/modules/rula.js';
import { calcularNIOSH } from '../app/modules/niosh.js';

function angulos({izq=45,der=45}={}){
  const valores={'rula.cuello.angulo':12,'rula.tronco.angulo':18};
  for(const [side,arm] of [['izq',izq],['der',der]]){
    valores[`rula.ua.${side}.angulo`]=arm;
    valores[`rula.antebrazo.${side}.angulo`]=80;
    valores[`rula.muneca.${side}.angulo`]=10;
  }
  return Object.fromEntries(Object.entries(valores).map(([key,valor])=>[key,{key,valor,unidad:'°',metodo:'MEDIAPIPE_POSE_2D',versionMetodo:'1.0',landmarks:[11,13,23],visibilidadMinima:.8}]));
}
const contexto={side:'AMBOS',armSense:'FLEXION',legs:'BILATERAL_SIMETRICO',activity:'REPETITIVA',force:'LT2',coupling:'BUENO'};

test('la entrada rápida NIOSH mapea perfiles editables al motor oficial',()=>{
  assert.throws(()=>crearEntradaNIOSHDirecta({}),/Faltan datos NIOSH obligatorios: load, H, vertical, A, frequency, coupling/);
  const typical=crearEntradaNIOSHDirecta({load:8,H:25,vertical:'75,40',A:0,frequency:'0.2|Corta (≤1h)',coupling:'Bueno'});
  assert.deepEqual(typical,{H:25,V:75,D:40,A:0,F:.2,load:8,duration:'Corta (≤1h)',coupling:'Bueno',unaMano:false,sentadoArrodillado:false,cargaInestable:false});
  assert.throws(()=>crearEntradaNIOSHDirecta({load:8,H:25,vertical:'75,40',A:0,frequency:'',coupling:'Bueno'}),/frequency/);
  const task=crearEntradaNIOSHDirecta({load:10,H:40,vertical:'90,55',A:45,frequency:'4|Larga 2-8h',coupling:'Regular'});
  assert.deepEqual([task.load,task.H,task.V,task.D,task.A,task.F,task.duration,task.coupling],[10,40,90,55,45,4,'Larga 2-8h','Regular']);
  assert.equal(calcularNIOSH(task).metodo.id,'NIOSH_LEVANTAMIENTO');
});

test('devuelve propuestas relacionadas sin confirmarlas hasta una acción explícita',()=>{
  const state={observaciones:[
    {id:'o1',metodosRelacionados:['RULA'],clasificacion:'ESTIMADO',estadoValidacion:'PENDIENTE'},
    {id:'o2',metodosRelacionados:['NIOSH'],clasificacion:'OBSERVADO',estadoValidacion:'PENDIENTE'},
    {id:'o3',metodosRelacionados:['RULA'],clasificacion:'NO_DETERMINABLE',estadoValidacion:'PENDIENTE'},
  ],factores:[{codigo:'F',estado:'PROPUESTA IA'},{codigo:'A',estado:'PROPUESTA IA'}]};
  const result=confirmarPropuestasDelMetodo(state,'RULA');
  assert.equal(result.observaciones.length,1);
  assert.equal(result.factores.length,1);
  assert.equal(result.metodo,'RULA');
  assert.equal(state.observaciones[0].estadoValidacion,'PENDIENTE');
  assert.equal(state.factores[0].estado,'PROPUESTA IA');
  const confirmed=confirmarPropuestasRelacionadas(state,'RULA',result);
  assert.deepEqual({observaciones:confirmed.observaciones,factores:confirmed.factores},{observaciones:1,factores:1});
  assert.equal(state.observaciones[0].clasificacion,'OBSERVADO');
  assert.equal(state.observaciones[0].estadoValidacion,'CONFIRMADO');
  assert.equal(state.observaciones[1].estadoValidacion,'PENDIENTE');
  assert.equal(state.observaciones[2].estadoValidacion,'PENDIENTE');
  assert.equal(state.factores[0].estado,'CONFIRMADO POR PROFESIONAL');
  assert.equal(state.factores[1].estado,'PROPUESTA IA');
});

test('etiqueta puntaje y cambio de riesgo legibles para RULA, REBA y NIOSH',()=>{
  const before={metodo:{id:'NIOSH_LEVANTAMIENTO'},resultado:{valorPrincipal:.8,detalle:{LI:1.2,RWL:10}}};
  const after={metodo:{id:'NIOSH_LEVANTAMIENTO'},resultado:{valorPrincipal:.4,detalle:{LI:.4,RWL:20}}};
  assert.equal(etiquetaPuntajeEvaluacion(before),'LPR 10.00 kg · LI 1.20');
  assert.equal(etiquetaRiesgoEvaluacion(before),'Riesgo moderado — requiere rediseño');
  assert.match(compararEtiquetaRiesgo(before,after).tendencia,/Mejora: el LI bajó 0.80 · riesgo Riesgo moderado — requiere rediseño → Riesgo bajo\/aceptable/);
  assert.match(compararEtiquetaRiesgo(after,before).tendencia,/Empeoró: el LI subió 0.80/);
  assert.equal(etiquetaPuntajeEvaluacion({metodo:{id:'REBA'},resultado:{valorPrincipal:4}}),'4/15');
  assert.equal(etiquetaPuntajeEvaluacion({metodo:{id:'RULA'},resultado:{valorPrincipal:3}}),'3/7');
});

test('vincula snapshots existentes sin mutarlos y rechaza mezclas de método o acciones de otra base',()=>{
  const state={id:'case-cycle',resultados:[
    {id:'before',metodo:{id:'RULA'},resultado:{valorPrincipal:5}},
    {id:'after',metodo:{id:'RULA'},resultado:{valorPrincipal:4}},
    {id:'wrong-method',metodo:{id:'REBA'},resultado:{valorPrincipal:3}},
  ],accionesCorrectivas:[{id:'action',evaluacionBaseId:'before',metodoBaseId:'RULA'}],vinculosSeguimiento:[]};
  const before=structuredClone(state.resultados);
  const link=vincularEvaluacionExistente(state,{evaluacionBaseId:'before',accionCorrectivaId:'action',reevaluacionId:'after'});
  assert.equal(link.evaluacionBaseId,'before');assert.equal(link.accionCorrectivaId,'action');
  assert.equal(vinculoSeguimientoParaEvaluacion(state,'after',state.resultados[1]).evaluacionBaseId,'before');
  assert.deepEqual(state.resultados,before,'no se reescriben snapshots ya guardados');
  assert.throws(()=>vincularEvaluacionExistente(state,{evaluacionBaseId:'before',accionCorrectivaId:'action',reevaluacionId:'wrong-method'}),/mismo método/);
});

test('normaliza todos los arreglos del snapshot directo y clasifica el LI con dos decimales',()=>{
  const snapshot=normalizarSnapshotEvaluacionDirecta({metodo:{id:'NIOSH_LEVANTAMIENTO'},metadata:{evidenciaIds:['ev-1']},resultado:{detalle:{RWL:19.84,LI:.4}}});
  for(const key of ['evidenciasIds','evidenciaIds','evidenciasSnapshot','posturasSnapshot','posturaIds','datosConfirmados','datosCapturados','ajustes','supuestos','angulos'])assert.ok(Array.isArray(snapshot[key]));
  assert.deepEqual(snapshot.evidenciasIds,['ev-1']);
  assert.ok(Array.isArray(snapshot.metadata.ajustes));
  assert.equal(categoriaRiesgoNIOSH(1),'Riesgo bajo/aceptable');
  assert.equal(categoriaRiesgoNIOSH(1.01),'Riesgo moderado — requiere rediseño');
  assert.equal(categoriaRiesgoNIOSH(3.01),'Riesgo alto');
  assert.equal(formatearNIOSH(19.84),'19.84');
});

test('la entrada directa RULA transforma ángulos y condiciones en la entrada oficial del motor',()=>{
  const direct=crearEntradaRULADirecta(angulos(),contexto);
  const result=calcularRULA(direct.entrada);
  assert.equal(result.valorPrincipal,4);
  assert.deepEqual(direct.ladosEvaluados,['izq','der']);
  assert.equal(direct.observaciones['rula.ua.izq.angulo'],45);
});

test('el cálculo directo transmite el sentido elegido del cuello y el tronco a RULA y REBA',()=>{
  const extension={...contexto,neckSense:'EXTENSION',trunkSense:'EXTENSION'};
  const rula=crearEntradaRULADirecta(angulos(),extension);
  assert.equal(rula.observaciones['rula.cuello.sentido'],'EXTENSION');
  assert.equal(rula.observaciones['rula.tronco.sentido'],'EXTENSION');
  const reba=calcularREBADirecto(angulos(),extension);
  assert.equal(reba.entrada.neckSentido,'EXTENSION');
  assert.equal(reba.entrada.trunkSentido,'EXTENSION');
  const defaults=crearEntradaRULADirecta(angulos(),contexto);
  assert.equal(defaults.observaciones['rula.cuello.sentido'],'FLEXION');
  assert.equal(defaults.observaciones['rula.tronco.sentido'],'FLEXION');
});

test('RULA aplica las categorías de fuerza intermitentes o estáticas/repetitivas según la actividad elegida',()=>{
  const direct=crearEntradaRULADirecta(angulos(),{...contexto,force:'2_10',activity:'REPETITIVA'});
  assert.equal(direct.observaciones['rula.fuerza'],'2_10KG_ESTATICA_REPETITIVA');
  const lt2=crearEntradaRULADirecta(angulos(),{...contexto,force:'LT2',activity:'REPETITIVA'});
  assert.equal(lt2.observaciones['rula.fuerza'],'<2KG_INTERMITENTE');
  assert.match(lt2.advertencias[0],/no define <2 kg/);
  const occasional=crearEntradaRULADirecta(angulos(),{...contexto,force:'2_10',activity:'OCASIONAL'});
  assert.equal(occasional.observaciones['rula.fuerza'],'2_10KG_INTERMITENTE');
});

test('la entrada directa REBA calcula el peor lado con el motor oficial',()=>{
  const direct=calcularREBADirecto(angulos({izq:25,der:100}),contexto);
  assert.equal(direct.lado,'der');
  assert.equal(direct.resultado.valorPrincipal,4);
  assert.equal(direct.candidatos.length,2);
  const band=calcularREBADirecto(angulos(),{...contexto,force:'2_10'});
  assert.match(band.advertencias[0],/representa 2–10 kg con 6 kg.*menor a 5 kg.*sobreestimado/);
  assert.equal(band.entrada.cargaKg,6);
  const exact=calcularREBADirecto(angulos(),{...contexto,loadKg:'4.2'});
  assert.equal(exact.entrada.cargaKg,4.2);
  assert.deepEqual(exact.advertencias,[]);
  assert.throws(()=>calcularREBADirecto(angulos(),{...contexto,loadKg:'0'}),/mayor que cero/);
});

test('un cálculo unilateral no exige ángulos del lado opuesto y deja trazada la duplicación técnica',()=>{
  const onlyLeft=angulos();delete onlyLeft['rula.ua.der.angulo'];delete onlyLeft['rula.antebrazo.der.angulo'];delete onlyLeft['rula.muneca.der.angulo'];
  const direct=crearEntradaRULADirecta(onlyLeft,{...contexto,side:'izq'});
  assert.equal(direct.ladoDuplicado,'der');
  assert.equal(calcularRULA(direct.entrada).valorPrincipal,4);
});

test('faltan datos solo cuando la evidencia no contiene el ángulo requerido',()=>{
  const angles=angulos();delete angles['rula.cuello.angulo'];
  assert.throws(()=>crearEntradaRULADirecta(angles,contexto),/Falta un ángulo 2D/);
  assert.throws(()=>calcularREBADirecto(angles,contexto),/Falta un ángulo 2D/);
});

test('la metadata metodológica registra la selección y los ángulos con trazabilidad 2D',()=>{
  const angles=angulos(),rula=crearEntradaRULADirecta(angles,contexto),result=calcularRULA(rula.entrada);
  const data=datosObservacionalesDirectos('RULA',angles,contexto,'ev-1',result);
  assert.ok(data.some(item=>item.variable==='rula.ua.izq.angulo'&&item.origen==='ESTIMACION_2D_USADA_EN_EVALUACION'&&item.medicion.metodoEstimacion==='MEDIAPIPE_POSE_2D'));
  assert.ok(data.some(item=>item.variable==='contexto.side'&&item.valor==='AMBOS'));
  const directions={...contexto,neckSense:'FLEXION',trunkSense:'EXTENSION'};
  const directionData=datosObservacionalesDirectos('RULA',angles,directions,'ev-1',result,{sentidosPorDefecto:{cuello:true,tronco:false}});
  assert.ok(directionData.some(item=>item.variable==='contexto.neckSense'&&item.origen==='SUPUESTO_NEUTRO'&&item.confirmado===false));
  assert.ok(directionData.some(item=>item.variable==='contexto.trunkSense'&&item.origen==='OBSERVACION_CONFIRMADA'&&item.confirmado===true));
});
