/* Source stamps are observations, not a retrospective installation lookup. */
(function(root){
  'use strict';
  const EXPORTER_VERSION='0.1.33';
  const valid=v=>typeof v==='string'&&/^\d{1,5}\.\d{1,5}\.\d{1,5}$/.exec(v)?.[0]===v;
  const stamp=(v,b,kind)=>valid(v)&&typeof b==='string'&&b===`sci-${kind}-${v}-source-v1`?v:null;
  function content(e){return stamp(e?.recordingProducerVersion,e?.recordingProducerBuild,'content');}
  function bridge(e){return stamp(e?.bridgeProducerVersion,e?.bridgeProducerBuild,'bridge');}
  function actual(e){const v=content(e);if(!v)return null;return e.type==='network'&&/^(fetch|xhr)-(request|response|error|incomplete)$/.test(e.subtype||'')?(bridge(e)===v?v:null):v;}
  // Report mismatches as independent observed relationships, never as a new
  // producer inference. Bound pair detail; overflow still contributes to totals.
  function collector(){
    let total=0,unknown=0,mismatch=0,unstamped=0,networkRows=0;
    const producers=new Map(),legacy=new Map(),receivers=new Map(),receiverSources=new Map();
    const inc=(m,k)=>m.set(k,(m.get(k)||0)+1);
    const ts=v=>Number.isSafeInteger(v)&&v>0&&v<=253402300799999?v:null;
    const newRelation=()=>({comparableRows:0,mismatchRows:0,missingRows:0,firstMismatchTs:null,lastMismatchTs:null,pairs:new Map(),overflowMismatchRows:0});
    const relations={contentBridge:newRelation(),contentInstalledAtReceipt:newRelation(),bridgeInstalledAtReceipt:newRelation(),contentReceiverSource:newRelation(),receiverSourceInstalledAtReceipt:newRelation()};
    function compare(r,a,b,t){
      if(!a||!b){r.missingRows++;return;}r.comparableRows++;
      if(a===b)return;r.mismatchRows++;
      if(t!==null){r.firstMismatchTs=r.firstMismatchTs===null?t:Math.min(r.firstMismatchTs,t);r.lastMismatchTs=r.lastMismatchTs===null?t:Math.max(r.lastMismatchTs,t);}
      const key=JSON.stringify([a,b]);let row=r.pairs.get(key);
      if(!row){if(r.pairs.size>=128){r.overflowMismatchRows++;return;}row={leftVersion:a,rightVersion:b,rows:0,firstTs:null,lastTs:null};r.pairs.set(key,row);}
      row.rows++;if(t!==null){row.firstTs=row.firstTs===null?t:Math.min(row.firstTs,t);row.lastTs=row.lastTs===null?t:Math.max(row.lastTs,t);}
    }
    function add(e){
      total++;const c=content(e),b=bridge(e),v=actual(e),t=ts(e?.ts),r=stamp(e?.receiverProducerVersion,e?.receiverProducerBuild,'receiver');
      const installed=valid(e?.installedVersionAtReceipt)?e.installedVersionAtReceipt:null;
      const network=e?.type==='network'&&/^(fetch|xhr)-(request|response|error|incomplete)$/.test(e.subtype||'');
      if(v)inc(producers,v);else unknown++;
      if(!c&&!b&&!r)unstamped++;
      if(e?.type==='lifecycle'&&e.subtype==='page-start'&&valid(e.inspectorVersion))inc(legacy,e.inspectorVersion);
      if(installed){inc(receivers,installed);if(v&&v!==installed)mismatch++;}
      if(r)inc(receiverSources,r);
      compare(relations.contentInstalledAtReceipt,c,installed,t);
      compare(relations.contentReceiverSource,c,r,t);
      compare(relations.receiverSourceInstalledAtReceipt,r,installed,t);
      if(network){networkRows++;compare(relations.contentBridge,c,b,t);compare(relations.bridgeInstalledAtReceipt,b,installed,t);}
    }
    function finish(exporter){
      const obj=m=>Object.fromEntries([...m].sort());const installed=valid(exporter)?exporter:null;
      const output=Object.fromEntries(Object.entries(relations).map(([key,r])=>[key,{...r,pairs:[...r.pairs.values()].sort((a,b)=>a.leftVersion.localeCompare(b.leftVersion)||a.rightVersion.localeCompare(b.rightVersion))}]));
      return {scope:'all retained event rows; source-stamped observations only',installedVersionAtExport:installed,exporterVersion:EXPORTER_VERSION,recordingProducerVersion:total>0&&!unknown&&producers.size===1?[...producers.keys()][0]:null,retainedEventRows:total,knownProducerRows:total-unknown,unknownProducerRows:unknown,producerVersionCounts:obj(producers),legacyPageStartReportedVersionCounts:obj(legacy),receiverInstalledVersionCounts:obj(receivers),producerReceiverMismatchRows:mismatch,runtimeConsistency:{installedExporterMismatch:installed===null?null:installed!==EXPORTER_VERSION,unstampedRows:unstamped,networkBridgeEligibleRows:networkRows,receiverSourceVersionCounts:obj(receiverSources),relationships:output,note:'Counts refer to retained rows, not unique requests. Content/bridge and bridge/installed comparisons use only Fetch/XHR request, response, error and incomplete rows; other relationships use all rows. Missing or invalid stamps are unknown. Receipt manifest is distinct from receiver source. Mismatch does not establish why runtimes differ; no historical relabeling.'}};
    }
    return {add,finish};
  }
  const api={EXPORTER_VERSION,valid,content,bridge,actual,collector};if(typeof module==='object'&&module.exports)module.exports=api;else root.SCIRuntimeVersion=api;
})(globalThis);
