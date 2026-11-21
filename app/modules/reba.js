/* REBA — módulo independiente.
 * Entrada: variables observables/medibles confirmadas.
 * El profesional NO introduce puntuaciones REBA; el motor las deriva internamente.
 * Fuente de referencia del método: Hignett & McAtamney (2000), Applied Ergonomics 31(2), 201–205.
 * Las tablas A/B/C implementadas se conservan del material REBA 6 aportado y quedan
 * sujetas a auditoría contra la fuente primaria antes de uso formal.
 */
export const REBA_META = Object.freeze({
  id:"REBA", nombre:"REBA — Rapid Entire Body Assessment", version:"6",
  fuente:"Hignett, S. & McAtamney, L. (2000). Applied Ergonomics, 31(2), 201–205. Matrices contrastadas con material REBA 6 aportado.",
  fechaReferencia:"2000"
});

// Table A: Table 1, Hignett & McAtamney (2000), p. 204 (PDF p. 4).
const TABLE_A = [
  [1,2,3,4,1,2,3,4,3,3,5,6],
  [2,3,4,5,3,4,5,6,4,5,6,7],
  [2,4,5,6,4,5,6,7,5,6,7,8],
  [3,5,6,7,5,6,7,8,6,7,8,9],
  [4,6,7,8,6,7,8,9,7,8,9,9]
];
// Table B: Table 2, Hignett & McAtamney (2000), p. 204 (PDF p. 4).
const TABLE_B = [
  [1,2,2,1,2,3],
  [1,2,3,2,3,4],
  [3,4,5,4,5,5],
  [4,5,5,5,6,7],
  [6,7,8,7,8,8],
  [7,8,8,8,9,9]
];
// Tabla C: Table 3, "Table C and Activity Score", Hignett & McAtamney (2000), p. 205 (PDF p. 5).
const TABLE_C = [
  [1,1,1,2,3,3,4,5,6,7,7,7],
  [1,2,2,3,4,4,5,6,6,7,7,8],
  [2,3,3,3,4,5,6,7,7,8,8,8],
  [3,4,4,4,5,6,7,8,8,9,9,9],
  [4,4,4,5,6,7,8,8,9,9,9,9],
  [6,6,6,7,8,8,9,9,10,10,10,10],
  [7,7,7,8,9,9,9,10,10,11,11,11],
  [8,8,8,9,10,10,10,10,10,11,11,11],
  [9,9,9,10,10,10,11,11,11,12,12,12],
  [10,10,10,11,11,11,11,12,12,12,12,12],
  [11,11,11,11,11,12,12,12,12,12,12,12],
  [12,12,12,12,12,12,12,12,12,12,12,12]
];

function validarTablaC(tabla) {
  if (!Array.isArray(tabla) || tabla.length !== 12) {
    throw new Error("TABLE_C debe tener exactamente 12 filas.");
  }
  tabla.forEach((fila, indiceFila) => {
    if (!Array.isArray(fila) || fila.length !== 12) {
      throw new Error("TABLE_C fila " + (indiceFila + 1) + " debe tener exactamente 12 columnas.");
    }
    fila.forEach((valor, indiceColumna) => {
      if (!Number.isInteger(valor) || valor < 1 || valor > 12) {
        throw new Error("TABLE_C[" + (indiceFila + 1) + "][" + (indiceColumna + 1) + "] debe ser un entero entre 1 y 12.");
      }
    });
  });
}

export function consultarTablaC(scoreA, scoreB) {
  validarTablaC(TABLE_C);
  if (!Number.isInteger(scoreA) || scoreA < 1 || scoreA > 12) {
    throw new Error("scoreA debe ser un entero entre 1 y 12.");
  }
  if (!Number.isInteger(scoreB) || scoreB < 1 || scoreB > 12) {
    throw new Error("scoreB debe ser un entero entre 1 y 12.");
  }
  const valor = TABLE_C[scoreA - 1][scoreB - 1];
  if (!Number.isInteger(valor) || valor < 1 || valor > 12) {
    throw new Error("La consulta de TABLE_C no produjo un puntaje válido.");
  }
  return valor;
}

