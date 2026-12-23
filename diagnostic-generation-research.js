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
    if(raw==null||raw==='[REDACTED]'||raw==='[MAX_DEPTH]'||raw?.redacted===true)return reject('scope-unavailable',{availability:raw===null?'null':raw===undefined?'undefined':raw==='[MAX_DEPTH]'?'depth-limited':'redacted'});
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
    if(reason==='scope-unavailable')return ['null','undefined','depth-limited','redacted'].includes(v?.availability)?{availability:v.availability}:null;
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
    return Object.entries(out).some(([k,v])=>k!=='domSampleAt'&&typeof v==='number')?out:null;
  }
  function sample(v){if(!v||typeof v!=='object')return null;const out={};const p=project(v.performance);if(p)out.performance=p;
    if(stamp(v.cooldownDeadline)!==null)out.cooldownDeadline=v.cooldownDeadline;
    const d=delivery(v.delivery);if(d)out.delivery=d;
    if(['numeric-fields-retained','present-no-valid-fields','not-supplied'].includes(v.measurementEnvelope)&&((v.measurementEnvelope==='numeric-fields-retained')===!!p))out.measurementEnvelope=v.measurementEnvelope;
    return Object.keys(out).length?out:null;
  }
  function wire(v){
    if(!v||typeof v!=='object'||Array.isArray(v))return null;
    const out=sample(v)||{};
    out.measurementEnvelope=Object.hasOwn(v,'performance')?(out.performance?'numeric-fields-retained':'present-no-valid-fields'):'not-supplied';
    return out;
  }
  root.SCICounterSample=Object.freeze({project,sample,wire,stamp,delivery});
})(globalThis);

/* S.AI Toolkit: passive evidence in the existing generation research stream.
 * Only fixed field labels, UUIDs and technical metadata leave the observer.
 * No Toolkit storage access, event injection, or independent polling. */
