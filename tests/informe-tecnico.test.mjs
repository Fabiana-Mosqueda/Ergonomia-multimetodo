import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {File} from 'node:buffer';
import {generarInformeTecnicoHTML,prepararImagenesInforme} from '../app/informeTecnico.js';

const indexHTML=readFileSync(new URL('../app/index.html',import.meta.url),'utf8');

function extractFunction(source,startMarker,endMarker){
  const start=source.indexOf(startMarker);
  const end=source.indexOf(endMarker,start);
  assert.notEqual(start,-1,`no se encontró ${startMarker}`);
  assert.notEqual(end,-1,`no se encontró ${endMarker}`);
  return source.slice(start,end);
}

// En navegadores structuredClone conserva File (nombre incluido); Node lo degrada a Blob.
// La interfaz corre en el navegador, así que la prueba emula esa semántica.
function clonarComoNavegador(value){
  const files=[];
  const marcar=v=>{
    if(v instanceof File){files.push(v);return {__fileIndex:files.length-1};}
    if(v instanceof Blob||v===null||typeof v!=='object')return v;
    if(Array.isArray(v))return v.map(marcar);
    return Object.fromEntries(Object.entries(v).map(([k,x])=>[k,marcar(x)]));
  };
  const restaurar=v=>{
    if(v===null||typeof v!=='object'||v instanceof Blob)return v;
    if(Array.isArray(v))return v.map(restaurar);
    if(Object.keys(v).length===1&&Number.isInteger(v.__fileIndex)){
      const f=files[v.__fileIndex];
      return new File([f],f.name,{type:f.type,lastModified:f.lastModified});
    }
    return Object.fromEntries(Object.entries(v).map(([k,x])=>[k,restaurar(x)]));
  };
  return restaurar(structuredClone(marcar(value)));
}

function crearStateInforme(){
  return {
    id:'case-report-1',creadoEn:'2026-10-01T00:00:00.000Z',actualizadoEn:'anterior',
    caso:'Nombre anterior',tarea:'Tarea anterior',contexto:'Contexto anterior',
    evidencias:[{
      id:'ev1',descripcion:'E1',archivoNombre:'foto-original.jpg',mime:'image/jpeg',archivoSize:9,
      archivoOriginal:new Blob(['original-bytes'],{type:'image/jpeg'}),
      archivoPreparado:new File(['prepared-bytes'],'foto-preparada.jpg',{type:'image/jpeg'})
    }],
    estimacionesPosturales:[],posturasConfirmadas:[],datos:[],observaciones:[],exposiciones:[],factores:[],medidas:[],intentosNIOSH:[],accionesCorrectivas:[],
    resultados:[{id:'snapshot-1',metodo:{id:'REBA',nombre:'REBA'},fecha:'2026-10-01',resultado:{valorPrincipal:7},metadata:{evidenciaId:'ev1'}}]
  };
}

function crearHarnessInforme({state=crearStateInforme(),saveCase=async snapshot=>({id:snapshot.id,nombre:snapshot.caso}),generate=generarInformeTecnicoHTML,prepareImages=prepararImagenesInforme,clickError=null}={}){
  const events=[],generatedStates=[],objectURLs=new Map();
  const button={disabled:false,textContent:'Descargar informe técnico del caso',attributes:new Map(),getAttribute(name){return this.attributes.has(name)?this.attributes.get(name):null},setAttribute(name,value){this.attributes.set(name,value)},removeAttribute(name){this.attributes.delete(name)}};
  const status={textContent:''},savedCases={value:''};
  const fields={caso:{value:'Caso actualizado desde el formulario'},tarea:{value:'Tarea visible actualizada'},contexto:{value:'Contexto visible actualizado'},empresa:{value:'Empresa actualizada'},cuit:{value:'30-12345678-9'},sector:{value:'Sector actualizado'},trabajador:{value:'Persona evaluada'},profesional:{value:'Profesional actuante'},matricula:{value:'M-123'}};
  const link={href:'',download:'',click(){events.push('download');if(clickError)throw clickError}};
  const lookup={technicalReportBtn:button,technicalReportStatus:status,savedCases,...fields};
  const context={
    state,autosaveTimer:41,
    $(id){assert.ok(lookup[id],`selector inesperado: ${id}`);return lookup[id]},
    clearTimeout(id){events.push(`clear-timeout:${id}`)},
    encolarOperacionPersistencia(operation){events.push('queued');return Promise.resolve().then(operation)},
    persistenciaCaso:{saveCase(snapshot){events.push('save-start');return Promise.resolve().then(()=>saveCase(snapshot,events)).then(result=>{events.push('save-confirmed');return result})}},
    async actualizarCasosGuardados(){events.push('refresh-cases')},
    async prepararImagenesInforme(evidences){events.push('prepare-images');return prepareImages(evidences)},
    generarInformeTecnicoHTML(snapshot,options){generatedStates.push(snapshot);events.push('generate');return generate(snapshot,options)},
    structuredClone:clonarComoNavegador,
    Blob,
    File,
    URL:{createObjectURL(blob){const url=`blob:report-${objectURLs.size+1}`;objectURLs.set(url,blob);events.push('create-url');return url},revokeObjectURL(url){events.push(`revoke:${url}`)}},
    document:{createElement(name){assert.equal(name,'a');events.push('create-link');return link}},
    setTimeout(callback,delay){events.push(`schedule-revoke:${delay}`);return 1}
  };
  const updateFields=extractFunction(indexHTML,'function actualizarCamposCaso(){','\nfunction estadoPersistencia(');
  const reportHandler=extractFunction(indexHTML,'async function descargarInformeTecnico(){','\n$(\'technicalReportBtn\').onclick=descargarInformeTecnico;');
  runInNewContext(`${updateFields}\n${reportHandler}\nglobalThis.__descargarInformeTecnico=descargarInformeTecnico;`,context);
  return {state,events,generatedStates,objectURLs,button,status,savedCases,link,run:()=>context.__descargarInformeTecnico()};
}

