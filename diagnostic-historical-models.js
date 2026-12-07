// Historical model witness v1. Shared verbatim by the bridge, background
// privacy projection and report. Never infer values from current settings.
const SCIHistoricalModels = (() => {
  const MAX_ROWS=200, MAX_TEXT=4000000;
  const uuid=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
  const pseudo=/^\[(?:UUID|ID)-[1-9]\d{0,8}\]$/i;
  const obj=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
  const own=(v,k)=>Object.prototype.hasOwnProperty.call(v,k);
  const identity=(v,allowPseudo=false)=>typeof v==='string'&&(uuid.test(v)||allowPseudo&&pseudo.test(v))?v.toLowerCase():null;
  const modelFields='model model_id modelId engine engine_id engineId provider generation_engine generationEngine inference_engine inferenceEngine response_engine responseEngine inference_model inferenceModel requested_model requestedModel actual_model actualModel resolved_model resolvedModel effective_model effectiveModel historical_model_hint historicalModelHint'.split(' ');
  const identifierFields='generation_id generationId request_id requestId inference_id inferenceId response_id responseId'.split(' ');
  const containers='metadata generation_metadata generationMetadata inference_settings inferenceSettings generation model_metadata modelMetadata generation_info generationInfo response_metadata responseMetadata inference model_info modelInfo'.split(' ');
  const fields=[...modelFields,...identifierFields,...containers];
  const permitted=new Set([...fields,...containers.flatMap(c=>[...modelFields,...identifierFields].map(k=>c+'.'+k))]);
  const states=new Set(['null','string','withheld','redacted','uuid','number','boolean','array','object','other','unavailable']);
  const timeValue=v=>Number.isSafeInteger(v)&&v>=946684800000&&v<=4102444800000?v:null;
  const roles=new Set(['bot','assistant','user','system','unknown']);
  // Only conservative recognizable model-family slugs and provider names.
  // Other strings remain presence/type evidence, never arbitrary text or IDs.
  function modelValue(v){
    if(typeof v!=='string'||v.length>120||! /^[A-Za-z0-9][A-Za-z0-9._-]*(?:\/[A-Za-z0-9][A-Za-z0-9._-]*)?$/.test(v)||uuid.test(v)||/sct_install_|(?:^|[-_])(?:token|secret|credential|password|apikey|api_key|bearer)(?:[-_]|$)|[A-Fa-f0-9]{24,}|[A-Za-z0-9]{40,}/i.test(v))return null;
    const parts=v.split('/'),slug=parts[parts.length-1];
    if(/^(?:NextDayAI\/MN-12B-Lyra-Spiced-v1_fp8|stheno-8b|zeta-26b)$/i.test(v))return v;
    if(!/^(?:default|auto|openai|anthropic|google|meta|moonshotai|nextdayai|deepseek|mistral|qwen|llama|kimi|gpt|claude|gemini|g4|g3|g2|grok|mixtral|nous|hermes|mythomax|euryale|midnight|rose|sophia|magnum|command|dolphin|wizard|neversleep|spicychat|cohere|yi|phi|gemma|nemotron|qwq)(?:$|[-_.\d]|plus|turbo|max)/i.test(slug))return null;
    if(parts.length===2&&!/^(?:openai|anthropic|google|meta-llama|meta|moonshotai|nextdayai|deepseek-ai|deepseek|mistralai|qwen|alibaba|nousresearch|neversleep|nvidia|cohereforai|sao10k|gryphe|huggingfaceh4|microsoft|x-ai|spicychat|anthracite-org)$/i.test(parts[0]))return null;
    return v;
  }
  function endpoint(e,allowPseudo=false){
    if(e?.type!=='network'||! /^(fetch|xhr)-response$/.test(e.subtype||''))return null;
    const read=v=>{try{const u=new URL(v);return u.origin==='https://prod.nd-api.com'&&!u.username&&!u.password?u.pathname.replace(/\/$/,''):null;}catch(_){return null;}};
    const path=read(e.finalUrl),requested=read(e.requestedUrl);
    if(!path||!requested||path!==requested)return null;
    const method=String(e.method||'').toUpperCase();
    if(path==='/chat'&&method==='POST')return 'generation';
    const m=/^\/characters\/([^/]+)\/messages(?:\/([^/]+))?$/.exec(path);
    return method==='GET'&&m&&identity(m[1],allowPseudo)&&(!m[2]||identity(m[2],allowPseudo))?'history':null;
  }
  function field(v,k){
    if(v===null)return ['null'];
    if(typeof v==='string'){
      if(/^\[(?:REDACTED[^\]]*|MAX_DEPTH|TRUNCATED|CIRCULAR)\]$/i.test(v))return [v==='[MAX_DEPTH]'||v==='[TRUNCATED]'||v==='[CIRCULAR]'?'unavailable':'redacted'];
      if(uuid.test(v))return ['uuid'];
      const safe=modelFields.includes(k)?modelValue(v):null;
      return safe?['string',safe]:['withheld'];
    }
    if(Array.isArray(v))return ['array'];
    if(obj(v)&&(v.redacted===true||v._inspectorPrivacy?.redacted===true))return ['redacted'];
    if(obj(v)&&(v.__truncated__===true||v.__duplicate_body__===true))return ['unavailable'];
    return [obj(v)?'object':typeof v==='number'?'number':typeof v==='boolean'?'boolean':'other'];
  }
  function inspect(v){
    const out={};if(!obj(v))return out;
    for(const k of fields)if(own(v,k))out[k]=field(v[k],k);
    for(const c of containers)if(own(v,c)&&out[c]?.[0]==='object')for(const k of [...modelFields,...identifierFields])if(own(v[c],k))out[c+'.'+k]=field(v[c][k],k);
    return out;
  }
  function capture(e,value,tooLarge=false){
    const kind=endpoint(e);if(!kind)return null;
    const result={schemaVersion:1,source:'bridge-pre-projection',kind,availability:'body-unavailable',returnedRows:null,truncated:false,rows:[],envelope:{}};
    if(!Number.isInteger(e.status)||e.status<200||e.status>=300){result.availability='non-success';return result;}
    if(tooLarge){result.availability='size-limit';result.truncated=true;return result;}
    if(value===undefined||value===null)return result;
    if(obj(value)&& (value._inspectorPrivacy?.redacted===true||value.__truncated__===true||value.__duplicate_body__===true||value.redacted===true)){result.availability='already-filtered';return result;}
    const rows=kind==='generation'?(obj(value)&&obj(value.message)?[value.message]:null):Array.isArray(value)?value:obj(value)&&Array.isArray(value.messages)?value.messages:null;
    if(!rows){result.availability='unsupported-envelope';return result;}
    result.availability='inspected';result.returnedRows=rows.length;result.truncated=rows.length>MAX_ROWS;
    result.envelope=inspect(value);
    for(const v of rows.slice(0,MAX_ROWS)){
      if(!obj(v)||v.__truncated__===true||v._inspectorPrivacy?.redacted===true||v.redacted===true){result.rows.push([null,'unknown',null,null,null]);continue;}
      result.rows.push([identity(v.id),roles.has(v.role)?v.role:'unknown',inspect(v),timeValue(v.createdAt),typeof v.is_alternative==='boolean'?v.is_alternative:null]);
    }
    return result;
  }
  function cleanFields(v){
    if(!obj(v))return null;
    const out={};
    for(const k of permitted){if(!own(v,k))continue;const f=v[k];if(!Array.isArray(f)||!states.has(f[0]))return null;
      if(f[0]==='string'){
        if(f.length!==2||!modelFields.includes(k.split('.').pop())||modelValue(f[1])!==f[1])return null;
        out[k]=['string',f[1]];
      }else{if(f.length!==1)return null;out[k]=[f[0]];}
    }
    // An unrecognized path cannot be silently interpreted as missing evidence.
    if(Object.keys(v).length!==Object.keys(out).length)return null;
    return out;
  }
  function project(e,allowPseudo=false){
    const v=e?.historicalModelEvidence,kind=endpoint(e,allowPseudo);
    if(!kind||!obj(v)||v.schemaVersion!==1||v.source!=='bridge-pre-projection'||v.kind!==kind||!['inspected','body-unavailable','non-success','size-limit','already-filtered','unsupported-envelope'].includes(v.availability)||typeof v.truncated!=='boolean'||!Array.isArray(v.rows)||v.rows.length>MAX_ROWS)return null;
    const success=Number.isInteger(e.status)&&e.status>=200&&e.status<300;
    if(success===(v.availability==='non-success'))return null;
    if(v.availability==='inspected'){
      if(!Number.isSafeInteger(v.returnedRows)||v.returnedRows<0||v.returnedRows>1000000||v.rows.length!==Math.min(v.returnedRows,MAX_ROWS)||v.truncated!==(v.returnedRows>MAX_ROWS)||kind==='generation'&&v.returnedRows!==1)return null;
    }else if(v.returnedRows!==null||v.rows.length!==0||v.truncated!==(v.availability==='size-limit'))return null;
    const envelope=cleanFields(v.envelope);if(!envelope||v.availability!=='inspected'&&Object.keys(envelope).length)return null;
    const rows=[];
    for(const r of v.rows){
      if(!Array.isArray(r)||r.length!==5||(r[4]!==null&&typeof r[4]!=='boolean')||r[3]!==null&&timeValue(r[3])===null||!roles.has(r[1])||r[0]!==null&&!identity(r[0],allowPseudo))return null;
      const f=r[2]===null?null:cleanFields(r[2]);if(r[2]!==null&&!f||f===null&&(r[0]!==null||r[1]!=='unknown'||r[3]!==null||r[4]!==null))return null;
      rows.push([identity(r[0],allowPseudo),r[1],f,r[3],r[4]]);
    }
    return {schemaVersion:1,source:v.source,kind,availability:v.availability,returnedRows:v.returnedRows,truncated:v.truncated,rows,envelope};
  }
  function attach(e,value,tooLarge=false){try{const w=capture(e,value,tooLarge);if(w)e.historicalModelEvidence=w;}catch(_){/* Research never affects native delivery. */}}
  return {capture,project,attach,endpoint,identity,modelValue,MAX_TEXT,modelFields,identifierFields,containers};
})();

