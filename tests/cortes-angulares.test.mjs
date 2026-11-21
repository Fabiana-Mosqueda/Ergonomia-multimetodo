import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {advertenciasCercaniaCorte,MARGEN_CORTE_GRADOS} from '../app/modules/cortesAngulares.js';

test('los cortes RULA marcan ambiguos y cercanía hasta 5° sin cambiar el valor',()=>{
  assert.equal(MARGEN_CORTE_GRADOS,5);
  const warning=advertenciasCercaniaCorte([{key:'rula.ua.izq.angulo',valor:41,metodo:'MEDIAPIPE_POSE_2D_GEOMETRY',versionMetodo:'1.1'}],'RULA');
  assert.equal(warning.length,1);
  assert.match(warning[0],/corte RULA de 45° \(límite ambiguo\)/);
  assert.equal(advertenciasCercaniaCorte([{key:'rula.ua.izq.angulo',valor:39.9,metodo:'MEDIAPIPE_POSE_2D_GEOMETRY',versionMetodo:'1.1'}],'RULA').length,0);
});

test('REBA advierte alrededor de cortes ambiguos de brazo y tronco',()=>{
  const warnings=advertenciasCercaniaCorte([
    {key:'rula.ua.der.angulo',valor:45,metodo:'MEDIAPIPE_POSE_2D_GEOMETRY',versionMetodo:'1.1'},
    {key:'rula.tronco.angulo',valor:24,metodo:'MEDIAPIPE_POSE_2D_GEOMETRY',versionMetodo:'1.1'},
  ],'REBA');
  assert.equal(warnings.length,2);
  assert.ok(warnings.every(item=>item.includes('límite ambiguo')));
});

test('el corte RULA de 20° del brazo en extensión se identifica como inequívoco',()=>{
  const warnings=advertenciasCercaniaCorte([{key:'rula.ua.izq.angulo',valor:20,sentido:'EXTENSION',metodo:'MEDIAPIPE_POSE_2D_GEOMETRY',versionMetodo:'1.1'}],'RULA');
  assert.equal(warnings.length,1);
  assert.doesNotMatch(warnings[0],/límite ambiguo/);
});

test('solo considera estimaciones geométricas y la interfaz muestra el aviso junto al resultado',async()=>{
  assert.deepEqual(advertenciasCercaniaCorte([{key:'rula.tronco.angulo',valor:20,metodo:'OBSERVACION_CONFIRMADA'}],'RULA'),[]);
  assert.equal(advertenciasCercaniaCorte({'rula.ua.izq.angulo':{valor:20,origen:'ESTIMACION_2D_USADA_EN_EVALUACION'}},'RULA').length,1);
  const html=await readFile(new URL('../app/index.html',import.meta.url),'utf8');
  assert.match(html,/Advertencias: '\+resultado\.advertencias/);
  assert.match(html,/transformado\.advertencias\.some\(texto=>texto\.includes\('ángulo 0°'\)\)/);
  assert.match(html,/e\.neckSentido==='EXTENSION'&&e\.neckAngulo===0/);
});
