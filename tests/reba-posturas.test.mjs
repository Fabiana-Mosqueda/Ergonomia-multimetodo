import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import {buscarDatoREBA,datosREBADeEvidencia} from '../app/modules/rebaPosturas.js';
import {datosConfirmadosPorMetodo,REQUISITOS_METODO} from '../app/datosRequeridos.js';
import {crearPersistenciaCaso} from '../app/persistenciaCaso.js';
import {FakeIndexedDB} from './helpers/fake-indexeddb.mjs';

const htmlUrl=new URL('../app/index.html',import.meta.url);

test('los datos REBA se aíslan por evidencia sin perder registros históricos sin asociación',()=>{
  const p1={id:'postura-1',evidenciaId:'ev-1'},p2={id:'postura-2',evidenciaId:'ev-2'};
  const dato=(id,evidenciaId,valor)=>({id,metodo:'REBA',variable:'reba.tronco.angulo',valor,confirmado:true,evidencias:[evidenciaId],posturaId:evidenciaId==='ev-1'?'postura-1':'postura-2'});
  const data=[dato('d1','ev-1',20),dato('d2','ev-2',55),{id:'legacy',metodo:'REBA',variable:'reba.carga.kg',valor:2,confirmado:true,evidencias:[]}];
  assert.deepEqual(datosREBADeEvidencia(data,[p1,p2],'ev-1').map(x=>x.id),['d1']);
  assert.deepEqual(datosREBADeEvidencia(data,[p1,p2],'ev-2').map(x=>x.id),['d2']);
  assert.deepEqual(datosREBADeEvidencia(data,[p1,p2],'').map(x=>x.id),['legacy']);
  assert.equal(buscarDatoREBA(data,[p1,p2],'reba.tronco.angulo','ev-1').id,'d1');
  assert.equal(buscarDatoREBA(data,[p1,p2],'reba.tronco.angulo','ev-2').id,'d2');
});

test('confirmar el mismo campo REBA en E1 actualiza E1 y conserva E2',async()=>{
  const html=await readFile(htmlUrl,'utf8');
  const start=html.indexOf('function segmentoPosturalDesdeClave(key){');
  const end=html.indexOf('\nfunction verificarRequisitosMetodo',start);
  assert.ok(start>=0&&end>start,'funciones de asociación/confirmación postural no encontradas');
  const key='reba.tronco.angulo',safe=key.replace(/[^a-zA-Z0-9]/g,'_');
  const p1={id:'postura-1',evidenciaId:'ev-1',segmentos:{},trazabilidad:[]};
  const p2={id:'postura-2',evidenciaId:'ev-2',segmentos:{},trazabilidad:[]};
  const state={
    evidencias:[{id:'ev-1',descripcion:'E1'},{id:'ev-2',descripcion:'E2'}],posturasConfirmadas:[p1,p2],
    datos:[
      {id:'dato-e1',metodo:'REBA',variable:key,valor:12,confirmado:true,evidencias:['ev-1'],posturaId:'postura-1'},
      {id:'dato-e2',metodo:'REBA',variable:key,valor:48,confirmado:true,evidencias:['ev-2'],posturaId:'postura-2'}
    ]
  };
  const elements=new Map([
    ['req_'+safe,{value:'21'}],['src_'+safe,{value:'OBSERVACION_CONFIRMADA'}],
    ['rebaPostureEvidence',{value:'ev-1'}]
  ]);
  let saved=0;
  const context={
    state,REQUISITOS_METODO:{REBA:[{key,label:'Tronco',unit:'°',type:'angle'}]},
    ESTADO_POSTURA:{CONFIRMADA:'CONFIRMADA'},
    measurementState:{key:null,angle:null,mode:'SEGMENTOS',evidenceId:null,points:[]},
    estimacionPosePendiente:new Map(),$:(id)=>elements.get(id),render:()=>{},
    guardarBorradorAhora:async()=>{saved++;return true},crypto:{randomUUID:()=> 'new-id'},Date,
    alert:(message)=>{throw new Error(message)},crearPosturaConfirmada:()=>{throw new Error('no debía crear otra postura')},
    registrarSegmento(posture,args){posture.segmentos.tronco={segmento:'tronco',angulo:args.angulo,sentido:args.sentido,evidenciaId:args.evidenciaId,estado:args.estado};},
    datosREBADeEvidencia,buscarDatoREBA,
  };
  vm.runInNewContext(html.slice(start,end),context);
  await context.confirmarDatoMetodo('REBA',key);
  assert.equal(state.datos.find(x=>x.id==='dato-e1').valor,21);
  assert.equal(state.datos.find(x=>x.id==='dato-e1').posturaId,'postura-1');
  assert.equal(state.datos.find(x=>x.id==='dato-e2').valor,48);
  assert.equal(state.datos.length,2,'actualizar no crea un duplicado para la misma postura');
  assert.equal(p1.segmentos.tronco.angulo,21);
  assert.equal(p2.segmentos.tronco,undefined);
  assert.equal(saved,1);
});

