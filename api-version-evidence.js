/* Manual read of existing Inspector IndexedDB, one readonly snapshot. */
(function(){
  'use strict';
  const $=id=>document.getElementById(id),read=$('api-read'),select=$('api-header'),download=$('api-download'),status=$('api-status'),quality=$('api-quality'),preview=$('api-preview');
  // Archive approved these permanent wire identifiers and manual download.
  const COMPANION_DOWNLOAD_APPROVED = true;
  const FINAL_CONTRACT='spicychat-api-version-research-companion-v1';
  const FINAL_STATUS='finalized';
  let sample=null,manifest=null,busy=false,companionBytes=null;
  const draftEl=$('api-draft'),companionDownload=$('api-companion-download'),companionStatus=$('api-companion-status');
  if(COMPANION_DOWNLOAD_APPROVED){
    $('api-companion-heading').textContent='Expanded API version evidence';
    companionDownload.hidden=false;
    companionStatus.textContent='Read retained evidence, review the aggregate, then download manually. Publication requires separate Archive review.';
  }
  function clearCompanion(){companionBytes=null;companionDownload.disabled=true;draftEl.textContent='';}
  function renderCompanion(draft,error){
    clearCompanion();
    if(!draft){draftEl.textContent=error||'Expanded evidence unavailable.';return;}
    try{
      const report=draft.finish(SCIRuntimeVersion.EXPORTER_VERSION);
      if(!COMPANION_DOWNLOAD_APPROVED){draftEl.textContent=JSON.stringify(report,null,2);return;}
      // Only these two approved wire labels differ from the draft. Revalidate
      // the final object and keep the exact returned UTF-8 bytes for download.
      const finalized={...report,contract:FINAL_CONTRACT,contractStatus:FINAL_STATUS};
      const bytes=SCIApiVersionDraft.serializeCompanion(finalized);
      draftEl.textContent=JSON.stringify(finalized,null,2);
      if(finalized.coverage.eligibleResponses>0){companionBytes=bytes;companionDownload.disabled=false;}
      else draftEl.textContent+='\nNo eligible responses; download disabled.';
    }catch(e){clearCompanion();draftEl.textContent=e.message;}
  }
  function reset(){clearCompanion();sample=null;manifest=null;select.replaceChildren(new Option('Read evidence first',''));select.disabled=true;download.disabled=true;quality.textContent='';preview.textContent='';}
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
      const result=collector.finish();
      renderCompanion(draft,draftError);
      return result;
    }finally{if(db)db.close();}
  }
  read.addEventListener('click',async e=>{
    if(!e.isTrusted||busy)return;busy=true;read.disabled=true;reset();status.textContent='Reading local recording…';
    try{sample=await snapshot();if(!sample.headerNames.length){quality.textContent=JSON.stringify(sample.stats,null,2);status.textContent='No approved version-header names observed in eligible retained responses. No v1 manifest produced.';return;}
      select.replaceChildren(...sample.headerNames.map(name=>new Option(name,name)));select.value=sample.headerNames.includes('x-api-version')?'x-api-version':sample.headerNames[0];select.disabled=false;render();
    }catch(_){reset();status.textContent='Could not read local evidence. No manifest produced.';}finally{busy=false;read.disabled=false;}
  });
  select.addEventListener('change',render);
  companionDownload.addEventListener('click',e=>{
    if(!COMPANION_DOWNLOAD_APPROVED||!e.isTrusted||busy||!companionBytes)return;
    const url=URL.createObjectURL(new Blob([companionBytes],{type:'application/json'}));
    const a=document.createElement('a');a.href=url;a.download='spicychat-api-version-research-companion-v1.json';
    try{a.click();}finally{setTimeout(()=>URL.revokeObjectURL(url),10000);}
  });
  download.addEventListener('click',e=>{
    if(!e.isTrusted||busy||!manifest)return;
    const url=URL.createObjectURL(new Blob([JSON.stringify(manifest,null,2)+'\n'],{type:'application/json'}));
    const a=document.createElement('a');a.href=url;a.download='spicychat-api-version-observations.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),10000);
  });
})();
