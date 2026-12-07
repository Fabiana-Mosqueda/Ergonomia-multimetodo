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

test('agregar una foto a un caso demo crea un caso vacío sin mezclar datos previos',async()=>{
 const html=await readFile(htmlUrl,'utf8');
 const start=html.indexOf('function separarCasoDemoParaFotoNueva(){');
 const addStart=html.indexOf('async function addEvidence(){',start);
 const addEnd=html.indexOf('\nfunction estadoVacioParaImportacion(){',addStart);
 const emptyEnd=html.indexOf('\nasync function importarCasoDesdeArchivos(){',addEnd);
 assert.ok(start>=0&&addStart>start&&addEnd>addStart&&emptyEnd>addEnd);
 const file=new Blob(['foto nueva'],{type:'image/jpeg'});Object.defineProperty(file,'name',{value:'nueva.jpg'});
 const ids=['directNeckSense','directTrunkSense','directArmSense','directReview2dAssumptions','evDesc','evFile','evTipo','evidenceImportStatus','deleteEvidenceSelect','poseEvidenceSelect','aiStatus','caseJsonStatus','directCalcStatus','casePackageStatus','caseImportStatus'];
 const elements=new Map(ids.map(id=>[id,{value:id==='evTipo'?'Fotografía':'',checked:false,files:id==='evFile'?[file]:[],textContent:'sesión anterior'}]));
 const state={id:'demo',esDemo:true,caso:'DEMO',evidencias:[{id:'foto-demo',previewUrl:'blob:demo'}],resultados:[{resultado:'anterior'}],observaciones:[{descripcion:'anterior'}]};
 const revoked=[];const context={state,aiImageCache:new Map([['foto-demo',{dataUrl:'privado'}]]),poseResultUI:{old:true},poseActiveEvidenceId:'foto-demo',autosaveTimer:null,poseRequestSequence:0,rebaScopeEvidenceId:'demo',rulaScopeEvidenceId:'demo',sentidosDirectosPorDefecto:{cuello:false,tronco:false,brazo:false},$id:null,$:id=>elements.get(id),URL:{revokeObjectURL:url=>revoked.push(url),createObjectURL:()=> 'blob:nueva'},crypto:{randomUUID:()=> 'caso-nuevo'},Date,Promise,clearTimeout:()=>{},normalizarFotoEntrada:async item=>({file:item,convertida:false}),archivoComoDataUrl:async()=> 'data:image/jpeg;base64,AA==',cargarCamposCasoEnFormulario:()=>{},render:()=>{},encolarGuardadoBorrador:async()=>{},detectarPoseAutomaticamente:async()=>{},escaparHTML:String,console};
 vm.runInNewContext(html.slice(start,addStart)+html.slice(addStart,addEnd)+html.slice(addEnd,emptyEnd)+'globalThis.addEvidenceForTest=addEvidence;',context);
 await context.addEvidenceForTest();
 assert.equal(state.id,'caso-nuevo');assert.equal(state.esDemo,false);
 assert.equal(state.evidencias.length,1);assert.equal(state.evidencias[0].archivoNombre,'nueva.jpg');
 assert.equal(state.resultados.length,0);assert.equal(state.observaciones.length,0);
 assert.equal(context.aiImageCache.has('foto-demo'),false);assert.equal(revoked[0],'blob:demo');
 assert.match(elements.get('evidenceImportStatus').textContent,/caso nuevo vacío/i);
});
