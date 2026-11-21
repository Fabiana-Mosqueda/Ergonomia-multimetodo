// Mantiene separados los cálculos aplicables de los intentos no aplicables.
import {registrarEvaluacion} from './modules/evaluaciones.js';

function canonical(value) {
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']';
  if (value && typeof value === 'object') {
    return '{' + Object.keys(value).sort().map(key => JSON.stringify(key) + ':' + canonical(value[key])).join(',') + '}';
  }
  return JSON.stringify(value);
}

function fingerprint(snapshot) {
  // La fecha cambia en cada intento; el contenido metodológico define identidad.
  return canonical({metodo:snapshot?.metodo,entrada:snapshot?.entrada,resultado:snapshot?.resultado,metadata:snapshot?.metadata});
}

export function registrarResultadoNIOSH(state, snapshot, links={}){
  if(!Array.isArray(state.resultados)) state.resultados=[];
  if(snapshot?.resultado?.aplicable===true){
    return registrarEvaluacion(state,snapshot,links);
  }
  if(!Array.isArray(state.intentosNIOSH)) state.intentosNIOSH=[];
  const key=fingerprint(snapshot);
  if(!state.intentosNIOSH.some(item=>fingerprint(item)===key))state.intentosNIOSH.push({...snapshot,reglasVersion:snapshot?.reglasVersion||snapshot?.metodo?.version||'legacy',estadoIntento:"NO_APLICABLE"});
  return false;
}
