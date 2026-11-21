import { CASE_SCHEMA_VERSION, validarTrazabilidadLongitudinal } from './evaluaciones.js';

const ARRAY_FIELDS = Object.freeze([
  'evidencias', 'observaciones', 'manifestaciones', 'dudas', 'factores', 'seguridad',
  'datos', 'posturasConfirmadas', 'estimacionesPosturales', 'resultados', 'intentosNIOSH',
  'exposiciones', 'taskMatrix', 'medidas', 'seguimiento', 'corridasIA', 'accionesCorrectivas'
]);

const JSON_CASE_ARRAY_FIELDS = Object.freeze([
  'evidencias','observaciones','manifestaciones','dudas','factores','seguridad','datos',
  'posturasConfirmadas','estimacionesPosturales','resultados','intentosNIOSH','accionesCorrectivas',
  'vinculosSeguimiento','accionesOcultas','comparacionesOcultas','exposiciones','taskMatrix',
  'medidas','seguimiento','corridasIA'
]);
const ORIGENES_REVISION_IMPORTACION = new Set(['MANIFESTACION_A_VERIFICAR','SUPUESTO_NEUTRO']);

function advertirYDegradarDatos(datos) {
  const conteo = new Map();
  const normalizados = (Array.isArray(datos) ? datos : []).map(dato => {
    if (!ORIGENES_REVISION_IMPORTACION.has(dato?.origen)) return dato;
    conteo.set(dato.origen, (conteo.get(dato.origen) || 0) + 1);
    return { ...dato, confirmado: false, supuesto: dato.origen === 'SUPUESTO_NEUTRO' || dato.supuesto === true };
  });
  const warnings = [...conteo].map(([origen, cantidad]) => `${cantidad} dato(s) con origen ${origen} quedaron pendientes de revisión profesional.`);
  return { datos: normalizados, warnings };
}

function migrarTrazabilidad(state) {
  const warnings = [];
  const legacy = state.schemaVersion == null || state.schemaVersion === 'legacy' || state.migratedFromSchemaVersion === 'legacy';
  if (legacy) {
    state.migratedFromSchemaVersion = 'legacy';
    state.schemaVersion = CASE_SCHEMA_VERSION;
  }
  state.datos = (state.datos || []).map(dato => ({
    ...dato,
    ...(dato?.confirmado === true && !dato.confirmadoPor ? { confirmadoPor: 'LEGACY' } : {}),
    ...(dato?.fechaConfirmacion === undefined ? { fechaConfirmacion: null } : {}),
    supuesto: dato?.supuesto === true || dato?.origen === 'SUPUESTO_NEUTRO',
  }));
  for (const result of [...(state.resultados || []), ...(state.intentosNIOSH || [])]) {
    if (result && !result.reglasVersion) result.reglasVersion = 'legacy';
  }
  if (legacy) {
    try {
      const trace = validarTrazabilidadLongitudinal({}, state, { allowLegacyImport: true });
      warnings.push(...trace.warnings);
    } catch (error) {
      warnings.push(`El caso legacy requiere revisar su trazabilidad: ${error.message}`);
    }
  }
  return warnings;
}

/** Restores a data-only JSON export without requiring image files or a ZIP package. */
export function normalizarCasoJSON(snapshot,{idFactory=()=>crypto.randomUUID(),onWarnings=()=>{}}={}){
  const source=snapshot?.state&&typeof snapshot.state==='object'&&!Array.isArray(snapshot.state)?snapshot.state:snapshot;
  if(!source||typeof source!=='object'||Array.isArray(source)||!['caso','tarea','evidencias','resultados','observaciones','factores'].some(key=>Object.hasOwn(source,key)))throw new TypeError('El archivo no parece un caso Ergonomía Multimétodo exportado.');
  const state=JSON.parse(JSON.stringify(source));
  if(!state.id)state.id=idFactory();
  for(const field of JSON_CASE_ARRAY_FIELDS)if(!Array.isArray(state[field]))state[field]=[];
  const revision = advertirYDegradarDatos(state.datos);
  state.datos = revision.datos;
  const migrationWarnings = migrarTrazabilidad(state);
  onWarnings([...revision.warnings, ...migrationWarnings]);
  for(const field of ['caso','tarea','contexto','empresa','cuit','sector','trabajador','profesional','matricula'])if(state[field]===undefined||state[field]===null)state[field]='';
  return state;
}

function normalizedName(value) {
  return String(value || '').normalize('NFC').trim().toLocaleLowerCase();
}

function isJsonFile(file) {
  const type = String(file?.type || '').toLowerCase().split(';', 1)[0].trim();
  return /\.json$/i.test(file?.name || '') || type === 'application/json' || type.endsWith('+json');
}

export function combinarArchivosImportacion(...groups) {
  return groups.flatMap(files => Array.from(files || []));
}

