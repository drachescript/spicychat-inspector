// Offline, synthetic diagnostic-reporting regressions. No browser or network access.
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const ctx = vm.createContext({URL});
for (const name of ['diagnostic-reporting.js','diagnostic-extensions.js','diagnostic-native-lorebooks.js','diagnostic-navigation.js']) {
  vm.runInContext(fs.readFileSync(path.join(__dirname,'..',name),'utf8'),ctx,{filename:name});
}
const {SCI_REPORT:report,SCI_DIAG:diag,SCI_LORE:lore,nav} = vm.runInContext('({SCI_REPORT,SCI_DIAG,SCI_LORE,nav:buildNativeNavigationDiagnostics})',ctx);
const plain = v => JSON.parse(JSON.stringify(v));
test('coverage distinguishes retained evidence and unknown pruning',()=>{
  const empty=report.coverage([]);
  assert.equal(empty.status,'empty');
  assert.equal(empty.retentionPrunedEvents,null);
  const r=report.coverage([
    {type:'performance',subtype:'mobile-trace-sampling',pageId:'p',droppedEvents:4},
    {type:'lifecycle',subtype:'recording-boundary',pageId:'p',recording:false}
  ],{scope:'ui-sample',retainedEvents:10,retentionLimit:10},{},{outcomes:{'terminal-not-observed':1}});
  assert.equal(r.mobileDroppedEvents,4);
  assert.equal(r.documentsWithoutObservedStart,1);
  for(const issue of ['mobile-trace-sampling','document-start-not-retained','ui-sample-truncated','retention-cap-reached-or-exceeded','export-terminal-not-observed','recording-stop-observed'])assert.ok(r.issues.includes(issue),issue);
  assert.equal(r.retentionPrunedEvents,null);
});
test('self timing sums intervals but delivery snapshots are not additive',()=>{
  const e=(ts,deliverySubmitted)=>({type:'performance',subtype:'page-pressure',ts,pageId:'p',tabId:1,inspectorSelfSample:{captureEpoch:1,deliverySubmitted,sampledEmitCalls:2,sampledEmitWallMs:4,unknownPrivateField:100}});
  const r=report.selfPerformance([e(1,3),e(2,5)]);
  assert.equal(r.deliverySubmitted,5);
  assert.equal(r.sampledEmitCalls,4);
  assert.equal(r.meanSampledEmitWallMs,2);
  assert.equal(r.deliveryStored,null);
  assert.equal(report.selfSample({unknownPrivateField:100}),null);
});
test('comparison retains measured zeros, not invented quota evidence',()=>{
  assert.throws(()=>report.comparison({extension:'other'}),/Unsupported Inspector export/);
  const r=report.comparison({extension:'SpicyChat Inspector',version:'0.1.23',storedEvents:0,fullCaptureVersions:{summary:{networkResponses:0,generationQuotaResearch:{observedResponses:0,successfulResponses:0}}}});
  assert.equal(r.retainedEvents,0);
  assert.equal(r.networkResponses,0);
  assert.equal(r.quotaSuccesses,null);
  assert.equal(r.speedElapsedMs,null);
});
test('feature summary allowlist separates accepted, rejected and null fields',()=>{
  const e={type:'qol',feature:'exact-message-counts',subtype:'rating-lookup-summary',payload:{requested:4,zeroScores:0,validScores:-1,responseBytes:null,privateBotId:'secret'}};
  const p=diag.compactFeature(e);
  assert.equal(p.zeroScores,0);
  assert.equal(Object.hasOwn(p,'privateBotId'),false);
  assert.equal(Object.hasOwn(p,'validScores'),false);
  assert.deepEqual(plain(diag.featureCompatibility(e)),{status:'mapped',acceptedFields:2,rejectedFields:1,unknownFields:1});
  const r=diag.compatibilityReport([e,{type:'qol',feature:e.feature,subtype:'feature-event',payload:{action:'unknown-action'}}]);
  assert.equal(r.recognized,1);
  assert.equal(r.unmapped,1);
  assert.equal(r.unknownFields,1);
});
test('native Persona attachment witness is type-only and rejects unrelated hosts',()=>{
  const id='12345678-1234-1234-1234-123456789abc';
  const e={type:'network',subtype:'fetch-response',method:'POST',status:200,url:'https://prod.nd-api.com/personas/'+id+'/lorebook/attach',requestCombined:true,requestBody:{lorebookId:id,privateText:'secret'},body:{success:true,unknownValue:'secret'}};
  const w=lore.nativeLorebookWitness(e,true);
  assert.deepEqual(plain(w),{kind:'persona-attach-shape',request:{lorebookId:'uuid'},response:{success:'boolean'}});
  assert.equal(lore.nativeLorebookWitness({...e,url:'https://example.org/personas/'+id+'/lorebook/attach'},true),null);
  assert.equal(lore.nativeLorebookWitness(e,false),null);
  const r=lore.report([]);
  assert.equal(r.availability.nativeActivatedEntries,null);
  assert.equal(r.availability.lorebookTokenAllocation,null);
});
test('navigation rejects arbitrary controls and keeps unpaired evidence distinct',()=>{
  const click={type:'dom',subtype:'native-navigation-click',navigationRef:1,control:'create',pageId:'p',ts:100,before:{mode:'mini',menus:{}}};
  assert.equal(nav([{...click,control:'arbitrary'}]).clicks,0);
  const r=nav([click]);
  assert.equal(r.clicks,1);
  assert.equal(r.unpaired,1);
  assert.equal(r.miniToFull,0);
});
