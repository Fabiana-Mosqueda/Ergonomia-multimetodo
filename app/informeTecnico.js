import {compararSnapshotsEvaluacion,idEvaluacion} from './modules/evaluaciones.js';
import {advertenciasCercaniaCorte} from './modules/cortesAngulares.js';
import {categoriaRiesgoNIOSH,formatearNIOSH,multiplicadoresNIOSH,diagnosticoCuelloBotellaNIOSH,etiquetaRiesgoEvaluacion,etiquetaPuntajeEvaluacion,compararEtiquetaRiesgo,vinculoSeguimientoParaEvaluacion} from './directMethodEvaluation.js';

function esc(value) {
  return String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
}

function list(items, renderItem, empty='Sin registros.') {
  return Array.isArray(items)&&items.length
    ? '<ul>'+items.map(renderItem).join('')+'</ul>'
    : '<p>'+esc(empty)+'</p>';
}

function fmt(value) {
  if(value===null||value===undefined||value==='')return 'No informado';
  if(typeof value==='object')return esc(JSON.stringify(value));
  return esc(value);
}

function evidenciaPareceFotografia(evidence,blob){
  const mime=String(blob?.type||evidence?.mime||'').toLowerCase();
  const tipo=String(evidence?.tipo||'').toLowerCase();
  const nombre=String(evidence?.archivoNombre||'');
  return mime.startsWith('image/')||/foto|fotograf[ií]a/.test(tipo)||/\.(avif|bmp|gif|jpe?g|png|webp)$/i.test(nombre);
}

async function blobComoDataURI(blob,mime){
  const bytes=new Uint8Array(await blob.arrayBuffer());
  let binary='';
  const chunkSize=0x8000;
  for(let offset=0;offset<bytes.length;offset+=chunkSize){
    binary+=String.fromCharCode(...bytes.subarray(offset,Math.min(offset+chunkSize,bytes.length)));
  }
  if(typeof globalThis.btoa!=='function')throw new Error('Este entorno no ofrece codificación Base64 para el informe.');
  return 'data:'+mime+';base64,'+globalThis.btoa(binary);
}

/** Prepara solamente originales asociados a evidencias; no muta el caso y tolera fallos por archivo. */
export async function prepararImagenesInforme(evidencias=[]){
  const images=new Map(),canonicalByDataURI=new Map();
  if(!Array.isArray(evidencias))return images;
  const idCounts=new Map();
  for(const evidence of evidencias)if(evidence?.id)idCounts.set(evidence.id,(idCounts.get(evidence.id)||0)+1);
  let imageIndex=0;
  for(const evidence of evidencias){
    const original=evidence?.archivoOriginal;
    if(!evidenciaPareceFotografia(evidence,original))continue;
    if(!evidence||typeof evidence!=='object')continue;
    if(!evidence.id||idCounts.get(evidence.id)!==1){images.set(evidence,{kind:'unavailable',reason:evidence.id?'El identificador de evidencia está duplicado; no se puede asociar la fotografía sin ambigüedad.':'La evidencia no tiene un identificador válido para asociar la fotografía.'});continue;}
    const embeddedDataURI=typeof evidence.dataUrl==='string'?evidence.dataUrl:'';
    const dataMatch=embeddedDataURI.match(/^data:(image\/[a-z0-9.+-]+);base64,([a-z0-9+/=]+)$/i);
    if(dataMatch){
      const duplicate=canonicalByDataURI.get(embeddedDataURI);
      if(duplicate){images.set(evidence,{kind:'duplicate',targetId:duplicate.id,targetDescription:duplicate.description,targetAnchorId:duplicate.anchorId});continue;}
      const image={kind:'embedded',dataURI:embeddedDataURI,mime:dataMatch[1].toLowerCase(),size:Math.floor(dataMatch[2].length*3/4),fileName:evidence.archivoNombre||evidence.nombre||'archivo original',anchorId:'fotografia-evidencia-'+(++imageIndex)};
      canonicalByDataURI.set(embeddedDataURI,{id:evidence.id,description:evidence.descripcion||evidence.id,anchorId:image.anchorId});
      images.set(evidence,image);
      continue;
    }
    if(typeof Blob==='undefined'||!(original instanceof Blob)){
      images.set(evidence,{kind:'unavailable',reason:'No está disponible el archivo binario original de esta evidencia.'});
      continue;
    }
    const mime=String(original.type||evidence.mime||'').split(';')[0].trim().toLowerCase();
    if(!mime.startsWith('image/')){
      images.set(evidence,{kind:'unavailable',reason:'El tipo MIME del archivo original no permite identificarlo como imagen.'});
      continue;
    }
    if(original.size===0){
      images.set(evidence,{kind:'unavailable',reason:'El archivo original está vacío.'});
      continue;
    }
    try{
      const dataURI=await blobComoDataURI(original,mime);
      const duplicate=canonicalByDataURI.get(dataURI);
      if(duplicate){
        images.set(evidence,{kind:'duplicate',targetId:duplicate.id,targetDescription:duplicate.description,targetAnchorId:duplicate.anchorId});
        continue;
      }
      const image={kind:'embedded',dataURI,mime,size:original.size,fileName:evidence.archivoNombre||'archivo original',anchorId:'fotografia-evidencia-'+(++imageIndex)};
      canonicalByDataURI.set(dataURI,{id:evidence.id,description:evidence.descripcion||evidence.id,anchorId:image.anchorId});
      images.set(evidence,image);
    }catch(error){
      images.set(evidence,{kind:'unavailable',reason:'No se pudo leer el archivo original: '+(error?.message||String(error))});
    }
  }
  return images;
}

