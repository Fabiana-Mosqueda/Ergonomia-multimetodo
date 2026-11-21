// Entrada observacional de RULA.
// Importante: el profesional confirma observaciones/mediciones; el motor transforma
// esos datos en puntuaciones RULA. No se pide introducir puntuaciones RULA a mano.

export const REQUISITOS_RULA_OBSERVACION = [
  {key:'rula.ua.izq.angulo',label:'Brazo superior izquierdo — ángulo respecto del tronco',unit:'°',type:'angle',side:'izq',measureMode:'SEGMENTOS'},
  {key:'rula.ua.der.angulo',label:'Brazo superior derecho — ángulo respecto del tronco',unit:'°',type:'angle',side:'der',measureMode:'SEGMENTOS'},
  {key:'rula.ua.izq.sentido',label:'Brazo izquierdo — sentido',unit:'categoría',type:'select',options:['FLEXION','EXTENSION'],side:'izq'},
  {key:'rula.ua.der.sentido',label:'Brazo derecho — sentido',unit:'categoría',type:'select',options:['FLEXION','EXTENSION'],side:'der'},
  {key:'rula.ua.izq.hombroElevado',label:'Brazo izquierdo — hombro elevado o brazo rotado',unit:'Sí/No',type:'boolean',side:'izq'},
  {key:'rula.ua.der.hombroElevado',label:'Brazo derecho — hombro elevado o brazo rotado',unit:'Sí/No',type:'boolean',side:'der'},
  {key:'rula.ua.izq.abduccion',label:'Brazo izquierdo — abducción',unit:'Sí/No',type:'boolean',side:'izq'},
  {key:'rula.ua.der.abduccion',label:'Brazo derecho — abducción',unit:'Sí/No',type:'boolean',side:'der'},
  {key:'rula.ua.izq.apoyo',label:'Brazo izquierdo — existe apoyo',unit:'Sí/No',type:'boolean',side:'izq'},
  {key:'rula.ua.der.apoyo',label:'Brazo derecho — existe apoyo',unit:'Sí/No',type:'boolean',side:'der'},

  {key:'rula.antebrazo.izq.angulo',label:'Antebrazo izquierdo — ángulo de flexión',unit:'°',type:'angle',side:'izq',measureMode:'SEGMENTOS'},
  {key:'rula.antebrazo.der.angulo',label:'Antebrazo derecho — ángulo de flexión',unit:'°',type:'angle',side:'der',measureMode:'SEGMENTOS'},
  {key:'rula.antebrazo.izq.posicion',label:'Antebrazo izquierdo — posición respecto al cuerpo',unit:'categoría',type:'select',options:['NEUTRA','A_UN_LADO','CRUZA_LINEA_MEDIA'],side:'izq'},
  {key:'rula.antebrazo.der.posicion',label:'Antebrazo derecho — posición respecto al cuerpo',unit:'categoría',type:'select',options:['NEUTRA','A_UN_LADO','CRUZA_LINEA_MEDIA'],side:'der'},

  {key:'rula.muneca.izq.angulo',label:'Muñeca izquierda — flexión/extensión',unit:'°',type:'angle',side:'izq',measureMode:'SEGMENTOS'},
  {key:'rula.muneca.der.angulo',label:'Muñeca derecha — flexión/extensión',unit:'°',type:'angle',side:'der',measureMode:'SEGMENTOS'},
  {key:'rula.muneca.izq.desviacion',label:'Muñeca izquierda — desviación',unit:'categoría',type:'select',options:['NINGUNA','RADIAL','CUBITAL'],side:'izq'},
  {key:'rula.muneca.der.desviacion',label:'Muñeca derecha — desviación',unit:'categoría',type:'select',options:['NINGUNA','RADIAL','CUBITAL'],side:'der'},
  {key:'rula.giroMuneca.izq',label:'Muñeca izquierda — pronación/supinación',unit:'categoría',type:'select',options:['MEDIA','EXTREMA'],side:'izq'},
  {key:'rula.giroMuneca.der',label:'Muñeca derecha — pronación/supinación',unit:'categoría',type:'select',options:['MEDIA','EXTREMA'],side:'der'},

  {key:'rula.cuello.angulo',label:'Cuello — flexión/extensión',unit:'°',type:'angle',measureMode:'SEGMENTOS'},
  {key:'rula.cuello.sentido',label:'Cuello — sentido',unit:'categoría',type:'select',options:['FLEXION','EXTENSION']},
  {key:'rula.cuello.rotacion',label:'Cuello — rotación',unit:'Sí/No',type:'boolean'},
  {key:'rula.cuello.lateral',label:'Cuello — inclinación lateral',unit:'Sí/No',type:'boolean'},

  {key:'rula.tronco.angulo',label:'Tronco — flexión/extensión respecto de la vertical',unit:'°',type:'angle',measureMode:'VERTICAL'},
  {key:'rula.tronco.sentido',label:'Tronco — sentido',unit:'categoría',type:'select',options:['FLEXION','EXTENSION']},
  {key:'rula.tronco.rotacion',label:'Tronco — rotación',unit:'Sí/No',type:'boolean'},
  {key:'rula.tronco.lateral',label:'Tronco — inclinación lateral',unit:'Sí/No',type:'boolean'},
  {key:'rula.piernas',label:'Piernas — apoyo y distribución del peso',unit:'categoría',type:'select',options:['SENTADO_APOYADO','DE_PIE_SIMETRICO','SIN_APOYO_O_ASIMETRICO']},

  {key:'rula.actividad.estatica',label:'Actividad — postura estática >1 minuto',unit:'Sí/No',type:'boolean'},
  {key:'rula.actividad.repetitiva',label:'Actividad — repetición >4 veces/minuto',unit:'Sí/No',type:'boolean'},
  {key:'rula.fuerza',label:'Carga/fuerza ejercida',unit:'categoría',type:'select',options:['<2KG_INTERMITENTE','2_10KG_INTERMITENTE','2_10KG_ESTATICA_REPETITIVA','>10KG_INTERMITENTE','>10KG_ESTATICA_REPETITIVA','GOLPE_O_FUERZA_BRUSCA']}
];

