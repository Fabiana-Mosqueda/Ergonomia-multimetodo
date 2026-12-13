import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resumirDeteccion,dibujarLandmarks,completarPosePorSimetria,MEDIAPIPE_VERSION,MEDIAPIPE_BUNDLE_URL,MEDIAPIPE_WASM_ROOT_URL,UMBRAL_VISIBILIDAD,POSE_LANDMARK_NAMES} from '../app/modules/poseLandmarker.js';
import {existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

function pose({visible=(index)=>true,visibility=()=>0.9}={}){
 return Array.from({length:33},(_,index)=>({x:index/40,y:index/40,visibility:visible(index)?visibility(index):0.1}));
}

test('fija una versión de MediaPipe y un umbral de visibilidad explícitos',()=>{
 assert.equal(MEDIAPIPE_VERSION,'0.10.22-rc.20250304');
 assert.equal(UMBRAL_VISIBILIDAD,0.5);
});

test('resuelve el bundle y los WASM fijados desde los recursos locales del workspace',()=>{
 assert.equal(MEDIAPIPE_BUNDLE_URL.protocol,'file:');
 assert.equal(MEDIAPIPE_BUNDLE_URL.pathname.endsWith(`/vendor/mediapipe/tasks-vision/${MEDIAPIPE_VERSION}/vision_bundle.mjs`),true);
 assert.equal(MEDIAPIPE_WASM_ROOT_URL.protocol,'file:');
 for(const resource of [
  MEDIAPIPE_BUNDLE_URL,
  new URL('vision_wasm_internal.js',MEDIAPIPE_WASM_ROOT_URL),
  new URL('vision_wasm_internal.wasm',MEDIAPIPE_WASM_ROOT_URL),
  new URL('vision_wasm_nosimd_internal.js',MEDIAPIPE_WASM_ROOT_URL),
  new URL('vision_wasm_nosimd_internal.wasm',MEDIAPIPE_WASM_ROOT_URL),
 ]) assert.equal(existsSync(fileURLToPath(resource)),true,resource.href);
});

test('el bundle local se importa como módulo ES y expone la API requerida',async()=>{
 const vision=await import(MEDIAPIPE_BUNDLE_URL.href);
 assert.equal(typeof vision.FilesetResolver.forVisionTasks,'function');
 assert.equal(typeof vision.PoseLandmarker.createFromOptions,'function');
});

test('informa que no hay persona cuando el resultado no contiene poses (caso sin persona)',()=>{
 assert.deepEqual(resumirDeteccion({landmarks:[]}),{status:'NO_PERSON',landmarks:[],visibleCore:0});
 assert.equal(resumirDeteccion({}).status,'NO_PERSON');
});

test('devuelve landmarks detectados válidos y conserva coordenadas normalizadas',()=>{
 const result=resumirDeteccion({landmarks:[pose()]});
 assert.equal(result.status,'DETECTED');
 assert.equal(result.landmarks.length,33);
 assert.deepEqual(result.landmarks[11],{index:11,x:11/40,y:11/40,visibility:0.9});
 assert.equal(result.visibleCore,4);
});

test('conserva las coordenadas 3D worldLandmarks de MediaPipe para el visor rotable',()=>{
 const world=pose().map((point,index)=>({...point,x:index/100,y:index/200,z:index/300}));
 const result=resumirDeteccion({landmarks:[pose()],worldLandmarks:[world]});
 assert.equal(result.worldLandmarks.length,33);
 assert.deepEqual(result.worldLandmarks[11],{index:11,x:.11,y:.055,z:11/300,visibility:.9});
});

test('reconstruye por simetría los miembros 3D ocluidos y los marca para trazo punteado',()=>{
 const visible=[
  {index:0,x:0,y:0,z:0,visibility:.95},
  {index:11,x:-.2,y:.2,z:0,visibility:.95},{index:13,x:-.3,y:0,z:0,visibility:.9},{index:15,x:-.35,y:-.2,z:0,visibility:.9},
  {index:23,x:-.15,y:-.2,z:0,visibility:.95},{index:25,x:-.15,y:-.55,z:0,visibility:.9},{index:27,x:-.15,y:-.9,z:0,visibility:.9},
  {index:12,x:.2,y:.2,z:0,visibility:.2},{index:14,x:.3,y:0,z:0,visibility:.2},{index:16,x:.35,y:-.2,z:0,visibility:.2},
  {index:24,x:.15,y:-.2,z:0,visibility:.2},{index:26,x:.15,y:-.55,z:0,visibility:.2},{index:28,x:.15,y:-.9,z:0,visibility:.2}
 ];
 const result=completarPosePorSimetria(visible),byIndex=new Map(result.map(point=>[point.index,point]));
 for(const index of [12,14,16,24,26,28])assert.equal(byIndex.get(index).reconstructed,true);
 assert.ok(byIndex.get(28).z>byIndex.get(27).z,'el lado reconstruido queda separado en profundidad');
 assert.ok(byIndex.get(28).visibility>=UMBRAL_VISIBILIDAD);
});

test('marca insuficiencia cuando faltan referencias visibles de hombro y cadera',()=>{
 const result=resumirDeteccion({landmarks:[pose({visible:index=>![12,23,24].includes(index)})]});
 assert.equal(result.status,'INSUFFICIENT');
 assert.equal(result.visibleCore,1);
 assert.ok(result.landmarks.length>=8);
});

test('marca insuficiencia cuando hay menos de ocho puntos visibles',()=>{
 const result=resumirDeteccion({landmarks:[pose({visible:index=>[11,12,23,24,0,1,2].includes(index)})]});
 assert.equal(result.status,'INSUFFICIENT');
 assert.equal(result.landmarks.length,7);
});

test('distingue pose detectada sin puntos visibles de ausencia de persona',()=>{
 const result=resumirDeteccion({landmarks:[pose({visible:()=>false})]});
 assert.equal(result.status,'INSUFFICIENT');
 assert.equal(result.landmarks.length,0);
});

test('omite puntos con visibilidad bajo el umbral o datos no finitos',()=>{
 const points=pose();
 points[0].visibility=0.49;
 points[1].x=Number.NaN;
 points[2].visibility=0.5;
 const result=resumirDeteccion({landmarks:[points]});
 assert.ok(!result.landmarks.some(point=>point.index===0||point.index===1));
 assert.ok(result.landmarks.some(point=>point.index===2));
 assert.ok(result.puntosNoVisibles.some(point=>point.index===0&&point.nombre==='nariz'&&point.estado==='BAJO_UMBRAL'&&point.visibilidad===0.49));
 assert.ok(result.puntosNoVisibles.some(point=>point.index===1&&point.estado==='SIN_COORDENADAS'));
 assert.equal(POSE_LANDMARK_NAMES.length,33);
});

test('proyecta coordenadas normalizadas al tamaño intrínseco del canvas',()=>{
 const calls=[];
 const context={clearRect:(...args)=>calls.push(['clearRect',...args]),beginPath:()=>{},arc:(...args)=>calls.push(['arc',...args]),fill:()=>{},stroke:()=>{}};
 const canvas={width:1200,height:800,getContext:()=>context};
 dibujarLandmarks(canvas,[{x:0.5,y:0.25}]);
 assert.deepEqual(calls.find(call=>call[0]==='arc'),['arc',600,200,5,0,Math.PI*2]);
});

test('la imagen y el canvas usan límites responsivos idénticos para mantener la superposición alineada',()=>{
 const html=readFileSync(new URL('../app/index.html',import.meta.url),'utf8');
 assert.match(html,/\.pose-stage img\{[^}]*max-width:100%[^}]*max-height:65vh/);
 assert.match(html,/\.pose-stage canvas\{[^}]*position:absolute[^}]*inset:0[^}]*width:100%[^}]*height:100%/);
 assert.match(html,/canvas\.width=image\.naturalWidth;canvas\.height=image\.naturalHeight/);
});

