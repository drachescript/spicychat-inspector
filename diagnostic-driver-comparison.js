/* Manual local-file comparison only. Existing exports, not a new Driver wire. */
const SCI_DRIVER_COMPARE=(()=>{
  const MAX_BYTES=384*1024*1024,MAX_RECORD=2*1024*1024,MAX_ROWS=200000,MAX_KEYS=50000;
  const fail=message=>{throw Error(message);};
  const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(v)?v.toLowerCase():null;
  const stamp=v=>Number.isSafeInteger(v)&&v>=946684800000&&v<=4102444800000?v:null;
  const count=v=>Number.isSafeInteger(v)&&v>=0&&v<=100000000?v:null;
  const number=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=86400000?v:null;
  const version=v=>typeof v==='string'&&/^\d{1,5}(?:\.\d{1,5}){1,3}$/.test(v)?v:null;
  const finite=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0;
  const rounded=v=>Math.round(v*1000)/1000;
  const median=a=>{const s=a.filter(finite).sort((a,b)=>a-b);return s.length?rounded((s[(s.length-1)>>1]+s[s.length>>1])/2):null;};
  const durationFields=['quietMs','hydrationMs','graceMs','settleMs','reloadToReadyMs','navigationToSettleMs'];
  const workFields=['dom','history','rpc','storageRead','storageWrite'];
  function pressure(p){if(!p||typeof p!=='object')return null;return {mountedMessages:count(p.mountedMessages),domNodes:count(p.domNodes),heapUsedBytes:Number.isSafeInteger(p.heapUsedBytes)&&p.heapUsedBytes>=0&&p.heapUsedBytes<=64*1024**3?p.heapUsedBytes:null,recentLongTaskMs:number(p.recentLongTaskMs),hidden:typeof p.hidden==='boolean'?p.hidden:null};}
  function performance(p){if(!p||typeof p!=='object')return null;const out={};for(const k of workFields)out[k]={count:count(p[k+'Count']),totalMs:number(p[k+'TotalMs']),worstMs:number(p[k+'WorstMs'])};return out;}
  const delivery=v=>['posted-unverified','not-recording','verified','not-posted','failed','unavailable'].includes(v)?v:'unknown';
  const session=v=>typeof v==='string'&&v.length>0&&v.length<=128?v:null;
  function samplePhaseContext(generations,maintenance){
    const map=new Map(),key=(page,scope)=>JSON.stringify([page,scope]);
    const add=(page,scope,start,end,kind)=>{if(!page||!scope||start===null||end===null||end<=start||end-start>600000)return;const k=key(page,scope),r=map.get(k)||{generation:[],maintenance:[]};r[kind].push([start,end]);map.set(k,r);};
    for(const g of generations.entries.values())if(!generations.conflicts.has(g.id))add(g.page,g.scope,g.start,g.end,'generation');
    for(const m of maintenance){add(m.r.page,m.r.scope,m.r.at,m.s.at,'maintenance');add(m.s.page,m.s.scope,m.r.at,m.s.at,'maintenance');}
    for(const r of map.values())for(const k of ['generation','maintenance']){const a=[];for(const w of r[k].sort((x,y)=>x[0]-y[0])){const last=a.at(-1);if(last&&w[0]<=last[1])last[1]=Math.max(last[1],w[1]);else a.push([...w]);}r[k]=a;}
    const within=(rows,t)=>{let l=0,r=rows.length;while(l<r){const m=(l+r)>>>1;if(rows[m][1]<=t)l=m+1;else r=m;}return l<rows.length&&rows[l][0]<=t;};
    return p=>{const r=map.get(key(p.page,p.scope)),gen=within(r?.generation||[],p.at),maint=within(r?.maintenance||[],p.at),cd=p.deadline!==null&&p.deadline>p.at;return Number(gen)+Number(maint)+Number(cd)>1?'overlapping-contexts':gen?'observed-generation':maint?'observed-maintenance':cd?'cooldown-deadline-present':'unclassified';};
  }
  function sampleMetrics(rows){const work={};for(const k of workFields){const a=rows.map(s=>s?.[k]).filter(Boolean);const field=f=>{const v=a.map(x=>x[f]).filter(finite);return {observations:v.length,median:median(v),maximum:v.length?v.reduce((a,b)=>Math.max(a,b),0):null};};work[k]={count:field('count'),totalMs:field('totalMs'),worstMs:field('worstMs')};}return work;}
  function timing(p){if(!p||typeof p!=='object')return null;return Object.fromEntries(durationFields.map(k=>[k,number(p[k])]));}
  function index(){const entries=new Map(),conflicts=new Set();let duplicates=0,invalid=0;return {entries,conflicts,get duplicates(){return duplicates;},get invalid(){return invalid;},put(k,v){if(!k||!v){invalid++;return;}if(entries.has(k)){if(JSON.stringify(entries.get(k))===JSON.stringify(v))duplicates++;else conflicts.add(k);return;}if(entries.size>=MAX_KEYS)fail('Selected identity limit exceeded.');entries.set(k,v);},get(k){return conflicts.has(k)?null:entries.get(k)??null;}};}
  // Stream only selected paths. Unselected subtrees are structurally skipped;
  // this is deliberately not a full-export integrity or authentication check.
  async function readerFor(file){
    if(!file||typeof file.stream!=='function'||file.size>MAX_BYTES)fail('File missing or exceeds the 384 MiB input limit.');
    const sig=new Uint8Array(await file.slice(0,2).arrayBuffer());let stream=file.stream();
    if(sig[0]===31&&sig[1]===139){if(typeof DecompressionStream!=='function')fail('Gzip decompression unavailable.');stream=stream.pipeThrough(new DecompressionStream('gzip'));}
    const r=stream.getReader(),decoder=new TextDecoder('utf-8',{fatal:true});let buf='',i=0,bytes=0,done=false;
    async function fill(){while(i>=buf.length&&!done){const x=await r.read();i=0;if(x.done){done=true;buf=decoder.decode();break;}bytes+=x.value.byteLength;if(bytes>MAX_BYTES)fail('Decoded file exceeds the 384 MiB limit.');buf=decoder.decode(x.value,{stream:true});}return i<buf.length;}
    async function ws(){while(await fill()){while(i<buf.length&&/[\x20\x09\x0a\x0d]/.test(buf[i]))i++;if(i<buf.length)return buf[i];}return null;}
    async function take(c){if(await ws()!==c)fail('Unexpected JSON structure.');i++;}
    async function raw(cap){
      const first=await ws();if(first===null)fail('Unexpected end of JSON.');
      const nested=first==='{'||first==='[',quoted=first==='"',stack=[];let inString=false,escaped=false,finished=false,started=false,parts=[],chars=0,oversized=false;
      while(await fill()){
        const begin=i;
        for(;i<buf.length;){const c=buf[i];
          if(!nested&&!quoted&&/[,}\]\x20\x09\x0a\x0d]/.test(c)){if(!started)fail('Invalid JSON value.');finished=true;break;}
          i++;started=true;
          if(inString){if(escaped)escaped=false;else if(c==='\\')escaped=true;else if(c==='"'){inString=false;if(quoted&&!nested){finished=true;break;}}continue;}
          if(c==='"'){inString=true;continue;}
          if(nested){if(c==='{'||c==='['){stack.push(c);if(stack.length>128)fail('JSON nesting limit exceeded.');}else if(c==='}'||c===']'){const opener=stack.pop();if(opener!==(c==='}'?'{':'['))fail('Unbalanced JSON structure.');if(!stack.length){finished=true;break;}}}
        }
        if(cap&&!oversized){chars+=i-begin;if(chars>cap){oversized=true;parts=[];}else parts.push(buf.slice(begin,i));}
        if(finished)break;
      }
      if(!finished&&(nested||quoted||!started))fail('Incomplete JSON value.');
      return oversized?null:cap?parts.join(''):'';
    }
    const parse=s=>{try{return JSON.parse(s);}catch(_){fail('Invalid selected JSON value.');}};
    async function walk(spec){
      if(typeof spec.scalar==='function'){const v=await raw(4096);if(v===null)fail('Selected scalar is too large.');spec.scalar(parse(v));return;}
      if(typeof spec.each==='function'){
        await take('[');let n=0;if(await ws()===']'){i++;return;}
        for(;;){if(++n>MAX_ROWS)fail('Selected array row limit exceeded.');const v=await raw(MAX_RECORD);if(v===null){spec.oversized?.();}else spec.each(parse(v));const next=await ws();if(next===']'){i++;break;}await take(',');}
        return;
      }
      await take('{');const seen=new Set();if(await ws()==='}'){i++;return;}
      for(;;){if(await ws()!=='"')fail('Expected JSON property.');const k=await raw(4096);if(k===null)fail('JSON property is too large.');const key=parse(k);await take(':');
        if(Object.prototype.hasOwnProperty.call(spec,key)){if(seen.has(key))fail('Duplicate selected JSON property.');seen.add(key);await walk(spec[key]);}else await raw(0);
        const next=await ws();if(next==='}'){i++;break;}await take(',');
      }
    }
    return {walk,async finish(){if(await ws()!==null)fail('Unexpected data after JSON object.');},async close(){try{await r.cancel();}catch(_){}r.releaseLock();}};
  }
  function marker(e){const id=uuid(e?.counterEvidence?.markerRef),page=uuid(e?.driverPath),at=stamp(e?.counterEvidence?.at);return id&&page&&at!==null?{id,page,at,number:count(e.driverNumber??e.counterEvidence?.number)}:null;}
  function driverPage(e){const p=uuid(e.page),d=uuid(e.documentId);return p&&(!e.documentId||d===p)?p:null;}
  function phase(e){const id=uuid(e.maintenanceId),page=driverPage(e),at=stamp(e.at);return id&&page&&at!==null&&typeof e.session==='string'&&e.session.length>0&&e.session.length<=128?{id,page,at,number:count(e.number),scope:e.session,outcome:['reserved','observed-new-document','cancelled','canceled','same-document-no-reload'].includes(e.outcome)?e.outcome:null,pressure:pressure(e.performance),timing:timing(e.performance)}:null;}
  async function readInspector(file){
    const x={extension:null,version:null,shareSafe:null,seen:0,oversized:0,samples:index(),dispatches:index()};const r=await readerFor(file);
    try{await r.walk({meta:{extension:{scalar:v=>x.extension=v},version:{scalar:v=>x.version=version(v)},shareSafePseudonymized:{scalar:v=>x.shareSafe=v}},events:{oversized:()=>x.oversized++,each:e=>{x.seen++;if(e?.type!=='driver'||e.role!=='counter'||!['driver-performance-sample','maintenance-reload'].includes(e.action||e.subtype))return;const m=marker(e);( (e.action||e.subtype)==='driver-performance-sample'?x.samples:x.dispatches).put(m?.id,m);}}});await r.finish();}finally{await r.close();}
    if(x.extension!=='SpicyChat Inspector'||!x.version)fail('Unsupported Inspector export.');if(x.shareSafe!==false)fail('Exact marker matching requires a non-pseudonymized Inspector export.');if(!x.seen)fail('No Inspector event records were read.');return x;
  }
  async function readDriver(file){
    const x={name:null,version:null,seen:0,oversized:0,samples:index(),reservations:index(),settlements:index(),cancellations:index(),measurements:index(),generations:index()};const r=await readerFor(file);
    try{await r.walk({driver:{name:{scalar:v=>x.name=v},version:{scalar:v=>x.version=version(v)}},state:{counter:{maintenanceMeasurements:{oversized:()=>x.oversized++,each:m=>{const id=uuid(m?.id),at=stamp(m?.at),readyAt=stamp(m?.readyAt);x.measurements.put(id,id&&at!==null&&readyAt!==null?{at,readyAt,number:count(m.number),navigated:m.navigated===true,before:pressure(m.before),after:pressure(m.after),timing:timing(m.after)}:null);}}}},quotaResearch:{generations:{oversized:()=>x.oversized++,each:e=>{const id=typeof e?.id==='string'&&/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}-[0-9]{1,12}$/i.test(e.id)?e.id.toLowerCase():null,page=uuid(e?.page),scope=session(e?.session),start=stamp(e?.startedAt),end=stamp(e?.endedAt);x.generations.put(id,id&&page&&scope&&start!==null&&end!==null&&end>=start?{id,page,scope,start,end}:null);}},events:{oversized:()=>x.oversized++,each:e=>{x.seen++;if(e?.action==='driver-performance-sample'){const id=uuid(e.id),page=driverPage(e),at=stamp(e.at);x.samples.put(id,id&&page&&at!==null?{page,at,number:count(e.number),scope:session(e.session),deadline:stamp(e.deadline),delivery:delivery(e.delivery),performance:performance(e.performance)}:null);}
      else if(e?.action==='maintenance-reservation'||e?.action==='maintenance-settled'||e?.action==='maintenance-cancelled'||e?.action==='maintenance-canceled'){const p=phase(e);(e.action==='maintenance-reservation'?x.reservations:e.action==='maintenance-settled'?x.settlements:x.cancellations).put(p?.id,p);}}}}});await r.finish();}finally{await r.close();}
    if(x.name!=='SpicyChat Test Driver'||!x.version||!x.seen)fail('Unsupported Driver export or no retained research events.');return x;
  }
  function compare(i,d){
    const sampleRows=[];let sampleMismatch=0,sampleUnavailable=0,sampleConflicts=0;
    for(const [id,m] of i.samples.entries){if(i.samples.conflicts.has(id)||d.samples.conflicts.has(id)){sampleConflicts++;continue;}const p=d.samples.get(id);if(!p){sampleUnavailable++;continue;}if(m.page!==p.page||m.at!==p.at||m.number!==p.number){sampleMismatch++;continue;}sampleRows.push(p);}
    const work=sampleMetrics(sampleRows.map(p=>p.performance));
    const rows=[],maintenanceContexts=[];let maintenanceMismatch=0,maintenanceUnavailable=0,maintenanceConflicts=0;
    for(const [id,m] of i.dispatches.entries){if([i.dispatches,d.measurements,d.reservations,d.settlements,d.cancellations].some(x=>x.conflicts.has(id))||d.cancellations.get(id)){maintenanceConflicts++;continue;}
      const p=d.measurements.get(id),r=d.reservations.get(id),s=d.settlements.get(id);if(!p||!r||!s){maintenanceUnavailable++;continue;}
      if(!p.navigated||r.outcome!=='reserved'||s.outcome!=='observed-new-document'||m.page!==r.page||r.page===s.page||r.scope!==s.scope||m.number===null||m.number!==p.number||m.number!==r.number||m.number!==s.number||p.at!==r.at||p.readyAt!==s.at||m.at<p.at||m.at>p.readyAt||!p.before||!p.after||JSON.stringify(p.before)!==JSON.stringify(r.pressure)||JSON.stringify(p.after)!==JSON.stringify(s.pressure)||JSON.stringify(p.timing)!==JSON.stringify(s.timing)){maintenanceMismatch++;continue;}
      maintenanceContexts.push({r,s});
      rows.push({visibility:p.before.hidden===true?'hidden':p.before.hidden===false?'visible':'unknown',before:p.before,after:p.after,timing:p.timing});
    }
    const cohorts={};for(const v of ['visible','hidden','unknown']){const a=rows.filter(x=>x.visibility===v),pairs={};for(const k of ['mountedMessages','domNodes','heapUsedBytes','recentLongTaskMs']){const b=a.filter(x=>finite(x.before[k])&&finite(x.after[k]));pairs[k]={pairs:b.length,medianBefore:median(b.map(x=>x.before[k])),medianAfter:median(b.map(x=>x.after[k]))};}cohorts[v]={matched:a.length,pressure:pairs,timingMs:Object.fromEntries(durationFields.map(k=>[k,median(a.map(x=>x.timing?.[k]))]))};}
    const classify=samplePhaseContext(d.generations||index(),maintenanceContexts),phaseGroups={},deliveryCoverage={};
    for(const p of sampleRows){const phase=classify(p);(phaseGroups[phase]||=[]).push(p.performance);}
    const matchedSet=new Set(sampleRows);for(const [id,p] of d.samples.entries){if(d.samples.conflicts.has(id))continue;const k=p.delivery??'unknown',v=deliveryCoverage[k]||{persisted:0,exactRetainedMarkerMatches:0};v.persisted++;if(matchedSet.has(p))v.exactRetainedMarkerMatches++;deliveryCoverage[k]=v;}
    const byPhase=Object.fromEntries(Object.entries(phaseGroups).map(([phase,list])=>[phase,{matched:list.length,metrics:sampleMetrics(list)}]));
    const quality=x=>({unique:x.entries.size,duplicates:x.duplicates,conflictingIdentities:x.conflicts.size,invalid:x.invalid});
    return {schema:'inspector-local-driver-comparison-v1',inspectorVersion:i.version,driverVersion:d.version,coverage:{inspectorRowsRead:i.seen,driverResearchRowsRead:d.seen,oversizedInspectorRowsSkipped:i.oversized,oversizedDriverRowsSkipped:d.oversized,inspectorSamples:quality(i.samples),inspectorDispatches:quality(i.dispatches),driverSamples:quality(d.samples),driverMeasurements:quality(d.measurements),driverReservations:quality(d.reservations),driverSettlements:quality(d.settlements),driverCancellations:quality(d.cancellations),driverGenerationIntervals:quality(d.generations||index())},performanceSamples:{matched:sampleRows.length,unavailable:sampleUnavailable,mismatched:sampleMismatch,conflicting:sampleConflicts,metrics:work,byPhase,deliveryCoverage,phaseNote:'Phase at sample instant from exact document/session and observed intervals or local deadline; sample windows can span phases. Exact retained marker matches are not returned storage acknowledgements; unmatched locally persisted samples may be outside recording scope.'},maintenance:{matched:rows.length,unavailable:maintenanceUnavailable,mismatched:maintenanceMismatch,conflicting:maintenanceConflicts,byBeforeVisibility:cohorts},note:'Exact existing marker ID, producer document, source time and checkpoint matching for performance samples; maintenance requires reservation and settlement evidence and exact persisted pair. Driver measurements are producer reports, not independent proof of navigation or CPU. Source windows may reset or overlap, so wall times are not summed. Selected records only; no full file integrity or account attestation. Missing or pruned observations remain unavailable. Nothing uploaded or modified.'};
  }
  async function run(inspector,driver,progress=()=>{}){progress('Reading selected Inspector records…');const i=await readInspector(inspector);progress('Reading selected Driver records…');const d=await readDriver(driver);progress('Comparing retained identities…');return compare(i,d);}
  return {run,compare,readInspector,readDriver};
})();
if(typeof self!=='undefined'&&typeof WorkerGlobalScope!=='undefined'&&self instanceof WorkerGlobalScope){self.onmessage=async e=>{try{const report=await SCI_DRIVER_COMPARE.run(e.data.inspector,e.data.driver,status=>self.postMessage({status}));self.postMessage({report});}catch(err){self.postMessage({error:typeof err?.message==='string'&&/^(?:File missing|Gzip decompression|Decoded file|Unexpected|Invalid selected|Incomplete JSON|Unbalanced|JSON nesting|JSON property|Expected JSON|Duplicate selected|Selected|Unsupported|Exact marker|No Inspector)/.test(err.message)?err.message:'Local comparison failed; check file format and available resources.'});}};}
if(typeof module!=='undefined')module.exports=SCI_DRIVER_COMPARE;
