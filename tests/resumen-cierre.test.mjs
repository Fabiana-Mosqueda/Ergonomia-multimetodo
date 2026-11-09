import test from 'node:test';
import assert from 'node:assert/strict';
import {contarResumenCierre} from '../app/resumenCierre.js';

const CONFIRMADO = 'CONFIRMADO';

test('observaciones confirmadas no se confunden con posturas estructuradas', () => {
  const resumen = contarResumenCierre({
    observaciones: Array.from({length: 3}, (_, i) => ({id: `obs-${i}`, clasificacion: 'OBSERVADO', estadoValidacion: CONFIRMADO})),
    posturasConfirmadas: [],
  });

  assert.equal(resumen.observacionesConfirmadas, 3);
  assert.equal(resumen.posturas, 0);
});

test('el resumen mantiene compatibilidad con observaciones legacy confirmadas', () => {
  const resumen = contarResumenCierre({observaciones: [{estado: 'CONFIRMADO POR PROFESIONAL'}]});
  assert.equal(resumen.observacionesConfirmadas, 1);
});

test('factores 886 propuestos no se confunden con exposiciones caracterizadas', () => {
  const resumen = contarResumenCierre({
    factores: [{estado: 'PROPUESTA IA'}, {estado: 'PROPUESTA IA'}],
    exposiciones: [],
  });

  assert.equal(resumen.factores, 2);
  assert.equal(resumen.factoresPendientes, 2);
  assert.equal(resumen.exposiciones, 0);
});

test('factores confirmados y rechazados no están pendientes', () => {
  const resumen = contarResumenCierre({factores: [
    {estado: CONFIRMADO},
    {estado: 'RECHAZADO'},
  ]});

  assert.equal(resumen.factores, 2);
  assert.equal(resumen.factoresPendientes, 0);
});

test('los contadores existentes mantienen colección y significado', () => {
  const resumen = contarResumenCierre({
    evidencias: [{}], exposiciones: [{}, {}], posturasConfirmadas: [{}],
    factores: [{estado: 'NO DETERMINABLE'}], datos: [{}, {}, {}],
    resultados: [{}], intentosNIOSH: [{}, {}],
  });

  assert.deepEqual({
    evidencias: resumen.evidencias,
    exposiciones: resumen.exposiciones,
    posturas: resumen.posturas,
    factores: resumen.factores,
    datos: resumen.datos,
    resultados: resumen.resultados,
    intentosNIOSH: resumen.intentosNIOSH,
  }, {
    evidencias: 1, exposiciones: 2, posturas: 1, factores: 1,
    datos: 3, resultados: 1, intentosNIOSH: 2,
  });
  assert.equal(resumen.factoresPendientes, 0);
});