test('en una foto de perfil refleja el lado oculto respecto del plano del cuerpo, no de la cámara',()=>{
 // Persona de perfil mirando a la derecha: hombros y caderas separados en profundidad (z),
 // brazo izquierdo visible estirado hacia adelante (+x). El brazo derecho no se ve.
 const visible=[
  {index:11,x:0,y:.5,z:-.18,visibility:.95},{index:12,x:0,y:.5,z:.18,visibility:.6},
  {index:13,x:.25,y:.45,z:-.2,visibility:.9},{index:15,x:.5,y:.45,z:-.2,visibility:.9},
  {index:14,x:-.25,y:.45,z:.2,visibility:.1},{index:16,x:-.5,y:.45,z:.2,visibility:.1},
  {index:23,x:0,y:0,z:-.12,visibility:.9},{index:24,x:0,y:0,z:.12,visibility:.6}
 ];
 const byIndex=new Map(completarPosePorSimetria(visible).map(point=>[point.index,point]));
 assert.equal(byIndex.get(16).reconstructed,true);
 assert.ok(byIndex.get(16).x>.4,'el brazo oculto apunta hacia adelante, igual que el visible');
 assert.ok(byIndex.get(16).z>byIndex.get(15).z,'y queda del otro lado del cuerpo (más lejos de la cámara)');
});

test('de frente sigue reflejando de izquierda a derecha',()=>{
 const visible=[
  {index:11,x:-.2,y:.5,z:0,visibility:.95},{index:12,x:.2,y:.5,z:0,visibility:.95},
  {index:13,x:-.3,y:.25,z:0,visibility:.9},{index:14,x:.3,y:.25,z:0,visibility:.1}
 ];
 const byIndex=new Map(completarPosePorSimetria(visible).map(point=>[point.index,point]));
 assert.ok(Math.abs(byIndex.get(14).x-.3)<1e-9);
 assert.ok(Math.abs(byIndex.get(14).z)<1e-9);
});
