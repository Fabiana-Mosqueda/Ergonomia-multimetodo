import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {crearCasoDemoInstitucional,compararEtiquetaRiesgo,etiquetaPuntajeEvaluacion,etiquetaRiesgoEvaluacion} from '../app/directMethodEvaluation.js';
import {normalizarCasoJSON} from '../app/modules/caseImport.js';
import {generarInformeTecnicoHTML,prepararImagenesInforme} from '../app/informeTecnico.js';

const indexHTML=readFileSync(new URL('../app/index.html',import.meta.url),'utf8');

test('el informe incluye identificación institucional normativa, firma y botón de impresión ocultable',()=>{
 const state={caso:'Caso institucional',tarea:'Traslado',empresa:'Logística Demo',cuit:'30-00000000-0 · DEMO',sector:'Depósito',trabajador:'Persona Demo',profesional:'Profesional Demo',matricula:'Matrícula DEMO'};
 const html=generarInformeTecnicoHTML(state);
 for(const value of ['Logística Demo','30-00000000-0 · DEMO','Depósito','Persona Demo','Profesional Demo','Matrícula DEMO'])assert.ok(html.includes(value));
 assert.match(html,/Resolución SRT 886\/15/);
 assert.match(html,/Firma y sello del Profesional en Higiene y Seguridad \/ Ergonomía/);
 assert.match(html,/window\.print\(\)/);
 assert.match(html,/@media print\{[^}]*\.print-report\{display:none\}/);
});

