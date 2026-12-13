export const MEDIAPIPE_VERSION='0.10.22-rc.20250304';
export const POSE_LANDMARKER_MODEL='../models/pose_landmarker_lite.task';
export const UMBRAL_VISIBILIDAD=0.5;
export const MIN_LANDMARKS_VISIBLES=8;
const ASSETS_ROOT=new URL(`../vendor/mediapipe/tasks-vision/${MEDIAPIPE_VERSION}/`,import.meta.url);
export const MEDIAPIPE_BUNDLE_URL=new URL('vision_bundle.mjs',ASSETS_ROOT);
export const MEDIAPIPE_WASM_ROOT_URL=new URL('wasm/',ASSETS_ROOT);
const CORE_LANDMARKS=[11,12,23,24];
export const POSE_LANDMARK_NAMES=Object.freeze([
 'nariz','ojo_izquierdo_interno','ojo_izquierdo','ojo_izquierdo_externo','ojo_derecho_interno','ojo_derecho','ojo_derecho_externo',
 'oreja_izquierda','oreja_derecha','boca_izquierda','boca_derecha','hombro_izquierdo','hombro_derecho','codo_izquierdo','codo_derecho',
 'muñeca_izquierda','muñeca_derecha','meñique_izquierdo','meñique_derecho','índice_izquierdo','índice_derecho','pulgar_izquierdo','pulgar_derecho',
 'cadera_izquierda','cadera_derecha','rodilla_izquierda','rodilla_derecha','tobillo_izquierdo','tobillo_derecho','talón_izquierdo','talón_derecho',
 'dedo_del_pie_izquierdo','dedo_del_pie_derecho'
]);
const MODEL_URL=new URL(POSE_LANDMARKER_MODEL,import.meta.url);
let detectorPromise;

async function crearDetector(){
 const vision=await import(MEDIAPIPE_BUNDLE_URL.href);
 const fileset=await vision.FilesetResolver.forVisionTasks(MEDIAPIPE_WASM_ROOT_URL.href);
 return vision.PoseLandmarker.createFromOptions(fileset,{
  baseOptions:{modelAssetPath:MODEL_URL.href,delegate:'CPU'},
  runningMode:'IMAGE',numPoses:1,
  minPoseDetectionConfidence:UMBRAL_VISIBILIDAD,
  minPosePresenceConfidence:UMBRAL_VISIBILIDAD,
  minTrackingConfidence:UMBRAL_VISIBILIDAD,
 });
}

export async function detectarPose(image){
 if(!image)throw new TypeError('Se requiere una imagen para detectar la pose.');
 detectorPromise??=crearDetector();
 try{return detectorDetect(await detectorPromise,image)}
 catch(error){detectorPromise=null;throw error}
}

function detectorDetect(detector,image){return detector.detect(image)}

export function resumirDeteccion(resultado,{umbral=UMBRAL_VISIBILIDAD}={}){
 const persona=Array.isArray(resultado?.landmarks)?resultado.landmarks[0]:null;
 if(!Array.isArray(persona)||persona.length===0)return {status:'NO_PERSON',landmarks:[],visibleCore:0};
 const worldPose=Array.isArray(resultado?.worldLandmarks)?resultado.worldLandmarks[0]:null;
 const worldLandmarks=Array.isArray(worldPose)?worldPose.map((point,index)=>({index,x:Number(point?.x),y:Number(point?.y),z:Number(point?.z),visibility:Number.isFinite(point?.visibility)?point.visibility:1})).filter(point=>Number.isFinite(point.x)&&Number.isFinite(point.y)&&Number.isFinite(point.z)):[];
 const landmarks=[];
 const puntosNoVisibles=[];
 for(let index=0;index<persona.length;index++){
  const point=persona[index];
  const visibility=Number(point?.visibility);
  const nombre=POSE_LANDMARK_NAMES[index]||`punto_${index}`;
  if(!Number.isFinite(point?.x)||!Number.isFinite(point?.y)||!Number.isFinite(visibility)||visibility<umbral){
   puntosNoVisibles.push({index,nombre,estado:Number.isFinite(point?.x)&&Number.isFinite(point?.y)?'BAJO_UMBRAL':'SIN_COORDENADAS',visibilidad:Number.isFinite(visibility)?visibility:null});
   continue;
  }
  landmarks.push({index,x:point.x,y:point.y,visibility});
 }
 const visibleIndices=new Set(landmarks.map(point=>point.index));
 const visibleCore=CORE_LANDMARKS.filter(index=>visibleIndices.has(index)).length;
 if(!landmarks.length)return {status:'INSUFFICIENT',landmarks:[],visibleCore,puntosNoVisibles,...(worldLandmarks.length?{worldLandmarks}:{})};
 const status=landmarks.length<MIN_LANDMARKS_VISIBLES||visibleCore<3?'INSUFFICIENT':'DETECTED';
 return {status,landmarks,visibleCore,puntosNoVisibles,...(worldLandmarks.length?{worldLandmarks}:{})};
}

