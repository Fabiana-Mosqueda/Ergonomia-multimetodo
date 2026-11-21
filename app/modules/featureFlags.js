/** Interruptor de auditoría documental pendiente de aprobación; no altera cálculos. */
export const FEATURE_FLAGS = Object.freeze({
  // TODO(DECISION): No auditar ni reemplazar tablas RULA A/B hasta contar con fuente autorizada.
  RULA_TABLES_PDF_AUDIT: false,
});
