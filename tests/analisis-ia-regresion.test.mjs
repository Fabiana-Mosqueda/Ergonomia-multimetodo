import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import {normalizarObservacion} from '../app/modeloCaso.js';
import {reconciliarResultadoIA} from '../app/modules/reconciliacionIA.js';
import {crearPersistenciaCaso} from '../app/persistenciaCaso.js';
import {FakeIndexedDB} from './helpers/fake-indexeddb.mjs';
import {validGeminiRequest} from '../api/gemini.js';
const htmlUrl=new URL('../app/index.html',import.meta.url);
async function cargarAnalizarConIA(state,respuestaIA,imagenes){
 const html=await readFile(htmlUrl,'utf8'),inicio=html.indexOf('async function analizarConIA(){'),fin=html.indexOf("\n$('testGeminiBtn')",inicio);
 assert.notEqual(inicio,-1);assert.notEqual(fin,-1);const funcion=html.slice(inicio,fin),elements=new Map(),contexto={};
 Object.assign(contexto,{state,aiImageCache:new Map(imagenes),prepararImagenAI:async()=>({mime:'image/jpeg',dataUrl:'data:image/jpeg;base64,AA=='}),
  llamarGemini:async body=>{contexto.solicitudIA=body;return {json:async()=>({candidates:[{content:{parts:[{text:JSON.stringify(respuestaIA)}]}}]})}},
  reconciliarResultadoIA,crypto:{randomUUID:(()=>{let n=0;return()=>`uuid-${++n}`})()},document:{querySelectorAll:()=>[]},render:()=>{},
  $:id=>{if(!elements.has(id))elements.set(id,{textContent:'',scrollIntoView:()=>{}});return elements.get(id)},Promise,JSON,Date,console});
 return {analizarConIA:vm.runInNewContext(`(${funcion})`,contexto),contexto};
}
test('normaliza observaciones legacy y mantiene la normalización idempotente',()=>{
 const old={id:'legacy-observada',descripcion:'Postura observada',estado:'OBSERVADO',origen:'PROFESIONAL'},o=normalizarObservacion(old);
 assert.equal(o.id,old.id);assert.equal(o.descripcion,old.descripcion);assert.equal(o.clasificacion,'OBSERVADO');assert.equal(o.estadoValidacion,'PENDIENTE');assert.deepEqual(normalizarObservacion(o),o);
 for(const [estado,expected] of [['CONFIRMADO POR PROFESIONAL','CONFIRMADO'],['MODIFICADO_PROFESIONAL','MODIFICADO'],['RECHAZADO','RECHAZADO']]){const n=normalizarObservacion({id:estado,estado});assert.equal(n.estadoValidacion,expected);assert.equal(n.clasificacion,'DESCONOCIDA')}
 const explicit=normalizarObservacion({id:'decision',estado:'ESTIMADO',estadoValidacion:'CONFIRMADO'});assert.equal(explicit.clasificacion,'ESTIMADO');assert.equal(explicit.estadoValidacion,'CONFIRMADO');
});
test('el cliente técnico avisa y reintenta una sola vez ante 503/504 sin exponer el cuerpo',async()=>{
 const html=await readFile(htmlUrl,'utf8'),start=html.indexOf('async function llamarGemini(body){'),end=html.indexOf('\nasync function prepararImagenAI',start);
 assert.ok(start>=0&&end>start);
 let calls=0;const status={textContent:''},context={window:{},AbortController,fetch:async()=>({ok:false,status:++calls===1?503:504,headers:{get:()=> 'application/json'},json:async()=>({error:{code:'GEMINI_TIMEOUT',message:'secreto interno'}})}),setTimeout:(fn,ms)=>{if(ms===350)queueMicrotask(fn);return 1},clearTimeout:()=>{},Promise,$:()=>status};
 vm.runInNewContext(html.slice(start,end)+';globalThis.callForTest=llamarGemini;',context);
 await assert.rejects(context.callForTest({contents:[{parts:[{text:'test'}]}]}),error=>{assert.match(error.message,/504: tiempo de espera agotado/);assert.doesNotMatch(error.message,/secreto interno/);return true});
 assert.equal(calls,2);assert.equal(status.textContent,'El servicio tardó; reintentando…');
});
test('si falla el segundo intento técnico, queda el mensaje de error y el botón Reintentar análisis',async()=>{
 const state={caso:'Caso',tarea:'Tarea',evidencias:[{id:'ev1'}]},respuesta={resumen:'',observaciones:[],factores:[],seguridad:[],metodos:[],datos_por_confirmar:[]};
 const {analizarConIA,contexto}=await cargarAnalizarConIA(state,respuesta,[['ev1',{id:'ev1',nombre:'foto.jpg'}]]);
 contexto.llamarGemini=async()=>{throw new Error('Servicio de IA no disponible (504: tiempo de espera agotado).')};
 await analizarConIA();
 assert.match(contexto.$('aiStatus').textContent,/504: tiempo de espera agotado/);
 assert.equal(contexto.$('analyzeAiBtn').textContent,'Reintentar análisis');
});
test('analizarConIA reconcilia, mapea etiquetas frescas a evidencias enviadas y persiste corrida, análisis y fotos',async()=>{
 const evidencias=[{id:'ev-1',descripcion:'Frontal',tipo:'imagen',archivoNombre:'frontal.jpg',mime:'image/jpeg',archivoOriginal:new Blob(['foto-1'],{type:'image/jpeg'})},{id:'ev-2',descripcion:'Lateral',tipo:'imagen',archivoNombre:'lateral.jpg',mime:'image/jpeg',archivoOriginal:new Blob(['foto-2'],{type:'image/jpeg'})}];
 const confirmada={id:'obs-confirmada',descripcion:'Tronco confirmado',clasificacion:'OBSERVADO',estadoValidacion:'CONFIRMADO',origen:'IA_VISUAL',evidencias:['ev-1']};
 const rechazada={id:'obs-rechazada',descripcion:'Cuello flexionado',clasificacion:'OBSERVADO',estadoValidacion:'RECHAZADO',origen:'IA_VISUAL',evidencias:['ev-1']};
 const manual={id:'obs-manual',descripcion:'Alterna apoyo',clasificacion:'OBSERVADO',estadoValidacion:'PENDIENTE',origen:'PROFESIONAL',evidencias:['ev-1']};const anteriores=[confirmada,rechazada,manual];
 const factoresPrevios=[{id:'factor-confirmado',codigo:'A',estado:'CONFIRMADO POR PROFESIONAL',descripcion:'confirmado',origen:'PROFESIONAL'},{id:'factor-rechazado',codigo:'B',estado:'RECHAZADO',descripcion:'rechazado',origen:'PROFESIONAL'}];
 const seguridadPrev=[{id:'seg-manual',descripcion:'Riesgo manual',estado:'OBSERVADO',origen:'PROFESIONAL'}];const corridaPrev={id:'corrida-previa',evidenciaIds:['ev-1']};
 const state={id:'caso-1',caso:'Caso',tarea:'Tarea',contexto:'',evidencias,observaciones:structuredClone(anteriores),factores:structuredClone(factoresPrevios),seguridad:structuredClone(seguridadPrev),corridasIA:[corridaPrev],aiAnalysis:{resumen:'previo'}};
 const respuesta={resumen:'controlado',observaciones:[{texto:'Cuello flexionado',estado:'OBSERVADO',evidencias:['E1']},{texto:'Desviación lateral',estado:'ESTIMADO',evidencias:['E2']}],factores:[{codigo:'A',texto:'Factor nuevo',evidencias:['E2']}],seguridad:[{texto:'Alerta nueva',estado:'ALERTA DE SEGURIDAD',evidencias:['E1']}],metodos:[],datos_por_confirmar:[]};
 const imagenes=[['ev-1',{id:'ev-1',nombre:'frontal.jpg',etiqueta:'E8'}],['ev-2',{id:'ev-2',nombre:'lateral.jpg',etiqueta:'E8'}]];
 const {analizarConIA,contexto}=await cargarAnalizarConIA(state,respuesta,imagenes);await analizarConIA();
 assert.equal(validGeminiRequest(contexto.solicitudIA),true,'el cuerpo que armó el flujo técnico debe pasar la lista blanca del endpoint');
 const parts=contexto.solicitudIA.contents[0].parts,labels=parts.filter(p=>typeof p.text==='string'&&/^E\d+:/.test(p.text)).map(p=>p.text.match(/^(E\d+):/)[1]);assert.deepEqual(Array.from(labels),['E1','E2']);
 for(const old of anteriores)assert.deepEqual(state.observaciones.find(x=>x.id===old.id),old);
 const successor=state.observaciones.find(x=>x.yaRechazado?.id===rechazada.id);assert.ok(successor);assert.equal(successor.estadoValidacion,'PENDIENTE');assert.deepEqual(successor.evidencias,['ev-1']);
 const fresh=state.observaciones.find(x=>x.descripcion==='Desviación lateral');assert.equal(fresh.estadoValidacion,'PENDIENTE');assert.deepEqual(fresh.evidencias,['ev-2']);
 for(const old of factoresPrevios)assert.deepEqual(state.factores.find(x=>x.id===old.id),old);const factor=state.factores.find(x=>x.descripcion==='Factor nuevo');assert.equal(factor.estado,'PROPUESTA IA');assert.deepEqual(factor.evidencias,['ev-2']);
 assert.deepEqual(state.seguridad[0],seguridadPrev[0]);assert.deepEqual(state.seguridad.at(-1).evidencias,['ev-1']);
 assert.equal(state.corridasIA.length,2);assert.equal(state.corridasIA[0].id,corridaPrev.id);assert.deepEqual(state.corridasIA.at(-1).evidenciaIds,['ev-1','ev-2']);assert.deepEqual(state.aiAnalysis,respuesta);
 const store=crearPersistenciaCaso({indexedDB:new FakeIndexedDB()});await store.saveCase(state);const opened=await store.openCase('caso-1');
 assert.deepEqual(opened.state.corridasIA,state.corridasIA);assert.deepEqual(opened.state.aiAnalysis,respuesta);assert.deepEqual(opened.state.evidencias.map(e=>e.id),['ev-1','ev-2']);assert.deepEqual(opened.assets.map(a=>a.evidenciaId),['ev-1','ev-2']);assert.equal(await opened.assets[0].original.text(),'foto-1');assert.equal(await opened.assets[1].original.text(),'foto-2');
});
async function cambiarClasificacionDesdeInterfaz(state,id,value){
 const html=await readFile(htmlUrl,'utf8');
 const helperStart=html.indexOf('function registrarEdicionClasificacionIA(');
 const helperEnd=html.indexOf('\nfunction render(){',helperStart);
 const handlerStart=html.indexOf("document.querySelectorAll('[data-obs-classification]')");
 const handlerEnd=html.indexOf("\ndocument.querySelectorAll('[data-obs-validation]')",handlerStart);
 assert.ok(helperStart>=0&&helperEnd>helperStart,'helper de edición no encontrado');
 assert.ok(handlerStart>=0&&handlerEnd>handlerStart,'manejador del selector no encontrado');
 const select={dataset:{obsClassification:id},value,onchange:null};
 let renders=0;
 const document={querySelectorAll(selector){return selector==="[data-obs-classification]"?[select]:[]}};
 const contexto={state,document,render(){renders++}};
 vm.runInNewContext(html.slice(helperStart,helperEnd)+'\n'+html.slice(handlerStart,handlerEnd),contexto);
 assert.equal(typeof select.onchange,'function');
 select.onchange();
 return {select,renders};
}