export async function diagnosticarArchivosImportacion(files, emptyState) {
  const selectedFiles = Array.from(files || []);
  const selectedNames = selectedFiles.map(file => file.name || '(archivo sin nombre)');
  const jsonFiles = selectedFiles.filter(isJsonFile);
  const imageFiles = selectedFiles.filter(file => file?.type?.toLowerCase().startsWith('image/'));
  const list = values => values.length ? values.map(value => `«${value}»`).join(', ') : 'ninguno';
  const header = `Archivos detectados (${selectedFiles.length}): ${list(selectedNames)}. JSON reconocido (${jsonFiles.length}): ${list(jsonFiles.map(file => file.name || '(sin nombre)'))}. Fotografías seleccionadas (${imageFiles.length}): ${list(imageFiles.map(file => file.name || '(sin nombre)'))}.`;

  if (jsonFiles.length !== 1) {
    const reason = jsonFiles.length === 0
      ? 'No se reconoció ningún JSON; seleccioná el archivo del caso junto con las fotografías.'
      : 'Se reconoció más de un JSON; dejá seleccionado exactamente uno.';
    return { ok: false, prepared: null, expectedFiles: [], associatedFiles: [], missingFiles: [], message: `${header} ${reason}` };
  }

  let snapshot;
  try {
    snapshot = JSON.parse(await jsonFiles[0].text());
  } catch {
    return { ok: false, prepared: null, expectedFiles: [], associatedFiles: [], missingFiles: [], message: `${header} No se pudo leer el JSON reconocido «${jsonFiles[0].name}»; verificá que sea un JSON válido.` };
  }

  let prepared;
  try {
    prepared = prepararImportacionCaso(snapshot, selectedFiles, emptyState);
  } catch (error) {
    return { ok: false, prepared: null, expectedFiles: [], associatedFiles: [], missingFiles: [], message: `${header} El JSON «${jsonFiles[0].name}» no contiene un caso importable: ${error.message}` };
  }

  const expectedFiles = (snapshot.evidencias || [])
    .filter(evidence => String(evidence?.mime || '').toLowerCase().startsWith('image/') || /\.(jpe?g|png|webp|gif|heic|heif)$/i.test(evidence?.archivoNombre || ''))
    .map(evidence => ({ id: evidence.id, label: evidence.descripcion || evidence.id, name: evidence.archivoNombre || evidence.descripcion || evidence.id }));
  const byId = new Map(expectedFiles.map(evidence => [evidence.id, evidence]));
  const associatedFiles = prepared.attachments.map(({ evidenciaId, file }) => ({
    label: byId.get(evidenciaId)?.label || evidenciaId,
    expectedName: byId.get(evidenciaId)?.name || evidenciaId,
    selectedName: file.name || '(archivo sin nombre)',
  }));
  const associationSummary = associatedFiles.length
    ? associatedFiles.map(item => `${item.label}: «${item.selectedName}» → «${item.expectedName}»`).join('; ')
    : 'ninguna';
  const expectedSummary = list(expectedFiles.map(item => `${item.label}: ${item.name}`));
  const missingSummary = list(prepared.missingFiles);
  const message = `${header} Evidencias fotográficas esperadas (${expectedFiles.length}): ${expectedSummary}. Fotografías asociadas (${associatedFiles.length}): ${associationSummary}. Faltantes: ${missingSummary}.${prepared.warnings?.length ? ` Advertencias: ${prepared.warnings.join(' ')}` : ''}`;
  return { ok: prepared.missingFiles.length === 0, prepared, expectedFiles, associatedFiles, missingFiles: prepared.missingFiles, warnings: prepared.warnings || [], message };
}

export function prepararImportacionCaso(snapshot, files, emptyState, { idFactory = () => crypto.randomUUID(), now = new Date().toISOString() } = {}) {
  if (!snapshot || typeof snapshot !== 'object' || Array.isArray(snapshot)) {
    throw new TypeError('El archivo JSON no contiene un caso válido.');
  }
  if (!Array.isArray(snapshot.evidencias)) {
    throw new TypeError('El caso JSON no contiene una lista de evidencias.');
  }
  const json = JSON.parse(JSON.stringify(snapshot));
  const evidenceIds = new Set();
  for (const evidence of json.evidencias) {
    if (!evidence || typeof evidence !== 'object') throw new TypeError('El caso contiene una evidencia inválida.');
    if (!evidence.id) evidence.id = idFactory();
    if (evidenceIds.has(evidence.id)) throw new TypeError('El caso contiene identificadores de evidencia duplicados.');
    evidenceIds.add(evidence.id);
  }

  const selectedFiles = Array.from(files || []);
  const imagesByName = new Map();
  for (const file of selectedFiles) {
    if (!file?.type?.startsWith('image/')) continue;
    const name = normalizedName(file.name);
    if (!name) continue;
    const matches = imagesByName.get(name) || [];
    matches.push(file);
    imagesByName.set(name, matches);
  }

  const attachments = [];
  const missingFiles = [];
  for (const evidence of json.evidencias) {
    const name = normalizedName(evidence.archivoNombre);
    const matches = imagesByName.get(name) || [];
    const file = matches.shift();
    if (file) attachments.push({ evidenciaId: evidence.id, file });
    else if (evidence.mime?.startsWith('image/') || /\.(jpe?g|png|webp|gif|heic|heif)$/i.test(evidence.archivoNombre || '')) {
      missingFiles.push(evidence.archivoNombre || evidence.descripcion || evidence.id);
    }
  }
  if (missingFiles.length) return { state: null, attachments: [], missingFiles, unusedFiles: selectedFiles.filter(file => file.name?.toLowerCase().endsWith('.json')).map(file => file.name) };

  const base = JSON.parse(JSON.stringify(emptyState || {}));
  const state = { ...base, ...json };
  for (const field of ARRAY_FIELDS) if (!Array.isArray(state[field])) state[field] = [];
  state.id = state.id || idFactory();
  state.creadoEn = state.creadoEn || now;
  state.actualizadoEn = now;
  state.evidencias = json.evidencias.map(evidence => ({ ...evidence, previewUrl: '' }));
  const revision = advertirYDegradarDatos(state.datos);
  state.datos = revision.datos;
  const migrationWarnings = migrarTrazabilidad(state);
  return {
    state,
    attachments,
    missingFiles: [],
    warnings: [...revision.warnings, ...migrationWarnings],
    unusedFiles: selectedFiles.filter(file => file.type?.startsWith('image/') && !attachments.some(item => item.file === file)).map(file => file.name)
  };
}
