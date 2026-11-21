import {validarTrazabilidadLongitudinal} from './modules/evaluaciones.js';

const DB_NAME='ergonomia_multimetodo_casos';
const DB_VERSION=3;
const DRAFT_KEY='borrador-activo';
const LEGACY_KEY='ergonomia_multimetodo_mvp';

function cloneJson(value){return JSON.parse(JSON.stringify(value));}
function stateSnapshot(state){
  const snapshot=cloneJson(state);
  for(const evidence of snapshot.evidencias||[]){
    evidence.previewUrl='';
    delete evidence.archivoOriginal;
    delete evidence.archivoPreparado;
  }
  return snapshot;
}
function assetSnapshot(state){
  return (state.evidencias||[]).filter(e=>e.archivoOriginal instanceof Blob).map(e=>({
    id:e.id,
    evidenciaId:e.id,
    original:e.archivoOriginal,
    preparado:e.archivoPreparado instanceof Blob&&e.archivoPreparado!==e.archivoOriginal?e.archivoPreparado:null
  }));
}
function assetIds(state){return assetSnapshot(state).map(asset=>asset.id)}
function evidenceRequiresOriginal(evidence){
  const type=String(evidence?.tipo||'').trim().toLocaleLowerCase();
  return Boolean(evidence?.archivoNombre||evidence?.archivoSize||evidence?.mime||evidence?.previewUrl||['fotografía','fotografia','foto','video','documento'].includes(type));
}
function validateEvidenceFiles(state){
  if(!Array.isArray(state?.evidencias))throw new Error('El caso no contiene una lista de evidencias válida.');
  const ids=new Set();
  for(const evidence of state.evidencias){
    if(!evidence?.id||ids.has(evidence.id))throw new Error('El caso contiene una evidencia sin ID o con ID duplicado.');
    ids.add(evidence.id);
    if(evidenceRequiresOriginal(evidence)&&!(evidence.archivoOriginal instanceof Blob)){
      throw new Error('No se guardó el caso: falta el archivo original de la evidencia «'+String(evidence.archivoNombre||evidence.descripcion||evidence.id)+'». Volvé a asociar el original antes de guardar.');
    }
    if(evidence.archivoPreparado instanceof Blob&&!(evidence.archivoOriginal instanceof Blob)){
      throw new Error('No se guardó el caso: la evidencia «'+String(evidence.archivoNombre||evidence.descripcion||evidence.id)+'» conserva una versión preparada, pero no el archivo original.');
    }
  }
}
function missingStoredAssets(state,assets=[]){
  const available=new Set(assets.map(asset=>asset.evidenciaId));
  return (state?.evidencias||[]).filter(evidence=>evidenceRequiresOriginal(evidence)&&!available.has(evidence.id))
    .map(evidence=>evidence.archivoNombre||evidence.descripcion||evidence.id);
}
function mediaList(records,ids){
  const byId=new Map((records||[]).map(asset=>[asset.id,asset]));
  return (ids||[]).map(id=>byId.get(id)).filter(Boolean).map(({evidenciaId,original,preparado})=>({evidenciaId,original,preparado}));
}