(function(root){
  'use strict';
  const UUID=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
  const id=v=>typeof v==='string'&&UUID.test(v)?v.toLowerCase():null;
  const obj=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
  const own=(v,k)=>obj(v)&&Object.hasOwn(v,k);
  const parse=v=>{if(obj(v))return v;if(typeof v==='string'&&v.length<=65536){try{const p=JSON.parse(v);return obj(p)?p:null;}catch(_){}}return null;};
  const route=v=>{try{const p=new URL(v,'https://spicychat.ai').pathname.match(/^\/(?:chat|story)\/([\da-f-]+)\/([\da-f-]+)\/?$/i);return p&&id(p[1])&&id(p[2])?id(p[2]):null;}catch(_){return null;}};
  const states=['absent','empty','id-only','timestamp-only','partial','populated','unknown'];
  const fields=['identity','timestamp','engine','duration','output-count','input-count','total-count','rate','context-count','max-tokens','temperature','top-p','top-k'];
  const deliveries=['SAI_NEW_MESSAGE','SAI_MESSAGES_LOADED'];
  const triggers=['initial','capability-change','mutation','generation-response','generation-followup-2s','generation-followup-8s','event-delivery','route-change','unmount','visibility-return'];
  const enumValue=(v,allowed)=>allowed.includes(v)?v:null;
  const fieldList=v=>Array.isArray(v)?fields.filter(k=>v.includes(k)):[];
  const bool=v=>typeof v==='boolean'?v:null;
  const stamp=v=>typeof v==='number'?Number.isFinite(v)&&v>=946684800000&&v<=4102444800000:typeof v==='string'&&/^\d{4}-\d{2}-\d{2}T/.test(v)&&Number.isFinite(Date.parse(v));
  const cleanEngine=v=>typeof v==='string'&&v.length<=100&&/^[A-Za-z0-9][A-Za-z0-9_.:/+-]*$/.test(v)&&!/(?:bearer|secret|credential|eyJ|sct_install_)/i.test(v)?v:null;
  const requestRef=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(v)?v:null;
  const number=v=>Number.isSafeInteger(v)&&v>=0&&v<=1000000?v:null;
  function capabilities(doc){
    const raw=doc.documentElement?.getAttribute('data-sai-toolkit-capabilities');
    const c=typeof raw==='string'&&raw.length<=4096?parse(raw):null;
    return {present:!!c,version:typeof c?.version==='string'&&/^\d{1,4}\.\d{1,4}\.\d{1,4}$/.test(c.version)?c.version:null,
      enabled:bool(c?.features?.generationStats),messageIds:bool(c?.features?.messageIds),timestamps:bool(c?.features?.timestamps)};
  }
  // Recognize positive metric witnesses, never store the underlying label or
  // arbitrary text. Unknown formatting is not interpreted as successful stats.
  function classify(text){
    const raw=String(text||'').slice(0,2048).trim();if(!raw)return {state:'empty',fields:[]};
    const found=new Set();
    const withoutId=raw.replace(/\b(?:message\s*)?ID\s*:\s*[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}\b/ig,()=>{found.add('identity');return ' ';});
    let rest=withoutId.replace(/\b(?:created(?:\s+at)?|timestamp|date|time)\s*:\s*(?:\d{4}[-/]\d{1,2}[-/]\d{1,2}(?:[T ,]+\d{1,2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2}|\s*[AP]M)?)?|\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}(?:[, ]+\d{1,2}:\d{2}(?::\d{2})?(?:\s*[AP]M)?)?|\d{1,2}:\d{2}(?::\d{2})?(?:\s*[AP]M)?|[A-Za-z]{3,9}\s+\d{1,2},?\s+\d{4}(?:[, ]+\d{1,2}:\d{2}(?::\d{2})?(?:\s*[AP]M)?)?)/ig,()=>{found.add('timestamp');return ' ';});
    // ISO/date/time-only formats used by locale-aware timestamps. Avoid
    // interpreting an unlabelled short duration as a creation timestamp.
    rest=rest.replace(/\b\d{4}-\d{2}-\d{2}(?:[T ,]+\d{1,2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?)?\b|\b\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}(?:[, ]+\d{1,2}:\d{2}(?::\d{2})?(?:\s*[AP]M)?)?\b/gi,()=>{found.add('timestamp');return ' ';});
    if(/\b(?:engine|model)\s*:\s*[A-Za-z0-9][A-Za-z0-9_.:/+-]*/i.test(rest))found.add('engine');
    if(/\b(?:generation(?:\s+time)?|duration|elapsed|time|latency|gen\s*time|ttft)\s*:\s*\d+(?:\.\d+)?\s*(?:ms|s|sec(?:onds?)?)\b|\b\d+(?:\.\d+)?\s*(?:ms|s|sec(?:onds?)?)\b/i.test(rest))found.add('duration');
    if(/\b(?:output|completion|generated|response)\s*(?:tokens?|count)?\s*:\s*\d|\b\d[\d,.]*\s*(?:output|generated|completion)\s*tokens?\b/i.test(rest))found.add('output-count');
    if(/\b(?:input|prompt)\s*(?:tokens?|count)?\s*:\s*\d|\b\d[\d,.]*\s*(?:input|prompt)\s*tokens?\b/i.test(rest))found.add('input-count');
    if(/\b(?:total\s+)?tokens?\s*:\s*\d|\b\d[\d,.]*\s*tokens?\b(?!\s*\/\s*s)/i.test(rest)&&!found.has('output-count')&&!found.has('input-count'))found.add('total-count');
    if(/\b(?:tokens?\s*\/\s*s|tps|speed|rate)\s*:\s*\d|\b\d+(?:\.\d+)?\s*(?:tokens?\s*\/\s*s|tok\s*\/\s*s|t\s*\/\s*s|tps)\b/i.test(rest))found.add('rate');
    if(/\bcontext\s*(?:tokens?|count|usage)?\s*:\s*\d/i.test(rest))found.add('context-count');
    if(/^\s*\d{1,2}:\d{2}(?::\d{2})?(?:\s*[AP]M)?\s*$/i.test(rest)){found.add('timestamp');rest='';}
    // Toolkit 1.3.5 generationDisplayLines renders configured inference settings,
    // NOT output token usage or latency. Recognize its labelled and compact rows.
    const numeric='[+-]?(?:\\d+(?:\\.\\d*)?|\\.\\d+)(?:e[+-]?\\d+)?';
    const settingRules=[['max-tokens','Tokens',n=>Number.isSafeInteger(n)&&n>0],['temperature','Temp',n=>n>=0],['top-p','Top P',n=>n>=0&&n<=1],['top-k','Top K',n=>Number.isSafeInteger(n)&&n>=-1]];
    const valid=(n,rule)=>Number.isFinite(n)&&rule(n);
    const labels=settingRules.some(([,label])=>new RegExp('(?:^|[\\s|])'+label+'\\s*:','i').test(rest));
    if(labels){for(const [key,label,rule] of settingRules){const m=rest.match(new RegExp('(?:^|[\\s|])'+label+'\\s*:\\s*('+numeric+')(?=\\s|\\||$)','i'));if(m&&valid(Number(m[1]),rule))found.add(key);}
      // "Tokens:" in this row is a configured maximum, not output count.
      if(found.has('max-tokens')&&!/\b(?:total|output|completion|generated|response)\s*tokens?\s*:/i.test(rest))found.delete('total-count');
    }
    for(const line of rest.split(/\n/)){const parts=line.trim().split(/\s*\|\s*/);if(parts.length===4&&parts.every((v,i)=>new RegExp('^'+numeric+'$','i').test(v)&&valid(Number(v),settingRules[i][2])))for(const [key] of settingRules)found.add(key);}
    const completeSettings=settingRules.every(([key])=>found.has(key));
    const metrics=[...found].filter(k=>k!=='identity'&&k!=='timestamp');
    const count=metrics.some(k=>['output-count','total-count'].includes(k));
    const state=metrics.length?(completeSettings||found.has('duration')&&count?'populated':'partial'):
      rest.replace(/[\s|·•,;\-–—]+/g,'')?'unknown':found.has('timestamp')?'timestamp-only':found.has('identity')?'id-only':'unknown';
    return {state,fields:fields.filter(k=>found.has(k))};
  }
  const selector='[id^="message-"]';
  const statsSelector='.generation-stats';
  function messageRoot(el){return el?.closest?.(selector)||null;}
  function messageId(el){return id(el?.id?.slice(8));}
  function bot(el){if(el?.querySelector?.('[data-chat-bubble-side="user"],[data-chat-side="user"]'))return false;return !!el?.querySelector?.('[data-chat-bubble-side="bot"],[data-chat-side="bot"]')||!!el?.querySelector?.(statsSelector);}
  function statsText(node){
    const walker=node.ownerDocument.createTreeWalker(node,5);let text='',n,count=0;
    while((n=walker.nextNode())&&count++<128&&text.length<2048){if(n.nodeType===3)text+=n.data.slice(0,2048-text.length);else if(n.tagName==='BR')text+='\n';}
    return text.slice(0,2048);
  }
  function inspect(el,doc,onNode){
    const mid=messageId(el);if(!mid||!bot(el))return null;
    const all=el.querySelectorAll(statsSelector),node=all[0];
    // Native active version markers take precedence over the wrapper ID,
    // including an absent stats container on an explicitly identified version.
    const active=id(el.getAttribute('data-active-version-id')||el.querySelector('[data-active-version-id]')?.getAttribute('data-active-version-id'));
    if(!node)return {messageId:mid,versionId:null,activeVersionId:active,state:'absent',fields:[],visibility:'not-applicable',association:'unobserved',containers:0};
    const version=id(node.getAttribute('data-version-id'));
    if(onNode)onNode(node);
    const text=statsText(node),parsed=classify(text);
    const displayed=id(text.match(/\b(?:message\s*)?ID\s*:\s*([0-9a-f-]{36})\b/i)?.[1]);
    const association=version&&displayed&&version!==displayed?'mismatch':version&&active?version===active?'match':'mismatch':version?version===mid?'match':'wrapper-differs-unverified':'unobserved';
    let visibility='unknown';
    // Never force layout in a hidden document. Explicit hidden attributes and
    // inline state still provide evidence; foreground computed style is scoped.
    for(let p=node;p&&p!==el.parentElement;p=p.parentElement){if(p.hidden||p.getAttribute('aria-hidden')==='true'||p.style?.display==='none'||p.style?.visibility==='hidden'||p.style?.visibility==='collapse'||p.style?.opacity==='0'||p.classList?.contains('hidden')||p.classList?.contains('invisible')){visibility='hidden';break;}}
    if(visibility!=='hidden'&&!doc.hidden&&node.isConnected){try{const css=doc.defaultView.getComputedStyle(node);visibility=css.display==='none'||css.visibility==='hidden'||css.visibility==='collapse'||css.opacity==='0'?'hidden':'not-explicitly-hidden';}catch(_){}}
    return {messageId:mid,versionId:version,activeVersionId:active,state:parsed.state,fields:parsed.fields,visibility,association,containers:Math.min(all.length,100)};
  }
  function generation(e){
    if(e?.type!=='network'||!['fetch-response','xhr-response'].includes(e.subtype)||String(e.method).toUpperCase()!=='POST')return null;
    let u;try{u=new URL(e.finalUrl||e.requestedUrl||e.url);}catch(_){return null;}
    if(!/(?:^|\.)(?:nd-api\.com|spicychat\.ai)$/i.test(u.hostname)||!/^\/chat\/?$/.test(u.pathname))return null;
    const old=e.toolkitGenerationEvidence;
    if(old&&old.schema===1)return generationProjection(old);
    const b=parse(e.body),m=obj(b?.message)?b.message:null,r=parse(e.requestBody);
    const createdKeys=['createdAt','created_at','creationTimestamp','creation_timestamp','creationTime','creation_time','timestamp'];
    const createdValues=[m,b].flatMap(v=>createdKeys.filter(k=>own(v,k)).map(k=>v[k]));
    const creation=createdValues.some(stamp)?'valid':createdValues.length?'present-invalid':m?'not-observed':'body-unavailable';
    const mode=id(r?.alt_message_id)||m?.is_alternative===true?'regeneration':r?.continue_chat===true?'continue':r&&(r.continue_chat===false||own(r,'alt_message_id'))?'ordinary':'unknown';
    return generationProjection({schema:1,conversationId:id(m?.conversation_id)||id(r?.conversation_id)||route(e.pageUrl),messageId:id(m?.id),requestRef:e.requestId,alternativeMessageId:id(r?.alt_message_id),isAlternative:bool(m?.is_alternative),transport:e.subtype==='xhr-response'?'xhr':'fetch',endpoint:u.origin+u.pathname,status:e.status,engine:cleanEngine(b?.engine||b?.response_engine||m?.engine),creation,mode,responseBodyObserved:!!m});
  }
  function generationProjection(v){
    if(!obj(v)||v.schema!==1)return null;let endpoint=null;try{const u=new URL(v.endpoint);if(/(?:^|\.)(?:nd-api\.com|spicychat\.ai)$/i.test(u.hostname)&&/^\/chat\/?$/.test(u.pathname))endpoint=u.origin+u.pathname;}catch(_){}
    if(!endpoint)return null;
    return {schema:1,conversationId:id(v.conversationId),messageId:id(v.messageId),requestRef:requestRef(v.requestRef),alternativeMessageId:id(v.alternativeMessageId),isAlternative:bool(v.isAlternative),transport:enumValue(v.transport,['xhr','fetch']),endpoint,status:Number.isInteger(v.status)&&v.status>=0&&v.status<=599?v.status:null,engine:cleanEngine(v.engine),creation:enumValue(v.creation,['valid','present-invalid','not-observed','body-unavailable'])||'body-unavailable',mode:enumValue(v.mode,['ordinary','regeneration','continue','unknown'])||'unknown',responseBodyObserved:bool(v.responseBodyObserved)};
  }
  const aliases={identity:['id','messageId','message_id','versionId','version_id','dataVersionId'],timestamp:['createdAt','created_at','creationTimestamp','creation_timestamp','timestamp','created','messageTimestamp','creationTime','creation_time'],engine:['engine','responseEngine','response_engine','model','modelName','model_name','inference_model'],duration:['duration','durationMs','generationTime','generation_time','generationTimeMs','genTime','generationDuration','generation_duration','latency','elapsed','elapsedMs','responseTime','response_time'], 'output-count':['outputTokens','output_tokens','completionTokens','completion_tokens','generatedTokens','generated_tokens','estimatedOutputTokens'], 'input-count':['inputTokens','input_tokens','promptTokens','prompt_tokens'],'total-count':['tokens','tokenCount','token_count','totalTokens','total_tokens'],'rate':['tokensPerSecond','tokens_per_second','tps','speed','tokenSpeed'],'context-count':['contextTokens','context_tokens','contextSize','context_size']};
  const metadataKeys=[...new Set(Object.values(aliases).flat())];
  // Fixed native inference fields; values never enter the diagnostic stream.
  // Validity means finite numeric shape and broad domain, not server policy.
  const inferenceFields={max_new_tokens:['max_new_tokens','maxNewTokens'],temperature:['temperature'],top_p:['top_p','topP'],top_k:['top_k','topK'],min_p:['min_p','minP'],repetition_penalty:['repetition_penalty','repetitionPenalty'],frequency_penalty:['frequency_penalty','frequencyPenalty'],presence_penalty:['presence_penalty','presencePenalty']};
  const inferenceStates=['absent','valid','invalid','mixed'];
  function inferenceValid(k,v){if(typeof v!=='number'||!Number.isFinite(v))return false;
    if(k==='max_new_tokens')return Number.isSafeInteger(v)&&v>0;
    if(k==='top_k')return Number.isSafeInteger(v)&&v>=-1;
    if(k==='top_p'||k==='min_p')return v>=0&&v<=1;
    if(k==='temperature')return v>=0;
    if(k==='repetition_penalty')return v>0;
    return true; // signed penalties: server-specific range unknown
  }
  function inferenceEvidence(nested){
    const containers=nested.flatMap(x=>['inference_settings','inferenceSettings','settings'].filter(k=>own(x,k)).map(k=>x[k]));
    const objects=containers.filter(obj);
    const fieldStatus={};for(const [k,keys] of Object.entries(inferenceFields)){
      const vals=objects.flatMap(x=>keys.filter(a=>own(x,a)).map(a=>x[a]));const good=vals.filter(v=>inferenceValid(k,v)).length;
      fieldStatus[k]=!vals.length?'absent':good===vals.length?'valid':good?'mixed':'invalid';
    }
    return {container:!containers.length?'absent':objects.length===containers.length?'object':objects.length?'mixed':'invalid',fieldStatus};
  }
  function inferenceProjection(v){if(!obj(v))return null;return {container:enumValue(v.container,['absent','object','mixed','invalid']),fieldStatus:Object.fromEntries(Object.keys(inferenceFields).map(k=>[k,enumValue(v.fieldStatus?.[k],inferenceStates)]))};}
  function eventRow(v,includeInference){
    if(!obj(v))return null;const nested=[v,v.message,v.stats,v.metadata,v.generationStats,v.generation_stats,v.usage,v.message?.stats,v.message?.metadata,v.message?.generationStats,v.message?.usage,v.data,v.payload,v.data?.message,v.data?.stats,v.data?.metadata,v.payload?.message,v.payload?.stats,v.payload?.metadata,v.data?.message?.metadata,v.payload?.message?.metadata,v.message?.generation_metadata,v.generationMetadata,v.generation_metadata].filter(obj);
    const presentFields=metadataKeys.filter(k=>nested.some(x=>own(x,k)));
    const nonEmptyFields=metadataKeys.filter(k=>nested.some(x=>own(x,k)&&x[k]!==null&&x[k]!==undefined&&x[k]!==''));
    const messageObjects=[v.message,v.data?.message,v.payload?.message].filter(obj);
    const explicitIds=[...new Set([...nested.flatMap(x=>[id(x.messageId),id(x.message_id)]),...messageObjects.map(x=>id(x.id))].filter(Boolean))];
    const fallbackIds=[...new Set([v,v.data,v.payload].map(x=>id(x?.id)).filter(Boolean))];
    const candidates=explicitIds.length?explicitIds:fallbackIds;
    const mid=candidates.length===1?candidates[0]:null;
    const conversationIds=[...new Set(nested.flatMap(x=>[id(x.conversationId),id(x.conversation_id)]).filter(Boolean))];
    const version=nested.map(x=>id(x.versionId||x.version_id||x.dataVersionId)).find(Boolean)||null;
    const creationValues=nested.flatMap(x=>aliases.timestamp.filter(k=>own(x,k)).map(k=>x[k]));
    return {messageId:mid,versionId:version,identityStatus:candidates.length>1?'conflicting':mid?'present':'unavailable',eventConversationId:conversationIds.length===1?conversationIds[0]:null,conversationStatus:conversationIds.length>1?'conflicting':conversationIds.length?'present':'unavailable',presentFields,nonEmptyFields,inference:includeInference?inferenceEvidence(nested):null,creation:creationValues.some(stamp)?'valid':creationValues.length?'present-invalid':'not-observed'};
  }
  function delivery(name,raw,transport){
    if(!deliveries.includes(name))return null;
    const v=obj(raw)?raw:null;
    const list=Array.isArray(raw)?raw:Array.isArray(v?.messages)?v.messages:Array.isArray(v?.data)?v.data:Array.isArray(v?.data?.messages)?v.data.messages:Array.isArray(v?.payload?.messages)?v.payload.messages:null;
    const includeInference=name==='SAI_NEW_MESSAGE';
    const rows=list?list.slice(0,64).map(x=>eventRow(x,includeInference)).filter(Boolean):[eventRow(v,includeInference)].filter(Boolean);
    return {name,deliveryTransport:transport,rows,rowCount:list?Math.min(list.length,1000000):rows.length,omittedRows:list?Math.max(0,Math.min(list.length,1000000)-rows.length):0,shape:list?'array':v?'object':'unavailable'};
  }
  function project(e){
    if(e?.type!=='research'||!['toolkit-stats-observed','toolkit-event-delivery','toolkit-stats-coverage'].includes(e.subtype))return null;
    const base={type:'research',subtype:e.subtype,ts:Number.isFinite(e.ts)?e.ts:null,pageId:requestRef(e.pageId),tabId:Number.isInteger(e.tabId)?e.tabId:null,conversationId:id(e.conversationId),trigger:enumValue(e.trigger,triggers),toolkitVersion:typeof e.toolkitVersion==='string'&&/^\d{1,4}\.\d{1,4}\.\d{1,4}$/.test(e.toolkitVersion)?e.toolkitVersion:null,enabled:bool(e.enabled),messageIds:bool(e.messageIds),timestamps:bool(e.timestamps)};
    if(e.subtype==='toolkit-stats-observed')return {...base,messageId:id(e.messageId),versionId:id(e.versionId),activeVersionId:id(e.activeVersionId),state:enumValue(e.state,[...states,'unmounted']),fields:fieldList(e.fields),visibility:enumValue(e.visibility,['hidden','not-explicitly-hidden','unknown','not-applicable']),association:enumValue(e.association,['match','mismatch','wrapper-differs-unverified','unobserved']),containers:number(e.containers),containerAdded:number(e.containerAdded),containerRemoved:number(e.containerRemoved),relatedRequestId:requestRef(e.relatedRequestId),pageHidden:bool(e.pageHidden),classifierRevision:e.classifierRevision===2?2:null};
    if(e.subtype==='toolkit-stats-coverage')return {...base,omitted:number(e.omitted),reason:enumValue(e.reason,['initial-limit','mutation-limit','scope-limit','identity-unavailable','toolkit-capability-unavailable'])};
    return {...base,observation:'page-event-observed',processing:'unobservable',name:enumValue(e.name,deliveries),deliveryTransport:enumValue(e.deliveryTransport,['window-message','custom-event']),shape:enumValue(e.shape,['array','object','unavailable']),rowCount:number(e.rowCount),omittedRows:number(e.omittedRows),rows:Array.isArray(e.rows)?e.rows.slice(0,64).filter(obj).map(r=>({messageId:id(r.messageId),versionId:id(r.versionId),identityStatus:enumValue(r.identityStatus,['present','unavailable','conflicting']),eventConversationId:id(r.eventConversationId),conversationStatus:enumValue(r.conversationStatus,['present','unavailable','conflicting']),inference:inferenceProjection(r.inference),creation:enumValue(r.creation,['valid','present-invalid','not-observed']),presentFields:metadataKeys.filter(k=>Array.isArray(r.presentFields)&&r.presentFields.includes(k)),nonEmptyFields:metadataKeys.filter(k=>Array.isArray(r.nonEmptyFields)&&r.nonEmptyFields.includes(k)&&Array.isArray(r.presentFields)&&r.presentFields.includes(k))})):[]};
  }
  function qolGeneration(e){
    if(e?.type!=='qol'||e.subtype!=='dsq_new_generation'||e.feature!=='generation-metadata')return null;
    const p=e.toolkitQolGenerationEvidence||e.payload;if(!obj(p))return null;
    const mid=id(p.messageId||p.id);if(!mid)return null;
    return {messageId:mid,conversationId:id(p.conversationId)||route(e.pageUrl||e.url),engine:cleanEngine(p.engine||p.responseEngine),creation:enumValue(p.creation,['valid','present-invalid','not-observed'])||(own(p,'createdAt')?stamp(p.createdAt)?'valid':'present-invalid':'not-observed'),regeneration:bool(p.regeneration??p.isAlternative),continued:bool(p.continued),durationMs:typeof (p.durationMs??p.elapsedMs)==='number'&&Number.isFinite(p.durationMs??p.elapsedMs)&&(p.durationMs??p.elapsedMs)>=0&&(p.durationMs??p.elapsedMs)<=86400000?p.durationMs??p.elapsedMs:null,estimatedTokens:number(p.estimatedTokens)};
  }
  function report(events){
    if(!events.some(e=>e?.type==='research' &&['toolkit-stats-observed','toolkit-event-delivery','toolkit-stats-coverage'].includes(e.subtype)))return null;
    const generationById=new Map(),deliveryById=new Map(),qolById=new Map(),lifeByPage=new Map(),startsByTab=new Map(),newEvents=[],observations=[],counts={},latest=new Map(),coverage={},deliveryCounts={};
    let networkResponses=0,deliveriesSeen=0,hidden=0,mismatch=0,wrapperDifferences=0,recovered=0,lost=0,unmounted=0,unknown=0;
    const transitionScopes={sameDocument:{loss:0,recovery:0},sameTabDifferentDocument:{loss:0,recovery:0},otherOrUnknownScope:{loss:0,recovery:0}},networkCoverage={xhr:0,fetch:0,successful:0,unsuccessful:0,unknownStatus:0,missingMessageIdentity:0,missingEngine:0,creation:{valid:0,'present-invalid':0,'not-observed':0,'body-unavailable':0},mode:{ordinary:0,regeneration:0,continue:0,unknown:0}};
    const key=(c,m)=>c&&m?`${c}/${m}`:null;
    const add=(map,k,v)=>{if(!k)return;const list=map.get(k)||[];list.push(v);map.set(k,list);};
    const timing=e=>({ts:Number.isFinite(e.ts)?e.ts:null,pageId:requestRef(e.pageId),tabId:Number.isInteger(e.tabId)?e.tabId:null});
    const lifecycleTypes=['page-start','page-show','page-hide','page-freeze','page-resume','route-change','visibility-change','window-focus','window-blur'];
    for(const e of events){
      const q=qolGeneration(e);if(q)add(qolById,key(q.conversationId,q.messageId),{...q,...timing(e),sourceTs:Number.isFinite(e.sourceTs)&&e.sourceTs>0?e.sourceTs:null,receivedAt:Number.isFinite(e.receivedAt)&&e.receivedAt>0?e.receivedAt:null});
      if(e.type==='lifecycle'&&lifecycleTypes.includes(e.subtype)&&requestRef(e.pageId)&&Number.isFinite(e.ts)){
        const l={...timing(e),kind:e.subtype,conversationId:route(e.pageUrl||e.to||e.href||e.url),fromConversationId:route(e.from),toConversationId:route(e.to),persisted:bool(e.persisted),wasDiscarded:bool(e.wasDiscarded),navigationType:enumValue(e.navigationType,['navigate','reload','back_forward','prerender']),visibility:enumValue(e.visibilityState||e.interaction?.visibilityState,['visible','hidden','prerender'])};add(lifeByPage,l.pageId,l);if(l.kind==='page-start'&&l.tabId!==null)add(startsByTab,l.tabId,l);
      }
      const g=generation(e);if(g){networkResponses++;if(g.transport)networkCoverage[g.transport]++;networkCoverage[g.status===null?'unknownStatus':g.status>=200&&g.status<300?'successful':'unsuccessful']++;if(!g.messageId)networkCoverage.missingMessageIdentity++;if(!g.engine)networkCoverage.missingEngine++;networkCoverage.creation[g.creation]++;networkCoverage.mode[g.mode]++;const k=key(g.conversationId,g.messageId);if(k&&g.status>=200&&g.status<300){const list=generationById.get(k)||[];list.push({...g,...timing(e),responseReceivedAt:Number.isFinite(e.responseReceivedAt)?e.responseReceivedAt:null});generationById.set(k,list);}}
      const p=project(e);if(!p)continue;
      if(p.subtype==='toolkit-stats-coverage'){const k=p.reason||'unknown';coverage[k]=(coverage[k]||0)+(p.omitted??0);continue;}
      if(p.subtype==='toolkit-event-delivery'){deliveriesSeen++;const name=p.name||'unknown';deliveryCounts[name]=(deliveryCounts[name]||0)+1;for(const row of p.rows){const conflict=row.identityStatus==='conflicting'||row.conversationStatus==='conflicting'||!!(row.eventConversationId&&p.conversationId&&row.eventConversationId!==p.conversationId);
        const d={name:p.name,ts:p.ts,pageId:p.pageId,tabId:p.tabId,messageId:row.messageId,versionId:row.versionId,conversationId:conflict?null:row.eventConversationId||p.conversationId,routeConversationId:p.conversationId,eventConversationId:row.eventConversationId,identityStatus:conflict?'conflicting':row.identityStatus||(row.messageId?'present':'unavailable'),presentFields:row.presentFields,nonEmptyFields:row.nonEmptyFields,creation:row.creation,inference:row.inference,transport:p.deliveryTransport,processing:'unobservable'};
        // Never join a new-message emission by a potentially unrelated version alias.
        add(deliveryById,key(d.conversationId,d.messageId),d);if(p.name==='SAI_NEW_MESSAGE')newEvents.push(d);
      }if(p.name==='SAI_NEW_MESSAGE'&&!p.rows.length)newEvents.push({name:p.name,ts:p.ts,pageId:p.pageId,tabId:p.tabId,conversationId:p.conversationId,messageId:null,transport:p.deliveryTransport,processing:'unobservable'});continue;}
      observations.push(p);
    }
    for(const map of [generationById,qolById,deliveryById,lifeByPage,startsByTab])for(const rows of map.values())rows.sort((a,b)=>(a.ts||0)-(b.ts||0));
    const departuresByPage=new Map([...lifeByPage].map(([k,rows])=>[k,rows.filter(x=>x.kind==='page-hide'||x.kind==='page-freeze'||x.kind==='route-change'&&x.fromConversationId!==x.toConversationId)]));
    // Binary-search lifecycle indexes rather than repeatedly scanning recordings.
    const boundary=(rows,ts)=>{let lo=0,hi=rows.length;while(lo<hi){const mid=(lo+hi)>>1;if(rows[mid].ts<=ts)lo=mid+1;else hi=mid;}return lo;};
    function lifecycle(p){if(!p.pageId||!Number.isFinite(p.ts))return null;const rows=lifeByPage.get(p.pageId)||[],i=boundary(rows,p.ts),starts=startsByTab.get(p.tabId)||[],j=boundary(starts,p.ts);
      const departures=departuresByPage.get(p.pageId)||[],nextDeparture=departures[boundary(departures,p.ts)]||null;
      let nextDifferentInstance=null;for(let n=j;n<starts.length;n++){if(starts[n].pageId!==p.pageId){nextDifferentInstance=starts[n];break;}}
      return {nearby:rows.slice(Math.max(0,i-3),i+3),nextDeparture,nextDifferentInstance};}
    const choose=(rows,p)=>{const i=boundary(rows,p.ts);return rows.slice(0,i).reverse().find(x=>x.pageId===p.pageId)||rows[i-1]||rows.slice(i).find(x=>x.pageId===p.pageId&&x.ts-p.ts<=8000)||null;};
    const eventMatches={observed:newEvents.length,exactNative:0,exactQol:0,exactBoth:0,unmatchedNative:0,unmatchedQol:0,identityUnavailable:0,identityConflicts:0,duplicateCandidates:0,crossTransportCandidates:0,duplicateGroups:0};
    const inferenceCounts={containers:{},fields:Object.fromEntries(Object.keys(inferenceFields).map(k=>[k,{}])),legacyUnknown:0};
    const emissionSeen=new Map(),duplicateKeys=new Set(),recentEmissions=[],recentEventAnomalies=[];
    for(const d of newEvents.sort((a,b)=>(a.ts||0)-(b.ts||0))){const k=key(d.conversationId,d.messageId);let native=null,qol=null,duplicate='not-observed';
      if(d.inference){const c=d.inference.container||'unknown';inferenceCounts.containers[c]=(inferenceCounts.containers[c]||0)+1;for(const [field,value] of Object.entries(d.inference.fieldStatus)){const v=value||'unknown';const b=inferenceCounts.fields[field];b[v]=(b[v]||0)+1;}}else inferenceCounts.legacyUnknown++;
      if(!k){eventMatches.identityUnavailable++;if(d.identityStatus==='conflicting')eventMatches.identityConflicts++;}else{native=choose(generationById.get(k)||[],d);qol=choose(qolById.get(k)||[],d);if(native)eventMatches.exactNative++;else eventMatches.unmatchedNative++;if(qol)eventMatches.exactQol++;else eventMatches.unmatchedQol++;if(native&&qol)eventMatches.exactBoth++;
        const ek=d.pageId?JSON.stringify([d.pageId,k]):null,prior=ek?emissionSeen.get(ek):null;if(prior){duplicate=prior.transport!==d.transport?'cross-transport-candidate':'repeat-candidate';eventMatches.duplicateCandidates++;if(duplicate==='cross-transport-candidate')eventMatches.crossTransportCandidates++;duplicateKeys.add(ek);}if(ek)emissionSeen.set(ek,d);
      }
      const item={...d,native,qol,duplicate,lifecycle:lifecycle(d)};if(recentEmissions.length>=100)recentEmissions.shift();recentEmissions.push(item);
      if(!native||!qol||duplicate!=='not-observed'){if(recentEventAnomalies.length>=50)recentEventAnomalies.shift();recentEventAnomalies.push(item);}
    }eventMatches.duplicateGroups=duplicateKeys.size;
    const transitions={},recentTransitions=[],lastStructural=new Map(),observedById=new Map();
    const observationContext={},classificationRevisions={},lateVisible=new Map(),transitionContext={loss:{},recovery:{}};
    const phaseFor=p=>p.pageHidden===true?'hidden-at-observation':p.pageHidden!==false?'visibility-unknown':p.trigger==='generation-response'||p.trigger==='event-delivery'?'early-generation':p.trigger==='generation-followup-8s'?'visible-8s-followup':p.trigger==='generation-followup-2s'?'visible-2s-followup':p.trigger==='visibility-return'?'visible-return':'other-visible';
    observations.sort((a,b)=>(a.ts||0)-(b.ts||0));const affected=[];let affectedCount=0,matchedCount=0;
    for(const p of observations){if(!p.state)continue;const rev=p.classifierRevision===2?'2':'legacy';classificationRevisions[rev]=(classificationRevisions[rev]||0)+1;const phase=phaseFor(p),bucket=observationContext[phase]||(observationContext[phase]={});bucket[p.state]=(bucket[p.state]||0)+1;counts[p.state]=(counts[p.state]||0)+1;if(p.visibility==='hidden')hidden++;if(p.association==='mismatch')mismatch++;if(p.association==='wrapper-differs-unverified')wrapperDifferences++;if(p.state==='unmounted'){unmounted++;if(p.pageId&&p.messageId)lastStructural.set(JSON.stringify([p.pageId,p.conversationId,p.messageId]),p);continue;}if(p.enabled!==true||p.state==='unknown'){unknown++;continue;}
      // Prefer the native active version, never silently use a contradictory ID.
      const rid=p.activeVersionId||(p.association==='match'?p.versionId:null)||p.messageId,k=key(p.conversationId,rid);if(!k)continue;
      add(observedById,k,p);
      // Same-page 8s witness is a later observation, not proof of persistence.
      if(p.classifierRevision===2&&phase==='visible-8s-followup'&&p.association!=='mismatch'&&p.association!=='wrapper-differs-unverified'&&p.visibility!=='hidden'&&p.pageId)lateVisible.set(JSON.stringify([p.pageId,k]),p.state);
      const structuralKey=p.pageId?JSON.stringify([p.pageId,p.conversationId,p.messageId]):null,structuralPrior=structuralKey?lastStructural.get(structuralKey):null;
      if(structuralKey)lastStructural.set(structuralKey,p);
      const prior=latest.get(k),bad=['absent','empty','id-only','timestamp-only','partial'].includes(p.state),wasBad=prior&&['absent','empty','id-only','timestamp-only','partial'].includes(prior.state);
      const scope=prior?.pageId&&p.pageId&&prior.pageId===p.pageId?'sameDocument':prior?.tabId!==null&&prior?.tabId!==undefined&&p.tabId===prior.tabId?'sameTabDifferentDocument':'otherOrUnknownScope';
      if(prior?.state==='populated'&&bad){lost++;transitionScopes[scope].loss++;transitionContext.loss[phase]=(transitionContext.loss[phase]||0)+1;}if(wasBad&&p.state==='populated'){recovered++;transitionScopes[scope].recovery++;transitionContext.recovery[phase]=(transitionContext.recovery[phase]||0)+1;}
      const kinds=[];
      if(prior?.state==='populated'&&p.state==='id-only')kinds.push('populated-to-id-only');if(prior?.state==='id-only'&&p.state==='populated')kinds.push('id-only-to-populated');
      if(structuralPrior?.state!=='unmounted'&&structuralPrior?.containers>0&&p.containers===0)kinds.push('container-absent-after-present');if(structuralPrior?.containers===0&&p.containers>0&&structuralPrior.state!=='unmounted')kinds.push('container-present-after-absent');
      if(structuralPrior?.state==='unmounted')kinds.push('message-remount');if(p.containerAdded>0)kinds.push('direct-container-addition');if(p.containerRemoved>0)kinds.push('direct-container-removal');if(p.containerAdded>0&&p.containerRemoved>0)kinds.push('same-batch-removal-and-addition');
      for(const kind of kinds){transitions[kind]=(transitions[kind]||0)+1;if(recentTransitions.length>=100)recentTransitions.shift();recentTransitions.push({kind,scope,prior:prior?{ts:prior.ts,state:prior.state,pageId:prior.pageId,tabId:prior.tabId,lifecycle:lifecycle(prior)}:null,current:p,lifecycle:lifecycle(p)});}
      latest.set(k,p);
      if(bad||p.visibility==='hidden'||p.association==='mismatch'||p.association==='wrapper-differs-unverified'){
        const candidates=generationById.get(k)||[],priorGen=candidates.find(g=>p.relatedRequestId&&g.requestRef===p.relatedRequestId&&g.pageId===p.pageId&&g.ts<=p.ts)||candidates.filter(g=>g.ts<=p.ts).sort((a,b)=>b.ts-a.ts)[0]||null;
        const nearbyGen=!priorGen?candidates.filter(g=>g.pageId===p.pageId&&g.ts>p.ts&&g.ts-p.ts<=8000).sort((a,b)=>a.ts-b.ts)[0]||null:null;
        const matchedGen=priorGen||nearbyGen;
        const versionKey=key(p.conversationId,p.versionId),versionGen=versionKey&&versionKey!==k?(generationById.get(versionKey)||[]).filter(g=>g.ts<=p.ts).sort((a,b)=>b.ts-a.ts)[0]||null:null;
        const ds=(deliveryById.get(k)||[]).filter(d=>d.ts<=p.ts).slice(-4);const q=choose(qolById.get(k)||[],p);
        affectedCount++;if(matchedGen)matchedCount++;if(affected.length>=100)affected.shift();
        affected.push({...p,network:matchedGen,statsVersionNetwork:versionGen,deliveryEvidence:ds,qolGenerationEvidence:q,lifecycle:lifecycle(p),networkMatch:priorGen?'exact-conversation-and-message':nearbyGen?'exact-same-page-response-after-dom':'not-observed',storageOutcome:'unobservable'});
      }
    }
    // Emission-to-DOM chronology includes a later exact-ID observation even
    // when it was not yet present at event receipt; never infer processing.
    for(const d of new Set([...recentEmissions,...recentEventAnomalies])){const rows=observedById.get(key(d.conversationId,d.messageId))||[];const i=boundary(rows,d.ts);d.domBefore=rows.slice(0,i).reverse().find(x=>x.pageId===d.pageId)||null;d.domAfter=rows.slice(i).find(x=>x.pageId===d.pageId)||null;
      d.timingBasis='observed-wall-clock; equal timestamps do not establish ordering';}
    const finalStates={},lateVisibleStates={};for(const p of latest.values())finalStates[p.state]=(finalStates[p.state]||0)+1;for(const state of lateVisible.values())lateVisibleStates[state]=(lateVisibleStates[state]||0)+1;
    return {observations:observations.length,networkResponses,networkCoverage,deliveriesSeen,deliveryCounts,counts,finalStates,observationContext,classificationRevisions,lateVisibleStates,transitionContext,hidden,mismatch,wrapperDifferences,lost,recovered,transitionScopes,unmounted,unknown,coverage,affectedObservations:affectedCount,matchedAffectedObservations:matchedCount,recentAffected:affected,eventMatches,inferenceCounts,recentEmissions,recentEventAnomalies,transitions,recentTransitions,note:'Observed mounted UI only. Classifier revision 2 recognizes the Toolkit 1.3.5 labelled/compact inference-setting quartet (configured max tokens, temperature, top-p, top-k), as well as the legacy duration/count format; partial fields remain partial. Older classifications are not reinterpreted. Observation context separates early, hidden and later visible witnesses; none proves storage or actual background deferral. Unknown format is not failure. A wrapper difference without an explicit active version is unverified. Exact identity joins use retained prior generation/event evidence or explicitly labelled same-page response-after-DOM evidence, not proof Toolkit received or stored it. Network coverage counts are all retained chat responses, not proof of Toolkit delivery. Page IDs identify Inspector instances; different-instance and other-scope changes are candidates, not verified document termination or reload recovery. Inference settings retain only allowlisted presence and broad numeric validity, not values or server acceptance. Event observations (row counts; not necessarily unique emissions) are not confirmed Toolkit processing; duplicates are candidates, unmatched means no retained exact eligible response, and lifecycle boundaries do not prove termination. Direct mutation counts reflect observed nodes, not every intermediate state. Storage outcomes unobservable; skipped coverage and disabled settings are not missing statistics.'};
  }
  root.SCIToolkitStats=Object.freeze({id,route,capabilities,classify,inspect,messageRoot,messageId,bot,generation,generationProjection,qolGeneration,delivery,project,report,deliveries,selector,statsSelector});
})(globalThis);