test('el formulario institucional sincroniza los campos y ofrece importación JSON en ambas ubicaciones',()=>{
 for(const field of ['empresa','cuit','sector','trabajador','profesional','matricula']){
  assert.match(indexHTML,new RegExp(`id="${field}"`));
  assert.match(indexHTML,new RegExp(`state\\[key\\]=\\$\\(key\\)\\.value`));
 }
 assert.match(indexHTML,/id="demoCaseBtn"[^>]*>⚡ Cargar caso demo \(Auditoría completa\)/);
 assert.equal((indexHTML.match(/class="secondary import-json-trigger">📂 Importar caso JSON/g)||[]).length,2);
 assert.match(indexHTML,/id="caseJsonInput" type="file" accept="\.json,application\/json"/);
 assert.match(indexHTML,/normalizarCasoJSON\(parsed,\{onWarnings:value=>advertencias=value\}\)/);
 assert.match(indexHTML,/cargarCamposCasoEnFormulario\(\);autosaveEnabled=true;render\(\)/);
 assert.match(indexHTML,/await guardarBorradorAhora\(\)/);
 assert.match(indexHTML,/Cómo probar en 3 pasos/);
 assert.match(indexHTML,/id="lafBtnDemoSinIA"[^>]*>\s*Probar sin IA: abrir caso demo/);
 assert.match(indexHTML,/abrirDemoDesdeModoPreliminar/);
 assert.match(indexHTML,/mostrarModalidad\("TECNICA"\);\s*window\.scrollTo/);
 assert.match(indexHTML,/id="lafBtnContinuarManual"[^>]*>Continuar manualmente/);
 assert.match(indexHTML,/cargarFotoDesdeModoPreliminar/);
 assert.match(indexHTML,/continuarConFotoEnEvaluacionTecnica\(/);
});

test('RULA tiene factor E relacionado y REBA usa un marcador de acoplamiento independiente de NIOSH',async()=>{
 const {PROTOCOLO_886}=await import('../app/modules/protocolo886.js');
 const {CATALOGO_METODOS}=await import('../app/motorAplicabilidad.js');
 assert.deepEqual(PROTOCOLO_886.find(item=>item.codigo==='E').metodosRelacionados,['RULA']);
 assert.ok(CATALOGO_METODOS.find(item=>item.id==='REBA').requiere.includes('reba_acoplamiento'));
 assert.ok(CATALOGO_METODOS.find(item=>item.id==='NIOSH').requiere.includes('acoplamiento'));
 assert.notEqual(CATALOGO_METODOS.find(item=>item.id==='REBA').requiere.find(key=>key.includes('acoplamiento')),CATALOGO_METODOS.find(item=>item.id==='NIOSH').requiere.find(key=>key.includes('acoplamiento')));
 const render = indexHTML.slice(indexHTML.indexOf('function renderAplicabilidad(){'),indexHTML.indexOf('\nfunction mostrarPropuestasRelacionadasPendientes('));
 assert.match(render,/d\.confirmado===true/);
 assert.doesNotMatch(render,/confirmado!==false/);
});

test('importar un JSON redondea el modelo sin perder el historial longitudinal',()=>{
 const demo=crearCasoDemoInstitucional({fecha:'2026-11-13T12:00:00.000Z'});
 const parsed=JSON.parse(JSON.stringify(demo));
 const restored=normalizarCasoJSON(parsed,{idFactory:()=> 'generated-id'});
 assert.equal(restored.id,demo.id);
 for(const field of ['empresa','cuit','sector','trabajador','profesional','matricula'])assert.equal(restored[field],demo[field]);
 assert.equal(restored.observaciones.length,2);
 assert.deepEqual(restored.factores.map(item=>item.codigo).sort(),['A','F']);
 assert.equal(restored.resultados.length,4);
 assert.equal(restored.accionesCorrectivas[0].estado,'IMPLEMENTADA');
 assert.deepEqual(restored.vinculosSeguimiento,demo.vinculosSeguimiento);
 assert.throws(()=>normalizarCasoJSON({esto:'no es un caso'}),/no parece un caso/);
});

test('el caso demo calcula REBA, RULA y un ciclo real de CLI compuesto a LI simple',()=>{
 const demo=crearCasoDemoInstitucional({fecha:'2026-11-13T12:00:00.000Z'});
 assert.equal(demo.caso,'Logística Andina S.A. — Estiba manual de cajas de insumos en carro de picking');
 assert.equal(demo.empresa,'Logística Andina S.A.');
 assert.equal(demo.sector,'Depósito y Expedición');
 assert.doesNotMatch(JSON.stringify(demo),/cl[ií]nica|hospital|residuos patog[eé]nicos/i,'el texto completo del caso demo permanece neutral industrial/logístico');
 assert.deepEqual(demo.resultados.map(item=>item.metodo.id),['RULA','REBA','NIOSH_LEVANTAMIENTO','NIOSH_LEVANTAMIENTO']);
 const [rula,reba,before,after]=demo.resultados;
 assert.ok(rula.resultado.valorPrincipal>=1&&rula.resultado.valorPrincipal<=7);
 assert.ok(reba.resultado.valorPrincipal>=1&&reba.resultado.valorPrincipal<=15);
 assert.equal(before.resultado.detalle.tareas.length,2);
 assert.ok(before.resultado.detalle.CLI>after.resultado.detalle.LI);
 assert.equal(demo.accionesCorrectivas[0].estado,'IMPLEMENTADA');
 assert.match(demo.accionesCorrectivas[0].descripcion,/carro de picking.*H=30 cm/i);
 assert.equal(demo.vinculosSeguimiento[0].evaluacionBaseId,before.id);
 assert.equal(demo.vinculosSeguimiento[0].reevaluacionId,after.id);
 assert.equal(demo.vinculosSeguimiento[0].accionCorrectivaId,demo.accionesCorrectivas[0].id);
 assert.match(etiquetaPuntajeEvaluacion(before),/^CLI /);
 assert.match(etiquetaPuntajeEvaluacion(after),/^LPR /);
 const comparison=compararEtiquetaRiesgo(before,after);
 assert.ok(comparison.delta<0);
 assert.notEqual(etiquetaRiesgoEvaluacion(before),etiquetaRiesgoEvaluacion(after));
 assert.match(comparison.tendencia,/Mejora: el CLI\/LI bajó/);
 assert.equal(demo.evidencias.length,1);
 assert.match(demo.evidencias[0].mime,/image\/svg\+xml/);
 assert.match(decodeURIComponent(demo.evidencias[0].dataUrl.split(',')[1]),/NO ES UNA FOTOGRAFÍA/);
 assert.ok(demo.datos.length>0&&demo.datos.every(item=>item.confirmado&&item.confirmadoPor==='PROFESIONAL'));
 for(const result of demo.resultados){assert.deepEqual(result.evidenciaIds,[demo.evidencias[0].id]);assert.deepEqual(result.posturaIds,[demo.posturasConfirmadas[0].id]);assert.ok(result.datosConfirmados.length>0)}
 assert.deepEqual(demo.accionesCorrectivas[0].evidencias,[demo.evidencias[0].id]);
});

test('la evidencia SVG del demo conserva el archivo original y puede incluirse en el informe',async()=>{
 const demo=crearCasoDemoInstitucional({fecha:'2026-11-13T12:00:00.000Z'}),evidence=demo.evidencias[0];
 assert.ok(evidence.archivoOriginal instanceof Blob);
 assert.equal(evidence.archivoOriginal.type,'image/svg+xml');
 assert.equal(evidence.archivoOriginal.size,evidence.archivoSize);
 const images=await prepararImagenesInforme(demo.evidencias),image=images.get(evidence);
 assert.equal(image.kind,'embedded');
 assert.match(image.dataURI,/^data:image\/svg\+xml;base64,/);
 const html=generarInformeTecnicoHTML(demo,{imagenesPorEvidencia:images});
 assert.match(html,/src="data:image\/svg\+xml;base64,/);
});
