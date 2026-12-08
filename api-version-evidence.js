/* Manual read of existing Inspector IndexedDB, one readonly snapshot. */
(function(){
  'use strict';
  const $=id=>document.getElementById(id),read=$('api-read'),select=$('api-header'),download=$('api-download'),status=$('api-status'),quality=$('api-quality'),preview=$('api-preview');
  let sample=null,manifest=null,busy=false;
  const draftEl=$('api-draft');
  function reset(){draftEl.textContent='';sample=null;manifest=null;select.replaceChildren(new Option('Read evidence first',''));select.disabled=true;download.disabled=true;quality.textContent='';preview.textContent='';}
  function render(){
    manifest=null;download.disabled=true;preview.textContent='';
    if(!sample||!select.value)return;
    const result=SCIApiVersions.aggregate(sample,select.value);
    quality.textContent=JSON.stringify(result.local,null,2);
    manifest=result.manifest;
    if(manifest){preview.textContent=JSON.stringify(manifest,null,2);download.disabled=false;status.textContent=`${manifest.headerBearingResponses.toLocaleString()} valid header-bearing responses of ${manifest.eligibleResponses.toLocaleString()} distinct eligible retained responses. Review before downloading.`;}
    else status.textContent=result.reason;
  }
  async function snapshot(){
    let db;
    try{
      db=await new Promise((resolve,reject)=>{
        const req=indexedDB.open('spicychat-inspector');
        // Do not create a database or change its schema for this export.
        req.onupgradeneeded=()=>{req.transaction.abort();};
        req.onerror=()=>reject(new Error('Inspector recording database unavailable.'));
        req.onsuccess=()=>resolve(req.result);
      });
      const collector=SCIApiVersions.createCollector();
      let draft=SCIApiVersionDraft.createCollector(),draftError=null;
      await new Promise((resolve,reject)=>{
        const tx=db.transaction('events','readonly'),store=tx.objectStore('events');
        let error=null,scanned=0;
        // The existing type index avoids touching unrelated private records.
        // A single readonly transaction gives a consistent evidence snapshot.
        const indexed=store.indexNames.contains('type');
        const requests=indexed?['network','lifecycle'].map(type=>store.index('type').openCursor(IDBKeyRange.only(type))):[store.openCursor()];
        for(const request of requests){
          request.onsuccess=()=>{
            try{const cursor=request.result;if(!cursor)return;collector.add(cursor.value);if(draft)try{draft.add(cursor.value);}catch(e){draftError=e.message;draft=null;}if(++scanned%2000===0)status.textContent=`Reading ${scanned.toLocaleString()} relevant retained records…`;cursor.continue();}
            catch(e){error=e;tx.abort();}
          };
          request.onerror=()=>reject(new Error('Could not read retained evidence.'));
        }
        tx.oncomplete=resolve;tx.onabort=tx.onerror=()=>reject(error||new Error('Retained evidence read interrupted.'));
      });
      try{draftEl.textContent=draft?JSON.stringify(draft.finish(SCIRuntimeVersion.EXPORTER_VERSION),null,2):draftError;}catch(e){draftEl.textContent=e.message;}
      return collector.finish();
    }finally{if(db)db.close();}
  }
  read.addEventListener('click',async e=>{
    if(!e.isTrusted||busy)return;busy=true;read.disabled=true;reset();status.textContent='Reading local recording…';
    try{sample=await snapshot();if(!sample.headerNames.length){quality.textContent=JSON.stringify(sample.stats,null,2);status.textContent='No approved version-header names observed in eligible retained responses. Nothing exported.';return;}
      select.replaceChildren(...sample.headerNames.map(name=>new Option(name,name)));select.value=sample.headerNames.includes('x-api-version')?'x-api-version':sample.headerNames[0];select.disabled=false;render();
    }catch(_){reset();status.textContent='Could not read local evidence. No manifest produced.';}finally{busy=false;read.disabled=false;}
  });
  select.addEventListener('change',render);
  download.addEventListener('click',e=>{
    if(!e.isTrusted||busy||!manifest)return;
    const url=URL.createObjectURL(new Blob([JSON.stringify(manifest,null,2)+'\n'],{type:'application/json'}));
    const a=document.createElement('a');a.href=url;a.download='spicychat-api-version-observations.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),10000);
  });
})();
