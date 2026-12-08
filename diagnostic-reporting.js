/* Pure, report-only helpers. No browser actions, storage, or network. */
const SCI_REPORT = (() => {
  const n=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0?v:null;
  const count=v=>Number.isSafeInteger(v)&&v>=0?v:null;
  const sum=(rows,get)=>{let total=0,observed=0;for(const row of rows){const v=n(get(row));if(v!==null){total+=v;observed++;}}return observed?total:null;};
  const max=(rows,get)=>{let value=null;for(const row of rows){const v=n(get(row));if(v!==null)value=Math.max(value??0,v);}return value;};
  const fields=['sampledEmitCalls','sampledEmitWallMs','maxSampledEmitWallMs','deliverySubmitted','deliveryStored','deliveryNotStored','deliveryUnconfirmed','deliveryPending','queueDepth','sampleStride','captureEpoch'];
  function selfSample(v){if(!v||typeof v!=='object')return null;const out={};for(const k of fields){const val=k.endsWith('Ms')?n(v[k]):count(v[k]);if(val!==null)out[k]=val;}return Object.keys(out).length?out:null;}
  function project(e){
    if(e?.type==='performance'&&e.subtype==='mobile-trace-sampling')return {type:e.type,subtype:e.subtype,ts:e.ts,tabId:e.tabId,pageId:e.pageId,droppedEvents:count(e.droppedEvents),batchLimit:count(e.batchLimit),maxEventsPerSecond:count(e.maxEventsPerSecond)};
    if(e?.type==='lifecycle'&&e.subtype==='recording-boundary')return {type:e.type,subtype:e.subtype,ts:e.ts,pageId:e.pageId,tabId:e.tabId,recording:typeof e.recording==='boolean'?e.recording:null,captureEpoch:count(e.captureEpoch)};
    return null;
  }
  function retentionAccounting(v){
    if(v?.schemaVersion!==1||!Number.isSafeInteger(v.trackingStartedAt)||v.trackingStartedAt<=0||v.trackingStartedAt>253402300799999||typeof v.completeSinceClear!=='boolean'||count(v.prunedEvents)===null||!(v.lastPrunedAt===null?v.prunedEvents===0:v.prunedEvents>0&&Number.isSafeInteger(v.lastPrunedAt)&&v.lastPrunedAt>=v.trackingStartedAt&&v.lastPrunedAt<=253402300799999))return null;
    return {schemaVersion:1,trackingStartedAt:v.trackingStartedAt,completeSinceClear:v.completeSinceClear,prunedEvents:v.prunedEvents,lastPrunedAt:v.lastPrunedAt};
  }
  function coverage(events,bounds={},health={},runs={}){
    const starts=events.filter(e=>e.type==='lifecycle'&&e.subtype==='page-start');
    const boundaries=events.filter(e=>e.type==='lifecycle'&&e.subtype==='recording-boundary');
    const mobiles=events.filter(e=>e.type==='performance'&&e.subtype==='mobile-trace-sampling');
    const pages=new Set(events.map(e=>e.pageId).filter(Boolean));
    const observedStarts=new Set(starts.map(e=>e.pageId).filter(Boolean));
    let withoutStart=0;for(const page of pages)if(!observedStarts.has(page))withoutStart++;
    const retained=count(bounds?.retainedEvents),cap=count(bounds?.retentionLimit),loaded=events.length;
    const retention=retentionAccounting(bounds?.retentionAccounting);
    const issues=[];
    if((health.observerBudgetSkippedMutationRecords||0)>0)issues.push('dom-budget-omissions');
    if((health.inspectorSelfThrottleEvents||0)>0)issues.push('self-throttle-observed');
    if((sum(mobiles,e=>e.droppedEvents)||0)>0)issues.push('mobile-trace-sampling');
    if((health.resourceTimingBufferFullOccurrences||0)>0)issues.push('resource-buffer-pressure');
    if((runs.outcomes?.['terminal-not-observed']||0)>0)issues.push('export-terminal-not-observed');
    if(withoutStart)issues.push('document-start-not-retained');
    if(retained!==null&&cap!==null&&retained>=cap)issues.push('retention-cap-reached-or-exceeded');
    if(retention?.prunedEvents>0)issues.push('retention-pruning-observed');
    if(bounds?.scope==='ui-sample'&&retained!==null&&retained>loaded)issues.push('ui-sample-truncated');
    if(boundaries.some(e=>e.recording===false))issues.push('recording-stop-observed');
    if(events.some(e=>e.type==='performance'&&e.subtype==='page-pressure'&&((count(e.inspectorSelfSample?.deliveryUnconfirmed)||0)>0||(count(e.inspectorSelfSample?.deliveryNotStored)||0)>0)))issues.push('delivery-not-fully-confirmed');
    return {scope:bounds?.scope||'provided-events',retainedEvents:retained,analyzedEvents:loaded,retentionLimit:cap,retentionPrunedEvents:retention?.completeSinceClear?retention.prunedEvents:null,retentionAccounting:retention,retentionPrunedSinceTrackingStarted:retention?.prunedEvents??null,retentionExcessRows:retained!==null&&cap!==null?Math.max(0,retained-cap):null,projectionOmittedRows:bounds?.scope==='full-retained-projection'&&retained!==null&&retained>=loaded?retained-loaded:null,viewerSampleOmittedRows:bounds?.scope==='ui-sample'&&retained!==null&&retained>=loaded?retained-loaded:null,retentionLimitBasis:cap===null?null:'configured limit, not an eviction count',firstTs:n(bounds?.firstTs)??null,lastTs:n(bounds?.lastTs)??null,documents:pages.size,documentsWithoutObservedStart:withoutStart,recordingStarts:boundaries.filter(e=>e.recording===true).length,recordingStops:boundaries.filter(e=>e.recording===false).length,mobileSamplingMarkers:mobiles.length,mobileDroppedEvents:sum(mobiles,e=>e.droppedEvents),domSkippedRecords:events.some(e=>e.type==='dom'&&e.subtype==='mutation-batch')?n(health.observerBudgetSkippedMutationRecords):null,missingExportTerminals:n(runs.outcomes?.['terminal-not-observed']),issues,status:!loaded?'empty':issues.length?'limitations-observed':'no-explicit-limitations-observed',note:'Retained observations only. A missing start or terminal may reflect scope, retention, sampling or an operation still running. Current retention cap is not historical deletion evidence. Pruning counts cover committed automatic deletions since tracking began; prior pruning is unknown unless tracking began on an empty or explicitly cleared database. No global completeness guarantee.'};
  }
  function selfPerformance(events,health={}){
    const latest=new Map(),samples=[];let unscoped=0;
    for(const e of events){if(e.type!=='performance'||e.subtype!=='page-pressure')continue;const p=selfSample(e.inspectorSelfSample);if(!p)continue;samples.push(p);if(!e.pageId||p.captureEpoch==null){unscoped++;continue;}const key=JSON.stringify([e.tabId??null,e.pageId]);const old=latest.get(key);if(!old||n(e.ts)!==null&&e.ts>=old.ts)latest.set(key,{ts:n(e.ts)??0,p});}
    const rows=[...latest.values()].map(x=>x.p);
    const calls=sum(samples,x=>x.sampledEmitCalls),ms=sum(samples,x=>x.sampledEmitWallMs);
    return {pressureSamples:samples.length,sampledEmitCalls:calls,sampledEmitWallMs:ms,meanSampledEmitWallMs:calls>0&&ms!==null?ms/calls:null,maxSampledEmitWallMs:max(samples,x=>x.maxSampledEmitWallMs),latestDeliveryScopes:rows.length,unscopedDeliverySamples:unscoped,deliverySubmitted:sum(rows,x=>x.deliverySubmitted),deliveryStored:sum(rows,x=>x.deliveryStored),deliveryNotStored:sum(rows,x=>x.deliveryNotStored),deliveryUnconfirmed:sum(rows,x=>x.deliveryUnconfirmed),deliveryPending:sum(rows,x=>x.deliveryPending),peakQueueDepth:max(samples,x=>x.queueDepth),observerCallbacks:n(health.observerCallbacks),observerWallMs:n(health.inspectorObserverWallMs),observerMeasuredMs:n(health.inspectorObserverMs),observerContaminatedWallMs:n(health.observerTimingContaminatedWallMs),flushMs:n(health.inspectorFlushMs),note:'One in 32 eligible emit calls is timed; sample intervals are non-overlapping within a capture epoch. Wall time includes synchronous queue/dispatch work, not CPU or async storage. Delivery counters are cumulative per document lifetime; only the latest snapshot per document is used. Pending is not failed. Not an estimate of total Inspector overhead.'};
  }
  function comparison(meta){
    if(!meta||meta.extension!=='SpicyChat Inspector'||!meta.fullCaptureVersions?.summary)throw Error('Unsupported Inspector export: full retained summary required.');
    const s=meta.fullCaptureVersions.summary, f=meta.fullCaptureVersions, q=s.generationQuotaResearch||{},h=s.captureHealth||{},r=s.researchExport?.runDiagnostics||{},last=Array.isArray(r.recent)?r.recent.filter(x=>x?.kind==='speed').at(-1):null;
    const version=v=>typeof v==='string'&&/^\d+\.\d+\.\d+(?:[-.][a-z0-9.-]{1,30})?$/i.test(v)?v:null;
    const versions=Array.isArray(f.qolVersions)?[...new Set(f.qolVersions.slice(0,32).map(x=>version(x?.version)).filter(Boolean))]:[];
    const observedEnd=n(last?.endTs),observedStart=n(last?.startTs);
    const elapsed=observedEnd!==null&&observedStart!==null&&observedEnd>=observedStart&&['completed','success'].includes(last.outcome)?observedEnd-observedStart:null;
    return {version:version(meta.version),qolVersions:versions,retainedEvents:count(meta.storedEvents??f.eventCount),projectedEvents:count(s.totalEvents),durationMs:n(f.durationMs),networkResponses:count(s.networkResponses),longTasks:count(s.longTasks),longTaskMs:n(s.longTaskTotalMs),heapBytes:n(h.maxJsHeapUsedBytes)>0?n(h.maxJsHeapUsedBytes):null,pressureSamples:count(h.pressureSnapshots),domSkipped:count(h.observerCallbacks)>0?count(h.observerBudgetSkippedMutationRecords):null,selfThrottle:count(h.inspectorSelfThrottleEvents),quotaSuccesses:count(q.observedResponses)>0?count(q.successfulResponses):null,quota429:count(q.observedResponses)>0?count(q.rateLimitedResponses):null,quotaPeak24h:count(q.observedResponses)>0?count(q.windows?.['24h']?.peak):null,quotaCoverage:q.captureAvailability?.generationResponses==='observed'?'observed':null,speedRuns:count(r.byKind?.speed),speedElapsedMs:elapsed,speedVerifiedParts:count(last?.completion?.verifiedParts),speedOutcome:['completed','success','failed','cancelled','aborted','paused','stopped','interrupted','terminal-not-observed','unknown'].includes(last?.outcome)?last.outcome:null,speedMode:['messages-only-speed','speed','full','normal'].includes(last?.mode)?last.mode:null,coverageIssues:count(s.recordingCoverage?.issues?.length)};
  }
  // Pure aggregation over retained events. No new observers, timers, requests or
  // browser-wide process attribution. Counts are scoped to this recording.
  function storageForwardingScope(e){
    if(e?.type!=='qol'||e.subtype!=='storage')return false;
    // The worker ID itself is redacted in older recordings. An explicitly null
    // worker-group marker and absence of background origin distinguish the known
    // page-forwarded shape. This does not identify the actual storage executor.
    if(typeof e.storageForwardingTabEvidence==='boolean')return e.storageForwardingTabEvidence;
    return /^postMessage(?::batch)?$/.test(e.transport||'')&&e.workerGroup===null&&
      (e.workerSessionId==null||e.workerSessionId==='[REDACTED]')&&!e.payload?.origin&&
      e.payload?.backgroundTs==null&&!e.payload?.workerType;
  }
  function workload(events){
    const validTime=v=>typeof v==='number'&&Number.isFinite(v)&&v>=946684800000&&v<=4102444800000?v:null;
    const dur=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=86400000?v:null;
    const tab=e=>Number.isSafeInteger(e.tabId)&&e.tabId>=0?e.tabId:null;
    const doc=e=>typeof e.pageId==='string'&&e.pageId.length>0&&e.pageId.length<=256?JSON.stringify([tab(e),e.pageId]):null;
    const stamp=e=>validTime(e.ts),sourceStamp=e=>validTime(e.sourceTs)??stamp(e);
    const round=v=>v==null?null:Math.round(v*1000)/1000;
    const starts=new Map(),counterDocs=new Set(),tasks=[],callbacks=[],input=[],groups=new Map(),bins=new Map();
    const BIN=300000,MAX_BINS=576;
    let first=null,last=null,missingTaskIntervals=0,unscopedStarts=0,storageObservations=0,unscopedStorage=0,storagePhaseUnavailable=0,missingInputIntervals=0,taskCount=0;
    for(const e of events){const t=stamp(e);if(t!==null){first=first==null?t:Math.min(first,t);last=last==null?t:Math.max(last,t);}if(e.type==='driver'&&e.role==='counter'&&doc(e))counterDocs.add(doc(e));}
    const firstBin=last===null?Infinity:Math.max(Math.ceil(first/BIN)*BIN,Math.floor(last/BIN)*BIN-MAX_BINS*BIN);
    const lastBin=last===null?-Infinity:Math.floor(last/BIN)*BIN;
    const getBin=t=>{const b=Math.floor(t/BIN)*BIN;if(b<firstBin||b>=lastBin)return null;let x=bins.get(b);if(!x){x={startTs:b,retainedObservations:0,longTasksStarted:0,longTaskMs:0,missingTaskIntervals:0,documentStarts:0,storageCallbackObservations:0,slowInputObservations:0};bins.set(b,x);}return x;};
    const taskInterval=e=>{const a=validTime(e.entryStartTs),b=validTime(e.entryEndTs),d=dur(e.durationMs);if(a===null||b===null||d===null||b<=a||Math.abs(b-a-d)>2)return null;return {a,b,tab:tab(e),doc:doc(e)};};
    const visibility=e=>['visible','hidden'].includes(e.interaction?.visibilityState)?e.interaction.visibilityState:'unknown';
    const kind=e=>{
      if(counterDocs.has(doc(e)))return 'counter';
      if(e.pageRole==='qol-research-export')return 'research-export';
      if(typeof e.pageRole==='string'&&/worker/i.test(e.pageRole))return 'worker';
      try{const path=e.pageUrl||e.href||e.url;if(!path)return 'unknown';const u=new URL(path,'https://spicychat.ai');if(!/(^|\.)spicychat\.ai$/i.test(u.hostname))return 'other';const s=u.pathname.replace(/^\/[a-z]{2}(?=\/|$)/i,'').split('/')[1];return ['chat','chats','discover','search-chatbot','recommended-bots','story','personas','lorebooks','rulebooks','settings','create'].includes(s)?s:s?'other':'home';}catch(_){return 'unknown';}
    };
    const inc=(row,key,value)=>{if(value==null)return;row[key]=(row[key]??0)+value;};
    for(const e of events){
      const t=stamp(e),bin=t===null?null:getBin(t);if(bin)bin.retainedObservations++;
      if(e.type==='lifecycle'&&e.subtype==='page-start'){
        if(t===null||tab(e)===null||!doc(e)){unscopedStarts++;continue;}const k=doc(e),old=starts.get(k);if(!old||t<old.t)starts.set(k,{t,tab:tab(e),doc:k});
      }else if(e.type==='performance'&&e.subtype==='long-task'){
        taskCount++;const x=taskInterval(e);if(!x){missingTaskIntervals++;if(bin)bin.missingTaskIntervals++;continue;}tasks.push(x);const startBin=getBin(x.a);if(startBin)startBin.longTasksStarted++;
        for(let b=Math.max(firstBin,Math.floor(x.a/BIN)*BIN);b<Math.min(lastBin,x.b);b+=BIN){const row=getBin(b);if(row)row.longTaskMs+=Math.max(0,Math.min(b+BIN,x.b)-Math.max(b,x.a));}
      }else if(e.type==='performance'&&e.subtype==='slow-input-event'){
        const a=validTime(e.entryStartTs),d=dur(e.inputDelayMs);if(bin)bin.slowInputObservations++;
        if(a===null||d===null||d===0||!doc(e)){missingInputIntervals++;continue;}input.push({a,b:a+d,tab:tab(e),doc:doc(e),delay:d});
      }else if(e.type==='qol'&&e.subtype==='storage'){
        if(e.payload?.phase!=='browser-callback-wait'){storagePhaseUnavailable++;continue;}const b=sourceStamp(e),d=dur(e.durationMs??e.payload?.durationMs);if(b===null||d===null||d===0){storagePhaseUnavailable++;continue;}storageObservations++;if(bin)bin.storageCallbackObservations++;
        // Preserve only known page-forwarding scopes, never claim executor identity.
        const scoped=storageForwardingScope(e)&&tab(e)!==null&&!!doc(e);
        const x={a:b-d,b,tab:scoped?tab(e):null,doc:scoped?doc(e):null,d,operation:['read','write'].includes(e.operation)?e.operation:'other',bytes:count(e.approxBytes)};callbacks.push(x);if(!scoped)unscopedStorage++;
      }else if(e.type==='dom'&&e.subtype==='mutation-batch'){
        const workload=kind(e),vis=visibility(e),key=workload+'|'+vis;let x=groups.get(key);if(!x){x={workload,visibility:vis,batches:0,callbacks:null,wallMs:null,measuredMs:null,flushMs:null,omittedRecords:null,contaminatedWallMs:null,measuredCallbacks:null,wallCallbacks:null};groups.set(key,x);}x.batches++;
        if(n(e.stats?.inspectorObserverMs)!==null)inc(x,'measuredCallbacks',n(e.stats?.observerCallbacks));
        if(n(e.stats?.inspectorObserverWallMs)!==null)inc(x,'wallCallbacks',n(e.stats?.observerCallbacks));
        for(const [k,f] of [['callbacks','observerCallbacks'],['wallMs','inspectorObserverWallMs'],['measuredMs','inspectorObserverMs'],['flushMs','inspectorFlushMs'],['omittedRecords','budgetSkippedMutationRecords'],['contaminatedWallMs','observerTimingContaminatedWallMs']])inc(x,k,n(e.stats?.[f]));
      }
    }
    for(const x of starts.values()){const b=getBin(x.t);if(b)b.documentStarts++;}
    // Endpoints at equal timestamps are processed as a half-open interval.
    function overlap(rows,a=-Infinity,b=Infinity){
      let total=0;const edges=[];for(const x of rows){const l=Math.max(a,x.a),r=Math.min(b,x.b);if(r<=l)continue;total+=r-l;edges.push([l,1,x.tab],[r,-1,x.tab]);}
      edges.sort((x,y)=>x[0]-y[0]||x[1]-y[1]);let prev=null,active=0,union=0,peakTabs=0,concurrentTabsMs=0;const open=new Map();
      for(const [t,d,k] of edges){if(prev!==null){if(active>0)union+=t-prev;if(open.size>=2)concurrentTabsMs+=t-prev;}active+=d;if(k!==null){const next=(open.get(k)||0)+d;if(next>0)open.set(k,next);else open.delete(k);}peakTabs=Math.max(peakTabs,open.size);prev=t;}
      return {sumMs:round(total),unionMs:round(union),peakTabs:edges.some(x=>x[2]!==null)?peakTabs:null,concurrentTabsMs:round(concurrentTabsMs)};
    }
    tasks.sort((a,b)=>a.a-b.a);const prefix=[];for(let i=0;i<tasks.length;i++)prefix[i]=Math.max(i?prefix[i-1]:-Infinity,tasks[i].b);
    function overlappingTasks(a,b){let lo=0,hi=prefix.length;while(lo<hi){const m=(lo+hi)>>>1;if(prefix[m]<=a)lo=m+1;else hi=m;}const out=[];for(let i=lo;i<tasks.length&&tasks[i].a<b;i++)if(tasks[i].b>a)out.push(tasks[i]);return out;}
    const sorted=[...starts.values()].sort((a,b)=>a.t-b.t),bursts=[];
    // Split activity at gaps >5s, then find the busiest true sliding five-second
    // window inside each group. A fixed bucket boundary must not split a burst.
    for(let i=0;i<sorted.length;){
      let end=i+1;while(end<sorted.length&&sorted[end].t-sorted[end-1].t<=5000)end++;
      let left=i,bestLeft=i,bestRight=i,bestTabs=0;const active=new Map();
      for(let right=i;right<end;right++){
        const k=sorted[right].tab;active.set(k,(active.get(k)||0)+1);
        while(sorted[right].t-sorted[left].t>5000){const t=sorted[left++].tab,n=active.get(t)-1;if(n)active.set(t,n);else active.delete(t);}
        if(active.size>bestTabs||active.size===bestTabs&&right-left>bestRight-bestLeft){bestLeft=left;bestRight=right;bestTabs=active.size;}
      }
      if(bestTabs>=3){const cluster=sorted.slice(bestLeft,bestRight+1);bursts.push({startTs:cluster[0].t,lastStartTs:cluster.at(-1).t,distinctStartingTabs:bestTabs,startingDocuments:cluster.length,documents:cluster,activityGroupStartTs:sorted[i].t,activityGroupLastStartTs:sorted[end-1].t});}i=end;
    }
    const top=bursts.sort((a,b)=>b.distinctStartingTabs-a.distinctStartingTabs||b.startingDocuments-a.startingDocuments||a.startTs-b.startTs).slice(0,10);
    for(const row of top){const a=row.startTs,b=a+30000,localTasks=overlappingTasks(a,b),sw=overlap(callbacks,a,b),lw=overlap(localTasks,a,b),activeTabs=new Set(),startingDocs=new Map(row.documents.map(x=>[x.doc,x.t])),firstCritical=new Map();delete row.documents;
      let observed=0,critical=0,criticalMax=null,resources=0,writes=0,net=0,modules=0,domBatches=0;
      for(const e of events){const t=stamp(e);if(t===null||t<a||t>=b)continue;observed++;const k=tab(e);if(k!==null)activeTabs.add(k);if(e.type==='qol'&&e.subtype==='operation-end'&&e.operation==='critical-pass'){critical++;const d=dur(e.durationMs);if(d!==null){criticalMax=Math.max(criticalMax??0,d);const scope=doc(e),old=firstCritical.get(scope);if(startingDocs.has(scope)&&t>=startingDocs.get(scope)&&(!old||t<old.t))firstCritical.set(scope,{t,d});}}if(e.type==='qol'&&e.subtype==='module-loaded')modules++;if(e.type==='dom'&&e.subtype==='mutation-batch')domBatches++;if(e.type==='performance'&&e.subtype==='resource')resources++;if(e.type==='storage'&&/Storage-set$/.test(e.subtype||''))writes++;if(e.type==='network'&&/^(fetch|xhr)-response$/.test(e.subtype||''))net++;}
      const firsts=[...firstCritical.values()];
      Object.assign(row,{endTs:b,extendsPastLastObservation:last<b,retainedObservations:observed,observedTabs:activeTabs.size,criticalPassEnds:critical,criticalPassMaxElapsedMs:round(criticalMax),startingDocumentFirstObservedCriticalPassEnds:firsts.length,startingDocumentFirstObservedCriticalPassMeanMs:firsts.length?round(sum(firsts,x=>x.d)/firsts.length):null,startingDocumentFirstObservedCriticalPassMaxMs:round(max(firsts,x=>x.d)),startingDocumentsWithoutObservedCriticalPass:row.startingDocuments-firsts.length,moduleLoadObservations:modules,domMutationBatches:domBatches,resourceObservations:resources,storageSetObservations:writes,networkResponseObservations:net,longTaskIntervals:localTasks.length,longTaskMs:lw.sumMs,longTaskUnionMs:lw.unionMs,peakLongTaskTabs:lw.peakTabs,storageCallbackUnionMs:sw.unionMs,peakStorageForwardingTabs:sw.peakTabs});
    }
    let sameDocument=0,otherTab=0,unknownScope=0,noObservedOverlap=0;const slowest=[];
    for(const x of input){const hits=overlappingTasks(x.a,x.b);let same=false,other=false,unknown=false;for(const h of hits){if(x.doc===h.doc)same=true;else if(x.tab!==null&&h.tab!==null&&x.tab!==h.tab)other=true;else unknown=true;}if(same)sameDocument++;if(other)otherTab++;if(unknown)unknownScope++;if(!hits.length)noObservedOverlap++;
      if(slowest.length<10||x.delay>slowest[slowest.length-1].delayMs){slowest.push({startTs:x.a,delayMs:x.delay,sameDocumentOverlap:same,otherTabOverlap:other,unknownScopeOverlap:unknown});slowest.sort((a,b)=>b.delayMs-a.delayMs);slowest.length=Math.min(slowest.length,10);}}
    const cs=overlap(callbacks),observerByWorkload=[...groups.values()].sort((a,b)=>(b.wallMs??b.measuredMs??0)-(a.wallMs??a.measuredMs??0)).map(r=>({...r,wallMs:round(r.wallMs),measuredMs:round(r.measuredMs),flushMs:round(r.flushMs),contaminatedWallMs:round(r.contaminatedWallMs),meanMeasuredMs:r.measuredCallbacks>0&&r.measuredMs!==null?round(r.measuredMs/r.measuredCallbacks):null}));
    return {schemaVersion:1,firstObservedTs:first,lastObservedTs:last,taskObservations:taskCount,missingTaskIntervals,startupBursts:{groupMs:5000,analysisWindowMs:30000,count:bursts.length,uniqueDocumentStarts:starts.size,unscopedStarts,top},storageCallbacks:{observations:storageObservations,phaseOrIntervalUnavailable:storagePhaseUnavailable,unscoped:unscopedStorage,maxWallMs:round(max(callbacks,x=>x.d)),sumWallMs:callbacks.length?cs.sumMs:null,unionEstimatedWaitMs:callbacks.length?cs.unionMs:null,peakOverlappingForwardingTabs:cs.peakTabs,estimatedMultiForwardingTabOverlapMs:cs.peakTabs!==null?cs.concurrentTabsMs:null,slowest:callbacks.sort((a,b)=>b.d-a.d).slice(0,10).map(x=>({endTs:x.b,wallMs:x.d,operation:x.operation,approxBytes:x.bytes,forwardingTabScoped:x.tab!==null}))},inputOverlap:{measured:input.length,missingOrZeroWait:missingInputIntervals,sameDocument,otherTab,unknownScope,noObservedOverlap,slowest},observerByWorkload,comparisonBins:{widthMs:BIN,limit:MAX_BINS,firstBinTs:Number.isFinite(firstBin)?firstBin:null,lastBinExclusiveTs:Number.isFinite(lastBin)?lastBin:null,rows:[...bins.values()].filter(b=>b.retainedObservations>0).sort((a,b)=>a.startTs-b.startTs).map(b=>({...b,longTaskMs:round(b.longTaskMs)}))},note:'Only retained observations. Startup activity groups are separated by gaps greater than five seconds; report the busiest sliding five-second start window in each group. They are not active-tab inventories. First observed critical-pass ends are not guaranteed to be the first execution. Analysis windows can overlap and must not be added. Long Task interval union is elapsed observed renderer-task coverage, not CPU or freeze duration. Storage intervals are estimated from reported callback-wait completion time and duration; forwarding tabs are not storage executors; no attribution to browser internals. Input overlap is temporal, not causal. DOM observer visibility is at flush observation. UTC bins contain retained activity only, not a completeness guarantee.'};
  }
  function commonWorkloadWindows(a,b){
    const rows=meta=>{const w=meta?.fullCaptureVersions?.summary?.cumulativeWorkload?.comparisonBins;if(w?.widthMs!==300000||!Array.isArray(w.rows)||w.rows.length>576)return null;const m=new Map();for(const r of w.rows){if(!Number.isSafeInteger(r?.startTs)||r.startTs%300000||count(r.retainedObservations)===null||!r.retainedObservations||n(r.longTaskMs)===null||count(r.longTasksStarted)===null||count(r.missingTaskIntervals)===null||m.has(r.startTs))return null;m.set(r.startTs,r);}return m;};
    const x=rows(a),y=rows(b);if(!x||!y)return null;const keys=[...x.keys()].filter(k=>y.has(k)).sort((a,b)=>a-b);return {commonBins:keys.length,windowMs:keys.length*300000,firstTs:keys[0]??null,lastExclusiveTs:keys.length?keys.at(-1)+300000:null,baselineLongTasks:keys.length?sum(keys,k=>x.get(k).longTasksStarted):null,candidateLongTasks:keys.length?sum(keys,k=>y.get(k).longTasksStarted):null,baselineLongTaskMs:keys.length?sum(keys,k=>x.get(k).longTaskMs):null,candidateLongTaskMs:keys.length?sum(keys,k=>y.get(k).longTaskMs):null,baselineMissingTaskIntervals:keys.length?sum(keys,k=>x.get(k).missingTaskIntervals):null,candidateMissingTaskIntervals:keys.length?sum(keys,k=>y.get(k).missingTaskIntervals):null,note:'Common five-minute UTC bins with retained activity in both files, possibly non-contiguous. Excludes partial edge bins. No inference of complete coverage or same browser/profile.'};
  }
  return {selfSample,project,coverage,retentionAccounting,selfPerformance,comparison,workload,commonWorkloadWindows,storageForwardingScope};
})();
