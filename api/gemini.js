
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
      if(opciones.signal?.aborted)throw Object.assign(new Error('La solicitud agotó su presupuesto de tiempo.'),{name:'AbortError'});
    }
  }
  return ultimaResp;
}

﻿// Ergo Multimétodo — backend seguro para Gemini
// La clave GEMINI_API_KEY vive SOLO en las variables de entorno del servidor.
// Nunca se envía al navegador.

const MAX_BODY = 4 * 1024 * 1024;
const REQUEST_BUDGET_MS = 52000;
const UPSTREAM_TIMEOUT_MS = 15000;
const SINGLE_MODEL_UPSTREAM_TIMEOUT_MS = 40000;
const RATE_LIMIT_WINDOW_MS=10*60*1000;
const RATE_LIMIT_MAX=10;
const rateLimitBuckets=new Map();
const MODELOS_COMPATIBLES_IMAGEN = new Set(['gemini-3.5-flash-lite','gemini-3.8-flash','gemini-flash-latest','gemini-3.1-pro-preview']);

function allowedOrigin(origin){
  if(!origin) return null;
  const configured=(process.env.ALLOWED_ORIGINS||'')
    .split(',')
    .map(x=>x.trim()).filter(Boolean);
  configured.push('https://fabiana-mosqueda.github.io','https://ergonomia-multimetodo.vercel.app');
  if(configured.includes(origin)) return origin;
  if(/^https:\/\/ergonomia-multimetodo(?:-[a-z0-9-]+)?\.vercel\.app$/i.test(origin))return origin;
  if(origin.startsWith('http://localhost:')) return origin;
  return null;
}

function allowedKeys(value,keys){
  return value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).every(key=>keys.includes(key));
}

function validGeminiRequest(body){
  if(!allowedKeys(body,['contents','generationConfig'])||!Array.isArray(body.contents)||body.contents.length<1||body.contents.length>10)return false;
  for(const content of body.contents){
    if(!allowedKeys(content,['role','parts'])||(content.role!==undefined&&content.role!=='user')||!Array.isArray(content.parts)||content.parts.length<1||content.parts.length>12)return false;
    for(const part of content.parts){
      if(allowedKeys(part,['text'])&&typeof part.text==='string'&&part.text.length<=30000)continue;
      if(!allowedKeys(part,['inline_data'])||!allowedKeys(part.inline_data,['mime_type','data']))return false;
      if(!['image/jpeg','image/png','image/webp'].includes(part.inline_data.mime_type)||typeof part.inline_data.data!=='string'||part.inline_data.data.length>Math.ceil(MAX_BODY*4/3)||!/^[A-Za-z0-9+/]*={0,2}$/.test(part.inline_data.data))return false;
    }
  }
  if(body.generationConfig===undefined)return true;
  const config=body.generationConfig;
  if(!allowedKeys(config,['temperature','responseMimeType','maxOutputTokens','thinkingConfig']))return false;
  if(config.temperature!==undefined&&(!Number.isFinite(config.temperature)||config.temperature<0||config.temperature>2))return false;
  if(config.responseMimeType!==undefined&&config.responseMimeType!=='application/json')return false;
  if(config.maxOutputTokens!==undefined&&(!Number.isInteger(config.maxOutputTokens)||config.maxOutputTokens<1||config.maxOutputTokens>4096))return false;
  if(config.thinkingConfig!==undefined&&(!allowedKeys(config.thinkingConfig,['thinkingLevel'])||!['minimal','low','medium','high'].includes(config.thinkingConfig.thinkingLevel)))return false;
  return true;
}

