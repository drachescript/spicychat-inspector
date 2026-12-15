/* Bounded observations only. No native requests, private labels, storage reads,
 * or model prompt reconstruction. Shared by content, report and local checker. */
(function(root){
  'use strict';
  const integer=(v,max=100000000)=>Number.isSafeInteger(v)&&v>=0&&v<=max?v:null;
  const duration=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=864000000?v:null;
  const num=s=>/^\d{1,9}(?:,\d{3})*$/.test(s)?integer(Number(s.replace(/,/g,''))):null;
  const one=(doc,selector)=>{const a=doc.querySelectorAll(selector);return a.length===1?a[0]:null;};
  const visible=el=>!!el&&el.getClientRects().length>0&&el.ownerDocument.defaultView.getComputedStyle(el).visibility==='visible';
  // Read only an exact, fixed native UI label and the explicitly QoL-owned
  // context meter. Never retain label text, journal content or actual IDs.
  function mounted(doc){
    const native=one(doc,'[data-testid="ModalGenerationSettings-Panel"] [data-translate-key="chat:modal.generationSettings.contextMemory.description"]');
    let nativeCapacity=null;
    if(visible(native)){const m=String(native.textContent||'').trim().match(/^Your current tier and model choice gives you access to ([\d,]{1,16}) tokens of memory[.!]?$/i);if(m){const n=num(m[1]);if(n>=512)nativeCapacity=n;}}
    const bar=one(doc,'#ds-context-window-warning'), label=bar?.querySelector('.ds-context-window-warning-text');
    let qol=null;
    if(visible(bar)&&visible(label)){
      const text=String(label.textContent||'').slice(0,300);
      const m=text.match(/^Context (\d{1,3})%(?: full)? \((~?)([\d,]{1,16}) \/ ([\d,]{1,16}) tokens; (local estimate|captured prompt usage \+ output reserve)(; native displayed capacity)?\)\.(?: Older RP messages may start dropping from the model context\.)?$/);
      if(m){const pct=integer(+m[1],100),used=num(m[3]),limit=num(m[4]),source=m[5]==='local estimate'?'local-estimate':'reported-prompt-plus-reserve';if(pct!==null&&used!==null&&limit>=512&&used<=limit&&((source==='local-estimate'&&m[2]==='~'&&bar.dataset.source==='estimate')||(source==='reported-prompt-plus-reserve'&&!m[2]&&bar.dataset.source==='api')))qol={used,limit,percent:pct,usageSource:source,capacitySource:m[6]?'native-display-reported-by-qol':'generation-or-manual-unknown'};}
    }
    const clock=one(doc,'[data-testid="RulebookMeterPanelCard-story-clock"] [data-testid="RulebookMeterPanelCard-ClockLabel"]');
    let storyClock=null;
    if(visible(clock)){const m=String(clock.textContent||'').trim().match(/^Day (\d{1,8})\s*[·•]\s*(\d{1,2}):(\d{2})$/i);if(m&&+m[1]>=1&&+m[2]<=23&&+m[3]<=59)storyClock={day:+m[1],hour:+m[2],minute:+m[3]};}
    // Only explicitly identified Story Moments card. Other journal meters are
    // not assumed to be Story Moments. Mounted entries are never full history.
    const journals=doc.querySelectorAll('[id="rulebook-panel-card-story-moments"] [data-testid="JournalTimeline"], [data-testid="RulebookMeterPanelCard-story-moments"] [data-testid="JournalTimeline"]');
    let storyMoments=null;
    if(journals.length===1&&visible(journals[0])){const n=journals[0].querySelectorAll('[data-testid="JournalTimeline-Entry"]').length;storyMoments={mountedEntries:Math.min(n,1000),truncated:n>1000,historyComplete:null};}
    return nativeCapacity!==null||qol||storyClock||storyMoments?{nativeCapacity,qol,storyClock,storyMoments}:null;
  }
  function project(v){
    if(!v||typeof v!=='object')return null;
    const nativeCapacity=integer(v.nativeCapacity)>=512?integer(v.nativeCapacity):null;
    const q=v.qol;let qol=null;
    if(q&&integer(q.used)!==null&&integer(q.limit)>=512&&q.used<=q.limit&&integer(q.percent,100)!==null&&['local-estimate','reported-prompt-plus-reserve'].includes(q.usageSource)&&['native-display-reported-by-qol','generation-or-manual-unknown'].includes(q.capacitySource))qol={used:q.used,limit:q.limit,percent:q.percent,usageSource:q.usageSource,capacitySource:q.capacitySource};
    const c=v.storyClock;let storyClock=null;if(c&&integer(c.day)>=1&&integer(c.hour,23)!==null&&integer(c.minute,59)!==null)storyClock={day:c.day,hour:c.hour,minute:c.minute};
    const m=v.storyMoments;let storyMoments=null;if(m&&integer(m.mountedEntries,1000)!==null&&typeof m.truncated==='boolean')storyMoments={mountedEntries:m.mountedEntries,truncated:m.truncated,historyComplete:null};
    return nativeCapacity!==null||qol||storyClock||storyMoments?{nativeCapacity,qol,storyClock,storyMoments}:null;
  }
  const COUNTERS=['generationMetadataAccepted','generationMetadataModelBearing','generationMetadataEvicted','generationMetadataSaveFailures'];
  function counters(e){
    if(e?.type!=='qol'||e.subtype!=='metrics')return null;
    const p=e.payload||{},v=p.counters?.chat??p.runtimeCounters?.chat??p.runtime?.chat??p.chat;
    if(!v||typeof v!=='object')return null;
    const out={};for(const k of COUNTERS){const n=integer(v[k]);if(n!==null)out[k]=n;}
    return Object.keys(out).length?out:null;
  }
  function storage(e){
    if(e?.type!=='qol'||e.subtype==='trace-aggregate')return null;
    const p=e.payload||{},key=e.storageKey??p.storageKey??p.key;
    if(key!=='messageGenerationMetadata')return null;
    if(e.category!=='storage'&&!/^storage(?:[-_:]|$)/.test(e.subtype||'')&&!/^storage(?:[-_:]|$)/.test(e.operation||''))return null;
    const action=/\b(?:read|get)\b/i.test(`${e.subtype} ${e.operation}`)?'read':/\b(?:write|set|put|flush)\b/i.test(`${e.subtype} ${e.operation}`)?'write':'unknown';
    const outcome=e.outcome??p.outcome;
    return {action,durationMs:duration(e.durationMs??p.durationMs),outcome:['failed','error'].includes(outcome)||p.ok===false?'failed':['completed','success','ok'].includes(outcome)||p.ok===true?'reported-success':'unknown'};
  }
  function report(events){
    let capacitySamples=0,qolEstimateSamples=0,qolPromptSamples=0,clockSamples=0,momentSamples=0;
    let latestCapacity=null,latestClock=null,latestMoments=null,latestQol=null,latestCounters=null,latestCountersAt=-1;
    const storageRows=[],ts=e=>Number.isFinite(e.ts)?e.ts:0;
    for(const e of events){
      if(e.type==='performance'&&e.subtype==='page-pressure'){
        const p=project(e.generationResearch);if(p){const at=ts(e),newer=x=>!x||at>=x.observedAt;
          if(p.nativeCapacity!==null){capacitySamples++;if(newer(latestCapacity))latestCapacity={observedAt:at,tokens:p.nativeCapacity};}
          if(p.qol){if(p.qol.usageSource==='local-estimate')qolEstimateSamples++;else qolPromptSamples++;if(newer(latestQol))latestQol={observedAt:at,...p.qol};}
          if(p.storyClock){clockSamples++;if(newer(latestClock))latestClock={observedAt:at,...p.storyClock};}
          if(p.storyMoments){momentSamples++;if(newer(latestMoments))latestMoments={observedAt:at,...p.storyMoments};}
        }
      }
      const c=counters(e);if(c&&ts(e)>=latestCountersAt){latestCounters=c;latestCountersAt=ts(e);}
      const s=storage(e);if(s)storageRows.push(s);
    }
    const timed=storageRows.filter(r=>r.durationMs!==null);const total=timed.reduce((n,r)=>n+r.durationMs,0);
    return {metadataStorage:{observedMarkers:storageRows.length||null,readMarkers:storageRows.length?storageRows.filter(r=>r.action==='read').length:null,writeMarkers:storageRows.length?storageRows.filter(r=>r.action==='write').length:null,failedMarkers:storageRows.length?storageRows.filter(r=>r.outcome==='failed').length:null,unknownOutcomes:storageRows.length?storageRows.filter(r=>r.outcome==='unknown').length:null,timedMarkers:timed.length||null,totalWallMs:timed.length?total:null,meanWallMs:timed.length?total/timed.length:null,maxWallMs:timed.length?timed.reduce((n,r)=>Math.max(n,r.durationMs),0):null,latestReportedCounters:latestCounters,latestCountersAt:latestCountersAt<0?null:latestCountersAt,note:'Only explicit exact-key storage events; multi-key timing and background patch writes may be unavailable. Latest counters are one observation, not additive or account-wide.'},context:{nativeCapacitySamples:capacitySamples,qolEstimateSamples,qolPromptSamples,latestNativeCapacity:latestCapacity,latestQolMeter:latestQol,note:'Last displayed capacity is not current allocation. QoL meter is a local estimate or captured prompt plus output reserve, not final context usage; no model allocation inferred.'},story:{clockSamples,momentSamples,latestClock,latestMoments,note:'Foreground mounted native HUD observations only. No hidden state, journal text, history completeness, persistence, or progression inferred.'}};
  }
  const collections=['generations','actions'];
  const statuses=['complete','partial','unavailable'];
  function coverage(doc,pages){
    if(doc?.format!=='dsq-research-local-observations-v1'||integer(doc.capturedThrough,8640000000000000)===null||!['verified-account-wide-local-observations','unverified-account-no-observations'].includes(doc.scope)||doc.consistency!=='paged-local-read-not-atomic'||doc.nativeHistoryModels!=='not-inferred')throw Error('Unsupported coverage metadata.');
    const output={capturedThrough:doc.capturedThrough,scope:doc.scope,consistency:doc.consistency,collections:{},nativeHistoryModels:'not-inferred'};
    for(const name of collections){const c=doc.collections?.[name];if(!c||!statuses.includes(c.status)||integer(c.rows)===null||integer(c.pages,100000)===null||((c.rows===0)!==(c.pages===0))||(c.rows<c.pages||c.rows>c.pages*500)||(c.status==='unavailable'&&c.pages!==0))throw Error('Invalid collection coverage.');
      const entries=pages.filter(p=>p.collection===name),unique=new Map();let invalid=0,duplicates=0;
      for(const p of entries){if(p.capturedThrough!==doc.capturedThrough||integer(p.page,100000)===null||p.page<1||p.page>c.pages||integer(p.rows,500)===null||p.rows===0){invalid++;continue;}if(unique.has(p.page)){duplicates++;continue;}unique.set(p.page,p.rows);}
      const observedRows=[...unique.values()].reduce((a,b)=>a+b,0),observedPages=unique.size;
      output.collections[name]={reportedStatus:c.status,reportedRows:c.rows,reportedPages:c.pages,selectedValidPages:observedPages,selectedRows:observedRows,duplicatePages:duplicates,invalidPages:invalid,missingReportedPages:c.pages-observedPages,verification:invalid||duplicates||observedRows>c.rows||(observedPages===c.pages&&observedRows!==c.rows)?'mismatch':observedPages===c.pages?'reported-counts-match':'selected-pages-incomplete'};
    }
    output.note='Checks selected sidecar counts and page ordinals against coverage metadata, not ZIP CRC, identity, row content, native history completeness or actual model usage. Complete means retained local observations were exported; reads were non-atomic.';return output;
  }
  function pageSummary(doc){if(doc?.format!=='dsq-research-local-observation-page-v1'||!collections.includes(doc.collection)||integer(doc.page,100000)===null||integer(doc.capturedThrough,8640000000000000)===null||!Array.isArray(doc.rows)||doc.rows.length>500)throw Error('Invalid observation page.');return {collection:doc.collection,page:doc.page,capturedThrough:doc.capturedThrough,rows:doc.rows.length};}
  root.SCIGenerationResearch=Object.freeze({mounted,project,counters,storage,report,coverage,pageSummary});
})(globalThis);

