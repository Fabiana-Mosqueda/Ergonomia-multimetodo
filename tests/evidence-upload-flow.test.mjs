import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';

const htmlUrl=new URL('../app/index.html',import.meta.url);

test('el clic en Agregar evidencia incorpora un JPEG a la lista y al selector de pose',async()=>{
 const html=await readFile(htmlUrl,'utf8');
 const addStart=html.indexOf('async function addEvidence(){');
 const addEnd=html.indexOf('\nfunction addFactor',addStart);
 const poseStart=html.indexOf('function renderPoseEvidence(){');
 const poseEnd=html.indexOf('\nfunction limpiarResultadoPose',poseStart);
 const listStart=html.indexOf("$('evidenceList').innerHTML=state.evidencias.map(");
 const listEnd=html.indexOf('\n renderPoseEvidence();',listStart);
 assert.ok(addStart>=0&&addEnd>addStart,'handler de carga no encontrado');
 assert.ok(poseStart>=0&&poseEnd>poseStart,'render del selector de pose no encontrado');
 assert.ok(listStart>=0&&listEnd>listStart,'render de la lista de evidencias no encontrado');
 const file=new Blob(['jpeg de prueba'],{type:'image/jpeg'});
 Object.defineProperty(file,'name',{value:'foto-controlada.jpg'});
 const elements=new Map(Object.entries({
  evDesc:{value:''},evTipo:{value:'Fotografía'},evFile:{value:'foto-controlada.jpg',files:[file]},
  evidenceImportStatus:{textContent:''},evidenceList:{innerHTML:''},
  poseEvidenceSelect:{value:'',innerHTML:''},runPoseDetectionBtn:{disabled:false},
  poseDetectionStage:{hidden:true},poseDetectionStatus:{textContent:''},addEvidenceBtn:{onclick:null},
 }));
 const state={evidencias:[]};
 const context={
  state,aiImageCache:new Map(),poseResultUI:null,poseActiveEvidenceId:null,autosaveTimer:null,renderEstimacionesPose:()=>{},
  $:id=>elements.get(id),
  normalizarFotoEntrada:async input=>({file:input,convertida:false}),
  archivoComoDataUrl:async()=> 'data:image/jpeg;base64,AA==',
  crypto:{randomUUID:()=> 'evidencia-test-1'},URL:{createObjectURL:()=> 'blob:foto-controlada'},
  escaparHTML:value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char])),
  clearTimeout:()=>{},encolarGuardadoBorrador:async()=>{contexto.persistedEvidenceCount=state.evidencias.length},
  Date,Promise,console,
 };
 const contexto=context;
 context.render=()=>{
  vm.runInNewContext(html.slice(listStart,listEnd),context);
  context.renderPoseEvidence();
 };
 vm.runInNewContext([
  html.slice(addStart,addEnd),
  html.slice(poseStart,poseEnd),
  "$('addEvidenceBtn').onclick=addEvidence; globalThis.renderPoseEvidence=renderPoseEvidence;",
 ].join('\n'),context);

 const handler=elements.get('addEvidenceBtn').onclick;
 assert.equal(typeof handler,'function','el botón debe tener el handler conectado');
 await handler();

 assert.equal(state.evidencias.length,1);
 assert.equal(state.evidencias[0].archivoNombre,'foto-controlada.jpg');
 assert.equal(state.evidencias[0].mime,'image/jpeg');
 assert.match(elements.get('evidenceList').innerHTML,/foto-controlada\.jpg/);
 assert.match(elements.get('evidenceList').innerHTML,/<img[^>]+src="blob:foto-controlada"/);
 assert.match(elements.get('poseEvidenceSelect').innerHTML,/value="evidencia-test-1"/);
 assert.equal(elements.get('poseEvidenceSelect').value,'evidencia-test-1');
 assert.equal(contexto.persistedEvidenceCount,1,'el flujo solicita guardar el borrador local');
 assert.equal(elements.get('evidenceImportStatus').textContent,'Evidencias agregadas y borrador local confirmado.');
});
