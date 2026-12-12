import test from 'node:test';
import assert from 'node:assert/strict';
import handler, {validGeminiRequest} from '../api/gemini.js';

function response(){
  return {statusCode:200,headers:{},body:null,setHeader(k,v){this.headers[k]=v;return this;},status(n){this.statusCode=n;return this;},json(v){this.body=v;return this;},send(v){this.body=v;return this;},end(){return this;}};
}
function request(){return {method:'POST',headers:{origin:'http://localhost:3000','x-forwarded-for':'127.0.0.1'},body:{contents:[{parts:[{text:'test'}]}]}};}

test('la lista de orígenes acepta producción y previews del proyecto, pero no dominios parecidos',async()=>{
  const oldFetch=globalThis.fetch,oldKey=process.env.GEMINI_API_KEY;let calls=0;
  try{
    process.env.GEMINI_API_KEY='unit-test-only';
    globalThis.fetch=async()=>{calls++;return {ok:true,text:async()=>'{}'};};
    for(const origin of ['https://ergonomia-multimetodo.vercel.app','https://ergonomia-multimetodo-git-codex-fix-fabiana.vercel.app']){
      const req=request();req.headers.origin=origin;const res=response();await handler(req,res);
      assert.equal(res.statusCode,200);assert.equal(res.headers['Access-Control-Allow-Origin'],origin);
    }
    const req=request();req.headers.origin='https://ergonomia-multimetodo.vercel.app.evil.example';const res=response();await handler(req,res);
    assert.equal(res.statusCode,403);assert.equal(res.body.error.code,'ORIGIN_NOT_ALLOWED');assert.equal(calls,2);
  }finally{globalThis.fetch=oldFetch;if(oldKey===undefined)delete process.env.GEMINI_API_KEY;else process.env.GEMINI_API_KEY=oldKey;}
});

test('el modelo principal fuera de lista produce un código claro antes de llamar al proveedor',async()=>{
  const oldFetch=globalThis.fetch,oldKey=process.env.GEMINI_API_KEY,oldModel=process.env.GEMINI_MODEL;let calls=0;
  try{
    process.env.GEMINI_API_KEY='unit-test-only';process.env.GEMINI_MODEL='modelo-inventado';globalThis.fetch=async()=>{calls++;return {ok:true,text:async()=>'{}'};};
    const req=request();req.headers['x-forwarded-for']='192.0.2.92';const res=response();await handler(req,res);
    assert.equal(res.statusCode,500);assert.equal(res.body.error.code,'GEMINI_MODEL_NOT_ALLOWED');
    assert.match(res.body.error.message,/GEMINI_MODEL.*lista de modelos permitidos/);assert.equal(calls,0);
  }finally{globalThis.fetch=oldFetch;if(oldKey===undefined)delete process.env.GEMINI_API_KEY;else process.env.GEMINI_API_KEY=oldKey;if(oldModel===undefined)delete process.env.GEMINI_MODEL;else process.env.GEMINI_MODEL=oldModel;}
});

test('la lista blanca acepta la forma completa real de ambos flujos de IA',()=>{
  const preliminary={contents:[{parts:[{text:'prompt preliminar'},{inline_data:{mime_type:'image/jpeg',data:'AQID'}}]}],generationConfig:{temperature:0.2,responseMimeType:'application/json'}};
  const technical={contents:[{role:'user',parts:[{text:'prompt técnico'},{text:'E1: foto.jpg. Descripción asociada: sin descripción.'},{inline_data:{mime_type:'image/jpeg',data:'AA=='}}]}],generationConfig:{responseMimeType:'application/json',maxOutputTokens:2000,thinkingConfig:{thinkingLevel:'low'}}};
  assert.equal(validGeminiRequest(preliminary),true);
  assert.equal(validGeminiRequest(technical),true);
});

test('rechaza un origen ajeno sin llamar al proveedor',async()=>{
  const oldFetch=globalThis.fetch;let calls=0;
  try{
    globalThis.fetch=async()=>{calls++;return {ok:true,text:async()=>'{}'};};
    const req=request();req.headers.origin='https://sitio-ajeno.example';
    const res=response();await handler(req,res);
    assert.equal(res.statusCode,403);assert.equal(res.body.error.message,'Origen no permitido.');assert.equal(calls,0);
    assert.equal(res.headers['Access-Control-Allow-Origin'],undefined);
  }finally{globalThis.fetch=oldFetch;}
});

test('rechaza campos fuera de la lista permitida antes de llamar al proveedor',async()=>{
  const oldFetch=globalThis.fetch,oldKey=process.env.GEMINI_API_KEY;let calls=0;
  try{
    process.env.GEMINI_API_KEY='unit-test-only';globalThis.fetch=async()=>{calls++;return {ok:true,text:async()=>'{}'};};
    const req=request();req.body.apiKey='should-not-be-forwarded';
    const res=response();await handler(req,res);
    assert.equal(res.statusCode,400);assert.equal(res.body.error.code,'INVALID_REQUEST');assert.equal(calls,0);
  }finally{globalThis.fetch=oldFetch;if(oldKey===undefined)delete process.env.GEMINI_API_KEY;else process.env.GEMINI_API_KEY=oldKey;}
});