/* QoL protocol-v2 route evidence. Shared by receipt and report; no DOM reads,
 * storage, requests, or timers. Only fixed route/step labels and numeric data. */
(function(root){
  'use strict';
  const own=(o,k)=>Object.prototype.hasOwnProperty.call(o||{},k);
  const obj=x=>x&&typeof x==='object'&&!Array.isArray(x);
  const num=x=>typeof x==='number'&&Number.isFinite(x)&&x>=0&&x<=1e12?x:null;
  const int=x=>Number.isSafeInteger(x)&&x>=0&&x<=1e9?x:null;
  const routes=new Set(['home','chat','chats','creator','chatbot','discover','favorites','personas','lorebooks','rulebooks','my-chatbots','my-lorebooks','my-rulebooks','create','account','other','favorite-bots','recommendations','lorebook','lorebook-editor','rulebook','rulebook-editor','discovery','story','stories']);
  // Static feature labels from the measured QoL runtime; unknown labels are
  // counted but not exported, since arbitrary keys can contain private text.
  const steps=new Set(['accessibility','performance mode','chat width','chat top bar','chat UI','mobile chat layout','composer','chat tags','chat backgrounds','chat backgrounds refresh','card hiding','card hiding settled','card collection','card normalization','card normalization yield wait','card filtering','card filtering yield wait','card block buttons','creator favorite buttons','premium cleanup','sidebar','top bar','bot archive profile capture','archive chat freshness storage read awaited wall','archive chat existing character lookup awaited wall','archive chat storage read awaited wall','archive chat storage write awaited wall','archive profile storage write awaited wall','archive chat refresh','message options','failed message helper','auto images','persona page','personas','persona editor capture','tag template button','message removal draft guard','saved chat actions cleanup','critical pass','critical full pass','slow pass','message lane','pagination tools','animation controls','card hide safety recovery','mark current chat opened','Android app controls','notifications','advert banners','model selector','OOC','chat export','listing refill','bot name expander','public lorebook blocking/history','my creations backup']);
  function routeScope(raw,group,onReject){
    const reject=(reason,evidence=null)=>{if(typeof onReject==='function')onReject(reason,evidence);return null;};
    if(raw==null||raw==='[REDACTED]'||raw==='[MAX_DEPTH]'||raw?.redacted===true)return reject('scope-unavailable');
    if(!obj(raw))return reject('invalid-scope-shape');
    if(raw.schema!==1)return reject('unsupported-schema');
    if(int(raw.reset)===null||num(raw.documentAgeMs)===null)return reject('invalid-reset-or-age');
    if(!Array.isArray(raw.visits)||raw.visits.length<1||raw.visits.length>12)return reject('invalid-visit-array');
    let doc=int(raw.documentGroup);
    if(doc===null&&typeof group==='function'&&typeof raw.document==='string'&&raw.document.length>0&&raw.document.length<=160)doc=int(group(raw.document));
    if(doc===null||doc===0)return reject('document-group-unavailable');
    const visits=[];let last=0;
    for(const v of raw.visits){
      if(!obj(v)||int(v.visit)===null||v.visit<=last)return reject('invalid-visit-sequence');
      if(!routes.has(v.route))return reject('unknown-route-family');
      if(num(v.elapsedMs)===null||v.elapsedMs>raw.documentAgeMs+2)return reject('invalid-visit-duration');
      last=v.visit;const out={visit:v.visit,route:v.route==='favorite-bots'?'favorites':v.route==='lorebook'?'lorebook-editor':v.route==='rulebook'?'rulebook-editor':v.route==='discovery'?'discover':v.route,elapsedMs:v.elapsedMs};
      for(const k of ['count','overlap','syncOverlap','inputCount'])if(own(v,k)){const x=int(v[k]);if(x===null)return reject('invalid-visit-counter');out[k]=x;}
      for(const k of ['totalMs','maxMs','worstInputMs'])if(own(v,k)){const x=num(v[k]);if(x===null)return reject('invalid-visit-counter');out[k]=x;}
      const reason=counterRelationship(out);if(reason)return reject(reason,rejectionDetail(out,reason));
      // The current producer sanitizer can omit the nested steps object. Keep
      // that distinct from a valid measured empty object, not zero work.
      if(obj(v.steps)){
        out.steps={};let omitted=int(v.omittedStepLabels)??0;const entries=Object.entries(v.steps);
        for(const [k,x] of entries.slice(0,128)){
          if(!steps.has(k)||!obj(x)||int(x.calls)===null||num(x.totalWallMs)===null||num(x.maxWallMs)===null||x.maxWallMs>x.totalWallMs+0.1){omitted++;continue;}
          out.steps[k]={calls:x.calls,totalWallMs:x.totalWallMs,maxWallMs:x.maxWallMs};
        }
        out.omittedStepLabels=omitted+Math.max(0,entries.length-128);
      }
      visits.push(out);
    }
    return {schema:1,documentGroup:doc,documentAgeMs:raw.documentAgeMs,reset:raw.reset,visits};
  }
  function counterRelationship(v){
    if(v.count!==undefined&&v.overlap>v.count)return 'overlap-exceeds-task-count';
    if(v.count!==undefined&&v.syncOverlap>v.count)return 'sync-overlap-exceeds-task-count';
    if(v.overlap!==undefined&&v.syncOverlap>v.overlap)return 'sync-overlap-exceeds-overlap';
    if(v.totalMs!==undefined&&v.maxMs>v.totalMs)return 'max-task-exceeds-total';
    return null;
  }
  function rejectionDetail(v,reason){
    if(!obj(v)||!routes.has(v.route)||int(v.visit)===null||v.visit===0)return null;
    const out={visit:v.visit,route:v.route};
    for(const k of ['count','overlap','syncOverlap'])if(own(v,k)){if(int(v[k])===null)return null;out[k]=v[k];}
    for(const k of ['totalMs','maxMs'])if(own(v,k)){if(num(v[k])===null)return null;out[k]=v[k];}
    return counterRelationship(out)===reason&&reason!==null?out:null;
  }
  const rejectionReasons=new Set(['scope-unavailable','invalid-scope-shape','unsupported-schema','invalid-reset-or-age','invalid-visit-array','document-group-unavailable','invalid-visit-sequence','unknown-route-family','invalid-visit-duration','invalid-visit-counter','inconsistent-visit-counters','overlap-exceeds-task-count','sync-overlap-exceeds-task-count','sync-overlap-exceeds-overlap','max-task-exceeds-total','unavailable-before-report','conflicting-projection']);
  const rejectionReason=v=>rejectionReasons.has(v)?v:null;
  root.SCIQolScope=Object.freeze({routeScope,rejectionReason,rejectionDetail});
})(globalThis);

