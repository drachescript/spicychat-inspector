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
