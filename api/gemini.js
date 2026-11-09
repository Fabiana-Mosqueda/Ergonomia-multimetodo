
// __FETCH_CON_REINTENTO_503__
async function _fetchConReintento503(url, opciones, fetchBase = globalThis.fetch) {
  let ultimaResp = null;
  for (let intento = 1; intento <= 4; intento++) {
    ultimaResp = await fetchBase(url, opciones);
    if (ultimaResp.status !== 503) {
      return ultimaResp;
    }
    if (intento < 4) {
      console.log("[gemini] Micro-pico HTTP " + ultimaResp.status + " detectado (intento " + intento + "/4). Reintentando en 2s...");
      await new Promise(r => setTimeout(r, 2000));
    }
  }
  return ultimaResp;
}

﻿// Ergo Multimétodo — backend seguro para Gemini
// La clave GEMINI_API_KEY vive SOLO en las variables de entorno del servidor.
// Nunca se envía al navegador.

const MAX_BODY = 4 * 1024 * 1024;
const REQUEST_BUDGET_MS = 48000;
const UPSTREAM_TIMEOUT_MS = 15000;
const MODELOS_COMPATIBLES_IMAGEN = new Set(['gemini-3.5-flash-lite','gemini-3.8-flash','gemini-flash-latest','gemini-3.1-pro-preview']);

function allowedOrigin(origin){
  if(!origin) return null;
  const configured=(process.env.ALLOWED_ORIGINS||'https://fabiana-mosqueda.github.io')
    .split(',')
    .map(x=>x.trim()).filter(Boolean);
  if(configured.includes(origin)) return origin;
  if(origin.startsWith('http://localhost:')) return origin;
  return null;
}

async function handlerGemini(req,res){
  const origin=allowedOrigin(req.headers.origin);
  if(origin){
    res.setHeader('Access-Control-Allow-Origin',origin);
    res.setHeader('Vary','Origin');
    res.setHeader('Access-Control-Allow-Headers','Content-Type');
    res.setHeader('Access-Control-Allow-Methods','POST, OPTIONS');
  }
  if(req.method==='OPTIONS') return res.status(204).end();
  if(req.method!=='POST') return res.status(405).json({error:{message:'Método no permitido.'}});
  if(!process.env.GEMINI_API_KEY){
    return res.status(500).json({error:{message:'El servidor no tiene configurada GEMINI_API_KEY.'}});
  }

  let raw='';
  try{
    raw=typeof req.body==='string' ? req.body : JSON.stringify(req.body||{});
  }catch(_){
    return res.status(400).json({error:{message:'Solicitud JSON inválida.'}});
  }
  if(Buffer.byteLength(raw,'utf8')>MAX_BODY){
    return res.status(413).json({error:{message:'La solicitud es demasiado grande. Reducí la cantidad/tamaño de evidencias.'}});
  }

  let body;
  try{ body=JSON.parse(raw); }
  catch(_){ return res.status(400).json({error:{message:'JSON inválido.'}}); }

  let ultimo='No se pudo conectar con Gemini.';
  let ultimoStatus=502;
  let huboTimeout=false;
  let huboCuota=false;
  const intentados=[];
  const iniciado=Date.now();
  const deadline=iniciado+REQUEST_BUDGET_MS;
  const modeloPrincipal=process.env.GEMINI_MODEL||'gemini-3.5-flash-lite';
  if(!MODELOS_COMPATIBLES_IMAGEN.has(modeloPrincipal)){
    return res.status(500).json({error:{code:'GEMINI_MODEL_CONFIG',message:'GEMINI_MODEL debe identificar un modelo configurado y compatible con imágenes.'}});
  }
  const modelosFallback=(process.env.GEMINI_FALLBACK_MODELS||'').split(',').map(modelo=>modelo.trim()).filter(modelo=>MODELOS_COMPATIBLES_IMAGEN.has(modelo));
  const modelos=Array.from(new Set([modeloPrincipal,...modelosFallback])).slice(0,3);
  for(const modelo of modelos){
      const restante=deadline-Date.now();
      if(restante<=0){huboTimeout=true;break;}
      const controller=new AbortController();
      const timer=setTimeout(()=>controller.abort(),Math.min(UPSTREAM_TIMEOUT_MS,restante));
      const intentoIniciado=Date.now();
      try{
        const upstream=await _fetchConReintento503(
          'https://generativelanguage.googleapis.com/v1beta/models/'+modelo+':generateContent',
          {
            method:'POST',
            headers:{
              'Content-Type':'application/json',
              'x-goog-api-key':process.env.GEMINI_API_KEY
            },
            body:JSON.stringify(body),
            signal:controller.signal
          }
        );
        const duracionMs=Date.now()-intentoIniciado;
        console.info('[gemini] upstream', {modelo,status:upstream.status,duracionMs});
        if(upstream.ok){
          const data=await upstream.text();
          res.setHeader('Content-Type','application/json; charset=utf-8');
          return res.status(200).send(data);
        }
        const detalle=await upstream.text();
        intentados.push(modelo+' HTTP '+upstream.status);
        ultimoStatus=upstream.status;
        try{
          const j=JSON.parse(detalle);
          ultimo='Gemini '+modelo+' HTTP '+upstream.status+': '+(j.error?.message||detalle);
          console.info('[gemini] upstream-error', {modelo,status:upstream.status,mensaje:j.error?.message||'Error del proveedor sin mensaje'});
        }catch(_){
          ultimo='Gemini '+modelo+' HTTP '+upstream.status+': '+detalle;
          console.info('[gemini] upstream-error', {modelo,status:upstream.status,mensaje:'Respuesta no JSON del proveedor'});
        }
        if(upstream.status===404) continue;
        if(upstream.status===429){huboCuota=true;continue;}
        if(upstream.status===504){huboTimeout=true;ultimoStatus=504;continue;}
        if(![429,500,502,503,504].includes(upstream.status)){
          return res.status(upstream.status).json({error:{message:ultimo}});
        }
      }catch(err){
        if(err.name==='AbortError'){
          huboTimeout=true;ultimoStatus=504;ultimo='Gemini agotó el tiempo de espera para '+modelo+'.';
          intentados.push(modelo+' TIMEOUT');
          continue;
        }
        ultimo=err.message||String(err);
        ultimoStatus=502;
      }finally{
        clearTimeout(timer);
      }
  }
  if(huboCuota) return res.status(429).json({error:{code:'GEMINI_QUOTA',message:'La cuota de Gemini está agotada para los modelos configurados. La fotografía se conserva; verificá el plan/cuota antes de volver a analizar.' ,modelosIntentados:intentados}});
  if(huboTimeout||Date.now()>=deadline) return res.status(504).json({error:{code:'GEMINI_TIMEOUT',message:'Gemini no respondió dentro del límite de 15 segundos por modelo. La fotografía se conserva; podés volver a intentar más tarde.',modelosIntentados:intentados}});
  return res.status(ultimoStatus).json({error:{code:'GEMINI_PROVIDER_ERROR',message:ultimo,modelosIntentados:intentados}});
}

// Exporta el handler con un contrato CommonJS explícito: función invocable y
// propiedad nombrada para consumidores que requieren el módulo como objeto.
module.exports = handlerGemini;
module.exports.handlerGemini = handlerGemini;

