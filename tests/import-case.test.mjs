import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { combinarArchivosImportacion, diagnosticarArchivosImportacion, normalizarCasoJSON, prepararImportacionCaso } from '../app/modules/caseImport.js';
import { crearPersistenciaCaso } from '../app/persistenciaCaso.js';
import { FakeIndexedDB } from './helpers/fake-indexeddb.mjs';

const emptyState = {
  id: 'fresh-id', caso: '', tarea: '', evidencias: [], observaciones: [], datos: [],
  posturasConfirmadas: [], estimacionesPosturales: [], resultados: [], aiAnalysis: null,
};

function sourceCase() {
  return {
    id: 'basket-case', caso: 'Cesto de limpieza', evidencias: [
      { id: 'e1', descripcion: 'E1', archivoNombre: 'foto-1.jpeg', mime: 'image/jpeg', archivoSize: 100 },
      { id: 'e2', descripcion: 'E2', archivoNombre: 'foto-2.jpeg', mime: 'image/jpeg', archivoSize: 200 },
    ],
    observaciones: [{ id: 'o1', texto: 'observación conservada' }],
    aiAnalysis: { resumen: 'análisis existente' }, datos: [], posturasConfirmadas: [], resultados: [],
  };
}

test('importa el snapshot y asocia las fotografías por nombre, preservando la IA sin crear mediciones', () => {
  const json = { name: 'caso.json', type: 'application/json' };
  const photo1 = { name: 'foto-1.jpeg', type: 'image/jpeg', size: 100 };
  const photo2 = { name: 'FOTO-2.JPEG', type: 'image/jpeg', size: 200 };
  const result = prepararImportacionCaso(sourceCase(), [json, photo2, photo1], emptyState, { now: '2026-10-24T00:00:00Z' });

  assert.equal(result.state.id, 'basket-case');
  assert.equal(result.state.caso, 'Cesto de limpieza');
  assert.equal(result.state.aiAnalysis.resumen, 'análisis existente');
  assert.deepEqual(result.state.observaciones, [{ id: 'o1', texto: 'observación conservada' }]);
  assert.equal(result.state.datos.length, 0);
  assert.equal(result.state.posturasConfirmadas.length, 0);
  assert.equal(result.state.resultados.length, 0);
  assert.equal(result.attachments.length, 2);
  assert.equal(result.attachments.find(item => item.evidenciaId === 'e1').file, photo1);
  assert.equal(result.attachments.find(item => item.evidenciaId === 'e2').file, photo2);
  assert.deepEqual(result.missingFiles, []);
  assert.deepEqual(result.unusedFiles, []);
  assert.equal(result.state.actualizadoEn, '2026-10-24T00:00:00Z');
});

test('si falta una foto, no entrega un estado parcial para importar', () => {
  const result = prepararImportacionCaso(sourceCase(), [{ name: 'foto-1.jpeg', type: 'image/jpeg', size: 100 }], emptyState);
  assert.equal(result.state, null);
  assert.deepEqual(result.attachments, []);
  assert.deepEqual(result.missingFiles, ['foto-2.jpeg']);
});

test('diagnostica dos archivos sin JSON y muestra sus nombres en vez de un error genérico', async () => {
  const photo1 = { name: 'foto-1.jpeg', type: 'image/jpeg' };
  const photo2 = { name: 'foto-2.jpeg', type: 'image/jpeg' };
  const diagnosis = await diagnosticarArchivosImportacion([photo1, photo2], emptyState);
  assert.equal(diagnosis.ok, false);
  assert.match(diagnosis.message, /Archivos detectados \(2\).*foto-1\.jpeg.*foto-2\.jpeg/);
  assert.match(diagnosis.message, /JSON reconocido \(0\): ninguno/);
  assert.match(diagnosis.message, /No se reconoció ningún JSON/);
});

test('diagnostica el JSON y asocia E1/E2 por archivoNombre sin depender del orden', async () => {
  const snapshot = sourceCase();
  const json = { name: 'caso.json', type: 'application/json', text: async () => JSON.stringify(snapshot) };
  const photo1 = { name: 'foto-1.jpeg', type: 'image/jpeg', size: 100 };
  const photo2 = { name: 'FOTO-2.JPEG', type: 'image/jpeg', size: 200 };
  const diagnosis = await diagnosticarArchivosImportacion([photo2, json, photo1], emptyState);
  assert.equal(diagnosis.ok, true);
  assert.match(diagnosis.message, /JSON reconocido \(1\): «caso\.json»/);
  assert.equal(diagnosis.expectedFiles.length, 2);
  assert.equal(diagnosis.associatedFiles.length, 2);
  assert.deepEqual(diagnosis.missingFiles, []);
  assert.equal(diagnosis.prepared.attachments.find(item => item.evidenciaId === 'e1').file, photo1);
  assert.equal(diagnosis.prepared.attachments.find(item => item.evidenciaId === 'e2').file, photo2);
  assert.match(diagnosis.message, /Faltantes: ninguno/);
});

