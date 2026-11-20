import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

const source = await readFile(new URL('../app/index.html', import.meta.url), 'utf8');

// Lista blanca documentada: idx/cantidades y expresiones booleanas son control;
// recs, verifs y htmlTarjetas son fragmentos ya escapados por sus renderizadores.
const whitelist = ['idx', 'cantidad', 'recs', 'verifs', 'htmlTarjetas', 'yaFueConvertido', 'res.sintesisCliente ? `', 'verifs ? `', 'h.esAlertaPrioritaria ? "prioritaria" : ""', 'h.esAlertaPrioritaria ? "#991b1b" : "#0f172a"', 'h.esAlertaPrioritaria ? "rechazado" : "propuesta"'];

test('los sinks de HTML dinámico de la interfaz mantienen escape en los campos no confiables', () => {
  const unsafeSnippets = [
    "'+x.text+'", "'+x.contexto+'", "'+x.descripcion+'", "'+x.evidencia+'",
    "'+d.nombre+'", "'+d.valor+'", "'+d.unidad+'", "'+d.origen+'", "'+a.resumen+'",
    "'+e.previewUrl+'", "'+req.key+'",
    "${h.titulo}", "${h.disciplina}", "${h.evidenciaObservada}", "${h.riesgoPotencial}",
    "${h.accionInmediataSugerida}", "${h.confianzaLimitacionVisual}", "${res.sintesisCliente}",
    "${item.hallazgo?.titulo", "${item.referencia}", "${r}</li>", "${v}</li>",
    "${errConversion.message", "${detalleLimpio}</strong>"
  ];
  for (const snippet of unsafeSnippets) assert.equal(source.includes(snippet), false, `posible dato sin escapar: ${snippet}`);

  const rendererStart = source.indexOf('function renderizarResultadosPreliminares() {');
  const rendererEnd = source.indexOf('\n  function renderizarHistorialPreliminar()', rendererStart);
  assert.ok(rendererStart >= 0 && rendererEnd > rendererStart, 'renderizador LAF identificado');
  const renderer = source.slice(rendererStart, rendererEnd);
  const interpolations = [...renderer.matchAll(/\$\{([^}]*)\}/g)].map(match => match[1].trim());
  for (const expression of interpolations) {
    if (whitelist.some(allowed => expression === allowed || expression.startsWith(allowed + ' ?') || allowed.endsWith('`') && expression.startsWith(allowed))) continue;
    assert.match(expression, /^escaparHTML\(/, 'interpolación dinámica sin escapar: ${' + expression + '}');
  }
});

test('el informe preliminar y las colecciones de texto IA neutralizan un payload HTML', async () => {
  const payload = '<img src=x onerror=alert(1)>';
  const escaper = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
  const start = source.indexOf('function renderInformePreliminar(){');
  const end = source.indexOf('\nfunction normalizarDato', start);
  assert.ok(start >= 0 && end > start);
  const box = { hidden: true, innerHTML: '' };
  const render = vm.runInNewContext(`(${source.slice(start, end)})`, {
    state: { evidencias: [{}], aiAnalysis: { resumen: payload, observaciones: [], factores: [], metodos: [], datos_por_confirmar: [] }, corridasIA: [] },
    $: () => box, escaparHTML: escaper
  });
  render();
  assert.ok(box.innerHTML.includes('&lt;img src=x onerror=alert(1)&gt;'));
  assert.doesNotMatch(box.innerHTML, /<img src=x onerror=/);

  async function renderizarColeccion(selector, estado) {
    const marker = `$('${selector}').innerHTML=`;
    const assignmentStart = source.indexOf(marker);
    const assignmentEnd = source.indexOf('\n', assignmentStart);
    assert.ok(assignmentStart >= 0 && assignmentEnd > assignmentStart, `asignación ${selector} identificada`);
    const output = { innerHTML: '' };
    const badgeStart = source.indexOf('function badge(');
    const badgeEnd = source.indexOf('\nfunction renderInformePreliminar', badgeStart);
    const badge = vm.runInNewContext(`(${source.slice(badgeStart, badgeEnd)})`, { escaparHTML: escaper });
    vm.runInNewContext(source.slice(assignmentStart, assignmentEnd), {
      state: estado, $: id => id === selector ? output : null, badge, escaparHTML: escaper, String, Array
    });
    return output.innerHTML;
  }
  for (const [selector, state] of [
    ['manifList', { manifestaciones: [{ text: payload, contexto: payload }] }],
    ['dudaList', { dudas: [{ text: payload, evidencia: payload }] }],
    ['segList', { seguridad: [{ estado: 'PENDIENTE', descripcion: payload }] }]
  ]) {
    const html = await renderizarColeccion(selector, state);
    assert.ok(html.includes('&lt;img src=x onerror=alert(1)&gt;'), selector);
    assert.doesNotMatch(html, /<img src=x onerror=/, selector);
  }

  const lafStart = source.indexOf('function renderizarResultadosPreliminares() {');
  const lafEnd = source.indexOf('\n  function renderizarHistorialPreliminar()', lafStart);
  const container = { innerHTML: '', querySelectorAll: () => [] };
  const document = { getElementById: id => id === 'lafResultadosPreliminares' ? container : null };
  const laf = vm.runInNewContext(`(${source.slice(lafStart, lafEnd)})`, {
    document, estadoPreliminar: { ultimoResultado: { sintesisCliente: payload, hallazgos: [{ id: '1', titulo: payload, disciplina: payload, nivelAtencionPreliminar: payload, evidenciaObservada: payload, riesgoPotencial: payload, recomendacionesPreliminares: [payload], accionInmediataSugerida: payload, informacionFaltaVerificar: [payload], confianzaLimitacionVisual: payload }] } },
    leerRegistroConversiones: () => ({}), escaparHTML: escaper
  });
  laf();
  assert.ok(container.innerHTML.includes('&lt;img src=x onerror=alert(1)&gt;'));
  assert.doesNotMatch(container.innerHTML, /<img src=x onerror=/);

  const historyStart = source.indexOf('function renderizarHistorialPreliminar() {');
  const nextFunction = source.indexOf('\n  function ', historyStart + 10);
  const nextAsyncFunction = source.indexOf('\n  async function ', historyStart + 10);
  const historyEnd = [nextFunction, nextAsyncFunction].filter(position => position >= 0).sort((a, b) => a - b)[0];
  assert.ok(historyStart >= 0 && historyEnd > historyStart, 'renderizador de historial LAF identificado');
  const historyBox = { innerHTML: '', querySelectorAll: () => [] };
  const history = vm.runInNewContext(`(${source.slice(historyStart, historyEnd)})`, {
    document: { getElementById: id => id === 'lafHistorialPreliminarBox' ? historyBox : null },
    leerGuardadosPreliminares: () => [{ id: 'history-1', referencia: payload, hallazgo: { id: 'history-1', titulo: payload } }],
    leerRegistroConversiones: () => ({}), escaparHTML: escaper
  });
  history();
  assert.ok(historyBox.innerHTML.includes('&lt;img src=x onerror=alert(1)&gt;'));
  assert.doesNotMatch(historyBox.innerHTML, /<img src=x onerror=/);
});
