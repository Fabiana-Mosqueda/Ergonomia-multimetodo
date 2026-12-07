import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import { estimarAngulosPosturales, registrarEstimacionPostural, ajustarEstimacionPosturalManualmente, POSTURE_ESTIMATOR_VERSION } from '../app/modules/postureEstimates.js';
import { registrarEvaluacionSinDuplicar } from '../app/modules/evaluaciones.js';
import { crearPersistenciaCaso } from '../app/persistenciaCaso.js';
import { REQUISITOS_METODO, detectarConflictosDatos } from '../app/datosRequeridos.js';
import { FakeIndexedDB } from './helpers/fake-indexeddb.mjs';

const htmlUrl = new URL('../app/index.html', import.meta.url);

function syntheticDetectedPose() {
  const values = Array.from({ length: 33 }, () => ({ x: 0, y: 0, visibility: 0.1 }));
  const put = (index, x, y) => { values[index] = { index, x, y, visibility: 0.9 }; };
  put(0, 0, 0.05); put(11, -0.1, 0.2); put(12, 0.1, 0.2);
  put(23, -0.1, 0.6); put(24, 0.1, 0.6);
  put(13, -0.3, 0.2); put(14, 0.3, 0.2);
  put(15, -0.3, 0.5); put(16, 0.3, 0.5);
  put(19, -0.3, 0.6); put(20, 0.3, 0.6);
  return { status: 'DETECTED', landmarks: values.map((point, index) => ({ ...point, index })) };
}

function syntheticPoseForDimensions(ancho, alto) {
  const pixels = Array.from({ length: 33 }, () => ({ x: 0, y: 0, visibility: 0.1 }));
  const put = (index, x, y) => { pixels[index] = { x: x / ancho, y: y / alto, visibility: 0.9 }; };
  const shoulderMidX=500+Math.tan(Math.PI/6)*400,elbowOffsetX=Math.cos(75*Math.PI/180)*200,elbowOffsetY=Math.sin(75*Math.PI/180)*200;
  put(0, shoulderMidX, 100); put(11, shoulderMidX-50, 200); put(12, shoulderMidX+50, 200);
  put(23, 450, 600); put(24, 550, 600);
  put(13, shoulderMidX-50+elbowOffsetX, 200+elbowOffsetY); put(14, shoulderMidX+50+elbowOffsetX, 200+elbowOffsetY);
  put(15, shoulderMidX-50+elbowOffsetX+30, 200+elbowOffsetY+180); put(16, shoulderMidX+50+elbowOffsetX-30, 200+elbowOffsetY+180);
  put(19, shoulderMidX-20+elbowOffsetX+30, 200+elbowOffsetY+225); put(20, shoulderMidX+20+elbowOffsetX-30, 200+elbowOffsetY+225);
  return { status: 'DETECTED', landmarks: pixels.map((point, index) => ({ ...point, index })) };
}

function syntheticNeckPoseForDimensions(ancho,alto,inclinacion,useEars=true){
  const values=Array.from({length:33},()=>({x:0,y:0,visibility:0.1}));
  const put=(index,x,y)=>{values[index]={index,x:x/ancho,y:y/alto,visibility:0.95};};
  const radians=inclinacion*Math.PI/180,headX=500+Math.sin(radians)*100,headY=300-Math.cos(radians)*100;
  put(11,480,300);put(12,520,300);put(23,480,700);put(24,520,700);put(0,headX,headY);
  if(useEars){put(7,headX-10,headY);put(8,headX+10,headY);}
  return {status:'DETECTED',landmarks:values.map((point,index)=>({...point,index}))};
}

