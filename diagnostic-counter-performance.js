/* Retained-evidence analysis only. No browser actions, polling or new requests. */
const SCI_COUNTER_PERF = (() => {
  const time=v=>typeof v==='number'&&Number.isFinite(v)&&v>0?v:null;
  const num=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0?v:null;
  const round=v=>v==null?null:Math.round(v*1000)/1000;
  const median=values=>{const a=values.filter(v=>num(v)!==null).sort((a,b)=>a-b);return a.length?round((a[(a.length-1)>>1]+a[a.length>>1])/2):null;};
  const ref=v=>typeof v==='string'&&v.length>0&&v.length<=256&&!/^\[(?:REDACTED|MAX_DEPTH|CIRCULAR)\]$/.test(v)?v:typeof v==='number'&&Number.isSafeInteger(v)?String(v):null;
  const doc=e=>Number.isSafeInteger(e.tabId)&&ref(e.pageId)?JSON.stringify([e.tabId,e.pageId]):null;
  const action=e=>e.type==='driver'&&e.role==='counter'?String(e.action||e.subtype||'').replace(/^counter-/,''):'';
  const markerTime=e=>time(e.counterEvidence?.at)??time(e.ts);
  const visible=e=>['visible','hidden'].includes(e.visibilityState??e.interaction?.visibilityState)?(e.visibilityState??e.interaction.visibilityState):typeof e.interaction?.hidden==='boolean'?(e.interaction.hidden?'hidden':'visible'):null;
  const interval=e=>time(e.entryStartTs)!==null&&time(e.entryEndTs)!==null&&e.entryEndTs>e.entryStartTs?[e.entryStartTs,e.entryEndTs]:null;
  const overlap=(a,b)=>a[0]<b[1]&&b[0]<a[1];
  const unique=(a)=>[...new Set(a)];
  function mergeIntervals(a){const out=[];for(const w of a.sort((x,y)=>x[0]-y[0])){if(w[1]<=w[0])continue;const last=out.at(-1);if(last&&w[0]<=last[1])last[1]=Math.max(last[1],w[1]);else out.push([...w]);}return out;}
  function intersects(a,w){let lo=0,hi=a.length;while(lo<hi){const m=(lo+hi)>>1;if(a[m][1]<=w[0])lo=m+1;else hi=m;}return lo<a.length&&overlap(a[lo],w);}
  const requestType=e=>/^(xhr|fetch)-(request|response|error|incomplete)$/.exec(e.subtype||'');
  const route=e=>{try{const u=new URL(e.url||e.finalUrl||e.requestedUrl||'');if(u.protocol!=='https:'||!/(^|\.)nd-api\.com$/.test(u.hostname))return null;if(e.method==='POST'&&u.pathname==='/chat')return 'generation';if(e.method==='GET'&&/^\/characters\/[^/]+\/messages(?:\/[^/]+)?\/?$/.test(u.pathname))return 'history';}catch(_){}return null;};
  const nativeApi=e=>{try{const u=new URL(e.url||e.finalUrl||e.requestedUrl||'');return u.protocol==='https:'&&/(^|\.)nd-api\.com$/.test(u.hostname);}catch(_){return false;}};
  const conversationRoute=e=>{try{const u=new URL(e.pageUrl||e.href||'');return /(^|\.)spicychat\.ai$/.test(u.hostname)&&/^\/(?:[a-z]{2}\/)?(?:chat|story)\/[^/]+\/[^/]+\/?$/.test(u.pathname)?u.pathname.replace(/\/$/,'').replace(/^\/[a-z]{2}\//,'/'):null;}catch(_){return null;}};
  function requestTimes(e){
    const k=requestType(e)?.[2];if(!k)return null;
    const start=time(e.requestStartedAt)??(k==='request'||k==='incomplete'&&e.requestCombined===true?time(e.ts):null);
    const observed=k==='incomplete'?time(e.incompleteObservedAt):null;
    const terminal=k==='response'||k==='error'?time(e.terminalObservedAt)??time(e.responseReceivedAt)??time(e.ts):null;
    const status=k==='response'&&Number.isInteger(e.status)&&e.status>=100&&e.status<=599?e.status:null;
    return {start,observed,terminal,status,kind:k,departure:k==='incomplete'?time(e.documentDepartureAt):null};
  }
  function continuity(events){
    const departures=new Map();for(const e of events){if(e.type==='lifecycle'&&e.subtype==='page-hide'&&time(e.ts)!==null&&doc(e)){const a=departures.get(doc(e))||[];a.push(e.ts);departures.set(doc(e),a);}}
    let legacyPagehideCorroborated=0;
    const groups=new Map(),unscoped={incomplete:0,terminal:0,request:0};let incomplete=0,legacyStartOnly=0,explicitObservation=0,explicitDeparture=0,missingStart=0,observedHttp=0,nonHttpTerminal=0;
    for(const e of events){if(e.type!=='network'||!nativeApi(e))continue;const t=requestTimes(e);if(!t)continue;if(t.kind==='incomplete'){incomplete++;if(t.start===null)missingStart++;if(t.observed!==null)explicitObservation++;else if(t.start!==null)legacyStartOnly++;if(t.departure!==null)explicitDeparture++;if(t.observed===null&&t.start!==null&&e.incompleteReason==='pagehide'&&(departures.get(doc(e))||[]).filter(x=>x>=t.start&&x-t.start<=120000).length===1)legacyPagehideCorroborated++;}if(t.terminal!==null){if(t.status===null)nonHttpTerminal++;else observedHttp++;}
      const d=doc(e),r=ref(e.requestId);if(!d||!r||t.start===null){unscoped[t.kind==='incomplete'?'incomplete':t.kind==='request'?'request':'terminal']++;continue;}
      const key=JSON.stringify([d,requestType(e)[1],r,t.start]);const g=groups.get(key)||{incomplete:[],terminal:[],request:[]};g[t.kind==='incomplete'?'incomplete':t.kind==='request'?'request':'terminal'].push(t);groups.set(key,g);
    }
    let incompleteIdentities=0,withLaterTerminal=0,withoutTerminal=0,ambiguous=0,requestOnly=0;for(const g of groups.values()){if(g.request.length&&!g.incomplete.length&&!g.terminal.length)requestOnly++;if(!g.incomplete.length)continue;incompleteIdentities++;if(g.incomplete.length!==1||g.terminal.length>1){ambiguous++;continue;}const a=g.incomplete[0],b=g.terminal[0];if(b&&b.terminal>=a.start&&(a.observed===null||b.terminal>=a.observed))withLaterTerminal++;else if(b)ambiguous++;else withoutTerminal++;}
    return {scope:'retained nd-api.com Fetch/XHR',incompleteObservations:incomplete,incompleteIdentities,explicitInterruptionObservation:explicitObservation,explicitDocumentDeparture:explicitDeparture,legacyStartOnly,legacyPagehideCorroborated,missingStart,withLaterTerminal,withoutTerminal,ambiguous,requestOnly,observedHttp,nonHttpTerminal,unscoped,note:'Incomplete markers are not terminal responses. Status zero is not an HTTP status. Correlation requires exact tab, document, transport, request identity and start timestamp; later terminal evidence does not rewrite the incomplete observation. No inferred terminal time or HTTP result.'};
  }
  // A distinctive Driver filename is only a candidate, not proof of the extension ID.
  // Never classify generic content.js/background.js as Driver. Browser-reported
  // extension URLs may be absent or redacted.
  function scriptKind(s,hasDriver){const k=s.sourceKind; if(['spicychat-native','qol','inspector-self','third-party','test-driver'].includes(k))return k;
    if(k==='other-extension'&&hasDriver&&/^(?:chrome|moz)-extension:\/\/[^/]+\/(?:quota-wire|counter-recovery|sfw-content-addon|sfw-network-hook|regen-network-main|regen-content)\.js(?:[?#].*)?$/i.test(s.sourceURL||''))return 'test-driver-candidate';
    return k==='other-extension'?'other-extension':'unattributed';}
  const stats=()=>({longTasks:0,longTaskMs:0,longAnimationFrames:0,frameMs:0,blockingMs:0});
  function add(s,e){if(e.subtype==='long-task'){s.longTasks++;s.longTaskMs+=num(e.durationMs)??0;}else{s.longAnimationFrames++;s.frameMs+=num(e.durationMs)??0;s.blockingMs+=num(e.blockingDurationMs)??0;}}
  function finalize(s){return Object.fromEntries(Object.entries(s).map(([k,v])=>[k,round(v)]));}
  // Partition a task's observed interval, without adding overlapping context
  // durations. Multi-context segments remain explicitly ambiguous. The old
  // overlapping whole-task context counters are retained for compatibility.
  const phaseKeys=['generationRequest','generationPostResponse','historyRequest','historyPostResponse','maintenanceInitialization','startupProxy'];
  const blankPartition=()=>({validTaskRows:0,missingOrInvalidTaskIntervals:0,reportedTaskMsWithoutInterval:0,observedIntervalMs:0,reportedTaskMsWithInterval:0,segmentsMs:Object.fromEntries([...phaseKeys,'multipleContexts','outsideObservedWindows'].map(k=>[k,0]))});
  function partitionTask(out,e,windows){
    const w=interval(e),duration=num(e.durationMs);
    if(!w||duration===null||Math.abs(w[1]-w[0]-duration)>2){out.missingOrInvalidTaskIntervals++;out.reportedTaskMsWithoutInterval+=duration??0;return;}
    out.validTaskRows++;out.observedIntervalMs+=w[1]-w[0];out.reportedTaskMsWithInterval+=duration;
    const edges=[[w[0],0,0],[w[1],0,0]];
    for(let phase=0;phase<phaseKeys.length;phase++){
      const a=windows[phaseKeys[phase]]||[];let lo=0,hi=a.length;
      while(lo<hi){const m=(lo+hi)>>1;if(a[m][1]<=w[0])lo=m+1;else hi=m;}
      for(let i=lo;i<a.length&&a[i][0]<w[1];i++){const start=Math.max(w[0],a[i][0]),end=Math.min(w[1],a[i][1]);if(end>start){edges.push([start,phase,1],[end,phase,-1]);}}
    }
    edges.sort((a,b)=>a[0]-b[0]);const counts=phaseKeys.map(()=>0);let last=w[0];
    for(let i=0;i<edges.length;){const t=edges[i][0];if(t>last){const active=counts.map((v,j)=>v>0?j:-1).filter(j=>j>=0);const key=active.length===0?'outsideObservedWindows':active.length===1?phaseKeys[active[0]]:'multipleContexts';out.segmentsMs[key]+=t-last;last=t;}while(i<edges.length&&edges[i][0]===t){const [,phase,delta]=edges[i++];counts[phase]+=delta;}}
  }
  function addPartition(a,b){for(const k of Object.keys(a))if(k!=='segmentsMs')a[k]+=b[k];for(const k of Object.keys(a.segmentsMs))a.segmentsMs[k]+=b.segmentsMs[k];}
  function finishPartition(p){return {...p,observedIntervalMs:round(p.observedIntervalMs),reportedTaskMsWithInterval:round(p.reportedTaskMsWithInterval),reportedTaskMsWithoutInterval:round(p.reportedTaskMsWithoutInterval),segmentsMs:finalize(p.segmentsMs),note:'Exclusive observed task interval segments; windows may overlap, and overlapping segments remain multipleContexts. Interval rounding can differ slightly from reported duration. Startup is a 15-second proxy; outside windows is not proof of idle. Missing or invalid intervals are excluded, never treated as zero work.'};}
  function compareCohorts(cohorts){
    const minimumSuccesses=100,eligible=cohorts.filter(c=>c.successfulScopedHttpGenerations>=minimumSuccesses&&c.conflictingTerminalIdentities===0&&c.routes?.size===1&&!c.routes.has(null)&&c.firstTs!==null&&c.lastTs!==null),rows=[];let excludedPairs=0;
    for(let i=1;i<eligible.length;i++){
      const a=eligible[i-1],b=eligible[i];if(a.lastTs>=b.firstTs||[...a.routes][0]!==[...b.routes][0]){excludedPairs++;continue;}
      const metric=(x,y)=>{if(num(x)===null||num(y)===null)return null;return {baseline:round(x),candidate:round(y),delta:round(y-x),ratio:x>0?round(y/x):null};};
      const perSuccess=metric(a.performance.longTaskMs/a.successfulScopedHttpGenerations,b.performance.longTaskMs/b.successfulScopedHttpGenerations),active=metric(a.activeWindowMs?a.activeLongTaskOverlapMs/(a.activeWindowMs/60000):null,b.activeWindowMs?b.activeLongTaskOverlapMs/(b.activeWindowMs/60000):null);
      rows.push({baselineCohort:a.ordinal,candidateCohort:b.ordinal,baselineSuccesses:a.successfulScopedHttpGenerations,candidateSuccesses:b.successfulScopedHttpGenerations,perSuccess,activeOverlapPerWindowMinute:active,classification:perSuccess.ratio!==null&&perSuccess.ratio>=1.5&&perSuccess.delta>=5?'material-observed-increase':perSuccess.ratio!==null&&perSuccess.ratio<=1/1.5&&perSuccess.delta<=-5?'material-observed-decrease':'no-threshold-crossing'});
    }
    return {minimumSuccesses,eligibleCohorts:eligible.length,excludedCohorts:cohorts.length-eligible.length,excludedPairs,comparisons:rows.slice(0,100),truncated:rows.length>100,note:'Adjacent eligible, non-overlapping tab cohorts on the same single observed conversation route. Threshold: 1.5x and 5 ms per scoped HTTP success, descriptive only. Unknown visibility, different workloads, maintenance cadence, retention and browser conditions can confound comparisons. Zero baseline has no ratio.'};
  }
  function report(events,logical,bounds=null){
    const docs=new Map(),byTab=new Map(),markers=Array.isArray(logical)?logical:events.filter(e=>e.type==='driver');
    const get=e=>{const key=doc(e);if(!key)return null;let d=docs.get(key);if(!d){d={key,tab:e.tabId,first:null,last:null,starts:[],hides:[],vis:[],tasks:[],frames:[],generation:[],generationPost:[],terminals:new Map(),hydration:[],hydrationPost:[],pressure:[],routes:new Set(),confirm:new Set(),driver:false,ready:[],reloads:[],cancels:[],self:[],observer:[],throttle:0};docs.set(key,d);if(!byTab.has(d.tab))byTab.set(d.tab,[]);byTab.get(d.tab).push(d);}return d;};
    for(const e of events){const d=get(e),t=time(e.ts);if(!d||t===null)continue;if(e.type==='dom'&&e.subtype==='mutation-batch'&&e.stats)d.observer.push(e.stats);if(e.type==='performance'&&e.subtype==='inspector-self-throttle')d.throttle++;const selected=e.type==='driver'||e.type==='network'&&!!requestType(e)||e.type==='lifecycle'&&['page-start','page-hide','page-show','visibility-change'].includes(e.subtype)||e.type==='performance'&&['long-task','long-animation-frame','page-pressure'].includes(e.subtype);if(!selected)continue;d.first=Math.min(d.first??t,t);d.last=Math.max(d.last??t,t);const path=conversationRoute(e);if(path)d.routes.add(path);if(e.type==='lifecycle'){if(e.subtype==='page-start')d.starts.push(t);if(e.subtype==='page-hide'&&e.persisted!==true)d.hides.push(t);if(['page-start','visibility-change','page-show'].includes(e.subtype)&&visible(e))d.vis.push([t,visible(e)]);}
      if(e.type==='performance'&&e.subtype==='long-task')d.tasks.push(e);if(e.type==='performance'&&e.subtype==='long-animation-frame')d.frames.push(e);
      if(e.type==='performance'&&e.subtype==='page-pressure'){if(e.pressureSampleMode==='full'||e.pressureCacheDecision==='normal-full')d.pressure.push(e);if(e.inspectorSelfSample)d.self.push(e.inspectorSelfSample);}
      if(e.type==='network'){const r=route(e),q=requestTimes(e);if(r&&q&&q.start!==null){const end=q.terminal??q.observed;if(end!==null&&end>=q.start&&end-q.start<=600000){const dst=r==='generation'?d.generation:d.hydration;dst.push([q.start,end]);if(q.status!==null&&q.status>=200&&q.status<300)(r==='generation'?d.generationPost:d.hydrationPost).push([end,end+2000]);if(r==='generation'&&q.terminal!==null&&ref(e.requestId)){const key=JSON.stringify([requestType(e)[1],ref(e.requestId),q.start]);const signature=JSON.stringify([q.kind,q.status,e.status??null,q.terminal,e.responseFingerprint??null]);const previous=d.terminals.get(key);if(previous===undefined)d.terminals.set(key,{signature,success:q.status!==null&&q.status>=200&&q.status<300});else if(previous&&previous.signature!==signature)d.terminals.set(key,null);}}}}
    }
    let unscopedMarkers=0;const seenMarkers=new Set();for(const e of markers){const a=action(e);if(!a)continue;const d=get(e),t=markerTime(e);if(!d||t===null){unscopedMarkers++;continue;}d.driver=true;const marker=ref(e.counterEvidence?.markerRef);if(marker){const k=JSON.stringify([d.key,marker,a]);if(seenMarkers.has(k))continue;seenMarkers.add(k);}const n=e.driverNumber??e.counterEvidence?.number;if(a==='confirmed'&&Number.isSafeInteger(n)&&n>0)d.confirm.add(n);
      if(a==='maintenance-reload')d.reloads.push({t,e});
      if(a==='recovery-complete'&&(e.driverLabel==='post-reload-history-ready'||e.counterEvidence?.reason==='post-reload-history-ready'))d.ready.push({t,n});
      if(a==='maintenance-cancelled'||a==='maintenance-canceled')d.cancels.push(t);
    }
    for(const d of docs.values()){d.starts.sort((a,b)=>a-b);d.hides.sort((a,b)=>a-b);d.vis.sort((a,b)=>a[0]-b[0]);d.ready.sort((a,b)=>a.t-b.t);d.reloads.sort((a,b)=>a.t-b.t);d.pressure.sort((a,b)=>a.ts-b.ts);for(const k of ['generation','generationPost','hydration','hydrationPost'])d[k]=mergeIntervals(d[k]);}
    const visAt=(d,a,b=a)=>{let v=null;for(const [t,x] of d.vis){if(t<=a)v=x;else if(t<b&&x!==v)return 'mixed-or-unknown';else if(t>=b)break;}return v??'unknown';};
    const episodes=[],used=new Set(),initByDoc=new Map();let requests=0,ambiguous=0,unobserved=0,cancelled=0,sameDocumentReady=0;
    for(const list of byTab.values()){const starts=list.filter(d=>d.starts.length===1).sort((a,b)=>a.starts[0]-b.starts[0]);for(const d of list){for(const {t,e} of d.reloads){requests++;const nextMarker=d.reloads.find(x=>x.t>t)?.t??Infinity;const deadline=Math.min(t+120000,nextMarker);const candidates=starts.filter(x=>x.key!==d.key&&x.starts[0]>=t&&x.starts[0]<deadline);const hide=d.hides.find(x=>x>=t&&x<deadline);const v=visible(e)??visAt(d,t);const base={requestAt:t,visibility:v,departureAt:hide??null,departureScope:d.key,maintenanceKey:e.counterEvidence?.markerRef&&e.driverPath&&Number.isSafeInteger(e.counterEvidence?.at)?JSON.stringify([e.counterEvidence.markerRef,e.driverPath,e.counterEvidence.at]):null};
      if(d.cancels.some(x=>x>=t&&x<deadline)&&!candidates.length){cancelled++;episodes.push({...base,outcome:'cancelled-observed'});continue;}
      if(!candidates.length){const same=d.ready.find(x=>x.t>=t&&x.t<deadline);if(same!==undefined)sameDocumentReady++;else unobserved++;episodes.push({...base,outcome:same!==undefined?'same-document-ready-not-reload':'navigation-not-observed'});continue;}
      const next=candidates[0],arrival=next.starts[0];if(used.has(next.key)||hide===undefined||hide>arrival||d.reloads.filter(x=>x.t===t).length!==1||d.routes.size!==1||next.routes.size!==1||[...d.routes][0]!==[...next.routes][0]){ambiguous++;episodes.push({...base,outcome:'ambiguous-navigation'});continue;}
      used.add(next.key);const stop=Math.min(deadline,candidates[1]?.starts[0]??Infinity,next.hides.find(x=>x>=arrival)??Infinity);const requestedNumber=e.driverNumber??e.counterEvidence?.number;const ready=next.ready.find(x=>x.t>=arrival&&x.t<stop&&Number.isSafeInteger(requestedNumber)&&x.n===requestedNumber+1)?.t;if(ready!==undefined)initByDoc.set(next.key,[arrival,ready]);
      const pre=d.pressure.filter(x=>x.ts<=t&&t-x.ts<=30000).at(-1);const post=ready===undefined?null:next.pressure.find(x=>x.ts>=ready&&x.ts-ready<=30000&&x.ts<stop);const metrics=x=>x?{ageFromMarkerMs:round(x===pre?t-x.ts:x.ts-ready),mounted:num(x.mountedMessages),dom:num(x.domElements),heapBytes:num(x.jsHeapUsedBytes)}:null;
      episodes.push({...base,arrivalScope:next.key,arrivalAt:arrival,readyAt:ready??null,outcome:ready===undefined?'navigation-observed-readiness-unavailable':'completed-observed',arrivalMs:round(arrival-t),readyMs:ready===undefined?null:round(ready-t),arrivalToReadyMs:ready===undefined?null:round(ready-arrival),before:metrics(pre),after:metrics(post)});
    }}}
    const totals=stats(),groups=new Map(),sources=new Map(),scripts=new Map(),self={samples:0,calls:0,wallMs:0,observerBatches:0,observerCallbacks:null,observerWallMs:null,observerFlushMs:null,selfThrottleMarkers:0};let span=0,confirmed=0,driverDocs=0,unknownIntervals=0,docsWithoutStart=0;const contextCounts={generationRequest:stats(),generationPostResponse:stats(),historyRequest:stats(),historyPostResponse:stats(),maintenanceInitialization:stats(),startupProxy:stats(),outsideObservedWindows:stats()};
    for(const d of docs.values()){if(!d.driver)continue;driverDocs++;if(!d.starts.length)docsWithoutStart++;if(d.first!==null&&d.last!==null)span+=Math.max(0,d.last-d.first);confirmed+=d.confirm.size;
      self.selfThrottleMarkers+=d.throttle;for(const o of d.observer){self.observerBatches++;for(const [key,field] of [['observerCallbacks','observerCallbacks'],['observerWallMs','inspectorObserverWallMs'],['observerFlushMs','inspectorFlushMs']])if(num(o[field])!==null)self[key]=(self[key]??0)+o[field];}
      for(const s of d.self){if(num(s.sampledEmitCalls)!==null&&num(s.sampledEmitWallMs)!==null){self.samples++;self.calls+=s.sampledEmitCalls;self.wallMs+=s.sampledEmitWallMs;}}
      const init=initByDoc.get(d.key),start=d.starts.length===1?[d.starts[0],d.starts[0]+15000]:null;
      const frames=d.frames.map(f=>({w:interval(f),k:unique((f.scripts||[]).map(s=>scriptKind(s,true)))})).filter(x=>x.w).sort((a,b)=>a.w[0]-b.w[0]);let maxEnd=0;for(const f of frames){maxEnd=Math.max(maxEnd,f.w[1]);f.maxEnd=maxEnd;}
      const candidates=w=>{let lo=0,hi=frames.length;while(lo<hi){const m=(lo+hi)>>1;if(frames[m].maxEnd<=w[0])lo=m+1;else hi=m;}const kinds=new Set();for(let i=lo;i<frames.length&&frames[i].w[0]<w[1];i++)if(overlap(w,frames[i].w))for(const k of frames[i].k)kinds.add(k);return [...kinds];};
      for(const e of [...d.tasks,...d.frames]){add(totals,e);const w=interval(e);const v=w?visAt(d,w[0],w[1]):'unknown';const vg=groups.get(v)||stats();add(vg,e);groups.set(v,vg);if(!w){unknownIntervals++;continue;}
        const tags=[];if(intersects(d.generation,w))tags.push('generationRequest');if(intersects(d.generationPost,w))tags.push('generationPostResponse');if(intersects(d.hydration,w))tags.push('historyRequest');if(intersects(d.hydrationPost,w))tags.push('historyPostResponse');if(init&&overlap(w,init))tags.push('maintenanceInitialization');else if(start&&overlap(w,start))tags.push('startupProxy');if(!tags.length)tags.push('outsideObservedWindows');for(const k of tags)add(contextCounts[k],e);
        if(e.subtype==='long-animation-frame'){for(const s of e.scripts||[]){const k=scriptKind(s,true),r=scripts.get(k)||{entries:0,scriptWallMs:0,forcedLayoutMs:0};r.entries++;r.scriptWallMs+=num(s.durationMs)??0;r.forcedLayoutMs+=num(s.forcedStyleAndLayoutMs)??0;scripts.set(k,r);}}
        else{const kinds=candidates(w);const k=kinds.length===1?kinds[0]:kinds.length?'multiple-script-sources':'unattributed';const r=sources.get(k)||stats();add(r,e);sources.set(k,r);}
      }
    }
    const cohorts=[],globalPartition=blankPartition();
    for(const list of byTab.values()){
      const selected=list.filter(d=>d.driver);if(!selected.length)continue;
      const c={firstTs:null,lastTs:null,documents:selected.length,retainedDocumentSpanMs:0,confirmedDocumentNumbers:0,successfulScopedHttpGenerations:0,conflictingTerminalIdentities:0,performance:stats(),visible:stats(),hidden:stats(),unknown:stats(),activeWindowMs:0,activeLongTaskOverlapMs:0,activeUnknownTaskIntervals:0,maintenanceDispatches:0,phasePartition:blankPartition(),routes:new Set()};
      for(const d of selected){for(const r of d.routes)c.routes.add(r);if(!d.routes.size)c.routes.add(null);
        const init=initByDoc.get(d.key),startup=d.starts.length===1?[d.starts[0],d.starts[0]+15000]:null;
        const windowsByPhase={generationRequest:d.generation,generationPostResponse:d.generationPost,historyRequest:d.hydration,historyPostResponse:d.hydrationPost,maintenanceInitialization:init?[init]:[],startupProxy:startup&&!init?[startup]:[]};
        for(const e of d.tasks)partitionTask(c.phasePartition,e,windowsByPhase);
        if(d.first!==null&&d.last!==null){c.firstTs=Math.min(c.firstTs??d.first,d.first);c.lastTs=Math.max(c.lastTs??d.last,d.last);c.retainedDocumentSpanMs+=Math.max(0,d.last-d.first);}c.confirmedDocumentNumbers+=d.confirm.size;c.maintenanceDispatches+=d.reloads.length;
        for(const terminal of d.terminals.values()){if(terminal===null)c.conflictingTerminalIdentities++;else if(terminal.success)c.successfulScopedHttpGenerations++;}
        const windows=mergeIntervals([...d.generation,...d.generationPost].map(w=>[Math.max(w[0],d.first??w[0]),Math.min(w[1],d.last??w[1])]));c.activeWindowMs+=windows.reduce((n,w)=>n+w[1]-w[0],0);
        for(const e of [...d.tasks,...d.frames]){add(c.performance,e);const w=interval(e);const v=w?visAt(d,w[0],w[1]):'unknown';add(c[v==='visible'||v==='hidden'?v:'unknown'],e);if(e.subtype==='long-task'){if(!w)c.activeUnknownTaskIntervals++;else if(intersects(windows,w)){let lo=0,hi=windows.length;while(lo<hi){const m=(lo+hi)>>1;if(windows[m][1]<=w[0])lo=m+1;else hi=m;}for(let i=lo;i<windows.length&&windows[i][0]<w[1];i++)c.activeLongTaskOverlapMs+=Math.max(0,Math.min(w[1],windows[i][1])-Math.max(w[0],windows[i][0]));}}}
      }
      c.longTaskMsPerSuccessfulScopedHttpGeneration=c.successfulScopedHttpGenerations?round(c.performance.longTaskMs/c.successfulScopedHttpGenerations):null;
      c.activeLongTaskOverlapMsPerWindowMinute=c.activeWindowMs?round(c.activeLongTaskOverlapMs/(c.activeWindowMs/60000)):null;
      for(const k of ['performance','visible','hidden','unknown'])c[k]=finalize(c[k]);
      c.activeLongTaskOverlapMs=round(c.activeLongTaskOverlapMs);
      addPartition(globalPartition,c.phasePartition);c.phasePartition=finishPartition(c.phasePartition);cohorts.push(c);
    }
    cohorts.sort((a,b)=>(a.firstTs??Infinity)-(b.firstTs??Infinity));
    cohorts.forEach((c,i)=>{c.ordinal=i+1;});
    const workloadComparison=compareCohorts(cohorts);
    const tabCohorts={count:cohorts.length,rows:cohorts.slice(0,100).map(({routes,...c})=>c),truncated:cohorts.length>100,note:'One observed browser tab identity per cohort, not account/session identity. Active window is union of retained generation request intervals and 2-second post-success windows clipped to document span. Long Task overlap is interval intersection, not CPU. Successful scoped HTTP generation counts require explicit document/request/start identity; missing or conflicting observations may undercount. Visibility is observed only; no controlled benchmark.'};
    const byVisibility={};for(const v of ['visible','hidden','unknown','mixed-or-unknown']){const a=episodes.filter(x=>x.visibility===v),done=a.filter(x=>x.outcome==='completed-observed'),pairs={};for(const k of ['mounted','dom','heapBytes']){const matched=done.filter(x=>num(x.before?.[k])!==null&&num(x.after?.[k])!==null);pairs[k]={matchedSamples:matched.length,medianBefore:median(matched.map(x=>x.before[k])),medianAfter:median(matched.map(x=>x.after[k])),medianAbsoluteChange:median(matched.map(x=>Math.abs(x.after[k]-x.before[k]))),medianSignedChange:matched.length?(()=>{const d=matched.map(x=>x.after[k]-x.before[k]).sort((a,b)=>a-b);return round((d[(d.length-1)>>1]+d[d.length>>1])/2);})():null};}byVisibility[v]={requests:a.length,navigationObserved:a.filter(x=>x.arrivalAt!=null).length,completed:done.length,medianRequestToReadyMs:median(done.map(x=>x.readyMs)),medianArrivalToReadyMs:median(done.map(x=>x.arrivalToReadyMs)),pressurePairs:pairs};}
    return {schema:'inspector-counter-performance-v1',tabCohorts,workloadComparison,phasePartition:finishPartition(globalPartition),driverDocuments:driverDocs,documentsWithoutStart:docsWithoutStart,unscopedMarkers,retainedDocumentSpanMs:round(span),confirmedDocumentNumbers:confirmed,performance:finalize(totals),longTaskMsPerRetainedDocumentMinute:span>0?round(totals.longTaskMs/(span/60000)):null,longTaskMsPerConfirmedDocumentNumber:confirmed>0?round(totals.longTaskMs/confirmed):null,unknownPerformanceIntervals:unknownIntervals,visibility:Object.fromEntries([...groups].map(([k,v])=>[k,finalize(v)])),contexts:Object.fromEntries(Object.entries(contextCounts).map(([k,v])=>[k,finalize(v)])),longTaskScriptCandidates:Object.fromEntries([...sources].map(([k,v])=>[k,finalize(v)])),frameScriptTiming:Object.fromEntries([...scripts].map(([k,v])=>[k,finalize(v)])),self:{...self,wallMs:self.samples?round(self.wallMs):null,observerWallMs:round(self.observerWallMs),observerFlushMs:round(self.observerFlushMs),meanSampledEmitMs:self.calls?round(self.wallMs/self.calls):null},maintenance:{requests,navigationObserved:episodes.filter(x=>x.arrivalAt!=null).length,completed:episodes.filter(x=>x.outcome==='completed-observed').length,ambiguous,unobserved,sameDocumentReady,cancelledObserved:cancelled||null,reservationsRequested:null,cancellationCoverage:'explicit reservation/cancellation not guaranteed by current wire',byVisibility,recent:episodes.sort((a,b)=>a.requestAt-b.requestAt).slice(-50).map(({maintenanceKey,departureScope,arrivalScope,...x})=>x)},maintenanceProtocol:typeof SCI_MAINTENANCE!=='undefined'?SCI_MAINTENANCE.report(events,markers,episodes,bounds):null,continuity:continuity(events),note:'Retained Counter-marked documents only. Pressure pairs use independently sampled full page-pressure observations within 30s of dispatch/readiness, not exact Driver measurement pairs. Cohorts are dispatch visibility; visibility can change during navigation. Denominator is summed first-to-last selected retained evidence span per document (not continuous verified coverage), and distinct confirmed numbers within each document (not unique account-wide generations). Counts include incomplete documents; rates are descriptive, not causal or controlled benchmarks. Contexts overlap: request interval and separate 2s post-success-HTTP window, observed maintenance arrival-to-ready, otherwise 15s startup proxy; outside windows is not proof of steady state. Visibility uses last observed lifecycle state, not callback receipt; gaps may exist. LoAF script candidates do not attribute whole Long Tasks. Script times may overlap and do not sum to CPU. Sampled Inspector emit and observer wall/flush times are separate measurements, not total recording overhead; do not sum nested costs.'};
  }
  return {report,continuity,requestTimes,scriptKind,blankPartition,partitionTask,finishPartition,compareCohorts};
})();