test('limita solicitudes básicas por IP dentro de la ventana temporal',async()=>{
  const oldFetch=globalThis.fetch,oldKey=process.env.GEMINI_API_KEY;let calls=0;
  try{
    process.env.GEMINI_API_KEY='unit-test-only';globalThis.fetch=async()=>{calls++;return {ok:true,text:async()=>'{}'};};
    let last;
    for(let index=0;index<11;index++){
      const req=request();req.headers['x-forwarded-for']='192.0.2.91';last=response();await handler(req,last);
    }
    assert.equal(calls,10);assert.equal(last.statusCode,429);assert.equal(last.body.error.code,'RATE_LIMIT');
  }finally{globalThis.fetch=oldFetch;if(oldKey===undefined)delete process.env.GEMINI_API_KEY;else process.env.GEMINI_API_KEY=oldKey;}
});

test('el timeout de Gemini responde 504 sin reintentar ni registrar credenciales',async()=>{
  const oldFetch=globalThis.fetch,oldTimer=globalThis.setTimeout,oldClear=globalThis.clearTimeout,oldWarn=console.warn,oldKey=process.env.GEMINI_API_KEY,oldFallback=process.env.GEMINI_FALLBACK_MODELS;
  const sentinel='unit-test-secret-not-for-logs';let calls=0,delay=0;const logs=[];
  try{
    process.env.GEMINI_API_KEY=sentinel;
    delete process.env.GEMINI_FALLBACK_MODELS;
    globalThis.setTimeout=(fn,ms)=>{delay=ms;queueMicrotask(fn);return 1;};
    globalThis.clearTimeout=()=>{};
    globalThis.fetch=(_url,{signal})=>{calls++;return new Promise((_resolve,reject)=>{const abort=()=>reject(Object.assign(new Error('aborted'),{name:'AbortError'}));if(signal.aborted)abort();else signal.addEventListener('abort',abort,{once:true});});};
    console.warn=(...args)=>logs.push(args);
    const res=response();await handler(request(),res);
    assert.equal(res.statusCode,504);assert.equal(res.body.error.code,'GEMINI_TIMEOUT');
    assert.equal(calls,1);assert.equal(delay,40000);
    assert.match(res.body.error.message,/40 segundos con un modelo configurado/);
    assert.match(res.body.error.message,/presupuesto total es de 52 segundos/);
    assert.doesNotMatch(JSON.stringify(logs),new RegExp(sentinel));
  }finally{
    globalThis.fetch=oldFetch;globalThis.setTimeout=oldTimer;globalThis.clearTimeout=oldClear;console.warn=oldWarn;
    if(oldKey===undefined)delete process.env.GEMINI_API_KEY;else process.env.GEMINI_API_KEY=oldKey;
    if(oldFallback===undefined)delete process.env.GEMINI_FALLBACK_MODELS;else process.env.GEMINI_FALLBACK_MODELS=oldFallback;
  }
});

test('404 y 429 avanzan a modelos configurados sin repetir los fallidos',async()=>{
  const oldFetch=globalThis.fetch,oldKey=process.env.GEMINI_API_KEY,oldFallback=process.env.GEMINI_FALLBACK_MODELS;
  const urls=[];
  try{
    process.env.GEMINI_API_KEY='unit-test-only';
    process.env.GEMINI_MODEL='gemini-3.8-flash';
    process.env.GEMINI_FALLBACK_MODELS='gemini-flash-latest';
    globalThis.fetch=async url=>{
      urls.push(String(url));
      if(urls.length===1)return {ok:false,status:404,text:async()=>'model not found'};
      return {ok:false,status:429,text:async()=>'quota exhausted'};
    };
    const res=response();await handler(request(),res);
    assert.equal(res.statusCode,429);
    assert.equal(res.body.error.code,'GEMINI_QUOTA');
    assert.equal(urls.length,2);
    assert.match(urls[0],/gemini-3\.8-flash/);
    assert.match(urls[1],/gemini-flash-latest/);
  }finally{
    globalThis.fetch=oldFetch;
    if(oldKey===undefined)delete process.env.GEMINI_API_KEY;else process.env.GEMINI_API_KEY=oldKey;
    if(oldFallback===undefined)delete process.env.GEMINI_FALLBACK_MODELS;else process.env.GEMINI_FALLBACK_MODELS=oldFallback;
    delete process.env.GEMINI_MODEL;
  }
});