test('estima la misma geometría 2D en imágenes 1:1, 4:3, 3:4 y 16:9', () => {
  assert.equal(POSTURE_ESTIMATOR_VERSION, '1.2');
  const dimensions = [[1000, 1000], [1200, 900], [900, 1200], [1600, 900]];
  const estimatesByImage = dimensions.map(([ancho, alto]) =>
    estimarAngulosPosturales(syntheticPoseForDimensions(ancho, alto), { ancho, alto }));
  const baseline = new Map(estimatesByImage[0].map(item => [item.key, item.valor]));
  assert.equal(baseline.get('rula.tronco.angulo'),30);
  assert.equal(baseline.get('rula.ua.izq.angulo'),45);
  assert.equal(baseline.get('rula.ua.der.angulo'),45);
  for (const estimates of estimatesByImage.slice(1)) {
    assert.deepEqual(estimates.map(item => item.key), [...baseline.keys()]);
    for (const item of estimates) {
      assert.ok(Math.abs(item.valor - baseline.get(item.key)) <= 0.1,
        `${item.key}: ${item.valor}° difiere de ${baseline.get(item.key)}°`);
      assert.equal(item.versionMetodo, '1.2');
    }
  }
});

test('el cuello compara tronco y cabeza: alineación 0° e inclinación de cabeza 30° en cuatro formatos',()=>{
  const dimensions=[[1000,1000],[1200,900],[900,1200],[1600,900]];
  for(const [width,height] of dimensions){
    const aligned=estimarAngulosPosturales(syntheticNeckPoseForDimensions(width,height,0),{ancho:width,alto:height});
    const inclined=estimarAngulosPosturales(syntheticNeckPoseForDimensions(width,height,30),{ancho:width,alto:height});
    const fallback=estimarAngulosPosturales(syntheticNeckPoseForDimensions(width,height,30,false),{ancho:width,alto:height});
    assert.ok(Math.abs(aligned.find(item=>item.key==='rula.cuello.angulo').valor)<=0.1,`${width}x${height}: cabeza alineada`);
    assert.ok(Math.abs(inclined.find(item=>item.key==='rula.cuello.angulo').valor-30)<=0.1,`${width}x${height}: inclinación por orejas`);
    assert.ok(Math.abs(fallback.find(item=>item.key==='rula.cuello.angulo').valor-30)<=0.1,`${width}x${height}: fallback por nariz`);
  }
  const neck=estimarAngulosPosturales(syntheticNeckPoseForDimensions(1000,1000,30),{ancho:1000,alto:1000}).find(item=>item.key==='rula.cuello.angulo');
  assert.match(neck.referenciaGeometrica,/orejas \(7–8\).*nariz \(0\)/);
  assert.deepEqual(neck.landmarks,[11,12,23,24,7,8]);
});

test('el ajuste manual traza una medición profesional y conserva el valor automático original', () => {
  const estimate={key:'rula.cuello.angulo',valor:21.3,unidad:'°',estadoRevision:'PENDIENTE_REVISION',landmarks:[0,11,12]};
  const adjusted=ajustarEstimacionPosturalManualmente(estimate,37.26);
  assert.equal(adjusted.valor,37.3);
  assert.equal(adjusted.valorEstimadoOriginal,21.3);
  assert.equal(adjusted.origen,'MEDICION_PROFESIONAL');
  assert.equal(adjusted.estadoRevision,'AJUSTADA_MANUALMENTE');
  assert.equal(adjusted.medicion.modo,'AJUSTE_MANUAL_TRANSPORTADOR');
  assert.equal(adjusted.medicion.valorAjustado,37.3);
  assert.throws(()=>ajustarEstimacionPosturalManualmente(estimate,''),/ángulo válido/);
});

