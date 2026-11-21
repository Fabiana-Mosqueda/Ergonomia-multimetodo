import test from 'node:test';
import assert from 'node:assert/strict';
import { crearAccionCorrectiva, actualizarAccionCorrectiva, validarAccionCorrectiva } from '../app/accionCorrectiva.js';
import { registrarEvaluacion, compararSnapshotsEvaluacion, validarTrazabilidadLongitudinal, collectEvidenceIds, collectPostureIds } from '../app/modules/evaluaciones.js';
import { crearPersistenciaCaso } from '../app/persistenciaCaso.js';
import { generarInformeTecnicoHTML } from '../app/informeTecnico.js';
import { vincularEvaluacionExistente } from '../app/directMethodEvaluation.js';
import { FakeIndexedDB } from './helpers/fake-indexeddb.mjs';

function snapshot(value=6,metadata={}){
  return {metodo:{id:'REBA',nombre:'REBA'},fecha:'2026-10-01T12:00:00.000Z',entrada:{tronco:30},resultado:{valorPrincipal:value,nivelRiesgo:'medio',detalle:{scoreA:4}},metadata};
}

test('registra dos ejecuciones idénticas como eventos fechados e independientes y compara snapshots',()=>{
  const state={id:'case-longitudinal',resultados:[],accionesCorrectivas:[]};let id=0,day=0;
  const options={idFactory:()=>`eval-${++id}`,now:()=>`2026-10-0${++day}T12:00:00.000Z`};
  const base=registrarEvaluacion(state,snapshot(),{},options).evaluacion;
  const action=crearAccionCorrectiva({casoId:state.id,descripcion:'Elevar el soporte de la cesta',evaluacionBaseId:base.id,metodoBaseId:'REBA',evidencias:['ev-e1']},{idFactory:()=> 'action-1',now:()=> '2026-10-02T10:00:00.000Z'});
  state.accionesCorrectivas.push(action);
  const reevaluation=registrarEvaluacion(state,snapshot(),{evaluacionBaseId:base.id,accionCorrectivaId:action.id},options).evaluacion;
  assert.equal(state.resultados.length,2);
  assert.notEqual(base.id,reevaluation.id);
  assert.notEqual(base.fecha,reevaluation.fecha);
  assert.equal(reevaluation.metadata.evaluacionBaseId,base.id);
  assert.equal(reevaluation.metadata.accionCorrectivaId,action.id);
  assert.deepEqual(compararSnapshotsEvaluacion(base,reevaluation),{
    comparable:true,metodo:'REBA',valorBase:6,valorPosterior:6,diferencia:0,motivo:null,
  });
  assert.equal(compararSnapshotsEvaluacion(base,{...reevaluation,metodo:{id:'RULA'}}).comparable,false);
});

test('las acciones correctivas conservan fecha, responsable, vencimiento y estado validado',()=>{
  const action=crearAccionCorrectiva({descripcion:'Ajustar la altura del equipo',responsable:'Higiene y Seguridad',fechaRegistro:'2026-10-02',fechaCompromiso:'2026-11-01',evaluacionBaseId:'eval-base'},{idFactory:()=> 'action-1',now:()=> '2026-10-02T12:00:00.000Z'});
  assert.equal(validarAccionCorrectiva(action).valida,true);
  const updated=actualizarAccionCorrectiva(action,{estado:'IMPLEMENTADA',fechaImplementacion:'2026-10-28'},{now:()=> '2026-10-28T09:00:00.000Z'});
  assert.equal(updated.evaluacionBaseId,'eval-base');
  assert.equal(updated.fechaRegistro,'2026-10-02');
  assert.equal(updated.fechaImplementacion,'2026-10-28');
  assert.equal(updated.estado,'IMPLEMENTADA');
  assert.throws(()=>actualizarAccionCorrectiva(action,{estado:'LISTA' }),/Estado de acción no reconocido/);
});

