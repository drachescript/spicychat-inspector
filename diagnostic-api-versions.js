/* Archive companion aggregate, v1. Read-only projection of retained native responses.
 * No body/URL/identifier is copied into the public manifest. No live capture changes.
 */
(function(root){
  'use strict';
  const CONTRACT='spicychat-api-version-observations-v1';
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
  function observeHeaders(h){
    if(!plain(h)||h.redacted===true||h.__truncated__===true)return null;
    const map=new Map();
    for(const [name,value] of Object.entries(h)){
      const key=name.toLowerCase();if(!header(key))continue;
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
  function createCollector(){
    const starts=new Map(),groups=new Map(),names=new Set();
    const stats={scannedEvents:0,routeResponseRows:0,excludedNoHttpStatus:0,excludedUnidentified:0,excludedNoObservationTime:0,duplicateRepresentations:0,ambiguousIdentityGroups:0,excludedAmbiguousRows:0};
    function add(e){
      stats.scannedEvents++;
      if(e?.type==='lifecycle'&&e.subtype==='page-start'){
        const k=scope(e);if(!k||!validTs(e.ts))return;
        const v=version(e.inspectorVersion)?e.inspectorVersion:null;
        const previous=starts.get(k);
        if(!previous)starts.set(k,{ts:e.ts,version:v});
        else if(previous.ts!==e.ts||previous.version!==v)starts.set(k,{ts:Math.min(previous.ts,e.ts),version:null});
        return;
      }
      if(!eligible(e))return;
      stats.routeResponseRows++;
      if(!Number.isInteger(e.status)||e.status<100||e.status>599){stats.excludedNoHttpStatus++;return;}
      const s=scope(e);if(!s||!validId(e.requestId)){stats.excludedUnidentified++;return;}
      const ts=validTs(e.responseReceivedAt)?e.responseReceivedAt:validTs(e.ts)?e.ts:null;
      if(ts===null){stats.excludedNoObservationTime++;return;}
      // The page bridge's request ID is document-local; include tab + page to
      // distinguish reuse after reloads. The response instant and status must
      // agree across duplicates; never guess identity from payload fingerprints.
      const key=JSON.stringify([s,e.requestId]);
      const h=observeHeaders(e.headers);
      if(h)for(const name of h.keys())names.add(name);
      const prior=groups.get(key);
      if(prior){
        stats.duplicateRepresentations++;prior.rows++;
        if(prior.ts!==ts||prior.status!==e.status||prior.transport!==e.subtype)prior.ambiguous=true;
        // Multiple representations may differ in header availability. Merge only
        // observations for the same identified response, keeping disagreements.
        if(h)prior.maps.push(h);
        return;
      }
      groups.set(key,{scope:s,ts,status:e.status,transport:e.subtype,rows:1,ambiguous:false,maps:h?[h]:[]});
    }
    function finish(){
      const responses=[];const local={...stats};
      for(const g of groups.values()){
        if(g.ambiguous){local.ambiguousIdentityGroups++;local.excludedAmbiguousRows+=g.rows;continue;}
        const start=starts.get(g.scope);
        // Never use a later exporter's version or a start after the response.
        const producerVersion=start&&start.ts<=g.ts?start.version:null;
        responses.push({ts:g.ts,maps:g.maps,producerVersion});
      }
      return {responses,headerNames:[...names].sort(),stats:local};
    }
    return {add,finish};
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
  function aggregate(sample,name,reportDate=new Date().toISOString().slice(0,10)){
    if(!header(name))throw new Error('Unsupported version header. Request an Archive contract extension.');
    const responses=sample.responses;
    const local={...sample.stats,eligibleResponses:responses.length,valid:0,missing:0,malformed:0,conflicting:0,unavailable:0,producerVersions:{},unknownProducerResponses:0};
    let from=Infinity,to=-Infinity;const counts=new Map(),producers=new Set();
    for(const g of responses){
      from=Math.min(from,g.ts);to=Math.max(to,g.ts);
      if(g.producerVersion){producers.add(g.producerVersion);local.producerVersions[g.producerVersion]=(local.producerVersions[g.producerVersion]||0)+1;}
      else local.unknownProducerResponses++;
      const c=classify(g.maps,name);local[c.kind]++;
      if(c.kind==='valid')counts.set(c.value,(counts.get(c.value)||0)+1);
    }
    const distribution=Object.fromEntries([...counts.entries()].sort(([a],[b])=>a.localeCompare(b,'en')));
    let manifest=null,reason=null;
    if(!local.valid)reason='No eligible response has a single valid observed value for this header.';
    else if(responses.length>MAX||counts.size>128)reason='Archive contract limits exceeded. Export a smaller retained sample; do not truncate counts.';
    else if(!matches(/^\d{4}-\d\d-\d\d$/,reportDate)||!Number.isFinite(Date.parse(reportDate+'T00:00:00Z'))||new Date(reportDate+'T00:00:00Z').toISOString().slice(0,10)!==reportDate)reason='Invalid UTC report date.';
    else manifest={contract:CONTRACT,schemaVersion:1,producer:'inspector',producerVersion:producers.size===1&&!local.unknownProducerResponses?[...producers][0]:null,classification:'observed-passive-aggregate',reportDate,observedFrom:new Date(from).toISOString(),observedTo:new Date(to).toISOString(),scope:'native-generation-responses',method:'POST',routeTemplate:'/chat',headerName:name,eligibleResponses:responses.length,headerBearingResponses:local.valid,versionCounts:distribution};
    return {manifest,local,reason};
  }
  const api={createCollector,aggregate};
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.SCIApiVersions=api;
})(globalThis);
