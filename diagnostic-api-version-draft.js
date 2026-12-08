/* PROPOSED companion only. No Archive import or publication contract is activated. */
(function(root){
  'use strict';
  const RV=typeof module==='object'&&module.exports?require('./diagnostic-runtime-version.js'):root.SCIRuntimeVersion;
  const HEADER=/^(?:(?:x-)?(?:api|app|server|service|backend|build|spicychat)(?:-[a-z]{1,16}){0,3}-version|version)$/;
  const VERSION=/^[0-9]{1,5}\.[0-9]{1,5}\.[0-9]{1,5}(?:-[a-zA-Z0-9.-]{1,30})?$/;
  const MAX=10000000;
  // JS $ can match before a final newline; require the entire string.
  const matches=(re,v)=>typeof v==='string'&&re.exec(v)?.[0]===v;
  const version=v=>matches(VERSION,v);
  const header=v=>matches(HEADER,v);
  const plain=v=>!!v&&typeof v==='object'&&!Array.isArray(v);
  const validTs=v=>Number.isSafeInteger(v)&&v>0&&v<=253402300799999;
  const validId=v=>typeof v==='string'&&v.length>0&&v.length<=256&&!/^\[.*\]$/.test(v);
  const scope=e=>Number.isInteger(e.tabId)&&e.tabId>=0&&validId(e.pageId)?JSON.stringify([e.tabId,e.pageId]):null;
  const nativeUrl=v=>{try{const u=new URL(v);return u.origin==='https://prod.nd-api.com'&&u.pathname==='/chat'&&!u.username&&!u.password;}catch(_){return false;}};
  // Only the original terminal Fetch/XHR observations. Driver/QoL, DOM, compact
  // summaries, network requests and resource-timing rows never enter the sample.
  function eligible(e){
    if(e?.type!=='network'||!['fetch-response','xhr-response'].includes(e.subtype)||e.method!=='POST')return false;
    const u=e.finalUrl||e.responseUrl||e.url;
    return nativeUrl(u)&&(!e.requestedUrl||nativeUrl(e.requestedUrl))&&e.networkMeta?.thirdParty!==true;
  }
  // Match v1 exactly: compare comma-separated tokens only within one bounded
  // header string. Retain valid tokens and flags, never malformed strings or
  // their fingerprints. Separate malformed-only values (including differently
  // cased keys or duplicate maps) therefore remain malformed, not conflicting.
  function observeHeaders(h){
    if(!plain(h)||h.redacted===true||h.__truncated__===true)return null;
    const map=new Map();
    for(const [name,value] of Object.entries(h)){
      const key=name.toLowerCase();if(!['x-api-version','x-app-version'].includes(key))continue;
      let row=map.get(key);if(!row){row={tokens:new Set(),malformed:false,conflicting:false};map.set(key,row);}
      // Browsers combine repeated response header values using a comma. Only one
      // distinct valid value is acceptable, even if repeated with different case
      // for the header name. Never retain arbitrary invalid strings.
      if(typeof value!=='string'||value.length>2048){row.malformed=true;continue;}
      const parts=value.split(',').map(v=>v.replace(/^[ \t]+|[ \t]+$/g,''));
      if(new Set(parts).size>1)row.conflicting=true;
      for(const part of parts){if(version(part))row.tokens.add(part);else row.malformed=true;}
    }
    return map;
  }
  function classify(maps,name){
    if(!maps.length)return {kind:'unavailable'};
    const tokens=new Set();let malformed=false,conflicting=false,present=false,missing=false;
    for(const map of maps){
      const row=map.get(name);if(!row){missing=true;continue;}
      present=true;malformed=malformed||row.malformed;conflicting=conflicting||row.conflicting;
      for(const v of row.tokens)tokens.add(v);
    }
    if(!present)return {kind:'missing'};
    if(conflicting||tokens.size>1||(tokens.size&&malformed)||missing)return {kind:'conflicting'};
    if(malformed||tokens.size!==1)return {kind:'malformed'};
    return {kind:'valid',value:tokens.values().next().value};
  }

  const maxGroups=1000000, maxPairs=1024;
  const MAX_COMPANION_BYTES=256*1024;
  // Input must be a collector-produced aggregate, not arbitrary raw events.
  // Use these exact bytes for any future approved download. No pretty-print,
  // BOM, newline, compression or truncation. This is not a schema validator
  // and does not authorize publication or enable a download.
  function serializeCompanion(report){
    const bytes=new TextEncoder().encode(JSON.stringify(report));
    if(bytes.byteLength>MAX_COMPANION_BYTES)throw Error('Draft report byte limit exceeded.');
    return bytes;
  }
  const iso=t=>t==null?null:new Date(t).toISOString();
  const validDuration=x=>typeof x==='number'&&Number.isFinite(x)&&x>=0&&x<=86400000;
  const kinds=()=>({valid:0,missing:0,malformed:0,conflicting:0,unavailable:0});
  function timing(values,total,conflict){
    const a=values.slice().sort((a,b)=>a-b),n=a.length;
    // Calculate on unrounded samples; round every reported statistic only at
    // the output boundary. Do not hide conflicting raw duration observations.
    const roundMs=x=>Math.round(x*1000)/1000;
    const q=p=>n?roundMs(a[Math.ceil(p*n)-1]):null;
    return {sampleCount:n,unavailableCount:total-n-conflict,conflictingCount:conflict,minimum:n?roundMs(a[0]):null,median:n?roundMs((a[(n-1)>>1]+a[n>>1])/2):null,p90:q(.9),p95:q(.95),p99:q(.99),maximum:n?roundMs(a[n-1]):null};
  }
  const cohort=()=>({count:0,first:null,last:null,status:{},durations:[],durationConflicts:0,transport:{}});
  function push(c,g,d){
    c.count++;c.first=c.first===null?g.ts:Math.min(c.first,g.ts);c.last=c.last===null?g.ts:Math.max(c.last,g.ts);
    c.status[g.status]=(c.status[g.status]||0)+1;
    if(d.kind==='valid')c.durations.push(d.value);else if(d.kind==='conflicting')c.durationConflicts++;
    const k=g.transport==='fetch-response'?'fetch':'xhr';const t=c.transport[k]||(c.transport[k]={count:0,durations:[],durationConflicts:0});t.count++;if(d.kind==='valid')t.durations.push(d.value);else if(d.kind==='conflicting')t.durationConflicts++;
  }
  function view(c){return {responseCount:c.count,firstObservedAt:iso(c.first),lastObservedAt:iso(c.last),httpStatusCounts:c.status,responseDurationMs:timing(c.durations,c.count,c.durationConflicts),durationByTransport:Object.fromEntries(Object.entries(c.transport).sort().map(([k,t])=>[k,{responseCount:t.count,...timing(t.durations,t.count,t.durationConflicts)}]))};}
  function createCollector(){
    const groups=new Map(),requests=new Map();
    const stats={scannedNetworkRows:0,routeResponseRows:0,excludedNoHttpStatus:0,excludedUnidentified:0,excludedNoObservationTime:0,duplicateRepresentations:0,ambiguousIdentityGroups:0,excludedAmbiguousRows:0,eligibleResponses:0};
    const key=(s,id)=>JSON.stringify([s,id]);
    const startKey=(s,id,transport,start)=>JSON.stringify([s,id,transport,start]);
    function retain(m,k,v){if(!m.has(k)&&m.size>=maxGroups)throw Error('Draft identity limit exceeded. No truncated report.');m.set(k,v);}
    function add(e){
      if(e?.type!=='network')return;stats.scannedNetworkRows++;
      const s=scope(e),id=e.requestId;
      // Exact request-start evidence only. Late incomplete records retain the original request header map.
      if(['fetch-request','xhr-request','fetch-incomplete','xhr-incomplete'].includes(e.subtype)&&e.method==='POST'&&nativeUrl(e.requestedUrl||e.url)&&(!e.url||nativeUrl(e.url))&&e.networkMeta?.thirdParty!==true&&s&&validId(id)&&validTs(e.requestStartedAt)){
        const subtype=e.subtype.split('-')[0]+'-response',k=startKey(s,id,subtype,e.requestStartedAt);
        const h=observeHeaders(e.subtype.endsWith('-incomplete')?(e.requestCombined===true?e.requestHeaders:null):e.headers);
        if(h){let r=requests.get(k);if(!r){r=[];retain(requests,k,r);}if(r.length>=128)throw Error('Draft request representation limit exceeded.');r.push(h);}
      }
      if(!eligible(e))return;stats.routeResponseRows++;
      if(!Number.isInteger(e.status)||e.status<100||e.status>599){stats.excludedNoHttpStatus++;return;}
      if(!s||!validId(id)){stats.excludedUnidentified++;return;}
      const ts=validTs(e.responseReceivedAt)?e.responseReceivedAt:validTs(e.ts)?e.ts:null;
      if(ts===null){stats.excludedNoObservationTime++;return;}
      const k=key(s,id),h=observeHeaders(e.headers),req=observeHeaders(e.requestCombined===true?e.requestHeaders:null),start=validTs(e.requestStartedAt)&&e.requestStartedAt<=ts?e.requestStartedAt:null;
      let g=groups.get(k);
      if(g){stats.duplicateRepresentations++;g.rows++;if(g.ts!==ts||g.status!==e.status||g.transport!==e.subtype)g.ambiguous=true;if(g.rows>128)throw Error('Draft response representation limit exceeded.');}
      else {g={scope:s,id,ts,status:e.status,transport:e.subtype,rows:1,ambiguous:false,maps:[],requestMaps:[],starts:new Set(),durationValues:new Set(),producerValues:new Set(),producerUnknown:false};retain(groups,k,g);}
      if(h)g.maps.push(h);
      if(start!==null)g.starts.add(start);
      // Combined maps with no exact source start are not silently inferred.
      if(req&&start!==null)g.requestMaps.push(req);
      if(validDuration(e.durationMs))g.durationValues.add(e.durationMs);
      const v=RV.actual(e);if(v)g.producerValues.add(v);else g.producerUnknown=true;
    }
    function finish(exporterVersion,reportDate=new Date().toISOString().slice(0,10)){
      const all=cohort(),versions=new Map(),pairCounts=new Map(),producers=new Map();let producerUnknown=0,paired=0,different=0,ambiguousRequestStartResponses=0;
      const apiQuality=kinds(),appQuality=kinds();
      const coverage={...stats};
      for(const g of groups.values()){
        if(g.ambiguous){coverage.ambiguousIdentityGroups++;coverage.excludedAmbiguousRows+=g.rows;continue;}
        coverage.eligibleResponses++;
        const a=classify(g.maps,'x-api-version');let r;
        if(g.starts.size>1){ambiguousRequestStartResponses++;r={kind:'conflicting'};}
        else {const start=[...g.starts][0];const extra=start===undefined?[]:requests.get(startKey(g.scope,g.id,g.transport,start))||[];r=classify([...g.requestMaps,...extra],'x-app-version');}
        apiQuality[a.kind]++;appQuality[r.kind]++;
        const d=g.durationValues.size>1?{kind:'conflicting'}:g.durationValues.size===1?{kind:'valid',value:[...g.durationValues][0]}:{kind:'unavailable'};
        push(all,g,d);
        if(!g.producerUnknown&&g.producerValues.size===1){const v=[...g.producerValues][0];producers.set(v,(producers.get(v)||0)+1);}else producerUnknown++;
        if(a.kind==='valid'){
          let c=versions.get(a.value);if(!c){if(versions.size>=128)throw Error('Draft API version limit exceeded.');c=cohort();versions.set(a.value,c);}push(c,g,d);
          if(r.kind==='valid'){paired++;if(r.value!==a.value)different++;const k=JSON.stringify([r.value,a.value]);if(!pairCounts.has(k)&&pairCounts.size>=maxPairs)throw Error('Draft pair limit exceeded.');pairCounts.set(k,(pairCounts.get(k)||0)+1);}
        }
      }
      const report={contract:'spicychat-api-version-research-companion-draft-v1',schemaVersion:1,contractStatus:'proposal-only',producer:'inspector',producerVersion:all.count&&!producerUnknown&&producers.size===1?[...producers.keys()][0]:null,exporterVersion:RV.valid(exporterVersion)?exporterVersion:null,classification:'observed-passive-aggregate',reportDate,scope:'native-generation-responses',method:'POST',routeTemplate:'/chat',observedFrom:iso(all.first),observedTo:iso(all.last),coverage:{...coverage,ambiguousRequestStartResponses,knownProducerResponses:all.count-producerUnknown,unknownProducerResponses:producerUnknown,producerVersionCounts:Object.fromEntries([...producers].sort())},headerQuality:{responseApiVersion:apiQuality,requestAppVersion:appQuality},pairCoverage:{pairedResponses:paired,unpairedResponses:all.count-paired,equalVersionResponses:paired-different,differentVersionResponses:different},versionPairs:[...pairCounts].sort(([a],[b])=>a.localeCompare(b,'en')).map(([k,responseCount])=>{const [requestAppVersion,responseApiVersion]=JSON.parse(k);return {requestAppVersion,responseApiVersion,responseCount};}),overall:view(all),apiVersions:[...versions].sort(([a],[b])=>a.localeCompare(b,'en')).map(([apiVersion,c])=>({apiVersion,...view(c)})),durationPolicy:{unit:'ms',percentiles:'nearest-rank',median:'middle-or-mean-of-two',fetch:'request start to response headers',xhr:'request start to loadend observation (may include response processing)'},coveragePolicy:'Retained observations only; bounds are not deployment times or continuous coverage. Missing means missing from a retained available map; unavailable is not missing. No frontend DOM version inference. Overlapping reports are not additive.'};
      serializeCompanion(report);return report;
    }
    return {add,finish};
  }
  const api={createCollector,serializeCompanion,MAX_COMPANION_BYTES};if(typeof module==='object'&&module.exports)module.exports=api;else root.SCIApiVersionDraft=api;
})(globalThis);
