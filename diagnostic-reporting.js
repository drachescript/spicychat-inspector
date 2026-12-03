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
  function coverage(events,bounds={},health={},runs={}){
    const starts=events.filter(e=>e.type==='lifecycle'&&e.subtype==='page-start');
    const boundaries=events.filter(e=>e.type==='lifecycle'&&e.subtype==='recording-boundary');
    const mobiles=events.filter(e=>e.type==='performance'&&e.subtype==='mobile-trace-sampling');
    const pages=new Set(events.map(e=>e.pageId).filter(Boolean));
    const observedStarts=new Set(starts.map(e=>e.pageId).filter(Boolean));
    let withoutStart=0;for(const page of pages)if(!observedStarts.has(page))withoutStart++;
    const retained=count(bounds?.retainedEvents),cap=count(bounds?.retentionLimit),loaded=events.length;
    const issues=[];
    if((health.observerBudgetSkippedMutationRecords||0)>0)issues.push('dom-budget-omissions');
    if((health.inspectorSelfThrottleEvents||0)>0)issues.push('self-throttle-observed');
    if((sum(mobiles,e=>e.droppedEvents)||0)>0)issues.push('mobile-trace-sampling');
    if((health.resourceTimingBufferFullOccurrences||0)>0)issues.push('resource-buffer-pressure');
    if((runs.outcomes?.['terminal-not-observed']||0)>0)issues.push('export-terminal-not-observed');
    if(withoutStart)issues.push('document-start-not-retained');
    if(retained!==null&&cap!==null&&retained>=cap)issues.push('retention-cap-reached-or-exceeded');
    if(bounds?.scope==='ui-sample'&&retained!==null&&retained>loaded)issues.push('ui-sample-truncated');
    if(boundaries.some(e=>e.recording===false))issues.push('recording-stop-observed');
    if(events.some(e=>e.type==='performance'&&e.subtype==='page-pressure'&&((count(e.inspectorSelfSample?.deliveryUnconfirmed)||0)>0||(count(e.inspectorSelfSample?.deliveryNotStored)||0)>0)))issues.push('delivery-not-fully-confirmed');
    return {scope:bounds?.scope||'provided-events',retainedEvents:retained,analyzedEvents:loaded,retentionLimit:cap,retentionPrunedEvents:null,firstTs:n(bounds?.firstTs)??null,lastTs:n(bounds?.lastTs)??null,documents:pages.size,documentsWithoutObservedStart:withoutStart,recordingStarts:boundaries.filter(e=>e.recording===true).length,recordingStops:boundaries.filter(e=>e.recording===false).length,mobileSamplingMarkers:mobiles.length,mobileDroppedEvents:sum(mobiles,e=>e.droppedEvents),domSkippedRecords:events.some(e=>e.type==='dom'&&e.subtype==='mutation-batch')?n(health.observerBudgetSkippedMutationRecords):null,missingExportTerminals:n(runs.outcomes?.['terminal-not-observed']),issues,status:!loaded?'empty':issues.length?'limitations-observed':'no-explicit-limitations-observed',note:'Retained observations only. A missing start or terminal may reflect scope, retention, sampling or an operation still running. Current retention cap is not historical deletion evidence. No global completeness guarantee.'};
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
  return {selfSample,project,coverage,selfPerformance,comparison};
})();