test('persiste fotos, posturas, acción y evaluaciones; abrir recupera todo y las escrituras no alteran historia',async()=>{
  const idb=new FakeIndexedDB(),store=crearPersistenciaCaso({indexedDB:idb,localStorage:null});
  const photo=new Blob(['foto-E1-original'],{type:'image/jpeg'});
  const state={
    id:'case-longitudinal',caso:'Seguimiento E1/E2',tarea:'Manipulación',creadoEn:'2026-10-01T00:00:00.000Z',actualizadoEn:'2026-10-01T00:00:00.000Z',
    evidencias:[{id:'ev-e1',descripcion:'E1',tipo:'Fotografía',archivoNombre:'E1.jpg',archivoSize:photo.size,mime:photo.type,archivoOriginal:photo,archivoPreparado:photo}],
    posturasConfirmadas:[{id:'post-e1',evidenciaId:'ev-e1',estado:'CONFIRMADA'}],datos:[{id:'dato-1',metodo:'REBA',valor:30,confirmado:true,evidencias:['ev-e1'],posturaId:'post-e1'}],
    resultados:[{...snapshot(6,{evidenciaId:'ev-e1',evidenciaIds:['ev-e1'],posturaId:'post-e1',posturaIds:['post-e1'],datosConfirmados:[{evidencias:['ev-e1'],posturaId:'post-e1'}]}),id:'eval-base'}],
    accionesCorrectivas:[],observaciones:[],manifestaciones:[],dudas:[],factores:[],seguridad:[],intentosNIOSH:[],estimacionesPosturales:[],exposiciones:[],taskMatrix:[],medidas:[],seguimiento:[],
  };
  await store.saveCase(state);
  const action=crearAccionCorrectiva({casoId:state.id,descripcion:'Modificar soporte de la cesta',responsable:'Responsable del área',fechaRegistro:'2026-10-10',fechaCompromiso:'2026-10-20',fechaImplementacion:'2026-10-20',estado:'IMPLEMENTADA',evaluacionBaseId:'eval-base',metodoBaseId:'REBA',evidencias:['ev-e1']},{idFactory:()=> 'action-1',now:()=> '2026-10-10T10:00:00.000Z'});
  state.accionesCorrectivas.push(action);
  const retest=registrarEvaluacion(state,snapshot(4,{evidenciaId:'ev-e1',evidenciaIds:['ev-e1'],posturaId:'post-e1',posturaIds:['post-e1'],datosConfirmados:[{evidencias:['ev-e1'],posturaId:'post-e1'}]}),{evaluacionBaseId:'eval-base',accionCorrectivaId:action.id},{idFactory:()=> 'eval-after',now:()=> '2026-10-21T10:00:00.000Z'}).evaluacion;
  await store.saveCase(state);

  const reopened=await crearPersistenciaCaso({indexedDB:idb,localStorage:null}).openCase(state.id);
  assert.equal(reopened.state.resultados.length,2);
  assert.equal(reopened.state.resultados[0].id,'eval-base');
  assert.equal(reopened.state.resultados[1].id,'eval-after');
  assert.equal(reopened.state.resultados[1].metadata.accionCorrectivaId,'action-1');
  assert.equal(reopened.state.accionesCorrectivas[0].estado,'IMPLEMENTADA');
  assert.equal(await reopened.assets[0].original.text(),'foto-E1-original');

  const changed=structuredClone(reopened.state);
  changed.resultados[0].resultado.valorPrincipal=1;
  await assert.rejects(store.saveCase({...changed,evidencias:reopened.state.evidencias.map(item=>({...item,archivoOriginal:photo,archivoPreparado:photo}))}),/historial de evaluaciones es inmutable/);
  const missingEvidence=structuredClone(reopened.state);missingEvidence.evidencias=[];
  await assert.rejects(store.saveCase(missingEvidence),/falta el archivo original|refiere a .*evidencia/);
  const missingPhoto={...reopened.state,evidencias:reopened.state.evidencias.map(({archivoOriginal,archivoPreparado,...item})=>item)};
  await assert.rejects(store.saveCase(missingPhoto),/falta el archivo original/);
  assert.equal((await store.openCase(state.id)).state.resultados[0].resultado.valorPrincipal,6);
  assert.equal(retest.id,'eval-after');
});

test('la validación longitudinal rechaza una reevaluación con una referencia rota',()=>{
  const base={id:'c1',evidencias:[{id:'ev1'}],posturasConfirmadas:[{id:'p1',evidenciaId:'ev1'}],resultados:[{id:'eval1',metodo:{id:'REBA'},metadata:{evidenciaId:'ev1',posturaId:'p1'}}],accionesCorrectivas:[]};
  const broken=structuredClone(base);broken.evidencias=[];
  assert.throws(()=>validarTrazabilidadLongitudinal(base,broken),/refiere a la evidencia/);
});

test('las referencias a evidencia se recogen en primer nivel y anidadas',()=>{
  assert.deepEqual([...collectEvidenceIds({evidenciaIds:['ev-top'],evidenciasIds:['ev-legacy-top'],entrada:{captura:{evidenceId:'ev-nested'},evidencias:['ev-array']}})].sort(),['ev-array','ev-legacy-top','ev-nested','ev-top']);
});

