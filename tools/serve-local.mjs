import {createReadStream} from 'node:fs';
import {stat,realpath} from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import geminiHandler from '../api/gemini.js';

const PROJECT_ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const APP_ROOT=path.join(PROJECT_ROOT,'app');
const MIME_TYPES=new Map([
 ['.html','text/html; charset=utf-8'],
 ['.htm','text/html; charset=utf-8'],
 ['.js','application/javascript; charset=utf-8'],
 ['.mjs','application/javascript; charset=utf-8'],
 ['.cjs','application/javascript; charset=utf-8'],
 ['.css','text/css; charset=utf-8'],
 ['.json','application/json; charset=utf-8'],
 ['.webmanifest','application/manifest+json; charset=utf-8'],
 ['.map','application/json; charset=utf-8'],
 ['.wasm','application/wasm'],
 ['.task','application/octet-stream'],
 ['.svg','image/svg+xml'],
 ['.png','image/png'],
 ['.jpg','image/jpeg'],
 ['.jpeg','image/jpeg'],
 ['.gif','image/gif'],
 ['.webp','image/webp'],
 ['.ico','image/vnd.microsoft.icon'],
 ['.woff','font/woff'],
 ['.woff2','font/woff2'],
 ['.ttf','font/ttf'],
 ['.otf','font/otf'],
 ['.pdf','application/pdf'],
]);

export function contentTypeFor(filePath){
 return MIME_TYPES.get(path.extname(String(filePath)).toLowerCase())||'application/octet-stream';
}

const MAX_LOCAL_API_BODY_BYTES=4*1024*1024;

function adaptApiResponse(response){
 const adapter={
  setHeader(name,value){response.setHeader(name,value);return adapter},
  status(code){response.statusCode=code;return adapter},
  json(value){
   if(!response.hasHeader('Content-Type'))response.setHeader('Content-Type','application/json; charset=utf-8');
   response.end(JSON.stringify(value));return adapter;
  },
  send(value){response.end(value);return adapter},
  end(){response.end();return adapter},
 };
 return adapter;
}

async function dispatchGemini(req,res){
 let body='';
 if(req.method==='POST'){
  const chunks=[];let size=0,tooLarge=false;
  for await(const chunk of req){
   size+=chunk.length;
   if(size>MAX_LOCAL_API_BODY_BYTES){tooLarge=true;continue}
   chunks.push(chunk);
  }
  if(tooLarge){
   res.writeHead(413,{'Content-Type':'application/json; charset=utf-8'});
   res.end(JSON.stringify({error:{message:'La solicitud es demasiado grande. Reducí la cantidad/tamaño de evidencias.'}}));
   return;
  }
  body=Buffer.concat(chunks).toString('utf8');
 }
 try{
  await geminiHandler({method:req.method,headers:req.headers,body},adaptApiResponse(res));
 }catch(_){
  if(!res.headersSent){res.writeHead(500,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify({error:{message:'Error interno del endpoint local de IA.'}}));}
  else res.end();
 }
}

function withinAppRoot(filePath){
 const relative=path.relative(APP_ROOT,filePath);
 return relative===''||(!relative.startsWith('..'+path.sep)&&relative!=='..'&&!path.isAbsolute(relative));
}

async function resolveRequestedFile(requestPath){
 let decoded;
 try{decoded=decodeURIComponent(requestPath)}catch{return {error:400}}
 if(decoded.includes('\0'))return {error:400};
 const relative=decoded.replace(/^[/\\]+/,'');
 let candidate=path.resolve(APP_ROOT,relative||'index.html');
 if(!withinAppRoot(candidate))return {error:403};
 try{
  let info=await stat(candidate);
  if(info.isDirectory()){candidate=path.join(candidate,'index.html');info=await stat(candidate)}
  const actual=await realpath(candidate);
  if(!withinAppRoot(actual))return {error:403};
  if(!info.isFile())return {error:404};
  return {filePath:actual,size:info.size};
 }catch(error){return {error:error?.code==='ENOENT'||error?.code==='ENOTDIR'?404:500}}
}

export function createLocalAppServer(){
 return http.createServer(async(req,res)=>{
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('Cache-Control','no-store');
  let pathname;
  try{pathname=new URL(req.url,'http://127.0.0.1').pathname}catch{res.writeHead(400).end();return}
  if(pathname==='/api/gemini'){
   await dispatchGemini(req,res);return;
  }
  if(req.method!=='GET'&&req.method!=='HEAD'){
   res.writeHead(405,{'Content-Type':'text/plain; charset=utf-8','Allow':'GET, HEAD'}).end('Method not allowed');return;
  }
  if(pathname==='/'){res.writeHead(302,{Location:'/app/'}).end();return}
  if(pathname==='/app'){res.writeHead(301,{Location:'/app/'}).end();return}
  if(!pathname.startsWith('/app/')){res.writeHead(404,{'Content-Type':'text/plain; charset=utf-8'}).end('Not found');return}
  const resolved=await resolveRequestedFile(pathname.slice('/app/'.length));
  if(resolved.error){res.writeHead(resolved.error,{'Content-Type':'text/plain; charset=utf-8'}).end(resolved.error===404?'Not found':'Invalid path');return}
  res.writeHead(200,{'Content-Type':contentTypeFor(resolved.filePath),'Content-Length':resolved.size});
  if(req.method==='HEAD'){res.end();return}
  const stream=createReadStream(resolved.filePath);
  stream.on('error',()=>{if(!res.headersSent)res.writeHead(500);res.end()});
  stream.pipe(res);
 });
}

const invokedPath=process.argv[1]?path.resolve(process.argv[1]):'';
if(invokedPath===fileURLToPath(import.meta.url)){
 const port=Number(process.env.PORT||8000);
 const host='127.0.0.1';
 const server=createLocalAppServer();
 server.listen(port,host,()=>console.log(`Ergonomía Multimétodo disponible en http://${host}:${port}/app/`));
 server.on('error',error=>{console.error(`No se pudo iniciar el servidor local: ${error.message}`);process.exitCode=1});
}
