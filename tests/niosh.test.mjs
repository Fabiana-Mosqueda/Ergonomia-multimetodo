import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {calcularNIOSH} from '../app/modules/niosh.js';
import {adaptarDatosNIOSHParaAplicabilidad,evaluarAplicabilidad} from '../app/motorAplicabilidad.js';
import {registrarResultadoNIOSH} from '../app/nioshResultados.js';
import {registrarEvaluacion} from '../app/modules/evaluaciones.js';
import {aperturaTarjetaResultado} from '../app/modules/semaforoRiesgo.js';
import {normalizarSnapshotEvaluacionDirecta,categoriaRiesgoNIOSH,formatearNIOSH,calcularNIOSHCompuesto,multiplicadoresNIOSH,diagnosticoCuelloBotellaNIOSH,etiquetaPuntajeEvaluacion,compararEtiquetaRiesgo} from '../app/directMethodEvaluation.js';

const base={H:25,V:75,D:25,A:0,F:0.2,load:10,duration:'Corta (≤1h)',coupling:'Bueno'};

test('NIOSH compuesto obtiene FIRWL, STLI, ordena por estrés y aplica CLI acumulado',()=>{
  const fake=(input)=>{
    const FIRWL=Number(input.H),FM=({0.2:1,1:0.95,2:0.8,3:0.75})[input.F]??0.7;
    return {aplicable:true,metodo:{id:'NIOSH_LEVANTAMIENTO'},tipoResultado:'RWL_LI',valorPrincipal:input.load/(FIRWL*FM),detalle:{LC:FIRWL,HM:1,VM:1,DM:1,AM:1,CM:1,FM,RWL:FIRWL*FM,LI:input.load/(FIRWL*FM),H:input.H,V:input.V,D:input.D,A:input.A,F:input.F,coupling:input.coupling}};
  };
  const tasks=[{...base,H:20,load:19,F:1,nombre:'Secundaria'},{...base,H:20,load:22,F:1,nombre:'Líder'}];
  const result=calcularNIOSHCompuesto(tasks,fake),[leader,second]=result.detalle.tareas;
  assert.equal(leader.STLI,22/(20*.95));
  assert.equal(leader.FIRWL,20);
  assert.equal(leader.STRWL,19);
  assert.equal(leader.indiceOriginal,2,'la tarea de mayor STLI ocupa el primer lugar');
  assert.equal(second.indiceOriginal,1);
  const expected=leader.STLI+second.FILI*(1/.8-1/.95);
  assert.equal(result.detalle.CLI,expected);
  assert.equal(result.valorPrincipal,expected);
  assert.equal(result.detalle.tareaCritica,2);
});

test('snapshot compuesto se registra para comparar CLI con LI simple y diagnostica el menor multiplicador',()=>{
  const result=calcularNIOSHCompuesto([{...base,H:20,load:22,F:1},{...base,H:20,load:19,F:1}],input=>({aplicable:true,metodo:{id:'NIOSH_LEVANTAMIENTO'},detalle:{LC:20,HM:.5,VM:.8,DM:.9,AM:1,FM:.95,CM:1,RWL:6,LI:input.load/6,H:input.H,V:input.V,D:input.D,A:input.A,F:input.F,coupling:'Bueno'}}));
  const state={id:'cli-case',resultados:[]};
  registrarEvaluacion(state,{metodo:result.metodo,entrada:{tareas:[]},resultado:result,metadata:{}});
  assert.match(etiquetaPuntajeEvaluacion(state.resultados[0]),/^CLI /);
  const before={metodo:{id:'NIOSH_LEVANTAMIENTO'},resultado:{detalle:{LI:.8},valorPrincipal:.8}};
  assert.match(compararEtiquetaRiesgo(before,state.resultados[0]).tendencia,/CLI/);
  assert.deepEqual(multiplicadoresNIOSH({HM:.5,VM:.8,DM:.9,AM:1,FM:.95,CM:1}).map(x=>x.codigo),['HM','VM','DM','AM','FM','CM']);
  assert.equal(diagnosticoCuelloBotellaNIOSH({HM:.5,VM:.8,DM:.9,AM:1,FM:.95,CM:1}).codigo,'HM');
});