test('combina el JSON del selector de importación con las fotos del selector de evidencia', async () => {
  const snapshot = sourceCase();
  const json = { name: 'caso.json', type: 'application/json', text: async () => JSON.stringify(snapshot) };
  const photo1 = { name: 'foto-1.jpeg', type: 'image/jpeg', size: 100 };
  const photo2 = { name: 'foto-2.jpeg', type: 'image/jpeg', size: 200 };
  const files = combinarArchivosImportacion([json], [photo1, photo2]);
  const diagnosis = await diagnosticarArchivosImportacion(files, emptyState);

  assert.equal(diagnosis.ok, true);
  assert.equal(diagnosis.associatedFiles.length, 2);
  assert.deepEqual(diagnosis.missingFiles, []);
  assert.equal(diagnosis.prepared.attachments.find(item => item.evidenciaId === 'e1').file, photo1);
  assert.equal(diagnosis.prepared.attachments.find(item => item.evidenciaId === 'e2').file, photo2);
});

test('el caso importado y sus dos archivos sobreviven al guardado y reapertura sin duplicar evidencia', async () => {
  const makeFile = (name, size) => {
    const file = new Blob([new Uint8Array(size)], { type: 'image/jpeg' });
    Object.defineProperties(file, { name: { value: name }, lastModified: { value: 1 } });
    return file;
  };
  const photo1 = makeFile('foto-1.jpeg', 100);
  const photo2 = makeFile('foto-2.jpeg', 200);
  const imported = prepararImportacionCaso(sourceCase(), [photo1, photo2], emptyState);
  const state = imported.state;
  for (const { evidenciaId, file } of imported.attachments) {
    const evidence = state.evidencias.find(item => item.id === evidenciaId);
    evidence.archivoOriginal = file;
    evidence.archivoPreparado = file;
    evidence.previewUrl = 'blob:local-test';
  }
  const persistence = crearPersistenciaCaso({ indexedDB: new FakeIndexedDB(), localStorage: null });
  await persistence.saveDraft(state);
  const draft = await persistence.loadDraft(emptyState);
  assert.equal(draft.state.evidencias.length, 2);
  assert.deepEqual(draft.assets.map(item => item.evidenciaId).sort(), ['e1', 'e2']);
  assert.equal(draft.assets.find(item => item.evidenciaId === 'e1').original.size, 100);
  await persistence.saveCase(state);
  const reopened = await persistence.openCase(state.id);
  assert.equal(reopened.state.evidencias.length, 2);
  assert.equal(reopened.assets.length, 2);
  assert.deepEqual(reopened.state.evidencias.map(item => item.id).sort(), ['e1', 'e2']);
  assert.equal(reopened.state.aiAnalysis.resumen, 'análisis existente');
});

test('rechaza evidencia con identificadores duplicados y entradas que no son casos', () => {
  const duplicate = sourceCase();
  duplicate.evidencias[1].id = 'e1';
  assert.throws(() => prepararImportacionCaso(duplicate, [], emptyState), /identificadores.*duplicados/);
  assert.throws(() => prepararImportacionCaso([], [], emptyState), /JSON.*caso válido/);
});

test('importa registros legacy con advertencias y degrada manifestaciones y supuestos a pendientes', () => {
  const legacy = sourceCase();
  legacy.datos = [
    { variable: 'relato', origen: 'MANIFESTACION_A_VERIFICAR', confirmado: true, valor: 12 },
    { variable: 'neutral', origen: 'SUPUESTO_NEUTRO', confirmado: true, valor: false },
  ];
  const imported = prepararImportacionCaso(legacy, [
    { name: 'foto-1.jpeg', type: 'image/jpeg' },
    { name: 'foto-2.jpeg', type: 'image/jpeg' },
  ], emptyState);
  assert.equal(imported.state.datos[0].confirmado, false);
  assert.equal(imported.state.datos[1].confirmado, false);
  assert.equal(imported.state.datos[1].supuesto, true);
  assert.equal(imported.warnings.length, 2);
  assert.equal(imported.state.resultados.length, 0);
  const warnings = [];
  const normalized = normalizarCasoJSON(legacy, { onWarnings: items => warnings.push(...items) });
  assert.equal(normalized.datos[0].confirmado, false);
  assert.equal(normalized.datos[1].confirmado, false);
  assert.equal(warnings.length, 2);
});

