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
