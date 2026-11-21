import test from 'node:test';
import assert from 'node:assert/strict';
import { crearPaqueteCaso, leerPaqueteCaso, duplicarCasoComoNuevo } from '../app/modules/casePackage.js';
import { crearPersistenciaCaso } from '../app/persistenciaCaso.js';
import { FakeIndexedDB } from './helpers/fake-indexeddb.mjs';

function makeState(overrides = {}) {
  const original = new Blob(['original-E1-bytes'], { type: 'image/jpeg' });
  const prepared = new Blob(['prepared-E1-bytes'], { type: 'image/webp' });
  return {
    id: 'case-transfer-1', creadoEn: '2026-10-20T10:00:00.000Z', actualizadoEn: '2026-10-20T11:00:00.000Z',
    caso: 'Cesto de limpieza', tarea: 'Traslado', contexto: 'Turno mañana',
    evidencias: [
      { id: 'e1', descripcion: 'E1 — postura de pie', archivoNombre: 'E1.jpg', mime: 'image/webp', archivoSize: 16, originalMime: 'image/jpeg', previewUrl: 'blob:stale', archivoOriginal: original, archivoPreparado: prepared },
      { id: 'e2', descripcion: 'E2 — cesta cerca del suelo', archivoNombre: 'E2.jpg', mime: 'image/jpeg', archivoSize: 16, archivoOriginal: new Blob(['original-E2-bytes'], { type: 'image/jpeg' }), archivoPreparado: null }
    ],
    observaciones: [{ id: 'obs-1', evidencias: ['e1', 'e2'], estadoValidacion: 'CONFIRMADO', texto: 'observación conservada' }],
    datos: [{ id: 'dato-1', evidenciaId: 'e2', metodo: 'REBA', variable: 'tronco.angulo', valor: 30, confirmado: true }],
    estimacionesPosturales: [{ id: 'estimate-1', evidenciaId: 'e1', estado: 'PENDIENTE', angulos: [{ segmento: 'tronco', valor: 30, unidad: 'deg' }] }],
    posturasConfirmadas: [{ id: 'posture-1', evidenciaId: 'e2', estado: 'CONFIRMADO' }],
    resultados: [
      { id: 'result-1', metodo: { id: 'REBA' }, estado: 'VALIDO', valor: 8, resultado: { valorPrincipal: 8 }, fecha: '2026-10-20T11:00:00.000Z' },
      { id: 'result-2', metodo: { id: 'REBA' }, estado: 'VALIDO', valor: 8, resultado: { valorPrincipal: 8 }, fecha: '2026-10-21T11:00:00.000Z', metadata: { evaluacionBaseId: 'result-1', reevaluacionDeId: 'result-1', accionCorrectivaId: 'action-1', posturaId: 'posture-1', evidenciaId: 'e2' } }
    ],
    accionesCorrectivas: [{ id: 'action-1', casoId: 'case-transfer-1', descripcion: 'Ajuste de prueba', estado: 'IMPLEMENTADA', fechaRegistro: '2026-10-20', evaluacionBaseId: 'result-1', metodoBaseId: 'REBA', evidencias: ['e2'] }],
    manifestaciones: [], dudas: [], factores: [], seguridad: [], intentosNIOSH: [], analisisIniciado: true,
    aiAnalysis: { observaciones: ['análisis previo'] }, perfil: {}, organizacion: {}, exposiciones: [], taskMatrix: [], medidas: [], seguimiento: [], ...overrides
  };
}
function asFile(blob) { Object.defineProperty(blob, 'name', { value: 'case.zip' }); return blob; }
function renameZipEntry(blob, from, to) {
  assert.equal(from.length, to.length);
  return blob.arrayBuffer().then(buffer => {
    const bytes = new Uint8Array(buffer), old = new TextEncoder().encode(from), replacement = new TextEncoder().encode(to);
    let found = 0;
    for (let i = 0; i <= bytes.length - 4; i++) {
      const signature = new DataView(bytes.buffer, bytes.byteOffset + i, 4).getUint32(0, true);
      const local = signature === 0x04034b50, central = signature === 0x02014b50;
      if (!local && !central) continue;
      const nameLength = new DataView(bytes.buffer, bytes.byteOffset + i).getUint16(local ? 26 : 28, true);
      const nameStart = i + (local ? 30 : 46);
      if (nameLength !== old.length) continue;
      const candidate = bytes.subarray(nameStart, nameStart + nameLength);
      if (candidate.every((byte, index) => byte === old[index])) { bytes.set(replacement, nameStart); found++; }
    }
    assert.ok(found >= 2, 'el nombre debe aparecer en cabecera local y directorio central');
    return asFile(new Blob([bytes], { type: 'application/zip' }));
  });
}
function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = crc & 1 ? 0xedb88320 ^ (crc >>> 1) : crc >>> 1;
  }
  return (crc ^ 0xffffffff) >>> 0;
}
async function mutateManifest(blob, mutate) {
  const bytes = new Uint8Array(await blob.arrayBuffer()), decoder = new TextDecoder(), encoder = new TextEncoder();
  let local = -1, central = -1, manifestDataOffset = -1, manifestSize = -1;
  for (let i = 0; i <= bytes.length - 4; i++) {
    const signature = new DataView(bytes.buffer, bytes.byteOffset + i, 4).getUint32(0, true);
    if (signature === 0x04034b50 && local < 0 && decoder.decode(bytes.subarray(i + 30, i + 30 + new DataView(bytes.buffer, bytes.byteOffset + i).getUint16(26, true))) === 'manifest.json') {
      local = i; manifestSize = new DataView(bytes.buffer, bytes.byteOffset + i).getUint32(22, true);
      manifestDataOffset = i + 30 + new DataView(bytes.buffer, bytes.byteOffset + i).getUint16(26, true);
    }
    if (signature === 0x02014b50 && decoder.decode(bytes.subarray(i + 46, i + 46 + new DataView(bytes.buffer, bytes.byteOffset + i).getUint16(28, true))) === 'manifest.json') central = i;
  }
  assert.ok(local >= 0 && central >= 0);
  const changed = encoder.encode(mutate(decoder.decode(bytes.subarray(manifestDataOffset, manifestDataOffset + manifestSize))));
  assert.equal(changed.length, manifestSize);
  bytes.set(changed, manifestDataOffset);
  const crc = crc32(changed);
  new DataView(bytes.buffer, bytes.byteOffset + local).setUint32(14, crc, true);
  new DataView(bytes.buffer, bytes.byteOffset + central).setUint32(16, crc, true);
  return asFile(new Blob([bytes], { type: 'application/zip' }));
}

