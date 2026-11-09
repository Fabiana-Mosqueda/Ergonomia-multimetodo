import test from 'node:test';
import assert from 'node:assert/strict';
import {crearPersistenciaCaso,mensajeErrorPersistencia} from '../app/persistenciaCaso.js';
import {FakeIndexedDB} from './helpers/fake-indexeddb.mjs';

function makeState(overrides={}){
 return {id:'case-1',creadoEn:'2026-10-03T10:00:00.000Z',actualizadoEn:'2026-10-03T10:01:00.000Z',caso:'Caso demo',tarea:'Levantamiento',contexto:'Turno mañana',evidencias:[],observaciones:[],manifestaciones:[],dudas:[],factores:[],seguridad:[],datos:[],posturasConfirmadas:[],resultados:[],intentosNIOSH:[],analisisIniciado:false,aiAnalysis:null,perfil:{},organizacion:{},exposiciones:[],taskMatrix:[],medidas:[],seguimiento:[],...overrides};
}
function legacyStorage(initial=null){
 const values=new Map(initial===null?[]:[['ergonomia_multimetodo_mvp',initial]]);
 return {getItem:key=>values.get(key)||null,removeItem:key=>values.delete(key),values};
}
function service(factory,storage=legacyStorage()){return crearPersistenciaCaso({indexedDB:factory,localStorage:storage})}

test('persiste y recupera el borrador, la foto original y su descripción sin URL blob obsoleta',async()=>{
 const idb=new FakeIndexedDB(),store=service(idb),original=new Blob(['original-photo'],{type:'image/heic'}),prepared=new Blob(['prepared-jpeg'],{type:'image/jpeg'});
 const state=makeState({evidencias:[{id:'ev-1',descripcion:'E1 — postura',archivoNombre:'foto.heic',mime:'image/jpeg',previewUrl:'blob:old-url',archivoOriginal:original,archivoPreparado:prepared}]});
 await store.saveDraft(state);
 const reopened=await service(idb).loadDraft(makeState());
 assert.equal(reopened.state.evidencias[0].descripcion,'E1 — postura');
 assert.equal(reopened.state.evidencias[0].previewUrl,'');
 assert.equal('archivoOriginal' in reopened.state.evidencias[0],false);
 assert.equal(await reopened.assets[0].original.text(),'original-photo');
 assert.equal(await reopened.assets[0].preparado.text(),'prepared-jpeg');
});

test('guardar y abrir un caso conserva identidad e historial sin que el borrador sobrescriba el guardado',async()=>{
 const idb=new FakeIndexedDB(),store=service(idb),state=makeState({resultados:[{metodo:{id:'RULA'},entrada:{x:1},resultado:{puntaje:4},fecha:'fija'}]});
 await store.saveCase(state);
 state.resultados.push({metodo:{id:'REBA'},resultado:{puntaje:7}});
 await store.saveDraft(state);
 const list=await store.listCases();assert.equal(list.length,1);assert.equal(list[0].id,'case-1');
 const opened=await store.openCase('case-1');
 assert.equal(opened.state.id,'case-1');assert.equal(opened.state.resultados.length,1);assert.equal(opened.state.resultados[0].fecha,'fija');
 opened.state.resultados.push({metodo:{id:'REBA'},resultado:{puntaje:7}});
 await store.saveDraft(opened.state);
 assert.equal((await store.openCase('case-1')).state.resultados.length,1,'abrir y modificar no actualiza el caso guardado');
 await store.saveCase(opened.state);
 assert.equal((await store.openCase('case-1')).state.resultados.length,2,'Guardar caso actualiza explícitamente el archivo');
});

test('guardar y reabrir conserva clasificación, validación e identidad de observaciones',async()=>{
 const store=service(new FakeIndexedDB());
 const observaciones=[
  {id:'obs-confirmada',descripcion:'Tronco inclinado',clasificacion:'OBSERVADO',estadoValidacion:'CONFIRMADO'},
  {id:'obs-rechazada',descripcion:'Apoyo lumbar',clasificacion:'DESCONOCIDA',estadoValidacion:'RECHAZADO'},
  {id:'obs-manual',descripcion:'Alterna apoyo',clasificacion:'ESTIMADO',estadoValidacion:'PENDIENTE',origen:'PROFESIONAL'}
 ];
 await store.saveCase(makeState({observaciones}));
 const opened=await store.openCase('case-1');
 assert.deepEqual(opened.state.observaciones,observaciones);
});