test('genera informe local con evidencias, estimaciones, confirmaciones y resultados existentes',()=>{
  const state={
    caso:'Caso limpieza',tarea:'Traslado',contexto:'Turno mañana',
    evidencias:[{id:'ev1',descripcion:'E1',archivoNombre:'foto-1.jpg',archivoSize:1200}],
    estimacionesPosturales:[{evidenciaId:'ev1',status:'DETECTED',metodo:'MediaPipe',angulos:[{key:'tronco',valor:42.5,unidad:'°',referenciaGeometrica:'hombro-cadera',visibilidadMinima:0.8,estadoRevision:'PENDIENTE_REVISION'}]}],
    posturasConfirmadas:[{id:'p1',evidenciaId:'ev1',descripcion:'Flexión',estado:'CONFIRMADA',segmentos:{tronco:{segmento:'tronco',angulo:40,estado:'CONFIRMADA',referencia:'VERTICAL'}}}],
    datos:[{metodo:'REBA',nombre:'Tronco',variable:'reba.tronco.angulo',valor:40,unidad:'°',confirmado:true,confirmadoPor:'PROFESIONAL',evidencias:['ev1'],posturaId:'p1'}],
    resultados:[{metodo:{id:'REBA',nombre:'REBA'},resultado:{valorPrincipal:7,nivelRiesgo:'medio',accion:'investigar',detalle:{scoreA:4}},fecha:'fecha',metadata:{posturaId:'p1',evidenciaId:'ev1'}}],
    observaciones:[],exposiciones:[],factores:[],medidas:[],intentosNIOSH:[]
  };
  const html=generarInformeTecnicoHTML(state);
  assert.match(html,/Informe técnico de evaluación ergonómica/);
  assert.match(html,/foto-1\.jpg/);
  assert.match(html,/estimaciones geométricas, no mediciones/i);
  assert.match(html,/PROFESIONAL/);
  assert.match(html,/REBA/);
  assert.match(html,/scoreA/);
  assert.match(html,/no es certificación ni dictamen automático/);
  assert.equal(state.resultados[0].resultado.valorPrincipal,7,'la generación no muta ni recalcula el snapshot');
});

