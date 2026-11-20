import {REQUISITOS_RULA_OBSERVACION} from './rulaDatos.js';

// Este catálogo define qué evidencia/dato debe estar confirmado antes de calcular.
// RULA ya no solicita puntuaciones RULA: solicita variables observables y medibles.
// REBA/NIOSH conservan por ahora su entrada existente; se migrarán al mismo patrón.

export const REQUISITOS_METODO = {
  RULA: REQUISITOS_RULA_OBSERVACION,
  REBA: [
    {key:'reba.cuello.angulo',label:'Cuello — ángulo de flexión/extensión',unit:'°',type:'angle',group:'A',measureMode:'SEGMENTOS'},
    {key:'reba.cuello.sentido',label:'Cuello — sentido',unit:'categoría',type:'select',options:['FLEXION','EXTENSION'],group:'A'},
    {key:'reba.cuello.rotacion',label:'Cuello — rotación',unit:'Sí/No',type:'boolean',group:'A'},
    {key:'reba.cuello.lateral',label:'Cuello — inclinación lateral',unit:'Sí/No',type:'boolean',group:'A'},

    {key:'reba.tronco.angulo',label:'Tronco — ángulo respecto de la vertical',unit:'°',type:'angle',group:'A',measureMode:'VERTICAL'},
    {key:'reba.tronco.sentido',label:'Tronco — sentido',unit:'categoría',type:'select',options:['FLEXION','EXTENSION'],group:'A'},
    {key:'reba.tronco.rotacion',label:'Tronco — rotación',unit:'Sí/No',type:'boolean',group:'A'},
    {key:'reba.tronco.lateral',label:'Tronco — inclinación lateral',unit:'Sí/No',type:'boolean',group:'A'},

    {key:'reba.piernas.apoyo',label:'Piernas — tipo de apoyo',unit:'categoría',type:'select',options:['SENTADO','CAMINANDO','BILATERAL_SIMETRICO','UNILATERAL_O_INESTABLE'],group:'A'},
    {key:'reba.piernas.flexion',label:'Piernas — flexión de rodilla',unit:'categoría',type:'select',options:['NINGUNA','30_60','MAYOR_60'],group:'A'},

    {key:'reba.brazoSuperior.angulo',label:'Brazo superior — ángulo',unit:'°',type:'angle',group:'B',measureMode:'SEGMENTOS'},
    {key:'reba.brazoSuperior.sentido',label:'Brazo superior — sentido',unit:'categoría',type:'select',options:['FLEXION','EXTENSION'],group:'B'},
    {key:'reba.brazoSuperior.hombroElevado',label:'Brazo superior — hombro elevado',unit:'Sí/No',type:'boolean',group:'B'},
    {key:'reba.brazoSuperior.abduccion',label:'Brazo superior — abducción/rotación',unit:'Sí/No',type:'boolean',group:'B'},
    {key:'reba.brazoSuperior.apoyo',label:'Brazo superior — apoyo o postura a favor de gravedad',unit:'Sí/No',type:'boolean',group:'B'},

    {key:'reba.antebrazo.angulo',label:'Antebrazo — ángulo de flexión',unit:'°',type:'angle',group:'B',measureMode:'SEGMENTOS'},
    {key:'reba.muneca.angulo',label:'Muñeca — flexión/extensión',unit:'°',type:'angle',group:'B',measureMode:'SEGMENTOS'},
    {key:'reba.muneca.desviacion',label:'Muñeca — desviación/torsión',unit:'categoría',type:'select',options:['NINGUNA','RADIAL','CUBITAL','TORSION'],group:'B'},

    {key:'reba.carga.kg',label:'Carga/fuerza aplicada — peso',unit:'kg',type:'number',step:'0.1',group:'carga'},
    {key:'reba.carga.brusca',label:'Carga/fuerza aplicada bruscamente',unit:'Sí/No',type:'boolean',group:'carga'},

    {key:'reba.acoplamiento',label:'Acoplamiento/agarre',unit:'categoría',type:'select',options:['BUENO','REGULAR','POBRE','INACEPTABLE'],group:'B'},
    {key:'reba.actividad.estatica',label:'Actividad — postura estática >1 min',unit:'Sí/No',type:'boolean',group:'actividad'},
    {key:'reba.actividad.repetitiva',label:'Actividad — repetición >4 veces/min',unit:'Sí/No',type:'boolean',group:'actividad'},
    {key:'reba.actividad.cambiosRapidos',label:'Actividad — cambios posturales grandes/rápidos o inestables',unit:'Sí/No',type:'boolean',group:'actividad'}
  ],
  NIOSH: [
    {key:'niosh.peso_carga', label:'Peso de la carga', unit:'kg', type:'number', group:'ecuación'},
    {key:'niosh.H', label:'H — distancia horizontal', unit:'cm', type:'number', group:'ecuación'},
    {key:'niosh.V', label:'V — ubicación vertical', unit:'cm', type:'number', group:'ecuación'},
    {key:'niosh.D', label:'D — recorrido vertical', unit:'cm', type:'number', group:'ecuación'},
    {key:'niosh.A', label:'A — asimetría', unit:'°', type:'number', group:'ecuación'},
    {key:'niosh.F', label:'F — frecuencia', unit:'levantamientos/min', type:'number', step:'0.1', group:'ecuación'},
    {key:'niosh.duracion', label:'Duración de la tarea', unit:'categoría', type:'select', options:['Corta (≤1h)','Moderada (1-2h)','Larga 2-8h'], group:'ecuación'},
    {key:'niosh.acoplamiento', label:'Acoplamiento', unit:'categoría', type:'select', options:['Bueno','Regular','Malo'], group:'ecuación'},
    {key:'niosh.una_mano', label:'Levantamiento con una sola mano', unit:'0/1', type:'select', options:[0,1], group:'aplicabilidad'},
    {key:'niosh.sentado_arrodillado', label:'Tarea sentado/arrodillado', unit:'0/1', type:'select', options:[0,1], group:'aplicabilidad'},
    {key:'niosh.carga_inestable', label:'Carga inestable', unit:'0/1', type:'select', options:[0,1], group:'aplicabilidad'}
  ]
};

