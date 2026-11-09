import test from 'node:test';
import assert from 'node:assert/strict';
import {PROTOCOLO_886} from '../app/modules/protocolo886.js';
import {reconciliarResultadoIA} from '../app/modules/reconciliacionIA.js';
const result=(x={})=>({resumen:'controlado',observaciones:[],factores:[],seguridad:[],metodos:[],datos_por_confirmar:[],...x});
const state=(x={})=>({evidencias:[{id:'ev1'},{id:'ev2'}],observaciones:[],factores:[],seguridad:[],corridasIA:[],...x});
function opts(extra=[]){let n=0;return {evidenciasPorEtiqueta:[{etiqueta:'E1',id:'ev1'},{etiqueta:'E2',id:'ev2'},...extra],idFactory:()=>('id'+(++n)),ahora:()=> '2026-10-15T12:00:00Z'}}
const o=(texto,estado='OBSERVADO',evidencias=['E1'])=>({texto,estado,evidencias});
const f=(codigo,evidencias=['E1'])=>({codigo,texto:'factor',evidencias});
test('preserva decisiones anteriores y agrega nueva pendiente con referencia al rechazo',()=>{
 const prev=[{id:'A',origen:'IA_VISUAL',descripcion:'A',clasificacion:'OBSERVADO',estadoValidacion:'CONFIRMADO',evidencias:['ev1']},{id:'B',origen:'IA_VISUAL',descripcion:'B',clasificacion:'OBSERVADO',estadoValidacion:'RECHAZADO',evidencias:['ev1']},{id:'C',origen:'PROFESIONAL',descripcion:'C',clasificacion:'OBSERVADO',estadoValidacion:'PENDIENTE',evidencias:['ev1']},{id:'D',origen:'IA_VISUAL',descripcion:'D',clasificacion:'OBSERVADO',estadoValidacion:'MODIFICADO',evidencias:['ev2']}],s=state({observaciones:structuredClone(prev)});
 const c=reconciliarResultadoIA(s,result({observaciones:[o('A'),o('B'),o('D','OBSERVADO',['E2']),o('E')]}),opts());
 assert.deepEqual(s.observaciones.slice(0,4),prev);assert.equal(s.observaciones.length,6);assert.equal(s.observaciones[4].yaRechazado.id,'B');assert.equal(s.observaciones[4].estadoValidacion,'PENDIENTE');assert.equal(s.observaciones[5].descripcion,'E');assert.deepEqual(c.omitidas.map(x=>x.registrosCoincidentes),[['A'],['D']]);
});
test('dos corridas idénticas no duplican pendientes',()=>{const s=state(),r=result({observaciones:[o('repetida')]});reconciliarResultadoIA(s,r,opts());reconciliarResultadoIA(s,r,opts());assert.equal(s.observaciones.length,1);assert.equal(s.corridasIA.length,2)});
test('deduplica repetidas dentro de una respuesta',()=>{const s=state(),c=reconciliarResultadoIA(s,result({observaciones:[o('igual'),o('igual')]}),opts());assert.equal(s.observaciones.length,1);assert.equal(c.agregadas.observaciones.length,1);assert.equal(c.omitidas.length,1)});
test('resuelve E1/E2 y documenta inexistente, ambigua e ID ajeno al caso',()=>{const s=state(),c=reconciliarResultadoIA(s,result({observaciones:[o('ok','OBSERVADO',['E1','E2']),o('miss','OBSERVADO',['E9']),o('amb','OBSERVADO',['X']),o('foreign','OBSERVADO',['Y'])]}),opts([{etiqueta:'X',id:'ev1'},{etiqueta:'X',id:'ev2'},{etiqueta:'Y',id:'not-case'}]));assert.deepEqual(s.observaciones[0].evidencias,['ev1','ev2']);assert.deepEqual(c.indeterminadas.map(x=>x.etiquetasIAnoResueltas),[['E9'],['X'],['Y']])});
test('rechazo prevalece sobre activa y el ID elegido es determinista',()=>{for(const active of ['PENDIENTE','CONFIRMADO','MODIFICADO']){const s=state({observaciones:[{id:'active',origen:'IA_VISUAL',descripcion:'x',clasificacion:'OBSERVADO',estadoValidacion:active,evidencias:['ev1']},{id:'z',origen:'IA_VISUAL',descripcion:'x',clasificacion:'OBSERVADO',estadoValidacion:'RECHAZADO',evidencias:['ev1']},{id:'a',origen:'IA_VISUAL',descripcion:'x',clasificacion:'OBSERVADO',estadoValidacion:'RECHAZADO',evidencias:['ev1']}]});reconciliarResultadoIA(s,result({observaciones:[o('x')]}),opts());assert.equal(s.observaciones.at(-1).yaRechazado.id,'a')}});
test('factores manuales excluidos y NO DETERMINABLE queda en indeterminación',()=>{const code=PROTOCOLO_886[0].codigo,s=state({factores:[{id:'m',codigo:code,estado:'PROPUESTA IA',origen:'PROFESIONAL',evidencias:['ev1']},{id:'nd',codigo:code,estado:'NO DETERMINABLE',origen:'IA_VISUAL',evidencias:['ev1']}]});const c=reconciliarResultadoIA(s,result({factores:[f(code)]}),opts());assert.equal(s.factores.length,2);assert.ok(c.indeterminadas.some(x=>x.registrosNoComparables.includes('nd')));assert.equal(c.agregadas.factores.length,0)});
test('factores coinciden por evidencia real compartida y propuesta sin evidencias queda indeterminada',()=>{const code=PROTOCOLO_886[0].codigo,s=state({factores:[{id:'common',codigo:code,estado:'CONFIRMADO POR PROFESIONAL',origen:'IA_VISUAL',evidencias:['ev1']}]});const c=reconciliarResultadoIA(s,result({factores:[f(code,[]),f(code,['E1','E2'])]}),opts());assert.equal(s.factores.length,1);assert.deepEqual(c.omitidas.map(x=>x.registrosCoincidentes),[['common']]);assert.ok(c.indeterminadas.some(x=>x.propuesta.codigo===code&&x.propuesta.evidenciasEtiquetadas.length===0))});
test('seguridad coincidente se omite, registra detalle y no muta anterior',()=>{const old={id:'s',origen:'IA_VISUAL',descripcion:'piso',estado:'OBSERVADO',evidencias:['ev1']},s=state({seguridad:[old]}),before=structuredClone(old),c=reconciliarResultadoIA(s,result({seguridad:[{texto:'piso',estado:'OBSERVADO',evidencias:['E1']}]}),opts());assert.deepEqual(s.seguridad[0],before);assert.equal(c.omitidas[0].propuesta.texto,'piso');assert.deepEqual(c.omitidas[0].propuesta.evidenciasResueltas,['ev1'])});
test('corrida conserva propuesta omitida y copia JSON segura del resultado',()=>{const s=state({observaciones:[{id:'p',origen:'IA_VISUAL',descripcion:'dup',clasificacion:'OBSERVADO',estadoValidacion:'PENDIENTE',evidencias:['ev1']}]}),raw=result({observaciones:[o('dup')]}),c=reconciliarResultadoIA(s,raw,opts());assert.deepEqual(JSON.parse(JSON.stringify(c)),c);assert.deepEqual(c.resultadoCrudo,raw);c.resultadoCrudo.observaciones[0].texto='changed';assert.equal(raw.observaciones[0].texto,'dup')});
test('descarta ítems inválidos y factores fuera del catálogo con trazabilidad',()=>{const code=PROTOCOLO_886[0].codigo,s=state(),c=reconciliarResultadoIA(s,result({observaciones:[o('bien'),o('')],factores:[f(code),f('MAL')]}),opts());assert.equal(s.observaciones.length,1);assert.equal(s.factores.length,1);assert.equal(c.descartadasInvalidas.cantidad,2)});
test('estructura inválida no modifica el estado',()=>{for(const r of [null,{}, {resumen:'x',observaciones:[]}]){const s=state(),before=structuredClone(s);assert.throws(()=>reconciliarResultadoIA(s,r,opts()));assert.deepEqual(s,before)}});
test('respuesta vacía o toda inválida no registra corrida ni modifica estado',()=>{for(const r of [result(),result({observaciones:[o('')]})]){const s=state(),before=structuredClone(s);assert.equal(reconciliarResultadoIA(s,r,opts()).sinPropuestas,true);assert.deepEqual(s,before)}});
test('caso viejo sin corridasIA se tolera',()=>{const s=state();delete s.corridasIA;reconciliarResultadoIA(s,result({observaciones:[o('nueva')]}),opts());assert.equal(s.corridasIA.length,1)});
test('estadoValidacion desconocido se registra y no se fusiona',()=>{const s=state({observaciones:[{id:'old',origen:'IA_VISUAL',descripcion:'x',clasificacion:'OBSERVADO',estadoValidacion:'LEGACY',evidencias:['ev1']}]});const c=reconciliarResultadoIA(s,result({observaciones:[o('x')]}),opts());assert.ok(c.indeterminadas.some(x=>x.registrosNoComparables.includes('old')));assert.equal(s.observaciones.length,1)});
test('no muta ningún ítem anterior',()=>{const code=PROTOCOLO_886[0].codigo,s=state({observaciones:[{id:'o',origen:'IA_VISUAL',descripcion:'o',clasificacion:'OBSERVADO',estadoValidacion:'CONFIRMADO',evidencias:['ev1']}],factores:[{id:'f',codigo:code,estado:'RECHAZADO',origen:'IA_VISUAL',evidencias:['ev1']}],seguridad:[{id:'s',origen:'IA_VISUAL',descripcion:'s',estado:'OBSERVADO',evidencias:['ev1']}]});const before=structuredClone(s);reconciliarResultadoIA(s,result({observaciones:[o('o')],factores:[f(code)],seguridad:[{texto:'s',estado:'OBSERVADO',evidencias:['E1']}]}),opts());assert.deepEqual(s.observaciones[0],before.observaciones[0]);assert.deepEqual(s.factores[0],before.factores[0]);assert.deepEqual(s.seguridad[0],before.seguridad[0])});
test('un rechazo genera una propuesta por decisión individual y no duplica reanálisis',()=>{
 for(const estado of ['PENDIENTE','CONFIRMADO','MODIFICADO']){
  const rechazo={id:'rechazo',origen:'IA_VISUAL',descripcion:'hallazgo',clasificacion:'OBSERVADO',estadoValidacion:'RECHAZADO',evidencias:['ev1']};
  const s=state({observaciones:[rechazo]}),r=result({observaciones:[o('hallazgo')]});
  reconciliarResultadoIA(s,r,opts());
  assert.equal(s.observaciones.length,2);assert.deepEqual(s.observaciones[1].yaRechazado,{id:'rechazo'});
  s.observaciones[1].estadoValidacion=estado;
  const snapshot=structuredClone(s.observaciones);
  const segunda=reconciliarResultadoIA(s,r,opts());
  assert.deepEqual(s.observaciones,snapshot);assert.equal(segunda.omitidas.length,1);
 }
 const rechazoOriginal={id:'rechazo-original',origen:'IA_VISUAL',descripcion:'hallazgo',clasificacion:'OBSERVADO',estadoValidacion:'RECHAZADO',evidencias:['ev1']};
 const s=state({observaciones:[rechazoOriginal]}),r=result({observaciones:[o('hallazgo')]});
 reconciliarResultadoIA(s,r,opts());
 const sucesora=s.observaciones[1];
 assert.deepEqual(sucesora.yaRechazado,{id:'rechazo-original'});
 sucesora.estadoValidacion='RECHAZADO';
 reconciliarResultadoIA(s,r,opts());
 assert.equal(s.observaciones.length,3);
 const siguiente=s.observaciones[2];
 assert.equal(siguiente.estadoValidacion,'PENDIENTE');
 assert.deepEqual(siguiente.yaRechazado,{id:sucesora.id});
 const snapshot=structuredClone(s.observaciones);
 const tercera=reconciliarResultadoIA(s,r,opts());
 assert.deepEqual(s.observaciones,snapshot);assert.equal(tercera.omitidas.length,1);
});
test('MODIFICADO con mismas evidencias y texto o clasificación distinta queda indeterminado',()=>{
 const mod={id:'mod',origen:'IA_VISUAL',descripcion:'criterio profesional cambiado',clasificacion:'ESTIMADO',estadoValidacion:'MODIFICADO',evidencias:['ev1']};
 const s=state({observaciones:[mod]}),before=structuredClone(mod);
 const c=reconciliarResultadoIA(s,result({observaciones:[o('texto IA original','OBSERVADO')]}),opts());
 assert.deepEqual(s.observaciones,[before]);
 assert.equal(c.indeterminadas.length,1);
 assert.equal(c.indeterminadas[0].propuesta.texto,'texto IA original');
 assert.match(c.indeterminadas[0].motivo,/posible correspondencia/i);
 assert.deepEqual(c.indeterminadas[0].registrosNoComparables,['mod']);
});
test('propuestas sin evidencia, con etiqueta ausente, ambigua o ajena quedan solo en indeterminadas',()=>{
 const s=state(),c=reconciliarResultadoIA(s,result({observaciones:[
  o('sin evidencia','OBSERVADO',[]),o('inexistente','OBSERVADO',['E9']),
  o('ambigua','OBSERVADO',['EXTRA']),o('ajena','OBSERVADO',['FOREIGN']),
 ]}),opts([{etiqueta:'EXTRA',id:'ev1'},{etiqueta:'EXTRA',id:'ev2'},{etiqueta:'FOREIGN',id:'fuera'}]));
 assert.equal(s.observaciones.length,0);
 assert.equal(c.indeterminadas.length,4);
 assert.deepEqual(c.indeterminadas.map(x=>x.propuesta.texto),['sin evidencia','inexistente','ambigua','ajena']);
 assert.ok(c.indeterminadas.every(x=>x.motivo&&x.propuesta.evidenciasResueltas.length===0));
});
test('una indeterminación exacta se conserva una vez entre corridas y no se fusiona por texto parecido',()=>{
 const s=state(),repetida=o('texto exacto','OBSERVADO',['E9']);
 const c1=reconciliarResultadoIA(s,result({observaciones:[repetida]}),opts());
 const c2=reconciliarResultadoIA(s,result({observaciones:[repetida]}),opts());
 assert.equal(s.observaciones.length,0);
 assert.equal(c1.indeterminadas.length,1);
 assert.equal(c2.indeterminadas.length,0);
 assert.equal(c2.repetidasIndeterminadas.length,1);
 assert.equal(c2.repetidasIndeterminadas[0].repetidaDe.corridaId,c1.id);
 const c3=reconciliarResultadoIA(s,result({observaciones:[o('texto exacto distinto','OBSERVADO',['E9'])]}),opts());
 assert.equal(c3.indeterminadas.length,1);
 assert.equal(c3.indeterminadas[0].propuesta.texto,'texto exacto distinto');
});
test('dos propuestas idénticas con evidencias irresueltas en una respuesta no crean hallazgos duplicados',()=>{
 const s=state(),c=reconciliarResultadoIA(s,result({observaciones:[o('misma','OBSERVADO',['E9']),o('misma','OBSERVADO',['E9'])]}),opts());
 assert.equal(s.observaciones.length,0);
 assert.equal(c.indeterminadas.length,1);
 assert.equal(c.repetidasIndeterminadas.length,1);
});
test('evidencias históricas eliminadas quedan intactas y bloquean duplicados automáticos',()=>{
 const code=PROTOCOLO_886[0].codigo;
 const obs={id:'obs-vieja',origen:'IA_VISUAL',descripcion:'hallazgo viejo',clasificacion:'OBSERVADO',estadoValidacion:'PENDIENTE',evidencias:['borrada']};
 const facOld={id:'fac-viejo',origen:'IA_VISUAL',codigo:code,estado:'PROPUESTA IA',evidencias:['borrada']};
 const seg={id:'seg-vieja',origen:'IA_VISUAL',descripcion:'riesgo viejo',estado:'OBSERVADO',evidencias:['borrada']};
 const s=state({observaciones:[obs],factores:[facOld],seguridad:[seg]}),before=structuredClone(s);
 const c=reconciliarResultadoIA(s,result({observaciones:[o('hallazgo viejo')],factores:[f(code)],seguridad:[{texto:'riesgo viejo',estado:'OBSERVADO',evidencias:['E1']}]}),opts());
 assert.deepEqual(s.observaciones,[before.observaciones[0]]);
 assert.deepEqual(s.factores,[before.factores[0]]);
 assert.deepEqual(s.seguridad,[before.seguridad[0]]);
 assert.equal(c.indeterminadas.length,3);
 assert.ok(c.indeterminadas.every(x=>x.registrosNoComparables.length===1));
});
test('criterio de factores conserva coincidencia por una evidencia real compartida',()=>{
 const code=PROTOCOLO_886[0].codigo;
 const previo={id:'factor',origen:'IA_VISUAL',codigo:code,estado:'PROPUESTA IA',evidencias:['ev1']};
 const s=state({factores:[previo]});
 const c=reconciliarResultadoIA(s,result({factores:[f(code,['E1','E2'])]}),opts());
 assert.equal(s.factores.length,1);
 assert.deepEqual(c.omitidas[0].registrosCoincidentes,['factor']);
});
test('rechazos de observaciones se encadenan una vez por decisión individual',()=>{
 const s=state({observaciones:[{id:'B',origen:'IA_VISUAL',descripcion:'x',clasificacion:'OBSERVADO',estadoValidacion:'RECHAZADO',evidencias:['ev1']}]});
 const r=result({observaciones:[o('x')]});
 reconciliarResultadoIA(s,r,opts());
 assert.equal(s.observaciones.length,2);assert.deepEqual(s.observaciones[1].yaRechazado,{id:'B'});
 reconciliarResultadoIA(s,r,opts());assert.equal(s.observaciones.length,2);
 s.observaciones[1].estadoValidacion='RECHAZADO';
 reconciliarResultadoIA(s,r,opts());
 assert.equal(s.observaciones.length,3);assert.deepEqual(s.observaciones[2].yaRechazado,{id:s.observaciones[1].id});
 const snapshot=structuredClone(s.observaciones);
 reconciliarResultadoIA(s,r,opts());assert.deepEqual(s.observaciones,snapshot);
});
test('factores se deduplican dentro de respuesta y encadenan rechazos por decisión',()=>{
 const code=PROTOCOLO_886[0].codigo;
 const s=state({factores:[{id:'B',origen:'IA_VISUAL',codigo:code,estado:'RECHAZADO',evidencias:['ev1']}]});
 const r=result({factores:[f(code),f(code)]});
 const first=reconciliarResultadoIA(s,r,opts());
 assert.equal(s.factores.length,2);assert.equal(first.agregadas.factores.length,1);assert.equal(first.omitidas.length,1);
 assert.deepEqual(s.factores[1].yaRechazado,{id:'B'});
 reconciliarResultadoIA(s,r,opts());assert.equal(s.factores.length,2);
 s.factores[1].estado='RECHAZADO';
 reconciliarResultadoIA(s,r,opts());assert.equal(s.factores.length,3);
 assert.deepEqual(s.factores[2].yaRechazado,{id:s.factores[1].id});
 const snapshot=structuredClone(s.factores);
 reconciliarResultadoIA(s,r,opts());assert.deepEqual(s.factores,snapshot);
});
test('seguridad deduplica propuestas equivalentes dentro de la misma respuesta',()=>{
 const s=state(),r=result({seguridad:[
  {texto:'obstáculo',estado:'OBSERVADO',evidencias:['E1']},
  {texto:' obstáculo ',estado:'OBSERVADO',evidencias:['E1']},
 ]});
 const c=reconciliarResultadoIA(s,r,opts());
 assert.equal(s.seguridad.length,1);assert.equal(c.agregadas.seguridad.length,1);assert.equal(c.omitidas.length,1);
});