export const getRequisitosRULA=()=>REQUISITOS_RULA_OBSERVACION;

function validarValorObservacional(req,dato){
 const valor=dato?.valor;
 const campo=`"${req.key}" (${req.label})`;
 if(!dato||typeof dato!=="object"||!Object.prototype.hasOwnProperty.call(dato,"valor")||valor===null||valor===undefined||(typeof valor==="string"&&valor.trim()==="")){
   throw new Error(`Dato RULA faltante ${campo}.`);
 }
 if(req.type==='angle'){
   if(typeof valor!=='number'&&typeof valor!=='string')throw new Error(`Dato RULA inválido ${campo}: debe ser un número o una cadena numérica.`);
   const numero=typeof valor==='number'?valor:Number(valor.trim());
   if(!Number.isFinite(numero))throw new Error(`Dato RULA inválido ${campo}: debe ser un número finito.`);
   if(numero<0)throw new Error(`Dato RULA inválido ${campo}: no puede ser negativo según el control de entrada de la aplicación.`);
   if(numero>180)throw new Error(`Dato RULA inválido ${campo}: no puede superar 180°.`);
   return numero;
 }
 if(req.type==='boolean'){
   if(typeof valor==='boolean')return valor;
   if(valor==='true')return true;
   if(valor==='false')return false;
   throw new Error(`Dato RULA inválido ${campo}: debe ser true o false.`);
 }
 if(req.type==='select'){
   if(typeof valor!=='string'||!req.options.includes(valor))throw new Error(`Categoría RULA inválida ${campo}: debe coincidir con una de las opciones permitidas.`);
   return valor;
 }
 throw new Error(`Tipo de campo RULA no reconocido ${campo}.`);
}

