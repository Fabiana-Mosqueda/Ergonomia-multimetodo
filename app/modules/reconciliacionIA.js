import {PROTOCOLO_886} from './protocolo886.js';

const CLASIFICACIONES = new Set(['OBSERVADO', 'ESTIMADO', 'NO_DETERMINABLE']);
const ESTADOS_SEGURIDAD = new Set(['ALERTA DE SEGURIDAD', 'OBSERVADO', 'NO_DETERMINABLE']);
const ESTADOS_OBSERVACION = new Set(['PENDIENTE', 'CONFIRMADO', 'MODIFICADO', 'RECHAZADO']);
const ESTADOS_FACTOR = new Set(['PROPUESTA IA', 'CONFIRMADO POR PROFESIONAL', 'RECHAZADO', 'NO DETERMINABLE']);
const FACTORES = new Set(PROTOCOLO_886.map(f => f.codigo));

const esObjeto = x => x !== null && typeof x === 'object' && !Array.isArray(x);
const textoValido = x => typeof x === 'string' && x.trim().length > 0;
const listaTextos = x => Array.isArray(x) && x.every(y => typeof y === 'string');
const comparar = (a, b) => String(a) < String(b) ? -1 : String(a) > String(b) ? 1 : 0;
const ordenarUnicos = xs => [...new Set(xs)].sort(comparar);
const normalizarTexto = x => String(x || '').normalize('NFC').trim().replace(/\s+/gu, ' ').toLocaleLowerCase('es');

function copiaJSON(value) {
  const serializado = JSON.stringify(value);
  if (serializado === undefined) throw new Error('La respuesta no se puede serializar como JSON.');
  return JSON.parse(serializado);
}

function validarItem(coleccion, item) {
  if (coleccion === 'observaciones') return esObjeto(item) && textoValido(item.texto) &&
    CLASIFICACIONES.has(item.estado) && listaTextos(item.evidencias);
  if (coleccion === 'factores') return esObjeto(item) && FACTORES.has(item.codigo) && textoValido(item.texto) &&
    (item.estado === undefined || item.estado === 'PROPUESTA IA') && listaTextos(item.evidencias);
  if (coleccion === 'seguridad') return esObjeto(item) && textoValido(item.texto) &&
    ESTADOS_SEGURIDAD.has(item.estado) && listaTextos(item.evidencias);
  if (coleccion === 'metodos') return esObjeto(item) && ['RULA', 'REBA', 'NIOSH'].includes(item.metodo) && textoValido(item.motivo);
  return false;
}

export function validarRespuestaIA(result) {
  if (!esObjeto(result) || !textoValido(result.resumen)) return {valida: false, motivo: 'La respuesta no contiene un resumen válido.'};
  const listas = ['observaciones', 'factores', 'seguridad', 'metodos', 'datos_por_confirmar'];
  if (!listas.every(key => Array.isArray(result[key]))) return {valida: false, motivo: 'Faltan listas requeridas.'};
  if (!listaTextos(result.datos_por_confirmar)) return {valida: false, motivo: 'La lista datos_por_confirmar es inválida.'};
  const validos = {};
  const descartadasInvalidas = [];
  for (const coleccion of ['observaciones', 'factores', 'seguridad', 'metodos']) {
    validos[coleccion] = [];
    result[coleccion].forEach((item, indice) => {
      if (validarItem(coleccion, item)) validos[coleccion].push(item);
      else descartadasInvalidas.push({coleccion, indice, motivo: 'Ítem incompleto o inválido.'});
    });
  }
  return {valida: true, motivo: '', validos, descartadasInvalidas};
}

function resolverEvidencias(etiquetas, indice) {
  const ids = [];
  const noResueltas = [];
  for (const etiqueta of etiquetas) {
    const matches = indice.get(etiqueta) || [];
    if (matches.length !== 1 || !matches[0]) noResueltas.push(etiqueta);
    else ids.push(matches[0]);
  }
  return {ids: ordenarUnicos(ids), noResueltas: ordenarUnicos(noResueltas), sinEtiquetas: etiquetas.length === 0};
}