test('estima geometría 2D solo con referencias visibles y conserva método/unidad/visibilidad', () => {
  const estimates = estimarAngulosPosturales(syntheticDetectedPose());
  const get = key => estimates.find(item => item.key === key);
  assert.equal(get('rula.tronco.angulo').valor, 0);
  assert.equal(get('rula.cuello.angulo').valor, 0);
  assert.equal(get('rula.ua.izq.angulo').valor, 90);
  assert.equal(get('rula.antebrazo.izq.angulo').valor, 90);
  assert.equal(get('rula.muneca.izq.angulo').valor, 0);
  assert.equal(get('rula.ua.izq.angulo').unidad, '°');
  assert.equal(get('rula.ua.izq.angulo').metodo, 'MEDIAPIPE_POSE_2D_GEOMETRY');
  assert.equal(get('rula.ua.izq.angulo').visibilidadMinima, 0.9);
  assert.equal(get('rula.ua.izq.angulo').estadoRevision, 'PENDIENTE_REVISION');
  assert.match(get('rula.ua.izq.angulo').referenciaGeometrica, /hombro/);
  assert.match(get('rula.ua.izq.angulo').interpretacion, /no distingue flexión de abducción/);
});

test('no produce ángulos si faltan referencias o no hay persona', () => {
  assert.deepEqual(estimarAngulosPosturales({ status: 'NO_PERSON', landmarks: [] }), []);
  const pose = syntheticDetectedPose();
  pose.landmarks = pose.landmarks.filter(point => point.index !== 13);
  assert.equal(estimarAngulosPosturales(pose).some(item => item.key === 'rula.ua.izq.angulo'), false);
  assert.equal(estimarAngulosPosturales(pose).some(item => item.key === 'rula.antebrazo.izq.angulo'), false);
});

test('repetir una detección para la misma evidencia y versión actualiza su propuesta sin tocar datos confirmados', () => {
  const state = { datos: [{ id: 'dato-profesional', confirmado: true, valor: 12 }], estimacionesPosturales: [] };
  const first = { id: 'ev-1-v1', evidenciaId: 'ev-1', modeloVersion: 'v1', angulos: [{ valor: 10 }] };
  const repeated = { ...first, angulos: [{ valor: 11 }] };
  assert.equal(registrarEstimacionPostural(state, first).insertada, true);
  assert.equal(registrarEstimacionPostural(state, repeated).insertada, false);
  assert.equal(state.estimacionesPosturales.length, 1);
  assert.equal(state.estimacionesPosturales[0].angulos[0].valor, 11);
  assert.deepEqual(state.datos, [{ id: 'dato-profesional', confirmado: true, valor: 12 }]);
});

test('la estimación 1.1 se agrega sin sobrescribir registros históricos 1.0 y solo reemplaza su propia versión', () => {
  const historical = {
    id: 'ev-1-v1', evidenciaId: 'ev-1', modeloVersion: 'v1', versionEstimacion: '1.0',
    angulos: [{ key: 'rula.tronco.angulo', valor: 18, versionMetodo: '1.0', estadoRevision: 'CONFIRMADA' }]
  };
  const historicalSnapshot = structuredClone(historical);
  const state = { estimacionesPosturales: [historical] };
  const firstV11 = { id: 'ev-1-v1.1', evidenciaId: 'ev-1', modeloVersion: 'v1', versionEstimacion: '1.1', angulos: [{ key: 'rula.tronco.angulo', valor: 30, versionMetodo: '1.1' }] };
  assert.equal(registrarEstimacionPostural(state, firstV11).insertada, true);
  assert.equal(state.estimacionesPosturales.length, 2);
  assert.deepEqual(state.estimacionesPosturales[0], historicalSnapshot);

  const repeatedV11 = { ...firstV11, angulos: [{ key: 'rula.tronco.angulo', valor: 31, versionMetodo: '1.1' }] };
  assert.equal(registrarEstimacionPostural(state, repeatedV11).insertada, false);
  assert.equal(state.estimacionesPosturales.length, 2);
  assert.equal(state.estimacionesPosturales[1].angulos[0].valor, 31);
  assert.deepEqual(state.estimacionesPosturales[0], historicalSnapshot);
});

