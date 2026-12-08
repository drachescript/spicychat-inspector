/* Source stamps are observations, not a retrospective installation lookup. */
(function(root){
  'use strict';
  const EXPORTER_VERSION='0.1.29';
  const valid=v=>typeof v==='string'&&/^\d{1,5}\.\d{1,5}\.\d{1,5}$/.exec(v)?.[0]===v;
  const stamp=(v,b,kind)=>valid(v)&&typeof b==='string'&&b===`sci-${kind}-${v}-source-v1`?v:null;
  function content(e){return stamp(e?.recordingProducerVersion,e?.recordingProducerBuild,'content');}
  function bridge(e){return stamp(e?.bridgeProducerVersion,e?.bridgeProducerBuild,'bridge');}
  function actual(e){const v=content(e);if(!v)return null;return e.type==='network'&&/^(fetch|xhr)-(request|response|error|incomplete)$/.test(e.subtype||'')?(bridge(e)===v?v:null):v;}
  function collector(){let total=0,unknown=0,mismatch=0;const producers=new Map(),legacy=new Map(),receivers=new Map();
    const inc=(m,k)=>m.set(k,(m.get(k)||0)+1);
    return {add(e){total++;const v=actual(e);if(v)inc(producers,v);else unknown++;if(e?.type==='lifecycle'&&e.subtype==='page-start'&&valid(e.inspectorVersion))inc(legacy,e.inspectorVersion);if(valid(e?.installedVersionAtReceipt)){inc(receivers,e.installedVersionAtReceipt);if(v&&v!==e.installedVersionAtReceipt)mismatch++;}},finish(exporter){const obj=m=>Object.fromEntries([...m].sort());return {scope:'all retained event rows; source-stamped observations only',installedVersionAtExport:valid(exporter)?exporter:null,exporterVersion:EXPORTER_VERSION,recordingProducerVersion:total>0&&!unknown&&producers.size===1?[...producers.keys()][0]:null,retainedEventRows:total,knownProducerRows:total-unknown,unknownProducerRows:unknown,producerVersionCounts:obj(producers),legacyPageStartReportedVersionCounts:obj(legacy),receiverInstalledVersionCounts:obj(receivers),producerReceiverMismatchRows:mismatch};}};
  }
  const api={EXPORTER_VERSION,valid,content,bridge,actual,collector};if(typeof module==='object'&&module.exports)module.exports=api;else root.SCIRuntimeVersion=api;
})(globalThis);
