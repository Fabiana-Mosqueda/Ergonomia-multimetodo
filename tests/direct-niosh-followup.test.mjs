import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {webcrypto} from 'node:crypto';
import {calcularNIOSH} from '../app/modules/niosh.js';
import {crearSnapshot as snapshotNIOSH} from '../app/modules/niosh.js';
import {crearEntradaNIOSHDirecta,normalizarSnapshotEvaluacionDirecta,categoriaRiesgoNIOSH,formatearNIOSH,confirmarPropuestasDelMetodo,etiquetaRiesgoEvaluacion,etiquetaPuntajeEvaluacion,compararEtiquetaRiesgo} from '../app/directMethodEvaluation.js';
import {registrarResultadoNIOSH} from '../app/nioshResultados.js';
import {registrarEvaluacion,idEvaluacion,compararSnapshotsEvaluacion} from '../app/modules/evaluaciones.js';
import {crearAccionCorrectiva,ESTADOS_ACCION} from '../app/accionCorrectiva.js';

const html=readFileSync(new URL('../app/index.html',import.meta.url),'utf8');
const between=(start,end)=>html.slice(html.indexOf(start),html.indexOf(end,html.indexOf(start)));

test('Calcular NIOSH registra la evaluación en seguimiento y permite vincular una acción correctiva',async()=>{
 const ids=['eval-niosh-test','action-niosh-test'];let idIndex=0;
 class Select {constructor(){this._html='';this.value='';this.options=[]}set innerHTML(value){this._html=value;this.options=[...value.matchAll(/<option value="([^"]*)"/g)].map(match=>({value:match[1]}))}get innerHTML(){return this._html}}
 const elements=new Map();
 for(const id of ['directCalcNiosh','directCalcStatus','directEvidence','directNioshRate','directNioshLoad','directNioshH','directNioshVD','directNioshA','directNioshCoupling','longitudinalBaseSelect','longitudinalActionSelect','correctiveActionsList','evaluationComparison','applicabilityList','normativeList','correctiveActionDescription','correctiveActionResponsible','correctiveActionDate','correctiveActionDueDate','correctiveActionImplementationDate','correctiveActionState'])elements.set(id,new Select());
 const set=(id,value)=>{elements.get(id).value=value};
 set('directNioshRate','0.2|Corta (≤1h)');set('directNioshLoad','8');set('directNioshH','25');set('directNioshVD','75,40');set('directNioshA','0');set('directNioshCoupling','Bueno');
 set('correctiveActionDescription','Ajustar altura de toma');set('correctiveActionState','PLANIFICADA');
 const state={id:'caso-test',caso:'Caso de prueba',tarea:'Levantamiento',evidencias:[],datos:[],factores:[{id:'factor-a',codigo:'A',estado:'PROPUESTA IA'}],observaciones:[],resultados:[],intentosNIOSH:[],accionesCorrectivas:[]};
 const document={querySelector:()=>({checked:false}),querySelectorAll:()=>[]};
 const context={state,document,crypto:webcrypto,$:id=>elements.get(id),alert:message=>{throw new Error(message)},guardarBorradorAhora:async()=>true,estadoPersistencia(){},calcularNIOSH,crearEntradaNIOSHDirecta,normalizarSnapshotEvaluacionDirecta,snapshotNIOSH,registrarResultadoNIOSH,registrarEvaluacion,idEvaluacion,compararSnapshotsEvaluacion,crearAccionCorrectiva,ESTADOS_ACCION,categoriaRiesgoNIOSH,formatearNIOSH,confirmarPropuestasDelMetodo,etiquetaRiesgoEvaluacion,etiquetaPuntajeEvaluacion,compararEtiquetaRiesgo,escaparHTML:value=>String(value??''),normalizarDato:item=>item.variable,adaptarDatosNIOSHParaAplicabilidad:({datos})=>({datos,condiciones:{}}),datosMetodo:()=>({}),marcadoresREBAAplicabilidad:()=>({}),evaluarAplicabilidad:()=>[{metodo:'NIOSH',nombre:'NIOSH',estado:'POTENCIAL_PENDIENTE',motivo:'Faltan datos',datosFaltantes:['niosh.H']}],CATALOGO_NORMATIVO:[],
  $longitudinal:elements.get('longitudinalBaseSelect')};
 context.$=id=>elements.get(id);
 const followup=between('function etiquetaEvaluacion(evaluacion,index){','\nfunction vinculosSeguimientoParaNuevaEvaluacion(');
 const handler=between("$('directCalcNiosh').onclick=async()=>{", "\n$('calcNioshBtn').onclick=async()=>{");
 const selectLatest=between('function seleccionarUltimaEvaluacionComoBase(){','\nasync function registrarAccionCorrectivaDesdeUI(');
 const actionHandler=between('async function registrarAccionCorrectivaDesdeUI(){','\nfunction render(){');
 const syncData=between('function registrarDatosDirectosConfirmados(metodo,values,evidenciaId){','\nfunction registrarEdicionClasificacionIA(');
 const applicability=between('function renderAplicabilidad(){','\nfunction registrarDatosDirectosConfirmados(');
 const links=between('function vinculosSeguimientoParaNuevaEvaluacion(metodo=null){','\nfunction seleccionarUltimaEvaluacionComoBase(');
 assert.ok(followup&&handler&&selectLatest&&actionHandler&&links&&syncData&&applicability,'test uses the direct NIOSH and longitudinal UI handlers');
 vm.createContext(context);
 vm.runInContext(`${followup}\n${links}\n${selectLatest}\n${actionHandler}\n${applicability}\n${syncData}\nfunction badge(s){s=String(s||'');return s.includes('EVALUADO')?'evaluado':s.includes('CONFIRMADO')?'confirmado':'propuesta'}\nfunction render(){badge(undefined);renderAplicabilidad();renderSeguimientoLongitudinal()}\n${handler}`,context);
 await vm.runInContext("$('directCalcNiosh').onclick()",context);
 assert.doesNotMatch(elements.get('directCalcStatus').textContent,/Cannot read properties of undefined|No se pudo calcular/);
 assert.equal(state.resultados.length,1);
 assert.equal(state.factores[0].estado,'CONFIRMADO POR PROFESIONAL');
 assert.ok(state.datos.some(item=>item.variable==='niosh.H'&&item.confirmado===true));
 assert.match(elements.get('applicabilityList').innerHTML,/evaluado/);
 assert.doesNotMatch(elements.get('applicabilityList').innerHTML,/POTENCIAL_PENDIENTE|Datos faltantes/);
 const evaluationId=idEvaluacion(state.resultados[0],0,state.id);
 assert.equal(elements.get('longitudinalBaseSelect').value,evaluationId);
 assert.ok(elements.get('longitudinalBaseSelect').options.some(option=>option.value===evaluationId));
 elements.get('longitudinalBaseSelect').value='';
 await vm.runInContext('registrarAccionCorrectivaDesdeUI()',context);
 assert.equal(state.accionesCorrectivas.length,1);
 assert.equal(state.accionesCorrectivas[0].evaluacionBaseId,evaluationId);
 assert.equal(elements.get('longitudinalBaseSelect').value,evaluationId);
});