// Retained generation ground truth: positive evidence only, never derive absence from old redacted bodies.
const SCIHistoricalReport = (()=>{
  const H=SCIHistoricalModels;
  const validTs=v=>Number.isSafeInteger(v)&&v>=946684800000&&v<=4102444800000?v:null;
  const asEngine=v=>H.modelValue(v);
  // Local report correlation: exact source document, transport, request ID and explicit start.
  // A late terminal observation may lack its request body. Retain only fixed request metadata,
  // never copy a whole earlier request or modify the underlying network observation.
  const routeChat=v=>{try{const u=new URL(v);return u.origin==='https://prod.nd-api.com'&&!u.username&&!u.password&&u.pathname==='/chat';}catch(_){return false;}};
  function requestKey(e){
    const t=/^(fetch|xhr)-(request|response|error|incomplete)$/.exec(e?.subtype||'');
    if(e?.type!=='network'||!t||e.method!=='POST'||!routeChat(e.requestedUrl||e.url)||!Number.isSafeInteger(e.tabId)||typeof e.pageId!=='string'||!e.pageId||typeof e.requestId!=='string'||!e.requestId||e.pageId.length>256||e.requestId.length>256||/REDACTED|MAX_DEPTH|CIRCULAR/i.test(e.pageId+' '+e.requestId))return null;
    if(t[2]==='response'&&!routeChat(e.finalUrl))return null;
    const start=validTs(e.requestStartedAt)??(t[2]==='request'||t[2]==='incomplete'&&e.requestCombined===true?validTs(e.ts):null);
    return start===null?null:JSON.stringify([e.tabId,e.pageId,t[1],e.requestId,start]);
  }
  function requestMetadata(e){
    const b=e.requestCombined===true?e.requestBody:/-request$/.test(e.subtype||'')?e.body:null;
    if(!b||typeof b!=='object'||Array.isArray(b))return null;
    const model=asEngine(b.inference_model),kind=b.continue_chat===true?'continuation':typeof b.alt_message_id==='string'&&H.identity(b.alt_message_id,true)?'regeneration-candidate':b.continue_chat===false&&b.alt_message_id===null?'normal-candidate':null;
    return model!==null||kind!==null?{model,kind}:null;
  }
  function requestEvidence(events){
    const groups=new Map();
    for(const e of events){const key=requestKey(e);if(!key)continue;let g=groups.get(key);if(!g){g={starts:[],terminals:[]};groups.set(key,g);}
      if(/-(?:response|error)$/.test(e.subtype)){g.terminals.push(e);continue;}
      const m=requestMetadata(e);if(m){const at=/-incomplete$/.test(e.subtype)?validTs(e.incompleteObservedAt):validTs(e.ts);g.starts.push({m,at,incomplete:/-incomplete$/.test(e.subtype)});}
    }
    return e=>{
      const direct=requestMetadata(e),key=requestKey(e),g=key?groups.get(key):null;
      if(!g)return {model:direct?.model??null,kind:direct?.kind??null,source:direct?'direct':'unavailable'};
      if(g.terminals.length!==1||g.terminals[0]!==e)return {model:null,kind:null,source:'ambiguous'};
      const end=validTs(e.responseReceivedAt??e.terminalObservedAt??e.ts),start=validTs(e.requestStartedAt);
      if(end===null||start===null||end<start)return {model:direct?.model??null,kind:direct?.kind??null,source:direct?'direct':'unavailable'};
      const candidates=g.starts.filter(x=>x.at!==null&&x.at>=start&&x.at<=end);
      // Conflicts are not resolved by whichever observation was last in the export.
      const models=new Set([direct?.model,...candidates.map(x=>x.m.model)].filter(x=>x!==null&&x!==undefined));
      const kinds=new Set([direct?.kind,...candidates.map(x=>x.m.kind)].filter(x=>x!==null&&x!==undefined));
      if(models.size>1||kinds.size>1)return {model:null,kind:null,source:'conflicting'};
      const model=[...models][0]??null,kind=[...kinds][0]??null;
      const recovered=(model!==null&&direct?.model!==model)||(kind!==null&&direct?.kind!==kind);
      return {model,kind,source:recovered?(candidates.some(x=>x.incomplete)?'matched-incomplete':'matched-start'):direct?'direct':'unavailable'};
    };
  }
  function ground(e){
    if(H.endpoint(e,true)!=='generation'||!Number.isInteger(e.status)||e.status<200||e.status>=300)return null;
    const w=H.project(e,true), b=e.body;
    let id=null,engines=[],createdAt=null,bodyEngines=[],withheldWitness=false;
    if(w?.availability==='inspected'){
      const row=w.rows[0]; id=row?.[0];createdAt=row?.[3]??null;
      if(row?.[1]!=='bot'&&row?.[1]!=='assistant')return null;
      for(const v of [w.envelope.engine,row?.[2]?.engine]){if(v?.[0]==='string')engines.push(v[1]);else if(v?.[0]==='withheld')withheldWitness=true;}
    }
    if(b&&typeof b==='object'&&!Array.isArray(b)&&b.message&&['bot','assistant'].includes(b.message.role)){
      const bid=H.identity(b.message.id,true);if(id&&bid&&id!==bid)return null;
      id=id||bid;createdAt=createdAt??validTs(b.message.createdAt);
      for(const x of [b.engine,b.message.engine]){const v=asEngine(x);if(v){engines.push(v);bodyEngines.push(v);}}
    }
    if(!id)return null;
    const requested=e.requestCombined===true?asEngine(e.requestBody?.inference_model):null;
    return {id,engines:[...new Set(engines)],createdAt,requested,recoveredWithheld:withheldWitness&&bodyEngines.length>0};
  }
  function compactGround(e){
    if(H.endpoint(e,true)!=='generation'||!Number.isInteger(e.status)||e.status<200||e.status>=300)return null;
    const b=e.body,m=b?.message,id=H.identity(m?.id,true);if(!id||!['bot','assistant'].includes(m.role))return null;
    const out={message:{id,role:m.role,createdAt:validTs(m.createdAt)}};
    const engine=asEngine(b.engine),inner=asEngine(m.engine);if(engine)out.engine=engine;if(inner)out.message.engine=inner;
    return out;
  }
  const source=e=>['spicychat-native','qol','other-extension','unknown-mixed'].includes(e.attribution?.source)?e.attribution.source:'unattributed';
  const keys=H.modelFields;const containers=H.containers;
  function report(events){
    const summary={historyResponses:0,historyResponsesWithWitness:0,pairedHistoryResponses:0,historyCandidateValueRows:0,historyCandidateFieldsPresentRows:0,alternativeBotRows:0,alternativeFlagUnknownRows:0,alternativeCandidateValueRows:0,legacyHistoryResponses:0,invalidWitnesses:0,byAvailability:{},byInitiator:{},truncatedPages:0,returnedRows:0,inspectedRows:0,unavailableRows:0,botRows:0,identifiedBotRows:0,uniqueBotMessages:0,ageUnknownRows:0,ageBuckets:{under7Days:0,days7To29:0,days30To89:0,days90To364:0,days365Plus:0},oldestObservedCreatedAt:null,fields:{},envelopeFields:{},generationMessagesWithEngine:0,generationMessagesRecoveredFromWithheldWitness:0,matchedLaterHistoryMessages:0,matchedDifferentDocumentMessages:0,matchedEngineAgreement:0,matchedEngineConflict:0,matchedNoRecognizedHistoricalEngine:0,matchedEngineUnknownOrWithheld:0,conflictingGenerationEngineMessages:0,correlationCapped:false};
    const generation=new Map(),unique=new Set(),matches=new Map(); const LIMIT=200000;
    const requestFor=requestEvidence(events);summary.requestedModelEvidence={successfulResponseObservations:0,bySource:{},knownRequestedModelObservations:0,requestedModels:{}};
    const count=(o,k,n=1)=>{o[k]=(o[k]||0)+n;};
    const fieldCounts=(out,fields)=>{for(const [k,v] of Object.entries(fields||{})){const c=out[k]??(out[k]={});count(c,v[0]);}};
    // Two passes permit arbitrary event ordering and duplicate observations.
    for(const e of events){
      if(H.endpoint(e,true)==='generation'&&Number.isInteger(e.status)&&e.status>=200&&e.status<300){const r=requestFor(e),q=summary.requestedModelEvidence;q.successfulResponseObservations++;count(q.bySource,r.source);if(r.model){q.knownRequestedModelObservations++;count(q.requestedModels,r.model);}}
      const g=ground(e),at=validTs(e.responseReceivedAt??e.ts);if(!g||!g.engines.length||at===null)continue;
      let x=generation.get(g.id);if(!x){if(generation.size>=LIMIT){summary.correlationCapped=true;continue;}x={at,doc:e.pageId??null,engines:new Set(),recoveredWithheld:false};generation.set(g.id,x);}if(at<x.at){x.at=at;x.doc=e.pageId??null;}for(const v of g.engines)x.engines.add(v);x.recoveredWithheld||=g.recoveredWithheld;
    }
    summary.generationMessagesWithEngine=generation.size;summary.generationMessagesRecoveredFromWithheldWitness=[...generation.values()].filter(g=>g.recoveredWithheld).length;summary.conflictingGenerationEngineMessages=[...generation.values()].filter(g=>g.engines.size>1).length;
    for(const e of events){
      if(H.endpoint(e,true)!=='history')continue;
      summary.historyResponses++;if(e.requestCombined===true)summary.pairedHistoryResponses++;count(summary.byInitiator,source(e));
      const w=H.project(e,true);
      if(!w){if(e.historicalModelEvidence!==undefined)summary.invalidWitnesses++;else summary.legacyHistoryResponses++;continue;}
      summary.historyResponsesWithWitness++;count(summary.byAvailability,w.availability);
      if(w.truncated)summary.truncatedPages++;
      if(w.availability!=='inspected')continue;
      summary.returnedRows+=w.returnedRows;fieldCounts(summary.envelopeFields,w.envelope);
      const at=validTs(e.responseReceivedAt??e.ts);
      for(const [id,role,f,createdAt,alternative] of w.rows){if(!f){summary.unavailableRows++;continue;}summary.inspectedRows++;if(!['bot','assistant'].includes(role))continue;
        summary.botRows++;if(alternative===true)summary.alternativeBotRows++;else if(alternative===null)summary.alternativeFlagUnknownRows++;const modelEntries=Object.entries(f).filter(([k])=>keys.includes(k.split('.').pop()));if(modelEntries.length)summary.historyCandidateFieldsPresentRows++;if(modelEntries.some(([,v])=>v[0]==='string')){summary.historyCandidateValueRows++;if(alternative===true)summary.alternativeCandidateValueRows++;}if(id){summary.identifiedBotRows++;if(unique.size<LIMIT)unique.add(id);else if(!unique.has(id))summary.correlationCapped=true;}
        if(at!==null&&createdAt!==null&&createdAt<=at){const days=(at-createdAt)/86400000;const bucket=days<7?'under7Days':days<30?'days7To29':days<90?'days30To89':days<365?'days90To364':'days365Plus';count(summary.ageBuckets,bucket);summary.oldestObservedCreatedAt=summary.oldestObservedCreatedAt===null?createdAt:Math.min(summary.oldestObservedCreatedAt,createdAt);}else summary.ageUnknownRows++;
        fieldCounts(summary.fields,f);
        // Count absence for the fixed top-level candidates only; nested opaque containers are not proof of absence.
        for(const k of [...keys,...H.identifierFields,...containers])if(!Object.prototype.hasOwnProperty.call(f,k)){const c=summary.fields[k]??(summary.fields[k]={});count(c,'missing');}
        const g=id?generation.get(id):null;if(!g||at===null||at<=g.at)continue;
        const m=matches.get(id)||{differentDoc:false,engines:new Set(),unknown:false,absent:false};
        if(e.pageId&&g.doc&&e.pageId!==g.doc)m.differentDoc=true;
        const candidate=['engine','response_engine','responseEngine','generation_engine','generationEngine','inference_engine','inferenceEngine','engine_id','engineId'];
        for(const k of candidate){const v=f[k];if(v?.[0]==='string')m.engines.add(v[1]);else if(v)m.unknown=true;}
        for(const c of containers){if(!f[c])continue;if(f[c][0]!=='object'){m.unknown=true;continue;}for(const k of candidate){const v=f[c+'.'+k];if(v?.[0]==='string')m.engines.add(v[1]);else if(v)m.unknown=true;}}
        if(!m.engines.size&&!m.unknown)m.absent=true;
        matches.set(id,m);
      }
    }
    summary.uniqueBotMessages=unique.size;summary.matchedLaterHistoryMessages=matches.size;
    for(const [id,m] of matches){if(m.differentDoc)summary.matchedDifferentDocumentMessages++;
      const g=generation.get(id);
      if(g.engines.size!==1||m.engines.size>1||m.engines.size===1&&!g.engines.has([...m.engines][0]))summary.matchedEngineConflict++;
      else if(m.engines.size===1)summary.matchedEngineAgreement++;
      else if(m.unknown)summary.matchedEngineUnknownOrWithheld++;
      else if(m.absent)summary.matchedNoRecognizedHistoricalEngine++;
    }
    summary.note='Retained observed response pages only. Rows and age buckets are observations, not account-wide totals. Candidate paths are bounded; historical values are hints until native semantics are verified. Legacy filtered history is unavailable, not missing. UUID correlation is not account attestation. Current settings never backfill old messages.';
    return summary;
  }
  return {report,ground,compactGround,requestEvidence};
})();