test('la interfaz filtra el cálculo REBA por la evidencia seleccionada y la guarda en el snapshot',async()=>{
  const html=await readFile(htmlUrl,'utf8');
  const start=html.indexOf('function renderREBAEvidenceScope(){');
  const end=html.indexOf('\nfunction opcionesHTML',start);
  assert.ok(start>=0&&end>start,'selector y lectura de datos REBA no encontrados');
  const state={
    evidencias:[{id:'ev-1',descripcion:'E1'}],posturasConfirmadas:[{id:'post-1',evidenciaId:'ev-1'}],
    datos:[{id:'d1',metodo:'REBA',variable:'reba.tronco.angulo',valor:20,confirmado:true,evidencias:['ev-1'],posturaId:'post-1'}]
  };
  const select={value:'ev-1',innerHTML:'',onchange:null};
  const context={state,rebaScopeEvidenceId:'ev-1',document:{},$:(id)=>id==='rebaPostureEvidence'?select:null,escaparHTML:String,datosConfirmadosPorMetodo,datosREBADeEvidencia,buscarDatoREBA};
  vm.runInNewContext(html.slice(start,end),context);
  context.renderREBAEvidenceScope();
  assert.equal(select.value,'ev-1');
  const map=context.datosMetodo('REBA','ev-1');
  assert.equal(map['reba.tronco.angulo'].valor,20);
  assert.match(html,/const evidenciaIds=\[\.\.\.new Set\(\[\.\.\.datosUsados\.flatMap/);
  assert.match(html,/const posturaIds=\[\.\.\.new Set\(\[\.\.\.datosUsados\.map/);
  assert.match(html,/evidenciasSnapshot,posturasSnapshot,datosConfirmados:datosUsados/);
  assert.match(html,/registrarEvaluacion\(state,snapshotREBA/);
});

test('guardar y reabrir conserva dos valores del mismo campo REBA en posturas diferentes',async()=>{
  const store=crearPersistenciaCaso({indexedDB:new FakeIndexedDB(),localStorage:null});
  const state={id:'case-reba',caso:'Caso',evidencias:[{id:'ev-1',descripcion:'E1'},{id:'ev-2',descripcion:'E2'}],posturasConfirmadas:[{id:'p1',evidenciaId:'ev-1',segmentos:{}},{id:'p2',evidenciaId:'ev-2',segmentos:{}}],datos:[
    {id:'d1',metodo:'REBA',variable:'reba.tronco.angulo',valor:20,confirmado:true,evidencias:['ev-1'],posturaId:'p1'},
    {id:'d2',metodo:'REBA',variable:'reba.tronco.angulo',valor:55,confirmado:true,evidencias:['ev-2'],posturaId:'p2'}
  ],resultados:[],estimacionesPosturales:[],intentosNIOSH:[]};
  await store.saveCase(state);
  const reopened=await store.openCase('case-reba');
  assert.deepEqual(reopened.state.datos.map(item=>[item.posturaId,item.valor]),[['p1',20],['p2',55]]);
  assert.deepEqual(reopened.state.posturasConfirmadas.map(item=>item.evidenciaId),['ev-1','ev-2']);
});