test('el informe conserva condiciones seleccionadas y trazabilidad de ángulos del cálculo directo',()=>{
  const state=crearStateInforme();
  state.resultados=[{id:'eval-directa',metodo:{id:'RULA',nombre:'RULA'},fecha:'2026-11-07',resultado:{valorPrincipal:5,nivelAccion:3,interpretacion:{title:'Investigar y actuar pronto',desc:'Cambios en corto plazo'}},metadata:{
    evidenciaId:'ev1',condicionesDirectas:{side:'AMBOS',armSense:'FLEXION',neckSense:'FLEXION',trunkSense:'EXTENSION',legs:'BILATERAL_SIMETRICO',activity:'REPETITIVA',force:'2_10',coupling:'BUENO'},sentidosPorDefecto:{cuello:true,tronco:false},
    supuestosMetodo:['Cuello y tronco en flexión'],angulos2D:[{key:'rula.tronco.angulo',label:'Tronco',valor:18.2,unidad:'°',metodo:'MEDIAPIPE_POSE_2D',versionMetodo:'1.0',visibilidadMinima:.8,estadoRevision:'REVISION_CONFIRMADA_2D'}]
  }}];
  const html=generarInformeTecnicoHTML(state);
  assert.match(html,/Condiciones profesionales y ángulos 2D asociados/);
  assert.match(html,/Ambos lados/);
  assert.match(html,/Sentido del cuello: Flexión/);
  assert.match(html,/Sentido del tronco: Extensión/);
  assert.match(html,/La foto no permite saber el sentido; confirmalo mirando la imagen/);
  assert.match(html,/Bilateral simétrico/);
  assert.match(html,/Cuello y tronco en flexión/);
  assert.match(html,/MEDIAPIPE_POSE_2D/);
  state.resultados[0].metadata.sentidosPorDefecto={cuello:false,tronco:false};
  const reviewedHtml=generarInformeTecnicoHTML(state);
  assert.doesNotMatch(reviewedHtml,/La foto no permite saber el sentido; confirmalo mirando la imagen/);
});

test('el informe presenta RWL y LI redondeados junto con su categoría de riesgo NIOSH',()=>{
 const state=crearStateInforme();
 state.resultados=[{id:'niosh-1',metodo:{id:'NIOSH_LEVANTAMIENTO',nombre:'NIOSH'},fecha:'2026-11-09',resultado:{aplicable:true,valorPrincipal:.4,detalle:{RWL:19.84,LI:.4}},metadata:{evidenciaId:'ev1',evidenciasIds:[],ajustes:[],supuestos:[],angulos:[]}}];
 const html=generarInformeTecnicoHTML(state);
 assert.match(html,/LPR\/RWL\): 19\.84 kg/);
 assert.match(html,/LI\): 0\.40/);
 assert.match(html,/Riesgo bajo\/aceptable/);
});

test('el informe NIOSH compuesto muestra CLI, STLI por subtarea y multiplicador crítico',()=>{
 const state=crearStateInforme();
 state.resultados=[{id:'cli-1',metodo:{id:'NIOSH_LEVANTAMIENTO',nombre:'NIOSH'},fecha:'2026-11-10',resultado:{aplicable:true,valorPrincipal:1.2,detalle:{CLI:1.2,tareaCritica:2,tareas:[{indiceOriginal:2,entrada:{nombre:'Nivel alto'},FIRWL:20,FILI:1.1,STRWL:18,STLI:1.22,resultado:{detalle:{LC:23,HM:.63,VM:.9,DM:.95,AM:1,FM:.8,CM:1,H:40,V:90,D:55,A:0,F:2,coupling:'Bueno'}}}]}},metadata:{evidenciasIds:[],ajustes:[],supuestos:[],angulos:[]}}];
 const html=generarInformeTecnicoHTML(state);
 assert.match(html,/NIOSH compuesto — CLI:<\/b> 1\.20/);
 assert.match(html,/STLI 1\.22/);
 assert.match(html,/FIRWL 20\.00 kg/);
 assert.match(html,/<b>HM<\/b> 0\.63/);
 assert.match(html,/Cuello de botella:<\/b> HM = 0\.63/);
 assert.match(html,/Acercar la carga al cuerpo \/ reducir H/);
});

