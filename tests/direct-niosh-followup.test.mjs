import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {webcrypto} from 'node:crypto';
import {calcularNIOSH} from '../app/modules/niosh.js';
import {crearSnapshot as snapshotNIOSH} from '../app/modules/niosh.js';
import {crearEntradaNIOSHDirecta,normalizarSnapshotEvaluacionDirecta,categoriaRiesgoNIOSH,formatearNIOSH} from '../app/directMethodEvaluation.js';
import {registrarResultadoNIOSH} from '../app/nioshResultados.js';
import {registrarEvaluacion,idEvaluacion,compararSnapshotsEvaluacion} from '../app/modules/evaluaciones.js';
import {crearAccionCorrectiva,ESTADOS_ACCION} from '../app/accionCorrectiva.js';

const html=readFileSync(new URL('../app/index.html',import.meta.url),'utf8');
const between=(start,end)=>html.slice(html.indexOf(start),html.indexOf(end,html.indexOf(start)));

test('Calcular NIOSH registra la evaluación en seguimiento y permite vincular una acción correctiva',async()=>{
 const ids=['eval-niosh-test','action-niosh-test'];let idIndex=0;
 class Select {constructor(){this._html='';this.value='';this.options=[]}set innerHTML(value){this._html=value;this.options=[...value.matchAll(/<option value="([^"]*)"/g)].map(match=>({value:match[1]}))}get innerHTML(){return this._html}}
 const elements=new Map();
 for(const id of ['directCalcNiosh','directCalcStatus','directEvidence','directNioshRate','directNioshLoad','directNioshH','directNioshVD','directNioshA','directNioshCoupling','longitudinalBaseSelect','longitudinalActionSelect','correctiveActionsList','evaluationComparison','correctiveActionDescription','correctiveActionResponsible','correctiveActionDate','correctiveActionDueDate','correctiveActionImplementationDate','correctiveActionState'])elements.set(id,new Select());
 const set=(id,value)=>{elements.get(id).value=value};
 set('directNioshRate','0.2|Corta (≤1h)');set('directNioshLoad','8');set('directNioshH','25');set('directNioshVD','75,40');set('directNioshA','0');set('directNioshCoupling','Bueno');
 set('correctiveActionDescription','Ajustar altura de toma');set('correctiveActionState','PLANIFICADA');
 const state={id:'caso-test',caso:'Caso de prueba',tarea:'Levantamiento',evidencias:[],resultados:[],intentosNIOSH:[],accionesCorrectivas:[]};
 const document={querySelector:()=>({checked:false}),querySelectorAll:()=>[]};
 const context={state,document,crypto:webcrypto,$:id=>elements.get(id),alert:message=>{throw new Error(message)},render(){badge(undefined);renderSeguimientoLongitudinal()},guardarBorradorAhora:async()=>true,estadoPersistencia(){},calcularNIOSH,crearEntradaNIOSHDirecta,normalizarSnapshotEvaluacionDirecta,snapshotNIOSH,registrarResultadoNIOSH,registrarEvaluacion,idEvaluacion,compararSnapshotsEvaluacion,crearAccionCorrectiva,ESTADOS_ACCION,categoriaRiesgoNIOSH,formatearNIOSH,escaparHTML:value=>String(value??''),badge:s=>{s=String(s||'');return s.includes('CONFIRMADO')?'confirmado':'propuesta'},
  $longitudinal:elements.get('longitudinalBaseSelect')};
 context.$=id=>elements.get(id);
 const followup=between('function etiquetaEvaluacion(evaluacion,index){','\nfunction vinculosSeguimientoParaNuevaEvaluacion(');
 const handler=between("$('directCalcNiosh').onclick=async()=>{", "\n$('calcNioshBtn').onclick=async()=>{");
 const selectLatest=between('function seleccionarUltimaEvaluacionComoBase(){','\nasync function registrarAccionCorrectivaDesdeUI(');
 const actionHandler=between('async function registrarAccionCorrectivaDesdeUI(){','\nfunction render(){');
 const links=between('function vinculosSeguimientoParaNuevaEvaluacion(metodo=null){','\nfunction seleccionarUltimaEvaluacionComoBase(');
 assert.ok(followup&&handler&&selectLatest&&actionHandler&&links,'test uses the direct NIOSH and longitudinal UI handlers');
 vm.createContext(context);
 vm.runInContext(`${followup}\n${links}\n${selectLatest}\n${actionHandler}\nfunction badge(s){s=String(s||'');return s.includes('CONFIRMADO')?'confirmado':'propuesta'}\nfunction render(){badge(undefined);renderSeguimientoLongitudinal()}\nconst guardarBorradorAhora=async()=>true;const estadoPersistencia=()=>{};${handler}`,context);
 await vm.runInContext("$('directCalcNiosh').onclick()",context);
 assert.doesNotMatch(elements.get('directCalcStatus').textContent,/Cannot read properties of undefined|No se pudo calcular/);
 assert.equal(state.resultados.length,1);
 const evaluationId=idEvaluacion(state.resultados[0],0,state.id);
 assert.equal(elements.get('longitudinalBaseSelect').value,evaluationId);
 assert.ok(elements.get('longitudinalBaseSelect').options.some(option=>option.value===evaluationId));
 elements.get('longitudinalBaseSelect').value='';
 await vm.runInContext('registrarAccionCorrectivaDesdeUI()',context);
 assert.equal(state.accionesCorrectivas.length,1);
 assert.equal(state.accionesCorrectivas[0].evaluacionBaseId,evaluationId);
 assert.equal(elements.get('longitudinalBaseSelect').value,evaluationId);
});
