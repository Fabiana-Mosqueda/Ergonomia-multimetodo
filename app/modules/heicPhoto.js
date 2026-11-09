// HEIC/HEIF support for the static browser app. The project has no build step;
// load the pinned browser normalizer lazily only when an HEIF input is selected.
// heic-normalize applies the HEIF orientation and emits JPEG at quality 0.92.
const HEIC_NORMALIZER_URL = "https://esm.sh/heic-normalize@1.0.0?bundle";
const HEIF_BRANDS = new Set(["heic", "heix", "hevc", "hevx", "heim", "heis", "hevm", "hevs", "mif1", "msf1"]);
let normalizerPromise;

export async function esCandidatoHEIC(file) {
  const mime = String(file?.type || "").toLowerCase();
  const name = String(file?.name || "").toLowerCase();
  if (/^image\/(heic|heif|heic-sequence|heif-sequence|hevc|hevx)$/.test(mime)) return true;
  if (/\.(heic|heif|heics|heifs|hif)$/.test(name)) return true;
  if (!file || typeof file.slice !== "function") return false;

  const bytes = new Uint8Array(await file.slice(0, 64).arrayBuffer());
  if (bytes.length < 12 || String.fromCharCode(...bytes.subarray(4, 8)) !== "ftyp") return false;
  for (let offset = 8; offset + 4 <= bytes.length; offset += 4) {
    if (offset === 12) continue; // ftyp minor_version, not a brand
    const brand = String.fromCharCode(...bytes.subarray(offset, offset + 4)).toLowerCase();
    if (HEIF_BRANDS.has(brand)) return true;
  }
  return false;
}

async function cargarNormalizador() {
  if (!normalizerPromise) {
    normalizerPromise = import(HEIC_NORMALIZER_URL)
      .then((modulo) => {
        if (typeof modulo.normalizeHeicFile !== "function") {
          throw new Error("El módulo cargado no expone normalizeHeicFile.");
        }
        return modulo.normalizeHeicFile;
      })
      .catch((error) => {
        normalizerPromise = undefined;
        throw error;
      });
  }
  return normalizerPromise;
}

export async function normalizarFotoEntrada(file, resolverNormalizador = cargarNormalizador) {
  if (!(await esCandidatoHEIC(file))) return { file, original: file, convertida: false };

  try {
    const normalizar = await resolverNormalizador();
    const jpeg = await normalizar(file, "image/jpeg");
    if (!jpeg || jpeg === file || jpeg.type !== "image/jpeg" || !jpeg.size) {
      throw new Error("El conversor no produjo un JPEG válido.");
    }
    return { file: jpeg, original: file, convertida: true };
  } catch (error) {
    const nombre = file?.name || "archivo sin nombre";
    const motivo = error?.message || String(error);
    throw new Error("No se pudo convertir " + nombre + " a JPEG: " + motivo);
  }
}