test('integración motor NIOSH, snapshot e historial conserva el CLI y las subtareas',()=>{
  const tasks=[{...base,nombre:'Nivel bajo',H:40,V:50,D:40,A:0,F:.2,load:8},{...base,nombre:'Nivel alto',H:40,V:90,D:55,A:30,F:.2,load:10}];
  const result=calcularNIOSHCompuesto(tasks);
  const state={id:'cli-integration',resultados:[],intentosNIOSH:[]};
  const snapshot=normalizarSnapshotEvaluacionDirecta({metodo:result.metodo,entrada:{tareas:tasks},resultado:result,metadata:{subtareasNIOSH:tasks}});
  const saved=registrarResultadoNIOSH(state,snapshot);
  assert.ok(saved.evaluacion.id);
  assert.equal(state.resultados.length,1);
  assert.equal(state.resultados[0].resultado.detalle.tareas.length,2);
  assert.equal(etiquetaPuntajeEvaluacion(state.resultados[0]),`CLI ${formatearNIOSH(result.detalle.CLI)} · 2 subtareas`);
  assert.equal(state.resultados[0].resultado.detalle.tareaCritica,state.resultados[0].resultado.detalle.tareas[0].indiceOriginal);
});

test('FM corrige las cuatro celdas oficiales de frecuencias 9–12',()=>{
  const casos=[
    {F:9,V:75,duration:'Larga 2-8h',esperado:0.15},
    {F:10,V:75,duration:'Larga 2-8h',esperado:0.13},
    {F:11,V:75,duration:'Moderada (1-2h)',esperado:0.23},
    {F:12,V:75,duration:'Moderada (1-2h)',esperado:0.21}
  ];
  for(const c of casos) assert.equal(calcularNIOSH({...base,...c}).detalle.FM,c.esperado);
});

test('FM para frecuencias 13–15 y duración corta coincide con Tabla 5 en ambas alturas',()=>{
  const casos=[
    {F:13,V:74.9,bajo:0,alto:0.34},
    {F:14,V:74.9,bajo:0,alto:0.31},
    {F:15,V:74.9,bajo:0,alto:0.28}
  ];
  for(const c of casos){
    assert.equal(calcularNIOSH({...base,...c,duration:'Corta (≤1h)'}).detalle.FM,c.bajo,`V<75, F=${c.F}`);
    assert.equal(calcularNIOSH({...base,...c,V:75,duration:'Corta (≤1h)'}).detalle.FM,c.alto,`V≥75, F=${c.F}`);
  }
});

test('el FM se limita a la última frecuencia positiva en cada banda y duración',()=>{
  const casos=[
    {V:74.9,duration:'Corta (≤1h)',max:12,fm:0.37,cero:13},
    {V:75,duration:'Corta (≤1h)',max:15,fm:0.28,cero:15.01},
    {V:74.9,duration:'Moderada (1-2h)',max:10,fm:0.26,cero:11},
    {V:75,duration:'Moderada (1-2h)',max:12,fm:0.21,cero:13},
    {V:74.9,duration:'Larga 2-8h',max:8,fm:0.18,cero:9},
    {V:75,duration:'Larga 2-8h',max:10,fm:0.13,cero:11}
  ];
  for(const c of casos){
    const enMax=calcularNIOSH({...base,...c,F:c.max});
    assert.equal(enMax.detalle.FM,c.fm,`FM tabulado en F=${c.max}, V=${c.V}, ${c.duration}`);
    assert.ok(enMax.detalle.RWL>0,`RWL positivo en F=${c.max}, V=${c.V}, ${c.duration}`);

    const sobreMax=calcularNIOSH({...base,...c,F:c.max+0.01});
    assert.equal(sobreMax.detalle.FM,0,`FM cero sobre el máximo, V=${c.V}, ${c.duration}`);
    assert.equal(sobreMax.detalle.RWL,0);
    assert.equal(sobreMax.detalle.LI,null);

    const primeraCeldaCero=calcularNIOSH({...base,...c,F:c.cero});
    assert.equal(primeraCeldaCero.detalle.FM,0,`FM cero en la primera celda cero, V=${c.V}, ${c.duration}`);
    assert.equal(primeraCeldaCero.detalle.RWL,0);
    assert.equal(primeraCeldaCero.detalle.LI,null);
  }
});

test('V=74.9 selecciona la banda inferior y V=75 o superior la banda superior',()=>{
  const casos=[
    {duration:'Corta (≤1h)',F:13,bajo:0,alto:0.34},
    {duration:'Moderada (1-2h)',F:11,bajo:0,alto:0.23},
    {duration:'Larga 2-8h',F:9,bajo:0,alto:0.15}
  ];
  for(const c of casos){
    assert.equal(calcularNIOSH({...base,...c,V:74.9}).detalle.FM,c.bajo,`V<75, F=${c.F}, ${c.duration}`);
    assert.equal(calcularNIOSH({...base,...c,V:75}).detalle.FM,c.alto,`V≥75, F=${c.F}, ${c.duration}`);
    assert.equal(calcularNIOSH({...base,...c,V:75.1}).detalle.FM,c.alto,`V>75, F=${c.F}, ${c.duration}`);
  }
});

