/* Passive native Lorebook evidence. No network, DOM, storage or prompt access.
 * The only inputs are already captured structural metadata. None of these
 * observations establishes server-side matching, precedence or activation. */
const SCI_LORE = (() => {
  'use strict';
// Narrow witness for existing native response capture. Unknown field values are never retained.
function nativeLorebookWitness(e, captureRaw=false) {
  if(e?.type!=='network'||! /^(?:xhr|fetch)-response$/.test(e.subtype||''))return null;
  const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(v)?v.toLowerCase():null;
  const ident=v=>uuid(v)||(!captureRaw&&typeof v==='string'&&/^\[(?:UUID|ID)-[1-9]\d{0,8}\]$/i.test(v)?v.toLowerCase():null);
  let u;try{u=new URL(e.finalUrl||e.responseUrl||e.requestedUrl||e.url||'');}catch(_){return null;}
  if(u.protocol!=='https:'||!/(?:^|\.)(?:nd-api\.com|spicychat\.ai)$/i.test(u.hostname))return null;
  const character=/^\/v2\/characters\/([^/]+)\/?$/.exec(u.pathname),persona=/^\/personas\/([^/]+)\/lorebook\/attach\/?$/.exec(u.pathname);
  const method=String(e.method||'').toUpperCase(),ok=Number.isInteger(e.status)&&e.status>=200&&e.status<300;
  const isChar=character&&ident(character[1])&&method==='GET',isPersona=persona&&ident(persona[1])&&method==='POST';
  if(!isChar&&!isPersona)return null;
  const obj=v=>v&&typeof v==='object'&&!Array.isArray(v);
  const own=(v,k)=>Object.prototype.hasOwnProperty.call(v,k);
  const fields=['id','lorebookId','lorebook_id','lorebook','lorebooks','personaId','persona_id','user_persona_id','attachment','data','success','status'];
  const types=['null','uuid','string','number','boolean','array','object','other'];
  function schema(v, prior=false){
    if(!obj(v)||(!prior&&(v.redacted===true||v.__truncated__===true||v._inspectorPrivacy)))return null;
    const kind=x=>x===null?'null':uuid(x)?'uuid':Array.isArray(x)?'array':obj(x)?'object':types.includes(typeof x)?typeof x:'other';
    const out={};for(const k of fields)if(own(v,k)){const t=prior?v[k]:kind(v[k]);if(types.includes(t))out[k]=t;}
    return out;
  }
  const prior=e.nativeLorebookEvidence;
  if(isPersona){
    if(prior?.kind==='persona-attach-shape')return {kind:'persona-attach-shape',request: schema(prior.request,true),response:schema(prior.response,true)};
    if(!captureRaw)return null;
    const request=e.requestCombined===true?schema(e.requestBody):null,response=schema(e.body);
    return request!==null||response!==null?{kind:'persona-attach-shape',request,response}:null;
  }
  if(!ok)return null;
  const b=e.body,source=prior?.kind==='chatbot-detail'?prior:null;
  // Require the detail record's actual identity to agree with the endpoint.
  const ownerVerified=source?source.ownerVerified===true:obj(b)&&ident(b.id)===ident(character[1]);
  const flag=(v,k)=>typeof v?.[k]==='boolean'?v[k]:null;
  const hasLorebooks=flag(source||b,source?'hasLorebooks':'has_lorebooks'),hasPrivateLorebook=flag(source||b,source?'hasPrivateLorebook':'has_private_lorebook');
  const raw=source?source.books:b?.lorebooks;
  const safeCount=v=>Number.isSafeInteger(v)&&v>=0?v:null;
  const reportedCount=source?safeCount(source.reportedCount):Array.isArray(raw)?raw.length:raw?.redacted===true?safeCount(raw.count):null;
  // The existing QoL reader verifies character.lorebooks as an array of
  // objects with IDs. Do not interpret other shapes or missing fields.
  const ids=Array.isArray(raw)&&raw.length<=16&&raw.every(x=>obj(x)&&ident(x.id))?raw.map(x=>ident(x.id)):null;
  const books=ownerVerified&&ids!==null&&new Set(ids).size===ids.length&&reportedCount===ids.length?ids.map(id=>({id})):null;
  return {kind:'chatbot-detail',ownerVerified,hasLorebooks,hasPrivateLorebook,reportedCount,books};
}

  const MAX_ROWS=1000, MAX_ENTRIES=10000, MAX_BOOKS=1000;
  const id=v=>typeof v==='string'&&/^(?:[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}|\[(?:UUID|ID)-[1-9]\d{0,8}\])$/i.test(v)?v.toLowerCase():null;
  const time=v=>typeof v==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?Z$/.test(v)&&Number.isFinite(Date.parse(v))?Date.parse(v):null;
  const epoch=v=>Number.isSafeInteger(v)&&v>0?v:null;
  const count=v=>Number.isSafeInteger(v)&&v>=0?v:null;
  const priority=v=>Number.isSafeInteger(v)?v:null;
  const status=v=>Number.isInteger(v)&&v>=0&&v<=599?v:null;
  const success=v=>v!==null&&v>=200&&v<300;
  function entryMetadata(x){return {lorebookId:id(x?.lorebookId),createdAt:time(x?.createdAt)!==null?x.createdAt:null,updatedAt:time(x?.updatedAt)!==null?x.updatedAt:null,sortPriority:priority(x?.sortPriority),version:count(x?.version),status:x?.status==='active'?'active':null};}
  function path(e){
    if(e?.type!=='network'||! /^(?:xhr|fetch)-response$/.test(e.subtype||''))return null;
    try{const u=new URL(e.finalUrl||e.responseUrl||e.requestedUrl||e.url||'');if(u.protocol!=='https:'||!/(?:^|\.)(?:nd-api\.com|spicychat\.ai)$/i.test(u.hostname))return null;return decodeURIComponent(u.pathname);}catch(_){return null;}
  }
  function observation(e, includeRows=true){
    const p=path(e);if(!p)return null;
    const ts=epoch(e.ts), start=epoch(e.requestStartedAt), s=status(e.status), method=String(e.method||'').toUpperCase();if(ts===null)return null;
    const base={ts,start,status:s};
    const attach=/^\/personas\/([^/]+)\/lorebook\/attach\/?$/.exec(p);
    // This exact native endpoint is observed. Other endpoint shapes are not guessed.
    if(attach&&id(attach[1])&&method==='POST')return {...base,kind:'attachment-operation',source:'persona',owner:id(attach[1]),operation:'attach',book:null,shape:nativeLorebookWitness(e)};
    const witness=nativeLorebookWitness(e);
    const character=/^\/v2\/characters\/([^/]+)\/?$/.exec(p);
    if(witness?.kind==='chatbot-detail'&&character&&id(character[1]))return {...base,kind:'chatbot-attachment-observation',owner:id(character[1]),witness};
    const book=/^\/(?:api\/)?(?:v\d+\/)?lorebooks\/([^/]+)(?:\/entries)?\/?$/.exec(p);
    if(book&&id(book[1])&&method==='GET'&&success(s)&&Array.isArray(e.body?.entries)){
      const b=id(book[1]);return {...base,kind:'inventory',book:b,total:count(e.body.num_entries),truncated:e.body.entryProjectionTruncated===true||e.body.entries.length>MAX_ROWS,rows:includeRows?Array.from(e.body.entries.slice(0,MAX_ROWS),x=>{const m=entryMetadata(x);return {entry:id(x?.id),parent:m.lorebookId,created:time(m.createdAt),updated:time(m.updatedAt),priority:m.sortPriority,version:m.version,status:m.status};}):null};
    }
    if(/^\/chat\/?$/.test(p)&&method==='POST'){
      const req=e.requestCombined===true?e.requestBody:null;
      return {...base,kind:'generation',persona:id(req?.user_persona_id),bot:id(req?.character_id),conversation:id(req?.conversation_id)};
    }
    return null;
  }
  function upperBound(rows,t){let a=0,b=rows.length;while(a<b){const m=(a+b)>>1;if(rows[m].ts<t)a=m+1;else b=m;}return a;}
  function report(events){
    const observations=[],exact=new Map(),conflicts=new Set();let duplicateResponses=0,unscopedResponses=0;
    const readiness={observations:0,settledAttached:0,settledNone:0,unresolved:0};
    for(const e of events){
      if(e?.type==='qol'&&e.feature==='persona-backup'){
        const f=e.payload||{};if((e.subtype==='attachment-readiness'||(['feature-event','persona-backup'].includes(e.subtype)&&[f.event,f.diagnosticEvent,f.action].includes('attachment-readiness')))&&f.attachmentKind==='lorebook'){
          readiness.observations++;if(f.readiness==='settled-observation'&&f.attachmentStatus==='attached')readiness.settledAttached++;else if(f.readiness==='settled-observation'&&f.attachmentStatus==='none')readiness.settledNone++;else readiness.unresolved++;
        }
      }
      const r=observation(e,false);if(!r)continue;
      // Never merge distinct documents or guess identity from timing.
      const k=typeof e.pageId==='string'&&e.pageId&&typeof e.requestId==='string'&&e.requestId?JSON.stringify([e.tabId??null,e.pageId,e.requestId]):null;
      if(!k){unscopedResponses++;observations.push({r,e});continue;}
      if(conflicts.has(k))continue;
      const prev=exact.get(k);if(prev){if(JSON.stringify(observation(prev.e))===JSON.stringify(observation(e)))duplicateResponses++;else{conflicts.add(k);exact.delete(k);}continue;}
      exact.set(k,{r,e});
    }
    observations.push(...exact.values());observations.sort((a,b)=>a.r.ts-b.r.ts);
    const books=new Map(), entries=new Map(), owners=new Map();let inventories=0,rowOccurrences=0,missingEntryIds=0,parentMismatchRows=0,withinInventoryDuplicateRows=0,truncatedInventories=0,omittedNewBooks=0,omittedNewEntries=0,editedTimestampEntries=0,creationConflictEntries=0;
    const order={ascending:0,descending:0,mixed:0,tied:0,unknown:0};
    const attachments={observedResponses:0,successfulResponses:0,unsuccessfulOrUnknownResponses:0,bookIdentityKnownResponses:0,source:'persona',readiness,shapeWitnesses:0,requestFieldTypes:{},responseFieldTypes:{}};
    const chatbot={observedResponses:0,ownerVerifiedResponses:0,explicitBookLists:0,nonemptyBookLists:0,emptyBookLists:0,unknownBookLists:0,reportedHasLorebooks:0,reportedHasPrivateLorebook:0,distinctObservedBookIds:0};
    const chatbotOwners=new Map(),bookReferences=new Map(),chatbotBookIds=new Set();
    const tallySchema=(target,shape)=>{for(const [k,v] of Object.entries(shape||{})){const key=k+':'+v;target[key]=(target[key]||0)+1;}};
    for(const {r,e} of observations){
      if(r.kind==='attachment-operation'){
        attachments.observedResponses++;if(r.shape){attachments.shapeWitnesses++;tallySchema(attachments.requestFieldTypes,r.shape.request);tallySchema(attachments.responseFieldTypes,r.shape.response);}if(success(r.status)){attachments.successfulResponses++;const list=owners.get(r.owner)||[];list.push(r);owners.set(r.owner,list);}else attachments.unsuccessfulOrUnknownResponses++;continue;
      }
      if(r.kind==='chatbot-attachment-observation'){
        const w=r.witness;chatbot.observedResponses++;if(w.ownerVerified)chatbot.ownerVerifiedResponses++;
        if(w.hasLorebooks===true)chatbot.reportedHasLorebooks++;
        if(w.hasPrivateLorebook===true)chatbot.reportedHasPrivateLorebook++;
        if(w.books===null)chatbot.unknownBookLists++;else{chatbot.explicitBookLists++;if(w.books.length)chatbot.nonemptyBookLists++;else chatbot.emptyBookLists++;for(const x of w.books)chatbotBookIds.add(x.id);}
        const list=chatbotOwners.get(r.owner)||[];list.push(r);chatbotOwners.set(r.owner,list);continue;
      }
      if(r.kind!=='inventory')continue;
      inventories++;if(r.truncated)truncatedInventories++;let book=books.get(r.book);
      if(!book){if(books.size>=MAX_BOOKS){omittedNewBooks++;continue;}book={ref:books.size+1,entries:new Set(),observations:0,reportedTotal:null,lastObservedAt:null};books.set(r.book,book);}
      book.observations++;book.reportedTotal=r.total;book.lastObservedAt=r.ts;
      const seen=new Set(),created=[];let orderKnown=!r.truncated;
      for(const row of observation(e).rows){
        rowOccurrences++;
        if(!row.entry){missingEntryIds++;orderKnown=false;continue;}
        if(row.parent&&row.parent!==r.book){parentMismatchRows++;orderKnown=false;continue;}
        if(seen.has(row.entry)){withinInventoryDuplicateRows++;orderKnown=false;continue;}seen.add(row.entry);
        if(row.created===null)orderKnown=false;else created.push(row.created);
        const key=JSON.stringify([r.book,row.entry]);let item=entries.get(key);
        if(!item){if(entries.size>=MAX_ENTRIES){omittedNewEntries++;continue;}item={entryRef:entries.size+1,bookRef:book.ref,created:row.created,updated:row.updated,sortPriority:row.priority,version:row.version,nativeStatus:row.status,observations:0,creationConflict:false,editTimestampObserved:false,latestObservationAt:r.ts};entries.set(key,item);book.entries.add(key);}
        if(row.created!==null){if(item.created!==null&&item.created!==row.created)item.creationConflict=true;else if(item.created===null)item.created=row.created;}
        if(row.created!==null&&row.updated!==null&&row.updated>row.created)item.editTimestampObserved=true;
        item.updated=row.updated;item.sortPriority=row.priority;item.version=row.version;item.nativeStatus=row.status;item.observations++;item.latestObservationAt=r.ts;
      }
      if(!orderKnown||created.length<2)order.unknown++;else{const asc=created.every((v,i)=>i===0||v>=created[i-1]),desc=created.every((v,i)=>i===0||v<=created[i-1]);order[asc&&desc?'tied':asc?'ascending':desc?'descending':'mixed']++;}
    }
    const chronology=[...entries.values()].sort((a,b)=>(a.creationConflict?Infinity:a.created??Infinity)-(b.creationConflict?Infinity:b.created??Infinity)||a.entryRef-b.entryRef);
    for(const r of chronology){if(r.editTimestampObserved)editedTimestampEntries++;if(r.creationConflict)creationConflictEntries++;}
    // Global chronology is only across observed entries; equal timestamps tie.
    let lastCreated=null,rank=0,knownCreated=0;
    for(const r of chronology){if(r.created===null||r.creationConflict){r.observedCreationRank=null;continue;}knownCreated++;if(r.created!==lastCreated){rank=knownCreated;lastCreated=r.created;}r.observedCreationRank=rank;}
    // One report-local reference namespace, matching inventory references where observed.
    for(const [key,value] of books)bookReferences.set(key,value.ref);
    for(const key of chatbotBookIds)if(!bookReferences.has(key)&&bookReferences.size<MAX_BOOKS)bookReferences.set(key,bookReferences.size+1);
    chatbot.distinctObservedBookIds=chatbotBookIds.size;
    const generation={priorChatbotDetailObservation:0,priorChatbotBookListObserved:0,observedChatbotBookListChanges:0,observedResponses:0,successfulResponses:0,selectedPersonaKnown:0,selectedChatbotKnown:0,priorPersonaAttachResponse:0,intervalsWithPersonaAttachResponse:0,attachmentChangesBetweenGenerations:null,selectedPersonaChanges:0,unscopedGenerationStarts:0,recent:[]};
    const previous=new Map();
    for(const {r} of observations){if(r.kind!=='generation')continue;
      generation.observedResponses++;if(success(r.status))generation.successfulResponses++;
      if(r.persona)generation.selectedPersonaKnown++;if(r.bot)generation.selectedChatbotKnown++;
      const start=r.start!==null&&r.start<=r.ts?r.start:null;if(start===null)generation.unscopedGenerationStarts++;
      const list=owners.get(r.persona)||[];const i=start===null?0:upperBound(list,start);const prior=i?list[i-1]:null;
      if(prior)generation.priorPersonaAttachResponse++;
      const botList=chatbotOwners.get(r.bot)||[];const bi=start===null?0:upperBound(botList,start);const botPrior=bi?botList[bi-1]:null;
      // Equal-time/overlapping observations are ambiguous; never pick an arbitrary state.
      const botWitness=botPrior&&!(bi>1&&botList[bi-2].ts===botPrior.ts)?botPrior.witness:null;
      if(botPrior)generation.priorChatbotDetailObservation++;
      if(botWitness?.books!==null&&botWitness?.books!==undefined)generation.priorChatbotBookListObserved++;
      const botRefs=botWitness?.books?.map(x=>bookReferences.get(x.id)??null)??null;
      const scope=r.conversation&&r.bot?JSON.stringify([r.conversation,r.bot]):null;
      const prev=scope?previous.get(scope):null;
      // Strict interval, same selected identity and conversation. This is a
      // confirmed operation between observations, not proof of effective state.
      const ordered=prev&&start!==null&&prev.ts<start;
      const personaChanged=ordered&&prev.persona&&r.persona?prev.persona!==r.persona:null;
      if(personaChanged===true)generation.selectedPersonaChanges++;
      const intervening=ordered&&r.persona&&prev.persona===r.persona?i-upperBound(list,prev.ts+1):null;
      if(intervening!==null&&intervening>0)generation.intervalsWithPersonaAttachResponse++;
      const priorBookKeys=prev?.observedBotBookKeys??null,keys=botWitness?.books?.map(x=>x.id).sort()??null;
      const observedBookListChanged=ordered&&priorBookKeys!==null&&keys!==null?JSON.stringify(keys)!==JSON.stringify(priorBookKeys):null;
      if(observedBookListChanged===true)generation.observedChatbotBookListChanges++;
      if(scope)previous.set(scope,{...r,observedBotBookKeys:keys});
      generation.recent.push({ts:r.ts,requestStartedAt:start,status:r.status,selectedPersonaObserved:!!r.persona,selectedChatbotObserved:!!r.bot,selectedPersonaChanged:personaChanged,priorPersonaAttachResponseAt:prior?.ts??null,priorChatbotDetailObservedAt:botPrior?.ts??null,observedChatbotBookRefs:botRefs,observedChatbotHasLorebooks:botWitness?.hasLorebooks??null,observedChatbotHasPrivateLorebook:botWitness?.hasPrivateLorebook??null,observedChatbotBookListChanged:observedBookListChanged,interveningPersonaAttachResponses:intervening,personaAttachmentStatus:null,chatbotAttachmentStatus:null,personaBookRef:null,chatbotBookRef:null,sameAttachedBook:null,matchingEntries:null,activatedEntries:null,activationOrder:null,excludedEntries:null,deduplicatedEntries:null,lorebookTokenBudget:null,lorebookTokensUsed:null});if(generation.recent.length>50)generation.recent.shift();
    }
    const recentBooks=[...books.values()].sort((a,b)=>b.lastObservedAt-a.lastObservedAt||a.ref-b.ref).slice(0,24).map(b=>({bookRef:b.ref,inventoryObservations:b.observations,reportedTotalAtLastObservation:b.reportedTotal,lastObservedAt:b.lastObservedAt,distinctObservedEntries:b.entries.size,entriesOmittedFromDetail:Math.max(0,b.entries.size-50),entries:chronology.filter(r=>r.bookRef===b.ref).slice(0,50).map(r=>({...r,createdAt:r.creationConflict?null:r.created,updatedAt:r.updated,created:undefined,updated:undefined}))}));
    return {schemaVersion:2,observed:observations.length>0||readiness.observations>0,duplicateResponses,conflictingRequestIdentities:conflicts.size,unscopedResponses,inventory:{observations:inventories,books:books.size,distinctObservedEntries:entries.size,rowOccurrences,missingEntryIds,parentMismatchRows,withinInventoryDuplicateRows,truncatedInventories,omittedNewBooks,omittedNewEntries,editedTimestampEntries,creationConflictEntries,entriesWithReportedVersion:chronology.filter(r=>r.version!==null).length,entriesWithReportedActiveStatus:chronology.filter(r=>r.nativeStatus==='active').length,entriesWithUsableCreationTime:knownCreated,apiArrayOrder:order,booksOmittedFromDetail:Math.max(0,books.size-recentBooks.length),recentBooks},attachments,chatbot,generation,availability:{personaAttachmentIdentity:null,chatbotAttachmentIdentity:null,nativeKeywordMatching:null,nativeActivatedEntries:null,activationPrecedence:null,activationInsertionOrder:null,contextExclusion:null,nativeDeduplication:null,lorebookTokenAllocation:null,finalModelPrompt:null},note:'Observed native inventory, Persona attach request shapes and Chatbot detail snapshots. Attachment schema fields are type-only candidate evidence, not a confirmed contract. Chatbot book lists are last observed metadata, not effective generation attachments. Book and entry references are report-local; chronology is relative to retained observations, not activation priority. A successful attachment request is not proof of attachment state at generation time. QoL readiness observations are unscoped to identities. Native entry status active is inventory status, not evidence of activation during a generation. A later update timestamp is not proof of an authored-content edit. Missing values remain unknown; no inference from generated text or local keyword matching.'};
  }
  return {identity:id,entryMetadata,report,nativeLorebookWitness};
})();