function rateLimitExceeded(req,now=Date.now()){
  const forwarded=String(req.headers?.['x-forwarded-for']||'').split(',').map(value=>value.trim()).filter(Boolean);
  const key=forwarded[forwarded.length-1]||req.socket?.remoteAddress||'unknown';
  let bucket=rateLimitBuckets.get(key);
  if(!bucket||now-bucket.startedAt>=RATE_LIMIT_WINDOW_MS)bucket={startedAt:now,count:0};
  bucket.count++;
  rateLimitBuckets.set(key,bucket);
  if(rateLimitBuckets.size>5000){for(const [address,item] of rateLimitBuckets)if(now-item.startedAt>=RATE_LIMIT_WINDOW_MS)rateLimitBuckets.delete(address);}
  return bucket.count>RATE_LIMIT_MAX;
}

async function handlerGemini(req,res){
  const requestOrigin=req.headers?.origin;
  const origin=allowedOrigin(requestOrigin);
  if(requestOrigin&&!origin)return res.status(403).json({error:{code:'ORIGIN_NOT_ALLOWED',message:'Origen no permitido.'}});
  if(origin){
    res.setHeader('Access-Control-Allow-Origin',origin);
    res.setHeader('Vary','Origin');
    res.setHeader('Access-Control-Allow-Headers','Content-Type');
    res.setHeader('Access-Control-Allow-Methods','POST, OPTIONS');
  }
  if(req.method==='OPTIONS') return res.status(204).end();
  if(req.method!=='POST') return res.status(405).json({error:{message:'Método no permitido.'}});
  const modeloPrincipal=process.env.GEMINI_MODEL||'gemini-3.5-flash-lite';
  if(!MODELOS_COMPATIBLES_IMAGEN.has(modeloPrincipal)){
    return res.status(500).json({error:{code:'GEMINI_MODEL_NOT_ALLOWED',message:'GEMINI_MODEL no está en la lista de modelos permitidos.'}});
  }
  if(rateLimitExceeded(req))return res.status(429).json({error:{code:'RATE_LIMIT',message:'Se alcanzó el límite temporal de solicitudes. Probá de nuevo más tarde.'}});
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
  if(!validGeminiRequest(body))return res.status(400).json({error:{code:'INVALID_REQUEST',message:'La solicitud contiene campos o valores no permitidos.'}});

  let ultimo='No se pudo conectar con Gemini.';
  let ultimoStatus=502;
  let huboTimeout=false;
  let huboCuota=false;
  const intentados=[];
  const iniciado=Date.now();
  const deadline=iniciado+REQUEST_BUDGET_MS;
  const modelosFallback=(process.env.GEMINI_FALLBACK_MODELS||'').split(',').map(modelo=>modelo.trim()).filter(modelo=>MODELOS_COMPATIBLES_IMAGEN.has(modelo));
  const modelos=Array.from(new Set([modeloPrincipal,...modelosFallback])).slice(0,3);
  const timeoutPorModelo=modelos.length===1?SINGLE_MODEL_UPSTREAM_TIMEOUT_MS:UPSTREAM_TIMEOUT_MS;
  for(const modelo of modelos){
      const restante=deadline-Date.now();
      if(restante<=0){huboTimeout=true;break;}
      const controller=new AbortController();
      const timer=setTimeout(()=>controller.abort(),Math.min(timeoutPorModelo,restante));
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
  if(huboTimeout||Date.now()>=deadline) return res.status(504).json({error:{code:'GEMINI_TIMEOUT',message:'Gemini superó el tiempo de espera por modelo ('+(modelos.length===1?'40 segundos con un modelo configurado':'15 segundos por modelo con varios modelos configurados')+'); el presupuesto total es de 52 segundos. La fotografía se conserva; podés volver a intentar más tarde.',modelosIntentados:intentados}});
  return res.status(ultimoStatus).json({error:{code:'GEMINI_PROVIDER_ERROR',message:ultimo,modelosIntentados:intentados}});
}

// Exporta el handler con un contrato CommonJS explícito: función invocable y
// propiedad nombrada para consumidores que requieren el módulo como objeto.
module.exports = handlerGemini;
module.exports.handlerGemini = handlerGemini;
module.exports.validGeminiRequest = validGeminiRequest;