/* Counter performance wire projection: sampled wall time, never CPU or a receipt. */
(function(root){
  const count=v=>Number.isSafeInteger(v)&&v>=0&&v<=1e8?v:null;
  const stamp=v=>Number.isSafeInteger(v)&&v>=946684800000&&v<=4102444800000?v:null;
  const ms=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=86400000?v:null;
  const keys=['dom','history','rpc','storageRead','storageWrite'];
  const delivery=v=>['posted-unverified','not-recording','verified','not-posted','failed','unavailable'].includes(v)?v:null;
  function project(v){if(!v||typeof v!=='object'||Array.isArray(v))return null;const out={};
    for(const k of ['mountedMessages','domNodes','recentLongTaskCount',...keys.map(k=>k+'Count')]){const x=count(v[k]);if(x!==null)out[k]=x;}
    for(const k of ['recentLongTaskMs','recentLongTaskWorstMs',...keys.flatMap(k=>[k+'TotalMs',k+'WorstMs'])]){const x=ms(v[k]);if(x!==null)out[k]=x;}
    if(Number.isSafeInteger(v.heapUsedBytes)&&v.heapUsedBytes>=0&&v.heapUsedBytes<=64*1024**3)out.heapUsedBytes=v.heapUsedBytes;
    if(stamp(v.domSampleAt)!==null)out.domSampleAt=v.domSampleAt;
    for(const k of ['hidden','focused'])if(typeof v[k]==='boolean')out[k]=v[k];
    return Object.keys(out).length?out:null;
  }
  function sample(v){if(!v||typeof v!=='object')return null;const out={};const p=project(v.performance);if(p)out.performance=p;
    if(stamp(v.cooldownDeadline)!==null)out.cooldownDeadline=v.cooldownDeadline;
    const d=delivery(v.delivery);if(d)out.delivery=d;
    return Object.keys(out).length?out:null;
  }
  root.SCICounterSample=Object.freeze({project,sample,stamp,delivery});
})(globalThis);
