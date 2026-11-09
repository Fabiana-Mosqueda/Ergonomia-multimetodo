function evidenciaDeDato(dato, posturas=[]) {
  const directa=Array.isArray(dato?.evidencias)?dato.evidencias[0]:null;
  if(directa)return directa;
  return posturas.find(postura=>postura.id===dato?.posturaId)?.evidenciaId||null;
}

/** Devuelve solo los datos REBA confirmados para una postura/evidencia. */
export function datosREBADeEvidencia(datos, posturas, evidenciaId) {
  const id=evidenciaId||null;
  return (Array.isArray(datos)?datos:[]).filter(dato=>
    dato?.metodo==='REBA' && dato.confirmado===true && evidenciaDeDato(dato,posturas)===id
  );
}

/** Encuentra un registro REBA de la misma variable y postura sin pisar otra postura. */
export function buscarDatoREBA(datos, posturas, variable, evidenciaId) {
  const id=evidenciaId||null;
  return (Array.isArray(datos)?datos:[]).find(dato=>
    dato?.metodo==='REBA' && dato.variable===variable && evidenciaDeDato(dato,posturas)===id
  );
}