function scoreBrazo(angulo,sentido,{hombroElevado,abduccion,apoyo}){
 if(sentido==='EXTENSION'){
   if(angulo<=20) var s=1;
   else s=2;
 }else{
   if(angulo<=20) s=1;
   else if(angulo<45) s=2;
   else if(angulo<=90) s=3;
   else s=4;
 }
 if(hombroElevado) s+=1;
 if(abduccion) s+=1;
 if(apoyo) s-=1;
 return Math.max(1,s);
}
function scoreAntebrazo(angulo,posicion){
 let s=(angulo>=60 && angulo<=100)?1:2;
 if(posicion==='A_UN_LADO'||posicion==='CRUZA_LINEA_MEDIA')s+=1;
 return s;
}
function scoreMuneca(angulo,desviacion){
 let s=angulo===0?1:(angulo<=15?2:3);
 if(desviacion!=='NINGUNA')s+=1;
 return s;
}
function scoreCuello(angulo,sentido,rotacion,lateral){
 let s;
 if(sentido==='EXTENSION')s=4;
 else if(angulo<=10)s=1;
 else if(angulo<=20)s=2;
 else s=3;
 if(rotacion)s+=1;
 if(lateral)s+=1;
 return s;
}
function scoreTronco(angulo,sentido,rotacion,lateral){
 let s;
 if(sentido==='EXTENSION' || angulo===0)s=1;
 else if(angulo<=20)s=2;
 else if(angulo<=60)s=3;
 else s=4;
 if(rotacion)s+=1;
 if(lateral)s+=1;
 return s;
}
function scorePiernas(v){
 return v==='SIN_APOYO_O_ASIMETRICO'?2:1;
}
function scoreActividad(v){
 return (v.estatica||v.repetitiva)?1:0;
}
function scoreFuerza(v){
 return ({
  '<2KG_INTERMITENTE':0,
  '2_10KG_INTERMITENTE':1,
  '2_10KG_ESTATICA_REPETITIVA':2,
  '>10KG_INTERMITENTE':2,
  '>10KG_ESTATICA_REPETITIVA':3,
  'GOLPE_O_FUERZA_BRUSCA':3
 })[v] ?? null;
}

export function transformarEntradaObservacionalRULA(mapa){
 const req=REQUISITOS_RULA_OBSERVACION;
 if(!mapa||typeof mapa!=='object'||Array.isArray(mapa))throw new Error('Entrada observacional RULA inválida: se esperaba un objeto de campos.');
 const valores=Object.create(null);
 for(const requisito of req)valores[requisito.key]=validarValorObservacional(requisito,mapa[requisito.key]);
 const get=k=>valores[k];
 const izq={
   ua:scoreBrazo(get('rula.ua.izq.angulo'),get('rula.ua.izq.sentido'),{
     hombroElevado:get('rula.ua.izq.hombroElevado'),
     abduccion:get('rula.ua.izq.abduccion'),
     apoyo:get('rula.ua.izq.apoyo')
   }),
   la:scoreAntebrazo(get('rula.antebrazo.izq.angulo'),get('rula.antebrazo.izq.posicion')),
   w:scoreMuneca(get('rula.muneca.izq.angulo'),get('rula.muneca.izq.desviacion')),
   wt:get('rula.giroMuneca.izq')==='EXTREMA'?2:1
 };
 const der={
   ua:scoreBrazo(get('rula.ua.der.angulo'),get('rula.ua.der.sentido'),{
     hombroElevado:get('rula.ua.der.hombroElevado'),
     abduccion:get('rula.ua.der.abduccion'),
     apoyo:get('rula.ua.der.apoyo')
   }),
   la:scoreAntebrazo(get('rula.antebrazo.der.angulo'),get('rula.antebrazo.der.posicion')),
   w:scoreMuneca(get('rula.muneca.der.angulo'),get('rula.muneca.der.desviacion')),
   wt:get('rula.giroMuneca.der')==='EXTREMA'?2:1
 };
 const actividad=scoreActividad({estatica:get('rula.actividad.estatica'),repetitiva:get('rula.actividad.repetitiva')});
 const fuerza=scoreFuerza(get('rula.fuerza'));
 if(fuerza===null) throw new Error('La condición de fuerza/carga no es válida.');

 const unico={
   neck:scoreCuello(get('rula.cuello.angulo'),get('rula.cuello.sentido'),get('rula.cuello.rotacion'),get('rula.cuello.lateral')),
   trunk:scoreTronco(get('rula.tronco.angulo'),get('rula.tronco.sentido'),get('rula.tronco.rotacion'),get('rula.tronco.lateral')),
   legs:scorePiernas(get('rula.piernas')),
   musc:actividad,
   force:fuerza
 };
 const advertencias=[];
 if(get('rula.cuello.sentido')==='EXTENSION'&&get('rula.cuello.angulo')===0)advertencias.push('La extensión de cuello con ángulo 0° requiere revisión; no se interpretó como flexión.');
 if(get('rula.tronco.sentido')==='EXTENSION'&&get('rula.tronco.angulo')===0)advertencias.push('La extensión de tronco con ángulo 0° requiere revisión; no se interpretó como flexión.');
 if(get('rula.tronco.sentido')==='EXTENSION')advertencias.push('RULA 1993 no define extensión de tronco; el motor puntúa 1.');
 izq.musc=actividad; izq.force=fuerza;
 der.musc=actividad; der.force=fuerza;
 return {entradaObservacional:JSON.parse(JSON.stringify(mapa)),entradaRULA:{izq,der,unico},advertencias};
}