function crearIndiceEtiquetas(evidenciasPorEtiqueta, idsCaso) {
  const indice = new Map();
  for (const entrada of evidenciasPorEtiqueta || []) {
    if (!entrada || typeof entrada.etiqueta !== 'string' || typeof entrada.id !== 'string' ||
      !entrada.id || !idsCaso.has(entrada.id)) continue;
    const actuales = indice.get(entrada.etiqueta) || [];
    actuales.push(entrada.id);
    indice.set(entrada.etiqueta, actuales);
  }
  return indice;
}

function evidenciasExistentes(registro, idsCaso) {
  if (!Array.isArray(registro.evidencias)) return {validas: false, ids: []};
  if (!registro.evidencias.length) return {validas: false, ids: []};
  if (!registro.evidencias.every(id => typeof id === 'string' && idsCaso.has(id))) return {validas: false, ids: []};
  return {validas: true, ids: ordenarUnicos(registro.evidencias)};
}

function mismasEvidenciasExactas(a, b) {
  return a.length === b.length && a.every((id, i) => id === b[i]);
}

function firmaExactaPropuesta(coleccion, propuesta) {
  // Identifica solo la repetición exacta del mismo payload dentro del historial IA;
  // no se usa para vincularlo a registros profesionales ni a evidencias.
  const relevantes = {
    coleccion,
    texto: propuesta.texto,
    estado: propuesta.estado ?? null,
    codigo: propuesta.codigo ?? null,
    etiquetas: [...propuesta.evidencias].sort(comparar),
  };
  return JSON.stringify(relevantes);
}

function crearIdUnico(ocupados, idFactory) {
  for (let intento = 0; intento < 100; intento++) {
    const id = idFactory();
    if (typeof id === 'string' && id && !ocupados.has(id)) {
      ocupados.add(id);
      return id;
    }
  }
  throw new Error('No se pudo generar un identificador único.');
}

function validarColecciones(state) {
  return esObjeto(state) && Array.isArray(state.observaciones) && Array.isArray(state.factores) &&
    Array.isArray(state.seguridad) && (state.corridasIA === undefined || Array.isArray(state.corridasIA)) &&
    (state.evidencias === undefined || Array.isArray(state.evidencias));
}

function detallePropuesta(coleccion, propuesta, evidencia) {
  const detalle = {
    texto: propuesta.texto,
    evidenciasEtiquetadas: [...propuesta.evidencias],
    evidenciasResueltas: evidencia.ids,
    evidenciasNoResueltas: evidencia.noResueltas,
  };
  if (coleccion === 'observaciones' || coleccion === 'seguridad') detalle.clasificacion = propuesta.estado;
  if (coleccion === 'factores') detalle.codigo = propuesta.codigo;
  return detalle;
}

function agregarIndeterminada(indeterminadas, repetidasIndeterminadas, historial, {
  coleccion, propuestaId, propuesta, evidencia, motivo, registrosNoComparables = [],
}) {
  const firma = firmaExactaPropuesta(coleccion, propuesta);
  const anterior = historial.find(x => x.firmaExacta === firma);
  const actual = indeterminadas.find(x => x.firmaExacta === firma);
  if (anterior || actual) {
    repetidasIndeterminadas.push({
      coleccion,
      propuestaId,
      propuesta: detallePropuesta(coleccion, propuesta, evidencia),
      repetidaDe: anterior
        ? {corridaId: anterior.corridaId, propuestaId: anterior.propuestaId}
        : {corridaActual: true, propuestaId: actual.propuestaId},
    });
    return;
  }
  indeterminadas.push({
    coleccion,
    propuestaId,
    propuesta: detallePropuesta(coleccion, propuesta, evidencia),
    motivo,
    registrosNoComparables: ordenarUnicos(registrosNoComparables),
    etiquetasIAnoResueltas: evidencia.noResueltas,
    firmaExacta: firma,
  });
}

