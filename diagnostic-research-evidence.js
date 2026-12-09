/* Manual local analysis of an existing Inspector recording. No capture, storage,
 * network or telemetry. Output contains private structural identifiers. */
(function(root){
  'use strict';
  const H=SCIHistoricalModels;
  const obj=v=>v&&typeof v==='object'&&!Array.isArray(v);
  const ts=v=>Number.isSafeInteger(v)&&v>=946684800000&&v<=4102444800000?v:null;
  const version=v=>typeof v==='string'&&/^\d{1,5}\.\d{1,5}\.\d{1,5}$/.test(v)?v:null;
  const iso=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(v)&&Number.isFinite(Date.parse(v))?new Date(v).toISOString():null;
  const count=v=>Number.isSafeInteger(v)&&v>=0&&v<=100000000?v:null;
  const dur=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=86400000?v:null;
  const id=v=>H.identity(v,true);
  const ref=v=>typeof v==='string'&&/^(?:[a-z0-9][a-z0-9._-]{0,127}|\[(?:UUID|ID)-[1-9]\d{0,8}\])$/i.test(v)?v:null;
  const eventRef=e=>count(e.id)??id(e.id);
  const own=(o,k)=>Object.prototype.hasOwnProperty.call(o||{},k);
  const inc=(o,k)=>{o[k]=(o[k]||0)+1;};
  const native=v=>{try{const u=new URL(v);return u.origin==='https://prod.nd-api.com'&&!u.username&&!u.password?decodeURIComponent(u.pathname):null;}catch(_){return null;}};
  const observation=e=>ts(e.responseReceivedAt??e.terminalObservedAt??e.ts);
  // Browser tab identifiers can exceed message-count bounds.
  function requestScope(e){const t=/^(fetch|xhr)-(request|response|error|incomplete)$/.exec(e.subtype||'');
    if(!t||e.browserObserver===true||!Number.isSafeInteger(e.tabId)||e.tabId<0||!ref(e.pageId)||!ref(e.requestId))return null;
    const start=ts(e.requestStartedAt)??(t[2]==='request'?ts(e.ts):null);
    return start===null?null:{tabId:e.tabId,documentId:e.pageId,transport:t[1],requestId:e.requestId,startedAt:start};
  }
  function req(e){const b=e.requestCombined===true?e.requestBody:/-request$/.test(e.subtype)?e.body:null;
    if(!obj(b))return null;
    const alt=id(b.alt_message_id),kind=b.continue_chat===true?'continuation':alt?'regeneration-candidate':b.continue_chat===false&&b.alt_message_id===null?'normal-candidate':b.continue_chat===false&&!own(b,'alt_message_id')?'normal-candidate-no-alt-field':null;
    return {requestedModel:H.modelValue(b.inference_model),conversationId:id(b.conversation_id),characterId:id(b.character_id),personaId:id(b.user_persona_id),alternativeMessageId:alt,kind};
  }
  function consensus(values){const s=new Set(values.filter(v=>v!==null&&v!==undefined));return {value:s.size===1?[...s][0]:null,state:s.size===0?'unavailable':s.size===1?'observed':'conflicting'};}
  function record(m,conversation=null){if(!obj(m)||!id(m.id))return null;
    return {messageId:id(m.id),conversationId:id(m.conversation_id)??conversation,characterId:id(m.character_id),role:['bot','assistant','user','system'].includes(m.role)?m.role:null,previousMessageId:id(m.prev_id),previousReferenceState:m.prev_id===null?'explicit-root':id(m.prev_id)?'observed':'unavailable',createdAt:ts(m.createdAt),updatedAt:ts(m.updatedAt),alternative:typeof m.is_alternative==='boolean'?m.is_alternative:null};
  }
  function response(e){const w=H.project(e,true),b=obj(e.body)?e.body:{},row=w?.availability==='inspected'?w.rows[0]:null,m=record(b.message);
    const candidates=(keys)=>{const a=[];for(const k of keys){for(const [source,v] of [['response-envelope',b[k]],['response-message',b.message?.[k]]]){const model=H.modelValue(v);if(model)a.push({source,field:k,value:model});}for(const [source,f] of [['pre-projection-envelope',w?.envelope],['pre-projection-message',row?.[2]]]){const v=f?.[k];if(v?.[0]==='string')a.push({source,field:k,value:v[1]});}}return a;};
    const engines=candidates(['engine','response_engine','responseEngine']),models=candidates(['model']),executionLabels=candidates(['actual_model','actualModel','resolved_model','resolvedModel','effective_model','effectiveModel']);
    const witnessFields=[];for(const [source,f] of [['pre-projection-envelope',w?.envelope],['pre-projection-message',row?.[2]]])for(const [field,v] of Object.entries(f||{}))if(v?.[0]==='string'&&H.modelFields.includes(field.split('.').pop()))witnessFields.push({source,field,value:v[1]});
    const identity=consensus([m?.messageId,row?.[0]]),role=consensus([m?.role,row?.[1]==='unknown'?null:row?.[1]]);
    const reply=identity.state==='observed'&&['bot','assistant'].includes(role.value)?{...(m||{conversationId:null,characterId:null,previousMessageId:null,previousReferenceState:'unavailable',createdAt:row?.[3]??null,updatedAt:null,alternative:row?.[4]??null}),messageId:identity.value,role:role.value}:null;
    return {reply,replyIdentityState:identity.state,observedResponseEngine:consensus(engines.map(x=>x.value)),explicitResponseModel:consensus(models.map(x=>x.value)),modelFields:[...new Map([...engines,...models,...executionLabels,...witnessFields].map(x=>[JSON.stringify(x),x])).values()],actualExecutionModel:null};
  }
  const http=e=>Number.isInteger(e.status)&&e.status>=100&&e.status<=599?e.status:null;
  const abort=e=>e.aborted===true||e.statusZeroHint==='xhr-abort'||e.errorName==='AbortError';
  function terminal(e){const r=/-response$/.test(e.subtype),status=r?http(e):null;return {observedAt:observation(e),status,durationMs:dur(e.durationMs),transportOutcome:status!==null?(status>=200&&status<300?'http-success':'http-failure'):abort(e)?'transport-aborted':/-error$/.test(e.subtype)?'transport-error':'unconfirmed',...((status!==null&&status>=200&&status<300)?response(e):{reply:null,replyIdentityState:'unavailable',observedResponseEngine:consensus([]),explicitResponseModel:consensus([]),modelFields:[],actualExecutionModel:null})};}
  function analyse(doc){
    if(!obj(doc)||!obj(doc.meta)||!Array.isArray(doc.events)||doc.events.length>250000||doc.meta.extension!=='SpicyChat Inspector')throw Error('Unsupported or oversized Inspector recording.');
    const events=doc.events,groups=new Map(),out={format:'sci-private-research-evidence-v1',schemaVersion:1,scope:{identityScope:'source-recording-only',shareSafePseudonymized:typeof doc.meta.shareSafePseudonymized==='boolean'?doc.meta.shareSafePseudonymized:null,sourceExportedAt:iso(doc.meta.exportedAt),sourceInstalledVersion:version(doc.meta.installedVersionAtExport),sourceExporterVersion:version(doc.meta.exporterVersion),sourceRecordingProducerVersion:version(doc.meta.recordingProducerVersion),retainedEventCount:events.length,reportedStoredEvents:count(doc.meta.storedEvents),firstObservedAt:null,lastObservedAt:null,completeAccountHistory:false},coverage:{unkeyedGenerationObservations:0,invalidRouteObservations:0,duplicateTerminalRepresentations:0,conflictingTerminalGroups:0,omitted:{attempts:0,historyPages:0,messageObservations:0,messageOperations:0,storySamples:0,lorebookAssociationObservations:0,lorebookInventories:0,lorebookEntryObservations:0,rulebookOperations:0}},attempts:[],historyPages:[],messageObservations:[],messageOperations:[],storySamples:[],lorebookAssociationObservations:[],lorebookInventories:[],lorebookEntryObservations:[],rulebookOperations:[],summary:{generationOutcomes:{},generationKinds:{},requestedEngineComparison:{},conversationAssociation:{},messageParentChanges:0,storyClockChanges:0,storyJournalCountChanges:0},limitations:{retryOrFallback:null,actualExecutionModel:null,lorebookActivation:null,lorebookContribution:null,finalContextConsumption:null,rulebookHiddenState:null,journalContentChanges:null,creatorDeltaReceiptJoin:null,historyCompleteness:'not-inferred'}};
    const limits={attempts:50000,historyPages:20000,messageObservations:100000,messageOperations:20000,storySamples:20000,lorebookAssociationObservations:20000,lorebookInventories:20000,lorebookEntryObservations:100000,rulebookOperations:20000};
    const snapshot=doc.meta.exportSnapshot,ledger=snapshot?.retentionAccounting;
    out.scope.reportedSerializedEvents=count(snapshot?.serializedEvents);
    out.scope.retentionTracking=ledger?.schemaVersion===1&&ts(ledger.trackingStartedAt)!==null&&count(ledger.prunedEvents)!==null&&typeof ledger.completeSinceClear==='boolean'?{trackingStartedAt:ledger.trackingStartedAt,prunedEventsSinceTracking:ledger.prunedEvents,completeSinceClear:ledger.completeSinceClear,lastPrunedAt:ts(ledger.lastPrunedAt)}:null;
    const push=(k,v)=>{if(out[k].length<limits[k])out[k].push(v);else out.coverage.omitted[k]++;};
    const location=e=>({eventId:eventRef(e),observedAt:observation(e),documentId:ref(e.pageId),tabId:Number.isSafeInteger(e.tabId)&&e.tabId>=0?e.tabId:null});
    const pageConversation=e=>{try{const u=new URL(e.pageUrl);const m=/^\/chat\/([^/]+)\/([^/]+)\/?$/.exec(decodeURIComponent(u.pathname));return u.origin==='https://spicychat.ai'&&m&&id(m[1])?id(m[2]):null;}catch(_){return null;}};
    for(const e of events){if(!obj(e))continue;const at=ts(e.ts);if(at!==null){out.scope.firstObservedAt=out.scope.firstObservedAt===null?at:Math.min(out.scope.firstObservedAt,at);out.scope.lastObservedAt=out.scope.lastObservedAt===null?at:Math.max(out.scope.lastObservedAt,at);}
      if(e.type==='performance'&&e.subtype==='page-pressure'){
        const p=SCIGenerationResearch.project(e.generationResearch);if(p)push('storySamples',{...location(e),source:'mounted-ui-sample',conversationId:pageConversation(e),nativeCapacity:p.nativeCapacity,qolContext:p.qol,storyClock:p.storyClock,storyMoments:p.storyMoments});continue;
      }
      if(e.type!=='network'||e.browserObserver===true)continue;
      const stage=/^(fetch|xhr)-(request|response|error|incomplete)$/.exec(e.subtype||'');if(!stage)continue;
      const requested=native(e.requestedUrl||e.url),final=native(e.finalUrl);
      if(e.method==='POST'&&requested==='/chat'){
        if(stage[2]==='response'&&final!=='/chat'){out.coverage.invalidRouteObservations++;continue;}
        const s=requestScope(e);if(!s){out.coverage.unkeyedGenerationObservations++;continue;}
        const k=JSON.stringify(Object.values(s));let g=groups.get(k);if(!g){g={s,requests:[],terminals:new Map(),incomplete:false,sourceRows:0};groups.set(k,g);}
        g.sourceRows++;const m=req(e);if(m){const t=stage[2]==='incomplete'?ts(e.incompleteObservedAt):observation(e);if(t!==null&&t>=s.startedAt)g.requests.push({m,t,source:stage[2],eventId:eventRef(e)});}
        if(stage[2]==='incomplete')g.incomplete=true;
        if(['response','error'].includes(stage[2])){const v=terminal(e),key=JSON.stringify(v);if(g.terminals.has(key))out.coverage.duplicateTerminalRepresentations++;else g.terminals.set(key,{v,eventId:eventRef(e)});}continue;
      }
      if(stage[2]!=='response'||!requested||requested!==final||!['GET','POST','PUT','PATCH','DELETE'].includes(e.method))continue;
      const status=http(e),success=status!==null&&status>=200&&status<300,base={...location(e),status,method:e.method};
      const h=/^\/characters\/([^/]+)\/messages(?:\/([^/]+))?\/?$/.exec(final);
      if(h&&id(h[1])&&(!h[2]||id(h[2]))&&e.method==='GET'){
        const b=e.body,rows=Array.isArray(b)?b:Array.isArray(b?.messages)?b.messages:null,conversation=id(b?.conversation_id),w=H.project(e,true),alternatives=new Map();
        if(w?.availability==='inspected')for(const row of w.rows)if(row[0]){const a=alternatives.get(row[0]);alternatives.set(row[0],a!==undefined&&a!==row[4]?null:row[4]);}
        const page={...base,source:'native-history-response',characterId:id(h[1]),conversationId:conversation,nativeMessageCount:count(b?.num_messages),returnedRows:rows?.length??null,projectedRows:0,omittedRows:0,historyComplete:null};
        if(success&&rows)for(const m of rows.slice(0,200)){const r=record(m,conversation);if(!r)continue;if(conversation&&r.conversationId!==conversation)continue;const a=alternatives.get(r.messageId);if(typeof a==='boolean')r.alternative=a;const before=out.messageObservations.length;push('messageObservations',{...location(e),source:'native-history-row',...r});if(out.messageObservations.length>before)page.projectedRows++;}
        page.omittedRows=rows===null?null:rows.length-page.projectedRows;push('historyPages',page);continue;
      }
      const m=/^\/messages\/([^/]+)\/?$/.exec(final);
      if(m&&id(m[1])&&['PATCH','PUT','DELETE'].includes(e.method)){
        const r=record(e.body),target=id(m[1]);push('messageOperations',{...base,source:'native-message-operation-response',targetMessageId:target,operation:e.method==='DELETE'?'delete-request': 'update-request',responseRecord:r?.messageId===target?r:null,targetAssociation:r?r.messageId===target?'matched':'conflicting':'unavailable',nativeReceipt:success?'http-success':status===null?'unconfirmed':'http-failure',greetingEdit:null,alternativeSelection:null});continue;
      }
      const lb=/^\/(?:api\/)?(?:v\d+\/)?lorebooks\/([^/]+)(?:\/entries)?\/?$/.exec(final);
      if(lb&&id(lb[1])&&e.method==='GET'&&success&&Array.isArray(e.body?.entries)){
        const book=id(lb[1]),rows=e.body.entries,inv={...base,source:'native-lorebook-inventory',bookId:book,reportedTotal:count(e.body.num_entries),returnedRows:rows.length,projectedRows:0,inventoryComplete:null,truncated:e.body.entryProjectionTruncated===true||rows.length>1000};
        for(const v of rows.slice(0,1000)){const entry=id(v?.id),p=SCI_LORE.entryMetadata(v);if(!entry||p.lorebookId&&p.lorebookId!==book)continue;const before=out.lorebookEntryObservations.length;push('lorebookEntryObservations',{...location(e),source:'native-lorebook-entry-metadata',bookId:book,entryId:entry,parentAssociation:p.lorebookId===book?'matched':'unavailable',createdAt:iso(p.createdAt),updatedAt:iso(p.updatedAt),version:count(p.version),sortPriority:Number.isSafeInteger(p.sortPriority)?p.sortPriority:null,nativeInventoryStatus:p.status,activation:null});if(out.lorebookEntryObservations.length>before)inv.projectedRows++;}
        inv.omittedRows=inv.returnedRows-inv.projectedRows;push('lorebookInventories',inv);continue;
      }
      const lore=SCI_LORE.nativeLorebookWitness(e);
      if(lore){const owner=id(final.split('/')[lore.kind==='chatbot-detail'?3:2]);push('lorebookAssociationObservations',{...base,source:lore.kind==='chatbot-detail'?'character-detail':'persona-attach-response-shape',ownerId:owner,observation:lore,activation:null});continue;}
      const rb=/^\/rulebooks?(?:\/([^/]+))?(?:\/(entries|attachments|characters|publish|unpublish))?(?:\/([^/]+))?\/?$/.exec(final);
      if(rb&&(!rb[1]||id(rb[1]))&&(!rb[3]||id(rb[3]))){const b=e.body?.rulebook??e.body,target=id(rb[1]),receiptId=id(b?.id),definitionMetadata={};if(success&&receiptId&&(!target||target===receiptId)){for(const k of ['num_rules','num_meters','num_hidden_meters','num_attached_characters','num_attached_personas','version']){const n=count(b[k]);if(n!==null)definitionMetadata[k]=n;}definitionMetadata.updatedAt=ts(b.updatedAt)??iso(b.updatedAt);}
        push('rulebookOperations',{...base,source:'native-rulebook-http-response',rulebookId:target,operationTarget:rb[2]||'definition',relatedId:id(rb[3]),responseRulebookId:receiptId,identityAssociation:target&&receiptId?target===receiptId?'matched':'conflicting':'unavailable',nativeReceipt:success?'http-success':status===null?'unconfirmed':'http-failure',definitionMetadata:Object.keys(definitionMetadata).length?definitionMetadata:null,state:null});}

    }
    for(const g of groups.values()){
      const only=g.terminals.size===1?[...g.terminals.values()][0]:null,conflicting=g.terminals.size>1;if(conflicting)out.coverage.conflictingTerminalGroups++;
      const v=only?.v??null,end=v?.observedAt??null,validTime=end!==null&&end>=g.s.startedAt;
      const candidates=g.requests.filter(x=>!conflicting&&(v?validTime&&x.t<=end:true)),reqFields={};
      for(const k of ['requestedModel','conversationId','characterId','personaId','alternativeMessageId','kind'])reqFields[k]=consensus(candidates.map(x=>x.m[k]));
      const characterConflict=reqFields.characterId.state==='conflicting'||(v?.reply?.characterId&&reqFields.characterId.value&&v.reply.characterId!==reqFields.characterId.value);
      const association=conflicting?'ambiguous-terminal':reqFields.conversationId.state==='conflicting'||reqFields.characterId.state==='conflicting'?'conflicting-request':characterConflict||v?.replyIdentityState==='conflicting'?'conflicting':v?.reply&&reqFields.conversationId.value&&v.reply.conversationId?reqFields.conversationId.value===v.reply.conversationId?'matched':'conflicting':'unavailable';
      const requestModel=reqFields.requestedModel,engine=v?.observedResponseEngine??consensus([]);
      const cmp=!v&&!conflicting?'unavailable':conflicting||!validTime||association==='conflicting'||association==='conflicting-request'||requestModel.state==='conflicting'||engine.state==='conflicting'?'ambiguous':requestModel.value&&engine.value?requestModel.value===engine.value?'same-literal':'different-literal':'unavailable';
      const outcome=conflicting?'ambiguous-terminal':!v||!validTime?'unconfirmed':v.transportOutcome==='http-success'?v.reply&&association==='matched'?'http-success-message-linked':'http-success-message-unconfirmed':v.transportOutcome;
      inc(out.summary.generationOutcomes,outcome);inc(out.summary.generationKinds,reqFields.kind.value??'unknown');inc(out.summary.requestedEngineComparison,cmp);inc(out.summary.conversationAssociation,association);
      push('attempts',{identity:g.s,sourceRows:g.sourceRows,requestEvidence:reqFields,requestSources:[...new Set(candidates.map(x=>x.source))],requestEvidenceEventIds:[...new Set(candidates.map(x=>x.eventId).filter(x=>x!==null))].slice(0,128),requestEvidenceEventIdsTruncated:new Set(candidates.map(x=>x.eventId).filter(x=>x!==null)).size>128,terminalEventId:only?.eventId??null,terminal:validTime?v:null,outcome,conversationAssociation:association,requestedEngineComparison:cmp,incompleteObserved:g.incomplete,retryOrFallback:null});
    }
    const countPages=new Map();
    for(const p of out.historyPages){if(p.status<200||p.status>=300||p.nativeMessageCount===null||!p.conversationId||!p.documentId||p.observedAt===null)continue;const key=JSON.stringify([p.tabId,p.documentId,p.conversationId]);const a=countPages.get(key)||[];a.push(p);countPages.set(key,a);}
    for(const a of countPages.values())a.sort((x,y)=>x.observedAt-y.observedAt);
    function near(a,t,before){if(t===null||!a?.length)return null;let l=0,h=a.length;while(l<h){const m=(l+h)>>1;if(a[m].observedAt<t||!before&&a[m].observedAt===t)l=m+1;else h=m;}const index=before?l-1:l,p=a[index];if(!p||Math.abs(p.observedAt-t)>120000||p.observedAt===a[index-1]?.observedAt||p.observedAt===a[index+1]?.observedAt)return null;return {eventId:p.eventId,observedAt:p.observedAt,nativeMessageCount:p.nativeMessageCount};}
    for(const r of out.attempts){const c=r.requestEvidence.conversationId.value,a=c?countPages.get(JSON.stringify([r.identity.tabId,r.identity.documentId,c])):null;r.nativeCountContext={before:near(a,r.identity.startedAt,true),after:near(a,r.terminal?.observedAt??null,false),attribution:'nearby-snapshots-not-generation-delta'};}
    // Changes between comparable retained snapshots only; no disappearance implies deletion.
    const timeline=new Map();
    const parents=[...out.messageObservations,...out.messageOperations.filter(r=>r.nativeReceipt==='http-success'&&r.responseRecord).map(r=>({...r.responseRecord,observedAt:r.observedAt}))];
    for(const r of parents){if(!r.conversationId||r.observedAt===null||r.previousReferenceState==='unavailable')continue;const key=JSON.stringify([r.conversationId,r.messageId]);const m=timeline.get(key)||new Map(),v=m.get(r.observedAt)||new Set();v.add(r.previousMessageId);m.set(r.observedAt,v);timeline.set(key,m);}
    out.summary.ambiguousParentSnapshots=0;
    for(const m of timeline.values()){let prev;for(const [,v] of [...m].sort((a,b)=>a[0]-b[0])){if(v.size!==1){out.summary.ambiguousParentSnapshots++;prev=undefined;continue;}const cur=[...v][0];if(prev!==undefined&&cur!==prev)out.summary.messageParentChanges++;prev=cur;}}
    const story=new Map();for(const r of out.storySamples.slice().sort((a,b)=>(a.observedAt??0)-(b.observedAt??0))){if(!r.documentId||!r.conversationId||r.observedAt===null)continue;const k=JSON.stringify([r.tabId,r.documentId,r.conversationId]),p=story.get(k);if(p&&p.observedAt<r.observedAt){if(p.storyClock&&r.storyClock&&JSON.stringify(p.storyClock)!==JSON.stringify(r.storyClock))out.summary.storyClockChanges++;if(p.storyMoments&&!p.storyMoments.truncated&&r.storyMoments&&!r.storyMoments.truncated&&p.storyMoments.mountedEntries!==r.storyMoments.mountedEntries)out.summary.storyJournalCountChanges++;}story.set(k,r);}
    out.notes=['Private local evidence only. IDs are scoped to the source recording; share-safe aliases cannot be joined across recordings. HTTP outcomes are not proof of server execution. Literal model differences may reflect aliases, routing or association errors; no fallback inferred. Native conversation counts include regenerated/deleted messages; no missing-history inference from count differences. Mounted journal counts are not journal edits or complete history. No activation inferred from attachment or inventory. Missing evidence remains unknown.'];
    return out;
  }
  root.SCIResearchEvidence=Object.freeze({analyse});
})(globalThis);