test('ZIP round-trip conserva estado completo, archivos originales/preparados y sus hashes', async () => {
  const state = makeState(), zip = await crearPaqueteCaso(state), decoded = await leerPaqueteCaso(asFile(zip));
  assert.equal(decoded.state.id, state.id);
  assert.equal(decoded.state.resultados[0].valor, 8);
  assert.equal(decoded.state.resultados[0].estado, 'VALIDO');
  assert.equal(decoded.state.resultados.length, 2);
  assert.equal(decoded.state.resultados[1].metadata.evaluacionBaseId, 'result-1');
  assert.equal(decoded.state.accionesCorrectivas[0].descripcion, 'Ajuste de prueba');
  assert.equal(decoded.state.datos[0].confirmado, true);
  assert.equal(decoded.state.estimacionesPosturales[0].estado, 'PENDIENTE');
  assert.equal(decoded.state.evidencias[0].previewUrl, '');
  assert.equal(decoded.assets.length, 2);
  const e1 = decoded.assets.find(item => item.evidenciaId === 'e1');
  assert.equal(e1.original.type, 'image/jpeg');
  assert.equal(e1.preparado.type, 'image/webp');
  assert.equal(await e1.original.text(), 'original-E1-bytes');
  assert.equal(await e1.preparado.text(), 'prepared-E1-bytes');
  assert.equal(await decoded.assets.find(item => item.evidenciaId === 'e2').original.text(), 'original-E2-bytes');
});

test('un ZIP legacy se abre migrando esquema y reglas con advertencias de referencias rotas', async () => {
  const state=makeState();
  delete state.schemaVersion;
  state.resultados=[{id:'eval-legacy',metodo:{id:'RULA'},resultado:{valorPrincipal:4},metadata:{evidenciaId:'ev-missing'}}];
  const parsed=await leerPaqueteCaso(asFile(await crearPaqueteCaso(state)));
  assert.equal(parsed.state.schemaVersion,'1.0');
  assert.equal(parsed.state.migratedFromSchemaVersion,'legacy');
  assert.equal(parsed.state.resultados[0].reglasVersion,'legacy');
  assert.ok(parsed.warnings.some(message=>message.includes('ev-missing')));
  assert.equal(parsed.state.resultados[0].resultado.valorPrincipal,4);
});