function contenidoOmitida(coleccion, propuesta, evidencia) {
  return detallePropuesta(coleccion, propuesta, evidencia);
}

/**
 * Reasigna únicamente state.observaciones, state.factores, state.seguridad,
 * state.corridasIA y state.aiAnalysis. Calcula todo antes de ese bloque final.
 * No modifica ni elimina registros existentes.
 */
export function reconciliarResultadoIA(state, result, {
  evidenciasPorEtiqueta = [],
  idFactory = () => globalThis.crypto.randomUUID(),
  ahora = () => new Date().toISOString(),
} = {}) {
  const validacion = validarRespuestaIA(result);
  if (!validacion.valida) throw new Error(validacion.motivo);
  if (!validarColecciones(state)) throw new Error('Colecciones del caso inválidas.');

  const propuestas = validacion.validos;
  if (!propuestas.observaciones.length && !propuestas.factores.length && !propuestas.seguridad.length) {
    return {sinPropuestas: true, motivo: 'No quedaron propuestas válidas.'};
  }

  const resultadoCrudo = copiaJSON(result);
  const idsCaso = new Set((state.evidencias || []).map(x => x?.id).filter(x => typeof x === 'string' && x));
  const indice = crearIndiceEtiquetas(evidenciasPorEtiqueta, idsCaso);
  const ocupados = new Set([
    ...state.observaciones, ...state.factores, ...state.seguridad, ...(state.corridasIA || []),
  ].map(x => x?.id).filter(Boolean));
  const observacionesNuevas = [];
  const factoresNuevos = [];
  const seguridadNueva = [];
  const omitidas = [];
  const indeterminadas = [];
  const repetidasIndeterminadas = [];
  const agregadas = {observaciones: [], factores: [], seguridad: []};
  const fecha = ahora();

  const historialIndeterminadas = (state.corridasIA || []).flatMap(corrida =>
    (corrida.indeterminadas || []).filter(x => x?.firmaExacta).map(x => ({
      ...x, corridaId: corrida.id,
    })),
  );

  const registrarOmitida = (coleccion, propuestaId, propuesta, evidencia, registrosCoincidentes, motivo) => {
    omitidas.push({
      coleccion, propuestaId,
      propuesta: contenidoOmitida(coleccion, propuesta, evidencia),
      registrosCoincidentes: ordenarUnicos(registrosCoincidentes.map(x => x.id)),
      ...(motivo ? {motivo} : {}),
    });
  };

  for (const propuesta of propuestas.observaciones) {
    const id = crearIdUnico(ocupados, idFactory);
    const evidencia = resolverEvidencias(propuesta.evidencias, indice);
    const descripcion = normalizarTexto(propuesta.texto);
    const candidatas = [...state.observaciones, ...observacionesNuevas].filter(x => {
      if (x?.origen !== 'IA_VISUAL') return false;
      const descActual = normalizarTexto(x.descripcion) === descripcion;
      const clasActual = x.clasificacion === propuesta.estado;
      const descOriginal = x.estadoValidacion === 'MODIFICADO' &&
        textoValido(x.descripcionOriginalIA) &&
        normalizarTexto(x.descripcionOriginalIA) === descripcion;
      const clasOriginal = x.estadoValidacion === 'MODIFICADO' &&
        CLASIFICACIONES.has(x.clasificacionOriginalIA) &&
        x.clasificacionOriginalIA === propuesta.estado;
      return (descActual && clasActual) || (descOriginal && clasOriginal);
    });
    const registrosNoComparables = [];
    const comparables = [];

    if (evidencia.sinEtiquetas || evidencia.noResueltas.length) {
      agregarIndeterminada(indeterminadas, repetidasIndeterminadas, historialIndeterminadas, {
        coleccion: 'observaciones', propuestaId: id, propuesta, evidencia,
        motivo: evidencia.sinEtiquetas ? 'La propuesta no incluye evidencias.' : 'Una o más etiquetas no se resolvieron inequívocamente.',
      });
      continue;
    }

    for (const existente of candidatas) {
      if (!ESTADOS_OBSERVACION.has(existente.estadoValidacion)) {
        registrosNoComparables.push(existente.id);
        continue;
      }
      const idsPrevios = evidenciasExistentes(existente, idsCaso);
      if (!idsPrevios.validas) {
        registrosNoComparables.push(existente.id);
        continue;
      }
      if (mismasEvidenciasExactas(idsPrevios.ids, evidencia.ids)) comparables.push(existente);
    }

    // Una edición profesional sin vínculo de origen solo se considera posible
    // si coincide el conjunto real completo y el candidato MODIFICADO es único.
    const modificadasConMismaEvidencia = state.observaciones.filter(x => {
      if (x?.origen !== 'IA_VISUAL' || x.estadoValidacion !== 'MODIFICADO') return false;
      const idsPrevios = evidenciasExistentes(x, idsCaso);
      return idsPrevios.validas && mismasEvidenciasExactas(idsPrevios.ids, evidencia.ids);
    });
    const hayOtraCorrespondenciaFiable = comparables.some(x => x.estadoValidacion !== 'MODIFICADO');
    const candidataModificadaDiferente = modificadasConMismaEvidencia.length === 1 &&
      !hayOtraCorrespondenciaFiable &&
      (normalizarTexto(modificadasConMismaEvidencia[0].descripcion) !== descripcion ||
        modificadasConMismaEvidencia[0].clasificacion !== propuesta.estado);
    if (candidataModificadaDiferente) {
      agregarIndeterminada(indeterminadas, repetidasIndeterminadas, historialIndeterminadas, {
        coleccion: 'observaciones', propuestaId: id, propuesta, evidencia,
        motivo: 'Posible correspondencia con una observación MODIFICADO por coincidencia exacta de evidencias; requiere revisión profesional.',
        registrosNoComparables: [modificadasConMismaEvidencia[0].id],
      });
      continue;
    }
    if (modificadasConMismaEvidencia.length > 1 && !comparables.length) {
      agregarIndeterminada(indeterminadas, repetidasIndeterminadas, historialIndeterminadas, {
        coleccion: 'observaciones', propuestaId: id, propuesta, evidencia,
        motivo: 'Hay varios registros MODIFICADO con las mismas evidencias; no puede determinarse una correspondencia.',
        registrosNoComparables: modificadasConMismaEvidencia.map(x => x.id),
      });
      continue;
    }

    if (registrosNoComparables.length) {
      agregarIndeterminada(indeterminadas, repetidasIndeterminadas, historialIndeterminadas, {
        coleccion: 'observaciones', propuestaId: id, propuesta, evidencia,
        motivo: 'Existe una observación candidata con estado o evidencias históricos no verificables.',
        registrosNoComparables,
      });
      continue;
    }

    const rechazos = comparables.filter(x => x.estadoValidacion === 'RECHAZADO')
      .sort((a, b) => comparar(a.id || '', b.id || ''));
    const activas = comparables.filter(x => x.estadoValidacion !== 'RECHAZADO');
    // Cada rechazo es una decisión independiente. Un sucesor rechazado sigue
    // cerrando el vínculo con su antecesor, pero puede originar un sucesor propio.
    const rechazosSinSucesor = rechazos.filter(rechazo =>
      !comparables.some(x => x.yaRechazado?.id === rechazo.id),
    );
    if (rechazos.length && !rechazosSinSucesor.length) {
      registrarOmitida('observaciones', id, propuesta, evidencia, comparables, 'Cada rechazo coincidente ya tiene una propuesta posterior vinculada.');
      continue;
    }
    if (rechazosSinSucesor.length) {
      const rechazoObjetivo = rechazosSinSucesor[0];
      observacionesNuevas.push({
        id, descripcion: propuesta.texto, clasificacion: propuesta.estado,
        estadoValidacion: 'PENDIENTE', fecha, origen: 'IA_VISUAL',
        evidencias: evidencia.ids, yaRechazado: {id: rechazoObjetivo.id},
      });
      agregadas.observaciones.push(id);
    } else if (activas.length) registrarOmitida('observaciones', id, propuesta, evidencia, activas);
    else if (comparables.some(x => observacionesNuevas.includes(x))) {
      registrarOmitida('observaciones', id, propuesta, evidencia, observacionesNuevas);
    } else {
      observacionesNuevas.push({
        id, descripcion: propuesta.texto, clasificacion: propuesta.estado,
        estadoValidacion: 'PENDIENTE', fecha, origen: 'IA_VISUAL', evidencias: evidencia.ids,
      });
      agregadas.observaciones.push(id);
    }
  }

  for (const propuesta of propuestas.factores) {
    const id = crearIdUnico(ocupados, idFactory);
    const evidencia = resolverEvidencias(propuesta.evidencias, indice);
    const candidatas = [...state.factores, ...factoresNuevos].filter(x => x?.origen === 'IA_VISUAL' && x.codigo === propuesta.codigo);
    const registrosNoComparables = [];
    const comparables = [];

    if (evidencia.sinEtiquetas || evidencia.noResueltas.length) {
      agregarIndeterminada(indeterminadas, repetidasIndeterminadas, historialIndeterminadas, {
        coleccion: 'factores', propuestaId: id, propuesta, evidencia,
        motivo: evidencia.sinEtiquetas ? 'El factor no incluye evidencias.' : 'Una o más etiquetas no se resolvieron inequívocamente.',
      });
      continue;
    }
    for (const existente of candidatas) {
      if (existente.estado === 'NO DETERMINABLE' || !ESTADOS_FACTOR.has(existente.estado)) {
        registrosNoComparables.push(existente.id);
        continue;
      }
      const idsPrevios = evidenciasExistentes(existente, idsCaso);
      if (!idsPrevios.validas) {
        registrosNoComparables.push(existente.id);
        continue;
      }
      // Criterio acordado: mismo código y al menos una evidencia real compartida.
      if (idsPrevios.ids.some(idEvidencia => evidencia.ids.includes(idEvidencia))) comparables.push(existente);
    }
    if (registrosNoComparables.length) {
      agregarIndeterminada(indeterminadas, repetidasIndeterminadas, historialIndeterminadas, {
        coleccion: 'factores', propuestaId: id, propuesta, evidencia,
        motivo: 'Hay factores históricos con evidencia eliminada o estado no comparable.',
        registrosNoComparables,
      });
      continue;
    }

    const rechazos = comparables.filter(x => x.estado === 'RECHAZADO').sort((a, b) => comparar(a.id || '', b.id || ''));
    const activas = comparables.filter(x => x.estado === 'PROPUESTA IA' || x.estado === 'CONFIRMADO POR PROFESIONAL');
    const rechazosSinSucesor = rechazos.filter(rechazo =>
      !comparables.some(x => x.yaRechazado?.id === rechazo.id),
    );
    if (rechazos.length && !rechazosSinSucesor.length) {
      registrarOmitida('factores', id, propuesta, evidencia, comparables, 'Cada rechazo coincidente ya tiene una propuesta posterior vinculada.');
      continue;
    }
    if (rechazosSinSucesor.length) {
      const rechazoObjetivo = rechazosSinSucesor[0];
      const catalogo = PROTOCOLO_886.find(x => x.codigo === propuesta.codigo) || {};
      const nuevo = {...catalogo, id, codigo: propuesta.codigo, descripcion: propuesta.texto,
        estado: 'PROPUESTA IA', fecha, origen: 'IA_VISUAL', evidencias: evidencia.ids,
        yaRechazado: {id: rechazoObjetivo.id}};
      factoresNuevos.push(nuevo);
      agregadas.factores.push(id);
    } else if (activas.length) registrarOmitida('factores', id, propuesta, evidencia, activas);
    else {
      const catalogo = PROTOCOLO_886.find(x => x.codigo === propuesta.codigo) || {};
      factoresNuevos.push({...catalogo, id, codigo: propuesta.codigo, descripcion: propuesta.texto,
        estado: 'PROPUESTA IA', fecha, origen: 'IA_VISUAL', evidencias: evidencia.ids});
      agregadas.factores.push(id);
    }
  }

  for (const propuesta of propuestas.seguridad) {
    const id = crearIdUnico(ocupados, idFactory);
    const evidencia = resolverEvidencias(propuesta.evidencias, indice);
    const descripcion = normalizarTexto(propuesta.texto);
    const candidatas = [...state.seguridad, ...seguridadNueva].filter(x => x?.origen === 'IA_VISUAL' &&
      normalizarTexto(x.descripcion) === descripcion && x.estado === propuesta.estado);
    if (evidencia.sinEtiquetas || evidencia.noResueltas.length) {
      agregarIndeterminada(indeterminadas, repetidasIndeterminadas, historialIndeterminadas, {
        coleccion: 'seguridad', propuestaId: id, propuesta, evidencia,
        motivo: evidencia.sinEtiquetas ? 'La propuesta de seguridad no incluye evidencias.' : 'Una o más etiquetas no se resolvieron inequívocamente.',
      });
      continue;
    }
    const comparables = [];
    const noComparables = [];
    for (const existente of candidatas) {
      const idsPrevios = evidenciasExistentes(existente, idsCaso);
      if (!idsPrevios.validas) noComparables.push(existente.id);
      else if (mismasEvidenciasExactas(idsPrevios.ids, evidencia.ids)) comparables.push(existente);
    }
    if (noComparables.length) {
      agregarIndeterminada(indeterminadas, repetidasIndeterminadas, historialIndeterminadas, {
        coleccion: 'seguridad', propuestaId: id, propuesta, evidencia,
        motivo: 'Existe una condición histórica con evidencia eliminada o no verificable.',
        registrosNoComparables: noComparables,
      });
      continue;
    }
    if (comparables.length) registrarOmitida('seguridad', id, propuesta, evidencia, comparables);
    else {
      seguridadNueva.push({id, descripcion: propuesta.texto, estado: propuesta.estado, fecha,
        origen: 'IA_VISUAL', evidencias: evidencia.ids});
      agregadas.seguridad.push(id);
    }
  }

  const descartadasPorColeccion = {};
  for (const item of validacion.descartadasInvalidas) {
    const grupo = descartadasPorColeccion[item.coleccion] || {cantidad: 0, items: []};
    grupo.cantidad++;
    grupo.items.push({indice: item.indice, motivo: item.motivo});
    descartadasPorColeccion[item.coleccion] = grupo;
  }
  const corridaId = crearIdUnico(ocupados, idFactory);
  const corrida = {
    id: corridaId, fecha,
    evidenciaIds: ordenarUnicos((evidenciasPorEtiqueta || [])
      .filter(x => x && typeof x.id === 'string' && idsCaso.has(x.id)).map(x => x.id)),
    agregadas, omitidas, indeterminadas, repetidasIndeterminadas,
    descartadasInvalidas: {
      cantidad: validacion.descartadasInvalidas.length,
      items: validacion.descartadasInvalidas,
      porColeccion: descartadasPorColeccion,
    },
    resultadoCrudo,
  };

  // Commit único luego de preparar y validar todas las colecciones.
  state.observaciones = [...state.observaciones, ...observacionesNuevas];
  state.factores = [...state.factores, ...factoresNuevos];
  state.seguridad = [...state.seguridad, ...seguridadNueva];
  state.corridasIA = [...(state.corridasIA || []), corrida];
  state.aiAnalysis = copiaJSON(resultadoCrudo);
  return corrida;
}