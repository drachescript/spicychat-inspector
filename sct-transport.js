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