const LEVELS = {
  1:{nivel:"Negligible",accion:"No es necesaria actuación"},
  2:{nivel:"Bajo",accion:"Puede ser necesaria actuación"},
  3:{nivel:"Bajo",accion:"Puede ser necesaria actuación"},
  4:{nivel:"Medio",accion:"Es necesaria actuación"},
  5:{nivel:"Medio",accion:"Es necesaria actuación"},
  6:{nivel:"Medio",accion:"Es necesaria actuación"},
  7:{nivel:"Medio",accion:"Es necesaria actuación"},
  8:{nivel:"Alto",accion:"Es necesaria actuación pronto"},
  9:{nivel:"Alto",accion:"Es necesaria actuación pronto"},
  10:{nivel:"Alto",accion:"Es necesaria actuación pronto"},
  11:{nivel:"Muy alto",accion:"Es necesaria actuación inmediata"},
  12:{nivel:"Muy alto",accion:"Es necesaria actuación inmediata"},
  13:{nivel:"Muy alto",accion:"Es necesaria actuación inmediata"},
  14:{nivel:"Muy alto",accion:"Es necesaria actuación inmediata"},
  15:{nivel:"Muy alto",accion:"Es necesaria actuación inmediata"}
};

const bool=v=>v===true || v==="true" || v===1 || v==="1";
export function nivelAccionREBA(score){
  if(!Number.isInteger(score)||score<1||score>15)throw new Error('El puntaje REBA debe ser un entero entre 1 y 15.');
  return score===1?0:score<=3?1:score<=7?2:score<=10?3:4;
}
const num=(v,name)=>{
  if(v===null || v===undefined || typeof v==="boolean" || (typeof v==="string" && v.trim()==="")) {
    throw new Error(name+" debe estar determinado.");
  }
  const n=Number(v);
  if(!Number.isFinite(n))throw new Error(name+" debe estar determinado.");
  return n;
};
const inRange=(n,a,b,name)=>{if(n<a||n>b)throw new Error(name+" fuera de rango.");return n;};
const angle=(v,name)=>inRange(num(v,name),0,180,name);

function scoreNeck(angleValue,sentido,rotacion,lateral){
  const a=angle(angleValue,"Ángulo del cuello");
  if(sentido!=="FLEXION" && sentido!=="EXTENSION")throw new Error("Sentido del cuello no determinado.");
  let s=sentido==="EXTENSION" ? 2 : (a<=20 ? 1 : 2);
  if(bool(rotacion)||bool(lateral))s+=1;
  return Math.min(3,s);
}

// At the overlapping 20-degree flexion boundary, use the higher score conservatively.
function scoreTrunk(angleValue,sentido,rotacion,lateral){
  const a=angle(angleValue,"Ángulo del tronco");
  if(sentido!=="FLEXION" && sentido!=="EXTENSION")throw new Error("Sentido del tronco no determinado.");
  let s;
  if(sentido==="EXTENSION") s=a>20?3:2;
  else if(a===0) s=1;
  else if(a<20) s=2;
  else if(a<=60) s=3;
  else s=4;
  if(bool(rotacion)||bool(lateral))s+=1;
  return Math.min(5,s);
}

function scoreLegs(apoyo,flexion){
  if(!["BILATERAL_SIMETRICO","SENTADO","CAMINANDO","UNILATERAL_O_INESTABLE"].includes(apoyo)) {
    throw new Error("Tipo de apoyo de piernas no determinado.");
  }
  if(!["NINGUNA","30_60","MAYOR_60"].includes(flexion)) {
    throw new Error("Flexión de piernas no determinada.");
  }
  let s=(apoyo==="BILATERAL_SIMETRICO" || apoyo==="SENTADO" || apoyo==="CAMINANDO")?1:2;
  if(flexion==="30_60")s+=1;
  if(flexion==="MAYOR_60" && apoyo!=="SENTADO")s+=2;
  return Math.min(4,s);
}

// At the overlapping 20- and 45-degree flexion boundaries, use the higher score conservatively.
function scoreUpperArm(angleValue,sentido,hombroElevado,abduccion,apoyo){
  const a=angle(angleValue,"Ángulo del brazo superior");
  if(sentido!=="FLEXION" && sentido!=="EXTENSION")throw new Error("Sentido del brazo superior no determinado.");
  let s;
  if(sentido==="EXTENSION")s=a<=20?1:2;
  else if(a<20)s=1;
  else if(a<45)s=2;
  else if(a<=90)s=3;
  else s=4;
  if(bool(hombroElevado))s+=1;
  if(bool(abduccion))s+=1;
  if(bool(apoyo))s-=1;
  return Math.min(6,Math.max(1,s));
}

