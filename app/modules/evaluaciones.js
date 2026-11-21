function newId() {
  return globalThis.crypto?.randomUUID?.() || `evaluacion-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export const CASE_SCHEMA_VERSION = '1.0';

/** Recolecta referencias a evidencias en cualquier profundidad de un snapshot. */
export function collectEvidenceIds(value, into = new Set()) {
  if (Array.isArray(value)) { for (const item of value) collectEvidenceIds(item, into); return into; }
  if (!value || typeof value !== 'object') return into;
  for (const [key, item] of Object.entries(value)) {
    if ((key === 'evidenciaId' || key === 'evidenceId') && typeof item === 'string') into.add(item);
    else if (['evidencias', 'evidenciaIds', 'evidenciasIds', 'evidenceIds'].includes(key) && Array.isArray(item)) {
      for (const id of item) if (typeof id === 'string') into.add(id); else collectEvidenceIds(id, into);
    } else collectEvidenceIds(item, into);
  }
  return into;
}

/** Recolecta aliases actuales y legacy de referencias a posturas. */
export function collectPostureIds(value, into = new Set()) {
  if (Array.isArray(value)) { for (const item of value) collectPostureIds(item, into); return into; }
  if (!value || typeof value !== 'object') return into;
  for (const [key, item] of Object.entries(value)) {
    if (['posturaId', 'postureId'].includes(key) && typeof item === 'string') into.add(item);
    else if (['posturaIds', 'postureIds'].includes(key) && Array.isArray(item)) {
      for (const id of item) if (typeof id === 'string') into.add(id); else collectPostureIds(id, into);
    } else collectPostureIds(item, into);
  }
  return into;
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
  if (!state.schemaVersion) state.schemaVersion = CASE_SCHEMA_VERSION;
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
    reglasVersion: snapshot.reglasVersion || snapshot.metodo.version || 'legacy',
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
export function validarTrazabilidadLongitudinal(previousState = {}, nextState = {}, { allowLegacyImport = false } = {}) {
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
  const warnings=[];
  const isLegacyState=nextState.schemaVersion===undefined||nextState.schemaVersion==='legacy'||nextState.migratedFromSchemaVersion==='legacy';
  const registrarReferenciaRota=(tipo,id,validIds,previousValidIds,previousOwnerRefs,ownerLabel)=>{
    if(validIds.has(id))return;
    const wasAlreadyBroken=previousOwnerRefs?.has(id)&&!previousValidIds.has(id);
    if(wasAlreadyBroken||allowLegacyImport&&isLegacyState){
      warnings.push(`Referencia legacy rota en ${ownerLabel}: ${tipo} «${id}» no está disponible.`);
      return;
    }
    const articulo=tipo==='evidencia'?'la':tipo==='postura'?'la':tipo==='acción correctiva'?'una':'la';
    throw new Error(`${ownerLabel} refiere a ${articulo} ${tipo} «${id}», que no está disponible en el caso.`);
  };
  const previousEvidenceIds=new Set((previousState.evidencias||[]).map(item=>item?.id).filter(Boolean));
  const previousPostureIds=new Set((previousState.posturasConfirmadas||[]).map(item=>item?.id).filter(Boolean));
  const previousEvaluationIds=new Set(previousResults.map((item,index)=>idEvaluacion(item,index,previousState.id)));
  const previousActionsById=new Map(previousActions.map(item=>[item?.id,item]));
  const previousResultsById=new Map(previousResults.map((item,index)=>[idEvaluacion(item,index,previousState.id),item]));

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
    const previousAction=previousActionsById.get(action?.id);
    const previousActionEvidenceIds=previousAction?new Set(previousAction.evidencias||[]):undefined;
    const baseId=action.evaluacionBaseId||action.evaluacionId;
    if(baseId)registrarReferenciaRota('evaluación base',baseId,nextEvaluationIds,previousEvaluationIds,previousAction?new Set([previousAction.evaluacionBaseId||previousAction.evaluacionId].filter(Boolean)):undefined,'La acción correctiva');
    if(action.casoId&&nextState.id&&action.casoId!==nextState.id)throw new Error('La acción correctiva pertenece a otro caso.');
    const base=baseId?evaluationById.get(baseId):null;
    if(base&&action.metodoBaseId&&(base.metodo?.id||base.metodo)!==action.metodoBaseId)throw new Error('La acción correctiva no coincide con el método de su evaluación base.');
    for(const evidenceId of action.evidencias||[])registrarReferenciaRota('evidencia',evidenceId,evidenceIds,previousEvidenceIds,previousActionEvidenceIds,'La acción correctiva');
  }
  for(const [evaluationIndex,evaluation] of nextResults.entries()){
    const metadata=evaluation.metadata||{};
    const evidenceRefs=collectEvidenceIds(evaluation);
    const evaluationId=idEvaluacion(evaluation,evaluationIndex,nextState.id);
    const previousEvaluation=previousResultsById.get(evaluationId);
    const previousEvidenceRefs=previousEvaluation?collectEvidenceIds(previousEvaluation):undefined;
    for(const evidenceId of evidenceRefs)registrarReferenciaRota('evidencia',evidenceId,evidenceIds,previousEvidenceIds,previousEvidenceRefs,'La evaluación histórica');
    const postureRefs=collectPostureIds(evaluation),previousPostureRefs=previousEvaluation?collectPostureIds(previousEvaluation):undefined;
    for(const postureId of postureRefs)registrarReferenciaRota('postura',postureId,postureIds,previousPostureIds,previousPostureRefs,'La evaluación histórica');
    const previousActionRef=previousEvaluation?.metadata?.accionCorrectivaId;
    if(metadata.accionCorrectivaId)registrarReferenciaRota('acción correctiva',metadata.accionCorrectivaId,new Set(actionById.keys()),new Set((previousState.accionesCorrectivas||[]).map(item=>item?.id).filter(Boolean)),previousEvaluation?new Set([previousActionRef].filter(Boolean)):undefined,'La evaluación histórica');
    const baseId=metadata.evaluacionBaseId||metadata.reevaluacionDeId;
    const previousBaseId=previousEvaluation?.metadata?.evaluacionBaseId||previousEvaluation?.metadata?.reevaluacionDeId;
    if(baseId)registrarReferenciaRota('evaluación base',baseId,nextEvaluationIds,previousEvaluationIds,previousEvaluation?new Set([previousBaseId].filter(Boolean)):undefined,'La reevaluación');
    const base=baseId?evaluationById.get(baseId):null;
    if(base&&(base.metodo?.id||base.metodo)!==(evaluation.metodo?.id||evaluation.metodo))throw new Error('La reevaluación y su evaluación base pertenecen a métodos distintos.');
  }
  return {valid:true,warnings};
}