test('la importación y guardado posterior toleran referencias legacy rotas y bloquean referencias nuevas', async () => {
  const state=makeState();delete state.schemaVersion;
  state.resultados=[{id:'eval-legacy',metodo:{id:'RULA'},resultado:{valorPrincipal:4},metadata:{evidenciaId:'ev-missing'}}];
  const parsed=await leerPaqueteCaso(asFile(await crearPaqueteCaso(state)));
  const store=crearPersistenciaCaso({indexedDB:new FakeIndexedDB(),localStorage:null});
  const imported=await store.importCase(parsed.state,parsed.assets,parsed.packageId);
  assert.equal(imported.status,'imported');
  const reopened=await store.openCase(parsed.state.id);
  const assets=new Map(reopened.assets.map(asset=>[asset.evidenciaId,asset]));
  reopened.state.evidencias=reopened.state.evidencias.map(evidence=>({...evidence,archivoOriginal:assets.get(evidence.id)?.original,archivoPreparado:assets.get(evidence.id)?.preparado||assets.get(evidence.id)?.original}));
  reopened.state.caso='Legacy revisado';
  await store.saveCase(reopened.state);
  const broken=structuredClone(reopened.state);
  broken.resultados.push({id:'eval-new',metodo:{id:'RULA'},evidenciaIds:['ev-new-missing']});
  await assert.rejects(store.saveCase(broken),/evidencia.*ev-new-missing/);
});

test('rechaza un ZIP corrupto por CRC antes de producir datos importables', async () => {
  const zip = await crearPaqueteCaso(makeState()), bytes = new Uint8Array(await zip.arrayBuffer());
  const marker = new TextEncoder().encode('original-E1-bytes');
  let offset = -1;
  outer: for (let i = 0; i <= bytes.length - marker.length; i++) {
    for (let j = 0; j < marker.length; j++) if (bytes[i + j] !== marker[j]) continue outer;
    offset = i; break;
  }
  assert.notEqual(offset, -1); bytes[offset] ^= 1;
  await assert.rejects(leerPaqueteCaso(asFile(new Blob([bytes], { type: 'application/zip' }))), /CRC/);
});

test('rechaza archivos originales faltantes antes de permitir persistencia', async () => {
  const zip = await crearPaqueteCaso(makeState());
  const missing = await renameZipEntry(zip, 'media/0000-original.bin', 'media/9999-original.bin');
  await assert.rejects(leerPaqueteCaso(missing), /Falta un archivo fotográfico requerido/);
});

test('rechaza una versión de paquete no compatible antes de permitir persistencia', async () => {
  const zip = await crearPaqueteCaso(makeState());
  const incompatible = await mutateManifest(zip, text => text.replace('"formatVersion":1', '"formatVersion":2'));
  await assert.rejects(leerPaqueteCaso(incompatible), /formato o versión de esquema no compatible/);
});

test('importa en almacenamiento vacío, conserva el borrador, reabre con medios y evita duplicados', async () => {
  const exported = makeState(), zip = await crearPaqueteCaso(exported), parsed = await leerPaqueteCaso(asFile(zip));
  const idb = new FakeIndexedDB(), store = crearPersistenciaCaso({ indexedDB: idb, localStorage: null });
  const draft = makeState({ id: 'active-draft', caso: 'Borrador que no se reemplaza', evidencias: [], resultados: [], accionesCorrectivas: [] });
  await store.saveDraft(draft);
  const first = await store.importCase(parsed.state, parsed.assets, parsed.packageId);
  assert.equal(first.status, 'imported');
  assert.equal((await store.loadDraft(makeState())).state.caso, 'Borrador que no se reemplaza');
  assert.equal((await store.listCases()).length, 1);
  const duplicate = await store.importCase(parsed.state, parsed.assets, parsed.packageId);
  assert.equal(duplicate.status, 'duplicate');
  assert.equal((await store.listCases()).length, 1);
  assert.equal((await store.loadDraft(makeState())).state.id, 'active-draft');
  const reopened = await crearPersistenciaCaso({ indexedDB: idb, localStorage: null }).openCase(exported.id);
  assert.equal(reopened.state.resultados.length, 2);
  assert.equal(reopened.state.resultados[1].metadata.accionCorrectivaId, 'action-1');
  assert.equal(reopened.state.accionesCorrectivas[0].estado, 'IMPLEMENTADA');
  assert.equal(reopened.state.resultados[0].valor, 8);
  assert.equal(reopened.state.estimacionesPosturales[0].estado, 'PENDIENTE');
  assert.deepEqual(reopened.assets.map(asset => asset.evidenciaId).sort(), ['e1', 'e2']);
  assert.equal(await reopened.assets.find(asset => asset.evidenciaId === 'e1').original.text(), 'original-E1-bytes');
});