function scoreLowerArm(angleValue){
  const a=angle(angleValue,"Ángulo del antebrazo");
  return (a>=60 && a<=100)?1:2;
}

function scoreWrist(angleValue,desviacion){
  const a=angle(angleValue,"Ángulo de la muñeca");
  if(!["NINGUNA","RADIAL","CUBITAL","TORSION"].includes(desviacion)) {
    throw new Error("Desviación de muñeca no determinada.");
  }
  const s=a<=15?1:2;
  return Math.min(3,s+(desviacion==="NINGUNA"?0:1));
}

function scoreLoad(load,shock){
  const kg=num(load,"Peso de la carga/fuerza");
  if(kg<0)throw new Error("El peso de la carga no puede ser negativo.");
  let s=kg<5?0:(kg<=10?1:2);
  if(bool(shock))s+=1;
  return Math.min(3,s);
}
function scoreCoupling(coupling){
  return ({BUENO:0,REGULAR:1,POBRE:2,INACEPTABLE:3})[coupling] ?? (()=>{throw new Error("Acoplamiento no determinado.");})();
}
function scoreActivity(v){
  return Math.min(3,
    (bool(v.estatica)?1:0)+
    (bool(v.repetitiva)?1:0)+
    (bool(v.cambiosRapidos)?1:0)
  );
}

export function calcularREBA(v){
  const neck=scoreNeck(v.neckAngulo,v.neckSentido,v.neckRotacion,v.neckLateral);
  const trunk=scoreTrunk(v.trunkAngulo,v.trunkSentido,v.trunkRotacion,v.trunkLateral);
  const legs=scoreLegs(v.legsApoyo,v.legsFlexion);
  const upper=scoreUpperArm(v.upperArmAngulo,v.upperArmSentido,v.upperArmHombroElevado,v.upperArmAbduccion,v.upperArmApoyo);
  const lower=scoreLowerArm(v.lowerArmAngulo);
  const wrist=scoreWrist(v.wristAngulo,v.wristDesviacion);
  const force=scoreLoad(v.cargaKg,v.cargaBrusca);
  const coupling=scoreCoupling(v.acoplamiento);
  const activity=scoreActivity(v.actividad||{});

  const scoreApost=TABLE_A[trunk-1][(neck-1)*4+(legs-1)];
  const scoreA=Math.min(12,scoreApost+force);
  const scoreBpost=TABLE_B[upper-1][(lower-1)*3+(wrist-1)];
  const scoreB=Math.min(12,scoreBpost+coupling);
  const scoreC=consultarTablaC(scoreA,scoreB);
  const final=Math.min(15,scoreC+activity);
  if (!Number.isInteger(final) || final < 1 || final > 15 || !LEVELS[final]) {
    throw new Error("El cálculo REBA produjo una puntuación final inválida.");
  }
  const info=LEVELS[final];
  const advertencias=[];
  if(v.neckSentido==='EXTENSION'&&Number(v.neckAngulo)===0)advertencias.push('La extensión de cuello con ángulo 0° requiere revisión; el motor conserva el cálculo sin excepción.');
  if(v.trunkSentido==='EXTENSION'&&Number(v.trunkAngulo)===0)advertencias.push('La extensión de tronco con ángulo 0° requiere revisión; el motor conserva el cálculo sin excepción.');
  const nivelAccion=nivelAccionREBA(final);

  return {
    metodo:REBA_META,tipoResultado:"escala_riesgo",valorPrincipal:final,
    nivelRiesgo:info.nivel,nivelAccion,accion:info.accion,advertencias,
    detalle:{
      neck,trunk,legs,upperArm:upper,lowerArm:lower,wrist,
      scoreApost,force,scoreA,scoreBpost,coupling,scoreB,scoreC,activity,final
    }
  };
}

export function crearSnapshot(entrada,resultado,metadata={}){
  return JSON.parse(JSON.stringify({metodo:REBA_META,fecha:new Date().toISOString(),entrada,resultado,metadata}));
}