test('una detección 1.2 se agrega y conserva intacta la estimación histórica 1.1',()=>{
  const historical={id:'ev-1-v1.1',evidenciaId:'ev-1',modeloVersion:'v1',versionEstimacion:'1.1',angulos:[{key:'rula.cuello.angulo',valor:29,versionMetodo:'1.1',referenciaGeometrica:'vertical anterior'}]};
  const snapshot=structuredClone(historical),state={estimacionesPosturales:[historical]};
  const current={id:'ev-1-v1.2',evidenciaId:'ev-1',modeloVersion:'v1',versionEstimacion:'1.2',angulos:[{key:'rula.cuello.angulo',valor:0,versionMetodo:'1.2'}]};
  assert.equal(registrarEstimacionPostural(state,current).insertada,true);
  assert.equal(state.estimacionesPosturales.length,2);
  assert.deepEqual(state.estimacionesPosturales[0],snapshot);
  assert.equal(state.estimacionesPosturales[1].angulos[0].valor,0);
});

test('cada ejecución conserva un evento nuevo aunque entrada y puntuación sean idénticas', () => {
  const state = { resultados: [] };
  const original = { metodo: { id: 'RULA', version: '1.0' }, entrada: { score: 4 }, resultado: { valorPrincipal: 3 }, metadata: { caso: 'c1' }, fecha: 'fecha-anterior' };
  let id = 0;
  let date = 0;
  const options = { idFactory: () => `eval-${++id}`, now: () => `fecha-de-evento-${++date}` };
  const first = registrarEvaluacionSinDuplicar(state, original, {}, options);
  assert.equal(first.insertada, true);
  const same = { ...original, fecha: 'fecha-nueva' };
  const repeated = registrarEvaluacionSinDuplicar(state, same, {}, options);
  assert.equal(repeated.insertada, true);
  assert.equal(repeated.evaluacion.fecha, 'fecha-de-evento-2');
  assert.notEqual(repeated.evaluacion.id, first.evaluacion.id);
  assert.equal(registrarEvaluacionSinDuplicar(state, { ...original, entrada: { score: 5 } }, {}, options).insertada, true);
  assert.equal(state.resultados.length, 3);
  assert.equal(state.resultados[0].entrada.score, 4);
});

test('copiar una estimación solo rellena la entrada y requiere confirmación profesional explícita', async () => {
  const html = await readFile(htmlUrl, 'utf8');
  const useStart = html.indexOf('function ultimaEstimacionPose(key){');
  const useEnd = html.indexOf('\nfunction segmentoPosturalDesdeClave', useStart);
  const confirmStart = html.indexOf('async function confirmarDatoMetodo(metodo,key){');
  const confirmEnd = html.indexOf('\nfunction verificarRequisitosMetodo', confirmStart);
  assert.ok(useStart >= 0 && useEnd > useStart, 'funciones de propuesta de pose no encontradas');
  assert.ok(confirmStart >= 0 && confirmEnd > confirmStart, 'confirmación de dato no encontrada');

  const key = 'rula.tronco.angulo';
  const safeId = key.replace(/[^a-zA-Z0-9]/g, '_');
  const elements = new Map([
    ['req_' + safeId, { value: '' }],
    ['ev_' + safeId, { value: '' }],
    ['src_' + safeId, { value: 'OBSERVACION_CONFIRMADA' }],
    ['pose-estimate-status-' + safeId, { textContent: '' }],
  ]);
  const estimate = { key, valor: 14.2, unidad: '°', metodo: 'MEDIAPIPE_POSE_2D_GEOMETRY', versionMetodo: '1.0', visibilidadMinima: 0.8, landmarks: [11, 12, 23, 24], interpretacion: 'Magnitud 2D', evidenciaId: 'ev-1' };
  const state = {
    datos: [], evidencias: [{ id: 'ev-1', descripcion: 'E1' }], posturasConfirmadas: [],
    estimacionesPosturales: [{ evidenciaId: 'ev-1', status: 'DETECTED', angulos: [estimate] }],
  };
  const postureCalls = [];
  const context = {
    state, REQUISITOS_METODO, measurementState: { key: null, angle: null, mode: 'SEGMENTOS', evidenceId: null, points: [] },
    ESTADO_POSTURA: {CONFIRMADA:'CONFIRMADA'},
    estimacionPosePendiente: new Map(), $: id => elements.get(id),
    posturaParaDato: value => postureCalls.push(value), posturaParaEvidencia: evidenciaId=>({id:'post-'+evidenciaId}), render: () => {},
    crypto: { randomUUID: () => 'dato-1' }, Date,
    alert: message => { throw new Error(message); },
    guardarBorradorAhora: async () => true,
    crearPosturaConfirmada: () => ({ evidenciaId: 'ev-1' }),
  };
  vm.runInNewContext(html.slice(useStart, useEnd) + '\n' + html.slice(confirmStart, confirmEnd), context);
  context.usarEstimacionPose(key, 'ev-1');
  assert.equal(state.datos.length, 0, 'copiar una estimación no confirma ni persiste el dato');
  assert.equal(elements.get('req_' + safeId).value, '14.2');
  assert.equal(elements.get('ev_' + safeId).value, 'ev-1');
  assert.match(elements.get('pose-estimate-status-' + safeId).textContent, /falta la confirmación profesional/);

  await context.confirmarDatoMetodo('RULA', key);
  assert.equal(state.datos.length, 1);
  assert.equal(state.datos[0].confirmado, true);
  assert.equal(state.datos[0].confirmadoPor, 'PROFESIONAL');
  assert.ok(state.datos[0].fechaConfirmacion);
  assert.equal(state.datos[0].valor, 14.2);
  assert.equal(state.datos[0].medicion.confirmadaDesdeEstimacion, true);
  assert.equal(state.datos[0].medicion.metodoEstimacion, 'MEDIAPIPE_POSE_2D_GEOMETRY');
  assert.deepEqual(Array.from(state.datos[0].evidencias), ['ev-1']);
  assert.equal(postureCalls.length, 1);
});

