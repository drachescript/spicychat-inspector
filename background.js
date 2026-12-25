// BEGIN GENERATED SCANNER MODULE (source: diagnostic-scanner.js)
/* Passive scanner telemetry. No fetch, timers, account identifiers or content. */
const SCI_SCANNER = (() => {
  'use strict';
  const legacy = new Set(['shared-scanner-running','shared-scanner-waiting']);
  const details = new Set(['scanner-run-start','scanner-slice-end','scanner-request-end','scanner-cache-end','scanner-task-end','scanner-wait','scanner-checkpoint-end','scanner-candidate-end','scanner-ranking-end','scanner-first-recommendations','scanner-sync-end','scanner-run-end']);
  const enums = {
    task: ['inventory','favorites','collections','reviews','metadata','deep-history','candidate-discovery','ranking','sync','account-verification'],
    mode: ['quick','manual','complete','idle','background','custom','receive-only'],
    outcome: ['ok','completed','failed','cancelled','paused','partial','skipped','retry','unavailable'],
    reason: ['slice-budget','idle-delay','rate-limit','resource-pressure','generation','research-export','protected-tab','session-changed','offline','user-pause','checkpoint','backoff','scheduler','unknown'],
    endpointClass: ['inventory','favorites','collections','public-metadata','history','account','archive-public','encrypted-sync','other'],
    source: ['background','content','worker'],
  };
  const counts=['eligible','evidenceRows','positiveFacets','inventoryRows','returnedInventoryRows','reusedInventoryRecords','encryptedPayloadBytes','backgroundSeq','runOrdinal','sliceOrdinal','requestOrdinal','requests','completed','pending','rows','uniqueBots','cacheHits','cacheMisses','reused','duplicates','retries','candidates','recommendations','changedRecords','bytes','requestBudget','inFlight','status'];
  const times=['firstEligibleCandidateMs','firstRenderedCardMs','firstCardsMs','durationMs','requestMs','queueMs','waitMs','checkpointMs','rankMs','syncMs','elapsedMs','firstRecommendationMs','firstSyncMs','plannedWaitMs','actualWaitMs'];
  const number=(v,max=1e12)=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=max;
  const integer=v=>number(v,1e12)&&Number.isSafeInteger(v);
  const timestamp=v=>Number.isSafeInteger(v)&&v>0&&v<=253402300799999;
  const isEvent=e=>e?.type==='qol'&&e.feature==='shared-scanner'&&(legacy.has(e.subtype)||details.has(e.subtype));
  function payload(e, observeSource=false) {
    if(!isEvent(e))return null;
    const p=e.payload||{}, out={};
    for(const k of counts)if(integer(p[k])&&(k!=='status'||p[k]<=599))out[k]=p[k];
    for(const k of times)if(number(p[k],86400000*30))out[k]=p[k];
    for(const k of ['profileReady','coldSample'])if(typeof p[k]==='boolean'||(k==='coldSample'&&integer(p[k])))out[k]=p[k];
    if(e.subtype==='scanner-ranking-end'){
      const reasons=p.rejectionCounts??p.rejections??p.rejectionReasons;
      if(reasons&&typeof reasons==='object'&&!Array.isArray(reasons)){
        out.rejectionCounts={};
        const allowed=/^(?:no[-_](?:evidence|profile|match|metadata|facets)|blocked|excluded|seen|opened|messaged|duplicate|ineligible|language|tags?|definition[-_]size|low[-_](?:score|relevance|confidence)|insufficient[-_](?:evidence|score)|profile[-_]not[-_]ready|cold[-_]sample|not[-_]interested|unknown)$/i;
        for(const [k,v] of Object.entries(reasons).slice(0,100))if(integer(v)){const key=allowed.test(k)?k:'other';out.rejectionCounts[key]=(out.rejectionCounts[key]??0)+v;}
      }
    }
    // Only fixed field names and enum states are retained, never rejected values.
    if(e.subtype==='scanner-ranking-end'){
      const fields=['eligible','evidenceRows','positiveFacets','profileReady','coldSample','rejectionCounts'];
      const coverage={};
      for(const k of fields){
        const present=k==='rejectionCounts'?['rejectionCounts','rejections','rejectionReasons'].some(x=>Object.hasOwn(p,x)):Object.hasOwn(p,k);
        if(observeSource)coverage[k]=Object.hasOwn(out,k)?'accepted':present?'invalid':'absent';
        else if(['accepted','invalid','absent'].includes(p.rankingFieldCoverage?.[k]))coverage[k]=p.rankingFieldCoverage[k];
      }
      if(Object.keys(coverage).length)out.rankingFieldCoverage=coverage;
    }
    if(timestamp(p.backgroundTs))out.backgroundTs=p.backgroundTs;
    for(const [k,values] of Object.entries(enums))if(values.includes(p[k]))out[k]=p[k];
    if(details.has(e.subtype)&&p.scannerSchema===1)out.scannerSchema=1;
    return out;
  }
  // Strip arbitrary scanner trace fields before retention. Envelope is structural;
  // no raw URL, run ID, account, error string, request body, or metadata is needed.
  function safeEvent(e) {
    if(!isEvent(e))return e;
    const out={...e,payload:payload(e),meta:null,counts:null};
    for(const k of ['durationMs','queueDelayMs','status','records','approxBytes'])if(!number(out[k]))delete out[k];
    if(!enums.outcome.includes(out.outcome))delete out.outcome;
    for(const k of ['requestedUrl','requestId','requestFingerprint','operationId','parentOperationId','operation','module','category','lane','priority','storageKey','storageBackend','settingName','workerSessionId','qolSessionId','traceSessionId'])delete out[k];
    // The caller's local document/trace ordinals remain sufficient for coverage.
    return out;
  }
  const rounded=v=>Math.round(v*100)/100;
  function distribution(values){
    if(!values.length)return {samples:0,totalMs:0,medianMs:null,p95Ms:null,maxMs:null};
    values.sort((a,b)=>a-b);const pct=q=>values[Math.max(0,Math.ceil(values.length*q)-1)];
    return {samples:values.length,totalMs:rounded(values.reduce((a,b)=>a+b,0)),medianMs:pct(.5),p95Ms:pct(.95),maxMs:values.at(-1)};
  }
  function report(events){
    const seen=new Map(),conflict=new Set(),legacyRows=[],detailRows=[],groups=new Map();
    let markers=0,duplicates=0,unscoped=0,invalid=0;
    for(const e of events){
      if(!isEvent(e))continue;markers++;
      const p=payload(e),t=p.backgroundTs??e.sourceTs??e.ts;
      if(!timestamp(t)){invalid++;continue;}
      const scope=e.pageId!=null&&e.tabId!=null?JSON.stringify([e.tabId,e.pageId]):null;
      // Cross-recipient forwarding copies share exact producer sequence and time.
      // No guessing across undocumented worker streams or unknown counter epochs.
      const key=timestamp(p.backgroundTs)&&integer(p.backgroundSeq)&&p.source==='background'
        ? JSON.stringify(['background',p.backgroundTs,p.backgroundSeq,e.subtype])
        : scope&&integer(e.traceSeq)?JSON.stringify([scope,e.qolTraceGroup??null,e.traceSeq,e.subtype]):null;
      if(!key){unscoped++;continue;}
      const signature=JSON.stringify(p);
      if(seen.has(key)){if(seen.get(key).signature===signature)duplicates++;else conflict.add(key);continue;}
      seen.set(key,{e,p,t,scope,signature});
    }
    for(const [key,r] of seen){
      if(conflict.has(key))continue;
      if(legacy.has(r.e.subtype)){if(integer(r.p.requests)&&integer(r.p.completed)&&integer(r.p.pending))legacyRows.push(r);else invalid++;}
      else if(r.p.scannerSchema===1)detailRows.push(r);else invalid++;
    }
    legacyRows.sort((a,b)=>a.t-b.t);
    const byDoc=new Map(),waitGaps=[];
    for(const r of legacyRows){
      if(!r.scope){unscoped++;continue;}
      let doc=byDoc.get(r.scope);
      if(!doc||r.p.requests<doc.lastRequests){doc={firstTs:r.t,lastTs:r.t,firstRequests:r.p.requests,lastRequests:r.p.requests,firstCompleted:r.p.completed,lastCompleted:r.p.completed,lastPending:r.p.pending,markers:0,waitingMarkers:0,lastWait:null};byDoc.set(r.scope,doc);groups.set(JSON.stringify([r.scope,r.t]),doc);}
      doc.lastTs=r.t;doc.lastRequests=r.p.requests;doc.lastCompleted=r.p.completed;doc.lastPending=r.p.pending;doc.markers++;
      if(r.e.subtype==='shared-scanner-waiting'){doc.waitingMarkers++;if(doc.lastWait!==null)waitGaps.push(r.t-doc.lastWait);doc.lastWait=r.t;}
    }
    const legacySegments=[...groups.values()].map(({lastWait,...r})=>({...r,requestDelta:r.lastRequests-r.firstRequests,observedSpanMs:r.lastTs-r.firstTs,requestsPerMinute:r.lastTs>r.firstTs?rounded((r.lastRequests-r.firstRequests)*60000/(r.lastTs-r.firstTs)):null})).sort((a,b)=>b.lastTs-a.lastTs);
    const extended={ranking:[],requestRows:[],inventoryRows:[],cacheHits:[],cacheReused:[],waitOvershoot:[],plannedWait:[],actualWait:[],encryptedBytes:[],requestTimes:[],successes:0,statusSamples:0,inventoryAttempts:0};
    const tasks={}, types={}, statuses={}, reasons={}, timing={}, counters={}, cacheDeltas={}, outcomes={}, endpoints={}, runs=new Map();
    const bySubtype={
      'scanner-request-end':['requestMs','queueMs','durationMs'],
      'scanner-cache-end':['durationMs'],
      'scanner-wait':['plannedWaitMs','actualWaitMs','waitMs'],
      'scanner-checkpoint-end':['checkpointMs','durationMs'],
      'scanner-ranking-end':['rankMs','durationMs'],
      'scanner-sync-end':['syncMs','durationMs','firstSyncMs'],
      'scanner-first-recommendations':['firstCardsMs','firstRecommendationMs','firstEligibleCandidateMs','firstRenderedCardMs','elapsedMs'],
      'scanner-slice-end':['durationMs'], 'scanner-task-end':['durationMs'], 'scanner-candidate-end':['durationMs'], 'scanner-run-end':['elapsedMs']
    };
    for(const {e,p,t,scope} of detailRows){
      if(scope&&integer(p.runOrdinal)){
        const k=JSON.stringify([scope,p.runOrdinal]),r=runs.get(k)||{runOrdinal:p.runOrdinal,firstTs:t,lastTs:t,markers:0,requestAttempts:0,startMarkers:0,endMarkers:0,firstRecommendationMs:null,firstSyncMs:null};
        r.firstTs=Math.min(r.firstTs,t);r.lastTs=Math.max(r.lastTs,t);r.markers++;
        if(e.subtype==='scanner-run-start')r.startMarkers++;
        if(e.subtype==='scanner-run-end'){r.endMarkers++;if(p.outcome)r.lastReportedOutcome=p.outcome;}
        if(e.subtype==='scanner-request-end')r.requestAttempts++;
        if(e.subtype==='scanner-first-recommendations'&&p.firstRecommendationMs!==undefined)r.firstRecommendationMs=r.firstRecommendationMs===null?p.firstRecommendationMs:Math.min(r.firstRecommendationMs,p.firstRecommendationMs);
        if(e.subtype==='scanner-sync-end'&&p.firstSyncMs!==undefined)r.firstSyncMs=r.firstSyncMs===null?p.firstSyncMs:Math.min(r.firstSyncMs,p.firstSyncMs);
        runs.set(k,r);
      }
      if(e.subtype==='scanner-ranking-end')extended.ranking.push(p);
      if(e.subtype==='scanner-request-end'){
        extended.requestTimes.push(t);
        if(p.status!==undefined){extended.statusSamples++;if(p.status>=200&&p.status<300)extended.successes++;}
        if(p.endpointClass==='inventory'||p.task==='inventory'){extended.inventoryAttempts++;const n=p.returnedInventoryRows??p.inventoryRows??p.rows;if(n!==undefined)extended.inventoryRows.push(n);}
        if(p.rows!==undefined)extended.requestRows.push(p.rows);
      }
      if(e.subtype==='scanner-cache-end'){if(p.cacheHits!==undefined)extended.cacheHits.push(p.cacheHits);const n=p.reusedInventoryRecords??p.reused;if(n!==undefined)extended.cacheReused.push(n);}
      if(e.subtype==='scanner-wait'&&p.plannedWaitMs!==undefined&&p.actualWaitMs!==undefined){extended.plannedWait.push(p.plannedWaitMs);extended.actualWait.push(p.actualWaitMs);extended.waitOvershoot.push(p.actualWaitMs-p.plannedWaitMs);}
      if(e.subtype==='scanner-sync-end'){const n=p.encryptedPayloadBytes??p.bytes;if(n!==undefined)extended.encryptedBytes.push(n);}
      types[e.subtype]=(types[e.subtype]||0)+1;
      const task=p.task||'unknown',row=tasks[task]||(tasks[task]={markers:0,requestAttempts:0,requestMs:[],queueMs:[],cacheHits:0,cacheMisses:0,reused:0,duplicates:0});
      row.markers++;
      if(e.subtype==='scanner-request-end'){
        row.requestAttempts++;if(p.status!==undefined)statuses[p.status]=(statuses[p.status]||0)+1;
        const endpoint=p.endpointClass||'unknown',ep=endpoints[endpoint]||(endpoints[endpoint]={attempts:0,statuses:{},requestMs:[]});ep.attempts++;if(p.status!==undefined)ep.statuses[p.status]=(ep.statuses[p.status]||0)+1;if(p.requestMs!==undefined)ep.requestMs.push(p.requestMs);
        if(p.requestMs!==undefined)row.requestMs.push(p.requestMs);
        if(p.queueMs!==undefined)row.queueMs.push(p.queueMs);
        for(const k of ['cacheHits','cacheMisses','reused','duplicates','retries','rows','bytes'])if(p[k]!==undefined){counters[k]=(counters[k]||0)+p[k];if(k in row)row[k]+=p[k];}
      }
      if(e.subtype==='scanner-cache-end')for(const k of ['cacheHits','cacheMisses','reused','duplicates'])if(p[k]!==undefined){cacheDeltas[k]=(cacheDeltas[k]||0)+p[k];row[k]+=p[k];}
      if(e.subtype==='scanner-wait'&&p.reason)reasons[p.reason]=(reasons[p.reason]||0)+1;
      if(e.subtype==='scanner-run-end'&&p.outcome)outcomes[p.outcome]=(outcomes[p.outcome]||0)+1;
      for(const k of bySubtype[e.subtype]||[])if(p[k]!==undefined)(timing[e.subtype+'.'+k]||=[]).push(p[k]);
    }
    for(const row of Object.values(tasks)){row.requestMs=distribution(row.requestMs);row.queueMs=distribution(row.queueMs);}
    for(const k of Object.keys(timing))timing[k]=distribution(timing[k]);
    for(const ep of Object.values(endpoints))ep.requestMs=distribution(ep.requestMs);
    const stats=a=>({samples:a.length,total:a.length?a.reduce((x,y)=>x+y,0):null,mean:a.length?rounded(a.reduce((x,y)=>x+y,0)/a.length):null});
    const ranking={fieldCoverage:{},operations:extended.ranking.length,fields:{},profileReady:{true:0,false:0,missing:0},coldSample:{true:0,false:0,missing:0,numeric:0},rejections:{},rejectionSamples:0};
    for(const k of ['candidates','eligible','evidenceRows','positiveFacets','recommendations'])ranking.fields[k]=stats(extended.ranking.map(p=>p[k]).filter(integer));
    for(const p of extended.ranking){ranking.profileReady[p.profileReady===undefined?'missing':String(p.profileReady)]++;ranking.coldSample[p.coldSample===undefined?'missing':typeof p.coldSample==='number'?'numeric':String(p.coldSample)]++;if(p.rejectionCounts){ranking.rejectionSamples++;for(const [k,v] of Object.entries(p.rejectionCounts))ranking.rejections[k]=(ranking.rejections[k]??0)+v;}}
    for(const k of ['eligible','evidenceRows','positiveFacets','profileReady','coldSample','rejectionCounts']){
      const c={accepted:0,invalid:0,absent:0,unknown:0,projectionMismatch:0};
      for(const p of extended.ranking){const state=p.rankingFieldCoverage?.[k];if(state==='accepted'&&!Object.hasOwn(p,k))c.projectionMismatch++;else c[state??'unknown']++;}
      ranking.fieldCoverage[k]=c;
    }
    const paired=extended.ranking.filter(p=>integer(p.candidates)&&integer(p.eligible)&&p.eligible<=p.candidates),den=paired.reduce((a,p)=>a+p.candidates,0);
    ranking.eligibilityRate=den?paired.reduce((a,p)=>a+p.eligible,0)/den:null;
    const baseline={requests:3627,successfulRequests:3625,fastestSustainedPerMinute:67.64,backgroundPerMinute:3.32,medianRequestMs:176,medianQueueMs:310,inventoryShare:.979,rankingOperations:18,discoveredCandidates:160,recommendations:0,quickOnboardingMs:948};
    const rt=extended.requestTimes.sort((a,b)=>a-b),span=rt.length>1?rt.at(-1)-rt[0]:0;
    const comparison={baseline,observed:{requestAttempts:rt.length,successfulRequests:extended.statusSamples?extended.successes:null,inventoryShare:rt.length?extended.inventoryAttempts/rt.length:null,observedSpanRequestsPerMinute:span?(rt.length-1)*60000/span:null,medianRequestMs:timing['scanner-request-end.requestMs']?.medianMs??null,medianQueueMs:timing['scanner-request-end.queueMs']?.medianMs??null,rankingOperations:ranking.operations},note:'Observed recording span is not equivalent to sustained or background throughput. Ranking snapshots are not unique discovered bots.'};
    const additions={ranking,requestRows:stats(extended.requestRows),inventoryRows:stats(extended.inventoryRows),cacheHits:stats(extended.cacheHits),reusedInventoryRecords:stats(extended.cacheReused),waitOvershootMs:distribution(extended.waitOvershoot),plannedWaitMs:stats(extended.plannedWait),actualWaitMs:stats(extended.actualWait),encryptedPayloadBytes:stats(extended.encryptedBytes),comparison};
    return {schemaVersion:1,additions,markers,duplicates,conflictingIdentities:conflict.size,unscoped,invalid,legacy:{markers:legacyRows.length,segments:legacySegments.length,recentSegments:legacySegments.slice(0,20),waitingMarkerInterval:distribution(waitGaps)},structured:{markers:detailRows.length,types,tasks,statuses,endpoints,waitReasons:reasons,timing,requestCounterDeltas:counters,cacheOnlyCounterDeltas:cacheDeltas,terminalOutcomes:outcomes,documentRunSegments:runs.size,recentRunSegments:[...runs.values()].sort((a,b)=>b.lastTs-a.lastTs).slice(0,20)},note:'Legacy counters are per retained document segment; wait-marker spacing is not actual sleep time. Structured request counters are per-attempt deltas; overlapping timings are not additive. Missing markers do not prove a failure. No private content or live requests.'};
  }
  function mobileReport(events){
    const counts={},routes={},seen=new Set();let quarantineMax=null,unclassifiedReloads=0;
    const rules=[['bridge-missing',/sendAndroidMainTabMessage is not defined/i],['write-unconfirmed',/cloud-list-write-unconfirmed/i],['revision-conflict',/cloud list or ledger changed|cloud-list-revision-conflict/i],['quarantine',/quarantin/i],['renderer-crash',/^(renderer-crash|webview-renderer-crash)$/i],['renderer-terminated',/^(renderer-terminated|webview-renderer-terminated)$/i],['watchdog-reload',/^(watchdog-reload|webview-watchdog-reload)$/i],['intentional-discard',/^(auto-afk-discard|intentional-discard)$/i]];
    for(const e of events){if(!e||!['qol','error','lifecycle','performance'].includes(e.type))continue;
      if(e.mobileRecoveryEvidence){const m=e.mobileRecoveryEvidence;for(const [k] of rules)if(integer(m.counts?.[k]))counts[k]=(counts[k]??0)+m.counts[k];if(integer(m.quarantineMax))quarantineMax=Math.max(quarantineMax??0,m.quarantineMax);continue;}
      const p=e.payload||{}, fields=[e.subtype,e.reason,e.message,e.error,e.status,p.reason,p.error,p.message,p.status].filter(v=>typeof v==='string');
      const key=JSON.stringify([e.tabId,e.pageId,e.traceSeq??e.id??e.ts,e.subtype]);if(seen.has(key))continue;seen.add(key);
      if(e.type==='lifecycle'&&e.subtype==='page-start'&&e.navigationType==='reload'){if(e.wasDiscarded===true)counts['browser-discard-reload']=(counts['browser-discard-reload']??0)+1;else unclassifiedReloads++;}
      for(const [label,re] of rules)if(fields.some(v=>re.test(v))){counts[label]=(counts[label]??0)+1;const route=/\/chats(?:[?#]|$)/.test(e.pageUrl||'')?'chats':/\/home(?:[?#]|$)/.test(e.pageUrl||'')?'home':'other';routes[route]=(routes[route]??0)+1;if(label==='quarantine'){const n=p.removals??p.quarantinedRemovals??p.removalCount;if(integer(n))quarantineMax=Math.max(quarantineMax??0,n);}}
    }
    return {counts,routes,quarantineMax,unclassifiedReloads,note:'Observed markers only; native Android process exits and watchdog decisions require explicit forwarded evidence. Reload alone is not a crash.'};
  }
  return Object.freeze({isEvent,payload,safeEvent,report,mobileReport});
})();

// END GENERATED SCANNER MODULE
// BEGIN GENERATED COUNTER MAINTENANCE MODULE (source: diagnostic-counter-maintenance.js)
/* Passive Counter maintenance diagnostics. Contract blob 7a9862f456d5dedbde1bd5d88dd00bd144fde6a8.
 * No execution control, requests, polling, DOM reads, or acknowledgment. */
const SCI_MAINTENANCE = (() => {
  'use strict';
  const SCHEMA='counter-maintenance-v1', SOURCE='SPICYCHAT_TEST_DRIVER';
  const keys=['schema','eventId','maintenanceId','documentId','phase','observedAt','reason','outcome','visibility','before','after','timing'];
  const uuid=v=>typeof v==='string'&&v.length===36&&/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(v);
  const alias=v=>uuid(v)||typeof v==='string'&&/^\[(?:UUID|ID)-[1-9][0-9]{0,9}\]$/.test(v)&&v.endsWith(']');
  const range=(v,min,max,integer=false)=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max&&(!integer||Number.isSafeInteger(v));
  const stamp=v=>range(v,1,253402300799999,true), duration=v=>range(v,0,86400000), bool=v=>typeof v==='boolean';
  const integer=max=>v=>range(v,0,max,true);
  const pressure={mountedMessages:integer(1000000),domNodes:integer(10000000),heapUsedBytes:integer(68719476736),recentLongTaskCount:integer(1000000),recentLongTaskMs:duration,recentLongTaskWorstMs:duration,hidden:bool,focused:bool,domSampleAt:stamp};
  const timing={quietMs:duration,hydrationMs:duration,graceMs:duration,settleMs:duration,reloadToReadyMs:duration,navigationToSettleMs:duration,quietReached:bool};
  const pressureReasons=['mounted-threshold','sustained-pressure','severe-pressure'];
  const policies={reserved:{phase:'reserved',suffix:'-reserved',reasons:pressureReasons,after:false,timing:false},'dispatch-attempted':{phase:'dispatched',suffix:'',reasons:pressureReasons,after:false,timing:false},cancelled:{phase:'cancelled',suffix:'-cancelled',reasons:['final-guard-or-dispatch-failed'],after:false,timing:false},'same-document-no-reload':{phase:'cancelled',suffix:'-finished',reasons:['abandoned-reservation'],after:true,timing:false},'observed-new-document':{phase:'completed',suffix:'-finished',reasons:['post-reload-history-ready'],after:true,timing:true}};
  // Read descriptors rather than invoking untrusted getters. Exact shallow shapes
  // also prevent arbitrary nesting, cycles, symbol keys and toJSON hooks.
  function exact(o,expected){
    if(!o||typeof o!=='object'||Array.isArray(o))return false;
    const proto=Object.getPrototypeOf(o);if(proto!==Object.prototype&&proto!==null)return false;
    const actual=Reflect.ownKeys(o);if(actual.length!==expected.length)return false;
    return actual.every(k=>typeof k==='string'&&expected.includes(k)&&(()=>{const d=Object.getOwnPropertyDescriptor(o,k);return d.enumerable&&Object.hasOwn(d,'value');})());
  }
  const nullable=(v,fn)=>v===null||fn(v);
  const groupValid=(o,rules)=>o===null||exact(o,Object.keys(rules))&&Object.entries(rules).every(([k,f])=>nullable(o[k],f));
  const withinBytes=s=>typeof s==='string'&&s.length<=8192&&new TextEncoder().encode(s).length<=8192;
  const copyGroup=(o,rules)=>o===null?null:Object.fromEntries(Object.keys(rules).map(k=>[k,o[k]]));
  function canonicalEvent(e,allowAliases=false){
    try{
      if(!exact(e,keys)||e.schema!==SCHEMA||!stamp(e.observedAt))return null;
      const identity=allowAliases?alias:uuid;
      if(!identity(e.maintenanceId)||!identity(e.documentId)||typeof e.eventId!=='string'||e.eventId.length>80)return null;
      const p=typeof e.outcome==='string'&&Object.hasOwn(policies,e.outcome)?policies[e.outcome]:null;
      if(!p||e.phase!==p.phase||e.eventId!==e.maintenanceId+p.suffix||!nullable(e.reason,v=>p.reasons.includes(v))||!nullable(e.visibility,v=>v==='visible'||v==='hidden'))return null;
      if(!groupValid(e.before,pressure)||!groupValid(e.after,pressure)||!groupValid(e.timing,timing)||!p.after&&e.after!==null||!p.timing&&e.timing!==null)return null;
      const out=Object.fromEntries(keys.map(k=>[k,e[k]]));out.before=copyGroup(e.before,pressure);out.after=copyGroup(e.after,pressure);out.timing=copyGroup(e.timing,timing);
      return withinBytes(JSON.stringify(out))?out:null;
    }catch(_){return null;}
  }
  function receive(envelope,context){
    try{if(context?.sameWindow!==true||typeof context.expectedOrigin!=='string'||context.origin!==context.expectedOrigin||!exact(envelope,['source','type','event'])||envelope.source!==SOURCE||envelope.type!==SCHEMA)return null;return canonicalEvent(envelope.event);}catch(_){return null;}
  }
  const validate=(e,c)=>receive(e,c)!==null;
  function aliasEvent(e,map){const clean=canonicalEvent(e);if(!clean)return null;const m=map(clean.maintenanceId),d=map(clean.documentId);return {...clean,maintenanceId:m,documentId:d,eventId:m+clean.eventId.slice(clean.maintenanceId.length)};}
  const legacyKey=e=>JSON.stringify([e.eventId,e.documentId,e.observedAt]);
  function analyze(input,allowAliases=false){
    const raw=Array.isArray(input.observations)?input.observations:[],capacity=Number.isSafeInteger(input.capacity)&&input.capacity>=0?input.capacity:raw.length;
    const retained=raw.slice(Math.max(0,raw.length-capacity)),truncated=raw.length>capacity,ids=new Map(),ops=new Map();let invalid=0,duplicates=0;
    const getOp=m=>{if(!ops.has(m))ops.set(m,{phases:new Map(),ids:new Set(),conflict:false});return ops.get(m);};
    for(const row of retained){const e=canonicalEvent(row?.event,allowAliases);if(!e){invalid++;continue;}const sig=JSON.stringify(e),key=e.eventId;let id=ids.get(key);if(!id){id={variants:new Map()};ids.set(key,id);}if(id.variants.has(sig)){duplicates++;continue;}id.variants.set(sig,e);const op=getOp(e.maintenanceId);op.ids.add(key);if(!op.phases.has(e.phase))op.phases.set(e.phase,new Set());op.phases.get(e.phase).add(key);}
    let identityConflicts=0,ambiguousPhases=0,terminalConflicts=0,verifiedCompletions=0;const attemptKeys=new Set(),producerAttemptIds=new Set(),phaseCounts={reserved:0,dispatched:0,cancelled:0,completed:0},cleanCompleted=[];
    for(const id of ids.values())if(id.variants.size>1)identityConflicts++;
    const evidence=new Map();for(const i of input.independent||[]){if(!evidence.has(i.maintenanceId))evidence.set(i.maintenanceId,[]);evidence.get(i.maintenanceId).push(i);}
    for(const [m,op] of ops){const identityConflict=[...op.ids].some(id=>ids.get(id).variants.size>1),ambiguous=[...op.phases.values()].filter(s=>s.size>1).length,terminal=op.phases.has('cancelled')&&op.phases.has('completed');ambiguousPhases+=ambiguous;if(terminal)terminalConflicts++;op.conflict=identityConflict||!!ambiguous||terminal;
      for(const [phase,group] of op.phases){phaseCounts[phase]++;if(phase==='dispatched'){for(const id of group){producerAttemptIds.add(id);for(const e of ids.get(id).variants.values())if(e.phase==='dispatched')attemptKeys.add(legacyKey(e));}}}
      if(!op.conflict&&op.phases.has('completed')){const id=[...op.phases.get('completed')][0],e=ids.get(id).variants.values().next().value;cleanCompleted.push(e);const candidates=evidence.get(m)||[];if(candidates.length===1&&candidates[0].documentDeparture===true&&candidates[0].sameTabNavigation===true&&candidates[0].readiness===true)verifiedCompletions++;}
    }
    const identity=allowAliases?alias:uuid,legacyOnly=new Set();for(const e of input.legacy||[])if(e.action==='maintenance-reload'&&identity(e.eventId)&&identity(e.documentId)&&stamp(e.observedAt)&&!attemptKeys.has(legacyKey(e)))legacyOnly.add(legacyKey(e));
    return {summary:{uniqueIdentities:ids.size,identityConflicts,ambiguousPhases,terminalConflicts,dispatchAttempts:producerAttemptIds.size+legacyOnly.size,verifiedCompletions,truncated},ids,ops,phaseCounts,cleanCompleted,invalid,duplicates};
  }
  const aggregate=x=>analyze(x).summary;
  // Receiver metadata is deliberately outside the validated producer object.
  // Local capture and export both use this fixed projection; no sender URL,
  // account/conversation identity, arbitrary text or browser document ID retained.
  function retainedProjection(row,allowAliases=false){
    if(row?.type!=='counter-maintenance'||row.subtype!==SCHEMA)return null;
    const evidence=canonicalEvent(row.maintenanceEvidence,allowAliases);
    if(!evidence||!stamp(row.ts))return null;
    const out={type:'counter-maintenance',subtype:SCHEMA,ts:row.ts,maintenanceEvidence:evidence};
    if(Number.isSafeInteger(row.id)&&row.id>0)out.id=row.id;
    if(Number.isSafeInteger(row.tabId)&&row.tabId>=0)out.tabId=row.tabId;
    if(typeof row.pageId==='string'&&(/^[a-z0-9]{1,40}-[a-z0-9]{1,80}$/.test(row.pageId)||allowAliases&&alias(row.pageId)))out.pageId=row.pageId;
    if(stamp(row.receivedAt))out.receivedAt=row.receivedAt;
    return out;
  }
  // Production aggregation uses only ordinary retained records. A legacy marker
  // matches a wire attempt only with the exact producer identity and source time.
  function report(events,logical,episodes,bounds){
    const observations=[],legacy=[],receiptScopes=new Map(),legacyRows=new Map(),legacyIdKeys=new Map(),episodeByKey=new Map();let invalid=0,unscopedLegacy=0;
    for(const e of episodes){if(e.maintenanceKey){if(!episodeByKey.has(e.maintenanceKey))episodeByKey.set(e.maintenanceKey,[]);episodeByKey.get(e.maintenanceKey).push(e);}}
    const noteScope=(map,k,s)=>{if(!map.has(k))map.set(k,{scopes:new Set(),missing:false});const item=map.get(k);if(s)item.scopes.add(s);else item.missing=true;};
    const oneScope=x=>x&&!x.missing&&x.scopes.size===1?[...x.scopes][0]:null;
    const scope=e=>Number.isSafeInteger(e.tabId)&&typeof e.pageId==='string'&&e.pageId.length<=256?JSON.stringify([e.tabId,e.pageId]):null;
    for(const row of events){if(row.type!=='counter-maintenance')continue;const e=canonicalEvent(row.maintenanceEvidence,true);if(!e){invalid++;continue;}observations.push({event:e,receiptAt:row.ts});const k=JSON.stringify(e);noteScope(receiptScopes,k,scope(row));}
    for(const row of logical){if(row.role!=='counter'||!['maintenance-reload','counter-maintenance-reload'].includes(row.action||row.subtype))continue;const e={action:'maintenance-reload',eventId:row.counterEvidence?.markerRef,documentId:row.driverPath,observedAt:row.counterEvidence?.at};if(!alias(e.eventId)||!alias(e.documentId)||!stamp(e.observedAt)){unscopedLegacy++;continue;}legacy.push(e);const k=legacyKey(e);noteScope(legacyRows,k,scope(row));if(!legacyIdKeys.has(e.eventId))legacyIdKeys.set(e.eventId,new Set());legacyIdKeys.get(e.eventId).add(k);}
    const a=analyze({observations,legacy},true),independent=[];let exactLegacyCoemissions=0,ambiguousReceiverScopes=0;
    // Retained scope and receiver metadata are not part of structural producer
    // equality. Independent verification is stricter than producer deduplication.
    for(const [m,op] of a.ops){if(op.conflict)continue;const one=p=>{const set=op.phases.get(p);return set?.size===1?a.ids.get([...set][0]).variants.values().next().value:null;};const d=one('dispatched'),c=one('completed');if(!d)continue;const k=legacyKey(d),ls=legacyRows.get(k),ds=receiptScopes.get(JSON.stringify(d));const dsId=oneScope(ds),lsId=oneScope(ls);if(dsId&&lsId&&lsId===dsId&&legacyIdKeys.get(d.eventId)?.size===1)exactLegacyCoemissions++;else{if(ls)ambiguousReceiverScopes++;continue;}
      if(!c)continue;const csId=oneScope(receiptScopes.get(JSON.stringify(c)));if(!csId){ambiguousReceiverScopes++;continue;}const matched=(episodeByKey.get(k)||[]).filter(x=>x.departureScope===dsId&&x.arrivalScope===csId&&x.outcome==='completed-observed'&&x.departureAt!=null&&x.arrivalAt!=null&&x.readyAt!=null&&c.observedAt>=x.arrivalAt&&Math.abs(c.observedAt-x.readyAt)<=30000);
      if(matched.length===1)independent.push({maintenanceId:m,documentDeparture:true,sameTabNavigation:true,readiness:true});
    }
    // A verified count cannot exceed unconflicted completions with independent
    // same-tab departure, new document and exact next-number readiness evidence.
    const verified=independent.length;
    const completionGroups=(visibilityFor)=>{const groups={};for(const v of ['visible','hidden','unknown']){const list=a.cleanCompleted.filter(e=>visibilityFor(e)===v),paired=list.filter(e=>e.before&&e.after);const med=xs=>{const n=xs.filter(x=>typeof x==='number').sort((a,b)=>a-b);return n.length?(n[(n.length-1)>>1]+n[n.length>>1])/2:null;};const metrics={};for(const k of Object.keys(pressure).filter(k=>!['hidden','focused','domSampleAt'].includes(k))){const p=paired.filter(e=>typeof e.before[k]==='number'&&typeof e.after[k]==='number');metrics[k]={pairs:p.length,medianBefore:med(p.map(e=>e.before[k])),medianAfter:med(p.map(e=>e.after[k]))};}groups[v]={producerCompletions:list.length,pairedPressure:metrics,medianReservationToReadyMs:med(list.map(e=>e.timing?.reloadToReadyMs)),medianReservationToSettleMs:med(list.map(e=>e.timing?.navigationToSettleMs))};}return groups;};
    const byVisibility=completionGroups(e=>e.visibility??'unknown');
    // Do not use completion visibility as a substitute for dispatch visibility.
    const byDispatchVisibility=completionGroups(e=>{const op=a.ops.get(e.maintenanceId),set=op?.phases.get('dispatched');if(op?.conflict||set?.size!==1)return 'unknown';const row=a.ids.get([...set][0]);if(row?.variants.size!==1)return 'unknown';const d=row.variants.values().next().value;const ds=oneScope(receiptScopes.get(JSON.stringify(d))),cs=oneScope(receiptScopes.get(JSON.stringify(e)));return ds&&cs&&JSON.parse(ds)[0]===JSON.parse(cs)[0]&&d.observedAt<=e.observedAt?d.visibility??'unknown':'unknown';});
    const phaseCoverage={cleanOperations:0,conflictingOperations:0,completeTriples:0,missingReservation:0,missingDispatch:0,missingTerminal:0};
    for(const op of a.ops.values()){if(op.conflict){phaseCoverage.conflictingOperations++;continue;}phaseCoverage.cleanOperations++;const r=op.phases.has('reserved'),d=op.phases.has('dispatched'),t=op.phases.has('completed')||op.phases.has('cancelled');if(r&&d&&t)phaseCoverage.completeTriples++;if(!r)phaseCoverage.missingReservation++;if(!d)phaseCoverage.missingDispatch++;if(!t)phaseCoverage.missingTerminal++;}
    const cap=bounds?.retentionLimit,retained=bounds?.retainedEvents;const sampleTruncated=bounds?.scope==='ui-sample'&&typeof retained==='number'&&retained>events.length;return {...a.summary,truncated:sampleTruncated?true:null,verifiedCompletions:verified,wireObservations:observations.length,invalidWireObservations:invalid+a.invalid,duplicateRepresentations:a.duplicates,producerOperations:a.ops.size,phaseObservations:a.phaseCounts,unconflictedProducerCompletions:a.cleanCompleted.length,exactLegacyCoemissions,ambiguousReceiverScopes,unscopedLegacyAttempts:unscopedLegacy,byVisibility,byDispatchVisibility,phaseCoverage,coverage:{scope:bounds?.scope||'retained-input',retainedEvents:retained??null,retentionLimit:cap??null,possibleEviction:typeof cap==='number'&&typeof retained==='number'?retained>=cap:null,missingPhases:'unknown',note:'Retained observations only; earlier conflicts may have been evicted. Dispatch count is one per producer dispatch identity plus unmatched exact legacy tuples; unscoped legacy attempts are reported separately. Null truncation means past eviction cannot be established from the retained rows. Producer completion is not independent navigation proof. Timing is reservation-relative; visibility is source phase visibility, not sample visibility.'}};
  }
  return {SCHEMA,SOURCE,canonicalEvent,receive,validate,withinBytes,aggregate,aliasEvent,retainedProjection,report};
})();
if(typeof module==='object'&&module.exports)module.exports=SCI_MAINTENANCE;
// END GENERATED COUNTER MAINTENANCE MODULE
// BEGIN GENERATED SCT BACKGROUND MODULES
// Static bundle for Chromium workers and Firefox event pages.
// Refresh after changing SCT modules: bat\Refresh-InspectorBackground.ps1

// sct-core.js
/* SCT v1: strict metadata projection shared by isolated capture, worker and export.
   No network transport, page credentials, or raw authoring content. */
(function (root) {
  'use strict';
  const PROTOCOL = 'sct.community.v1';
  const MODES = ['disabled','health','editor','publication','errors','full'];
  const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const EXT_ID = /^[a-p]{32}$/;
  const TYPES = ['lorebook','lorebook-entry','chatbot','rulebook','group'];
  const CORRELATION = ['projectId','releaseId','publicationJobId','operationId','internalCreationId','nativeCreationId','internalEntryId','nativeEntryId','revisionId','syntheticJobId'];
  const ACTIONS = ['create','edit','delete','save','publish','unpublish','visibility','attach','detach','import','export','read','unknown'];
  const PHASES = ['start','attempt','submission','response','verification','failure','interruption','recovery','completion','observation'];
  const OUTCOMES = ['http-success','http-error','rate-limited','network-error','validation-failed','pending','readback-match','readback-mismatch','native-ui-observed','journal-reported','manual-check','reported-success','reported-failure','unknown'];
  const REASONS = ['watchdog','form-changed','keyword-changed','validation','rate-limit','navigation','freeze','reload','background','cancelled','timeout','unavailable','unknown'];
  const STAGES = ['package-validation','native-association','field-comparison','entry-comparison','form-preparation','native-save','native-acknowledgement','native-readback','serialization','compression','parsing','transfer','storage','batch','duplicate-prevention','cancellation'];
  const EVIDENCE = ['intent-reported','request-reported','response-reported','readback-reported','comparison-reported','journal-reported','measurement-reported','unknown','page-observed','qol-reported','operator-reported','inspector-receipt','native-response-observed','native-readback-observed'];
  const FIELDS = ['name','title','greeting','personality','scenario','example-dialogue','tags','visibility','avatar','description','entry-name','keywords','entry-content','entry-order','rulebook-rules','group-members','attachments','exampleDialogue','exampleDialogues','personalityVisibility','allowInGroups','cover','lorebook','rulebook','voice','members','firstSpeaker','entries','entryName','secondaryKeywords','content','priority','enabled','constant','selective','caseSensitive','probability','depth','role','meters','combinedRules','statusLine'];
  const FIELD_RESULTS = ['match','mismatch','missing','unknown','unavailable','unsupported','unverified','not-checked'];
  const METRICS = ['packageBytes','compressedBytes','transferredBytes','serializationMs','compressionMs','parsingMs','transferMs','storageMs','batchSize','batchIndex','batches','transferredEntries','duplicateEntries','interruptedBatches','storageReads','storageWrites','longTasks','longTaskMs','repeatedTransfers','processedEntries','totalEntries','remainingEntries','batchCount','reads','writes','duplicates','retries','resumes'];
  const ERROR_CLASSES=['network','timeout','rate-limit','http','validation','permission','cancelled','interrupted','storage','unavailable','unknown'];
  const EVENTS = ['health','navigation','visibility','performance','editor-action','editor-state','validation','network','import-state','operation','error'];
  const SOURCES = ['page-bridge-untrusted','isolated-dom-observation','browser-lifecycle-observation','browser-performance-observation','qol-page-untrusted','local-operator','authorized-extension'];
  const ROUTES = ['lorebook-editor','lorebook-list','chatbot-editor','chatbot-list','rulebook-editor','rulebook-list','group-editor','group-list','other'];
  const HEALTH = ['attached','page-show','page-hide','freeze','resume','online','offline','route-enter','route-leave','route-change','expired','bridge-ready','coverage'];
  const N = (v, max = 1e12) => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= max ? v : undefined;
  const I = (v, max = 1e12) => Number.isSafeInteger(v) && v >= 0 && v <= max ? v : undefined;
  const B = v => typeof v === 'boolean' ? v : undefined;
  const E = (v, list) => typeof v === 'string' && list.includes(v) ? v : undefined;
  const id = v => typeof v === 'string' && UUID.test(v) ? v.toLowerCase() : undefined;
  const version = v => typeof v === 'string' && /^\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(v) ? v : undefined;
  const requestId = v => typeof v === 'string' && /^[fx]-[a-z0-9]{5,16}-\d{1,10}$/.test(v) ? v : undefined;
  const compact = v => Object.fromEntries(Object.entries(v).filter(([,x]) => x !== undefined));
  function correlation(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
    const out = {};
    for (const k of CORRELATION) { const v=id(raw[k]); if(v) out[k]=v; }
    const type = E(raw.creationType,TYPES); if(type) out.creationType=type;
    return out;
  }
  function route(path) {
    if (typeof path !== 'string' || path.length > 512) return {category:'other'};
    const p=path.replace(/^\/[a-z]{2}(?=\/)/i,'').split('/').filter(Boolean);
    if(p[0]==='my-creations' && p.length===2) {
      const type=({chatbots:'chatbot',lorebooks:'lorebook',rulebooks:'rulebook',groups:'group'})[p[1]];
      if(type) return {category:type+'-list',creationType:type};
    }
    const type=E(p[0],['lorebook','chatbot','rulebook','group']);
    if(type && ['create','edit','new'].includes(p[1]) && p.length<=4 && (!p[2]||id(p[2])) && (!p[3]||['entries','edit','settings'].includes(p[3]))) return compact({category:type+'-editor',creationType:type,nativeCreationId:id(p[2])});
    if(p[0]==='create' && E(p[1],['lorebook','chatbot','rulebook','group']) && p.length===2) return {category:p[1]+'-editor',creationType:p[1]};
    return {category:'other'};
  }
  function endpoint(url, method) {
    if(typeof url!=='string'||url.length>2048) return null;
    let u;try{u=new URL(url);}catch(_){return null;}
    if(u.protocol!=='https:'||u.port||u.username||u.password||!['prod.nd-api.com','spicychat.ai','api.spicychat.ai'].includes(u.hostname))return null;
    method=E(String(method||'').toUpperCase(),['GET','POST','PUT','PATCH','DELETE']);if(!method)return null;
    const p=u.pathname.replace(/^\/v\d+\//,'/').split('/').filter(Boolean);
    const type=({lorebooks:'lorebook',characters:'chatbot',rulebooks:'rulebook',groups:'group'})[p[0]];
    if(!type||p.length>4||p[1]&&!id(p[1]))return null;
    let kind=type, target='creation', nativeCreationId=id(p[1]),nativeEntryId,relatedNativeId;
    if(p.length>=3){
      if(type==='lorebook'&&p[2]==='entries'&&(!p[3]||id(p[3]))){kind='lorebook-entry';target='entries';nativeEntryId=id(p[3]);}
      else if(['publish','unpublish','visibility','moderation','attachments','characters','lorebooks','rulebooks','groups'].includes(p[2])&&(!p[3]||id(p[3]))){target=p[2];relatedNativeId=id(p[3]);}
      else return null;
    }
    if(method==='GET'&&!nativeCreationId)return null; // no personal listing reads
    let action=method==='GET'?'read':method==='DELETE'?'delete':method==='POST'?'create':'edit';
    if(['publish','unpublish','visibility'].includes(target)&&method!=='GET')action=target;
    if(['attachments','characters','lorebooks','rulebooks','groups'].includes(target)&&method!=='GET')action=method==='DELETE'?'detach':'attach';
    return compact({creationType:kind,nativeCreationId,nativeEntryId,relatedNativeId,endpoint:`${type}/${target}${nativeEntryId?'/:entry':''}`,method,action});
  }
  const ENDPOINT_RE=/^(?:lorebook|chatbot|rulebook|group)\/(?:creation|entries|publish|unpublish|visibility|moderation|attachments|characters|lorebooks|rulebooks|groups)(?:\/:entry)?$/;
  function headers(raw) {
    const out={}; if(!raw||typeof raw!=='object')return out;
    for(const k of ['retry-after','ratelimit-limit','ratelimit-remaining','ratelimit-reset','x-ratelimit-limit','x-ratelimit-remaining','x-ratelimit-reset']){
      const v=raw[k]; if(typeof v==='number'&&I(v)!==undefined)out[k]=v;
      else if(typeof v==='string'&&/^\d{1,12}$/.test(v))out[k]=Number(v);
    }return out;
  }
  function counts(raw) {if(!raw||typeof raw!=='object')return undefined;const out={};for(const k of ['processed','total','created','skipped','remaining','expected','observed','retries','resumes','entries']){const v=I(raw[k],1000000);if(v!==undefined)out[k]=v;}return Object.keys(out).length?out:undefined;}
  function metrics(raw) {if(!raw||typeof raw!=='object'||Array.isArray(raw))return undefined;const out={};for(const k of METRICS){const v=k.endsWith('Ms')?N(raw[k],86400000):I(raw[k],k.endsWith('Bytes')?1e12:1000000);if(v!==undefined)out[k]=v;}return Object.keys(out).length?out:undefined;}
  function network(raw) {
    if(!raw||raw.type!=='network'||!['xhr-request','fetch-request','xhr-response','fetch-response','fetch-error','xhr-error','network-incomplete'].includes(raw.subtype))return null;
    const ep=endpoint(raw.requestedUrl||raw.url,raw.method);if(!ep)return null;
    const submission=raw.subtype.endsWith('request');const status=I(raw.status,599);
    const body=raw.body&&typeof raw.body==='object'&&!Array.isArray(raw.body)?raw.body:null;
    const record=body?.lorebook||body?.character||body?.rulebook||body?.group||body?.entry||body;
    const nativeResponseId=id(record?.id);
    const c=counts({entries:record?.num_entries,observed:Array.isArray(record?.entries)?record.entries.length:undefined});
    const errorCode=typeof body?.code==='string'&&/^SC-\d{3}-\d{4}$/.test(body.code)?body.code:typeof body?.error_code==='string'&&/^SC-\d{3}-\d{4}$/.test(body.error_code)?body.error_code:undefined;
    const failure=raw.subtype.endsWith('error')||raw.subtype==='network-incomplete'||status===0||status>=400;
    return compact({kind:'network',source:'page-bridge-untrusted',...ep,phase:submission?'submission':failure?'failure':'response',requestId:requestId(raw.requestId),status,durationMs:N(raw.durationMs,86400000),outcome:submission?undefined:status===429?'rate-limited':status===0||raw.subtype.endsWith('error')?'network-error':status>=400?'http-error':status>=200&&status<300?'http-success':'unknown',nativeResponseId,visibility:E(record?.visibility,['public','private','unlisted','draft']),publicationStatus:E(record?.publication_status||record?.moderation_status,['draft','pending','approved','rejected','published','unpublished','under-review']),counts:c,errorCode,rateHeaders:submission?undefined:headers(raw.headers),aborted:B(raw.aborted)});
  }
  function safeEvent(raw, sourceOverride) {
    if(!raw||typeof raw!=='object'||Array.isArray(raw))return null;
    const kind=E(raw.kind,EVENTS),source=E(sourceOverride||raw.source,SOURCES);if(!kind||!source)return null;
    const out=compact({kind,source,phase:E(raw.phase,PHASES),action:E(raw.action,ACTIONS),creationType:E(raw.creationType,TYPES),route:E(raw.route,ROUTES),health:E(raw.health,HEALTH),outcome:E(raw.outcome,OUTCOMES),reason:E(raw.reason,REASONS),nativeCreationId:id(raw.nativeCreationId),nativeEntryId:id(raw.nativeEntryId),nativeResponseId:id(raw.nativeResponseId),relatedNativeId:id(raw.relatedNativeId),visibility:E(raw.visibility,['public','private','unlisted','draft']),publicationStatus:E(raw.publicationStatus,['draft','pending','approved','rejected','published','unpublished','under-review']),requestId:requestId(raw.requestId),endpoint:typeof raw.endpoint==='string'&&ENDPOINT_RE.test(raw.endpoint)?raw.endpoint:undefined,method:E(raw.method,['GET','POST','PUT','PATCH','DELETE']),status:I(raw.status,599),durationMs:N(raw.durationMs,86400000),errorKind:E(raw.errorKind,['script-error','unhandled-rejection','bridge-load-failure']),errorCode:typeof raw.errorCode==='string'&&/^SC-\d{3}-\d{4}$/.test(raw.errorCode)?raw.errorCode:undefined,rateHeaders:raw.rateHeaders?headers(raw.rateHeaders):undefined,counts:counts(raw.counts),aborted:B(raw.aborted),hidden:B(raw.hidden),trustedClick:B(raw.trustedClick),savePresent:B(raw.savePresent),saveEnabled:B(raw.saveEnabled),formPresent:B(raw.formPresent),validationIndicator:B(raw.validationIndicator),qolHiddenPaused:B(raw.qolHiddenPaused),pendingWrite:B(raw.pendingWrite),previousConfirmed:B(raw.previousConfirmed),wasDiscarded:B(raw.wasDiscarded),persisted:B(raw.persisted),qolVersion:version(raw.qolVersion),importPhase:E(raw.importPhase,['running','completed','interrupted','paused','preparing','cancelled','unknown']),performanceType:E(raw.performanceType,['long-task','long-animation-frame']),dropped:I(raw.dropped,1000000),unconfirmed:I(raw.unconfirmed,1000000)});
    // Correlation is never copied from page/DOM telemetry. Only authorized sender
    // or local UI, and recording metadata written by the worker, can supply it.
    if(source==='authorized-extension'||source==='local-operator'){out.correlation=correlation(raw.correlation);if(!out.creationType)out.creationType=out.correlation.creationType; const stage=E(raw.operationStage,STAGES), evidence=E(raw.evidenceClass,EVIDENCE), m=metrics(raw.metrics);if(stage)out.operationStage=stage;if(evidence)out.evidenceClass=evidence;if(m)out.metrics=m;const http=I(raw.httpStatus,599),err=E(raw.errorClass,ERROR_CLASSES);if(http===0||http>=100)out.httpStatus=http;if(err)out.errorClass=err;if(Array.isArray(raw.fieldChecks)){const seen=new Set(),checks=[];for(const x of raw.fieldChecks.slice(0,32)){const field=E(x?.field,FIELDS),result=E(x?.result,FIELD_RESULTS);if(field&&result&&!seen.has(field)){seen.add(field);checks.push({field,result});}}if(checks.length)out.fieldChecks=checks;}}
    if(kind==='network'&&(!out.endpoint||!out.method||!['submission','response','failure'].includes(out.phase)))return null;
    if(kind==='operation'&&(!['authorized-extension','local-operator'].includes(source)||!out.phase||!out.correlation?.operationId))return null;
    return out;
  }
  function active(config, now=Date.now()){return !!(config&&id(config.recordingId)&&MODES.includes(config.mode)&&config.mode!=='disabled'&&Number.isFinite(config.expiresAt)&&config.expiresAt>now);}
  function accepts(mode,event){
    if(!MODES.includes(mode)||mode==='disabled'||!event)return false;
    if(mode==='health')return ['health','navigation','visibility','performance','error'].includes(event.kind)&&(event.kind!=='performance'||event.durationMs>=1000);
    if(mode==='errors')return event.kind!=='editor-state'&&!(event.kind==='network'&&event.method==='GET'&&event.phase!=='failure')&&!(event.kind==='performance'&&event.durationMs<500);
    return true;
  }
  function config(raw,now=Date.now()) {
    const mode=E(raw?.mode,MODES.filter(x=>x!=='disabled'));if(!mode)throw Error('Choose a recording mode.');
    const durationHours=Math.max(0.25,Math.min(mode==='full'?1:168,N(raw.durationHours,168)|| (mode==='full'?0.5:24)));
    const maxEvents=Math.max(1000,Math.min(50000,I(raw.maxEvents,50000)||30000));
    const retentionDays=Math.max(1,Math.min(30,I(raw.retentionDays,30)||7));
    const scope=raw.scope==='all-editors'?'all-editors':'selected-tab';
    const tabId=I(raw.tabId,2147483647);if(scope==='selected-tab'&&tabId===undefined)throw Error('Select an editor tab.');
    const peerId=typeof raw.peerId==='string'&&EXT_ID.test(raw.peerId)?raw.peerId:undefined;
    if(raw.peerId&&!peerId)throw Error('Authorized peer must be a Chromium extension ID.');
    return compact({mode,scope,tabId:scope==='selected-tab'?tabId:undefined,peerId,recordingId:crypto.randomUUID(),startedAt:now,expiresAt:now+durationHours*3600000,maxEvents,retentionDays,correlation:correlation(raw.correlation),protocol:PROTOCOL,transfer:'disabled'});
  }
  function summarize(rows,recording){
    const kinds={},phases={},outcomes={},requests=new Map(),streams=new Map(),operations=new Map(),attemptQueues=new Map(),clickDelays=[];let attempts=0,matchedAttempts=0,ambiguousAttempts=0,repeatedAttemptCandidates=0;let expectedObservedMismatches=0,reportedVerification=0,missing=0,unmatchedResponses=0,duplicateSubmissions=0,operationOverflow=0,requestOverflow=0,bufferDrops=0,unconfirmed=0,longTasks=0,longTaskMs=0,first=null,last=null;
    for(const r of rows){const e=r.event||{};first=first===null?r.ts:Math.min(first,r.ts);last=last===null?r.ts:Math.max(last,r.ts);kinds[e.kind]=(kinds[e.kind]||0)+1;if(e.phase)phases[e.phase]=(phases[e.phase]||0)+1;if(e.outcome)outcomes[e.outcome]=(outcomes[e.outcome]||0)+1;
      const st=streams.get(r.streamId)||{min:r.sequence,max:r.sequence,count:0};st.min=Math.min(st.min,r.sequence);st.max=Math.max(st.max,r.sequence);st.count++;streams.set(r.streamId,st);
      if(e.counts?.expected!==undefined&&e.counts?.observed!==undefined&&e.counts.expected!==e.counts.observed)expectedObservedMismatches++;if(e.phase==='verification')reportedVerification++;bufferDrops+=e.dropped||0;unconfirmed+=e.unconfirmed||0;
      if(e.kind==='performance'){longTasks++;longTaskMs+=e.durationMs||0;}
      if(e.kind==='editor-action'&&e.phase==='attempt'&&['save','create','edit','delete','publish','unpublish','visibility','attach','detach'].includes(e.action)){
        attempts++;const key=r.streamId+'|'+(e.creationType==='lorebook-entry'?'lorebook':e.creationType||'unknown')+'|'+(e.nativeCreationId||'new');const list=(attemptQueues.get(key)||[]).filter(a=>r.ts-a.ts<=5000);if(list.some(a=>a.action===e.action&&r.ts-a.ts<=1000))repeatedAttemptCandidates++;list.push({ts:r.ts,action:e.action});attemptQueues.set(key,list.slice(-64));
      }
      if(e.kind==='network'&&e.phase==='submission'&&e.method!=='GET'){
        const key=r.streamId+'|'+(e.creationType==='lorebook-entry'?'lorebook':e.creationType||'unknown')+'|'+(e.nativeCreationId||'new');const list=(attemptQueues.get(key)||[]).filter(a=>r.ts>=a.ts&&r.ts-a.ts<=5000);const compatible=list.filter(a=>a.action===e.action||(a.action==='save'&&['create','edit'].includes(e.action)));if(compatible.length===1){matchedAttempts++;clickDelays.push(r.ts-compatible[0].ts);list.splice(list.indexOf(compatible[0]),1);}else if(compatible.length>1)ambiguousAttempts++;attemptQueues.set(key,list);
      }
      if(e.kind==='network'&&e.requestId){const k=r.streamId+'|'+e.requestId;let req=requests.get(k);if(!req){if(requests.size>=50000){requestOverflow++;continue;}req={submissions:0,responses:0,first:null,last:null,write:e.method!=='GET'};requests.set(k,req);}if(e.phase==='submission'){req.submissions++;req.first=req.first===null?r.ts:Math.min(req.first,r.ts);}else{req.responses++;req.last=req.last===null?r.ts:Math.max(req.last,r.ts);}}
      if(e.kind==='operation'&&e.correlation?.operationId){const k=e.correlation.operationId;let o=operations.get(k);if(!o){if(operations.size>=5000){operationOverflow++;continue;}o={operationId:k,firstAt:r.ts,lastAt:r.ts,phases:{},reportedVerification:0};operations.set(k,o);}o.firstAt=Math.min(o.firstAt,r.ts);o.lastAt=Math.max(o.lastAt,r.ts);o.phases[e.phase]=(o.phases[e.phase]||0)+1;if(e.phase==='verification')o.reportedVerification++;if(e.operationStage){o.stageCounts??={};o.stageCounts[e.operationStage]=(o.stageCounts[e.operationStage]||0)+1;}if(e.metrics){o.metricMaxima??={};for(const [k,v] of Object.entries(e.metrics))if(METRICS.includes(k)&&Number.isFinite(v))o.metricMaxima[k]=Math.max(o.metricMaxima[k]??0,v);}}
    }
    for(const st of streams.values())missing+=Math.max(0,st.max-st.min+1-st.count)+st.min;
    let unresolved=0,unresolvedWrites=0,maxUnresolvedWriteAgeMs=0;for(const r of requests.values()){if(r.submissions&&!r.responses){unresolved++;if(r.write){unresolvedWrites++;maxUnresolvedWriteAgeMs=Math.max(maxUnresolvedWriteAgeMs,(last||0)-(r.first||0));}}if(!r.submissions&&r.responses)unmatchedResponses++;duplicateSubmissions+=Math.max(0,r.submissions-1);}
    return {events:rows.length,firstObservedAt:first,lastObservedAt:last,kinds,phases,outcomes,streams:streams.size,missingSequencesWithinObservedStreams:missing,reportedBufferDrops:bufferDrops,reportedUnconfirmedDelivery:unconfirmed,retentionOrCapacityDrops:recording?.droppedCap||0,conflictingSequenceRows:recording?.conflicts||0,invalidEvents:recording?.invalid||0,duplicateRowsIgnored:recording?.duplicates||0,network:{requestKeys:requests.size,unresolved,unresolvedWrites,unmatchedResponses,maxUnresolvedWriteAgeAtLastObservationMs:maxUnresolvedWriteAgeMs,duplicateSubmissionObservations:duplicateSubmissions,overflow:requestOverflow},editorAttempts:{observed:attempts,matchedSubmissionCandidates:matchedAttempts,withoutUniqueSubmissionCandidate:attempts-matchedAttempts,ambiguousSubmissionCandidates:ambiguousAttempts,repeatedAttemptCandidates,medianClickToSubmissionMs:clickDelays.length?clickDelays.sort((a,b)=>a-b)[Math.floor(clickDelays.length/2)]:null,scope:'same stream, creation and compatible action within 5 seconds; candidates only, not verified causality'},performance:{longTasks,longTaskMs:Math.round(longTaskMs*10)/10},operationSpans:[...operations.values()].map(o=>({...o,observedSpanMs:o.lastAt-o.firstAt})),operationOverflow,completedOperationsWithoutReportedVerification:[...operations.values()].filter(o=>o.phases.completion&&!o.reportedVerification).length,expectedObservedMismatches,reportedVerification,coverage:'observed only; no proof of continuous recording, server persistence, or final publication. Verification markers are reports, not independent verification.'};
  }
  // For peer retries, compare normalized evidence irrespective of key insertion order.
  function canonical(value){if(Array.isArray(value))return '['+value.map(canonical).join(',')+']';if(value&&typeof value==='object')return '{'+Object.keys(value).filter(k=>value[k]!==undefined).sort().map(k=>JSON.stringify(k)+':'+canonical(value[k])).join(',')+'}';return JSON.stringify(value);}
  root.SCTCore=Object.freeze({ERROR_CLASSES,FIELDS,FIELD_RESULTS,STAGES,EVIDENCE,METRICS,metrics,canonical,PROTOCOL,MODES,EXT_ID,UUID,TYPES,CORRELATION,ACTIONS,PHASES,OUTCOMES,REASONS,EVENTS,ROUTES,SOURCES,HEALTH,N,I,B,E,id,version,compact,correlation,counts,route,endpoint,network,safeEvent,active,accepts,config,summarize});
})(globalThis);
;

// sct-store.js
/* Separate SCT database. No migration or modification of ordinary recordings. */
(function(root){'use strict';
 const C=root.SCTCore, DB='spicychat-inspector-sct-v1', GLOBAL_LIMIT=100000, SESSION_LIMIT=24;
 let opening;
 function open(){if(opening)return opening;opening=new Promise((resolve,reject)=>{const req=indexedDB.open(DB,2);let abandoned=false;req.onupgradeneeded=()=>{const db=req.result;let e;if(!db.objectStoreNames.contains('recordings'))db.createObjectStore('recordings',{keyPath:'recordingId'});if(!db.objectStoreNames.contains('events')){e=db.createObjectStore('events',{keyPath:['recordingId','streamId','sequence']});e.createIndex('recording','recordingId');e.createIndex('chronological',['recordingId','ts']);}else e=req.transaction.objectStore('events');if(!e.indexNames.contains('committedOrder'))e.createIndex('committedOrder',['recordingId','commitIndex']);if(!e.indexNames.contains('operation'))e.createIndex('operation',['recordingId','event.correlation.operationId']);};req.onsuccess=()=>{const db=req.result;if(abandoned){db.close();return;}db.onversionchange=()=>{db.close();opening=null;};resolve(db);};req.onerror=()=>{if(!abandoned)opening=null;reject(req.error);};req.onblocked=()=>{abandoned=true;opening=null;reject(Error('SCT database blocked by an older extension page. Close it and retry.'));};});return opening;}
 const result=req=>new Promise((resolve,reject)=>{req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});
 async function transaction(names,mode,fn){const db=await open();const tx=db.transaction(names,mode);const done=new Promise((resolve,reject)=>{tx.oncomplete=resolve;tx.onabort=tx.onerror=()=>reject(tx.error||Error('SCT transaction failed'));});done.catch(()=>{});try{const value=await fn(tx);await done;return value;}catch(err){try{tx.abort();}catch(_){}await done.catch(()=>{});throw err;}}
 const rowsFor=id=>IDBKeyRange.only(id);
 function eraseEvents(store,id){return new Promise((resolve,reject)=>{const req=store.index('recording').openCursor(rowsFor(id));req.onerror=()=>reject(req.error);req.onsuccess=()=>{const c=req.result;if(!c){resolve();return;}c.delete();c.continue();};});}
 async function cleanup(activeId=null){return transaction(['recordings','events'],'readwrite',async tx=>{const rs=tx.objectStore('recordings'),es=tx.objectStore('events'),all=await result(rs.getAll()),now=Date.now();let removed=0;for(const r of all){if(r.recordingId!==activeId&&(r.endedAt||r.expiresAt)+r.retentionDays*86400000<=now){await eraseEvents(es,r.recordingId);await result(rs.delete(r.recordingId));removed++;}}return removed;});}
 async function create(config){return transaction(['recordings'],'readwrite',async tx=>{const s=tx.objectStore('recordings');if(await result(s.count())>=SESSION_LIMIT)throw Error('Local recording limit reached. Export and delete an old recording first.');const r={...config,createdWithVersion:chrome.runtime.getManifest().version,browserFamily:/Firefox/i.test(navigator.userAgent)?'Firefox':/Chrom(?:e|ium)/i.test(navigator.userAgent)?'Chromium':'other',platformClass:/Android|iPhone|iPad/i.test(navigator.userAgent)?'mobile':'desktop',state:'active',committed:0,droppedCap:0,invalid:0,duplicates:0,conflicts:0};await result(s.add(r));return r;});}
 async function stop(id,state='stopped',stopDelivery){return transaction(['recordings'],'readwrite',async tx=>{const s=tx.objectStore('recordings'),r=await result(s.get(id));if(r&&r.state==='active'){r.state=state;r.endedAt=state==='expired'?Math.min(Date.now(),r.expiresAt):Date.now();if(stopDelivery)r.stopDelivery=stopDelivery;await result(s.put(r));}return r;});}
 async function list(){return transaction(['recordings'],'readonly',tx=>result(tx.objectStore('recordings').getAll()));}
 async function append(recordingId,streamId,items,sourceKind,tabId){return transaction(['recordings','events'],'readwrite',async tx=>{const rs=tx.objectStore('recordings'),es=tx.objectStore('events'),r=await result(rs.get(recordingId));if(!r||r.state!=='active'||!C.active(r)||r.peerOnly&&(sourceKind!=='peer'||streamId!==r.managedStreamId))return {stored:0,notActive:true,invalid:0,duplicates:0,dropped:0};let globalCount=await result(es.count()),stored=0,invalid=0,duplicates=0,conflicts=0,dropped=0;for(const raw of items){const sequence=C.I(raw?.sequence,100000000),event=C.safeEvent(raw?.event,sourceKind==='peer'?'authorized-extension':sourceKind==='operator'?'local-operator':undefined);if(sequence===undefined||!event||!C.accepts(r.mode,event)||(!['peer','operator'].includes(sourceKind)&&['local-operator','authorized-extension'].includes(event.source))){invalid++;continue;}const key=[recordingId,streamId,sequence];const prior=await result(es.get(key));if(prior){if(C.canonical(prior.event)===C.canonical(event)&&prior.tabId===tabId&&(sourceKind!=='peer'||((prior.eventId||null)===(C.id(raw.eventId)||null)&&(prior.observedAt===undefined||prior.observedAt===raw.ts))))duplicates++;else conflicts++;continue;}if(r.committed>=r.maxEvents||globalCount>=GLOBAL_LIMIT){dropped++;continue;}const now=Date.now(),ts=C.N(raw.ts,now+60000);const row={recordingId,streamId,sequence,commitIndex:r.committed+1,...(sourceKind==='peer'?C.compact({eventId:C.id(raw.eventId),observedAt:ts}):{}),ts:ts!==undefined&&ts>=r.startedAt-60000?ts:now,receivedAt:now,inspectorVersion:chrome.runtime.getManifest().version,...(Number.isInteger(tabId)?{tabId}:{}),event};await result(es.add(row));r.committed++;if(r.peerOnly)r.lastPeerSequence=Math.max(r.lastPeerSequence??-1,sequence);globalCount++;stored++;}if(sourceKind==='peer'&&(stored||duplicates))r.lastPeerEvidenceAt=Date.now();r.invalid+=invalid;r.duplicates+=duplicates;r.conflicts=(r.conflicts||0)+conflicts;r.droppedCap+=dropped;await result(rs.put(r));return {stored,invalid,duplicates,conflicts,dropped,notActive:false};});}
 async function remove(id){return transaction(['recordings','events'],'readwrite',async tx=>{const r=await result(tx.objectStore('recordings').get(id));if(!r)return false;if(r.state==='active'&&C.active(r))throw Error('Stop this recording before deleting it.');await eraseEvents(tx.objectStore('events'),id);await result(tx.objectStore('recordings').delete(id));return true;});}
 async function snapshot(id){return transaction(['recordings','events'],'readonly',async tx=>{const recording=await result(tx.objectStore('recordings').get(id));if(!recording)throw Error('Recording is unavailable.');const rows=await result(tx.objectStore('events').index('chronological').getAll(IDBKeyRange.bound([id,0],[id,Number.MAX_SAFE_INTEGER]),50000));return {recording,rows};});}
 async function afterCommit(id,cursor){return transaction(['recordings','events'],'readonly',async tx=>{const recording=await result(tx.objectStore('recordings').get(id));if(!recording)throw Error('Recording unavailable.');const rows=await result(tx.objectStore('events').index('committedOrder').getAll(IDBKeyRange.bound([id,cursor],[id,Number.MAX_SAFE_INTEGER],true,false),1000));return {recording,rows};});}
 async function operationRows(id,operationId){return transaction(['recordings','events'],'readonly',async tx=>{const recording=await result(tx.objectStore('recordings').get(id));if(!recording)throw Error('Recording unavailable.');const rows=await result(tx.objectStore('events').index('operation').getAll(IDBKeyRange.only([id,operationId]),5001));return {recording,rows,truncated:rows.length>5000};});}
 root.SCTStore=Object.freeze({create,stop,list,append,remove,snapshot,cleanup,afterCommit,operationRows,GLOBAL_LIMIT,SESSION_LIMIT});
})(globalThis);
;

// sct-transport.js
/* SCT alpha.5 manual-import projection. No network transport or credentials. */
(function(root){'use strict';
 const C=root.SCTCore,DESTINATION_ORIGIN='https://spicychat-creatortools.drache.uk';
 const LIMITS=Object.freeze({uploadBytes:8*1024*1024,jsonBytes:16*1024*1024,events:5000});
 const LEGACY_CORRELATION=C.CORRELATION.filter(k=>k!=='revisionId');
 // Exact negotiated subset. Never copy server-defined arbitrary keys or strings.
 const FIELD_ALIASES={'example-dialogue':'exampleDialogue','entry-name':'entryName','entry-content':'content','group-members':'members'};
 const SOURCE_MAP={'authorized-extension':'qol','local-operator':'operator','page-bridge-untrusted':'page','qol-page-untrusted':'page','isolated-dom-observation':'page','browser-lifecycle-observation':'inspector','browser-performance-observation':'inspector'};
 function negotiate(raw){const a=(name,allowed)=>Array.isArray(raw?.[name])?allowed.filter(x=>raw[name].includes(x)):[];const checks=raw?.fieldChecks;return {eventId:raw?.eventId===true,revisionId:raw?.revisionId===true,httpStatus:raw?.httpStatus===true,observerSource:a('observerSource',Object.values(SOURCE_MAP)),evidenceClass:a('evidenceClass',C.EVIDENCE),operationStage:a('operationStage',C.STAGES),metrics:a('metrics',C.METRICS),errorClass:a('errorClass',C.ERROR_CLASSES),fieldChecks:{fields:checks?.shape==='array-of-field-result'&&Array.isArray(checks.fields)?[...new Set([...C.FIELDS,...Object.values(FIELD_ALIASES)])].filter(x=>checks.fields.includes(x)):[],results:checks?.shape==='array-of-field-result'&&Array.isArray(checks.results)?C.FIELD_RESULTS.filter(x=>checks.results.includes(x)):[]}};}
 function extendRow(row,original,m){const e=C.safeEvent(original.event);if(!e)return row;const dst=row.event;const eventId=C.id(original.eventId);if(m.eventId&&eventId)row.eventId=eventId;row.schemaVersion=1;const revision=C.id(e.correlation?.revisionId);if(m.revisionId&&revision&&!e.correlation?.syntheticJobId)dst.correlation.revisionId=revision;const source=SOURCE_MAP[e.source];if(m.observerSource?.includes(source))dst.observerSource=source;for(const key of ['evidenceClass','operationStage','errorClass'])if(m[key]?.includes(e[key]))dst[key]=e[key];const http=e.httpStatus??e.status;if(m.httpStatus&&(http===0||Number.isInteger(http)&&http>=100&&http<=599))dst.httpStatus=http;const metrics={};for(const [k,v] of Object.entries(e.metrics||{}))if(m.metrics?.includes(k)&&v<=(k.endsWith('Bytes')?1073741824:k.endsWith('Ms')?86400000:1000000))metrics[k]=v;if(Object.keys(metrics).length)dst.metrics=metrics;const fields=new Map(),ambiguous=new Set();for(const x of e.fieldChecks||[]){const field=m.fieldChecks?.fields?.includes(x.field)?x.field:FIELD_ALIASES[x.field];if(!field||!m.fieldChecks?.fields?.includes(field)||!m.fieldChecks?.results?.includes(x.result))continue;if(fields.has(field)&&fields.get(field)!==x.result)ambiguous.add(field);fields.set(field,x.result);}const fieldChecks=[...fields].filter(([f])=>!ambiguous.has(f)).map(([field,result])=>({field,result}));if(fieldChecks.length)dst.fieldChecks=fieldChecks;return row;}
 function validOrigin(raw){try{const u=new URL(raw);return u.origin===DESTINATION_ORIGIN&&u.protocol==='https:'&&!u.username&&!u.password&&!u.search&&!u.hash;}catch(_){return false;}}
 function status(){return {enabled:false,status:'not-configured',destinationOrigin:DESTINATION_ORIGIN,authorization:'not-configured',retryPolicy:'inactive'};}
 async function sendRecording(){return {ok:false,...status()};}
 function prepare(recording,rows,options={}){
  const id=C.id(recording?.recordingId),scope=options.scope||'all',op=options.operationId===undefined?undefined:C.id(options.operationId);
  if(!id||!Array.isArray(rows)||!['all','operations'].includes(scope)||(options.operationId!==undefined&&(!op||scope!=='operations')))throw Error('Invalid import selection.');
  const events=[],projects=new Set(),operations=new Set();let localOnly=0,invalid=0;
  for(const row of rows){const e=C.safeEvent(row.event);if(scope==='operations'&&(e?.kind!=='operation'||op&&e?.correlation?.operationId!==op))continue;
   const streamId=C.id(row.streamId),sequence=C.I(row.sequence,100000000),ts=C.N(row.ts,1e15);
   if(C.id(row.recordingId)!==id||!streamId||sequence===undefined||ts===undefined||!e){invalid++;continue;}
   const correlation={};for(const k of LEGACY_CORRELATION)if(e.correlation?.[k])correlation[k]=e.correlation[k];
   if(correlation.projectId)projects.add(correlation.projectId);if(correlation.operationId)operations.add(correlation.operationId);
   const event=C.compact({phase:e.phase||'observation',correlation,action:e.action,outcome:e.outcome,reason:e.reason,creationType:e.creationType,durationMs:e.durationMs,counts:e.counts});
   if(Object.keys(e).some(k=>!(k in event))||e.correlation?.revisionId||e.correlation?.creationType||row.eventId)localOnly++;
   events.push({recordingId:id,streamId,sequence,ts,event});
  }
  const doc={meta:{protocol:C.PROTOCOL,schemaVersion:1,recording:{id}},events};
  const json=JSON.stringify(doc),jsonBytes=new TextEncoder().encode(json).length;
  const preview={recordingId:id,total:rows.length,selected:events.length,omitted:rows.length-events.length-invalid,invalid,projectedMetadataRows:localOnly,projectCount:projects.size,operationCount:operations.size,jsonBytes};
  const error=invalid?'Invalid committed rows in selection; use full local export and investigate.':!events.length?'No matching events.':events.length>LIMITS.events?'Exceeds SCT alpha.5 5,000-event limit. Select operation markers or a specific operation; no events silently truncated.':jsonBytes>LIMITS.jsonBytes?'Exceeds SCT alpha.5 16 MiB decompressed limit. Narrow selection.':null;
  return error?{ok:false,error,preview}:{ok:true,json,preview};
 }
 root.SCTTransport=Object.freeze({status,validOrigin,sendRecording,prepare,negotiate,extendRow,LIMITS});
})(globalThis);
;

// sct-direct.js
/* SCT local outbox and Alpha.7 authenticated worker adapter. Local grants are
   short-lived policy bindings to verified server context, not server credentials. */
(function(root){'use strict';
 const C=root.SCTCore,T=root.SCTTransport;
 const MODES=['disabled','manual','automatic-sct'];
 const LIMITS=Object.freeze({batches:64,bytes:2*1024*1024,eventsPerBatch:100,maxAgeMs:7*86400000,maxAttempts:8});
 const KEY='sct-direct-outbox-v1', plans=new WeakMap();
 const bytes=v=>new TextEncoder().encode(JSON.stringify(v)).length;
 function status(){return {enabled:false,connection:'backend-contract-pending',installationMode:'personal',sharingMode:'disabled',managedGranted:false,lastSuccessfulCommunication:null,queued:null,capabilities:{preparedScopePolicy:true,preparedOutbox:true,liveTransport:false,remoteRequests:false},destinationOrigin:'https://spicychat-creatortools.drache.uk'};}
 function scope(v){if(v&&C.id(v.syntheticJobId)&&C.id(v.operationId)&&Object.keys(v).every(k=>['syntheticJobId','operationId'].includes(k)))return {syntheticJobId:C.id(v.syntheticJobId),operationId:C.id(v.operationId)};if(!v||!C.id(v.projectId)||!C.id(v.operationId))return null;const out={projectId:C.id(v.projectId),operationId:C.id(v.operationId)};for(const k of ['releaseId','publicationJobId','internalCreationId','revisionId']){if(v[k]!==undefined){if(!C.id(v[k]))return null;out[k]=C.id(v[k]);}}return out;}
 function scopeMatches(a,b){return !!a&&!!b&&Object.entries(a).every(([k,v])=>b[k]===v);}
 function grantScope(grant,selection,mode,now=Date.now()){
  const s=scope(selection);if(!s||!MODES.includes(mode)||mode==='disabled'||!grant||!C.id(grant.installationId)||!C.id(grant.grantId)||!['personal','managed'].includes(grant.installationMode)||!Number.isSafeInteger(grant.expiresAt)||grant.expiresAt<=now||grant.revoked!==false||grant.protocol!==C.PROTOCOL||grant.schemaVersion!==1||!Array.isArray(grant.sharingModes)||!grant.sharingModes.includes(mode)||!Array.isArray(grant.scopes)||grant.scopes.length>1000)return null;
  return grant.scopes.map(scope).some(x=>scopeMatches(x,s))?s:null;
 }
 function reportRequest(grant,request,preference,now=Date.now()){
  if(!request||!C.id(request.requestId)||!C.id(request.recordingId)||request.installationId!==grant?.installationId||request.type!=='diagnostic-report'||!Number.isSafeInteger(request.expiresAt)||request.expiresAt<=now||request.expiresAt>now+86400000)return {ok:false,status:'rejected'};
  const s=grantScope(grant,request.scope,preference,now);if(!s)return {ok:false,status:'rejected'};
  return {ok:true,status:preference==='manual'?'approval-required':'eligible',requestId:C.id(request.requestId),recordingId:C.id(request.recordingId),scope:s};
 }
 function planBatch({grant,preference,consent,recording,rows,selection,delivery,metadata,now=Date.now()}){
  const s=grantScope(grant,selection,preference,now),id=C.id(recording?.recordingId);
  // Caller is the future authenticated worker, not a page or external peer.
  if(!s||!id||consent!==true||!Array.isArray(rows)||!rows.length||rows.length>LIMITS.eventsPerBatch)return {ok:false,status:'rejected'};
  const unique=new Set();for(const row of rows){const e=C.safeEvent(row?.event);const stream=C.id(row?.streamId),seq=C.I(row?.sequence,100000000);if(C.id(row?.recordingId)!==id||!stream||seq===undefined||unique.has(stream+':'+seq)||e?.kind!=='operation'||e.source!=='authorized-extension'||!scopeMatches(s,C.correlation(e.correlation))||(s.syntheticJobId?C.canonical(C.correlation(e.correlation))!==C.canonical(s):!!e.correlation?.syntheticJobId))return {ok:false,status:'scope-mismatch'};unique.add(stream+':'+seq);}
  const prepared=T.prepare(recording,rows,{scope:'operations',operationId:s.operationId});if(!prepared.ok||prepared.preview.selected!==rows.length)return {ok:false,status:'rejected'};
  const body=JSON.parse(prepared.json);
  if(metadata)for(let i=0;i<rows.length;i++)T.extendRow(body.events[i],rows[i],metadata);
  else if(delivery&&!delivery.legacyHash)for(let i=0;i<rows.length;i++){const eventId=C.id(rows[i].eventId);if(eventId)body.events[i].eventId=eventId;}
  const item={...(delivery?{delivery:JSON.parse(JSON.stringify(delivery))}:{}),batchId:crypto.randomUUID(),installationId:C.id(grant.installationId),grantId:C.id(grant.grantId),recordingId:id,scope:s,mode:preference,body,createdAt:now,attempts:0,nextAttemptAt:now,status:'queued'};
  if(bytes(item)>LIMITS.bytes)return {ok:false,status:'capacity'};const plan={ok:true,item:JSON.parse(JSON.stringify(item))};plans.set(plan,item);return plan;
 }
 async function seal(plan,protocol,maxBytes){
  const item=plans.get(plan);if(!item)throw Error('invalid-plan');const d=item.delivery||{};
  const wire={protocol,batchId:item.batchId,operationId:item.scope.operationId,...(d.requestId?{requestId:d.requestId,finish:d.finish===true}:{}),...(d.recordingContextId?{recordingContextId:d.recordingContextId}:{}),report:item.body};
  if(bytes(wire)>maxBytes)throw Error('request-size-limit');
  item.payloadHash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(C.canonical(wire)))),v=>v.toString(16).padStart(2,'0')).join('');
  // Store the complete wire body, not a recomputed projection on retry.
  item.wire=wire;return plan;
 }
 function checkReceipt(item,reply){
  if(!reply||reply.batchId!==item.batchId||reply.recordingId!==item.recordingId)return 'unconfirmed';
  const n=item.body.events.length;
  if(item.wire){const d=item.delivery||{};if(reply.payloadHash!==item.payloadHash||reply.received!==n||reply.executionAuthorized!==false||reply.requestId!==(d.requestId||null)||reply.recordingContextId!==(d.recordingContextId||null)||typeof reply.complete!=='boolean')return 'unconfirmed';if(d.requestId){if(d.finish?!(reply.state==='completed'&&reply.complete||reply.state==='failed'&&!reply.complete):reply.state!=='delivered'||reply.complete)return 'unconfirmed';}else if(reply.complete||reply.state!==null)return 'unconfirmed';}
  const vals=['stored','duplicates','conflicts','rejected'].map(k=>C.I(reply[k],n));
  if(vals.some(v=>v===undefined)||vals.reduce((a,b)=>a+b,0)!==n)return 'unconfirmed';
  if(vals[2]||item.wire&&reply.state==='failed')return 'conflict';if(vals[3])return 'rejected';return vals[0]?'committed':'duplicate';
 }
 const terminal=new Set(['committed','duplicate','conflict','rejected','cancelled','expired','held']);
 // Single background-worker writer. Persist an immutable sanitized payload per
 // batch, bounded to 2 MiB total. No automatic work starts on module load.
 function createOutbox(storage){let lock=Promise.resolve();const serial=fn=>{const next=lock.then(fn,fn);lock=next.catch(()=>{});return next;};
  const read=async()=>{const q=(await storage.get(KEY))[KEY];if(q===undefined)return [];if(!Array.isArray(q)||q.length>LIMITS.batches||bytes(q)>LIMITS.bytes)throw Error('invalid-outbox-state');return q;};
  const write=async q=>{if(q.length>LIMITS.batches||bytes(q)>LIMITS.bytes)throw Error('outbox-capacity');await storage.set({[KEY]:q});};
  const expired=(v,now)=>now-v.createdAt>LIMITS.maxAgeMs;
  async function enqueue(plan){return serial(async()=>{if(!plan?.ok||!plans.has(plan))return {ok:false,status:'rejected'};const item=JSON.parse(JSON.stringify(plans.get(plan))),q=await read();if(!item||!C.id(item.batchId)||item.status!=='queued')return {ok:false,status:'rejected'};const prior=q.find(x=>x.batchId===item.batchId);if(prior)return {ok:prior.installationId===item.installationId&&prior.grantId===item.grantId&&C.canonical(prior.body)===C.canonical(item.body),status:'existing'};q.push(item);if(q.length>LIMITS.batches||bytes(q)>LIMITS.bytes)return {ok:false,status:'capacity'};await write(q);return {ok:true,status:'queued',batchId:item.batchId};});}
  async function begin(batchId,grant,preference,consent,now=Date.now()){return serial(async()=>{const q=await read(),x=q.find(v=>v.batchId===batchId);if(!x||terminal.has(x.status))return {ok:false,status:'unavailable'};if(expired(x,now)||x.attempts>=LIMITS.maxAttempts){x.status=expired(x,now)?'expired':'held';await write(q);return {ok:false,status:x.status};}if(x.installationId!==grant?.installationId||x.grantId!==grant?.grantId||!grantScope(grant,x.scope,preference,now)||x.mode!==preference||consent!==true)return {ok:false,status:'authorization-required'};if(x.status==='sending'||x.nextAttemptAt>now)return {ok:false,status:'deferred'};x.attempts++;x.status='sending';x.lastAttemptAt=now;await write(q);return {ok:true,item:JSON.parse(JSON.stringify(x))};});}
  async function finish(batchId,reply,now=Date.now(),disposition){return serial(async()=>{const q=await read(),x=q.find(v=>v.batchId===batchId);if(!x||x.status!=='sending')return {ok:false,status:'unconfirmed'};x.status=['rejected','held','conflict'].includes(disposition)?disposition:checkReceipt(x,reply);if(x.status==='unconfirmed')x.nextAttemptAt=now+Math.min(3600000,30000*2**Math.max(0,x.attempts-1));else x.finishedAt=now;if(reply&&x.status!=='unconfirmed')x.receipt={stored:reply.stored,duplicates:reply.duplicates,conflicts:reply.conflicts,rejected:reply.rejected??0,...(x.wire?{complete:reply.complete,received:reply.received,payloadHash:reply.payloadHash,state:reply.state}:{})};await write(q);return {ok:true,status:x.status};});}
  async function reconcile(batchId,reply,now=Date.now()){return serial(async()=>{const q=await read(),x=q.find(v=>v.batchId===batchId);if(!x||!x.wire||['cancelled','expired','committed','duplicate'].includes(x.status))return {ok:false,status:'unconfirmed'};const status=checkReceipt(x,reply);if(status==='unconfirmed')return {ok:false,status};x.status=status;x.finishedAt=now;x.receipt={stored:reply.stored,duplicates:reply.duplicates,conflicts:reply.conflicts,rejected:reply.rejected,complete:reply.complete,received:reply.received,payloadHash:reply.payloadHash,state:reply.state};await write(q);return {ok:true,status};});}
  async function defer(batchId,now=Date.now()){return serial(async()=>{const q=await read(),x=q.find(v=>v.batchId===batchId);if(!x||x.status!=='sending')return false;x.attempts=Math.max(0,x.attempts-1);x.status='unconfirmed';x.nextAttemptAt=now+60000;await write(q);return true;});}
  async function recover(now=Date.now()){return serial(async()=>{const q=await read();let n=0;for(const x of q)if(x.status==='sending'){x.status='unconfirmed';x.nextAttemptAt=now+30000;n++;}if(n)await write(q);return n;});}
  async function cancel(batchId){return serial(async()=>{const q=await read(),x=q.find(v=>v.batchId===batchId);if(!x||terminal.has(x.status))return {ok:false,status:'unavailable'};const uncertain=x.status==='sending'||x.status==='unconfirmed';x.status='cancelled';x.deliveryUnconfirmed=uncertain;await write(q);return {ok:true,status:'cancelled',deliveryUnconfirmed:uncertain};});}
  async function remove(batchId){return serial(async()=>{const q=await read(),x=q.find(v=>v.batchId===batchId);if(!x||!terminal.has(x.status))return false;await write(q.filter(v=>v!==x));return true;});}
  async function clear(){return serial(async()=>{await write([]);});}
  async function list(){return serial(async()=> (await read()).map(({body,wire,...rest})=>({...rest,exactReceipt:!!wire,eventCount:body.events.length})));}
  return Object.freeze({enqueue,begin,finish,reconcile,defer,recover,cancel,remove,clear,list});
 }
 root.SCTDirect=Object.freeze({MODES,LIMITS,status,grantScope,reportRequest,planBatch,seal,checkReceipt,createOutbox});
})(globalThis);

/* Authenticated runtime (Alpha.7 and Alpha.8). Only loaded by the background bundle. No page API. */
(function(root){'use strict';
 const C=root.SCTCore,D=root.SCTDirect,S=root.SCTStore;
 const ORIGIN='https://spicychat-creatortools.drache.uk', PROTOCOL='sct.integration.v1', ALARM='sct-direct-v1';
 const TOKEN=/^sct_install_[A-Za-z0-9_-]{43}$/; const bytes=x=>new TextEncoder().encode(JSON.stringify(x)).length;
 const LEGACY_CAP=['diagnostic-events','recording-transfer','report-requests','operation-context','extension-health'];
 const CAP=[...LEGACY_CAP,'managed-recordings'];
 const HEALTH_CAP='managed-health-detail-v1', HEALTH_TTL=180000;
 const payloadHash=async wire=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(C.canonical(wire)))),v=>v.toString(16).padStart(2,'0')).join('');
 const KEYS=['projectId','releaseId','publicationJobId','operationId'];
 const error=(code,status=0,retry=0)=>Object.assign(new Error(code),{code,status,retry});
 const allowedFailure=['unavailable','timeout','not-found','not-consented','interrupted','unsupported'];
 // Separate extension-origin IndexedDB: no chrome.storage content-script exposure,
 // no inclusion in ordinary settings, exports or sync. Not an OS credential vault.
 let dbPromise;
 function db(){if(!dbPromise)dbPromise=new Promise((resolve,reject)=>{const q=indexedDB.open('spicychat-inspector-sct-direct-private-v1',1);q.onupgradeneeded=()=>q.result.createObjectStore('private');q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(error('local-storage-error'));}).catch(e=>{dbPromise=null;throw e;});return dbPromise;}
 async function kv(mode,fn){const d=await db();return new Promise((resolve,reject)=>{const t=d.transaction('private',mode),s=t.objectStore('private');let r;try{r=fn(s);}catch(e){t.abort();reject(error('local-storage-error'));return;}t.oncomplete=()=>resolve(r?.result);t.onerror=t.onabort=()=>reject(error('local-storage-error'));});}
 const storage={get:async k=>({[k]:await kv('readonly',s=>s.get(k))}),set:async obj=>{await kv('readwrite',s=>{for(const [k,v] of Object.entries(obj))s.put(v,k);});}};
 function makeRuntime({storage,fetcher,store,alarms,version,permission,clock=Date.now}){
  const out=D.createOutbox(storage); let serial=Promise.resolve(),abort=null,epoch=0,stopping=false,healthNegotiated=false;
  const run=fn=>{const n=serial.then(fn,fn);serial=n.catch(()=>{});return n;};
  const read=async k=>(await storage.get(k))[k]; const save=async(k,v)=>storage.set({[k]:v});
  const state=async()=>await read('state')||{mode:'disabled',connection:'disabled',requests:[],cursors:{},lastSuccess:null,nextAt:0,failures:0};
  const saveState=s=>save('state',s);
  const scopeOf=e=>{const c=C.correlation(e?.correlation);return !c.syntheticJobId&&KEYS.every(k=>C.id(c[k]))?Object.fromEntries(KEYS.map(k=>[k,c[k]])):null;};
  const equal=(a,b)=>!!a&&!!b&&(a.syntheticJobId||b.syntheticJobId?a.syntheticJobId===b.syntheticJobId&&a.operationId===b.operationId:KEYS.every(k=>a[k]===b[k]));
  function scopeContext(x,op,project){const v={projectId:C.id(x?.project_id),releaseId:C.id(x?.release_id),publicationJobId:C.id(x?.job_id),operationId:C.id(x?.operation_id)};if(x?.executionAuthorized!==false||!KEYS.every(k=>v[k])||v.projectId!==project||v.operationId!==op)throw error('invalid-operation-context');return v;}
  async function call(token,action,body){if(stopping)throw error('interrupted');if(!TOKEN.test(token||'')||!['heartbeat','context','poll','events','fail-report','rotate','receipt','request-status','recording-poll','recording-status','recording-ack'].includes(action))throw error('authorization-required');if(!await permission())throw error('permission-required');if(stopping)throw error('interrupted');const data={protocol:PROTOCOL,...body};if(bytes(data)>(action==='events'?512*1024:4096))throw error('request-size-limit');const c=new AbortController();abort=c;const timer=setTimeout(()=>c.abort(),20000);try{const res=await fetcher(ORIGIN+'/api/integration/v1/'+action,{method:'POST',credentials:'omit',redirect:'error',cache:'no-store',referrerPolicy:'no-referrer',headers:{'Content-Type':'application/json','Authorization':'Bearer '+token},body:JSON.stringify(data),signal:c.signal});if(!res.ok){const raw=res.headers?.get('Retry-After');let delay=raw&&/^\d+$/.test(raw)?Number(raw)*1000:raw?Date.parse(raw)-clock():0;let code='http-'+res.status;try{const text=await res.text();if(text.length<4096){const e=JSON.parse(text).error;if(['managed-emergency-stop','batch-identity-conflict','batch-receipt-expired','batch-receipt-not-found','report-request-inactive','recording-context-inactive','recording-source-conflict','recording-expired','unresolved-diagnostic-conflicts','invalid-installation-heartbeat','invalid-managed-health-detail','recording-state-conflict','recording-context-not-found'].includes(e))code=e;}}catch(_){}throw error(code,res.status,Number.isFinite(delay)?Math.max(0,delay):0);}const txt=await res.text();if(txt.length>262144)throw error('response-too-large');try{return JSON.parse(txt);}catch(_){throw error('invalid-response');}}catch(e){if(e?.code)throw e;throw error(c.signal.aborted?'interrupted':'network-unavailable');}finally{clearTimeout(timer);if(abort===c)abort=null;}}
  // Health diagnostics are local, bounded, and never part of diagnostic uploads.
  const healthReasons=new Set(['cold-worker','server-capability-absent','personal-or-legacy','legacy-capability-fallback','snapshot-unavailable','snapshot-timeout','invalid-snapshot','rejection-backoff','invalid-managed-health-detail','invalid-installation-heartbeat','transport-unconfirmed','response-unconfirmed','capability-withdrawn','fresh-negotiation','detailed-response-validated']);
  const healthKinds=new Set(['negotiation','omitted','attempted','rejected','unconfirmed','accepted']);
  const healthTime=v=>Number.isSafeInteger(v)&&v>=0?v:null;
  function healthDiag(s){
   const d=s.healthDelivery||{};
   return {lastNegotiatedAt:healthTime(d.lastNegotiatedAt),lastAttemptAt:healthTime(d.lastAttemptAt),lastAcceptedAt:healthTime(d.lastAcceptedAt),lastObservationAt:healthTime(d.lastObservationAt),lastRejectedAt:healthTime(d.lastRejectedAt),lastRejectionReason:healthReasons.has(d.lastRejectionReason)?d.lastRejectionReason:null,lastOmissionAt:healthTime(d.lastOmissionAt),lastOmissionReason:healthReasons.has(d.lastOmissionReason)?d.lastOmissionReason:null,lastUnconfirmedAt:healthTime(d.lastUnconfirmedAt),lastValidatedHeartbeatDetailed:typeof d.lastValidatedHeartbeatDetailed==='boolean'?d.lastValidatedHeartbeatDetailed:null,retryAt:healthTime(d.retryAt),retryVersion:typeof d.retryVersion==='string'&&/^[0-9A-Za-z.+-]{1,40}$/.test(d.retryVersion)?d.retryVersion:null,retryClient:typeof d.retryClient==='string'&&/^[0-9A-Za-z.+-]{1,40}$/.test(d.retryClient)?d.retryClient:null,history:Array.isArray(d.history)?d.history.filter(x=>x&&healthTime(x.at)!==null&&healthKinds.has(x.kind)&&healthReasons.has(x.reason)).slice(-16).map(x=>({at:x.at,kind:x.kind,reason:x.reason,httpStatus:Number.isInteger(x.httpStatus)&&x.httpStatus>=100&&x.httpStatus<=599?x.httpStatus:null})):[]};
  }
  function healthNote(s,kind,reason,httpStatus=null){const d=healthDiag(s);d.history.push({at:clock(),kind,reason,httpStatus:Number.isInteger(httpStatus)&&httpStatus>=100&&httpStatus<=599?httpStatus:null});d.history=d.history.slice(-16);if(kind==='omitted'){d.lastOmissionAt=clock();d.lastOmissionReason=reason;}if(kind==='rejected'){d.lastRejectedAt=clock();d.lastRejectionReason=reason;}if(kind==='unconfirmed')d.lastUnconfirmedAt=clock();s.healthDelivery=d;return d;}
  function healthBackoff(s){const d=healthDiag(s);return d.retryAt>clock()&&d.retryVersion===s.backendVersion&&d.retryClient===version();}
  function clearHealthBackoff(s){if(!s.healthDelivery)return;const d=healthDiag(s);d.retryAt=null;d.retryVersion=null;d.retryClient=null;s.healthDelivery=d;}
  function validateHeartbeat(v,s,advertised,detailed=false){
   if(v?.executionAuthorized!==false||v.kind!=='inspector'||!C.id(v.installationId)||(v.projectId!==null&&!C.id(v.projectId))||typeof v.automaticSharing!=='boolean'||!Number.isInteger(v.retentionDays)||v.retentionDays<1||v.retentionDays>30)throw error('invalid-heartbeat');if(s.installationId&&s.installationId!==C.id(v.installationId))throw error('installation-changed',403);if(s.installationId&&s.projectId!==(C.id(v.projectId)||null))throw error('installation-scope-changed',403);s.installationId=C.id(v.installationId);s.projectId=C.id(v.projectId)||null;s.serverAutomatic=v.automaticSharing;s.retentionDays=v.retentionDays;
   // Alpha.8 exposes managed-only control, not an explicit managed flag. Unknown on older servers.
   const control=v.control;
   if(control!==undefined&&control!==null&&(typeof control.maintenance!=='boolean'||typeof control.emergency_stop!=='boolean'))throw error('invalid-managed-control');
   if(v.managed!==undefined&&typeof v.managed!=='boolean')throw error('invalid-managed-status');
   if(typeof v.managed==='boolean'&&(v.managed? !control:control!=null))throw error('invalid-managed-control');
   s.managedGranted=typeof v.managed==='boolean'?v.managed:control===null?false:control?true:null;
   s.negotiated=typeof v.managed==='boolean'&&Array.isArray(v.serverCapabilities);
   if(s.negotiated){
    if(v.revoked!==false||v.credentialStatus!=='active')throw error('authorization-ended',401);
    if(!Array.isArray(v.authorizedProjectIds)||v.authorizedProjectIds.length>100||v.authorizedProjectIds.some(x=>!C.id(x))||s.projectId&&!v.authorizedProjectIds.map(C.id).includes(s.projectId)||!Array.isArray(v.protocolVersions)||!v.protocolVersions.includes(PROTOCOL)||!Array.isArray(v.diagnosticSchemaVersions)||!v.diagnosticSchemaVersions.includes(1))throw error('unsupported-negotiation');
    s.authorizedProjectIds=v.authorizedProjectIds.map(C.id);s.protocolVersions=[PROTOCOL];s.diagnosticSchemaVersions=[1];s.backendVersion=typeof v.backendVersion==='string'&&/^[0-9A-Za-z.+-]{1,40}$/.test(v.backendVersion)?v.backendVersion:null;
    s.serverCapabilities=v.serverCapabilities.filter(x=>['batch-receipts','request-status','extended-diagnostics','manual-transfer-grants','managed-rotation','managed-controls','managed-recordings',HEALTH_CAP].includes(x));s.sharingModes=Array.isArray(v.sharingModes)?v.sharingModes.filter(x=>['report-request','manual-transfer','automatic','operation-recording'].includes(x)):[];
    s.limits={};for(const [k,max] of Object.entries({maxBatchEvents:100,maxBatchBytes:524288,maxRecordingEvents:5000,maxRetainedEvents:50000,maxActiveRequests:10,maxReceiptsPerInstallation:10000,maxRetentionDays:30,manualGrantSeconds:3600})){const n=v.limits?.[k];if(!Number.isSafeInteger(n)||n<1)throw error('invalid-negotiated-limits');s.limits[k]=Math.min(n,max);}
    s.heartbeatIntervalSeconds=Math.max(60,Math.min(3600,C.I(v.heartbeatIntervalSeconds,86400)||60));s.pollIntervalSeconds=Math.max(60,Math.min(3600,C.I(v.pollIntervalSeconds,86400)||60));
    s.metadata=root.SCTTransport.negotiate(v.diagnosticMetadata);s.credentialStatus='active';s.revoked=false;
   }else{delete s.serverCapabilities;delete s.metadata;delete s.limits;delete s.sharingModes;delete s.authorizedProjectIds;delete s.backendVersion;delete s.protocolVersions;delete s.diagnosticSchemaVersions;delete s.credentialStatus;delete s.revoked;delete s.heartbeatIntervalSeconds;delete s.pollIntervalSeconds;}

   s.control=control?{maintenance:control.maintenance,emergency_stop:control.emergency_stop}:null;
   const expires=v.expiresAt===undefined?null:Date.parse(v.expiresAt);
   if(expires!==null&&!Number.isFinite(expires))throw error('invalid-credential-expiry');
   if(v.rotationDue!==undefined&&typeof v.rotationDue!=='boolean')throw error('invalid-rotation-status');
   s.expiresAt=expires;s.rotationDue=s.managedGranted===true&&v.rotationDue===true;
   s.advertisedManagedRecordings=advertised;s.lastSuccess=clock();s.authorizationVerifiedAt=s.lastSuccess;s.connection='connected';
   const wasNegotiated=healthNegotiated;healthNegotiated=s.negotiated&&v.managed===true&&advertised&&s.serverCapabilities.includes(HEALTH_CAP);
   if(!healthNegotiated){clearHealthBackoff(s);if(wasNegotiated)healthNote(s,'negotiation','capability-withdrawn');}
   else if(!wasNegotiated){const d=healthNote(s,'negotiation','fresh-negotiation');d.lastNegotiatedAt=clock();}
   const d=healthDiag(s);d.lastValidatedHeartbeatDetailed=detailed;s.healthDelivery=d;
   return v;
  }
  async function heartbeat(token,s,{budget={attempted:false},legacyOnly=false,companionOnly=false,deferRotation=false,persist=true}={}){
   const body={version:version(),capabilities:CAP,health:{inspector:'ready',inspectorVersion:version()}};
   // Only a validated response in this worker authorizes detailed health. On a cold wake,
   // negotiate and deliver in the same invocation rather than waiting for another alarm.
   const eligible=()=>healthNegotiated&&s.negotiated&&s.managedGranted===true&&s.mode!=='disabled'&&s.serverCapabilities?.includes(HEALTH_CAP)&&Number.isSafeInteger(s.lastSuccess)&&clock()-s.lastSuccess<HEALTH_TTL&&clock()-s.lastSuccess>=-60000;
   async function detailed(){
    if(!eligible()||budget.attempted)return null;
    if(healthBackoff(s)){healthNote(s,'omitted','rejection-backoff');return null;}
    budget.attempted=true; // One snapshot/attempt across all credential checks in this cycle.
    let detail,timer;
    try{detail=await Promise.race([healthDetail(s),new Promise((_,reject)=>{timer=setTimeout(()=>reject(error('health-snapshot-timeout')),5000);})]);}
    catch(e){healthNote(s,'omitted',e?.code==='invalid-health-snapshot'?'invalid-snapshot':e?.code==='health-snapshot-timeout'?'snapshot-timeout':'snapshot-unavailable');return null;}
    finally{clearTimeout(timer);}
    if(!eligible()||stopping)return null;
    const d=healthNote(s,'attempted','fresh-negotiation');d.lastAttemptAt=clock();
    if(persist)await saveState(s);
    let v;try{v=await call(token,'heartbeat',{...body,capabilities:[...CAP,HEALTH_CAP],healthDetail:detail});}
    catch(e){
     if(e.status===400&&['invalid-managed-health-detail','invalid-installation-heartbeat'].includes(e.code)){
      const r=healthNote(s,'rejected',e.code,e.status);r.retryAt=clock()+Math.max(300000,e.retry||0);r.retryVersion=s.backendVersion??null;r.retryClient=version();if(persist)await saveState(s);if(e.retry>0)throw e;return null;
     }
     healthNote(s,'unconfirmed','transport-unconfirmed',e.status);healthNegotiated=false;throw e;
    }
    try{validateHeartbeat(v,s,true,true);}catch(e){healthNote(s,'unconfirmed','response-unconfirmed');healthNegotiated=false;throw e;}
    const r=healthNote(s,'accepted','detailed-response-validated',200);r.lastAcceptedAt=clock();r.lastObservationAt=detail.observedAt;clearHealthBackoff(s);return v;
   }
   if(companionOnly)return await detailed(); // Prior credential verification already succeeded.
   const startedEligible=eligible();
   const canDetail=!legacyOnly&&!(deferRotation&&s.rotationDue);
   // At most one detailed attempt per logical heartbeat, including rotation.
   if(startedEligible&&canDetail){const v=await detailed();if(v)return v;}
   else if(!startedEligible){healthNegotiated=false;healthNote(s,'omitted','cold-worker');}
   let v,advertised=true;
   try{v=await call(token,'heartbeat',body);}catch(e){if(e.status!==400||e.code!=='invalid-installation-heartbeat'||e.retry>0)throw e;v=await call(token,'heartbeat',{...body,capabilities:LEGACY_CAP});advertised=false;}
   try{validateHeartbeat(v,s,advertised);}catch(e){healthNegotiated=false;healthNote(s,'unconfirmed','response-unconfirmed');throw e;}
   if(!eligible()){healthNote(s,'omitted',!advertised?'legacy-capability-fallback':s.managedGranted!==true?'personal-or-legacy':'server-capability-absent');return v;}
   if((startedEligible&&canDetail)||legacyOnly||(deferRotation&&s.rotationDue))return v;
   // Bounded automatic follow-up: no timer, loop, or dependence on worker lifetime.
   // A rejection already has a validated legacy response, so no third request is needed.
   return await detailed()||v;
  }
  // Maintenance drains already authorized diagnostic work, but does not accept
  // new report requests. Emergency stop holds all network delivery. Neither
  // control changes local recording, retention, consent, or outbox identity.
  const emergency=s=>s.control?.emergency_stop===true;
  const reportIntakePaused=s=>emergency(s)||(!s.negotiated&&s.control?.maintenance===true);
  const exact=s=>s.negotiated&&s.serverCapabilities?.includes('batch-receipts');
  const requestStatus=s=>s.negotiated&&s.serverCapabilities?.includes('request-status');
  const manualGrant=r=>r?.requestType==='manual-transfer'&&r.approved===true&&r.selectedRecordingId===r.recordingId;
  const eventLimit=s=>s.limits?.maxBatchEvents||D.LIMITS.eventsPerBatch;
  const recordingLimit=s=>s.limits?.maxRecordingEvents||5000;
  const interval=s=>(s.heartbeatIntervalSeconds||60)*1000;
  const autoAllowed=s=>s.mode==='automatic-sct'&&s.serverAutomatic&&(!s.negotiated||s.sharingModes?.includes('automatic'));

  const retained=rec=>!!rec&&(!Number.isFinite(rec.retentionDays)||!Number.isFinite(rec.endedAt||rec.expiresAt)||(rec.endedAt||rec.expiresAt)+rec.retentionDays*86400000>clock());
  function replacementCredential(){const raw=crypto.getRandomValues(new Uint8Array(32)),alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';let acc=0,bits=0,out='';for(const b of raw){acc=(acc<<8)|b;bits+=8;while(bits>=6){bits-=6;out+=alphabet[(acc>>>bits)&63];}}if(bits)out+=alphabet[(acc<<(6-bits))&63];return 'sct_install_'+out;}
  // All commands and alarms share the worker's serial lock. Pending and active secrets
  // live only in the private extension DB; promotion is a single atomic transaction.
  async function rotateIfNeeded(token,s){
   const budget={attempted:false};
   const verify=t=>heartbeat(t,s,{budget,legacyOnly:true});
   const companion=t=>heartbeat(t,s,{budget,companionOnly:true});
   let pending=await read('pendingCredential');
   if(pending!=null&&!TOKEN.test(pending))throw error('invalid-pending-credential');
   if(pending){
    // Only the credential-verifying response can permit fallback to the old secret.
    // A companion failure after verification must not undo a confirmed promotion.
    let accepted=false;
    try{await verify(pending);accepted=true;}catch(e){if(e.status!==401)throw e;}
    if(accepted){s.rotationState='rotated';s.lastRotationAt=clock();await storage.set({credential:pending,pendingCredential:null,state:s});await companion(pending);return pending;}
    await verify(token);
    if(s.managedGranted!==true||!s.rotationDue){s.rotationState='not-due';await storage.set({pendingCredential:null,state:s});await companion(token);return token;}
   }else{
    await heartbeat(token,s,{budget,deferRotation:true});
    if(!s.rotationDue||s.managedGranted!==true)return token;
    pending=replacementCredential();
    s.rotationState='pending';await storage.set({pendingCredential:pending,state:s});
   }
   s.rotationState='pending';
   try{const v=await call(token,'rotate',{nextCredential:pending});if(v?.executionAuthorized!==false||C.id(v.installationId)!==s.installationId||!Number.isFinite(Date.parse(v.expiresAt)))throw error('unconfirmed-rotation');}
   catch(e){if(e.status===401)throw error('rotation-unconfirmed');throw e;}
   try{await verify(pending);}catch(e){if(e.status===401)throw error('rotation-unconfirmed');throw e;}
   s.rotationState='rotated';s.lastRotationAt=clock();await storage.set({credential:pending,pendingCredential:null,state:s});
   await companion(pending);return pending;
  }
  async function getContext(token,s,op){return scopeContext(await call(token,'context',{operationId:op}),op,s.projectId);}
  function grant(s,ctx,mode){return {installationId:s.installationId,grantId:s.consentId,installationMode:s.managedGranted===true?'managed':'personal',expiresAt:Math.min(s.expiresAt??Infinity,clock()+120000),revoked:false,protocol:C.PROTOCOL,schemaVersion:1,sharingModes:[mode],scopes:[ctx]};}
  function eligible(row,recording,s,automatic){const e=C.safeEvent(row.event),c=scopeOf(e);return e?.kind==='operation'&&e.source==='authorized-extension'&&c?.projectId===s.projectId&&C.id(row.recordingId)===recording.recordingId&&(!automatic||Number.isSafeInteger(row.commitIndex)&&row.receivedAt>=s.consentAt)?c:null;}
  async function healthSnapshot(s){
   const q=await out.list(),now=clock(),recs=s.managedPeer?await store.list():[];
   const managedRecs=recs.filter(r=>r.managedInstallationId===s.installationId&&r.peerId===s.managedPeer);
   const timestamp=v=>Number.isSafeInteger(v)&&v>=0&&v<=now+60000?v:null;
   const lastPeerEvidenceAt=managedRecs.reduce((n,r)=>Math.max(n,timestamp(r.lastPeerEvidenceAt)??0),0)||null;
   const readiness=s.mode==='disabled'?'disabled':s.connection==='authorization-ended'?'authorization-ended':s.managedGranted===false?'not-managed':s.managedGranted!==true?'unknown':!s.serverCapabilities?.includes('managed-recordings')?'server-capability-missing':s.mode!=='automatic-sct'||!s.managedPeer?'consent-required':!s.sharingModes?.includes('operation-recording')?'scope-not-authorized':s.expiresAt<=now?'authorization-expired':s.connection!=='connected'||timestamp(s.lastSuccess)===null||now-s.lastSuccess>=HEALTH_TTL?'connection-unconfirmed':emergency(s)?'emergency-hold':'authorized';
   return {q,readiness,lastPeerEvidenceAt,activeManagedRecordings:managedRecs.filter(r=>r.state==='active'&&r.expiresAt>now&&r.committed<r.maxEvents).length,pendingStopAcknowledgements:(s.contexts||[]).filter(c=>c.stopPending).length,pendingDiagnosticBatches:q.filter(x=>['queued','sending','unconfirmed'].includes(x.status)).length,unresolvedReceiptCount:q.filter(x=>x.deliveryUnconfirmed||['sending','unconfirmed'].includes(x.status)).length};
  }
  async function healthDetail(s){
   const h=await healthSnapshot(s),now=clock(),ts=v=>Number.isSafeInteger(v)&&v>=0&&v<=now+60000?v:null;
   const count=(v,max)=>{if(!Number.isSafeInteger(v)||v<0||v>max)throw error('invalid-health-snapshot');return v;};
   const errors={'authorization-required':'authorization-required','authorization-ended':'authorization-ended','authorization-expired':'authorization-expired','permission-required':'permission-required','scope-denied':'scope-denied','scope-mismatch':'scope-denied','server-capability-missing':'server-capability-missing','managed-emergency-stop':'emergency-hold','emergency-stop':'emergency-hold','http-429':'rate-limited','http-503':'backend-unavailable','network-unavailable':'network-error','timeout':'timeout','local-storage-error':'local-storage-error','outbox-capacity':'outbox-capacity','recording-context-identity-mismatch':'recording-context-identity-mismatch','recording-context-not-found':'recording-context-not-found','unconfirmed-recording-stop':'stop-acknowledgement-unconfirmed','unconfirmed-receipt':'receipt-unconfirmed','batch-identity-conflict':'batch-identity-conflict','unsupported-negotiation':'unsupported-contract','invalid-heartbeat':'unsupported-contract','invalid-negotiated-limits':'unsupported-contract','invalid-response':'unsupported-contract','invalid-managed-health-detail':'unsupported-contract'};
   let failureReason=null;
   if(s.connection!=='connected')failureReason=Object.prototype.hasOwnProperty.call(errors,s.connection)?errors[s.connection]:'unknown';
   else if(['authorization-ended','authorization-expired','server-capability-missing','emergency-hold'].includes(h.readiness))failureReason=h.readiness;
   else if(h.readiness==='scope-not-authorized')failureReason='scope-denied';
   else if(h.readiness==='consent-required'&&!s.managedPeer)failureReason='peer-not-configured';
   else if((s.contexts||[]).some(c=>c.stopOutcome==='identity-conflict'))failureReason='recording-context-identity-mismatch';
   else if((s.contexts||[]).some(c=>c.stopError==='recording-context-not-found'))failureReason='recording-context-not-found';
   else if((s.contexts||[]).some(c=>c.stopPending&&c.stopOutcome==='unconfirmed'))failureReason='stop-acknowledgement-unconfirmed';
   else if(h.q.some(x=>x.status==='conflict'))failureReason='unknown';
   else if(h.unresolvedReceiptCount)failureReason='receipt-unconfirmed';
   return {schemaVersion:1,observedAt:now,managedReadiness:h.readiness,peerConfigured:!!s.managedPeer,lastPeerEvidenceAt:h.lastPeerEvidenceAt,lastSuccessfulCommunication:ts(s.lastSuccess),activeManagedRecordings:count(h.activeManagedRecordings,24),pendingStopAcknowledgements:count(h.pendingStopAcknowledgements,24),pendingDiagnosticBatches:count(h.pendingDiagnosticBatches,64),unresolvedReceiptCount:count(h.unresolvedReceiptCount,64),failureReason};
  }
  async function status(){const s=await state();let h;try{h=await healthSnapshot(s);}catch(_){let q=null;try{q=await out.list();}catch(_){}h={q,readiness:'unknown',lastPeerEvidenceAt:null,activeManagedRecordings:null,pendingStopAcknowledgements:null,pendingDiagnosticBatches:null,unresolvedReceiptCount:null};}const {q,readiness,lastPeerEvidenceAt,activeManagedRecordings,pendingStopAcknowledgements,pendingDiagnosticBatches,unresolvedReceiptCount}=h;return {healthDelivery:healthDiag(s),healthNegotiatedInWorker:healthNegotiated,clientCapabilities:CAP,lastValidatedClientCapabilities:s.advertisedManagedRecordings==null?null:s.advertisedManagedRecordings===false?LEGACY_CAP:healthDiag(s).lastValidatedHeartbeatDetailed===true?[...CAP,HEALTH_CAP]:CAP,advertisedManagedRecordings:s.advertisedManagedRecordings??null,managedReadiness:readiness,lastPeerEvidenceAt,activeManagedRecordings,pendingStopAcknowledgements,pendingDiagnosticBatches,unresolvedReceiptCount,enabled:s.mode!=='disabled',connection:s.connection,installationId:s.installationId||null,projectId:s.projectId||null,installationMode:s.mode==='disabled'?'server-type-unreported':s.managedGranted===true?'managed':s.managedGranted===false?'personal':'server-type-unreported',managedGranted:s.mode==='disabled'?null:s.managedGranted??null,authorizationStatus:s.connection==='authorization-ended'?'ended':s.mode==='disabled'?'not-configured':s.connection==='connected'?'verified':s.authorizationVerifiedAt||s.lastSuccess?'last-verified-currently-unconfirmed':'unconfirmed',authorizationVerifiedAt:s.authorizationVerifiedAt??s.lastSuccess??null,expiresAt:s.expiresAt??null,rotationDue:s.rotationDue===true,rotationState:s.rotationState||null,lastRotationAt:s.lastRotationAt??null,pendingRotation:!!(await read('pendingCredential')),credentialWarning:s.expiresAt==null?null:s.expiresAt<=clock()?'Recorded expiry passed; authorization requires verification':s.expiresAt-clock()<=7*86400000?'Credential expires within seven days':s.rotationDue?'Managed renewal due':null,backendVersion:s.backendVersion||null,protocolVersions:s.protocolVersions||[],diagnosticSchemaVersions:s.diagnosticSchemaVersions||[],revoked:s.revoked??null,diagnosticMetadata:s.metadata||null,receiptHistory:s.receiptHistory||[],negotiated:!!s.negotiated,authorizedProjectIds:s.authorizedProjectIds||[],serverCapabilities:s.serverCapabilities||[],limits:s.limits||null,heartbeatIntervalSeconds:s.heartbeatIntervalSeconds||60,pollIntervalSeconds:s.pollIntervalSeconds||60,sharingModes:s.sharingModes||[],credentialStatus:s.credentialStatus||null,managedPeer:s.managedPeer||null,contexts:(s.contexts||[]).map(x=>({contextId:x.contextId,recordingId:x.recordingId,streamId:x.streamId,operationId:x.operationId,syntheticJobId:x.syntheticJobId,state:x.state,expiresAt:x.expiresAt,maxEvents:x.maxEvents,localState:x.localState,stopPending:!!x.stopPending,stopOutcome:x.stopOutcome||null,stopAttemptAt:x.stopAttemptAt??null,stopConfirmedAt:x.stopConfirmedAt??null,stopAcknowledgedAt:x.stopAcknowledgedAt??null,serverRecordingAcknowledgedAt:x.serverRecordingAcknowledgedAt??null,serverStopRequestedAt:x.serverStopRequestedAt??null,serverStopAcknowledgedAt:x.serverStopAcknowledgedAt??null,serverTransferRevokedAt:x.serverTransferRevokedAt??null,transferAuthorizationState:x.transferAuthorizationState??null,stopError:x.stopError||null,lastStatusAt:x.lastStatusAt??null})),control:s.control??null,deliveryPaused:emergency(s),reportIntakePaused:reportIntakePaused(s),controlPolicy:emergency(s)?'emergency-hold':s.control?.maintenance?'maintenance-drain':'normal',sharingMode:s.mode,serverAutomatic:s.serverAutomatic===true,lastSuccessfulCommunication:s.lastSuccess,retentionDays:s.retentionDays??null,nextAttemptAt:s.nextAt||null,queued:q?.map(x=>({batchId:x.batchId,recordingId:x.recordingId,status:x.status,eventCount:x.eventCount,attempts:x.attempts,nextAttemptAt:x.nextAttemptAt,deliveryUnconfirmed:!!x.deliveryUnconfirmed}))??null,requests:(s.requests||[]).map(x=>({requestId:x.requestId,operationId:x.operationId,expiresAt:x.expiresAt,recordingId:x.recordingId||null,selectedRecordingId:x.selectedRecordingId||null,requestType:x.requestType||'report-request',approved:x.approved===true,serverState:x.serverState||null,status:x.status||'pending',acknowledged:x.offset||0,selected:x.total??null})),lastResult:s.lastResult||null,excluded:s.excluded||0,scopeRejected:s.scopeRejected||0,destinationOrigin:ORIGIN};}
  function schedule(s){return s.mode==='disabled'||s.connection==='authorization-ended'?alarms.clear(ALARM):alarms.create(ALARM,{when:Math.max(clock()+1000,s.nextAt||clock()+60000)});}
  async function failState(s,e){healthNegotiated=false;s.connection=e.status===401?'authorization-ended':e.status===403?'scope-denied':e.code||'unavailable';s.failures=(s.failures||0)+1;s.nextAt=clock()+Math.max(e.retry||0,Math.min(3600000,60000*2**Math.min(s.failures-1,6)));if(e.status===401||['installation-changed','installation-scope-changed'].includes(e.code)){s.connection='authorization-ended';s.mode='disabled';s.credentialStatus='ended';s.revoked=null;s.rotationDue=false;s.rotationState='authorization-ended';s.serverAutomatic=false;for(const c of s.contexts||[])if(['recording','pending'].includes(c.localState)){try{await stopManaged(c,'interrupted');}catch(_){c.localState='interrupted';}}await storage.set({credential:null,pendingCredential:null,state:s});}else await saveState(s);await schedule(s);}
  async function configure(token,mode,consent){if(!TOKEN.test(token||'')||!['manual','automatic-sct'].includes(mode)||consent!==true)throw error('invalid-connection-or-consent');if(!await permission())throw error('permission-required');const old=await state();if(old.mode!=='disabled'||await read('credential'))throw error('disconnect-before-replacing');if((await out.list()).length)throw error('retained-queue-requires-explicit-disconnect');stopping=false;const s={mode,consentId:crypto.randomUUID(),consentAt:clock(),connection:'connecting',requests:[],cursors:{},failures:0,nextAt:0};await heartbeat(token,s,{persist:false});if(mode==='automatic-sct'&&!autoAllowed(s)&&!(s.managedGranted&&s.sharingModes?.includes('operation-recording')))throw error('server-automatic-sharing-not-authorized');await out.clear();s.nextAt=clock()+interval(s);await storage.set({credential:token,pendingCredential:null,state:s});await schedule(s);return status();}
  async function poll(token,s){const v=await call(token,'poll',{});if(v?.executionAuthorized!==false||!Array.isArray(v.requests)||v.requests.length>(s.limits?.maxActiveRequests||10))throw error('invalid-report-list');if(v.paused===true){if(v.requests.length||v.reason!=='managed-emergency-stop'||s.managedGranted!==true)throw error('invalid-paused-report-list');s.pollPaused=true;s.control={...s.control,emergency_stop:true};return;}s.pollPaused=false;const next=[];for(const x of v.requests){const requestId=C.id(x.id),operationId=C.id(x.operation_id),expiresAt=Date.parse(x.expires_at),requestType=x.request_type==='report'?'report-request':x.request_type||'report-request',selectedRecordingId=C.id(x.selected_recording_id);if(!requestId||!operationId||C.id(x.project_id)!==s.projectId||!Number.isFinite(expiresAt)||expiresAt<=clock()||expiresAt>clock()+86400000+60000||!['report-request','manual-transfer'].includes(requestType)||s.negotiated&&!s.sharingModes?.includes(requestType)||requestType==='manual-transfer'&&(!selectedRecordingId||expiresAt>clock()+(s.limits?.manualGrantSeconds||3600)*1000+60000))continue;const prior=s.requests.find(y=>y.requestId===requestId&&y.operationId===operationId);if(prior&&(prior.requestType||'report-request')!==requestType||prior?.selectedRecordingId&&prior.selectedRecordingId!==selectedRecordingId)continue;next.push({...prior,requestId,operationId,expiresAt,requestType,selectedRecordingId:selectedRecordingId||null,...(selectedRecordingId?{recordingId:selectedRecordingId}:{})});}if(s.negotiated){const q=await out.list();for(const old of s.requests)if(!next.some(x=>x.requestId===old.requestId)&&(q.some(x=>x.delivery?.requestId===old.requestId)||old.status==='failure-pending'))next.push({...old,missingFromPoll:true});}s.requests=next;await saveState(s);}
  async function checkRequest(token,r){let v;try{v=await call(token,'request-status',{requestId:r.requestId});}catch(e){if(e.status!==404)throw e;r.serverState='not-found';r.status='held';return false;}if(v?.executionAuthorized!==false||C.id(v.requestId)!==r.requestId||C.id(v.operationId)!==r.operationId||!['pending','delivered','completed','failed','cancelled','expired'].includes(v.state)||!Number.isFinite(Date.parse(v.expiresAt))||r.selectedRecordingId&&C.id(v.selectedRecordingId)!==r.selectedRecordingId||v.recordingId&&r.recordingId&&C.id(v.recordingId)!==r.recordingId)throw error('invalid-request-status');r.expiresAt=Math.min(r.expiresAt,Date.parse(v.expiresAt));r.serverState=v.state;if(!['pending','delivered'].includes(v.state)){r.status=v.state==='completed'?'completion-unconfirmed':v.state;return false;}return r.expiresAt>clock();}
  async function findReport(s,r){const recs=await store.list();const candidates=recs.filter(retained).filter(x=>!!x.peerId&&(x.state!=='active'||x.expiresAt<=clock())).filter(x=>!x.managedContextId&&(!r.recordingId||x.recordingId===r.recordingId)&&(!r.selectedRecordingId||x.recordingId===r.selectedRecordingId));const found=[];for(const rec of candidates){if(rec.correlation?.projectId&&rec.correlation.projectId!==s.projectId)continue;if(rec.correlation?.operationId&&rec.correlation.operationId!==r.operationId)continue;const snap=await (store.operationRows?store.operationRows(rec.recordingId,r.operationId):store.snapshot(rec.recordingId));const rows=snap.rows.filter(x=>eligible(x,rec,s,!r.approved)?.operationId===r.operationId);rows.sort((a,b)=>a.streamId.localeCompare(b.streamId)||a.sequence-b.sequence);if(rows.length||snap.truncated)found.push({rec,rows,truncated:!!snap.truncated});if(found.length>1&&!r.recordingId)break;}return found;}
  async function queue(s,token,rec,rows,ctx,delivery,mode){
   // A legacy recording which was already sent must retain the old normalized
   // evidence shape; upgrading a previously stored event would change its hash.
   s.projections??={};let profile=s.projections[rec.recordingId];if(!profile){const prior=(s.autoCounts?.[rec.recordingId]||0)>0||s.requests.some(r=>r.recordingId===rec.recordingId&&r.offset>0)||(await out.list()).some(x=>x.recordingId===rec.recordingId&&!x.exactReceipt);profile=exact(s)&&!prior?{metadata:s.metadata||{}}:{legacy:true};s.projections[rec.recordingId]=profile;await saveState(s);}
   const plan=D.planBatch({grant:grant(s,ctx,mode),preference:mode,consent:true,recording:rec,rows,selection:ctx,delivery:{...delivery,...(profile.legacy&&exact(s)?{legacyHash:true}:{})},metadata:profile.metadata,now:clock()});if(!plan.ok)throw error(plan.status);if(exact(s))await D.seal(plan,PROTOCOL,s.limits.maxBatchBytes);const en=await out.enqueue(plan);if(!en.ok)throw error(en.status);return en;
  }
  async function reportFailure(s,token,r,reason){if(emergency(s)&&!s.negotiated)throw error('emergency-stop');if(r.expiresAt<=clock())throw error('report-expired');r.status='failure-pending';r.failureReason=reason;await saveState(s);let v;try{v=await call(token,'fail-report',{requestId:r.requestId,reason});}catch(e){if([400,403,404,409,413,415].includes(e.status)){r.status='held';s.lastResult='Report failure not confirmed; backend rejected the request. Local evidence retained.';await saveState(s);}throw e;}if(v?.ok!==true)throw error('unconfirmed-receipt');s.requests=s.requests.filter(x=>x.requestId!==r.requestId);s.lastResult='Report failure acknowledged: '+reason;await saveState(s);}
  async function prepareReport(s,token){const queued=await out.list();const pending=s.requests.filter(r=>!queued.some(x=>x.delivery?.requestId===r.requestId)&&!['held','completed','completion-unconfirmed','cancelled','expired','failed'].includes(r.status)&&r.expiresAt>clock()&&(r.status==='failure-pending'||r.approved||r.requestType!=='manual-transfer'&&autoAllowed(s)));if(!pending.length)return false;const start=(s.requestCursor||0)%pending.length;const selected=[...pending.slice(start),...pending.slice(0,start)].slice(0,2);s.requestCursor=(start+selected.length)%pending.length;await saveState(s);for(const r of selected){if(r.status==='failure-pending'&&allowedFailure.includes(r.failureReason)){await reportFailure(s,token,r,r.failureReason);return false;}if(r.status==='held'||r.status==='completed'||r.expiresAt<=clock())continue;if(emergency(s)&&!manualGrant(r))continue;if(r.requestType==='manual-transfer'&&!manualGrant(r)||s.negotiated&&!s.sharingModes?.includes(r.requestType||'report-request'))continue;if(!r.approved&&!autoAllowed(s))continue;if(requestStatus(s)&&!await checkRequest(token,r)){if(!r.serverState)r.status='held';await saveState(s);continue;}const ctx=await getContext(token,s,r.operationId);const found=await findReport(s,r);if(found.length!==1){r.status=found.length?'selection-required':'waiting-for-recording';if(s.mode==='automatic-sct'&&s.serverAutomatic&&r.expiresAt-clock()<120000){await reportFailure(s,token,r,found.length?'unavailable':'not-found');return false;}await saveState(s);continue;}const {rec,rows,truncated}=found[0];if(truncated||rows.length>recordingLimit(s)||rec.droppedCap||rec.stopDelivery?.unconfirmed||rec.stopDelivery?.reportedUnconfirmed){r.status='held';s.lastResult='Report incomplete or over backend limit; local evidence retained.';if(s.mode==='automatic-sct'&&s.serverAutomatic){await reportFailure(s,token,r,truncated||rows.length>recordingLimit(s)?'unsupported':'interrupted');return false;}await saveState(s);continue;}if(!r.recordingId){r.recordingId=rec.recordingId;r.offset=0;}r.total=rows.length;const matching=rows.filter(x=>equal(eligible(x,rec,s,!r.approved),ctx));if(matching.length!==rows.length){r.status='held';if(s.mode==='automatic-sct'&&s.serverAutomatic){await reportFailure(s,token,r,'unsupported');return false;}await saveState(s);continue;}const offset=r.offset||0;if(offset>=rows.length){r.status='held';await saveState(s);continue;}const part=rows.slice(offset,offset+eventLimit(s)),finish=offset+part.length===rows.length;r.status='queued';await saveState(s);await queue(s,token,rec,part,ctx,{requestId:r.requestId,finish,nextOffset:offset+part.length},r.approved?'manual':'automatic-sct');return true;}return false;}
  async function prepareAuto(s,token){if(emergency(s)||!autoAllowed(s)||!s.projectId)return false;const recs=await store.list();const ids=new Set(recs.map(x=>x.recordingId));for(const id of Object.keys(s.projections||{}))if(!ids.has(id))delete s.projections[id];for(const id of Object.keys(s.cursors))if(!ids.has(id)){delete s.cursors[id];if(s.autoCounts)delete s.autoCounts[id];}for(const rec of recs){if(!retained(rec)||rec.managedContextId)continue;const cursor=s.cursors[rec.recordingId]||0;if(!rec.peerId||rec.committed<=cursor||rec.endedAt&&rec.endedAt<s.consentAt||rec.correlation?.projectId&&rec.correlation.projectId!==s.projectId)continue;const snap=await (store.afterCommit?store.afterCommit(rec.recordingId,cursor):store.snapshot(rec.recordingId));const ordered=snap.rows.filter(x=>Number.isSafeInteger(x.commitIndex)&&x.commitIndex>cursor).sort((a,b)=>a.commitIndex-b.commitIndex);let advance=cursor,part=[],ctx=null,excluded=0,scopeRejected=0,contextChecks=0;const denied=new Set();for(const row of ordered){const c=eligible(row,rec,s,true);if(!c){advance=row.commitIndex;excluded++;continue;}if(ctx&&!equal(c,ctx))break;if(!ctx){if(denied.has(C.canonical(c))){advance=row.commitIndex;scopeRejected++;continue;}if(contextChecks>=4)break;contextChecks++;try{ctx=await getContext(token,s,c.operationId);if(!equal(c,ctx)){ctx=null;denied.add(C.canonical(c));advance=row.commitIndex;scopeRejected++;continue;}}catch(e){if(![400,403,404].includes(e.status))throw e;denied.add(C.canonical(c));advance=row.commitIndex;scopeRejected++;continue;}}part.push(row);advance=row.commitIndex;if(part.length>=eventLimit(s))break;}if(part.length){if((s.autoCounts?.[rec.recordingId]||0)+part.length>recordingLimit(s)){s.lastResult='Recording exceeds 5000 direct events; remaining evidence retained locally.';await saveState(s);return false;}await queue(s,token,rec,part,ctx,{nextCursor:advance,excluded,scopeRejected},'automatic-sct');return true;}s.cursors[rec.recordingId]=ordered.length?advance:snap.recording.committed;s.excluded=(s.excluded||0)+excluded;s.scopeRejected=(s.scopeRejected||0)+scopeRejected;if(scopeRejected)s.lastResult='Unmatched operation context: '+scopeRejected+' rows retained locally, not uploaded.';await saveState(s);}return false;}
  async function settle(s,x){const saved=(await out.list()).find(q=>q.batchId===x.batchId);if(saved?.receipt&&['committed','duplicate','conflict','rejected'].includes(x.status)){s.receiptHistory=(s.receiptHistory||[]).filter(q=>q.batchId!==x.batchId).slice(-63);s.receiptHistory.push({batchId:x.batchId,recordingId:x.recordingId,requestId:x.delivery?.requestId||null,recordingContextId:x.delivery?.recordingContextId||null,status:x.status,exact:saved.exactReceipt,at:clock(),...saved.receipt});}if(!['committed','duplicate'].includes(x.status)){const req=x.delivery?.requestId?s.requests.find(r=>r.requestId===x.delivery.requestId):null;if(req&&['conflict','rejected'].includes(x.status)){req.status=saved?.receipt?.state==='failed'?'failed':'held';if(saved?.receipt?.state)req.serverState=saved.receipt.state;}s.lastResult=x.status;await saveState(s);return false;}const d=x.delivery||{};s.projections??={};if(!s.projections[x.recordingId])s.projections[x.recordingId]={legacy:true};if(d.requestId){const r=s.requests.find(y=>y.requestId===d.requestId);if(r){r.offset=d.nextOffset;r.status=d.finish?'completed':'pending';}}else if(Number.isInteger(d.nextCursor)){const prior=s.cursors[x.recordingId]||0;if(d.nextCursor>prior){s.cursors[x.recordingId]=d.nextCursor;s.autoCounts??={};s.autoCounts[x.recordingId]=(s.autoCounts[x.recordingId]||0)+x.eventCount;s.excluded=(s.excluded||0)+(d.excluded||0);s.scopeRejected=(s.scopeRejected||0)+(d.scopeRejected||0);}}const completed=d.finish&&d.requestId?s.requests.find(y=>y.requestId===d.requestId):null;s.lastResult=completed?'Report completed: '+completed.offset+' scoped diagnostic events acknowledged.':x.status+' ('+x.eventCount+' diagnostic events)';await saveState(s);await out.remove(x.batchId);return true;}
  async function deliver(s,token){const list=await out.list();for(const x of list){
   if(x.installationId!==s.installationId||x.grantId!==s.consentId)throw error('queue-authorization-mismatch');
   if(['committed','duplicate'].includes(x.status)){await settle(s,x);continue;}
   if(['conflict','rejected','cancelled','expired'].includes(x.status))continue;
   const d=x.delivery||{},r=d.requestId?s.requests.find(y=>y.requestId===d.requestId):null;
   if(exact(s)&&x.exactReceipt&&x.attempts>0){try{const receipt=await call(token,'receipt',{batchId:x.batchId});const result=await out.reconcile(x.batchId,receipt,clock());if(!result.ok)throw error('unconfirmed-receipt');if(await settle(s,{...x,status:result.status}))return true;continue;}catch(e){if(e.status!==404)throw e;}}
   if(x.status==='held')continue;
   if(emergency(s)&&!manualGrant(r))continue;
   if(x.exactReceipt&&!exact(s)){s.lastResult='Exact-receipt batch held until compatible backend is available.';await saveState(s);continue;}
   if(!(await store.list()).some(v=>v.recordingId===x.recordingId&&retained(v))){await out.cancel(x.batchId);s.lastResult='Local recording removed or retention expired; pending delivery cancelled. Prior delivery may be unconfirmed.';await saveState(s);return false;}
   if(d.requestId&&(!r||r.expiresAt<=clock()||requestStatus(s)&&!await checkRequest(token,r))){await out.cancel(x.batchId);s.lastResult='Report no longer pending; delivery may be unconfirmed.';await saveState(s);return false;}
   if(x.mode==='automatic-sct'&&!autoAllowed(s)&&!d.recordingContextId||x.mode==='manual'&&!r?.approved){s.lastResult='Delivery paused: sharing no longer authorized.';await saveState(s);continue;}
   let ctx;if(d.recordingContextId){const c=(s.contexts||[]).find(y=>y.contextId===d.recordingContextId);if(!c||!s.managedPeer||c.peerId!==s.managedPeer||s.managedGranted!==true||s.mode!=='automatic-sct'||!s.sharingModes?.includes('operation-recording'))continue;const live=await call(token,'recording-status',{contextId:c.contextId});if(!sameContext(c,live)||!['recording','stop-requested','stopped'].includes(live.state)||Date.parse(live.expiresAt)<=clock()||live.transferAuthorizationState!==undefined&&live.transferAuthorizationState!=='active'||live.transferRevokedAt!=null){await out.cancel(x.batchId);s.lastResult='Recording context inactive; local evidence retained.';await saveState(s);continue;}ctx=c.correlation;}else ctx=await getContext(token,s,x.scope.operationId);
   if(!equal(ctx,x.scope))throw error('scope-mismatch',403);const b=await out.begin(x.batchId,grant(s,ctx,x.mode),x.mode,true,clock());if(!b.ok)continue;const item=b.item;
   try{const wire=item.wire||{protocol:PROTOCOL,operationId:ctx.operationId,...(d.requestId?{requestId:d.requestId,finish:d.finish===true}:{}),report:item.body};if(item.wire&&(wire.protocol!==PROTOCOL||wire.batchId!==item.batchId||wire.operationId!==item.scope.operationId||C.canonical(wire.report)!==C.canonical(item.body)||await payloadHash(wire)!==item.payloadHash))throw error('local-batch-integrity-error',409);if(bytes(wire)>(s.limits?.maxBatchBytes||524288)||item.body.events.length>eventLimit(s))throw error('request-size-limit',413);const v=await call(token,'events',wire);const n=item.body.events.length;let reply=null;
    if(item.wire)reply=v;
    else if(exact(s)&&v?.batchId===null&&v.payloadHash===await payloadHash(wire)&&v.received===n&&v.requestId===(d.requestId||null)&&v.recordingContextId===null&&v.executionAuthorized===false&&v.complete===!!(d.requestId&&d.finish)&&v.rejected===0&&['stored','duplicates','conflicts'].every(k=>Number.isInteger(v[k])&&v[k]>=0&&v[k]<=n))reply={batchId:item.batchId,recordingId:v.recordingId,stored:v.stored,duplicates:v.duplicates,conflicts:v.conflicts,rejected:0};
    else if(!exact(s)&&v?.recordingId===item.recordingId&&!v.replayed&&v.executionAuthorized===false&&v.complete===!!(d.requestId&&d.finish)&&['stored','duplicates','conflicts'].every(k=>Number.isInteger(v[k])&&v[k]>=0&&v[k]<=n))reply={batchId:item.batchId,recordingId:item.recordingId,stored:v.stored,duplicates:v.duplicates,conflicts:v.conflicts,rejected:0};
    const result=await out.finish(x.batchId,reply,clock(),!item.wire&&v?.replayed&&!reply?'held':undefined);if(!item.wire&&v?.replayed&&!reply){s.lastResult='Legacy completed request replay; exact final batch receipt unconfirmed.';await saveState(s);return false;}if(result.status==='unconfirmed')throw error('unconfirmed-receipt');return await settle(s,{...x,status:result.status});
   }catch(e){if(e.code==='managed-emergency-stop'){if(s.managedGranted===true)s.control={...s.control,emergency_stop:true};await out.defer(x.batchId,clock());s.lastResult='Emergency stop: queued batch retained without consuming retry allowance.';await saveState(s);return false;}await out.finish(x.batchId,null,clock(),e.code==='batch-identity-conflict'?'conflict':[400,403,404,409,413,415].includes(e.status)?'held':undefined);throw e;}
  }return false;}
  function sameContext(c,v){return v?.executionAuthorized===false&&C.id(v.contextId)===c.contextId&&C.id(v.installationId)===c.installationId&&C.id(v.recordingId)===c.recordingId&&C.id(v.streamId)===c.streamId&&C.id(v.operationId)===c.operationId&&(C.id(v.projectId)||null)===c.projectId&&(C.id(v.syntheticJobId)||null)===c.syntheticJobId&&Date.parse(v.expiresAt)===c.expiresAt&&v.maxEvents===c.maxEvents&&v.sharingMode==='operation-recording';}
  function contextRecord(v,s){const c={contextId:C.id(v?.contextId),installationId:C.id(v?.installationId),recordingId:C.id(v?.recordingId),streamId:C.id(v?.streamId),operationId:C.id(v?.operationId),projectId:C.id(v?.projectId)||null,syntheticJobId:C.id(v?.syntheticJobId)||null,createdAt:Date.parse(v?.createdAt),expiresAt:Date.parse(v?.expiresAt),maxEvents:C.I(v?.maxEvents,recordingLimit(s)),state:v?.state};if(!c.contextId||!c.recordingId||!c.streamId||!c.operationId||c.installationId!==s.installationId||c.projectId!==s.projectId||!!c.syntheticJobId===!!c.projectId||!c.maxEvents||!Number.isFinite(c.createdAt)||!Number.isFinite(c.expiresAt)||c.expiresAt-c.createdAt<60000||c.expiresAt-c.createdAt>3600000||c.createdAt>clock()+60000||!['requested','recording','stop-requested','stopped','cancelled','expired'].includes(c.state)||v.executionAuthorized!==false||v.sharingMode!=='operation-recording')return null;return c;}
  const liveRecordingStates=['requested','recording','stop-requested'];
  const terminalLocalStates=['stopped','cancelled','expired','interrupted'];
  // Migration 017 permits late lifecycle acknowledgement only, never a renewed transfer.
  const lateStop=c=>c.state==='expired'&&c.transferAuthorizationState==='expired'&&c.serverTransferRevokedAt===null&&c.stopOutcome!=='confirmed'&&c.serverStopAcknowledgedAt===null;
  const transferRevoked=c=>c.transferAuthorizationState==='revoked'||c.serverTransferRevokedAt!=null;
  const canStopAck=c=>!transferRevoked(c)&&(liveRecordingStates.includes(c.state)&&c.expiresAt>clock()||lateStop(c));
  function matchingRecording(c,r){return !!r&&r.recordingId===c.recordingId&&r.managedContextId===c.contextId&&r.managedInstallationId===c.installationId&&r.managedStreamId===c.streamId&&(!c.peerId||r.peerId===c.peerId);}
  async function stopManaged(c,reason='stopped'){
   const rec=(await store.list()).find(r=>r.recordingId===c.recordingId);
   if(rec&&!matchingRecording(c,rec)){c.localState='interrupted';c.stopPending=false;c.stopOutcome='identity-conflict';return;}
   const actual=rec&&store.stop?await store.stop(c.recordingId,reason):null;
   c.localState=actual?.state&&actual.state!=='active'?actual.state:terminalLocalStates.includes(c.localState)?c.localState:reason;
   c.stopPending=canStopAck(c)&&(!lateStop(c)||!!rec&&matchingRecording(c,rec)&&actual?.state!=='active'&&terminalLocalStates.includes(c.localState));
   if(c.stopPending)c.stopOutcome='pending';
   else if(c.state==='stopped')c.stopOutcome='confirmed';
   else if(!['confirmed','identity-conflict'].includes(c.stopOutcome))c.stopOutcome=c.state==='cancelled'||transferRevoked(c)?'cancelled':c.state==='expired'||c.expiresAt<=clock()?'expired-unconfirmed':'unconfirmed';
  }
  function observeContext(c,v){
   // Preserve confirmed stop evidence even when the server later ages the context to expired.
   if(c.state==='stopped'||v.state==='stopped'){c.stopOutcome='confirmed';if(v.state==='stopped')c.stopConfirmedAt??=clock();}
   c.state=v.state;c.lastStatusAt=clock();
   if(['active','expired','revoked'].includes(v.transferAuthorizationState)){
    const serverTime=k=>v[k]===null?null:typeof v[k]==='string'&&Number.isFinite(Date.parse(v[k]))?Date.parse(v[k]):undefined;
    const fields={recordingAcknowledgedAt:'serverRecordingAcknowledgedAt',stopRequestedAt:'serverStopRequestedAt',stopAcknowledgedAt:'serverStopAcknowledgedAt',transferRevokedAt:'serverTransferRevokedAt'};
    c.transferAuthorizationState=v.transferAuthorizationState;
    for(const [k,to] of Object.entries(fields)){const at=serverTime(k);if(at!==undefined)c[to]=at;}
   }
   if(v.state==='stopped'){c.stopPending=false;c.stopError=null;}
   else if(v.state==='cancelled'||v.state==='expired'){c.stopPending=v.state==='expired'&&lateStop(c)&&c.stopPending===true;if(c.stopOutcome!=='confirmed')c.stopOutcome=v.state==='cancelled'?'cancelled':'expired-unconfirmed';}
  }
  async function acknowledgeStop(s,token,c){
   if(!c.stopPending||!canStopAck(c))return;
   // Commit intent before POST. On an uncertain response, status lookup on the next tick is authoritative.
   c.stopAttemptAt=clock();c.stopOutcome='pending';await saveState(s);
   try{const ack=await call(token,'recording-ack',{contextId:c.contextId,state:'stopped'});if(!sameContext(c,ack)||ack.state!=='stopped')throw error('unconfirmed-recording-stop');observeContext(c,ack);c.stopAcknowledgedAt=clock();await saveState(s);}
   catch(e){c.stopError=e.code||'unconfirmed-recording-stop';c.stopOutcome='unconfirmed';await saveState(s);
    // A race with cancellation, expiry or an earlier ACK is reconciled by status, not a fabricated success.
    if([404,409].includes(e.status)&&e.code!=='managed-emergency-stop'){try{const v=await call(token,'recording-status',{contextId:c.contextId});if(!sameContext(c,v))throw error('recording-context-identity-mismatch');observeContext(c,v);await saveState(s);}catch(check){if(check.status!==404)throw check;c.state='unknown';c.stopPending=false;c.stopOutcome='unconfirmed';await saveState(s);}return;}
    throw e;
   }
  }
  async function managedPoll(s,token){s.contexts??=[];const allowed=!!s.managedPeer&&s.mode==='automatic-sct'&&s.sharingModes?.includes('operation-recording');
   // Prioritize known contexts, including locally stopped recordings and pending ACKs, over intake.
   const records=await store.list();
   let incoming=[];
   for(const old of s.contexts){const rec=records.find(r=>r.recordingId===old.recordingId);
    if(old.state==='stopped'&&old.stopOutcome!=='confirmed')old.stopOutcome='confirmed';
    if(rec&&matchingRecording(old,rec)&&rec.state!=='active'&&!terminalLocalStates.includes(old.localState)){old.localState=rec.state;old.stopPending=canStopAck(old);}
    if((!allowed||old.expiresAt<=clock())&&['recording','pending'].includes(old.localState))await stopManaged(old,old.expiresAt<=clock()?'expired':'stopped');
    if(!liveRecordingStates.includes(old.state)&&!old.stopPending)continue;
    try{incoming.push(await call(token,'recording-status',{contextId:old.contextId}));}
    catch(e){if(e.status!==404)throw e;await stopManaged(old,'interrupted');old.state='unknown';old.stopPending=false;old.stopOutcome=old.stopOutcome==='confirmed'?'confirmed':'unconfirmed';old.stopError='recording-context-not-found';}
   }
   await saveState(s);
   async function apply(v){const c=contextRecord(v,s);if(!c)return;let old=s.contexts.find(x=>x.contextId===c.contextId);
    if(old&&!sameContext(old,v)){await stopManaged(old,'interrupted');old.state='unknown';old.stopPending=false;old.stopOutcome='identity-conflict';await saveState(s);return;}
    if(!old){if(!allowed||!liveRecordingStates.includes(c.state)||c.expiresAt<=clock()||emergency(s)||!store.create)return;if(s.contexts.length>=24){s.contexts=s.contexts.filter(x=>x.expiresAt>clock()||x.stopPending);if(s.contexts.length>=24)return;}c.correlation=c.syntheticJobId?{syntheticJobId:c.syntheticJobId,operationId:c.operationId}:await getContext(token,s,c.operationId);c.localState='pending';c.peerId=s.managedPeer;s.contexts.push(c);old=c;await saveState(s);}
    observeContext(old,v);const rec=(await store.list()).find(x=>x.recordingId===c.recordingId);
    if(rec&&!matchingRecording(old,rec)){old.localState='interrupted';old.stopPending=false;old.stopOutcome='identity-conflict';await saveState(s);return;}
    if(old.stopPending||transferRevoked(old)||!allowed||terminalLocalStates.includes(old.localState)||['cancelled','expired','stop-requested','stopped'].includes(c.state)||c.expiresAt<=clock()||rec&&(rec.state!=='active'||rec.committed>=c.maxEvents)||old.peerId!==s.managedPeer){
     await stopManaged(old,c.state==='expired'||c.expiresAt<=clock()?'expired':c.state==='cancelled'?'cancelled':'stopped');await saveState(s);await acknowledgeStop(s,token,old);return;
    }
    if(emergency(s))return;
    if(!rec){await store.create({recordingId:c.recordingId,managedContextId:c.contextId,managedStreamId:c.streamId,managedInstallationId:s.installationId,peerId:s.managedPeer,peerOnly:true,mode:'publication',scope:'all-editors',correlation:old.correlation,startedAt:Math.max(c.createdAt,clock()),expiresAt:c.expiresAt,maxEvents:c.maxEvents,retentionDays:s.retentionDays,protocol:C.PROTOCOL,transfer:'disabled'});}
    old.localState='recording';await saveState(s);if(c.state==='requested'){const ack=await call(token,'recording-ack',{contextId:c.contextId,state:'recording'});if(!sameContext(c,ack)||ack.state!=='recording')throw error('unconfirmed-recording-start');observeContext(old,ack);await saveState(s);}
   }
   for(const v of incoming)await apply(v);
   if(allowed&&!emergency(s)&&(!s.lastRecordingPoll||clock()-s.lastRecordingPoll>=(s.pollIntervalSeconds||60)*1000)){const v=await call(token,'recording-poll',{});if(v?.executionAuthorized!==false||!Array.isArray(v.contexts)||v.contexts.length>50||v.paused&&v.contexts.length)throw error('invalid-recording-context-list');if(v.paused){if(v.reason!=='managed-emergency-stop'||s.managedGranted!==true)throw error('invalid-paused-recording-list');s.control={...s.control,emergency_stop:true};}else{for(const row of v.contexts)if(!incoming.some(x=>C.id(x.contextId)===C.id(row.contextId)))await apply(row);s.lastRecordingPoll=clock();}}
   await saveState(s);
  }
  async function prepareManaged(s,token){if(emergency(s)||!exact(s)||s.mode!=='automatic-sct'||!s.managedPeer||!s.sharingModes?.includes('operation-recording'))return false;for(const c of s.contexts||[]){if(!['recording','stop-requested','stopped'].includes(c.state)||c.expiresAt<=clock()||transferRevoked(c)||c.peerId!==s.managedPeer)continue;const rec=(await store.list()).find(r=>r.recordingId===c.recordingId&&r.managedContextId===c.contextId&&r.managedInstallationId===s.installationId&&r.managedStreamId===c.streamId&&r.peerId===s.managedPeer&&retained(r));if(!rec)continue;const cursor=s.cursors[rec.recordingId]||0;if(rec.committed<=cursor)continue;const snap=await (store.afterCommit?store.afterCommit(rec.recordingId,cursor):store.snapshot(rec.recordingId));const rows=snap.rows.filter(r=>r.commitIndex>cursor).sort((a,b)=>a.commitIndex-b.commitIndex).slice(0,eventLimit(s));if(!rows.length||rows.some(r=>r.streamId!==c.streamId||r.event?.source!=='authorized-extension'||!scopeMatchesContext(c,r.event?.correlation)))throw error('managed-recording-scope-mismatch');await queue(s,token,rec,rows,c.correlation,{recordingContextId:c.contextId,nextCursor:rows.at(-1).commitIndex},'automatic-sct');return true;}return false;}
  function scopeMatchesContext(c,v){const a=C.correlation(v);return c.syntheticJobId?C.canonical(a)===C.canonical(c.correlation):equal(a,c.correlation)&&!a.syntheticJobId;}
  async function peerContext(peer,op,recordingId){const s=await state();if(s.mode!=='automatic-sct'||s.managedGranted!==true||!s.sharingModes?.includes('operation-recording')||!s.managedPeer||peer!==s.managedPeer||s.connection==='authorization-ended'||s.expiresAt<=clock())return null;const candidates=(s.contexts||[]).filter(c=>c.localState==='recording'&&c.state==='recording'&&c.expiresAt>clock()&&!transferRevoked(c)&&(!op||c.operationId===op)&&(!recordingId||c.recordingId===recordingId));if(candidates.length!==1)return null;const c=candidates[0];return (await store.list()).find(r=>r.recordingId===c.recordingId&&r.managedContextId===c.contextId&&r.managedInstallationId===s.installationId&&r.managedStreamId===c.streamId&&r.peerId===s.managedPeer&&r.state==='active'&&r.committed<=r.maxEvents)||null;}
  async function tick(){const s=await state();if(s.mode==='disabled')return;let token=await read('credential');if(!TOKEN.test(token||'')){s.mode='disabled';s.connection='authorization-ended';await saveState(s);await schedule(s);return;}if(s.nextAt>clock()){await schedule(s);return;}const e=epoch;try{s.nextAt=clock()+Math.max(60000,interval(s));await alarms.create(ALARM,{when:s.nextAt});await saveState(s);await out.recover(clock());token=await rotateIfNeeded(token,s);await saveState(s);if(e!==epoch)return;
   if(emergency(s)&&!s.negotiated){s.failures=0;s.nextAt=clock()+interval(s);await saveState(s);await schedule(s);return;}
   if(s.negotiated&&s.managedGranted&&s.serverCapabilities?.includes('managed-recordings'))await managedPoll(s,token);else if((s.contexts||[]).some(c=>c.localState==='recording'||c.localState==='pending'))for(const c of s.contexts)if(['recording','pending'].includes(c.localState))await stopManaged(c,'interrupted');
   if(e!==epoch)return;
   if(!reportIntakePaused(s)&&s.projectId&&(!s.negotiated||!s.lastPollAt||clock()-s.lastPollAt>=(s.pollIntervalSeconds||60)*1000)){await poll(token,s);s.lastPollAt=clock();}
   if(s.negotiated){const failure=s.requests.find(r=>r.status==='failure-pending'&&r.expiresAt>clock()&&allowedFailure.includes(r.failureReason));if(failure)await reportFailure(s,token,failure,failure.failureReason);}
   for(let i=0;i<3&&e===epoch;i++){const q=await out.list();if(q.length){if(await deliver(s,token))continue;if(!s.negotiated||!emergency(s))break; // allow explicit manual grant/failure behind emergency-held automatic batch
    }if(!await prepareReport(s,token)&&!await prepareManaged(s,token)&&!await prepareAuto(s,token))break;}
   s.failures=0;s.nextAt=clock()+interval(s);await saveState(s);await schedule(s);
  }catch(e){if(e.code==='managed-emergency-stop'){if(s.managedGranted===true)s.control={...s.control,emergency_stop:true};s.lastResult='Managed emergency stop: evidence retained.';s.nextAt=clock()+interval(s);await saveState(s);await schedule(s);}else await failState(s,e);}}
  async function disconnect(){healthNegotiated=false;stopping=true;epoch++;abort?.abort();return run(async()=>{await alarms.clear(ALARM);const prior=await state();for(const c of prior.contexts||[])await stopManaged(c,'interrupted');await storage.set({credential:null,pendingCredential:null,state:{mode:'disabled',connection:'disabled',requests:[],cursors:{},lastSuccess:null,nextAt:0,failures:0,lastResult:'Disconnected locally; earlier in-flight delivery may be unconfirmed.'}});await out.clear();return status();});}
  async function command(m){if(m.type==='SCT_DIRECT_DISCONNECT')return disconnect();return run(async()=>{if(m.type==='SCT_DIRECT_STATUS')return status();if(m.type==='SCT_DIRECT_CONNECT')return configure(m.credential,m.mode,m.consent);if(m.type==='SCT_DIRECT_WAKE'){const s=await state();if(s.nextAt<=clock())await tick();return status();}const s=await state();if(s.mode==='disabled')throw error('not-connected');if(m.type==='SCT_DIRECT_STOP_CONTEXT'){const c=(s.contexts||[]).find(x=>x.contextId===C.id(m.contextId));if(!c)throw error('unknown-recording-context');await stopManaged(c);await saveState(s);return status();}if(m.type==='SCT_DIRECT_MANAGED_CONSENT'){if(m.enabled===false){s.managedPeer=null;for(const c of s.contexts||[])await stopManaged(c,'stopped');await saveState(s);return status();}if(s.managedGranted!==true||!s.serverCapabilities?.includes('managed-recordings')||!s.sharingModes?.includes('operation-recording')||s.mode!=='automatic-sct'||m.consent!==true||!C.EXT_ID.test(m.peerId||''))throw error('managed-recording-consent-required');if(s.managedPeer&&s.managedPeer!==m.peerId)throw error('disable-managed-consent-before-changing-peer');s.managedPeer=m.peerId;await saveState(s);return status();}const r=s.requests.find(x=>x.requestId===C.id(m.requestId));if(m.type==='SCT_DIRECT_CONTEXT'){if(reportIntakePaused(s)&&!s.negotiated)throw error('managed-report-intake-paused');if(await read('pendingCredential'))throw error('rotation-pending');const op=C.id(m.operationId);if(!op||!s.projectId)throw error('invalid-operation');if(s.nextAt>clock()&&s.failures)throw error('backoff-active');try{const context=await getContext(await read('credential'),s,op);return {context};}catch(e){await failState(s,e);throw e;}}if(m.type==='SCT_DIRECT_PREVIEW'){if(!r||!C.id(m.recordingId)||r.selectedRecordingId&&r.selectedRecordingId!==C.id(m.recordingId))throw error('invalid-report-selection');const found=await findReport(s,{...r,recordingId:C.id(m.recordingId),approved:true});if(found.length!==1)throw error('no-matching-stopped-recording');const {rec,rows,truncated}=found[0];return {preview:{recordingId:rec.recordingId,operationId:r.operationId,projectId:s.projectId,eligible:rows.length,total:rec.committed,overLimit:truncated||rows.length>recordingLimit(s),incomplete:!!(rec.droppedCap||rec.stopDelivery?.unconfirmed||rec.stopDelivery?.reportedUnconfirmed)}};}if(m.type==='SCT_DIRECT_APPROVE'){if(reportIntakePaused(s)&&!(s.negotiated&&r?.requestType==='manual-transfer'))throw error('managed-report-intake-paused');if(!r||['completed','completion-unconfirmed','cancelled','expired','failed','held'].includes(r.status)||r.selectedRecordingId&&r.selectedRecordingId!==C.id(m.recordingId)||r.expiresAt<=clock()||!C.id(m.recordingId)||m.consent!==true||r.offset||r.status==='queued')throw error('invalid-report-selection');const found=await findReport(s,{...r,recordingId:C.id(m.recordingId),approved:true});if(found.length!==1||found[0].truncated||found[0].rows.length>recordingLimit(s)||found[0].rec.droppedCap||found[0].rec.stopDelivery?.unconfirmed||found[0].rec.stopDelivery?.reportedUnconfirmed)throw error('invalid-or-incomplete-report');r.recordingId=C.id(m.recordingId);r.approved=true;r.status='pending';await saveState(s);return status();}if(m.type==='SCT_DIRECT_FAIL'){if(await read('pendingCredential'))throw error('rotation-pending');if(emergency(s)&&!s.negotiated)throw error('emergency-stop');if(!r||r.status==='completed'||r.expiresAt<=clock()||!allowedFailure.includes(m.reason))throw error('invalid-report-failure');if(s.nextAt>clock()&&s.failures)throw error('backoff-active');const token=await read('credential');try{await heartbeat(token,s,{legacyOnly:true});await saveState(s);}catch(e){await failState(s,e);throw e;}if(emergency(s)&&!s.negotiated)throw error('emergency-stop');try{await reportFailure(s,token,r,m.reason);return status();}catch(e){await failState(s,e);throw e;}}if(m.type==='SCT_DIRECT_REMOVE'){const x=(await out.list()).find(x=>x.batchId===C.id(m.batchId));if(!x||!['held','conflict','rejected','cancelled','expired'].includes(x.status))throw error('batch-not-removable');if(x.delivery?.requestId){const req=s.requests.find(r=>r.requestId===x.delivery.requestId);if(req){req.status='held';await saveState(s);}}else if(x.delivery?.nextCursor){s.cursors[x.recordingId]=Math.max(s.cursors[x.recordingId]||0,x.delivery.nextCursor);s.lastResult='Batch explicitly discarded; local evidence retained; server receipt may be unconfirmed.';await saveState(s);}await out.remove(x.batchId);return status();}if(m.type==='SCT_DIRECT_CANCEL'){const v=await out.cancel(C.id(m.batchId));if(!v.ok)throw error('batch-unavailable');return status();}throw error('unsupported');});}
  return {command,peerContext,tick:()=>run(tick),status,restore:()=>run(async()=>{const s=await state();await schedule(s);})};
 }
 root.SCTDirectRuntimeFactory=makeRuntime;
 if(typeof chrome!=='undefined'&&chrome.alarms&&chrome.permissions&&typeof indexedDB!=='undefined'){
  const runtime=makeRuntime({storage,fetcher:(...a)=>fetch(...a),store:S,alarms:chrome.alarms,version:()=>chrome.runtime.getManifest().version,permission:()=>chrome.permissions.contains({origins:[ORIGIN+'/*']})});root.SCTDirectRuntime=runtime;
  chrome.alarms.onAlarm.addListener(a=>{if(a.name===ALARM)runtime.tick().catch(()=>{});});chrome.runtime.onStartup?.addListener(()=>runtime.restore().catch(()=>{}));chrome.runtime.onInstalled?.addListener(()=>runtime.restore().catch(()=>{}));runtime.restore().catch(()=>{});
 }
})(globalThis);
;

// sct-worker.js
/* SCT worker entry points. Page observations and authorized peer markers are
   separate paths. No external website, publication command or backend transport. */
(function(root){'use strict';
 const C=root.SCTCore,S=root.SCTStore;let control=Promise.resolve(),lastCleanup=0;
 const fail=message=>({ok:false,error:message});
 const reject=message=>({ok:false,status:'rejected',invalid:1,error:message});
 const receipt=a=>({...a,ok:true,status:a.stored===1?'committed':a.duplicates===1?'duplicate':a.notActive?'unavailable':a.conflicts?'conflict':a.dropped?'capacity':a.invalid?'rejected':'unconfirmed'});
 const localUi=sender=>sender?.id===chrome.runtime.id&&typeof sender.url==='string'&&sender.url.split(/[?#]/,1)[0]===chrome.runtime.getURL('sct.html')&&!sender.tab?.incognito;
 function site(sender){if(sender?.id!==chrome.runtime.id||sender.frameId!==0||!Number.isInteger(sender.tab?.id)||sender.tab.incognito)return false;try{const u=new URL(sender.url);return u.protocol==='https:'&&!u.port&&u.hostname==='spicychat.ai';}catch(_){return false;}}
 async function current(){const r=(await getSettings()).sct;return C.active(r)?r:null;}
 async function cleanup(activeId){if(Date.now()-lastCleanup<3600000)return;await S.cleanup(activeId);lastCleanup=Date.now();}
 async function status(){const settings=await getSettings(),raw=settings.sct,active=C.active(raw)?raw:null;if(raw?.recordingId&&!active){await S.stop(raw.recordingId,'expired');}await cleanup(active?.recordingId);const recordings=await S.list();const tabs=await chrome.tabs.query({url:'https://spicychat.ai/*'});return {ok:true,protocol:C.PROTOCOL,version:chrome.runtime.getManifest().version,active,recordings:recordings.sort((a,b)=>b.startedAt-a.startedAt),tabs:tabs.filter(t=>!t.incognito&&Number.isInteger(t.id)).map(t=>{try{return {tabId:t.id,route:C.route(new URL(t.url).pathname).category};}catch(_){return null;}}).filter(t=>t&&t.route!=='other'),transfer:SCTTransport.status(),directConnection:root.SCTDirectRuntime?await root.SCTDirectRuntime.status():root.SCTDirect?.status()};}
 function serialize(fn){const next=control.then(fn,fn);control=next.catch(()=>{});return next;}
 async function handle(message,sender){
  if(message.type==='SCT_ATTACH'){if(!site(sender))return fail('Not an eligible content script.');const r=await current();if(!r||message.recordingId!==r.recordingId||(r.scope==='selected-tab'&&r.tabId!==sender.tab.id))return {ok:true,allowed:false};await cleanup(r.recordingId);return {ok:true,allowed:true};}
  if(message.type==='SCT_BATCH'){if(!site(sender))return fail('Not an eligible content script.');const r=await current();if(!r||message.recordingId!==r.recordingId||(r.scope==='selected-tab'&&r.tabId!==sender.tab.id))return {ok:true,stored:0,notActive:true};if(!C.id(message.streamId)||!Array.isArray(message.items)||message.items.length>64)return fail('Invalid batch.');await cleanup(r.recordingId);const a=await S.append(r.recordingId,message.streamId,message.items,'page',sender.tab.id);return {ok:true,...a};}
  if(!localUi(sender))return fail('SCT controls are extension-page only.');
  if(message.type==='SCT_STATUS')return status();
  if(message.type.startsWith('SCT_DIRECT_')){if(!root.SCTDirectRuntime)return fail('Direct transport unavailable.');try{return {ok:true,...await root.SCTDirectRuntime.command(message)};}catch(e){return fail(typeof e?.code==='string'&&/^[a-z0-9-]{1,80}$/.test(e.code)?e.code:'Direct transport action failed.');}}
  if(message.type==='SCT_START')return serialize(async()=>{if(await current())return fail('Stop the active SCT recording first.');const old=(await getSettings()).sct;if(old?.recordingId)await S.stop(old.recordingId,'expired');const r=C.config(message.config);if(r.correlation?.syntheticJobId)return fail('Synthetic job IDs require an authorized managed context.');if(r.scope==='selected-tab'){const t=await chrome.tabs.get(r.tabId);if(t.incognito||!t.url||new URL(t.url).origin!=='https://spicychat.ai'||C.route(new URL(t.url).pathname).category==='other')return fail('Select an eligible creation editor/list tab.');}await S.cleanup();await S.create(r);try{await setSettings({sct:r});}catch(e){await S.stop(r.recordingId,'interrupted');throw e;}return {ok:true,recording:r};});
  if(message.type==='SCT_STOP')return serialize(async()=>{const r=(await getSettings()).sct;if(r?.recordingId){let stopDelivery;if(C.active(r)){const all=await chrome.tabs.query({url:'https://spicychat.ai/*'});const tabs=all.filter(t=>!t.incognito&&(r.scope!=='selected-tab'||t.id===r.tabId));const replies=await Promise.all(tabs.slice(0,64).map(t=>{let timer;return Promise.race([chrome.tabs.sendMessage(t.id,{type:'SCT_FLUSH',recordingId:r.recordingId}).catch(()=>null),new Promise(resolve=>{timer=setTimeout(()=>resolve(null),2500);})]).finally(()=>clearTimeout(timer));}));stopDelivery={requested:tabs.length,acknowledged:replies.filter(a=>a?.ok).length,unconfirmed:tabs.length-replies.filter(a=>a?.ok).length,reportedBuffered:replies.reduce((n,a)=>n+(C.I(a?.remaining,1000000)||0),0),reportedUnconfirmed:replies.reduce((n,a)=>n+(C.I(a?.unconfirmed,1000000)||0),0),reportedDropped:replies.reduce((n,a)=>n+(C.I(a?.dropped,1000000)||0),0)};}await S.stop(r.recordingId,C.active(r)?'stopped':'expired',stopDelivery);await setSettings({sct:null});}return {ok:true};});
  if(message.type==='SCT_DELETE')return serialize(async()=>{const id=C.id(message.recordingId);if(!id)return fail('Invalid recording ID.');if((await current())?.recordingId===id)return fail('Stop the recording first.');return {ok:true,deleted:await S.remove(id)};});
  if(message.type==='SCT_OPERATOR_MARKER')return serialize(async()=>{const r=await current();if(!r)return fail('No active SCT recording.');const event=C.safeEvent({...message.event,kind:'operation',correlation:{...r.correlation,...message.event?.correlation}},'local-operator');if(!event||event.correlation?.syntheticJobId||!C.accepts(r.mode,event))return fail('Invalid or excluded operation marker.');return {ok:true,...await S.append(r.recordingId,crypto.randomUUID(),[{sequence:0,ts:Date.now(),event}],'operator',r.tabId)};});
  return fail('Unknown SCT action.');
 }
 // Chromium extension identity is browser-provided, not a string in a page event.
 // Only an explicitly authorized peer may append a report to the selected
 // recording. No start/stop, no browsing, no data read or remote commands.
 async function external(message,sender){
  let r=await current();const direct=root.SCTDirectRuntime;if(message?.protocol===C.PROTOCOL&&direct?.peerContext){const explicit=message.type==='SCT_GET_CONTEXT'&&message.managedRecordingContext===true;const operation=C.id(message.operationId);if(explicit){if(!operation)return fail('Managed operation UUID required.');r=await direct.peerContext(sender?.id,operation);}else if(message.type==='SCT_OPERATION_EVENT'&&message.recordingId!==r?.recordingId&&C.id(message.recordingId))r=await direct.peerContext(sender?.id,undefined,C.id(message.recordingId));}if(!r?.peerId||sender?.id!==r.peerId||sender.tab?.incognito||!['publication','editor','errors','full'].includes(r.mode))return {ok:false,status:'unavailable',error:'Unauthorized or inactive SCT peer.'};
  const origin='chrome-extension://'+r.peerId;
  // A service-worker sender can omit URL/origin. Require a browser-provided
  // exact extension ID and no tab in that case; reject web-origin senders.
  if((sender.url&& !sender.url.startsWith(origin+'/'))||(sender.origin&&sender.origin!==origin)||(!sender.url&&!sender.origin&&sender.tab))return fail('Extension-origin sender required.');
  if(message?.protocol!==C.PROTOCOL)return fail('Protocol mismatch.');
  if(message.type==='SCT_GET_CONTEXT')return {ok:true,protocol:C.PROTOCOL,inspectorVersion:chrome.runtime.getManifest().version,recordingId:r.recordingId,mode:r.mode,scope:r.scope,tabId:r.tabId,expiresAt:r.expiresAt,correlation:r.correlation,transfer:'disabled',...(r.peerOnly?{managedRecording:true,recordingContextId:r.managedContextId,streamId:r.managedStreamId,maxEvents:r.maxEvents,nextSequenceHint:(r.lastPeerSequence??-1)+1,synthetic:r.correlation?.syntheticJobId!==undefined}:{}),capabilities:{managedRecordingContext:true,schemaVersion:1,observerSource:false,httpStatus:true,errorClasses:C.ERROR_CLASSES,optionalEventId:true,optionalRevisionId:true,operationStages:C.STAGES,evidenceClasses:C.EVIDENCE,metricFields:C.METRICS,comparisonFields:C.FIELDS,comparisonResults:C.FIELD_RESULTS}};
  if(message.recordingId!==r.recordingId)return {ok:false,status:'unavailable',notActive:true,error:'Recording mismatch.'};
  if(message.type!=='SCT_OPERATION_EVENT'||!C.id(message.streamId)||C.I(message.sequence,100000000)===undefined||(!r.peerOnly||!r.correlation?.syntheticJobId)&&C.I(message.tabId,2147483647)===undefined)return reject('Invalid SCT event envelope.');
  if(message.schemaVersion!==undefined&&message.schemaVersion!==1)return reject('Unsupported SCT event schema.');
  if(message.eventId!==undefined&&!C.id(message.eventId))return reject('Invalid event UUID.');
  if(r.peerOnly&&(C.id(message.recordingContextId)!==r.managedContextId||message.schemaVersion!==1||C.id(message.streamId)!==r.managedStreamId||!C.id(message.eventId)||!Number.isFinite(message.observedAt)||message.observedAt<r.startedAt-60000||message.observedAt>r.expiresAt)||message.observedAt!==undefined&&(C.N(message.observedAt,Date.now()+60000)===undefined||message.observedAt<r.startedAt-60000))return reject('Invalid observed timestamp.');
  if(r.scope==='selected-tab'&&message.tabId!==r.tabId)return reject('Tab scope mismatch.');
  let t;if(!(r.peerOnly&&r.correlation?.syntheticJobId)){try{t=await chrome.tabs.get(message.tabId);if(t.incognito||new URL(t.url).origin!=='https://spicychat.ai'||r.peerOnly&&C.route(new URL(t.url).pathname).category==='other')return {ok:false,status:'unavailable',error:'Ineligible tab.'};}catch(_){return {ok:false,status:'unavailable',error:'Ineligible tab.'};}}else if(message.tabId!==undefined||sender.tab)return reject('Synthetic evidence must be a background marker without a tab.');
  const rawCorrelation=message.event?.correlation;
  if(!rawCorrelation||typeof rawCorrelation!=='object'||Array.isArray(rawCorrelation)||C.CORRELATION.some(k=>rawCorrelation[k]!==undefined&&!C.id(rawCorrelation[k])))return reject('Invalid correlation UUID.');
  const supplied=C.correlation(rawCorrelation);if(!r.peerOnly&&supplied.syntheticJobId)return reject('Synthetic correlation requires an authorized managed context.');if(r.peerOnly&&r.correlation?.syntheticJobId&&(['native-association','native-save','native-acknowledgement','native-readback','form-preparation'].includes(message.event?.operationStage)||['publish','unpublish'].includes(message.event?.action)||message.event?.nativeCreationId||message.event?.nativeEntryId||message.event?.nativeResponseId||message.event?.relatedNativeId||message.event?.outcome==='native-ui-observed'||['native-response-observed','native-readback-observed'].includes(message.event?.evidenceClass)))return reject('Synthetic context cannot claim native operation evidence.');if(r.peerOnly){const expected=r.correlation;if(expected.syntheticJobId?C.canonical(supplied)!==C.canonical(expected)||Object.keys(rawCorrelation).some(k=>!['syntheticJobId','operationId'].includes(k)):['projectId','releaseId','publicationJobId','operationId'].some(k=>!supplied[k]||supplied[k]!==expected[k])||supplied.syntheticJobId)return reject('Managed context correlation mismatch.');}
  for(const k of ['projectId','releaseId','publicationJobId','operationId','internalCreationId','nativeCreationId','revisionId'])if(r.correlation?.[k]&&supplied[k]&&r.correlation[k]!==supplied[k])return reject('Correlation mismatch.');
  const e=C.safeEvent({...message.event,kind:'operation',correlation:{...r.correlation,...supplied}},'authorized-extension');if(!e||!C.accepts(r.mode,e))return reject('Invalid operation marker.');
  return receipt(await S.append(r.recordingId,C.id(message.streamId),[{sequence:message.sequence,ts:message.observedAt,eventId:message.eventId,event:e}],'peer',message.tabId));
 }
 root.SCTWorker=Object.freeze({handle,external});
 if(chrome.runtime.onMessageExternal)chrome.runtime.onMessageExternal.addListener((message,sender,respond)=>{if(message?.protocol!==C.PROTOCOL)return false;external(message,sender).then(respond,()=>respond({ok:false,status:'unconfirmed',error:'SCT marker could not be persisted.'}));return true;});
})(globalThis);
;

// END GENERATED SCT BACKGROUND MODULES

const RECEIVER_VERSION = '0.1.39';
const RECEIVER_BUILD = 'sci-receiver-0.1.39-source-v2';
const DB_NAME = 'spicychat-inspector';
const DB_VERSION = 3;
const STORE = 'events';
const RETENTION_STORE = 'retentionAccounting';
const RETENTION_KEY = 'current';
function newRetentionAccounting(completeSinceClear, now=Date.now()) {
  return {schemaVersion:1, trackingStartedAt:now, completeSinceClear, prunedEvents:0, lastPrunedAt:null};
}
function validRetentionAccounting(v) {
  return v?.schemaVersion===1 && Number.isSafeInteger(v.trackingStartedAt) && v.trackingStartedAt>0 && v.trackingStartedAt<=253402300799999 && typeof v.completeSinceClear==='boolean' && Number.isSafeInteger(v.prunedEvents) && v.prunedEvents>=0 && (v.lastPrunedAt===null ? v.prunedEvents===0 : v.prunedEvents>0 && Number.isSafeInteger(v.lastPrunedAt) && v.lastPrunedAt>=v.trackingStartedAt&&v.lastPrunedAt<=253402300799999);
}
const SETTINGS_KEY = 'sci_settings';
const MIGRATION_KEY = 'sci_redaction_migrated_008';
const SETTINGS_MIGRATION_KEY = 'sci_settings_migrated_004';
const LOREBOOK_PRIVACY_MIGRATION_KEY = 'sci_lorebook_privacy_migrated_0029';
const STATE_SNAPSHOT_PRIVACY_MIGRATION_KEY = 'sci_state_snapshot_privacy_migrated_0033';
const DOM_TEXT_PRIVACY_MIGRATION_KEY = 'sci_dom_text_privacy_migrated_0034';
// Rerun the network migration once for older Rulebook API payloads. Existing
// migration keys cannot be reused after adding endpoint privacy coverage.
const NETWORK_PRIVACY_MIGRATION_KEY = 'sci_network_privacy_migrated_0037_rulebooks';
const REQUEST_IDENTIFIER_PRIVACY_MIGRATION_KEY = 'sci_request_identifier_privacy_migrated_0100';
const NATIVE_MEMORY_PRIVACY_MIGRATION_KEY = 'sci_native_memory_privacy_migrated_0101';
const URL_PRIVACY_MIGRATION_KEY = 'sci_url_query_privacy_migrated_0122';
const FAVORITES_SEARCH_PRIVACY_MIGRATION_KEY = 'sci_favorites_search_privacy_migrated_0140';

const DEFAULT_SETTINGS = {
  recording: true,
  sct: null, // Independent, opt-in Creator Tools recorder.
  captureNetworkBodies: true,
  captureDom: true,
  captureWebSocket: true,
  captureStorage: true,
  capturePerformance: true,
  captureErrors: true,
  // Detailed QoL internals are opt-in. Normal Inspector recording stays passive.
  captureQolInternals: false,
  qolTraceLevel: 'off',
  maxBodyChars: 200000,
  maxEvents: null
};

// Native settings/Favorites diagnostics v1. Identical in all four capture/export layers.
// Keep technical fields and known resource identities, not arbitrary private strings.
const SCI_NATIVE_SETTINGS = (() => {
  const ID=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
  const PSEUDO=/^\[(?:UUID|ID)-[1-9]\d{0,8}\]$/i;
  const keyName=k=>String(k).replace(/[-_]/g,'').toLowerCase();
  const ident=v=>typeof v==='string'&&(ID.test(v)||PSEUDO.test(v));
  const obj=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
  const safeKey=k=>/^[a-z_][a-z0-9_.-]{0,79}$/i.test(k)&&!['__proto__','prototype','constructor'].includes(k);
  const secret=k=>/(?:authorization|cookie|password|passwd|secret|credential|apikey|searchkey|session|csrf|xsrf|jwt|psid|signature|frontendsign|(?:auth|access|refresh|id|bearer)token)/i.test(keyName(k))||/^(?:token|auth|bearer|key|sign|otp|pin|privatekey|verificationcode)$/.test(keyName(k));
  const personal=k=>/^(?:idtoken|userid|guestuserid|guestid|creatoruserid|owneruserid|accountid|accountuuid|deviceid|visitorid|clientid|anonymousid|anonid|installationid|installid|fingerprintid|email|emailaddress|username|fullname|firstname|lastname|realname|displayname|name|nickname|phone|phonenumber|mobilephone|address|streetaddress|postalcode|zipcode|birthdate|birthday|dateofbirth|dob|age|gender|sex|ip|ipaddress|location|latitude|longitude|payment|billing|creditcard|cardnumber|account|profile|user|owner|creator|contact|userprofile|personalinfo|customer|customerid|subscriberid|memberid|taxid|nationalid|billingaddress|shippingaddress|address1|address2|avatarurl)$/.test(keyName(k));
  const textPrivate=k=>/(?:description|highlights|greeting|personality|scenario|prompt|message(?:text|content)|definition|dialogue|notes|customtext|searchtext|rawbody|fulltext)/i.test(keyName(k));
  const resourceFields=new Set(['likedbot','unlikedbot','likedbots','likedids','characterids','characterid','botid','collectionid','collectionids','ids','userpersonaid','defaultpersonaid','personaid','lorebookid','rulebookid','lastmessageid','messageid','previd','nextid','lastid']);
  const enumFields=new Set(['language','languages','selectedlanguages','locale','locales','selectedtags','tags','theme','colortheme','color','accentcolor','mode','model','inferencemodel','engine','provider','font','fontfamily','fontsize','sort','sortby','order','direction','layout','chatlayout','textalignment','visibility','role','status','errorcode','code','type','state','version','platform','appearance','density','position']);
  const safeEnum=v=>typeof v==='string'&&v.length<=128&&/^[\p{L}\p{N} _./:+#-]+$/u.test(v)&&!/\b(?:bearer|basic)\s|eyJ[A-Za-z0-9_-]+\.|sct_install_|(?:\d[ .-]?){8,}|https?:\/\/|[A-Za-z0-9+_=-]{40,}/i.test(v);
  const safeCount=v=>Number.isSafeInteger(v)&&v>=0&&v<=1e9;
  // Public search credentials are not account credentials. Pin the user-confirmed
  // public scoped key by SHA-256, not by its raw value; unknown/rotated keys fail closed.
  const SEARCH_ORIGIN='https://ts-lb.nd-api.com';
  const SEARCH_KEY_SHA='25bbf7352cb4677b9f8a85b38b60b078d9c9cf3295963532dfd86344a8a4e14f';
  let matchedPublicKey=null;
  function sha256Ascii(s){
    // Input here is bounded ASCII base64. Standard SHA-256, no asynchronous capture.
    const K=[0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2];
    const H=[0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19];
    const bytes=Array.from(s,c=>c.charCodeAt(0));bytes.push(128);while(bytes.length%64!==56)bytes.push(0);bytes.push(0,0,0,0,(s.length*8)>>>24,(s.length*8)>>>16&255,(s.length*8)>>>8&255,(s.length*8)&255);
    const R=(x,n)=>(x>>>n)|(x<<(32-n));
    for(let o=0;o<bytes.length;o+=64){const w=new Int32Array(64);for(let i=0;i<16;i++){const j=o+i*4;w[i]=(bytes[j]<<24)|(bytes[j+1]<<16)|(bytes[j+2]<<8)|bytes[j+3];}for(let i=16;i<64;i++){const x=w[i-15],y=w[i-2];w[i]=w[i-16]+(R(x,7)^R(x,18)^(x>>>3))+w[i-7]+(R(y,17)^R(y,19)^(y>>>10));}let [a,b,c,d,e,f,g,h]=H;for(let i=0;i<64;i++){const t1=(h+(R(e,6)^R(e,11)^R(e,25))+((e&f)^(~e&g))+K[i]+w[i])|0,t2=((R(a,2)^R(a,13)^R(a,22))+((a&b)^(a&c)^(b&c)))|0;h=g;g=f;f=e;e=(d+t1)|0;d=c;c=b;b=a;a=(t1+t2)|0;}[a,b,c,d,e,f,g,h].forEach((v,i)=>H[i]=(H[i]+v)|0);}
    return H.map(v=>(v>>>0).toString(16).padStart(8,'0')).join('');
  }
  function searchUrl(u){return u.origin===SEARCH_ORIGIN&&!u.username&&!u.password&&/^\/multi_search\/?$/.test(u.pathname);}
  function publicSearchKey(u,k,v){if(!searchUrl(u)||String(k).toLowerCase()!=='x-typesense-api-key'||typeof v!=='string'||!/^[A-Za-z0-9+/=]{184}$/.test(v))return false;if(v===matchedPublicKey)return true;if(sha256Ascii(v)!==SEARCH_KEY_SHA)return false;matchedPublicKey=v;return true;}
  // Only typed metrics, never session IDs or raw tokens. This also protects against
  // a malicious string or object placed under a normally harmless counter name.
  function technicalMetric(k,v){const n=keyName(k);if(n==='invalidtokenattribution')return obj(v)&&Object.keys(v).length<=16&&Object.entries(v).every(([k,x])=>['qol','spicychat-native','unknown-mixed','other-extension','third-party','inspector-self','test-driver','browser','unknown','native'].includes(k)&&safeCount(x));if(n==='invalidtoken401s')return safeCount(v);return /^(?:sessioncount|sessions|sessiondurationms|sessionwallms|currentsessionwallms|cumulativesessionwallms|sessionelapsedms|sessionstartat|sessionstartedat|sessionendedat|sessionerrors|sessionretries|sessionmessages|sessionpages|authinvalidtoken|authinvalidtokencount|tokenexpired|tokenexpiryms|tokenexpiresat)$/.test(n)&&(typeof v==='boolean'||(typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=1e15));}
  const SEARCH_FIELDS=new Set('query_by include_fields exclude_fields highlight_fields highlight_full_fields facet_by sort_by collection group_by group_limit text_match_type prefix infix typo_tokens_threshold drop_tokens_threshold num_typos filter_curated_hits facet_strategy exhaustive_search enable_highlight_v1 search_cutoff_ms max_facet_values page per_page limit offset use_cache search_time_ms search_cutoff found out_of count searchCount resultCount requestedCharacterIds filterPresent filterClauseNames text_match text_match_info vector_distance geo_distance_meters matched_tokens field field_name value count total_values min max avg sum'.split(' '));
  const SEARCH_STRUCT=new Set('searches results hits document facet_counts counts stats request_params text_match_info highlight highlights filterClauseNames features features_with_sfw_lorebooks tags items'.split(' '));
  const SEARCH_DOC=new Set('character_id id application_ids avatar_is_blurred avatar_is_nsfw avatar_url createdAt updatedAt definition_visible features features_with_sfw_lorebooks group_addable group_size_category has_lorebooks has_sfw_lorebooks has_private_lorebook has_rulebook is_nsfw lora_status name num_messages num_messages_24h rating_score rating_count tags title token_count type visibility language sub_characters_count definition_size_category voice_id'.split(' '));
  const SEARCH_FILTER_FIELDS=new Set('character_id application_ids tags features features_with_sfw_lorebooks group_size_category definition_size_category language visibility type is_nsfw avatar_is_nsfw avatar_is_blurred definition_visible has_lorebooks has_sfw_lorebooks has_private_lorebook has_rulebook group_addable lora_status num_messages num_messages_24h rating_score rating_count token_count createdAt sub_characters_count'.split(' '));
  function safeSearchString(v){return typeof v==='string'&&v.length<=2048&&/^[\p{L}\p{N} _.,:/+*#()\[\]<>=!`|&-]*$/u.test(v)&&!/(?:\b(?:Bearer|Basic)\s|eyJ[A-Za-z0-9_-]+\.|sct_install_|\bkp:|https?:\/\/|(?:\d[ .-]?){8,})/i.test(v);}
  function splitFilter(v){
    const parts=[];let start=0,quoted=false,brackets=0;
    for(let i=0;i<v.length;i++){const c=v[i];if(c==='`'){quoted=!quoted;continue;}if(quoted)continue;if(c==='[')brackets++;else if(c===']'){if(--brackets<0)return null;}else if(c==='('||c===')'||c==='|'&&v[i+1]==='|')return null;else if(c==='&'&&v[i+1]==='&'&&brackets===0){parts.push(v.slice(start,i).trim());start=i+2;i++;if(parts.length>=100)return null;}}
    if(quoted||brackets)return null;parts.push(v.slice(start).trim());return parts;
  }
  function safeFilter(v){
    if(typeof v!=='string')return meta(v,'invalid-filter');if(v.length>300000)return {sizeLimited:true,chars:v.length};
    // Do not split quoted or nested expressions into apparently complete clauses.
    // Keep the precise safe filter only when every field and value is reviewed.
    if(v.includes('[REDACTED]'))return '[REDACTED]';
    const clauses=splitFilter(v);if(!clauses)return '[REDACTED]';
    for(const clause of clauses){const m=/^\s*([a-zA-Z_][\w]*)\s*:\s*(.*?)\s*$/.exec(clause);if(!m||!SEARCH_FILTER_FIELDS.has(m[1]))return '[REDACTED]';const val=m[2];if(!/^[\p{L}\p{N} _.,/!<>=`\[\]-]*$/u.test(val)||/@|\b(?:bearer|password|token|secret|credential)\b|eyJ[A-Za-z0-9_-]+\.|sct_install_/i.test(val))return '[REDACTED]';if(['character_id','application_ids'].includes(m[1])){const ids=val.replace(/^[!= ]*/,'').replace(/^\[|\]$/g,'').split(',').map(x=>x.trim().replace(/^`|`$/g,''));if(!ids.every(ident))return '[REDACTED]';}else if(!/^(?:num_messages(?:_24h)?|rating_score|rating_count|token_count|createdAt|sub_characters_count)$/.test(m[1])&&/(?:\d[ .-]?){8,}/.test(val))return '[REDACTED]';}
    return v;
  }
  function searchProject(value){
    if(value==null)return value;if(typeof value==='string'){try{value=JSON.parse(value);}catch(_){return meta(value,'unparsed-search-body');}}
    if(!obj(value))return meta(value,'unexpected-search-body');let remaining=40000;
    function visit(v,k='',depth=0){
      if(depth>12||remaining--<=0)return {sizeLimited:true};
      if(secret(k)||personal(k)&&!['name','avatar_url'].includes(k))return v==='[REDACTED]'?v:obj(v)&&v.redacted===true?legacyMeta(v):meta(v,'private-field');
      if(v==null||typeof v==='boolean'||typeof v==='number'&&Number.isFinite(v))return v;
      if(typeof v==='string'){
        if(/^\[REDACTED(?:_[A-Z]+)?\]$/.test(v))return v;
        if(k==='q')return v==='*'||v===''?v:meta(v,'search-text');
        if(k==='filter_by')return safeFilter(v);
        if(['character_id','application_ids','id','voice_id'].includes(k)&&ident(v))return v;
        if(k==='avatar_url'){try{const u=new URL(v);if(u.origin==='https://cdn.nd-api.com'&&!u.username&&!u.password&&!u.hash&&/^\/avatars\/[0-9a-f-]{36}\.(?:png|jpg|jpeg|webp)$/i.test(u.pathname)&&[...u.searchParams].every(([a,b])=>a==='class'&&/^image\d{1,4}x\d{1,4}$/.test(b)))return v;}catch(_){}return meta(v,'unclassified-url');}
        if((SEARCH_FIELDS.has(k)||SEARCH_DOC.has(k)||k==='filterClauseNames')&&safeSearchString(v))return v;
        return meta(v,'unclassified-search-text');
      }
      if(Array.isArray(v)){const cap=k==='hits'?500:k==='searches'||k==='results'?100:5000;const items=[];for(let i=0;i<v.length&&i<cap&&remaining>0;i++)items.push(visit(v[i],k,depth+1));return items.length===v.length?items:{sizeLimited:true,count:v.length,items};}
      if(!obj(v))return meta(v,'unsupported-search-value');
      if(v.redacted===true)return legacyMeta(v);
      if(v.__duplicate_body__===true)return {__duplicate_body__:true,...(typeof v.fingerprint==='string'&&/^fnv1a(?:32:|-)[0-9a-f]{8}(?:-\d{1,12})?$/.test(v.fingerprint)?{fingerprint:v.fingerprint}:{})};
      if(v.sizeLimited===true){const out={sizeLimited:true};if(safeCount(v.count))out.count=v.count;if(safeCount(v.chars))out.chars=v.chars;if(Array.isArray(v.items))out.items=visit(v.items,k,depth+1);return out;}
      const out={};let fields=0;
      for(const [key,x] of Object.entries(v)){if(fields++>=512||remaining<=0){out.__sizeLimited__=true;break;}if(!safeKey(key)){out.__privateKeysOmitted__=true;continue;}
        if(key==='_inspectorPrivacy'){if(x?.policy==='typesense-metadata-only'&&x.redacted===true)out[key]={redacted:true,policy:x.policy,...(x.parseFailed===true?{parseFailed:true}:{})};continue;}
        if(key==='filter_by'){
          out[key]=typeof x==='string'?safeFilter(x):visit(x,key,depth+1);
          const match=typeof x==='string'?/character_id:\s*[!=]?\[([^\]]*)\]/i.exec(x):null;
          if(match)out.requestedCharacterIds=(match[1].match(/\b[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}\b/gi)||[]).length;
          if(typeof x==='string'&&x.length<=300000&&out[key]==='[REDACTED]'&&!x.includes('[REDACTED]')){
            const clauses=splitFilter(x);const evidence=[];
            if(clauses)for(const clause of clauses){const field=/^\s*([A-Za-z][\w]{0,79})\s*:/.exec(clause)?.[1];if(!field)continue;const safe=safeFilter(clause);evidence.push({field,value:typeof safe==='string'?safe:'[REDACTED]'});}
            if(evidence.length)out.filterClauseEvidence=evidence;
          }
          continue;
        }
        // Preserve public hit metadata, but do not leak arbitrary highlights or
        // private creator/account values via nested unreviewed documents.
        if(key==='highlight'||key==='highlights'){out[key]=obj(x)&&x.redacted===true?legacyMeta(x):meta(x,'search-highlight');continue;}
        if(key==='filterClauseEvidence'&&Array.isArray(x)){out[key]=x.slice(0,100).filter(c=>obj(c)&&/^[A-Za-z][\w]{0,79}$/.test(c.field||'')).map(c=>({field:c.field,value:typeof c.value==='string'&&c.value.startsWith(c.field+':')?safeFilter(c.value):'[REDACTED]'}));continue;}
        if(key==='request_params'||SEARCH_STRUCT.has(key)||SEARCH_FIELDS.has(key)||SEARCH_DOC.has(key)||key==='q'||key==='__sizeLimited__'||key==='__privateKeysOmitted__'||secret(key)||personal(key))out[key]=visit(x,key,depth+1);
        else if(x==null||typeof x==='boolean'||typeof x==='number')out[key]=visit(x,key,depth+1);
        else out[key]=obj(x)&&x.redacted===true?legacyMeta(x):meta(x,'unclassified-search-field');
      }
      return out;
    }
    return visit(value);
  }
  function route(url){
    try{const u=new URL(String(url||''));if(searchUrl(u))return 'typesense';if(u.origin!=='https://prod.nd-api.com'||u.username||u.password)return null;
      const path=decodeURIComponent(u.pathname).replace(/\/$/,'');
      if(/^\/(?:v2\/)?users\/settings$/.test(path))return 'settings';
      if(path==='/users/favorites/characters/check')return 'favorites-check';
      if(path==='/users/favorites/characters')return 'favorites-list';
      if(/^\/users\/favorite-collections(?:\/(?:[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}|\[(?:UUID|ID)-[1-9]\d{0,8}\]))?(?:\/characters)?$/i.test(path))return 'collections';
    }catch(_){}return null;
  }
  function meta(v,kind){const out={redacted:true,kind};if(typeof v==='string')out.chars=v.length;else if(Array.isArray(v))out.count=v.length;return out;}
  function legacyMeta(v){const out={redacted:true};if(typeof v.kind==='string'&&/^[a-z][a-z0-9-]{0,60}$/.test(v.kind))out.kind=v.kind;for(const k of ['chars','count','keyCount'])if(safeCount(v[k]))out[k]=v[k];if(typeof v.fingerprint==='string'&&/^fnv1a(?:32:|-)[0-9a-f]{8}(?:-\d{1,12})?$/.test(v.fingerprint))out.fingerprint=v.fingerprint;return out;}
  function project(value,kind){
    if(kind==='typesense')return searchProject(value);
    if(value==null)return value;
    if(typeof value==='string'){try{value=JSON.parse(value);}catch(_){return meta(value,'unparsed-settings-body');}}
    if(!obj(value)&&!Array.isArray(value))return meta(value,'unexpected-settings-body');
    // A bounded body budget, not a privacy redaction. A shortened list is never
    // presented as an exact list. Existing historical redaction stays explicit.
    let remaining=16000;
    function visit(v,k='',depth=0,context='root'){
      const n=keyName(k);
      if(depth>8||remaining--<=0)return {sizeLimited:true};
      if(/^(?:sessioncount|sessions|sessiondurationms|sessionwallms|cumulativesessionwallms)$/.test(n)&&typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=1e12)return v;
      if(secret(k)||personal(k)||textPrivate(k)){
        if(v==='[REDACTED]')return v;
        if(obj(v)&&v.redacted===true){const out=legacyMeta(v);delete out.fingerprint;return out;}
        return meta(v,'private-field');
      }
      if(v==null||typeof v==='boolean'||(typeof v==='number'&&Number.isFinite(v)))return v;
      if(typeof v==='string'){
        if(/^\[REDACTED(?:_[A-Z]+)?\]$/.test(v))return v;
        if(((resourceFields.has(n)&&(n!=='ids'||kind==='favorites-check'||context==='resource'))||(['id','data','items','characters','collections',''].includes(n)&&context==='resource')||(['lastkey','cursor','before','after'].includes(n)))&&ident(v))return v;
        if(enumFields.has(n)&&safeEnum(v))return v;
        return meta(v,'unclassified-text');
      }
      if(Array.isArray(v)){
        const cap=resourceFields.has(n)?5000:2000;const items=[];
        for(let i=0;i<v.length&&i<cap&&remaining>0;i++)items.push(visit(v[i],k,depth+1,kind==='collections'||kind==='favorites-list'?'resource':context));
        return items.length===v.length?items:{sizeLimited:true,count:v.length,items};
      }
      if(!obj(v))return {redacted:true,kind:'unsupported-value'};
      if(v.__duplicate_body__===true){const out={__duplicate_body__:true};if(typeof v.fingerprint==='string'&&/^fnv1a(?:32:|-)[0-9a-f]{8}(?:-\d{1,12})?$/.test(v.fingerprint))out.fingerprint=v.fingerprint;return out;}
      if(v.redacted===true)return legacyMeta(v);
      if(v.__truncated__===true)return {sizeLimited:true,legacyTruncation:true};
      if(v.sizeLimited===true){const out={sizeLimited:true};if(safeCount(v.count))out.count=v.count;if(Array.isArray(v.items)){const items=[];for(const x of v.items){if(remaining<=0||items.length>=5000)break;items.push(visit(x,k,depth+1,context));}out.items=items;}if(v.legacyTruncation===true)out.legacyTruncation=true;return out;}
      const out={};let fields=0;
      for(const [field,item] of Object.entries(v)){
        if(fields++>=256||remaining<=0){out.__sizeLimited__=true;break;}
        if(!safeKey(field)){out.__privateKeysOmitted__=true;continue;}
        if(field==='_inspectorPrivacy'){
          // Keep only recognized legacy metadata. Never imply old values were recovered.
          if(item?.redacted===true&&item.policy==='user-settings-metadata-only')out[field]={redacted:true,policy:item.policy,...(safeCount(item.keyCount)?{keyCount:item.keyCount}:{})};
          continue;
        }
        if(field==='__sizeLimited__'){if(item===true)out[field]=true;continue;}
        const childContext=kind==='collections'||kind==='favorites-list'?((field==='data'||field==='items'||field==='collections'||field==='characters')?'resource':context):context;
        out[field]=visit(item,field,depth+1,childContext);
      }
      return out;
    }
    // Error responses can contain arbitrary free text; same restrictive string rules.
    return visit(value,'',0,(kind==='collections'||kind==='favorites-list')?'resource':'root');
  }
  function sanitizeEvent(event,sanitize){
    if(event?.type!=='network')return sanitize(event);
    const kind=route(event.finalUrl||event.responseUrl||event.requestedUrl||event.url);
    if(!kind)return sanitize(event);
    const {body,requestBody,signals,...rest}=event;
    const safe=sanitize(rest);
    if(Object.hasOwn(event,'body'))safe.body=project(body,kind);
    if(Object.hasOwn(event,'requestBody'))safe.requestBody=project(requestBody,kind);
    // Legacy signal lists can duplicate unfiltered values. The retained bodies
    // themselves are the source of technical evidence for these endpoints.
    return safe;
  }
  function count(v){return Array.isArray(v)?v.length:safeCount(v?.count)?v.count:null;}
  function pagination(url,key,value){
    if(searchUrl(url))return publicSearchKey(url,key,value)||(key==='use_cache'&&/^(?:true|false|0|1)$/.test(value));
    if(url.origin!=='https://prod.nd-api.com'||url.username||url.password)return false;
    if(!/^\/(?:v2\/)?(?:users\/(?:favorites\/characters|favorite-collections)(?:\/|$)|characters(?:\/|$)|conversations(?:\/|$)|lorebooks(?:\/|$)|rulebooks(?:\/|$))/.test(url.pathname))return false;
    if(/^(?:page|limit|offset|per_page|page_size|pageSize|skip|count|size)$/.test(key))return /^\d{1,8}$/.test(value);
    if(/^(?:before|after|last_id|next_id|lastId|nextId|cursor)$/.test(key))return ident(value);
    return false;
  }
  function technicalArray(k,v){const n=keyName(k);if(!['tags','selectedtags','translatedlanguages','languages','selectedlanguages','features','featureswithsfwlorebooks','reportstype'].includes(n))return null;const capped=obj(v)&&v.sizeLimited===true&&safeCount(v.count)&&Array.isArray(v.items)&&v.count>=v.items.length;const source=capped?v.items:v;if(!Array.isArray(source))return null;const items=source.slice(0,5000).map(x=>safeEnum(x)?x:typeof x==='number'&&Number.isFinite(x)?x:'[REDACTED]');return capped||items.length!==source.length?{sizeLimited:true,count:capped?v.count:source.length,items}:items;}
  // Token quantities and context limits are metrics, not authentication tokens.
  function tokenMetrics(v){const out={};if(!obj(v))return out;for(const k of ['token_count','tokenCount','num_tokens','prompt_tokens','completion_tokens','total_tokens','input_tokens','output_tokens','cached_tokens','context_length','context_limit','context_tokens','max_context_tokens','max_input_tokens','max_output_tokens','max_new_tokens'])if(safeCount(v[k]))out[k]=v[k];return out;}
  function generationMetrics(v){const out=tokenMetrics(v);if(obj(v?.usage)){const usage=tokenMetrics(v.usage);if(Object.keys(usage).length)out.usage=usage;}return out;}
  return Object.freeze({route,project,sanitizeEvent,count,pagination,technicalMetric,publicSearchKey,technicalArray,tokenMetrics,generationMetrics});
})();

const PRIVATE_IDENTIFIER_KEY_RE = /^(?:x)?(?:guestuserid|guestid|userid|visitorid|deviceid|clientid|anonymousid|anonid|installationid|installid|fingerprintid)$/;
function isPrivateIdentifierKey(k) { return PRIVATE_IDENTIFIER_KEY_RE.test(String(k || '').replace(/[-_]/g, '').toLowerCase()); }
const PRIVATE_IDENTIFIER_VALUE_RE = /((?:[\"']?(?:x[-_])?(?:guest[-_]?user[-_]?id|guest[-_]?id|user[-_]?id|visitor[-_]?id|device[-_]?id|client[-_]?id|anon(?:ymous)?[-_]?id|install(?:ation)?[-_]?id|fingerprint[-_]?id)[\"']?)\s*[:=]\s*[\"']?)([A-Za-z0-9._~+/=-]+)/gi;
const SECRET_KEY_RE = /(authorization|cookie|set-cookie|password|passwd|secret|auth[_-]?token|access[_-]?token|refresh[_-]?token|id[_-]?token|session|jwt|csrf|xsrf|api[_-]?key|client[_-]?secret|p?_?psid|credential)/i;
function isSecretKey(k) {
  if (/^(?:typesenseSearchKey|x-typesense-api-key|authInvalidToken)$/i.test(String(k || ''))) return true;
  if (/^(?:token|authtoken|bearertoken|auth|bearer|frontendsign|signature|signingkey|privatekey|otp|verificationcode|accountid|accountuuid|email|emailaddress|phonenumber|passwordconfirmation)$/i.test(String(k||'').replace(/[-_]/g,''))) return true;
  return SECRET_KEY_RE.test(k) || isPrivateIdentifierKey(k);
}
const JWT_RE = /\beyJ[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}\b/g;
const BEARER_RE = /\bBearer\s+[A-Za-z0-9._~+/=-]{10,}/gi;
const PSID_VALUE_RE = /\b(psid)([:=])([A-Za-z0-9_-]{8,})/gi;
const URLENC_SECRET_RE = /(^|[?&])(refresh_token|access_token|id_token|token|password|client_secret|session|jwt|api_key|apikey|frontend_sign|p?_?psid)=([^&#]*)/gi;
let eventsSinceCleanup = 0;
let lastCleanupAt = 0;
let cleanupInFlight = null;
let settingsCache = null;
let settingsCachePromise = null;
let dbPromise = null;


// Low-volume browser-level observer for SpicyChat recommendation feedback.
// This complements page fetch/XHR hooks and can see rating requests made from
// extension/background contexts. It is deliberately scoped to one Recombee
// endpoint and stores only the bot ID + rating action, never signing material.
const QOL_EXTENSION_ID = 'gkhmjipejmpdmdfiogonloidbijeehmk';
const ratingWebRequests = new Map();
const tabPageRoles = new Map();

// The Test Driver can be observed through both the direct page bridge and an
// auxiliary probe path. Keep the richer direct page marker and suppress only
// the probe mirror. Never dedupe two direct markers: retries with the same
// counter number are real events and must remain visible.
const recentDriverPrimaryMarkers = new Map();
function driverMarkerDedupeKey(event) {
  return [
    event?.subtype || '', event?.action || '', event?.phase || '', event?.role || '',
    event?.driverPageType || '', event?.driverNumber ?? '', event?.driverAttempt ?? '',
    event?.driverTarget ?? '', event?.driverPath ?? ''
  ].join('|');
}
function rememberPrimaryDriverMarker(event) {
  const key = driverMarkerDedupeKey(event);
  const list = recentDriverPrimaryMarkers.get(key) || [];
  list.push({ ts: Number(event?.ts) || Date.now(), seenAt: Date.now() });
  const cutoff = Date.now() - 30000;
  const next = list.filter(x => x.seenAt >= cutoff).slice(-8);
  recentDriverPrimaryMarkers.set(key, next);
  if (recentDriverPrimaryMarkers.size > 500) {
    for (const [k, values] of recentDriverPrimaryMarkers) {
      if (!values.some(x => x.seenAt >= cutoff)) recentDriverPrimaryMarkers.delete(k);
      if (recentDriverPrimaryMarkers.size <= 400) break;
    }
  }
}
function isMirroredDriverDuplicate(event) {
  if (event?.type !== 'driver' || !Number.isFinite(Number(event?.driverTs))) return false;
  const list = recentDriverPrimaryMarkers.get(driverMarkerDedupeKey(event)) || [];
  const targetTs = Number(event.driverTs) || Number(event.ts) || Date.now();
  return list.some(x => Math.abs((Number(x.ts) || 0) - targetTs) <= 15000);
}
function inspectorWorkerRoleFromUrl(raw) {
  if (!raw) return null;
  try {
    const u = new URL(String(raw), 'https://spicychat.ai');
    if (!/(?:^|\.)spicychat\.ai$/i.test(u.hostname)) return null;
    // Preserve role identity even in older exports with [REDACTED] query values.
    // Presence is only accepted for known helper markers on SpicyChat pages.
    const flags = [
      ['dsQolBotStatusWorker', 'qol-bot-status-worker'],
      ['dsQolRecommendationWorker', 'qol-recommendation-worker'],
      ['dsQuickDislike', 'qol-recommendation-worker'],
      ['dsQuickLessLike', 'qol-recommendation-worker'],
      ['dsQolQuickDislikeWorker', 'qol-recommendation-worker'],
      ['dsQolQuickLessLikeWorker', 'qol-recommendation-worker'],
      ['dsQolBotBackupWorker', 'qol-bot-backup-worker'],
      ['dsQolLorebookBackupWorker', 'qol-lorebook-backup-worker'],
      ['dsQolLorebookExport', 'qol-lorebook-backup-worker'],
      ['dsQolListingRefillWorker', 'qol-listing-refill-worker'],
      ['dsListingRefill', 'qol-listing-refill-worker'],
      ['dsListFill', 'qol-listing-refill-worker'],
      ['dsQolPersonaRefresh', 'qol-persona-refresh-worker'],
    ];
    for (const [param, role] of flags) {
      const value = u.searchParams.get(param);
      if (value === '1' || value === '[REDACTED]') return role;
    }
  } catch (_) {}
  return null;
}

function recommendationWorkerRoleFromUrl(url) { return inspectorWorkerRoleFromUrl(url); }

function rememberTabPageRole(tabId, pageId, role) {
  if (!Number.isInteger(tabId) || tabId < 0 || !pageId) return;
  if (role) tabPageRoles.set(tabId, { pageId, role, detectedAt: Date.now() });
}
function ratingAttribution(initiator, tabId) {
  const raw = String(initiator || '');
  const role = Number.isInteger(tabId) ? tabPageRoles.get(tabId) : null;
  if (role?.role === 'qol-recommendation-worker') {
    return { source: 'qol', confidence: 'confirmed', executor: 'qol-recommendation-worker', reason: 'tab was positively identified as the QoL shared Recommendation Feedback worker (Less Like or Dislike; exact mode unknown)' };
  }
  if (raw === `chrome-extension://${QOL_EXTENSION_ID}` || raw.startsWith(`chrome-extension://${QOL_EXTENSION_ID}/`)) {
    return { source: 'qol', confidence: 'confirmed', reason: 'browser initiator is SpicyChat QoL extension' };
  }
  if (/^https:\/\/([^.]+\.)?spicychat\.ai(?::\d+)?(?:\/|$)/i.test(raw)) {
    // webRequest exposes the execution origin here, not necessarily the code owner.
    // QoL page-world/injected fetches therefore look identical to native SpicyChat
    // requests at this layer. Keep this deliberately ambiguous and let the page
    // fetch/XHR stack correlation decide native vs QoL when that evidence exists.
    return { source: 'unknown-mixed', confidence: 'context-only', executor: 'spicychat-page', reason: 'Browser initiator identifies SpicyChat page context only; native code and injected QoL code can share this origin.' };
  }
  if (raw.startsWith('chrome-extension://')) return { source: 'other-extension', confidence: 'confirmed', reason: 'browser initiator is another extension' };
  return { source: 'unknown-mixed', confidence: 'weak', reason: raw ? 'unrecognized browser initiator' : 'browser initiator unavailable' };
}
function decodeRatingRequestBody(details) {
  try {
    if (details.requestBody?.raw?.length) {
      const bytes = details.requestBody.raw.flatMap(part => part?.bytes ? Array.from(new Uint8Array(part.bytes)) : []);
      if (bytes.length) {
        const parsed = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes)));
        return { itemId: parsed?.itemId ?? null, rating: parsed?.rating ?? null, cascadeCreate: parsed?.cascadeCreate ?? null };
      }
    }
    const fd = details.requestBody?.formData;
    if (fd) return { itemId: fd.itemId?.[0] ?? null, rating: Number(fd.rating?.[0]), cascadeCreate: fd.cascadeCreate?.[0] ?? null };
  } catch (_) {}
  return null;
}
function safeRatingUrl(url) {
  return redactString(String(url || '')).replace(/([?&]frontend_sign=)[^&#]*/i, '$1[REDACTED]');
}
if (chrome.webRequest?.onBeforeRequest) {
  const ratingFilter = { urls: ['https://*.recombee.com/spicychat-prod/ratings/*'] };
  chrome.webRequest.onBeforeRequest.addListener(details => {
    const startedAt = Date.now();
    const requestId = `wr-${details.requestId}`;
    const body = decodeRatingRequestBody(details);
    // Keep request metadata in memory and persist only the completed transaction.
    ratingWebRequests.set(details.requestId, {
      startedAt, requestId, body, initiator: details.initiator || details.originUrl || null,
      method: details.method || 'POST', requestedUrl: safeRatingUrl(details.url),
      tabId: Number.isInteger(details.tabId) && details.tabId >= 0 ? details.tabId : null,
      frameId: Number.isInteger(details.frameId) ? details.frameId : null
    });
  }, ratingFilter, ['requestBody']);
  chrome.webRequest.onCompleted.addListener(details => {
    const prior = ratingWebRequests.get(details.requestId);
    const ts = Date.now();
    ratingWebRequests.delete(details.requestId);
    addEvent({
      type: 'network', subtype: 'browser-rating-response', requestId: prior?.requestId || `wr-${details.requestId}`,
      method: details.method || prior?.method || 'POST', requestedUrl: prior?.requestedUrl || safeRatingUrl(details.url), finalUrl: safeRatingUrl(details.url), url: safeRatingUrl(details.url),
      status: details.statusCode, durationMs: prior ? Math.max(0, ts - prior.startedAt) : null,
      requestBody: prior?.body || null, requestStartedAt: prior?.startedAt || null, requestCombined: true,
      browserObserver: true, browserRequestId: details.requestId,
      initiator: details.initiator || prior?.initiator || null,
      attribution: ratingAttribution(details.initiator || prior?.initiator, details.tabId),
      pageRole: Number.isInteger(details.tabId) ? (tabPageRoles.get(details.tabId)?.role || null) : null,
      tabId: Number.isInteger(details.tabId) && details.tabId >= 0 ? details.tabId : null,
      frameId: Number.isInteger(details.frameId) ? details.frameId : null,
      ts, pageId: 'browser-webrequest'
    }).catch(() => {});
  }, ratingFilter);
  chrome.webRequest.onErrorOccurred.addListener(details => {
    const prior = ratingWebRequests.get(details.requestId);
    const ts = Date.now();
    ratingWebRequests.delete(details.requestId);
    addEvent({
      type: 'network', subtype: 'browser-rating-response', requestId: prior?.requestId || `wr-${details.requestId}`,
      method: details.method || prior?.method || 'POST', requestedUrl: prior?.requestedUrl || safeRatingUrl(details.url), finalUrl: safeRatingUrl(details.url), url: safeRatingUrl(details.url),
      status: 0, durationMs: prior ? Math.max(0, ts - prior.startedAt) : null,
      error: details.error || 'webRequest error',
      requestBody: prior?.body || null, requestStartedAt: prior?.startedAt || null, requestCombined: true,
      browserObserver: true, browserRequestId: details.requestId,
      initiator: details.initiator || prior?.initiator || null,
      attribution: ratingAttribution(details.initiator || prior?.initiator, details.tabId),
      pageRole: Number.isInteger(details.tabId) ? (tabPageRoles.get(details.tabId)?.role || null) : null,
      tabId: Number.isInteger(details.tabId) && details.tabId >= 0 ? details.tabId : null,
      frameId: Number.isInteger(details.frameId) ? details.frameId : null,
      ts, pageId: 'browser-webrequest'
    }).catch(() => {});
  }, ratingFilter);
}


// Native Dislike is NOT proved by a successful Recombee POST. A separate
// SpicyChat `characterRating` event must be confirmed. Keep this low volume:
// observe only /event, persist only allowlisted rating fields + HTTP outcome.
const nativeCharacterEventRequests = new Map();
function nativeEventIsEndpoint(url) {
  try { const u = new URL(url); return u.hostname === 'prod.nd-api.com' && u.pathname === '/event'; }
  catch (_) { return false; }
}
function decodedNativeCharacterEvent(details) {
  try {
    let body = null;
    const raw = details.requestBody?.raw;
    if (Array.isArray(raw) && raw.length) {
      const pieces = raw.filter(x => x?.bytes).map(x => new Uint8Array(x.bytes));
      const total = pieces.reduce((n,x) => n + x.length, 0);
      if (total && total <= 8192) {
        const all = new Uint8Array(total); let offset = 0;
        for (const piece of pieces) { all.set(piece, offset); offset += piece.length; }
        body = JSON.parse(new TextDecoder().decode(all));
      }
    }
    if (!body && details.requestBody?.formData) {
      const f = details.requestBody.formData;
      body = { event_name:f.event_name?.[0], character_id:f.character_id?.[0], rating:f.rating?.[0] };
    }
    if (body?.event_name !== 'characterRating') return null;
    const botId = String(body.character_id || '').toLowerCase();
    // Non-ID payloads are not exported, even if an endpoint was matched.
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(botId)) return { eventName:'characterRating', botId:null, rating:null };
    const rating = Number(body.rating);
    return { eventName:'characterRating', botId, rating:Number.isFinite(rating) ? rating : null };
  } catch (_) { return null; }
}
function recordNativeCharacterEventOutcome(details, error = null) {
  const prior = nativeCharacterEventRequests.get(details.requestId);
  nativeCharacterEventRequests.delete(details.requestId);
  if (!prior?.event) return;
  const now = Date.now();
  addEvent({
    type:'network', subtype:'browser-character-rating-response',
    requestId:`native-event-${details.requestId}`, browserRequestId:details.requestId,
    browserObserver:true, requestCombined:true, method:'POST',
    requestedUrl:'https://prod.nd-api.com/event', finalUrl:'https://prod.nd-api.com/event',
    eventName:'characterRating', botId:prior.event.botId, rating:prior.event.rating,
    status:error ? 0 : Number(details.statusCode || 0),
    durationMs:Math.max(0, now-prior.startedAt),
    error:error ? String(error).slice(0,120) : null,
    attribution:ratingAttribution(details.initiator || prior.initiator, details.tabId),
    pageRole:Number.isInteger(details.tabId) ? (tabPageRoles.get(details.tabId)?.role || null) : null,
    tabId:Number.isInteger(details.tabId) && details.tabId >= 0 ? details.tabId : null,
    ts:now, pageId:'browser-webrequest'
  }).catch(() => {});
}
if (chrome.webRequest?.onBeforeRequest) {
  const nativeEventFilter = { urls:['https://prod.nd-api.com/event*'] };
  chrome.webRequest.onBeforeRequest.addListener(details => {
    if (details.method !== 'POST' || !nativeEventIsEndpoint(details.url)) return;
    const event = decodedNativeCharacterEvent(details);
    if (!event) return;  // Other native events are outside the diagnostic scope.
    nativeCharacterEventRequests.set(details.requestId,{event,startedAt:Date.now(),initiator:details.initiator || null});
  }, nativeEventFilter, ['requestBody']);
  chrome.webRequest.onCompleted.addListener(details => {
    if (nativeEventIsEndpoint(details.url)) recordNativeCharacterEventOutcome(details);
  }, nativeEventFilter);
  chrome.webRequest.onErrorOccurred.addListener(details => {
    if (nativeEventIsEndpoint(details.url)) recordNativeCharacterEventOutcome(details, details.error || 'request-failed');
  }, nativeEventFilter);
}

const SIGNAL_KEY_RE = /^(is_nsfw|isNsfwEnabled|moderation_status|moderationStatus|aicq_manual_review_required|inference_model|inferenceModel|engine|provider|max_new_tokens|temperature|top_p|top_k|context|context_length|tokens|model)$/i;


// Query values and URL fragments can contain analytics IDs and page titles.
// Keep only bounded parameter names and explicit non-sensitive worker flags.
const INSPECTOR_SAFE_WORKER_QUERY = new Set([
  'dsQolRecommendationWorker','dsQolBotStatusWorker','dsQuickDislike',
  'dsQolLorebookClone','dsQolWorkerLight','dsListingRefill',
  'dsQolBotBackupWorker','dsQolLorebookBackupWorker','dsQolLorebookExport','dsQolListingRefillWorker','dsListFill','dsQuickLessLike','dsQolQuickDislikeWorker','dsQolQuickLessLikeWorker','dsQolPersonaRefresh'
]);
function inspectorSafeUrl(value) {
  const source = String(value || '');
  if (!source || (!source.includes('?') && !source.includes('#') && !/^https?:\/\/[^/]*@/i.test(source) && !/^https?:\/\/[^/]+\/[^?#]*(?:[0-9a-f]{20,}|[0-9]{8,}|@)/i.test(source))) return source;
  try {
    const absolute = /^https?:\/\//i.test(source);
    const url = new URL(source, 'https://spicychat.ai');
    const query = [];
    const seen = new Set();
    for (const [name, originalValue] of url.searchParams) {
      if (query.length >= 24) break;
      const key = /^[a-z][a-z0-9_.-]{0,48}$/i.test(name) ? name : 'parameter';
      if (seen.has(key)) continue;
      seen.add(key);
      const safeValue = (INSPECTOR_SAFE_WORKER_QUERY.has(key) && /^[01]$/.test(originalValue)) || (absolute && SCI_NATIVE_SETTINGS.pagination(url,key,originalValue))
        ? originalValue : '[REDACTED]';
      query.push(`${key}=${safeValue==='[REDACTED]'?safeValue:encodeURIComponent(safeValue)}`);
    }
    let path = url.pathname;
    if (absolute && !/(?:^|\.)(?:spicychat\.ai|nd-api\.com)$/i.test(url.hostname)) {
      path = path.split('/').map(segment => /^(?:[0-9a-f]{20,}|[0-9]{8,}|[^/]+@[^/]+)$/i.test(segment) ? ':id' : segment).join('/');
    }
    const prefix = absolute ? url.origin + path : source.startsWith('?') ? '' : path;
    return prefix + (query.length ? '?' + query.join('&') : url.search ? '?[REDACTED]' : '')
      + (url.hash ? '#[REDACTED_FRAGMENT]' : '');
  } catch (_) { return source.split(/[?#]/, 1)[0] + (source.includes('?') ? '?[REDACTED]' : '') + (source.includes('#') ? '#[REDACTED_FRAGMENT]' : ''); }
}
function inspectorRedactUrlsInText(value) {
  if (typeof value !== 'string') return value;
  // Trailing punctuation is not part of a URL in a diagnostic error message.
  const safe = value.replace(/https?:\/\/[^\s<>'"\\]+/gi, raw => {
    const match = /([),.;}]+)$/.exec(raw);
    const suffix = match ? match[1] : '';
    return inspectorSafeUrl(suffix ? raw.slice(0, -suffix.length) : raw) + suffix;
  });
  return /^[/?#]/.test(safe) && (safe.includes('?') || safe.includes('#'))
    ? inspectorSafeUrl(safe) : safe;
}

function redactString(s) {
  if (typeof s !== 'string') return s;
  return inspectorRedactUrlsInText(s.replace(/sct_install_[A-Za-z0-9_-]{43}/g,'[REDACTED_SCT_INSTALLATION]').replace(JWT_RE, '[REDACTED_JWT]').replace(BEARER_RE, 'Bearer [REDACTED]').replace(URLENC_SECRET_RE, (m, p, k) => `${p}${k}=[REDACTED]`).replace(PSID_VALUE_RE, (m, key, sep) => `${key}${sep}[REDACTED]`).replace(PRIVATE_IDENTIFIER_VALUE_RE, (m, prefix) => `${prefix}[REDACTED]`));
}


function fnv1a32Text(text) {
  let h = 0x811c9dc5;
  const s = String(text ?? '');
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return `fnv1a32:${(h >>> 0).toString(16).padStart(8, '0')}`;
}
function fingerprintDiagnosticValue(value) {
  let text = '';
  try { text = typeof value === 'string' ? value : JSON.stringify(value); }
  catch (_) { text = String(value ?? ''); }
  return fnv1a32Text(text);
}
function summarizeLegacyStorageObject(value) {
  let objectValue = value;
  if (typeof objectValue === 'string') {
    try { objectValue = JSON.parse(objectValue); } catch (_) { objectValue = null; }
  }
  if (!objectValue || typeof objectValue !== 'object' || Array.isArray(objectValue)) {
    const text = typeof value === 'string' ? value : '';
    return { keyCount: 0, totalApproxBytes: text.length * 2, unavailableOrRedacted: true };
  }
  const rows = [];
  let totalApproxBytes = 0;
  for (const [key, item] of Object.entries(objectValue)) {
    let text = '';
    try { text = typeof item === 'string' ? item : JSON.stringify(item); }
    catch (_) { text = String(item ?? ''); }
    const row = {
      key: String(key || '').slice(0, 240),
      chars: text.length,
      approxBytes: text.length * 2,
      type: item === null ? 'null' : Array.isArray(item) ? 'array' : typeof item,
      fingerprint: fingerprintDiagnosticValue(item)
    };
    totalApproxBytes += row.approxBytes;
    rows.push(row);
  }
  rows.sort((a,b)=>b.approxBytes-a.approxBytes);
  return { keyCount: rows.length, totalApproxBytes, largestKeys: rows.slice(0,20), keyMetadata: rows.slice(0,120) };
}
function applyStateSnapshotPrivacy(event) {
  if (!event || event.type !== 'state') return { event, changed: false };
  if (!('localStorage' in event) && !('sessionStorage' in event)) return { event, changed: false };
  const next = { ...event };
  next.pageStorage = {
    local: summarizeLegacyStorageObject(event.localStorage),
    transient: summarizeLegacyStorageObject(event.sessionStorage),
    rawValuesCaptured: false,
    migratedFromLegacySnapshot: true
  };
  delete next.localStorage;
  delete next.sessionStorage;
  if (next.globals && typeof next.globals === 'object') {
    const globals = {};
    for (const [key, item] of Object.entries(next.globals).slice(0,80)) {
      let text = '';
      try { text = typeof item === 'string' ? item : JSON.stringify(item); } catch (_) { text = String(item ?? ''); }
      globals[String(key).slice(0,160)] = { chars:text.length, approxBytes:text.length*2, type:item===null?'null':Array.isArray(item)?'array':typeof item, fingerprint:fingerprintDiagnosticValue(item) };
    }
    next.globals = globals;
  }
  return { event: next, changed: true };
}
function domTextMetaFromLegacy(value) {
  const text = String(value ?? '');
  if (!text) return null;
  return { chars: text.length, fingerprint: fnv1a32Text(text) };
}
function domDescLabel(desc) {
  if (!desc || typeof desc !== 'object') return 'node';
  if (desc.node === '#text') return '#text';
  const cls = String(desc.class || '').trim().split(/\s+/).filter(Boolean).slice(0,3).map(x=>`.${x}`).join('');
  return `${desc.node || 'node'}${desc.id ? `#${desc.id}` : ''}${cls}`.slice(0,180);
}
function scrubLegacyDomDesc(desc) {
  if (!desc || typeof desc !== 'object') return { value: desc, changed: false };
  const out = { ...desc };
  let changed = false;
  if (typeof out.text === 'string') {
    out.textMeta = domTextMetaFromLegacy(out.text);
    delete out.text;
    changed = true;
  }
  return { value: out, changed };
}
function applyDomMutationTextPrivacy(event) {
  if (!event || event.type !== 'dom' || event.subtype !== 'mutation-batch') return { event, changed: false };
  let changed = false;
  const next = { ...event };
  next.changes = (event.changes || []).map(ch => {
    if (!ch || typeof ch !== 'object') return ch;
    const out = { ...ch };
    const td = scrubLegacyDomDesc(ch.target); out.target = td.value; changed ||= td.changed;
    out.added = (ch.added || []).map(d => { const x=scrubLegacyDomDesc(d); changed ||= x.changed; return x.value; });
    out.removed = (ch.removed || []).map(d => { const x=scrubLegacyDomDesc(d); changed ||= x.changed; return x.value; });
    if (typeof out.oldText === 'string') { out.oldTextMeta = domTextMetaFromLegacy(out.oldText); delete out.oldText; changed = true; }
    if (typeof out.newText === 'string') { out.newTextMeta = domTextMetaFromLegacy(out.newText); delete out.newText; changed = true; }
    if (out.kind === 'characterData') {
      if (typeof out.oldValue === 'string') { out.oldTextMeta = domTextMetaFromLegacy(out.oldValue); delete out.oldValue; changed = true; }
      if (typeof out.newValue === 'string') { out.newTextMeta = domTextMetaFromLegacy(out.newValue); delete out.newValue; changed = true; }
    }
    if (typeof out.pattern === 'string' && /(?:children|text)\s+["']/.test(out.pattern)) {
      out.pattern = `${domDescLabel(out.target)} ${out.kind === 'characterData' ? 'text' : 'children text'} changed`;
      changed = true;
    }
    return out;
  });
  if (next.stats?.topPatterns && Array.isArray(next.stats.topPatterns)) {
    const stats = { ...next.stats };
    stats.topPatterns = stats.topPatterns.map(row => {
      if (!row || typeof row !== 'object' || typeof row.value !== 'string') return row;
      if (!/(?:children|text)\s+["']/.test(row.value)) return row;
      changed = true;
      return { ...row, value: 'DOM text changed' };
    });
    next.stats = stats;
  }
  return { event: next, changed };
}
function lorebookUrlFromEvent(event) {
  return event?.finalUrl || event?.responseUrl || event?.requestedUrl || event?.url || event?.networkMeta?.endpoint || '';
}
function isLorebookApiUrl(url) {
  if (!url) return false;
  try {
    const u = new URL(String(url));
    return /(?:^|\/)lorebooks(?:\/|$)/i.test(u.pathname || '');
  } catch (_) {
    return /(?:^|\/)lorebooks(?:[/?#]|$)/i.test(String(url));
  }
}
// Native conversation Memories are private even when returned by a normal GET.
function isNativeMemoryApiUrl(url) {
  if (!isCoreDiagnosticHost(url)) return false;
  const path = networkPathname(url);
  return /(?:^|\/)memories?(?:\/|$)/i.test(path);
}
function isRulebookApiUrl(url) {
  // Do not confuse the frontend /my-creations/rulebooks route with API data.
  // Include the singular form for beta API compatibility.
  const path = networkPathname(url);
  return /^\/(?:api\/)?(?:v\d+\/)?rulebooks?(?:\/|$)/i.test(path) && isCoreDiagnosticHost(url);
}
function isLorebookRedactionPlaceholder(value, kind) {
  return typeof value === 'string' && value === `[REDACTED_LOREBOOK_${kind.toUpperCase()}]`;
}
function redactLorebookPayload(value, depth = 0, stats = { contentFields: 0, keywordFields: 0 }) {
  if (depth > 18 || value == null) return { value, stats };
  if (Array.isArray(value)) {
    return { value: value.map(v => redactLorebookPayload(v, depth + 1, stats).value), stats };
  }
  if (typeof value !== 'object') return { value, stats };
  const out = {};
  let privacy = value._inspectorLorebookPrivacy && typeof value._inspectorLorebookPrivacy === 'object'
    ? { ...value._inspectorLorebookPrivacy }
    : null;
  for (const [k, v] of Object.entries(value)) {
    const lower = String(k).toLowerCase();
    if (lower === 'content') {
      if (isLorebookRedactionPlaceholder(v, 'content')) { out[k] = v; continue; }
      let chars = 0;
      if (typeof v === 'string') chars = v.length;
      else { try { chars = JSON.stringify(v).length; } catch (_) { chars = String(v ?? '').length; } }
      out[k] = '[REDACTED_LOREBOOK_CONTENT]';
      privacy = privacy || {};
      privacy.content = { chars, fingerprint: fingerprintDiagnosticValue(v) };
      stats.contentFields++;
      continue;
    }
    if (lower === 'keywords') {
      if (isLorebookRedactionPlaceholder(v, 'keywords')) { out[k] = v; continue; }
      let count = null, chars = 0;
      if (Array.isArray(v)) {
        count = v.length;
        for (const item of v) chars += typeof item === 'string' ? item.length : (() => { try { return JSON.stringify(item).length; } catch (_) { return String(item ?? '').length; } })();
      } else if (typeof v === 'string') { count = v ? 1 : 0; chars = v.length; }
      else { try { chars = JSON.stringify(v).length; } catch (_) { chars = String(v ?? '').length; } }
      out[k] = '[REDACTED_LOREBOOK_KEYWORDS]';
      privacy = privacy || {};
      privacy.keywords = { count, chars, fingerprint: fingerprintDiagnosticValue(v) };
      stats.keywordFields++;
      continue;
    }
    if (k === '_inspectorLorebookPrivacy') continue;
    out[k] = redactLorebookPayload(v, depth + 1, stats).value;
  }
  if (privacy) out._inspectorLorebookPrivacy = privacy;
  return { value: out, stats };
}
function redactLorebookBodyValue(body) {
  if (body == null) return { value: body, changed: false, stats: { contentFields: 0, keywordFields: 0 }, wholeBodyFallback: false };
  let parsed = body;
  let parsedFromText = false;
  if (typeof parsed === 'string') {
    try { parsed = JSON.parse(parsed); parsedFromText = true; }
    catch (_) {
      return {
        value: { __redacted_lorebook_body__: true, chars: parsed.length, fingerprint: fingerprintDiagnosticValue(parsed) },
        changed: true, stats: { contentFields: null, keywordFields: null }, wholeBodyFallback: true
      };
    }
  }
  if (!parsed || typeof parsed !== 'object') return { value: parsed, changed: parsedFromText, stats: { contentFields: 0, keywordFields: 0 }, wholeBodyFallback: false };
  const stats = { contentFields: 0, keywordFields: 0 };
  const value = redactLorebookPayload(parsed, 0, stats).value;
  return { value, changed: parsedFromText || stats.contentFields > 0 || stats.keywordFields > 0, stats, wholeBodyFallback: false };
}
function applyLorebookNetworkPrivacy(event) {
  if (!event || event.type !== 'network' || !isLorebookApiUrl(lorebookUrlFromEvent(event))) return { event, changed: false };
  const next = { ...event };
  let changed = false;
  let totalContent = 0, totalKeywords = 0, wholeBodyFallback = false;
  for (const field of ['body', 'requestBody']) {
    if (next[field] == null) continue;
    const applied = redactLorebookBodyValue(next[field]);
    if (applied.changed) { next[field] = applied.value; changed = true; }
    if (Number.isFinite(applied.stats?.contentFields)) totalContent += applied.stats.contentFields;
    if (Number.isFinite(applied.stats?.keywordFields)) totalKeywords += applied.stats.keywordFields;
    wholeBodyFallback ||= applied.wholeBodyFallback === true;
  }
  if (changed || next.lorebookPrivacy?.redacted) next.lorebookPrivacy = {
    redacted: true,
    contentFields: wholeBodyFallback ? null : totalContent,
    keywordFields: wholeBodyFallback ? null : totalKeywords,
    wholeBodyFallback,
    policy: 'metadata-structure-only'
  };
  return { event: next, changed };
}

function bodyPrivacyMeta(value, kind = 'private-payload') {
  let text = '';
  try { text = typeof value === 'string' ? value : JSON.stringify(value); }
  catch (_) { text = String(value ?? ''); }
  const out = { redacted: true, kind, chars: text.length, fingerprint: fingerprintDiagnosticValue(value) };
  if (Array.isArray(value)) out.count = value.length;
  else if (value && typeof value === 'object') out.keys = Object.keys(value).slice(0, 80);
  return out;
}
function parsePrivacyBody(value) {
  if (typeof value !== 'string') return { value, parsedFromText: false, parseFailed: false };
  try { return { value: JSON.parse(value), parsedFromText: true, parseFailed: false }; }
  catch (_) { return { value, parsedFromText: false, parseFailed: true }; }
}
function pickObjectFields(obj, keys) {
  const out = {};
  if (!obj || typeof obj !== 'object') return out;
  for (const key of keys) if (obj[key] !== undefined) out[key] = obj[key];
  return out;
}
function safeInferenceSettings(value) {
  if (!value || typeof value !== 'object') return null;
  return pickObjectFields(value, ['max_new_tokens','temperature','top_p','top_k','min_p','repetition_penalty','frequency_penalty','presence_penalty']);
}
function sanitizeChatRequestPayload(value) {
  const parsed = parsePrivacyBody(value);
  if (parsed.parseFailed || !parsed.value || typeof parsed.value !== 'object' || Array.isArray(parsed.value)) return bodyPrivacyMeta(value, 'chat-request');
  const v = parsed.value;
  const out = pickObjectFields(v, ['conversation_id','character_id','user_persona_id','language','inference_model','autopilot','continue_chat','alt_message_id']);
  Object.assign(out,SCI_NATIVE_SETTINGS.generationMetrics(v));
  out.inference_settings = safeInferenceSettings(v.inference_settings);
  if (v.message !== undefined) out.message = bodyPrivacyMeta(v.message, 'chat-user-message');
  if (v.prompt !== undefined) out.prompt = bodyPrivacyMeta(v.prompt, 'chat-prompt');
  if (v.messages !== undefined) out.messages = bodyPrivacyMeta(v.messages, 'chat-message-history');
  out._inspectorPrivacy = { redacted: true, policy: 'chat-request-metadata-only' };
  return out;
}
function sanitizeChatResponsePayload(value) {
  const parsed = parsePrivacyBody(value);
  if (parsed.parseFailed || !parsed.value || typeof parsed.value !== 'object' || Array.isArray(parsed.value)) return bodyPrivacyMeta(value, 'chat-response');
  const v = parsed.value;
  const out = pickObjectFields(v, ['engine','provider','capped_message_id','finish_reason','model']);
  Object.assign(out,SCI_NATIVE_SETTINGS.generationMetrics(v));
  const m = v.message;
  if (m && typeof m === 'object' && !Array.isArray(m)) {
    out.message = pickObjectFields(m, ['conversation_id','character_id','role','id','prev_id','parent_id','next_id','createdAt','updatedAt','is_nsfw','moderation_status']);
    Object.assign(out.message,SCI_NATIVE_SETTINGS.generationMetrics(m));
    if (m.content !== undefined) out.message.content = bodyPrivacyMeta(m.content, 'chat-generated-content');
  } else if (m !== undefined) out.message = bodyPrivacyMeta(m, 'chat-generated-content');
  if (v.content !== undefined) out.content = bodyPrivacyMeta(v.content, 'chat-generated-content');
  out._inspectorPrivacy = { redacted: true, policy: 'chat-response-metadata-only' };
  return out;
}
function sanitizeMessageHistoryPayload(value) {
  const parsed = parsePrivacyBody(value);
  if (parsed.parseFailed || !parsed.value || typeof parsed.value !== 'object') return bodyPrivacyMeta(value, 'conversation-history');
  const v = parsed.value;
  if (Array.isArray(v)) return { messages: v.map(m => sanitizeOneMessageMeta(m)), count: v.length, _inspectorPrivacy: { redacted: true, policy: 'message-history-metadata-only' } };
  const out = pickObjectFields(v, ['conversation_id','num_messages','createdAt','updatedAt','next_id','last_id']);
  if (v.label !== undefined) out.label = bodyPrivacyMeta(v.label, 'conversation-label');
  if (v.userPersona !== undefined) out.userPersona = sanitizePersonaRecord(v.userPersona);
  if (Array.isArray(v.messages)) out.messages = v.messages.map(m => sanitizeOneMessageMeta(m));
  else if (v.messages !== undefined) out.messages = bodyPrivacyMeta(v.messages, 'conversation-messages');
  out._inspectorPrivacy = { redacted: true, policy: 'message-history-metadata-only' };
  return out;
}
function sanitizeOneMessageMeta(m) {
  if (!m || typeof m !== 'object' || Array.isArray(m)) return bodyPrivacyMeta(m, 'message');
  const out = pickObjectFields(m, ['conversation_id','character_id','role','id','prev_id','parent_id','next_id','createdAt','updatedAt','is_nsfw','moderation_status']);
  Object.assign(out,SCI_NATIVE_SETTINGS.generationMetrics(m));
  if (m.content !== undefined) out.content = bodyPrivacyMeta(m.content, 'message-content');
  return out;
}
function sanitizePersonaRecord(p) {
  if (!p || typeof p !== 'object' || Array.isArray(p)) return bodyPrivacyMeta(p, 'persona');
  const out = pickObjectFields(p, ['id','avatar_url','createdAt','updatedAt']);
  if (p.name !== undefined) out.name = bodyPrivacyMeta(p.name, 'persona-name');
  if (p.highlights !== undefined) out.highlights = bodyPrivacyMeta(p.highlights, 'persona-highlights');
  if (p.description !== undefined) out.description = bodyPrivacyMeta(p.description, 'persona-description');
  out._inspectorPrivacy = { redacted: true, policy: 'persona-metadata-only' };
  return out;
}
function sanitizePersonaPayload(value) {
  const parsed = parsePrivacyBody(value);
  if (parsed.parseFailed) return bodyPrivacyMeta(value, 'persona-payload');
  if (Array.isArray(parsed.value)) return parsed.value.map(sanitizePersonaRecord);
  return sanitizePersonaRecord(parsed.value);
}
function sanitizeUserPayload(value) {
  const parsed = parsePrivacyBody(value);
  if (parsed.parseFailed || !parsed.value || typeof parsed.value !== 'object') return bodyPrivacyMeta(value, 'user-profile');
  const root = parsed.value;
  const user = root.user && typeof root.user === 'object' ? root.user : root;
  const safeUser = pickObjectFields(user, ['application_id','default_persona_id','age_verification','subscription']);
  if(user.id!==undefined)safeUser.id='[REDACTED]';
  for (const key of ['name','username','email','avatar_url','highlights']) if (user[key] !== undefined) safeUser[key] = bodyPrivacyMeta(user[key], `user-${key}`);
  safeUser._inspectorPrivacy = { redacted: true, policy: 'user-profile-metadata-only' };
  return root.user && typeof root.user === 'object' ? { user: safeUser } : safeUser;
}
function sanitizeUserSettingsPayload(value) {
  const parsed = parsePrivacyBody(value);
  if (parsed.parseFailed || !parsed.value || typeof parsed.value !== 'object' || Array.isArray(parsed.value)) return bodyPrivacyMeta(value, 'user-settings');
  const v = parsed.value;
  const out = pickObjectFields(v, ['version','show_nsfw','auto_response_enabled','tts_include_narration']);
  if (v.selected_languages !== undefined) out.selected_languages = bodyPrivacyMeta(v.selected_languages, 'selected-languages');
  if (v.selected_tags !== undefined) out.selected_tags = bodyPrivacyMeta(v.selected_tags, 'selected-tags');
  if (v.liked_bots !== undefined) out.liked_bots = { redacted: true, kind: 'liked-bots', count: Number.isFinite(v.liked_bots?.count) ? v.liked_bots.count : Array.isArray(v.liked_bots) ? v.liked_bots.length : null, fingerprint: v.liked_bots?.redacted === true ? (v.liked_bots.fingerprint || null) : fingerprintDiagnosticValue(v.liked_bots) };
  if (v.userId !== undefined) out.userId = bodyPrivacyMeta(v.userId, 'user-id');
  out._inspectorPrivacy = { redacted: true, policy: 'user-settings-metadata-only', keyCount: Object.keys(v).length };
  return out;
}
const CHARACTER_PRIVATE_FIELD_RE = /^(?:greeting|definition|description|scenario|personality|prompt|system_prompt|post_history_instructions|example_dialogue|mes_example|first_mes|chatText|messageText|messages|content)$/i;
function sanitizeCharacterPayload(value, depth = 0) {
  if (depth > 12 || value == null || typeof value === 'number' || typeof value === 'boolean') return value;
  if (typeof value === 'string') return redactString(value);
  if (Array.isArray(value)) return value.slice(0, 1000).map(v => sanitizeCharacterPayload(v, depth + 1));
  if (typeof value !== 'object') return String(value);
  const out = {};
  for (const [k,v] of Object.entries(value).slice(0, 1500)) {
    if (isSecretKey(k)) out[k] = '[REDACTED]';
    else if (CHARACTER_PRIVATE_FIELD_RE.test(k)) out[k] = bodyPrivacyMeta(v, `character-${String(k).toLowerCase()}`);
    else if (/^(?:email|highlights)$/i.test(k)) out[k] = bodyPrivacyMeta(v, `private-${String(k).toLowerCase()}`);
    else out[k] = sanitizeCharacterPayload(v, depth + 1);
  }
  return out;
}
function sanitizeErrorPayload(value) {
  const parsed = parsePrivacyBody(value);
  if (parsed.parseFailed || !parsed.value || typeof parsed.value !== 'object' || Array.isArray(parsed.value)) return bodyPrivacyMeta(value, 'error-body');
  const v = parsed.value;
  const out = {};
  for (const key of ['errorCode','code','status','statusCode','type']) if (v[key] !== undefined) out[key] = v[key];
  if (typeof v.message === 'string') out.message = redactString(v.message).slice(0, 500);
  else if (typeof v.error === 'string') out.error = redactString(v.error).slice(0, 500);
  else if (v.error && typeof v.error === 'object') out.error = sanitizeCharacterPayload(v.error);
  out._inspectorPrivacy = { redacted: true, policy: 'error-fields-only' };
  return out;
}
function isCoreDiagnosticHost(url) {
  try {
    const h = new URL(String(url)).hostname.toLowerCase();
    return h === 'spicychat.ai' || h.endsWith('.spicychat.ai') || h === 'nd-api.com' || h.endsWith('.nd-api.com');
  } catch (_) { return false; }
}
function networkPathname(url) { try { return new URL(String(url)).pathname || ''; } catch (_) { return String(url || ''); } }
function isRatingsApiUrl(url) { return /\/spicychat-prod\/ratings\/?$/i.test(networkPathname(url)); }
const GENERIC_NETWORK_PRIVATE_KEY_RE = /(?:email|e[_-]?mail|phone|highlights|persona(?:text|description)|full[_-]?text|raw[_-]?body)/i;
function scrubGenericNetworkPrivateFields(value, depth = 0) {
  if (depth > 12 || value == null || typeof value === 'number' || typeof value === 'boolean') return value;
  if (typeof value === 'string') return redactString(value);
  if (Array.isArray(value)) return value.slice(0, 1000).map(v => scrubGenericNetworkPrivateFields(v, depth + 1));
  if (typeof value !== 'object') return String(value);
  const out = {};
  for (const [k,v] of Object.entries(value).slice(0,1500)) {
    if (isSecretKey(k)) out[k] = '[REDACTED]';
    else if (GENERIC_NETWORK_PRIVATE_KEY_RE.test(k)) out[k] = bodyPrivacyMeta(v, `private-${String(k).toLowerCase()}`);
    else out[k] = scrubGenericNetworkPrivateFields(v, depth + 1);
  }
  return out;
}

const PRIVATE_RECORD_PASSTHROUGH = new Set([
  'id','character_id','conversation_id','user_persona_id',
  'last_message_id','prev_id','next_id','application_id','request_id',
  'memory_type','is_pinned',
  'createdAt','updatedAt','created_at','updated_at','deletedAt',
  'type','visibility','language','role','status','state','model',
  'is_nsfw','avatar_is_nsfw','aicq_manual_review_required',
  'has_lorebooks','has_private_lorebook','definition_visible','group_addable',
  'num_messages','message_count','num_entries','token_count','total',
  'version','published_at','num_rules','num_meters','num_hidden_meters',
  'num_attached_characters','num_attached_personas','has_hidden_meters',
  'cover_is_nsfw','cloned_from','errorCode','code','statusCode',
  'rating_score','rating_count','num_messages_24h','definition_size_category','group_size_category','has_rulebook','has_sfw_lorebooks','avatar_is_blurred','lora_status','count','limit','offset','page',
  'lastKey','fingerprint','__duplicate_body__','__truncated__'
]);
// Authored strings use arbitrary field names (persona/dialogue/greeting/last_text_message,
// including fields nested under a character or conversation). Preserve only a small
// fixed diagnostic vocabulary; everything else becomes length/fingerprint metadata.
function sanitizePrivateRecord(value, kind = 'authoring', depth = 0) {
  if (depth > 12) return bodyPrivacyMeta(value, `${kind}-depth-limit`);
  if (value == null || typeof value === 'number' || typeof value === 'boolean') return value;
  if (typeof value === 'string') return bodyPrivacyMeta(value, kind);
  if (Array.isArray(value)) {
    if (value.length && value.every(v => v == null || typeof v !== 'object')) return bodyPrivacyMeta(value, `${kind}-values`);
    const items = value.slice(0, 1500).map(v => sanitizePrivateRecord(v, kind, depth + 1));
    return value.length > items.length ? { count:value.length, items, truncated:true } : items;
  }
  if (typeof value !== 'object') return bodyPrivacyMeta(value, kind);
  if (value.redacted === true && Object.keys(value).every(k => ['redacted','kind','chars','fingerprint','count','keys'].includes(k))) return value;
  const out = {};
  for (const [key, v] of Object.entries(value).slice(0, 1600)) {
    if (isSecretKey(key) && !SCI_NATIVE_SETTINGS.technicalMetric(key,v)) { out[key] = '[REDACTED]'; continue; }
    const technical=SCI_NATIVE_SETTINGS.technicalArray(key,v);if(technical!==null){out[key]=technical;continue;}
    if (PRIVATE_RECORD_PASSTHROUGH.has(key)) {
      // Only preserve primitive identifiers/numbers/enums. A forged object under a
      // normally harmless key must not become a bypass.
      out[key] = (v == null || typeof v === 'number' || typeof v === 'boolean') ? v
        : (typeof v === 'string' && v.length <= 180 ? redactString(v) : bodyPrivacyMeta(v, `${kind}-${key}`));
    } else if (v && typeof v === 'object' && !Array.isArray(v) && v.redacted === true && Object.keys(v).every(x => ['redacted','kind','chars','fingerprint','count','keys'].includes(x))) {
      // A prior storage/migration pass already replaced this field with safe
      // metadata. Never fingerprint a fingerprint on every subsequent pass.
      out[key] = v;
    } else if (v && typeof v === 'object' && !Array.isArray(v)) {
      out[key] = sanitizePrivateRecord(v, `${kind}-${key}`, depth + 1);
    } else if (Array.isArray(v) && v.some(x => x && typeof x === 'object')) {
      out[key] = sanitizePrivateRecord(v, `${kind}-${key}`, depth + 1);
    } else {
      out[key] = bodyPrivacyMeta(v, `${kind}-${key}`);
    }
  }
  return out;
}
function sanitizePrivateApiBody(value, kind) {
  const parsed = parsePrivacyBody(value);
  if (parsed.parseFailed) return bodyPrivacyMeta(value, kind);
  return sanitizePrivateRecord(parsed.value, kind);
}

function sanitizeNativeMemoryBody(value) {
  // Allowlisted structure, not a text-field blacklist: new server fields must
  // not accidentally become public. The common authoring scrub retains IDs,
  // dates, booleans, the memory type and redacted content length/fingerprint.
  return sanitizePrivateApiBody(value, 'native-memory');
}
// Strict allowlist: raw Typesense filters and hit documents can expose thousands
// of favorite IDs and bot metadata, and overwhelm long-running captures.
function sanitizeSearchPayload(value, role) {
  const parsed=parsePrivacyBody(value);
  if(parsed.parseFailed || !parsed.value || typeof parsed.value!=='object')
    return {_inspectorPrivacy:{redacted:true,policy:'typesense-metadata-only',parseFailed:true}};
  const v=parsed.value;
  if(v.__duplicate_body__===true)return {__duplicate_body__:true,fingerprint:typeof v.fingerprint==='string'?v.fingerprint:null,_inspectorPrivacy:{redacted:true,policy:'typesense-metadata-only'}};
  const clean={_inspectorPrivacy:{redacted:true,policy:'typesense-metadata-only'}};
  if(role==='request' && Array.isArray(v.searches)) {
    clean.searchCount=v.searches.length;
    clean.searches=v.searches.slice(0,20).map(x=>{
      const filter=typeof x?.filter_by==='string'?x.filter_by:'';
      const clause=/character_id:\[([^\]]*)\]/i.exec(filter);
      return {
        collection: typeof x?.collection==='string'?x.collection.slice(0,90):null,
        page:Number.isFinite(x?.page)?x.page:null,
        per_page:Number.isFinite(x?.per_page)?x.per_page:null,
        requestedCharacterIds:Number.isFinite(x?.requestedCharacterIds)?x.requestedCharacterIds:clause?(clause[1].match(/\b[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}\b/gi)||[]).length:null,
        filterPresent:typeof x?.filterPresent==='boolean'?x.filterPresent:!!filter,
        filterClauseNames:(Array.isArray(x?.filterClauseNames)?x.filterClauseNames:
          [...new Set([...filter.matchAll(/(?:^|&&)\s*([a-z][a-z0-9_]*)\s*:/gi)].map(m=>m[1].toLowerCase()))])
          .filter(x=>/^[a-z0-9_]{1,48}$/.test(x)).slice(0,24)
      };
    });
  }
  if(role==='response' && Array.isArray(v.results)) {
    clean.resultCount=v.results.length;
    clean.results=v.results.slice(0,20).map(x=>({
      found:Number.isFinite(x?.found)?x.found:null,
      hits:{count:Array.isArray(x?.hits)?x.hits.length:Number.isFinite(x?.hits?.count)?x.hits.count:null},
      out_of:Number.isFinite(x?.out_of)?x.out_of:null,
      page:Number.isFinite(x?.page)?x.page:null,
      error:x?.error!=null?{reported:true}:null
    }));
  }
  return clean;
}

// Exact observed native message mutation route: never retain edited message text.
function isNativeMessageRecordRoute(url){
  try{const u=new URL(url);return u.origin==='https://prod.nd-api.com'&&/^\/messages\/(?:[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}|\[(?:UUID|ID)-[1-9]\d{0,8}\])\/?$/i.test(decodeURIComponent(u.pathname));}catch(_){return false;}
}
function privateMessageMutationMetadata(value){
  if(typeof value==='string'){try{value=JSON.parse(value);}catch(_){value=null;}}
  const out={};if(value&&typeof value==='object'&&!Array.isArray(value)){
    for(const k of ['id','conversation_id','character_id','prev_id']){const v=value[k];if(v===null||SCIHistoricalModels.identity(v,true))out[k]=v;}
    for(const k of ['createdAt','updatedAt'])if(Number.isSafeInteger(value[k])&&value[k]>=946684800000&&value[k]<=4102444800000)out[k]=value[k];
    if(['bot','assistant','user','system'].includes(value.role))out.role=value.role;
    if(typeof value.is_alternative==='boolean')out.is_alternative=value.is_alternative;
    if(Object.prototype.hasOwnProperty.call(value,'content'))out.content={redacted:true,kind:'message-content'};
  }
  out._inspectorPrivacy={redacted:true,policy:'message-operation-metadata-only'};return out;
}
function sanitizeNetworkBodyByEndpoint(value, { url, role, status }) {
  if (value == null) return value;
  const path = networkPathname(url);
  const scoped=SCI_NATIVE_SETTINGS.route(url);if(scoped)return SCI_NATIVE_SETTINGS.project(value,scoped);
  if(isNativeMessageRecordRoute(url))return privateMessageMutationMetadata(value);
  // Rulebooks contain authored instructions in combined_rules, definition,
  // meter labels, conditions, descriptions, and future beta-specific fields.
  // An allowlist-based recursive scrub prevents new fields leaking silently.
  if (/\/multi_search\/?$/i.test(path)) return sanitizeSearchPayload(value,role);
  if (isNativeMemoryApiUrl(url)) return sanitizeNativeMemoryBody(value);
  if (isRulebookApiUrl(url)) return sanitizePrivateApiBody(value, 'rulebook');
  if (role === 'response' && Number(status) >= 400) return sanitizeErrorPayload(value);
  if (/(?:^|\/)chat\/?$/i.test(path)) return role === 'request' ? sanitizeChatRequestPayload(value) : sanitizeChatResponsePayload(value);
  if (/\/characters\/[^/]+\/messages(?:\/[^/?]+)?\/?$/i.test(path)) return sanitizeMessageHistoryPayload(value);
  if (/\/personas(?:\/|$)/i.test(path)) return sanitizePersonaPayload(value);
  if (/\/v2\/users\/?$/i.test(path)) return sanitizeUserPayload(value);
  if (/\/users\/settings\/?$/i.test(path)) return sanitizeUserSettingsPayload(value);
  if (/\/(?:v2\/)?(?:users\/)?characters(?:\/|$)/i.test(path) || /\/characters\/suggest_tags\/?$/i.test(path)) return sanitizePrivateApiBody(value, 'character-authoring');
  if (/\/v2\/conversations(?:\/|$)/i.test(path)) return sanitizePrivateApiBody(value, 'conversation-preview');
  if (/\/save-image\/?$/i.test(path)) return bodyPrivacyMeta(value, 'image-upload');
  if (!isCoreDiagnosticHost(url) && !isRatingsApiUrl(url)) return bodyPrivacyMeta(value, role === 'request' ? 'third-party-request' : 'third-party-response');
  return scrubGenericNetworkPrivateFields(value);
}
// Narrow witness for existing native response capture. Unknown field values are never retained.
function nativeLorebookWitness(e, captureRaw=false) {
  if(e?.type!=='network'||! /^(?:xhr|fetch)-response$/.test(e.subtype||''))return null;
  const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(v)?v.toLowerCase():null;
  const ident=v=>uuid(v)||(!captureRaw&&typeof v==='string'&&/^\[(?:UUID|ID)-[1-9]\d{0,8}\]$/i.test(v)?v.toLowerCase():null);
  let u;try{u=new URL(e.finalUrl||e.responseUrl||e.requestedUrl||e.url||'');}catch(_){return null;}
  if(u.protocol!=='https:'||!/(?:^|\.)(?:nd-api\.com|spicychat\.ai)$/i.test(u.hostname))return null;
  const character=/^\/v2\/characters\/([^/]+)\/?$/.exec(u.pathname),persona=/^\/personas\/([^/]+)\/lorebook\/attach\/?$/.exec(u.pathname);
  const method=String(e.method||'').toUpperCase(),ok=Number.isInteger(e.status)&&e.status>=200&&e.status<300;
  const isChar=character&&ident(character[1])&&method==='GET',isPersona=persona&&ident(persona[1])&&method==='POST';
  if(!isChar&&!isPersona)return null;
  const obj=v=>v&&typeof v==='object'&&!Array.isArray(v);
  const own=(v,k)=>Object.prototype.hasOwnProperty.call(v,k);
  const fields=['id','lorebookId','lorebook_id','lorebook','lorebooks','personaId','persona_id','user_persona_id','attachment','data','success','status'];
  const types=['null','uuid','string','number','boolean','array','object','other'];
  function schema(v, prior=false){
    if(!obj(v)||(!prior&&(v.redacted===true||v.__truncated__===true||v._inspectorPrivacy)))return null;
    const kind=x=>x===null?'null':uuid(x)?'uuid':Array.isArray(x)?'array':obj(x)?'object':types.includes(typeof x)?typeof x:'other';
    const out={};for(const k of fields)if(own(v,k)){const t=prior?v[k]:kind(v[k]);if(types.includes(t))out[k]=t;}
    return out;
  }
  const prior=e.nativeLorebookEvidence;
  if(isPersona){
    if(prior?.kind==='persona-attach-shape')return {kind:'persona-attach-shape',request: schema(prior.request,true),response:schema(prior.response,true)};
    if(!captureRaw)return null;
    const request=e.requestCombined===true?schema(e.requestBody):null,response=schema(e.body);
    return request!==null||response!==null?{kind:'persona-attach-shape',request,response}:null;
  }
  if(!ok)return null;
  const b=e.body,source=prior?.kind==='chatbot-detail'?prior:null;
  // Require the detail record's actual identity to agree with the endpoint.
  const ownerVerified=source?source.ownerVerified===true:obj(b)&&ident(b.id)===ident(character[1]);
  const flag=(v,k)=>typeof v?.[k]==='boolean'?v[k]:null;
  const hasLorebooks=flag(source||b,source?'hasLorebooks':'has_lorebooks'),hasPrivateLorebook=flag(source||b,source?'hasPrivateLorebook':'has_private_lorebook');
  const raw=source?source.books:b?.lorebooks;
  const safeCount=v=>Number.isSafeInteger(v)&&v>=0?v:null;
  const reportedCount=source?safeCount(source.reportedCount):Array.isArray(raw)?raw.length:raw?.redacted===true?safeCount(raw.count):null;
  // The existing QoL reader verifies character.lorebooks as an array of
  // objects with IDs. Do not interpret other shapes or missing fields.
  const ids=Array.isArray(raw)&&raw.length<=16&&raw.every(x=>obj(x)&&ident(x.id))?raw.map(x=>ident(x.id)):null;
  const books=ownerVerified&&ids!==null&&new Set(ids).size===ids.length&&reportedCount===ids.length?ids.map(id=>({id})):null;
  return {kind:'chatbot-detail',ownerVerified,hasLorebooks,hasPrivateLorebook,reportedCount,books};
}

// Historical model witness v1. Shared verbatim by the bridge, background
// privacy projection and report. Never infer values from current settings.
const SCIHistoricalModels = (() => {
  const MAX_ROWS=200, MAX_TEXT=4000000;
  const uuid=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
  const pseudo=/^\[(?:UUID|ID)-[1-9]\d{0,8}\]$/i;
  const obj=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
  const own=(v,k)=>Object.prototype.hasOwnProperty.call(v,k);
  const identity=(v,allowPseudo=false)=>typeof v==='string'&&(uuid.test(v)||allowPseudo&&pseudo.test(v))?v.toLowerCase():null;
  const modelFields='model model_id modelId engine engine_id engineId provider generation_engine generationEngine inference_engine inferenceEngine response_engine responseEngine inference_model inferenceModel requested_model requestedModel actual_model actualModel resolved_model resolvedModel effective_model effectiveModel historical_model_hint historicalModelHint'.split(' ');
  const identifierFields='generation_id generationId request_id requestId inference_id inferenceId response_id responseId'.split(' ');
  const containers='metadata generation_metadata generationMetadata inference_settings inferenceSettings generation model_metadata modelMetadata generation_info generationInfo response_metadata responseMetadata inference model_info modelInfo'.split(' ');
  const fields=[...modelFields,...identifierFields,...containers];
  const permitted=new Set([...fields,...containers.flatMap(c=>[...modelFields,...identifierFields].map(k=>c+'.'+k))]);
  const states=new Set(['null','string','withheld','redacted','uuid','number','boolean','array','object','other','unavailable']);
  const timeValue=v=>Number.isSafeInteger(v)&&v>=946684800000&&v<=4102444800000?v:null;
  const roles=new Set(['bot','assistant','user','system','unknown']);
  // Only conservative recognizable model-family slugs and provider names.
  // Other strings remain presence/type evidence, never arbitrary text or IDs.
  function modelValue(v){
    if(typeof v!=='string'||v.length>120||! /^[A-Za-z0-9][A-Za-z0-9._-]*(?:\/[A-Za-z0-9][A-Za-z0-9._-]*)?$/.test(v)||uuid.test(v)||/sct_install_|(?:^|[-_])(?:token|secret|credential|password|apikey|api_key|bearer)(?:[-_]|$)|[A-Fa-f0-9]{24,}|[A-Za-z0-9]{40,}/i.test(v))return null;
    const parts=v.split('/'),slug=parts[parts.length-1];
    if(/^(?:NextDayAI\/MN-12B-Lyra-Spiced-v1_fp8|stheno-8b|zeta-26b)$/i.test(v))return v;
    if(!/^(?:default|auto|openai|anthropic|google|meta|moonshotai|nextdayai|deepseek|mistral|qwen|llama|kimi|gpt|claude|gemini|g4|g3|g2|grok|mixtral|nous|hermes|mythomax|euryale|midnight|rose|sophia|magnum|command|dolphin|wizard|neversleep|spicychat|cohere|yi|phi|gemma|nemotron|qwq)(?:$|[-_.\d]|plus|turbo|max)/i.test(slug))return null;
    if(parts.length===2&&!/^(?:openai|anthropic|google|meta-llama|meta|moonshotai|nextdayai|deepseek-ai|deepseek|mistralai|qwen|alibaba|nousresearch|neversleep|nvidia|cohereforai|sao10k|gryphe|huggingfaceh4|microsoft|x-ai|spicychat|anthracite-org)$/i.test(parts[0]))return null;
    return v;
  }
  function endpoint(e,allowPseudo=false){
    if(e?.type!=='network'||! /^(fetch|xhr)-response$/.test(e.subtype||''))return null;
    const read=v=>{try{const u=new URL(v);return u.origin==='https://prod.nd-api.com'&&!u.username&&!u.password?u.pathname.replace(/\/$/,''):null;}catch(_){return null;}};
    const path=read(e.finalUrl),requested=read(e.requestedUrl);
    if(!path||!requested||path!==requested)return null;
    const method=String(e.method||'').toUpperCase();
    if(path==='/chat'&&method==='POST')return 'generation';
    const m=/^\/characters\/([^/]+)\/messages(?:\/([^/]+))?$/.exec(path);
    return method==='GET'&&m&&identity(m[1],allowPseudo)&&(!m[2]||identity(m[2],allowPseudo))?'history':null;
  }
  function field(v,k){
    if(v===null)return ['null'];
    if(typeof v==='string'){
      if(/^\[(?:REDACTED[^\]]*|MAX_DEPTH|TRUNCATED|CIRCULAR)\]$/i.test(v))return [v==='[MAX_DEPTH]'||v==='[TRUNCATED]'||v==='[CIRCULAR]'?'unavailable':'redacted'];
      if(uuid.test(v))return ['uuid'];
      const safe=modelFields.includes(k)?modelValue(v):null;
      return safe?['string',safe]:['withheld'];
    }
    if(Array.isArray(v))return ['array'];
    if(obj(v)&&(v.redacted===true||v._inspectorPrivacy?.redacted===true))return ['redacted'];
    if(obj(v)&&(v.__truncated__===true||v.__duplicate_body__===true))return ['unavailable'];
    return [obj(v)?'object':typeof v==='number'?'number':typeof v==='boolean'?'boolean':'other'];
  }
  function inspect(v){
    const out={};if(!obj(v))return out;
    for(const k of fields)if(own(v,k))out[k]=field(v[k],k);
    for(const c of containers)if(own(v,c)&&out[c]?.[0]==='object')for(const k of [...modelFields,...identifierFields])if(own(v[c],k))out[c+'.'+k]=field(v[c][k],k);
    return out;
  }
  function capture(e,value,tooLarge=false){
    const kind=endpoint(e);if(!kind)return null;
    const result={schemaVersion:1,source:'bridge-pre-projection',kind,availability:'body-unavailable',returnedRows:null,truncated:false,rows:[],envelope:{}};
    if(!Number.isInteger(e.status)||e.status<200||e.status>=300){result.availability='non-success';return result;}
    if(tooLarge){result.availability='size-limit';result.truncated=true;return result;}
    if(value===undefined||value===null)return result;
    if(obj(value)&& (value._inspectorPrivacy?.redacted===true||value.__truncated__===true||value.__duplicate_body__===true||value.redacted===true)){result.availability='already-filtered';return result;}
    const rows=kind==='generation'?(obj(value)&&obj(value.message)?[value.message]:null):Array.isArray(value)?value:obj(value)&&Array.isArray(value.messages)?value.messages:null;
    if(!rows){result.availability='unsupported-envelope';return result;}
    result.availability='inspected';result.returnedRows=rows.length;result.truncated=rows.length>MAX_ROWS;
    result.envelope=inspect(value);
    for(const v of rows.slice(0,MAX_ROWS)){
      if(!obj(v)||v.__truncated__===true||v._inspectorPrivacy?.redacted===true||v.redacted===true){result.rows.push([null,'unknown',null,null,null]);continue;}
      result.rows.push([identity(v.id),roles.has(v.role)?v.role:'unknown',inspect(v),timeValue(v.createdAt),typeof v.is_alternative==='boolean'?v.is_alternative:null]);
    }
    return result;
  }
  function cleanFields(v){
    if(!obj(v))return null;
    const out={};
    for(const k of permitted){if(!own(v,k))continue;const f=v[k];if(!Array.isArray(f)||!states.has(f[0]))return null;
      if(f[0]==='string'){
        if(f.length!==2||!modelFields.includes(k.split('.').pop())||modelValue(f[1])!==f[1])return null;
        out[k]=['string',f[1]];
      }else{if(f.length!==1)return null;out[k]=[f[0]];}
    }
    // An unrecognized path cannot be silently interpreted as missing evidence.
    if(Object.keys(v).length!==Object.keys(out).length)return null;
    return out;
  }
  function project(e,allowPseudo=false){
    const v=e?.historicalModelEvidence,kind=endpoint(e,allowPseudo);
    if(!kind||!obj(v)||v.schemaVersion!==1||v.source!=='bridge-pre-projection'||v.kind!==kind||!['inspected','body-unavailable','non-success','size-limit','already-filtered','unsupported-envelope'].includes(v.availability)||typeof v.truncated!=='boolean'||!Array.isArray(v.rows)||v.rows.length>MAX_ROWS)return null;
    const success=Number.isInteger(e.status)&&e.status>=200&&e.status<300;
    if(success===(v.availability==='non-success'))return null;
    if(v.availability==='inspected'){
      if(!Number.isSafeInteger(v.returnedRows)||v.returnedRows<0||v.returnedRows>1000000||v.rows.length!==Math.min(v.returnedRows,MAX_ROWS)||v.truncated!==(v.returnedRows>MAX_ROWS)||kind==='generation'&&v.returnedRows!==1)return null;
    }else if(v.returnedRows!==null||v.rows.length!==0||v.truncated!==(v.availability==='size-limit'))return null;
    const envelope=cleanFields(v.envelope);if(!envelope||v.availability!=='inspected'&&Object.keys(envelope).length)return null;
    const rows=[];
    for(const r of v.rows){
      if(!Array.isArray(r)||r.length!==5||(r[4]!==null&&typeof r[4]!=='boolean')||r[3]!==null&&timeValue(r[3])===null||!roles.has(r[1])||r[0]!==null&&!identity(r[0],allowPseudo))return null;
      const f=r[2]===null?null:cleanFields(r[2]);if(r[2]!==null&&!f||f===null&&(r[0]!==null||r[1]!=='unknown'||r[3]!==null||r[4]!==null))return null;
      rows.push([identity(r[0],allowPseudo),r[1],f,r[3],r[4]]);
    }
    return {schemaVersion:1,source:v.source,kind,availability:v.availability,returnedRows:v.returnedRows,truncated:v.truncated,rows,envelope};
  }
  function attach(e,value,tooLarge=false){try{const w=capture(e,value,tooLarge);if(w)e.historicalModelEvidence=w;}catch(_){/* Research never affects native delivery. */}}
  return {capture,project,attach,endpoint,identity,modelValue,MAX_TEXT,modelFields,identifierFields,containers};
})();

function applyNetworkPayloadPrivacy(event) {
  if (!event || event.type !== 'network') return { event, changed: false };
  let next = { ...event };
  let changed = false;
  if (next.historicalModelEvidence !== undefined) {
    const witness=SCIHistoricalModels.project(next);
    if(witness)next.historicalModelEvidence=witness;else delete next.historicalModelEvidence;
    changed=true;
  }
  if (next.nativeLorebookEvidence !== undefined) {
    const evidence=nativeLorebookWitness(next);
    if(evidence)next.nativeLorebookEvidence=evidence;else delete next.nativeLorebookEvidence;
    changed=true;
  }
  const lore = applyLorebookNetworkPrivacy(next);
  next = lore.event; changed ||= lore.changed;
  const url = lorebookUrlFromEvent(next);
  if (isLorebookApiUrl(url)) return { event: next, changed };
  const subtype = String(next.subtype || '');
  const requestLike = /(?:request|incomplete)$/.test(subtype);
  const responseLike = /response$/.test(subtype) || next.requestCombined === true;
  if (next.requestBody != null) {
    const before = next.requestBody;
    const after = sanitizeNetworkBodyByEndpoint(before, { url, role: 'request', status: next.status });
    if (after !== before) { next.requestBody = after; changed = true; }
  }
  if (next.body != null) {
    const role = requestLike && !/response$/.test(subtype) ? 'request' : 'response';
    const before = next.body;
    const after = sanitizeNetworkBodyByEndpoint(before, { url, role, status: next.status });
    if (after !== before) { next.body = after; changed = true; }
  }
  if(isNativeMessageRecordRoute(url)&&Array.isArray(next.signals)&&next.signals.length){next.signals=[];changed=true;}
  if (isNativeMemoryApiUrl(url)) {
    // Legacy extracted signals might contain private payload fragments.
    if (Array.isArray(next.signals) && next.signals.length) { next.signals = []; changed = true; }
    next.memoryPrivacy = { redacted: true, policy: 'native-memory-metadata-only' };
  }
  if (/\/multi_search\/?$/i.test(networkPathname(url))) {
    if (Array.isArray(next.signals) && next.signals.length) { next.signals = []; changed = true; }
    next.searchPrivacy={redacted:true,policy:SCI_NATIVE_SETTINGS.route(url)==='typesense'?'public-search-bounded-v1':'typesense-metadata-only',...(next.body?._inspectorPrivacy?.policy==='typesense-metadata-only'||next.requestBody?._inspectorPrivacy?.policy==='typesense-metadata-only'?{historicalMetadataOnly:true}:{})};
  }
  if (isRulebookApiUrl(url)) {
    next.rulebookPrivacy = { redacted: true, policy: 'authored-text-metadata-only' };
    // Pre-migration signals may have captured values from private rule fields.
    if (Array.isArray(next.signals) && next.signals.length) {
      next.signals = next.signals.filter(s => /(?:^|\.)(?:is_nsfw|model|engine|provider|status|version)$/.test(String(s?.path || '')) && (typeof s?.value === 'number' || typeof s?.value === 'boolean'));
      changed = true;
    }
  }
  return { event: next, changed };
}

function sanitizeDeep(value, depth = 0, seen = new WeakSet(), parentKey = "") {
  if (depth > 10) return '[MAX_DEPTH]';
  if (value == null || ['number','boolean'].includes(typeof value)) return value;
  if (typeof value === 'string') return redactString(value);
  if (Array.isArray(value)) return value.slice(0, 1000).map(v => sanitizeDeep(v, depth + 1, seen, parentKey));
  if (typeof value === 'object') {
    if (seen.has(value)) return '[CIRCULAR]';
    seen.add(value);
    const out = {};
    let n = 0;
    for (const [k, v] of Object.entries(value)) {
      if(/sct_install_[A-Za-z0-9_-]{43}/.test(k))continue;
      if (n++ > 1500) { out.__truncated__ = true; break; }
      out[k] = parentKey === 'pageStartupSessions' && k === 'sessions' && typeof v === 'number' ? v : isSecretKey(k) && !SCI_NATIVE_SETTINGS.technicalMetric(k,v) ? '[REDACTED]' : (/^(?:locationHash|urlHash|fragment)$/i.test(k) || (k==='hash' && typeof v==='string' && v.startsWith('#'))) ? '[REDACTED_FRAGMENT]' : /^(?:search|queryString)$/i.test(k) && typeof v === 'string' ? inspectorSafeUrl(v) : sanitizeDeep(v, depth + 1, seen, k);
    }
    return out;
  }
  return String(value);
}

function extractSignals(value, path = '$', depth = 0, out = []) {
  if (depth > 10 || out.length >= 150 || value == null) return out;
  if (Array.isArray(value)) {
    for (let i = 0; i < Math.min(value.length, 200); i++) extractSignals(value[i], `${path}[${i}]`, depth + 1, out);
    return out;
  }
  if (typeof value !== 'object') return out;
  for (const [k, v] of Object.entries(value)) {
    if (out.length >= 150) break;
    const p = `${path}.${k}`;
    if (SIGNAL_KEY_RE.test(k) && !isSecretKey(k) && (v == null || ['string','number','boolean'].includes(typeof v))) out.push({ path: p, value: sanitizeDeep(v) });
    extractSignals(v, p, depth + 1, out);
  }
  return out;
}

function quotaStateProjection(v, prior=null){
  const out={}, valid=!!v&&typeof v==='object'&&!Array.isArray(v);
  const counts={acceptedFields:0,unsupportedFields:0,invalidFields:0,nullFields:0,normalizedFields:0,invalidEnvelope:valid?0:1};
  const own=(obj,k)=>Object.prototype.hasOwnProperty.call(obj,k);
  const number=v=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0;
  const nums=['retainedGenerationCount','observed24hCount','estimatedCycleCount','quotaCeiling','initialRestrictionAt','latestRestrictionAt','estimatedDeadline','firstRecoveryAt','sustainedRecoveryAt','prunedCount','deduplicatedCount','storageErrors','renderedCount','renderedCeiling'];
  const enums={tier:['free','get-a-taste','true-supporter','all-in','unknown'],coverage:['complete','partial','unknown'],restrictionState:['available','restricted','partial-recovery','awaiting-confirmation','unknown'],classification:['suspected-quota','temporary','unknown','none'],transitionReason:['new-cycle','initial-restriction','repeat-restriction','partial-recovery','sustained-recovery','estimate-expired','restored','migration','storage-error','generation','tier-change','unknown','partial-recovery-restricted','observed-recovery','full-observed-allowance','restriction-after-sustained-recovery','legacy-incomplete-cycle-evidence','manual-estimate-reset','observation-checkpoint'],displayState:['count','estimate-active','estimate-passed','restricted','unknown'],renderedState:['count','estimate-active','estimate-passed','restricted','unknown']};
  const known=new Set([...nums,...Object.keys(enums),'countdownVisible','cycleRef']);
  if(valid){
    for(const k of Object.keys(v)){if(!known.has(k)){counts.unsupportedFields++;continue;}const raw=v[k];if(raw==null){counts.nullFields++;continue;}let x=raw;
      if(k==='tier'){const aliases={paid_minimal:'get-a-taste',paid_basic:'true-supporter',paid_premium:'all-in',Free:'free'};if(typeof x==='string'&&own(aliases,x))x=aliases[x];}
      if(k==='classification'&&x==='unknown-rate-limit')x='unknown';
      if(k==='restrictionState'){
        if(x==='unrestricted')x='available';
        if(x==='recovering'){
          const sustained=number(v.sustainedRecoveryAt)&&v.sustainedRecoveryAt>0&&(!number(v.initialRestrictionAt)||v.sustainedRecoveryAt>=v.initialRestrictionAt)&&(!number(v.firstRecoveryAt)||v.sustainedRecoveryAt>=v.firstRecoveryAt)&&(!number(v.latestRestrictionAt)||v.sustainedRecoveryAt>=v.latestRestrictionAt);
          x=sustained?'available':(v.displayState==='estimate-passed'||v.transitionReason==='estimate-expired')?'awaiting-confirmation':'partial-recovery';
        }
      }
      const ok=nums.includes(k)?number(x):own(enums,k)?enums[k].includes(x):k==='countdownVisible'?typeof x==='boolean':typeof x==='string'&&/^qc-[a-f0-9]{16,64}$/.test(x);
      if(!ok){counts.invalidFields++;continue;}out[k]=x;counts.acceptedFields++;if(x!==raw)counts.normalizedFields++;
    }
  }
  // Preserve original capture diagnostics through storage, compact projection and export.
  // Older records have no capture counters; previously discarded values cannot be recovered.
  const hasPrior=prior&&typeof prior==='object'&&prior.version===1;
  if(hasPrior){for(const k of ['unsupportedFields','invalidFields','nullFields','normalizedFields','invalidEnvelope'])if(number(prior[k]))counts[k]=Math.min(Number.MAX_SAFE_INTEGER,counts[k]+prior[k]);}
  return {state:out,validation:{version:1,captureValidationKnown:hasPrior?prior.captureValidationKnown===true: false,...counts}};
}
function quotaWitnessProjection(e){
  const p=quotaStateProjection(e.quotaState,e.quotaProjection);
  return {...e,quotaState:p.state,quotaProjection:p.validation};
}
function enrichEvent(event) {
  if(SCI_SCANNER.isEvent(event))event=SCI_SCANNER.safeEvent(event);
  if(event.type==='counter-maintenance')return SCI_MAINTENANCE.retainedProjection(event);
  if(event.type==='research'&&['quota-state-observed','quota-ui-observed'].includes(event.subtype))event=quotaWitnessProjection(event);
  let safe = SCI_NATIVE_SETTINGS.sanitizeEvent(event,sanitizeDeep);
  if(safe.type==='network'){
    // Derive the witness before the endpoint-specific privacy projection.
    // No extra response reading or request, and no new event is emitted.
    // The historical witness is validated below; it cannot be reconstructed
    // from previously sanitized history bodies.
    delete safe.nativeLorebookEvidence;
    const evidence=nativeLorebookWitness(safe,true);
    if(evidence)safe.nativeLorebookEvidence=evidence;
  }
  safe = applyStateSnapshotPrivacy(safe).event;
  safe = applyNetworkPayloadPrivacy(safe).event;
  safe = applyNetworkIdentifierPrivacy(safe).event;
  const signals = extractSignals(safe);
  if (signals.length) safe.signals = signals;
  if (safe.type === 'network') {
    const endpointUrl = safe.finalUrl || safe.responseUrl || safe.requestedUrl || safe.url;
    if (typeof endpointUrl === 'string' && endpointUrl) {
      try {
        const u = new URL(endpointUrl);
        safe.networkMeta = {
          host: u.host,
          pathname: u.pathname,
          endpoint: `${u.origin}${u.pathname}`,
          thirdParty: !(u.hostname === 'spicychat.ai' || u.hostname.endsWith('.spicychat.ai') || u.hostname === 'nd-api.com' || u.hostname.endsWith('.nd-api.com'))
        };
      } catch (_) {}
    }
    if (/response$/.test(safe.subtype || '')) {
      try {
        const bodyText = JSON.stringify(safe.body ?? '');
        const code = safe.body?.errorCode || safe.body?.error?.code || safe.body?.code || null;
        if (code != null) safe.errorCode = String(code).slice(0, 120);
        safe.authInvalidToken = safe.status === 401 && (safe.errorCode === 'SC-001-6004' || /invalid or expired token/i.test(bodyText));
      } catch (_) {
        safe.authInvalidToken = false;
      }
    }
  }
  return safe;
}

function openDb() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    let abandoned=false;
    req.onupgradeneeded = event => {
      if(abandoned){req.transaction.abort();return;}
      const db = req.result;
      if (!db.objectStoreNames.contains(RETENTION_STORE)) {
        const accounting=db.createObjectStore(RETENTION_STORE);
        accounting.put(newRetentionAccounting(event.oldVersion===0),RETENTION_KEY);
      }
      let store;
      if (!db.objectStoreNames.contains(STORE)) {
        store = db.createObjectStore(STORE, { keyPath: 'id', autoIncrement: true });
        store.createIndex('ts', 'ts');
        store.createIndex('type', 'type');
        store.createIndex('pageId', 'pageId');
      } else {
        store = req.transaction.objectStore(STORE);
      }
      if (!store.indexNames.contains('responseFingerprint')) store.createIndex('responseFingerprint', 'responseFingerprint', { unique: false });
    };
    req.onsuccess = () => {
      const db = req.result;
      if(abandoned){db.close();return;}
      db.onversionchange = () => {
        try { db.close(); } catch (_) {}
        dbPromise = null;
      };
      resolve(db);
    };
    req.onerror = () => {
      if(!abandoned){dbPromise=null;reject(req.error);}
    };
    req.onblocked = () => {abandoned=true;dbPromise=null;reject(new Error('Inspector database upgrade blocked by an older page; close Inspector pages and retry.'));};
  });
  return dbPromise;
}

async function addEvents(events) {
  const settings = await getSettings();
  const incoming = (Array.isArray(events) ? events : [events])
    .filter(Boolean)
    .filter(event => settings.recording || event.type === 'marker' || event.type === 'marker-context' || event.pinned === true);
  if (!incoming.length) return 0;

  const safeEvents = incoming.map(enrichEvent).filter(Boolean);
  if(!safeEvents.length)return 0;
  const db = await openDb();
  let committedCount=0;
  await new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    const store = tx.objectStore(STORE);
    const dedupeIndex = store.indexNames.contains('responseFingerprint') ? store.index('responseFingerprint') : null;
    let index = 0;

    const next = () => {
      if (index >= safeEvents.length) return;
      const safeEvent = safeEvents[index++];
      const addNow = () => {
        try { const req=store.add(safeEvent);req.onsuccess=()=>{committedCount++;}; } catch (_) {}
        next();
      };
      const endpointForDedupe = safeEvent.networkMeta?.endpoint || safeEvent.finalUrl || safeEvent.requestedUrl || safeEvent.url || '';
      const preserveFullChatBody = /(^|\/)chat$/i.test(String(endpointForDedupe)) || !!SCI_NATIVE_SETTINGS.route(safeEvent.finalUrl||safeEvent.requestedUrl||safeEvent.url||endpointForDedupe);
      if (!preserveFullChatBody && dedupeIndex && safeEvent.type === 'network' && /response$/.test(safeEvent.subtype || '') && safeEvent.responseFingerprint && safeEvent.body != null) {
        const req = dedupeIndex.get(safeEvent.responseFingerprint);
        req.onsuccess = () => {
          const prior = req.result;
          if (prior?.id && prior.body != null && !prior.body?.__duplicate_body__) {
            safeEvent.body = { __duplicate_body__: true, fingerprint: safeEvent.responseFingerprint };
            safeEvent.bodyDuplicateOf = prior.id;
          }
          addNow();
        };
        req.onerror = ev => { try { ev.preventDefault(); ev.stopPropagation(); } catch (_) {} addNow(); };
      } else addNow();
    };

    next();
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error('Inspector event batch transaction aborted.'));
  });

  eventsSinceCleanup += committedCount;
  const now = Date.now();
  if (eventsSinceCleanup >= 250 || now - lastCleanupAt >= 60000) {
    eventsSinceCleanup = 0;
    lastCleanupAt = now;
    // Multiple active tabs can cross the cleanup threshold while an earlier
    // cleanup is still scanning IndexedDB. Never start competing prune passes.
    if (Number.isSafeInteger(settings.maxEvents) && settings.maxEvents > 0) runCleanupSingleFlight(settings.maxEvents);
  }
  return committedCount;
}

async function addEvent(event) {
  return addEvents([event]);
}

function runCleanupSingleFlight(maxEvents) {
  if (cleanupInFlight) return cleanupInFlight;
  const pending = Promise.resolve().then(() => cleanupOldEvents(maxEvents));
  // Cleanup is best-effort and must never block event persistence. Preserve
  // the existing failure behavior while preventing simultaneous prune cursors.
  cleanupInFlight = pending.catch(() => {}).finally(() => {
    cleanupInFlight = null;
  });
  return cleanupInFlight;
}

async function cleanupOldEvents(maxEvents) {
  if(!Number.isSafeInteger(maxEvents)||maxEvents<=0)return;
  const db=await openDb();
  // Count, deletion and accounting share one write transaction. A failed or
  // aborted prune cannot advance the ledger, and clear cannot interleave.
  await new Promise((resolve,reject)=>{
    const tx=db.transaction([STORE,RETENTION_STORE],'readwrite');
    const store=tx.objectStore(STORE), accounting=tx.objectStore(RETENTION_STORE);
    const count=store.count();
    count.onsuccess=()=>{
      const toDelete=count.result-maxEvents;
      if(toDelete<=0)return;
      const read=accounting.get(RETENTION_KEY);
      read.onsuccess=()=>{
        const prior=validRetentionAccounting(read.result)?read.result:newRetentionAccounting(false);
        let deleted=0;
        const req=store.openCursor();
        const finish=()=>{
          if(!deleted)return;
          const total=prior.prunedEvents+deleted;
          if(!Number.isSafeInteger(total)){tx.abort();return;}
          accounting.put({...prior,prunedEvents:total,lastPrunedAt:Math.max(Date.now(),prior.trackingStartedAt,prior.lastPrunedAt??0)},RETENTION_KEY);
        };
        req.onsuccess=()=>{
          const cursor=req.result;
          if(!cursor||deleted>=toDelete){finish();return;}
          const e=cursor.value||{};
          if(e.type==='marker'||e.pinned===true||(e.type==='state'&&e.reason==='marker')){cursor.continue();return;}
          const removal=cursor.delete();
          removal.onsuccess=()=>{deleted++;if(deleted>=toDelete)finish();else cursor.continue();};
        };
      };
    };
    tx.oncomplete=resolve;
    tx.onerror=tx.onabort=()=>reject(tx.error||new Error('Inspector retention transaction aborted.'));
  });
}

async function getEvents(limit = 2000) {
  const db = await openDb();
  const items = await new Promise((resolve, reject) => {
    const out = [];
    const tx = db.transaction(STORE, 'readonly');
    const idx = tx.objectStore(STORE).index('ts');
    const req = idx.openCursor(null, 'prev');
    req.onsuccess = () => {
      const cursor = req.result;
      if (!cursor || out.length >= limit) return;
      out.push(applyNetworkIdentifierPrivacy(applyNetworkPayloadPrivacy(cursor.value).event).event); cursor.continue();
    };
    tx.oncomplete = () => resolve(out.reverse());
    tx.onerror = () => reject(tx.error);
  });
  return items;
}

async function getEventCount() {
  const db = await openDb();
  const total = await new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readonly');
    const req = tx.objectStore(STORE).count();
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return total;
}

async function clearEvents() {
  const db = await openDb();
  await new Promise((resolve, reject) => {
    const tx = db.transaction([STORE,RETENTION_STORE], 'readwrite');
    tx.objectStore(STORE).clear();
    tx.objectStore(RETENTION_STORE).put(newRetentionAccounting(true),RETENTION_KEY);
    tx.oncomplete = resolve;
    tx.onerror = tx.onabort = () => reject(tx.error||new Error('Inspector clear transaction aborted.'));
  });
  eventsSinceCleanup = 0;
  lastCleanupAt = Date.now();
}

async function migrateExistingEvents() {
  const state = await chrome.storage.local.get(MIGRATION_KEY);
  if (state[MIGRATION_KEY]) return;
  const db = await openDb();
  await new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    const store = tx.objectStore(STORE);
    const req = store.openCursor();
    req.onsuccess = () => {
      const cursor = req.result;
      if (!cursor) return;
      const safe = enrichEvent(cursor.value);
      safe.id = cursor.value.id;
      cursor.update(safe);
      cursor.continue();
    };
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
  });
  await chrome.storage.local.set({ [MIGRATION_KEY]: true });
}


async function migrateExistingLorebookPrivacy() {
  const state = await chrome.storage.local.get(LOREBOOK_PRIVACY_MIGRATION_KEY);
  if (state[LOREBOOK_PRIVACY_MIGRATION_KEY]) return;
  const db = await openDb();
  let scanned = 0, updated = 0;
  await new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    const store = tx.objectStore(STORE);
    const req = store.openCursor();
    req.onsuccess = () => {
      const cursor = req.result;
      if (!cursor) return;
      scanned++;
      const raw = cursor.value;
      const applied = applyLorebookNetworkPrivacy(raw);
      if (applied.changed) {
        applied.event.id = raw.id;
        cursor.update(applied.event);
        updated++;
      }
      cursor.continue();
    };
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
  });
  await chrome.storage.local.set({
    [LOREBOOK_PRIVACY_MIGRATION_KEY]: { completedAt: Date.now(), scanned, updated }
  });
}

async function migrateExistingStateSnapshotPrivacy() {
  const state = await chrome.storage.local.get(STATE_SNAPSHOT_PRIVACY_MIGRATION_KEY);
  if (state[STATE_SNAPSHOT_PRIVACY_MIGRATION_KEY]) return;
  const db = await openDb();
  let scanned = 0, updated = 0;
  await new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    const store = tx.objectStore(STORE);
    const source = store.indexNames.contains('type') ? store.index('type') : store;
    const req = store.indexNames.contains('type') ? source.openCursor(IDBKeyRange.only('state')) : source.openCursor();
    req.onsuccess = () => {
      const cursor = req.result;
      if (!cursor) return;
      const raw = cursor.value;
      if (!store.indexNames.contains('type') && raw?.type !== 'state') { cursor.continue(); return; }
      scanned++;
      const applied = applyStateSnapshotPrivacy(raw);
      if (applied.changed) {
        applied.event.id = raw.id;
        cursor.update(applied.event);
        updated++;
      }
      cursor.continue();
    };
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
  });
  await chrome.storage.local.set({
    [STATE_SNAPSHOT_PRIVACY_MIGRATION_KEY]: { completedAt: Date.now(), scanned, updated }
  });
}


async function migrateExistingDomTextPrivacy() {
  const state = await chrome.storage.local.get(DOM_TEXT_PRIVACY_MIGRATION_KEY);
  if (state[DOM_TEXT_PRIVACY_MIGRATION_KEY]) return;
  const db = await openDb();
  let scanned = 0, updated = 0;
  await new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    const store = tx.objectStore(STORE);
    const source = store.indexNames.contains('type') ? store.index('type') : store;
    const req = store.indexNames.contains('type') ? source.openCursor(IDBKeyRange.only('dom')) : source.openCursor();
    req.onsuccess = () => {
      const cursor = req.result;
      if (!cursor) return;
      const raw = cursor.value;
      if (!store.indexNames.contains('type') && raw?.type !== 'dom') { cursor.continue(); return; }
      scanned++;
      const applied = applyDomMutationTextPrivacy(raw);
      if (applied.changed) {
        applied.event.id = raw.id;
        cursor.update(applied.event);
        updated++;
      }
      cursor.continue();
    };
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
  });
  await chrome.storage.local.set({ [DOM_TEXT_PRIVACY_MIGRATION_KEY]: { completedAt: Date.now(), scanned, updated } });
}


// Scrub persistent user/device identifiers from existing stored network records.
// This is a separate, one-time migration: older network migrations may have
// completed before SpicyChat introduced x-guest-userid in request headers.
function applyNetworkIdentifierPrivacy(event) {
  if (!event || event.type !== 'network') return { event, changed: false };
  let changed = false;
  const visit = (value, depth = 0) => {
    if (depth > 16 || value == null) return value;
    if (typeof value === 'string') {
      const next = redactString(value);
      if (next !== value) changed = true;
      return next;
    }
    if (typeof value !== 'object') return value;
    if (Array.isArray(value)) {
      let next = null;
      for (let i = 0; i < value.length; i++) {
        const item = visit(value[i], depth + 1);
        if (item !== value[i]) { if (!next) next = value.slice(); next[i] = item; }
      }
      return next || value;
    }
    let next = null;
    for (const [key, item] of Object.entries(value)) {
      const cleaned = isPrivateIdentifierKey(key) ? '[REDACTED]' : visit(item, depth + 1);
      if (cleaned !== item) { if (!next) next = { ...value }; next[key] = cleaned; changed = true; }
    }
    return next || value;
  };
  const safe = visit(event);
  return { event: safe, changed };
}

async function migrateExistingRequestIdentifierPrivacy() {
  const state = await chrome.storage.local.get(REQUEST_IDENTIFIER_PRIVACY_MIGRATION_KEY);
  if (state[REQUEST_IDENTIFIER_PRIVACY_MIGRATION_KEY]) return;
  const db = await openDb();
  let scanned = 0, updated = 0;
  await new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    const store = tx.objectStore(STORE);
    const indexed = store.indexNames.contains('type');
    const source = indexed ? store.index('type') : store;
    const req = indexed ? source.openCursor(IDBKeyRange.only('network')) : source.openCursor();
    req.onsuccess = () => {
      const cursor = req.result;
      if (!cursor) return;
      const raw = cursor.value;
      if (!indexed && raw?.type !== 'network') { cursor.continue(); return; }
      scanned++;
      const applied = applyNetworkIdentifierPrivacy(raw);
      if (applied.changed) {
        applied.event.id = raw.id;
        cursor.update(applied.event);
        updated++;
      }
      cursor.continue();
    };
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
  });
  await chrome.storage.local.set({ [REQUEST_IDENTIFIER_PRIVACY_MIGRATION_KEY]: { completedAt: Date.now(), scanned, updated } });
}


// Change only affected URL-bearing values. Unlike the bounded capture sanitizer,
// the historical migration must not shorten unrelated arrays or body objects.
function applyStoredUrlPrivacy(event) {
  let changed = false;
  const visit = (value, key = '', depth = 0) => {
    if (depth > 22 || value == null) return value;
    if (typeof value === 'string') {
      const next = (/^(?:locationHash|urlHash|fragment)$/i.test(key) || (key==='hash' && value.startsWith('#'))) ? (value ? '[REDACTED_FRAGMENT]' : value)
        : /^(?:search|queryString)$/i.test(key) ? inspectorSafeUrl(value)
        : /https?:\/\//i.test(value) || (/^(?:url|href|referrer|referer|requestedUrl|finalUrl|responseUrl|pageUrl|location)$/i.test(key) && /[?#]/.test(value))
          ? inspectorRedactUrlsInText(value) : value;
      if (next !== value) changed = true;
      return next;
    }
    if (typeof value !== 'object') return value;
    if (Array.isArray(value)) {
      let out = null;
      for (let i = 0; i < value.length; i++) {
        const next = visit(value[i], key, depth + 1);
        if (next !== value[i]) { if (!out) out = value.slice(); out[i] = next; }
      }
      return out || value;
    }
    let out = null;
    for (const [name, item] of Object.entries(value)) {
      const next = visit(item, name, depth + 1);
      if (next !== item) { if (!out) out = {...value}; out[name] = next; }
    }
    return out || value;
  };
  const safe = visit(event);
  return { event: safe, changed };
}
let urlPrivacyMigrationPromise = null;

// Apply the same privacy rule to historical lifecycle, error, network and
// performance events, not only to newly recorded requests. Small transactions
// yield between batches so a large old recording cannot hold a long DB write.
async function migrateExistingUrlPrivacy() {
  if (urlPrivacyMigrationPromise) return urlPrivacyMigrationPromise;
  urlPrivacyMigrationPromise = runExistingUrlPrivacyMigration().finally(() => { urlPrivacyMigrationPromise = null; });
  return urlPrivacyMigrationPromise;
}
async function runExistingUrlPrivacyMigration() {
  const state = await chrome.storage.local.get(URL_PRIVACY_MIGRATION_KEY);
  if (state[URL_PRIVACY_MIGRATION_KEY]?.completedAt) return;
  const checkpoint = state[URL_PRIVACY_MIGRATION_KEY] || {};
  const db = await openDb();
  let lastId = checkpoint.lastId ?? null, scanned = Number(checkpoint.scanned || 0),
    updated = Number(checkpoint.updated || 0), done = false, batches = 0;
  while (!done) {
    const batch = await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      const store = tx.objectStore(STORE);
      const range = lastId == null ? undefined : IDBKeyRange.lowerBound(lastId, true);
      const req = store.openCursor(range);
      let count = 0, nextId = lastId, changed = 0, exhausted = false;
      req.onsuccess = () => {
        const cursor = req.result;
        if (!cursor) { exhausted = true; return; }
        const raw = cursor.value;
        nextId = cursor.primaryKey;
        count++;
        // Old query-bearing fields are sanitized recursively; body privacy
        // remains owned by the existing endpoint-specific migration.
        const result = applyStoredUrlPrivacy(raw);
        if (result.changed) {
          result.event.id = raw.id;
          cursor.update(result.event);
          changed++;
        }
        if (count < 200) cursor.continue();
      };
      tx.oncomplete = () => resolve({count, nextId, changed, exhausted});
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error || new Error('URL privacy migration aborted'));
    });
    scanned += batch.count;
    updated += batch.changed;
    lastId = batch.nextId;
    done = batch.exhausted || batch.count < 200;
    if (!done && ++batches % 10 === 0) {
      await chrome.storage.local.set({[URL_PRIVACY_MIGRATION_KEY]: {lastId, scanned, updated}});
    }
    if (!done) await new Promise(resolve => setTimeout(resolve, 25));
  }
  await chrome.storage.local.set({[URL_PRIVACY_MIGRATION_KEY]: {completedAt:Date.now(), scanned, updated}});
}

// Independent migration; do not reuse the previous network migration key.
// This runs on stored network rows in chunks using IndexedDB cursors and leaves
// original IDs, HTTP status and timing fields intact.
async function migrateExistingNativeMemoryPrivacy() {
  const state = await chrome.storage.local.get(NATIVE_MEMORY_PRIVACY_MIGRATION_KEY);
  if (state[NATIVE_MEMORY_PRIVACY_MIGRATION_KEY]) return;
  const db = await openDb();
  let scanned = 0, updated = 0;
  await new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    const store = tx.objectStore(STORE);
    const indexed = store.indexNames.contains('type');
    const source = indexed ? store.index('type') : store;
    const req = indexed ? source.openCursor(IDBKeyRange.only('network')) : source.openCursor();
    req.onsuccess = () => {
      const cursor = req.result;
      if (!cursor) return;
      const raw = cursor.value;
      if (raw?.type === 'network' && isNativeMemoryApiUrl(lorebookUrlFromEvent(raw))) {
        scanned++;
        const applied = applyNetworkPayloadPrivacy(raw);
        if (applied.changed || !raw.memoryPrivacy?.redacted) {
          applied.event.id = raw.id;
          cursor.update(applied.event);
          updated++;
        }
      }
      cursor.continue();
    };
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
  });
  await chrome.storage.local.set({ [NATIVE_MEMORY_PRIVACY_MIGRATION_KEY]: { completedAt: Date.now(), scanned, updated } });
}

async function migrateExistingFavoritesSearchPrivacy() {
  const state=await chrome.storage.local.get(FAVORITES_SEARCH_PRIVACY_MIGRATION_KEY);
  if(state[FAVORITES_SEARCH_PRIVACY_MIGRATION_KEY])return;
  const db=await openDb();let scanned=0,updated=0;
  await new Promise((resolve,reject)=>{
    const tx=db.transaction(STORE,'readwrite'),store=tx.objectStore(STORE);
    const hasIndex=store.indexNames.contains('type');
    const req=hasIndex?store.index('type').openCursor(IDBKeyRange.only('network')):store.openCursor();
    req.onsuccess=()=>{
      const cursor=req.result;if(!cursor)return;
      const raw=cursor.value;
      if(raw?.type==='network' && /\/multi_search\/?$/i.test(networkPathname(lorebookUrlFromEvent(raw)))) {
        scanned++;
        const applied=applyNetworkPayloadPrivacy(raw);
        if(applied.changed){applied.event.id=raw.id;cursor.update(applied.event);updated++;}
      }
      cursor.continue();
    };
    tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);
  });
  await chrome.storage.local.set({[FAVORITES_SEARCH_PRIVACY_MIGRATION_KEY]:{completedAt:Date.now(),scanned,updated}});
}

async function migrateExistingNetworkPrivacy() {
  const state = await chrome.storage.local.get(NETWORK_PRIVACY_MIGRATION_KEY);
  if (state[NETWORK_PRIVACY_MIGRATION_KEY]) return;
  const db = await openDb();
  let scanned = 0, updated = 0;
  await new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    const store = tx.objectStore(STORE);
    const source = store.indexNames.contains('type') ? store.index('type') : store;
    const req = store.indexNames.contains('type') ? source.openCursor(IDBKeyRange.only('network')) : source.openCursor();
    req.onsuccess = () => {
      const cursor = req.result;
      if (!cursor) return;
      const raw = cursor.value;
      if (!store.indexNames.contains('type') && raw?.type !== 'network') { cursor.continue(); return; }
      scanned++;
      const applied = applyNetworkPayloadPrivacy(raw);
      if (applied.changed) {
        applied.event.id = raw.id;
        cursor.update(applied.event);
        updated++;
      }
      cursor.continue();
    };
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
  });
  await chrome.storage.local.set({ [NETWORK_PRIVACY_MIGRATION_KEY]: { completedAt: Date.now(), scanned, updated } });
}

function compactMarkerBody(value, maxChars = 12000) {
  if (value == null) return value;
  try {
    const text = JSON.stringify(value);
    if (text.length <= maxChars) return value;
    return { __marker_preview__: true, __originalChars__: text.length, preview: text.slice(0, maxChars) };
  } catch (_) {
    const text = String(value);
    return text.length <= maxChars ? text : `${text.slice(0, maxChars)}...[TRUNCATED]`;
  }
}

function compactContextEvent(e) {
  const out = { id: e.id, ts: e.ts, type: e.type, subtype: e.subtype || null, url: e.url || null };
  if (e.type === 'network') {
    const endpoint = e.networkMeta?.endpoint || e.finalUrl || e.requestedUrl || e.url || null;
    Object.assign(out, { method: e.method || null, endpoint, status: e.status ?? null, durationMs: e.durationMs ?? null, requestId: e.requestId || null, responseFingerprint: e.responseFingerprint || null, requestFingerprint: e.requestFingerprint || null, signals: (e.signals || []).slice(0, 30) });
    if (/(^|\/)chat$/i.test(String(endpoint || '')) && e.body != null) out.body = compactMarkerBody(e.body);
  } else if (e.type === 'performance') Object.assign(out, { durationMs: e.durationMs ?? null, name: e.name || null, thirdParty: e.thirdParty ?? null });
  else if (e.type === 'storage') Object.assign(out, { key: e.key || null, writes: e.writes || null, valueLength: e.valueLength || e.lastValueLength || null });
  else if (e.type === 'error') Object.assign(out, { message: e.message || null, reason: e.reason || null, resourceUrl: e.resourceUrl || null, likelyNonCriticalTracker: !!e.likelyNonCriticalTracker });
  else if (e.type === 'lifecycle') Object.assign(out, { kind: e.kind || null, from: e.from || null, to: e.to || null, visibilityState: e.visibilityState || null });
  return out;
}

async function attachRecentMarkerContext(event, tabId) {
  const recent = await getEvents(1000);
  const cutoff = (event.ts || Date.now()) - 90000;
  const context = recent.filter(e => e.tabId === tabId && e.ts >= cutoff && e.ts <= (event.ts || Date.now()) && e.type !== 'dom').slice(-50).map(compactContextEvent);
  return { ...event, pinned: true, recentContext: context };
}

async function getSettings() {
  if (settingsCache) return settingsCache;
  if (settingsCachePromise) return settingsCachePromise;
  settingsCachePromise = chrome.storage.local.get(SETTINGS_KEY)
    .then(obj => {
      settingsCache = normalizeRetention({ ...DEFAULT_SETTINGS, ...(obj[SETTINGS_KEY] || {}) });
      return settingsCache;
    })
    .finally(() => { settingsCachePromise = null; });
  return settingsCachePromise;
}
// Serialize settings changes so an ordinary toggle cannot overwrite an SCT
// recording started in another extension page at the same time.
let settingsWriteTail = Promise.resolve();
function setSettings(patch) {
  const task = settingsWriteTail.then(async () => {
    const current = await getSettings();
    const next = { ...current, ...patch };
    if (Object.hasOwn(patch,"maxEvents")) { if (patch.maxEvents !== null && ![100000,250000,500000,1000000,2000000,5000000].includes(patch.maxEvents)) throw Error("Invalid retention limit"); next.retentionExplicit = true; }
    await chrome.storage.local.set({ [SETTINGS_KEY]: next });
    settingsCache = next;
    return next;
  });
  settingsWriteTail = task.catch(() => {});
  return task;
}

if (chrome.storage?.onChanged) {
  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName !== 'local' || !changes?.[SETTINGS_KEY]) return;
    const next = changes[SETTINGS_KEY].newValue || {};
    settingsCache = normalizeRetention({ ...DEFAULT_SETTINGS, ...next });
    settingsCachePromise = null;
  });
}

async function sendToActiveTab(command, payload = {}) {
  const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
  const tab = tabs[0];
  if (!tab?.id) throw new Error('No active tab.');
  // Only the on-demand Inspector build check relays authoritative settings.
  // This lets callback-limited iOS content scripts recover without granting
  // any extra permissions or changing the persisted recording preference.
  const checkedPayload = command === 'inspector-build-status' ?
    { ...payload, verifiedSettings: await getSettings() } : payload;
  return chrome.tabs.sendMessage(tab.id, { type: 'SCI_COMMAND', command, payload: checkedPayload });
}

function normalizeRetention(settings) {
  return {...settings,maxEvents:settings.retentionExplicit===true && [100000,250000,500000,1000000,2000000,5000000].includes(settings.maxEvents)?settings.maxEvents:null};
}
async function migrateSettingsFor004() {
  // Legacy caps are normalized on every read; no database deletion or rewrite.
}

chrome.runtime.onInstalled.addListener(() => { migrateExistingEvents().catch(() => {}); migrateExistingLorebookPrivacy().catch(() => {}); migrateExistingStateSnapshotPrivacy().catch(() => {}); migrateExistingDomTextPrivacy().catch(() => {}); migrateExistingNetworkPrivacy().catch(() => {}); migrateExistingRequestIdentifierPrivacy().catch(() => {}); migrateExistingNativeMemoryPrivacy().catch(() => {}); migrateExistingUrlPrivacy().catch(() => {}); migrateExistingFavoritesSearchPrivacy().catch(() => {}); migrateSettingsFor004().catch(() => {}); });
migrateExistingEvents().catch(() => {});
migrateExistingLorebookPrivacy().catch(() => {});
migrateExistingStateSnapshotPrivacy().catch(() => {});
migrateExistingDomTextPrivacy().catch(() => {});
migrateExistingNetworkPrivacy().catch(() => {}); migrateExistingRequestIdentifierPrivacy().catch(() => {}); migrateExistingNativeMemoryPrivacy().catch(() => {}); migrateExistingUrlPrivacy().catch(() => {}); migrateExistingFavoritesSearchPrivacy().catch(() => {});
migrateSettingsFor004().catch(() => {});

if(chrome.tabs?.onUpdated)chrome.tabs.onUpdated.addListener((tabId,change,tab)=>{
  if(typeof change.discarded!=='boolean')return;
  try{const u=new URL(tab.url||'');if(u.protocol!=='https:'||!/(^|\.)spicychat\.ai$/.test(u.hostname))return;}catch(_){return;}
  addEvent({type:'lifecycle',subtype:'browser-discard-state',ts:Date.now(),tabId,wasDiscarded:change.discarded,receiverProducerVersion:RECEIVER_VERSION,receiverProducerBuild:RECEIVER_BUILD,installedVersionAtReceipt:chrome.runtime.getManifest().version}).catch(()=>{});
});
if (chrome.tabs?.onRemoved) chrome.tabs.onRemoved.addListener(tabId => { tabPageRoles.delete(tabId); });

async function prepareIncomingEvent(rawEvent, sender) {
  const tabId = sender.tab?.id ?? null;
  if(rawEvent?.type==='counter-maintenance'){
    // Revalidate at the worker boundary. No arbitrary envelope metadata, URLs,
    // internal browser document ID or pinning flags survive this projection.
    if(!Number.isSafeInteger(tabId)||tabId<0||sender.frameId!==0)return null;
    try{const u=new URL(sender.url||sender.tab?.url||'');if(u.protocol!=='https:'||!/(^|\.)spicychat\.ai$/.test(u.hostname))return null;}catch(_){return null;}
    const safe=SCI_MAINTENANCE.retainedProjection({type:rawEvent.type,subtype:rawEvent.subtype,ts:rawEvent.ts,pageId:rawEvent.pageId,tabId,receivedAt:Date.now(),maintenanceEvidence:rawEvent.maintenanceEvidence});
    return safe?.pageId?safe:null;
  }
  let event = {
    ...rawEvent,
    ts: rawEvent?.ts || Date.now(),
    pageId: rawEvent?.pageId || tabId || 'unknown',
    tabId,
    url: rawEvent?.url || sender.tab?.url || ''
  };
  delete event.installedVersionAtReceipt;
  delete event.receiverProducerVersion;
  delete event.receiverProducerBuild;
  event.receiverProducerVersion = RECEIVER_VERSION;
  event.receiverProducerBuild = RECEIVER_BUILD;
  event.installedVersionAtReceipt = chrome.runtime.getManifest().version;
  if (typeof event.recordingProducerVersion === "string" && /^\d{1,5}\.\d{1,5}\.\d{1,5}$/.exec(event.recordingProducerVersion)?.[0] === event.recordingProducerVersion && [`sci-content-${event.recordingProducerVersion}-source-v1`,`sci-content-${event.recordingProducerVersion}-source-v2`].includes(event.recordingProducerBuild)) {
    // Valid source stamp retained independently of installed manifest.
  } else { delete event.recordingProducerVersion; delete event.recordingProducerBuild; }
  event = applyDomMutationTextPrivacy(event).event;
  const explicitRole = event.pageRole || recommendationWorkerRoleFromUrl(event.href || event.pageUrl || event.url || sender.tab?.url);
  if (event.type === 'lifecycle' && event.subtype === 'page-start' && Number.isInteger(tabId)) {
    const prior = tabPageRoles.get(tabId);
    if (explicitRole) rememberTabPageRole(tabId, event.pageId, explicitRole);
    else if (prior && prior.pageId !== event.pageId) tabPageRoles.delete(tabId);
  } else if (event.pageRole && explicitRole && Number.isInteger(tabId)) {
    rememberTabPageRole(tabId, event.pageId, explicitRole);
  }
  const persistedRole = Number.isInteger(tabId) ? tabPageRoles.get(tabId) : null;
  if (!event.pageRole && persistedRole?.pageId === event.pageId) event.pageRole = persistedRole.role;
  if (event.type === 'marker' || event.type === 'marker-context') event = await attachRecentMarkerContext(event, tabId);
  if (event.type === 'driver') {
    if (isMirroredDriverDuplicate(event)) return null;
    if (!Number.isFinite(Number(event.driverTs))) rememberPrimaryDriverMarker(event);
  }
  return event;
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  (async () => {
    if (typeof message?.type === 'string' && message.type.startsWith('SCT_')) { sendResponse(await SCTWorker.handle(message,sender)); return; }
    if (message?.type === 'SCI_EVENT') {
      const event = await prepareIncomingEvent(message.event || {}, sender);
      if (!event) { sendResponse({ ok: true, stored: 0, dedupedDriverMirror: true }); return; }
      const stored = await addEvent(event);
      sendResponse({ ok: true, stored }); return;
    }
    if (message?.type === 'SCI_EVENT_BATCH') {
      const prepared = [];
      for (const raw of (Array.isArray(message.events) ? message.events : []).slice(0, 250)) {
        const event = await prepareIncomingEvent(raw || {}, sender);
        if (event) prepared.push(event);
      }
      const stored = await addEvents(prepared);
      sendResponse({ ok: true, stored }); return;
    }
    if (message?.type === 'SCI_STORAGE_STATUS') {
      const estimate = await navigator.storage?.estimate?.().catch(()=>null);
      sendResponse({ok:true,total:await getEventCount(),usage:estimate?.usage??null,quota:estimate?.quota??null});return;
    }
    if (message?.type === 'SCI_GET_SETTINGS') { sendResponse({ ok: true, settings: await getSettings() }); return; }
    if (message?.type === 'SCI_SET_SETTINGS') { const patch={...(message.patch||{})};delete patch.sct;sendResponse({ ok: true, settings: await setSettings(patch) }); return; }
    if (message?.type === 'SCI_GET_EVENTS') { const events = await getEvents(message.limit || 2000); sendResponse({ ok: true, events, total: await getEventCount() }); return; }
    if (message?.type === 'SCI_CLEAR_EVENTS') { await clearEvents(); sendResponse({ ok: true }); return; }
    // Manual markers are retired. Retain legacy recorded markers for old exports.
    if (message?.type === 'SCI_MARK') { sendResponse({ ok: false, error: 'Manual markers have been retired.' }); return; }
    if (message?.type === 'SCI_ACTIVE_COMMAND') { sendResponse({ ok: true, result: await sendToActiveTab(message.command, message.payload) }); return; }
    if (message?.type === 'SCI_OPEN_SCT') { await chrome.tabs.create({url:chrome.runtime.getURL('sct.html')});sendResponse({ok:true});return; }
    if (message?.type === 'SCI_OPEN_INSPECTOR') { await chrome.tabs.create({ url: chrome.runtime.getURL('inspector.html') }); sendResponse({ ok: true }); return; }
    sendResponse({ ok: false, error: 'Unknown message.' });
  })().catch(err => sendResponse({ ok: false, error: String(err?.message || err) }));
  return true;
});
