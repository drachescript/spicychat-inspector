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
    return {scope:bounds?.scope||'provided-events',retainedEvents:retained,analyzedEvents:loaded,retentionLimit:cap,retentionPrunedEvents:retention?.completeSinceClear?retention.prunedEvents:null,retentionAccounting:retention,retentionPrunedSinceTrackingStarted:retention?.prunedEvents??null,retentionExcessRows:retained!==null&&cap!==null?Math.max(0,retained-cap):null,projectionOmittedRows:bounds?.scope==='full-retained-projection'&&retained!==null&&retained>=loaded?retained-loaded:null,viewerSampleOmittedRows:bounds?.scope==='ui-sample'&&retained!==null&&retained>=loaded?retained-loaded:null,retentionThresholdState:retained===null||cap===null?'unknown':retained>cap?'above-configured-threshold':retained===cap?'at-configured-threshold':'below-configured-threshold',historicalPruningState:!retention?'untracked':retention.completeSinceClear?'tracked-since-database-or-clear':'earlier-pruning-unknown',retentionLimitBasis:cap===null?null:'configured limit, not an eviction count',firstTs:n(bounds?.firstTs)??null,lastTs:n(bounds?.lastTs)??null,documents:pages.size,documentsWithoutObservedStart:withoutStart,recordingStarts:boundaries.filter(e=>e.recording===true).length,recordingStops:boundaries.filter(e=>e.recording===false).length,mobileSamplingMarkers:mobiles.length,mobileDroppedEvents:sum(mobiles,e=>e.droppedEvents),domSkippedRecords:events.some(e=>e.type==='dom'&&e.subtype==='mutation-batch')?n(health.observerBudgetSkippedMutationRecords):null,missingExportTerminals:n(runs.outcomes?.['terminal-not-observed']),issues,status:!loaded?'empty':issues.length?'limitations-observed':'no-explicit-limitations-observed',note:'Retained observations only. A missing start or terminal may reflect scope, retention, sampling or an operation still running. Current retention cap is not historical deletion evidence. Pruning counts cover committed automatic deletions since tracking began; prior pruning is unknown unless tracking began on an empty or explicitly cleared database. No global completeness guarantee.'};
  }
  function observerOptimization(events){
    const rows=events.filter(e=>e.type==='dom'&&e.subtype==='mutation-batch');
    return {sampledBatches:rows.filter(e=>count(e.stats?.replyTextChecksCoalesced)!==null||count(e.stats?.fastSnapshotCacheHits)!==null).length,replyTextChecksCoalesced:sum(rows,e=>count(e.stats?.replyTextChecksCoalesced)),fastSnapshotCacheHits:sum(rows,e=>count(e.stats?.fastSnapshotCacheHits)),hiddenReplyCheckPassesSkipped:sum(rows,e=>count(e.stats?.hiddenReplyCheckPassesSkipped)),fastPatternCacheHits:sum(rows,e=>count(e.stats?.fastPatternCacheHits)),note:'Callback-local lookup reuse counts only; legacy samples stay unavailable. No inference of saved CPU time.'};
  }
  function selfPerformance(events,health={}){
    const latest=new Map(),samples=[],lastLife=new Map(),lastStartByTab=new Map(),firstSeen=new Map();let unscoped=0;
    for(const e of events){const k=scopeKey(e);if(!k||!validTime(e.ts))continue;if(e.type==='lifecycle'&&e.subtype==='page-start'||e.type==='performance'&&e.subtype==='page-pressure')firstSeen.set(k,Math.min(firstSeen.get(k)??e.ts,e.ts));if(e.type!=='lifecycle')continue;if(e.subtype==='page-start'){const prev=lastStartByTab.get(e.tabId);if(!prev||e.ts>prev.ts)lastStartByTab.set(e.tabId,{ts:e.ts,key:k});}if(['page-hide','page-show','page-resume'].includes(e.subtype)){const prev=lastLife.get(k);if(!prev||e.ts>=prev.ts)lastLife.set(k,{ts:e.ts,kind:e.subtype,persisted:e.persisted});}}
    for(const e of events){if(e.type!=='performance'||e.subtype!=='page-pressure')continue;const p=selfSample(e.inspectorSelfSample);if(!p)continue;samples.push(p);if(!e.pageId||p.captureEpoch==null){unscoped++;continue;}const key=JSON.stringify([e.tabId??null,e.pageId]);const old=latest.get(key);if(!old||n(e.ts)!==null&&e.ts>=old.ts)latest.set(key,{ts:n(e.ts)??0,p,tabId:e.tabId});}
    const rows=[...latest.values()].map(x=>x.p),pendingByLastEvidence={},pendingDocumentAges=[];let missingPendingSamples=0,positivePendingDocuments=0;
    for(const [key,x] of latest){const pending=count(x.p.deliveryPending);if(pending===null){missingPendingSamples++;continue;}if(!pending)continue;positivePendingDocuments++;const l=lastLife.get(key),next=lastStartByTab.get(x.tabId);const cohort=l?.ts>=x.ts&&l.kind==='page-hide'&&l.persisted===false?'departed-after-sample':next?.key!==key&&next?.ts>x.ts?'later-document-start-observed':l?.ts>=x.ts&&l.kind==='page-hide'&&l.persisted===true?'bfcache-hide-observed':'no-later-departure-observed';const a=pendingByLastEvidence[cohort]||{documents:0,pending:0};a.documents++;a.pending+=pending;pendingByLastEvidence[cohort]=a;const first=firstSeen.get(key);if(first!=null&&x.ts>=first)pendingDocumentAges.push(x.ts-first);}
    pendingDocumentAges.sort((a,b)=>a-b);
    const pendingCoverage={positivePendingDocuments,missingPendingSamples,byLastEvidence:pendingByLastEvidence,observedSpanSamples:pendingDocumentAges.length,medianObservedSpanMs:pendingDocumentAges.length?pendingDocumentAges[Math.floor(pendingDocumentAges.length/2)]:null,note:'Last sampled counters, not current queue state; later departure or document start is not proof of delivery loss. Observed span begins at earliest retained page-start or pressure sample; it is a lower bound on document lifetime.'};
    const calls=sum(samples,x=>x.sampledEmitCalls),ms=sum(samples,x=>x.sampledEmitWallMs);
    return {pressureSamples:samples.length,sampledEmitCalls:calls,sampledEmitWallMs:ms,meanSampledEmitWallMs:calls>0&&ms!==null?ms/calls:null,maxSampledEmitWallMs:max(samples,x=>x.maxSampledEmitWallMs),latestDeliveryScopes:rows.length,unscopedDeliverySamples:unscoped,deliverySubmitted:sum(rows,x=>x.deliverySubmitted),deliveryStored:sum(rows,x=>x.deliveryStored),deliveryNotStored:sum(rows,x=>x.deliveryNotStored),deliveryUnconfirmed:sum(rows,x=>x.deliveryUnconfirmed),deliveryPending:sum(rows,x=>x.deliveryPending),peakQueueDepth:max(samples,x=>x.queueDepth),pendingCoverage,observerCallbacks:n(health.observerCallbacks),observerWallMs:n(health.inspectorObserverWallMs),observerMeasuredMs:n(health.inspectorObserverMs),observerContaminatedWallMs:n(health.observerTimingContaminatedWallMs),flushMs:n(health.inspectorFlushMs),observerOptimization:health.observerOptimization??observerOptimization(events),note:'One in 32 eligible emit calls is timed; sample intervals are non-overlapping within a capture epoch. Wall time includes synchronous queue/dispatch work, not CPU or async storage. Delivery counters are cumulative per document lifetime; only the latest snapshot per document is used. Pending is not failed. Not an estimate of total Inspector overhead.'};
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
  // Explicit sampled QoL counters; never add repeated snapshots or treat waits as CPU.
  const coordinationKeys=['optionalStartupBatchGrants','optionalStartupBatchBypasses','optionalStartupWaitMs','researchSlowDeferrals','researchSlowWaitMs'];
  function coordinationSample(e){
    if(e?.type!=='qol'||e.subtype!=='metrics')return null;
    const src=e.payload?.counters?.scheduler, compact=e.payload?.startupCoordination, out={};
    for(const k of coordinationKeys){
      const values=[src?.[k],compact?.[k]].filter(v=>v!==undefined);
      if(!values.length)continue;
      const valid=v=>k.endsWith('Ms')?n(v)!==null&&v<=Number.MAX_SAFE_INTEGER:count(v)!==null;
      if(values.every(valid)&&values.every(v=>v===values[0]))out[k]=values[0];
    }
    return Object.keys(out).length?out:null;
  }
  function confirmationMode(p){return p?.confirmationMode===undefined?undefined:p.confirmationMode==='async-ui'?'async-ui':'other';}
  // Passive evidence only: never intercept dialogs, change capture or infer CPU use.
  function startupAndDialogEvidence(events){
    const validTs=v=>typeof v==='number'&&Number.isFinite(v)&&v>=946684800000&&v<=4102444800000;
    const scope=e=>Number.isSafeInteger(e.tabId)&&e.tabId>=0&&typeof e.pageId==='string'&&e.pageId.length>0&&e.pageId.length<=256?JSON.stringify([e.tabId,e.pageId]):null;
    const starts=new Map(),handlers=new Map(),confirmations=[],tasks=new Map(),asyncGroups=new Map(),coordination={};
    for(const k of coordinationKeys)coordination[k]={samples:0,maximumReported:null};
    let invalidAsyncRows=0,asyncLaunchRows=0,otherModeRows=0,coordinationRows=0;
    let unscopedStarts=0,invalidConfirmations=0,duplicateConfirmations=0,missingLaunchEvidence=0,ambiguousLaunchEvidence=0,unmatchedTasks=0,ambiguousTasks=0;
    const trace=e=>{const d=scope(e);return d&&e.traceProtocol==='dragon-spicychat-qol-diagnostics-v2'&&Number.isSafeInteger(e.qolTraceGroup)&&e.qolTraceGroup>=0&&Number.isSafeInteger(e.traceSeq)&&e.traceSeq>0?JSON.stringify([d,e.qolTraceGroup,e.traceSeq]):null;};
    const push=(m,k,v)=>{const rows=m.get(k)||[];rows.push(v);m.set(k,rows);};
    for(const e of events){
      const d=scope(e);
      const counters=coordinationSample(e);if(counters){coordinationRows++;for(const [k,v] of Object.entries(counters)){const r=coordination[k];r.samples++;r.maximumReported=Math.max(r.maximumReported??0,v);}}
      if(e.type==='lifecycle'&&e.subtype==='page-start'){
        if(!d||!validTs(e.ts)){unscopedStarts++;continue;}const old=starts.get(d);if(!old||e.ts<old.t)starts.set(d,{t:e.ts,tab:e.tabId,visibility:['visible','hidden'].includes(e.interaction?.visibilityState)?e.interaction.visibilityState:'unknown'});
      }else if(e.type==='qol'&&e.feature==='research-export'&&['confirmation-opened','confirmation-closed'].includes(e.subtype)){
        const key=trace(e),t=e.sourceTs,mode=confirmationMode(e.payload);
        if(!key||!validTs(t)||mode==='other'){invalidAsyncRows++;continue;}
        const group=JSON.stringify([d,e.qolTraceGroup]);
        push(asyncGroups,group,{key,t,seq:e.traceSeq,kind:e.subtype,mode});
      }else if(e.type==='qol'&&e.feature==='research-export'&&['launch-handler-entered','launch-confirmed'].includes(e.subtype)){
        const key=trace(e),t=e.sourceTs,action=e.payload?.action;
        const mode=confirmationMode(e.payload);
        if(e.subtype==='launch-handler-entered'){if(key&&validTs(t)&&action==='speed')push(handlers,key,{t,mode});continue;}
        if(mode==='async-ui'){asyncLaunchRows++;continue;}if(mode==='other'){otherModeRows++;continue;}
        const ms=e.payload?.confirmationWallMs;
        if(!key||!validTs(t)||action!=='speed'||typeof ms!=='number'||!Number.isFinite(ms)||ms<0||ms>86400000||!validTs(t-ms)){invalidConfirmations++;continue;}
        confirmations.push({key,prev:trace({...e,traceSeq:e.traceSeq-1}),d,t,ms});
      }else if(e.type==='performance'&&e.subtype==='long-task'&&d){
        const a=e.entryStartTs,b=e.entryEndTs,ms=e.durationMs;
        if(validTs(a)&&validTs(b)&&typeof ms==='number'&&Number.isFinite(ms)&&ms>=50&&b>a&&Math.abs(b-a-ms)<=2)push(tasks,d,{a,b,ms});
      }
    }
    const sorted=[...starts.values()].sort((a,b)=>a.t-b.t),active=new Map();let left=0,best=null;
    for(let right=0;right<sorted.length;right++){
      const row=sorted[right];active.set(row.tab,(active.get(row.tab)||0)+1);
      while(row.t-sorted[left].t>30000){const k=sorted[left++].tab,n=active.get(k)-1;if(n)active.set(k,n);else active.delete(k);}
      if(!best||active.size>best.distinctTabs||active.size===best.distinctTabs&&right-left+1>best.documents)best={left,right,distinctTabs:active.size,documents:right-left+1};
    }
    let peak=null;if(best){const rows=sorted.slice(best.left,best.right+1),visibility={visible:0,hidden:0,unknown:0};for(const r of rows)visibility[r.visibility]++;peak={firstStartTs:rows[0].t,lastStartTs:rows.at(-1).t,spanMs:rows.at(-1).t-rows[0].t,distinctTabs:best.distinctTabs,documents:best.documents,documentStartVisibility:visibility};}
    const seen=new Map();for(const x of confirmations)push(seen,x.key,x);
    const proposed=[];
    for(const rows of seen.values()){
      if(rows.length!==1){duplicateConfirmations+=rows.length;continue;}
      const x=rows[0],hs=handlers.get(x.prev)||[];
      if(!hs.length){missingLaunchEvidence++;continue;}if(hs.length!==1){ambiguousLaunchEvidence++;continue;}
      const a=x.t-x.ms;if(hs[0].mode!==undefined||Math.abs(hs[0].t-a)>5){missingLaunchEvidence++;continue;}
      const hits=(tasks.get(x.d)||[]).filter(h=>Math.abs(h.a-a)<=5&&Math.abs(h.b-x.t)<=5&&Math.abs(h.ms-x.ms)<=5);
      if(!hits.length){unmatchedTasks++;continue;}if(hits.length!==1){ambiguousTasks++;continue;}
      proposed.push({x,h:hits[0]});
    }
    const used=new Map();for(const r of proposed)push(used,r.h,r);
    const matches=[];for(const rows of used.values()){if(rows.length!==1){ambiguousTasks+=rows.length;continue;}const {x,h}=rows[0];matches.push({confirmationStartTs:x.t-x.ms,confirmationEndTs:x.t,confirmationWallMs:x.ms,longTaskStartTs:h.a,longTaskEndTs:h.b,longTaskMs:h.ms});}
    // Do not match async intervals to Long Tasks, even if timestamps coincide.
    // Pair only unambiguous single-open/single-close sequences in the same trace group.
    let asyncPairs=0,asyncUnpairedRows=0,asyncAmbiguousRows=0,asyncMaxWallMs=null;
    for(const rows of asyncGroups.values()){
      const identities=new Set(rows.map(r=>r.key));if(identities.size!==rows.length){asyncAmbiguousRows+=rows.length;continue;}
      rows.sort((a,b)=>a.t-b.t||a.seq-b.seq);let pending=[];
      for(const r of rows){
        if(r.kind==='confirmation-opened'){pending.push(r);continue;}
        if(!pending.length){asyncUnpairedRows++;continue;}
        if(pending.length!==1){asyncAmbiguousRows+=pending.length+1;pending=[];continue;}
        const a=pending.pop(),ms=r.t-a.t;
        if((a.mode!=='async-ui'&&r.mode!=='async-ui')||ms<0||ms>86400000){asyncUnpairedRows+=2;continue;}
        asyncPairs++;asyncMaxWallMs=Math.max(asyncMaxWallMs??0,ms);
      }
      asyncUnpairedRows+=pending.length;
    }
    return {schemaVersion:1,startup:{windowMs:30000,uniqueScopedDocumentStarts:starts.size,unscopedStarts,peak},blockingConfirmation:{validScopedRows:confirmations.length,invalidConfirmations,duplicateConfirmations,missingLaunchEvidence,ambiguousLaunchEvidence,unmatchedTasks,ambiguousTasks,matchedLongTasks:matches.length,matchedLongTaskMs:sum(matches,x=>x.longTaskMs)??0,recentMatches:matches.sort((a,b)=>b.confirmationEndTs-a.confirmationEndTs).slice(0,20)},asyncConfirmation:{pairedIntervals:asyncPairs,maximumDecisionWallMs:asyncMaxWallMs,unpairedRows:asyncUnpairedRows,ambiguousRows:asyncAmbiguousRows,invalidRows:invalidAsyncRows,explicitAsyncLaunchRows:asyncLaunchRows,otherModeLaunchRows:otherModeRows},intentionalScheduling:{sampleRows:coordinationRows,fields:coordination},note:'Retained observations only. Async decision wall times and sampled scheduling counters are not computational stalls; counter maxima are not totals or deltas. Startup peak counts distinct tabs in a sliding 30-second window, not active tab count or verified restore. Confirmation candidates require unique consecutive same-document QoL v2 trace markers and a unique matching Long Task interval (5 ms tolerance). This is temporal evidence, not proof of a native dialog or CPU attribution; raw Long Task totals remain unchanged.'};
  }
  // Report-only multi-tab evidence. All output labels are fixed; scope keys are
  // internal only. Never infer OS process membership, CPU or memory ownership.
  // QoL v2 retained telemetry. Source values only; no capture-side hooks.
  const adaptiveCounterKeys=['adaptiveLifecycleTransitions','adaptiveLifecycleBackgroundEntries','adaptiveLifecycleIdleEntries','adaptiveLifecycleDeepEntries','adaptiveLifecycleResumes','adaptiveLifecycleHiddenWallMs','adaptiveLifecycleProtectionBypasses','adaptiveLifecycleReleaseBypasses','adaptiveLifecycleCacheReleases','adaptiveLifecycleReleasedCardEntries','adaptiveLifecycleReleasedRowEntries','adaptiveLifecycleReleasedMediaEntries','adaptiveGenerationObservedStarts','adaptiveGenerationObservedEnds','adaptiveLifecyclePanelDeferrals','adaptiveLifecyclePanelTimersCancelled','adaptiveLifecycleResumeDispatchSamples','adaptiveLifecycleResumeDispatchWallMs','adaptiveLifecycleLastResumeDispatchWallMs'];
  const validDuration=v=>n(v)!==null&&v<=86400000;
  const round10=v=>v===null?null:Math.round(v*10)/10;
  const outcomeClass=v=>{
    if(typeof v!=='string')return 'unknown';
    const x=v.trim().toLowerCase();
    if(/^(?:abort(?:ed)?|cancel(?:led|ed)?)$/.test(x))return 'cancelled';
    if(/^(?:fail(?:ed|ure)?|error|exception|timeout|timed-out|rejected)$/.test(x))return 'error';
    if(/^(?:ok|success|successful|succeeded|complete|completed|true)$/.test(x))return 'completed';
    if(/^(?:skip|skipped|noop|no-op|unchanged|deferred)$/.test(x))return 'skipped';
    return 'unknown';
  };
  // Explicit timingKind is required: generic unattributedWallMs is not yield time.
  function yieldEvidence(e){
    if(e?.type!=='qol'||e.subtype!=='operation-end')return null;
    const p=e.payload||{}, prior=p.explicitYieldEvidence;
    if(prior?.state==='invalid')return {state:'invalid'};
    const ms=e.durationMs??p.durationMs;
    const meta=[e.meta,p.meta,p.result?.meta,prior].filter(x=>x&&typeof x==='object');
    const declared=meta.filter(x=>x.timingKind!==undefined);
    if(!declared.some(x=>x.timingKind==='wall-minus-explicit-yield-not-cpu'))return null;
    const active=meta.filter(x=>x.activeMs!==undefined).map(x=>x.activeMs),yielded=meta.filter(x=>x.yieldMs!==undefined).map(x=>x.yieldMs);
    if(p.activeProcessingMs!=null)active.push(p.activeProcessingMs);
    if(!validDuration(ms)||declared.some(x=>x.timingKind!=='wall-minus-explicit-yield-not-cpu')||!active.length||!yielded.length||!active.every(validDuration)||!yielded.every(validDuration)||Math.max(...active)-Math.min(...active)>0.2||Math.max(...yielded)-Math.min(...yielded)>0.2||Math.abs(active[0]+yielded[0]-ms)>0.2)return {state:'invalid'};
    return {state:'valid',timingKind:'wall-minus-explicit-yield-not-cpu',activeMs:round10(active[0]),yieldMs:round10(yielded[0])};
  }
  const strictTrace=e=>{const d=scopeKey(e);return d&&e.traceProtocol==='dragon-spicychat-qol-diagnostics-v2'&&count(e.qolTraceGroup)!==null&&count(e.traceSeq)>0&&validTime(e.sourceTs)?JSON.stringify([d,e.qolTraceGroup]):null;};
  function cancelReasonSample(e){
    if(e?.type!=='qol'||e.feature!=='card-filtering'||e.operation!=='hide-cards'||e.subtype!=='operation-end')return null;
    const valid=v=>['none','foreground-changed','disabled','route-changed','filter-revision-changed'].includes(v)?v:null;
    if(Object.hasOwn(e,'qolCancelReasonEvidence'))return valid(e.qolCancelReasonEvidence);
    const values=[e.meta?.cancelReason,e.payload?.meta?.cancelReason,e.payload?.result?.meta?.cancelReason].filter(v=>v!==undefined);return values.length&&values.every(v=>v===values[0])?valid(values[0]):null;
  }
  const listingKind=e=>e.feature==='card-filtering'&&e.operation==='hide-cards'?'hide-cards':e.feature==='later-buttons'&&e.operation==='reconcile-listing'?'reconcile-listing':e.feature==='runtime-step'&&e.operation==='card hiding'?'card-hiding-dispatch':e.feature==='runtime-step'&&e.operation==='card hiding settled'?'card-hiding-settled':e.feature==='favorites'&&e.operation==='scan-native-favorites-pages'?'favorites-membership-scan':null;
  const routeGroup=e=>{try{const u=new URL(e.pageUrl||e.url);if(u.protocol!=='https:'||!['spicychat.ai','www.spicychat.ai'].includes(u.hostname))return 'other-or-unknown';const p=u.pathname.replace(/^\/[a-z]{2}(?=\/)/,'').replace(/\/$/,'');return p==='/favorite-bots'?'favorites':p==='/chats'?'chat-list':(p==='/discover'||p==='/discovery')?'discovery':p===''?'home':'other-or-unknown';}catch(_){return 'other-or-unknown';}};
  const low=(a,t,get)=>{let l=0,r=a.length;while(l<r){const m=(l+r)>>>1;if(get(a[m])<t)l=m+1;else r=m;}return l;};
  function listingPerformance(events){
    const traces=new Map(),docs=new Map(),ops=new Map(),storage=[],routeNames=['favorites','chat-list','discovery','home','other-or-unknown'];
    let candidateRows=0,unscopedRows=0,duplicateRows=0,conflictingRows=0,ambiguousOperations=0,invalidOperationIntervals=0;
    const doc=(d)=>{let x=docs.get(d);if(!x){x={ordinal:docs.size+1,storage:[],operations:[]};docs.set(d,x);}return x;};
    const routes=Object.fromEntries(routeNames.map(k=>[k,{storageRows:0,reads:0,writes:0,successfulWrites:0,failedWrites:0,unknownWriteOutcome:0,writeByteSamples:0,approxWriteBytes:null,callbackSamples:0,maxReadCallbackMs:null,maxWriteCallbackMs:null,cardEnds:0,cardCompleted:0,cardCancelled:0,cardErrors:0,cardOther:0}]));
    for(const e of events){
      if(e.type!=='qol')continue;
      const kind=listingKind(e),isStorage=e.subtype==='storage'&&e.feature==='favorites'&&['read','write'].includes(e.operation),isOp=kind&&['operation-start','operation-end'].includes(e.subtype);
      if(!isStorage&&!isOp)continue;candidateRows++;
      const stream=strictTrace(e),d=scopeKey(e);if(!stream||!d){unscopedRows++;continue;}
      const p=e.payload||{},r={stream,d,route:routeGroup(e),kind: isStorage?'storage':kind,subtype:e.subtype,t:e.sourceTs,seq:e.traceSeq};
      if(isStorage){Object.assign(r,{action:e.operation,phase:p.phase==='browser-callback-wait'?'browser-callback-wait':'other',forwarded:storageForwardingScope(e),ok:typeof p.ok==='boolean'?p.ok:null,bytes:count(e.approxBytes??p.approxBytes),duration:validDuration(e.durationMs??p.durationMs)?e.durationMs??p.durationMs:null});}
      else {Object.assign(r,{id:typeof e.operationId==='string'&&e.operationId.length<=128&&e.operationId&&!/^\[.*\]$/.test(e.operationId)?e.operationId:null,outcome:outcomeClass(e.outcome??p.outcome),duration:validDuration(e.durationMs??p.durationMs)?e.durationMs??p.durationMs:null,yield:yieldEvidence(e),reportedErrors:count((e.counts??p.counts)?.errors),cancelReason:cancelReasonSample(e)});}
      const key=JSON.stringify([stream,r.seq]), sig=JSON.stringify(r),old=traces.get(key);
      if(!old)traces.set(key,{r,sig,rows:1,conflict:false});else{old.rows++;if(old.sig!==sig)old.conflict=true;}
    }
    for(const x of traces.values()){
      if(x.conflict){conflictingRows+=x.rows;continue;}duplicateRows+=x.rows-1;const r=x.r;const d=doc(r.d),route=routes[r.route];
      if(r.kind==='storage'){
        route.storageRows++;route[r.action==='write'?'writes':'reads']++;
        if(r.action==='write'){route[r.ok===true?'successfulWrites':r.ok===false?'failedWrites':'unknownWriteOutcome']++;if(r.bytes!==null){route.writeByteSamples++;route.approxWriteBytes=(route.approxWriteBytes??0)+r.bytes;}}
        if(r.phase==='browser-callback-wait'&&r.duration!==null){route.callbackSamples++;const k=r.action==='write'?'maxWriteCallbackMs':'maxReadCallbackMs';route[k]=Math.max(route[k]??0,r.duration);}
        storage.push(r);d.storage.push(r);continue;
      }
      if(!r.id){ambiguousOperations++;continue;}
      const k=JSON.stringify([r.stream,r.id]);let g=ops.get(k);if(!g){g={starts:[],ends:[]};ops.set(k,g);}g[r.subtype==='operation-start'?'starts':'ends'].push(r);
    }
    const ends=[],spans=[],yieldStats={validSamples:0,invalidSamples:0,missingSamples:0,reportedActiveSumMs:null,explicitYieldSumMs:null,maxActiveMs:null,maxYieldMs:null,slowestWall: null},outcomes={completed:0,cancelled:0,error:0,skipped:0,unknown:0};
    const cancelReasons={};let unmatchedStarts=0,unmatchedEnds=0,reportedErrorCountSamples=0,positiveErrorCountEnds=0;
    for(const g of ops.values()){
      if(g.starts.length>1||g.ends.length>1){ambiguousOperations++;continue;}
      const s=g.starts[0],e=g.ends[0];if(!e){unmatchedStarts++;continue;}if(s&&(s.kind!==e.kind||s.route!==e.route||s.t>e.t||s.seq>=e.seq)){ambiguousOperations++;continue;}
      if(!s)unmatchedEnds++;
      ends.push(e);if(e.kind==='hide-cards'){
        const row=routes[e.route];row.cardEnds++;outcomes[e.outcome]++;if(e.outcome==='cancelled'){const reason=e.cancelReason??'unknown';cancelReasons[reason]=(cancelReasons[reason]||0)+1;}row[e.outcome==='completed'?'cardCompleted':e.outcome==='cancelled'?'cardCancelled':e.outcome==='error'?'cardErrors':'cardOther']++;
        if(e.reportedErrors!==null){reportedErrorCountSamples++;if(e.reportedErrors>0)positiveErrorCountEnds++;}
        const y=e.yield;if(!y)yieldStats.missingSamples++;else if(y.state!=='valid')yieldStats.invalidSamples++;else{
          yieldStats.validSamples++;yieldStats.reportedActiveSumMs=(yieldStats.reportedActiveSumMs??0)+y.activeMs;yieldStats.explicitYieldSumMs=(yieldStats.explicitYieldSumMs??0)+y.yieldMs;
          yieldStats.maxActiveMs=Math.max(yieldStats.maxActiveMs??0,y.activeMs);yieldStats.maxYieldMs=Math.max(yieldStats.maxYieldMs??0,y.yieldMs);
          if(!yieldStats.slowestWall||e.duration>yieldStats.slowestWall.wallMs)yieldStats.slowestWall={wallMs:e.duration,activeMs:y.activeMs,yieldMs:y.yieldMs,outcome:e.outcome,route:e.route};
        }
      }
      // No fabricated start: exact retained operation boundary pair required.
      if(s&&e.duration!==null&&e.t>s.t&&Math.abs(e.t-s.t-e.duration)<=5){const sp={...e,start:s.t,startSeq:s.seq};spans.push(sp);doc(e.d).operations.push(sp);}else if(s)invalidOperationIntervals++;
    }
    for(const k of ['reportedActiveSumMs','explicitYieldSumMs','maxActiveMs','maxYieldMs'])yieldStats[k]=round10(yieldStats[k]);
    // Candidate next start in same trace group, same feature and route. Overlap
    // and short sequential restart reported separately; not a causal claim.
    const startsByStream=new Map();for(const g of ops.values()){if(g.starts.length!==1||g.ends.length>1)continue;const s=g.starts[0],e=g.ends[0];if(s.kind!=='hide-cards'||e&&(s.kind!==e.kind||s.route!==e.route||s.t>e.t||s.seq>=e.seq))continue;const key=JSON.stringify([s.stream,s.route]);const a=startsByStream.get(key)||[];a.push(s);startsByStream.set(key,a);}
    for(const a of startsByStream.values())a.sort((a,b)=>a.t-b.t||a.seq-b.seq);
    const restarts={windowMs:1000,pairedCancelledSpans:0,routeUnavailableCancelledSpans:0,overlappingNextStarts:0,nextStartWithinWindow:0,noNearbyNextStart:0,ambiguousNextStarts:0};
    for(const e of spans){if(e.kind!=='hide-cards'||e.outcome!=='cancelled')continue;if(e.route==='other-or-unknown'){restarts.routeUnavailableCancelledSpans++;continue;}restarts.pairedCancelledSpans++;const a=startsByStream.get(JSON.stringify([e.stream,e.route]))||[],i=low(a,e.start,x=>x.t);let j=i;while(j<a.length&&a[j].t===e.start&&a[j].seq<=e.startSeq)j++;const next=a[j];if(!next||next.t>e.t+1000){restarts.noNearbyNextStart++;continue;}if(a[j+1]?.t===next.t){restarts.ambiguousNextStarts++;continue;}if(next.t<e.t)restarts.overlappingNextStarts++;else restarts.nextStartWithinWindow++;}
    // Count each eligible operation once, regardless of the number of storage
    // callbacks. Compare only same-document/stream/route forwarding evidence.
    const correlations={afterCallbackWindowMs:2000,eligiblePairedListingSpans:0,routeUnavailableListingSpans:0,spansOverlappingWriteCallback:0,spansStartingWithinWindowAfterWrite:0,spansWithEither:0,writeCallbacksWithKnownForwardingScope:0,writeCallbacksExcluded:0};
    const byStream=new Map();for(const s of storage){if(s.action!=='write')continue;if(s.route==='other-or-unknown'||s.phase!=='browser-callback-wait'||!s.forwarded||s.duration===null||s.duration===0){correlations.writeCallbacksExcluded++;continue;}correlations.writeCallbacksWithKnownForwardingScope++;const k=JSON.stringify([s.stream,s.route]);const a=byStream.get(k)||[];a.push(s);byStream.set(k,a);}
    for(const [k,a] of byStream){a.sort((a,b)=>a.t-b.t);let min=Infinity;for(let i=a.length-1;i>=0;i--){min=Math.min(min,a[i].t-a[i].duration);a[i].minStart=min;}}
    for(const e of spans){if(e.kind==='favorites-membership-scan')continue;if(e.route==='other-or-unknown'){correlations.routeUnavailableListingSpans++;continue;}correlations.eligiblePairedListingSpans++;const a=byStream.get(JSON.stringify([e.stream,e.route]))||[];const i=low(a,e.start,x=>x.t),j=low(a,e.start-2000,x=>x.t);let strict=i;while(strict<a.length&&a[strict].t===e.start)strict++;const overlap=strict<a.length&&a[strict].minStart<e.t;const after=j<i||i<a.length&&a[i].t===e.start;if(overlap)correlations.spansOverlappingWriteCallback++;if(after)correlations.spansStartingWithinWindowAfterWrite++;if(overlap||after)correlations.spansWithEither++;}
    const topDocuments=[...docs.values()].filter(d=>d.storage.length||d.operations.length).map(d=>({documentOrdinal:d.ordinal,favoritesStorageRows:d.storage.length,favoritesWrites:d.storage.filter(x=>x.action==='write').length,approxWriteBytes:sum(d.storage.filter(x=>x.action==='write'),x=>x.bytes),pairedListingSpans:d.operations.filter(x=>x.kind!=='favorites-membership-scan').length,pairedCancelledCardSpans:d.operations.filter(x=>x.kind==='hide-cards'&&x.outcome==='cancelled').length})).sort((a,b)=>(b.approxWriteBytes??0)-(a.approxWriteBytes??0)||b.pairedCancelledCardSpans-a.pairedCancelledCardSpans||a.documentOrdinal-b.documentOrdinal).slice(0,20);
    return {schemaVersion:1,coverage:{candidateRows,unscopedRows,duplicateRows,conflictingRows,ambiguousOperations,invalidOperationIntervals,unmatchedStarts,unmatchedEnds,exactPairedSpans:spans.length},routes,cardFiltering:{outcomes,cancelReasons,reportedErrorCountSamples,positiveErrorCountEnds,yieldTiming:yieldStats,restarts},storageListingCorrelation:correlations,topDocuments,note:'Retained explicit v2 events only; summary aggregates excluded. Approximate payload bytes are not disk writes; callback wall time and active-minus-yield are not CPU. Start/end pairs require same tab, document, trace group, operation ID and compatible timestamps. Forwarding document is not storage executor. Restart and storage overlaps require a recognized listing route and are temporal candidates, not causes; nested spans may overlap. Missing or conflicting evidence is excluded, not treated as zero.'};
  }

  const lifecycleCounterKeys=['hiddenSkips','optionalHiddenModuleDeferrals','optionalHydrationModuleDeferrals','optionalStartupBatchGrants','optionalStartupBatchBypasses','optionalStartupWaitMs','optionalStartupRecencyWaitMs','researchSlowDeferrals','researchSlowWaitMs',...adaptiveCounterKeys];
  const positiveDeferralKeys=['hiddenSkips','optionalHiddenModuleDeferrals','optionalHydrationModuleDeferrals','researchSlowDeferrals'];
  const stateLabels=['focused','visible-unfocused','visible-focus-unknown','hidden','unknown'];
  const linkLabels=['trace-received','handshake-only','no-response'];
  const validTime=v=>Number.isSafeInteger(v)&&v>0&&v<=253402300799999;
  const scopeKey=e=>Number.isSafeInteger(e?.tabId)&&e.tabId>=0&&typeof e.pageId==='string'&&e.pageId.length>0&&e.pageId.length<=256&&!/^\[.*\]$/.test(e.pageId)?JSON.stringify([e.tabId,e.pageId]):null;
  function visibilitySample(e){
    const a=e?.interaction,b=e?.type==='qol'&&e.subtype==='metrics'?lifecycleSample(e)?.environment:null;
    const v=[a?.visibilityState,b?.visibilityState,e?.visibilityState].filter(x=>x!==undefined&&x!==null);
    if(!v.length||!v.every(x=>x===v[0])||!['hidden','visible'].includes(v[0]))return 'unknown';
    if(typeof a?.hidden==='boolean'&&a.hidden!==(v[0]==='hidden'))return 'unknown';
    if(v[0]==='hidden')return 'hidden';
    const f=[a?.windowFocused,a?.documentHasFocus,b?.focused].filter(x=>typeof x==='boolean');
    return f.length&&f.every(x=>x===true)?'focused':f.length&&f.every(x=>x===false)?'visible-unfocused':'visible-focus-unknown';
  }
  function lifecycleSample(e){
    if(e?.type!=='qol')return null;
    const p=e.payload||{},out={};
    if(e.subtype==='metrics'){
      const src=p.counters?.scheduler,compact=p.lifecycleEvidence?.counters,values={};
      for(const k of lifecycleCounterKeys){const a=[src?.[k],compact?.[k]].filter(x=>x!==undefined);if(a.length&&a.every(v=>k.endsWith('Ms')?n(v)!==null&&v<=Number.MAX_SAFE_INTEGER:count(v)!==null)&&a.every(v=>v===a[0]))values[k]=a[0];}
      if(Object.keys(values).length)out.counters=values;
      const phase=[src?.adaptiveLifecyclePhase,p.lifecycleEvidence?.adaptiveLifecyclePhase].filter(x=>x!==undefined);if(phase.length&&phase.every(x=>Number.isSafeInteger(x)&&x>=0&&x<=255&&x===phase[0]))out.adaptiveLifecyclePhase=phase[0];
      const names=[src?.adaptiveLifecyclePhaseName,p.lifecycleEvidence?.adaptiveLifecyclePhaseName].filter(x=>x!==undefined);if(names.length&&names.every(x=>["foreground","background","idle","deep-sleep","protected","disabled","exempt","off/exempt","off-or-exempt","suspended"].includes(x)&&x===names[0]))out.adaptiveLifecyclePhaseName=names[0];
      const env=p.environment,prior=p.lifecycleEvidence?.environment,envOut={};
      for(const [k,ok] of [['visibilityState',v=>['visible','hidden'].includes(v)],['focused',v=>typeof v==='boolean']]){const a=[env?.[k],prior?.[k]].filter(x=>x!==undefined);if(a.length&&a.every(ok)&&a.every(v=>v===a[0]))envOut[k]=a[0];}
      if(Object.keys(envOut).length)out.environment=envOut;
    }
    // The currently verified producer reports present/active on handshake.
    // Future state names are not silently interpreted as suspension/failure.
    if(e.subtype==='handshake'){
      const presence=p.presenceState??p.lifecycleEvidence?.presenceState,run=p.runState??p.lifecycleEvidence?.runState;
      if(presence!==undefined)out.presenceState=presence==='present'?'present':'other';
      if(run!==undefined)out.runState=run==='active'?'active':'other';
    }
    return Object.keys(out).length?out:null;
  }
  function resourceEvidence(e){
    if(e?.type!=='performance'||!['resource','resource-summary'].includes(e.subtype)||e.workerRole)return null;
    let host='';try{host=e.subtype==='resource'?new URL(e.name).hostname.toLowerCase():typeof e.host==='string'?e.host.toLowerCase():'';}catch(_){}
    const named=host==='announcekit.co'||host.endsWith('.announcekit.co')||host==='announcekit.app'||host.endsWith('.announcekit.app')?'announcekit':host==='cloudflare.com'||host.endsWith('.cloudflare.com')||host==='cloudflareinsights.com'||host.endsWith('.cloudflareinsights.com')?'cloudflare':'other-third-party';
    if(e.thirdParty!==true)return null;
    const initiator=['iframe','frame'].includes(e.initiatorType)?'frame':['script','img','link','fetch','xmlhttprequest','beacon'].includes(e.initiatorType)?e.initiatorType:'other-or-unknown';
    const batch=e.subtype==='resource-summary',requests=batch?count(e.requests):1;
    if(requests===null||requests===0)return null;
    return {hostGroup:named,initiator,representation:batch?'summary':'individual',requests,reportedTransferBytes:n(batch?e.totalTransferSize:e.transferSize),reportedDurationMs:n(batch?e.totalDurationMs:e.durationMs)};
  }
  // Explicit QoL Dislike terminals only; shared recommendation HTTP traffic is
  // deliberately excluded. Helper correlation is a bounded temporal candidate.
  function dislikeEvidence(events){
    const markers=new Map(),helpers=new Map();let excludedRows=0,duplicates=0,conflicts=0;
    const helperTarget=e=>{try{const u=new URL(e.pageUrl||e.to||e.url||e.href);if(u.origin!=='https://spicychat.ai'||u.searchParams.get('dsQuickDislike')!=='1')return null;return /^\/chat\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(?:\/|$)/i.exec(u.pathname)?.[1]??null;}catch(_){return null;}};
    const knownFailure=new Set(['rating-button-not-found','rating-request-failed','unavailable','rating-timeout','timeout']);
    for(const e of events){
      if(e.type==='lifecycle'&&['page-start','route-change','page-hide'].includes(e.subtype)&&scopeKey(e)&&validTime(e.ts)){
        const target=helperTarget(e);if(target||e.subtype==='page-hide'){const k=scopeKey(e),a=helpers.get(k)||[];a.push({t:e.ts,kind:e.subtype,target,tab:e.tabId});helpers.set(k,a);}
      }
      if(e.type!=='qol'||e.feature!=='quick-dislike'||!['quickdislikecompleted','quickdislikefailed','quickdislikeattemptclosed'].includes(e.subtype))continue;
      const p=e.payload||{},stream=strictTrace(e),t=p.backgroundTs,seq=count(p.backgroundSeq);
      if(!stream||!validTime(t)||seq===null||p.source!=='background'||Math.abs(t-e.sourceTs)>2000){excludedRows++;continue;}
      const status=p.status??e.status, outcome=e.subtype==='quickdislikecompleted'&&status==='disliked'?'confirmed':status==='native-rating-result-unknown'?'unconfirmed':e.subtype==='quickdislikefailed'&&knownFailure.has(status)?'failed':'unknown';
      const r={stream,t,seq,kind:e.subtype,outcome,status:status==='disliked'||status==='native-rating-result-unknown'||knownFailure.has(status)?status:'other-or-unreported',elapsed:validDuration(p.elapsedMs)?p.elapsedMs:null,helperTab:e.subtype==='quickdislikeattemptclosed'?count(p.tabId):null};
      const k=JSON.stringify([stream,seq]),sig=JSON.stringify(r),old=markers.get(k);if(old){old.rows++;if(old.sig!==sig)old.conflict=true;}else markers.set(k,{r,sig,rows:1,conflict:false});
    }
    const streams=new Map();for(const m of markers.values()){if(m.conflict){conflicts+=m.rows;continue;}duplicates+=m.rows-1;const a=streams.get(m.r.stream)||[];a.push(m.r);streams.set(m.r.stream,a);}
    const docs=[...helpers.values()];for(const a of docs)a.sort((a,b)=>a.t-b.t);
    const outcomes={confirmed:0,unconfirmed:0,failed:0,unknown:0};let closeRows=0,pairedCloseRows=0,reuseCandidates=0,alternatingPairs=0;const timeline=[];
    for(const rows of streams.values()){
      rows.sort((a,b)=>a.seq-b.seq);let prev=null,close=null;
      for(const r of rows){if(r.kind==='quickdislikeattemptclosed'){closeRows++;close=r;continue;}
        outcomes[r.outcome]++;const item={endTs:r.t,elapsedMs:r.elapsed,outcome:r.outcome,reason:r.status,closure:'not-linked',helperReuse:'not-established'};
        if(close&&close.seq+1===r.seq&&close.t<=r.t&&r.t-close.t<=2000&&close.status===r.status&&close.helperTab!==null){pairedCloseRows++;item.closure='adjacent-explicit-helper-close';
          if(prev?.outcome==='confirmed'&&r.outcome==='unconfirmed'&&prev.elapsed!==null&&r.elapsed!==null&&prev.t<r.t){alternatingPairs++;
            // A unique helper document started around the preceding completion's
            // estimated start, then changed target and hid before the close.
            const candidates=docs.filter(a=>a.some(x=>x.kind==='page-start'&&Math.abs(x.t-(prev.t-prev.elapsed))<=2000&&x.t<=prev.t));
            if(candidates.length===1){const a=candidates[0],start=a.find(x=>x.kind==='page-start');const changes=a.filter(x=>x.kind==='route-change'&&x.t>prev.t&&x.t<=r.t&&x.target!==start.target);
              if(start.tab===close.helperTab&&changes.length===1&&Math.abs(changes[0].t-(r.t-r.elapsed))<=2000&&a.some(x=>x.kind==='page-hide'&&x.t>=changes[0].t&&x.t<=close.t)){reuseCandidates++;item.helperReuse='same-document-target-change-temporal-candidate';item.targetChangeTs=changes[0].t;item.previousCompletionTs=prev.t;}
            }
          }
        }
        timeline.push(item);prev=r;close=null;
      }
    }
    return {schemaVersion:1,outcomes,closeRows,pairedCloseRows,alternatingPairs,reuseCandidates,excludedRows,duplicates,conflicts,recent:timeline.sort((a,b)=>a.endTs-b.endTs).slice(-60),note:'Explicit QoL terminals, not unique bots or verified server persistence. Close markers are not additional attempts. Same-document helper reuse is a temporal candidate, not exact bot association. Shared Less Like/Dislike HTTP responses are excluded. Missing markers do not prove failure.'};
  }
  function severeListingEvidence(events){
    const docs=new Map();let invalidSevereRows=0;const doc=k=>{let d=docs.get(k);if(!d){d={tasks:[],pressure:[],ops:new Map(),boundaries:[],routeChanges:[]};docs.set(k,d);}return d;};
    for(const e of events){const k=scopeKey(e);if(!k)continue;const route=routeGroup(e);
      if(e.type==='performance'&&e.subtype==='long-task'&&n(e.durationMs)>=1000){const a=e.entryStartTs,b=e.entryEndTs;if(!Number.isFinite(a)||!Number.isFinite(b)||b<=a||Math.abs(b-a-e.durationMs)>2){invalidSevereRows++;continue;}doc(k).tasks.push({a,b,ms:e.durationMs,route});}
      if(e.type==='performance'&&e.subtype==='page-pressure'&&route==='favorites'&&validTime(e.ts)&&e.pressureSampleMode==='full'&&e.pressureCacheDecision!=='reused'&&n(e.jsHeapUsedBytes)>0)doc(k).pressure.push({t:e.ts,bytes:e.jsHeapUsedBytes});
      if(e.type==='lifecycle'&&validTime(e.ts)&&['page-start','recording-boundary','page-hide','page-freeze','page-resume'].includes(e.subtype))doc(k).boundaries.push(e.ts);
      if(e.type==='lifecycle'&&e.subtype==='route-change'&&validTime(e.ts))doc(k).routeChanges.push({t:e.ts,route});
      const stream=strictTrace(e),kind=listingKind(e);if(route==='favorites'&&stream&&kind&&['operation-start','operation-end'].includes(e.subtype)&&typeof e.operationId==='string'&&e.operationId.length<=128&&e.operationId&&!/^\[.*\]$/.test(e.operationId)){
        const d=doc(k),id=JSON.stringify([stream,e.operationId]),g=d.ops.get(id)||{start:new Map(),end:new Map()};const a=e.subtype==='operation-start'?g.start:g.end;const r={t:e.sourceTs,seq:e.traceSeq,kind,ms:e.durationMs??e.payload?.durationMs};a.set(JSON.stringify(r),r);d.ops.set(id,g);
      }
    }
    let severeRows=0,clusterCount=0,repeatedClusters=0,comparableHeapDocuments=0;const clusters=[],growth=[];
    for(const d of docs.values()){
      const unique=[...new Map(d.tasks.map(t=>[JSON.stringify(t),t])).values()].sort((a,b)=>a.a-b.a||a.b-b.b);severeRows+=unique.length;let c=null;
      const finish=()=>{if(!c)return;clusterCount++;if(c.tasks>=2)repeatedClusters++;clusters.push(c);};
      for(const t of unique){if(!c||t.route!==c.route||t.a-c.endTs>10000||d.boundaries.some(b=>b>c.endTs&&b<=t.a)||d.routeChanges.some(b=>b.t>c.endTs&&b.t<=t.a)){finish();c={route:t.route,startTs:t.a,endTs:t.b,tasks:0,sumTaskMs:0,maxTaskMs:0};}c.tasks++;c.endTs=Math.max(c.endTs,t.b);c.sumTaskMs+=t.ms;c.maxTaskMs=Math.max(c.maxTaskMs,t.ms);}finish();
      const p=[...new Map(d.pressure.map(x=>[JSON.stringify(x),x])).values()].sort((a,b)=>a.t-b.t);if(p.length<2)continue;const first=p[0],last=p.at(-1);if(first.t>=last.t||p.some((x,i)=>i&&p[i-1].t===x.t&&p[i-1].bytes!==x.bytes)||d.boundaries.some(t=>t>first.t&&t<=last.t)||d.routeChanges.some(x=>x.t>first.t&&x.t<=last.t&&x.route!=='favorites'))continue;
      comparableHeapDocuments++;let pairedListingSpans=0;const kinds={};for(const g of d.ops.values()){if(g.start.size!==1||g.end.size!==1)continue;const a=[...g.start.values()][0],b=[...g.end.values()][0];if(a.kind!==b.kind||a.seq>=b.seq||a.t<first.t||b.t>last.t||b.t<=a.t||!validDuration(b.ms)||Math.abs(b.t-a.t-b.ms)>5)continue;pairedListingSpans++;kinds[a.kind]=(kinds[a.kind]||0)+1;}
      growth.push({firstTs:first.t,lastTs:last.t,beforeBytes:first.bytes,afterBytes:last.bytes,deltaHeapBytes:last.bytes-first.bytes,pairedListingSpans,listingKinds:kinds,severeTasks:unique.filter(t=>t.route==='favorites'&&t.a>=first.t&&t.b<=last.t).length});
    }
    return {schemaVersion:1,severeRows,invalidSevereRows,clusterGapMs:10000,clusterCount,repeatedClusters,topClusters:clusters.sort((a,b)=>b.sumTaskMs-a.sumTaskMs||a.startTs-b.startTs).slice(0,20),favoritesHeap:{comparableHeapDocuments,positiveGrowthDocuments:growth.filter(x=>x.deltaHeapBytes>0).length,topPairs:growth.sort((a,b)=>b.deltaHeapBytes-a.deltaHeapBytes||a.firstTs-b.firstTs).slice(0,20)},note:'Severe Long Tasks >=1000ms, clustered by same document/route and <=10s gap. Summed task time is not continuous freeze time. Fresh same-document Favorites pressure samples only, no intervening retained boundaries; paired listing operations are temporal context, not heap attribution or leak evidence.'};
  }
  // A phase name is only accepted if the producer explicitly supplies it.
  // Numeric codes have no global mapping contract; support snapshot code 2
  // was described as background, not a complete mapping of all releases.
  function lifecyclePhaseCoverage(events,versionContext=null){
    const groups=new Map(),resolve=(versionContext||qolVersionContext(events)).resolve;for(const e of events){if(e.type!=='qol'||e.subtype!=='metrics')continue;const x=lifecycleSample(e),k=scopeKey(e);if(!k||x?.adaptiveLifecyclePhase===undefined)continue;const {version:v,basis}=resolve(e),code=x.adaptiveLifecyclePhase,name=x.adaptiveLifecyclePhaseName??null,key=JSON.stringify([v,basis,code,name]);const mapped=v==='0.3.23'?['off-or-exempt','foreground','background','idle','deep-sleep'][code]??null:null;const g=groups.get(key)||{version:v,versionBasis:basis,code,explicitName:name,...(mapped?{sourceMappedName:mapped,mappingConflict:!!name&&name!==mapped&&!(code===0&&['off/exempt','disabled','exempt','protected'].includes(name))}:{}),samples:0,docs:new Set()};g.samples++;g.docs.add(k);groups.set(key,g);}
    return {groups:[...groups.values()].map(({docs,...g})=>({...g,documents:docs.size})).sort((a,b)=>String(a.version).localeCompare(String(b.version))||a.code-b.code||String(a.explicitName).localeCompare(String(b.explicitName))||a.versionBasis.localeCompare(b.versionBasis)),note:'Explicit version or earlier single-version document context (separate basis). Explicit producer names and separately labeled source mapping for QoL 0.3.23 only. Code 0 is ambiguous off/exempt, not a suspension or failure. Unknown versions remain unmapped; external support text is not joined to individual samples.'};
  }

  function multiTabEvidence(events){
    const blank=()=>({longTaskRows:0,longTaskMs:0,frameRows:0,frameBlockingSamples:0,frameBlockingMs:null,mutationBatches:0,observerCallbackSamples:0,observerCallbacks:null,observerWallSamples:0,observerWallMs:null,pressureSamples:0,freshFullSamples:0,peakHeapBytes:null,peakDomElements:null,qolMetricRows:0,qolDeferralEvidenceRows:0});
    const byState=Object.fromEntries(stateLabels.map(k=>[k,blank()])),docs=new Map(),resources=new Map(),lifecycle={metricRows:0,handshakeRows:0,activeHandshakeRows:0,otherRunStateRows:0,linkStatusRows:Object.fromEntries(linkLabels.map(k=>[k,0])),unknownLinkStatusRows:0,pageFreezeRows:0,pageResumeRows:0,fields:Object.fromEntries(lifecycleCounterKeys.map(k=>[k,{samples:0,maximumReported:null,positiveSamples:0}]))};
    const adaptivePhases=new Map();let adaptivePhaseSamples=0;
    let unscopedRows=0,invalidTaskRows=0,invalidFrameRows=0,unscopedResourceRows=0,resourceRows=0;
    const measure=(r,k,v)=>{if(n(v)!==null){r[k]=(r[k]??0)+v;}};
    const fresh=e=>e.pressureSampleMode==='full'&&e.pressureCacheDecision!=='reused';
    const pressure=e=>({t:e.ts,state:visibilitySample(e),heap:n(e.jsHeapUsedBytes),dom:count(e.domElements),messages:count(e.mountedMessages),messageKind:['chat','story'].includes(e.mountedMessageKind)?e.mountedMessageKind:null});
    const lifecycleTypes=new Set(['page-start','visibility-change','page-freeze','page-resume','page-hide','page-show','route-change','recording-boundary']);
    for(const e of events){
      if(!e||typeof e!=='object')continue;
      const p=e.type==='performance',q=e.type==='qol',l=e.type==='lifecycle',s=e.subtype;
      const relevant=(p&&['long-task','long-animation-frame','page-pressure','resource','resource-summary','qol-trace-link-status','slow-input-event'].includes(s))||(q&&['metrics','handshake'].includes(s))||(l&&lifecycleTypes.has(s))||(e.type==='dom'&&s==='mutation-batch');
      if(!relevant)continue;
      const key=scopeKey(e),time=validTime(e.ts),v=visibilitySample(e),row=byState[v];let d=null;
      if(key&&time){d=docs.get(key);if(!d){d={ordinal:docs.size+1,first:e.ts,last:e.ts,bins:new Map(),timeline:[],hiddenTasks:0,hiddenTaskMs:0,resourceRows:0,lifecycleMetricRows:0,positiveDeferralRows:0,activeHandshakes:0,links:new Set()};docs.set(key,d);}d.first=Math.min(d.first,e.ts);d.last=Math.max(d.last,e.ts);}else unscopedRows++;
      if(p&&s==='long-task'){
        if(n(e.durationMs)===null||e.durationMs<50){invalidTaskRows++;continue;}row.longTaskRows++;row.longTaskMs+=e.durationMs;
        if(d&&v!=='hidden'&&v!=='unknown'&&n(e.entryStartTs)!==null&&n(e.entryEndTs)!==null&&e.entryEndTs>=e.entryStartTs&&e.entryEndTs<=e.ts&&Math.abs(e.entryEndTs-e.entryStartTs-e.durationMs)<=2)d.timeline.push({kind:'task',t:e.ts,start:e.entryStartTs,end:e.entryEndTs,ms:e.durationMs});
        if(d&&v==='hidden'){d.hiddenTasks++;d.hiddenTaskMs+=e.durationMs;const t=Number.isFinite(e.entryStartTs)&&e.entryStartTs>0&&e.entryStartTs<=e.ts?e.entryStartTs:e.ts,bin=Math.floor(t/60000)*60000,b=d.bins.get(bin)||{startTs:bin,rows:0,ms:0};b.rows++;b.ms+=e.durationMs;d.bins.set(bin,b);}
      }else if(p&&s==='long-animation-frame'){
        if(n(e.durationMs)===null||e.durationMs<50){invalidFrameRows++;continue;}row.frameRows++;if(n(e.blockingDurationMs)!==null){row.frameBlockingSamples++;measure(row,'frameBlockingMs',e.blockingDurationMs);}
      }else if(p&&s==='slow-input-event'){
        if(d&&n(e.entryStartTs)!==null&&e.entryStartTs<=e.ts&&n(e.inputDelayMs)!==null)d.timeline.push({kind:'input',t:e.ts,start:e.entryStartTs,delay:e.inputDelayMs});
      }else if(p&&s==='page-pressure'){
        row.pressureSamples++;
        if(fresh(e)){row.freshFullSamples++;const x=pressure(e);if(x.heap!==null)row.peakHeapBytes=Math.max(row.peakHeapBytes??0,x.heap);if(x.dom!==null)row.peakDomElements=Math.max(row.peakDomElements??0,x.dom);if(d)d.timeline.push({kind:'pressure',...x});}
      }else if(e.type==='dom'&&s==='mutation-batch'){
        row.mutationBatches++;if(count(e.stats?.observerCallbacks)!==null){row.observerCallbackSamples++;measure(row,'observerCallbacks',e.stats.observerCallbacks);}if(n(e.stats?.inspectorObserverWallMs)!==null){row.observerWallSamples++;measure(row,'observerWallMs',e.stats.inspectorObserverWallMs);}
      }else if(q&&['metrics','handshake'].includes(s)){
        const x=lifecycleSample(e);if(s==='metrics'){row.qolMetricRows++;if(x?.adaptiveLifecyclePhase!==undefined){adaptivePhaseSamples++;adaptivePhases.set(x.adaptiveLifecyclePhase,(adaptivePhases.get(x.adaptiveLifecyclePhase)||0)+1);}if(x?.counters){lifecycle.metricRows++;if(d)d.lifecycleMetricRows++;if(positiveDeferralKeys.some(k=>x.counters[k]>0)){row.qolDeferralEvidenceRows++;if(d)d.positiveDeferralRows++;}for(const [k,value] of Object.entries(x.counters)){const f=lifecycle.fields[k];f.samples++;f.maximumReported=Math.max(f.maximumReported??0,value);if(value>0)f.positiveSamples++;}}}
        else {lifecycle.handshakeRows++;if(x?.runState==='active'&&x?.presenceState==='present'){lifecycle.activeHandshakeRows++;if(d)d.activeHandshakes++;if(d&&e.payload?.reason==='visible')d.timeline.push({kind:'handshake',t:e.ts});}else if(x?.runState==='other')lifecycle.otherRunStateRows++;}
      }else if(p&&s==='qol-trace-link-status'){
        if(linkLabels.includes(e.status)){lifecycle.linkStatusRows[e.status]++;if(d)d.links.add(e.status);}else lifecycle.unknownLinkStatusRows++;
      }else if(l&&lifecycleTypes.has(s)){
        if(s==='page-freeze')lifecycle.pageFreezeRows++;if(s==='page-resume')lifecycle.pageResumeRows++;
        if(d){if(['page-start','visibility-change','page-show','page-resume'].includes(s)){const vis=v==='hidden'?'hidden':v.startsWith('visible-')||v==='focused'?'visible':'unknown';d.timeline.push({kind:'visibility',t:e.ts,vis,subtype:s});}
          else d.timeline.push({kind:'boundary',t:e.ts});}
      }else if(p&&['resource','resource-summary'].includes(s)){
        const x=resourceEvidence(e);if(!x)continue;resourceRows++;if(d)d.resourceRows++;else unscopedResourceRows++;
        const k=JSON.stringify([x.hostGroup,x.initiator,x.representation]),r=resources.get(k)||{hostGroup:x.hostGroup,initiator:x.initiator,representation:x.representation,rows:0,reportedRequests:0,transferSamples:0,reportedTransferBytes:null,durationSamples:0,reportedDurationMs:null};r.rows++;r.reportedRequests+=x.requests;if(x.reportedTransferBytes!==null){r.transferSamples++;measure(r,'reportedTransferBytes',x.reportedTransferBytes);}if(x.reportedDurationMs!==null){r.durationSamples++;measure(r,'reportedDurationMs',x.reportedDurationMs);}resources.set(k,r);
      }
    }
    const reactivation={beforeWindowMs:600000,afterWindowMs:120000,nearPairWindowMs:30000,postActivityWindowMs:30000,observedHiddenToVisibleTransitions:0,pairedFreshPressureTransitions:0,nearPairedFreshPressureTransitions:0,observedFreshAfter:0,missingBefore:0,missingAfter:0,ambiguousTimestampRows:0,afterSampleDelays:[],visibleActiveHandshakeDelays:[],postTaskWindows:[],postInputWindows:[],metrics:{heapBytes:[],domElements:[],mountedMessages:[]},recent:[]},growth=[],background=[];let growthComparable=0,growthMissing=0;
    const addPair=(before,after,r)=>{reactivation.pairedFreshPressureTransitions++;if(r.beforeAgeMs<=30000&&r.afterDelayMs<=30000)reactivation.nearPairedFreshPressureTransitions++;for(const [name,k] of [['heapBytes','heap'],['domElements','dom'],['mountedMessages','messages']]){if(before[k]===null||after[k]===null||(k==='messages'&&(!before.messageKind||before.messageKind!==after.messageKind)))continue;const a=before[k],b=after[k];reactivation.metrics[name].push({before:a,after:b,delta:b-a});r[name]={before:a,after:b,delta:b-a};}};
    for(const d of docs.values()){
      let peak=null,flagged=0;for(const b of d.bins.values()){if(b.rows>=3&&b.ms>=250){flagged++;if(!peak||b.ms>peak.ms)peak=b;}}if(peak)background.push({documentOrdinal:d.ordinal,firstObservedTs:d.first,lastObservedTs:d.last,hiddenLongTaskRows:d.hiddenTasks,hiddenLongTaskMs:d.hiddenTaskMs,flaggedMinuteBins:flagged,peakMinute:peak});
      const timeline=d.timeline.sort((a,b)=>a.t-b.t),firstHeap=timeline.find(x=>x.kind==='pressure'&&x.heap!==null),lastHeap=timeline.findLast(x=>x.kind==='pressure'&&x.heap!==null);
      if(firstHeap&&lastHeap&&lastHeap.t>firstHeap.t){growthComparable++;growth.push({documentOrdinal:d.ordinal,firstTs:firstHeap.t,lastTs:lastHeap.t,firstHeapBytes:firstHeap.heap,lastHeapBytes:lastHeap.heap,deltaHeapBytes:lastHeap.heap-firstHeap.heap,freshHeapSamples:timeline.filter(x=>x.kind==='pressure'&&x.heap!==null).length,boundaryRows:timeline.filter(x=>x.kind==='boundary'||x.kind==='visibility'&&x.subtype!=='visibility-change').length});}else growthMissing++;
      let state='unknown',before=null,pending=null;
      const endPending=()=>{if(!pending)return;const x=pending,r={documentOrdinal:d.ordinal,transitionTs:x.t,beforeAgeMs:x.before?x.t-x.before.t:null,afterDelayMs:x.after?x.after.t-x.t:null,activeHandshakeDelayMs:x.handshake,postLongTaskRows:x.taskRows,postLongTaskMs:x.taskRows?x.taskMs:null,postSlowInputRows:x.inputRows,postMaxInputDelayMs:x.maxInputDelay};
        if(!x.after)reactivation.missingAfter++;else {reactivation.observedFreshAfter++;reactivation.afterSampleDelays.push(r.afterDelayMs);if(x.before)addPair(x.before,x.after,r);}
        if(x.handshake!==null)reactivation.visibleActiveHandshakeDelays.push(x.handshake);if(x.taskRows)reactivation.postTaskWindows.push({rows:x.taskRows,ms:x.taskMs});if(x.inputRows)reactivation.postInputWindows.push({rows:x.inputRows,maxDelayMs:x.maxInputDelay});reactivation.recent.push(r);pending=null;};
      for(let i=0;i<timeline.length;){let j=i+1;while(j<timeline.length&&timeline[j].t===timeline[i].t)j++;const rows=timeline.slice(i,j),t=rows[0].t,markers=rows.filter(x=>['visibility','boundary'].includes(x.kind)),samples=rows.filter(x=>x.kind==='pressure');i=j;
        if(pending&&t-pending.t>120000)endPending();
        // Same-time competing markers or multiple pressure samples cannot establish order.
        if(markers.length>1||samples.length>1){reactivation.ambiguousTimestampRows+=rows.length;endPending();state='unknown';before=null;continue;}
        if(markers.length){const m=markers[0];if(rows.length>1)reactivation.ambiguousTimestampRows+=rows.length-1;
          if(m.kind==='boundary'){endPending();state='unknown';before=null;continue;}
          if(m.subtype==='visibility-change'&&state==='hidden'&&m.vis==='visible'){endPending();reactivation.observedHiddenToVisibleTransitions++;const prior=before&&t>before.t&&t-before.t<=600000?before:null;if(!prior)reactivation.missingBefore++;pending={t,before:prior,after:null,handshake:null,taskRows:0,taskMs:0,inputRows:0,maxInputDelay:null};}
          else if(m.vis!=='visible'||m.subtype!=='visibility-change'){endPending();}
          if(m.vis!==state||m.subtype!=='visibility-change')before=null;state=m.vis;continue;
        }
        const x=samples[0];if(x){if(state==='hidden'&&x.state==='hidden')before=x;if(pending&&!pending.after&&state==='visible'&&['focused','visible-unfocused','visible-focus-unknown'].includes(x.state)&&t>pending.t)pending.after=x;}
        if(!pending||state!=='visible'||t<=pending.t)continue;
        for(const r of rows){if(r.kind==='handshake'&&pending.handshake===null)pending.handshake=t-pending.t;
          if(t-pending.t<=30000&&r.kind==='task'&&r.start>=pending.t&&r.end<=pending.t+30000){pending.taskRows++;pending.taskMs+=r.ms;}
          if(t-pending.t<=30000&&r.kind==='input'&&r.start>=pending.t&&r.start<=pending.t+30000){pending.inputRows++;pending.maxInputDelay=Math.max(pending.maxInputDelay??0,r.delay);}}
      }
      endPending();
    }
    const median=a=>{if(!a.length)return null;const b=a.slice().sort((x,y)=>x-y),i=Math.floor(b.length/2);return b.length%2?b[i]:(b[i-1]+b[i])/2;};
    for(const [k,a] of Object.entries(reactivation.metrics))reactivation.metrics[k]={pairs:a.length,medianBefore:median(a.map(x=>x.before)),medianAfter:median(a.map(x=>x.after)),medianPairedDelta:median(a.map(x=>x.delta))};
    for(const key of ['afterSampleDelays','visibleActiveHandshakeDelays']){const a=reactivation[key];reactivation[key]={samples:a.length,medianMs:median(a),maximumMs:a.length?max(a,x=>x):null};}
    reactivation.postTaskWindows={windowsWithRetainedTasks:reactivation.postTaskWindows.length,medianObservedTaskMs:median(reactivation.postTaskWindows.map(x=>x.ms))};
    reactivation.postInputWindows={windowsWithRetainedSlowInputs:reactivation.postInputWindows.length,medianWindowMaxInputDelayMs:median(reactivation.postInputWindows.map(x=>x.maxDelayMs))};
    reactivation.recent.sort((a,b)=>b.transitionTs-a.transitionTs);reactivation.recent=reactivation.recent.slice(0,20);
    const documentCoverage={withSchedulerSamples:0,withPositiveDeferralSamples:0,withExplicitActiveHandshake:0,withTraceReceived:0,withNoResponse:0,withBothTraceReceivedAndNoResponse:0,withPositiveDeferralsAndTraceReceived:0};
    for(const d of docs.values()){if(d.lifecycleMetricRows)documentCoverage.withSchedulerSamples++;if(d.positiveDeferralRows)documentCoverage.withPositiveDeferralSamples++;if(d.activeHandshakes)documentCoverage.withExplicitActiveHandshake++;if(d.links.has('trace-received'))documentCoverage.withTraceReceived++;if(d.links.has('no-response'))documentCoverage.withNoResponse++;if(d.links.has('trace-received')&&d.links.has('no-response'))documentCoverage.withBothTraceReceivedAndNoResponse++;if(d.positiveDeferralRows&&d.links.has('trace-received'))documentCoverage.withPositiveDeferralsAndTraceReceived++;}
    const growthPositive=growth.filter(x=>x.deltaHeapBytes>0),growthNegative=growth.filter(x=>x.deltaHeapBytes<0);
    return {schemaVersion:1,scopedDocuments:docs.size,unscopedRows,byState,invalidTaskRows,invalidFrameRows,backgroundActivity:{basis:'hidden-at-observation',minuteMs:60000,minimumTaskRows:3,minimumTaskMs:250,flaggedDocuments:background.length,top:background.sort((a,b)=>b.peakMinute.ms-a.peakMinute.ms||a.documentOrdinal-b.documentOrdinal).slice(0,20)},qolLifecycle:{...lifecycle,documentCoverage,adaptiveLifecycleState:adaptiveCounterKeys.some(k=>lifecycle.fields[k].positiveSamples&&/^adaptiveLifecycle(?:Transitions|BackgroundEntries|IdleEntries|DeepEntries|Resumes|CacheReleases)$/.test(k))?'positive-lifecycle-counter-evidence':adaptivePhaseSamples||adaptiveCounterKeys.some(k=>lifecycle.fields[k].samples)?'fields-observed-no-positive-transition-or-release':'not-verified',adaptivePhaseCodes:{samples:adaptivePhaseSamples,counts:[...adaptivePhases].sort((a,b)=>a[0]-b[0]).map(([code,samples])=>({code,samples}))},note:'Existing handshake, trace link and intentional deferral samples only. Positive deferral samples and link states can coexist in a document and do not establish simultaneity. Counter maxima are not totals; absence, no-response or handshake-only is not proof of failure or intentional suspension. Browser freeze/resume markers are not QoL suspension. Adaptive phase codes are retained as numeric observations without assigning state names. Positive generation counters do not establish lifecycle transitions; sampled release counts are not bytes or measured memory savings. Resume dispatch wall time is not full wake latency.'},reactivation,thirdPartyResources:{rows:resourceRows,unscopedRows:unscopedResourceRows,groups:[...resources.values()].sort((a,b)=>a.hostGroup.localeCompare(b.hostGroup)||a.initiator.localeCompare(b.initiator)||a.representation.localeCompare(b.representation)),note:'Top-document Resource Timing observations only. Individual outliers and aggregates can overlap; never add representations. Frame initiator means a resource attributed to frame/iframe initiation, not a live frame count. Zero transfer may be cache or unavailable timing. No iframe census or shared-process ownership.'},memoryGrowth:{comparableDocuments:growthComparable,documentsWithoutComparableFreshHeap:growthMissing,positiveDeltaDocuments:growthPositive.length,negativeDeltaDocuments:growthNegative.length,unchangedDocuments:growth.length-growthPositive.length-growthNegative.length,medianPairedDeltaBytes:median(growth.map(x=>x.deltaHeapBytes)),topGrowth:growthPositive.sort((a,b)=>b.deltaHeapBytes-a.deltaHeapBytes||a.documentOrdinal-b.documentOrdinal).slice(0,20),note:'First/last fresh full page-pressure heap samples in the same document. Boundaries and native workload can confound comparisons; growth is not a leak. Browser JS heap may be shared across documents; never sum as process memory.'},note:'Visibility/focus at capture, not necessarily throughout task intervals. Long Task and animation frame observations can overlap; never add their durations as CPU. Background candidates are fixed UTC minute bins, not continuous activity. Missing samples are not zero activity. Reactivation pressure pairs are observational, same-document, within ten minutes before and two minutes after (existing hidden/visible pressure sampling cadence), near pairs within 30 seconds on either side reported separately; no intervening retained boundary. Post-activation activity uses a separate 30-second window. Observation delays are not restoration latency. No OS process/PID, shared-process memory or true CPU measurement is available.'};
  }
  // A row's directly reported version is distinct from its document context.
  // Never relabel a mixed document with the last (or newest) version observed.
  const validQolVersion=v=>typeof v==='string'&&/^[0-9]{1,5}\.[0-9]{1,5}\.[0-9]{1,5}$/.exec(v)?.[0]===v;
  function directQolVersion(e){
    if(e?.qolVersionEvidence?.state==='conflicting')return {state:'conflicting',version:null};
    if(e?.qolVersionEvidence?.state==='invalid')return {state:'invalid',version:null};
    const vs=[e?.qolVersion,e?.payload?.qolVersion,e?.qolIdentity?.version,e?.qolVersionEvidence?.version].filter(v=>v!=null&&v!=='');
    if(!vs.length)return {state:'missing',version:null};
    if(vs.some(v=>!validQolVersion(v)))return {state:'invalid',version:null};
    if(new Set(vs).size!==1)return {state:'conflicting',version:null};
    return {state:'explicit',version:vs[0]};
  }
  function qolVersionContext(events){
    const relevant=e=>e.type==='qol'||e.type==='lifecycle'&&e.subtype==='page-start'||e.type==='dom'&&e.subtype==='mutation-batch'||e.type==='performance'&&['long-task','long-animation-frame'].includes(e.subtype);
    const docs=new Map(),versions=new Map(),rows=events.filter(relevant);
    const directRows={explicit:0,missing:0,invalid:0,conflicting:0};let unscopedRows=0;
    for(const e of rows){const v=directQolVersion(e),k=scopeKey(e);directRows[v.state]++;if(!k||!validTime(e.ts)){unscopedRows++;continue;}let d=docs.get(k);if(!d){d={versions:new Map(),conflict:false};docs.set(k,d);}if(v.state==='conflicting'||v.state==='invalid')d.conflict=true;if(v.version){const old=d.versions.get(v.version);d.versions.set(v.version,Math.min(old??e.ts,e.ts));}}
    const resolve=e=>{const v=directQolVersion(e);if(v.state==='explicit')return {version:v.version,basis:'explicit'};if(v.state==='conflicting'||v.state==='invalid')return {version:null,basis:v.state};const d=docs.get(scopeKey(e));if(!d||!validTime(e.ts))return {version:null,basis:'unscoped'};if(d.conflict||d.versions.size>1)return {version:null,basis:'mixed-or-conflicting-document'};if(!d.versions.size)return {version:null,basis:'no-version-evidence'};const [version,first]=d.versions.entries().next().value;if(e.ts<first)return {version:null,basis:'before-first-version-evidence'};return {version,basis:'single-version-document-context'};};
    const documentCoverage={singleVersion:0,multipleVersions:0,conflictingOrInvalid:0,noVersion:0};
    for(const d of docs.values()){if(d.conflict)documentCoverage.conflictingOrInvalid++;else if(d.versions.size>1)documentCoverage.multipleVersions++;else if(d.versions.size===1)documentCoverage.singleVersion++;else documentCoverage.noVersion++;}
    const attribution={explicit:0,'single-version-document-context':0,'mixed-or-conflicting-document':0,'no-version-evidence':0,'before-first-version-evidence':0,unscoped:0,conflicting:0,invalid:0};
    for(const e of rows){const v=resolve(e);attribution[v.basis]++;if(v.version){let x=versions.get(v.version);if(!x){x={version:v.version,explicitRows:0,contextRows:0};versions.set(v.version,x);}x[v.basis==='explicit'?'explicitRows':'contextRows']++;}}
    return {resolve,report:{schemaVersion:1,relevantRows:rows.length,unscopedRows,directRows,scopedDocuments:docs.size,documentCoverage,attribution,versionCohorts:[...versions.values()].sort((a,b)=>a.version.localeCompare(b.version)),note:'QoL, page-start, DOM mutation, Long Task and Long Animation Frame rows only. Explicit version fields are separate from single-version document context; context requires earlier or simultaneous version evidence and no contradictory retained version. Unknown rows stay unknown. Does not prove current extension installation, continuous runtime presence, or comparable performance workloads.'}};
  }

  // QoL 0.3.23 compatibility: separate cumulative producer snapshots from
  // observed browser events. Report missing, duplicate and conflicting rows.
  const syncOverlapKeys=['longTasksWithQolMeasuredSyncOverlap','longTasksWithQolWallOnlyOverlap'];
  const ledgerKeys=['generationMetadataSubmitted','generationMetadataRetained','generationMetadataLedgerCandidates','generationMetadataLedgerAdded','generationMetadataLedgerUpdated','generationMetadataLedgerSaved','generationMetadataLedgerFailures','generationMetadataTerminalFailures','generationMetadataWriteAttempts','generationMetadataSaveFailures'];
  const syncNum=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=1e12?v:null;
  const syncCount=v=>Number.isSafeInteger(v)&&v>=0&&v<=1e12?v:null;
  const own=(o,k)=>Object.prototype.hasOwnProperty.call(o||{},k);
  const unavailable=v=>v==null||v==='[REDACTED]'||v==='[MAX_DEPTH]'||v?.redacted===true||v?.changed===true;
  const readAgreed=(sources,key,validate)=>{const a=sources.filter(s=>own(s,key)).map(s=>s[key]).filter(x=>!unavailable(x));return a.length&&a.every(x=>validate(x)&&x===a[0])?a[0]:undefined;};
  function syncMetricSample(e){
    if(e?.type!=='qol'||e.subtype!=='metrics')return null;
    const projected=own(e,'qolSyncMetricEvidence'),p=projected?{}:e.payload||{},prior=projected?(e.qolSyncMetricEvidence||{}):(p.qolSyncMetrics||{}),out={};
    if(own(p,'routePerformanceScope')||own(prior,'routePerformanceScope')){
      const inputs=[p,prior].filter(x=>own(x,'routePerformanceScope')),reasons=[],details=[];
      const vals=inputs.map(x=>SCIQolScope.routeScope(x.routePerformanceScope,undefined,(r,d)=>{const reason=x.routePerformanceScope===null?(SCIQolScope.rejectionReason(x.routePerformanceRejection)||'unavailable-before-report'):r;reasons.push(reason);details.push(x.routePerformanceScope===null?SCIQolScope.rejectionDetail(x.routePerformanceRejectionDetail,reason):d??null);}));
      out.routePerformanceScope=vals.every(x=>x&&JSON.stringify(x)===JSON.stringify(vals[0]))?vals[0]:null;
      if(!out.routePerformanceScope){out.routePerformanceRejection=reasons.length&&reasons.every(r=>r===reasons[0])&&vals.every(x=>!x)?reasons[0]:'conflicting-projection';if(out.routePerformanceRejection!=='conflicting-projection'&&details.length&&details[0]&&details.every(d=>JSON.stringify(d)===JSON.stringify(details[0])))out.routePerformanceRejectionDetail=details[0];}
    }
    for(const [name,keys,source] of [['overlap',syncOverlapKeys,p.counters?.scheduler],['ledger',ledgerKeys,p.counters?.storage]]){
      const values={};for(const k of keys){const v=readAgreed([source,prior[name]],k,x=>syncCount(x)!==null);if(v!==undefined)values[k]=v;}
      if(Object.keys(values).length)out[name]=values;
    }
    return Object.keys(out).length?out:null;
  }
  function currentRouteFamily(e){
    try{const u=new URL(e.pageUrl||e.url);if(!['spicychat.ai','www.spicychat.ai'].includes(u.hostname))return 'unknown';const path=u.pathname.replace(/^\/[a-z]{2}(?:-[a-z]{2,4})?(?=\/)/i,'');if(/^\/lorebook\/edit\//.test(path))return 'lorebook-editor';if(/^\/rulebook\/edit\//.test(path))return 'rulebook-editor';if(/^\/story(?:\/|$)/.test(path))return 'story';if(/^\/stories(?:\/|$)/.test(path))return 'stories';if(/^\/(?:discover|discovery)(?:\/|$)/.test(path))return 'discover';if(path==='/'||path==='')return 'home';if(/^\/chat\//.test(path))return 'chat';if(/^\/chats(?:\/|$)/.test(path))return 'chats';if(/^\/favorite-bots(?:\/|$)/.test(path))return 'favorites';if(/^\/my-creations\/lorebooks(?:\/|$)/.test(path))return 'my-lorebooks';return 'other';}catch{return 'unknown';}
  }
  function routePerformance(events,versionContext=null){
    const groups=new Map(),resolve=(versionContext||qolVersionContext(events)).resolve;let observed=0,invalid=0,unscoped=0,duplicateSnapshots=0,omittedVisitRows=0,visitBudget=0,signatureBudget=0;const invalidReasons={},invalidCurrentRoutes={},currentRouteSamples={},rejectedCounterExamples=[],unavailableOrigins={},rejectionsByVersion={};let rejectedCounterDetailRows=0;
    for(const e of events){const sample=syncMetricSample(e);if(!sample||!own(sample,'routePerformanceScope'))continue;observed++;const current=currentRouteFamily(e);currentRouteSamples[current]=(currentRouteSamples[current]||0)+1;
      const p=sample.routePerformanceScope,k=scopeKey(e);if(!p){invalid++;const reason=sample.routePerformanceRejection||'unavailable-before-report';invalidReasons[reason]=(invalidReasons[reason]||0)+1;const route=currentRouteFamily(e);invalidCurrentRoutes[route]=(invalidCurrentRoutes[route]||0)+1;const detail=sample.routePerformanceRejectionDetail;const version=resolve(e).version||'unknown',vb=rejectionsByVersion[version]||(rejectionsByVersion[version]={});vb[reason]=(vb[reason]||0)+1;if(reason==='scope-unavailable'||reason==='unavailable-before-report'){const origin=detail?.availability||'legacy-unavailable';unavailableOrigins[origin]=(unavailableOrigins[origin]||0)+1;}if(detail&&!detail.availability){rejectedCounterDetailRows++;if(rejectedCounterExamples.length<20)rejectedCounterExamples.push({reason,...detail});}continue;}if(!k||!validTime(e.ts)){unscoped++;continue;}
      const v=resolve(e),key=JSON.stringify([k,p.documentGroup,p.reset]);let g=groups.get(key);
      if(!g){if(groups.size>=10000){omittedVisitRows+=p.visits.length;continue;}g={version:v.version,versionSet:new Set(),unknownVersion:false,visits:new Map(),snapshotSignatures:new Set(),maxAge:0};groups.set(key,g);}
      if(v.version)g.versionSet.add(v.version);else g.unknownVersion=true;
      const sig=JSON.stringify(p);if(g.snapshotSignatures.has(sig)){duplicateSnapshots++;continue;}if(g.snapshotSignatures.size<64&&signatureBudget<10000){g.snapshotSignatures.add(sig);signatureBudget++;}
      g.maxAge=Math.max(g.maxAge,p.documentAgeMs);
      for(const r of p.visits){let h=g.visits.get(r.visit);if(!h){if(g.visits.size>=4096||visitBudget>=20000){omittedVisitRows++;continue;}h={rows:0,latest:null,age:-1,conflict:false};g.visits.set(r.visit,h);visitBudget++;}h.rows++;
        const old=h.latest;if(old){if(old.route!==r.route){h.conflict=true;continue;}
          const earlier=p.documentAgeMs<h.age?r:old,later=p.documentAgeMs<h.age?old:r;
          const monotone=['elapsedMs','count','totalMs','maxMs','overlap','syncOverlap','inputCount','worstInputMs'];
          if(monotone.some(f=>earlier[f]!==undefined&&later[f]!==undefined&&later[f]+0.1<earlier[f])||p.documentAgeMs===h.age&&JSON.stringify(old)!==JSON.stringify(r)){h.conflict=true;continue;}
          if(earlier.steps&&later.steps&&Object.entries(earlier.steps).some(([f,x])=>later.steps[f]&&['calls','totalWallMs','maxWallMs'].some(k=>later.steps[f][k]+0.1<x[k]))){h.conflict=true;continue;}
        }
        if(!old||p.documentAgeMs>h.age){h.latest=r;h.age=p.documentAgeMs;}
      }
    }
    let accepted=0,conflicting=0,stepsUnavailable=0;const routes=new Map(),detail=[];
    for(const g of groups.values())for(const h of g.visits.values()){g.version=g.versionSet.size===1&&!g.unknownVersion?[...g.versionSet][0]:null;if(g.versionSet.size>1||h.conflict||!h.latest){conflicting++;continue;}const r=h.latest;accepted++;if(!r.steps)stepsUnavailable++;
      const key=JSON.stringify([g.version,r.route]),a=routes.get(key)||{version:g.version,route:r.route,visits:0,elapsedMs:0,counts:{},steps:{},stepsAvailableVisits:0,omittedStepLabels:0};a.visits++;a.elapsedMs+=r.elapsedMs;
      for(const f of ['count','totalMs','maxMs','overlap','syncOverlap','inputCount','worstInputMs'])if(r[f]!==undefined){const m=a.counts[f]||{samples:0,value:0};m.samples++;m.value=['maxMs','worstInputMs'].includes(f)?Math.max(m.value,r[f]):m.value+r[f];a.counts[f]=m;}
      if(r.steps){a.stepsAvailableVisits++;a.omittedStepLabels+=r.omittedStepLabels||0;for(const [f,x] of Object.entries(r.steps)){const m=a.steps[f]||{visits:0,calls:0,totalWallMs:0,maxWallMs:0};m.visits++;m.calls+=x.calls;m.totalWallMs+=x.totalWallMs;m.maxWallMs=Math.max(m.maxWallMs,x.maxWallMs);a.steps[f]=m;}}
      routes.set(key,a);if(detail.length<100)detail.push({version:g.version,...r});
    }
    const unavailableSnapshots=(invalidReasons['scope-unavailable']||0)+(invalidReasons['unavailable-before-report']||0);
    const conflictingSnapshots=invalidReasons['conflicting-projection']||0;
    return {schemaVersion:1,observedSnapshots:observed,invalidSnapshots:invalid,unavailableSnapshots,conflictingSnapshots,rejectedOtherSnapshots:invalid-unavailableSnapshots-conflictingSnapshots,invalidReasons,invalidCurrentRoutes,currentRouteSamples,unavailableOrigins,rejectionsByVersion,rejectedCounterDetailRows,rejectedCounterExamples,unscopedSnapshots:unscoped,duplicateSnapshots,scopes:groups.size,acceptedVisits:accepted,conflictingVisits:conflicting,stepsUnavailableVisits:stepsUnavailable,omittedVisitRows,detailOmitted:Math.max(0,accepted-detail.length),routes:[...routes.values()].sort((a,b)=>String(a.version).localeCompare(String(b.version))||a.route.localeCompare(b.route)),visitExamples:detail,note:'Producer route-visit snapshots, latest retained cumulative value per document-group/reset/visit; conflicting version groups excluded. Duplicate snapshot detection is bounded. Not added to Inspector browser totals. No raw QoL document IDs or URLs. Counts with fewer samples than visits are incomplete. Evicted or unmeasured visits remain unknown; wall and synchronous overlap are correlations, not CPU attribution.'};
  }
  function syncCounterReport(events,versionContext=null){
    const groups=new Map(),resolve=(versionContext||qolVersionContext(events)).resolve;let unscoped=0,overlapSamples=0,ledgerSamples=0;
    for(const e of events){const p=syncMetricSample(e);if(!p?.overlap&&!p?.ledger)continue;const d=scopeKey(e);if(!d||!validTime(e.ts)){unscoped++;continue;}const v=resolve(e),key=JSON.stringify([d,v.version]);const g=groups.get(key)||{version:v.version,overlap:{},ledger:{}};for(const name of ['overlap','ledger'])if(p[name]){if(name==='overlap')overlapSamples++;else ledgerSamples++;for(const [k,x] of Object.entries(p[name])){const r=g[name][k]||{samples:0,maxReported:0};r.samples++;r.maxReported=Math.max(r.maxReported,x);g[name][k]=r;}}groups.set(key,g);}
    const versions=new Map();for(const g of groups.values()){const a=versions.get(g.version)||{version:g.version,documents:0,overlap:{},ledger:{}};a.documents++;for(const name of ['overlap','ledger'])for(const [k,x] of Object.entries(g[name])){const r=a[name][k]||{documents:0,samples:0,maxReported:0};r.documents++;r.samples+=x.samples;r.maxReported=Math.max(r.maxReported,x.maxReported);a[name][k]=r;}versions.set(g.version,a);}
    return {schemaVersion:1,overlapSamples,ledgerSamples,unscopedSamples:unscoped,versions:[...versions.values()].sort((a,b)=>String(a.version).localeCompare(String(b.version))),note:'Sampled maxima, never sums of cumulative snapshots or account-wide totals. QoL scheduler may emit default zeros; zero is not proof of measured activity. Ledger/display counters are producer observations, not per-message durable receipts or new native generations. Imported model rows are not consumed.'};
  }
  const exportOperations=new Set(['api-history-export','api-history-append','api-history-resume','api-history-progress','saved-chain-audit','api-export-file','load-older-messages','staged-chain-audit','staged-chain-repair','ordinary-checkpoint-restore','copy-clipboard']);
  const exportComplete=new Set(['chain-start-count-consistent','endpoint-exhausted-count-consistent','active-chain-verified-native-count-advisory']);
  const exportIncomplete=new Set(['pagination-unverified','incremental-snapshot-unverified','active-chain-conflict-unverified','snapshot-changed-unverified','endpoint-ended-unverified']);
  const exportOutcomes=new Set(['api-exhausted','api-chain-start','api-cursor-loop','api-cursor-missing','api-cursor-stalled','api-no-progress','api-interrupted','android-in-memory-limit','lock-busy','repair-request-failed','graph-confirmation-failed','copied','clipboard-rejected','copy-preparation-failed','history-incomplete','large-chat','not-ready','stopped','paused','cancelled','partial-requested','appended','no-new-rows','append-not-confirmed','restored','checked','contradictions','file-saved','download-completed','download-interrupted','download-in-progress','download-unconfirmed','file-error','completed','failed','error','api-error','recovery-paused','auto-appended','retry-saved-boundary','repair-page-rejected','graph-path-confirmed','history-failed','fetching','recovering-updated-conversation','continuing-saved-recovery','restoring-checkpoint','checking-broken-history-link-with-a-smaller-request','resuming-saved-branch-recovery','confirming-explicit-predecessor-path','checking-saved-recovery-chain','refreshed-current-history','preparing-branch-recovery']);
  const exportNumbers=['pages','expectedCount','rawUniqueCount','duplicateRawRows','missingRawIds','filteredCount','chainBreaks','linksChecked','requests','cachedMessagesReused','newlyRetrievedMessages','elapsedMs','originalRetrievalMs','currentRetrievalMs','currentVerificationMs','currentRestoreMs','currentRunMs','requestMs','networkMs','checkpointMs','chainVerificationCpuMs','rawRowsChecked','distinctSavedIds','duplicateSavedIds','contradictions','originalLinksChecked','originalContradictions','missingLinkEvidence','explicitStartBeforeEnd','examplesOmitted','verificationWallMs','pageReadWallMs','comparisonCpuMs','fileGenerationWallMs','compressionPipelineWallMs','fileTotalWallMs','serializationCpuMs','encodingCpuMs','pipelineWallMs','sinkWriteWallMs','downloadConfirmationWallMs','outputBytes','retries','authRefreshes','recoveryPagesScanned','recoveryPagesSaved','recoveryPagesThisRun','recoveryRowsSaved','recoveryRequests','recoveryBatches','priorPages','paginationRetries','previousChainBreaks','pagesExpected','pagesRead','rawRows','identityRows','uniqueIdentities','verifiedActiveChainLength','orderedVerifiedPrefix','activeExportRows','duplicateIdentities','conflictingDuplicates','missingIdentities','missingParents','pendingTailParent','cycles','cycleIdentities','disconnectedIdentities','explicitRoots','earlyRoots','paginationGaps','cursorConflicts','adjacencyConflicts','invalidPageEvidence','metadataConflicts','firstIssuePage','firstIssueRow','verifiedLinks','structuralIssues','confirmedOffPathRows','confirmedPathRows','offPathRows','pathRows','requestedLimit','responseRows','returnedRows','savedPages','savedRows','verifiedRows','verifiedResponsePrefix','etaMs','repairEpisode'];
  function chatExportSample(e){
    if(e?.type!=='qol'||e.subtype!=='operation-end'||e.feature!=='chat-export'||!exportOperations.has(e.operation))return null;
    // Earlier exports attach a narrower projection beside raw metadata. Use both
    // only when the retained values agree; a missing legacy field is not zero.
    const prior=e.qolChatExportTerminalEvidence,p=e.payload||{};
    if(prior?.operation!==undefined&&prior.operation!==e.operation)return null;
    const m=[prior,e.meta,p.meta,p.result?.meta,p,p.chatExportEvidence],src=[...m,...m.map(x=>x?.currentSessionTimings),...m.map(x=>x?.currentExportTimings)];const out={operation:e.operation};
    const outcome=readAgreed([prior,e,p,p.chatExportEvidence],'outcome',x=>exportOutcomes.has(x));if(outcome!==undefined)out.outcome=outcome;
    for(const k of exportNumbers){const x=readAgreed(src,k,v=>syncNum(v)!==null);if(x!==undefined)out[k]=x;}
    const cumulative=readAgreed(src.flatMap(x=>[{wall:x?.cumulativeSessionWallMs},{wall:x?.cumulativeExportWallMs},{wall:x?.cumulativeWallMs}]),'wall',v=>syncNum(v)!==null);if(cumulative!==undefined)out.cumulativeWallMs=cumulative;
    const diff=readAgreed(src,'rawCountDifference',x=>Number.isSafeInteger(x)&&Math.abs(x)<=1e9);if(diff!==undefined)out.rawCountDifference=diff;
    for(const k of ['headChanged','rawCountMatches','compressionEnabled','previousComplete','previousHeadChanged','previousCountChanged','auditComplete','canResume','baseMatches','accepted','agrees','agreesWithOriginalPrefix','mismatchParentInResponse','initialActivation','initialFocus']){const x=readAgreed(src,k,v=>typeof v==='boolean');if(x!==undefined)out[k]=x;}
    for(const [k,valid] of [['completeness',x=>exportComplete.has(x)||exportIncomplete.has(x)],['elapsedTimingKind',x=>['current-session-wall','legacy-cumulative-session-wall'].includes(x)],['format',x=>['json','json.gz','html','txt','text','markdown','md'].includes(x)]]){const x=readAgreed(src,k,valid);if(x!==undefined)out[k]=x;}
    for(const [k,allowed] of Object.entries({errorKind:['branch-recovery-page-limit','branch-recovery-link-conflict','branch-recovery-paused','branch-recovery-audit-review','branch-recovery-audit-unavailable','branch-recovery-batch-size','branch-recovery-head-changed','branch-recovery-head-unavailable','branch-recovery-size-limit','branch-recovery-stage-changed','checkpoint-route-mismatch','checkpoint-timeout','checkpoint-error','foreground-or-route-changed','invalid-history-page','export-lock-busy','export-error','file-error'],firstIssueKind:['none','missing-parent','conflicting-duplicate','cycle','pagination-gap','cursor-conflict','adjacency-conflict','missing-identity','missing-link-evidence','invalid-page-evidence','metadata-conflict'],rootStatus:['missing-parent','explicit-root','unknown'],repairAssessment:['retry-saved-boundary','graph-path-confirmed','repair-page-rejected'],checkpointAction:['get','put','delete'],repairMode:['explicit-parent-path'],deferredClipboard:['requested'],previousReason:['api-exhausted','api-chain-start','api-error','cancelled','paused']})){const v=readAgreed(src,k,x=>allowed.includes(x));if(v!==undefined)out[k]=v;}
    for(const k of ['previousHeadOverlap','firstMismatchRow','expectedParentPosition','mismatchParentPosition']){const x=readAgreed(src,k,v=>Number.isSafeInteger(v)&&v>=-1&&v<=1e9);if(x!==undefined)out[k]=x;}
    const http=readAgreed(src,'lastHttpStatus',v=>Number.isInteger(v)&&(v===0||v>=100&&v<=599));if(http!==undefined)out.lastHttpStatus=http;
    return out;
  }
  function chatExportStage(r){
    const k=r.errorKind,o=r.outcome,op=r.operation;
    if(op==='api-export-file'){
      if(['file-saved','download-completed','download-unconfirmed','download-in-progress','download-interrupted','cancelled'].includes(o))return 'file-save';
      return 'file-pipeline'; // file-error may be assembly, writing or confirmation
    }
    if(op==='copy-clipboard')return ['history-failed','history-incomplete'].includes(o)?'history-before-copy':o==='copy-preparation-failed'?'copy-preparation':'clipboard';
    if(k==='checkpoint-route-mismatch'||k==='checkpoint-timeout'||k==='checkpoint-error'){
      return r.pages===0&&r.checkpointAction==='get'?'checkpoint-preflight':'checkpoint-access';
    }
    if(k==='foreground-or-route-changed')return 'route-or-foreground';
    if(k==='export-lock-busy'||o==='lock-busy')return 'export-admission';
    if(op==='staged-chain-audit'||op==='saved-chain-audit'||op==='staged-chain-repair'||k?.startsWith('branch-recovery-')||o==='graph-confirmation-failed')return 'chain-recovery-or-audit';
    if(o==='android-in-memory-limit')return 'android-memory-limit';
    if(k==='invalid-history-page'||['api-cursor-loop','api-cursor-missing','api-cursor-stalled','api-no-progress'].includes(o))return 'history-pagination';
    if(r.lastHttpStatus>=400)return 'history-http';
    if(exportIncomplete.has(r.completeness))return 'chain-verification';
    if(exportComplete.has(r.completeness))return 'verified-capture';
    if(op==='ordinary-checkpoint-restore')return 'checkpoint-restore';
    if(op==='api-history-progress')return 'history-progress';
    return 'history-stage-unreported';
  }
  function chatExportEvidence(events){
    const groups=new Map();let excludedRows=0,duplicates=0,conflicts=0;
    for(const e of events){
      const x=chatExportSample(e);if(!x)continue;const key=strictTrace(e);if(!key){excludedRows++;continue;}
      const id=JSON.stringify([key,e.traceSeq]),sig=JSON.stringify([e.sourceTs,x]),eventId=Number.isSafeInteger(e.id)&&e.id>0?e.id:null,old=groups.get(id);
      if(old){old.rows++;if(old.sig!==sig)old.conflict=true;else if(eventId!==null&&(old.eventId===null||eventId<old.eventId))old.eventId=eventId;}
      else groups.set(id,{sig,x,ts:e.sourceTs,eventId,rows:1,conflict:false});
    }
    const counts={},outcomes={},completeness={},errors={},stages={},failureStages={},audits=[],repairs=[],failures=[],progress=[],
      files={confirmed:0,unconfirmed:0,interrupted:0,error:0,unknown:0,cancelled:0},
      clipboard={confirmed:0,rejected:0,preparationFailed:0,historyIncomplete:0,other:0};
    const rows=[],outputs=[];
    for(const g of groups.values()){
      if(g.conflict){conflicts+=g.rows;continue;}duplicates+=g.rows-1;
      const r=g.x,o=r.outcome||'unknown',stage=chatExportStage(r),row={ts:g.ts,eventId:g.eventId,...r,stage};
      counts[r.operation]=(counts[r.operation]||0)+1;outcomes[o]=(outcomes[o]||0)+1;stages[stage]=(stages[stage]||0)+1;
      if(r.completeness)completeness[r.completeness]=(completeness[r.completeness]||0)+1;
      if(r.errorKind)errors[r.errorKind]=(errors[r.errorKind]||0)+1;
      if(r.errorKind||exportIncomplete.has(r.completeness)||['api-error','api-interrupted','api-cursor-loop','api-cursor-missing','api-cursor-stalled','api-no-progress','android-in-memory-limit','lock-busy','failed','error','history-failed','history-incomplete','recovery-paused','repair-page-rejected','repair-request-failed','graph-confirmation-failed','cancelled','download-interrupted','file-error','clipboard-rejected','copy-preparation-failed','stopped'].includes(o)){failures.push(row);failureStages[stage]=(failureStages[stage]||0)+1;}
      if(r.operation==='api-history-progress')progress.push(row);
      if(r.operation==='staged-chain-audit'||r.operation==='saved-chain-audit')audits.push(row);
      if(r.operation==='staged-chain-repair')repairs.push(row);
      if(r.operation==='api-export-file'){
        const k=['file-saved','download-completed'].includes(o)?'confirmed':['download-unconfirmed','download-in-progress'].includes(o)?'unconfirmed':o==='download-interrupted'?'interrupted':o==='file-error'?'error':o==='cancelled'?'cancelled':'unknown';
        files[k]++;outputs.push({...row,outputKind:'file',receiptStatus:k});
      }else if(r.operation==='copy-clipboard'){
        const k=o==='copied'?'confirmed':o==='clipboard-rejected'?'rejected':o==='copy-preparation-failed'?'preparationFailed':['history-failed','history-incomplete'].includes(o)?'historyIncomplete':'other';
        clipboard[k]++;outputs.push({...row,outputKind:'clipboard',receiptStatus:k});
      }
      rows.push({...row,chainStatus:exportComplete.has(r.completeness)?'producer-reported-verified':exportIncomplete.has(r.completeness)?'producer-reported-unverified':'unknown'});
    }
    const outputReceiptCoverage={file:counts['api-export-file']?'observed-operation-end':'not-observed',clipboard:counts['copy-clipboard']?'observed-operation-end':'not-observed',
      nativeSave:'unavailable',note:'Inspector cannot observe an Android app-private picker receipt or OS exit from these page traces. A missing receipt is unknown; preview/chain completeness is separate from saving a file or copying.'};
    return {schemaVersion:3,terminalMarkers:rows.length,excludedRows,duplicates,conflicts,operations:counts,outcomes,completeness,errors,stages,failureStages,progressMarkers:progress.length,
      failedOrInterruptedMarkers:failures.length,recentFailures:failures.sort((a,b)=>a.ts-b.ts).slice(-20),auditMarkers:audits.length,repairMarkers:repairs.length,
      recentAudits:audits.sort((a,b)=>a.ts-b.ts).slice(-20),recentRepairs:repairs.sort((a,b)=>a.ts-b.ts).slice(-20),files,clipboard,outputReceiptCoverage,recentOutputReceipts:outputs.sort((a,b)=>a.ts-b.ts).slice(-20),
      recent:rows.sort((a,b)=>a.ts-b.ts).slice(-100),note:'Explicit producer operation-end markers (including progress steps), not unique export jobs, job terminals or independently verified files. Stage labels use categorical producer evidence; broad file-pipeline failures have unknown substage. Audit and repair markers do not establish overall completeness. Native count is advisory; negative rawCountDifference is retained. Append can be unverified. Current-session, cumulative and original retrieval timings are distinct; overlapping file pipeline phases are not additive. No private job or message identities.'};
  }
  function operationTimingSample(e){
    if(e?.type!=='qol'||e.subtype!=='operation-end')return null;
    const projected=own(e,'qolOperationTimingEvidence'),p=projected?{}:e.payload||{},sources=projected?[e.qolOperationTimingEvidence]:[e,p,e.meta,p.meta,p.result?.meta,p.qolOperationTiming],out={};
    for(const [field,aliases] of Object.entries({initialSyncCallMs:['initialSyncCallMs'],activeProcessingMs:['activeProcessingMs','activeMs'],queueWaitMs:['queueWaitMs','queueDelayMs'],unattributedWallMs:['unattributedWallMs']})){
      const v=readAgreed(sources.flatMap(s=>aliases.map(k=>({value:s?.[k]}))),'value',v=>syncNum(v)!==null);if(v!==undefined)out[field]=v;
    }
    const y=projected?null:yieldEvidence(e);if(y?.state==='valid')out.explicitYieldMs=y.yieldMs;else if(projected&&syncNum(e.qolOperationTimingEvidence?.explicitYieldMs)!==null)out.explicitYieldMs=e.qolOperationTimingEvidence.explicitYieldMs;
    return Object.keys(out).length?out:null;
  }
  function operationTimingReport(events){
    const unique=new Map();let excludedRows=0,duplicates=0,conflicts=0;for(const e of events){const p=operationTimingSample(e);if(!p)continue;const d=strictTrace(e);if(!d){excludedRows++;continue;}const k=JSON.stringify([d,e.traceSeq]),sig=JSON.stringify(p),old=unique.get(k);if(old){old.rows++;if(old.sig!==sig)old.conflict=true;}else unique.set(k,{p,sig,rows:1,conflict:false});}
    const fields={};let markers=0;for(const g of unique.values()){if(g.conflict){conflicts+=g.rows;continue;}duplicates+=g.rows-1;markers++;for(const [k,v] of Object.entries(g.p)){const f=fields[k]||{samples:0,maxMs:0,totalReportedMs:0};f.samples++;f.maxMs=Math.max(f.maxMs,v);f.totalReportedMs+=v;fields[k]=f;}}
    return {schemaVersion:1,markers,excludedRows,duplicates,conflicts,fields,note:'Explicit producer timing fields only. Initial synchronous calls, active processing, queue waits, explicit yields and unattributed wall time are separate measurements; fields may overlap and must not be added. None is measured CPU time. Missing and conflicting fields are not imputed.'};
  }
  function prolongedYieldReport(events){
    const groups=new Map();let unscoped=0,invalidRows=0;
    for(const e of events){if(e.type!=='qol'||e.subtype!=='operation-end')continue;const y=yieldEvidence(e);if(!y)continue;const duration=e.durationMs??e.payload?.durationMs,valid=y.state==='valid'&&validDuration(duration);if(!valid)invalidRows++;const stream=strictTrace(e);if(!stream){unscoped++;continue;}
      const key=JSON.stringify([stream,e.traceSeq]),row=valid?{kind:listingKind(e)||'other-operation',route:currentRouteFamily(e),outcome:outcomeClass(e.outcome??e.payload?.outcome),durationMs:round10(duration),activeMs:y.activeMs,yieldMs:y.yieldMs,producer:SCIRuntimeVersion.actual(e)}:null;const old=groups.get(key),sig=JSON.stringify(row);if(old){old.rows++;if(old.sig!==sig)old.conflict=true;}else groups.set(key,{row,sig,rows:1,conflict:false});}
    let eligible=0,duplicates=0,conflicts=0;const examples=[];for(const g of groups.values()){if(g.conflict){conflicts+=g.rows;continue;}duplicates+=g.rows-1;if(!g.row)continue;eligible++;if(g.row.durationMs>=60000&&g.row.yieldMs>=.9*g.row.durationMs)examples.push(g.row);}
    return {eligible,unscoped,duplicates,conflicts,invalidRows,wallThresholdMs:60000,minYieldFraction:.9,prolongedOperations:examples.length,examples:examples.sort((a,b)=>b.durationMs-a.durationMs).slice(0,20),note:'Explicit valid wall-minus-yield timings only. Long cooperative waits are not browser freezes, CPU time or proof of a stuck operation.'};
  }
  function dislikeHelperCoverage(events){
    const groups=new Map();for(const e of events){if(e.type!=='lifecycle'||e.subtype!=='page-start'||!scopeKey(e))continue;const x=e.qolDislikeHelperProfile;if(!['exact-job-route-candidate','dislike-flag-only'].includes(x))continue;const k=scopeKey(e),v=groups.get(k)||new Set();v.add(x);groups.set(k,v);}
    let exact=0,flagOnly=0,conflicts=0;for(const v of groups.values())if(v.size>1)conflicts++;else if(v.has('exact-job-route-candidate'))exact++;else flagOnly++;
    return {exactJobRouteCandidates:exact,flagOnlyDocuments:flagOnly,conflictingDocuments:conflicts,note:'Local route/job shape at document start, not proof QoL lightweight startup ran or that a vote persisted. Existing explicit Dislike terminal report remains authoritative for producer-reported outcomes; older captures have no new profile marker.'};
  }

  const deliveryKeys=['captureEpoch','deliverySubmitted','deliveryStored','deliveryNotStored','deliveryUnconfirmed','deliveryPending','queueDepth'];
  function departureSample(e){
    if(e?.type!=='lifecycle'||e.subtype!=='page-hide')return null;
    const v=e.deliveryBeforeDeparture;if(!v||typeof v!=='object'||!deliveryKeys.every(k=>count(v[k])!==null))return null;
    if(v.deliverySubmitted!==v.deliveryStored+v.deliveryNotStored+v.deliveryUnconfirmed+v.deliveryPending)return null;
    return Object.fromEntries(deliveryKeys.map(k=>[k,v[k]]));
  }
  function departureDelivery(events){
    const latest=new Map(),pressure=new Map(),backupDocs=new Set();let invalid=0,unscoped=0,hiddenBoundaries=0,bfcache=0,unknownPersisted=0;
    for(const e of events){
      if(e.type==='lifecycle'&&e.subtype==='page-start'&&e.pageRole==='qol-bot-backup-worker'){const k=scopeKey(e);if(k)backupDocs.add(k);}
      if(e.type==='performance'&&e.subtype==='page-pressure'){const k=scopeKey(e),p=selfSample(e.inspectorSelfSample);if(k&&p&&validTime(e.ts)&&count(p.captureEpoch)!==null){const key=JSON.stringify([k,p.captureEpoch]),a=pressure.get(key)||[];a.push({ts:e.ts,p});pressure.set(key,a);}continue;}
      if(e.type!=='lifecycle'||e.subtype!=='page-hide')continue;
      const boundary=e.persisted===true?'bfcache-hide':e.persisted===false?'non-persisted-hide':'persisted-unknown';
      if(e.persisted===true)bfcache++;else if(e.persisted===false)hiddenBoundaries++;else unknownPersisted++;
      if(!own(e,'deliveryBeforeDeparture')||e.deliveryBeforeDeparture==null)continue;
      const p=departureSample(e),k=scopeKey(e);if(!p){invalid++;continue;}if(!k||!validTime(e.ts)){unscoped++;continue;}
      const old=latest.get(k);if(!old||e.ts>old.ts)latest.set(k,{ts:e.ts,p,boundary,conflict:false});else if(e.ts===old.ts&&(old.boundary!==boundary||JSON.stringify(old.p)!==JSON.stringify(p)))old.conflict=true;
    }
    const rows=[],byBoundary={};let conflicts=0,comparable=0,storedIncrease=0,pendingDecrease=0,withoutPrior=0,nonComparable=0,backupHelperDocuments=0;
    for(const [k,x] of latest){if(x.conflict){conflicts++;continue;}rows.push(x.p);if(backupDocs.has(k))backupHelperDocuments++;
      const cohort=byBoundary[x.boundary]||{documents:0,pending:0,queuedBeforeFlush:0,backupHelperDocuments:0};cohort.documents++;cohort.pending+=x.p.deliveryPending;cohort.queuedBeforeFlush+=x.p.queueDepth;if(backupDocs.has(k))cohort.backupHelperDocuments++;byBoundary[x.boundary]=cohort;
      // A BFCache document may resume and emit pressure samples after its hide;
      // use only the latest retained same-epoch pressure at/before the boundary.
      const candidates=pressure.get(JSON.stringify([k,x.p.captureEpoch]))||[];let before=null,ambiguous=false;
      for(const q of candidates){if(q.ts>x.ts)continue;if(!before||q.ts>before.ts){before=q;ambiguous=false;}else if(q.ts===before.ts&&deliveryKeys.some(f=>q.p[f]!==before.p[f]))ambiguous=true;}
      if(!before){withoutPrior++;continue;}
      if(ambiguous||!['deliverySubmitted','deliveryStored','deliveryNotStored','deliveryUnconfirmed','deliveryPending'].every(f=>count(before.p[f])!==null)||['deliverySubmitted','deliveryStored','deliveryNotStored','deliveryUnconfirmed'].some(f=>x.p[f]<before.p[f])){nonComparable++;continue;}
      comparable++;storedIncrease+=x.p.deliveryStored-before.p.deliveryStored;pendingDecrease+=Math.max(0,before.p.deliveryPending-x.p.deliveryPending);
    }
    return {nonPersistedHideMarkers:hiddenBoundaries,bfcacheHideMarkers:bfcache,unknownPersistedMarkers:unknownPersisted,validDocumentEpochSamples:rows.length,invalidSamples:invalid,unscopedSamples:unscoped,conflictingSamples:conflicts,byBoundary,backupHelperDocuments,submitted:sum(rows,x=>x.deliverySubmitted),stored:sum(rows,x=>x.deliveryStored),pending:sum(rows,x=>x.deliveryPending),queuedBeforeFlush:sum(rows,x=>x.queueDepth),unconfirmed:sum(rows,x=>x.deliveryUnconfirmed),notStored:sum(rows,x=>x.deliveryNotStored),comparablePriorPressure:comparable,withoutComparableEarlierSample:withoutPrior+nonComparable,nonComparableCounters:nonComparable,additionalAcknowledgedStored:comparable?storedIncrease:null,observedPendingDecrease:comparable?pendingDecrease:null,note:'Latest retained sample per document on an existing page-hide boundary before its own submission and final aggregate flush. BFCache hides remain separate, not document closures. Counters are document-lifetime cumulative; comparisons require the same recording epoch and an earlier or simultaneous pressure sample. Queued entries are distinct from submitted pending entries. Subsequent acknowledgements may be unavailable; no loss, final durable receipt, or current queue inference. Not added to pressure-sample totals.'};
  }
  const backupActions=new Set(['helper-created','helper-navigation','verified-editor-fields','helper-reused','helper-recycled','renderer-replaced','backup-completed']);
  function backupHelperSample(e){
    if(e?.type!=='qol'||e.feature!=='bot-backup'||!backupActions.has(e.subtype))return null;
    const p=own(e,'backupHelperEvidence')?e.backupHelperEvidence:e.payload||{},out={action:e.subtype};
    if(['background','editor'].includes(p?.source))out.source=p.source;
    if(count(p?.backgroundSeq)!==null)out.backgroundSeq=p.backgroundSeq;
    if(validTime(p?.backgroundTs))out.backgroundTs=p.backgroundTs;
    if(n(p?.durationMs)!==null&&p.durationMs<=86400000)out.durationMs=p.durationMs;
    if(p?.status==='verified')out.status='verified';
    return out;
  }
  function backupHelperWorkload(events){
    const docs=new Set(),groups=new Map();let unscoped=0,duplicates=0,conflicts=0;
    for(const e of events){if(e.type==='lifecycle'&&e.subtype==='page-start'&&e.pageRole==='qol-bot-backup-worker'&&scopeKey(e))docs.add(scopeKey(e));const p=backupHelperSample(e);if(!p)continue;
      const k=strictTrace(e);if(!k){unscoped++;continue;}const key=JSON.stringify([k,e.traceSeq]),sig=JSON.stringify(p),old=groups.get(key);if(old){old.rows++;if(sig!==old.sig)old.conflict=true;}else groups.set(key,{p,sig,rows:1,conflict:false});}
    const counts={},durations=[];let verified=0;
    for(const g of groups.values()){if(g.conflict){conflicts+=g.rows;continue;}duplicates+=g.rows-1;const p=g.p;counts[p.action]=(counts[p.action]||0)+1;if(p.action==='verified-editor-fields'&&p.status==='verified'){verified++;if(p.durationMs!==undefined)durations.push(p.durationMs);}}
    durations.sort((a,b)=>a-b);const mid=Math.floor(durations.length/2);
    return {workerTrends:workerTrends(events),observedHelperDocuments:docs.size,markersByAction:counts,verifiedFieldMarkers:verified,timedVerifiedMarkers:durations.length,medianVerifiedWallMs:durations.length?(durations[mid]+durations[Math.floor((durations.length-1)/2)])/2:null,maxVerifiedWallMs:durations.length?durations.at(-1):null,unscopedMarkers:unscoped,duplicateCopies:duplicates,conflictingRows:conflicts,note:'Document starts and forwarded producer markers are separate. Exact local v2 trace identity deduplicated; cross-recipient background broadcasts may repeat. Verified fields are not verified files, unique bots or one-to-one helper joins.'};
  }
  function workerTrends(events){
    const workers=new Map();let omitted=0;
    for(const e of events){if(e.pageRole!=='qol-bot-backup-worker'||!Number.isInteger(e.tabId))continue;
      const start=e.type==='lifecycle'&&e.subtype==='page-start',hide=e.type==='lifecycle'&&e.subtype==='page-hide',show=e.type==='lifecycle'&&e.subtype==='page-show',heap=e.type==='performance'&&e.subtype==='page-pressure'&&n(e.jsHeapUsedBytes)!==null;
      if(!start&&!hide&&!show&&!heap)continue;
      let w=workers.get(e.tabId);if(!w){if(workers.size>=128){omitted++;continue;}w={tabId:e.tabId,starts:0,bfcacheHides:0,bfcacheRestores:0,discardedStarts:0,heapSamples:0,firstHeapBytes:null,lastHeapBytes:null,peakHeapBytes:null,recent:[],omittedSequenceRows:0};workers.set(e.tabId,w);}
      if(start){w.starts++;if(e.wasDiscarded===true)w.discardedStarts++;}if(hide&&e.persisted===true)w.bfcacheHides++;if(show&&e.persisted===true)w.bfcacheRestores++;
      if(heap){w.heapSamples++;w.firstHeapBytes??=e.jsHeapUsedBytes;w.lastHeapBytes=e.jsHeapUsedBytes;w.peakHeapBytes=Math.max(w.peakHeapBytes??0,e.jsHeapUsedBytes);}
      if(w.recent.length===64){w.recent.shift();w.omittedSequenceRows++;}w.recent.push({ts:e.ts,kind:heap?'heap':e.subtype,heapBytes:heap?e.jsHeapUsedBytes:undefined,persisted:typeof e.persisted==='boolean'?e.persisted:undefined,navigationType:start?e.navigationType:undefined});
    }return {workers:[...workers.values()],omittedRows:omitted,note:'Retained tab-local observations in input order. New documents do not prove renderer replacement; sampled JS heap is not process memory.'};
  }
  function discardReport(events){
    const counts={},markers={};for(const e of events){if(e.type==='lifecycle'&&['page-start','page-show','page-hide','page-freeze','page-resume','browser-discard-state'].includes(e.subtype)){const k=e.subtype;const r=counts[k]??={rows:0,discardedTrue:0,discardedFalse:0,persistedTrue:0,reload:0};r.rows++;if(e.wasDiscarded===true)r.discardedTrue++;if(e.wasDiscarded===false)r.discardedFalse++;if(e.persisted===true)r.persistedTrue++;if(e.navigationType==='reload')r.reload++;}if(e.type==='qol'&&['tab-discard','pc-protection'].includes(e.feature)&&['discard-eligibility','discard-attempt','discard-skipped','discard-confirmed','discard-restored','protection-acquired','protection-released'].includes(e.subtype))markers[e.subtype]=(markers[e.subtype]||0)+1;}
    return {counts,markers,note:'QoL markers are producer claims; browser state and document restoration are independent. Reload does not establish intent.'};
  }
  function commonWorkloadWindows(a,b){
    const rows=meta=>{const w=meta?.fullCaptureVersions?.summary?.cumulativeWorkload?.comparisonBins;if(w?.widthMs!==300000||!Array.isArray(w.rows)||w.rows.length>576)return null;const m=new Map();for(const r of w.rows){if(!Number.isSafeInteger(r?.startTs)||r.startTs%300000||count(r.retainedObservations)===null||!r.retainedObservations||n(r.longTaskMs)===null||count(r.longTasksStarted)===null||count(r.missingTaskIntervals)===null||m.has(r.startTs))return null;m.set(r.startTs,r);}return m;};
    const x=rows(a),y=rows(b);if(!x||!y)return null;const keys=[...x.keys()].filter(k=>y.has(k)).sort((a,b)=>a-b);return {commonBins:keys.length,windowMs:keys.length*300000,firstTs:keys[0]??null,lastExclusiveTs:keys.length?keys.at(-1)+300000:null,baselineLongTasks:keys.length?sum(keys,k=>x.get(k).longTasksStarted):null,candidateLongTasks:keys.length?sum(keys,k=>y.get(k).longTasksStarted):null,baselineLongTaskMs:keys.length?sum(keys,k=>x.get(k).longTaskMs):null,candidateLongTaskMs:keys.length?sum(keys,k=>y.get(k).longTaskMs):null,baselineMissingTaskIntervals:keys.length?sum(keys,k=>x.get(k).missingTaskIntervals):null,candidateMissingTaskIntervals:keys.length?sum(keys,k=>y.get(k).missingTaskIntervals):null,note:'Common five-minute UTC bins with retained activity in both files, possibly non-contiguous. Excludes partial edge bins. No inference of complete coverage or same browser/profile.'};
  }
  return {discardReport,prolongedYieldReport,departureSample,departureDelivery,backupHelperSample,backupHelperWorkload,cancelReasonSample,operationTimingSample,operationTimingReport,syncMetricSample,routePerformance,syncCounterReport,chatExportSample,chatExportEvidence,dislikeHelperCoverage,observerOptimization,dislikeEvidence,severeListingEvidence,lifecyclePhaseCoverage,selfSample,project,coverage,retentionAccounting,selfPerformance,comparison,workload,commonWorkloadWindows,storageForwardingScope,startupAndDialogEvidence,coordinationSample,confirmationMode,multiTabEvidence,lifecycleSample,yieldEvidence,outcomeClass,listingPerformance,directQolVersion,qolVersionContext};
})();
