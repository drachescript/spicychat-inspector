/* Extension popup only. Explicit capture, preview, and separate local download. */
(function(){
  'use strict';
  const C=globalThis.SCIWebVersionCapture;
  const $=id=>document.getElementById(id);
  const route=$('webCaptureRoute'),state=$('webCaptureState'),includeApi=$('webCaptureApi');
  const capture=$('webCapturePreview'),download=$('webCaptureDownload'),preview=$('webCaptureJson'),status=$('webCaptureStatus');
  if(!C||!route||!state||!capture||!download||!preview||!status||!includeApi)return;
  let manifest=null,busy=false;
  for(const [el,values] of [[route,C.ROUTES],[state,C.STATES]])for(const value of values){
    const option=document.createElement('option');option.value=value;option.textContent=value.replace(/-/g,' ');el.appendChild(option);
  }
  function update(){capture.disabled=busy||!C.ROUTES.includes(route.value)||!C.STATES.includes(state.value);download.disabled=busy||!manifest;route.disabled=state.disabled=includeApi.disabled=busy;}
  function clear(){manifest=null;preview.hidden=true;preview.textContent='';status.textContent='';update();}
  for(const el of [route,state,includeApi])el.addEventListener('change',clear);
  capture.addEventListener('click',async event=>{
    if(!event.isTrusted||busy||capture.disabled)return;
    clear();busy=true;update();status.textContent='Capturing current page…';
    try {
      const [tab]=await chrome.tabs.query({active:true,currentWindow:true});
      if(!Number.isInteger(tab?.id)||tab.discarded||tab.status==='loading'||new URL(tab.url).origin!=='https://spicychat.ai')throw new Error('No eligible active tab.');
      const result=await chrome.tabs.sendMessage(tab.id,{type:'SCI_WEB_VERSION_CAPTURE',route:route.value,state:state.value,includeApi:includeApi.checked},{frameId:0});
      if(!result?.ok){status.textContent='Capture unavailable. Ensure this page has the current Inspector build, a valid app-version and no active test/worker session.';return;}
      if(!C.validate(result.manifest)||result.manifest.route!==route.value||result.manifest.state!==state.value||(!includeApi.checked&&result.manifest.apiEvidence.length))throw new Error('Invalid result.');
      manifest=result.manifest;
      preview.textContent=JSON.stringify(manifest,null,2);preview.hidden=false;
      status.textContent=`Captured ${manifest.version} at ${manifest.observedAt}. ${manifest.apiEvidence.length} API evidence tuples. ${manifest.structureTruncated?'Structure truncated. ':''}Review the JSON before downloading or sharing.`;
    }catch(_){status.textContent='Capture failed. Open the intended SpicyChat page with this Inspector build and retry manually.';}
    finally{busy=false;update();}
  });
  download.addEventListener('click',event=>{
    if(!event.isTrusted||busy||!manifest||!C.validate(manifest))return;
    const url=URL.createObjectURL(new Blob([JSON.stringify(manifest,null,2)+'\n'],{type:'application/json'}));
    const a=document.createElement('a');a.href=url;a.download='spicychat-web-capture.json';
    document.body.appendChild(a);a.click();a.remove();
    // Keep the object URL available long enough for the manual download to start.
    setTimeout(()=>URL.revokeObjectURL(url),30000);
    status.textContent='Download requested. Review locally before sharing with Archive.';
  });
  update();
})();
