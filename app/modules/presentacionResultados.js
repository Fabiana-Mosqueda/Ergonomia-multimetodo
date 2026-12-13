// Presentación legible de resultados (Ivan con Claude, 13/12/2026).
// Los identificadores técnicos y las marcas de tiempo completas no se pierden:
// pasan a un bloque plegable "Ver detalle técnico". Nada de esto altera datos guardados.

function escapar(valor) {
  return String(valor ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
}

const dosDigitos = n => String(n).padStart(2, '0');

/**
 * "2026-12-13T17:25:32.948Z" → "13/12/2026 14:25" (hora local del navegador).
 * "2026-12-13" → "13/12/2026" (fecha sin hora: no se corre de día por zona horaria).
 * Un valor vacío devuelve `siVacio`; uno no reconocible se devuelve tal cual.
 */
export function fechaLegible(valor, siVacio = 'fecha no informada') {
  if (valor === null || valor === undefined || valor === '') return siVacio;
  const texto = String(valor);
  const soloFecha = /^(\d{4})-(\d{2})-(\d{2})$/.exec(texto);
  if (soloFecha) return soloFecha[3] + '/' + soloFecha[2] + '/' + soloFecha[1];
  const fecha = new Date(texto);
  if (!/^\d{4}-\d{2}-\d{2}T/.test(texto) || Number.isNaN(fecha.getTime())) return texto;
  return dosDigitos(fecha.getDate()) + '/' + dosDigitos(fecha.getMonth() + 1) + '/' + fecha.getFullYear() +
    ' ' + dosDigitos(fecha.getHours()) + ':' + dosDigitos(fecha.getMinutes());
}

/** Nombre corto de una evidencia según su orden en el caso: "Evidencia 1". */
export function etiquetaEvidencia(evidencias, id, siVacio = 'evidencia no asociada') {
  if (!id) return siVacio;
  const lista = Array.isArray(evidencias) ? evidencias : [];
  const indice = lista.findIndex(evidencia => evidencia && evidencia.id === id);
  return indice >= 0 ? 'Evidencia ' + (indice + 1) : 'evidencia registrada';
}

/** Redondea a `decimales` para mostrar; lo que no es número se devuelve tal cual. */
export function redondear(valor, decimales = 2) {
  if (valor === null || valor === undefined || valor === '' || typeof valor === 'boolean') return valor;
  const numero = Number(valor);
  if (!Number.isFinite(numero)) return valor;
  return Number.isInteger(numero) ? String(numero) : numero.toFixed(decimales);
}

/**
 * Bloque plegable con los datos de trazabilidad completos. Recibe pares
 * [rótulo, valor]; omite los vacíos. Todo el texto se escapa.
 */
export function detalleTecnico(pares) {
  const lineas = (Array.isArray(pares) ? pares : [])
    .filter(par => Array.isArray(par) && par[1] !== undefined && par[1] !== null && par[1] !== '')
    .map(([rotulo, valor]) => escapar(rotulo) + ': ' + escapar(Array.isArray(valor) ? valor.join(', ') : valor));
  if (!lineas.length) return '';
  return '<details class="detalle-tecnico"><summary>Ver detalle técnico</summary><small>' + lineas.join('<br>') + '</small></details>';
}
