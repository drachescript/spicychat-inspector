/* Report-only diagnostics. No extra capture, polling, or browser actions. */
const SCI_DIAG = (() => {
  const number = v => typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null;
  const ts = e => number(e?.ts) ?? 0;
  const metricNames = new Set(('nativePacingRequested nativePacingActual nativePacingInterrupted speedBridgeRoundTrip speedBridgeTimingReceived speedBridgeTimingUnavailable speedNativeFetchBody speedNativeDecode speedBridgeHandler speedBridgeNonFetchWall speedResponseSerialize speedResponseParse speedNativeRequests speedAccountRequests speedListAttempts speedListAccepted speedHistoryAttempts speedHistoryAccepted speedHistoryRetries discoveryRetries discoveryGlobalRequests discoveryPerBotRequests discovery serialization compression encoding crc32 zipAssembly cancelDispatchSync downloadDispatchSync downloadVerificationWait checkpointDispatchSync checkpointRead checkpointWrite selectionCheckpointRead worker-serialization worker-encoding worker-compression worker-crc32 worker-zipAssembly').split(' '));
  const scopes = ['startup','discovery','retrieval','archive'];
  const supportedMetrics=[...metricNames,...scopes.flatMap(s=>[...metricNames].map(k=>s+'.'+k))];
  const speedEvents = new Set(['speed-run-configuration','speed-resume','speed-discovery-complete','speed-history-expanded-page','speed-history-failure','speed-discovery-request-failure','speed-cancel-requested','speed-resource-cleanup','speed-terminal-completion']);
  const snapshot = p => {
    const out = {};
    if (!p || typeof p !== 'object') return out;
    for (const k of ['bridgeReadsPending','workerJobsPending','downloadVerificationPending','downloadUrlGracePending']) if (number(p[k]) !== null) out[k] = p[k];
    for (const k of ['workerPresent','workerStarting','progressTimerPending','dbConnectionOpen']) if (typeof p[k] === 'boolean') out[k] = p[k];
    return out;
  };
  function compactResearch(p, out) {
    const phases = p.meta?.phases || p.phases || {};
    for (const k of supportedMetrics) {
      const v=phases[k]; if (!v || typeof v !== 'object') continue;
      const row={}; for (const f of ['wallMs','count','calls','maxWallMs']) if (number(v[f])!==null) row[f]=v[f];
      if (Object.keys(row).length) out.phases[k]=row;
    }
    for (const k of ['partsVerifiedThisAttempt','verifiedConversations','verifiedParts','stagedConversations','cacheHits','cacheMisses','pageIndex','retryCount','responseStatus','requestedPageLimit','observedRows','conversationIndex','totalConversations','temporaryEntryReferencesDiscarded','projectedTemporaryBytesDiscarded','liveHistoriesCheckpointed','reusedHistoriesProcessed','cancelToCleanupMs']) if (number(p[k])!==null) out[k]=p[k];
    for (const k of ['fresh','resumed','selectionReused','pendingDownloadReceipt','willRetry']) if (typeof p[k]==='boolean') out[k]=p[k];
    if(p.retainedHistoryCountScope==='processed-prefix-only') out.retainedHistoryCountScope=p.retainedHistoryCountScope;
    if(['messages-array','top-level-array','nested-messages-array','unknown','invalid-json','null','non-object','messages-missing','messages-null','messages-not-array'].includes(p.observedStructure))out.observedStructure=p.observedStructure;
    if(['authentication','rate-limit','history-unavailable','temporary-http','network-error','timeout','bridge-timeout','reader-busy','response-unavailable','malformed-json','unexpected-structure','page-too-large','empty-first-page','pagination-stalled','invalid-message','conflicting-message','incomplete-history','page-limit','native-read-failure','unclassified','account-changed','session-changed','response-too-large','http'].includes(p.failureClass))out.failureClass=p.failureClass;
    Object.assign(out,snapshot(p));
    for(const k of ['before','after'])if(p[k]&&typeof p[k]==='object')out[k]=snapshot(p[k]);
    return out;
  }
  function metricsByScope(phases) {
    const result={};
    for(const scope of scopes){
      const m={};for(const [k,v] of Object.entries(phases||{}))if(k.startsWith(scope+'.'))m[k.slice(scope.length+1)]=v;
      const count=k=>number(m[k]?.count), wall=k=>number(m[k]?.wallMs);
      result[scope]={available:Object.keys(m).length>0,metrics:m,nativeRequests:count('speedNativeRequests'),accountVerificationRequests:count('speedAccountRequests'),bridgeTimingReceived:count('speedBridgeTimingReceived'),bridgeTimingUnavailable:count('speedBridgeTimingUnavailable'),requestedPacingMs:wall('nativePacingRequested'),actualPacingMs:wall('nativePacingActual')};
    }
    return result;
  }
  function backgroundIntervals(events) {
    const grouped=new Map();
    for(const e of events){const p=e.payload||{},op=e.operation||p.operation,id=e.operationId||p.operationId;
      if(e.type!=='qol'||op!=='execute-background-job'||!/^bgjob-[a-z0-9-]{1,80}$/i.test(id||'')||!['operation-start','operation-end','error'].includes(e.subtype)||!ts(e))continue;
      const key=JSON.stringify([e.feature,id]),g=grouped.get(key)||{feature:e.feature,start:new Set(),end:new Set()};
      (e.subtype==='operation-start'?g.start:g.end).add(number(p.backgroundTs)??ts(e));grouped.set(key,g);
    }
    const jobs=[];let unresolved=0;
    for(const g of grouped.values()){if(g.start.size!==1||g.end.size!==1){unresolved++;continue;}const start=[...g.start][0],end=[...g.end][0];if(end<start){unresolved++;continue;}jobs.push({feature:g.feature,start,end});}
    return {jobs,unresolved};
  }
  function intervalEvidence(events, pageId, start, end, jobs) {
    if(!Number.isFinite(start)||!Number.isFinite(end)||end<start)return null;
    const out={startTs:start,endTs:end,wallMs:end-start,backgroundJobs:[],resourceGroups:{},straddlingResourceBatches:0,longTasks:0,longTaskOverlapMs:0,observerCallbackMs:0,observerBatches:0,pressureSamples:0,peakSampledJsHeapBytes:null,peakSampledDomElements:null};
    for(const j of jobs)if(j.start<end&&j.end>start)out.backgroundJobs.push({feature:j.feature,overlapMs:Math.min(end,j.end)-Math.max(start,j.start)});
    for(const e of events){if(e.pageId!==pageId)continue;const t=ts(e);
      if(e.type==='performance'&&e.subtype==='resource-summary'&&/^prod\.nd-api\.com\/(?:v2\/conversations|v2\/characters\/:id\/conversations|characters\/:id\/messages\/:id)$/.test(e.endpointGroup||'')){
        const a=number(e.firstAt),b=number(e.lastAt),n=number(e.requests),d=number(e.totalDurationMs);if(a===null||b===null||b<a||!n||d===null||b<start||a>=end)continue;
        if(a<start||b>=end){out.straddlingResourceBatches++;continue;}
        const key=e.endpointGroup,row=out.resourceGroups[key]||{observations:0,cumulativeDurationMs:0,averageDurationMs:null};row.observations+=n;row.cumulativeDurationMs+=d;row.averageDurationMs=row.cumulativeDurationMs/row.observations;out.resourceGroups[key]=row;
      }
      if(e.type==='performance'&&e.subtype==='long-task'){const a=number(e.entryStartTs),b=number(e.entryEndTs);if(a!==null&&b!==null&&b>a&&a<end&&b>start){out.longTasks++;out.longTaskOverlapMs+=Math.min(end,b)-Math.max(start,a);}}
      if(t<start||t>=end)continue;
      if(e.type==='dom'&&e.subtype==='mutation-batch'&&number(e.stats?.inspectorObserverMs)!==null){out.observerBatches++;out.observerCallbackMs+=e.stats.inspectorObserverMs;}
      if(e.type==='performance'&&e.subtype==='page-pressure'){out.pressureSamples++;for(const [k,f] of [['peakSampledJsHeapBytes','jsHeapUsedBytes'],['peakSampledDomElements','domElements']])if(number(e[f])!==null)out[k]=Math.max(out[k]??0,e[f]);}
    }
    out.backgroundJobCount=out.backgroundJobs.length;out.backgroundJobs=out.backgroundJobs.slice(0,100);return out;
  }
  function enrichResearch(events,runs,compact) {
    const jobs=backgroundIntervals(events), byPage=new Map();
    const selected=runs.slice(-20);const ids=new Set(selected.filter(r=>r.kind==='speed').map(r=>r.pageId));
    for(const e of events)if(ids.has(e.pageId)){const a=byPage.get(e.pageId)||[];a.push(e);byPage.set(e.pageId,a);}
    for(const r of selected){
      if(r.kind!=='speed'||r.structured?.association!=='unique-document-run-window')continue;
      const next=runs.find(x=>x.pageId===r.pageId&&x.startTs>r.startTs)?.startTs??Infinity;
      const local=byPage.get(r.pageId)||[],seen=new Set(),rows=[];
      for(const e of local){if(e.type!=='qol'||e.feature!=='research-export'||e.pageId!==r.pageId||!speedEvents.has(e.subtype)||ts(e)<r.startTs||ts(e)>=next||ts(e)>(r.endTs??Infinity))continue;
        const p=compact(e),key=JSON.stringify([e.subtype,ts(e),e.traceSeq??null,p]);if(seen.has(key))continue;seen.add(key);rows.push({ts:ts(e),subtype:e.subtype,...p});}
      rows.sort((a,b)=>a.ts-b.ts);const one=k=>{const a=rows.filter(x=>x.subtype===k);return a.length===1?a[0]:null;};
      const terminal=one('speed-terminal-completion'),config=one('speed-run-configuration'),discovery=one('speed-discovery-complete'),cleanup=one('speed-resource-cleanup'),cancel=rows.filter(x=>x.subtype==='speed-cancel-requested');
      const terminalAccepted=!!terminal&&(!r.completion||r.outcome===terminal.outcome);
      const p=terminalAccepted?terminal:null, phases=p?.phases||r.completion?.phases||{};
      if(p){r.structured.nativePacingRequestedMs=number(phases.nativePacingRequested?.wallMs);r.structured.nativePacingActualMs=number(phases.nativePacingActual?.wallMs);}
      if(p&&!r.completion&&p.outcome){r.endTs=p.ts;r.outcome=p.outcome;r.completion={terminalEvidence:'qol-speed-terminal-event',verifiedParts:p.verifiedParts??null};}
      const b=r.structured.phases, first=k=>b[k]?.firstTs??null;
      const dStart=first('speed-discovery-start')??first('discovery-start'),dEnd=first('discovery-complete'),retStart=first('retrieval-start'),retEnd=first('retrieval-loop-complete');
      const expanded=rows.filter(x=>x.subtype==='speed-history-expanded-page');
      const interval={startup:intervalEvidence(local,r.pageId,r.startTs,dStart,jobs.jobs),discovery:intervalEvidence(local,r.pageId,dStart,dEnd,jobs.jobs),retrieval:intervalEvidence(local,r.pageId,retStart,retEnd??r.endTs,jobs.jobs)};
      // Archive work may occur inside retrieval; use each explicitly paired assembly interval, not summed wall time.
      const archive=(r.structured.parts||[]).filter(x=>x.assemblyStartTs!==null&&x.assemblyCompleteTs!==null).slice(-20).map(x=>intervalEvidence(local,r.pageId,x.assemblyStartTs,x.assemblyCompleteTs,jobs.jobs)).filter(Boolean);
      r.structured.speedDetails={terminalMarker:terminalAccepted?'matched':terminal?'conflicting':'not-uniquely-observed',configuration:config,selectionReused:discovery?.selectionReused??cleanup?.selectionReused??null,cacheHits:discovery?.cacheHits??null,cacheMisses:discovery?.cacheMisses??null,verifiedPartsThisAttempt:p?.partsVerifiedThisAttempt??null,cumulativeVerifiedParts:p?.verifiedParts??null,cumulativeVerifiedConversations:p?.verifiedConversations??null,stagedConversations:p?.stagedConversations??null,expandedHistoryPageObservations:expanded.length,expandedHistoryRecent:expanded.slice(-20),historyFailureObservations:rows.filter(x=>x.subtype==='speed-history-failure').length,discoveryFailureObservations:rows.filter(x=>x.subtype==='speed-discovery-request-failure').length,aggregateMetrics: Object.fromEntries(Object.entries(phases).filter(([k])=>!k.includes('.'))),scopedMetrics:metricsByScope(phases),cancelRequests:cancel.length,lastCancelRequest:cancel.at(-1)??null,cleanup,phaseIntervals:interval,archiveAssemblyIntervals:archive.slice(-20),unresolvedBackgroundIntervals:jobs.unresolved,note:'Resource-summary first/last times are observation times, not request-start timestamps. Counts are retained observations, not exhaustive inventories. Scoped and legacy metrics overlap; do not add them. Fetch/body-read includes browser scheduling. Background job overlap is temporal within this recording, not causality or cross-profile coverage. Cleanup is not GC, native quiescence or reclaimed RAM; histories cover the processed prefix. Archive intervals may overlap retrieval.'};
    }
  }
  // Same-tab observational histories, never an account-wide quota or reset estimate.
  function quotaHistory(rows){
    const groups=new Map();for(const r of rows){const key=Number.isInteger(r.tabId)?'tab:'+r.tabId:r.pageId?'page:'+r.pageId:null;if(!key)continue;const k=JSON.stringify([key,r.tier||'unknown']),a=groups.get(k)||[];a.push(r);groups.set(k,a);}
    const recent=[];let total=0;
    for(const a of groups.values()){
      a.sort((x,y)=>x.ts-y.ts);const successes=[],delays=[];let lo=0,span=null;
      const finish=()=>{if(!span||span.firstSuccessTs===null)return;total++;recent.push(span);delays.push(span.first429ToSuccessMs);if(delays.length>20)delays.shift();};
      for(const r of a){while(lo<successes.length&&successes[lo]<=r.ts-86400000)lo++;
        if(r.status===429){if(span&&span.firstSuccessTs!==null){span.next429Ts=r.ts;span.observedRolling24hAtNext429=successes.length-lo;finish();span=null;}
          if(!span)span={tier:r.tier||'unknown',first429Ts:r.ts,last429Ts:r.ts,firstSuccessTs:null,next429Ts:null,first429ToSuccessMs:null,last429ToSuccessMs:null,successfulResponsesAfterRecovery:0,observedRolling24hAtFirst429:successes.length-lo,observedRolling24hAtNext429:null,priorObservedRecoverySamples:0,priorMedianRecoveryMs:null,deltaFromPriorMedianMs:null};span.last429Ts=r.ts;
        }else if(r.status>=200&&r.status<300){successes.push(r.ts);if(span){if(span.firstSuccessTs===null){span.firstSuccessTs=r.ts;span.first429ToSuccessMs=r.ts-span.first429Ts;span.last429ToSuccessMs=r.ts-span.last429Ts;const d=delays.slice().sort((x,y)=>x-y);span.priorObservedRecoverySamples=d.length;if(d.length){span.priorMedianRecoveryMs=(d[(d.length-1)>>1]+d[d.length>>1])/2;span.deltaFromPriorMedianMs=span.first429ToSuccessMs-span.priorMedianRecoveryMs;}}span.successfulResponsesAfterRecovery++;}}
      }
      if(span&&span.firstSuccessTs!==null)finish();
    }
    return {observedRecoveries:total,recent:recent.sort((a,b)=>a.first429Ts-b.first429Ts).slice(-50),note:'Same observed tab (page fallback) and tier only; account identity is not established. Prior median uses up to 20 earlier recoveries within this capture. 429-to-success delay is observed, not the actual server reset. Local rolling counts can be incomplete and partial recovery is not a fresh allowance.'};
  }
  function generationLifecycle(events){
    const groups=new Map();let unkeyed=0;
    for(const e of events){if(e.type!=='network'||String(e.method||'').toUpperCase()!=='POST'||e.browserObserver===true)continue;
      try{const u=new URL(e.finalUrl||e.responseUrl||e.requestedUrl||e.url||'');if(!/(?:^|\.)(?:nd-api\.com|spicychat\.ai)$/i.test(u.hostname)||!/^\/chat\/?$/.test(u.pathname))continue;}catch(_){continue;}
      const stage=/^(?:xhr|fetch)-(request|response|error|incomplete)$/.exec(e.subtype||'')?.[1];if(!stage)continue;
      if(!e.pageId||!e.requestId){unkeyed++;continue;}const k=JSON.stringify([e.pageId,e.requestId]),g=groups.get(k)||{start:false,combined:false,responses:new Set(),errors:new Set(),incomplete:false,duplicates:0};
      if(stage==='request')g.start=true;
      if(e.requestCombined===true&&number(e.requestStartedAt)!==null)g.combined=true;
      if(stage==='response'){const v=JSON.stringify([e.status??null,e.responseFingerprint??null,e.responseReceivedAt??ts(e)]);if(g.responses.has(v))g.duplicates++;else g.responses.add(v);}
      if(stage==='error')g.errors.add(JSON.stringify([e.status??null,ts(e)]));if(stage==='incomplete')g.incomplete=true;groups.set(k,g);
    }
    const out={uniqueDocumentRequestKeys:groups.size,unkeyedObservations:unkeyed,observedStarts:0,combinedStarts:0,responseOnly:0,observedResponses:0,duplicateResponseObservations:0,conflictingResponseKeys:0,errorWithoutResponse:0,incompleteWithoutResponse:0,noObservedTerminal:0};
    for(const g of groups.values()){if(g.start)out.observedStarts++;else if(g.combined)out.combinedStarts++;if(g.responses.size){out.observedResponses++;if(!g.start&&!g.combined)out.responseOnly++;if(g.responses.size>1)out.conflictingResponseKeys++;}else if(g.errors.size)out.errorWithoutResponse++;else if(g.incomplete)out.incompleteWithoutResponse++;else out.noObservedTerminal++;out.duplicateResponseObservations+=g.duplicates;}
    return {...out,note:'Document/request-ID association only. No cross-document request matching, history-load generation credit, or inferred reply success. HTTP responses and errors are transport observations; incomplete/missing evidence is not proof of failed generation. QoL recovery samples remain independent.'};
  }
  function counterRecovery(logical,events){
    const groups=new Map(),seen=new Set();let duplicateMarkers=0,unscopedMarkers=0;
    for(const e of logical){if(e.role!=='counter')continue;const p=e.counterEvidence||{},ref=p.markerRef;
      if(ref){if(seen.has(ref)){duplicateMarkers++;continue;}seen.add(ref);}const action=e.action||e.subtype;
      if(!['limit','retry','retry-deferred','cooldown-restored','recovered','confirmed','counter-confirmed','send-attempt','counter-send'].includes(action))continue;
      const k=Number.isInteger(e.tabId)?'tab:'+e.tabId:e.pageId?'page:'+e.pageId:null;if(!k){unscopedMarkers++;continue;}const a=groups.get(k)||[];a.push({action,at:number(p.at)??ts(e),number:number(p.number??e.driverNumber),deadline:number(p.cooldownDeadline),reason:p.reason||null});groups.set(k,a);
    }
    const holds=[],workloads=[];
    for(const [key,a] of groups){a.sort((x,y)=>x.at-y.at);let hold=null,activeStart=null;
      const close=(end,basis)=>{if(activeStart!==null&&end>=activeStart)workloads.push({key,kind:'observed-generation-window',start:activeStart,end,endEvidence:basis});activeStart=null;};
      for(const x of a){if(x.action==='limit'){close(x.at,'restriction');if(hold){holds.push(hold);if(hold.firstRetryTs===null)workloads.push({key,kind:'restriction-to-next-restriction',start:hold.limitTs,end:x.at,endEvidence:'next-restriction'});}hold={limitTs:x.at,number:x.number,deadline:x.deadline,firstRetryTs:null,recoveryTs:null,deferred:[],retryDelayAfterDeadlineMs:null};}
        else if(hold&&x.number!==null&&x.number===hold.number&&x.at>=hold.limitTs){if(x.action==='retry-deferred'){hold.deferred.push({at:x.at,reason:x.reason});hold.deferred=hold.deferred.slice(-30);}if(x.action==='cooldown-restored'&&hold.deadline===null)hold.deadline=x.deadline;
          if(x.action==='retry'&&hold.firstRetryTs===null){hold.firstRetryTs=x.at;if(hold.deadline!==null)hold.retryDelayAfterDeadlineMs=x.at-hold.deadline;workloads.push({key,kind:'restriction-to-observed-retry',start:hold.limitTs,end:x.at,endEvidence:'retry'});}
          if(x.action==='recovered'){hold.recoveryTs=x.at;holds.push(hold);hold=null;if(activeStart===null)activeStart=x.at;}}
        if(['send-attempt','counter-send','confirmed','counter-confirmed'].includes(x.action)&&activeStart===null)activeStart=x.at;
      }
      if(hold)holds.push(hold);
    }
    const last=workloads.sort((a,b)=>a.start-b.start).slice(-20),byScope=new Map();
    for(const e of events){const key=Number.isInteger(e.tabId)?'tab:'+e.tabId:e.pageId?'page:'+e.pageId:null;if(!key||!groups.has(key))continue;if(!(e.type==='performance'&&['long-task','page-pressure','inspector-self-throttle'].includes(e.subtype)||e.type==='dom'&&e.subtype==='mutation-batch'))continue;const a=byScope.get(key)||[];a.push(e);byScope.set(key,a);}
    const windows=last.map(({key,kind,start,end,endEvidence})=>{const pageIds=new Set(),pressure=new Map();let longTasks=0,longTaskOverlapMs=0,observerCallbackMs=0,observerBatches=0,selfThrottleMarkers=0;
      for(const e of byScope.get(key)||[]){const t=ts(e);if(e.type==='performance'&&e.subtype==='long-task'){const a=number(e.entryStartTs),b=number(e.entryEndTs);if(a!==null&&b!==null&&a<end&&b>start&&b>a){longTasks++;longTaskOverlapMs+=Math.min(end,b)-Math.max(start,a);}}
        if(t<start||t>=end)continue;if(e.pageId)pageIds.add(e.pageId);
        if(e.type==='dom'&&number(e.stats?.inspectorObserverMs)!==null){observerBatches++;observerCallbackMs+=e.stats.inspectorObserverMs;}
        if(e.subtype==='inspector-self-throttle')selfThrottleMarkers++;
        if(e.subtype==='page-pressure'&&e.pageId){const q=pressure.get(e.pageId)||{samples:0,peakSampledJsHeapBytes:null,peakSampledDomElements:null};q.samples++;for(const [k,f] of [['peakSampledJsHeapBytes','jsHeapUsedBytes'],['peakSampledDomElements','domElements']])if(number(e[f])!==null)q[k]=Math.max(q[k]??0,e[f]);pressure.set(e.pageId,q);}}
      return {kind,startTs:start,endTs:end,endEvidence,wallMs:end-start,documentsObserved:pageIds.size,longTasks,longTaskOverlapMs,observerBatches,observerCallbackMs,selfThrottleMarkers,documentPressure:[...pressure.values()].slice(-20)};});
    return {structuredMarkerDuplicates:duplicateMarkers,unscopedMarkers,restrictionMarkers:holds.length,recentHolds:holds.sort((a,b)=>a.limitTs-b.limitTs).slice(-50),workloadWindows:windows,note:'Observed Driver markers only. Deadline delay is unknown without an explicit deadline; deferred reasons are reported, not inferred. Windows are not measured continuous workload or idle time. Sampled JS heaps are per document, not process/system memory. No new actions or quota retries.'};
  }
  return {compactResearch,enrichResearch,quotaHistory,generationLifecycle,counterRecovery};
})();
