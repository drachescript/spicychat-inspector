/* Read only the leading meta object from the Inspector export format. */
async function readComparisonMetadata(file){
  const signature=new Uint8Array(await file.slice(0,2).arrayBuffer());
  let stream=file.stream();
  if(signature[0]===31&&signature[1]===139){if(typeof DecompressionStream!=='function')throw Error('Gzip unavailable; decompress the export locally first.');stream=stream.pipeThrough(new DecompressionStream('gzip'));}
  const reader=stream.getReader(),decoder=new TextDecoder('utf-8',{fatal:true});
  const maxBytes=16*1024*1024;let bytes=0,prefix='',parts=[],started=false,depth=0,inString=false,escaped=false;
  try{
    while(true){const {value,done}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>maxBytes)throw Error('Metadata exceeds the 16 MiB limit.');let chunk=decoder.decode(value,{stream:true});
      if(!started){prefix+=chunk;const m=/^\s*\{\s*"meta"\s*:\s*\{/.exec(prefix);if(!m){if(prefix.length>256)throw Error('Expected an Inspector export with a leading meta object.');continue;}chunk=prefix.slice(m[0].length-1);prefix='';started=true;}
      let end=chunk.length;
      for(let i=0;i<chunk.length;i++){const ch=chunk[i];if(inString){if(escaped)escaped=false;else if(ch==='\\')escaped=true;else if(ch==='"')inString=false;continue;}if(ch==='"'){inString=true;continue;}if(ch==='{'||ch==='[')depth++;else if(ch==='}'||ch===']'){depth--;if(depth===0){end=i+1;parts.push(chunk.slice(0,end));return JSON.parse(parts.join(''));}if(depth<0)throw Error('Invalid metadata structure.');}}
      parts.push(chunk.slice(0,end));
    }
    throw Error('Metadata is incomplete.');
  }finally{try{await reader.cancel();}catch(_){}reader.releaseLock();}
}
function installRecordingComparison(){
  const $=id=>document.getElementById(id),button=$('compare'),status=$('comparison-status'),result=$('comparison-result');
  const metrics=[['Inspector version','version'],['QoL versions observed','qolVersions'],['Retained events','retainedEvents'],['Analyzed projection events','projectedEvents'],['Retained time span (ms)','durationMs'],['Network responses','networkResponses'],['Long tasks','longTasks'],['Long task wall time (ms)','longTaskMs'],['Sampled peak JS heap (bytes)','heapBytes'],['Pressure samples','pressureSamples'],['DOM records skipped','domSkipped'],['Inspector throttle notices','selfThrottle'],['Observed generation successes','quotaSuccesses'],['Observed generation HTTP 429','quota429'],['Observed rolling 24h peak','quotaPeak24h'],['Speed attempts observed','speedRuns'],['Latest Speed mode','speedMode'],['Latest Speed outcome','speedOutcome'],['Latest completed Speed duration (ms)','speedElapsedMs'],['Latest Speed reported verified parts','speedVerifiedParts'],['Evidence limitation categories','coverageIssues']];
  const format=v=>v==null?'Unknown':Array.isArray(v)?v.join(', ')||'Unknown':typeof v==='number'?v.toLocaleString(undefined,{maximumFractionDigits:3}):String(v);
  const make=(tag,text)=>{const e=document.createElement(tag);e.textContent=text;return e;};
  button.addEventListener('click',async()=>{result.replaceChildren();const a=$('baseline').files[0],b=$('candidate').files[0];if(!a||!b){status.textContent='Choose two files.';return;}button.disabled=true;status.textContent='Reading local metadata…';try{const first=SCI_REPORT.comparison(await readComparisonMetadata(a));const second=SCI_REPORT.comparison(await readComparisonMetadata(b));const table=document.createElement('table');table.style.width='100%';const head=document.createElement('tr');for(const x of ['Metric','Baseline','Comparison'])head.appendChild(make('th',x));table.appendChild(head);for(const [label,k] of metrics){const row=document.createElement('tr');for(const x of [label,format(first[k]),format(second[k])]){const cell=make('td',x);cell.style.padding='6px';row.appendChild(cell);}table.appendChild(row);}result.appendChild(table);status.textContent='Compared retained summaries. No event bodies were imported.';}catch(e){status.textContent=`Comparison unavailable: ${String(e?.message||'Invalid export').slice(0,200)}`;}finally{button.disabled=false;}});
}
if(typeof document!=='undefined')installRecordingComparison();
