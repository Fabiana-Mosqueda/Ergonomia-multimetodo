import test from 'node:test';
import assert from 'node:assert/strict';
import { esCandidatoHEIC, normalizarFotoEntrada } from '../app/modules/heicPhoto.js';

function archivo(bytes, { name = 'foto.heic', type = 'application/octet-stream' } = {}) {
  const blob = new Blob([bytes], { type });
  Object.defineProperty(blob, 'name', { value: name });
  return blob;
}

function firmaHeif() {
  // ISO-BMFF ftyp: tamaño, marcador, marca principal HEIC, minor_version, marca compatible.
  return new Uint8Array([
    0, 0, 0, 24, 0x66, 0x74, 0x79, 0x70,
    0x68, 0x65, 0x69, 0x63, 0, 0, 0, 0, 0x6d, 0x69, 0x66, 0x31,
    0, 0, 0, 0
  ]);
}

test('JPG, PNG y WebP existentes pasan sin invocar el conversor', async () => {
  for (const [name, type] of [
    ['foto.jpg', 'image/jpeg'],
    ['foto.png', 'image/png'],
    ['foto.webp', 'image/webp']
  ]) {
    const original = archivo([1, 2, 3], { name, type });
    const result = await normalizarFotoEntrada(original, async () => {
      assert.fail('No debe cargar ni invocar conversión para formatos compatibles');
    });
    assert.equal(result.file, original);
    assert.equal(result.original, original);
    assert.equal(result.convertida, false);
  }
});

test('detecta HEIC por marca aunque el navegador entregue un MIME genérico', async () => {
  const original = archivo(firmaHeif(), { name: 'foto.bin' });
  assert.equal(await esCandidatoHEIC(original), true);
  const result = await normalizarFotoEntrada(original, async () => async (file, target) => {
    assert.equal(file, original);
    assert.equal(target, 'image/jpeg');
    return new Blob(['jpeg'], { type: 'image/jpeg' });
  });
  assert.equal(result.file.type, 'image/jpeg');
  assert.equal(result.original, original);
  assert.equal(result.convertida, true);
});

test('un fallo del conversor conserva el nombre del archivo en el error', async () => {
  const original = archivo(firmaHeif(), { name: 'turno-mañana.heic' });
  await assert.rejects(
    normalizarFotoEntrada(original, async () => async () => { throw new Error('decodificación fallida'); }),
    /turno-mañana\.heic.*decodificación fallida/
  );
});

test('rechaza el resultado inválido del conversor', async () => {
  const original = archivo(firmaHeif());
  await assert.rejects(
    normalizarFotoEntrada(original, async () => async () => original),
    /conversor no produjo un JPEG válido/
  );
});

test('no clasifica como HEIC una cabecera ISO-BMFF con una marca ajena', async () => {
  const bytes = firmaHeif();
  bytes[8] = 0x61; bytes[9] = 0x76; bytes[10] = 0x69; bytes[11] = 0x66;
  bytes[16] = 0x61; bytes[17] = 0x76; bytes[18] = 0x69; bytes[19] = 0x66;
  const original = archivo(bytes, { name: 'foto.bin' });
  assert.equal(await esCandidatoHEIC(original), false);
});