test('un 404 de todos los modelos configurados devuelve error de proveedor sin reintentos',async()=>{
  const oldFetch=globalThis.fetch,oldKey=process.env.GEMINI_API_KEY,oldFallback=process.env.GEMINI_FALLBACK_MODELS;
  let calls=0;
  try{
    process.env.GEMINI_API_KEY='unit-test-only';process.env.GEMINI_MODEL='gemini-3.8-flash';delete process.env.GEMINI_FALLBACK_MODELS;
    globalThis.fetch=async()=>{calls++;return {ok:false,status:404,text:async()=>'model not found'};};
    const res=response();await handler(request(),res);
    assert.equal(res.statusCode,404);assert.equal(calls,1);
  }finally{
    globalThis.fetch=oldFetch;
    if(oldKey===undefined)delete process.env.GEMINI_API_KEY;else process.env.GEMINI_API_KEY=oldKey;
    if(oldFallback===undefined)delete process.env.GEMINI_FALLBACK_MODELS;else process.env.GEMINI_FALLBACK_MODELS=oldFallback;
    delete process.env.GEMINI_MODEL;
  }
});

test('un timeout avanza una vez al fallback configurado y acepta su respuesta',async()=>{
  const oldFetch=globalThis.fetch,oldTimer=globalThis.setTimeout,oldClear=globalThis.clearTimeout;
  const oldKey=process.env.GEMINI_API_KEY,oldFallback=process.env.GEMINI_FALLBACK_MODELS;
  let calls=0;const timerDurations=[];
  try{
    process.env.GEMINI_API_KEY='unit-test-only';process.env.GEMINI_MODEL='gemini-3.8-flash';process.env.GEMINI_FALLBACK_MODELS='gemini-flash-latest';
    globalThis.setTimeout=(fn,ms)=>{timerDurations.push(ms);queueMicrotask(fn);return 1;};globalThis.clearTimeout=()=>{};
    globalThis.fetch=(_url,{signal})=>{
      calls++;
      if(calls===1)return new Promise((_resolve,reject)=>signal.addEventListener('abort',()=>reject(Object.assign(new Error('aborted'),{name:'AbortError'})),{once:true}));
      return Promise.resolve({ok:true,status:200,text:async()=>'{}'});
    };
    const res=response();await handler(request(),res);
    assert.equal(calls,2);assert.equal(res.statusCode,200);
    assert.deepEqual(timerDurations,[15000,15000],'con varios modelos conserva 15 segundos por modelo');
  }finally{
    globalThis.fetch=oldFetch;globalThis.setTimeout=oldTimer;globalThis.clearTimeout=oldClear;
    if(oldKey===undefined)delete process.env.GEMINI_API_KEY;else process.env.GEMINI_API_KEY=oldKey;
    if(oldFallback===undefined)delete process.env.GEMINI_FALLBACK_MODELS;else process.env.GEMINI_FALLBACK_MODELS=oldFallback;
    delete process.env.GEMINI_MODEL;
  }
});

test('el endpoint conserva una respuesta correcta',async()=>{
  const oldFetch=globalThis.fetch,oldKey=process.env.GEMINI_API_KEY;let calls=0;
  try{
    process.env.GEMINI_API_KEY='unit-test-only';
    globalThis.fetch=async()=>{calls++;return {ok:true,text:async()=>'{\"candidates\":[]}'};};
    const res=response();await handler(request(),res);
    assert.equal(calls,1);assert.equal(res.statusCode,200);
    assert.equal(res.headers['Content-Type'],'application/json; charset=utf-8');
    assert.equal(res.body,'{\"candidates\":[]}');
  }finally{globalThis.fetch=oldFetch;if(oldKey===undefined)delete process.env.GEMINI_API_KEY;else process.env.GEMINI_API_KEY=oldKey;}
});

test('HTTP 504 del proveedor se clasifica como timeout y no se reintenta el modelo',async()=>{
  const oldFetch=globalThis.fetch,oldKey=process.env.GEMINI_API_KEY,oldFallback=process.env.GEMINI_FALLBACK_MODELS;
  let calls=0;
  try{
    process.env.GEMINI_API_KEY='unit-test-only';process.env.GEMINI_MODEL='gemini-3.8-flash';delete process.env.GEMINI_FALLBACK_MODELS;
    globalThis.fetch=async()=>{calls++;return {ok:false,status:504,text:async()=>'gateway timeout'};};
    const res=response();await handler(request(),res);
    assert.equal(res.statusCode,504);assert.equal(res.body.error.code,'GEMINI_TIMEOUT');assert.equal(calls,1);
  }finally{
    globalThis.fetch=oldFetch;
    if(oldKey===undefined)delete process.env.GEMINI_API_KEY;else process.env.GEMINI_API_KEY=oldKey;
    if(oldFallback===undefined)delete process.env.GEMINI_FALLBACK_MODELS;else process.env.GEMINI_FALLBACK_MODELS=oldFallback;
    delete process.env.GEMINI_MODEL;
  }
});
