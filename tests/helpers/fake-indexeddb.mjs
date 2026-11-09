const copy=value=>value===undefined?undefined:structuredClone(value);

class FakeRequest{}
class FakeTransaction{
  constructor(db,names,mode){
    this.db=db;this.names=names;this.mode=mode;this.pending=0;this.aborted=false;this.completed=false;
    this.working=new Map();
    for(const name of names){const store=db.stores.get(name);this.working.set(name,mode==='readwrite'?new Map([...store].map(([k,v])=>[k,copy(v)])):store)}
    queueMicrotask(()=>this.finishIfReady());
  }
  objectStore(name){
    if(!this.working.has(name))throw new Error('Object store no incluido en la transacción: '+name);
    const values=this.working.get(name);
    const request=operation=>{
      const req=new FakeRequest();this.pending++;
      queueMicrotask(()=>{
        if(this.aborted)return;
        try{
          req.result=operation(values);
          req.onsuccess?.({target:req});
          this.pending--;this.finishIfReady();
        }catch(error){req.error=error;req.onerror?.({target:req});this.abort(error)}
      });
      return req;
    };
    return {
      get:key=>request(store=>copy(store.get(key))),
      getAll:()=>request(store=>[...store.values()].map(copy)),
      put:record=>request(store=>{
        if(this.mode!=='readwrite')throw new Error('Transacción de solo lectura.');
        if(this.db.factory.failNextWrite&&(!this.db.factory.failStore||this.db.factory.failStore===name)){this.db.factory.failNextWrite=false;this.db.factory.failStore=null;throw new DOMException('Quota exceeded','QuotaExceededError')}
        const key=this.db.keyPaths.get(name)?record[this.db.keyPaths.get(name)]:record.key;
        store.set(key,copy(record));return key;
      }),
      delete:key=>request(store=>{if(this.mode!=='readwrite')throw new Error('Transacción de solo lectura.');store.delete(key)})
    };
  }
  abort(error){if(this.aborted||this.completed)return;this.aborted=true;this.error=error||new Error('Abort');queueMicrotask(()=>this.onabort?.({target:this}))}
  finishIfReady(){
    if(this.aborted||this.completed||this.pending)return;
    this.completed=true;
    if(this.mode==='readwrite')for(const [name,records] of this.working)this.db.stores.set(name,records);
    queueMicrotask(()=>this.oncomplete?.({target:this}));
  }
}

class FakeDatabase{
  constructor(factory){this.factory=factory;this.stores=new Map();this.keyPaths=new Map();this.objectStoreNames={contains:name=>this.stores.has(name)}}
  createObjectStore(name,options={}){this.stores.set(name,new Map());this.keyPaths.set(name,options.keyPath);return {name}}
  transaction(names,mode){return new FakeTransaction(this,Array.isArray(names)?names:[names],mode)}
  close(){}
}

export class FakeIndexedDB{
  constructor(){this.databases=new Map();this.failNextWrite=false;this.failStore=null}
  open(name,version){
    const req=new FakeRequest();
    queueMicrotask(()=>{
      let db=this.databases.get(name),upgrade=!db;
      if(!db){db=new FakeDatabase(this);this.databases.set(name,db)}
      req.result=db;
      if(upgrade){req.onupgradeneeded?.({target:req,oldVersion:0,newVersion:version})}
      req.onsuccess?.({target:req});
    });
    return req;
  }
}