test('F=15 conserva la celda de corta V≥75 y F>15 conserva el límite global',()=>{
  const enMax=calcularNIOSH({...base,V:75,duration:'Corta (≤1h)',F:15});
  assert.equal(enMax.detalle.FM,0.28);
  assert.ok(enMax.detalle.RWL>0);
  assert.equal(enMax.aplicable,true);

  const fuera=calcularNIOSH({...base,V:75,duration:'Corta (≤1h)',F:15.01});
  assert.equal(fuera.detalle.FM,0);
  assert.equal(fuera.detalle.RWL,0);
  assert.equal(fuera.detalle.LI,null);
  assert.equal(fuera.aplicable,false);
});

test('interpela linealmente frecuencia fraccionaria entre valores tabulados',()=>{
  const x=calcularNIOSH({...base,F:0.35});
  assert.equal(x.detalle.FM,0.985);
});

test('límites bajos H, D y F se normalizan y se informan en advertencias',()=>{
  const x=calcularNIOSH({...base,H:20,D:10,F:0.05});
  assert.equal(x.aplicable,true);
  assert.equal(x.detalle.H,25); assert.equal(x.detalle.H_entrada,20);
  assert.equal(x.detalle.D,25); assert.equal(x.detalle.D_entrada,10);
  assert.equal(x.detalle.F,0.2); assert.equal(x.detalle.F_entrada,0.05);
  assert.equal(x.advertencias.length,4);
});

test('límites superiores fuera de rango y exclusiones no producen evaluación aplicable',()=>{
  for(const entrada of [{H:64},{V:176},{D:176},{A:136},{F:15.1},{unaMano:true},{sentadoArrodillado:true},{cargaInestable:true}]){
    const x=calcularNIOSH({...base,...entrada});
    assert.equal(x.aplicable,false);
    assert.equal(x.detalle.RWL,0);
    assert.equal(x.detalle.LI,null);
  }
});

test('valores físicamente inválidos no se normalizan como entrada válida',()=>{
  for(const entrada of [{H:-1},{D:-1},{F:-0.1}]) assert.equal(calcularNIOSH({...base,...entrada}).aplicable,false);
});

test('rechaza carga no positiva, entradas no finitas, categorías y exclusiones inválidas',()=>{
  for(const entrada of [{load:0},{load:-1},{H:null},{V:''},{A:Infinity},{duration:'desconocida'},{coupling:'desconocido'},{unaMano:1}]){
    assert.throws(()=>calcularNIOSH({...base,...entrada}));
  }
});

test('mapea datos NIOSH prefijados y comunica exclusiones al motor',()=>{
  const raw={'niosh.H':25,'niosh.V':75,'niosh.D':25,'niosh.A':0,'niosh.F':1,'niosh.peso_carga':10,'niosh.duracion':'Corta (≤1h)','niosh.acoplamiento':'Bueno','niosh.una_mano':0,'niosh.sentado_arrodillado':0,'niosh.carga_inestable':0};
  const a=adaptarDatosNIOSHParaAplicabilidad(raw);
  const datos={...a.datos};
  const res=evaluarAplicabilidad({factores:[{codigo:'A',estado:'CONFIRMADO POR PROFESIONAL'}],datos,condiciones:a.condiciones}).find(x=>x.metodo==='NIOSH');
  assert.equal(res.datosFaltantes.length,0);
  assert.equal(res.estado,'POTENCIALMENTE_APLICABLE');
  const excluida=adaptarDatosNIOSHParaAplicabilidad({...raw,'niosh.una_mano':1});
  const resExcluida=evaluarAplicabilidad({factores:[{codigo:'A',estado:'CONFIRMADO POR PROFESIONAL'}],datos:excluida.datos,condiciones:excluida.condiciones}).find(x=>x.metodo==='NIOSH');
  assert.equal(resExcluida.estado,'NO_APLICABLE');
});

test('conserva intentos no aplicables fuera de los resultados válidos',()=>{
  const state={resultados:[],intentosNIOSH:[]};
  const valido={metodo:{id:'NIOSH'},entrada:{H:25},resultado:{aplicable:true},fecha:'t1'};
  const invalido={resultado:{aplicable:false,motivoAplicabilidad:'exclusión'},fecha:'t2'};
  assert.equal(registrarResultadoNIOSH(state,valido).insertada,true);
  assert.equal(registrarResultadoNIOSH(state,invalido),false);
  assert.equal(state.resultados.length,1);
  assert.equal(state.resultados[0].metodo.id,'NIOSH');
  assert.equal(state.intentosNIOSH[0].resultado.motivoAplicabilidad,'exclusión');
});

