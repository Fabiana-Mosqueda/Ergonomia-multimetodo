import { normalizarCasoJSON } from './caseImport.js';
import { CASE_SCHEMA_VERSION } from './evaluaciones.js';

const FORMAT = 'ergonomia-multimetodo-case-package';
const FORMAT_VERSION = 1;
const MAX_ENTRIES = 2000;
const MAX_TOTAL_BYTES = 512 * 1024 * 1024;
const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder('utf-8', { fatal: true });

const crcTable = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = crcTable[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}
function sha256(bytes) {
  if (!globalThis.crypto?.subtle) throw new Error('Este entorno no ofrece SHA-256 para validar el paquete.');
  return globalThis.crypto.subtle.digest('SHA-256', bytes).then(hash =>
    [...new Uint8Array(hash)].map(byte => byte.toString(16).padStart(2, '0')).join(''));
}
function jsonBytes(value) { return textEncoder.encode(JSON.stringify(value)); }
function cloneState(state) {
  const copy = JSON.parse(JSON.stringify(state));
  if (!copy.schemaVersion) { copy.schemaVersion = CASE_SCHEMA_VERSION; copy.migratedFromSchemaVersion = 'legacy'; }
  for (const result of copy.resultados || []) if (result && !result.reglasVersion) result.reglasVersion = 'legacy';
  for (const attempt of copy.intentosNIOSH || []) if (attempt && !attempt.reglasVersion) attempt.reglasVersion = 'legacy';
  for (const evidence of copy.evidencias || []) {
    evidence.previewUrl = '';
    delete evidence.archivoOriginal;
    delete evidence.archivoPreparado;
  }
  return copy;
}
function safeName(value, fallback) {
  const name = String(value || fallback).replace(/[\\/\0-\x1f\x7f]/g, '_').trim();
  return name || fallback;
}
function view(bytes, offset, size) {
  if (offset < 0 || size < 0 || offset + size > bytes.length) throw new Error('El ZIP está truncado o contiene offsets inválidos.');
  return new DataView(bytes.buffer, bytes.byteOffset + offset, size);
}
function u16(bytes, offset) { return view(bytes, offset, 2).getUint16(0, true); }
function u32(bytes, offset) { return view(bytes, offset, 4).getUint32(0, true); }

function zipStore(entries) {
  if (entries.length > MAX_ENTRIES) throw new Error('El paquete supera la cantidad máxima de archivos.');
  const locals = [], centrals = [];
  let offset = 0;
  for (const entry of entries) {
    const name = textEncoder.encode(entry.name), data = entry.data;
    if (name.length > 65535 || data.length > 0xffffffff || offset > 0xffffffff) throw new Error('El paquete supera los límites ZIP compatibles.');
    const crc = crc32(data), local = new Uint8Array(30 + name.length + data.length), lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true); lv.setUint16(4, 20, true); lv.setUint16(6, 0x0800, true);
    lv.setUint16(8, 0, true); lv.setUint16(10, 0, true); lv.setUint16(12, 33, true); lv.setUint32(14, crc, true); lv.setUint32(18, data.length, true); lv.setUint32(22, data.length, true);
    lv.setUint16(26, name.length, true); local.set(name, 30); local.set(data, 30 + name.length); locals.push(local);
    const central = new Uint8Array(46 + name.length), cv = new DataView(central.buffer);
    cv.setUint32(0, 0x02014b50, true); cv.setUint16(4, 20, true); cv.setUint16(6, 20, true); cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true); cv.setUint16(12, 0, true); cv.setUint16(14, 33, true); cv.setUint32(16, crc, true); cv.setUint32(20, data.length, true); cv.setUint32(24, data.length, true);
    cv.setUint16(28, name.length, true); cv.setUint32(42, offset, true); central.set(name, 46); centrals.push(central);
    offset += local.length;
  }
  const centralSize = centrals.reduce((sum, item) => sum + item.length, 0);
  if (entries.length > 65535 || offset + centralSize > 0xffffffff) throw new Error('El paquete supera los límites ZIP compatibles.');
  const end = new Uint8Array(22), ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054b50, true); ev.setUint16(8, entries.length, true); ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true); ev.setUint32(16, offset, true);
  return new Blob([...locals, ...centrals, end], { type: 'application/zip' });
}

