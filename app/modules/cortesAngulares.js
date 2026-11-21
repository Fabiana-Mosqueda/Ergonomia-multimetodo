export const MARGEN_CORTE_GRADOS = 5;

const CUTS = Object.freeze({
  RULA: [
    {segmento:'brazo',pattern:/\.ua\.|brazoSuperior/i,grados:[20,45,90],ambiguos:[20,45,90]},
    {segmento:'antebrazo',pattern:/\.antebrazo\./,grados:[60,100],ambiguos:[]},
    {segmento:'muñeca',pattern:/\.muneca\./,grados:[15],ambiguos:[15]},
    {segmento:'cuello',pattern:/\.cuello\./,grados:[10,20],ambiguos:[10,20]},
    {segmento:'tronco',pattern:/\.tronco\./,grados:[20,60],ambiguos:[20,60]},
  ],
  REBA: [
    {segmento:'brazo',pattern:/\.ua\.|brazoSuperior/i,grados:[20,45],ambiguos:[20,45]},
    {segmento:'tronco',pattern:/\.tronco\./,grados:[20],ambiguos:[20]},
  ],
});

/** Devuelve avisos solo para estimaciones geométricas 2D cercanas a cortes. */
export function advertenciasCercaniaCorte(angulos, metodo, margen = MARGEN_CORTE_GRADOS) {
  const list=Array.isArray(angulos)?angulos:Object.entries(angulos||{}).map(([key,value])=>({key,...(typeof value==='object'?value:{valor:value})}));
  const definitions=CUTS[String(metodo||'').toUpperCase()];
  if(!definitions||!Number.isFinite(Number(margen))||Number(margen)<0)return [];
  const warnings=[];
  for(const item of list){
    const estimator=String(item?.metodoEstimacion||item?.medicion?.metodoEstimacion||'').toUpperCase();
    const isEstimate=String(item?.metodo||'').toUpperCase().includes('POSE')||estimator.includes('POSE')||Boolean(item?.versionMetodo||item?.medicion?.versionMetodo)||item?.origen==='ESTIMACION_2D_USADA_EN_EVALUACION';
    if(!item||!isEstimate)continue;
    const value=Number(item.valor);
    if(!Number.isFinite(value))continue;
    const key=String(item.key||item.variable||'');
    for(const cut of definitions){
      if(!cut.pattern.test(key))continue;
      for(const boundary of cut.grados){
        const distance=Math.abs(value-boundary);
        const extensionArm20=String(metodo).toUpperCase()==='RULA'&&cut.segmento==='brazo'&&boundary===20&&item.sentido==='EXTENSION';
        const ambiguous=cut.ambiguos.includes(boundary)&&!extensionArm20;
        if(distance<=Number(margen))warnings.push(`Estimación 2D de ${cut.segmento} (${value.toFixed(1)}°) a ${distance.toFixed(1)}° del corte ${metodo} de ${boundary}°${ambiguous?' (límite ambiguo)':''}. Revisá la postura antes de interpretar el resultado.`);
      }
    }
  }
  return [...new Set(warnings)];
}