export function getRequisitos(metodo){ return REQUISITOS_METODO[metodo] || []; }

const REUSO_MASA_KG = Object.freeze({
  REBA: {'reba.carga.kg':['peso_carga','niosh.peso_carga']},
  NIOSH: {'niosh.peso_carga':['peso_carga','reba.carga.kg']}
});

const ORIGENES_NO_CONFIRMATORIOS = new Set(['MANIFESTACION_A_VERIFICAR', 'SUPUESTO_NEUTRO']);

function datoConfirmadoElegible(dato) {
  return dato?.confirmado === true && !ORIGENES_NO_CONFIRMATORIOS.has(dato.origen);
}

function claveValorDato(dato) {
  const unidad = String(dato?.unidad || '').trim().toLowerCase();
  const valor = dato?.valor;
  if (typeof valor === 'boolean') return `boolean:${valor}|${unidad}`;
  if (typeof valor === 'number' || typeof valor === 'string' && valor.trim() !== '') {
    const numero = Number(valor);
    if (Number.isFinite(numero)) return `number:${numero}|${unidad}`;
  }
  return `${typeof valor}:${String(valor)}|${unidad}`;
}

function filtrarPorAlcance(datos, alcance) {
  if (!alcance || typeof alcance !== 'object' || !Object.hasOwn(alcance, 'evidenciaId')) return datos;
  const evidenciaId = alcance.evidenciaId || '';
  return datos.filter(dato => {
    const evidencias = Array.isArray(dato?.evidencias) ? dato.evidencias.filter(Boolean) : [];
    return evidenciaId ? evidencias.includes(evidenciaId) : evidencias.length === 0;
  });
}

export function detectarConflictosDatos(datos, metodo, alcance = null) {
  const relevantReuse = new Set(Object.values(REUSO_MASA_KG[metodo] || {}).flat());
  const registros = filtrarPorAlcance(Array.isArray(datos) ? datos : [], alcance)
    .filter(datoConfirmadoElegible)
    .filter(dato => metodo == null || dato.metodo === metodo || relevantReuse.has(dato.variable));
  const grupos = new Map();
  for (const registro of registros) {
    const key = registro.variable;
    if (!key) continue;
    if (!grupos.has(key)) grupos.set(key, []);
    grupos.get(key).push(registro);
  }
  return [...grupos.entries()].flatMap(([variable, items]) => {
    if (new Set(items.map(claveValorDato)).size < 2) return [];
    return [{
      metodo,
      variable,
      valores: items.map(item => ({ id: item.id || null, valor: item.valor, unidad: item.unidad || '', origen: item.origen || '' })),
      mensaje: `Hay valores confirmados distintos para ${variable}; revisalos y resolvé el conflicto antes de calcular.`
    }];
  });
}