function unzipStore(bytes) {
  if (bytes.length > MAX_TOTAL_BYTES) throw new Error('El paquete supera el tamaño máximo permitido.');
  const min = Math.max(0, bytes.length - 65557); let endOffset = -1;
  for (let p = bytes.length - 22; p >= min; p--) if (u32(bytes, p) === 0x06054b50) { endOffset = p; break; }
  if (endOffset < 0) throw new Error('No se encontró el directorio final del ZIP.');
  const end = view(bytes, endOffset, 22), disk = end.getUint16(4, true), centralDisk = end.getUint16(6, true);
  const diskCount = end.getUint16(8, true), count = end.getUint16(10, true), centralSize = end.getUint32(12, true), centralOffset = end.getUint32(16, true);
  if (disk || centralDisk || diskCount !== count || count === 0xffff || centralSize === 0xffffffff || centralOffset === 0xffffffff) throw new Error('El ZIP multidisco o ZIP64 no es compatible.');
  if (end.getUint16(20, true) !== bytes.length - endOffset - 22 || count > MAX_ENTRIES || centralOffset + centralSize !== endOffset) throw new Error('El directorio final o el directorio central del ZIP está fuera de rango.');
  const entries = new Map(), ranges = []; let cursor = centralOffset, total = 0;
  for (let index = 0; index < count; index++) {
    if (u32(bytes, cursor) !== 0x02014b50) throw new Error('El directorio del ZIP está dañado.');
    const cv = view(bytes, cursor, 46), flags = cv.getUint16(8, true), method = cv.getUint16(10, true);
    const crc = cv.getUint32(16, true), compressed = cv.getUint32(20, true), size = cv.getUint32(24, true);
    const nameLength = cv.getUint16(28, true), extraLength = cv.getUint16(30, true), commentLength = cv.getUint16(32, true), diskStart = cv.getUint16(34, true), localOffset = cv.getUint32(42, true);
    const nameBytes = bytes.subarray(cursor + 46, cursor + 46 + nameLength);
    let name;
    try { name = textDecoder.decode(nameBytes); } catch { throw new Error('El ZIP contiene un nombre de archivo no válido.'); }
    if (flags !== 0x0800 || method !== 0 || compressed !== size || diskStart !== 0 || extraLength !== 0 || commentLength !== 0) throw new Error('El ZIP usa cifrado, compresión, metadatos o descriptores no compatibles.');
    if (!name || name.startsWith('/') || name.includes('\\') || name.split('/').some(part => part === '..' || part === '.')) throw new Error('El ZIP contiene una ruta de archivo insegura.');
    if (entries.has(name)) throw new Error('El ZIP contiene archivos duplicados: ' + name);
    total += size;
    if (total > MAX_TOTAL_BYTES) throw new Error('El contenido del ZIP supera el tamaño máximo permitido.');
    if (u32(bytes, localOffset) !== 0x04034b50) throw new Error('Un archivo ZIP no tiene una cabecera local válida.');
    const lv = view(bytes, localOffset, 30), localFlags = lv.getUint16(6, true), localMethod = lv.getUint16(8, true);
    const localNameLength = lv.getUint16(26, true), localExtraLength = lv.getUint16(28, true);
    if (localFlags !== flags || localMethod !== method) throw new Error('Las cabeceras locales y centrales del ZIP no coinciden.');
    const localNameBytes = bytes.subarray(localOffset + 30, localOffset + 30 + localNameLength);
    if (textDecoder.decode(localNameBytes) !== name || localNameLength !== nameLength) throw new Error('El nombre de archivo ZIP no coincide entre cabeceras.');
    const dataOffset = localOffset + 30 + localNameLength + localExtraLength;
    if (localExtraLength !== 0 || localOffset >= centralOffset || dataOffset + size > centralOffset) throw new Error('El contenido de un archivo ZIP invade el directorio o usa campos extra no compatibles.');
    const data = bytes.slice(dataOffset, dataOffset + size);
    if (data.length !== size || crc32(data) !== crc) throw new Error('La integridad CRC del archivo «' + name + '» no coincide.');
    ranges.push([localOffset, dataOffset + size]);
    entries.set(name, data);
    cursor += 46 + nameLength + extraLength + commentLength;
  }
  if (cursor !== centralOffset + centralSize) throw new Error('El directorio ZIP contiene bytes inesperados.');
  ranges.sort((a, b) => a[0] - b[0]);
  for (let index = 1; index < ranges.length; index++) if (ranges[index][0] < ranges[index - 1][1]) throw new Error('Los archivos del ZIP se superponen.');
  return entries;
}

function hasFileMetadata(evidence) {
  return Boolean(evidence.archivoNombre || evidence.archivoSize || evidence.mime || evidence.tipo === 'Fotografía' || evidence.tipo === 'Video' || evidence.tipo === 'Documento');
}