/** Genera un informe local a partir del estado existente; no calcula ni muta datos. */
function generarInformeTecnicoHTMLBase(state={}, {imagenesPorEvidencia=new Map()}={}) {
  const evidencias=Array.isArray(state.evidencias)?state.evidencias:[];
  const evidenciaNombre=id=>evidencias.find(item=>item.id===id)?.descripcion||id||'Sin evidencia asociada';
  const posturas=Array.isArray(state.posturasConfirmadas)?state.posturasConfirmadas:[];
  const posturaPorId=id=>posturas.find(item=>item.id===id);
  const datos=Array.isArray(state.datos)?state.datos:[];
  const resultados=Array.isArray(state.resultados)?state.resultados:[];
  const accionesOcultas=new Set(Array.isArray(state.accionesOcultas)?state.accionesOcultas:[]),comparacionesOcultas=new Set(Array.isArray(state.comparacionesOcultas)?state.comparacionesOcultas:[]);
  const acciones=(Array.isArray(state.accionesCorrectivas)?state.accionesCorrectivas:[]).filter(action=>!accionesOcultas.has(action.id));
  const evaluacionesPorId=new Map(resultados.map((item,index)=>[idEvaluacion(item,index,state.id),item]));
  const fecha=new Date().toLocaleString('es-AR');
  const imagenHTML=(item)=>{
    const image=imagenesPorEvidencia?.get?.(item);
    const embedded=typeof item?.dataUrl==='string'&&/^data:image\/[a-z0-9.+-]+;base64,[a-z0-9+/=]+$/i.test(item.dataUrl)?item.dataUrl:'';
    if(embedded&&!image)return '<figure class="evidence-photo"><img src="'+esc(embedded)+'" alt="Fotografía de '+esc(item.descripcion||'evidencia')+'"><figcaption>'+esc(item.archivoNombre||item.nombre||'archivo original')+' · fotografía original asociada a esta evidencia.</figcaption></figure>';
    if(image?.kind==='embedded')return '<figure class="evidence-photo" id="'+esc(image.anchorId)+'"><img src="'+esc(image.dataURI)+'" alt="Fotografía de '+esc(item.descripcion||'evidencia')+'" loading="lazy"><figcaption>'+esc(image.fileName)+' · '+esc(image.mime)+' · '+fmt(image.size)+' bytes; archivo original asociado a esta evidencia.</figcaption></figure>';
    if(image?.kind==='duplicate')return '<p class="muted">Fotografía idéntica ya incorporada en la evidencia «'+esc(image.targetDescription)+'»; <a href="#'+esc(image.targetAnchorId)+'">ver imagen incluida</a>.</p>';
    if(image?.kind==='unavailable')return '<p class="photo-warning"><b>Fotografía no incorporada:</b> '+esc(image.reason)+'</p>';
    return '';
  };
  const evidenciaHTML=list(evidencias,item=>'<li><b>'+esc(item.descripcion||'Evidencia')+'</b> — '+esc(item.tipo||'tipo no informado')+'; archivo: '+esc(item.archivoNombre||'no asociado')+'; tamaño registrado: '+fmt(item.archivoSize)+' bytes.'+imagenHTML(item)+'</li>');
  const posturaHTML=list(posturas,item=>'<li><b>'+esc(item.descripcion||'Postura')+'</b> — evidencia: '+esc(evidenciaNombre(item.evidenciaId))+'; estado: '+esc(item.estado||'no informado')+'.'+list(Object.values(item.segmentos||{}),segment=>'<li>'+esc(segment.segmento)+(segment.lado?' · '+esc(segment.lado):'')+': '+fmt(segment.angulo)+(segment.angulo===null?'':'°')+'; sentido: '+fmt(segment.sentido)+'; referencia: '+fmt(segment.referencia)+'; estado: '+esc(segment.estado||'no informado')+'.</li>','Sin segmentos confirmados.')+'</li>');
  const estimationHTML=list(Array.isArray(state.estimacionesPosturales)?state.estimacionesPosturales:[],registro=>{
    const angles=Array.isArray(registro.angulos)?registro.angulos:[];
    const tones={ok:'#16a34a',warn:'#d97706',high:'#dc2626',neutral:'#94a3b8'};
    const definitions=[
      {label:'Tronco',match:key=>key.includes('.tronco.'),range:'0°–20°',ok:n=>n<=20,color:n=>n<=10?tones.ok:n>60?tones.high:tones.warn},
      {label:'Cuello',match:key=>key.includes('.cuello.'),range:'0°–10°',ok:n=>n<=10,color:n=>n<=10?tones.ok:n<=20?tones.warn:tones.high},
      {label:'Brazo',match:key=>key.includes('.ua.')||key.includes('brazoSuperior'),range:'0°–20°',ok:n=>n<=20,color:n=>n<=20?tones.ok:n<=45?tones.warn:tones.high},
      {label:'Antebrazo',match:key=>key.includes('.antebrazo.'),range:'60°–100°',ok:n=>n>=60&&n<=100,color:n=>n>=60&&n<=100?tones.ok:tones.warn},
      {label:'Muñeca',match:key=>key.includes('.muneca.'),range:'0°–15°',ok:n=>n<=15,color:n=>n<=15?tones.ok:tones.warn}
    ].map(def=>({...def,items:angles.filter(item=>def.match(String(item.key||'')))}));
    const colorFor=label=>{const group=definitions.find(item=>item.label===label),item=group?.items.reduce((best,next)=>Number(next.valor)>Number(best.valor)?next:best,group.items[0]),n=Number(item?.valor);return !item||item.valor===null||item.valor===''||!Number.isFinite(n)?tones.neutral:group.color(n)};
    const silhouette='<svg viewBox="0 0 120 210" role="img" aria-label="Silueta anatómica con riesgo por segmento" style="width:90px;max-height:170px"><g fill="none" stroke-linecap="round" stroke-linejoin="round"><circle cx="60" cy="17" r="12" fill="'+colorFor('Cuello')+'" stroke="'+colorFor('Cuello')+'"/><path d="M55 29 L55 37 M65 29 L65 37" stroke="'+colorFor('Cuello')+'" stroke-width="6"/><path d="M43 39 Q60 34 77 39 L82 90 Q60 98 38 90Z" fill="'+colorFor('Tronco')+'" stroke="'+colorFor('Tronco')+'" stroke-width="2"/><path d="M42 43 L31 73 M78 43 L89 73" stroke="'+colorFor('Brazo')+'" stroke-width="10"/><path d="M31 73 L24 103 M89 73 L96 103" stroke="'+colorFor('Antebrazo')+'" stroke-width="8"/><path d="M24 103 L22 112 M96 103 L98 112" stroke="'+colorFor('Muñeca')+'" stroke-width="7"/><path d="M45 94 L43 143 L39 176 M75 94 L77 143 L81 176" stroke="'+tones.neutral+'" stroke-width="12"/><path d="M39 176 L29 179 M81 176 L91 179" stroke="'+tones.neutral+'" stroke-width="7"/></g></svg>';
    const visual=angles.length?'<div class="pose-summary">'+silhouette+'<ul>'+definitions.filter(def=>def.items.length).map(def=>{const angle=def.items.reduce((best,next)=>Number(next.valor)>Number(best.valor)?next:best,def.items[0]),n=Number(angle.valor),within=angle.valor!==null&&angle.valor!==''&&Number.isFinite(n)&&def.ok(n);return '<li style="color:'+colorFor(def.label)+'"><b>'+esc(def.label)+': '+fmt(angle.valor)+(within||Number.isFinite(n)&&angle.valor!==null&&angle.valor!==''?'°':'')+'</b><br><small>Óptimo '+esc(def.range)+' · '+(within?'✔ En rango':'⚠ Fuera de rango óptimo')+'</small></li>'}).join('')+'</ul></div>':'<p>Sin ángulos geométricos disponibles.</p>';
    const detail=list(angles,angle=>'<li>'+esc(angle.segmento||angle.key||'segmento no informado')+': '+fmt(angle.valor)+' '+esc(angle.unidad||'')+'; referencia: '+fmt(angle.referenciaGeometrica)+'; visibilidad: '+fmt(angle.visibilidadMinima)+'; revisión: '+esc(angle.estadoRevision||'pendiente/no informada')+'.</li>');
    return '<li><b>'+esc(evidenciaNombre(registro.evidenciaId))+'</b> — '+esc(registro.metodo||registro.modelo||'método no informado')+'; estado de detección: '+esc(registro.status||registro.estado||'no informado')+'. '+visual+'<details><summary>Ver detalle técnico geométrico</summary>'+detail+'</details><br><small>Estimaciones geométricas, no mediciones ni datos profesionales confirmados. Colores orientativos para lectura visual; no equivalen a una puntuación de método.</small></li>';
  });
  const dataHTML=list(datos,item=>'<li><b>'+esc(item.metodo||'Método')+' · '+esc(item.nombre||item.variable||'Dato')+'</b>: '+fmt(item.valor)+' '+esc(item.unidad||'')+'; origen: '+esc(item.origen||'legacy/no informado')+'; estado: '+(item.confirmado===true?'confirmado':'no confirmado')+(item.supuesto===true?' · supuesto neutro':'')+'; confirmante: '+esc(item.confirmadoPor||'no informado')+'; confirmación: '+esc(item.fechaConfirmacion||'no registrada')+'; evidencia: '+esc((Array.isArray(item.evidencias)?item.evidencias:[]).map(evidenciaNombre).join(', ')||evidenciaNombre(posturaPorId(item.posturaId)?.evidenciaId))+'; postura: '+esc(item.posturaId||'no vinculada')+'.</li>');
  const resultHTML=list(resultados,(item,index)=>{
    const r=item.resultado||{};
    const postureId=item.metadata?.posturaId;
    const evidenceIds=[...new Set([...(Array.isArray(item.metadata?.evidenciaIds)?item.metadata.evidenciaIds:[]),...(item.metadata?.evidenciaId?[item.metadata.evidenciaId]:[])])];
    const actionId=vinculoSeguimientoParaEvaluacion(state,idEvaluacion(item,index,state.id),item)?.accionCorrectivaId;
    const action=acciones.find(entry=>entry.id===actionId);
    const baseId=vinculoSeguimientoParaEvaluacion(state,idEvaluacion(item,index,state.id),item)?.evaluacionBaseId||item.metadata?.evaluacionBaseId||item.metadata?.reevaluacionDeId;
    const directContext=item.metadata?.condicionesDirectas;
    const directAngles=Array.isArray(item.metadata?.angulos2D)?item.metadata.angulos2D:[];
    const reportAngles=directAngles.length?directAngles:item.metadata?.datosObservacionales||item.metadata?.datosConfirmados||[];
    const cutAngles=(Array.isArray(reportAngles)?reportAngles:Object.entries(reportAngles||{}).map(([key,value])=>({key,...value}))).map(angle=>String(angle.key||angle.variable||'').includes('.ua.')?{...angle,sentido:item.metadata?.condicionesDirectas?.armSense||angle.sentido}:angle);
    const cutWarnings=advertenciasCercaniaCorte(cutAngles,item.metodo?.id||item.metodo);
    const storedWarnings=Array.isArray(item.metadata?.advertenciasMetodo)?item.metadata.advertenciasMetodo:Array.isArray(r.advertencias)?r.advertencias:[];
    const warningSentidoDefault=(item.metadata?.sentidosPorDefecto?.cuello===true||item.metadata?.sentidosPorDefecto?.tronco===true)?['La foto no permite saber el sentido; confirmalo mirando la imagen.']:[];
    const warnings=[...new Set([...storedWarnings,...cutWarnings,...warningSentidoDefault])];
    const nioshFactors=detail=>{const values=multiplicadoresNIOSH(detail),critical=diagnosticoCuelloBotellaNIOSH(detail);return '<style>.niosh-multipliers{display:flex;flex-wrap:wrap;gap:6px}.niosh-multipliers span{border:1px solid #cbd5e1;border-radius:999px;padding:2px 8px}.niosh-multipliers .critical{background:#fef3c7;border-color:#d97706;color:#92400e;font-weight:700}</style><p class="niosh-multipliers">'+values.map(value=>'<span'+(critical?.codigo===value.codigo?' class="critical"':'')+'><b>'+value.codigo+'</b> '+esc(formatearNIOSH(value.valor))+'</span>').join(' · ')+'</p>'+(critical?'<p><b>Cuello de botella:</b> '+esc(critical.codigo)+' = '+esc(formatearNIOSH(critical.valor))+' ('+esc(critical.contexto)+'). Sugerencia: '+esc(critical.sugerencia)+'</p>':'');};
    const nioshResult=(item.metodo?.id||item.metodo)==='NIOSH_LEVANTAMIENTO'
      ? r.detalle?.CLI!==undefined
        ? '<p><b>NIOSH compuesto — CLI:</b> '+esc(formatearNIOSH(r.detalle.CLI))+' · '+esc(categoriaRiesgoNIOSH(r.detalle.CLI))+' · subtarea crítica líder: '+esc(r.detalle.tareaCritica||'no informada')+'.</p>'+list(r.detalle.tareas,task=>'<li>Subtarea '+esc(task.indiceOriginal)+' '+esc(task.entrada?.nombre||'')+': FIRWL '+esc(formatearNIOSH(task.FIRWL))+' kg · FILI '+esc(formatearNIOSH(task.FILI))+' · STRWL '+esc(formatearNIOSH(task.STRWL))+' kg · STLI '+esc(formatearNIOSH(task.STLI))+(task.indiceOriginal===r.detalle.tareaCritica?' · crítica líder':'')+nioshFactors(task.resultado?.detalle||{})+'</li>','Sin subtareas registradas.')
        : '<p><b>Ecuación NIOSH revisada:</b> Límite de Peso Recomendado (LPR/RWL): '+esc(formatearNIOSH(r.detalle?.RWL))+' kg · Índice de Levantamiento (LI): '+esc(formatearNIOSH(r.detalle?.LI))+' · '+esc(categoriaRiesgoNIOSH(r.detalle?.LI))+' · aplicabilidad: '+(r.aplicable===true?'dentro de los rangos ingresados':esc(r.motivoAplicabilidad||'no determinada'))+'.</p>'+nioshFactors(r.detalle||{})
      : '';
    const directLabels={side:'Lado evaluado',armSense:'Sentido del brazo',neckSense:'Sentido del cuello',trunkSense:'Sentido del tronco',legs:'Apoyo de piernas',activity:'Actividad muscular',force:'Carga/fuerza',coupling:'Acoplamiento',loadKg:'Peso exacto REBA (kg)'};
    const directValues={AMBOS:'Ambos lados',izq:'Izquierdo',der:'Derecho',FLEXION:'Flexión',EXTENSION:'Extensión',BILATERAL_SIMETRICO:'Bilateral simétrico',UNILATERAL_O_INESTABLE:'Unilateral o inestable',SENTADO:'Sentado',REPETITIVA:'Repetitiva >4 veces/min',ESTATICA:'Estática >1 min',OCASIONAL:'Ocasional',LT2:'<2 kg','2_10':'2 a 10 kg',GT10:'>10 kg',BUENO:'Bueno',REGULAR:'Regular',POBRE:'Pobre'};
    const directTrace=directContext||directAngles.length
      ? '<details><summary>Condiciones profesionales y ángulos 2D asociados</summary>'+
        (directContext?'<p>'+Object.entries(directContext).filter(([key,value])=>key!=='loadKg'||String(value).trim()!=='').map(([key,value])=>esc(directLabels[key]||key)+': '+esc(directValues[value]||value)).join('; ')+'.</p>':'')+
        (item.metadata?.ladoDuplicadoPorEvaluacionIndividual?'<p>RULA evaluó un solo lado; su ángulo se replicó únicamente para completar la entrada bilateral del motor.</p>':'')+
        (item.metadata?.ladoPuntuado?'<p>REBA evaluó ambos lados y registró el mayor resultado del lado '+esc(item.metadata.ladoPuntuado)+'.</p>':'')+
        list(item.metadata?.supuestosMetodo,assumption=>'<li>'+esc(assumption)+'</li>','Sin supuestos adicionales registrados.')+
        list(directAngles,angle=>'<li>'+esc(angle.label||angle.key||'Ángulo')+': '+fmt(angle.valor)+' '+esc(angle.unidad||'')+'; método: '+esc(angle.metodo||'no informado')+'; versión: '+esc(angle.versionMetodo||'no informada')+'; visibilidad mínima: '+fmt(angle.visibilidadMinima)+'; estado de revisión: '+esc(angle.estadoRevision||'usada en cálculo')+'.</li>','Sin estimaciones asociadas.')+'</details>'
      : '';
    const warningHTML=warnings.length?'<p class="photo-warning"><b>Advertencias metodológicas:</b> '+warnings.map(esc).join(' ')+'</p>':'';
    return '<li><b>'+esc(item.metodo?.nombre||item.metodo?.id||'Evaluación')+'</b> — resultado guardado: '+fmt(r.valorPrincipal)+'; nivel: '+fmt(r.nivelRiesgo||r.nivelAccion)+'; acción: '+fmt(r.accion)+'; postura: '+esc(postureId||((item.metadata?.posturaIds||[]).join(', ')||'no especificada'))+'; evidencia: '+esc(evidenceIds.length?evidenceIds.map(evidenciaNombre).join(', '):evidenciaNombre(item.metadata?.evidenciaId))+'; fecha: '+esc(item.fecha||'no informada')+'; ID: '+esc(idEvaluacion(item,index,state.id))+'; evaluación base: '+esc(baseId||'no aplica')+'; medida correctiva: '+esc(action?.descripcion||'no vinculada')+'.'+nioshResult+warningHTML+directTrace+'<details><summary>Desglose guardado</summary><pre>'+esc(JSON.stringify(r.detalle||{},null,2))+'</pre></details></li>';
  });
  const actionHTML=list(acciones,action=>'<li><b>'+esc(action.descripcion)+'</b> — estado: '+esc(action.estado)+'; registro: '+esc(action.fechaRegistro||action.creadoEn||'no informado')+'; responsable: '+esc(action.responsable||'no informado')+'; vencimiento: '+esc(action.fechaCompromiso||'no informado')+'; implementación: '+esc(action.fechaImplementacion||'no informada')+'; evaluación que la motivó: '+esc(action.evaluacionBaseId||action.evaluacionId||'no vinculada')+'; evidencias: '+esc((Array.isArray(action.evidencias)?action.evidencias:[]).map(evidenciaNombre).join(', ')||'no vinculadas')+'.'+list(action.historial,event=>'<li>'+esc(event.fecha||'fecha no informada')+' · '+esc(event.tipo||'cambio')+' · estado: '+esc(event.estado||'no informado')+' · cambios: '+fmt(event.cambios||{descripcion:event.descripcion,responsable:event.responsable,fechaCompromiso:event.fechaCompromiso,fechaImplementacion:event.fechaImplementacion})+'</li>','Sin eventos históricos registrados.')+'</li>');
  const comparisonHTML=list(resultados.flatMap((posterior,index)=>{
    const posteriorId=idEvaluacion(posterior,index,state.id),link=vinculoSeguimientoParaEvaluacion(state,posteriorId,posterior);
    if(comparacionesOcultas.has(posteriorId)||!link||accionesOcultas.has(link.accionCorrectivaId))return [];
    const baseId=link.evaluacionBaseId;
    if(!baseId)return [];
    const base=evaluacionesPorId.get(baseId),comparison=compararSnapshotsEvaluacion(base,posterior);
    if(!base)return ['<li>La evaluación '+esc(idEvaluacion(posterior,index,state.id))+' refiere a una evaluación base que no se encontró: '+esc(baseId)+'.</li>'];
    const action=acciones.find(entry=>entry.id===link.accionCorrectivaId);
    const change=comparison.comparable?compararEtiquetaRiesgo(base,posterior):null;
    const scores=comparison.comparable?'Variación: '+change.tendencia+' (valor '+fmt(comparison.valorBase)+' → '+fmt(comparison.valorPosterior)+')':'comparación numérica no disponible: '+esc(comparison.motivo||'método distinto');
    return ['<li><article style="padding:12px;border:1px solid #ccd4df;border-left:4px solid #2563eb;border-radius:8px;background:#f8fafc"><h3>Ciclo preventivo · '+esc(posterior.metodo?.nombre||posterior.metodo?.id||'Evaluación')+'</h3><p><b>Antes:</b> '+esc(etiquetaPuntajeEvaluacion(base)+' · '+etiquetaRiesgoEvaluacion(base))+' · '+esc(base.fecha||'fecha histórica no registrada')+'</p><p><b>Acción:</b> '+esc(action?.descripcion||'no informada')+'; responsable: '+esc(action?.responsable||'no informado')+'; estado: '+esc(String(action?.estado||'no informado').replaceAll('_',' '))+'; implementación: '+esc(action?.fechaImplementacion||'no informada')+'</p><p><b>Después:</b> '+esc(etiquetaPuntajeEvaluacion(posterior)+' · '+etiquetaRiesgoEvaluacion(posterior))+' · '+esc(posterior.fecha||'fecha no registrada')+'</p><p><b>'+esc(scores)+'</b></p><small>ID base: '+esc(baseId)+' · ID reevaluación: '+esc(posteriorId)+'</small></article></li>'];
  }), item=>item, 'No hay reevaluaciones vinculadas a una evaluación base.');
  const section=(title,body)=>'<section><h2>'+title+'</h2>'+body+'</section>';
  return '<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Informe técnico — '+esc(state.caso||'Caso sin nombre')+'</title><style>body{font:15px/1.5 system-ui,sans-serif;max-width:960px;margin:32px auto;padding:0 20px;color:#1b2635}h1,h2{line-height:1.2}section{border-top:1px solid #ccd4df;padding:12px 0}small,.muted{color:#526174}li{margin:.45em 0}pre{white-space:pre-wrap;background:#f3f6f9;padding:12px;border-radius:6px}.notice{background:#fff6db;padding:12px;border-radius:6px}.evidence-photo{margin:12px 0;padding:10px;border:1px solid #ccd4df;border-radius:8px}.evidence-photo img{display:block;max-width:100%;max-height:75vh;object-fit:contain}.evidence-photo figcaption{font-size:.9em;color:#526174}.photo-warning{color:#8a3b00;background:#fff6db;padding:8px;border-radius:6px}.pose-summary{display:flex;align-items:center;gap:16px;flex-wrap:wrap;padding:10px;background:#f8fafc;border-radius:8px}.pose-summary ul{list-style:none;padding:0;display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:8px;flex:1}@media print{body{margin:0;max-width:none}details>summary{display:none}}</style></head><body><h1>Informe técnico de evaluación ergonómica</h1><p><b>Caso:</b> '+esc(state.caso||'Sin nombre')+'<br><b>Tarea:</b> '+esc(state.tarea||'No informada')+'<br><b>Fecha de generación:</b> '+esc(fecha)+'</p><p><b>Contexto:</b><br>'+esc(state.contexto||'No informado')+'</p><p class="notice"><b>Alcance:</b> este informe organiza datos y snapshots ya guardados. No recalcula puntuaciones ni transforma estimaciones en mediciones. Es una ayuda de trabajo; requiere revisión profesional y no es certificación ni dictamen automático.</p>'+section('Evidencias',evidenciaHTML)+section('Estimaciones geométricas',estimationHTML)+section('Posturas confirmadas',posturaHTML)+section('Datos metodológicos confirmados',dataHTML)+section('Evaluaciones históricas',resultHTML)+section('Acciones correctivas',actionHTML)+section('Comparación antes/después',comparisonHTML)+section('Observaciones',list(Array.isArray(state.observaciones)?state.observaciones:[],item=>'<li>'+esc(item.descripcion||item.text||'Observación')+' — clasificación: '+esc(item.clasificacion||'no informada')+'; validación: '+esc(item.estadoValidacion||item.estado||'no informada')+'.</li>'))+section('Exposiciones',list(Array.isArray(state.exposiciones)?state.exposiciones:[],item=>'<li>'+esc(item.evento||'Exposición')+' — frecuencia: '+fmt(item.frecuencia?.valor)+' '+esc(item.frecuencia?.unidad||'')+'; duración: '+fmt(item.duracionPorEvento?.valor)+' '+esc(item.duracionPorEvento?.unidad||'')+'; estado: '+esc(item.frecuencia?.estado||'no informado')+'.</li>'))+section('Factores y medidas preventivas',list(Array.isArray(state.factores)?state.factores:[],item=>'<li>'+esc(item.codigo||'Factor')+' — '+esc(item.texto||item.nombre||'')+'; estado: '+esc(item.estado||'no informado')+'.</li>')+list(Array.isArray(state.medidas)?state.medidas:[],item=>'<li>'+esc(item.descripcion||'Medida')+'; tipo: '+esc(item.tipo||'no informado')+'; estado: '+esc(item.estado||'no informado')+'.</li>','Sin medidas registradas.'))+section('Intentos NIOSH no aplicables',list(Array.isArray(state.intentosNIOSH)?state.intentosNIOSH:[],item=>'<li>'+esc(item.resultado?.motivoAplicabilidad||'Motivo no informado')+' — '+esc(item.fecha||'fecha no informada')+'.</li>'))+'<footer><small>Generado localmente desde el caso abierto. Fecha: '+esc(fecha)+'.</small></footer></body></html>';
}