export function datosConfirmadosPorMetodo(datos, metodo, alcance=null){
  let registros=filtrarPorAlcance(Array.isArray(datos)?datos:[],alcance);
  // El alcance es opcional para no alterar lectores legacy. RULA lo usa para
  // evitar mezclar datos posturales de evidencias distintas en un cálculo.
  const conflictos=new Set(detectarConflictosDatos(registros,metodo).map(item=>item.variable));
  const porVariable=new Map();
  for(const dato of registros.filter(item=>datoConfirmadoElegible(item)&&item.metodo===metodo)){
    if(!conflictos.has(dato.variable))porVariable.set(dato.variable,[...(porVariable.get(dato.variable)||[]),dato]);
  }
  const confirmados={};
  for(const [variable,items] of porVariable)confirmados[variable]=items.at(-1);
  for(const [destino,variables] of Object.entries(REUSO_MASA_KG[metodo]||{})){
    if(confirmados[destino])continue;
    const candidatos=registros.filter(d=>datoConfirmadoElegible(d) && d.metodo!==metodo &&
      variables.includes(d.variable) && String(d.unidad||'').trim().toLowerCase()==='kg' &&
      Number.isFinite(Number(d.valor)) && Number(d.valor)>0 && !conflictos.has(d.variable));
    if(candidatos.length===1)confirmados[destino]=candidatos[0];
  }
  return confirmados;
}

const CAMPOS_REBA_APLICABILIDAD = Object.freeze({
  postura_cuello:['reba.cuello.angulo','reba.cuello.sentido','reba.cuello.rotacion','reba.cuello.lateral'],
  postura_tronco:['reba.tronco.angulo','reba.tronco.sentido','reba.tronco.rotacion','reba.tronco.lateral'],
  postura_miembros_inferiores:['reba.piernas.apoyo','reba.piernas.flexion'],
  postura_miembros_superiores:['reba.brazoSuperior.angulo','reba.brazoSuperior.sentido','reba.brazoSuperior.hombroElevado','reba.brazoSuperior.abduccion','reba.brazoSuperior.apoyo','reba.antebrazo.angulo','reba.muneca.angulo','reba.muneca.desviacion'],
  fuerza_carga:['reba.carga.kg','reba.carga.brusca'],
  reba_acoplamiento:['reba.acoplamiento'],
  actividad:['reba.actividad.estatica','reba.actividad.repetitiva','reba.actividad.cambiosRapidos']
});

export function marcadoresREBAAplicabilidad(datosConfirmados={}){
  return Object.fromEntries(Object.entries(CAMPOS_REBA_APLICABILIDAD)
    .filter(([,keys])=>keys.every(key=>datosConfirmados[key]?.confirmado===true))
    .map(([grupo])=>[grupo,true]));
}

const CAMPOS_RULA_APLICABILIDAD = Object.freeze({
  postura_cuello:['rula.cuello.angulo','rula.cuello.sentido','rula.cuello.rotacion','rula.cuello.lateral'],
  postura_tronco:['rula.tronco.angulo','rula.tronco.sentido','rula.tronco.rotacion','rula.tronco.lateral'],
  postura_miembros_superiores:[
    'rula.ua.izq.angulo','rula.ua.der.angulo','rula.ua.izq.sentido','rula.ua.der.sentido',
    'rula.ua.izq.hombroElevado','rula.ua.der.hombroElevado','rula.ua.izq.abduccion','rula.ua.der.abduccion',
    'rula.ua.izq.apoyo','rula.ua.der.apoyo','rula.antebrazo.izq.angulo','rula.antebrazo.der.angulo',
    'rula.antebrazo.izq.posicion','rula.antebrazo.der.posicion','rula.muneca.izq.angulo','rula.muneca.der.angulo',
    'rula.muneca.izq.desviacion','rula.muneca.der.desviacion','rula.giroMuneca.izq','rula.giroMuneca.der'
  ],
  postura_miembros_inferiores:['rula.piernas'],
  uso_muscular:['rula.actividad.estatica','rula.actividad.repetitiva'],
  fuerza_carga:['rula.fuerza']
});

export function marcadoresRULAAplicabilidad(datosConfirmados={}){
  return Object.fromEntries(Object.entries(CAMPOS_RULA_APLICABILIDAD)
    .filter(([,keys])=>keys.every(key=>datoConfirmadoElegible(datosConfirmados[key])))
    .map(([grupo])=>[grupo,true]));
}

export function faltantesMetodo(datos, metodo, alcance=null){
  const mapa=datosConfirmadosPorMetodo(datos,metodo,alcance);
  return getRequisitos(metodo).filter(r=>!mapa[r.key]).map(r=>r.key);
}
