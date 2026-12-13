// Semáforo de riesgo: traduce el resultado de cada método a un color común.
// Solo presenta el resultado ya calculado; no recalcula ni modifica puntajes.
//
// Correspondencia (ver docs/AUDITORIA-2026-12-13.md, sección 8):
// - RULA, nivel de acción 1 → bajo · 2 → medio · 3 → alto · 4 → muy alto.
// - REBA, nivel de acción 0 (inapreciable) y 1 → bajo · 2 → medio · 3 → alto · 4 → muy alto.
// - NIOSH, LI o CLI ≤ 1 → bajo · ≤ 3 → medio · > 3 → alto (mismos cortes que categoriaRiesgoNIOSH).

export const NIVELES_SEMAFORO = Object.freeze({
  bajo: Object.freeze({clase: 'riesgo-bajo', etiqueta: 'Riesgo bajo'}),
  medio: Object.freeze({clase: 'riesgo-medio', etiqueta: 'Riesgo medio'}),
  alto: Object.freeze({clase: 'riesgo-alto', etiqueta: 'Riesgo alto'}),
  muyAlto: Object.freeze({clase: 'riesgo-muy-alto', etiqueta: 'Riesgo muy alto'})
});

const POR_NIVEL_RULA = {1: 'bajo', 2: 'medio', 3: 'alto', 4: 'muyAlto'};
const POR_NIVEL_REBA = {0: 'bajo', 1: 'bajo', 2: 'medio', 3: 'alto', 4: 'muyAlto'};

function numeroFinito(valor) {
  if (valor === null || valor === undefined || valor === '') return null;
  const numero = Number(valor);
  return Number.isFinite(numero) ? numero : null;
}

function nivelNIOSH(indice) {
  const valor = numeroFinito(indice);
  if (valor === null) return null;
  if (valor <= 1) return 'bajo';
  if (valor <= 3) return 'medio';
  return 'alto';
}

/**
 * Devuelve {clase, etiqueta} para un método y su resultado, o null si no hay
 * datos suficientes. `metodo` acepta 'RULA', 'REBA' o 'NIOSH_LEVANTAMIENTO'
 * (también un objeto {id}).
 */
export function semaforoRiesgo(metodo, resultado) {
  const id = String((metodo && typeof metodo === 'object' ? metodo.id : metodo) || '').toUpperCase();
  const r = resultado || {};
  let clave = null;
  if (id === 'RULA') clave = POR_NIVEL_RULA[numeroFinito(r.nivelAccion)] || null;
  else if (id === 'REBA') clave = POR_NIVEL_REBA[numeroFinito(r.nivelAccion)] || null;
  else if (id === 'NIOSH_LEVANTAMIENTO' || id === 'NIOSH') {
    const d = r.detalle || {};
    clave = nivelNIOSH(d.CLI ?? d.LI ?? r.valorPrincipal);
  }
  return clave ? NIVELES_SEMAFORO[clave] : null;
}

/**
 * Apertura de una tarjeta de resultado con su clase de color y la etiqueta.
 * Sin nivel determinable devuelve la tarjeta neutra de siempre.
 */
export function aperturaTarjetaResultado(metodo, resultado, etiqueta = 'article') {
  const nivel = semaforoRiesgo(metodo, resultado);
  if (!nivel) return '<' + etiqueta + ' class="result">';
  return '<' + etiqueta + ' class="result ' + nivel.clase + '"><span class="risk-pill">' + nivel.etiqueta + '</span><br>';
}
