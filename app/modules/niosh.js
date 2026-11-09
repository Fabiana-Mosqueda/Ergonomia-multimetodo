/* NIOSH — módulo de levantamiento manual. Parámetros y FM tomados de las planillas aportadas. */
export const NIOSH_META = Object.freeze({
  id:"NIOSH_LEVANTAMIENTO", nombre:"Ecuación NIOSH revisada — levantamiento", version:"1993",
  fuente:"Planillas NIOSH aportadas para este proyecto"
});

const FM_TABLE=[
[0.2,1,0.95,0.85,1,0.95,0.85],[0.5,0.97,0.92,0.81,0.97,0.92,0.81],
[1,0.94,0.88,0.75,0.94,0.88,0.75],[2,0.91,0.84,0.65,0.91,0.84,0.65],
[3,0.88,0.79,0.55,0.88,0.79,0.55],[4,0.84,0.72,0.45,0.84,0.72,0.45],
[5,0.80,0.60,0.35,0.80,0.60,0.35],[6,0.75,0.50,0.27,0.75,0.50,0.27],
[7,0.70,0.42,0.22,0.70,0.42,0.22],[8,0.60,0.35,0.18,0.60,0.35,0.18],
[9,0.52,0.30,0,0.52,0.30,0.15],[10,0.45,0.26,0,0.45,0.26,0.13],
[11,0.41,0,0,0.41,0.23,0],[12,0.37,0,0,0.37,0.21,0],
[13,0,0,0,0.34,0,0],[14,0,0,0,0.31,0,0],
[15,0,0,0,0.28,0,0]
];

function ultimaFrecuenciaFMPositiva(col){
  for(let i=FM_TABLE.length-1;i>=0;i--){
    if(FM_TABLE[i][col]>0) return FM_TABLE[i][0];
  }
  return 0;
}
function interpolarFM(f,col){
  if(f>ultimaFrecuenciaFMPositiva(col)) return 0;
  if(f<=FM_TABLE[0][0]) return FM_TABLE[0][col];
  for(let i=1;i<FM_TABLE.length;i++){
    const inferior=FM_TABLE[i-1], superior=FM_TABLE[i];
    if(f===superior[0]) return superior[col];
    if(f<superior[0]){
      const proporcion=(f-inferior[0])/(superior[0]-inferior[0]);
      return inferior[col]+proporcion*(superior[col]-inferior[col]);
    }
  }
  return 0;
}
function num(v,n){
  if(v===null||v===undefined||(typeof v==="string"&&!v.trim())) throw new Error(n+" es requerido.");
  const x=Number(v);
  if(!Number.isFinite(x))throw new Error(n+" debe ser numérico y finito.");
  return x;
}

export function calcularNIOSH(v){
  if(!v||typeof v!=="object") throw new Error("Ingresá una tarea de levantamiento válida.");
  const H=num(v.H,"H"), V=num(v.V,"V"), D=num(v.D,"D"), A=num(v.A,"A"), F=num(v.F,"F"), L=num(v.load,"Peso");
  if(L<=0) throw new Error("El peso de la carga debe ser mayor que cero.");
  const duraciones=["Corta (≤1h)","Moderada (1-2h)","Larga 2-8h"];
  const acoplamientos=["Bueno","Regular","Malo"];
  if(!duraciones.includes(v.duration)) throw new Error("La duración debe ser una categoría válida.");
  if(!acoplamientos.includes(v.coupling)) throw new Error("El acoplamiento debe ser una categoría válida.");
  for(const [key,label] of [["unaMano","unaMano"],["sentadoArrodillado","sentadoArrodillado"],["cargaInestable","cargaInestable"]]){
    if(v[key]!==undefined&&typeof v[key]!=="boolean") throw new Error(label+" debe ser verdadero o falso.");
  }
  const LC=23;
  const fuera=[];
  const H_usado=Math.max(H,25);
  const D_usado=Math.max(D,25);
  const F_usado=Math.max(F,0.2);
  const advertencias=[];
  if(H<25) advertencias.push("H menor de 25 cm: se usó 25 cm según RNLE.");
  if(D<25) advertencias.push("D menor de 25 cm: se usó 25 cm según RNLE.");
  if(F<0.2) advertencias.push("F menor de 0,2 lev/min: se usó 0,2 según RNLE.");
  if(F<0.1) advertencias.push("Frecuencia menor de 0,1 lev/min: verificá la categoría de duración y recuperación; no se cambió automáticamente.");
  if(H<0) fuera.push("H no puede ser negativo");
  if(D<0) fuera.push("D no puede ser negativo");
  if(F<0) fuera.push("F no puede ser negativa");
  if(H>63) fuera.push("H mayor de 63 cm");
  if(V<0||V>175) fuera.push("V fuera de 0–175 cm");
  if(D>175) fuera.push("D mayor de 175 cm");
  if(A<0||A>135) fuera.push("A fuera de 0–135°");
  if(F>15) fuera.push("F mayor de 15 lev/min");
  if(v.unaMano) fuera.push("tarea con una sola mano");
  if(v.sentadoArrodillado) fuera.push("tarea sentado/arrodillado");
  if(v.cargaInestable) fuera.push("carga inestable");

  const HM=H_usado<=25?1:25/H_usado;
  const VM=1-0.003*Math.abs(V-75);
  const DM=D_usado<25?1:0.82+4.5/D_usado;
  const AM=1-0.0032*A;
  // Criterio métrico del proyecto: se mantiene 75 cm por coherencia con la referencia de VM y con CM (Tabla 7: 30 in/75 cm). La Tabla 5 de FM expresa V en pulgadas; usar 75 cm como corte métrico es una convención del proyecto, no la conversión exacta de 30 in (76,2 cm). Fuente: Manual NIOSH revisado 2021, §1.3.5.4, Tablas 5 y 7.
  const lowV=V<75;
  const col=lowV ? ({ "Corta (≤1h)":1,"Moderada (1-2h)":2,"Larga 2-8h":3}[v.duration]) : ({ "Corta (≤1h)":4,"Moderada (1-2h)":5,"Larga 2-8h":6}[v.duration]);
  const FM=interpolarFM(F_usado,col);
  const duration=v.duration;
  const coupling=v.coupling;
  const CM=V<75?(coupling==="Bueno"?1:coupling==="Regular"?0.95:0.9):(coupling==="Malo"?0.9:1);
  const RWL=fuera.length?0:LC*HM*VM*DM*AM*FM*CM;
  const LI=RWL>0?L/RWL:null;

  return {
    metodo:NIOSH_META,tipoResultado:"RWL_LI",valorPrincipal:LI,
    aplicable:fuera.length===0,
    motivoAplicabilidad:fuera.length?fuera.join("; "):"Las variables ingresadas están dentro de los rangos de la planilla.",
    advertencias,
    detalle:{LC,H:H_usado,H_entrada:H,V,D:D_usado,D_entrada:D,A,F:F_usado,F_entrada:F,L,duration,coupling,HM,VM,DM,AM,FM,CM,RWL,LI}
  };
}
export function crearSnapshot(entrada,resultado,metadata={}){
  return JSON.parse(JSON.stringify({metodo:NIOSH_META,fecha:new Date().toISOString(),entrada,resultado,metadata}));
}
