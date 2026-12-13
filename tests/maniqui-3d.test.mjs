import test from 'node:test';
import assert from 'node:assert/strict';
import { construirPiezasManiqui, ajustarColor, mezclarColor, PROPORCIONES } from '../app/modules/maniqui3D.js';

const pose = (extra = {}) => new Map(Object.entries({
  0: { x: 0, y: 0.66, z: -0.1 }, 7: { x: 0.07, y: 0.64, z: 0 }, 8: { x: -0.07, y: 0.64, z: 0 },
  11: { x: 0.19, y: 0.45, z: 0 }, 12: { x: -0.19, y: 0.45, z: 0 },
  13: { x: 0.22, y: 0.2, z: 0 }, 14: { x: -0.22, y: 0.2, z: 0 }, 15: { x: 0.22, y: 0, z: -0.1 }, 16: { x: -0.22, y: 0, z: -0.1 },
  23: { x: 0.13, y: 0, z: 0 }, 24: { x: -0.13, y: 0, z: 0 }, 25: { x: 0.14, y: -0.45, z: 0 }, 26: { x: -0.14, y: -0.45, z: 0 },
  27: { x: 0.14, y: -0.9, z: 0 }, 28: { x: -0.14, y: -0.9, z: 0 }, 31: { x: 0.14, y: -0.95, z: -0.12 }, 32: { x: -0.14, y: -0.95, z: -0.12 },
  ...extra
}).map(([k, v]) => [Number(k), v]));

test('arma cabeza, cuello, tronco, extremidades, manos y pies con volumen', () => {
  const piezas = construirPiezasManiqui(pose());
  const tipos = piezas.reduce((acc, p) => ((acc[p.tipo] = (acc[p.tipo] || 0) + 1), acc), {});
  assert.equal(tipos.tronco, 1);
  assert.equal(tipos.esfera, 3, 'cabeza + 2 manos');
  assert.equal(tipos.capsula, 12, 'cuello + pelvis + 4 brazos + 4 piernas + 2 pies');
  const cabeza = piezas.find(p => p.segmento === 'Cabeza');
  assert.ok(Math.abs(cabeza.radio - 0.38 * PROPORCIONES.cabeza) < 1e-9, 'el tamaño escala con el ancho de hombros');
});

test('ordena las piezas de la más lejana a la más cercana', () => {
  const piezas = construirPiezasManiqui(pose());
  for (let i = 1; i < piezas.length; i++) assert.ok(piezas[i - 1].profundidad >= piezas[i].profundidad);
});

test('el cuello nunca se dibuja delante de la cabeza ni del tronco', () => {
  const piezas = construirPiezasManiqui(pose());
  const orden = (seg) => piezas.findIndex(p => p.segmento === seg);
  assert.ok(orden('Cuello') < orden('Cabeza'));
  assert.ok(orden('Cuello') < orden('Tronco'));
});

test('marca como reconstruidas las piezas que usan puntos completados por simetría', () => {
  const origen = new Map([[13, { reconstructed: true }]]);
  const piezas = construirPiezasManiqui(pose(), origen);
  const brazos = piezas.filter(p => p.segmento === 'Brazo');
  assert.equal(brazos.filter(p => p.reconstruido).length, 1);
});

test('sin hombros no dibuja nada y separa la cabeza si quedó pegada a los hombros', () => {
  assert.deepEqual(construirPiezasManiqui(new Map()), []);
  const pegada = construirPiezasManiqui(pose({ 7: { x: 0.02, y: 0.46, z: 0 }, 8: { x: -0.02, y: 0.46, z: 0 } }));
  const cabeza = pegada.find(p => p.segmento === 'Cabeza');
  assert.ok(cabeza.centro.y > 0.45 + cabeza.radio, 'la cabeza queda por encima de los hombros');
});

test('ajusta y mezcla colores hexadecimales', () => {
  assert.equal(ajustarColor('#000000', 1), '#ffffff');
  assert.equal(ajustarColor('#ffffff', -1), '#000000');
  assert.equal(mezclarColor('#000000', '#ffffff', 0.5), '#808080');
  assert.equal(ajustarColor('rojo', 0.5), 'rojo');
});
