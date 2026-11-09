import test from 'node:test';
import assert from 'node:assert/strict';
import { crearEntradaRULADirecta, calcularREBADirecto, crearEntradaNIOSHDirecta, datosObservacionalesDirectos, normalizarSnapshotEvaluacionDirecta, categoriaRiesgoNIOSH, formatearNIOSH } from '../app/directMethodEvaluation.js';
import { calcularRULA } from '../app/modules/rula.js';
import { calcularNIOSH } from '../app/modules/niosh.js';

function angulos({izq=45,der=45}={}){
  const valores={'rula.cuello.angulo':12,'rula.tronco.angulo':18};
  for(const [side,arm] of [['izq',izq],['der',der]]){
    valores[`rula.ua.${side}.angulo`]=arm;
    valores[`rula.antebrazo.${side}.angulo`]=80;
    valores[`rula.muneca.${side}.angulo`]=10;
  }
  return Object.fromEntries(Object.entries(valores).map(([key,valor])=>[key,{key,valor,unidad:'°',metodo:'MEDIAPIPE_POSE_2D',versionMetodo:'1.0',landmarks:[11,13,23],visibilidadMinima:.8}]));
}
const contexto={side:'AMBOS',armSense:'FLEXION',legs:'BILATERAL_SIMETRICO',activity:'REPETITIVA',force:'LT2',coupling:'BUENO'};

test('la entrada rápida NIOSH mapea perfiles editables al motor oficial',()=>{
  const typical=crearEntradaNIOSHDirecta({});
  assert.deepEqual(typical,{H:25,V:75,D:40,A:0,F:.2,load:8,duration:'Corta (≤1h)',coupling:'Bueno',unaMano:false,sentadoArrodillado:false,cargaInestable:false});
  const task=crearEntradaNIOSHDirecta({load:10,H:40,vertical:'90,55',A:45,frequency:'4|Larga 2-8h',coupling:'Regular'});
  assert.deepEqual([task.load,task.H,task.V,task.D,task.A,task.F,task.duration,task.coupling],[10,40,90,55,45,4,'Larga 2-8h','Regular']);
  assert.equal(calcularNIOSH(task).metodo.id,'NIOSH_LEVANTAMIENTO');
});

test('normaliza todos los arreglos del snapshot directo y clasifica el LI con dos decimales',()=>{
  const snapshot=normalizarSnapshotEvaluacionDirecta({metodo:{id:'NIOSH_LEVANTAMIENTO'},metadata:{evidenciaIds:['ev-1']},resultado:{detalle:{RWL:19.84,LI:.4}}});
  for(const key of ['evidenciasIds','evidenciaIds','evidenciasSnapshot','posturasSnapshot','posturaIds','datosConfirmados','datosCapturados','ajustes','supuestos','angulos'])assert.ok(Array.isArray(snapshot[key]));
  assert.deepEqual(snapshot.evidenciasIds,['ev-1']);
  assert.ok(Array.isArray(snapshot.metadata.ajustes));
  assert.equal(categoriaRiesgoNIOSH(1),'Riesgo bajo/aceptable');
  assert.equal(categoriaRiesgoNIOSH(1.01),'Riesgo moderado — requiere rediseño');
  assert.equal(categoriaRiesgoNIOSH(3.01),'Riesgo alto');
  assert.equal(formatearNIOSH(19.84),'19.84');
});

test('la entrada directa RULA transforma ángulos y condiciones en la entrada oficial del motor',()=>{
  const direct=crearEntradaRULADirecta(angulos(),contexto);
  const result=calcularRULA(direct.entrada);
  assert.equal(result.valorPrincipal,4);
  assert.deepEqual(direct.ladosEvaluados,['izq','der']);
  assert.equal(direct.observaciones['rula.ua.izq.angulo'],45);
});

test('RULA aplica las categorías de fuerza intermitentes o estáticas/repetitivas según la actividad elegida',()=>{
  const direct=crearEntradaRULADirecta(angulos(),{...contexto,force:'2_10',activity:'REPETITIVA'});
  assert.equal(direct.observaciones['rula.fuerza'],'2_10KG_ESTATICA_REPETITIVA');
  const occasional=crearEntradaRULADirecta(angulos(),{...contexto,force:'2_10',activity:'OCASIONAL'});
  assert.equal(occasional.observaciones['rula.fuerza'],'2_10KG_INTERMITENTE');
});

test('la entrada directa REBA calcula el peor lado con el motor oficial',()=>{
  const direct=calcularREBADirecto(angulos({izq:25,der:100}),contexto);
  assert.equal(direct.lado,'der');
  assert.equal(direct.resultado.valorPrincipal,4);
  assert.equal(direct.candidatos.length,2);
});

test('un cálculo unilateral no exige ángulos del lado opuesto y deja trazada la duplicación técnica',()=>{
  const onlyLeft=angulos();delete onlyLeft['rula.ua.der.angulo'];delete onlyLeft['rula.antebrazo.der.angulo'];delete onlyLeft['rula.muneca.der.angulo'];
  const direct=crearEntradaRULADirecta(onlyLeft,{...contexto,side:'izq'});
  assert.equal(direct.ladoDuplicado,'der');
  assert.equal(calcularRULA(direct.entrada).valorPrincipal,4);
});

test('faltan datos solo cuando la evidencia no contiene el ángulo requerido',()=>{
  const angles=angulos();delete angles['rula.cuello.angulo'];
  assert.throws(()=>crearEntradaRULADirecta(angles,contexto),/Falta un ángulo 2D/);
  assert.throws(()=>calcularREBADirecto(angles,contexto),/Falta un ángulo 2D/);
});

test('la metadata metodológica registra la selección y los ángulos con trazabilidad 2D',()=>{
  const angles=angulos(),rula=crearEntradaRULADirecta(angles,contexto),result=calcularRULA(rula.entrada);
  const data=datosObservacionalesDirectos('RULA',angles,contexto,'ev-1',result);
  assert.ok(data.some(item=>item.variable==='rula.ua.izq.angulo'&&item.origen==='ESTIMACION_2D_USADA_EN_EVALUACION'&&item.medicion.metodoEstimacion==='MEDIAPIPE_POSE_2D'));
  assert.ok(data.some(item=>item.variable==='contexto.side'&&item.valor==='AMBOS'));
});