async function renderPreliminarDesdeInterfaz(state){
 const html=await readFile(htmlUrl,'utf8');
 const inicio=html.indexOf('function renderInformePreliminar(){');
 const fin=html.indexOf('\nfunction normalizarDato',inicio);
 assert.ok(inicio>=0&&fin>inicio,'render de informe preliminar no encontrado');
 const box={hidden:true,innerHTML:''};
 const render=vm.runInNewContext('('+html.slice(inicio,fin)+')',{state,$:id=>id==='preliminar'?box:null,escaparHTML:valor=>String(valor??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))});
 render();
 return box;
}

async function renderColeccionDesdeInterfaz(state,coleccion){
 const html=await readFile(htmlUrl,'utf8');
 const selector=coleccion==='observaciones'?'obsList':'factorList';
 const marcador="$('"+selector+"').innerHTML=";
 const inicio=html.indexOf(marcador);
 const fin=html.indexOf('\n',inicio);
 assert.ok(inicio>=0&&fin>inicio,'render de '+selector+' no encontrado');
 const elemento={innerHTML:''};
 const badgeStart=html.indexOf('function badge(');
 const badgeEnd=html.indexOf('\nfunction renderInformePreliminar',badgeStart);
 assert.ok(badgeStart>=0&&badgeEnd>badgeStart,'helper badge no encontrado');
 const escaparHTML=valor=>String(valor??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const badge=vm.runInNewContext('('+html.slice(badgeStart,badgeEnd)+')',{escaparHTML});
 vm.runInNewContext(html.slice(inicio,fin),{state,$:id=>id===selector?elemento:null,badge,escaparHTML,String});
 return elemento.innerHTML;
}

test('el informe muestra los cinco conteos de la última corrida y deja la respuesta cruda cerrada',async()=>{
 const corridaAnterior={agregadas:{observaciones:['anterior']},omitidas:[],indeterminadas:[],repetidasIndeterminadas:[],descartadasInvalidas:{cantidad:0},resultadoCrudo:{resumen:'anterior'}};
 const ultima={agregadas:{observaciones:['o1'],factores:['f1'],seguridad:[]},omitidas:[{id:'omitida'}],indeterminadas:[{id:'indeterminada'},{id:'indeterminada-2'}],repetidasIndeterminadas:[{id:'repetida'}],descartadasInvalidas:{cantidad:3},resultadoCrudo:{resumen:'respuesta <cruda>'}};
 const box=await renderPreliminarDesdeInterfaz({evidencias:[{id:'ev-1'}],aiAnalysis:{resumen:'análisis actual',observaciones:[],factores:[],metodos:[],datos_por_confirmar:[]},corridasIA:[corridaAnterior,ultima]});
 assert.equal(box.hidden,false);
 for(const contenido of ['Agregadas: 2','Omitidas: 1','Indeterminadas: 2','Repetidas indeterminadas: 1','Descartadas inválidas: 3'])assert.ok(box.innerHTML.includes(contenido),contenido+' debe mostrarse');
 assert.ok(box.innerHTML.includes('&lt;cruda&gt;'));
 assert.match(box.innerHTML,/<details><summary>Respuesta cruda de Gemini<\/summary>/);
 assert.doesNotMatch(box.innerHTML,/<details[^>]*\bopen\b/);
 assert.doesNotMatch(box.innerHTML,/Agregadas: 1/);
});

test('la corrida disponible muestra los cinco conteos en cero aunque falte análisis resumido',async()=>{
 const box=await renderPreliminarDesdeInterfaz({evidencias:[],aiAnalysis:null,corridasIA:[{agregadas:{observaciones:[],factores:[],seguridad:[]},omitidas:[],indeterminadas:[],repetidasIndeterminadas:[],descartadasInvalidas:{cantidad:0},resultadoCrudo:{resumen:'vacía'}}]});
 assert.equal(box.hidden,false);
 for(const contenido of ['Agregadas: 0','Omitidas: 0','Indeterminadas: 0','Repetidas indeterminadas: 0','Descartadas inválidas: 0'])assert.ok(box.innerHTML.includes(contenido),contenido+' debe mostrarse en cero');
});

test('el resumen de IA ignora colecciones mal formadas en vez de fallar al renderizar',async()=>{
 const box=await renderPreliminarDesdeInterfaz({evidencias:[{id:'ev-1'}],aiAnalysis:{resumen:'Respuesta parcial',observaciones:{texto:'x'},factores:null,metodos:'RULA',datos_por_confirmar:{dato:'x'}}});
 assert.equal(box.hidden,false);
 assert.ok(box.innerHTML.includes('No se propusieron observaciones.'));
 assert.ok(box.innerHTML.includes('Ninguno propuesto.'));
 assert.ok(box.innerHTML.includes('Ninguno indicado.'));
});

test('los registros sin antecedente mantienen su HTML y los sucesores muestran el ID rechazado',async()=>{
 const observacion={id:'obs-1',estadoValidacion:'PENDIENTE',descripcion:'Hallazgo',origen:'IA_VISUAL',clasificacion:'OBSERVADO'};
 const factor={id:'fac-1',estado:'PROPUESTA IA',codigo:'F',nombre:'Posturas forzadas',planilla:'Planilla A',descripcion:'Detalle'};
 const obsHtml=await renderColeccionDesdeInterfaz({observaciones:[observacion],factores:[factor]},'observaciones');
 const factorHtml=await renderColeccionDesdeInterfaz({observaciones:[observacion],factores:[factor]},'factores');
 assert.match(obsHtml,/<article class="item compact-review-item"><span class="badge pendiente">PENDIENTE<\/span> <b>Hallazgo<\/b>/);
 assert.match(obsHtml,/data-obs-validation="obs-1"/);
 assert.match(factorHtml,/<article class="item compact-review-item"><span class="badge propuesta">PROPUESTA IA<\/span> <b>F — Posturas forzadas<\/b>/);
 assert.match(factorHtml,/data-factor-state="fac-1"/);
 observacion.yaRechazado={id:'rechazo-obs'};
 factor.yaRechazado={id:'rechazo-factor'};
 const obsConAntecedente=await renderColeccionDesdeInterfaz({observaciones:[observacion],factores:[factor]},'observaciones');
 const factorConAntecedente=await renderColeccionDesdeInterfaz({observaciones:[observacion],factores:[factor]},'factores');
 assert.match(obsConAntecedente,/<span class="badge pendiente">Antecedente rechazado: rechazo-obs<\/span>/);
 assert.match(factorConAntecedente,/<span class="badge pendiente">Antecedente rechazado: rechazo-factor<\/span>/);
});

test('la edición de clasificación desde la interfaz conserva originales y registra MODIFICADO sin pisar decisiones',async()=>{
 const ai={id:'ai-1',origen:'IA_VISUAL',descripcion:'Flexión del tronco',clasificacion:'OBSERVADO',estadoValidacion:'PENDIENTE',clasificacionOriginalIA:'OBSERVADO',descripcionOriginalIA:'Flexión del tronco',yaRechazado:{id:'rechazo-1'},evidencias:['ev-1']};
 const confirmada={id:'ai-confirmada',origen:'IA_VISUAL',descripcion:'Brazo elevado',clasificacion:'ESTIMADO',estadoValidacion:'CONFIRMADO',evidencias:['ev-1']};
 const manual={id:'manual',origen:'PROFESIONAL',descripcion:'Apoyo alternado',clasificacion:'OBSERVADO',estadoValidacion:'CONFIRMADO'};
 const state={observaciones:[ai,confirmada,manual]};
 const first=await cambiarClasificacionDesdeInterfaz(state,'ai-1','ESTIMADO');
 assert.equal(ai.clasificacion,'ESTIMADO');
 assert.equal(ai.clasificacionOriginalIA,'OBSERVADO');
 assert.equal(ai.descripcionOriginalIA,'Flexión del tronco');
 assert.deepEqual(ai.yaRechazado,{id:'rechazo-1'});
 assert.equal(ai.estadoValidacion,'MODIFICADO');
 assert.equal(first.renders,1);
 await cambiarClasificacionDesdeInterfaz(state,'ai-1','NO_DETERMINABLE');
 assert.equal(ai.clasificacion,'NO_DETERMINABLE');
 assert.equal(ai.clasificacionOriginalIA,'OBSERVADO');
 assert.equal(ai.descripcionOriginalIA,'Flexión del tronco');
 assert.deepEqual(ai.yaRechazado,{id:'rechazo-1'});
 assert.equal(ai.estadoValidacion,'MODIFICADO');
 await cambiarClasificacionDesdeInterfaz(state,'ai-confirmada','NO_DETERMINABLE');
 assert.equal(confirmada.estadoValidacion,'MODIFICADO');
 assert.notEqual(confirmada.estadoValidacion,'PENDIENTE');
 assert.equal(confirmada.clasificacionOriginalIA,'ESTIMADO');
 assert.equal(confirmada.descripcionOriginalIA,'Brazo elevado');
 await cambiarClasificacionDesdeInterfaz(state,'manual','ESTIMADO');
 assert.equal(manual.estadoValidacion,'CONFIRMADO');
 assert.equal(manual.clasificacionOriginalIA,undefined);
});

test('seleccionar la clasificación ya vigente no crea una edición profesional',async()=>{
 const ai={id:'ai-sin-cambio',origen:'IA_VISUAL',descripcion:'Cuello flexionado',clasificacion:'OBSERVADO',estadoValidacion:'PENDIENTE'};
 const state={observaciones:[ai]};
 const original=structuredClone(ai);
 const result=await cambiarClasificacionDesdeInterfaz(state,ai.id,'OBSERVADO');
 assert.equal(result.renders,0);
 assert.deepEqual(ai,original);
});

test('una observación editada por el selector se reconcilia con su par original sin duplicarse',async()=>{
 const ai={id:'ai-editada',origen:'IA_VISUAL',descripcion:'Tronco inclinado',clasificacion:'OBSERVADO',estadoValidacion:'PENDIENTE',evidencias:['ev-1']};
 const state={evidencias:[{id:'ev-1'}],observaciones:[ai],factores:[],seguridad:[],corridasIA:[]};
 await cambiarClasificacionDesdeInterfaz(state,ai.id,'ESTIMADO');
 const respuesta={resumen:'controlado',observaciones:[{texto:'Tronco inclinado',estado:'OBSERVADO',evidencias:['E1']}],factores:[],seguridad:[],metodos:[],datos_por_confirmar:[]};
 const corrida=reconciliarResultadoIA(state,respuesta,{evidenciasPorEtiqueta:[{etiqueta:'E1',id:'ev-1'}],idFactory:(()=>{let n=0;return()=> 'nuevo-id-'+(++n)})(),ahora:()=> '2026-10-16T12:00:00Z'});
 assert.equal(state.observaciones.length,1);
 assert.equal(corrida.agregadas.observaciones.length,0);
 assert.equal(corrida.indeterminadas.length,1);
 assert.deepEqual(corrida.indeterminadas[0].registrosNoComparables,['ai-editada']);
 assert.equal(ai.estadoValidacion,'MODIFICADO');
 assert.equal(ai.clasificacion,'ESTIMADO');
 assert.equal(ai.clasificacionOriginalIA,'OBSERVADO');
});
async function eliminarEvidenciaDesdeInterfaz(state,id){
 const html=await readFile(htmlUrl,'utf8');
 const helperStart=html.indexOf('function actualizarReferenciasTrasEliminarEvidencia(');
 const helperEnd=html.indexOf('\nfunction render(){',helperStart);
 const handlerStart=html.indexOf("document.querySelectorAll('[data-delete-evidence]')");
 const handlerEnd=html.indexOf("\ndocument.querySelectorAll('[data-delete-exposure]')",handlerStart);
 assert.ok(helperStart>=0&&helperEnd>helperStart,'helper H2 no encontrado');
 assert.ok(handlerStart>=0&&handlerEnd>handlerStart,'manejador H2 no encontrado');
 const button={dataset:{deleteEvidence:id},onclick:null};
 const document={querySelectorAll(selector){return selector==="[data-delete-evidence]"?[button]:[]}};
 const eliminadas=[];
 const contexto={state,document,aiImageCache:{delete(value){eliminadas.push(value)}},confirm:()=>true,URL:{revokeObjectURL(){}},render(){}};
 vm.runInNewContext(html.slice(helperStart,helperEnd)+'\n'+html.slice(handlerStart,handlerEnd),contexto);
 assert.equal(typeof button.onclick,'function');
 button.onclick();
 return eliminadas;
}

test('eliminar una evidencia retira sus vínculos sin perder decisiones profesionales ni otras evidencias',async()=>{
 const ev1={id:'ev-1',previewUrl:'blob:ev1'},ev2={id:'ev-2'};
 const obsPendingMulti={id:'obs-pending-multi',origen:'IA_VISUAL',descripcion:'Pendiente con dos fotos',clasificacion:'OBSERVADO',estadoValidacion:'PENDIENTE',evidencias:['ev-1','ev-2']};
 const obsConfirmed={id:'obs-confirmada',origen:'PROFESIONAL',descripcion:'Hallazgo confirmado',clasificacion:'ESTIMADO',estadoValidacion:'CONFIRMADO',evidencias:['ev-1']};
 const obsModified={id:'obs-modificada',origen:'IA_VISUAL',descripcion:'Hallazgo editado',clasificacion:'NO_DETERMINABLE',estadoValidacion:'MODIFICADO',evidencias:['ev-1']};
 const obsPendingSolo={id:'obs-pendiente-sola',origen:'IA_VISUAL',descripcion:'Propuesta sin respaldo',clasificacion:'OBSERVADO',estadoValidacion:'PENDIENTE',evidencias:['ev-1']};
 const obsProfessionalPending={id:'obs-manual',origen:'PROFESIONAL',descripcion:'Registro manual',clasificacion:'OBSERVADO',estadoValidacion:'PENDIENTE',evidencias:['ev-1']};
 const factorProposalMulti={id:'factor-pendiente-multi',origen:'IA_VISUAL',codigo:'F',estado:'PROPUESTA IA',evidencias:['ev-1','ev-2']};
 const factorProposalSolo={id:'factor-pendiente-solo',origen:'IA_VISUAL',codigo:'E',estado:'PROPUESTA IA',evidencias:['ev-1']};
 const factorConfirmed={id:'factor-confirmado',origen:'IA_VISUAL',codigo:'F',estado:'CONFIRMADO POR PROFESIONAL',evidencias:['ev-1']};
 const alertIA={id:'alerta-ia',origen:'IA_VISUAL',descripcion:'Alerta sin respaldo',estado:'ALERTA DE SEGURIDAD',evidencias:['ev-1']};
 const alertIAMulti={id:'alerta-ia-multi',origen:'IA_VISUAL',descripcion:'Alerta IA con dos fotos',estado:'ALERTA DE SEGURIDAD',evidencias:['ev-1','ev-2']};
 const alertManual={id:'alerta-manual',origen:'PROFESIONAL',descripcion:'Alerta manual',estado:'OBSERVADO',evidencias:['ev-1']};
 const state={evidencias:[ev1,ev2],observaciones:[obsPendingMulti,obsConfirmed,obsModified,obsPendingSolo,obsProfessionalPending],factores:[factorProposalMulti,factorProposalSolo,factorConfirmed],seguridad:[alertIA,alertIAMulti,alertManual],aiAnalysis:{resumen:'previo'}};
 const borradas=await eliminarEvidenciaDesdeInterfaz(state,'ev-1');
 assert.deepEqual(borradas,['ev-1']);
 assert.deepEqual(state.evidencias.map(x=>x.id),['ev-2']);
 assert.equal(state.observaciones.some(x=>x.id===obsPendingSolo.id),false);
 const pending=state.observaciones.find(x=>x.id===obsPendingMulti.id);
 assert.deepEqual(Array.from(pending.evidencias),['ev-2']);assert.deepEqual(Array.from(pending.evidenciasEliminadas),['ev-1']);assert.equal(pending.sinEvidenciaVigente,false);
 const confirmed=state.observaciones.find(x=>x.id===obsConfirmed.id);
 assert.equal(confirmed.descripcion,'Hallazgo confirmado');assert.equal(confirmed.clasificacion,'ESTIMADO');assert.equal(confirmed.estadoValidacion,'CONFIRMADO');
 assert.deepEqual(Array.from(confirmed.evidencias),[]);assert.deepEqual(Array.from(confirmed.evidenciasEliminadas),['ev-1']);assert.equal(confirmed.sinEvidenciaVigente,true);
 const modified=state.observaciones.find(x=>x.id===obsModified.id);
 assert.equal(modified.estadoValidacion,'MODIFICADO');assert.equal(modified.clasificacion,'NO_DETERMINABLE');assert.deepEqual(Array.from(modified.evidencias),[]);assert.equal(modified.sinEvidenciaVigente,true);
 const manual=state.observaciones.find(x=>x.id===obsProfessionalPending.id);
 assert.ok(manual);assert.equal(manual.descripcion,'Registro manual');assert.equal(manual.estadoValidacion,'PENDIENTE');assert.deepEqual(Array.from(manual.evidenciasEliminadas),['ev-1']);assert.equal(manual.sinEvidenciaVigente,true);
 const factorMulti=state.factores.find(x=>x.id===factorProposalMulti.id);
 assert.ok(factorMulti);assert.deepEqual(Array.from(factorMulti.evidencias),['ev-2']);assert.deepEqual(Array.from(factorMulti.evidenciasEliminadas),['ev-1']);assert.equal(factorMulti.sinEvidenciaVigente,false);
 assert.equal(state.factores.some(x=>x.id===factorProposalSolo.id),false);
 const factConfirmed=state.factores.find(x=>x.id===factorConfirmed.id);
 assert.equal(factConfirmed.estado,'CONFIRMADO POR PROFESIONAL');assert.deepEqual(Array.from(factConfirmed.evidencias),[]);assert.equal(factConfirmed.sinEvidenciaVigente,true);
 assert.equal(state.seguridad.some(x=>x.id===alertIA.id),false);
 const alertaMulti=state.seguridad.find(x=>x.id===alertIAMulti.id);
 assert.ok(alertaMulti);assert.deepEqual(Array.from(alertaMulti.evidencias),['ev-2']);assert.deepEqual(Array.from(alertaMulti.evidenciasEliminadas),['ev-1']);assert.equal(alertaMulti.sinEvidenciaVigente,false);
 const alertaProfesional=state.seguridad.find(x=>x.id===alertManual.id);
 assert.ok(alertaProfesional);assert.equal(alertaProfesional.descripcion,'Alerta manual');assert.equal(alertaProfesional.estado,'OBSERVADO');
 assert.deepEqual(Array.from(alertaProfesional.evidencias),[]);assert.deepEqual(Array.from(alertaProfesional.evidenciasEliminadas),['ev-1']);assert.equal(alertaProfesional.sinEvidenciaVigente,true);
 assert.equal(state.aiAnalysis,null);
});
