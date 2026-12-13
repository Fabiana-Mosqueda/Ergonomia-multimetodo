import test from 'node:test';
import assert from 'node:assert/strict';
import { calcularPosturaCorregida, anguloEntre, METAS } from '../app/modules/posturaCorregida.js';

// Persona sentada con tronco inclinado 30°, cuello flexionado, brazo adelantado y codo casi recto.
const sin = (g) => Math.sin(g * Math.PI / 180), cos = (g) => Math.cos(g * Math.PI / 180);
function postura() {
  const t = 30, L = 0.5;
  const hombro = (x) => ({ x, y: L * cos(t), z: -L * sin(t) });
  return new Map(Object.entries({
    23: { x: 0.13, y: 0, z: 0 }, 24: { x: -0.13, y: 0, z: 0 },
    11: hombro(0.19), 12: hombro(-0.19),
    7: { x: 0.07, y: L * cos(t) + 0.15, z: -L * sin(t) - 0.15 }, 8: { x: -0.07, y: L * cos(t) + 0.15, z: -L * sin(t) - 0.15 },
    13: { x: 0.19, y: L * cos(t) - 0.15, z: -L * sin(t) - 0.25 }, 14: { x: -0.19, y: L * cos(t) - 0.15, z: -L * sin(t) - 0.25 },
    15: { x: 0.19, y: L * cos(t) - 0.25, z: -L * sin(t) - 0.52 }, 16: { x: -0.19, y: L * cos(t) - 0.25, z: -L * sin(t) - 0.52 }
  }).map(([k, v]) => [Number(k), v]));
}
const medio = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2 });
const sub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });

test('endereza el tronco hasta la meta y conserva las caderas', () => {
  const { puntos, cambios } = calcularPosturaCorregida(postura(), { Tronco: true });
  const tronco = sub(medio(puntos.get(11), puntos.get(12)), medio(puntos.get(23), puntos.get(24)));
  assert.ok(Math.abs(anguloEntre(tronco, { x: 0, y: 1, z: 0 }) - METAS.Tronco) < 0.01);
  assert.deepEqual(puntos.get(23), postura().get(23));
  assert.equal(cambios[0].segmento, 'Tronco');
  assert.ok(Math.abs(cambios[0].antes - 30) < 0.01);
});

test('lleva cuello, brazo y antebrazo a sus metas', () => {
  const { puntos, cambios } = calcularPosturaCorregida(postura(), { Tronco: true, Cuello: true, Brazo: true, Antebrazo: true });
  const p = (i) => puntos.get(i);
  const ejeTronco = sub(medio(p(11), p(12)), medio(p(23), p(24)));
  assert.ok(Math.abs(anguloEntre(sub(medio(p(7), p(8)), medio(p(11), p(12))), ejeTronco) - METAS.Cuello) < 0.01);
  const abajo = { x: -ejeTronco.x, y: -ejeTronco.y, z: -ejeTronco.z };
  assert.ok(Math.abs(anguloEntre(sub(p(13), p(11)), abajo) - METAS.Brazo) < 0.01);
  assert.ok(Math.abs(anguloEntre(sub(p(15), p(13)), sub(p(13), p(11))) - METAS.Antebrazo) < 0.01);
  assert.deepEqual(cambios.map(c => c.segmento), ['Tronco', 'Cuello', 'Brazo', 'Antebrazo']);
});

test('no toca los segmentos que no hay que corregir ni los que ya están en rango', () => {
  const original = postura();
  const { puntos, cambios } = calcularPosturaCorregida(original, {});
  assert.deepEqual([...puntos], [...original]);
  assert.equal(cambios.length, 0);
  const recto = calcularPosturaCorregida(calcularPosturaCorregida(original, { Tronco: true }).puntos, { Tronco: true });
  assert.equal(recto.cambios.length, 0, 'un tronco ya en meta no se vuelve a mover');
});

test('no modifica el mapa de entrada', () => {
  const original = postura();
  const copia = JSON.stringify([...original]);
  calcularPosturaCorregida(original, { Tronco: true, Cuello: true, Brazo: true, Antebrazo: true });
  assert.equal(JSON.stringify([...original]), copia);
});
