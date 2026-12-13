import test from 'node:test';
import assert from 'node:assert/strict';
import {semaforoRiesgo, aperturaTarjetaResultado} from '../app/modules/semaforoRiesgo.js';
import {calcularREBA} from '../app/modules/reba.js';
import {categoriaRiesgoNIOSH} from '../app/directMethodEvaluation.js';

const clase = (metodo, resultado) => semaforoRiesgo(metodo, resultado)?.clase ?? null;

test('RULA: nivel de acción 1 a 4 se traduce a bajo, medio, alto y muy alto', () => {
  assert.equal(clase('RULA', {nivelAccion: 1}), 'riesgo-bajo');
  assert.equal(clase('RULA', {nivelAccion: 2}), 'riesgo-medio');
  assert.equal(clase('RULA', {nivelAccion: 3}), 'riesgo-alto');
  assert.equal(clase({id: 'RULA'}, {nivelAccion: 4}), 'riesgo-muy-alto');
});

test('REBA: inapreciable y bajo comparten verde; 2, 3 y 4 escalan', () => {
  assert.equal(clase('REBA', {nivelAccion: 0}), 'riesgo-bajo');
  assert.equal(clase('REBA', {nivelAccion: 1}), 'riesgo-bajo');
  assert.equal(clase('REBA', {nivelAccion: 2}), 'riesgo-medio');
  assert.equal(clase('REBA', {nivelAccion: 3}), 'riesgo-alto');
  assert.equal(clase('REBA', {nivelAccion: 4}), 'riesgo-muy-alto');
});

test('NIOSH: los cortes coinciden con categoriaRiesgoNIOSH en LI y CLI', () => {
  const casos = [[0.59, 'riesgo-bajo'], [1, 'riesgo-bajo'], [1.01, 'riesgo-medio'], [1.47, 'riesgo-medio'], [3, 'riesgo-medio'], [3.2, 'riesgo-alto']];
  for (const [indice, esperada] of casos) {
    assert.equal(clase('NIOSH_LEVANTAMIENTO', {detalle: {LI: indice}}), esperada, 'LI ' + indice);
    assert.equal(clase('NIOSH_LEVANTAMIENTO', {detalle: {CLI: indice}}), esperada, 'CLI ' + indice);
  }
  // Mismo criterio que el texto que ya muestra la app.
  assert.match(categoriaRiesgoNIOSH(1.47), /moderado/);
  assert.match(categoriaRiesgoNIOSH(0.59), /bajo/);
  assert.match(categoriaRiesgoNIOSH(3.2), /alto/);
});

test('sin datos suficientes no inventa un color', () => {
  assert.equal(semaforoRiesgo('RULA', {}), null);
  assert.equal(semaforoRiesgo('REBA', {nivelAccion: 9}), null);
  assert.equal(semaforoRiesgo('NIOSH_LEVANTAMIENTO', {detalle: {LI: 'abc'}}), null);
  assert.equal(semaforoRiesgo('OWAS', {nivelAccion: 3}), null);
  assert.equal(aperturaTarjetaResultado('RULA', {}), '<article class="result">');
});

test('REBA real: un puntaje calculado lleva el color de su nivel de acción', () => {
  const resultado = calcularREBA({
    neckAngulo: 25, neckSentido: 'FLEXION', neckRotacion: false, neckLateral: false,
    trunkAngulo: 45, trunkSentido: 'FLEXION', trunkRotacion: false, trunkLateral: false,
    legsApoyo: 'BILATERAL_SIMETRICO', legsFlexion: 'NINGUNA',
    upperArmAngulo: 50, upperArmSentido: 'FLEXION', upperArmHombroElevado: false,
    upperArmAbduccion: false, upperArmApoyo: false, lowerArmAngulo: 80,
    wristAngulo: 10, wristDesviacion: 'NINGUNA', cargaKg: 6, cargaBrusca: false,
    acoplamiento: 'REGULAR', actividad: {}
  });
  const nivel = semaforoRiesgo('REBA', resultado);
  assert.ok(nivel, 'el resultado REBA tiene nivel de semáforo');
  const esperado = {0: 'riesgo-bajo', 1: 'riesgo-bajo', 2: 'riesgo-medio', 3: 'riesgo-alto', 4: 'riesgo-muy-alto'}[resultado.nivelAccion];
  assert.equal(nivel.clase, esperado);
});

test('la tarjeta incluye la etiqueta visible además del color', () => {
  const html = aperturaTarjetaResultado('RULA', {nivelAccion: 3});
  assert.equal(html, '<article class="result riesgo-alto"><span class="risk-pill">Riesgo alto</span><br>');
  assert.match(aperturaTarjetaResultado('REBA', {nivelAccion: 2}, 'div'), /^<div class="result riesgo-medio">/);
});