export function generarInformeTecnicoHTML(state={},options={}){
  let html=generarInformeTecnicoHTMLBase(state,options);
  const formal=['empresa','cuit','sector','trabajador','profesional','matricula'];
  const labels={empresa:'Empresa / Establecimiento',cuit:'CUIT',sector:'Sector / Puesto evaluado',trabajador:'Trabajador/a evaluado/a',profesional:'Profesional actuante',matricula:'Matrícula profesional'};
  const identity='<section class="institutional-identification"><h2>Identificación institucional · Res. SRT 886/15</h2><dl>'+formal.map(key=>'<dt>'+labels[key]+'</dt><dd>'+esc(state[key]||'No informado')+'</dd>').join('')+'</dl></section>';
  html=html.replace('</h1>','</h1><button type="button" class="print-report" onclick="window.print()">🖨️ Imprimir / Guardar como PDF</button><div class="normative-banner"><b>Protocolo de Ergonomía · Resolución SRT 886/15</b><br>Registro de evaluación, factores de riesgo, acciones preventivas y seguimiento profesional.</div>'+identity);
  const signature='<section class="professional-signature"><h2>Firma y sello del Profesional en Higiene y Seguridad / Ergonomía</h2><p>Completar luego de revisar los datos, mediciones, evidencias y conclusiones consignados en este informe.</p><div class="signature-fields"><p><b>Profesional actuante:</b> '+esc(state.profesional||'')+'</p><p><b>Matrícula profesional:</b> '+esc(state.matricula||'')+'</p><p><b>Firma:</b> ____________________________________</p><p><b>Sello:</b> _____________________________________</p><p><b>Lugar y fecha:</b> ______________________________</p></div></section>';
  const intellectualProperty='<footer class="intellectual-property"><p>© 2026 Fabiana Mosqueda — Todos los derechos reservados. Desarrollo tecnológico propio protegido por Ley 11.723 de Propiedad Intelectual. Prohibida su reproducción, distribución o uso comercial sin autorización expresa de la autora.</p></footer>';
  html=html.replace('</body>',signature+intellectualProperty+'</body>');
  html=html.replace('</style>','.normative-banner{padding:12px 16px;margin:12px 0;background:#eff6ff;border-left:5px solid #1d4ed8;border-radius:8px}.institutional-identification dl{display:grid;grid-template-columns:minmax(180px,240px) 1fr;gap:4px 12px}.institutional-identification dt{font-weight:700}.institutional-identification dd{margin:0}.professional-signature{margin-top:42px;page-break-inside:avoid}.signature-fields{display:grid;grid-template-columns:1fr 1fr;gap:18px 24px;margin-top:32px}.intellectual-property{margin-top:28px;padding-top:12px;border-top:1px solid #94a3b8;font-size:12px;line-height:1.5;color:#334155;page-break-inside:avoid}.intellectual-property p{margin:0}.print-report{position:fixed;right:22px;bottom:22px;z-index:10;padding:12px 16px;border:0;border-radius:999px;background:#1d4ed8;color:#fff;font-weight:700;box-shadow:0 4px 18px #0f172a44;cursor:pointer}@media print{.print-report{display:none}.professional-signature,.intellectual-property{page-break-inside:avoid}.normative-banner{print-color-adjust:exact;-webkit-print-color-adjust:exact}}@media(max-width:600px){.institutional-identification dl,.signature-fields{grid-template-columns:1fr}.print-report{right:12px;bottom:12px}}</style>');
  return html;
}
