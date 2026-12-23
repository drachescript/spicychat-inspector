/* Report-only diagnostics. No extra capture, polling, or browser actions. */
const SCI_DIAG = (() => {
  const number = v => typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null;
  const ts = e => number(e?.ts) ?? 0;
  const metricNames = new Set(('nativePacingRequested nativePacingActual nativePacingInterrupted speedBridgeRoundTrip speedBridgeTimingReceived speedBridgeTimingUnavailable speedNativeFetchBody speedNativeDecode speedBridgeHandler speedBridgeNonFetchWall speedResponseSerialize speedResponseParse speedNativeRequests speedAccountRequests speedListAttempts speedListAccepted speedHistoryAttempts speedHistoryAccepted speedHistoryRetries discoveryRetries discoveryGlobalRequests discoveryPerBotRequests discovery serialization compression encoding crc32 zipAssembly cancelDispatchSync downloadDispatchSync downloadVerificationWait checkpointDispatchSync checkpointRead checkpointWrite selectionCheckpointRead worker-serialization worker-encoding worker-compression worker-crc32 worker-zipAssembly speedRetrievalLoopWall speedHistoryNativeFetchBody speedHistoryNativeSlow1s speedHistoryNativeSlow5s speedHistoryBridgeRoundTrip speedHistoryBridgeNonFetchWall speedHistoryPagePacingRequested speedHistoryPagePacingActual speedHistoryRetryPacingRequested speedHistoryRetryPacingActual speedHistoryGapPacingRequested speedHistoryGapPacingActual speedHistoryPostReadWork speedHistoryEndEmpty speedHistoryEndShort speedHistoryEndRoot speedHistoryCountDiscrepancies zipBuildAndDownloadTotal zipAssemblyTotal downloadVerification historicalCharacterRetentionFailed').split(' '));
  const scopes = ['startup','discovery','retrieval','archive'];
  const supportedMetrics=[...metricNames,...scopes.flatMap(s=>[...metricNames].map(k=>s+'.'+k))];
  const speedEvents = new Set(['speed-run-configuration','speed-resume','speed-discovery-complete','speed-history-expanded-page','speed-history-failure','speed-discovery-request-failure','speed-cancel-requested','speed-part-verified','speed-resource-cleanup','speed-terminal-completion']);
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
    for (const k of ['partsVerifiedThisAttempt','verifiedConversations','verifiedParts','stagedConversations','cacheHits','cacheMisses','pageIndex','retryCount','responseStatus','requestedPageLimit','observedRows','conversationIndex','totalConversations','temporaryEntryReferencesDiscarded','projectedTemporaryBytesDiscarded','liveHistoriesCheckpointed','reusedHistoriesProcessed','cancelToCleanupMs','compressedBytes']) if (number(p[k])!==null) out[k]=p[k];
    if(['object.messages-array-max-10000'].includes(p.expectedStructure))out.expectedStructure=p.expectedStructure;
    for (const k of ['fresh','resumed','selectionReused','pendingDownloadReceipt','willRetry']) if (typeof p[k]==='boolean') out[k]=p[k];
    if(p.retainedHistoryCountScope==='processed-prefix-only') out.retainedHistoryCountScope=p.retainedHistoryCountScope;
    if(['messages-array','top-level-array','nested-messages-array','unknown','invalid-json','null','non-object','messages-missing','messages-null','messages-not-array'].includes(p.observedStructure))out.observedStructure=p.observedStructure;
    if(['authentication','rate-limit','history-unavailable','temporary-http','network-error','timeout','bridge-timeout','reader-busy','response-unavailable','malformed-json','unexpected-structure','page-too-large','empty-first-page','pagination-stalled','invalid-message','conflicting-message','incomplete-history','page-limit','native-read-failure','unclassified','account-changed','session-changed','response-too-large','http'].includes(p.failureClass))out.failureClass=p.failureClass;
    for(const k of ['messagesRead','memoriesRead','selected','historicalRetentionFailures','linkedLorebookCacheSize'])if(Number.isSafeInteger(p[k])&&p[k]>=0)out[k]=p[k];
    for(const k of ['databaseReleased','verifyAll'])if(typeof p[k]==='boolean')out[k]=p[k];
    if(['normal','speed'].includes(p.mode))out.mode=p.mode;
    if(['reuse','retry-failed','refresh'].includes(p.characterMode))out.characterMode=p.characterMode;
    if(['terminal-completion','size-limit','entry-limit','partial-history-failure','partial-memory-failure','unspecified','legacy-unknown'].includes(p.finalizationReason))out.finalizationReason=p.finalizationReason;
    Object.assign(out,snapshot(p));
    for(const k of ['before','after'])if(p[k]&&typeof p[k]==='object')out[k]=snapshot(p[k]);
    return out;
  }
  const criticalNormalEvents=new Set(['normal-part-verified','normal-resource-cleanup','normal-terminal-completion']);
  function isCriticalNormal(e){return e?.type==='qol'&&e.feature==='research-export'&&criticalNormalEvents.has(e.subtype);}
  const criticalSpeedEvents=new Set(['speed-part-verified','speed-resource-cleanup','speed-terminal-completion']);
  function isCriticalSpeed(e){return e?.type==='qol'&&e.feature==='research-export'&&criticalSpeedEvents.has(e.subtype);}
  // The producer assigns sequence on delivery, not occurrence. Original event
  // time determines attempt association; sequence is only a delivery identity.
  function traceGroup(e){
    if(Number.isSafeInteger(e?.qolTraceGroup)&&e.qolTraceGroup>0)return 'local:'+e.qolTraceGroup;
    const s=e?.traceSessionId||e?.qolSessionId;
    return typeof s==='string'&&s&&!/^\[REDACTED\]/i.test(s)?'legacy:'+s:null;
  }
  function criticalSpeedEvidence(events,compact,predicate=isCriticalSpeed){
    const unique=new Map(),conflicts=new Set(),legacy=[],conflictingRows=[];let duplicates=0,unscoped=0;
    for(const e of events){if(!predicate(e))continue;
      const session=traceGroup(e);
      const row={e,p:compact(e)};
      if(!e.pageId||!ts(e)){unscoped++;continue;}
      if(!session||!Number.isSafeInteger(e.traceSeq)||e.traceSeq<0){legacy.push(row);continue;}
      const key=JSON.stringify([e.pageId,session,e.traceSeq]);
      const fingerprint=JSON.stringify([e.subtype,ts(e),row.p]);
      const prev=unique.get(key);
      if(prev){if(prev.fingerprint===fingerprint){duplicates++;}else{if(!conflicts.has(key))conflictingRows.push(prev);conflicts.add(key);conflictingRows.push(row);}continue;}
      unique.set(key,{...row,fingerprint});
    }
    const rows=[...unique].filter(([k])=>!conflicts.has(k)).map(([,v])=>v).concat(legacy);
    return {rows,conflictingRows,duplicates,conflictingIdentities:conflicts.size,unscoped};
  }
  function criticalDelivery(rows){
    const delays=rows.map(({e})=>number(e.receivedAt)!==null&&number(e.sourceTs)!==null&&e.sourceTs===ts(e)&&e.receivedAt>=e.sourceTs?e.receivedAt-e.sourceTs:null).filter(v=>v!==null);
    return {markers:rows.length,timedMarkers:delays.length,receivedOver1sLater:delays.filter(v=>v>1000).length,maxReceiptDelayMs:delays.length?delays.reduce((max,v)=>Math.max(max,v),0):null,note:'Receipt delay includes transport and scheduling; does not establish backlog replay. Older recordings without a local trace group cannot establish exact stream identity.'};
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
  // These are local recording references, not native message, account or job IDs.
  const evidenceId=e=>Number.isSafeInteger(e?.id)&&e.id>0?e.id:null;
  const failureFields=['failureClass','responseStatus','pageIndex','retryCount','requestedPageLimit','expectedStructure','observedStructure','observedRows','willRetry','conversationIndex','totalConversations','stagedConversations','verifiedConversations','verifiedParts'];
  const failureDetail=p=>{
    const x={};
    for(const k of failureFields){
      const v=p[k];
      if(k==='responseStatus'){if(Number.isInteger(v)&&(v===0||v>=100&&v<=599))x[k]=v;}
      else if(['failureClass','expectedStructure','observedStructure'].includes(k)){if(typeof v==='string')x[k]=v;}
      else if(k==='willRetry'){if(typeof v==='boolean')x[k]=v;}
      else if(Number.isSafeInteger(v)&&v>=0)x[k]=v;
    }
    return x;
  };
  const detailAgrees=(a,b)=>failureFields.every(k=>a[k]===undefined||b[k]===undefined||a[k]===b[k]);
  const failureOperation={'speed-history-failure':'retrieve-history','speed-discovery-request-failure':'discover-conversations'};
  const sourceOperation=e=>e.operation||e.payload?.operation;
  function tokenEndpoint(e){
    if(e.type!=='network'||!['fetch-response','xhr-response'].includes(e.subtype)||e.method!=='POST')return false;
    try{const u=new URL(e.finalUrl||e.url||e.requestedUrl);return u.origin==='https://auth.spicychat.ai'&&u.pathname==='/oauth2/token';}catch{return false;}
  }
  function speedFailureEvidence(local,r,next,compact){
    const inTimePage=e=>e.pageId===r.pageId&&ts(e)>=r.startTs&&ts(e)<next&&ts(e)<=(r.endTs??Infinity);
    const window=e=>inTimePage(e)&&Number.isSafeInteger(r._speedTabId)&&e.tabId===r._speedTabId;
    const isCandidate=e=>e.type==='qol'&&e.feature==='research-export'&&
      (Object.hasOwn(failureOperation,e.subtype)||
        e.subtype==='phase-boundary'&&['speed-interruption','speed-cancelled'].includes(e.payload?.phase)||
        e.subtype==='phase-outlier'&&Object.values(failureOperation).includes(sourceOperation(e))&&['failed','aborted','stopped','interrupted','cancelled'].includes(e.outcome||e.payload?.outcome));
    // Require an observed run's same top document, tab and trace group. A legacy
    // unscoped row remains raw evidence; it never supplies another run's cause.
    const groups=new Map();let unscoped=0,duplicates=0,conflicts=0;
    for(const e of local){
      if(!isCandidate(e)||!inTimePage(e))continue;
      if(Number.isSafeInteger(e.tabId)&&Number.isSafeInteger(r._speedTabId)&&e.tabId!==r._speedTabId)continue;
      if(r._qolSession&&traceGroup(e)&&traceGroup(e)!==r._qolSession)continue;
      if(!window(e)||!r._qolSession||traceGroup(e)!==r._qolSession||
        e.sourceTs!==ts(e)||!Number.isSafeInteger(e.traceSeq)||e.traceSeq<1){unscoped++;continue;}
      const p=compact(e),row={ts:ts(e),eventId:evidenceId(e),traceSeq:e.traceSeq,subtype:e.subtype,
        ...(p.phase?{phase:p.phase}:{}),...(Object.hasOwn(failureOperation,e.subtype)?{operation:failureOperation[e.subtype]}:e.subtype==='phase-outlier'?{operation:sourceOperation(e)}:{}),
        ...(e.subtype==='phase-outlier'?{outcome:e.outcome||p.outcome,durationMs:number(e.durationMs)??number(p.durationMs)}:{}),...failureDetail(p)};
      const sig=JSON.stringify({...row,eventId:null}),old=groups.get(e.traceSeq);
      if(old){old.count++;if(old.sig!==sig)old.conflict=true;else if(row.eventId!==null&&(old.row.eventId===null||row.eventId<old.row.eventId))old.row.eventId=row.eventId;}
      else groups.set(e.traceSeq,{row,sig,count:1,conflict:false});
    }
    const rows=[];
    for(const g of groups.values()){if(g.conflict){conflicts++;continue;}duplicates+=g.count-1;rows.push(g.row);}
    rows.sort((a,b)=>a.ts-b.ts||a.traceSeq-b.traceSeq);
    const failures=rows.filter(x=>Object.hasOwn(failureOperation,x.subtype)),outliers=rows.filter(x=>x.subtype==='phase-outlier'),interruptions=rows.filter(x=>x.subtype==='phase-boundary');
    // Exact source time is necessary but insufficient. Require a unique failed
    // operation and a unique non-retried dedicated failure with matching fields.
    // Never use arrival order or a nearest-neighbor timing heuristic.
    const joins=new Map(),linkedOutliers=[],byOperationTime=new Map(),outlierCounts=new Map();
    const timeKey=x=>JSON.stringify([x.operation,x.ts]);
    for(const f of failures)if(f.willRetry===false){const k=timeKey(f),a=byOperationTime.get(k)||[];a.push(f);byOperationTime.set(k,a);}
    for(const o of outliers){const k=timeKey(o);outlierCounts.set(k,(outlierCounts.get(k)||0)+1);}
    const tokenResponses=local.filter(e=>window(e)&&tokenEndpoint(e)&&Number.isInteger(e.status)&&e.status>=200&&e.status<300).sort((a,b)=>ts(a)-ts(b));
    const tokenLowerBound=t=>{let l=0,h=tokenResponses.length;while(l<h){const m=(l+h)>>>1;if(ts(tokenResponses[m])<t)l=m+1;else h=m;}return l;};
    for(const o of outliers){
      const key=timeKey(o),candidates=byOperationTime.get(key)||[];
      const unique=!conflicts&&candidates.length===1&&outlierCounts.get(key)===1&&o.outcome==='failed';
      const f=unique&&detailAgrees(o,candidates[0])?candidates[0]:null;
      let tokenActivity=null;
      if(f&&(f.failureClass==='session-changed'||f.failureClass==='account-changed')&&o.durationMs!==null){
        const matches=new Map();
        for(let i=tokenLowerBound(o.ts-o.durationMs);i<tokenResponses.length&&ts(tokenResponses[i])<=o.ts;i++){
          const e=tokenResponses[i];
          const key=JSON.stringify([e.requestId??null,e.requestStartedAt??null,e.responseReceivedAt??ts(e),e.status]);
          const old=matches.get(key);if(!old||evidenceId(e)!==null&&evidenceId(e)<(evidenceId(old)??Infinity))matches.set(key,e);
        }
        const observations=[...matches.values()].sort((a,b)=>ts(a)-ts(b));
        tokenActivity={status:observations.length?'successful-token-endpoint-response-observed':'not-observed-in-interval',count:observations.length,
          recent:observations.slice(-10).map(e=>({eventId:evidenceId(e),status:e.status,ts:ts(e),beforeFailureMs:o.ts-ts(e)})),
          accountIdentity:'unavailable',bearerRotation:'unverified',note:'Same-document token endpoint response during the measured operation. Token rotation and account identity are not established.'};
      }
      const a={...o,...(f?failureDetail(f):{}),association:f?'unique-same-stream-operation-time':unique?'conflicting-fields':candidates.length||conflicts?'ambiguous':'dedicated-failure-not-observed',
        failureEventId:f?.eventId??null,failureTraceSeq:f?.traceSeq??null,...(tokenActivity?{tokenActivity}:{})};
      if(f)joins.set(f.traceSeq,a);
      linkedOutliers.push(a);
    }
    // The interruption is a separate phase boundary. Join only when the
    // producer repeated an explicit category and all comparable fields agree.
    const interruptionCount=interruptions.filter(x=>x.phase==='speed-interruption').length;
    const linkedInterruptions=interruptions.map(b=>{
      const candidates=!conflicts&&b.phase==='speed-interruption'&&interruptionCount===1?failures.filter(f=>f.ts<=b.ts&&f.willRetry===false&&f.failureClass&&f.failureClass===b.failureClass&&detailAgrees(b,f)):[];
      const f=candidates.length===1?candidates[0]:null;
      return {...b,association:f?'unique-agreeing-terminal-failure':b.phase==='speed-cancelled'?'cancellation-boundary':candidates.length||conflicts||interruptionCount>1?'ambiguous':'dedicated-failure-not-observed',failureEventId:f?.eventId??null,failureTraceSeq:f?.traceSeq??null,
        outlierEventId:f?joins.get(f.traceSeq)?.eventId??null:null};
    });
    return {schemaVersion:1,unscoped,duplicateCopies:duplicates,conflictingIdentities:conflicts,historyFailureObservations:failures.filter(f=>f.subtype==='speed-history-failure').length,
      discoveryFailureObservations:failures.filter(f=>f.subtype==='speed-discovery-request-failure').length,
      interruptionObservations:interruptions.length,linkedOutliers:linkedOutliers.filter(x=>x.association==='unique-same-stream-operation-time').length,
      recentFailures:failures.slice(-20),recentOutliers:linkedOutliers.slice(-20),recentInterruptions:linkedInterruptions.slice(-20),
      note:'Only unique same-document/tab/trace observations are correlated. Retry failures, interruption boundaries and operation outliers are separate evidence and must not be added. A token endpoint response is temporal evidence only.'};
  }
  // Independent retained marker inventory for partial Viewer samples and old
  // exports with no retained run start. This does not manufacture a run.
  function retainedSpeedFailures(events,compact){
    const groups=new Map();let unscoped=0,duplicates=0,conflicts=0;
    for(const e of events){
      if(e.type!=='qol'||e.feature!=='research-export'||!(Object.hasOwn(failureOperation,e.subtype)||e.subtype==='phase-boundary'&&['speed-interruption','speed-cancelled'].includes(e.payload?.phase)))continue;
      const group=traceGroup(e);
      if(!group||!e.pageId||!Number.isSafeInteger(e.tabId)||!ts(e)||e.sourceTs!==ts(e)||!Number.isSafeInteger(e.traceSeq)||e.traceSeq<1){unscoped++;continue;}
      const p=compact(e),row={ts:ts(e),eventId:evidenceId(e),traceSeq:e.traceSeq,subtype:e.subtype,...(p.phase?{phase:p.phase}:{}),...failureDetail(p)};
      const key=JSON.stringify([e.tabId,e.pageId,group,e.traceSeq]),sig=JSON.stringify({...row,eventId:null}),g=groups.get(key);
      if(g){g.count++;if(g.sig!==sig)g.conflict=true;else if(row.eventId!==null&&(g.row.eventId===null||row.eventId<g.row.eventId))g.row.eventId=row.eventId;}
      else groups.set(key,{row,sig,count:1,conflict:false});
    }
    const rows=[];
    for(const g of groups.values()){if(g.conflict){conflicts++;continue;}duplicates+=g.count-1;rows.push(g.row);}
    rows.sort((a,b)=>a.ts-b.ts||a.traceSeq-b.traceSeq);
    return {schemaVersion:1,markers:rows.length,unscoped,duplicateCopies:duplicates,conflictingIdentities:conflicts,
      historyFailures:rows.filter(r=>r.subtype==='speed-history-failure').length,discoveryFailures:rows.filter(r=>r.subtype==='speed-discovery-request-failure').length,
      interruptions:rows.filter(r=>r.phase==='speed-interruption').length,cancellations:rows.filter(r=>r.phase==='speed-cancelled').length,recent:rows.slice(-20),
      note:'Retained categorical markers, including those without a run start in this sample. Counts overlap the scoped run report. No run, terminal outcome or account change is inferred from a standalone marker.'};
  }
  function enrichResearch(events,runs,compact) {
    const jobs=backgroundIntervals(events), byPage=new Map();
    const selected=runs.slice(-20);const ids=new Set(selected.filter(r=>r.kind==='speed').map(r=>r.pageId));
    for(const e of events)if(ids.has(e.pageId)){const a=byPage.get(e.pageId)||[];a.push(e);byPage.set(e.pageId,a);}
    for(const r of selected){
      if(r.kind!=='speed'||r.structured?.association!=='unique-document-run-window')continue;
      const next=runs.find(x=>x.pageId===r.pageId&&x.startTs>r.startTs)?.startTs??Infinity;
      const local=byPage.get(r.pageId)||[],seen=new Set(),rows=[];
      for(const e of local){if(isCriticalSpeed(e))continue;if(Number.isSafeInteger(r._speedTabId)&&Number.isSafeInteger(e.tabId)&&r._speedTabId!==e.tabId)continue;if(r._qolSession&&traceGroup(e)!==r._qolSession)continue;if(e.type!=='qol'||e.feature!=='research-export'||e.pageId!==r.pageId||!speedEvents.has(e.subtype)||ts(e)<r.startTs||ts(e)>=next||ts(e)>(r.endTs??Infinity))continue;
        const p=compact(e),key=JSON.stringify([e.subtype,ts(e),e.traceSeq??null,p]);if(seen.has(key))continue;seen.add(key);rows.push({ts:ts(e),subtype:e.subtype,...p});}
      const critical=r._criticalSpeedRows||[];
      for(const {e,p} of critical)rows.push({ts:ts(e),subtype:e.subtype,...p});
      rows.sort((a,b)=>a.ts-b.ts);const one=k=>{const a=rows.filter(x=>x.subtype===k);return a.length===1?a[0]:null;};
      const terminal=one('speed-terminal-completion'),config=one('speed-run-configuration'),discovery=one('speed-discovery-complete'),cleanup=one('speed-resource-cleanup'),cancel=rows.filter(x=>x.subtype==='speed-cancel-requested');
      const terminalAccepted=!!terminal&&!r.terminalAmbiguous&&(!r.completion||r.outcome===terminal.outcome);
      const p=terminalAccepted?terminal:null, phases=p?.phases||r.completion?.phases||{};
      if(p){r.structured.nativePacingRequestedMs=number(phases.nativePacingRequested?.wallMs);r.structured.nativePacingActualMs=number(phases.nativePacingActual?.wallMs);}
      if(p&&!r.completion&&p.outcome){r.endTs=p.ts;r.outcome=p.outcome;r.completion={terminalEvidence:'qol-speed-terminal-event',verifiedParts:p.verifiedParts??null};}
      const b=r.structured.phases, first=k=>b[k]?.firstTs??null;
      const dStart=first('speed-discovery-start')??first('discovery-start'),dEnd=first('discovery-complete'),retStart=first('retrieval-start'),retEnd=first('retrieval-loop-complete');
      const expanded=rows.filter(x=>x.subtype==='speed-history-expanded-page');
      const interval={startup:intervalEvidence(local,r.pageId,r.startTs,dStart,jobs.jobs),discovery:intervalEvidence(local,r.pageId,dStart,dEnd,jobs.jobs),retrieval:intervalEvidence(local,r.pageId,retStart,retEnd??r.endTs,jobs.jobs)};
      // Archive work may occur inside retrieval; use each explicitly paired assembly interval, not summed wall time.
      const archive=(r.structured.parts||[]).filter(x=>x.assemblyStartTs!==null&&x.assemblyCompleteTs!==null).slice(-20).map(x=>intervalEvidence(local,r.pageId,x.assemblyStartTs,x.assemblyCompleteTs,jobs.jobs)).filter(Boolean);
      // A Speed commit marker is separate from download verification. Never
      // count the equivalent phase-boundary or cumulative counter as another part.
      const commits=rows.filter(x=>x.subtype==='speed-part-verified'),partGroups=new Map();
      for(const c of commits){if(!Number.isSafeInteger(c.partNumber)||c.partNumber<1)continue;const a=partGroups.get(c.partNumber)||[];a.push(c);partGroups.set(c.partNumber,a);}
      const committedParts=[...partGroups.values()].filter(a=>a.length===1).map(a=>a[0]);
      const failureEvidence=speedFailureEvidence(local,r,next,compact);
      // Preserve the existing generic list while enriching only uniquely joined
      // failed outliers. Match the actual trace sequence and timestamp.
      const outlierBySeq=new Map(failureEvidence.recentOutliers.map(x=>[x.traceSeq,x]));
      r.structured.recentFailureOutliers=r.structured.recentFailureOutliers.map(x=>{
        const y=outlierBySeq.get(x.traceSeq);
        if(!y||y.ts!==x.ts||y.operation!==x.operation||y.association!=='unique-same-stream-operation-time')return x;
        return {...x,...failureDetail(y),eventId:y.eventId,failureEventId:y.failureEventId,association:y.association,...(y.tokenActivity?{tokenActivity:y.tokenActivity}:{})};
      });
      r.structured.speedFailureEvidence=failureEvidence;
      if(p&&r.structured.reportedVerifiedConversations==null&&Number.isSafeInteger(p.verifiedConversations)&&p.verifiedConversations>=0){
        r.structured.reportedVerifiedConversations=p.verifiedConversations;
        r.structured.reportedVerifiedConversationsSource='speed-terminal-completion';
      }
      r.structured.speedDetails={criticalDelivery:criticalDelivery(critical),partCommitMarkers:commits.length,uniquelyObservedPartCommits:committedParts.length,ambiguousCommitParts:[...partGroups.values()].filter(a=>a.length>1).length,partCommits:committedParts.slice(-100),terminalMarker:terminalAccepted?'matched':terminal?'conflicting':'not-uniquely-observed',configuration:config,selectionReused:discovery?.selectionReused??cleanup?.selectionReused??null,cacheHits:discovery?.cacheHits??null,cacheMisses:discovery?.cacheMisses??null,verifiedPartsThisAttempt:p?.partsVerifiedThisAttempt??null,cumulativeVerifiedParts:p?.verifiedParts??null,cumulativeVerifiedConversations:p?.verifiedConversations??null,stagedConversations:p?.stagedConversations??null,expandedHistoryPageObservations:expanded.length,expandedHistoryRecent:expanded.slice(-20),historyFailureObservations:rows.filter(x=>x.subtype==='speed-history-failure').length,discoveryFailureObservations:rows.filter(x=>x.subtype==='speed-discovery-request-failure').length,aggregateMetrics: Object.fromEntries(Object.entries(phases).filter(([k])=>!k.includes('.'))),scopedMetrics:metricsByScope(phases),cancelRequests:cancel.length,lastCancelRequest:cancel.at(-1)??null,cleanup,phaseIntervals:interval,archiveAssemblyIntervals:archive.slice(-20),unresolvedBackgroundIntervals:jobs.unresolved,note:'Resource-summary first/last times are observation times, not request-start timestamps. Counts are retained observations, not exhaustive inventories. Scoped and legacy metrics overlap; do not add them. Fetch/body-read includes browser scheduling. Background job overlap is temporal within this recording, not causality or cross-profile coverage. Cleanup is not GC, native quiescence or reclaimed RAM; histories cover the processed prefix. Archive intervals may overlap retrieval.'};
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
  // Bounded report-only evidence from explicit feature markers. Do not infer
  // the cause of requests, skipped tabs or absent attachments from silence.
  const featureSchemas = {
    'pc-protection': {events:['evaluate','discard-success','discard-failed'],counts:'loadedNormal discardedNormal loadedWorkers awakeLimit effectiveAwakeLimit wakeGraceTabs candidateCount needed remainingNeeded protected failed',durations:'lastUsedAgoMs',flags:'severeOverflow',labels:{errorClass:['discard-error','unknown']}},
    'lorebook-import': {events:['start','resume','baseline','commit','finish','stop','import-summary'],counts:'completed total retries resumes verified verifiedCount created skipped updated validationFailures mergeConflicts nativeFailures unknown',durations:'durationMs',flags:'failureCountsPartial',labels:{phase:['preparing','running','interrupted','cancelled','completed','paused'],outcome:['completed','complete','cancelled','interrupted','failed','partial','paused','not-started','validation-failed','error','unknown'],countScope:['checkpoint-total','native-ui-batch']}},
    'chat-list': {events:['chat-fill-page','chat-fill-terminal'],counts:'visibleBefore visibleAfter loadedBefore loadedAfter pages attemptedPages completedPages target',durations:'durationMs',flags:'',labels:{trigger:['automatic','manual','unknown'],outcome:['page-loaded','timeout','click-declined','target-reached','stopped','paused','budget-reached','assigned-loaded','no-pager','scope-changed','completed','no-progress','click-failed','trigger-changed','reset','filter-changed','bulk-selection','empty-folder','folder-loaded','interrupted','page-budget','pager-unavailable','page-hidden','unknown']}},
    'tab-cleanup': {events:['scan-summary'],counts:'checked monitored eligible cleaned discarded closed protected failed recent alreadyDiscarded pinnedSkipped conversationProtectedSkipped workProtectedSkipped preferencesUnavailableSkipped',durations:'durationMs',flags:'preferencesAvailable',labels:{outcome:['completed','partial','failed','disabled','inventory-unavailable','unknown']}},
    'duplicate-tabs': {events:['scan-summary'],counts:'checked groups duplicates closed protected failed focusedExisting pinnedSkipped conversationProtectedSkipped workProtectedSkipped preferencesUnavailableSkipped',durations:'durationMs',flags:'preferencesAvailable',labels:{outcome:['completed','partial','failed','disabled','inventory-unavailable','unknown']}},
    'persona-backup': {events:['attachment-readiness'],counts:'samples',durations:'stableForMs durationMs',flags:'',labels:{attachmentKind:['lorebook','rulebook'],attachmentStatus:['attached','none','unavailable','unknown'],readiness:['settled-observation','list-conflict-unresolved','settling-timeout','unknown']}},
    'exact-message-counts': {events:['rating-lookup-summary'],counts:'requested matched validScores zeroScores missingScores invalidScores unmatched failedSearches unknownSearches responseBytes',durations:'durationMs',flags:'',labels:{outcome:['completed','partial','failed','unknown']}},
    'creation-audit': {events:['attachment-summary'],counts:'attached confirmedNone unknown checked total',durations:'durationMs',flags:'',labels:{attachmentKind:['lorebook','rulebook'],outcome:['completed','partial','failed','unknown']}}
  };
  function compactFeature(e) {
    if(e?.type!=='qol'||e.subtype==='trace-aggregate'||!Object.hasOwn(featureSchemas,e.feature))return null;
    const schema=featureSchemas[e.feature],p=e.payload&&typeof e.payload==='object'?e.payload:{};
    // QoL v2 background forwarding flattens safe metadata; its normalized
    // subtype can be the action or the feature name. Preserve both forms.
    const action=schema.events.includes(e.subtype)?e.subtype:
      ['feature-event',e.feature].includes(e.subtype)?[p.diagnosticEvent,p.event,p.action].find(x=>schema.events.includes(x)):null;
    if(!action)return null;
    const out={diagnosticEvent:action};
    if(p.source==='background')out.source='background';
    if(number(p.backgroundTs)!==null&&Number.isSafeInteger(p.backgroundTs))out.backgroundTs=p.backgroundTs;
    for(const k of schema.counts.split(' ').filter(Boolean))if(Number.isSafeInteger(p[k])&&p[k]>=0&&p[k]<=100000000)out[k]=p[k];
    for(const k of schema.durations.split(' ').filter(Boolean)){const v=p[k]??(k==='durationMs'?e.durationMs:null);if(number(v)!==null&&v<=864000000)out[k]=v;}
    for(const k of schema.flags.split(' ').filter(Boolean))if(typeof p[k]==='boolean')out[k]=p[k];
    for(const [k,values] of Object.entries(schema.labels)){const v=p[k]??(k==='outcome'?e.outcome:null);if(values.includes(v))out[k]=v;}
    return out;
  }
  // Audit only declared summary schemas. Unknown actions are not automatically
  // protocol failures; other Inspector analysis paths may handle them.
  function featureCompatibility(e) {
    if(e?.type!=='qol'||!Object.hasOwn(featureSchemas,e.feature)||e.subtype==='trace-aggregate')return null;
    const schema=featureSchemas[e.feature],p=e.payload||{},projected=compactFeature(e);
    if(e.featureCompatibility && ['mapped','unmapped'].includes(e.featureCompatibility.status)){
      const safe={status:e.featureCompatibility.status};for(const k of ['acceptedFields','rejectedFields','unknownFields'])safe[k]=Number.isSafeInteger(e.featureCompatibility[k])&&e.featureCompatibility[k]>=0&&e.featureCompatibility[k]<=100?e.featureCompatibility[k]:0;return safe;
    }
    if(!projected){return e.subtype==='feature-event'?{status:'unmapped',acceptedFields:0,rejectedFields:0,unknownFields:0}:null;}
    let acceptedFields=0,rejectedFields=0,unknownFields=0;
    for(const k of [...new Set([...schema.counts.split(' '),...schema.durations.split(' '),...schema.flags.split(' '),...Object.keys(schema.labels)].filter(Boolean))]){
      if(!Object.hasOwn(p,k))continue;
      if(p[k]===null||p[k]===undefined)unknownFields++;
      else if(Object.hasOwn(projected,k)&&projected[k]===p[k])acceptedFields++;
      else rejectedFields++;
    }
    return {status:'mapped',acceptedFields,rejectedFields,unknownFields};
  }
  function compatibilityReport(events){
    const groups=new Map(),protocols=new Map();let observed=0,recognized=0,rejectedFields=0,unknownFields=0;
    for(const e of events){if(e?.type!=='qol')continue;
      const protocol=e.traceProtocol??e.payload?.protocolVersion??e.qolIdentity?.protocol;
      const kind=['dragon-spicychat-qol-diagnostics-v1','dragon-spicychat-qol-diagnostics-v2','v1','v2'].includes(protocol)?protocol:protocol?'other':'not-observed';protocols.set(kind,(protocols.get(kind)||0)+1);
      const p=featureCompatibility(e);if(!p)continue;observed++;if(p.status==='mapped')recognized++;rejectedFields+=p.rejectedFields;unknownFields+=p.unknownFields;
      const g=groups.get(e.feature)||{feature:e.feature,mapped:0,unmapped:0,acceptedFields:0,rejectedFields:0,unknownFields:0};g[p.status]++;for(const k of ['acceptedFields','rejectedFields','unknownFields'])g[k]+=p[k];groups.set(e.feature,g);
    }
    return {observed,recognized,unmapped:observed-recognized,rejectedFields,unknownFields,protocols:Object.fromEntries(protocols),features:[...groups.values()],note:'Scoped to declared feature-summary schemas. Null means unknown. Unmapped does not mean incompatible with all Inspector analysis; protocol absence is not delivery failure. No arbitrary field names or payloads retained.'};
  }
  function featureEvidence(events) {
    const groups=new Map();let observed=0;
    for(const e of events){const p=compactFeature(e);if(!p)continue;observed++;
      const g=groups.get(e.feature)||{feature:e.feature,observed:0,markersWithoutMetrics:0,byEvent:{},recent:[]};
      g.observed++;g.byEvent[p.diagnosticEvent]=(g.byEvent[p.diagnosticEvent]||0)+1;
      if(!Object.keys(p).some(k=>!['diagnosticEvent','source','backgroundTs'].includes(k)))g.markersWithoutMetrics++;
      g.recent.push({ts:ts(e),...p});g.recent.sort((a,b)=>a.ts-b.ts);if(g.recent.length>20)g.recent.shift();groups.set(e.feature,g);
    }
    return {observed,features:[...groups.values()],note:'Explicit retained QoL markers only; absent fields are unknown, not zero. Counts of markers are not counts of unique jobs, tabs or requests. Snapshot totals are not additive. Background markers are not attributed to the forwarding page. No inference of automatic pagination, protection reason, attachment absence or native failure from missing telemetry.'};
  }
  function compactLookupNetwork(e){
    if(e?.type!=='qol'||e.feature!=='exact-message-counts'||!['network-summary','network-end','network-start'].includes(e.subtype))return null;
    const p=e.payload||{},out={};
    if(p.source==='background')out.source='background';
    for(const k of ['backgroundSeq','backgroundTs','count','botCount','totalWallMs','maxWallMs','durationMs','status'])if(number(p[k])!==null)out[k]=p[k];
    if(typeof p.ok==='boolean')out.ok=p.ok;
    if(['success','completed','failed','http','timeout','network-error'].includes(p.outcome))out.outcome=p.outcome;
    return out;
  }
  function lookupEvidence(events){
    let detailed=0,aggregated=0,failed=0,unknown=0,timedRequests=0,totalMs=0,maxMs=null,aggregateMarkers=0;
    for(const e of events){const p=compactLookupNetwork(e);if(!p||p.source!=='background')continue;
      if(e.subtype==='network-summary'){
        if(!Number.isSafeInteger(p.count)||p.count<1||p.outcome!=='completed')continue;
        aggregateMarkers++;aggregated+=p.count;
        if(number(p.totalWallMs)!==null){timedRequests+=p.count;totalMs+=p.totalWallMs;}
        if(number(p.maxWallMs)!==null)maxMs=Math.max(maxMs??0,p.maxWallMs);
      }else if(e.subtype==='network-end'){
        detailed++;if(p.ok===false)failed++;else if(p.ok!==true)unknown++;
        const d=number(p.durationMs)??number(e.durationMs);if(d!==null){timedRequests++;totalMs+=d;maxMs=Math.max(maxMs??0,d);}
      }
    }
    const summaries=featureEvidence(events.filter(e=>e.feature==='exact-message-counts')).features.find(f=>f.feature==='exact-message-counts');
    return {detailed,aggregated,aggregateMarkers,failed,unknown,timedRequests,totalMs:timedRequests?totalMs:null,meanMs:timedRequests?totalMs/timedRequests:null,maxMs,ratingSummaries:summaries?.observed??0,latestRatingSummary:summaries?.recent.at(-1)??null,note:'Retained QoL background lookup observations, not unique global requests. HTTP success does not establish a usable rating. No rating values, bot IDs or response bodies collected. Missing summaries mean rating availability and response size are unknown.'};
  }
  return {compactResearch,enrichResearch,retainedSpeedFailures,quotaHistory,generationLifecycle,counterRecovery,compactFeature,featureEvidence,isCriticalSpeed,isCriticalNormal,criticalSpeedEvidence,criticalDelivery,compactLookupNetwork,lookupEvidence,traceGroup,featureCompatibility,compatibilityReport};
})();
