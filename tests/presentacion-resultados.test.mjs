import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fechaLegible, etiquetaEvidencia, redondear, detalleTecnico} from '../app/modules/presentacionResultados.js';

test('fechaLegible muestra dd/mm/aaaa y hora local sin perder datos no reconocibles', () => {
  assert.equal(fechaLegible('2026-12-13'), '13/12/2026');
  const iso = '2026-12-13T17:25:32.948Z';
  const esperado = new Date(iso);
  const dd = n => String(n).padStart(2, '0');
  assert.equal(fechaLegible(iso), `${dd(esperado.getDate())}/${dd(esperado.getMonth() + 1)}/${esperado.getFullYear()} ${dd(esperado.getHours())}:${dd(esperado.getMinutes())}`);
  assert.equal(fechaLegible(''), 'fecha no informada');
  assert.equal(fechaLegible(undefined, 'sin fecha'), 'sin fecha');
  assert.equal(fechaLegible('anterior'), 'anterior', 'un texto que no es fecha se conserva');
});

test('etiquetaEvidencia usa el orden de la evidencia en el caso', () => {
  const evidencias = [{id: 'a'}, {id: 'b'}];
  assert.equal(etiquetaEvidencia(evidencias, 'b'), 'Evidencia 2');
  assert.equal(etiquetaEvidencia(evidencias, 'zz'), 'evidencia registrada');
  assert.equal(etiquetaEvidencia(evidencias, ''), 'evidencia no asociada');
  assert.equal(etiquetaEvidencia(null, 'a'), 'evidencia registrada');
});

test('redondear deja dos decimales solo para mostrar', () => {
  assert.equal(redondear(1.466095983388533), '1.47');
  assert.equal(redondear(0.5889534420034233), '0.59');
  assert.equal(redondear(6), '6');
  assert.equal(redondear('no disponible'), 'no disponible');
  assert.equal(redondear(null), null);
});

test('detalleTecnico conserva la trazabilidad completa y escapa el texto', () => {
  const html = detalleTecnico([['Evidencia', 'd4ae-<b>x</b>'], ['Vacío', ''], ['Varias', ['e1', 'e2']]]);
  assert.match(html, /^<details class="detalle-tecnico"><summary>Ver detalle técnico<\/summary>/);
  assert.match(html, /Evidencia: d4ae-&lt;b&gt;x&lt;\/b&gt;/);
  assert.match(html, /Varias: e1, e2/);
  assert.doesNotMatch(html, /Vacío/);
  assert.equal(detalleTecnico([]), '');
});

test('la interfaz ya no muestra identificadores ni puntajes crudos fuera del detalle técnico', () => {
  const html = readFileSync(new URL('../app/index.html', import.meta.url), 'utf8');
  assert.equal(html.includes("' · evidencia '+escaparHTML(item.metadata?.evidenciaId"), false);
  assert.equal(html.includes("'<small>Evento '+escaparHTML(evaluacionId)"), false);
  assert.equal(html.includes("'Puntaje/LI: '+comparison.valorBase+"), false);
  assert.match(html, /<button id="technicalReportBtn" type="button" class="cta-informe">/);
});