test('confirmar la misma variable RULA para E1 y E2 conserva ambos registros separados', async () => {
  const html = await readFile(htmlUrl, 'utf8');
  const start = html.indexOf('async function confirmarDatoMetodo(metodo,key){');
  const end = html.indexOf('\nfunction verificarRequisitosMetodo', start);
  assert.ok(start >= 0 && end > start, 'función de confirmación RULA no encontrada');
  const key = 'rula.tronco.angulo', safeId = key.replace(/[^a-zA-Z0-9]/g, '_');
  let serial = 0, saves = 0;
  const elements = new Map([
    ['req_' + safeId, {value:'18'}],
    ['src_' + safeId, {value:'OBSERVACION_CONFIRMADA'}],
    ['rulaPostureEvidence', {value:'ev-1'}],
  ]);
  const state = {datos:[],evidencias:[{id:'ev-1',descripcion:'E1'},{id:'ev-2',descripcion:'E2'}],posturasConfirmadas:[]};
  const context = {
    state,REQUISITOS_METODO,measurementState:{key:null,angle:null,mode:'SEGMENTOS',evidenceId:null,points:[]},
    estimacionPosePendiente:new Map(),$:(id)=>elements.get(id),
    posturaParaEvidencia:id=>({id:'post-'+id}),posturaParaDato:()=>{},
    crearPosturaConfirmada:()=>({}),registrarSegmento:()=>{},ESTADO_POSTURA:{CONFIRMADA:'CONFIRMADA'},
    render:()=>{},crypto:{randomUUID:()=>`dato-${++serial}`},Date,
    guardarBorradorAhora:async()=>{saves++;return true},alert:message=>{throw new Error(message)},
  };
  vm.runInNewContext(html.slice(start,end),context);
  await context.confirmarDatoMetodo('RULA',key);
  elements.get('rulaPostureEvidence').value='ev-2';
  elements.get('req_'+safeId).value='42';
  await context.confirmarDatoMetodo('RULA',key);
  elements.get('rulaPostureEvidence').value='ev-1';
  elements.get('req_'+safeId).value='19';
  await context.confirmarDatoMetodo('RULA',key);
  assert.equal(state.datos.length,2);
  assert.deepEqual(state.datos.map(item=>[item.valor,item.evidencias[0],item.posturaId]),[
    [19,'ev-1','post-ev-1'],[42,'ev-2','post-ev-2'],
  ]);
  assert.equal(saves,3);
});

