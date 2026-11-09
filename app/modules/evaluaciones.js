function newId() {
  return globalThis.crypto?.randomUUID?.() || `evaluacion-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

/**
 * Devuelve el ID persistido o uno estable derivado de la posición para snapshots
 * históricos que se crearon antes de que cada evaluación tuviera identidad.
 * No modifica el snapshot antiguo ni inventa su fecha original.
 */
export function idEvaluacion(snapshot, index, caseId = 'caso') {
  return snapshot?.id || snapshot?.evaluacionId || `historica:${caseId}:${index + 1}`;
}

function resultValue(snapshot) {
  const value = snapshot?.resultado?.valorPrincipal ?? snapshot?.resultado?.detalle?.LI ?? snapshot?.resultado?.valor;
  return Number.isFinite(Number(value)) && value !== null && value !== '' ? Number(value) : null;
}

/** Compara dos snapshots del mismo método sin volver a ejecutar su motor. */
export function compararSnapshotsEvaluacion(base, posterior) {
  const baseMethod = base?.metodo?.id || base?.metodo;
  const posteriorMethod = posterior?.metodo?.id || posterior?.metodo;
  if (!base || !posterior || !baseMethod || baseMethod !== posteriorMethod) {
    return { comparable: false, motivo: 'Las evaluaciones no pertenecen al mismo método.' };
  }
  const valorBase = resultValue(base), valorPosterior = resultValue(posterior);
  return {
    comparable: valorBase !== null && valorPosterior !== null,
    metodo: baseMethod,
    valorBase,
    valorPosterior,
    diferencia: valorBase !== null && valorPosterior !== null ? Number((valorPosterior - valorBase).toFixed(6)) : null,
    motivo: valorBase === null || valorPosterior === null ? 'La puntuación no está disponible en uno de los snapshots.' : null,
  };
}

/**
 * Cada invocación es una ejecución histórica independiente, incluso si la
 * entrada y el resultado coinciden exactamente con una ejecución anterior.
 */
export function registrarEvaluacion(state, snapshot, links = {}, { idFactory = newId, now = () => new Date().toISOString() } = {}) {
  if (!state || typeof state !== 'object' || !snapshot?.metodo?.id) {
    throw new TypeError('La evaluación requiere un estado y un snapshot con método.');
  }
  if (!Array.isArray(state.resultados)) state.resultados = [];
  const evaluacionBaseId = links.evaluacionBaseId || links.reevaluacionDeId || null;
  const accionCorrectivaId = links.accionCorrectivaId || null;
  let base = null;
  if (evaluacionBaseId) {
    const index = state.resultados.findIndex((item, i) => idEvaluacion(item, i, state.id) === evaluacionBaseId);
    if (index < 0) throw new Error('La evaluación base seleccionada ya no está disponible en este caso.');
    base = state.resultados[index];
    if ((base.metodo?.id || base.metodo) !== snapshot.metodo.id) {
      throw new Error('La reevaluación y su evaluación base deben usar el mismo método.');
    }
  }
  if (accionCorrectivaId) {
    const action = (state.accionesCorrectivas || []).find(item => item.id === accionCorrectivaId);
    if (!action) throw new Error('La acción correctiva seleccionada ya no está disponible en este caso.');
    const actionBaseId = action.evaluacionBaseId || action.evaluacionId || null;
    if (actionBaseId && evaluacionBaseId !== actionBaseId) {
      throw new Error('La acción correctiva está vinculada a otra evaluación base.');
    }
    if (!base && actionBaseId) throw new Error('Seleccioná la evaluación base vinculada a la acción correctiva.');
  }

  const id = idFactory();
  if (state.resultados.some((item, index) => idEvaluacion(item, index, state.id) === id)) {
    throw new Error('No se pudo asignar un identificador único a la evaluación.');
  }
  const fecha = now();
  const evaluacion = {
    ...snapshot,
    id,
    fecha,
    metadata: {
      ...(snapshot.metadata || {}),
      ...(evaluacionBaseId ? { evaluacionBaseId, reevaluacionDeId: evaluacionBaseId } : {}),
      ...(accionCorrectivaId ? { accionCorrectivaId } : {}),
    },
  };
  state.resultados.push(evaluacion);
  return { evaluacion, insertada: true, evaluacionBase: base };
}

// Nombre anterior conservado como alias de compatibilidad; ahora registra cada ejecución.
export const registrarEvaluacionSinDuplicar = registrarEvaluacion;

/** Rechaza una escritura que quite, reordene o altere snapshots ya guardados. */
export function validarHistorialAppendOnly(previous = [], next = []) {
  if (!Array.isArray(previous) || !Array.isArray(next) || next.length < previous.length) {
    throw new Error('El historial de evaluaciones es inmutable: no se pueden quitar evaluaciones guardadas.');
  }
  const canonical = value => {
    if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']';
    if (value && typeof value === 'object') return '{' + Object.keys(value).sort().map(key => JSON.stringify(key) + ':' + canonical(value[key])).join(',') + '}';
    return JSON.stringify(value);
  };
  for (let index = 0; index < previous.length; index++) {
    if (canonical(previous[index]) !== canonical(next[index])) {
      throw new Error('El historial de evaluaciones es inmutable: no se puede alterar ni reordenar una evaluación guardada.');
    }
  }
  return true;
}

/** Impide que una escritura conserve el score pero rompa su evidencia o acción vinculada. */
export function validarTrazabilidadLongitudinal(previousState = {}, nextState = {}) {
  const previousResults=Array.isArray(previousState.resultados)?previousState.resultados:[];
  const nextResults=Array.isArray(nextState.resultados)?nextState.resultados:[];
  validarHistorialAppendOnly(previousResults,nextResults);
  const evidenceIds=new Set((nextState.evidencias||[]).map(item=>item?.id).filter(Boolean));
  const postureIds=new Set((nextState.posturasConfirmadas||[]).map(item=>item?.id).filter(Boolean));
  const actions=Array.isArray(nextState.accionesCorrectivas)?nextState.accionesCorrectivas:[];
  const actionById=new Map(actions.map(action=>[action?.id,action]));
  const evaluationById=new Map(nextResults.map((item,index)=>[idEvaluacion(item,index,nextState.id),item]));
  const nextEvaluationIds=new Set(evaluationById.keys());
  const previousActions=Array.isArray(previousState.accionesCorrectivas)?previousState.accionesCorrectivas:[];

  for(const action of previousActions){
    const current=actionById.get(action.id);
    if(!current)throw new Error('La trazabilidad es inmutable: no se puede quitar una acción correctiva ya registrada.');
    for(const key of ['casoId','descripcion','responsable','fechaRegistro','evaluacionBaseId','metodoBaseId']){
      if((action[key]??null)!==(current[key]??null))throw new Error('La trazabilidad es inmutable: no se puede alterar «'+key+'» de una acción correctiva ya registrada.');
    }
    if(JSON.stringify(action.evidencias||[])!==JSON.stringify(current.evidencias||[]))throw new Error('La trazabilidad es inmutable: no se pueden cambiar las evidencias de una acción ya registrada.');
    const oldHistory=Array.isArray(action.historial)?action.historial:[],newHistory=Array.isArray(current.historial)?current.historial:[];
    if(newHistory.length<oldHistory.length)throw new Error('La trazabilidad es inmutable: no se pueden quitar cambios históricos de una acción correctiva.');
    const canonical=value=>{
      if(Array.isArray(value))return '['+value.map(canonical).join(',')+']';
      if(value&&typeof value==='object')return '{'+Object.keys(value).sort().map(key=>JSON.stringify(key)+':'+canonical(value[key])).join(',')+'}';
      return JSON.stringify(value);
    };
    for(let index=0;index<oldHistory.length;index++)if(canonical(oldHistory[index])!==canonical(newHistory[index]))throw new Error('La trazabilidad es inmutable: no se puede alterar el historial de una acción correctiva.');
  }
  for(const action of actions){
    const baseId=action.evaluacionBaseId||action.evaluacionId;
    if(baseId&&!nextEvaluationIds.has(baseId))throw new Error('La acción correctiva refiere a una evaluación base que no está en el historial.');
    if(action.casoId&&nextState.id&&action.casoId!==nextState.id)throw new Error('La acción correctiva pertenece a otro caso.');
    const base=baseId?evaluationById.get(baseId):null;
    if(base&&action.metodoBaseId&&(base.metodo?.id||base.metodo)!==action.metodoBaseId)throw new Error('La acción correctiva no coincide con el método de su evaluación base.');
    for(const evidenceId of action.evidencias||[])if(!evidenceIds.has(evidenceId))throw new Error('La acción correctiva refiere a una evidencia que ya no está en el caso.');
  }

  const collectEvidenceIds=(value,into=new Set())=>{
    if(Array.isArray(value)){for(const item of value)collectEvidenceIds(item,into);return into}
    if(!value||typeof value!=='object')return into;
    for(const [key,item] of Object.entries(value)){
      if((key==='evidenciaId'||key==='evidenceId')&&typeof item==='string')into.add(item);
      else if((key==='evidencias'||key==='evidenciaIds'||key==='evidenceIds')&&Array.isArray(item))for(const id of item)if(typeof id==='string')into.add(id);
      else collectEvidenceIds(item,into);
    }
    return into;
  };
  for(const evaluation of nextResults){
    const metadata=evaluation.metadata||{};
    const evidenceRefs=collectEvidenceIds(metadata);
    for(const evidenceId of evidenceRefs)if(!evidenceIds.has(evidenceId))throw new Error('La evaluación histórica refiere a la evidencia «'+evidenceId+'», que no puede quitarse del caso.');
    const postureRefs=new Set([...(metadata.postureId?[metadata.postureId]:[]),...(metadata.postureIds||[])]);
    for(const postureId of postureRefs)if(!postureIds.has(postureId))throw new Error('La evaluación histórica refiere a la postura «'+postureId+'», que no puede quitarse del caso.');
    if(metadata.accionCorrectivaId&&!actionById.has(metadata.accionCorrectivaId))throw new Error('La evaluación histórica refiere a una acción correctiva que no está en el caso.');
    const baseId=metadata.evaluacionBaseId||metadata.reevaluacionDeId;
    if(baseId&&!nextEvaluationIds.has(baseId))throw new Error('La reevaluación refiere a una evaluación base que no está en el historial.');
    const base=baseId?evaluationById.get(baseId):null;
    if(base&&(base.metodo?.id||base.metodo)!==(evaluation.metodo?.id||evaluation.metodo))throw new Error('La reevaluación y su evaluación base pertenecen a métodos distintos.');
  }
  return true;
}