test('escapa texto de entrada y no inserta HTML activo en el informe',()=>{
  const html=generarInformeTecnicoHTML({caso:'<script>alert(1)</script>',evidencias:[],estimacionesPosturales:[],posturasConfirmadas:[],datos:[],resultados:[],observaciones:[],exposiciones:[],factores:[],medidas:[],intentosNIOSH:[]});
  assert.match(html,/&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.doesNotMatch(html,/<script>alert\(1\)<\/script>/);
});

test('el informe compara snapshots vinculados e incluye acción sin recalcular resultados',()=>{
  const state={
    id:'case-1',caso:'Seguimiento cesta',tarea:'Traslado',evidencias:[{id:'ev1',descripcion:'E1'},{id:'ev2',descripcion:'E2'}],
    posturasConfirmadas:[{id:'p1',evidenciaId:'ev1'}],estimacionesPosturales:[],datos:[],observaciones:[],exposiciones:[],factores:[],medidas:[],intentosNIOSH:[],
    accionesCorrectivas:[{id:'a1',descripcion:'Elevar la cesta',estado:'IMPLEMENTADA',fechaRegistro:'2026-10-10',fechaImplementacion:'2026-10-20',responsable:'Área',evaluacionBaseId:'eval-1',evidencias:['ev1']}],
    resultados:[
      {id:'eval-1',metodo:{id:'REBA',nombre:'REBA'},fecha:'2026-10-01',resultado:{valorPrincipal:8,detalle:{scoreA:5}},metadata:{evidenciaId:'ev1',posturaId:'p1'}},
      {id:'eval-2',metodo:{id:'REBA',nombre:'REBA'},fecha:'2026-10-21',resultado:{valorPrincipal:5,detalle:{scoreA:3}},metadata:{evaluacionBaseId:'eval-1',accionCorrectivaId:'a1',evidenciaId:'ev2',posturaId:'p1'}}
    ]
  };
  const before=structuredClone(state.resultados);
  const html=generarInformeTecnicoHTML(state);
  assert.match(html,/Evaluaciones históricas/);
  assert.match(html,/Acciones correctivas/);
  assert.match(html,/Comparación antes\/después/);
  assert.match(html,/Elevar la cesta/);
  assert.match(html,/Ciclo preventivo/);
  assert.match(html,/Antes:<\/b> 8\/15/);
  assert.match(html,/Después:<\/b> 5\/15/);
  assert.match(html,/Reducción de puntaje: -3\.00/);
  assert.match(html,/responsable: Área; estado: IMPLEMENTADA/);
  assert.match(html,/eval-1/);
  assert.match(html,/eval-2/);
  assert.deepEqual(state.resultados,before,'el informe solo usa snapshots existentes y no los recalcula ni muta');
});

test('incorpora el Blob original como data URI en la evidencia correcta sin mutar caso ni snapshots',async()=>{
  const state=crearStateInforme(),original=state.evidencias[0].archivoOriginal,before=structuredClone(state.resultados);
  const images=await prepararImagenesInforme(state.evidencias);
  const html=generarInformeTecnicoHTML(state,{imagenesPorEvidencia:images});
  assert.match(html,/id="fotografia-evidencia-1"/);
  assert.match(html,/src="data:image\/jpeg;base64,b3JpZ2luYWwtYnl0ZXM="/);
  assert.match(html,/alt="Fotografía de E1"/);
  assert.match(html,/foto-original\.jpg · image\/jpeg/);
  assert.doesNotMatch(html,/src="blob:/);
  assert.strictEqual(state.evidencias[0].archivoOriginal,original);
  assert.deepEqual(state.resultados,before);
});

test('no incorpora fotografías duplicadas y mantiene enlaces desde cada evidencia',async()=>{
  const photoA=new Blob(['same-photo'],{type:'image/jpeg'}),photoB=new Blob(['same-photo'],{type:'image/jpeg'});
  const evidencias=[
    {id:'ev-a',descripcion:'E1',tipo:'Fotografía',archivoNombre:'e1.jpg',mime:'image/jpeg',archivoOriginal:photoA},
    {id:'ev-b',descripcion:'E2',tipo:'Fotografía',archivoNombre:'e2.jpg',mime:'image/jpeg',archivoOriginal:photoB}
  ];
  const images=await prepararImagenesInforme(evidencias);
  const html=generarInformeTecnicoHTML({caso:'Duplicado',evidencias},{imagenesPorEvidencia:images});
  assert.equal(images.get(evidencias[1]).kind,'duplicate');
  assert.equal((html.match(/src="data:image\/jpeg;base64,/g)||[]).length,1);
  assert.match(html,/Fotografía idéntica ya incorporada en la evidencia «E1»/);
  assert.match(html,/href="#fotografia-evidencia-1"/);
  assert.match(html,/e2\.jpg/);
});

test('evidencias sin fotografía siguen visibles sin depender de URLs temporales',async()=>{
  const evidence={id:'documento-1',descripcion:'Registro documental',tipo:'Documento',archivoNombre:'registro.pdf',mime:'application/pdf',archivoOriginal:new Blob(['documento'],{type:'application/pdf'})};
  const images=await prepararImagenesInforme([evidence]);
  const html=generarInformeTecnicoHTML({evidencias:[evidence]},{imagenesPorEvidencia:images});
  assert.equal(images.has(evidence),false);
  assert.match(html,/Registro documental/);
  assert.match(html,/registro\.pdf/);
  assert.doesNotMatch(html,/<img\b/);
  assert.doesNotMatch(html,/blob:/);
});

test('una imagen ilegible, binario ausente o ID ambiguo no impide el informe ni asocia fotos incorrectamente',async()=>{
  const valid={id:'valid-1',descripcion:'E1 válida',tipo:'Fotografía',archivoNombre:'valida.jpg',mime:'image/jpeg',archivoOriginal:new Blob(['ok'],{type:'image/jpeg'})};
  const brokenBlob=new Blob(['broken'],{type:'image/png'});
  brokenBlob.arrayBuffer=async()=>{throw new Error('lectura bloqueada')};
  const broken={id:'broken-1',descripcion:'E2 ilegible',tipo:'Fotografía',archivoNombre:'ilegible.png',mime:'image/png',archivoOriginal:brokenBlob};
  const missing={id:'missing-1',descripcion:'E3 sin original',tipo:'Fotografía',archivoNombre:'faltante.jpg',mime:'image/jpeg',archivoSize:10};
  const duplicateA={id:'duplicate-id',descripcion:'E4 ambigua A',tipo:'Fotografía',archivoNombre:'ambigua-a.jpg',mime:'image/jpeg',archivoOriginal:new Blob(['a'],{type:'image/jpeg'})};
  const duplicateB={id:'duplicate-id',descripcion:'E5 ambigua B',tipo:'Fotografía',archivoNombre:'ambigua-b.jpg',mime:'image/jpeg',archivoOriginal:new Blob(['b'],{type:'image/jpeg'})};
  const evidencias=[valid,broken,missing,duplicateA,duplicateB];
  const images=await prepararImagenesInforme(evidencias);
  const html=generarInformeTecnicoHTML({caso:'Informe parcial',evidencias},{imagenesPorEvidencia:images});
  assert.equal((html.match(/<img\b/g)||[]).length,1);
  assert.match(html,/valida\.jpg/);
  assert.match(html,/No se pudo leer el archivo original: lectura bloqueada/);
  assert.match(html,/No está disponible el archivo binario original/);
  assert.match(html,/identificador de evidencia está duplicado/);
  assert.match(html,/Informe parcial/);
});

test('espera saveCase y genera/descarga desde la misma copia estable con campos y Blob/File conservados',async()=>{
  const state=crearStateInforme(),originalResultados=structuredClone(state.resultados);
  let resolveSave,savedState;
  const savePromise=new Promise(resolve=>{resolveSave=resolve});
  const h=crearHarnessInforme({state,saveCase(snapshot){savedState=snapshot;return savePromise}});
  const operation=h.run();
  await new Promise(resolve=>setImmediate(resolve));

  assert.ok(savedState,'saveCase recibió una copia del caso');
  assert.notStrictEqual(savedState,state,'la copia guardada no comparte el objeto mutable original');
  assert.equal(savedState.caso,'Caso actualizado desde el formulario');
  assert.equal(savedState.tarea,'Tarea visible actualizada');
  assert.equal(savedState.contexto,'Contexto visible actualizado');
  assert.equal(await savedState.evidencias[0].archivoOriginal.text(),'original-bytes');
  assert.equal(savedState.evidencias[0].archivoOriginal.type,'image/jpeg');
  assert.ok(savedState.evidencias[0].archivoPreparado instanceof Blob,'el archivo preparado se conserva como Blob');
  assert.ok(savedState.evidencias[0].archivoPreparado instanceof File,'se conserva también el tipo File');
  assert.equal(savedState.evidencias[0].archivoPreparado.name,'foto-preparada.jpg');
  assert.equal(await savedState.evidencias[0].archivoPreparado.text(),'prepared-bytes');
  assert.equal(h.generatedStates.length,0,'no genera el informe mientras saveCase sigue pendiente');
  assert.ok(!h.events.includes('prepare-images'),'tampoco empieza a leer fotos antes de confirmar el guardado');
  assert.ok(!h.events.includes('download'),'no descarga mientras saveCase sigue pendiente');
  assert.equal(h.button.disabled,true);
  assert.equal(h.button.getAttribute('aria-busy'),'true');

  state.caso='Cambio concurrente no guardado';
  state.evidencias[0].archivoOriginal=new Blob(['replacement-bytes'],{type:'image/png'});
  state.resultados[0].resultado.valorPrincipal=99;
  resolveSave({id:savedState.id,nombre:savedState.caso});
  const result=await operation;

  assert.equal(h.generatedStates.length,1);
  assert.strictEqual(h.generatedStates[0],savedState,'el generador recibe exactamente el objeto pasado a saveCase');
  const downloadedBlob=h.objectURLs.get(h.link.href);
  assert.ok(downloadedBlob instanceof Blob,'la descarga contiene el HTML generado');
  const downloadedHTML=await downloadedBlob.text();
  assert.match(downloadedHTML,/Caso actualizado desde el formulario/);
  assert.match(downloadedHTML,/Tarea visible actualizada/);
  assert.match(downloadedHTML,/src="data:image\/jpeg;base64,b3JpZ2luYWwtYnl0ZXM="/,'la imagen procede del Blob de la copia guardada');
  assert.equal(savedState.caso,'Caso actualizado desde el formulario');
  assert.equal(savedState.resultados[0].resultado.valorPrincipal,7,'el snapshot histórico no se recalcula ni cambia');
  assert.deepEqual(savedState.resultados,originalResultados);
  assert.equal(await savedState.evidencias[0].archivoOriginal.text(),'original-bytes');
  assert.ok(h.events.indexOf('save-confirmed')<h.events.indexOf('generate'));
  assert.ok(h.events.indexOf('generate')<h.events.indexOf('download'));
  assert.equal(result.reportState,savedState);
  assert.equal(h.savedCases.value,savedState.id);
  assert.equal(h.status.textContent,'Descarga iniciada para el informe del caso guardado «'+savedState.caso+'».');
  assert.equal(h.button.disabled,false);
  assert.equal(h.button.textContent,'Descargar informe técnico del caso');
  assert.equal(h.button.getAttribute('aria-busy'),null);
});

test('si saveCase falla genera el informe igual con una foto real y avisa que el caso no se guardó',async()=>{
  const state=crearStateInforme();
  const h=crearHarnessInforme({state,saveCase:async()=>{throw new Error('IndexedDB rechazó la transacción')}});
  const result=await h.run();
  assert.equal(result.saved,null);
  assert.equal(h.generatedStates.length,1);
  assert.ok(h.events.includes('download'));
  const html=await h.objectURLs.get(h.link.href).text();
  assert.match(html,/src="data:image\/jpeg;base64,b3JpZ2luYWwtYnl0ZXM="/);
  assert.match(h.status.textContent,/El caso no se pudo guardar/);
  assert.match(h.status.textContent,/informe con el estado actual/);
  assert.match(h.status.textContent,/IndexedDB rechazó la transacción/);
  assert.equal(h.button.disabled,false);
  assert.equal(h.button.textContent,'Descargar informe técnico del caso');
  assert.equal(h.button.getAttribute('aria-busy'),null);
});

test('restaura el botón y libera la URL si falla la descarga después de guardar',async()=>{
  const h=crearHarnessInforme({clickError:new Error('Descarga bloqueada')});
  const result=await h.run();
  assert.equal(result,null);
  assert.equal(h.events.filter(event=>event==='download').length,1,'la descarga se intentó después del guardado');
  assert.ok(h.events.some(event=>event.startsWith('revoke:blob:report-')),'libera la URL creada si falla la descarga');
  assert.match(h.status.textContent,/El caso quedó guardado, pero no se pudo generar o descargar el informe/);
  assert.match(h.status.textContent,/Descarga bloqueada/);
  assert.equal(h.button.disabled,false);
  assert.equal(h.button.textContent,'Descargar informe técnico del caso');
  assert.equal(h.button.getAttribute('aria-busy'),null);
});

test('el informe marca estimaciones 2D a menos de cinco grados de cortes ambiguos',()=>{
  const html=generarInformeTecnicoHTML({caso:'Cortes',evidencias:[],estimacionesPosturales:[],posturasConfirmadas:[],datos:[],observaciones:[],exposiciones:[],factores:[],medidas:[],intentosNIOSH:[],resultados:[{
    id:'eval-cut',metodo:{id:'RULA',nombre:'RULA'},resultado:{valorPrincipal:4},metadata:{angulos2D:[{key:'rula.ua.izq.angulo',valor:42,unidad:'°',metodo:'MEDIAPIPE_POSE_2D_GEOMETRY',versionMetodo:'1.1'}]}
  }]});
  assert.match(html,/corte RULA de 45° \(límite ambiguo\)/);
  assert.match(html,/Advertencias metodológicas/);
});