test('una colisión de caso no sobrescribe y la copia nueva remapea referencias de evidencia', async () => {
  const parsed = await leerPaqueteCaso(asFile(await crearPaqueteCaso(makeState())));
  const idb = new FakeIndexedDB(), store = crearPersistenciaCaso({ indexedDB: idb, localStorage: null });
  await store.saveCase(makeState({ caso: 'Caso preexistente', evidencias: [], resultados: [], accionesCorrectivas: [] }));
  const conflict = await store.importCase(parsed.state, parsed.assets, parsed.packageId);
  assert.equal(conflict.status, 'conflict');
  assert.equal((await store.openCase('case-transfer-1')).state.caso, 'Caso preexistente');
  const copy = duplicarCasoComoNuevo(parsed, { idFactory: (() => { let i = 0; return () => 'new-id-' + (++i); })() });
  assert.equal(copy.state.id, 'new-id-3');
  assert.deepEqual(copy.state.observaciones[0].evidencias, ['new-id-1', 'new-id-2']);
  assert.equal(copy.state.datos[0].evidenciaId, 'new-id-2');
  assert.equal(copy.state.accionesCorrectivas[0].casoId, copy.state.id);
  assert.deepEqual(copy.state.accionesCorrectivas[0].evidencias, ['new-id-2']);
  assert.equal(copy.assets.find(asset => asset.evidenciaId === 'new-id-1').evidenciaId, 'new-id-1');
  const savedCopy = await store.importCase(copy.state, copy.assets, copy.packageId, { mode: 'copy' });
  assert.equal(savedCopy.status, 'imported');
  assert.equal((await store.listCases()).length, 2);
});

test('una colisión de IDs con el borrador activo se rechaza sin modificarlo', async () => {
  const parsed = await leerPaqueteCaso(asFile(await crearPaqueteCaso(makeState())));
  const store = crearPersistenciaCaso({ indexedDB: new FakeIndexedDB(), localStorage: null });
  await store.saveDraft(makeState({ id: 'active-with-same-evidence', caso: 'Borrador protegido', resultados: [], accionesCorrectivas: [] }));
  const conflict = await store.importCase(parsed.state, parsed.assets, parsed.packageId);
  assert.equal(conflict.status, 'conflict');
  assert.equal(conflict.conflictType, 'active-draft-evidence-id');
  const draft = await store.loadDraft(makeState());
  assert.equal(draft.state.caso, 'Borrador protegido');
  assert.equal(draft.state.evidencias.length, 2);
  assert.equal(await draft.assets.find(asset => asset.evidenciaId === 'e1').original.text(), 'original-E1-bytes');
  assert.equal((await store.listCases()).length, 0);
});

test('la actualización reemplaza solo con modo explícito y conserva el borrador y el resultado recibido', async () => {
  const parsed = await leerPaqueteCaso(asFile(await crearPaqueteCaso(makeState())));
  const store = crearPersistenciaCaso({ indexedDB: new FakeIndexedDB(), localStorage: null });
  await store.saveCase(makeState({ caso: 'Anterior', evidencias: [], resultados: [], accionesCorrectivas: [] }));
  await store.saveDraft(makeState({ id: 'draft-untouched', caso: 'Borrador activo', evidencias: [], resultados: [], accionesCorrectivas: [] }));
  const result = await store.importCase(parsed.state, parsed.assets, parsed.packageId, { mode: 'replace' });
  assert.equal(result.status, 'imported');
  assert.equal((await store.loadDraft(makeState())).state.id, 'draft-untouched');
  assert.equal((await store.openCase('case-transfer-1')).state.resultados[0].valor, 8);
});