export function crearPersistenciaCaso({indexedDB:factory=globalThis.indexedDB,localStorage:storage=globalThis.localStorage}={}){
  let dbPromise;
  function open(){
    if(!factory) return Promise.reject(new Error('Este navegador no ofrece IndexedDB. El caso sigue abierto, pero no puede guardarse localmente.'));
    if(!dbPromise) dbPromise=new Promise((resolve,reject)=>{
      let request;
      try{request=factory.open(DB_NAME,DB_VERSION)}catch(error){reject(error);return}
      request.onupgradeneeded=event=>{
        const db=request.result;
        if(!db.objectStoreNames.contains('drafts'))db.createObjectStore('drafts',{keyPath:'key'});
        if(!db.objectStoreNames.contains('cases'))db.createObjectStore('cases',{keyPath:'id'});
        if(!db.objectStoreNames.contains('media'))db.createObjectStore('media',{keyPath:'id'});
        if(!db.objectStoreNames.contains('imports'))db.createObjectStore('imports',{keyPath:'packageId'});
        const tx=request.transaction;
        if(event.oldVersion>0)for(const storeName of ['drafts','cases']){
          const store=tx.objectStore(storeName),all=store.getAll();
          all.onsuccess=()=>all.result.forEach(record=>{
            if(!Array.isArray(record.assets))return;
            const files=tx.objectStore('media');
            for(const asset of record.assets){if(asset?.evidenciaId&&asset.original)files.put({id:asset.evidenciaId,...asset})}
            record.assetIds=record.assets.map(asset=>asset?.evidenciaId).filter(Boolean);
            delete record.assets;
            store.put(record);
          });
        }
      };
      request.onsuccess=()=>{
        const db=request.result;
        db.onversionchange=()=>db.close();
        resolve(db);
      };
      request.onerror=()=>reject(request.error||new Error('No se pudo abrir la base local de casos.'));
      request.onblocked=()=>reject(new Error('La base local está abierta en otra pestaña. Cerrá las otras pestañas y reintentá.'));
    }).catch(error=>{dbPromise=null;throw error});
    return dbPromise;
  }
  function transact(db,stores,mode,action){
    return new Promise((resolve,reject)=>{
      let tx,result;
      try{tx=db.transaction(stores,mode);action(tx,value=>{result=value})}
      catch(error){try{tx?.abort()}catch{}reject(error);return}
      tx.oncomplete=()=>resolve(result);
      tx.onabort=()=>reject(tx.error||new Error('La transacción de almacenamiento local se interrumpió.'));
      tx.onerror=()=>{};
    });
  }
  async function read(store,key){
    const db=await open();
    return transact(db,[store],'readonly',(tx,set)=>{
      const request=tx.objectStore(store).get(key);
      request.onsuccess=()=>set(request.result);
      request.onerror=()=>{try{tx.abort()}catch{}};
    });
  }
  async function readWithMedia(store,key){
    const db=await open();
    return transact(db,[store,'media'],'readonly',(tx,set)=>{
      let record,media;const finish=()=>{if(record!==undefined&&media!==undefined)set(record?{...record,assets:mediaList(media,record.assetIds)}:null)};
      const item=tx.objectStore(store).get(key),files=tx.objectStore('media').getAll();
      item.onsuccess=()=>{record=item.result??null;finish()};
      files.onsuccess=()=>{media=files.result;finish()};
      item.onerror=files.onerror=()=>{try{tx.abort()}catch{}};
    });
  }
  async function writeRecord(store,record,assets=[],{allowHistoryReset=false}={}){
    const db=await open();
    return new Promise((resolve,reject)=>{
      let tx,validationError=null;
      try{tx=db.transaction(['drafts','cases','media'],'readwrite')}catch(error){reject(error);return}
      const target=tx.objectStore(store),mediaStore=tx.objectStore('media');
      const key=store==='cases'?record.id:record.key;
      const current=target.get(key);
      const abort=error=>{validationError=error;try{tx.abort()}catch{reject(error)}};
      current.onerror=()=>abort(current.error||new Error('No se pudo comprobar el historial guardado.'));
      current.onsuccess=()=>{
        const previous=current.result;
        if(!allowHistoryReset&&record.state){
          try{
            if(previous?.state?.id&&previous.state.id===record.state.id)validarTrazabilidadLongitudinal(previous.state,record.state);
            else validarTrazabilidadLongitudinal({},record.state,{allowLegacyImport:record.state.migratedFromSchemaVersion==='legacy'});
          }catch(error){abort(error);return}
        }
        try{
          target.put(record);
          for(const asset of assets)mediaStore.put(asset);
        }catch(error){abort(error);return}
        let drafts,cases;
        const collect=()=>{
          if(drafts===undefined||cases===undefined)return;
          const referenced=new Set();
          for(const item of [...drafts,...cases])for(const id of item.assetIds||[])referenced.add(id);
          const all=mediaStore.getAll();
          all.onsuccess=()=>{for(const asset of all.result)if(!referenced.has(asset.id))mediaStore.delete(asset.id)};
          all.onerror=()=>abort(all.error||new Error('No se pudo comprobar la referencia de los archivos.'));
        };
        const draftsRequest=tx.objectStore('drafts').getAll(),casesRequest=tx.objectStore('cases').getAll();
        draftsRequest.onsuccess=()=>{drafts=draftsRequest.result;collect()};
        casesRequest.onsuccess=()=>{cases=casesRequest.result;collect()};
        draftsRequest.onerror=casesRequest.onerror=()=>abort(new Error('No se pudo comprobar la referencia de los archivos.'));
      };
      tx.oncomplete=()=>resolve(true);
      tx.onabort=()=>reject(validationError||tx.error||new Error('La transacción de almacenamiento local se interrumpió.'));
      tx.onerror=()=>{};
    });
  }
  function recordFor(state,key){
    return {key,state:stateSnapshot(state),assetIds:assetIds(state),updatedAt:state.actualizadoEn||new Date().toISOString()};
  }
  async function saveDraft(state){
    if(!state?.id)throw new Error('El caso no tiene identificador y no se pudo guardar el borrador.');
    validateEvidenceFiles(state);
    return writeRecord('drafts',recordFor(state,DRAFT_KEY),assetSnapshot(state));
  }
  function readLegacy(){
    if(!storage)return null;
    try{return storage.getItem(LEGACY_KEY)}catch(error){throw new Error('No se pudo consultar el guardado anterior del navegador: '+error.message)}
  }
  function removeLegacy(){
    if(!storage)return null;
    try{storage.removeItem(LEGACY_KEY);return null}catch(error){return 'El borrador anterior ya se migró, pero no se pudo retirar su copia antigua de localStorage: '+error.message}
  }
  async function loadDraft(defaultState){
    const existing=await readWithMedia('drafts',DRAFT_KEY);
    if(existing){
      if(existing.discarded){const warning=removeLegacy();return {state:null,assets:[],migrated:false,warnings:warning?[warning]:[]}}
      const assets=existing.assets||[],missing=missingStoredAssets(existing.state,assets);
      const warnings=[...(existing.migrationWarnings||[])];
      if(missing.length&&!warnings.some(item=>item.includes(missing[0])))warnings.push('Faltan archivos originales en el almacenamiento local: '+missing.join(', ')+'. No guardes cambios hasta volver a asociarlos.');
      return {state:existing.state,assets,migrated:false,warnings};
    }
    const raw=readLegacy();
    if(!raw)return {state:null,assets:[],migrated:false,warnings:[]};
    let legacy;
    try{legacy=JSON.parse(raw)}catch(error){throw new Error('El guardado anterior está dañado y no se pudo recuperar: '+error.message)}
    const state={...cloneJson(defaultState),...legacy};
    state.id=state.id||crypto.randomUUID();
    state.creadoEn=state.creadoEn||new Date().toISOString();
    state.actualizadoEn=new Date().toISOString();
    const missing=[];
    for(const evidence of state.evidencias||[]){
      const hadFile=Boolean(evidence.archivoNombre||evidence.archivoSize||evidence.previewUrl);
      evidence.previewUrl='';
      delete evidence.archivoOriginal;delete evidence.archivoPreparado;
      if(hadFile){evidence.errorImportacion=true;missing.push(evidence.archivoNombre||evidence.descripcion||evidence.id)}
    }
    const warnings=[];
    if(missing.length)warnings.push('Se recuperaron los datos del caso, pero los archivos originales no estaban guardados y no pueden reconstruirse desde una URL blob: '+missing.join(', ')+'.');
    const migrated={...recordFor(state,DRAFT_KEY),legacyMigrated:true,migrationWarnings:warnings};
    await writeRecord('drafts',migrated,[]);
    if(!missing.length){
      const warning=removeLegacy();
      if(warning)warnings.push(warning);
    }else warnings.push('Se conservó la copia anterior de localStorage; no se eliminó porque faltan los binarios originales.');
    return {state:migrated.state,assets:[],migrated:true,warnings};
  }
  async function saveCase(state){
    if(!state?.id)throw new Error('El caso no tiene identificador y no se pudo guardar.');
    validateEvidenceFiles(state);
    const record={id:state.id,nombre:String(state.caso||'').trim(),tarea:String(state.tarea||'').trim(),creadoEn:state.creadoEn||new Date().toISOString(),actualizadoEn:new Date().toISOString(),state:stateSnapshot(state),assetIds:assetIds(state)};
    await writeRecord('cases',record,assetSnapshot(state));
    return {id:record.id,nombre:record.nombre,tarea:record.tarea,creadoEn:record.creadoEn,actualizadoEn:record.actualizadoEn};
  }
  async function importCase(state,assets,packageId,{mode='new'}={}){
    if(!state?.id||!Array.isArray(state.evidencias)||!Array.isArray(assets)||!packageId)throw new Error('El paquete no contiene un caso, medios o identificador válidos.');
    if(!['new','copy','replace'].includes(mode))throw new Error('El modo de importación no es válido.');
    const evidenceIds=new Set(state.evidencias.map(item=>item?.id));
    if(evidenceIds.has(undefined)||evidenceIds.size!==state.evidencias.length||assets.some(asset=>!evidenceIds.has(asset?.evidenciaId)||!(asset.original instanceof Blob)))throw new Error('Los archivos del paquete no corresponden a evidencias válidas.');
    const includedAssets=new Set(assets.map(asset=>asset.evidenciaId));
    const missingFiles=state.evidencias.filter(evidence=>evidenceRequiresOriginal(evidence)&&!includedAssets.has(evidence.id)).map(evidence=>evidence.archivoNombre||evidence.descripcion||evidence.id);
    if(missingFiles.length)throw new Error('No se importó el paquete porque faltan archivos originales: '+missingFiles.join(', ')+'.');
    const db=await open(),now=new Date().toISOString();
    const record={id:state.id,nombre:String(state.caso||'').trim(),tarea:String(state.tarea||'').trim(),creadoEn:state.creadoEn||now,actualizadoEn:state.actualizadoEn||now,state:stateSnapshot(state),assetIds:assets.map(asset=>asset.evidenciaId),importedPackageId:packageId};
    return transact(db,['cases','media','imports','drafts'],'readwrite',(tx,set)=>{
      const cases=tx.objectStore('cases'),media=tx.objectStore('media'),imports=tx.objectStore('imports');
      let receipt,existing,allMedia,drafts,allCases;
      const finish=()=>{
        if(receipt===undefined||existing===undefined||allMedia===undefined||drafts===undefined)return;
        if(receipt){set({status:'duplicate',id:receipt.caseId,importedAt:receipt.importedAt});return}
        try{validarTrazabilidadLongitudinal({},record.state,{allowLegacyImport:record.state.migratedFromSchemaVersion==='legacy'})}catch(error){set({status:'conflict',id:record.id,conflictType:'invalid-traceability',reason:error.message});return}
        if(existing&&mode!=='replace'){set({status:'conflict',id:existing.id,conflictType:'case-id'});return}
        if(existing&&mode==='replace'){
          try{validarTrazabilidadLongitudinal(existing.state||{},record.state,{allowLegacyImport:record.state.migratedFromSchemaVersion==='legacy'})}
          catch{set({status:'conflict',id:existing.id,conflictType:'history-regression'});return}
        }
        const draft=drafts.find(item=>item.key===DRAFT_KEY&&!item.discarded);
        const draftEvidenceIds=new Set([...(draft?.assetIds||[]),...(draft?.state?.evidencias||[]).map(item=>item?.id)]);
        const draftCollision=state.evidencias.find(item=>draftEvidenceIds.has(item.id));
        if(draftCollision){set({status:'conflict',id:existing?.id||null,conflictType:'active-draft-evidence-id',evidenciaId:draftCollision.id});return}
        const owned=new Set(existing?.assetIds||[]);
        const conflict=assets.find(asset=>allMedia.some(item=>item.id===asset.evidenciaId&&!owned.has(asset.evidenciaId)));
        if(conflict){set({status:'conflict',id:existing?.id||null,conflictType:'evidence-id',evidenciaId:conflict.evidenciaId});return}
        if(mode==='replace'&&!existing){set({status:'conflict',id:state.id,conflictType:'missing-update-target'});return}
        cases.put(record);
        for(const asset of assets)media.put({id:asset.evidenciaId,...asset});
        imports.put({packageId,caseId:record.id,mode,importedAt:now});
        let refs;
        const collect=()=>{
          if(allCases===undefined||drafts===undefined)return;
          refs=new Set([...allCases,...drafts].flatMap(item=>item.assetIds||[]));
          const all=media.getAll();
          all.onsuccess=()=>{for(const item of all.result)if(!refs.has(item.id))media.delete(item.id);set({status:'imported',id:record.id,mode,importedAt:now})};
          all.onerror=()=>{try{tx.abort()}catch{}};
        };
        const ca=cases.getAll();
        ca.onsuccess=()=>{allCases=ca.result;collect()};
        ca.onerror=()=>{try{tx.abort()}catch{}};
      };
      const r=imports.get(packageId),c=cases.get(state.id),m=media.getAll(),d=tx.objectStore('drafts').getAll();
      r.onsuccess=()=>{receipt=r.result??null;finish()};c.onsuccess=()=>{existing=c.result??null;finish()};m.onsuccess=()=>{allMedia=m.result;finish()};d.onsuccess=()=>{drafts=d.result;finish()};
      r.onerror=c.onerror=m.onerror=d.onerror=()=>{try{tx.abort()}catch{}};
    });
  }
  async function listCases(){
    const db=await open();
    return transact(db,['cases'],'readonly',(tx,set)=>{
      const request=tx.objectStore('cases').getAll();
      request.onsuccess=()=>set(request.result.map(({id,nombre,tarea,creadoEn,actualizadoEn})=>({id,nombre,tarea,creadoEn,actualizadoEn})).sort((a,b)=>b.actualizadoEn.localeCompare(a.actualizadoEn)));
      request.onerror=()=>{try{tx.abort()}catch{}};
    });
  }
  async function openCase(id){
    const record=await readWithMedia('cases',id);
    if(!record)throw new Error('No se encontró el caso guardado seleccionado.');
    const assets=record.assets||[];
    const draft={key:DRAFT_KEY,state:record.state,assetIds:assets.map(asset=>asset.evidenciaId),updatedAt:new Date().toISOString(),openedFrom:id};
    await writeRecord('drafts',draft,assets.map(asset=>({id:asset.evidenciaId,...asset})),{allowHistoryReset:true});
    const warnings=missingStoredAssets(record.state,record.assets||[]);
    return {state:record.state,assets:record.assets||[],migrated:false,warnings:warnings.length?['Faltan archivos originales del caso guardado: '+warnings.join(', ')+'. No guardes cambios hasta recuperarlos.']:[]};
  }
  async function discardDraft(confirmed=true){
    if(confirmed!==true)return false;
    await writeRecord('drafts',{key:DRAFT_KEY,discarded:true,assetIds:[],updatedAt:new Date().toISOString()},[]);
    return removeLegacy();
  }
  async function estimate(){
    try{
      const storageApi=globalThis.navigator?.storage;
      if(!storageApi?.estimate)return null;
      return await storageApi.estimate();
    }catch{return null}
  }
  return {loadDraft,saveDraft,saveCase,importCase,listCases,openCase,discardDraft,estimate};
}

export function mensajeErrorPersistencia(error){
  if(error?.name==='QuotaExceededError'||error?.cause?.name==='QuotaExceededError')return 'Se alcanzó la cuota de almacenamiento del navegador. Liberá espacio o quitá evidencias grandes; el último borrador confirmado se conserva.';
  return 'No se pudo guardar en este navegador. El último borrador confirmado se conserva. '+(error?.message||'Revisá el almacenamiento del sitio y reintentá.');
}