test('descartar borrador no borra casos guardados y bloquea la recuperación legacy descartada',async()=>{
 const idb=new FakeIndexedDB(),storage=legacyStorage(JSON.stringify(makeState()));
 const store=service(idb,storage);await store.saveCase(makeState());
 await store.saveDraft(makeState({caso:'Borrador'}));
 const before=await service(idb,storage).loadDraft(makeState());
 assert.equal(await store.discardDraft(false),false);
 assert.equal((await service(idb,storage).loadDraft(makeState())).state.caso,before.state.caso,'cancelar no toca el borrador');
 await store.discardDraft();
 const loaded=await service(idb,storage).loadDraft(makeState({id:'fresh'}));
 assert.equal(loaded.state,null);assert.equal((await store.listCases()).length,1);
});

test('migra metadatos pero conserva localStorage si faltan los binarios originales',async()=>{
 const idb=new FakeIndexedDB(),storage=legacyStorage(JSON.stringify(makeState({evidencias:[{id:'lost-1',descripcion:'Foto estación',archivoNombre:'estacion.jpg',archivoSize:1200,previewUrl:'blob:stale'}]})));
 const loaded=await service(idb,storage).loadDraft(makeState());
 assert.equal(loaded.migrated,true);assert.equal(loaded.state.evidencias[0].previewUrl,'');
 assert.equal(loaded.state.evidencias[0].errorImportacion,true);assert.equal(loaded.assets.length,0);
 assert.match(loaded.warnings.join(' '),/no estaban guardados y no pueden reconstruirse/);
 assert.equal(storage.values.has('ergonomia_multimetodo_mvp'),true,'la copia antigua no se elimina si no se recuperaron los archivos');
 const again=await service(idb,storage).loadDraft(makeState());
 assert.match(again.warnings.join(' '),/no se eliminará|no se eliminó|no pueden reconstruirse/i);
});

test('rechaza guardar evidencia fotográfica sin binario original y conserva el último caso',async()=>{
 const idb=new FakeIndexedDB(),store=service(idb),photo=new Blob(['foto'],{type:'image/jpeg'});
 await store.saveCase(makeState({evidencias:[{id:'ev-photo',descripcion:'E1',tipo:'Fotografía',archivoNombre:'E1.jpg',archivoSize:4,mime:'image/jpeg',archivoOriginal:photo,archivoPreparado:photo}]}));
 const missing=makeState({caso:'No guardar sin original',evidencias:[{id:'ev-photo',descripcion:'E1',tipo:'Fotografía',archivoNombre:'E1.jpg',archivoSize:4,mime:'image/jpeg'}]});
 await assert.rejects(store.saveCase(missing),/falta el archivo original/);
 assert.equal((await store.openCase('case-1')).state.caso,'Caso demo');
});

test('si IndexedDB falla al escribir, conserva el último borrador confirmado y comunica el error de cuota',async()=>{
 const idb=new FakeIndexedDB(),store=service(idb),oldPhoto=new Blob(['confirmed-photo'],{type:'image/png'});
 await store.saveDraft(makeState({caso:'Versión confirmada',evidencias:[{id:'old-photo',descripcion:'Confirmada',archivoOriginal:oldPhoto,archivoPreparado:oldPhoto}]}));
 idb.failNextWrite=true;idb.failStore='media';
 const newPhoto=new Blob(['new-photo'],{type:'image/png'});
 await assert.rejects(store.saveDraft(makeState({caso:'Versión nueva',evidencias:[{id:'new-photo',descripcion:'Nueva',archivoOriginal:newPhoto,archivoPreparado:newPhoto}]})),{name:'QuotaExceededError'});
 const reopened=await service(idb).loadDraft(makeState());
 assert.equal(reopened.state.caso,'Versión confirmada');
 assert.equal(await reopened.assets[0].original.text(),'confirmed-photo');
 assert.match(mensajeErrorPersistencia(new DOMException('Quota','QuotaExceededError')),/cuota de almacenamiento/);
});

test('eliminar la foto del borrador no elimina la que conserva un caso guardado',async()=>{
 const store=service(new FakeIndexedDB()),photo=new Blob(['archived-photo'],{type:'image/png'});
 const state=makeState({evidencias:[{id:'archived-photo',descripcion:'Evidencia guardada',archivoOriginal:photo,archivoPreparado:photo}]});
 await store.saveCase(state);await store.saveDraft(state);
 state.evidencias=[];await store.saveDraft(state);
 await store.discardDraft();
 const reopened=await store.openCase('case-1');
 assert.equal(reopened.state.evidencias[0].descripcion,'Evidencia guardada');
 assert.equal(await reopened.assets[0].original.text(),'archived-photo');
});

test('un caso guardado nuevo no modifica otro caso ya guardado',async()=>{
 const store=service(new FakeIndexedDB());
 await store.saveCase(makeState({id:'case-a',caso:'A'}));
 await store.saveCase(makeState({id:'case-b',caso:'B'}));
 const cases=await store.listCases();
 assert.deepEqual(new Set(cases.map(x=>x.id)),new Set(['case-a','case-b']));
});