test('cada cálculo NIOSH se conserva como evaluación y los intentos no aplicables se deduplican',()=>{
  const state={resultados:[],intentosNIOSH:[]};
  const valido={metodo:{id:'NIOSH'},entrada:{H:25,F:1},resultado:{aplicable:true,valorPrincipal:0.5},metadata:{caso:'c1'},fecha:'t1'};
  const repetido={...valido,fecha:'t2'};
  assert.equal(registrarResultadoNIOSH(state,valido).insertada,true);
  assert.equal(registrarResultadoNIOSH(state,repetido).insertada,true);
  assert.equal(state.resultados.length,2);
  assert.notEqual(state.resultados[0].id,state.resultados[1].id);

  const intento={metodo:{id:'NIOSH'},entrada:{H:25,F:1,unaMano:true},resultado:{aplicable:false,motivoAplicabilidad:'una mano'},metadata:{caso:'c1'},fecha:'t1'};
  assert.equal(registrarResultadoNIOSH(state,intento),false);
  assert.equal(registrarResultadoNIOSH(state,{...intento,fecha:'t2'}),false);
  assert.equal(state.intentosNIOSH.length,1);
});

test('el manejador real de la interfaz persiste resultados e intentos NIOSH inmediatamente',async()=>{
  const html=readFileSync(new URL('../app/index.html',import.meta.url),'utf8');
  const start=html.indexOf("$('calcNioshBtn').onclick=async()=>{");
  const end=html.indexOf("\ndocument.querySelectorAll('.metodo')",start);
  const conflictStart=html.indexOf('function conflictosPendientesMetodo(metodo,evidenciaId=');
  const conflictEnd=html.indexOf('\nfunction renderRebaPreview',conflictStart);
  assert.ok(start>=0&&end>start,'manejador NIOSH no encontrado');
  async function run(aplicable){
    const button={};let saves=0;
    const resultElement={innerHTML:'',insertAdjacentHTML(value){this.innerHTML+=value}};
    const state={caso:'Caso',tarea:'Tarea',resultados:[],intentosNIOSH:[]};
    const values={'niosh.H':25,'niosh.V':75,'niosh.D':25,'niosh.A':0,'niosh.F':1,'niosh.peso_carga':10,'niosh.duracion':'Corta (≤1h)','niosh.acoplamiento':'Bueno','niosh.una_mano':aplicable?0:1,'niosh.sentado_arrodillado':0,'niosh.carga_inestable':0};
    const data=Object.fromEntries(Object.entries(values).map(([key,value])=>[key,{valor:value}]));
    const result={aplicable,motivoAplicabilidad:aplicable?'aplicable':'exclusión de tarea',advertencias:[],detalle:{RWL:20,LI:0.5}};
    const context={
      state,verificarRequisitosMetodo:()=>[],datosMetodo:()=>data,
      calcularNIOSH:()=>result,
      snapshotNIOSH:(entrada,salida,metadata)=>({metodo:{id:'NIOSH'},fecha:'t1',entrada,resultado:salida,metadata}),
      normalizarSnapshotEvaluacionDirecta,categoriaRiesgoNIOSH,formatearNIOSH,aperturaTarjetaResultado,
      vinculosSeguimientoParaNuevaEvaluacion:()=>({evaluacionBaseId:null,accionCorrectivaId:null}),
      registrarResultadoNIOSH,escaparHTML:String,render:()=>{},
      guardarBorradorAhora:async()=>{saves++;return true},
      $:id=>id==='calcNioshBtn'?button:id==='nioshResult'?resultElement:null,
      document:{},detectarConflictosDatos:()=>[],
    };
    vm.runInNewContext(html.slice(conflictStart,conflictEnd)+'\n'+html.slice(start,end),context);
    await button.onclick();
    await button.onclick();
    return {state,saves,resultElement};
  }
  const valid=await run(true);
  assert.equal(valid.state.resultados.length,2);
  assert.equal(valid.saves,2,'cada activación confirma el estado en IndexedDB');
  assert.match(valid.resultElement.innerHTML,/RWL:/);
  assert.match(valid.resultElement.innerHTML,/Evaluación independiente/);

  const excluded=await run(false);
  assert.equal(excluded.state.resultados.length,0);
  assert.equal(excluded.state.intentosNIOSH.length,1);
  assert.equal(excluded.saves,2,'también persiste el intento no aplicable');
  assert.match(excluded.resultElement.innerHTML,/no aplicable/);
});