test('las referencias de postura reconocen aliases en español e inglés',()=>{
  assert.deepEqual([...collectPostureIds({posturaId:'p1',posturaIds:['p2'],nested:{postureId:'p3',postureIds:['p4']}})].sort(),['p1','p2','p3','p4']);
});

test('una referencia ya rota en un snapshot previo se advierte y no bloquea',()=>{
  const previous={id:'legacy',schemaVersion:'1.0',evidencias:[],posturasConfirmadas:[],resultados:[{id:'eval-legacy',metodo:{id:'REBA'},metadata:{evidenciaId:'ev-missing'}}],accionesCorrectivas:[]};
  const result=validarTrazabilidadLongitudinal(previous,structuredClone(previous));
  assert.equal(result.valid,true);
  assert.match(result.warnings[0],/Referencia legacy rota.*ev-missing/);
});

test('una referencia rota agregada a un snapshot existente se bloquea',()=>{
  const previous={id:'c-new',schemaVersion:'1.0',evidencias:[],posturasConfirmadas:[],resultados:[{id:'eval-1',metodo:{id:'REBA'},metadata:{}}],accionesCorrectivas:[]};
  const next=structuredClone(previous);next.resultados.push({id:'eval-2',metodo:{id:'REBA'},metadata:{evidenciaIds:['ev-added']}});
  assert.throws(()=>validarTrazabilidadLongitudinal(previous,next),/refiere a la evidencia.*ev-added/);
});

test('la validación bloquea aliases de evidencia y postura en el nivel superior del snapshot',()=>{
  const previous={id:'c-top-level',schemaVersion:'1.0',evidencias:[],posturasConfirmadas:[],resultados:[],accionesCorrectivas:[]};
  const withEvidence={...structuredClone(previous),resultados:[{id:'eval-1',metodo:{id:'REBA'},evidenciaIds:['ev-new']}]};
  assert.throws(()=>validarTrazabilidadLongitudinal(previous,withEvidence),/evidencia.*ev-new/);
  const withPosture={...structuredClone(previous),resultados:[{id:'eval-1',metodo:{id:'REBA'},posturaIds:['post-new']}]};
  assert.throws(()=>validarTrazabilidadLongitudinal(previous,withPosture),/postura.*post-new/);
});

test('registrar una nueva ejecución etiqueta la regla y conserva el snapshot anterior',()=>{
  const state={id:'versioned',resultados:[{id:'historico',metodo:{id:'REBA',version:'legacy'},resultado:{valorPrincipal:8}}]};
  const previous=structuredClone(state.resultados[0]);
  const registered=registrarEvaluacion(state,{...snapshot(4),metodo:{id:'REBA',nombre:'REBA',version:'6'}},{},{idFactory:()=> 'new-eval',now:()=> '2026-11-20T12:00:00Z'}).evaluacion;
  assert.equal(state.schemaVersion,'1.0');
  assert.equal(registered.reglasVersion,'6');
  assert.deepEqual(state.resultados[0],previous);
});