export async function crearPaqueteCaso(state) {
  if (!state || typeof state !== 'object' || !state.id || !Array.isArray(state.evidencias)) throw new TypeError('El caso no tiene una identidad o lista de evidencias válida.');
  const copy = cloneState(state), ids = new Set(), entries = [], assets = [];
  for (let index = 0; index < copy.evidencias.length; index++) {
    const evidence = copy.evidencias[index];
    if (!evidence || typeof evidence !== 'object' || !evidence.id || ids.has(evidence.id)) throw new Error('El caso contiene una evidencia inválida o con ID duplicado.');
    ids.add(evidence.id);
    const original = state.evidencias[index]?.archivoOriginal;
    const prepared = state.evidencias[index]?.archivoPreparado;
    if (hasFileMetadata(evidence) && !(original instanceof Blob)) throw new Error('Falta el archivo original de la evidencia «' + safeName(evidence.archivoNombre, evidence.id) + '»; no se generó un paquete incompleto.');
    if (!original && !prepared) continue;
    if (!(original instanceof Blob)) throw new Error('La evidencia «' + evidence.id + '» tiene un archivo preparado pero no conserva el original.');
    const asset = { evidenciaId: evidence.id, originalPath: '', preparedPath: null,
      originalName: safeName(evidence.archivoNombre, 'evidencia-' + (index + 1)), originalMime: original.type || evidence.mime || 'application/octet-stream',
      originalSize: original.size, originalSha256: await sha256(new Uint8Array(await original.arrayBuffer())) };
    const originalPath = `media/${String(index).padStart(4, '0')}-original.bin`;
    asset.originalPath = originalPath;
    entries.push({ name: originalPath, data: new Uint8Array(await original.arrayBuffer()) });
    if (prepared instanceof Blob && prepared !== original) {
      const preparedPath = `media/${String(index).padStart(4, '0')}-prepared.bin`;
      asset.preparedPath = preparedPath; asset.preparedMime = prepared.type || 'application/octet-stream'; asset.preparedSize = prepared.size;
      asset.preparedSha256 = await sha256(new Uint8Array(await prepared.arrayBuffer()));
      entries.push({ name: preparedPath, data: new Uint8Array(await prepared.arrayBuffer()) });
    }
    assets.push(asset);
  }
  const manifest = { format: FORMAT, formatVersion: FORMAT_VERSION, caseSchemaVersion: 1,
    sourceSchemaVersion: copy.schemaVersion ?? 'legacy-runtime', exportedAt: new Date().toISOString(), sourceCaseId: copy.id,
    state: copy, assets };
  manifest.packageId = await sha256(jsonBytes(manifest));
  entries.unshift({ name: 'manifest.json', data: jsonBytes(manifest) });
  return zipStore(entries);
}

