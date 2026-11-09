const CONFIRMADO = 'CONFIRMADO';
const PROPUESTA_IA = 'PROPUESTA IA';

export function contarResumenCierre(state) {
  const observaciones = state.observaciones || [];
  const factores = state.factores || [];

  return {
    evidencias: (state.evidencias || []).length,
    exposiciones: (state.exposiciones || []).length,
    posturas: (state.posturasConfirmadas || []).length,
    factores: factores.length,
    datos: (state.datos || []).length,
    resultados: (state.resultados || []).length,
    intentosNIOSH: (state.intentosNIOSH || []).length,
    observacionesConfirmadas: observaciones.filter(x => x.estadoValidacion === CONFIRMADO || x.estado === 'CONFIRMADO POR PROFESIONAL').length,
    factoresPendientes: factores.filter(x => x.estado === PROPUESTA_IA).length,
  };
}