test('flujo inicial, acción correctiva, reevaluación e informe conserva snapshots y vínculos',async()=>{
  const store=crearPersistenciaCaso({indexedDB:new FakeIndexedDB(),localStorage:null});
  const photo=new Blob(['E1 evidence bytes'],{type:'image/jpeg'});
  const state={
    id:'case-follow-up',caso:'Prueba longitudinal',tarea:'Manipulación manual',contexto:'Caso automatizado',
    evidencias:[{id:'ev-e1',descripcion:'E1 — postura inicial',tipo:'Fotografía',archivoNombre:'E1.jpg',archivoSize:photo.size,mime:photo.type,archivoOriginal:photo,archivoPreparado:photo}],
    posturasConfirmadas:[{id:'post-e1',evidenciaId:'ev-e1',descripcion:'Postura inicial',estado:'CONFIRMADA'}],
    datos:[],resultados:[],accionesCorrectivas:[],estimacionesPosturales:[],intentosNIOSH:[],observaciones:[],exposiciones:[],factores:[],medidas:[],seguimiento:[],
  };
  const base=registrarEvaluacion(state,snapshot(8,{evidenciaId:'ev-e1',evidenciaIds:['ev-e1'],posturaId:'post-e1',posturaIds:['post-e1'],datosConfirmados:[{variable:'tronco',valor:35,unidad:'°'}]}),{},
    {idFactory:()=> 'eval-inicial',now:()=> '2026-10-01T12:00:00.000Z'}).evaluacion;
  const action=crearAccionCorrectiva({casoId:state.id,descripcion:'Elevar la ubicación de la cesta',responsable:'Higiene y Seguridad',fechaRegistro:'2026-10-02',fechaCompromiso:'2026-10-20',evaluacionBaseId:base.id,metodoBaseId:'REBA',evidencias:['ev-e1']},
    {idFactory:()=> 'action-1',now:()=> '2026-10-02T09:00:00.000Z'});
  state.accionesCorrectivas.push(actualizarAccionCorrectiva(action,{estado:'IMPLEMENTADA',fechaImplementacion:'2026-10-18'},
    {now:()=> '2026-10-18T09:00:00.000Z'}));
  registrarEvaluacion(state,snapshot(4,{evidenciaId:'ev-e1',evidenciaIds:['ev-e1'],posturaId:'post-e1',posturaIds:['post-e1'],datosConfirmados:[{variable:'tronco',valor:12,unidad:'°'}]}),
    {evaluacionBaseId:base.id,accionCorrectivaId:action.id},
    {idFactory:()=> 'eval-posterior',now:()=> '2026-10-21T12:00:00.000Z'});
  await store.saveCase(state);

  const reopened=await store.openCase(state.id);
  const report=generarInformeTecnicoHTML(reopened.state);
  assert.equal(reopened.state.resultados.length,2);
  assert.deepEqual(reopened.state.resultados.map(item=>item.id),['eval-inicial','eval-posterior']);
  assert.equal(reopened.state.resultados[1].metadata.evaluacionBaseId,'eval-inicial');
  assert.equal(reopened.state.resultados[1].metadata.accionCorrectivaId,'action-1');
  assert.equal(reopened.state.accionesCorrectivas[0].historial.at(-1).estado,'IMPLEMENTADA');
  assert.equal(await reopened.assets[0].original.text(),'E1 evidence bytes');
  assert.match(report,/Ciclo preventivo/);
  assert.match(report,/Antes:<\/b> 8\/15 · medio/);
  assert.match(report,/Después:<\/b> 4\/15 · medio/);
  assert.match(report,/Reducción de puntaje: -4\.00/);
  assert.match(report,/responsable: Higiene y Seguridad; estado: IMPLEMENTADA/);
  assert.match(report,/Elevar la ubicación de la cesta/);
  assert.match(report,/2026-10-01T12:00:00.000Z/);
  assert.match(report,/2026-10-21T12:00:00.000Z/);
  assert.equal(reopened.state.resultados[0].resultado.valorPrincipal,8,'el resultado inicial sigue intacto');
});

test('el informe renderiza un ciclo vinculado en sección 10 sin modificar snapshots y oculta elementos quitados',()=>{
  const state={id:'case-linked-from-section-10',caso:'Ciclo preventivo',tarea:'Alcance',evidencias:[],posturasConfirmadas:[],datos:[],observaciones:[],exposiciones:[],factores:[],medidas:[],intentosNIOSH:[],estimacionesPosturales:[],
    resultados:[
      {id:'eval-before',metodo:{id:'RULA',nombre:'RULA'},fecha:'2026-11-01',resultado:{valorPrincipal:5,nivelAccion:3,interpretacion:{title:'Nivel 3'},detalle:{}},metadata:{}},
      {id:'eval-after',metodo:{id:'RULA',nombre:'RULA'},fecha:'2026-11-10',resultado:{valorPrincipal:4,nivelAccion:2,interpretacion:{title:'Nivel 2'},detalle:{}},metadata:{}},
    ],accionesCorrectivas:[{id:'action-linked',descripcion:'Ajustar altura del puesto',responsable:'Higiene y Seguridad',estado:'IMPLEMENTADA',fechaImplementacion:'2026-11-08',evaluacionBaseId:'eval-before',metodoBaseId:'RULA',evidencias:[]}],vinculosSeguimiento:[]};
  const snapshots=structuredClone(state.resultados);
  vincularEvaluacionExistente(state,{evaluacionBaseId:'eval-before',accionCorrectivaId:'action-linked',reevaluacionId:'eval-after'});
  let report=generarInformeTecnicoHTML(state);
  assert.match(report,/Ciclo preventivo/);assert.match(report,/Antes:<\/b> 5\/7 · Nivel 3/);assert.match(report,/Después:<\/b> 4\/7 · Nivel 2/);
  assert.match(report,/Reducción de puntaje: -1\.00/);assert.match(report,/Ajustar altura del puesto/);assert.match(report,/responsable: Higiene y Seguridad; estado: IMPLEMENTADA/);
  assert.deepEqual(state.resultados,snapshots,'la vinculación no modifica eventos históricos existentes');
  state.accionesOcultas=['action-linked'];report=generarInformeTecnicoHTML(state);
  assert.doesNotMatch(report,/Antes:<\/b> 5\/7/);assert.doesNotMatch(report,/Ajustar altura del puesto/);
});