/** Completa el miembro contralateral cuando sus puntos 3D están ocluidos. */
export function completarPosePorSimetria(points,{umbral=UMBRAL_VISIBILIDAD}={}){
 const visibles=(Array.isArray(points)?points:[]).filter(point=>Number.isInteger(point?.index)&&Number.isFinite(Number(point.x))&&Number.isFinite(Number(point.y))&&Number.isFinite(Number(point.z))&&(point.visibility===undefined||Number(point.visibility)>=umbral)).map(point=>({...point,x:Number(point.x),y:Number(point.y),z:Number(point.z)}));
 const byIndex=new Map(visibles.map(point=>[point.index,point]));
 const ys=visibles.map(point=>point.y),height=ys.length?Math.max(...ys)-Math.min(...ys):1;
 // Eje lateral del cuerpo (izquierda → derecha) a partir de un par visible de
 // hombros o caderas. El lado oculto se refleja respecto del plano medio del
 // cuerpo, no respecto de la cámara: en una foto de perfil ese plano queda casi
 // de frente a la cámara y reflejar en X mandaba el brazo o la pierna oculta
 // hacia el lado contrario. (Cambio hecho por Ivan con Claude — 13/12/2026.)
 let eje=null;
 for(const [a,b] of [[11,12],[23,24]]){
  if(!byIndex.has(a)||!byIndex.has(b))continue;
  const A=byIndex.get(a),B=byIndex.get(b),v={x:B.x-A.x,y:B.y-A.y,z:B.z-A.z},n=Math.hypot(v.x,v.y,v.z);
  if(n<1e-6)continue;
  eje={c:{x:(A.x+B.x)/2,y:(A.y+B.y)/2,z:(A.z+B.z)/2},u:{x:v.x/n,y:v.y/n,z:v.z/n},ancho:n};
  break;
 }
 // Sin ningún par visible (perfil puro): el lado oculto va detrás del visible.
 const separacion=Math.max(.12,height*.2),minimo=Math.max(.035,height*.045);
 const pairs=[[11,12],[13,14],[15,16],[17,18],[19,20],[21,22],[23,24],[25,26],[27,28],[29,30],[31,32]];
 for(const [left,right] of pairs){
  const hasLeft=byIndex.has(left),hasRight=byIndex.has(right);
  if(hasLeft===hasRight)continue;
  const sourceIndex=hasLeft?left:right,targetIndex=hasLeft?right:left,source=byIndex.get(sourceIndex);
  let destino;
  if(eje){
   const d=(source.x-eje.c.x)*eje.u.x+(source.y-eje.c.y)*eje.u.y+(source.z-eje.c.z)*eje.u.z;
   destino={x:source.x-2*d*eje.u.x,y:source.y-2*d*eje.u.y,z:source.z-2*d*eje.u.z};
   // Si el punto quedó sobre el plano medio, se separa hacia el lado que le corresponde.
   if(Math.abs(2*d)<minimo){const s=hasLeft?1:-1,k=Math.max(minimo,eje.ancho*.5);destino={x:source.x+s*k*eje.u.x,y:source.y+s*k*eje.u.y,z:source.z+s*k*eje.u.z}}
  }else destino={x:source.x,y:source.y,z:source.z+separacion};
  byIndex.set(targetIndex,{...source,index:targetIndex,...destino,visibility:1,reconstructed:true});
 }
 return [...byIndex.values()].sort((a,b)=>a.index-b.index);
}

export function dibujarLandmarks(canvas,landmarks,{radio=5,color='#00e5ff'}={}){
 if(!canvas||!Array.isArray(landmarks))throw new TypeError('Se requieren un canvas y una lista de puntos.');
 const context=canvas.getContext('2d');
 context.clearRect(0,0,canvas.width,canvas.height);
 context.fillStyle=color;
 context.strokeStyle='#082f49';
 context.lineWidth=Math.max(1,radio/2);
 for(const point of landmarks){
  const x=point.x*canvas.width,y=point.y*canvas.height;
  context.beginPath();context.arc(x,y,radio,0,Math.PI*2);context.fill();context.stroke();
 }
}