test('migra JSON legacy a schema actual, marca reglas legacy y conserva referencias rotas con advertencia', () => {
  const legacy=sourceCase();
  legacy.schemaVersion=undefined;
  legacy.datos=[{id:'d1',origen:'OBSERVACION_CONFIRMADA',confirmado:true,valor:12}];
  legacy.resultados=[{id:'eval-old',metodo:{id:'RULA'},resultado:{valorPrincipal:4},metadata:{posturaId:'post-ausente',evidenciaIds:['ev-ausente']}}];
  legacy.intentosNIOSH=[{id:'attempt-old',metodo:{id:'NIOSH_LEVANTAMIENTO'},resultado:{aplicable:false}}];
  const warnings=[];
  const restored=normalizarCasoJSON(legacy,{idFactory:()=> 'imported-id',onWarnings:items=>warnings.push(...items)});
  assert.equal(restored.schemaVersion,'1.0');
  assert.equal(restored.migratedFromSchemaVersion,'legacy');
  assert.equal(restored.resultados[0].reglasVersion,'legacy');
  assert.equal(restored.intentosNIOSH[0].reglasVersion,'legacy');
  assert.equal(restored.datos[0].confirmadoPor,'LEGACY');
  assert.equal(restored.datos[0].fechaConfirmacion,null);
  assert.equal(restored.datos[0].supuesto,false);
  assert.equal(restored.resultados[0].resultado.valorPrincipal,4);
  assert.ok(warnings.some(item=>item.includes('postura')));
  assert.ok(warnings.some(item=>item.includes('evidencia')));
});

test('la interfaz ofrece importación local y persiste el borrador sin llamar al proveedor', async () => {
  const html = await readFile(new URL('../app/index.html', import.meta.url), 'utf8');
  const importer = await readFile(new URL('../app/modules/caseImport.js', import.meta.url), 'utf8');
  const packageModule = await readFile(new URL('../app/modules/casePackage.js', import.meta.url), 'utf8');
  assert.match(html, /id="caseImportFiles" type="file" multiple/);
  assert.match(html, /diagnosticarArchivosImportacion\(files,estadoVacioParaImportacion\(\)\)/);
  assert.match(html, /caseImportFiles'\)\.addEventListener\('change',actualizarDiagnosticoArchivosImportacion\)/);
  assert.match(html, /evFile'\)\.addEventListener\('change',actualizarDiagnosticoArchivosImportacion\)/);
  assert.match(html, /combinarArchivosImportacion\(\$\('caseImportFiles'\)\.files,\$\('evFile'\)\.files\)/);
  assert.match(html, /Para que el caso aparezca en «Casos guardados en este navegador», pulsá «Guardar caso»/);
  assert.match(html, /await guardarBorradorAhora\(\)/);
  assert.match(html, /importCaseBtn/);
  assert.match(html, /Exportar caso completo \(\.zip\)/);
  assert.match(html, /id="casePackageFile" type="file" accept="\.zip,application\/zip"/);
  assert.match(html, /persistenciaCaso\.importCase\(parsed\.state,parsed\.assets,parsed\.packageId/);
  assert.match(html, /casePackageFile'\)\.addEventListener\('change',previsualizarPaqueteSeleccionado\)/);
  assert.match(html, /Paquete validado\. Todavía no se guardó ni se abrió el caso/);
  assert.match(html, /Importar este caso sin reemplazar el borrador/);
  assert.match(html, /Exportar JSON de datos \(sin archivos\)/);
  assert.match(html, /remapearIdsEvidencia\(parsed\)/);
  assert.match(packageModule, /formatVersion: FORMAT_VERSION/);
  assert.match(packageModule, /SHA-256/);
  assert.match(packageModule, /integridad CRC/);
  assert.match(html, /Importar este caso sin reemplazar el borrador/);
  assert.match(importer, /Evidencias fotográficas esperadas/);
  assert.match(html, /no se confirmó el guardado local/);
});