test('confirmar revisión 2D registra segmentos y precarga datos observacionales RULA y REBA', async () => {
  const html = await readFile(htmlUrl, 'utf8');
  const start = html.indexOf('async function confirmarRevisionEstimacionPose(evidenciaId,key){');
  const end = html.indexOf('\nfunction renderPoseEvidence', start);
  assert.ok(start >= 0 && end > start, 'función de confirmación de revisión no encontrada');
  const estimate = { key: 'rula.tronco.angulo', valor: 12.3, estadoRevision: 'PENDIENTE_REVISION' };
  const state = { estimacionesPosturales: [{ evidenciaId: 'ev-1', status: 'DETECTED', angulos: [estimate] }], datos: [] };
  let rendered = 0, saved = 0;
  const postureCalls=[];
  const requirements={RULA:[{key:'rula.tronco.angulo',type:'angle',label:'Tronco',unit:'°'}],REBA:[{key:'reba.tronco.angulo',type:'angle',label:'Tronco REBA',unit:'°'}]};
  const context = {
    state,
    REQUISITOS_METODO:requirements,
    posturaParaEvidencia:id=>({id:'post-'+id}),
    posturaParaDato:call=>postureCalls.push(call),
    render: () => { rendered++; },
    guardarBorradorAhora: async () => { saved++; return true; },
    $: () => null,
    document: { querySelectorAll: () => [{ dataset: { reviewEstimatesConfirmation: 'ev-1' }, checked: true }] },
    rulaScopeEvidenceId:null,rebaScopeEvidenceId:null,
    crypto:{randomUUID:()=>`dato-${state.datos.length+1}`},
    Date,
  };
  vm.runInNewContext(html.slice(start, end), context);
  await context.confirmarRevisionEstimacionPose('ev-1', 'rula.tronco.angulo');
  assert.equal(estimate.estadoRevision, 'REVISION_CONFIRMADA_2D');
  assert.ok(estimate.revisadaEn);
  assert.equal(estimate.confirmadoPor,'PROFESIONAL');
  assert.equal(estimate.fechaConfirmacion,estimate.revisadaEn);
  assert.equal(state.datos.length, 2);
  assert.ok(state.datos.every(item=>item.confirmadoPor==='PROFESIONAL'&&item.fechaConfirmacion));
  assert.deepEqual(state.datos.map(item=>[item.metodo,item.variable,item.origen,item.valor]),[
    ['RULA','rula.tronco.angulo','OBSERVACION_CONFIRMADA',12.3],
    ['REBA','reba.tronco.angulo','OBSERVACION_CONFIRMADA',12.3],
  ]);
  assert.equal(postureCalls.length,2);
  assert.equal(rendered, 1);
  assert.equal(saved, 1);
});

test('registrarDatosDirectosConfirmados conserva el origen y no confirma manifestaciones ni supuestos', async () => {
  const html = await readFile(htmlUrl, 'utf8');
  const start = html.indexOf('function registrarDatosDirectosConfirmados(metodo,values,evidenciaId,origen=');
  const end = html.indexOf('\nfunction registrarEdicionClasificacionIA', start);
  const context = {state:{datos:[]},crypto:{randomUUID:(()=>{let id=0;return()=>`origin-${++id}`})()},Date};
  vm.runInNewContext(html.slice(start,end),context);
  context.registrarDatosDirectosConfirmados('RULA',{
    observada:{valor:4,origen:'MEDICION_INSTRUMENTAL'},
    relato:{valor:'dolor',origen:'MANIFESTACION_A_VERIFICAR'},
    neutro:{valor:0,origen:'SUPUESTO_NEUTRO',supuesto:true},
  },'ev-1','OBSERVACION_CONFIRMADA');
  assert.deepEqual(context.state.datos.map(item=>[item.origen,item.confirmado,item.supuesto]),[
    ['MEDICION_INSTRUMENTAL',true,false],
    ['MANIFESTACION_A_VERIFICAR',false,false],
    ['SUPUESTO_NEUTRO',false,true],
  ]);
  assert.equal(context.state.datos[0].confirmadoPor,'PROFESIONAL');
  assert.ok(context.state.datos[0].fechaConfirmacion);
  assert.equal(context.state.datos[1].confirmadoPor,undefined);
});