export async function leerPaqueteCaso(file) {
  const bytes = new Uint8Array(await file.arrayBuffer()), entries = unzipStore(bytes);
  const manifestBytes = entries.get('manifest.json');
  if (!manifestBytes) throw new Error('El ZIP no contiene manifest.json.');
  let manifest;
  try { manifest = JSON.parse(textDecoder.decode(manifestBytes)); } catch { throw new Error('El manifiesto JSON está dañado o no usa UTF-8 válido.'); }
  if (manifest?.format !== FORMAT || manifest.formatVersion !== FORMAT_VERSION || manifest.caseSchemaVersion !== 1) throw new Error('El paquete usa un formato o versión de esquema no compatible.');
  const state = manifest.state;
  if (!state || typeof state !== 'object' || Array.isArray(state) || typeof state.id !== 'string' || !state.id || !Array.isArray(state.evidencias)) throw new Error('El manifiesto no contiene un caso válido.');
  if (manifest.sourceCaseId !== state.id || !Array.isArray(manifest.assets) || typeof manifest.packageId !== 'string' || !/^[a-f0-9]{64}$/.test(manifest.packageId) || !Number.isFinite(Date.parse(manifest.exportedAt)) || !['string', 'number'].includes(typeof manifest.sourceSchemaVersion)) throw new Error('La identidad, versión de origen o lista de archivos del manifiesto es inválida.');
  const unsignedManifest = { ...manifest }; delete unsignedManifest.packageId;
  if (await sha256(jsonBytes(unsignedManifest)) !== manifest.packageId) throw new Error('La integridad SHA-256 del manifiesto no coincide.');
  const evidenceIds = new Set();
  for (const evidence of state.evidencias) {
    if (!evidence || typeof evidence !== 'object' || typeof evidence.id !== 'string' || !evidence.id || evidenceIds.has(evidence.id)) throw new Error('El caso contiene evidencias inválidas o IDs duplicados.');
    evidenceIds.add(evidence.id);
  }
  const used = new Set(['manifest.json']), assets = [], assetIds = new Set();
  for (const meta of manifest.assets) {
    if (!meta || !evidenceIds.has(meta.evidenciaId) || assetIds.has(meta.evidenciaId)) throw new Error('El paquete contiene una referencia de evidencia inválida o duplicada.');
    assetIds.add(meta.evidenciaId);
    for (const key of ['originalPath', 'originalName', 'originalMime', 'originalSize', 'originalSha256']) if (meta[key] === undefined) throw new Error('Faltan metadatos del archivo original de una evidencia.');
    if (typeof meta.originalPath !== 'string' || typeof meta.originalName !== 'string' || typeof meta.originalMime !== 'string' || !Number.isSafeInteger(meta.originalSize) || meta.originalSize < 0 || !/^[a-f0-9]{64}$/.test(meta.originalSha256)) throw new Error('Los metadatos del archivo original son inválidos.');
    const original = entries.get(meta.originalPath);
    if (!original) throw new Error('Falta un archivo fotográfico requerido: ' + meta.originalName + '.');
    if (used.has(meta.originalPath) || !/^media\/\d{4}-original\.bin$/.test(meta.originalPath)) throw new Error('La ruta del archivo original no es válida.');
    used.add(meta.originalPath);
    if (original.length !== meta.originalSize || await sha256(original) !== meta.originalSha256) throw new Error('El tamaño o SHA-256 del original «' + meta.originalName + '» no coincide.');
    const originalBlob = new Blob([original], { type: String(meta.originalMime) });
    let preparedBlob = null;
    if (meta.preparedPath !== null && meta.preparedPath !== undefined) {
      if (typeof meta.preparedPath !== 'string' || typeof meta.preparedMime !== 'string' || !Number.isSafeInteger(meta.preparedSize) || meta.preparedSize < 0 || !/^[a-f0-9]{64}$/.test(meta.preparedSha256)) throw new Error('Los metadatos del archivo preparado son inválidos.');
      const prepared = entries.get(meta.preparedPath);
      if (!prepared) throw new Error('Falta el archivo preparado de la evidencia «' + meta.originalName + '».');
      if (used.has(meta.preparedPath) || !/^media\/\d{4}-prepared\.bin$/.test(meta.preparedPath)) throw new Error('La ruta del archivo preparado no es válida.');
      used.add(meta.preparedPath);
      if (prepared.length !== meta.preparedSize || await sha256(prepared) !== meta.preparedSha256) throw new Error('El tamaño o SHA-256 del archivo preparado «' + meta.originalName + '» no coincide.');
      preparedBlob = new Blob([prepared], { type: String(meta.preparedMime || 'application/octet-stream') });
    }
    assets.push({ evidenciaId: meta.evidenciaId, original: originalBlob, preparado: preparedBlob,
      originalName: meta.originalName, originalMime: meta.originalMime });
  }
  for (const evidence of state.evidencias) if (hasFileMetadata(evidence) && !assetIds.has(evidence.id)) throw new Error('Falta el archivo original requerido de la evidencia «' + safeName(evidence.archivoNombre, evidence.id) + '».');
  for (const name of entries.keys()) if (!used.has(name)) throw new Error('El ZIP contiene un archivo no declarado en el manifiesto: ' + name + '.');
  const warnings = [];
  const migratedState = normalizarCasoJSON(state, { onWarnings: items => warnings.push(...items) });
  return { state: migratedState, assets, warnings, packageId: manifest.packageId, sourceSchemaVersion: manifest.sourceSchemaVersion, formatVersion: manifest.formatVersion };
}

export function remapearIdsEvidencia(imported, { idFactory = () => crypto.randomUUID() } = {}) {
  const state = JSON.parse(JSON.stringify(imported.state)), evidenceMap = new Map();
  for (const evidence of state.evidencias) { const oldId = evidence.id; evidence.id = idFactory(); evidenceMap.set(oldId, evidence.id); }
  const rewrite = value => {
    if (Array.isArray(value)) return value.map(rewrite);
    if (!value || typeof value !== 'object') return value;
    for (const [key, item] of Object.entries(value)) {
      if ((key === 'evidenciaId' || key === 'evidenceId') && evidenceMap.has(item)) value[key] = evidenceMap.get(item);
      else if ((key === 'evidencias' || key === 'evidenceIds') && Array.isArray(item) && item.every(entry => typeof entry === 'string')) value[key] = item.map(id => evidenceMap.get(id) || id);
      else value[key] = rewrite(item);
    }
    return value;
  };
  rewrite(state);
  return { ...imported, state, assets: imported.assets.map(asset => ({ ...asset, evidenciaId: evidenceMap.get(asset.evidenciaId) })) };
}

export function duplicarCasoComoNuevo(imported, { idFactory = () => crypto.randomUUID() } = {}) {
  const copy = remapearIdsEvidencia(imported, { idFactory });
  const sourceCaseId=copy.state.id;
  copy.state.id = idFactory();
  for(const action of copy.state.accionesCorrectivas||[])if(action.casoId===sourceCaseId)action.casoId=copy.state.id;
  return copy;
}