test('H1: una observación MODIFICADO con contenido profesional distinto queda indeterminada',()=>{
 const editada={
  id:'obs-editada',origen:'IA_VISUAL',descripcion:'postura actualizada',
  descripcionOriginalIA:'postura original',clasificacion:'OBSERVADO',
  clasificacionOriginalIA:'ESTIMADO',estadoValidacion:'MODIFICADO',evidencias:['ev1'],
 };
 const s=state({observaciones:[editada]});
 const c=reconciliarResultadoIA(s,result({
  observaciones:[o('postura original','ESTIMADO',['E1'])],
 }),opts());
 assert.deepEqual(s.observaciones,[editada]);
 assert.equal(c.agregadas.observaciones.length,0);
 assert.equal(c.indeterminadas.length,1);
 assert.deepEqual(c.indeterminadas[0].registrosNoComparables,['obs-editada']);
});

test('H3: una observación MODIFICADO no bloquea otra observación distinta de la misma evidencia',()=>{
 const modificada={
  id:'obs-modificada',origen:'IA_VISUAL',descripcion:'criterio profesional de la primera postura',
  descripcionOriginalIA:'postura original de la primera observación',clasificacion:'ESTIMADO',
  clasificacionOriginalIA:'OBSERVADO',estadoValidacion:'MODIFICADO',evidencias:['ev1'],
 };
 const confirmada={
  id:'obs-confirmada',origen:'IA_VISUAL',descripcion:'segunda postura de la misma foto',
  clasificacion:'OBSERVADO',estadoValidacion:'CONFIRMADO',evidencias:['ev1'],
 };
 const s=state({observaciones:[modificada,confirmada]});
 const anteriores=structuredClone(s.observaciones);
 const c=reconciliarResultadoIA(s,result({
  observaciones:[o('segunda postura de la misma foto','OBSERVADO',['E1'])],
 }),opts());
 assert.deepEqual(s.observaciones,anteriores);
 assert.equal(c.indeterminadas.length,0);
 assert.equal(c.agregadas.observaciones.length,0);
 assert.deepEqual(c.omitidas.map(x=>x.registrosCoincidentes),[['obs-confirmada']]);
});
test('H1: no combina descripción actual con clasificación original',()=>{
 const cruzada={
  id:'obs-cruzada',origen:'IA_VISUAL',descripcion:'postura actual',
  descripcionOriginalIA:'otra postura',clasificacion:'OBSERVADO',
  clasificacionOriginalIA:'ESTIMADO',estadoValidacion:'MODIFICADO',evidencias:['ev1'],
 };
 const segunda={
  id:'obs-modificada-2',origen:'IA_VISUAL',descripcion:'otro hallazgo',
  clasificacion:'NO_DETERMINABLE',estadoValidacion:'MODIFICADO',evidencias:['ev1'],
 };
 const anteriores=structuredClone([cruzada,segunda]);
 const s=state({observaciones:anteriores});
 const c=reconciliarResultadoIA(s,result({
  observaciones:[o('postura actual','ESTIMADO',['E1'])],
 }),opts());
 assert.deepEqual(s.observaciones,anteriores);
 assert.equal(c.omitidas.some(x=>x.registrosCoincidentes?.includes('obs-cruzada')),false);
 assert.ok(c.indeterminadas.some(x=>
  x.registrosNoComparables?.includes('obs-cruzada') &&
  x.registrosNoComparables.includes('obs-modificada-2')
 ));
});