test('el cálculo directo informa que falta revisar estimaciones 2D antes de calcular', async () => {
  const html = await readFile(htmlUrl, 'utf8');
  const start = html.indexOf('async function calcularMetodoDirecto(metodo){');
  const end = html.indexOf('\nlet poseResultUI=', start);
  const elements = new Map([
    ['directCalcStatus',{textContent:''}],
    ['directEvidence',{value:'ev-1'}],
    ['directReview2dAssumptions',{checked:false}],
  ]);
  const state={estimacionesPosturales:[{evidenciaId:'ev-1',status:'DETECTED',angulos:[]}]};
  const context={state,$:id=>elements.get(id),Date};
  vm.runInNewContext(html.slice(start,end),context);
  await context.calcularMetodoDirecto('RULA');
  assert.match(elements.get('directCalcStatus').textContent,/Revisé las estimaciones 2D y los supuestos/);
  assert.equal(state.resultados,undefined,'el bloqueo ocurre antes de generar y registrar el cálculo');
});

test('un conflicto de valores bloquea el cálculo y presenta los valores enfrentados', async () => {
  const html = await readFile(htmlUrl, 'utf8');
  const start = html.indexOf('function conflictosPendientesMetodo(metodo,evidenciaId=');
  const end = html.indexOf('\nfunction renderRebaPreview', start);
  const elements = new Map([['rulaResult',{innerHTML:''}]]);
  const state={datos:[
    {metodo:'RULA',variable:'rula.tronco.angulo',valor:15,unidad:'°',origen:'OBSERVACION_CONFIRMADA',confirmado:true},
    {metodo:'RULA',variable:'rula.tronco.angulo',valor:35,unidad:'°',origen:'MEDICION_INSTRUMENTAL',confirmado:true},
  ]};
  const context={state,$:id=>elements.get(id),detectarConflictosDatos,escaparHTML:value=>String(value??'')};
  vm.runInNewContext(html.slice(start,end),context);
  assert.equal(context.mostrarBloqueoPorConflictos('RULA','rulaResult'),true);
  assert.match(elements.get('rulaResult').innerHTML,/RULA no calculado/);
  assert.match(elements.get('rulaResult').innerHTML,/15 °/);
  assert.match(elements.get('rulaResult').innerHTML,/35 °/);
  assert.match(elements.get('rulaResult').innerHTML,/No se seleccionó automáticamente el último valor/);
});

test('detecciones y resultados forman parte del borrador recuperable', async () => {
  const indexedDB = new FakeIndexedDB();
  const persistence = crearPersistenciaCaso({ indexedDB, localStorage: null });
  const state = {
    id: 'case-posture', actualizadoEn: '2026-10-24T00:00:00.000Z', evidencias: [],
    estimacionesPosturales: [{ evidenciaId: 'ev-1', status: 'DETECTED', angulos: [{ valor: 42.1 }] }],
    datos: [{ id: 'd1', confirmado: true, valor: 42.1 }],
    resultados: [{ metodo: { id: 'RULA' }, entrada: { x: 1 }, resultado: { valorPrincipal: 4 }, fecha: 't1' }],
  };
  await persistence.saveDraft(state);
  const reopened = await persistence.loadDraft({ id: 'default' });
  assert.deepEqual(reopened.state.estimacionesPosturales, state.estimacionesPosturales);
  assert.deepEqual(reopened.state.datos, state.datos);
  assert.deepEqual(reopened.state.resultados, state.resultados);
});

