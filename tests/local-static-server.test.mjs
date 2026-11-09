import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {readFileSync} from 'node:fs';
import {contentTypeFor,createLocalAppServer} from '../tools/serve-local.mjs';

const requestBody={contents:[{parts:[{text:'Solicitud de prueba'}]}]};

function postJson(port,path,body=requestBody){
 return new Promise((resolve,reject)=>{
  const request=http.request({host:'127.0.0.1',port,path,method:'POST',headers:{'Content-Type':'application/json'}},response=>{
   const chunks=[];response.on('data',chunk=>chunks.push(chunk));response.on('end',()=>resolve({status:response.statusCode,headers:response.headers,body:Buffer.concat(chunks).toString('utf8')}));
  });
  request.on('error',reject);request.end(JSON.stringify(body));
 });
}

async function withLocalServer(run){
 const server=createLocalAppServer();
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve)});
 try{await run(server.address().port)}finally{await new Promise((resolve,reject)=>server.close(error=>error?reject(error):resolve()))}
}

test('el servidor local declara MIME para módulos y recursos web',()=>{
 for(const file of ['rula.js','reba.js','poseLandmarker.js','poseLandmarker.mjs'])
  assert.equal(contentTypeFor(file),'application/javascript; charset=utf-8',file);
 assert.equal(contentTypeFor('index.html'),'text/html; charset=utf-8');
 assert.equal(contentTypeFor('styles.css'),'text/css; charset=utf-8');
 assert.equal(contentTypeFor('catalog.json'),'application/json; charset=utf-8');
 assert.equal(contentTypeFor('vision.wasm'),'application/wasm');
 assert.equal(contentTypeFor('pose_landmarker_lite.task'),'application/octet-stream');
 assert.equal(contentTypeFor('pose.jpg'),'image/jpeg');
 assert.equal(contentTypeFor('unknown.bin'),'application/octet-stream');
});

test('la interfaz y el servidor local usan POST para /api/gemini y llega una respuesta funcional',async()=>{
 const html=readFileSync(new URL('../app/index.html',import.meta.url),'utf8');
 assert.match(html,/fetch\(endpoint,\{\s*method:'POST'/);
 const oldFetch=globalThis.fetch,oldKey=process.env.GEMINI_API_KEY;let providerCalls=0;
 try{
  process.env.GEMINI_API_KEY='local-test-secret';
  globalThis.fetch=async(url,options)=>{
   providerCalls++;assert.match(String(url),/generativelanguage\.googleapis\.com/);
   assert.equal(options.method,'POST');assert.equal(options.headers['x-goog-api-key'],'local-test-secret');
   return {ok:true,text:async()=>'{"candidates":[{"content":{"parts":[{"text":"respuesta de prueba"}]}}]}'};
  };
  await withLocalServer(async port=>{
   const response=await postJson(port,'/api/gemini');
   assert.equal(response.status,200);assert.match(response.headers['content-type'],/application\/json/);
   assert.equal(response.body,'{"candidates":[{"content":{"parts":[{"text":"respuesta de prueba"}]}}]}');
   assert.doesNotMatch(response.body,/local-test-secret/);
  });
  assert.equal(providerCalls,1);
 }finally{globalThis.fetch=oldFetch;if(oldKey===undefined)delete process.env.GEMINI_API_KEY;else process.env.GEMINI_API_KEY=oldKey;}
});

test('el endpoint local diferencia clave ausente de fallo del proveedor y no devuelve 405 para POST',async()=>{
 const oldFetch=globalThis.fetch,oldKey=process.env.GEMINI_API_KEY;
 try{
  let providerCalls=0;
  globalThis.fetch=async()=>{providerCalls++;return {ok:false,status:400,text:async()=>'{"error":{"message":"Credencial de prueba rechazada"}}'};};
  await withLocalServer(async port=>{
   delete process.env.GEMINI_API_KEY;
   const config=await postJson(port,'/api/gemini');
   assert.equal(config.status,500);assert.match(JSON.parse(config.body).error.message,/GEMINI_API_KEY/);
   assert.equal(providerCalls,0);
   process.env.GEMINI_API_KEY='local-test-secret';
   const provider=await postJson(port,'/api/gemini');
   assert.equal(provider.status,400);assert.match(JSON.parse(provider.body).error.message,/Gemini .* HTTP 400/);
   assert.equal(providerCalls,1);
  });
 }finally{globalThis.fetch=oldFetch;if(oldKey===undefined)delete process.env.GEMINI_API_KEY;else process.env.GEMINI_API_KEY=oldKey;}
});