test('la interfaz muestra el flujo con análisis recuperado, el desglose y los datos faltantes exactos', async () => {
  const html = await readFile(htmlUrl, 'utf8');
  assert.match(html, /state\.aiAnalysis\|\|\(state\.corridasIA\|\|\[\]\)\.length[\s\S]*state\.estimacionesPosturales/);
  assert.match(html, /data-use-pose-estimate/);
  assert.match(html, /data-review-all-pose-estimates/);
  assert.match(html, /confirmarTodasEstimacionesPose/);
  assert.doesNotMatch(html, /data-review-pose-estimate/);
  assert.match(html, /referenciaGeometrica/);
  assert.match(html, /puntosNoVisibles/);
  assert.match(html, /registro\.status\?\?registro\.estado/);
  assert.match(html, /registrarAnguloPoseConfirmado|const registrarAngulo=/);
  assert.match(html, /fuente:estimate\.ajustadaManualmente\?'MEDICION_PROFESIONAL':'OBSERVACION_CONFIRMADA'/);
  assert.match(html, /registrarSegmento|posturaParaDato\(\{key:variable/);
  assert.match(html, /confirmadaDesdeEstimacion:true/);
  assert.match(html, /key==='reba\.tronco\.angulo'\)return 'rula\.tronco\.angulo'/);
  assert.doesNotMatch(html, /key==='reba\.cuello\.angulo'\)return 'rula\.cuello\.angulo'/,
    'la orientación nariz/hombros respecto de la vertical no representa el ángulo de cuello REBA');
  assert.match(html, /Faltan:<\/b><ul>'\+falt\.map/);
  assert.match(html, /Ver puntuaciones intermedias y ajustes/);
  assert.match(html, /await guardarBorradorAhora\(\)/);
  assert.match(html, /no se generó una puntuación parcial/);
  assert.match(html, /dibujarTransportadoresPostura/);
  assert.match(html, /pointerdown/);
  assert.match(html, /data-pose-direction/);
  assert.match(html, /AJUSTE_MANUAL_TRANSPORTADOR/);
});

test('la sección 9 ofrece cálculo directo nativo con motores oficiales y oculta las tarjetas RULA/REBA', async () => {
  const html = await readFile(htmlUrl, 'utf8');
  assert.match(html, /id="directCalcPanel"/);
  assert.match(html, /id="directCalcRula"[^>]*>Calcular RULA/);
  assert.match(html, /id="directCalcReba"[^>]*>Calcular REBA/);
  assert.match(html, /id="directNeckSense"><option value="FLEXION" selected>Flexión<\/option><option value="EXTENSION">Extensión<\/option>/);
  assert.match(html, /id="directTrunkSense"><option value="FLEXION" selected>Flexión<\/option><option value="EXTENSION">Extensión<\/option>/);
  assert.match(html, /La foto no permite saber el sentido; confirmalo mirando la imagen/);
  assert.match(html, /sentidosDirectosPorDefecto\.cuello=false/);
  assert.match(html, /sentidosDirectosPorDefecto\.tronco=false/);
  assert.match(html, /sentidosPorDefecto,angulos2D/);
  assert.match(html, /crearEntradaRULADirecta\(angles,context\)/);
  assert.match(html, /calcularRULA\(entrada\)/);
  assert.match(html, /calcularREBADirecto\(angles,context\)/);
  assert.match(html, /id="directCalcNiosh"[^>]*>Calcular NIOSH/);
  assert.match(html, /crearEntradaNIOSHDirecta/);
  assert.match(html, /Ver detalle técnico individual y reglas de aplicabilidad/);
  assert.match(html, /directNioshLoad/);
  assert.match(html, /filter\(value=>value==='NIOSH'\)/);
  assert.doesNotMatch(html, /INICIO_FLUJO_COMPACTO_NATIVO|INICIO_UI_SIMPLIFICADA_LAF|lafBtnUnClicTotal/);
});
