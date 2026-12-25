(() => {
  // Static source stamp: never call the runtime manifest API from an injected
  // page script. The runtime API can disappear after a hot extension reload.
  const INSPECTOR_VERSION = '0.1.39';
  const INSPECTOR_CONTENT_BUILD = 'sci-content-0.1.39-source-v2';
  const PAGE_ID = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
  // The main collector and the additive Driver-support probe are two IIFEs in
  // the same content-script world. Link their shutdowns by this *instance-local*
  // object, not a recurring runtime API call. Old and new instances keep their
  // own object references, so reload notifications cannot stop a fresh probe.
  const contentLifetime = { invalidated: false, stopCore: null, stopDriver: null, version: INSPECTOR_VERSION, buildId: INSPECTOR_CONTENT_BUILD };
  try { window.__SCI_INSPECTOR_CONTENT_LIFETIME_V1__ = contentLifetime; } catch (_) {}
  // Firefox Android and iOS/WebKit extension hosts can lack Long Task/LoAF APIs.
  // Use the same bounded collection path for both; this does not imply that
  // Orion exposes all extension APIs or allows page-context script injection.
  const IS_FIREFOX_ANDROID = /Android/i.test(navigator.userAgent) && /(?:Firefox|Fennec)/i.test(navigator.userAgent);
  const IS_IOS_WEBKIT = /(?:iPhone|iPad|iPod)/i.test(navigator.userAgent) ||
    (/Macintosh/i.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  const IS_MOBILE_LIGHTWEIGHT = IS_FIREFOX_ANDROID || IS_IOS_WEBKIT;
  const MOBILE_TRACE_EVENTS_PER_SECOND = 18;
  const MOBILE_TRACE_BATCH_LIMIT = 48;
  let mobileTraceSecond = 0;
  let mobileTraceAccepted = 0;
  let mobileTraceDropped = 0;
  let mobileTraceReportedAt = Date.now();
  function initialPageRole() {
    try {
      const u = new URL(location.href);
      if (u.pathname === '/chats' && u.searchParams.get('ds-research-export') === '1') return 'qol-research-export';
      if (u.searchParams.get('dsQolBotStatusWorker') === '1') return 'qol-bot-status-worker';
      if (u.searchParams.get('dsQolRecommendationWorker') === '1' || u.searchParams.get('dsQuickDislike') === '1') return 'qol-recommendation-worker';
      if (u.searchParams.get('dsQuickLessLike') === '1' || u.searchParams.get('dsQolQuickDislikeWorker') === '1' || u.searchParams.get('dsQolQuickLessLikeWorker') === '1') return 'qol-recommendation-worker';
      if (u.searchParams.get('dsQolBotBackupWorker') === '1') return 'qol-bot-backup-worker';
      if (u.searchParams.get('dsQolLorebookBackupWorker') === '1' || u.searchParams.get('dsQolLorebookExport') === '1') return 'qol-lorebook-backup-worker';
      if (u.searchParams.get('dsQolListingRefillWorker') === '1' || u.searchParams.get('dsListingRefill') === '1' || u.searchParams.get('dsListFill') === '1') return 'qol-listing-refill-worker';
      if (u.searchParams.get('dsQolPersonaRefresh') === '1') return 'qol-persona-refresh-worker';
    } catch (_) {}
    return null;
  }
  const PAGE_ROLE = initialPageRole();
  // Archive capture is independent of SCT and ordinary diagnostic storage.
  // Only small, already attributed HTTP evidence tuples are kept in memory.
  const webVersionCapture = globalThis.SCIWebVersionCapture;
  const webVersionEvidence = webVersionCapture?.evidenceCollector();
  function webVersionEligible() {
    return !extensionContextInvalidated && location.origin==='https://spicychat.ai' &&
      !PAGE_ROLE && !initialPageRole() && !!settings && !globalThis.SCTCore?.active(settings?.sct) && !driverLink.markers && !driverLink.probes;
  }
  const BRIDGE_SOURCE = 'SPICYCHAT_INSPECTOR_BRIDGE';
  const TEST_DRIVER_SOURCE = 'SPICYCHAT_TEST_DRIVER';
  const TEST_DRIVER_STATUS_SOURCE = 'SPICYCHAT_INSPECTOR_STATUS';
  const QOL_SOURCE_RE = /(?:spicychat[\s._:-]*qol|ds[\s._:-]*qol|dragonscript[\s._:-]*spicychat[\s._:-]*qol)/i;
  const QOL_EVENT_NAMES = ['ds:qol:diagnostic', 'ds:qol:inspector', 'ds-qol-diagnostic', 'spicychat-qol-diagnostic', 'spicychat-qol-inspector', 'dragons-spicychat-qol:diagnostic'];
  const QOL_PROTOCOL_V1 = 'dragon-spicychat-qol-diagnostics-v1';
  const QOL_PROTOCOL_V2 = 'dragon-spicychat-qol-diagnostics-v2';
  const QOL_INSPECTOR_SOURCE = 'dragons-spicychat-diagnostic-extension';
  const QOL_REQUEST_EVENT = 'dragons-spicychat-diagnostic-extension:request';
  const INSPECTOR_SESSION_ID = `sci-${PAGE_ID}`;
  const IDLE_AFTER_MS = 60_000;
  let settings = null;
  let extensionContextInvalidated = false;
  let domObserver = null;
  let domQueue = [];
  let domSamplePatterns = new Set();
  const DOM_DETAIL_SAMPLE_CAP = 16;
  let domStats = makeDomStats();
  let domTimer = null;
  let domBatchStartAt=0,domBatchUrl=null,domBatchTargetMs=500;
  let perfObservers = [];
  let layoutCaptureEpoch = 0;
  const seenPerformanceEntries = {
    resource: new Set(),
    'long-task': new Set(),
    'long-animation-frame': new Set()
  };
  let navigationCaptured = false;
  let lastUserActivityAt = Date.now();
  let userIdle = false;
  let windowFocused = document.hasFocus();
  let idleTimer = null;
  let interactionCaptureInstalled = false;
  let errorCaptureInstalled = false;
  const recentQol = [];
  const activeQolOperations = new Map();
  const completedQolOperations = [];
  const completedQolOperationKeys = new Map();
  const qolTraceSequence = new Map();
  let latestQolHandshake = null;
  let qolPresenceTimer = null;
  const recentQolTelemetryFingerprints = new Map();
  const criticalExportDeliveryKeys = new Map(); // bounded, document-local exact delivery identities
  const localQolTraceGroups=new Map();let localQolTraceGroupSerial=0;
  function localQolTraceGroup(value){
    if(typeof value!=='string'||!value||value==='[REDACTED]')return null;
    if(!localQolTraceGroups.has(value)){
      localQolTraceGroups.set(value,++localQolTraceGroupSerial);
      if(localQolTraceGroups.size>64)localQolTraceGroups.delete(localQolTraceGroups.keys().next().value);
    }
    return localQolTraceGroups.get(value);
  }
  const QOL_TELEMETRY_DEDUPE_MS = 250;
  const QOL_HEARTBEAT_DEDUPE_MS = 60_000;
  const PRESSURE_VISIBLE_MS = 120_000;
  const PRESSURE_HIDDEN_MS = 600_000;
  let pressureTimer = null;
  let lastPressureSampleAt = 0;
  let lastFullPressureSnapshot = null;
  let lastFullPressureAt = 0;
  let lastFullPressureRoute = '';
  const PRESSURE_SAMPLER_VERSION = 3;
  const GENERATION_PRESSURE_CACHE_MAX_AGE_MS = 12000;
  const GENERATION_RENDER_WINDOW_MS = 8_000;
  const GENERATION_FOLLOWUP_MAX_LATENESS_MS = 30_000;
  const pendingGenerationRenders = new Map();
  const hiddenGenerationFollowups = new Map();
  const recentLongTasks = [];
  // Lightweight input/scroll windows: collect frame gaps only while the user
  // actively scrolls, never page text, cursor position, or element selectors.
  let lastPhysicalInput = { ts: 0, kind: null };
  let lastScrollInputAt = 0;
  let activeScrollSample = null;
  const recentMessageDomChanges = [];
  let qolHandshakeRequests = 0;
  let qolTracesSeen = 0;
  let qolHandshakeResponses = 0;
  let qolLastTraceTs = 0;
  let qolTraceCheckSerial = 0;
  const QOL_TRACE_CHECK_DELAY_MS = 8_000;
  // Optional, passive Research Export diagnostics: reuse the existing DOM
  // observer; never inspect message content or install a second observer.
  let researchPhase = 'not-observed';
  let researchPhaseAt = 0;
  let researchLastPhaseEmitAt = 0;
  let researchLastStatusAt = 0;
  let researchNextReadAt = 0;

  function researchContext() {
    if (PAGE_ROLE !== 'qol-research-export') return null;
    return { phase: researchPhase, phaseObservedAt: researchPhaseAt || null,
      lastStatusAt: researchLastStatusAt || null,
      coverage: settings?.captureDom ? 'existing-dom-observer-sampled' : 'dom-capture-disabled',
      attribution: 'progress-phase-proximity-only' };
  }

  function isResearchStatusMutation(m) {
    if (PAGE_ROLE !== 'qol-research-export' || m?.type !== 'childList') return false;
    const target = m.target;
    // The exporter writes textContent directly to its own <pre role=status>.
    // Inspect only this exact element; no ancestor walks or subtree scans.
    return target?.nodeType === Node.ELEMENT_NODE && target.tagName === 'PRE' &&
      target.parentElement?.id === 'ds-bulk-research-panel' && target.getAttribute('role') === 'status';
  }

  function classifyResearchStatus(text) {
    const value = String(text || '').slice(0, 180).toLowerCase();
    if (value.startsWith('finding ') || value.startsWith('scanning ')) return 'discovery';
    if (value.startsWith('conversation ')) return 'conversation-processing';
    if (value.startsWith('rebuilding ') || value.startsWith('reusing ')) return 'checkpoint-reuse';
    if (value.startsWith('saving and verifying ')) return 'archive-save-verify';
    if (value.startsWith('checking download ')) return 'download-permission';
    if (value.startsWith('starting a fresh ')) return 'fresh-start';
    if (value.startsWith('export finished') || value.startsWith('speed export finished')) return 'finished';
    if (value.startsWith('stopped') || value.startsWith('bot scan stopped') || value.startsWith('speed export stopped')) return 'stopped';
    if (value.includes('cancelled')) return 'cancelled';
    return 'other';
  }

  function observeResearchStatus(m) {
    domStats.totalMutations++;
    domStats.qolRelated++;
    domStats.qolOwned++;
    domStats.researchStatusMutations++;
    bump(domStats.patterns, 'qol research export status update [aggregated]');
    bump(domStats.targets, 'pre[role=status]#ds-bulk-research-panel');
    const now = Date.now();
    researchLastStatusAt = now;
    // A long-running export can update this tens of thousands of times.
    // Classify no more than once per second; never capture the log text.
    if (now < researchNextReadAt) return;
    researchNextReadAt = now + 1000;
    const next = classifyResearchStatus(m.target.textContent);
    if (next === researchPhase) return;
    const previous = researchPhase;
    researchPhase = next;
    researchPhaseAt = now;
    // Long exports can switch phase on every conversation. Report at most
    // once per five seconds, except archive/terminal state transitions.
    if (now - researchLastPhaseEmitAt < 5000 &&
        !['archive-save-verify','finished','stopped','cancelled'].includes(next)) return;
    researchLastPhaseEmitAt = now;
    emit({ type:'performance', subtype:'research-export-phase', phase:next,
      previousPhase:previous, observation:'progress-text-classification',
      note:'Progress UI proximity only; not a measured export phase duration.' });
  }

  function interactionPerfContext(at = Date.now()) {
    const scroll = activeScrollSample;
    return {
      inputKind: at - lastPhysicalInput.ts >= -150 && at - lastPhysicalInput.ts <= 1500 ? lastPhysicalInput.kind : null,
      inputAgeMs: at - lastPhysicalInput.ts >= -150 && at - lastPhysicalInput.ts <= 1500 ? Math.max(0, at - lastPhysicalInput.ts) : null,
      scrollBurstId: scroll && at >= scroll.startTs - 250 && at <= scroll.lastTs + 2000 ? scroll.id : null,
      scrollTemporalOverlap: !!(scroll && at >= scroll.startTs - 250 && at <= scroll.lastTs + 2000)
    };
  }

  function finishScrollSample(reason = 'scroll-settled') {
    const s = activeScrollSample;
    if (!s) return;
    activeScrollSample = null;
    if (s.rafId) cancelAnimationFrame(s.rafId);
    if (s.settleTimer) clearTimeout(s.settleTimer);
    if (!settings?.recording || !settings?.capturePerformance || !s.scrollEvents) return;
    emit({ type:'performance', subtype:'scroll-performance-window', scrollBurstId:s.id,
      trigger:s.trigger, reason, humanInputCorrelated:true,
      durationMs:Math.round(Math.max(0, s.lastTs-s.startTs)), scrollEvents:s.scrollEvents,
      sampledFrames:s.frames, framesOver50Ms:s.over50, framesOver100Ms:s.over100,
      worstFrameGapMs:Math.round(s.worstGap*10)/10,
      estimatedMissedFrames:s.missed, nearbyLongTasks:s.longTasks,
      nearbyLongTaskMs:Math.round(s.longTaskMs*10)/10,
      // A scroll burst is a temporal correlation, not proof of causation.
      attribution:{source:'unknown-mixed',confidence:'temporal-correlation',reason:'Frame gaps and Long Tasks overlapped a human-input-correlated scroll window.'}
    });
  }

  function scrollFrameTick(now) {
    const s = activeScrollSample;
    if (!s) return;
    if (s.previousFrameAt) {
      const gap = Math.max(0, now-s.previousFrameAt);
      if (gap > s.worstGap) s.worstGap = gap;
      if (gap > 50) s.over50++;
      if (gap > 100) s.over100++;
      s.missed += Math.max(0, Math.min(120, Math.floor(gap / 16.7) - 1));
    }
    s.previousFrameAt = now;
    s.frames++;
    if (Date.now() - s.lastTs < 420 && s.frames < 300 && Date.now() - s.startTs < 5000 && !document.hidden) {
      s.rafId = requestAnimationFrame(scrollFrameTick);
    } else {
      s.rafId = 0;
      finishScrollSample('scroll-settled');
    }
  }

  function noteScrollActivity() {
    if (!settings?.recording || !settings?.capturePerformance || document.hidden || isQolWorkerPage()) return;
    const now=Date.now();
    // Scripted scrolls cannot be labeled human-caused without recent input.
    if (now - lastScrollInputAt > 750) return;
    let s=activeScrollSample;
    if (!s) {
      s={ id:`scroll-${now.toString(36)}`, startTs:now, lastTs:now,
        trigger:lastPhysicalInput.kind||'unknown', scrollEvents:0, frames:0,
        previousFrameAt:0, worstGap:0, over50:0, over100:0, missed:0,
        longTasks:0, longTaskMs:0, rafId:0, settleTimer:0 };
      activeScrollSample=s;
    }
    s.lastTs=now;
    s.scrollEvents++;
    if (!s.rafId) s.rafId=requestAnimationFrame(scrollFrameTick);
  }

  let lastAutoLagSpikeAt = 0;
  const AUTO_LAG_WINDOW_MS = 10_000;
  const AUTO_LAG_COOLDOWN_MS = 30_000;
  const RESOURCE_TIMING_BUFFER_SIZE = 2000;
  const RESOURCE_TIMING_PROACTIVE_CLEAR_AT = 1500;
  const RESOURCE_TIMING_BUFFER_REPEAT_GUARD_MS = 1_000;
  const STORY_MESSAGE_SELECTOR = 'div.flex-shrink-0.py-0.w-full';
  // Enter lightweight DOM capture before giant chats become pathological. The previous
  // 30k/1k thresholds were too late for the stress-test chat, where browser blocking was
  // already severe well below that point.
  const LARGE_DOM_ELEMENT_THRESHOLD = 20_000;
  const LARGE_DOM_MESSAGE_THRESHOLD = 500;
  const LARGE_DOM_HEAP_THRESHOLD_BYTES = 1_000_000_000;
  const LARGE_LIST_DOM_ELEMENT_THRESHOLD = 12_000;
  const LARGE_MUTATION_BATCH_THRESHOLD = 250;
  // A slow callback blocks the same thread as SpicyChat's renderer. Keep DOM
  // sampling bounded per callback; skipped records are reported as gaps, not 0s.
  const DOM_CALLBACK_MAX_RECORDS = IS_MOBILE_LIGHTWEIGHT ? 80 : 120;
  const DOM_CALLBACK_BUDGET_MS = IS_MOBILE_LIGHTWEIGHT ? 3 : 5;
  const DOM_FAST_MODE_HOLD_MS = 30_000;
  let lastKnownDomElements = 0;
  let lastKnownMountedMessages = 0;
  let lastKnownJsHeapUsedBytes = 0;
  let domFastModeUntil = 0;
  let domSlowObserverUntil = 0;
  let driverProbeCount = 0;
  let lastDriverProbeEmitAt = 0;
  let resourceTimingConfigured = false;
  let resourceTimingBufferFullListenerInstalled = false;
  let resourceTimingBufferFullOccurrences = 0;
  let resourceTimingBufferFullSuppressed = 0;
  let lastResourceTimingBufferFullHandledAt = 0;

  // Inspector self-overhead controls. Normal events are batched to reduce
  // content->service-worker IPC and IndexedDB transaction pressure.
  const EVENT_BATCH_MS = 100;
  const EVENT_BATCH_MAX = 40;
  const EVENT_QUEUE_HARD_LIMIT = 500;
  const SELF_THROTTLE_MS = 30_000;
  const DOM_HIGH_DETAIL_WINDOW_MS = 10_000;
  const HEARTBEAT_SUMMARY_MS = 5 * 60_000;
  const AGGREGATE_FLUSH_MS = 60_000;
  const NETWORK_PENDING_TIMEOUT_MS = 60_000;
  let eventQueue = [];
  let eventBatchTimer = null;
  let selfThrottleUntil = 0;
  let selfThrottleReason = null;
  let eventRateWindowStartedAt = Date.now();
  let eventRateCount = 0;
  let lastSelfThrottleNoticeAt = 0;
  let domHighDetailUntil = 0;
  let manualStateSnapshotUntil = 0;
  const pendingNetwork = new Map();
  const chatDraftBursts = new Map();
  const driverHeartbeatSummary = { scheduler: 0, probe: 0, firstAt: 0, lastAt: 0, lastRole: null, lastPageType: null };
  let driverHeartbeatTimer = null;
  const trackerErrorAggregates = new Map();
  let trackerErrorTimer = null;
  const resourceAggregates = new Map();
  let resourceAggregateTimer = null;
  const workerResourceAggregates = new Map();
  let workerResourceAggregateTimer = null;
  let resourceEntriesSinceClear = 0;
  let resourceTimingProactiveClears = 0;

  // Native settings/Favorites diagnostics v1. Identical in all four capture/export layers.
// Keep technical fields and known resource identities, not arbitrary private strings.
const SCI_NATIVE_SETTINGS = (() => {
  const ID=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
  const PSEUDO=/^\[(?:UUID|ID)-[1-9]\d{0,8}\]$/i;
  const keyName=k=>String(k).replace(/[-_]/g,'').toLowerCase();
  const ident=v=>typeof v==='string'&&(ID.test(v)||PSEUDO.test(v));
  const obj=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
  const safeKey=k=>/^[a-z_][a-z0-9_.-]{0,79}$/i.test(k)&&!['__proto__','prototype','constructor'].includes(k);
  const secret=k=>/(?:authorization|cookie|password|passwd|secret|credential|apikey|searchkey|session|csrf|xsrf|jwt|psid|signature|frontendsign|(?:auth|access|refresh|id|bearer)token)/i.test(keyName(k))||/^(?:token|auth|bearer|key|sign|otp|pin|privatekey|verificationcode)$/.test(keyName(k));
  const personal=k=>/^(?:idtoken|userid|guestuserid|guestid|creatoruserid|owneruserid|accountid|accountuuid|deviceid|visitorid|clientid|anonymousid|anonid|installationid|installid|fingerprintid|email|emailaddress|username|fullname|firstname|lastname|realname|displayname|name|nickname|phone|phonenumber|mobilephone|address|streetaddress|postalcode|zipcode|birthdate|birthday|dateofbirth|dob|age|gender|sex|ip|ipaddress|location|latitude|longitude|payment|billing|creditcard|cardnumber|account|profile|user|owner|creator|contact|userprofile|personalinfo|customer|customerid|subscriberid|memberid|taxid|nationalid|billingaddress|shippingaddress|address1|address2|avatarurl)$/.test(keyName(k));
  const textPrivate=k=>/(?:description|highlights|greeting|personality|scenario|prompt|message(?:text|content)|definition|dialogue|notes|customtext|searchtext|rawbody|fulltext)/i.test(keyName(k));
  const resourceFields=new Set(['likedbot','unlikedbot','likedbots','likedids','characterids','characterid','botid','collectionid','collectionids','ids','userpersonaid','defaultpersonaid','personaid','lorebookid','rulebookid','lastmessageid','messageid','previd','nextid','lastid']);
  const enumFields=new Set(['language','languages','selectedlanguages','locale','locales','selectedtags','tags','theme','colortheme','color','accentcolor','mode','model','inferencemodel','engine','provider','font','fontfamily','fontsize','sort','sortby','order','direction','layout','chatlayout','textalignment','visibility','role','status','errorcode','code','type','state','version','platform','appearance','density','position']);
  const safeEnum=v=>typeof v==='string'&&v.length<=128&&/^[\p{L}\p{N} _./:+#-]+$/u.test(v)&&!/\b(?:bearer|basic)\s|eyJ[A-Za-z0-9_-]+\.|sct_install_|(?:\d[ .-]?){8,}|https?:\/\/|[A-Za-z0-9+_=-]{40,}/i.test(v);
  const safeCount=v=>Number.isSafeInteger(v)&&v>=0&&v<=1e9;
  // Public search credentials are not account credentials. Pin the user-confirmed
  // public scoped key by SHA-256, not by its raw value; unknown/rotated keys fail closed.
  const SEARCH_ORIGIN='https://ts-lb.nd-api.com';
  const SEARCH_KEY_SHA='25bbf7352cb4677b9f8a85b38b60b078d9c9cf3295963532dfd86344a8a4e14f';
  let matchedPublicKey=null;
  function sha256Ascii(s){
    // Input here is bounded ASCII base64. Standard SHA-256, no asynchronous capture.
    const K=[0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2];
    const H=[0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19];
    const bytes=Array.from(s,c=>c.charCodeAt(0));bytes.push(128);while(bytes.length%64!==56)bytes.push(0);bytes.push(0,0,0,0,(s.length*8)>>>24,(s.length*8)>>>16&255,(s.length*8)>>>8&255,(s.length*8)&255);
    const R=(x,n)=>(x>>>n)|(x<<(32-n));
    for(let o=0;o<bytes.length;o+=64){const w=new Int32Array(64);for(let i=0;i<16;i++){const j=o+i*4;w[i]=(bytes[j]<<24)|(bytes[j+1]<<16)|(bytes[j+2]<<8)|bytes[j+3];}for(let i=16;i<64;i++){const x=w[i-15],y=w[i-2];w[i]=w[i-16]+(R(x,7)^R(x,18)^(x>>>3))+w[i-7]+(R(y,17)^R(y,19)^(y>>>10));}let [a,b,c,d,e,f,g,h]=H;for(let i=0;i<64;i++){const t1=(h+(R(e,6)^R(e,11)^R(e,25))+((e&f)^(~e&g))+K[i]+w[i])|0,t2=((R(a,2)^R(a,13)^R(a,22))+((a&b)^(a&c)^(b&c)))|0;h=g;g=f;f=e;e=(d+t1)|0;d=c;c=b;b=a;a=(t1+t2)|0;}[a,b,c,d,e,f,g,h].forEach((v,i)=>H[i]=(H[i]+v)|0);}
    return H.map(v=>(v>>>0).toString(16).padStart(8,'0')).join('');
  }
  function searchUrl(u){return u.origin===SEARCH_ORIGIN&&!u.username&&!u.password&&/^\/multi_search\/?$/.test(u.pathname);}
  function publicSearchKey(u,k,v){if(!searchUrl(u)||String(k).toLowerCase()!=='x-typesense-api-key'||typeof v!=='string'||!/^[A-Za-z0-9+/=]{184}$/.test(v))return false;if(v===matchedPublicKey)return true;if(sha256Ascii(v)!==SEARCH_KEY_SHA)return false;matchedPublicKey=v;return true;}
  // Only typed metrics, never session IDs or raw tokens. This also protects against
  // a malicious string or object placed under a normally harmless counter name.
  function technicalMetric(k,v){const n=keyName(k);if(n==='invalidtokenattribution')return obj(v)&&Object.keys(v).length<=16&&Object.entries(v).every(([k,x])=>['qol','spicychat-native','unknown-mixed','other-extension','third-party','inspector-self','test-driver','browser','unknown','native'].includes(k)&&safeCount(x));if(n==='invalidtoken401s')return safeCount(v);return /^(?:sessioncount|sessions|sessiondurationms|sessionwallms|currentsessionwallms|cumulativesessionwallms|sessionelapsedms|sessionstartat|sessionstartedat|sessionendedat|sessionerrors|sessionretries|sessionmessages|sessionpages|authinvalidtoken|authinvalidtokencount|tokenexpired|tokenexpiryms|tokenexpiresat)$/.test(n)&&(typeof v==='boolean'||(typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=1e15));}
  const SEARCH_FIELDS=new Set('query_by include_fields exclude_fields highlight_fields highlight_full_fields facet_by sort_by collection group_by group_limit text_match_type prefix infix typo_tokens_threshold drop_tokens_threshold num_typos filter_curated_hits facet_strategy exhaustive_search enable_highlight_v1 search_cutoff_ms max_facet_values page per_page limit offset use_cache search_time_ms search_cutoff found out_of count searchCount resultCount requestedCharacterIds filterPresent filterClauseNames text_match text_match_info vector_distance geo_distance_meters matched_tokens field field_name value count total_values min max avg sum'.split(' '));
  const SEARCH_STRUCT=new Set('searches results hits document facet_counts counts stats request_params text_match_info highlight highlights filterClauseNames features features_with_sfw_lorebooks tags items'.split(' '));
  const SEARCH_DOC=new Set('character_id id application_ids avatar_is_blurred avatar_is_nsfw avatar_url createdAt updatedAt definition_visible features features_with_sfw_lorebooks group_addable group_size_category has_lorebooks has_sfw_lorebooks has_private_lorebook has_rulebook is_nsfw lora_status name num_messages num_messages_24h rating_score rating_count tags title token_count type visibility language sub_characters_count definition_size_category voice_id'.split(' '));
  const SEARCH_FILTER_FIELDS=new Set('character_id application_ids tags features features_with_sfw_lorebooks group_size_category definition_size_category language visibility type is_nsfw avatar_is_nsfw avatar_is_blurred definition_visible has_lorebooks has_sfw_lorebooks has_private_lorebook has_rulebook group_addable lora_status num_messages num_messages_24h rating_score rating_count token_count createdAt sub_characters_count'.split(' '));
  function safeSearchString(v){return typeof v==='string'&&v.length<=2048&&/^[\p{L}\p{N} _.,:/+*#()\[\]<>=!`|&-]*$/u.test(v)&&!/(?:\b(?:Bearer|Basic)\s|eyJ[A-Za-z0-9_-]+\.|sct_install_|\bkp:|https?:\/\/|(?:\d[ .-]?){8,})/i.test(v);}
  function splitFilter(v){
    const parts=[];let start=0,quoted=false,brackets=0;
    for(let i=0;i<v.length;i++){const c=v[i];if(c==='`'){quoted=!quoted;continue;}if(quoted)continue;if(c==='[')brackets++;else if(c===']'){if(--brackets<0)return null;}else if(c==='('||c===')'||c==='|'&&v[i+1]==='|')return null;else if(c==='&'&&v[i+1]==='&'&&brackets===0){parts.push(v.slice(start,i).trim());start=i+2;i++;if(parts.length>=100)return null;}}
    if(quoted||brackets)return null;parts.push(v.slice(start).trim());return parts;
  }
  function safeFilter(v){
    if(typeof v!=='string')return meta(v,'invalid-filter');if(v.length>300000)return {sizeLimited:true,chars:v.length};
    // Do not split quoted or nested expressions into apparently complete clauses.
    // Keep the precise safe filter only when every field and value is reviewed.
    if(v.includes('[REDACTED]'))return '[REDACTED]';
    const clauses=splitFilter(v);if(!clauses)return '[REDACTED]';
    for(const clause of clauses){const m=/^\s*([a-zA-Z_][\w]*)\s*:\s*(.*?)\s*$/.exec(clause);if(!m||!SEARCH_FILTER_FIELDS.has(m[1]))return '[REDACTED]';const val=m[2];if(!/^[\p{L}\p{N} _.,/!<>=`\[\]-]*$/u.test(val)||/@|\b(?:bearer|password|token|secret|credential)\b|eyJ[A-Za-z0-9_-]+\.|sct_install_/i.test(val))return '[REDACTED]';if(['character_id','application_ids'].includes(m[1])){const ids=val.replace(/^[!= ]*/,'').replace(/^\[|\]$/g,'').split(',').map(x=>x.trim().replace(/^`|`$/g,''));if(!ids.every(ident))return '[REDACTED]';}else if(!/^(?:num_messages(?:_24h)?|rating_score|rating_count|token_count|createdAt|sub_characters_count)$/.test(m[1])&&/(?:\d[ .-]?){8,}/.test(val))return '[REDACTED]';}
    return v;
  }
  function searchProject(value){
    if(value==null)return value;if(typeof value==='string'){try{value=JSON.parse(value);}catch(_){return meta(value,'unparsed-search-body');}}
    if(!obj(value))return meta(value,'unexpected-search-body');let remaining=40000;
    function visit(v,k='',depth=0){
      if(depth>12||remaining--<=0)return {sizeLimited:true};
      if(secret(k)||personal(k)&&!['name','avatar_url'].includes(k))return v==='[REDACTED]'?v:obj(v)&&v.redacted===true?legacyMeta(v):meta(v,'private-field');
      if(v==null||typeof v==='boolean'||typeof v==='number'&&Number.isFinite(v))return v;
      if(typeof v==='string'){
        if(/^\[REDACTED(?:_[A-Z]+)?\]$/.test(v))return v;
        if(k==='q')return v==='*'||v===''?v:meta(v,'search-text');
        if(k==='filter_by')return safeFilter(v);
        if(['character_id','application_ids','id','voice_id'].includes(k)&&ident(v))return v;
        if(k==='avatar_url'){try{const u=new URL(v);if(u.origin==='https://cdn.nd-api.com'&&!u.username&&!u.password&&!u.hash&&/^\/avatars\/[0-9a-f-]{36}\.(?:png|jpg|jpeg|webp)$/i.test(u.pathname)&&[...u.searchParams].every(([a,b])=>a==='class'&&/^image\d{1,4}x\d{1,4}$/.test(b)))return v;}catch(_){}return meta(v,'unclassified-url');}
        if((SEARCH_FIELDS.has(k)||SEARCH_DOC.has(k)||k==='filterClauseNames')&&safeSearchString(v))return v;
        return meta(v,'unclassified-search-text');
      }
      if(Array.isArray(v)){const cap=k==='hits'?500:k==='searches'||k==='results'?100:5000;const items=[];for(let i=0;i<v.length&&i<cap&&remaining>0;i++)items.push(visit(v[i],k,depth+1));return items.length===v.length?items:{sizeLimited:true,count:v.length,items};}
      if(!obj(v))return meta(v,'unsupported-search-value');
      if(v.redacted===true)return legacyMeta(v);
      if(v.__duplicate_body__===true)return {__duplicate_body__:true,...(typeof v.fingerprint==='string'&&/^fnv1a(?:32:|-)[0-9a-f]{8}(?:-\d{1,12})?$/.test(v.fingerprint)?{fingerprint:v.fingerprint}:{})};
      if(v.sizeLimited===true){const out={sizeLimited:true};if(safeCount(v.count))out.count=v.count;if(safeCount(v.chars))out.chars=v.chars;if(Array.isArray(v.items))out.items=visit(v.items,k,depth+1);return out;}
      const out={};let fields=0;
      for(const [key,x] of Object.entries(v)){if(fields++>=512||remaining<=0){out.__sizeLimited__=true;break;}if(!safeKey(key)){out.__privateKeysOmitted__=true;continue;}
        if(key==='_inspectorPrivacy'){if(x?.policy==='typesense-metadata-only'&&x.redacted===true)out[key]={redacted:true,policy:x.policy,...(x.parseFailed===true?{parseFailed:true}:{})};continue;}
        if(key==='filter_by'){
          out[key]=typeof x==='string'?safeFilter(x):visit(x,key,depth+1);
          const match=typeof x==='string'?/character_id:\s*[!=]?\[([^\]]*)\]/i.exec(x):null;
          if(match)out.requestedCharacterIds=(match[1].match(/\b[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}\b/gi)||[]).length;
          if(typeof x==='string'&&x.length<=300000&&out[key]==='[REDACTED]'&&!x.includes('[REDACTED]')){
            const clauses=splitFilter(x);const evidence=[];
            if(clauses)for(const clause of clauses){const field=/^\s*([A-Za-z][\w]{0,79})\s*:/.exec(clause)?.[1];if(!field)continue;const safe=safeFilter(clause);evidence.push({field,value:typeof safe==='string'?safe:'[REDACTED]'});}
            if(evidence.length)out.filterClauseEvidence=evidence;
          }
          continue;
        }
        // Preserve public hit metadata, but do not leak arbitrary highlights or
        // private creator/account values via nested unreviewed documents.
        if(key==='highlight'||key==='highlights'){out[key]=obj(x)&&x.redacted===true?legacyMeta(x):meta(x,'search-highlight');continue;}
        if(key==='filterClauseEvidence'&&Array.isArray(x)){out[key]=x.slice(0,100).filter(c=>obj(c)&&/^[A-Za-z][\w]{0,79}$/.test(c.field||'')).map(c=>({field:c.field,value:typeof c.value==='string'&&c.value.startsWith(c.field+':')?safeFilter(c.value):'[REDACTED]'}));continue;}
        if(key==='request_params'||SEARCH_STRUCT.has(key)||SEARCH_FIELDS.has(key)||SEARCH_DOC.has(key)||key==='q'||key==='__sizeLimited__'||key==='__privateKeysOmitted__'||secret(key)||personal(key))out[key]=visit(x,key,depth+1);
        else if(x==null||typeof x==='boolean'||typeof x==='number')out[key]=visit(x,key,depth+1);
        else out[key]=obj(x)&&x.redacted===true?legacyMeta(x):meta(x,'unclassified-search-field');
      }
      return out;
    }
    return visit(value);
  }
  function route(url){
    try{const u=new URL(String(url||''));if(searchUrl(u))return 'typesense';if(u.origin!=='https://prod.nd-api.com'||u.username||u.password)return null;
      const path=decodeURIComponent(u.pathname).replace(/\/$/,'');
      if(/^\/(?:v2\/)?users\/settings$/.test(path))return 'settings';
      if(path==='/users/favorites/characters/check')return 'favorites-check';
      if(path==='/users/favorites/characters')return 'favorites-list';
      if(/^\/users\/favorite-collections(?:\/(?:[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}|\[(?:UUID|ID)-[1-9]\d{0,8}\]))?(?:\/characters)?$/i.test(path))return 'collections';
    }catch(_){}return null;
  }
  function meta(v,kind){const out={redacted:true,kind};if(typeof v==='string')out.chars=v.length;else if(Array.isArray(v))out.count=v.length;return out;}
  function legacyMeta(v){const out={redacted:true};if(typeof v.kind==='string'&&/^[a-z][a-z0-9-]{0,60}$/.test(v.kind))out.kind=v.kind;for(const k of ['chars','count','keyCount'])if(safeCount(v[k]))out[k]=v[k];if(typeof v.fingerprint==='string'&&/^fnv1a(?:32:|-)[0-9a-f]{8}(?:-\d{1,12})?$/.test(v.fingerprint))out.fingerprint=v.fingerprint;return out;}
  function project(value,kind){
    if(kind==='typesense')return searchProject(value);
    if(value==null)return value;
    if(typeof value==='string'){try{value=JSON.parse(value);}catch(_){return meta(value,'unparsed-settings-body');}}
    if(!obj(value)&&!Array.isArray(value))return meta(value,'unexpected-settings-body');
    // A bounded body budget, not a privacy redaction. A shortened list is never
    // presented as an exact list. Existing historical redaction stays explicit.
    let remaining=16000;
    function visit(v,k='',depth=0,context='root'){
      const n=keyName(k);
      if(depth>8||remaining--<=0)return {sizeLimited:true};
      if(/^(?:sessioncount|sessions|sessiondurationms|sessionwallms|cumulativesessionwallms)$/.test(n)&&typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=1e12)return v;
      if(secret(k)||personal(k)||textPrivate(k)){
        if(v==='[REDACTED]')return v;
        if(obj(v)&&v.redacted===true){const out=legacyMeta(v);delete out.fingerprint;return out;}
        return meta(v,'private-field');
      }
      if(v==null||typeof v==='boolean'||(typeof v==='number'&&Number.isFinite(v)))return v;
      if(typeof v==='string'){
        if(/^\[REDACTED(?:_[A-Z]+)?\]$/.test(v))return v;
        if(((resourceFields.has(n)&&(n!=='ids'||kind==='favorites-check'||context==='resource'))||(['id','data','items','characters','collections',''].includes(n)&&context==='resource')||(['lastkey','cursor','before','after'].includes(n)))&&ident(v))return v;
        if(enumFields.has(n)&&safeEnum(v))return v;
        return meta(v,'unclassified-text');
      }
      if(Array.isArray(v)){
        const cap=resourceFields.has(n)?5000:2000;const items=[];
        for(let i=0;i<v.length&&i<cap&&remaining>0;i++)items.push(visit(v[i],k,depth+1,kind==='collections'||kind==='favorites-list'?'resource':context));
        return items.length===v.length?items:{sizeLimited:true,count:v.length,items};
      }
      if(!obj(v))return {redacted:true,kind:'unsupported-value'};
      if(v.__duplicate_body__===true){const out={__duplicate_body__:true};if(typeof v.fingerprint==='string'&&/^fnv1a(?:32:|-)[0-9a-f]{8}(?:-\d{1,12})?$/.test(v.fingerprint))out.fingerprint=v.fingerprint;return out;}
      if(v.redacted===true)return legacyMeta(v);
      if(v.__truncated__===true)return {sizeLimited:true,legacyTruncation:true};
      if(v.sizeLimited===true){const out={sizeLimited:true};if(safeCount(v.count))out.count=v.count;if(Array.isArray(v.items)){const items=[];for(const x of v.items){if(remaining<=0||items.length>=5000)break;items.push(visit(x,k,depth+1,context));}out.items=items;}if(v.legacyTruncation===true)out.legacyTruncation=true;return out;}
      const out={};let fields=0;
      for(const [field,item] of Object.entries(v)){
        if(fields++>=256||remaining<=0){out.__sizeLimited__=true;break;}
        if(!safeKey(field)){out.__privateKeysOmitted__=true;continue;}
        if(field==='_inspectorPrivacy'){
          // Keep only recognized legacy metadata. Never imply old values were recovered.
          if(item?.redacted===true&&item.policy==='user-settings-metadata-only')out[field]={redacted:true,policy:item.policy,...(safeCount(item.keyCount)?{keyCount:item.keyCount}:{})};
          continue;
        }
        if(field==='__sizeLimited__'){if(item===true)out[field]=true;continue;}
        const childContext=kind==='collections'||kind==='favorites-list'?((field==='data'||field==='items'||field==='collections'||field==='characters')?'resource':context):context;
        out[field]=visit(item,field,depth+1,childContext);
      }
      return out;
    }
    // Error responses can contain arbitrary free text; same restrictive string rules.
    return visit(value,'',0,(kind==='collections'||kind==='favorites-list')?'resource':'root');
  }
  function sanitizeEvent(event,sanitize){
    if(event?.type!=='network')return sanitize(event);
    const kind=route(event.finalUrl||event.responseUrl||event.requestedUrl||event.url);
    if(!kind)return sanitize(event);
    const {body,requestBody,signals,...rest}=event;
    const safe=sanitize(rest);
    if(Object.hasOwn(event,'body'))safe.body=project(body,kind);
    if(Object.hasOwn(event,'requestBody'))safe.requestBody=project(requestBody,kind);
    // Legacy signal lists can duplicate unfiltered values. The retained bodies
    // themselves are the source of technical evidence for these endpoints.
    return safe;
  }
  function count(v){return Array.isArray(v)?v.length:safeCount(v?.count)?v.count:null;}
  function pagination(url,key,value){
    if(searchUrl(url))return publicSearchKey(url,key,value)||(key==='use_cache'&&/^(?:true|false|0|1)$/.test(value));
    if(url.origin!=='https://prod.nd-api.com'||url.username||url.password)return false;
    if(!/^\/(?:v2\/)?(?:users\/(?:favorites\/characters|favorite-collections)(?:\/|$)|characters(?:\/|$)|conversations(?:\/|$)|lorebooks(?:\/|$)|rulebooks(?:\/|$))/.test(url.pathname))return false;
    if(/^(?:page|limit|offset|per_page|page_size|pageSize|skip|count|size)$/.test(key))return /^\d{1,8}$/.test(value);
    if(/^(?:before|after|last_id|next_id|lastId|nextId|cursor)$/.test(key))return ident(value);
    return false;
  }
  function technicalArray(k,v){const n=keyName(k);if(!['tags','selectedtags','translatedlanguages','languages','selectedlanguages','features','featureswithsfwlorebooks','reportstype'].includes(n))return null;const capped=obj(v)&&v.sizeLimited===true&&safeCount(v.count)&&Array.isArray(v.items)&&v.count>=v.items.length;const source=capped?v.items:v;if(!Array.isArray(source))return null;const items=source.slice(0,5000).map(x=>safeEnum(x)?x:typeof x==='number'&&Number.isFinite(x)?x:'[REDACTED]');return capped||items.length!==source.length?{sizeLimited:true,count:capped?v.count:source.length,items}:items;}
  // Token quantities and context limits are metrics, not authentication tokens.
  function tokenMetrics(v){const out={};if(!obj(v))return out;for(const k of ['token_count','tokenCount','num_tokens','prompt_tokens','completion_tokens','total_tokens','input_tokens','output_tokens','cached_tokens','context_length','context_limit','context_tokens','max_context_tokens','max_input_tokens','max_output_tokens','max_new_tokens'])if(safeCount(v[k]))out[k]=v[k];return out;}
  function generationMetrics(v){const out=tokenMetrics(v);if(obj(v?.usage)){const usage=tokenMetrics(v.usage);if(Object.keys(usage).length)out.usage=usage;}return out;}
  return Object.freeze({route,project,sanitizeEvent,count,pagination,technicalMetric,publicSearchKey,technicalArray,tokenMetrics,generationMetrics});
})();

const PRIVATE_IDENTIFIER_KEY_RE = /^(?:x)?(?:guestuserid|guestid|userid|visitorid|deviceid|clientid|anonymousid|anonid|installationid|installid|fingerprintid)$/;
  function isPrivateIdentifierKey(k) { return PRIVATE_IDENTIFIER_KEY_RE.test(String(k || '').replace(/[-_]/g, '').toLowerCase()); }
  const PRIVATE_IDENTIFIER_VALUE_RE = /((?:[\"']?(?:x[-_])?(?:guest[-_]?user[-_]?id|guest[-_]?id|user[-_]?id|visitor[-_]?id|device[-_]?id|client[-_]?id|anon(?:ymous)?[-_]?id|install(?:ation)?[-_]?id|fingerprint[-_]?id)[\"']?)\s*[:=]\s*[\"']?)([A-Za-z0-9._~+/=-]+)/gi;
  const SECRET_KEY_RE = /(authorization|cookie|set-cookie|password|passwd|secret|access[_-]?token|refresh[_-]?token|id[_-]?token|session|jwt|csrf|xsrf|api[_-]?key|client[_-]?secret|p?_?psid|credential)/i;
  function isSecretKey(k) {
    if (/^(?:typesenseSearchKey|x-typesense-api-key|authInvalidToken)$/i.test(String(k || ''))) return true;
  if (/^(?:token|authtoken|bearertoken|auth|bearer|frontendsign|signature|signingkey|privatekey|otp|verificationcode|accountid|accountuuid|email|emailaddress|phonenumber|passwordconfirmation)$/i.test(String(k||'').replace(/[-_]/g,''))) return true;
    return SECRET_KEY_RE.test(k) || isPrivateIdentifierKey(k);
  }
  const JWT_RE = /\beyJ[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}\b/g;
  const BEARER_RE = /\bBearer\s+[A-Za-z0-9._~+/=-]{10,}/gi;
  const PSID_VALUE_RE = /\b(psid)([:=])([A-Za-z0-9_-]{8,})/gi;
  const URLENC_SECRET_RE = /(^|[?&])(refresh_token|access_token|id_token|token|password|client_secret|session|jwt|api_key|apikey|frontend_sign|p?_?psid)=([^&#]*)/gi;


// Query values and URL fragments can contain analytics IDs and page titles.
// Keep only bounded parameter names and explicit non-sensitive worker flags.
const INSPECTOR_SAFE_WORKER_QUERY = new Set([
  'dsQolRecommendationWorker','dsQolBotStatusWorker','dsQuickDislike',
  'dsQolLorebookClone','dsQolWorkerLight','dsListingRefill',
  'dsQolBotBackupWorker','dsQolLorebookBackupWorker','dsQolLorebookExport','dsQolListingRefillWorker','dsListFill','dsQuickLessLike','dsQolQuickDislikeWorker','dsQolQuickLessLikeWorker','dsQolPersonaRefresh'
]);
function inspectorSafeUrl(value) {
  const source = String(value || '');
  if (!source || (!source.includes('?') && !source.includes('#') && !/^https?:\/\/[^/]*@/i.test(source) && !/^https?:\/\/[^/]+\/[^?#]*(?:[0-9a-f]{20,}|[0-9]{8,}|@)/i.test(source))) return source;
  try {
    const absolute = /^https?:\/\//i.test(source);
    const url = new URL(source, 'https://spicychat.ai');
    const query = [];
    const seen = new Set();
    for (const [name, originalValue] of url.searchParams) {
      if (query.length >= 24) break;
      const key = /^[a-z][a-z0-9_.-]{0,48}$/i.test(name) ? name : 'parameter';
      if (seen.has(key)) continue;
      seen.add(key);
      const safeValue = (INSPECTOR_SAFE_WORKER_QUERY.has(key) && /^[01]$/.test(originalValue)) || (absolute && SCI_NATIVE_SETTINGS.pagination(url,key,originalValue))
        ? originalValue : '[REDACTED]';
      query.push(`${key}=${safeValue==='[REDACTED]'?safeValue:encodeURIComponent(safeValue)}`);
    }
    let path = url.pathname;
    if (absolute && !/(?:^|\.)(?:spicychat\.ai|nd-api\.com)$/i.test(url.hostname)) {
      path = path.split('/').map(segment => /^(?:[0-9a-f]{20,}|[0-9]{8,}|[^/]+@[^/]+)$/i.test(segment) ? ':id' : segment).join('/');
    }
    const prefix = absolute ? url.origin + path : source.startsWith('?') ? '' : path;
    return prefix + (query.length ? '?' + query.join('&') : url.search ? '?[REDACTED]' : '')
      + (url.hash ? '#[REDACTED_FRAGMENT]' : '');
  } catch (_) { return source.split(/[?#]/, 1)[0] + (source.includes('?') ? '?[REDACTED]' : '') + (source.includes('#') ? '#[REDACTED_FRAGMENT]' : ''); }
}
function inspectorRedactUrlsInText(value) {
  if (typeof value !== 'string') return value;
  // Trailing punctuation is not part of a URL in a diagnostic error message.
  const safe = value.replace(/https?:\/\/[^\s<>'"\\]+/gi, raw => {
    const match = /([),.;}]+)$/.exec(raw);
    const suffix = match ? match[1] : '';
    return inspectorSafeUrl(suffix ? raw.slice(0, -suffix.length) : raw) + suffix;
  });
  return /^[/?#]/.test(safe) && (safe.includes('?') || safe.includes('#'))
    ? inspectorSafeUrl(safe) : safe;
}

  function redactString(s) {
    if (typeof s !== 'string') return s;
    return inspectorRedactUrlsInText(s.replace(/sct_install_[A-Za-z0-9_-]{43}/g,'[REDACTED_SCT_INSTALLATION]').replace(JWT_RE, '[REDACTED_JWT]').replace(BEARER_RE, 'Bearer [REDACTED]').replace(URLENC_SECRET_RE, (m, p, k) => `${p}${k}=[REDACTED]`).replace(PSID_VALUE_RE, (m, key, sep) => `${key}${sep}[REDACTED]`).replace(PRIVATE_IDENTIFIER_VALUE_RE, (m, prefix) => `${prefix}[REDACTED]`));
  }

  function isSpicyChatCoreHost(hostname) {
    const h = String(hostname || '').toLowerCase();
    return h === 'spicychat.ai' || h.endsWith('.spicychat.ai') || h === 'nd-api.com' || h.endsWith('.nd-api.com');
  }
  function isLikelyNonCriticalTracker(url) {
    try {
      const h = new URL(url, location.href).hostname.toLowerCase();
      return /(?:cloudflareinsights|tapfiliate|googletagmanager|google-analytics|facebook|trackjs|announcekit|logr-ingest)/i.test(h);
    } catch (_) { return false; }
  }

  function sanitize(value, depth = 0) {
    if (depth > 9) return '[MAX_DEPTH]';
    if (value == null || ['number','boolean'].includes(typeof value)) return value;
    if (typeof value === 'string') return redactString(value);
    if (Array.isArray(value)) return value.slice(0, 600).map(v => sanitize(v, depth + 1));
    if (typeof value === 'object') {
      const out = {};
      for (const [k, v] of Object.entries(value).slice(0, 1200)) if(!/sct_install_[A-Za-z0-9_-]{43}/.test(k)) out[k] = isSecretKey(k) && !SCI_NATIVE_SETTINGS.technicalMetric(k,v) ? '[REDACTED]' : (/^(?:locationHash|urlHash|fragment)$/i.test(k) || (k==='hash' && typeof v==='string' && v.startsWith('#'))) ? '[REDACTED_FRAGMENT]' : /^(?:search|queryString)$/i.test(k) && typeof v === 'string' ? inspectorSafeUrl(v) : sanitize(v, depth + 1);
      return out;
    }
    return String(value);
  }

  const QOL_PRIVATE_FIELD_RE = /^(?:content|keywords|chatText|messageText|message|prompt|personaText|personaDescription|oocText|definition|scenario|exampleDialogue|requestBody|responseBody|rawBody|html|fullText)$/i;
  function traceFingerprint(value) {
    let text = '';
    try { text = typeof value === 'string' ? value : JSON.stringify(value); } catch (_) { text = String(value ?? ''); }
    let hash = 0x811c9dc5;
    for (let i = 0; i < text.length; i++) { hash ^= text.charCodeAt(i); hash = Math.imul(hash, 0x01000193); }
    return `fnv1a32:${(hash >>> 0).toString(16).padStart(8, '0')}`;
  }
  function privateTraceSummary(value) {
    let text = '';
    try { text = typeof value === 'string' ? value : JSON.stringify(value); } catch (_) { text = String(value ?? ''); }
    const out = { redacted: true, chars: text.length, fingerprint: traceFingerprint(value) };
    if (Array.isArray(value)) out.count = value.length;
    return out;
  }
  // Route-scope identities are local ordinals, never raw QoL document strings.
  const qolRouteDocuments=new Map();
  function qolRouteDocumentGroup(value){
    if(!qolRouteDocuments.has(value)){
      if(qolRouteDocuments.size>=16)return null;
      qolRouteDocuments.set(value,qolRouteDocuments.size+1);
    }
    return qolRouteDocuments.get(value);
  }
  function dislikeHelperProfile(){
    try{const u=new URL(location.href),p=u.searchParams,m=/^\/chat\/([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})\/?$/i.exec(u.pathname);
      if(p.get('dsQuickDislike')!=='1')return null;
      return m&&p.get('dsQuickBotId')?.toLowerCase()===m[1].toLowerCase()&&!!p.get('dsQuickJobId')?'exact-job-route-candidate':'dislike-flag-only';
    }catch(_){return null;}
  }
  function sanitizeQolTrace(value, depth = 0) {
    if (depth > 7) return '[MAX_DEPTH]';
    if (value == null || typeof value === 'number' || typeof value === 'boolean') return value;
    if (typeof value === 'string') return redactString(value).slice(0, 2000);
    if (Array.isArray(value)) return value.slice(0, 200).map(v => sanitizeQolTrace(v, depth + 1));
    if (typeof value === 'object') {
      const out = {};
      for (const [k, v] of Object.entries(value).slice(0, 400)) {
        // Preserve typed Chat Export timing evidence without retaining any
        // session identifier or relaxing the generic session privacy rule.
        if(k==='cumulativeSessionWallMs') {if(typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=1e12)out.cumulativeExportWallMs=v;}
        else if(k==='currentSessionTimings') {
          if(v&&typeof v==='object'&&!Array.isArray(v)){
            const t={};for(const f of ['cachedMessagesReused','newlyRetrievedMessages','currentRetrievalMs','currentVerificationMs','currentRestoreMs','currentRunMs'])if(typeof v[f]==='number'&&Number.isFinite(v[f])&&v[f]>=0&&v[f]<=1e12)t[f]=v[f];
            if(Object.keys(t).length)out.currentExportTimings=t;
          }
        }
        else if (isSecretKey(k) && !SCI_NATIVE_SETTINGS.technicalMetric(k,v)) out[k] = '[REDACTED]';
        else if (k==='routePerformanceScope') {let reason=null,detail=null;out[k]=globalThis.SCIQolScope?.routeScope(v,qolRouteDocumentGroup,(r,d)=>{reason=r;detail=d;})??null;if(out[k]===null){out.routePerformanceRejection=reason||'scope-unavailable';if(detail)out.routePerformanceRejectionDetail=detail;}}
        else if(k==='routePerformanceRejection'||k==='routePerformanceRejectionDetail') continue; // receiver-generated reason only
        else if (QOL_PRIVATE_FIELD_RE.test(k)) out[k] = privateTraceSummary(v);
        else out[k] = sanitizeQolTrace(v, depth + 1);
      }
      return out;
    }
    return String(value).slice(0, 500);
  }
  function storageEntrySummary(key, value) {
    let text = '';
    try { text = typeof value === 'string' ? value : JSON.stringify(value); } catch (_) { text = String(value ?? ''); }
    return {
      key: String(key || '').slice(0, 240),
      chars: text.length,
      approxBytes: text.length * 2,
      type: value === null ? 'null' : Array.isArray(value) ? 'array' : typeof value,
      fingerprint: traceFingerprint(value)
    };
  }

  function summarizeStorageObject(value, includeSafeValues = false) {
    let objectValue = value;
    if (typeof objectValue === 'string') {
      try { objectValue = JSON.parse(objectValue); } catch (_) { objectValue = null; }
    }
    if (!objectValue || typeof objectValue !== 'object' || Array.isArray(objectValue)) {
      const text = typeof value === 'string' ? value : '';
      return { keyCount: 0, totalApproxBytes: text.length * 2, unavailableOrRedacted: true };
    }
    const rows = [];
    let totalApproxBytes = 0;
    const safeValues = {};
    const safeKeyRe = /^(?:isPartner_|avatar_generator_model_|chat_language$|auto_memory_enabled$|iconify-count$)/i;
    for (const [key, item] of Object.entries(objectValue)) {
      const row = storageEntrySummary(key, item);
      totalApproxBytes += row.approxBytes;
      rows.push(row);
      if (includeSafeValues && safeKeyRe.test(key) && row.chars <= 120 && (typeof item === 'string' || typeof item === 'boolean' || typeof item === 'number')) {
        safeValues[String(key).slice(0, 240)] = item;
      }
    }
    rows.sort((a,b) => b.approxBytes - a.approxBytes);
    const out = {
      keyCount: rows.length,
      totalApproxBytes,
      largestKeys: rows.slice(0, 20),
      keyMetadata: rows.slice(0, 120)
    };
    if (includeSafeValues && Object.keys(safeValues).length) out.manualSafeValues = safeValues;
    return out;
  }

  function summarizeWebStorage(storage, includeSafeValues = false) {
    const rows = [];
    const safeValues = {};
    let totalApproxBytes = 0;
    const safeKeyRe = /^(?:isPartner_|avatar_generator_model_|chat_language$|auto_memory_enabled$|iconify-count$)/i;
    try {
      for (let i = 0; i < storage.length; i++) {
        const key = storage.key(i);
        if (key == null) continue;
        let value = '';
        try { value = storage.getItem(key) ?? ''; } catch (_) { value = ''; }
        const row = storageEntrySummary(key, value);
        totalApproxBytes += row.approxBytes;
        rows.push(row);
        if (includeSafeValues && safeKeyRe.test(key) && row.chars <= 120) safeValues[String(key).slice(0, 240)] = value;
      }
    } catch (_) {}
    rows.sort((a,b) => b.approxBytes - a.approxBytes);
    const out = {
      keyCount: rows.length,
      totalApproxBytes,
      largestKeys: rows.slice(0, 20),
      keyMetadata: rows.slice(0, 120)
    };
    if (includeSafeValues && Object.keys(safeValues).length) out.manualSafeValues = safeValues;
    return out;
  }

  async function captureLightweightStateSnapshot(reason = 'automatic', pinned = false, manual = false) {
    const locationInfo = {
      href: redactString(location.href),
      origin: location.origin,
      pathname: location.pathname,
      search: redactString(location.search),
      hash: redactString(location.hash)
    };
    let indexedDbDatabases = [];
    try {
      if (indexedDB?.databases) {
        const dbs = await indexedDB.databases();
        indexedDbDatabases = (dbs || []).slice(0, 80).map(x => ({ name: String(x?.name || '').slice(0, 160), version: Number(x?.version) || null }));
      }
    } catch (_) {}
    emit({
      type: 'state', subtype: 'snapshot', pinned, reason,
      location: locationInfo,
      pageStorage: {
        local: summarizeWebStorage(localStorage, manual),
        transient: summarizeWebStorage(sessionStorage, manual),
        rawValuesCaptured: false,
        manualSafeAllowlistUsed: manual
      },
      documentState: {
        title: document.title,
        readyState: document.readyState,
        visibilityState: document.visibilityState,
        hidden: document.hidden,
        focused: document.hasFocus(),
        historyLength: history.length
      },
      indexedDbDatabases,
      qolIdentity: passiveQolIdentity()
    });
  }

  function privacySafeStateSnapshot(event) {
    if (!event || event.type !== 'state') return event;
    const manual = Date.now() <= manualStateSnapshotUntil;
    if (manual) manualStateSnapshotUntil = 0;
    const out = { ...event };
    out.pageStorage = {
      local: summarizeStorageObject(event.localStorage, manual),
      transient: summarizeStorageObject(event.sessionStorage, manual),
      rawValuesCaptured: false,
      manualSafeAllowlistUsed: manual
    };
    delete out.localStorage;
    delete out.sessionStorage;
    if (out.globals && typeof out.globals === 'object') {
      const globals = {};
      for (const [key, value] of Object.entries(out.globals).slice(0, 80)) {
        globals[String(key).slice(0, 160)] = storageEntrySummary(key, value);
      }
      out.globals = globals;
    }
    return out;
  }

  function isCriticalInspectorEvent(event) {
    if (!event) return false;
    if (event.pinned === true || event.type === 'marker' || event.type === 'marker-context') return true;
    if (event.type === 'counter-maintenance') return true; // rare phase; best-effort before navigation, never pinned
    if (event.type === 'error' && event.likelyNonCriticalTracker !== true) return true;
    if (event.type === 'lifecycle' && /^(page-hide|page-freeze|network-offline)$/.test(event.subtype || '')) return true;
    if (event.type === 'performance' && event.subtype === 'long-task' && Number(event.durationMs) >= 1000) return true;
    if (event.type === 'performance' && event.subtype === 'long-animation-frame' && Number(event.blockingDurationMs || event.durationMs) >= 1000) return true;
    if (event.type === 'performance' && event.subtype === 'inspector-self-throttle') return true;
    if (event.type === 'performance' && ['generation-dom-match-result','qol-trace-link-status','qol-trace-capture-config'].includes(event.subtype)) return true;
    if (event.type === 'network' && (Number(event.status) >= 400 || Number(event.status) === 0 || /error|incomplete$/.test(event.subtype || ''))) return true;
    return false;
  }

  function isInvalidatedContextError(error) {
    return /extension context invalidated|context invalidated/i.test(String(error?.message || error || ''));
  }

  // A content script already injected into a tab can outlive a Chrome extension
  // reload. It cannot reconnect to the new extension context; quietly stop all
  // expensive collectors until the tab is refreshed. Do not send any event from
  // this path because the background runtime is already unavailable.
  function stopInvalidatedContext() {
    if (extensionContextInvalidated) return;
    extensionContextInvalidated = true;
    contentLifetime.invalidated = true;
    webVersionEvidence?.reset();
    try { globalThis.SCI_SCT_CAPTURE?.reset(); } catch (_) {}
    settings = { ...(settings || {}), recording: false, captureQolInternals: false };
    try{requestBridge('historical-model-research',{enabled:false});}catch(_){}
    try { stopDomObserver(); } catch (_) {}
    try { stopPerformanceObservers(); } catch (_) {}
    try { stopPressureSampling(); } catch (_) {}
    try { stopQolPresence(); } catch (_) {}
    for (const timer of [idleTimer, domTimer, eventBatchTimer, driverHeartbeatTimer,
      trackerErrorTimer, resourceAggregateTimer, workerResourceAggregateTimer]) {
      if (timer != null) { clearTimeout(timer); clearInterval(timer); }
    }
    idleTimer = domTimer = eventBatchTimer = driverHeartbeatTimer = null;
    trackerErrorTimer = resourceAggregateTimer = workerResourceAggregateTimer = null;
    eventQueue.length = 0;
    domQueue.length = 0;
    activeQolOperations.clear();
    if (bridgeHealthTimer) { clearTimeout(bridgeHealthTimer); bridgeHealthTimer = null; }
    try { contentLifetime.stopDriver?.(); } catch (_) {}
  }
  contentLifetime.stopCore = stopInvalidatedContext;
  contentLifetime.currentRecording = () => collectorsInitialized && !!settings?.recording;

  function contextAvailable() {
    if (extensionContextInvalidated) return false;
    try {
      if (typeof chrome?.runtime?.sendMessage !== 'function') { stopInvalidatedContext(); return false; }
      return true;
    } catch (_) {
      stopInvalidatedContext();
      return false;
    }
  }

  // Orion and some WebExtension ports expose callback-style chrome APIs rather
  // than Promise-returning methods. Resolve from either route, exactly once.
  // Timeouts are used ONLY for one-shot settings reads, never per-event polling.
  function compatibleChromeCall(invoke, timeoutMs = 4000) {
    return new Promise((resolve, reject) => {
      let settled = false;
      const timer = setTimeout(() => finish(new Error('extension-api-timeout')), timeoutMs);
      function finish(error, result) {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (error) reject(error); else resolve(result);
      }
      try {
        const returned = invoke(result => {
          let lastError = null;
          try { lastError = chrome.runtime?.lastError || null; } catch (_) {}
          finish(lastError ? new Error(String(lastError.message || lastError)) : null, result);
        });
        if (returned && typeof returned.then === 'function') {
          returned.then(result => {
            // Some shims return Promise<void> even while invoking the callback
            // later. Do not let that undefined value win the race.
            if (result !== undefined) finish(null, result);
          }, error => finish(error));
        }
      } catch (error) {
        // Promise-only compatibility shims sometimes reject an explicit
        // callback argument before dispatching the request.
        if (!/callback|argument|parameter/i.test(String(error?.message || error))) {
          finish(error); return;
        }
        try {
          const returned = invoke();
          if (!returned || typeof returned.then !== 'function') {
            finish(new Error('no-supported-extension-message-result')); return;
          }
          returned.then(result => finish(null, result), failure => finish(failure));
        } catch (fallbackError) { finish(fallbackError); }
      }
    });
  }

  let eventMessagesSent = 0;
  let eventMessagesAcked = 0;
  let eventMessagesFailed = 0;
  // A transport acknowledgement is not necessarily a persisted event.
  // The worker confirms the number committed in each IndexedDB transaction.
  let eventEntriesSubmitted = 0;
  let eventEntriesStored = 0;
  let eventEntriesNotStored = 0;
  let eventEntriesUnconfirmed = 0;
  let lastEventAckAt = 0;
  let settingsSource = 'pending';
  function dispatchRuntimeEvent(message, onResult=null) {
    if (!contextAvailable()) {onResult?.(null);return;}
    eventMessagesSent++;
    const submitted = message.type === 'SCI_EVENT_BATCH' ?
      (Array.isArray(message.events) ? message.events.length : 0) : 1;
    eventEntriesSubmitted += submitted;
    let finished = false;
    const noteResult = (response, error) => {
      if (finished) return;
      finished = true;
      if (response?.ok) {
        eventMessagesAcked++;
        lastEventAckAt = Date.now();
        // Missing `stored` on older background builds is unknown, not success.
        const stored = response.stored;
        if (Number.isInteger(stored) && stored >= 0 && stored <= submitted) {
          eventEntriesStored += stored;
          eventEntriesNotStored += submitted - stored;
        } else eventEntriesUnconfirmed += submitted;
      } else {
        eventMessagesFailed++;
        eventEntriesUnconfirmed += submitted;
      }
      if (isInvalidatedContextError(error)) stopInvalidatedContext();
      if(onResult)onResult(error?null:response);
    };
    try {
      const result = chrome.runtime.sendMessage(message, response => {
        let lastError = null;
        try { lastError = chrome.runtime?.lastError || null; } catch (_) {}
        noteResult(response, lastError);
      });
      if (result && typeof result.then === 'function') {
        result.then(response => {
          if (response !== undefined) noteResult(response, null);
        }, error => noteResult(null, error));
      }
    } catch (error) {
      if (/callback|argument|parameter/i.test(String(error?.message || error))) {
        try {
          const result = chrome.runtime.sendMessage(message);
          if (result && typeof result.then === 'function') {
            result.then(response => noteResult(response, null), failure => noteResult(null, failure));
            return;
          }
        } catch (fallbackError) { error = fallbackError; }
      }
      noteResult(null, error);
    }
  }

  function directSend(payload) {
    dispatchRuntimeEvent({ type: 'SCI_EVENT', event: payload });
  }

  function flushEventQueue() {
    if (eventBatchTimer) { clearTimeout(eventBatchTimer); eventBatchTimer = null; }
    if (!contextAvailable()) return;
    if (!eventQueue.length) return;
    const batch = eventQueue.splice(0, EVENT_BATCH_MAX * 4);
    dispatchRuntimeEvent({ type: 'SCI_EVENT_BATCH', events: batch });
    if (eventQueue.length) eventBatchTimer = setTimeout(flushEventQueue, 0);
  }

  function activateSelfThrottle(reason, extra = {}) {
    const now = Date.now();
    selfThrottleUntil = Math.max(selfThrottleUntil, now + SELF_THROTTLE_MS);
    selfThrottleReason = reason;
    domHighDetailUntil = 0;
    domFastModeUntil = Math.max(domFastModeUntil, selfThrottleUntil);
    if (now - lastSelfThrottleNoticeAt < 10_000) return;
    lastSelfThrottleNoticeAt = now;
    const pageUrl = redactString(location.href);
    directSend(sanitize({
      type: 'performance', subtype: 'inspector-self-throttle', ts: now, pageId: PAGE_ID, pageUrl, url: pageUrl,
      reason, durationMs: SELF_THROTTLE_MS, queuedEvents: eventQueue.length, ...extra,
      interaction: interactionState(), ...(PAGE_ROLE ? { pageRole: PAGE_ROLE } : {})
    }));
  }

  function noteInspectorEventRate() {
    const now = Date.now();
    if (now - eventRateWindowStartedAt >= 1000) {
      eventRateWindowStartedAt = now;
      eventRateCount = 0;
    }
    eventRateCount++;
    if (eventRateCount > 50) activateSelfThrottle('event-rate', { eventsThisSecond: eventRateCount });
    if (eventQueue.length > EVENT_QUEUE_HARD_LIMIT) activateSelfThrottle('event-queue', { queueLength: eventQueue.length });
  }

  function queuePayload(payload) {
    if (!contextAvailable()) return;
    payload = {...payload, recordingProducerVersion: INSPECTOR_VERSION, recordingProducerBuild: INSPECTOR_CONTENT_BUILD};
    noteInspectorEventRate();
    if (isCriticalInspectorEvent(payload)) {
      flushEventQueue();
      directSend(payload);
      return;
    }
    eventQueue.push(payload);
    if (eventQueue.length >= EVENT_BATCH_MAX) {
      flushEventQueue();
      return;
    }
    if (!eventBatchTimer) eventBatchTimer = setTimeout(flushEventQueue, EVENT_BATCH_MS);
  }

  // Sample synchronous preparation/queue work only, not all capture CPU.
  // Piggyback on existing page-pressure records; no new timer or request.
  let emitSampleSerial=0,emitSampleCalls=0,emitSampleWallMs=0,emitSampleMaxMs=0,captureEpoch=1;
  function inspectorDeliverySample(){
    return {captureEpoch,deliverySubmitted:eventEntriesSubmitted,deliveryStored:eventEntriesStored,deliveryNotStored:eventEntriesNotStored,deliveryUnconfirmed:eventEntriesUnconfirmed,deliveryPending:Math.max(0,eventEntriesSubmitted-eventEntriesStored-eventEntriesNotStored-eventEntriesUnconfirmed),queueDepth:eventQueue.length};
  }
  function inspectorSelfSample(){
    const result={...inspectorDeliverySample(),sampleStride:32,sampledEmitCalls:emitSampleCalls,sampledEmitWallMs:emitSampleWallMs,maxSampledEmitWallMs:emitSampleCalls?emitSampleMaxMs:null};
    emitSampleCalls=0;emitSampleWallMs=0;emitSampleMaxMs=0;return result;
  }
  function emit(event) {
    if (extensionContextInvalidated) return;
    if (settings?.sct && (event.type==='qol'||(event.type==='error'&&event.subtype==='inspector-bridge-health'))) { try { globalThis.SCI_SCT_CAPTURE?.ordinary(event); } catch (_) {} }
    if (!settings?.recording && event.type !== 'marker' && event.type !== 'marker-context' && event.pinned !== true) return;
    const measure=!!settings?.recording&&!!settings?.capturePerformance&&(++emitSampleSerial%32===0);
    const sampleStarted=measure?performance.now():0;
    try {
      const pageUrl = redactString(event.type==='dom'&&event.subtype==='mutation-batch'&&event.batchPageUrl?event.batchPageUrl:location.href);
      const prepared = privacySafeStateSnapshot(SCI_SCANNER.isEvent(event)?SCI_SCANNER.safeEvent(event):event);
      const payload = { ...prepared, ts: prepared.ts || Date.now(), pageId: PAGE_ID, pageUrl, ...(PAGE_ROLE ? { pageRole: PAGE_ROLE } : {}) };
      if (!payload.url) payload.url = pageUrl;
      queuePayload(SCI_NATIVE_SETTINGS.sanitizeEvent(payload,sanitize));
    } catch (_) {} finally {
      if(measure){const elapsed=Math.max(0,performance.now()-sampleStarted);emitSampleCalls++;emitSampleWallMs+=elapsed;emitSampleMaxMs=Math.max(emitSampleMaxMs,elapsed);}
    }
  }

  function currentHighDetailDomMode() {
    return Date.now() < domHighDetailUntil && Date.now() >= selfThrottleUntil;
  }

  function enableHighDetailDom(reason = 'diagnostic-window') {
    domHighDetailUntil = Math.max(domHighDetailUntil, Date.now() + DOM_HIGH_DETAIL_WINDOW_MS);
    return reason;
  }

  function storageValueMetadata(event) {
    if (!event || event.type !== 'storage') return event;
    const out = { ...event };
    if ('value' in out) {
      const row = storageEntrySummary(out.key || '', out.value);
      out.valueLength = Number.isFinite(Number(out.valueLength)) ? Number(out.valueLength) : row.chars;
      out.valueFingerprint = row.fingerprint;
      delete out.value;
    }
    return out;
  }

  function flushChatDraftBurst(key) {
    const state = chatDraftBursts.get(key);
    if (!state) return;
    chatDraftBursts.delete(key);
    clearTimeout(state.timer);
    emit({
      type: 'storage', subtype: 'chatDraft-write-burst', storage: state.storage || 'localStorage',
      key: state.key, writes: state.writes, firstAt: state.firstAt, lastAt: state.lastAt,
      durationMs: Math.max(0, state.lastAt - state.firstAt),
      avgIntervalMs: state.writes > 1 ? Math.round(((state.lastAt - state.firstAt) / (state.writes - 1)) * 10) / 10 : 0,
      maxValueLength: state.maxValueLength, lastValueLength: state.lastValueLength,
      unchangedWrites: state.unchangedWrites, lastValueFingerprint: state.lastFingerprint,
      privacyNote: 'Draft values omitted; only size/fingerprint/count metadata retained.'
    });
  }

  function handleStorageEvent(event) {
    if (!event || event.type !== 'storage') return false;
    const safe = storageValueMetadata(event);
    const key = String(safe.key || '');
    const subtype = String(safe.subtype || '');
    if (/^chatDraft:/i.test(key)) {
      if (/write-burst$/i.test(subtype)) return true; // Inspector creates the canonical draft burst summary below.
      if (/-(?:set|write)$/i.test(subtype)) {
        const now = Number(safe.ts) || Date.now();
        let state = chatDraftBursts.get(key);
        if (!state) {
          state = {
            key, storage: safe.storage || (subtype.startsWith('session') ? 'sessionStorage' : 'localStorage'),
            writes: 0, firstAt: now, lastAt: now, maxValueLength: 0, lastValueLength: 0,
            unchangedWrites: 0, lastFingerprint: null, timer: null
          };
          chatDraftBursts.set(key, state);
          emit({
            type: 'storage', subtype: 'chatDraft-burst-start', storage: state.storage, key,
            valueLength: safe.valueLength || 0, valueFingerprint: safe.valueFingerprint || null,
            privacyNote: 'Draft value omitted.'
          });
        }
        state.writes++;
        state.lastAt = now;
        state.lastValueLength = Number(safe.valueLength || safe.lastValueLength || 0);
        state.maxValueLength = Math.max(state.maxValueLength, state.lastValueLength);
        if (state.lastFingerprint && safe.valueFingerprint && state.lastFingerprint === safe.valueFingerprint) state.unchangedWrites++;
        state.lastFingerprint = safe.valueFingerprint || state.lastFingerprint;
        clearTimeout(state.timer);
        state.timer = setTimeout(() => flushChatDraftBurst(key), 2000);
        return true;
      }
      if (/remove|clear/i.test(subtype)) flushChatDraftBurst(key);
      emit(safe);
      return true;
    }
    emit(safe);
    return true;
  }

  function flushDriverHeartbeatSummary() {
    if (driverHeartbeatTimer) { clearTimeout(driverHeartbeatTimer); driverHeartbeatTimer = null; }
    if (!driverHeartbeatSummary.scheduler && !driverHeartbeatSummary.probe) return;
    emit({
      type: 'driver', subtype: 'heartbeat-summary', phase: 'heartbeat',
      schedulerHeartbeats: driverHeartbeatSummary.scheduler,
      inspectorProbeHeartbeats: driverHeartbeatSummary.probe,
      firstAt: driverHeartbeatSummary.firstAt || null,
      lastAt: driverHeartbeatSummary.lastAt || null,
      role: driverHeartbeatSummary.lastRole,
      driverPageType: driverHeartbeatSummary.lastPageType,
      recording: !!settings?.recording
    });
    driverHeartbeatSummary.scheduler = 0;
    driverHeartbeatSummary.probe = 0;
    driverHeartbeatSummary.firstAt = 0;
    driverHeartbeatSummary.lastAt = 0;
    driverHeartbeatSummary.lastRole = null;
    driverHeartbeatSummary.lastPageType = null;
  }

  function noteDriverHeartbeat(kind, marker = {}) {
    const now = Date.now();
    if (!driverHeartbeatSummary.firstAt) driverHeartbeatSummary.firstAt = now;
    driverHeartbeatSummary.lastAt = now;
    if (kind === 'scheduler') driverHeartbeatSummary.scheduler++;
    else driverHeartbeatSummary.probe++;
    if (marker.role) driverHeartbeatSummary.lastRole = String(marker.role).slice(0, 40);
    if (marker.pageType) driverHeartbeatSummary.lastPageType = String(marker.pageType).slice(0, 120);
    if (!driverHeartbeatTimer) driverHeartbeatTimer = setTimeout(flushDriverHeartbeatSummary, HEARTBEAT_SUMMARY_MS);
  }

  function trackerAggregateKey(src, tag) {
    try {
      const u = new URL(src, location.href);
      return `${u.hostname}|${tag || ''}`;
    } catch (_) { return `${String(src || '').slice(0, 240)}|${tag || ''}`; }
  }

  function flushTrackerErrors() {
    if (trackerErrorTimer) { clearTimeout(trackerErrorTimer); trackerErrorTimer = null; }
    for (const aggregate of trackerErrorAggregates.values()) {
      emit({
        type: 'error', subtype: 'resource-error-summary', likelyNonCriticalTracker: true, thirdParty: true,
        trackerHost: aggregate.host, tag: aggregate.tag, occurrences: aggregate.count,
        firstAt: aggregate.firstAt, lastAt: aggregate.lastAt, sampleResourceUrl: aggregate.sampleResourceUrl,
        interaction: interactionState()
      });
    }
    trackerErrorAggregates.clear();
  }

  function aggregateTrackerError(src, tag) {
    const now = Date.now();
    const key = trackerAggregateKey(src, tag);
    let host = '';
    try { host = new URL(src, location.href).hostname; } catch (_) {}
    const x = trackerErrorAggregates.get(key) || { host, tag: tag || null, count: 0, firstAt: now, lastAt: now, sampleResourceUrl: redactString(src).slice(0, 500) };
    x.count++;
    x.lastAt = now;
    trackerErrorAggregates.set(key, x);
    if (!trackerErrorTimer) trackerErrorTimer = setTimeout(flushTrackerErrors, AGGREGATE_FLUSH_MS);
  }

  function resourceSummaryInfo(entry, thirdParty) {
    // The fetch/XHR bridge already records HTTP outcomes. Resource Timing is a
    // second observation of much of that same traffic; ordinary timings are
    // cheaper and clearer as grouped statistics, with slow outliers preserved.
    let host = 'unknown', path = '';
    try {
      const u = new URL(entry.name, location.href);
      host = u.hostname.toLowerCase(); path = u.pathname;
    } catch (_) {}
    const api = /^(?:prod|ts-lb)\.nd-api\.com$|(?:^|\.)recombee\.com$/.test(host) ||
      (/(?:^|\.)spicychat\.ai$/.test(host) && /^\/(?:api|v\d+|users|chat|chats|conversations|multi_search|oauth2)(?:\/|$)/i.test(path));
    return {
      host,
      category: thirdParty ? 'third-party' : (api ? 'api-timing' : 'static-or-app'),
      endpointGroup: api ? normalizeWorkerEndpoint(entry.name) :
        (/(?:^|\.)spicychat\.ai$/.test(host) ? normalizeWorkerEndpoint(entry.name) : `${host}/*`)
    };
  }

  function resourceAggregateKey(info, entry) {
    return `${info.category}|${info.endpointGroup}|${entry.initiatorType || 'other'}`;
  }

  function quantile(values, p) {
    if (!values?.length) return 0;
    const a = values.slice().sort((x, y) => x - y);
    const i = Math.min(a.length - 1, Math.max(0, Math.ceil((a.length - 1) * p)));
    return a[i];
  }

  function normalizeWorkerEndpoint(name) {
    // Worker startup creates many distinct asset URLs. Group these coarsely;
    // preserve named API paths where timing diagnosis needs that detail.
    // No additional observers, DOM reads or network calls are needed.
    try {
      const u = new URL(name, location.href);
      const host = u.hostname.toLowerCase();
      const path = u.pathname;
      if (/(^|\.)spicychat\.ai$/.test(host)) {
        if (/^\/assets\//i.test(path)) return 'spicychat.ai/assets/*';
        if (/^\/cdn-cgi\//i.test(path)) return 'spicychat.ai/cdn-cgi/*';
        if (/^\/(?:api|users|chats|chatbot|v\d+|multi_search)(?:\/|$)/i.test(path)) {
          return `${host}${path.replace(/[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}/ig, ':id').replace(/\/\d{4,}(?=\/|$)/g, '/:n')}`.slice(0, 180);
        }
        return 'spicychat.ai/app-shell/*';
      }
      if (/^(?:prod|ts-lb)\.nd-api\.com$/.test(host)) {
        return `${host}${path.replace(/[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}/ig, ':id').replace(/\/\d{4,}(?=\/|$)/g, '/:n')}`.slice(0, 180);
      }
      if (/(^|\.)nd-api\.com$/.test(host)) return 'spicychat-cdn-or-other-api/*';
      if (/(^|\.)recombee\.com$/.test(host)) return /\/ratings\/?$/i.test(path) ? 'recombee.com/ratings/*' : 'recombee.com/other-api/*';
      if (/^(?:fonts\.googleapis\.com|fonts\.gstatic\.com)$/.test(host)) return 'google-fonts/*';
      if (/(?:cloudflareinsights|googletagmanager|google-analytics|doubleclick|sentry|clarity\.ms)/i.test(host)) return 'third-party/analytics/*';
      return 'third-party/other/*';
    } catch (_) { return 'unclassified-resource'; }
  }

  function workerResourceGroup(entry) {
    if (!isQolWorkerPage()) return null;
    return { workerRole: PAGE_ROLE, endpointGroup: normalizeWorkerEndpoint(entry.name), initiatorType: entry.initiatorType || null };
  }

  function flushWorkerResourceAggregates() {
    if (workerResourceAggregateTimer) { clearTimeout(workerResourceAggregateTimer); workerResourceAggregateTimer = null; }
    for (const x of workerResourceAggregates.values()) {
      const ds = x.durations || [];
      emit({
        type: 'performance', subtype: 'worker-resource-summary', workerRole: x.workerRole,
        endpointGroup: x.endpointGroup, initiatorType: x.initiatorType, requests: x.requests,
        totalDurationMs: Math.round(x.totalDurationMs * 10) / 10,
        avgDurationMs: x.requests ? Math.round((x.totalDurationMs / x.requests) * 10) / 10 : 0,
        medianDurationMs: ds.length ? Math.round(quantile(ds, 0.5) * 10) / 10 : 0,
        p95DurationMs: ds.length ? Math.round(quantile(ds, 0.95) * 10) / 10 : 0,
        maxDurationMs: Math.round(x.maxDurationMs * 10) / 10,
        over500ms: x.over500ms, over1000ms: x.over1000ms,
        totalTransferSize: x.totalTransferSize, firstAt: x.firstAt, lastAt: x.lastAt,
        firstSample: x.firstSample, lastSample: x.lastSample
      });
    }
    workerResourceAggregates.clear();
  }

  function aggregateWorkerResource(entry, group) {
    const now = Date.now();
    const key = `${group.workerRole}|${group.endpointGroup}|${group.initiatorType || 'other'}`;
    const duration = Number(entry.duration || 0);
    const sample = { durationMs: Math.round(duration * 10) / 10, transferSize: Number(entry.transferSize || 0) };
    const x = workerResourceAggregates.get(key) || {
      workerRole: group.workerRole, endpointGroup: group.endpointGroup, initiatorType: group.initiatorType,
      requests: 0, totalDurationMs: 0, maxDurationMs: 0, totalTransferSize: 0,
      over500ms: 0, over1000ms: 0, durations: [], firstAt: now, lastAt: now,
      firstSample: sample, lastSample: sample
    };
    x.requests++;
    x.totalDurationMs += duration;
    x.maxDurationMs = Math.max(x.maxDurationMs, duration);
    x.totalTransferSize += Number(entry.transferSize || 0);
    if (duration >= 500) x.over500ms++;
    if (duration >= 1000) x.over1000ms++;
    if (x.durations.length < 2048) x.durations.push(duration);
    x.lastAt = now;
    x.lastSample = sample;
    workerResourceAggregates.set(key, x);
    if (!workerResourceAggregateTimer) workerResourceAggregateTimer = setTimeout(flushWorkerResourceAggregates, AGGREGATE_FLUSH_MS);
  }

  function flushResourceAggregates() {
    if (resourceAggregateTimer) { clearTimeout(resourceAggregateTimer); resourceAggregateTimer = null; }
    for (const x of resourceAggregates.values()) {
      emit({
        type: 'performance', subtype: 'resource-summary', thirdParty: x.category === 'third-party',
        category: x.category, host: x.host, endpointGroup: x.endpointGroup,
        initiatorType: x.initiatorType, requests: x.requests,
        totalDurationMs: Math.round(x.totalDurationMs * 10) / 10,
        avgDurationMs: x.requests ? Math.round(x.totalDurationMs / x.requests * 10) / 10 : 0,
        maxDurationMs: Math.round(x.maxDurationMs * 10) / 10,
        over500ms: x.over500ms, over1000ms: x.over1000ms,
        totalTransferSize: x.totalTransferSize, firstAt: x.firstAt, lastAt: x.lastAt
      });
    }
    resourceAggregates.clear();
  }

  function aggregateResource(entry, info) {
    const now = Date.now();
    const key = resourceAggregateKey(info, entry);
    const duration = Number(entry.duration || 0);
    const x = resourceAggregates.get(key) || {
      ...info, initiatorType: entry.initiatorType || null, requests: 0,
      totalDurationMs: 0, maxDurationMs: 0, totalTransferSize: 0,
      over500ms: 0, over1000ms: 0, firstAt: now, lastAt: now
    };
    x.requests++;
    x.totalDurationMs += duration;
    x.maxDurationMs = Math.max(x.maxDurationMs, duration);
    if (duration >= 500) x.over500ms++;
    if (duration >= 1000) x.over1000ms++;
    x.totalTransferSize += Number(entry.transferSize || 0);
    x.lastAt = now;
    resourceAggregates.set(key, x);
    if (!resourceAggregateTimer) resourceAggregateTimer = setTimeout(flushResourceAggregates, AGGREGATE_FLUSH_MS);
  }

  function importantResourceTiming(entry, info) {
    // API outliers remain individually useful; routine API timings already
    // overlap fetch/XHR response records. Ordinary assets should never flood
    // the event stream solely because a Long Task happened nearby.
    const duration = Number(entry.duration || 0);
    return duration >= (info.category === 'api-timing' ? 1500 : 1000);
  }

  function maybeProactiveClearResourceTimings() {
    resourceEntriesSinceClear++;
    if (resourceEntriesSinceClear < RESOURCE_TIMING_PROACTIVE_CLEAR_AT) return;
    resourceEntriesSinceClear = 0;
    try {
      if (typeof performance.clearResourceTimings === 'function') {
        performance.clearResourceTimings();
        resourceTimingProactiveClears++;
        emit({
          type: 'performance', subtype: 'resource-timing-maintenance', reason: 'proactive-clear',
          configuredSize: RESOURCE_TIMING_BUFFER_SIZE, threshold: RESOURCE_TIMING_PROACTIVE_CLEAR_AT,
          proactiveClears: resourceTimingProactiveClears, interaction: interactionState()
        });
      }
    } catch (_) {}
  }

  function emitIncompleteNetwork(requestId, reason = 'timeout', pagehide = null) {
    const pending = pendingNetwork.get(requestId);
    if (!pending) return;
    pendingNetwork.delete(requestId);
    clearTimeout(pending.timer);
    const req = pending.event;
    const observedAt = Date.now();
    const startedAt = Number.isFinite(req.requestStartedAt) ? req.requestStartedAt : Number.isFinite(req.ts) ? req.ts : null;
    const out = {
      ...req, subtype: String(req.subtype || '').replace(/request$/, 'incomplete'),
      requestBody: req.body, requestHeaders: req.headers,
      status: 0, ok: false, durationMs: startedAt === null ? null : Math.max(0, observedAt - startedAt),
      requestCombined: true, incompleteReason: reason, requestStartedAt: startedAt,
      incompleteObservedAt: observedAt, responseReceivedAt: null,
      pagehideObservedAt: pagehide?.at ?? null, pagehidePersisted: pagehide?.persisted ?? null,
      documentDepartureAt: pagehide && !pagehide.persisted ? pagehide.at : null
    };
    delete out.body;
    delete out.headers;
    emit(out);
  }

  // Only allowlisted native labels and explicitly supplied profile role codes.
  // No account identifiers, cookies, tokens, avatar URLs or arbitrary text.
  function observedNativeTier() {
    const link = document.querySelector('[data-testid="UserAccountLink"]');
    if(!link)return 'unknown';
    // Account-link text can contain an avatar fallback or unrelated badge text.
    // Read only exact allowlisted labels within this specific native control.
    const aliases={'free':'free','get a taste':'get-a-taste','true supporter':'true-supporter','all-in':'all-in','all in':'all-in','get-a-taste':'get-a-taste','true-supporter':'true-supporter'};
    const candidates=new Set();
    const add=value=>{const label=String(value||'').trim().replace(/\s+/g,' ').toLowerCase();if(Object.prototype.hasOwnProperty.call(aliases,label))candidates.add(aliases[label]);};
    add(link.textContent);add(link.getAttribute('title'));add(link.getAttribute('aria-label'));
    for(const el of Array.from(link.querySelectorAll('p,span,[title],[aria-label]')).slice(0,24)){add(el.textContent);add(el.getAttribute('title'));add(el.getAttribute('aria-label'));}
    return candidates.size===1?[...candidates][0]:'unknown';
  }

  function safeObservedTier(value){return ['free','get-a-taste','true-supporter','all-in'].includes(value)?value:'unknown';}
  function safeObservedRoles(values){return Array.isArray(values)?[...new Set(values.filter(v=>typeof v==='string'&&/^(?:Free|free|unpaid|paid_minimal|paid_basic|paid_premium)$/.test(v)))].sort():[];}
  function mappedRoleTiers(roles){const mapping={Free:'free',free:'free',paid_minimal:'get-a-taste',paid_basic:'true-supporter',paid_premium:'all-in'};return [...new Set(safeObservedRoles(roles).map(r=>mapping[r]).filter(Boolean))];}
  function resolveQuotaTier(label,roles){
    label=safeObservedTier(label);const mapped=mappedRoleTiers(roles),profileTier=mapped.length===1?mapped[0]:'unknown';
    if(mapped.length>1||(label!=='unknown'&&profileTier!=='unknown'&&label!==profileTier))return {tier:'unknown',evidence:'conflicting-tier-evidence-at-response',profileTier};
    if(profileTier!=='unknown')return {tier:profileTier,evidence:label==='unknown'?'profile-role-at-response':'profile-and-label-at-response',profileTier};
    return {tier:label,evidence:label==='unknown'?'unknown-tier-at-response':'native-account-label-at-response',profileTier};
  }
  function safeResearchCount(v){return typeof v==='number'&&Number.isSafeInteger(v)&&v>=0?v:null;}
  const QUOTA_RESEARCH_ACTIONS=new Set(['quota-research-start','quota-research-phase','quota-research-pause','quota-research-resume','quota-research-observation','quota-research-end']);
  function safeQuotaResearchMarker(value,allowPseudonym=false){
    if(!value||typeof value!=='object')return null;
    const runId=value.runId,sequence=safeResearchCount(value.sequence),testCase=value.testCase,mode=value.mode;
    if(typeof runId!=='string'||(!/^qr-[a-f0-9]{16,64}$/.test(runId)&&!(allowPseudonym&&/^\[ID-\d{1,9}\]$/.test(runId)))||sequence===null||!['A','B','C','D','E','F'].includes(testCase)||!['live','simulated'].includes(mode))return null;
    const out={runId,sequence,testCase,mode};
    const enums={phase:['setup','baseline','unrestricted','restricted','cooldown','planned-pause','paused','resumed','recovery','recovery-observed','generation','observing','validation','running','completed','interrupted','aborted','unknown'],outcome:['success','rate-limited','failed','unconfirmed','unchanged','changed','observed','not-tested','completed','interrupted','cancelled','unknown'],generationType:['normal','regeneration','continuation','unknown'],tier:['free','get-a-taste','true-supporter','all-in','unknown'],tierSource:['native-label','profile-role','both','conflict','unknown'],reason:['planned-pause','reload','maintenance-reload','browser-restart','extension-update','background','foreground','manual','natural-rate-limit','generation-confirmed','tier-change','coverage-gap','test-complete','unknown']};
    for(const [key,allowed] of Object.entries(enums))if(allowed.includes(value[key]))out[key]=value[key];
    for(const key of ['observedAt','restrictionStartedAt','cooldownDeadline','previousCooldownDeadline','plannedPauseMs','actualPauseMs','confirmedNumber','initialCounterNumber','successfulGenerations','httpStatus','requestSequence']){const n=safeResearchCount(value[key]);if(n!==null&&(key!=='httpStatus'||n<=599))out[key]=n;}
    if(typeof value.errorCode==='string'&&/^SC-\d{3}-\d{4}$/.test(value.errorCode))out.errorCode=value.errorCode;
    return out;
  }
  // Profile evidence is document-local and deliberately short-lived. A missing
  // label never turns a stale profile into permanent account attribution.
  let lastProfileRoles=[], lastProfileAt=0, resolvedTierEpoch=0, lastResolvedTierKey=null;
  let lastTierObservation = null, tierEpoch = 0, lastTierDomCheckAt = 0;
function quotaStateProjection(v, prior=null){
  const out={}, valid=!!v&&typeof v==='object'&&!Array.isArray(v);
  const counts={acceptedFields:0,unsupportedFields:0,invalidFields:0,nullFields:0,normalizedFields:0,invalidEnvelope:valid?0:1};
  const own=(obj,k)=>Object.prototype.hasOwnProperty.call(obj,k);
  const number=v=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0;
  const nums=['retainedGenerationCount','observed24hCount','estimatedCycleCount','quotaCeiling','initialRestrictionAt','latestRestrictionAt','estimatedDeadline','firstRecoveryAt','sustainedRecoveryAt','prunedCount','deduplicatedCount','storageErrors','renderedCount','renderedCeiling'];
  const enums={tier:['free','get-a-taste','true-supporter','all-in','unknown'],coverage:['complete','partial','unknown'],restrictionState:['available','restricted','partial-recovery','awaiting-confirmation','unknown'],classification:['suspected-quota','temporary','unknown','none'],transitionReason:['new-cycle','initial-restriction','repeat-restriction','partial-recovery','sustained-recovery','estimate-expired','restored','migration','storage-error','generation','tier-change','unknown','partial-recovery-restricted','observed-recovery','full-observed-allowance','restriction-after-sustained-recovery','legacy-incomplete-cycle-evidence','manual-estimate-reset','observation-checkpoint'],displayState:['count','estimate-active','estimate-passed','restricted','unknown'],renderedState:['count','estimate-active','estimate-passed','restricted','unknown']};
  const known=new Set([...nums,...Object.keys(enums),'countdownVisible','cycleRef']);
  if(valid){
    for(const k of Object.keys(v)){if(!known.has(k)){counts.unsupportedFields++;continue;}const raw=v[k];if(raw==null){counts.nullFields++;continue;}let x=raw;
      if(k==='tier'){const aliases={paid_minimal:'get-a-taste',paid_basic:'true-supporter',paid_premium:'all-in',Free:'free'};if(typeof x==='string'&&own(aliases,x))x=aliases[x];}
      if(k==='classification'&&x==='unknown-rate-limit')x='unknown';
      if(k==='restrictionState'){
        if(x==='unrestricted')x='available';
        if(x==='recovering'){
          const sustained=number(v.sustainedRecoveryAt)&&v.sustainedRecoveryAt>0&&(!number(v.initialRestrictionAt)||v.sustainedRecoveryAt>=v.initialRestrictionAt)&&(!number(v.firstRecoveryAt)||v.sustainedRecoveryAt>=v.firstRecoveryAt)&&(!number(v.latestRestrictionAt)||v.sustainedRecoveryAt>=v.latestRestrictionAt);
          x=sustained?'available':(v.displayState==='estimate-passed'||v.transitionReason==='estimate-expired')?'awaiting-confirmation':'partial-recovery';
        }
      }
      const ok=nums.includes(k)?number(x):own(enums,k)?enums[k].includes(x):k==='countdownVisible'?typeof x==='boolean':typeof x==='string'&&/^qc-[a-f0-9]{16,64}$/.test(x);
      if(!ok){counts.invalidFields++;continue;}out[k]=x;counts.acceptedFields++;if(x!==raw)counts.normalizedFields++;
    }
  }
  // Preserve original capture diagnostics through storage, compact projection and export.
  // Older records have no capture counters; previously discarded values cannot be recovered.
  const hasPrior=prior&&typeof prior==='object'&&prior.version===1;
  if(hasPrior){for(const k of ['unsupportedFields','invalidFields','nullFields','normalizedFields','invalidEnvelope'])if(number(prior[k]))counts[k]=Math.min(Number.MAX_SAFE_INTEGER,counts[k]+prior[k]);}
  return {state:out,validation:{version:1,captureValidationKnown:hasPrior?prior.captureValidationKnown===true: false,...counts}};
}
function quotaWitnessProjection(e){
  const p=quotaStateProjection(e.quotaState,e.quotaProjection);
  return {...e,quotaState:p.state,quotaProjection:p.validation};
}
function quotaGenerationMetadata(v){
  if(!v||typeof v!=='object')return null;
  const kind=['normal','regeneration','continuation'].includes(v.kind)?v.kind:null;
  const at=safeResearchCount(v.at),startedAt=safeResearchCount(v.startedAt),status=safeResearchCount(v.status);
  if(!kind||!at||status===null||status>599)return null;
  return {kind,at,startedAt,status};
}
  let quotaWitnessSignature=null,quotaWitnessAt=0;
  function observeQuotaButton(){
    if(!settings?.recording||!settings?.captureQolInternals||!/^\/(?:[a-z]{2}\/)?chat\//i.test(location.pathname))return;
    const now=Date.now();if(now-quotaWitnessAt<30000)return;quotaWitnessAt=now;
    const el=document.getElementById('ds-qol-generation-quota-button');if(!el){quotaWitnessSignature=null;return;}
    const label=el.getAttribute('aria-label')||el.getAttribute('title')||'';
    const m=/Generation usage\s*[—–-]\s*([\d,]+)(?:\s*\/\s*([\d,]+))?\s+locally observed/i.exec(label.slice(0,600));
    const hasLabelCount=!!m&&/last 24h|last 24 hours/i.test(label);
    const tier=currentQuotaTier('quota-ui-sample').observedTier;
    const text=String(el.textContent||'').slice(0,160).trim();
    const labelState=/estimate passed|est\. passed/i.test(label)?'estimate-passed':/suspected quota restriction|rate limit observed/i.test(label)?(/estimated 24h reference/i.test(label)?'estimate-active':'restricted'):hasLabelCount?'count':'unknown';
    const visibleRatio=/^\s*(?:◔\s*)?([\d,]+)(?:\s*\/\s*([\d,]+))?\s*$/.exec(text);
    const renderedState=/estimate passed|est\. passed/i.test(text)?'estimate-passed':visibleRatio?'count': /^(?:◷|⏳|⌛)\s*~?\s*\d+\s*(?:h|m|:)/i.test(text)?'estimate-active':/^◷\s*\?$/.test(text)?'restricted':'unknown';
    const state=quotaStateProjection({tier,...(hasLabelCount?{observed24hCount:Number(m[1].replace(/,/g,'')),...(m[2]?{quotaCeiling:Number(m[2].replace(/,/g,''))}:{})}:{}),displayState:labelState,renderedState,classification:/suspected quota restriction/i.test(label)?'suspected-quota':'unknown',...(visibleRatio&&hasLabelCount?{renderedCount:Number(visibleRatio[1].replace(/,/g,'')),...(visibleRatio[2]?{renderedCeiling:Number(visibleRatio[2].replace(/,/g,''))}:{})}:{}),...(renderedState==='unknown'?{}:{countdownVisible:renderedState==='estimate-active'})}).state;
    const sig=JSON.stringify(state);if(sig===quotaWitnessSignature)return;quotaWitnessSignature=sig;
    emit({type:'research',subtype:'quota-ui-observed',quotaState:state});
  }
  function currentQuotaTier(trigger){
    const nativeLabel=observeNativeTier(trigger),age=lastProfileAt?Date.now()-lastProfileAt:null;
    const roles=age!==null&&age>=0&&age<=300000?lastProfileRoles:[];
    const resolved=resolveQuotaTier(nativeLabel,roles);
    const key=JSON.stringify([resolved.tier,resolved.evidence,nativeLabel,roles]);
    if(key!==lastResolvedTierKey){lastResolvedTierKey=key;resolvedTierEpoch++;}
    return {observedTier:resolved.tier,tierEpoch:resolvedTierEpoch,tierEvidence:resolved.evidence,tierNativeLabel:nativeLabel,tierProfileRoles:roles,tierProfileAgeMs:roles.length?age:null};
  }
  function observeNativeTier(trigger) {
    if (!settings?.recording || extensionContextInvalidated || isQolWorkerPage()) return 'unknown';
    const tier = observedNativeTier();
    if (tier !== lastTierObservation) {
      const priorTier = lastTierObservation;
      lastTierObservation = tier; tierEpoch++;
      emit({type:'research',subtype:'account-tier-observed',observedTier:tier,priorTier,tierEpoch,source:'native-account-label',trigger});
    }
    return tier;
  }
  function observeProfileRole(event, url) {
    if (!/^\/(?:v\d+\/)?users\/?$/.test(url.pathname) || String(event.method||'GET').toUpperCase()!=='GET' || Number(event.status)!==200) return;
    let body=event.body;
    if(typeof body==='string') { if(body.length>100000)return; try{body=JSON.parse(body);}catch(_){return;} }
    const u=body?.user || body;
    if(!u||typeof u!=='object')return;
    const candidates=[u.role,u.roles,u.subscription?.role,u.subscription?.roles,u.subscription?.tier,u.subscription?.plan].flatMap(x=>Array.isArray(x)?x.slice(0,12):[x]);
    const observedRoles=safeObservedRoles(candidates);
    lastProfileRoles=observedRoles;lastProfileAt=Date.now();
    const nativeLabel=observeNativeTier('profile-response');
    const resolved=resolveQuotaTier(nativeLabel,observedRoles);
    emit({type:'research',subtype:'account-profile-role-observed',observedRoles,subscriptionMetadataPresent:u.subscription!=null,source:'native-profile-response',observedTier:nativeLabel,resolvedTier:resolved.tier,tierEvidence:resolved.evidence});
  }
  let lastLoreForm=null, lastLoreSave=null, loreFormEpoch=0, lastLoreWitness='', loreRoute='';
  // Bounded structural witness, independent of whether an import job is open.
  // Aggregate before generic mutation sampling; never read input values or chip text.
  let loreEditorRoute='', loreEditorSig='', loreEditorKnown=new WeakSet(), loreEditorCounts=null, loreEditorForm=null, loreEditorEpoch=0;
  const loreChurnKeys=['toolsAdded','toolsRemoved','expansionClassWrites','nodeLimitOmitted','recordLimitOmitted'];
  function resetLoreEditor(){loreEditorRoute='';loreEditorSig='';loreEditorKnown=new WeakSet();loreEditorCounts=null;loreEditorForm=null;}
  function loreEditorScope(){
    if(!loreImportContext()){if(loreEditorRoute)resetLoreEditor();return false;}
    if(loreEditorRoute!==location.pathname){resetLoreEditor();loreEditorRoute=location.pathname;}
    if(!loreEditorCounts)loreEditorCounts={visible:Object.fromEntries(loreChurnKeys.map(k=>[k,0])),hidden:Object.fromEntries(loreChurnKeys.map(k=>[k,0]))};
    return true;
  }
  function loreEditorMutation(m,b){
    if(m.type==='attributes'&&m.attributeName==='class'&&m.target.nodeType===1){
      if(m.target.classList.contains('ds-lorebook-content-expanded'))loreEditorKnown.add(m.target);
      if(loreEditorKnown.has(m.target))b.expansionClassWrites++;
    }else if(m.type==='childList'){
      for(const [nodes,key] of [[m.addedNodes,'toolsAdded'],[m.removedNodes,'toolsRemoved']]){
        const n=nodes.length;b.nodeLimitOmitted+=Math.max(0,n-16);
        for(let i=0;i<Math.min(n,16);i++){const el=nodes[i];if(el.nodeType===1&&el.classList.contains('ds-creation-bulk-tools'))b[key]++;}
      }
    }
  }
  function loreEditorWitness(trigger,form,save,jobPresent){
    if(!loreEditorScope())return;
    const expanded=form?.closest('.ds-lorebook-content-expanded')||form?.querySelector('.ds-lorebook-content-expanded');
    if(expanded)loreEditorKnown.add(expanded);
    if(form!==loreEditorForm){if(form)loreEditorEpoch++;loreEditorForm=form;}
    const state={editorEpoch:loreEditorEpoch,formPresent:!!form,submitPresent:!!save,toolsPresent:!!form?.querySelector('.ds-creation-bulk-tools'),expanded:!!expanded,jobPresent,hidden:document.hidden===true,focused:document.hasFocus(),qolHiddenPaused:document.documentElement.classList.contains('ds-qol-hidden-tab-paused')};
    const sig=JSON.stringify(state),counts=loreEditorCounts;
    const churn=Object.values(counts).some(b=>Object.values(b).some(Boolean));
    if(sig===loreEditorSig&&!churn)return;
    loreEditorSig=sig;loreEditorCounts=null;
    emit({type:'research',subtype:'lorebook-editor-lifecycle',trigger,...state,churn:counts});
  }
  function loreImportContext() {
    return /^\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?lorebook\/edit\/[^/]+\/entries\/?$/i.test(location.pathname);
  }
  function loreFormWitness(trigger, clickedSave=null) {
    if(!settings?.recording||extensionContextInvalidated||isQolWorkerPage())return;
    if(!loreImportContext()) {resetLoreEditor();lastLoreForm=null;lastLoreSave=null;lastLoreWitness='';loreRoute='';return;}
    if(loreRoute!==location.pathname){lastLoreForm=null;lastLoreSave=null;lastLoreWitness='';loreRoute=location.pathname;}
    const job=document.getElementById('ds-lorebook-import-job');
    const summary=String(job?.querySelector('[data-role="import-summary"]')?.textContent||'').slice(0,1500);
    const match=/(\d+)\s*\/\s*(\d+)\s+processed\s*·\s*(\d+)\s+created\s*·\s*(\d+)\s+skipped[^\n]*?·\s*(\d+)\s+remaining/i.exec(summary);
    const counts=match?{processed:+match[1],total:+match[2],created:+match[3],skipped:+match[4],remaining:+match[5]}:null;
    // The final 'Last interruption' line is historical, not the current status.
    const currentStatus=summary.split(/\r?\n|Last interruption:/i)[0].slice(0,400);
    const phase=/No import progress for \d+ seconds/i.test(currentStatus)?'watchdog-interrupted':/Native update fields could not be verified\. No write submitted/i.test(currentStatus)?'update-fields-unverified':/Native keyword input changed/i.test(currentStatus)?'keyword-input-changed':/Native create form changed before submission/i.test(currentStatus)?'form-changed-before-submit':/Native import stopped|\binterrupted\b/i.test(currentStatus)?'interrupted':/\bcompleted\b/i.test(currentStatus)?'completed':/\bpaused\b/i.test(currentStatus)?'paused':/\b(cancelled|canceled)\b/i.test(currentStatus)?'cancelled':/\b(preparing|starting|reconciling)\b/i.test(currentStatus)?'preparing':/\b(running|importing|resuming)\b/i.test(currentStatus)?'running':'unclassified';
    // A generic interrupted status may carry its detail in a separate historical line.
    // Keep that reason separate so a resumed/running job is never misclassified.
    const lastInterruption=summary.match(/Last interruption:\s*([^\r\n]{0,400})/i)?.[1]||'';
    const lastInterruptionReason=/No import progress for \d+ seconds/i.test(lastInterruption)?'watchdog-interrupted':/Native update fields could not be verified\. No write submitted/i.test(lastInterruption)?'update-fields-unverified':/Native keyword input changed/i.test(lastInterruption)?'keyword-input-changed':/Native create form changed before submission/i.test(lastInterruption)?'form-changed-before-submit':/Native import stopped/i.test(lastInterruption)?'interrupted':null;
    // Native modal observed in saved HTML: name/content controls and aria-label Save.
    // Scope Save to the same bounded ancestor, never read any field value.
    const names=document.querySelectorAll('input[name="name"]');
    let form=null,save=null,structuralForm=null;
    for(let i=0;i<Math.min(names.length,4);i++){
      let p=names[i].parentElement;
      for(let depth=0;p&&p!==document.body&&depth<9;depth++,p=p.parentElement){
        if(!p.querySelector('textarea[name="content"]'))continue;
        if(!structuralForm)structuralForm=p;
        const b=p.querySelector('button[aria-label="Save"],button[aria-label="Update"]');if(b){form=p;save=b;break;}
      }
      if(form)break;
    }
    // Sample editor state even outside imports. Prefer native dialog scope if present.
    const editorBase=form||structuralForm;
    const editor=editorBase?.closest('[role="dialog"],[aria-modal="true"]')||editorBase;
    loreEditorWitness(trigger,editor,save,!!job);
    if(!job){lastLoreForm=null;lastLoreSave=null;lastLoreWitness='';return;}
    const replaced=!!(lastLoreForm&&form&&(lastLoreForm!==form||lastLoreSave!==save));
    const removed=!!(lastLoreForm&&!form);
    if(form&&(!lastLoreForm||replaced))loreFormEpoch++;
    lastLoreForm=form;lastLoreSave=save;
    const state={phase,lastInterruptionReason,counts,formPresent:!!form,savePresent:!!save,saveEnabled:save?!(save.disabled||save.getAttribute('aria-disabled')==='true'):null,formEpoch:loreFormEpoch,hidden:document.hidden===true,qolHiddenPaused:document.documentElement?.classList.contains('ds-qol-hidden-tab-paused')===true};
    const sig=JSON.stringify(state);
    const saveClick=!!(clickedSave&&save===clickedSave);
    if(sig===lastLoreWitness&&!replaced&&!removed&&!saveClick)return;
    lastLoreWitness=sig;
    emit({type:'research',subtype:'lorebook-import-form-observed',trigger,...state,formReplaced:replaced,formRemoved:removed,saveClick});
  }
  function observeResearchNetwork(event){
    if(!settings?.recording||extensionContextInvalidated||isQolWorkerPage()||!/(?:xhr|fetch)-response$/.test(event.subtype||''))return event;
    try{
      const u=new URL(event.finalUrl||event.requestedUrl||event.url||'');
      if(!/(?:^|\.)(?:nd-api\.com|spicychat\.ai)$/i.test(u.hostname))return event;
      if(/^\/chat\/?$/.test(u.pathname)&&String(event.method||'').toUpperCase()==='POST')return {...event,...currentQuotaTier('generation-response')};
      observeProfileRole(event,u);
      if(loreImportContext()&&/\/lorebooks\/[^/]+(?:\/entries)?\/?$/.test(u.pathname))loreFormWitness('lorebook-response');
    }catch(_){}
    return event;
  }

  function handleBridgeNetworkEvent(event) {
    if (!event || event.type !== 'network') return false;
    event = observeResearchNetwork(event);
    const subtype = String(event.subtype || '');
    const requestId = event.requestId || null;
    if (/request$/.test(subtype) && requestId) {
      const prior = pendingNetwork.get(requestId);
      if (prior) clearTimeout(prior.timer);
      const timer = setTimeout(() => emitIncompleteNetwork(requestId, 'timeout'), NETWORK_PENDING_TIMEOUT_MS);
      let webVersionRequest=null;
      try {
        if(webVersionEvidence && webVersionEligible())webVersionRequest=webVersionEvidence.start(event,document);
      } catch (_) {} // Never affect ordinary network recording.
      pendingNetwork.set(requestId, { event, timer, webVersionRequest });
      return true;
    }
    if (/(?:response|error)$/.test(subtype) && requestId) {
      const pending = pendingNetwork.get(requestId);
      if (pending) {
        pendingNetwork.delete(requestId);
        clearTimeout(pending.timer);
        const req = pending.event;
        try {
          if(pending.webVersionRequest&&webVersionEligible())webVersionEvidence?.finish(event,pending.webVersionRequest,req,document);
        } catch (_) {} // No new requests or body reads.
        const combined = {
          ...req,
          ...event,
          bridgeProducerVersion: event.bridgeProducerVersion || null,
          bridgeProducerBuild: event.bridgeProducerBuild || null,
          body: event.body,
          headers: event.headers,
          requestBody: req.body,
          requestHeaders: req.headers,
          requestStartedAt: Number.isFinite(req.requestStartedAt) ? req.requestStartedAt : req.ts || null,
          requestCombined: true,
          requestFingerprint: event.requestFingerprint || req.requestFingerprint || null,
          initiator: event.initiator || req.initiator || null
        };
        // Same retained network event, before background endpoint filtering.
        const tk=toolkitCaps?.present?toolkitStats?.generation(combined):null;if(tk)combined.toolkitGenerationEvidence=tk;
        emit(combined);
      } else {
        const tk=toolkitCaps?.present?toolkitStats?.generation(event):null;if(tk)event={...event,toolkitGenerationEvidence:tk};
        emit(event);
      }
      return true;
    }
    emit(event);
    return true;
  }

  function flushTransientAggregates(reason = 'flush', pagehide = null) {
    for (const key of [...chatDraftBursts.keys()]) flushChatDraftBurst(key);
    flushDriverHeartbeatSummary();
    flushTrackerErrors();
    flushResourceAggregates();
    flushWorkerResourceAggregates();
    for (const requestId of [...pendingNetwork.keys()]) emitIncompleteNetwork(requestId, reason, pagehide);
    flushEventQueue();
  }

  // Bridge health is separate from content-script health: Safari/Orion can
  // allow a content script while preventing the injected MAIN-world bridge.
  // Only one startup timeout is used; no recurring background checks.
  let bridgeState = 'not-injected';
  let bridgeLoadedAt = 0;
  let bridgeAckAt = 0;
  let bridgeHealthTimer = null;
  let bridgeReportedVersion = null, bridgeReportedBuild = null;
  let bridgeStartTrigger = null;
  let bridgeAttemptCount = 0;
  let bootstrapState = 'waiting-settings';
  let collectorsInitialized = false;
  let bootstrapError = null;
  let bridgeDocumentListenerInstalled = false;
  function noteBridgeReady(method) {
    if (bridgeAckAt) return;
    bridgeAckAt = Date.now();
    bridgeState = 'ready';
    if (bridgeHealthTimer) { clearTimeout(bridgeHealthTimer); bridgeHealthTimer = null; }
    emit({ type: 'lifecycle', subtype: 'inspector-bridge-health', stage: 'ready', method,
      scriptLoaded: !!bridgeLoadedAt, elapsedMs: null });
  }
  function injectBridge(trigger = 'startup') {
    // The page bridge does not read stored settings or record anything by itself.
    // Launch it independently of the asynchronous settings reply, which may be
    // delayed/unsupported by some WebExtension compatibility layers.
    if (!['not-injected', 'waiting-document'].includes(bridgeState)) return;
    if (!contextAvailable()) { bridgeState = 'runtime-unavailable'; return; }
    const root = document.documentElement || document.head || document.body;
    if (!root) {
      bridgeState = 'waiting-document';
      if (!bridgeDocumentListenerInstalled) {
        bridgeDocumentListenerInstalled = true;
        const tryOnDocument = () => {
          if (!extensionContextInvalidated) injectBridge('document-ready');
        };
        document.addEventListener('DOMContentLoaded', tryOnDocument, { once: true });
        document.addEventListener('readystatechange', tryOnDocument, { once: true });
      }
      return;
    }
    const script = document.createElement('script');
    try { script.src = chrome.runtime.getURL('bridge.js'); }
    catch (error) {
      if (isInvalidatedContextError(error)) stopInvalidatedContext();
      else {
        bridgeState = 'url-error';
        emit({ type: 'error', subtype: 'inspector-bridge-health', stage: bridgeState,
          reason: 'bridge-resource-url-unavailable' });
      }
      return;
    }
    script.dataset.sciPageId = PAGE_ID;
    script.dataset.sciHistoricalResearch = settings?.recording===false?'off':'on';
    const startedAt = Date.now();
    bridgeStartTrigger = trigger;
    bridgeAttemptCount++;
    bridgeState = 'injected';
    script.onload = () => {
      bridgeLoadedAt = Date.now();
      if(settings)requestBridge('historical-model-research',{enabled:settings.recording===true&&!extensionContextInvalidated});
      if (!bridgeAckAt) {
        bridgeState = 'script-loaded';
        // A ping distinguishes a script tag load from an active page bridge.
        requestBridge('ping');
      }
      script.remove();
    };
    script.onerror = () => {
      if (bridgeAckAt) return;
      bridgeState = 'load-error';
      if (bridgeHealthTimer) { clearTimeout(bridgeHealthTimer); bridgeHealthTimer = null; }
      emit({ type: 'error', subtype: 'inspector-bridge-health', stage: bridgeState,
        reason: 'bridge-script-blocked-or-unavailable' });
      script.remove();
    };
    bridgeHealthTimer = setTimeout(() => {
      bridgeHealthTimer = null;
      if (bridgeAckAt || extensionContextInvalidated) return;
      bridgeState = bridgeLoadedAt ? 'no-handshake' : 'no-load-confirmation';
      emit({ type: 'error', subtype: 'inspector-bridge-health', stage: bridgeState,
        reason: bridgeLoadedAt ? 'page-bridge-did-not-respond' : 'bridge-load-not-confirmed',
        scriptLoaded: !!bridgeLoadedAt, elapsedMs: Date.now() - startedAt });
    }, 2500);
    try { root.appendChild(script); }
    catch (_) {
      bridgeState = 'injection-error';
      if (bridgeHealthTimer) { clearTimeout(bridgeHealthTimer); bridgeHealthTimer = null; }
      emit({ type: 'error', subtype: 'inspector-bridge-health', stage: bridgeState,
        reason: 'bridge-script-append-failed' });
    }
  }

  // This function is safe for the popup's on-demand diagnostic: if startup was
  // previously deferred, it attempts the missing injection just once. It never
  // reinjects after a definitive load/error/timeout stage.
  function ensureBridgeStarted(trigger) {
    if (bridgeState === 'not-injected' || bridgeState === 'waiting-document') injectBridge(trigger);
  }

  function connectionState() {
    const c = navigator.connection || navigator.mozConnection || navigator.webkitConnection || null;
    return {
      online: navigator.onLine !== false,
      effectiveType: c?.effectiveType || null,
      downlinkMbps: Number.isFinite(c?.downlink) ? c.downlink : null,
      rttMs: Number.isFinite(c?.rtt) ? c.rtt : null,
      saveData: typeof c?.saveData === 'boolean' ? c.saveData : null
    };
  }

  function interactionState() {
    return {
      visibilityState: document.visibilityState,
      hidden: document.hidden,
      windowFocused,
      documentHasFocus: document.hasFocus(),
      userIdle,
      idleForMs: Math.max(0, Date.now() - lastUserActivityAt),
      connectivity: connectionState()
    };
  }

  function noteActivity(kind) {
    const now = Date.now();
    lastUserActivityAt = now;
    if (userIdle) {
      userIdle = false;
      emit({ type: 'lifecycle', subtype: 'user-active', activityKind: kind || null, interaction: interactionState() });
    }
  }

  // Native navigation only: no generic click target, chat text, href or coordinates.
  const NATIVE_NAV_CONTROLS = Object.freeze({
    'NavigationHeader-MenuToggleButton':'sidebar',
    'Navigation-CreateMenuButton':'create',
    'Navigation-MyCreationsMenuButton':'my-creations'
  });
  const NATIVE_NAV_ITEMS = Object.freeze({
    create:['Navigation-CreateChatbotLink','nav-create-lorebook','nav-create-rulebook','nav-create-group','Navigation-CreateVoiceLink'],
    'my-creations':['Navigation-MyChatbotsLink','Navigation-MyLorebooksLink','nav-my-rulebooks','Navigation-MyGroupChatsLink','Navigation-MyVoicesLink']
  });
  const NATIVE_NAV_SELECTOR = Object.keys(NATIVE_NAV_CONTROLS).map(id=>`button[data-testid="${id}"]`).join(',');
  const NATIVE_NAV_LABELS = new Set(['Create','My Creations','Create-dropdown','My Creations-dropdown','navigation-button-menu-toggle-desktop']);
  let nativeNavPending=null, nativeNavSequence=0;
  function nativeNavLabel(button) {
    const aria=button.getAttribute('aria-label');
    if(aria!==null)return NATIVE_NAV_LABELS.has(aria)?aria:null;
    const label=button.textContent.trim().replace(/\s+/g,' ');
    return NATIVE_NAV_LABELS.has(label)?label:null;
  }
  function nativeNavSnapshot() {
    const nav=document.querySelector('nav[data-testid="Navigation"]');
    if(!nav)return {mode:'unavailable',declaredWidthPx:null,menus:{}};
    // Inline declaration, not a forced layout measurement. Preserve unknown modes.
    const match=String(nav.style.width||'').match(/^(\d+(?:\.\d+)?)px$/);
    const width=match?Number(match[1]):null;
    const mode=width===220?'full':width===54?'mini':'unknown';
    const menus={};
    for(const [control,menu] of Object.entries(NATIVE_NAV_CONTROLS)) {
      if(menu==='sidebar')continue;
      const b=nav.querySelector(`button[data-testid="${control}"]`);
      const aria=b?.getAttribute('aria-expanded');
      const chevron=b?.querySelector('.lucide-chevron-up')?'up':b?.querySelector('.lucide-chevron-down')?'down':null;
      const inlineItems=[],outsideItems=[];
      for(const id of NATIVE_NAV_ITEMS[menu]) {
        const selector=`[data-testid="${id}"]`;
        if(nav.querySelector(selector))inlineItems.push(id);
        // Known stable item identities only; no arbitrary portal text or links.
        if([...document.querySelectorAll(selector)].some(el=>!nav.contains(el)))outsideItems.push(id);
      }
      menus[menu]={present:!!b,label:b?nativeNavLabel(b):null,ariaExpanded:aria==='true'?true:aria==='false'?false:null,chevron,inlineItems,outsideItems};
    }
    return {mode,declaredWidthPx:width,menus};
  }
  function finishNativeNav(reason, sample=true) {
    const p=nativeNavPending;if(!p)return;
    nativeNavPending=null;clearTimeout(p.timer);
    if(!settings?.recording||!settings?.captureDom||extensionContextInvalidated)return;
    const sameRoute=p.path===location.pathname;
    emit({type:'dom',subtype:'native-navigation-result',navigationRef:p.ref,control:p.control,reason:sameRoute?reason:'route-changed',elapsedMs:Math.max(0,Math.round(performance.now()-p.started)),syntheticSidebarClicks:p.syntheticSidebarClicks,syntheticTargetClicks:p.syntheticTargetClicks,after:sample&&sameRoute?nativeNavSnapshot():null});
  }
  function observeNativeNavClick(e) {
    if(!settings?.recording||!settings?.captureDom||extensionContextInvalidated||isQolWorkerPage())return;
    const b=e.target?.closest?.(NATIVE_NAV_SELECTOR);
    const nav=b?.closest?.('nav[data-testid="Navigation"]');
    if(!b||!nav){if(nativeNavPending)finishNativeNav('intervening-click',false);return;}
    const control=NATIVE_NAV_CONTROLS[b.getAttribute('data-testid')];
    // QoL's current workaround dispatches a native hamburger click, then at
    // most one target click. Retain the original trusted activation and sample
    // its final state; these synthetic clicks are evidence, not attributed to
    // a particular extension, and are never counted as additional user clicks.
    if(e.isTrusted!==true){
      const p=nativeNavPending;
      if(p?.miniTarget&&(control==='sidebar'||control===p.control)&&p.path===location.pathname&&performance.now()-p.started<=1000){
        const field=control==='sidebar'?'syntheticSidebarClicks':'syntheticTargetClicks';
        p[field]++;
        if(p[field]>1){finishNativeNav('intervening-click',false);return;}
        clearTimeout(p.timer);p.timer=setTimeout(()=>{if(nativeNavPending===p)finishNativeNav('followup-sample');},Math.max(0,1100-(performance.now()-p.started)));
      }else if(p)finishNativeNav('intervening-click',false);
      return;
    }
    finishNativeNav('superseded',false);
    const ref=++nativeNavSequence;
    const before=nativeNavSnapshot();
    const p={ref,control,path:location.pathname,started:performance.now(),timer:null,miniTarget:before.mode==='mini'&&control!=='sidebar',syntheticSidebarClicks:0,syntheticTargetClicks:0};
    nativeNavPending=p;
    emit({type:'dom',subtype:'native-navigation-click',navigationRef:ref,control,label:nativeNavLabel(b),before});
    p.timer=setTimeout(()=>{if(nativeNavPending===p)finishNativeNav('followup-sample');},350);
  }

  function installInteractionCapture() {
    if (interactionCaptureInstalled) return;
    interactionCaptureInstalled = true;

    // Only direct human-input signals count as activity. A plain `scroll` event can
    // be generated programmatically by the page, so wheel/touch/pointer/keyboard/input
    // are safer for idle attribution.
    const activeEvents = ['pointerdown', 'keydown', 'input', 'touchstart', 'wheel'];
    for (const name of activeEvents) window.addEventListener(name, e => {
      if(e.isTrusted===true&&nativeNavPending)finishNativeNav('intervening-input',false);
      noteActivity(name);
      lastPhysicalInput = { ts:Date.now(), kind:name };
      if (name === 'wheel' || name === 'touchstart' || (name === 'keydown' && /^(?:ArrowUp|ArrowDown|PageUp|PageDown|Home|End|Space| )$/.test(String(e.key || '')))) lastScrollInputAt = Date.now();
    }, { capture: true, passive: true });
    window.addEventListener('touchmove', () => { if (Date.now()-lastPhysicalInput.ts < 3000) lastScrollInputAt=Date.now(); }, { capture:true, passive:true });
    window.addEventListener('scroll', noteScrollActivity, { capture:true, passive:true });

    // Do not register focus/blur in capture phase. Descendant controls fire focus
    // and blur too; catching those at window level made ordinary input focus look
    // like whole-window focus changes and reset the idle timer.
    window.addEventListener('focus', e => {
      if (e.target !== window) return;
      windowFocused = true;
      noteActivity('window-focus');
      emit({ type: 'lifecycle', subtype: 'window-focus', interaction: interactionState() });
      if(loreImportContext())loreFormWitness('window-focus');
    }, false);
    window.addEventListener('blur', e => {
      if (e.target !== window) return;
      if(nativeNavPending)finishNativeNav('intervening-input',false);
      windowFocused = false;
      emit({ type: 'lifecycle', subtype: 'window-blur', interaction: interactionState() });
      if(loreImportContext())loreFormWitness('window-blur');
    }, false);

    document.addEventListener('visibilitychange', () => {
      flushPendingDom();
      if(document.visibilityState!=='visible'&&nativeNavPending)finishNativeNav('intervening-input',false);
      windowFocused = document.hasFocus();
      emit({ type: 'lifecycle', subtype: 'visibility-change', visibilityState: document.visibilityState, interaction: interactionState() });
      observeNativeTier('visibility-change'); loreFormWitness('visibility-change');
      if(!document.hidden&&toolkitActive()&&!toolkitRefresh('visibility-return'))toolkitSeed('visibility-return');
    }, true);

    // Observe at window capture before QoL may stop the event at document.
    window.addEventListener('click', e => {
      try { observeNativeNavClick(e); } catch (_) {}
    }, {capture:true,passive:true});
    document.addEventListener('click', e => {
      if(!settings?.recording||!loreImportContext())return;
      const save=e.target?.closest?.('button[aria-label="Save"],button[aria-label="Update"]');
      if(save)loreFormWitness('save-click',save);
    }, {capture:true,passive:true});

    // Page Lifecycle API signals help distinguish a genuinely idle page from a tab
    // that Chrome froze, restored from BFCache, or discarded/reloaded.
    window.addEventListener('pageshow', e => {
      emit({ type: 'lifecycle', subtype: 'page-show', persisted: !!e.persisted, wasDiscarded: !!document.wasDiscarded, interaction: interactionState(), ...(e.persisted?{deliveryAfterRestore:inspectorDeliverySample()}: {}) });
      setTimeout(() => samplePagePressure('page-show'), 250);
    });
    window.addEventListener('pagehide', e => {
      flushPendingDom();
      finishNativeNav('pagehide',false);
      finalizeAbandonedGenerationWindows('page-hidden-before-dom-check');
      const at = Date.now();
      emit({ type: 'lifecycle', subtype: 'page-hide', ts: at, persisted: !!e.persisted, interaction: interactionState(), deliveryBeforeDeparture:inspectorDeliverySample() });
      flushTransientAggregates('pagehide', {at, persisted: !!e.persisted});
    });
    document.addEventListener('freeze', () => {
      flushPendingDom();
      finishNativeNav('freeze',false);
      finalizeAbandonedGenerationWindows('page-frozen-before-dom-check');
      emit({ type: 'lifecycle', subtype: 'page-freeze', interaction: interactionState() });
      flushTransientAggregates('freeze');
    });
    document.addEventListener('resume', () => {
      emit({ type: 'lifecycle', subtype: 'page-resume', interaction: interactionState() });
      setTimeout(() => samplePagePressure('resume'), 250);
    });

    // Explicit connectivity lifecycle events make short internet outages visible even
    // when no API request happens to be in flight at the time. navigator.onLine is
    // only a browser connectivity hint, so the Inspector keeps this separate from
    // actual request success/failure evidence.
    window.addEventListener('offline', () => {
      emit({ type: 'lifecycle', subtype: 'network-offline', connectivity: connectionState(), interaction: interactionState() });
    });
    window.addEventListener('online', () => {
      emit({ type: 'lifecycle', subtype: 'network-online', connectivity: connectionState(), interaction: interactionState() });
    });
    const connection = navigator.connection || navigator.mozConnection || navigator.webkitConnection || null;
    connection?.addEventListener?.('change', () => {
      emit({ type: 'lifecycle', subtype: 'network-connection-change', connectivity: connectionState(), interaction: interactionState() });
    });

    idleTimer = setInterval(() => {
      if (!userIdle && Date.now() - lastUserActivityAt >= IDLE_AFTER_MS) {
        userIdle = true;
        emit({ type: 'lifecycle', subtype: 'user-idle', idleThresholdMs: IDLE_AFTER_MS, interaction: interactionState() });
      }
    }, 10_000);
  }

  function makeDomStats() {
    return {
      totalMutations: 0, detailedChanges: 0, qolRelated: 0, qolOwned: 0, noOp: 0,
      researchStatusMutations: 0,
      replyTextChecksCoalesced: 0, fastSnapshotCacheHits: 0,
      hiddenReplyCheckPassesSkipped: 0, fastPatternCacheHits: 0,
      formattingSwapsCoalesced: 0, mobileSkippedMutationRecords: 0, mobileChildListOnly: IS_MOBILE_LIGHTWEIGHT,
      budgetSkippedMutationRecords: 0, budgetExceededCallbacks: 0, recordLimitCallbacks: 0,
      messageNodesAdded: 0, messageNodesRemoved: 0, observerCallbacks: 0,
      inspectorObserverMs: 0, inspectorObserverWallMs: 0,
      toolkitMutationCalls:0, toolkitCandidateMs:0, toolkitInspectionCalls:0, toolkitInspectionMs:0, toolkitCallbacks:0, toolkitSkippedCandidates:0,
      observerTimingContaminatedCallbacks: 0, observerTimingContaminatedWallMs: 0,
      fastModeCallbacks: 0, fastModeMutations: 0, fastModeReasons: new Map(),
      maxObserverCallbackMs: 0, observerCallbacksOver16ms: 0, observerCallbacksOver50ms: 0,
      patterns: new Map(), targets: new Map()
    };
  }
  function isLargeDomPressure() {
    return lastKnownDomElements >= LARGE_DOM_ELEMENT_THRESHOLD ||
      lastKnownMountedMessages >= LARGE_DOM_MESSAGE_THRESHOLD ||
      lastKnownJsHeapUsedBytes >= LARGE_DOM_HEAP_THRESHOLD_BYTES;
  }
  function isChatsRoute() { return /^\/chats(?:\/|$)/.test(location.pathname); }
  function domFastModeReason(mutations) {
    const count = mutations?.length || 0;
    if (IS_IOS_WEBKIT) return 'ios-webkit-lightweight';
    if (IS_MOBILE_LIGHTWEIGHT) return 'firefox-android-lightweight';
    if (isLargeDomPressure()) return 'large-dom-pressure';
    if (Date.now() < domSlowObserverUntil) return 'recent-slow-observer';
    if (count >= LARGE_MUTATION_BATCH_THRESHOLD) return 'large-mutation-batch';
    if (isChatsRoute() && lastKnownDomElements >= LARGE_LIST_DOM_ELEMENT_THRESHOLD) return 'large-chats-list';
    if (Date.now() < domFastModeUntil) return 'recent-large-batch';
    return null;
  }
  function domDetailSampleCap() {
    if (Date.now() < selfThrottleUntil) return 0;
    if (IS_MOBILE_LIGHTWEIGHT) return 1;
    if (Date.now() < domFastModeUntil) return 2;
    if (currentHighDetailDomMode()) return isLargeDomPressure() ? 8 : DOM_DETAIL_SAMPLE_CAP;
    return isLargeDomPressure() ? 2 : 4;
  }
  function bump(map, key, n = 1) { if (key) map.set(key, (map.get(key) || 0) + n); }
  function topMap(map, limit = 8) { return [...map.entries()].sort((a,b) => b[1] - a[1]).slice(0, limit).map(([value,count]) => ({ value, count })); }

  function elementFor(node) {
    if (!node) return null;
    if (node.nodeType === Node.ELEMENT_NODE) return node;
    return node.parentElement || null;
  }
  function safeAttr(el, name, max = 500) {
    try {
      const value = el?.getAttribute?.(name);
      return typeof value === 'string' ? value.slice(0, max) : null;
    } catch (_) { return null; }
  }
  function qolInfo(node) {
    const el = elementFor(node);
    if (!el) return { related: false, owned: false, feature: null };
    // Generic ds-* ancestry is NOT ownership. QoL intentionally puts a few ds-*
    // state classes on <html>; treating every descendant as QoL made essentially
    // the entire SpicyChat DOM look QoL-related. Only direct ds-* identity/classes
    // count as a generic QoL hint. Explicit data-ds-owned/data-ds-owner may own a
    // subtree and is therefore allowed to propagate through descendants.
    const own = el.closest?.('[data-ds-owned="1"],[data-ds-owner="qol"]') || null;
    const id = safeAttr(el, 'id', 250) || '';
    const cls = safeAttr(el, 'class', 500) || '';
    const directFeature = safeAttr(el, 'data-ds-feature', 160) || null;
    const directRelated = /^ds-/i.test(id) || /(^|\s)ds-/i.test(cls) || !!directFeature;
    return {
      related: !!own || directRelated,
      owned: !!own,
      feature: directFeature || safeAttr(own, 'data-ds-feature', 160) || null
    };
  }
  function isInspectorNoise(node) {
    const el = elementFor(node);
    if (!el) return false;
    const id = safeAttr(el, 'id', 250) || '';
    const cls = safeAttr(el, 'class', 500) || '';
    return /^sci-/i.test(id) || /(^|\s)(darkreader|sci-)/i.test(cls) || /^darkreader/i.test(id);
  }
  function isLowValueHeadNode(node) {
    if (!node) return false;
    const el = node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement;
    if (!el) return node.nodeType === Node.COMMENT_NODE;
    if (['SCRIPT','STYLE','LINK','NOSCRIPT'].includes(el.tagName)) return true;
    if (safeAttr(el, 'id', 250) === 'boot-loader' || el.closest?.('#boot-loader')) return true;
    return !!el.closest?.('head');
  }

  function isNormalChatRoute() { return /^\/chat\//.test(location.pathname); }
  function isStoryRoute() { return /^\/story\//.test(location.pathname); }
  function isQolWorkerPage() { return !!PAGE_ROLE?.startsWith('qol-') && PAGE_ROLE.endsWith('-worker'); }
  function mountedMessageKind() { return isStoryRoute() ? 'story' : (isNormalChatRoute() ? 'chat' : null); }

  function domTextMeta(value) {
    const text = String(value || '').replace(/\s+/g, ' ').trim();
    if (!text) return null;
    return { chars: text.length, fingerprint: traceFingerprint(text) };
  }

  function boundedNodeText(node, maxChars = 220, maxNodes = 40) {
    if (!node || maxChars <= 0 || maxNodes <= 0) return '';
    let out = '', seen = 0;
    const queue = [node];
    while (queue.length && seen < maxNodes && out.length < maxChars) {
      const cur = queue.shift();
      if (!cur) continue;
      seen++;
      if (cur.nodeType === Node.TEXT_NODE) {
        const value = String(cur.nodeValue || '').replace(/\s+/g, ' ').trim();
        if (value) out += (out ? ' ' : '') + value;
        continue;
      }
      if (cur.nodeType !== Node.ELEMENT_NODE) continue;
      const children = cur.childNodes ? [...cur.childNodes] : [];
      for (const child of children) {
        if (queue.length + seen >= maxNodes) break;
        queue.push(child);
      }
    }
    return out.trim().replace(/\s+/g, ' ').slice(0, maxChars);
  }

  function describeNode(node) {
    if (!node) return null;
    if (node.nodeType === Node.TEXT_NODE) {
      const qi = qolInfo(node);
      return { node: '#text', textMeta: domTextMeta(String(node.nodeValue || '').slice(0, 500)), dsRelated: qi.related, dsOwned: qi.owned, dsFeature: qi.feature };
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return { node: node.nodeName };
    const el = node;
    const qi = qolInfo(el);
    return {
      node: el.tagName?.toLowerCase(), id: safeAttr(el, 'id', 250),
      class: safeAttr(el, 'class', 250),
      role: safeAttr(el, 'role', 120), testid: safeAttr(el, 'data-testid', 180),
      state: safeAttr(el, 'data-state', 120), status: safeAttr(el, 'data-status', 120),
      dsRelated: qi.related, dsOwned: qi.owned, dsFeature: qi.feature,
      dsReason: safeAttr(el, 'data-ds-reason', 180),
      // Never persist page/message text from DOM mutation samples. Length + a
      // one-way fingerprint is sufficient for change/no-op diagnostics and avoids
      // leaking chat, Story, persona, Lorebook, or other user-authored content.
      textMeta: null
    };
  }
  function nodeLabel(desc) {
    if (!desc) return '(unknown)';
    if (desc.node === '#text') return '#text';
    const cls = String(desc.class || '').trim().split(/\s+/).filter(Boolean).slice(0, 3).map(x => `.${x}`).join('');
    return `${desc.node || 'node'}${desc.id ? `#${desc.id}` : ''}${cls}`.slice(0, 180);
  }
  function nodesTextMeta(nodes) {
    if (isLargeDomPressure()) return null;
    let out = '';
    // Keep text-change fingerprints very shallow. This is intentionally not a
    // content snapshot; it only helps identify same/changed mutation patterns.
    for (const n of [...nodes].slice(0, 6)) {
      if (out.length >= 256) break;
      const text = boundedNodeText(n, 256 - out.length, 8);
      if (text) out += (out ? ' ' : '') + text;
    }
    return domTextMeta(out);
  }

  function storyMessageRoot(el) {
    if (!el || !isStoryRoute()) return null;
    try { return el.matches?.(STORY_MESSAGE_SELECTOR) ? el : (el.closest?.(STORY_MESSAGE_SELECTOR) || null); } catch (_) { return null; }
  }
  function countMessageNodes(node) {
    const el = elementFor(node);
    if (!el) return 0;
    if (isStoryRoute()) {
      let n = el.matches?.(STORY_MESSAGE_SELECTOR) ? 1 : 0;
      try { n += el.querySelectorAll?.(STORY_MESSAGE_SELECTOR).length || 0; } catch (_) {}
      return n;
    }
    if (!isNormalChatRoute()) return 0;
    let n = /^message-/i.test(safeAttr(el, 'id', 250) || '') ? 1 : 0;
    try { n += el.querySelectorAll?.('[id^="message-"]').length || 0; } catch (_) {}
    return n;
  }
  let lastMountedMessageSampleAt = 0, cachedMountedMessageCount = null;
  function sampleMountedMessageCount(force = false) {
    if (!isNormalChatRoute() && !isStoryRoute()) return null;
    const now = Date.now();
    if (!force && cachedMountedMessageCount != null && now - lastMountedMessageSampleAt < 2000) return cachedMountedMessageCount;
    try {
      cachedMountedMessageCount = isStoryRoute()
        ? document.querySelectorAll(STORY_MESSAGE_SELECTOR).length
        : document.querySelectorAll('[id^="message-"]').length;
    } catch (_) { cachedMountedMessageCount = null; }
    lastMountedMessageSampleAt = now;
    return cachedMountedMessageCount;
  }

  function messageRelatedNode(node) {
    const el = elementFor(node);
    if (!el) return false;
    if (isStoryRoute()) return !!storyMessageRoot(el);
    if (!isNormalChatRoute()) return false;
    const id = safeAttr(el, 'id', 250) || '';
    if (/^message-/i.test(id)) return true;
    try { return !!el.closest?.('[id^="message-"]'); } catch (_) { return false; }
  }

  function isSuccessfulChatResponse(event) {
    if (event?.type !== 'network' || !/response$/.test(event.subtype || '')) return false;
    if (String(event.method || '').toUpperCase() !== 'POST' || !(event.status >= 200 && event.status < 300)) return false;
    try { return /\/chat$/.test(new URL(event.finalUrl || event.requestedUrl || event.url || '', location.href).pathname); } catch (_) { return false; }
  }

  function finalizeAbandonedGenerationWindows(reason) {
    if (!pendingGenerationRenders.size) return;
    for (const pending of pendingGenerationRenders.values()) {
      emit({type:'performance',subtype:'generation-dom-match-result',
        relatedRequestId:pending.requestId,generationResponseTs:pending.responseTs,
        status:pending.firstMessageDomTs?'signal-observed':pending.replyPresentAtResponse?'reply-already-present':'not-checked',
        reason,hasReplyId:!!pending.replyId,
        exactReplyPresentAtResponse:!!pending.replyPresentAtResponse,
        postResponseMessageMutationCount:pending.postMessageMutations||0,
        coverageLimited:true,signalConfidence:pending.matchedReplyId?'high':(pending.replyPresentAtResponse?'high':'unverified')});
    }
    pendingGenerationRenders.clear();
  }

  function scheduleGenerationFollowup(delayMs, reason, meta) {
    const scheduledAt = Date.now();

    const emitOrSample = (activeMeta, coalescedGenerations = 1) => {
      const actualDelayMs = Math.max(0, Date.now() - scheduledAt);
      const latenessMs = Math.max(0, actualDelayMs - delayMs);
      if (latenessMs > GENERATION_FOLLOWUP_MAX_LATENESS_MS) {
        emit({
          type: 'performance', subtype: 'generation-followup-skipped-late', reason,
          intendedDelayMs: delayMs, actualDelayMs, latenessMs,
          coalescedGenerations, ...activeMeta, interaction: interactionState()
        });
      } else {
        samplePagePressure(reason, { ...activeMeta, actualDelayMs, coalescedGenerations });
      }
      if(latenessMs<=GENERATION_FOLLOWUP_MAX_LATENESS_MS){const tk=pendingGenerationRenders.get(activeMeta?.relatedRequestId);if(tk?.route===location.pathname)toolkitExactReply(tk.replyId,reason,tk.requestId);}
      if (delayMs === GENERATION_RENDER_WINDOW_MS && activeMeta?.relatedRequestId) {
        const pending=pendingGenerationRenders.get(activeMeta.relatedRequestId);
        if (pending) {
          const pre=recentMessageDomChanges.filter(x=>x.ts>=pending.responseTs-1500 && x.ts<pending.responseTs && x.route===pending.route);
          const reason=pending.route!==location.pathname ? 'route-changed-before-dom-check' : pending.firstMessageDomTs ? 'post-response-mutation-observed'
            : pending.replyPresentAtResponse ? 'exact-reply-present-at-response'
            : pre.length ? 'possible-dom-mounted-before-network-response'
            : pending.replyId ? 'exact-reply-not-observed'
            : 'reply-id-unavailable-and-no-message-mutation';
          emit({type:'performance',subtype:'generation-dom-match-result',relatedRequestId:pending.requestId,
            generationResponseTs:pending.responseTs, status:pending.firstMessageDomTs?'signal-observed':pending.replyPresentAtResponse?'reply-already-present':(pending.route!==location.pathname || latenessMs>GENERATION_FOLLOWUP_MAX_LATENESS_MS?'not-checked':'unmatched'),
            reason, hasReplyId:!!pending.replyId, exactReplyPresentAtResponse:!!pending.replyPresentAtResponse,
            priorDomMutationCount:pre.length, postResponseMessageMutationCount:pending.postMessageMutations || 0,
            mountedMessagesAtResponse:pending.mountedMessagesAtResponse,
            replyTextObserved:!!pending.replyTextObserved,
            intendedDelayMs:delayMs,actualDelayMs,latenessMs,lateCheck:latenessMs>GENERATION_FOLLOWUP_MAX_LATENESS_MS, coverageLimited:document.hidden || latenessMs>GENERATION_FOLLOWUP_MAX_LATENESS_MS,
            signalConfidence:pending.firstMessageDomTs?(pending.matchedReplyId?'high':'low'):(pending.replyPresentAtResponse?'high':'unverified')});
        }
        pendingGenerationRenders.delete(activeMeta.relatedRequestId);
      }
    };

    // Hidden tabs may freeze timers for many minutes. Keep at most one pending
    // follow-up per delay while hidden so a resume cannot unleash hundreds of
    // obsolete full-DOM pressure scans.
    if (document.hidden) {
      const key = String(delayMs);
      const existing = hiddenGenerationFollowups.get(key);
      if (existing) {
        existing.count++;
        if (delayMs === GENERATION_RENDER_WINDOW_MS && existing.latestMeta?.relatedRequestId && existing.latestMeta.relatedRequestId !== meta?.relatedRequestId) {
          const replacedId = existing.latestMeta.relatedRequestId;
          const old = pendingGenerationRenders.get(replacedId);
          if (old) {
            emit({type:'performance', subtype:'generation-dom-match-result',
              relatedRequestId:replacedId, generationResponseTs:old.responseTs,
              status:old.firstMessageDomTs?'signal-observed':old.replyPresentAtResponse?'reply-already-present':'not-checked',
              reason:'hidden-tab-followup-coalesced', hasReplyId:!!old.replyId,
              exactReplyPresentAtResponse:!!old.replyPresentAtResponse,
              postResponseMessageMutationCount:old.postMessageMutations||0,
              signalConfidence:old.firstMessageDomTs?(old.matchedReplyId?'high':'low'):(old.replyPresentAtResponse?'high':'unverified'),
              coverageLimited:true, hiddenAtResponse:true });
            pendingGenerationRenders.delete(replacedId);
          }
        }
        existing.latestMeta = meta;
        return;
      }
      const state = { count: 1, latestMeta: meta, timer: null };
      state.timer = setTimeout(() => {
        hiddenGenerationFollowups.delete(key);
        emitOrSample(state.latestMeta || meta, state.count);
      }, delayMs);
      hiddenGenerationFollowups.set(key, state);
      return;
    }

    setTimeout(() => emitOrSample(meta, 1), delayMs);
  }

  // Uses the existing mutation observer and exact reply ID; no added observer,
  // content recording, text snapshots, or polling. This is NOT a paint metric.
  function noteExactReplyText(pending, phase) {
    if (!pending?.replyId || pending.replyTextObserved || pending.route !== location.pathname || document.hidden) return;
    const now=Date.now();
    if (now < pending.responseTs || now - pending.responseTs > GENERATION_RENDER_WINDOW_MS) return;
    const node=document.getElementById(`message-${pending.replyId}`);
    if (!node || !node.isConnected) return;
    const text=String(node.textContent||'').trim();
    if (!text) return;
    // Check geometry only on a candidate exact message, not on every mutation.
    const hasLayout=!!node.getClientRects?.().length;
    if (!hasLayout) return;
    pending.replyTextObserved=true;
    emit({type:'performance',subtype:'generation-reply-text-observed',
      relatedRequestId:pending.requestId,generationResponseTs:pending.responseTs,
      latencyMs:Math.max(0,now-pending.responseTs),phase,
      textChars:text.length,hasLayoutBox:true,exactReplyIdMatched:true,
      observation:'nonempty-text-in-exact-reply-container',
      paintConfirmed:false,interaction:interactionState()});
  }

  function beginGenerationRenderWindow(event) {
    if (!settings?.capturePerformance || !isSuccessfulChatResponse(event)) return;
    enableHighDetailDom('generation-response');
    const requestId = event.requestId || `chat-${Date.now()}`;
    const responseTs = Number.isFinite(event.responseReceivedAt) ? event.responseReceivedAt : Date.now();
    const meta = { relatedRequestId: requestId, generationResponseTs: responseTs, backendDurationMs: event.durationMs || null };
    let replyId = null, precedingId = null;
    try {
      const body = typeof event.body === 'string' ? JSON.parse(event.body) : event.body;
      const message = body?.message;
      if (message && typeof message === 'object') {
        if (/^[a-zA-Z0-9_-]{8,90}$/.test(String(message.id || ''))) replyId = String(message.id);
        if (/^[a-zA-Z0-9_-]{8,90}$/.test(String(message.prev_id || ''))) precedingId = String(message.prev_id);
      }
    } catch (_) {}
    toolkitExactReply(replyId,'generation-response',requestId);
    const replyPresentAtResponse = !!(replyId && isNormalChatRoute() && document.getElementById(`message-${replyId}`));
    const pending = { requestId, responseTs, firstMessageDomTs: null,
      replyId, precedingId, replyPresentAtResponse, matchedReplyId:false,
      route:location.pathname, postMessageMutations:0,
      mountedMessagesAtResponse: Number.isFinite(lastKnownMountedMessages) ? lastKnownMountedMessages : null };
    pendingGenerationRenders.set(requestId, pending);
    if (replyPresentAtResponse) noteExactReplyText(pending, 'already-present-at-response');
    const responsePressure = samplePagePressure('generation-response', meta);
    if (Number.isFinite(responsePressure?.mountedMessages)) pending.mountedMessagesAtResponse = responsePressure.mountedMessages;
    scheduleGenerationFollowup(2_000, 'generation-followup-2s', meta);
    scheduleGenerationFollowup(GENERATION_RENDER_WINDOW_MS, 'generation-followup-8s', meta);
  }

  function addedReplyNode(mutation, id) {
    if (!id || mutation?.type !== 'childList') return false;
    const targetId = `message-${id}`;
    // Only inspect added elements when a network response supplies an exact ID.
    // Never read their text. The query is scoped to each newly attached subtree.
    for (const node of mutation.addedNodes || []) {
      if (node.nodeType !== Node.ELEMENT_NODE) continue;
      if (node.id === targetId) return true;
      try { if (node.querySelector?.(`[id="${targetId}"]`)) return true; } catch (_) {}
    }
    return false;
  }

  function noteGenerationMessageDom(item, mutation, callbackReplyChecks = null, hiddenAtCallback = false) {
    if (!item) return;
    // Retain a bounded, content-free history even if the DOM changes before
    // the network completion signal arrives (common with streamed responses).
    const now=Date.now();
    if (item.messageRelated || item.generationContentAdded === true || (item.messageNodesAdded || 0) > 0) {
      // Bound work in rapid/automated chats. A missed observation stays missing.
      if (pendingGenerationRenders.size && hiddenAtCallback) {
        // noteExactReplyText cannot record hidden-page layout evidence. Avoid
        // rebuilding the pending array for every hidden mutation. This does
        // not skip exact node matching, tentative signals or final checks.
        domStats.hiddenReplyCheckPassesSkipped++;
      } else if (pendingGenerationRenders.size) {
        const pendingText=[...pendingGenerationRenders.values()].slice(-6);
        for (const pending of pendingText) {
          if (callbackReplyChecks?.has(pending)) { domStats.replyTextChecksCoalesced++; continue; }
          callbackReplyChecks?.add(pending);
          noteExactReplyText(pending,'post-response-mutation');
        }
      }
    }
    const meaningful = item.generationContentAdded === true || (item.messageNodesAdded || 0) > 0;
    if (meaningful) {
      recentMessageDomChanges.push({ts:now,route:location.pathname,count:item.messageNodesAdded || 0});
      while (recentMessageDomChanges.length > 30 || (recentMessageDomChanges[0] && now-recentMessageDomChanges[0].ts > 12000)) recentMessageDomChanges.shift();
    }
    if (!pendingGenerationRenders.size) return;
    const storySignal = isStoryRoute() && item.generationContentAdded === true;
    const normalSignal = isNormalChatRoute() && (item.messageNodesAdded || 0) > 0;
    if (!storySignal && !normalSignal) return;
    const candidates = [...pendingGenerationRenders.values()]
      .filter(x => !x.firstMessageDomTs && now >= x.responseTs && now-x.responseTs <= GENERATION_RENDER_WINDOW_MS)
      .sort((a,b) => b.responseTs-a.responseTs);
    const active = candidates[0];
    if (!active) return;
    active.postMessageMutations++;
    const matchedReplyId = normalSignal && addedReplyNode(mutation, active.replyId);
    // Previous-message reinsertion is common during React list reconstruction.
    // The previous user's ID is evidence of a tree transition, not the bot reply.
    const priorOnly = normalSignal && !matchedReplyId && addedReplyNode(mutation, active.precedingId);
    const mountedNow = matchedReplyId || storySignal ? sampleMountedMessageCount(true) : sampleMountedMessageCount();
    const baseline = active.mountedMessagesAtResponse;
    const haveCounts = Number.isFinite(baseline) && Number.isFinite(mountedNow);
    const mountedDelta = haveCounts ? mountedNow-baseline : null;
    const treeTransition = normalSignal && (item.messageNodesAdded || 0) >= 2 && (item.messageNodesRemoved || 0) >= 1;
    // Allow a same-count native message-tree rebuild as a *tentative* signal.
    // Only an exact reply-ID match is strong evidence of the bot reply's DOM node.
    if (!matchedReplyId && !storySignal && !treeTransition && !(mountedDelta > 0 && !priorOnly)) return;
    active.firstMessageDomTs = now;
    active.matchedReplyId=matchedReplyId;
    if (matchedReplyId && !active.replyTextObserved) requestAnimationFrame(() => noteExactReplyText(active,'next-animation-frame'));
    const signalKind = storySignal ? 'story-content-added-unverified'
      : matchedReplyId ? 'reply-id-node-added'
      : treeTransition ? 'message-tree-reconstructed-unverified' : 'message-count-increased-unverified';
    const signalConfidence = matchedReplyId ? 'high' : (storySignal ? 'medium' : 'low');
    emit({
      type:'performance', subtype:'generation-response-dom-signal', renderSignalVersion:3,
      relatedRequestId:active.requestId, generationResponseTs:active.responseTs,
      latencyMs:Math.max(0,now-active.responseTs), signalKind, signalConfidence,
      matchedReplyId:!!matchedReplyId, priorMessageReinserted:!!priorOnly,
      mutationKind:item.kind||null, messageNodesAdded:item.messageNodesAdded||0,
      messageNodesRemoved:item.messageNodesRemoved||0,
      generationContentAdded:item.generationContentAdded===true,
      mountedMessagesAtResponse:Number.isFinite(baseline)?baseline:null,
      mountedMessages:mountedNow, mountedDelta, mountedMessageKind:mountedMessageKind(),
      interaction:interactionState()
    });
  }

  function noteLongTaskSpike(entry) {
    const now = Date.now();
    const durationMs = Math.round((entry.duration || 0) * 10) / 10;
    recentLongTasks.push({ ts: now, durationMs });
    const scroll=activeScrollSample;
    const taskStarted=Math.round(performance.timeOrigin+(entry.startTime||0));
    const taskEnded=taskStarted+durationMs;
    if (scroll && taskStarted<=scroll.lastTs+1200 && taskEnded>=scroll.startTs-150) { scroll.longTasks++; scroll.longTaskMs+=durationMs; }
    while (recentLongTasks.length && now - recentLongTasks[0].ts > AUTO_LAG_WINDOW_MS) recentLongTasks.shift();
    if (durationMs >= 500) enableHighDetailDom('long-task');
    if (document.hidden) return;
    const rollingMs = recentLongTasks.reduce((n,x)=>n+x.durationMs,0);
    const worstMs = recentLongTasks.reduce((m,x)=>Math.max(m,x.durationMs),0);
    if (now - lastAutoLagSpikeAt < AUTO_LAG_COOLDOWN_MS) return;
    if (durationMs < 1000 && rollingMs < 2000) return;
    lastAutoLagSpikeAt = now;
    enableHighDetailDom('auto-lag-spike');
    const spikeId = `lag-${now.toString(36)}`;
    emit({ type: 'performance', subtype: 'auto-lag-spike', spikeId, rollingWindowMs: AUTO_LAG_WINDOW_MS, rollingLongTaskMs: Math.round(rollingMs*10)/10, longTaskCount: recentLongTasks.length, worstLongTaskMs: Math.round(worstMs*10)/10, interaction: interactionState() });
    samplePagePressure('auto-lag-spike', { spikeId });
    if (qolInternalsEnabled()) {
      // Flush already-queued QoL spans shortly AFTER the busy interval,
      // without turning on tracing or running a synchronous metrics scan.
      setTimeout(() => {
        if (qolInternalsEnabled()) dispatchQolDiagnosticRequest(QOL_PROTOCOL_V2,'request-trace-flush','auto-lag-spike');
      },750);
    }
    setTimeout(() => samplePagePressure('auto-lag-followup-10s', { spikeId }), 10_000);
  }

  function passiveQolIdentity() {
    const root = document.documentElement;
    if (!root) return null;
    const version = String(root.dataset?.dsQolVersion || '').trim();
    const build = String(root.dataset?.dsQolBuild || '').trim();
    const revision = String(root.dataset?.dsQolRevision || '').trim();
    const protocol = String(root.dataset?.dsQolDiagnosticProtocol || '').trim();
    if (!version && !build && !revision && !protocol) return null;
    return {
      version: version || null,
      build: build || null,
      revision: revision || null,
      protocol: protocol || null
    };
  }

  function pagePressureSnapshot(reason = 'periodic', extra = {}) {
    // Once a hidden stress chat is very large, avoid re-walking the entire DOM
    // for every single generation response. Mutation batches still keep the
    // mounted-message count fresh; periodic/marker/resume snapshots continue to
    // take the full DOM/Resource Timing sample.
    const lightweightLargeDom = document.hidden && isLargeDomPressure() && /^generation-/.test(reason);
    let domElements = lightweightLargeDom ? lastKnownDomElements : null;
    if (!lightweightLargeDom) { try { domElements = document.getElementsByTagName('*').length; } catch (_) {} }
    const mountedMessages = lightweightLargeDom ? sampleMountedMessageCount(false) : sampleMountedMessageCount(true);
    const mem = performance.memory || null;
    return {
      type: 'performance', subtype: 'page-pressure', reason,
      pressureSampleMode: lightweightLargeDom ? 'large-dom-lightweight' : 'full',
      domElements,
      mountedMessages,
      mountedMessageKind: mountedMessageKind(),
      jsHeapUsedBytes: Number.isFinite(mem?.usedJSHeapSize) ? mem.usedJSHeapSize : null,
      jsHeapTotalBytes: Number.isFinite(mem?.totalJSHeapSize) ? mem.totalJSHeapSize : null,
      jsHeapLimitBytes: Number.isFinite(mem?.jsHeapSizeLimit) ? mem.jsHeapSizeLimit : null,
      resourceEntries: lightweightLargeDom ? null : (() => { try { return performance.getEntriesByType('resource').length; } catch (_) { return null; } })(),
      resourceTimingCapacityHint: RESOURCE_TIMING_BUFFER_SIZE,
      interaction: interactionState(),
      qolIdentity: passiveQolIdentity(),
      ...extra
    };
  }
  function samplePagePressure(reason = 'periodic', extra = {}) {
    if (!settings?.recording || !settings?.capturePerformance) return null;
    lastPressureSampleAt = Date.now();
    if(!/^generation-/.test(reason)){observeNativeTier('pressure-sample');sampleDriverLink();}
    observeQuotaButton();
    const now = Date.now();
    // Generation stress tests can request three snapshots per reply. Reuse
    // recent DOM/resource measurements instead of synchronously walking the
    // whole page again; keep a distinct event and request ID for correlation.
    const generation = /^generation-(?:response|followup-2s|followup-8s)$/.test(reason);
    const age = now - lastFullPressureAt;
    const sameRoute = lastFullPressureRoute === location.pathname;
    const hasFreshCache = !!lastFullPressureSnapshot && lastFullPressureAt > 0 &&
      age >= 0 && age <= GENERATION_PRESSURE_CACHE_MAX_AGE_MS && sameRoute;
    // Cached DOM elements are intentionally approximate; mounted-message count,
    // heap use, and the request correlation remain fresh. Do not scan the full
    // document three times for every generation in sustained stress tests.
    const reuse = generation && hasFreshCache;
    const sampleDecision = reuse ? 'reused' : !generation ? 'normal-full'
      : !lastFullPressureSnapshot ? 'cold-start'
      : !sameRoute ? 'route-changed' : age > GENERATION_PRESSURE_CACHE_MAX_AGE_MS
        ? 'expired' : 'clock-reset';
    const snapshot = reuse ? {
      type: 'performance', subtype: 'page-pressure', reason,
      // Cache only the measured DOM count, never request-specific metadata.
      domElements: lastFullPressureSnapshot.domElements,
      resourceTimingCapacityHint: RESOURCE_TIMING_BUFFER_SIZE,
      ...extra,
      pressureSampleMode: 'generation-recent-cache',
      pressureSamplerVersion: PRESSURE_SAMPLER_VERSION,
      pressureCacheDecision: sampleDecision,
      cachedMeasurementAgeMs: age,
      // Never carry over request IDs or event timing from another generation.
      mountedMessages: sampleMountedMessageCount(false),
      mountedMessageKind: mountedMessageKind(),
      jsHeapUsedBytes: Number.isFinite(performance.memory?.usedJSHeapSize) ? performance.memory.usedJSHeapSize : null,
      jsHeapTotalBytes: Number.isFinite(performance.memory?.totalJSHeapSize) ? performance.memory.totalJSHeapSize : null,
      jsHeapLimitBytes: Number.isFinite(performance.memory?.jsHeapSizeLimit) ? performance.memory.jsHeapSizeLimit : null,
      resourceEntries: null, interaction: interactionState(), qolIdentity: passiveQolIdentity()
    } : {
      ...pagePressureSnapshot(reason, extra),
      pressureSamplerVersion: PRESSURE_SAMPLER_VERSION,
      pressureCacheDecision: sampleDecision
    };
    // A large-DOM lightweight sample is not a fresh full DOM measurement.
    if (!reuse && snapshot.pressureSampleMode === 'full' && Number.isFinite(snapshot.domElements)) {
      lastFullPressureSnapshot = { domElements: snapshot.domElements };
      lastFullPressureAt = now; lastFullPressureRoute = location.pathname;
    }
    if (Number.isFinite(snapshot.domElements)) lastKnownDomElements = snapshot.domElements;
    if (Number.isFinite(snapshot.mountedMessages)) lastKnownMountedMessages = snapshot.mountedMessages;
    if (Number.isFinite(snapshot.jsHeapUsedBytes)) lastKnownJsHeapUsedBytes = snapshot.jsHeapUsedBytes;
    // Reuse existing foreground non-generation samples; no new poll or observer.
    if(!generation&&!document.hidden&&webVersionEligible()&&/^\/(?:[a-z]{2}\/)?(?:chat|story)\//i.test(location.pathname)){
      try { const research=globalThis.SCIGenerationResearch?.mounted(document);if(research)snapshot.generationResearch=research; } catch (_) {}
    }
    snapshot.inspectorSelfSample=inspectorSelfSample();
    emit(snapshot);
    return snapshot;
  }
  function startPressureSampling() {
    if (pressureTimer || !settings?.recording || !settings?.capturePerformance) return;
    pressureTimer = setInterval(() => {
      if (!settings?.recording || !settings?.capturePerformance) return;
      const now = Date.now();
      const interval = document.hidden ? PRESSURE_HIDDEN_MS : PRESSURE_VISIBLE_MS;
      if (now - lastPressureSampleAt >= interval) samplePagePressure(document.hidden ? 'periodic-hidden' : 'periodic-visible');
    }, 30_000);
    setTimeout(() => samplePagePressure('startup'), 3000);
  }
  function stopPressureSampling() {
    if (!pressureTimer) return;
    clearInterval(pressureTimer);
    pressureTimer = null;
  }

  function captureMutation(m) {
    if (isInspectorNoise(m.target) || isLowValueHeadNode(m.target)) return null;
    const target = describeNode(m.target);
    const item = { kind: m.type, target, added: [], removed: [], attribute: m.attributeName || null, messageRelated: messageRelatedNode(m.target) };
    let related = !!target?.dsRelated;
    let owned = !!target?.dsOwned;
    let noOp = false;
    let pattern = `${m.type}:${nodeLabel(target)}`;

    if (m.type === 'attributes') {
      item.oldValue = redactString(m.oldValue == null ? null : String(m.oldValue).slice(0, 500));
      const current = elementFor(m.target)?.getAttribute?.(m.attributeName);
      item.newValue = redactString(current == null ? null : String(current).slice(0, 500));
      noOp = item.oldValue === item.newValue;
      pattern = `${nodeLabel(target)} @${m.attributeName} ${JSON.stringify(item.oldValue)}â†’${JSON.stringify(item.newValue)}`;
    } else if (m.type === 'characterData') {
      item.oldTextMeta = domTextMeta(String(m.oldValue || ''));
      item.newTextMeta = domTextMeta(String(m.target?.data || ''));
      noOp = !!item.oldTextMeta && !!item.newTextMeta && item.oldTextMeta.fingerprint === item.newTextMeta.fingerprint;
      pattern = `${nodeLabel(target)} text ${noOp ? 'same' : 'changed'}`;
    } else if (m.type === 'childList') {
      const addedAll = [...m.addedNodes].filter(n => !isInspectorNoise(n) && !isLowValueHeadNode(n));
      const removedAll = [...m.removedNodes].filter(n => !isInspectorNoise(n) && !isLowValueHeadNode(n));
      item.added = addedAll.slice(0, 10).map(describeNode);
      item.removed = removedAll.slice(0, 10).map(describeNode);
      item.addedCount = addedAll.length;
      item.removedCount = removedAll.length;
      if (!addedAll.length && !removedAll.length) return null;
      // Attribute against every changed node, not only the bounded detail sample.
      for (const n of [...addedAll, ...removedAll]) {
        const qi = qolInfo(n);
        related ||= qi.related;
        owned ||= qi.owned;
      }
      item.messageNodesAdded = addedAll.reduce((n, x) => n + countMessageNodes(x), 0);
      item.messageNodesRemoved = removedAll.reduce((n, x) => n + countMessageNodes(x), 0);
      item.messageRelated ||= item.messageNodesAdded > 0 || item.messageNodesRemoved > 0 || addedAll.some(messageRelatedNode) || removedAll.some(messageRelatedNode);
      const oldTextMeta = nodesTextMeta(removedAll);
      const newTextMeta = nodesTextMeta(addedAll);
      if (oldTextMeta || newTextMeta) {
        item.oldTextMeta = oldTextMeta;
        item.newTextMeta = newTextMeta;
        noOp = !!oldTextMeta && !!newTextMeta && oldTextMeta.fingerprint === newTextMeta.fingerprint;
        pattern = `${nodeLabel(target)} children text ${noOp ? 'same' : 'changed'} +${addedAll.length}/-${removedAll.length}`;
      } else pattern = `${nodeLabel(target)} children +${addedAll.length}/-${removedAll.length}`;
      if (isStoryRoute() && addedAll.length && storyMessageRoot(elementFor(m.target))) item.generationContentAdded = true;
    }

    item.dsRelated = related;
    item.dsOwned = owned;
    item.dsFeature = target?.dsFeature || [...item.added, ...item.removed].find(x => x?.dsFeature)?.dsFeature || null;
    item.noOp = noOp;
    item.pattern = redactString(pattern).slice(0, 500);
    return item;
  }

  function qolInfoFast(node, budget) {
    const el = elementFor(node);
    if (!el) return { related: false, owned: false, feature: null };
    const id = safeAttr(el, 'id', 180) || '';
    const cls = safeAttr(el, 'class', 240) || '';
    const feature = safeAttr(el, 'data-ds-feature', 120) || null;
    const directOwned = safeAttr(el, 'data-ds-owned', 20) === '1' || safeAttr(el, 'data-ds-owner', 30) === 'qol';
    let owned = directOwned;
    let inheritedFeature = null;
    // Ancestor ownership is useful evidence but `closest()` on every one of thousands
    // of native list mutations defeats the point of fast mode. Spend a tiny shared
    // budget per callback, then rely on direct ds-* identity for the rest.
    if (!owned && budget && budget.qolAncestorScans > 0) {
      budget.qolAncestorScans--;
      try {
        const own = el.closest?.('[data-ds-owned="1"],[data-ds-owner="qol"]') || null;
        owned = !!own;
        inheritedFeature = safeAttr(own, 'data-ds-feature', 120) || null;
      } catch (_) {}
    }
    const directRelated = /^ds-/i.test(id) || /(^|\s)ds-/i.test(cls) || !!feature;
    return { related: owned || directRelated, owned, feature: feature || inheritedFeature };
  }

  function describeNodeFast(node, budget) {
    if (!node) return null;
    if (node.nodeType === Node.TEXT_NODE) {
      const qi = qolInfoFast(node, budget);
      return { node: '#text', dsRelated: qi.related, dsOwned: qi.owned, dsFeature: qi.feature };
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return { node: node.nodeName };
    const el = node;
    const qi = qolInfoFast(el, budget);
    return {
      node: el.tagName?.toLowerCase(), id: safeAttr(el, 'id', 180), class: safeAttr(el, 'class', 180),
      role: safeAttr(el, 'role', 80), testid: safeAttr(el, 'data-testid', 120),
      dsRelated: qi.related, dsOwned: qi.owned, dsFeature: qi.feature,
      dsReason: safeAttr(el, 'data-ds-reason', 120), text: null
    };
  }

  function fastCountMessageNodes(node, budget) {
    if (!node || node.nodeType !== Node.ELEMENT_NODE) return 0;
    if (isStoryRoute()) {
      let count = node.matches?.(STORY_MESSAGE_SELECTOR) ? 1 : 0;
      if (count || !budget || budget.messageDescendantScans <= 0) return count;
      try {
        if ((node.childElementCount || 0) <= 160) {
          budget.messageDescendantScans--;
          count += node.querySelectorAll?.(STORY_MESSAGE_SELECTOR).length || 0;
        }
      } catch (_) {}
      return count;
    }
    if (!isNormalChatRoute()) return 0;
    const id = safeAttr(node, 'id', 180) || '';
    let count = /^message-/i.test(id) ? 1 : 0;
    if (count || !budget || budget.messageDescendantScans <= 0) return count;
    // Preserve generation/message-count evidence without recursively scanning every
    // changed subtree in giant mutation bursts. A small shared budget is enough for
    // the handful of wrapper insertions that may contain a message node.
    try {
      if ((node.childElementCount || 0) <= 160) {
        budget.messageDescendantScans--;
        count += node.querySelectorAll?.('[id^="message-"]').length || 0;
      }
    } catch (_) {}
    return count;
  }

  function fastSnapshot(node, budget) {
    if (!node) return null;
    const cache = budget.snapshots;
    if (cache.has(node)) { domStats.fastSnapshotCacheHits++; return cache.get(node); }
    const skip = isInspectorNoise(node) || isLowValueHeadNode(node);
    const result = {skip, description: null, label: undefined, messageRelated: undefined};
    // A single high-fanout record must not retain an unbounded snapshot cache.
    if (budget.snapshotCount < 512) { cache.set(node, result); budget.snapshotCount++; }
    return result;
  }
  function fastDescription(node, budget) {
    const snapshot = fastSnapshot(node, budget);
    if (!snapshot || snapshot.skip) return null;
    return snapshot.description ||= describeNodeFast(node, budget);
  }
  function captureMutationFast(m, budget) {
    const snapshot = fastSnapshot(m.target, budget);
    if (!snapshot || snapshot.skip) return null;
    const target = snapshot.description ||= describeNodeFast(m.target, budget);
    if (snapshot.messageRelated === undefined) snapshot.messageRelated = budget.chatRoute ? messageRelatedNode(m.target) : false;
    const item = { kind: m.type, target, added: [], removed: [], attribute: m.attributeName || null, messageRelated: snapshot.messageRelated, fastSummary: true };
    let related = !!target?.dsRelated;
    let owned = !!target?.dsOwned;
    let noOp = false;
    const label = snapshot.label ??= nodeLabel(target);
    let pattern = `${m.type}:${label}`;

    if (m.type === 'attributes') {
      item.oldValue = redactString(m.oldValue == null ? null : String(m.oldValue).slice(0, 240));
      const current = elementFor(m.target)?.getAttribute?.(m.attributeName);
      item.newValue = redactString(current == null ? null : String(current).slice(0, 240));
      noOp = item.oldValue === item.newValue;
      pattern = `${label} @${m.attributeName} ${noOp ? 'same' : 'changed'}`;
    } else if (m.type === 'characterData') {
      const oldValue = String(m.oldValue || '');
      const newValue = String(m.target?.data || '');
      noOp = oldValue === newValue;
      pattern = `${label} text ${noOp ? 'same' : 'changed'}`;
    } else if (m.type === 'childList') {
      const addedAll = [...m.addedNodes].filter(n => !fastSnapshot(n, budget)?.skip);
      const removedAll = [...m.removedNodes].filter(n => !fastSnapshot(n, budget)?.skip);
      if (!addedAll.length && !removedAll.length) return null;
      item.addedCount = addedAll.length;
      item.removedCount = removedAll.length;
      // Only sample a few changed nodes in fast mode. Full child text/identity walking
      // is intentionally skipped because native /chats rerenders can deliver thousands
      // of records in one callback.
      item.added = addedAll.slice(0, 3).map(n => fastDescription(n, budget));
      item.removed = removedAll.slice(0, 3).map(n => fastDescription(n, budget));
      for (const desc of [...item.added, ...item.removed]) {
        related ||= !!desc?.dsRelated;
        owned ||= !!desc?.dsOwned;
      }
      item.messageNodesAdded = addedAll.reduce((n, x) => n + fastCountMessageNodes(x, budget), 0);
      item.messageNodesRemoved = removedAll.reduce((n, x) => n + fastCountMessageNodes(x, budget), 0);
      item.messageRelated ||= item.messageNodesAdded > 0 || item.messageNodesRemoved > 0;
      if (isStoryRoute() && addedAll.length && storyMessageRoot(elementFor(m.target))) item.generationContentAdded = true;
      pattern = `${label} children +${addedAll.length}/-${removedAll.length}`;
    }

    item.dsRelated = related;
    item.dsOwned = owned;
    item.dsFeature = target?.dsFeature || [...item.added, ...item.removed].find(x => x?.dsFeature)?.dsFeature || null;
    item.noOp = noOp;
    const cached = budget.patterns?.get(pattern);
    if (cached !== undefined) { item.pattern = cached; domStats.fastPatternCacheHits++; }
    else {
      item.pattern = redactString(pattern).slice(0, 320);
      if (budget.patterns && budget.patterns.size < 128) budget.patterns.set(pattern, item.pattern);
    }
    return item;
  }

  function isKnownDialogueFormattingSwap(m) {
    // Exact high-volume pattern from QoL native-format-dialogue-fix: text <->
    // formatted span. Recognize by direct node identity; never walk descendants,
    // serialize message text, or call costly ownership/selector helpers for it.
    if (m.type !== 'childList' || m.addedNodes?.length !== 1 || m.removedNodes?.length !== 1) return false;
    const t = m.target;
    if (t?.nodeType !== Node.ELEMENT_NODE || t.tagName !== 'SPAN') return false;
    const cls = t.className;
    if (typeof cls !== 'string' || !cls.includes('leading-6') || !cls.includes('mb-[10px]') || !cls.includes('last:mb-0')) return false;
    const added = m.addedNodes[0], removed = m.removedNodes[0];
    if (!added || !removed) return false;
    const wrapper = added.nodeType === Node.ELEMENT_NODE && removed.nodeType === Node.TEXT_NODE ? added
      : removed.nodeType === Node.ELEMENT_NODE && added.nodeType === Node.TEXT_NODE ? removed : null;
    return !!(wrapper?.classList?.contains('ds-native-format-dialogue-fix'));
  }
  // Toolkit observations share the existing bounded mutation callback and
  // generation follow-ups. Scoped characterData/style subscriptions use the
  // SAME observer, only on known stats containers (never all chat text).
  const toolkitStats=globalThis.SCIToolkitStats;
  let toolkitScope=null, toolkitCaps=null, toolkitSeen=new Map(), toolkitObserved=new WeakSet(), toolkitObservedCount=0;
  let toolkitCoverageReasons=new Set(),toolkitLateSeen=new Set();
  function toolkitActive(){return !!toolkitStats&&!!settings?.recording&&!extensionContextInvalidated&&!isQolWorkerPage()&&(isNormalChatRoute()||isStoryRoute());}
  function toolkitBase(trigger){return {type:'research',conversationId:toolkitStats.route(location.href),trigger,toolkitVersion:toolkitCaps?.version||null,enabled:toolkitCaps?.enabled??null,messageIds:toolkitCaps?.messageIds??null,timestamps:toolkitCaps?.timestamps??null};}
  function toolkitCoverage(reason,omitted,trigger){
    // One marker per reason per route/capture epoch, a lower bound not a total.
    if(!toolkitActive()||toolkitCoverageReasons.has(reason))return;toolkitCoverageReasons.add(reason);
    emit({...toolkitBase(trigger),subtype:'toolkit-stats-coverage',reason,omitted:Math.min(1000000,Math.max(1,omitted||1))});
  }
  function toolkitObserveMessage(el,trigger,relatedRequestId=null,churn=null){
    if(!toolkitActive()||!settings.captureDom||!toolkitCaps?.present||!el?.isConnected)return;
    const p=toolkitStats.inspect(el,document,node=>{
    if(node&&domObserver&&!toolkitObserved.has(node)){
      if(toolkitObservedCount<8192){domObserver.observe(node,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['data-version-id','style','class','hidden','aria-hidden']});toolkitObserved.add(node);toolkitObservedCount++;}
      else toolkitCoverage('scope-limit',1,trigger);
    }});if(!p)return;
    const key=p.messageId,signature=JSON.stringify([p,toolkitCaps.enabled,document.hidden===true]);
    const lateKey=trigger==='generation-followup-8s'&&relatedRequestId?key+'|'+relatedRequestId:null;
    const late=lateKey&&!toolkitLateSeen.has(lateKey);if(late){if(toolkitLateSeen.size>=512)toolkitLateSeen.delete(toolkitLateSeen.values().next().value);toolkitLateSeen.add(lateKey);}
    // Repeated follow-ups of the same state do not produce new records.
    // A real direct-node change survives deduplication even if final state is unchanged.
    if(!late&&toolkitSeen.get(key)===signature&&!churn?.containerAdded&&!churn?.containerRemoved)return;
    if(toolkitSeen.size>=512&&!toolkitSeen.has(key))toolkitSeen.delete(toolkitSeen.keys().next().value);
    toolkitSeen.set(key,signature);
    emit({...toolkitBase(trigger),subtype:'toolkit-stats-observed',...p,classifierRevision:2,relatedRequestId,containerAdded:churn?.containerAdded??0,containerRemoved:churn?.containerRemoved??0,pageHidden:document.hidden===true});
  }
  function toolkitSeed(trigger){
    if(!toolkitActive()||!settings.captureDom||!toolkitCaps?.present)return;
    const list=document.querySelectorAll(toolkitStats.selector),limit=128;
    const started=performance.now();let i=0;for(;i<Math.min(list.length,limit);i++){if(i>=8&&performance.now()-started>8)break;toolkitObserveMessage(list[list.length-1-i],trigger);}
    if(list.length>i)toolkitCoverage('initial-limit',list.length-i,trigger);
    if(!list.length&&isStoryRoute())toolkitCoverage('identity-unavailable',1,trigger);
  }
  function toolkitRefresh(trigger){
    if(!toolkitActive()){if(toolkitScope!==null){toolkitScope=null;toolkitCaps=null;toolkitSeen.clear();toolkitLateSeen.clear();toolkitCoverageReasons.clear();}return;}
    const scope=location.pathname,changed=toolkitScope!==scope;
    if(changed){toolkitScope=scope;toolkitSeen.clear();toolkitLateSeen.clear();toolkitCoverageReasons.clear();toolkitCaps=null;}
    const next=toolkitStats.capabilities(document),different=JSON.stringify(next)!==JSON.stringify(toolkitCaps);
    if(changed||different){toolkitCaps=next;if(next.present){toolkitSeed(changed?trigger:'capability-change');return true;}}return false;
  }
  function toolkitReset(){toolkitScope=null;toolkitCaps=null;toolkitSeen.clear();toolkitObserved=new WeakSet();toolkitObservedCount=0;toolkitLateSeen.clear();toolkitCoverageReasons.clear();}
  function toolkitMutationChurn(batch,el,added,removed){
    if(!el||(!added&&!removed))return;
    if(!batch.toolkitChurn)batch.toolkitChurn=new Map();
    const c=batch.toolkitChurn.get(el)||{containerAdded:0,containerRemoved:0};
    c.containerAdded=Math.min(1000000,c.containerAdded+added);c.containerRemoved=Math.min(1000000,c.containerRemoved+removed);batch.toolkitChurn.set(el,c);
  }
  function toolkitMutation(m,batch,active=false){
    if(!active&&(!toolkitCaps?.present||!toolkitActive()||!settings.captureDom))return;
    const t=elementFor(m.target);if(!t)return;
    // Button state, disabled/pressed/expanded attributes, and ordinary message
    // content mutations cannot by themselves change the stats witness.
    if(m.type==='attributes'&&!['class','id','hidden','aria-hidden','style','data-testid','data-active-version-id','data-version-id'].includes(m.attributeName))return;
    if(m.type==='attributes'&&m.attributeName==='data-active-version-id'){const el=toolkitStats.messageRoot(t);if(el)batch.add(el);return;}
    // A callback-local cache avoids repeated closest()/matches() for streaming
    // text and attribute bursts. Only structural/header/stat targets need a root.
    const cache=batch.toolkitTargets||(batch.toolkitTargets=new WeakMap());let context=cache.get(t);
    if(!context){const stats=t.closest(toolkitStats.statsSelector),header=stats?null:t.closest('[data-testid="ChatBubbleHeader"]');
      const structural=!!(stats||header||t.matches(toolkitStats.selector)||t.matches('[data-testid="ChatBubble-Column"],[data-testid="ChatBubble"]'));
      context={stats:!!stats,structural,host:structural?toolkitStats.messageRoot(t):null,list:t.matches('[data-testid="ChatMessageList"]')};cache.set(t,context);}
    const {stats,structural,host,list}=context;
    if(m.type==='characterData'&&!stats)return;
    if(host)batch.add(host);
    if(m.type!=='childList')return;
    const added=m.addedNodes||[],removed=m.removedNodes||[];
    if(host){
      const countDirect=nodes=>{let n=0;for(let i=0;i<Math.min(nodes.length,32);i++){const x=nodes[i];if(x.nodeType===Node.ELEMENT_NODE&&x.matches(toolkitStats.statsSelector))n++;}return n;};
      if(removed.length>32)toolkitCoverage('mutation-limit',removed.length-32,'mutation');
      toolkitMutationChurn(batch,host,countDirect(added),countDirect(removed));
    }
    if(added.length>32&&(list||structural))toolkitCoverage('mutation-limit',added.length-32,'mutation');
    for(let i=0;i<Math.min(added.length,32)&&batch.size<32;i++){const n=added[i];
      if(n.nodeType!==Node.ELEMENT_NODE)continue;
      if(n.matches(toolkitStats.selector)){batch.add(n);continue;}
      if(n.matches(toolkitStats.statsSelector)||n.matches('[data-testid="ChatBubbleHeader"]')){const el=toolkitStats.messageRoot(n);if(el)batch.add(el);continue;}
      if(list||n.matches('[data-testid="ChatMessageList"]')||t.id==='root'||n.matches('[data-testid="ChatPage"],[data-testid="ChatAppearanceScope"]')){
        for(const el of n.querySelectorAll(toolkitStats.selector)){if(batch.size>=32){toolkitCoverage('mutation-limit',1,'mutation');break;}batch.add(el);}
      }
    }
    if(list){const removed=m.removedNodes||[];if(removed.length>32)toolkitCoverage('mutation-limit',removed.length-32,'mutation');for(let i=0;i<Math.min(removed.length,32);i++){const n=removed[i];if(n.nodeType!==Node.ELEMENT_NODE||n.isConnected)continue;const candidates=n.matches(toolkitStats.selector)?[n]:[];for(const el of candidates){const mid=toolkitStats.messageId(el);if(mid&&toolkitSeen.has(mid)){toolkitSeen.delete(mid);emit({...toolkitBase('unmount'),subtype:'toolkit-stats-observed',messageId:mid,classifierRevision:2,state:'unmounted',fields:[],visibility:'not-applicable',association:'unobserved',containers:0,pageHidden:document.hidden===true});}}}}
  }
  function toolkitExactReply(replyId,trigger,relatedRequestId){
    if(!toolkitActive()||!settings.captureDom||!toolkitStats.id(replyId))return;
    toolkitRefresh(trigger);if(!toolkitCaps?.present)return;
    const el=document.getElementById(`message-${replyId}`);if(el)toolkitObserveMessage(el,trigger,relatedRequestId);
  }
  function toolkitDelivery(name,raw,transport,observedAt=Date.now()){
    if(!toolkitActive()||!toolkitStats.deliveries.includes(name))return;
    let d=null;
    try{d=toolkitStats.delivery(name,raw,transport);}catch(_){d=toolkitStats.delivery(name,null,transport);} // Firefox may deny access to CustomEvent detail.
    if(!d)return;
    // Record the observer's receipt once, even if a later DOM check throws.
    try{toolkitRefresh('event-delivery');if(!toolkitCaps?.present)toolkitCoverage('toolkit-capability-unavailable',1,'event-delivery');}catch(_){}
    emit({...toolkitBase('event-delivery'),subtype:'toolkit-event-delivery',...d,ts:observedAt,observation:'page-event-observed',processing:'unobservable'});
    try{if(settings.captureDom&&toolkitCaps?.present)for(const row of d.rows.slice(0,16)){if(!row.messageId||row.conversationStatus==='conflicting'||row.eventConversationId&&row.eventConversationId!==toolkitStats.route(location.href))continue;const el=document.getElementById(`message-${row.messageId}`);if(el)toolkitObserveMessage(el,'event-delivery');}}catch(_){}
  }
  for(const name of toolkitStats?.deliveries||[]){
    // Capture at window sees document/element events too; avoid duplicate
    // listeners and never dispatch, acknowledge or alter the original event.
    window.addEventListener(name,e=>{const at=Date.now();let detail=null;try{detail=e.detail;}catch(_){}try{toolkitDelivery(name,detail,'custom-event',at);}catch(_){}},true);
  }
  function startDomObserver() {
    if (domObserver || !settings?.recording || !settings?.captureDom || isQolWorkerPage()) return;
    const begin = () => {
      if (!document.documentElement || domObserver) return;
      domObserver = new MutationObserver(mutations => {
        if(domTimer&&domBatchUrl!==location.href)flushPendingDom();
        const observerStarted = performance.now();
        const fastReason = domFastModeReason(mutations);
        if (fastReason) {
          domFastModeUntil = Math.max(domFastModeUntil, Date.now() + DOM_FAST_MODE_HOLD_MS);
          domStats.fastModeCallbacks++;
          domStats.fastModeMutations += mutations.length;
          bump(domStats.fastModeReasons, fastReason);
        }
        const highDetail = currentHighDetailDomMode();
        // A single childList record can replace hundreds of children even when
        // there are fewer than 80 total records. Detect that cheaply and use
        // summary-only capture instead of deep subtree/text traversal.
        let highFanout = false;
        for (let i=0; i<Math.min(mutations.length, DOM_CALLBACK_MAX_RECORDS); i++) {
          const m=mutations[i];
          if (m.type === 'childList' && ((m.addedNodes?.length || 0) + (m.removedNodes?.length || 0)) > 48) { highFanout=true; break; }
        }
        const useFastCapture = !!fastReason || highFanout || !highDetail || mutations.length > 80 || Date.now() < selfThrottleUntil;
        const hiddenAtCallback = document.hidden === true;
        const loreBucket=loreEditorScope()?loreEditorCounts[hiddenAtCallback?'hidden':'visible']:null;
        const callbackReplyChecks = hiddenAtCallback ? null : new Set();
        const fastBudget = { patterns: new Map(), snapshots: new WeakMap(), snapshotCount: 0, chatRoute: isNormalChatRoute() || isStoryRoute(), messageDescendantScans: IS_MOBILE_LIGHTWEIGHT ? 2 : (highDetail ? 12 : 8), qolAncestorScans: IS_MOBILE_LIGHTWEIGHT ? 2 : (highDetail ? 16 : 6) };
        const detailCap = domDetailSampleCap();
        let formattingSwaps = 0;
        const maxRecords = Math.min(mutations.length, DOM_CALLBACK_MAX_RECORDS);
        const toolkitBatch=new Set();
        if((toolkitScope!==null||toolkitActive())&&(toolkitScope!==location.pathname||mutations.slice(0,maxRecords).some(m=>m.target===document.documentElement&&m.attributeName==='data-sai-toolkit-capabilities')))toolkitRefresh('route-change');
        const toolkitOn=!!toolkitCaps?.present&&toolkitActive();if(toolkitOn)domStats.toolkitCallbacks++;
        const timeBudget = DOM_CALLBACK_BUDGET_MS + (highDetail && !IS_MOBILE_LIGHTWEIGHT ? 2 : 0);
        if (mutations.length > maxRecords) {
          domStats.budgetSkippedMutationRecords += mutations.length - maxRecords;
          if(loreBucket)loreBucket.recordLimitOmitted+=mutations.length-maxRecords;
          if(toolkitCaps?.present)toolkitCoverage('mutation-limit',mutations.length-maxRecords,'mutation');
          domStats.recordLimitCallbacks++;
          if (IS_MOBILE_LIGHTWEIGHT) domStats.mobileSkippedMutationRecords += mutations.length - maxRecords;
        }
        for (let i = 0; i < maxRecords; i++) {
          // Check elapsed time every fourth record, rather than inspecting a
          // giant burst to completion while chat rendering is stalled.
          if (i >= 4 && (i & 3) === 0 && performance.now() - observerStarted > timeBudget) {
            domStats.budgetSkippedMutationRecords += maxRecords - i;
            if(loreBucket)loreBucket.recordLimitOmitted+=maxRecords-i;
            if(toolkitCaps?.present)toolkitCoverage('mutation-limit',maxRecords-i,'mutation');
            if (IS_MOBILE_LIGHTWEIGHT) domStats.mobileSkippedMutationRecords += maxRecords - i;
            domStats.budgetExceededCallbacks++;
            domSlowObserverUntil = Math.max(domSlowObserverUntil, Date.now() + 30_000);
            break;
          }
          const m = mutations[i];
          if(loreBucket)loreEditorMutation(m,loreBucket);
          if(toolkitOn){if(toolkitBatch.size<32){const started=performance.now();toolkitMutation(m,toolkitBatch,true);domStats.toolkitMutationCalls++;domStats.toolkitCandidateMs+=Math.max(0,performance.now()-started);}else{domStats.toolkitSkippedCandidates++;toolkitCoverage('mutation-limit',1,'mutation');}}
          // Scoped text changes are for the Toolkit witness only, not generic DOM text capture.
          if(m.type==='characterData'||['data-sai-toolkit-capabilities','data-active-version-id','data-version-id','style'].includes(m.attributeName))continue;
          if (isResearchStatusMutation(m)) { observeResearchStatus(m); continue; }
          if (isKnownDialogueFormattingSwap(m)) {
            formattingSwaps++;
            continue;
          }
          const item = useFastCapture ? captureMutationFast(m, fastBudget) : captureMutation(m);
          if (!item) continue;
          domStats.totalMutations++;
          if (item.dsRelated) domStats.qolRelated++;
          if (item.dsOwned) domStats.qolOwned++;
          if (item.noOp) domStats.noOp++;
          noteGenerationMessageDom(item, m, callbackReplyChecks, hiddenAtCallback);
          domStats.messageNodesAdded += item.messageNodesAdded || 0;
          domStats.messageNodesRemoved += item.messageNodesRemoved || 0;
          bump(domStats.patterns, item.pattern);
          bump(domStats.targets, useFastCapture ? (fastBudget.snapshots.get(m.target)?.label ?? nodeLabel(item.target)) : nodeLabel(item.target));
          // Keep one representative example per unique mutation pattern. The aggregate
          // stats below still count every mutation, but repeated no-op writes no longer
          // balloon long captures by hundreds of MB.
          if (domQueue.length < detailCap && !domSamplePatterns.has(item.pattern)) {
            domSamplePatterns.add(item.pattern);
            domQueue.push(item);
          }
        }
        let toolkitInspected=0;for(const el of toolkitBatch){if(performance.now()-observerStarted>timeBudget){const omitted=toolkitBatch.size-toolkitInspected;domStats.toolkitSkippedCandidates+=omitted;toolkitCoverage('mutation-limit',omitted,'mutation');break;}const started=performance.now();toolkitObserveMessage(el,'mutation',null,toolkitBatch.toolkitChurn?.get(el));toolkitInspected++;domStats.toolkitInspectionCalls++;domStats.toolkitInspectionMs+=Math.max(0,performance.now()-started);}
        if (formattingSwaps) {
          // Aggregate all occurrences accurately without individually describing,
          // pattern-hashing, ancestor-checking, or saving three million examples.
          const pattern = 'span.leading-6.mb-[10px].last:mb-0 children +1/-1 [dialogue-fix swap]';
          domStats.totalMutations += formattingSwaps;
          domStats.qolRelated += formattingSwaps;
          domStats.formattingSwapsCoalesced += formattingSwaps;
          bump(domStats.patterns, pattern, formattingSwaps);
          bump(domStats.targets, 'span.leading-6.mb-[10px].last:mb-0', formattingSwaps);
          if (domQueue.length < detailCap && !domSamplePatterns.has(pattern)) {
            domSamplePatterns.add(pattern);
            domQueue.push({ kind:'childList', pattern, addedCount:1, removedCount:1,
              dsRelated:true, dsOwned:false, dsFeature:'native-format-dialogue-fix',
              fastSummary:true, collapsedCount:formattingSwaps, noOp:null,
              target:{node:'span',class:'leading-6 mb-[10px] last:mb-0'} });
          }
        }
        domStats.observerCallbacks++;
        const observerWallMs = Math.max(0, performance.now() - observerStarted);
        domStats.inspectorObserverWallMs += observerWallMs;
        // Hidden tabs can be descheduled in the middle of a callback. A multi-second
        // wall interval for only a handful of mutation records is not credible as
        // continuous Inspector CPU, so preserve it separately instead of inflating
        // self-overhead totals.
        const timingContaminated = (observerWallMs >= 1_000 && mutations.length <= 25) || (document.hidden && observerWallMs >= 5_000);
        if (timingContaminated) {
          domStats.observerTimingContaminatedCallbacks++;
          domStats.observerTimingContaminatedWallMs += observerWallMs;
        } else {
          domStats.inspectorObserverMs += observerWallMs;
          domStats.maxObserverCallbackMs = Math.max(domStats.maxObserverCallbackMs, observerWallMs);
          if (observerWallMs >= 16) domStats.observerCallbacksOver16ms++;
          if (observerWallMs >= 8) activateSelfThrottle('observer-callback', { observerWallMs: Math.round(observerWallMs * 1000) / 1000, mutationRecords: mutations.length });
          if (observerWallMs >= 50) {
            domStats.observerCallbacksOver50ms++;
            // A genuinely slow Inspector callback is itself a pressure signal. Keep the
            // lightweight capture path active for subsequent callbacks rather than
            // repeatedly paying the full-detail cost while the page is overloaded.
            domSlowObserverUntil = Math.max(domSlowObserverUntil, Date.now() + 120_000);
          }
        }
        if (!domTimer && (domStats.totalMutations || domStats.toolkitCallbacks || (loreBucket && Object.values(loreBucket).some(Boolean)))) {
          domBatchStartAt=Date.now();domBatchUrl=location.href;
          // Hidden My Chats churn needs counts, not four identical detail rows.
          // Keep foreground, chat, lore and high-detail windows unchanged.
          domBatchTargetMs=document.hidden&&location.pathname==='/chats'&&!highDetail&&!toolkitOn&&!loreBucket?2000:500;
          domTimer=setTimeout(flushDom,domBatchTargetMs);
        }
      });
      // Lite diagnostics: track structural churn and a compact set of state/class
      // changes. Avoid character-data and Inspector/QoL ownership attributes so the
      // observer measures page pressure without becoming part of that pressure.
      const observerOptions = IS_MOBILE_LIGHTWEIGHT
        ? { subtree: true, childList: true, attributes:true, attributeFilter:['data-sai-toolkit-capabilities'] }
        : { subtree: true, childList: true, attributes: true,
            attributeFilter: ['class','id','hidden','disabled','aria-hidden','aria-disabled','aria-expanded','aria-pressed','data-state','data-status','data-testid','data-sai-toolkit-capabilities','data-active-version-id'] };
      toolkitReset();
      domObserver.observe(document.documentElement, observerOptions);
      toolkitRefresh('initial');
    };
    if (document.documentElement) begin(); else document.addEventListener('DOMContentLoaded', begin, { once: true });
  }
  function stopDomObserver() { domObserver?.disconnect(); domObserver = null; toolkitReset(); resetLoreEditor(); }
  function flushPendingDom(){if(domTimer){clearTimeout(domTimer);flushDom();}}
  function flushDom() {
    domTimer = null;
    const batchPageUrl=domBatchUrl, batchStartAt=domBatchStartAt, batchTargetMs=domBatchTargetMs;
    domBatchUrl=null;domBatchStartAt=0;domBatchTargetMs=500;
    if (!domStats.totalMutations&&!domStats.toolkitCallbacks) {if(loreEditorCounts)loreFormWitness('dom-batch');return;}
    const flushStarted = performance.now();
    if(lastTierObservation==null||lastTierObservation==='unknown') {
      if(Date.now()-lastTierDomCheckAt>=30000){lastTierDomCheckAt=Date.now();observeNativeTier('dom-batch');}
    }
    loreFormWitness('dom-batch');
    const stats = {
      totalMutations: domStats.totalMutations,
      batchTargetMs, batchObservedMs:batchStartAt?Math.max(0,Date.now()-batchStartAt):0,
      researchStatusMutations: domStats.researchStatusMutations,
      formattingSwapsCoalesced: domStats.formattingSwapsCoalesced,
      replyTextChecksCoalesced: domStats.replyTextChecksCoalesced,
      fastSnapshotCacheHits: domStats.fastSnapshotCacheHits,
      hiddenReplyCheckPassesSkipped: domStats.hiddenReplyCheckPassesSkipped, fastPatternCacheHits: domStats.fastPatternCacheHits,
      mobileSkippedMutationRecords: domStats.mobileSkippedMutationRecords,
      budgetSkippedMutationRecords: domStats.budgetSkippedMutationRecords,
      budgetExceededCallbacks: domStats.budgetExceededCallbacks,
      recordLimitCallbacks: domStats.recordLimitCallbacks,
      mobileChildListOnly: domStats.mobileChildListOnly,
      formattingSwapNoOpCountUnknown: domStats.formattingSwapsCoalesced,
      detailedChanges: domQueue.length,
      summarizedChanges: Math.max(0, domStats.totalMutations - domQueue.length),
      detailSampling: 'unique-pattern',
      detailSampleCap: domDetailSampleCap(),
      qolRelated: domStats.qolRelated,
      qolOwned: domStats.qolOwned,
      noOp: domStats.noOp,
      messageNodesAdded: domStats.messageNodesAdded,
      messageNodesRemoved: domStats.messageNodesRemoved,
      observerCallbacks: domStats.observerCallbacks,
      toolkitObserver: {callbacks:domStats.toolkitCallbacks,mutationCalls:domStats.toolkitMutationCalls,candidateWallMs:Math.round(domStats.toolkitCandidateMs*1000)/1000,inspectionCalls:domStats.toolkitInspectionCalls,inspectionWallMs:Math.round(domStats.toolkitInspectionMs*1000)/1000,skippedCandidates:domStats.toolkitSkippedCandidates},
      inspectorObserverMs: Math.round(domStats.inspectorObserverMs * 1000) / 1000,
      inspectorObserverWallMs: Math.round(domStats.inspectorObserverWallMs * 1000) / 1000,
      observerTimingContaminatedCallbacks: domStats.observerTimingContaminatedCallbacks,
      observerTimingContaminatedWallMs: Math.round(domStats.observerTimingContaminatedWallMs * 1000) / 1000,
      largeDomMode: isLargeDomPressure(),
      fastModeUsed: domStats.fastModeCallbacks > 0,
      fastModeCallbacks: domStats.fastModeCallbacks,
      fastModeMutations: domStats.fastModeMutations,
      fastModeReasons: topMap(domStats.fastModeReasons, 6),
      maxObserverCallbackMs: Math.round(domStats.maxObserverCallbackMs * 1000) / 1000,
      observerCallbacksOver16ms: domStats.observerCallbacksOver16ms,
      observerCallbacksOver50ms: domStats.observerCallbacksOver50ms,
      mountedMessages: batchPageUrl&&batchPageUrl!==location.href?null:sampleMountedMessageCount(),
      topPatterns: topMap(domStats.patterns, 8),
      topTargets: topMap(domStats.targets, 8)
    };
    if (Number.isFinite(stats.mountedMessages)) lastKnownMountedMessages = stats.mountedMessages;
    let attribution = { source: 'unknown-mixed', confidence: 'unknown', reason: 'DOM batch has no explicit owner signal.' };
    if (stats.qolOwned > 0) attribution = { source: 'qol', confidence: 'confirmed', reason: 'Mutation touched QoL-owned DOM (data-ds-owned/data-ds-owner).' };
    else if (stats.qolRelated > 0) attribution = { source: 'qol', confidence: 'likely', reason: 'Mutation touched ds-* DOM without explicit owner metadata.' };
    const active = qolContextFor(Date.now());
    if (active.activeOperations.length && attribution.source !== 'qol') attribution = { source: 'unknown-mixed', confidence: 'correlated', triggerSource: 'qol', executor: 'page/dom', reason: 'Native/unknown DOM changed while a QoL operation was active.', qol: active };
    stats.inspectorFlushMs = Math.round(Math.max(0, performance.now() - flushStarted) * 1000) / 1000;
    emit({ type: 'dom', subtype: 'mutation-batch', batchPageUrl:batchPageUrl?redactString(batchPageUrl):undefined, changes: domQueue, stats, interaction: interactionState(), attribution });
    domQueue = [];
    domSamplePatterns = new Set();
    domStats = makeDomStats();
  }

  function pick(obj, keys) {
    if (!obj || typeof obj !== 'object') return null;
    for (const key of keys) if (obj[key] != null && obj[key] !== '') return obj[key];
    return null;
  }
  function looksLikeQolTelemetry(data) {
    if (!data || typeof data !== 'object') return false;
    if (data.source === BRIDGE_SOURCE || data.source === 'SPICYCHAT_INSPECTOR_CONTENT' || data.source === QOL_INSPECTOR_SOURCE) return false;
    const ids = [data.source, data.channel, data.origin, data.namespace, data.protocol, data.name, data.__source].filter(v => typeof v === 'string');
    return ids.some(v => QOL_SOURCE_RE.test(v));
  }
  function normalizedTraceNumber(value) {
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
  }
  function traceField(inner, data, keys) {
    return pick(inner, keys) ?? pick(data, keys);
  }
  function normalizeTraceOutcome(value) {
    if (value == null || value === '') return null;
    if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
      const text = String(value).slice(0, 80);
      return text === '[object Object]' ? null : text;
    }
    if (typeof value === 'object') {
      for (const key of ['outcome','status','state','result','message']) {
        const nested = value?.[key];
        if (nested != null && ['string','number','boolean'].includes(typeof nested)) return String(nested).slice(0, 80);
      }
      if (typeof value.ok === 'boolean') return value.ok ? 'ok' : 'failed';
      if (typeof value.success === 'boolean') return value.success ? 'success' : 'failed';
    }
    return null;
  }
  function normalizeQolTelemetry(data, transport = 'postMessage', inherited = {}) {
    const inner = data.detail && typeof data.detail === 'object' ? data.detail : (data.payload && typeof data.payload === 'object' ? data.payload : data);
    const subtypeRaw = pick(inner, ['subtype','kind','event','action','eventType','type','phase']) || pick(data, ['subtype','kind','event','action','eventType','type']) || 'telemetry';
    const phase = pick(inner, ['phase','state','status']) || null;
    const sourceName = pick(inner, ['source','namespace','channel']) || pick(data, ['source','namespace','channel']) || null;
    const derivedFeature = typeof sourceName === 'string' && /^spicychat-qol-/i.test(sourceName) ? sourceName.replace(/^spicychat-qol-/i, '') : null;
    const feature = pick(inner, ['feature','featureId','featureName','ownerFeature']) || inherited.feature || derivedFeature || null;
    const moduleName = pick(inner, ['module','moduleId','component','area']) || inherited.module || null;
    const operation = pick(inner, ['operation','operationName','op','task']) || inherited.operation || null;
    const operationId = pick(inner, ['operationId','opId','traceId','spanId','id']) || inherited.operationId || null;
    const parentOperationId = pick(inner, ['parentOperationId','parentOpId','parentSpanId','triggerOperationId']) || inherited.parentOperationId || null;
    const requestId = pick(inner, ['requestId','networkRequestId','reqId']) || inherited.requestId || null;
    const url = pick(inner, ['url','requestedUrl','endpoint']) || inherited.requestedUrl || null;
    const requestFingerprint = pick(inner, ['requestFingerprint','fingerprint']) || inherited.requestFingerprint || null;
    const version = pick(inner, ['qolVersion','extensionVersion','version']) || pick(data, ['qolVersion','extensionVersion','version']) || inherited.qolVersion || null;
    const build = pick(inner, ['build','buildProfile','technicalVersion','manifestVersion']) || pick(data, ['build']) || inherited.build || null;
    const buildLabel = build && typeof build === 'object'
      ? [build.id, build.label].filter(Boolean).map(v => String(v).trim()).filter(Boolean).join(' / ')
      : (build != null ? String(build) : null);
    const sessionId = pick(inner, ['sessionId','pageSessionId','runtimeId','instanceId']) || pick(data, ['pageSessionId','sessionId']) || inherited.qolSessionId || null;
    const traceSessionId = pick(inner, ['traceSessionId','traceRunId','runtimeSessionId']) || inherited.traceSessionId || sessionId || null;
    const workerSessionId = pick(inner, ['workerSessionId','workerId','helperSessionId']) || pick(data, ['workerSessionId']) || inherited.workerSessionId || null;
    const protocol = String(data.protocol || inner.protocol || inherited.traceProtocol || '').slice(0, 120) || null;
    // QoL v2 sends type and phase independently. Appending the phase to type
    // turns operation-end into operation-end-<phase>, hiding it from exact-type
    // filters in Inspector. Preserve legacy v1's combined subtype format.
    const stableType = protocol === QOL_PROTOCOL_V2 ? subtypeRaw :
      `${subtypeRaw}${phase && !String(subtypeRaw).toLowerCase().includes(String(phase).toLowerCase()) ? `-${phase}` : ''}`;
    const subtype = String(stableType).toLowerCase().replace(/[^a-z0-9:_-]+/g, '-').slice(0, 120);
    const sourceTs = normalizedTraceNumber(traceField(inner, data, ['ts','timestamp','time']));
    const monoMs = normalizedTraceNumber(traceField(inner, data, ['monoMs','performanceNow','perfNow','monotonicMs']));
    const seq = normalizedTraceNumber(traceField(inner, data, ['seq','sequence','sequenceNumber']));
    const durationMs = normalizedTraceNumber(traceField(inner, data, ['durationMs','elapsedMs','ms']));
    const queueDelayMs = normalizedTraceNumber(traceField(inner, data, ['queueDelayMs','waitMs','scheduledDelayMs']));
    const counts = inner?.counts && typeof inner.counts === 'object' ? sanitizeQolTrace(inner.counts) : null;
    const meta = inner?.meta && typeof inner.meta === 'object' ? sanitizeQolTrace(inner.meta) : null;
    return {
      type: 'qol', subtype: subtype || 'telemetry', transport,
      feature: feature ? String(feature).slice(0, 160) : null,
      module: moduleName ? String(moduleName).slice(0, 160) : null,
      operation: operation ? String(operation).slice(0, 160) : null,
      operationId: operationId ? String(operationId).slice(0, 200) : null,
      parentOperationId: parentOperationId ? String(parentOperationId).slice(0, 200) : null,
      requestId: requestId ? String(requestId).slice(0, 200) : null,
      requestFingerprint: requestFingerprint ? String(requestFingerprint).slice(0, 200) : null,
      requestedUrl: url ? redactString(String(url)).slice(0, 2000) : null,
      qolVersion: version ? String(version).slice(0, 120) : null,
      qolBuild: buildLabel ? buildLabel.slice(0, 160) : null,
      qolSessionId: sessionId ? String(sessionId).slice(0, 200) : null,
      traceSessionId: traceSessionId ? String(traceSessionId).slice(0, 200) : null,
      // Local ordinal, not a raw session identifier or credential fingerprint.
      qolTraceGroup: localQolTraceGroup(traceSessionId),
      qolPageGroup: localQolTraceGroup(sessionId),
      workerSessionId: workerSessionId ? String(workerSessionId).slice(0, 200) : null,
      // Export sanitization redacts raw session IDs. Keep a bounded one-way
      // worker group fingerprint for distinguishing concurrent worker streams.
      workerGroup: workerSessionId ? traceFingerprint(String(workerSessionId).slice(0, 200)) : null,
      traceProtocol: protocol,
      traceSeq: seq,
      sourceTs,
      monoMs,
      durationMs,
      queueDelayMs,
      category: traceField(inner, data, ['category','traceCategory']) ? String(traceField(inner, data, ['category','traceCategory'])).slice(0, 80) : null,
      lane: traceField(inner, data, ['lane','schedulerLane']) ? String(traceField(inner, data, ['lane','schedulerLane'])).slice(0, 80) : null,
      priority: traceField(inner, data, ['priority']) ? String(traceField(inner, data, ['priority'])).slice(0, 60) : null,
      outcome: normalizeTraceOutcome(traceField(inner, data, ['outcome','result'])),
      status: normalizedTraceNumber(traceField(inner, data, ['httpStatus','statusCode','status'])),
      storageKey: traceField(inner, data, ['storageKey','key']) ? String(traceField(inner, data, ['storageKey','key'])).slice(0, 180) : null,
      storageBackend: traceField(inner, data, ['storageBackend','backend']) ? String(traceField(inner, data, ['storageBackend','backend'])).slice(0, 80) : null,
      approxBytes: normalizedTraceNumber(traceField(inner, data, ['approxBytes','bytes','sizeBytes'])),
      records: normalizedTraceNumber(traceField(inner, data, ['records','recordCount','items'])),
      settingName: traceField(inner, data, ['settingName','setting','keyName']) ? String(traceField(inner, data, ['settingName','setting','keyName'])).slice(0, 160) : null,
      counts,
      meta,
      attribution: { source: 'qol', confidence: 'confirmed', reason: 'Explicit QoL diagnostic telemetry.' },
      payload: feature==='shared-scanner' ? (SCI_SCANNER.payload({type:'qol',feature,subtype,payload:inner},true)??sanitizeQolTrace(inner)) : sanitizeQolTrace(inner)
    };
  }
  function expandQolTelemetry(data, transport = 'postMessage') {
    const payload = data?.payload && typeof data.payload === 'object' ? data.payload : null;
    const candidates = payload?.events || payload?.traceEvents || payload?.batch || data?.events || data?.traceEvents;
    const isBatch = Array.isArray(candidates) && /(?:trace-?batch|batch|events)/i.test(String(data?.type || payload?.type || 'trace-batch'));
    if (!isBatch) return [normalizeQolTelemetry(data, transport)];
    const inherited = {
      qolVersion: data.qolVersion || payload?.qolVersion || null,
      build: data.build || payload?.build || null,
      qolSessionId: data.pageSessionId || data.sessionId || payload?.pageSessionId || payload?.sessionId || null,
      traceSessionId: data.traceSessionId || data.runtimeSessionId || payload?.traceSessionId || null,
      // QoL v2 puts the worker identity on the envelope, not each batch row.
      workerSessionId: data.workerSessionId || payload?.workerSessionId || null,
      traceProtocol: data.protocol || payload?.protocol || null
    };
    // Cap normalization cost before creating/sanitizing hundreds of trace objects.
    const limit = IS_MOBILE_LIGHTWEIGHT ? MOBILE_TRACE_BATCH_LIMIT : 1000;
    if (IS_MOBILE_LIGHTWEIGHT && candidates.length > limit) mobileTraceDropped += candidates.length - limit;
    return candidates.slice(0, limit).map((raw, index) => {
      const child = raw && typeof raw === 'object' ? raw : { type: 'trace-value', value: raw };
      const childData = {
        source: data.source,
        protocol: data.protocol,
        qolVersion: data.qolVersion || payload?.qolVersion,
        build: data.build || payload?.build,
        pageSessionId: data.pageSessionId || payload?.pageSessionId,
        ts: child.ts ?? data.ts,
        payload: child
      };
      const normalized = normalizeQolTelemetry(childData, `${transport}:batch`, inherited);
      normalized.traceBatchIndex = index;
      normalized.traceBatchSize = candidates.length;
      return normalized;
    });
  }
  function operationKey(e) { return e.operationId || [e.feature,e.module,e.operation].filter(Boolean).join(':') || null; }
  function traceEventTs(e, fallback = Date.now()) {
    const source = Number(e?.sourceTs);
    if (Number.isFinite(source) && source > 1_500_000_000_000 && Math.abs(source - Date.now()) < 7 * 24 * 60 * 60 * 1000) return source;
    return Number(e?.ts) || fallback;
  }
  function noteQolTraceSequence(e) {
    if (!Number.isFinite(e.traceSeq)) return e;
    const key = `${e.traceSessionId || e.qolSessionId || 'session'}|${e.qolSessionId || PAGE_ID}`;
    const previous = qolTraceSequence.get(key);
    if (Number.isFinite(previous) && e.traceSeq > previous + 1) e.traceSequenceGapBefore = Math.max(0, e.traceSeq - previous - 1);
    if (!Number.isFinite(previous) || e.traceSeq > previous) qolTraceSequence.set(key, e.traceSeq);
    return e;
  }
  function pruneCompletedQolOperations(now = Date.now()) {
    while (completedQolOperations.length > 800 || (completedQolOperations[0] && now - completedQolOperations[0].endTs > 10 * 60_000)) completedQolOperations.shift();
    for (const [key, ts] of completedQolOperationKeys) {
      if (now - ts > 10 * 60_000) completedQolOperationKeys.delete(key);
    }
  }
  function qolTelemetryDedupeIdentity(e, eventTs) {
    const strong = [];
    const session = String(e.traceSessionId || e.qolSessionId || PAGE_ID || 'session');
    const subtype = String(e.subtype || 'telemetry');
    const boundaryLike = /(?:^|[-_:])(?:operation-?|op-?)?(?:start|begin|started|enter|end|finish|finished|complete|completed|stop|stopped|exit)(?:$|[-_:])/.test(`-${subtype}-`);
    const hasSeq = Number.isFinite(e.traceSeq);
    // A real v2 sequence number is the canonical identity. Operation/request
    // aliases are only for legacy/no-seq compatibility copies; otherwise two
    // distinct v2 events in the same operation could be collapsed.
    if (!hasSeq && e.operationId && boundaryLike) strong.push(`op|${session}|${e.operationId}|${subtype}`);
    if (!hasSeq && e.requestId && /network|request|response/.test(subtype)) strong.push(`req|${session}|${e.requestId}|${subtype}`);
    if (hasSeq) strong.push(`seq|${session}|${e.traceSeq}`);
    // The fallback joins v1 compatibility copies to their v2 counterpart. It is
    // never allowed to collapse two different sequence-numbered v2 events.
    const sourceBucket = Number.isFinite(Number(e.sourceTs)) ? Math.round(Number(e.sourceTs)) : Math.round(Number(eventTs) || 0);
    const fallback = [
      'evt', session, subtype, e.feature || '', e.module || '', e.operation || '',
      e.operationId || '', e.requestId || '', e.requestFingerprint || '', sourceBucket
    ].join('|');
    return { strong:[...new Set(strong)], fallback, hasSeq };
  }
  function isCriticalExportTelemetry(e){return e.feature==='research-export'&&['speed-part-verified','speed-resource-cleanup','speed-terminal-completion','normal-part-verified','normal-resource-cleanup','normal-terminal-completion'].includes(e.subtype);}
  function shouldDedupeQolTelemetry(e, eventTs, receivedAt) {
    if(isCriticalExportTelemetry(e)&&Number.isSafeInteger(e.traceSeq)&&e.traceSeq>=0&&(e.traceSessionId||e.qolSessionId)){
      const key=JSON.stringify([e.traceSessionId||e.qolSessionId,e.traceSeq]);
      // Keep conflicting copies for report-side ambiguity detection; never
      // deduplicate distinct sequence numbers by approximate timing.
      const fingerprint=JSON.stringify([e.subtype,eventTs,e.payload]);
      const prior=criticalExportDeliveryKeys.get(key);
      if(prior===fingerprint)return true;
      if(prior!==undefined)return false;
      criticalExportDeliveryKeys.set(key,fingerprint);
      if(criticalExportDeliveryKeys.size>1024)criticalExportDeliveryKeys.delete(criticalExportDeliveryKeys.keys().next().value);
      return false;
    }
    const heartbeatLike = /handshake|hello|presence|ready|initialized|init|heartbeat/.test(e.subtype || '');
    const dedupeMs = heartbeatLike ? QOL_HEARTBEAT_DEDUPE_MS : Math.max(QOL_TELEMETRY_DEDUPE_MS, 5000);
    const identity = qolTelemetryDedupeIdentity(e, eventTs);
    for (const key of identity.strong) {
      const prev = recentQolTelemetryFingerprints.get(key);
      if (prev && receivedAt - prev.ts <= dedupeMs) return true;
    }
    const fallbackPrev = recentQolTelemetryFingerprints.get(identity.fallback);
    if (fallbackPrev && receivedAt - fallbackPrev.ts <= dedupeMs && (!identity.hasSeq || !fallbackPrev.hasSeq)) return true;

    const record = { ts:receivedAt, hasSeq:identity.hasSeq };
    for (const key of identity.strong) recentQolTelemetryFingerprints.set(key, record);
    // Preserve the first sequence-numbered owner of a fallback alias. A later
    // distinct v2 event may legitimately have the same timestamp/shape.
    if (!fallbackPrev || !fallbackPrev.hasSeq || !identity.hasSeq) recentQolTelemetryFingerprints.set(identity.fallback, record);
    if (recentQolTelemetryFingerprints.size > 4096) {
      for (const [key, value] of recentQolTelemetryFingerprints) {
        if (receivedAt - Number(value?.ts || 0) > 120_000) recentQolTelemetryFingerprints.delete(key);
      }
      if (recentQolTelemetryFingerprints.size > 4096) {
        const oldest = [...recentQolTelemetryFingerprints.entries()].sort((a,b) => Number(a[1]?.ts||0)-Number(b[1]?.ts||0)).slice(0,1024);
        for (const [key] of oldest) recentQolTelemetryFingerprints.delete(key);
      }
    }
    return false;
  }
  // An eventual background Memory Probe bridge event must never turn into a
  // second channel for private Memory content. Only a fixed aggregate schema
  // survives, even if a future QoL release accidentally sends more fields.
  function sanitizeMemoryProbeDiagnostic(e) {
    const signal = `${e.feature || ''} ${e.operation || ''} ${e.subtype || ''}`.toLowerCase();
    if (!/(?:native[-_]?memory[-_]?probe|memory[-_]?quality[-_]?probe|memory[-_]?check)/.test(signal)) return e;
    const input = {...(e.payload && typeof e.payload === 'object' ? e.payload : {}),
      ...(e.meta && typeof e.meta === 'object' ? e.meta : {})};
    const safe = {};
    for (const key of ['status','probeStatus','outcome']) {
      if (typeof input[key] === 'string' && /^[a-z0-9 -]{1,65}$/i.test(input[key])) safe[key] = input[key].slice(0,65);
    }
    for (const key of ['ok','baseline','changed']) if (typeof input[key] === 'boolean') safe[key] = input[key];
    for (const key of ['count','added','removed','updated','httpStatus','durationMs','elapsedMs']) {
      const v = input[key];
      if (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 120000) safe[key] = v;
    }
    e.meta = safe;
    e.payload = { ...safe };
    e.counts = null;
    e.requestedUrl = null;
    e.storageKey = null;
    e.requestId = null;
    e.requestFingerprint = null;
    e.operationId = null;
    e.parentOperationId = null;
    return e;
  }

  function stripQuotaAccountScope(value,depth=0){
    if(depth>16)return '[MAX_DEPTH]';
    if(Array.isArray(value))return value.map(v=>stripQuotaAccountScope(v,depth+1));
    if(!value||typeof value!=='object')return value;
    const out={};for(const [k,v] of Object.entries(value)){if(/^(?:scope|account[-_]?scope(?:[-_]?id)?|account[-_]?(?:id|uuid))$/i.test(k))continue;out[k]=stripQuotaAccountScope(v,depth+1);}return out;
  }

  function trackQolTelemetry(e) {
    if(e.feature==='generation-quota')e=stripQuotaAccountScope(e);
    const receivedAt = Date.now();
    if(e.feature==='generation-quota'&&e.subtype==='account')e={...e,payload:{accountEvidenceObserved:true},meta:null,counts:null};
    const eventTs = traceEventTs(e, receivedAt);
    e = sanitizeMemoryProbeDiagnostic(noteQolTraceSequence({ ...e, ts: eventTs, receivedAt }));
    if (shouldDedupeQolTelemetry(e, eventTs, receivedAt)) return;
    // Delayed boundaries are historical evidence, not fresh operation context.
    if(isCriticalExportTelemetry(e)){emit(e);return;}

    recentQol.push(e);
    while (recentQol.length > 500 || (recentQol[0] && receivedAt - recentQol[0].receivedAt > 120_000)) recentQol.shift();
    if (/handshake|hello|presence|ready|initialized|init/.test(e.subtype)) latestQolHandshake = { ts: eventTs, version: e.qolVersion, build: e.qolBuild, sessionId: e.qolSessionId, feature: e.feature, module: e.module, protocol: e.traceProtocol };
    const key = operationKey(e);
    const sessionKey = `${e.traceSessionId || e.qolSessionId || PAGE_ID}|${key || ''}`;
    const isStart = /(?:^|[-_:])(start|begin|started|enter)(?:$|[-_:])/.test(`-${e.subtype}-`);
    const isEnd = /(?:^|[-_:])(end|finish|finished|complete|completed|stop|stopped|exit)(?:$|[-_:])/.test(`-${e.subtype}-`);
    if (key && isStart) {
      // A delayed duplicate start from a compatibility transport must not
      // reopen an operation already completed via the canonical v2 path.
      if (!completedQolOperationKeys.has(sessionKey)) activeQolOperations.set(key, { ...e, startTs: eventTs });
    }
    if (key && isEnd) {
      const started = activeQolOperations.get(key);
      activeQolOperations.delete(key);
      if (!completedQolOperationKeys.has(sessionKey)) {
        const endTs = eventTs;
        const durationMs = Number.isFinite(e.durationMs) ? Math.max(0, e.durationMs) : (started ? Math.max(0, endTs - started.startTs) : null);
        const startTs = started?.startTs ?? (Number.isFinite(durationMs) ? endTs - durationMs : endTs);
        completedQolOperations.push({
          key, pageId: PAGE_ID, startTs, endTs, durationMs,
          feature: e.feature || started?.feature || null,
          module: e.module || started?.module || null,
          operation: e.operation || started?.operation || null,
          operationId: e.operationId || started?.operationId || null,
          parentOperationId: e.parentOperationId || started?.parentOperationId || null,
          outcome: e.outcome || null
        });
        completedQolOperationKeys.set(sessionKey, receivedAt);
        pruneCompletedQolOperations(receivedAt);
      }
    }
    emit(e);
  }
  function qolOperationsOverlapping(startTs, endTs) {
    const result = [];
    for (const op of activeQolOperations.values()) {
      const s = Number(op.startTs ?? op.ts) || 0;
      // Open operations are only a provisional correlation signal. Bound them
      // so a lost/late end marker cannot make later native tasks look QoL-related.
      if (s <= endTs && endTs - s <= 30_000) result.push({ feature:op.feature, module:op.module, operation:op.operation, operationId:op.operationId, startTs:s, endTs:null, active:true });
    }
    for (let i = completedQolOperations.length - 1; i >= 0; i--) {
      const op = completedQolOperations[i];
      if (op.endTs < startTs - 2500) break;
      if (op.startTs <= endTs && op.endTs >= startTs) result.push({ ...op, active:false, overlapMs: Math.max(0, Math.min(endTs, op.endTs) - Math.max(startTs, op.startTs)) });
      if (result.length >= 12) break;
    }
    return result.slice(0,12);
  }
  function qolContextFor(now = Date.now()) {
    const recent = recentQol.filter(e => now - (e.receivedAt || e.ts) <= 2500).slice(-12).map(e => ({ ts: e.ts, subtype: e.subtype, feature: e.feature, module: e.module, operation: e.operation, operationId: e.operationId, parentOperationId:e.parentOperationId, requestId: e.requestId, requestedUrl: e.requestedUrl, traceSeq:e.traceSeq }));
    const activeOperations = [...activeQolOperations.values()].filter(e => now - (e.receivedAt || e.ts) <= 120_000).slice(-12).map(e => ({ ts: e.ts, startTs:e.startTs, feature: e.feature, module: e.module, operation: e.operation, operationId: e.operationId, parentOperationId:e.parentOperationId }));
    return { handshake: latestQolHandshake, recent, activeOperations };
  }
  function correlateQolRequest(event, now = Date.now()) {
    const target = String(event.requestedUrl || event.finalUrl || event.url || '');
    const requestId = event.requestId || null;
    const fp = event.requestFingerprint || null;
    return recentQol.slice().reverse().find(q => {
      if (now - q.ts > 4000) return false;
      if (requestId && q.requestId && requestId === q.requestId) return true;
      if (fp && q.requestFingerprint && fp === q.requestFingerprint) return true;
      if (target && q.requestedUrl && target === q.requestedUrl) return true;
      return false;
    }) || null;
  }
  function knownQolStack(stack) {
    return /(?:card-token-main|spicychat[-_/ ]?qol|dragonscript|\bds[-_/][a-z0-9_-]+\.js)/i.test(String(stack || ''));
  }
  function stackHasSpicyNativeFrame(stack) {
    return /https:\/\/spicychat\.ai\/(?:assets\/)?(?:vendor|common|index)[^\s)]*\.js/i.test(String(stack || ''));
  }
  function stackLooksLikeQolObserverWrapper(stack) {
    const text = String(stack || '');
    const wrapper = /(?:chrome|moz)-extension:\/\/[^/\s)]+\/content\/generation-metadata-bridge\.js(?=[:?#\s)]|$)/i.exec(text);
    if (wrapper && passiveQolIdentity()?.version) {
      const downstream=text.slice(wrapper.index+wrapper[0].length);
      // A deeper native frame is evidence of an observing wrapper, not a QoL-owned request.
      // Other extension frames before the first native frame make initiation ambiguous.
      const native=/https:\/\/spicychat\.ai\/(?:assets\/)?(?:vendor|common|index)[^\s)]*\.js/i.exec(downstream);
      if(native&&!/(?:chrome|moz)-extension:\/\//i.test(downstream.slice(0,native.index)))return true;
    }
    return /(?:observedFetch|observedXHR|observedXhr|card-token-main\.js)/i.test(text) && stackHasSpicyNativeFrame(text);
  }
  function classifyNetwork(event) {
    const now = Date.now();
    const match = correlateQolRequest(event, now);
    if (match) return { source: 'qol', confidence: 'confirmed', reason: 'Matched explicit QoL network telemetry.', feature: match.feature, module: match.module, operationId: match.operationId, qolRequestId: match.requestId };
    const stack = String(event.initiator || '');
    if (/chrome-extension:\/\//i.test(stack)) {
      if (stackLooksLikeQolObserverWrapper(stack)) {
        return { source: 'spicychat-native', confidence: 'strong-stack-attribution', observedBy: 'qol', reason: 'QoL observer wrapper is present, but the deeper initiator frame is SpicyChat native page code.' };
      }
      if (knownQolStack(stack)) return { source: 'qol', confidence: 'likely', reason: 'Extension initiator stack matches a known QoL script/path.' };
      return { source: 'other-extension', confidence: 'confirmed', reason: 'Request initiator stack is an extension, but not explicitly matched to QoL.' };
    }
    try {
      const host = new URL(event.finalUrl || event.requestedUrl || event.url || '', location.href).hostname;
      if (!isSpicyChatCoreHost(host)) {
        const pageTriggered = /https:\/\/spicychat\.ai\/(?:assets\/)?/i.test(stack) || event.initiatorSourceHint === 'spicychat-page';
        return { source: 'third-party', confidence: 'confirmed', triggerSource: pageTriggered ? 'spicychat-native' : null, reason: pageTriggered ? 'Third-party destination requested by SpicyChat page code.' : 'Network destination is outside SpicyChat core hosts; no QoL correlation found.' };
      }
    } catch (_) {}
    if (/https:\/\/spicychat\.ai\/(?:assets\/)?/i.test(stack) || event.initiatorSourceHint === 'spicychat-page') return { source: 'spicychat-native', confidence: 'confirmed', reason: 'Initiator stack points to SpicyChat page code and destination is SpicyChat core.' };
    return { source: 'unknown-mixed', confidence: 'unknown', reason: 'No reliable initiator or QoL correlation.' };
  }
  function enrichBridgeEvent(event) {
    const e = { ...event };
    if (e.type === 'network') e.attribution = classifyNetwork(e);
    if (e.type === 'performance') {
      e.interaction = interactionState();
      if (e.subtype === 'long-task' || e.subtype === 'long-animation-frame') {
        const startTs=Number(e.entryStartTs) || Date.now()-Number(e.durationMs||0);
        e.inputCorrelation=interactionPerfContext(startTs);
      }
      if (e.subtype === 'long-task' && qolInternalsEnabled()) {
        const ctx = qolContextFor(Date.now());
        const startTs = Number(e.entryStartTs) || (Date.now() - Number(e.durationMs || 0));
        const endTs = Number(e.entryEndTs) || (startTs + Number(e.durationMs || 0));
        const overlap = qolOperationsOverlapping(startTs, endTs);
        if (overlap.length) e.attribution = { source: 'unknown-mixed', confidence: 'strong-correlation', triggerSource: 'qol', executor: 'main-thread/page', reason: 'Long Task time interval overlapped an explicit QoL operation.', qol: { ...ctx, overlappingOperations: overlap } };
        else if (ctx.activeOperations.length || ctx.recent.length) e.attribution = { source: 'unknown-mixed', confidence: 'correlated', triggerSource: 'qol', executor: 'main-thread/page', reason: 'QoL telemetry was active/nearby, but no completed QoL interval overlap was verified at capture time.', qol: ctx };
      }
    }
    return e;
  }
  function qolInternalsEnabled() {
    return !!(settings?.recording && settings?.captureQolInternals);
  }
  function onQolMessage(data, transport) {
    if (extensionContextInvalidated) return;
    if (!qolInternalsEnabled()) return;
    if (!looksLikeQolTelemetry(data)) return;
    // New state snapshots use an explicit metadata-only envelope. Never store the raw payload.
    if(data?.source==='spicychat-qol-generation-quota'&&data?.type==='quota-state-v1'){
      const p=quotaStateProjection(data.state);p.validation.captureValidationKnown=true;
      // A fresh state permits the next existing pressure sample to witness the UI again.
      quotaWitnessSignature=null;
      emit({type:'research',subtype:'quota-state-observed',quotaState:p.state,quotaProjection:p.validation});return;
    }
    try {
      const events=expandQolTelemetry(data, transport);
      const accepted = [];
      const now = Date.now();
      if (IS_MOBILE_LIGHTWEIGHT && now - mobileTraceSecond >= 1000) {
        mobileTraceSecond = now;
        mobileTraceAccepted = 0;
      }
      for (const event of events) {
        // Keep only a bounded sample of high-frequency trace data on mobile.
        // Privacy rules and the detailed-tracing setting still apply unchanged.
        if (IS_MOBILE_LIGHTWEIGHT && mobileTraceAccepted >= MOBILE_TRACE_EVENTS_PER_SECOND &&
            !isCriticalExportTelemetry(event) &&
            !(SCI_SCANNER.isEvent(event)&&['scanner-run-start','scanner-run-end','scanner-first-recommendations'].includes(event.subtype)) &&
            !/^(handshake|hello|presence|error|operation-failed)/.test(event.subtype || '')) {
          mobileTraceDropped++;
          continue;
        }
        if (IS_MOBILE_LIGHTWEIGHT) mobileTraceAccepted++;
        accepted.push(event);
        trackQolTelemetry(event);
      }
      if (IS_MOBILE_LIGHTWEIGHT && now - mobileTraceReportedAt >= 10000 && mobileTraceDropped) {
        emit({ type: 'performance', subtype: 'mobile-trace-sampling',
          droppedEvents: mobileTraceDropped, batchLimit: MOBILE_TRACE_BATCH_LIMIT,
          maxEventsPerSecond: MOBILE_TRACE_EVENTS_PER_SECOND,
          coverage: 'sampled', reason: 'Firefox Android trace budget; missing sequences here are deliberate sampling, not proven QoL delivery failures.' });
        mobileTraceDropped = 0;
        mobileTraceReportedAt = now;
      }
      const traceCount=accepted.filter(e=>Number.isFinite(e.traceSeq) || Number.isFinite(e.traceBatchSize) || /^(operation-start|operation-end|operation-profile|scheduler|storage|worker)/.test(e.subtype||'')).length;
      const handshakes=accepted.filter(e=>/handshake|hello|presence|ready|initialized/.test(e.subtype||'')).length;
      qolHandshakeResponses+=handshakes;
      const previouslyReceived=qolTracesSeen;
      qolTracesSeen+=traceCount;
      if (traceCount) qolLastTraceTs=Date.now();
      if (traceCount && !previouslyReceived) emit({type:'performance',subtype:'qol-trace-link-status',status:'trace-received',received:traceCount,handshakes:qolHandshakeResponses,traceLevel:effectiveQolTraceLevel(),qolIdentity:passiveQolIdentity()});
    } catch (_) {}
  }
  function effectiveQolTraceLevel() {
    if (!qolInternalsEnabled()) return 'off';
    // Android requests normal (not deep) from QoL to avoid generating enormous
    // telemetry streams on a device already handling a busy chat.
    if (IS_MOBILE_LIGHTWEIGHT) return 'normal';
    const level = String(settings?.qolTraceLevel || 'deep').toLowerCase();
    return ['normal','deep'].includes(level) ? level : 'deep';
  }
  function dispatchQolDiagnosticRequest(protocol, type, reason = '') {
    const message = {
      protocol,
      source: QOL_INSPECTOR_SOURCE,
      type,
      ts: Date.now(),
      payload: {
        inspectorVersion: INSPECTOR_VERSION,
        inspectorSessionId: INSPECTOR_SESSION_ID,
        // QoL's v2 `recording` flag controls its diagnostic capture, not
        // Inspector's general event recorder. Turning Detailed QoL internals
        // off must explicitly unsubscribe QoL, even if Inspector stays REC.
        recording: !!settings?.recording && qolInternalsEnabled(),
        traceLevel: effectiveQolTraceLevel(),
        reason: String(reason || type).slice(0,80),
        requestedProtocols: [QOL_PROTOCOL_V2, QOL_PROTOCOL_V1],
        capabilities: ['trace-batch','operation-spans','scheduler','storage','workers','settings','background-forwarding','sequence-gap-detection','performance-correlation']
      }
    };
    // v2 has one canonical window.postMessage transport. Sending the same
    // request as both a postMessage and CustomEvent made QoL process duplicate
    // handshakes, metric snapshots and background subscriptions. Older v1
    // versions retain the compatibility event path.
    try { window.postMessage(message, location.origin); } catch (_) {}
    if (protocol !== QOL_PROTOCOL_V2) {
      try { document.dispatchEvent(new CustomEvent(QOL_REQUEST_EVENT, { detail: JSON.stringify(message) })); } catch (_) {}
    }
  }
  function v2PeerKnown() {
    try {
      return latestQolHandshake?.protocol === QOL_PROTOCOL_V2 ||
        document.documentElement?.dataset?.dsQolDiagnosticProtocolLatest === QOL_PROTOCOL_V2;
    } catch (_) { return false; }
  }
  function announceInspectorToQol(reason = 'hello') {
    if (qolInternalsEnabled()) {
      qolHandshakeRequests++;
      const serial=++qolTraceCheckSerial;
      if (reason !== 'presence') setTimeout(() => {
        if (serial !== qolTraceCheckSerial || !qolInternalsEnabled()) return;
        emit({type:'performance',subtype:'qol-trace-link-status',status:qolTracesSeen?'trace-received':(qolHandshakeResponses?'handshake-only':'no-response'),
          handshakes:qolHandshakeRequests,handshakeResponses:qolHandshakeResponses,received:qolTracesSeen,lastTraceAgeMs:qolLastTraceTs?Date.now()-qolLastTraceTs:null,
          traceLevel:effectiveQolTraceLevel(),qolIdentity:passiveQolIdentity(),
          reason:qolTracesSeen?'detailed-telemetry-received':qolHandshakeResponses?'Protocol handshake received, but no detailed operation traces; check trace activity and QoL instrumentation.':'No protocol response observed; check QoL availability, listener timing, and enabled trace settings.'});
      },QOL_TRACE_CHECK_DELAY_MS);
    }
    dispatchQolDiagnosticRequest(QOL_PROTOCOL_V2, 'hello', reason);
    // Only send legacy fallback when a v2 peer has not been discovered.
    if (!v2PeerKnown()) dispatchQolDiagnosticRequest(QOL_PROTOCOL_V1, 'hello', reason);
  }
  function requestQolMetrics(reason = 'snapshot') {
    dispatchQolDiagnosticRequest(QOL_PROTOCOL_V2, 'request-metrics', reason);
    if (!v2PeerKnown()) dispatchQolDiagnosticRequest(QOL_PROTOCOL_V1, 'request-metrics', reason);
  }
  function startQolPresence() {
    if (!qolInternalsEnabled() || qolPresenceTimer) return;
    qolPresenceTimer = setInterval(() => {
      if (qolInternalsEnabled() && document.visibilityState === 'visible') announceInspectorToQol('presence');
    }, 60_000);
  }
  function stopQolPresence() {
    if (!qolPresenceTimer) return;
    clearInterval(qolPresenceTimer);
    qolPresenceTimer = null;
  }
  function installQolCompatibilityListeners() {
    for (const name of QOL_EVENT_NAMES) document.addEventListener(name, e => {
      let detail = e?.detail;
      if (typeof detail === 'string') { try { detail = JSON.parse(detail); } catch (_) {} }
      if (detail && typeof detail === 'object' && (detail.protocol || detail.source || detail.payload)) onQolMessage(detail, `CustomEvent:${name}`);
      else onQolMessage({ source: name, detail: { value: detail } }, `CustomEvent:${name}`);
    }, true);
    document.addEventListener('visibilitychange', () => {
      if (qolInternalsEnabled() && document.visibilityState === 'visible') announceInspectorToQol('visible');
    }, true);
  }

  function perfEntryKey(kind, e) { return `${kind}|${e.name || ''}|${Math.round((e.startTime || 0) * 10) / 10}|${Math.round((e.duration || 0) * 10) / 10}`; }
  function firstPerformanceEntry(kind, e) {
    const bucket = seenPerformanceEntries[kind] || (seenPerformanceEntries[kind] = new Set());
    const key = perfEntryKey(kind, e);
    if (bucket.has(key)) return false;
    bucket.add(key);

    // Resource timing is high-volume, so keep it bounded. Long-task and LoAF keys
    // are low-volume enough to retain for the lifetime of the page; this prevents
    // old buffered entries from reappearing after observer restarts.
    if (kind === 'resource' && bucket.size > 20000) {
      const keep = [...bucket].slice(-10000);
      bucket.clear();
      keep.forEach(x => bucket.add(x));
    }
    return true;
  }

  function scriptSourceKind(sourceURL) {
    const src = String(sourceURL || '');
    if (!src) return 'unknown-mixed';
    if (/^chrome-extension:\/\//i.test(src)) {
      if (src.includes(`chrome-extension://${chrome.runtime.id}/`)) return 'inspector-self';
      if (knownQolStack(src)) return 'qol';
      return 'other-extension';
    }
    try {
      const parsed = new URL(src, location.href);
      const host = parsed.hostname;
      // Cloudflare's injected /cdn-cgi/ runtime is site infrastructure, not
      // SpicyChat application code. Treating it as native made LoAF attribution
      // over-credit SpicyChat bundles simply because Rocket Loader is served
      // from the same origin.
      if (/^\/cdn-cgi\//i.test(parsed.pathname)) return 'third-party';
      if (isSpicyChatCoreHost(host)) return 'spicychat-native';
      return 'third-party';
    } catch (_) {
      return 'unknown-mixed';
    }
  }

  function loafScripts(entry) {
    return Array.from(entry.scripts || []).map(s => ({
      sourceURL: redactString(s.sourceURL || ''),
      functionName: s.sourceFunctionName || s.functionName || null,
      invoker: s.invoker || null,
      invokerType: s.invokerType || null,
      durationMs: Math.round((s.duration || 0) * 10) / 10,
      forcedStyleAndLayoutMs: Math.round((s.forcedStyleAndLayoutDuration || 0) * 10) / 10,
      pauseMs: Math.round((s.pauseDuration || 0) * 10) / 10,
      executionStartMs: Math.round((s.executionStart || 0) * 10) / 10,
      windowAttribution: s.windowAttribution || null,
      sourceKind: scriptSourceKind(s.sourceURL || '')
    })).sort((a,b) => (b.durationMs || 0) - (a.durationMs || 0)).slice(0, 8);
  }

  function classifyLoafScripts(scripts) {
    const useful = scripts.filter(s => s.sourceKind && s.sourceKind !== 'inspector-self' && s.sourceKind !== 'unknown-mixed');
    if (!useful.length) return { source: 'unknown-mixed', confidence: 'unknown', reason: 'Long Animation Frame exposed no attributable non-Inspector script URL.' };

    const totals = new Map();
    for (const s of useful) totals.set(s.sourceKind, (totals.get(s.sourceKind) || 0) + (s.durationMs || 0));
    const ranked = [...totals.entries()].sort((a,b) => b[1] - a[1]);
    const [topSource, topMs] = ranked[0];
    const allMs = ranked.reduce((n, x) => n + x[1], 0);
    const share = allMs ? topMs / allMs : 0;

    if (ranked.length === 1 || share >= 0.8) {
      return {
        source: topSource,
        confidence: 'strong-script-attribution',
        reason: `Long Animation Frame script timings are dominated by ${topSource} (${Math.round(share * 100)}%).`,
        scriptShare: share
      };
    }
    return {
      source: 'unknown-mixed',
      confidence: 'mixed-script-attribution',
      reason: 'Long Animation Frame contains material work from multiple script sources.',
      contributors: ranked.slice(0, 5).map(([source, ms]) => ({ source, ms: Math.round(ms * 10) / 10 }))
    };
  }

  function configureResourceTimingBuffer() {
    if (resourceTimingConfigured) return;
    resourceTimingConfigured = true;
    try {
      if (typeof performance.setResourceTimingBufferSize === 'function') performance.setResourceTimingBufferSize(RESOURCE_TIMING_BUFFER_SIZE);
    } catch (_) {}
    try {
      if (!resourceTimingBufferFullListenerInstalled && performance.addEventListener) {
        resourceTimingBufferFullListenerInstalled = true;
        performance.addEventListener('resourcetimingbufferfull', () => {
          resourceTimingBufferFullOccurrences++;
          resourceEntriesSinceClear = 0;
          const now = Date.now();
          const resourceEntries = (() => { try { return performance.getEntriesByType('resource').length; } catch (_) { return null; } })();
          // Once full, Chromium can fire this event repeatedly for every later resource
          // until somebody clears the buffer. Harvesting is handled by PerformanceObserver,
          // so clear the retained browser buffer here instead of recording thousands of
          // identical "still full" events in long helper/API scans.
          let clearAttempted = false;
          let cleared = false;
          let clearError = null;
          try {
            if (typeof performance.clearResourceTimings === 'function') {
              clearAttempted = true;
              performance.clearResourceTimings();
              cleared = true;
            }
          } catch (err) { clearError = String(err?.message || err || 'clearResourceTimings failed').slice(0, 300); }
          if (now - lastResourceTimingBufferFullHandledAt < RESOURCE_TIMING_BUFFER_REPEAT_GUARD_MS) {
            resourceTimingBufferFullSuppressed++;
            return;
          }
          const suppressedSinceLast = resourceTimingBufferFullSuppressed;
          resourceTimingBufferFullSuppressed = 0;
          lastResourceTimingBufferFullHandledAt = now;
          emit({
            type: 'performance', subtype: 'resource-timing-buffer-full',
            configuredSize: RESOURCE_TIMING_BUFFER_SIZE, resourceEntries, clearAttempted, cleared, clearError,
            occurrence: resourceTimingBufferFullOccurrences, suppressedSinceLast,
            interaction: interactionState()
          });
        });
      }
    } catch (_) {}
  }

  // Observe only new top-document entries during this recording interval.
  // Never inspect layout-shift sources: their nodes/rectangles are unnecessary.
  function startLayoutShiftObserver() {
    const layoutEpoch = ++layoutCaptureEpoch;
    const capability = status => emit({type:'performance',subtype:'layout-shift-capability',
      layoutEpoch,status,scope:'top-document',buffered:false});
    if (!window.PerformanceObserver || !PerformanceObserver.supportedEntryTypes?.includes('layout-shift')) {
      capability('unsupported'); return;
    }
    let observer;
    try {
      const startedAt = performance.now();
      observer = new PerformanceObserver((list, _observer, options) => {
        if (!settings?.recording || !settings?.capturePerformance || layoutEpoch !== layoutCaptureEpoch) return;
        const rows = list.getEntries();
        const entries = [];
        let omitted = 0;
        for (const e of rows) {
          if (entries.length >= 128 || !Number.isFinite(e.startTime) || e.startTime < startedAt ||
              !Number.isFinite(e.value) || e.value < 0 || typeof e.hadRecentInput !== 'boolean') { omitted++; continue; }
          entries.push({startTimeMs:e.startTime,entryStartTs:Math.round(performance.timeOrigin+e.startTime),shiftValue:e.value,hadRecentInput:e.hadRecentInput});
        }
        const browserReportedDrops = Number.isSafeInteger(options?.droppedEntriesCount) && options.droppedEntriesCount >= 0 ? options.droppedEntriesCount : null;
        if (rows.length || browserReportedDrops > 0) emit({type:'performance',subtype:'layout-shift-batch',
          layoutEpoch,entries,observedEntries:rows.length,omittedEntries:omitted,browserReportedDrops});
      });
      observer.observe({type:'layout-shift',buffered:false});
      perfObservers.push(observer);
      capability('active');
    } catch (_) {
      try { observer?.disconnect(); } catch (_) {}
      capability('observer-failed');
    }
  }

  function startPerformanceObservers() {
    stopPerformanceObservers();
    if (!settings?.recording || !settings?.capturePerformance) return;
    startLayoutShiftObserver();
    if (!window.PerformanceObserver) return;
    configureResourceTimingBuffer();
    if (IS_MOBILE_LIGHTWEIGHT) {
      const supported = PerformanceObserver.supportedEntryTypes || [];
      emit({type:'performance',subtype:'mobile-browser-capabilities',
        longTaskSupported:supported.includes('longtask'),
        longAnimationFrameSupported:supported.includes('long-animation-frame'),
        eventTimingSupported:supported.includes('event'),
        domCapture:'child-list-only', qosTraceSampling:true,
        note:'Unsupported browser timing APIs cannot be interpreted as zero long tasks.'});
    }
    try {
      const resourceObserver = new PerformanceObserver(list => {
        for (const e of list.getEntries()) {
          if (!firstPerformanceEntry('resource', e)) continue;
          maybeProactiveClearResourceTimings();
          const thirdParty = (() => { try { return !isSpicyChatCoreHost(new URL(e.name).hostname); } catch (_) { return false; } })();
          const workerGroup = workerResourceGroup(e);
          // Only API outliers deserve their own record. A nearby Long Task
          // should not force every static asset into individual events.
          const workerApi = !!workerGroup && /(?:nd-api\.com|recombee\.com|\/api\/|\/v\d+\/|\/multi_search)/i.test(workerGroup.endpointGroup);
          const workerOutlier = workerApi && Number(e.duration || 0) >= 1500;
          const info = workerGroup ? null : resourceSummaryInfo(e, thirdParty);
          const outlier = workerGroup ? workerOutlier : importantResourceTiming(e, info);
          if (!outlier || (Date.now() < selfThrottleUntil && Number(e.duration || 0) < 3000)) {
            if (!workerGroup) aggregateResource(e, info);
            else aggregateWorkerResource(e, workerGroup);
            continue;
          }
          emit({ type: 'performance', subtype: 'resource', name: redactString(e.name), initiatorType: e.initiatorType, durationMs: Math.round(e.duration * 10) / 10, transferSize: e.transferSize || 0, encodedBodySize: e.encodedBodySize || 0, decodedBodySize: e.decodedBodySize || 0, startTimeMs: Math.round(e.startTime * 10) / 10, thirdParty, protocol: e.nextHopProtocol || null, workerRole: workerGroup?.workerRole || null, endpointGroup: workerGroup?.endpointGroup || info?.endpointGroup || null, interaction: interactionState() });
        }
      });
      resourceObserver.observe({ type: 'resource', buffered: true });
      perfObservers.push(resourceObserver);
    } catch (_) {}
    try {
      const longTaskObserver = new PerformanceObserver(list => {
        for (const e of list.getEntries()) {
          if (!firstPerformanceEntry('long-task', e)) continue;
          noteLongTaskSpike(e);
          const entryStartTs = Math.round((performance.timeOrigin + e.startTime) * 10) / 10;
          const entryEndTs = Math.round((entryStartTs + e.duration) * 10) / 10;
          emit(enrichBridgeEvent({ type: 'performance', subtype: 'long-task', durationMs: Math.round(e.duration * 10) / 10, startTimeMs: Math.round(e.startTime * 10) / 10, entryStartTs, entryEndTs, ...(researchContext() ? {researchExport:researchContext()} : {}) }));
        }
      });
      longTaskObserver.observe({ type: 'longtask', buffered: true });
      perfObservers.push(longTaskObserver);
    } catch (_) {}
    try {
      if (PerformanceObserver.supportedEntryTypes?.includes('event')) {
        try {
          const eventObserver=new PerformanceObserver(list=>{
            for(const e of list.getEntries()) {
              if (!/^(click|pointerdown|pointerup|mousedown|mouseup|keydown|wheel|touchstart|touchmove)$/.test(String(e.name||''))) continue;
              if (e.duration < 120 || document.hidden) continue;
              emit({type:'performance',subtype:'slow-input-event',eventKind:e.name,
                durationMs:Math.round(e.duration*10)/10,
                inputDelayMs:Math.round(Math.max(0,(e.processingStart||0)-(e.startTime||0))*10)/10,
                processingMs:Math.round(Math.max(0,(e.processingEnd||0)-(e.processingStart||0))*10)/10,
                entryStartTs:Math.round(performance.timeOrigin+(e.startTime||0)),
                // Event Timing excludes input contents/target; threshold is high.
                attribution:{source:'unknown-mixed',confidence:'temporal-correlation',reason:'Slow browser Event Timing entry; no owning script identified.'}});
            }
          });
          eventObserver.observe({type:'event',durationThreshold:120,buffered:false});
          perfObservers.push(eventObserver);
        } catch (_) {}
      }
      if (PerformanceObserver.supportedEntryTypes?.includes('long-animation-frame')) {
        const loafObserver = new PerformanceObserver(list => {
          for (const e of list.getEntries()) {
            if (!firstPerformanceEntry('long-animation-frame', e)) continue;
            const scripts = loafScripts(e);
            emit({
              type: 'performance',
              subtype: 'long-animation-frame',
              durationMs: Math.round((e.duration || 0) * 10) / 10,
              blockingDurationMs: Math.round((e.blockingDuration || 0) * 10) / 10,
              startTimeMs: Math.round((e.startTime || 0) * 10) / 10,
              entryStartTs: Math.round((performance.timeOrigin + (e.startTime || 0)) * 10) / 10,
              entryEndTs: Math.round((performance.timeOrigin + (e.startTime || 0) + (e.duration || 0)) * 10) / 10,
              renderStartMs: Math.round((e.renderStart || 0) * 10) / 10,
              styleAndLayoutStartMs: Math.round((e.styleAndLayoutStart || 0) * 10) / 10,
              scripts,
              ...(researchContext() ? {researchExport:researchContext()} : {}),
              inputCorrelation:interactionPerfContext(Math.round(performance.timeOrigin + (e.startTime || 0))),
              attribution: classifyLoafScripts(scripts),
              interaction: interactionState()
            });
          }
        });
        loafObserver.observe({ type: 'long-animation-frame', buffered: true });
        perfObservers.push(loafObserver);
      }
    } catch (_) {}
    try {
      const nav = performance.getEntriesByType('navigation')[0];
      if (nav && !navigationCaptured) { navigationCaptured = true; emit({ type: 'performance', subtype: 'navigation', durationMs: Math.round(nav.duration * 10) / 10, domContentLoadedMs: Math.round(nav.domContentLoadedEventEnd * 10) / 10, loadMs: Math.round(nav.loadEventEnd * 10) / 10, transferSize: nav.transferSize || 0, encodedBodySize: nav.encodedBodySize || 0, decodedBodySize: nav.decodedBodySize || 0, protocol: nav.nextHopProtocol || null, interaction: interactionState() }); }
    } catch (_) {}
  }
  function stopPerformanceObservers() { layoutCaptureEpoch++; for (const o of perfObservers) try { o.disconnect(); } catch (_) {} perfObservers = []; }

  function installErrorCapture() {
    if (errorCaptureInstalled) return;
    errorCaptureInstalled = true;
    window.addEventListener('error', e => {
      if (!settings?.recording || !settings?.captureErrors) return;
      const target = e.target;
      if (target && target !== window && target.nodeType === Node.ELEMENT_NODE) {
        const src = target.currentSrc || target.src || target.href || '';
        const tag = target.tagName?.toLowerCase() || null;
        if (isLikelyNonCriticalTracker(src)) {
          aggregateTrackerError(src, tag);
          return;
        }
        emit({ type: 'error', subtype: 'resource-error', tag, resourceUrl: redactString(src), thirdParty: (() => { try { return !isSpicyChatCoreHost(new URL(src, location.href).hostname); } catch (_) { return null; } })(), likelyNonCriticalTracker: false, interaction: interactionState() });
        return;
      }
      const message = redactString(e.message || '');
      const filename = redactString(e.filename || '');
      const error = redactString(e.error?.stack || String(e.error || ''));
      if (!message && !filename && !error) return;
      emit({ type: 'error', subtype: 'window-error', message, filename, line: e.lineno || null, col: e.colno || null, error, interaction: interactionState() });
    }, true);
    window.addEventListener('unhandledrejection', e => {
      if (!settings?.recording || !settings?.captureErrors) return;
      emit({ type: 'error', subtype: 'unhandled-rejection', reason: redactString(e.reason?.stack || String(e.reason || '')), interaction: interactionState() });
    });
  }

  function requestBridge(command, payload = {}) { window.postMessage({ source: 'SPICYCHAT_INSPECTOR_CONTENT', pageId: PAGE_ID, command, payload }, '*'); }
  function htmlSnapshot() {
    const root = document.documentElement?.cloneNode(true);
    if (!root) return;
    root.querySelectorAll('input,textarea,select').forEach(el => { if ('value' in el) el.setAttribute('value', '[REDACTED_FORM_VALUE]'); if (el.tagName === 'TEXTAREA') el.textContent = '[REDACTED_FORM_VALUE]'; });
    root.querySelectorAll('script').forEach(s => { if (!s.src) s.textContent = '[INLINE_SCRIPT_OMITTED]'; });
    let html = root.outerHTML;
    const max = 2_000_000;
    if (html.length > max) html = html.slice(0, max) + '\n<!-- TRUNCATED -->';
    emit({ type: 'dom', subtype: 'html-snapshot', html: redactString(html), title: document.title });
  }

  const driverLink={probes:0,markers:0,invalidMarkers:0,unrecognizedEnvelopes:0,notRecording:0,receiptRequests:0};
  let lastDriverLinkSample='',lastDriverReceiptAt=0;
  function sampleDriverLink(){
    if(!settings?.recording||!Object.values(driverLink).some(Boolean))return;
    const signature=JSON.stringify(driverLink);if(signature===lastDriverLinkSample)return;lastDriverLinkSample=signature;
    emit({type:'research',subtype:'driver-link-observed',linkCounts:{...driverLink}});
  }
  window.addEventListener('message', e => {
    if (e.source !== window || !e.data) return;
    if(e.origin===location.origin){const at=Date.now();const name=[e.data.type,e.data.event,e.data.action,e.data.eventName,e.data.name,e.data.source].find(v=>toolkitStats?.deliveries.includes(v));if(name)toolkitDelivery(name,e.data,'window-message',at);}
    if (e.data.source === BRIDGE_SOURCE && e.data.pageId === PAGE_ID) {
      // The page bridge remains installed for the lifetime of the document, but
      // expensive correlation/render bookkeeping must sleep when recording is off.
      const rawBridgeEvent = e.data.event || {};
      if(rawBridgeEvent.type==='lifecycle'&&rawBridgeEvent.subtype==='route-change'){flushPendingDom();webVersionEvidence?.reset();toolkitRefresh('route-change');}
      if (settings?.sct) { try { globalThis.SCI_SCT_CAPTURE?.bridge(rawBridgeEvent); } catch (_) {} }
      if (rawBridgeEvent.type === 'lifecycle' &&
          (rawBridgeEvent.subtype === 'bridge-installed' || rawBridgeEvent.subtype === 'bridge-pong')) {
        const v=rawBridgeEvent.bridgeProducerVersion,b=rawBridgeEvent.bridgeProducerBuild;
        if(typeof v==='string' && /^\d{1,5}\.\d{1,5}\.\d{1,5}$/.exec(v)?.[0]===v && [ `sci-bridge-${v}-source-v1`, `sci-bridge-${v}-source-v2` ].includes(b)){bridgeReportedVersion=v;bridgeReportedBuild=b;}
        else {bridgeReportedVersion=null;bridgeReportedBuild=null;}
        noteBridgeReady(rawBridgeEvent.subtype);
      }
      if (!settings?.recording) return;
      const event = enrichBridgeEvent(rawBridgeEvent);
      if(!settings.capturePerformance&&isSuccessfulChatResponse(event)){const tk=toolkitStats.generation(event);if(tk?.messageId)toolkitExactReply(tk.messageId,'generation-response',event.requestId);}
      beginGenerationRenderWindow(event);
      if (event.type === 'network') handleBridgeNetworkEvent(event);
      else if (event.type === 'storage') handleStorageEvent(event);
      else emit(event);
      return;
    }

    // Optional SpicyChat Test Driver bridge. Inspector remains completely
    // independent: with no Driver installed these messages simply never occur.
    if (e.data.source === TEST_DRIVER_SOURCE) {
      if (e.data.type === SCI_MAINTENANCE.SCHEMA) {
        // Separate diagnostic-only transport. The receipt timestamp and Inspector
        // page identity are not producer fields. No postMessage reply or retry.
        if (!settings?.recording || extensionContextInvalidated) return;
        const maintenanceEvidence=SCI_MAINTENANCE.receive(e.data,{sameWindow:e.source===window,origin:e.origin,expectedOrigin:location.origin});
        if (maintenanceEvidence) queuePayload({type:'counter-maintenance',subtype:SCI_MAINTENANCE.SCHEMA,ts:Date.now(),pageId:PAGE_ID,maintenanceEvidence});
        return;
      }
      if (e.data.type === 'probe-inspector') {
        driverLink.probes++;
        driverProbeCount++;
        const now = Date.now();
        if (!lastDriverProbeEmitAt || now - lastDriverProbeEmitAt >= 60_000) {
          noteDriverHeartbeat('probe');
          driverProbeCount = 0;
          lastDriverProbeEmitAt = now;
          sampleDriverLink();
        }
        try {
          window.postMessage({
            source: TEST_DRIVER_STATUS_SOURCE,
            nonce: e.data.nonce || null,
            ready: !!settings,
            recording: !!settings?.recording,
            version: INSPECTOR_VERSION,
            contentBuildId: INSPECTOR_CONTENT_BUILD
          }, '*');
        } catch (_) {}
        return;
      }

      if(e.data.type==='driver-marker-test'){
        // Optional test only. A receipt confirms this one IDB transaction, not all markers.
        const nonce=e.data.nonce;if(typeof nonce!=='string'||!/^dt-[a-f0-9]{16,64}$/.test(nonce))return;
        const now=Date.now();if(now-lastDriverReceiptAt<5000)return;lastDriverReceiptAt=now;driverLink.receiptRequests++;
        const reply=status=>{try{window.postMessage({source:TEST_DRIVER_STATUS_SOURCE,type:'driver-marker-receipt',nonce,status,version:INSPECTOR_VERSION},'*');}catch(_){}};
        if(!settings?.recording){driverLink.notRecording++;reply('not-recording');return;}
        const pageUrl=redactString(location.href);
        dispatchRuntimeEvent({type:'SCI_EVENT',event:{type:'research',subtype:'driver-delivery-test',ts:now,pageId:PAGE_ID,pageUrl,url:pageUrl,receiptRef:nonce}},r=>reply(r?.ok&&r.stored===1?'committed':r?.ok&&r.stored===0?'not-stored':'unconfirmed'));
        return;
      }
      if (e.data.type === 'driver-marker' || e.data.type === 'counter-event-v1') {
        driverLink.markers++;
        if(driverLink.markers===1)webVersionEvidence?.reset();
        if(!settings?.recording){driverLink.notRecording++;return;}
        const rawMarker=e.data.type==='driver-marker'?e.data.marker:(e.data.event||e.data.marker);
        if(!rawMarker||typeof rawMarker!=='object'||Array.isArray(rawMarker)){driverLink.invalidMarkers++;return;}
        const rawAction=rawMarker.action || rawMarker.subtype;
        if(QUOTA_RESEARCH_ACTIONS.has(rawAction)){
          const research=safeQuotaResearchMarker(rawMarker.quotaResearch||rawMarker);
          if(research)emit({type:'driver',subtype:rawAction,action:rawAction,role:'counter',phase:research.phase||'event',quotaResearch:research});else driverLink.invalidMarkers++;
          return;
        }
        if(rawMarker.schema==='counter-event-v1'||e.data.type==='counter-event-v1'){
          const actions=['driver-performance-sample','confirmed','send-check','send-attempt','send-result','visibility-change','scheduler-heartbeat','driver-start','reload','recovery-notice','reload-dispatched','cooldown-restored','limit','retry','recovery-complete','reload-ready','manual-intervention','network-429-unattributed','recovered','retry-deferred','maintenance-reload','generation-result','response-timeout'];
          if(!actions.includes(rawAction)){driverLink.invalidMarkers++;return;}
          if(rawAction==='scheduler-heartbeat'){noteDriverHeartbeat('scheduler',{role:'counter'});return;}
          const data={};for(const k of ['at','number','lastConfirmedNumber','pendingNumber','cooldownDeadline','retryCount','httpStatus']){const n=safeResearchCount(rawMarker[k]);if(n!==null)data[k]=n;}
          if(typeof rawMarker.eventId==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(rawMarker.eventId))data.markerRef=rawMarker.eventId;
          if(typeof rawMarker.errorCode==='string'&&/^SC-\d{3}-\d{4}$/.test(rawMarker.errorCode))data.errorCode=rawMarker.errorCode;
          if(typeof rawMarker.userAiPaired==='boolean')data.userAiPaired=rawMarker.userAiPaired;
          if(['inspector-not-recording','inspector-not-ready','inspector-unavailable','browser-unavailable','browser-not-ready','account-not-verified','profile-unavailable','counter-tab-unavailable','rate-limit-cooldown-expired','native-network-429','persisted-hold','first-exact-reply-after-429','post-reload-history-ready'].includes(rawMarker.reason))data.reason=rawMarker.reason;
          if(['free','get-a-taste','true-supporter','all-in','unknown'].includes(rawMarker.tier))data.tier=rawMarker.tier;
          if(rawAction==='driver-performance-sample'){const sample=globalThis.SCICounterSample?.wire(rawMarker);if(sample)data.performanceEvidence=sample;}
          const canonical={'send-attempt':'counter-send','confirmed':'counter-confirmed'}[rawAction]||rawAction;
          emit({type:'driver',subtype:canonical,action:rawAction,role:'counter',phase:'event',driverNumber:data.number??null,...(rawAction==='driver-performance-sample'&&typeof rawMarker.page==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(rawMarker.page)?{driverPath:rawMarker.page}:{}),counterEvidence:data,interaction:interactionState()});return;
        }
        const m = sanitize(rawMarker);
        const action = String(m.action || m.subtype || 'action').slice(0, 120);
        if (action === 'scheduler-heartbeat' || action === 'inspector-probe-heartbeat') {
          noteDriverHeartbeat(action === 'scheduler-heartbeat' ? 'scheduler' : 'probe', m);
          return;
        }
        // Existing legacy QuotaWire includes source time and a marker UUID.
        // Retain only those bounded fields; do not adopt Driver's own document identity.
        const counterWire = m.role === 'counter' && m.counterTelemetry && typeof m.counterTelemetry === 'object' ? m.counterTelemetry : null;
        const counterEvidence = {};
        if(counterWire){
          if(Number.isSafeInteger(counterWire.observedAt)&&counterWire.observedAt>=946684800000&&counterWire.observedAt<=4102444800000)counterEvidence.at=counterWire.observedAt;
          if(typeof counterWire.eventId==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(counterWire.eventId)&&counterWire.eventId===m.target)counterEvidence.markerRef=counterWire.eventId;
          if(m.label==='post-reload-history-ready')counterEvidence.reason=m.label;
          if(action==='driver-performance-sample'){const sample=globalThis.SCICounterSample?.wire(rawMarker.counterTelemetry);if(sample)counterEvidence.performanceEvidence=sample;}
        }
        emit({
          type: 'driver',
          subtype: action,
          action,
          phase: String(m.phase || 'event').slice(0, 80),
          role: String(m.role || '').slice(0, 40),
          driverPageType: String(m.pageType || '').slice(0, 120),
          driverTarget: m.target ?? null,
          driverLabel: m.label ?? null,
          driverPath: m.path ?? null,
          driverNumber: m.number != null && m.number !== '' && Number.isFinite(Number(m.number)) ? Number(m.number) : null,
          driverAttempt: m.attempt != null && m.attempt !== '' && Number.isFinite(Number(m.attempt)) ? Number(m.attempt) : null,
          driverDurationMs: m.durationMs != null && m.durationMs !== '' && Number.isFinite(Number(m.durationMs)) ? Number(m.durationMs) : null,
          driverHref: m.href ? redactString(String(m.href)).slice(0, 500) : null,
          ...(Object.keys(counterEvidence).length?{counterEvidence}:{}),
          interaction: interactionState()
        });
        return;
      }
      driverLink.unrecognizedEnvelopes++;return;
    }

    onQolMessage(e.data, 'postMessage');
  });
  installQolCompatibilityListeners();
  installInteractionCapture();

  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message?.type==='SCT_FLUSH' && sender?.id===chrome.runtime.id && message.recordingId===settings?.sct?.recordingId) { Promise.resolve(globalThis.SCI_SCT_CAPTURE?.stop()).then(r=>sendResponse(r||{ok:false}),()=>sendResponse({ok:false}));return true; }
    if (message?.type === 'SCI_WEB_VERSION_CAPTURE') {
      // Only the extension popup may explicitly capture the current top-level
      // document. No page postMessage or SCT/Driver command can trigger it.
      if(sender?.id!==chrome.runtime.id||sender?.url!==chrome.runtime.getURL('popup.html'))return;
      if(!webVersionCapture||window!==window.top||!webVersionEligible()||document.readyState==='loading'){
        sendResponse({ok:false,error:'Capture unavailable in this document (loading, worker, automated test or SCT session).'});return;
      }
      (async()=>{
        try {
          const evidence=message.includeApi===true&&settings?.recording?webVersionEvidence?.snapshot(document)||[]:[];
          const manifest=await webVersionCapture.capture(document,message.route,message.state,evidence);
          sendResponse({ok:true,manifest});
        } catch (_) {sendResponse({ok:false,error:'No valid native app-version or structural capture failed. Check the page and retry manually.'});}
      })();
      return true;
    }
    if (message?.type !== 'SCI_COMMAND') return;
    if (message.command === 'inspector-build-status') {
      // On-demand bootstrap recovery only when no injection has been attempted.
      // The background worker can relay verified settings through an active-tab
      // command even if Orion disallows content -> background message replies.
      if (!collectorsInitialized && message.payload?.verifiedSettings) {
        initializeCollectors(message.payload.verifiedSettings, 'background-active-tab-relay');
      }
      ensureBridgeStarted('popup-check');
      if (!bridgeAckAt && bridgeLoadedAt) requestBridge('ping');
      sendResponse({ ok: true, version: INSPECTOR_VERSION, contentBuildId: INSPECTOR_CONTENT_BUILD,
        pageInstanceId: INSPECTOR_SESSION_ID, contextActive: contextAvailable(),
        recording: !!settings?.recording, bridgeState, bridgeReportedVersion, bridgeReportedBuild, bridgeStartTrigger,
        bridgeAttemptCount, bridgeScriptLoaded: !!bridgeLoadedAt,
        bridgeLastAckAgeMs: bridgeAckAt ? Date.now() - bridgeAckAt : null,
        runtimeIdPresent: !!chrome?.runtime?.id, startupPhase: bootstrapState,
        settingsLoaded: collectorsInitialized, bootstrapError, settingsSource,
        eventMessagesSent, eventMessagesAcked, eventMessagesFailed,
        eventEntriesSubmitted, eventEntriesStored, eventEntriesNotStored,
        eventEntriesUnconfirmed,
        lastEventAckAgeMs: lastEventAckAt ? Date.now() - lastEventAckAt : null,
        documentReadyState: document.readyState });
      return;
    }
    if (message.command === 'qol-trace-status') {
      // Read-only, on-demand status. A successful command is not proof QoL paired.
      sendResponse({ok:true, recording:!!settings?.recording, traceEnabled:qolInternalsEnabled(),
        traceLevel:effectiveQolTraceLevel(), handshakeResponses:qolHandshakeResponses,
        traceEventsSeen:qolTracesSeen, lastTraceAgeMs:qolLastTraceTs ? Date.now()-qolLastTraceTs : null,
        qolVersion:passiveQolIdentity()?.version||null,
        qolProtocol:latestQolHandshake?.protocol||null,
        inspectorVersion: INSPECTOR_VERSION, contentBuildId: INSPECTOR_CONTENT_BUILD });
      return;
    }
    if (message.command === 'snapshot-html') { htmlSnapshot(); sendResponse({ ok: true }); return; }
    if (message.command === 'request-qol-trace' && qolInternalsEnabled()) {
      announceInspectorToQol('manual-request'); requestQolMetrics('manual-request');
      sendResponse({ ok: true }); return;
    }
    // Manual markers and manual state snapshots are retired. Do not silently
    // claim success when an old popup or another extension sends their commands.
    sendResponse({ ok: false, error: 'This Inspector command is disabled or unavailable.' });
  });

  // Run the bridge bootstrap without waiting for settings. The message listener
  // above is already installed, so even an immediate bridge-installed event is
  // observable. No telemetry is saved until recording settings are initialized.
  ensureBridgeStarted('content-startup');

  // Normal recording still requires verified settings. If background message
  // replies do not work on Orion, read the same extension storage namespace
  // directly. An unreadable/invalid settings store never enables recording.
  const CONTENT_DEFAULT_SETTINGS = Object.freeze({
    recording: true, captureNetworkBodies: true, captureDom: true,
    captureWebSocket: true, captureStorage: true, capturePerformance: true,
    captureErrors: true, captureQolInternals: false, qolTraceLevel: 'off',
    maxBodyChars: 200000, maxEvents: null
  });
  function verifiedSettings(value) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
    const result = { ...CONTENT_DEFAULT_SETTINGS, ...value };
    if (typeof result.recording !== 'boolean' ||
        typeof result.captureDom !== 'boolean' ||
        typeof result.capturePerformance !== 'boolean' ||
        typeof result.captureErrors !== 'boolean' ||
        typeof result.captureQolInternals !== 'boolean') return null;
    return result;
  }
  function configureSct(next) {
    try { globalThis.SCI_SCT_CAPTURE?.configure(next?.sct, data => compatibleChromeCall(callback => callback ? chrome.runtime.sendMessage(data, callback) : chrome.runtime.sendMessage(data), 4000)); } catch (_) {}
  }
  function initializeCollectors(next, source) {
    if (extensionContextInvalidated) return false;
    const verified = verifiedSettings(next);
    if (!verified) return false;
    settingsSource = source;
    bootstrapState = 'settings-ready';
    bootstrapError = null;
    settings = verified;
    if(bridgeLoadedAt||bridgeAckAt)requestBridge('historical-model-research',{enabled:settings.recording===true});
    configureSct(settings);
    if (collectorsInitialized) return true;
    collectorsInitialized = true;
    injectBridge(); startDomObserver(); startPerformanceObservers(); installErrorCapture(); startPressureSampling();
    emit({type:'performance',subtype:'qol-trace-capture-config',enabled:qolInternalsEnabled(),traceLevel:effectiveQolTraceLevel(),qolIdentity:passiveQolIdentity()});
    if (qolInternalsEnabled()) {
      startQolPresence();
      setTimeout(() => announceInspectorToQol('startup'), 50);
      setTimeout(() => announceInspectorToQol('startup-retry'), 1000);
      setTimeout(() => { announceInspectorToQol('startup-settled'); requestQolMetrics('startup-settled'); }, 3000);
    }
    emit({ type: 'lifecycle', subtype: 'page-start', navigationType: (()=>{try{return performance.getEntriesByType('navigation')[0]?.type||null;}catch(_){return null;}})(), qolDislikeHelperProfile: dislikeHelperProfile(), title: document.title, href: redactString(location.href), userAgent: navigator.userAgent, wasDiscarded: !!document.wasDiscarded, interaction: interactionState(), inspectorVersion: INSPECTOR_VERSION, contentScriptBuildId: INSPECTOR_CONTENT_BUILD, qolIdentity: passiveQolIdentity(), captureProfile: isQolWorkerPage() ? 'qol-worker-lite' : IS_IOS_WEBKIT ? 'ios-webkit-lightweight' : IS_MOBILE_LIGHTWEIGHT ? 'firefox-android-lightweight' : 'adaptive-lite' });
    if (isQolWorkerPage()) emit({ type: 'performance', subtype: 'worker-capture-profile', workerRole: PAGE_ROLE, domObserver: false, resourceTiming: 'aggregated-with-outliers', interaction: interactionState() });
    emit({ type: 'lifecycle', subtype: 'network-connectivity', connectivity: connectionState(), interaction: interactionState() });
    setTimeout(() => { observeNativeTier('startup-settled'); loreFormWitness('startup-settled'); captureLightweightStateSnapshot('page-start', false, false).catch(() => {}); }, 1200);
    return true;
  }
  async function loadVerifiedSettings() {
    let runtimeFailure = 'settings-reply-unavailable';
    try {
      const response = await compatibleChromeCall(
        callback => callback ? chrome.runtime.sendMessage({ type: 'SCI_GET_SETTINGS' }, callback) :
          chrome.runtime.sendMessage({ type: 'SCI_GET_SETTINGS' }), 2800);
      const candidate = response?.ok ? verifiedSettings(response.settings) : null;
      if (candidate) return { settings: candidate, source: 'background-message' };
    } catch (error) {
      if (isInvalidatedContextError(error)) throw error;
      runtimeFailure = String(error?.message || error || runtimeFailure).slice(0, 100);
    }
    // No global/default recording override when this API is unavailable. A
    // successful storage response, including an empty fresh-install store,
    // is required. The default values then match background.DEFAULT_SETTINGS.
    try {
      if (typeof chrome?.storage?.local?.get !== 'function') throw new Error('storage-api-unavailable');
      const stored = await compatibleChromeCall(
        callback => callback ? chrome.storage.local.get('sci_settings', callback) :
          chrome.storage.local.get('sci_settings'), 2800);
      if (!stored || typeof stored !== 'object' || Array.isArray(stored)) throw new Error('storage-reply-unavailable');
      const candidate = verifiedSettings(stored.sci_settings || CONTENT_DEFAULT_SETTINGS);
      if (!candidate) throw new Error('settings-invalid');
      return { settings: candidate, source: 'direct-extension-storage' };
    } catch (error) {
      if (isInvalidatedContextError(error)) throw error;
      throw new Error(`runtime:${runtimeFailure};storage:${String(error?.message || error || 'failed').slice(0, 100)}`);
    }
  }
  loadVerifiedSettings().then(({ settings: next, source }) => {
    if (!collectorsInitialized) initializeCollectors(next, source);
  }).catch(error => {
    if (isInvalidatedContextError(error) || !contextAvailable()) {
      bootstrapState = 'context-invalidated';
      stopInvalidatedContext();
      return;
    }
    // A later explicit storage-change event can still provide verified settings.
    if (collectorsInitialized) return;
    bootstrapState = 'settings-error';
    bootstrapError = String(error?.message || error || 'settings-unavailable').slice(0, 250);
    settingsSource = 'unavailable';
    settings = { recording: false, captureDom: false, capturePerformance: false,
      captureErrors: false, captureQolInternals: false };
    installErrorCapture();
  });

  chrome.storage.onChanged.addListener((changes, area) => {
    if (extensionContextInvalidated) return;
    if (area !== 'local' || !changes.sci_settings) return;
    if (!collectorsInitialized) {
      initializeCollectors(changes.sci_settings.newValue || CONTENT_DEFAULT_SETTINGS, 'storage-change');
      return;
    }
    const wasQolInternals = qolInternalsEnabled();
    const previousSettings = settings || {};
    const wasRecording = previousSettings.recording !== false;
    const wasDomCapture = !!previousSettings.captureDom;
    const wasPerformanceCapture = !!previousSettings.capturePerformance;
    const nextSettings = { ...previousSettings, ...(changes.sci_settings.newValue || {}) };
    if (wasRecording && (!nextSettings.recording || !nextSettings.captureDom)) finishNativeNav('capture-disabled',false);
    if (wasRecording && nextSettings.recording === false) {
      emit({type:'lifecycle',subtype:'recording-boundary',recording:false,captureEpoch});
      flushTransientAggregates('recording-stopped');
    }
    settings = nextSettings;
    if(wasRecording!==!!settings.recording)requestBridge('historical-model-research',{enabled:settings.recording===true});
    if(wasRecording!==!!settings.recording||previousSettings.sct?.recordingId!==settings.sct?.recordingId)webVersionEvidence?.reset();
    configureSct(settings);
    if(wasRecording && !settings.recording){lastTierObservation=null;lastProfileRoles=[];lastProfileAt=0;lastResolvedTierKey=null;lastLoreWitness='';lastLoreForm=null;lastLoreSave=null;}
    if(!wasRecording && settings.recording){captureEpoch++;emitSampleCalls=0;emitSampleWallMs=0;emitSampleMaxMs=0;emit({type:"lifecycle",subtype:"recording-boundary",recording:true,captureEpoch});observeNativeTier('recording-resumed');loreFormWitness('recording-resumed');}
    if (wasQolInternals !== qolInternalsEnabled()) {
      qolTracesSeen=0; qolHandshakeResponses=0; qolLastTraceTs=0; qolHandshakeRequests=0; qolTraceCheckSerial++;
      emit({type:'performance',subtype:'qol-trace-capture-config',enabled:qolInternalsEnabled(),traceLevel:effectiveQolTraceLevel(),qolIdentity:passiveQolIdentity()});
    }
    const recordingChanged = wasRecording !== (settings.recording !== false);
    if(recordingChanged||wasQolInternals!==qolInternalsEnabled())criticalExportDeliveryKeys.clear();
    const performanceChanged = !!nextSettings.capturePerformance !== wasPerformanceCapture;
    const domChanged = !!nextSettings.captureDom !== wasDomCapture;
    if (recordingChanged || performanceChanged || domChanged) {
      if (!settings.recording || !settings.capturePerformance) finishScrollSample('capture-disabled');
      if (recordingChanged || domChanged) {
        if (settings.recording && settings.captureDom) startDomObserver(); else stopDomObserver();
      }
      if (recordingChanged || performanceChanged) {
        if (settings.recording && settings.capturePerformance) {
          startPerformanceObservers();
          startPressureSampling();
        } else {
          stopPerformanceObservers();
          stopPressureSampling();
        }
      }
    }
    const nowQolInternals = qolInternalsEnabled();
    const traceLevelChanged = String(previousSettings.qolTraceLevel || 'off') !== String(settings.qolTraceLevel || 'off');
    if (nowQolInternals) {
      startQolPresence();
      if (!wasQolInternals || traceLevelChanged) {
        announceInspectorToQol('settings-change');
        setTimeout(() => { if (qolInternalsEnabled()) requestQolMetrics('settings-change'); }, 100);
      }
    } else if (wasQolInternals) {
      stopQolPresence();
      // Notify QoL once to stop tracing, even if the Inspector recording is paused.
      announceInspectorToQol('settings-change-off');
      activeQolOperations.clear();
      completedQolOperations.length = 0;
      recentQol.length = 0;
    }
  });

  // The compatibility heartbeat detects reloads even while recording is off.
  // An old content script must not call getManifest() on an invalidated runtime;
  // checking runtime messaging capability avoids another Chrome API call.
  // Do not stop a healthy instance that hears a notice from a stale script.
  window.addEventListener('sci:extension-context-invalidated', () => {
    if (contextAvailable()) return;
    stopInvalidatedContext();
  });
})();

/* <SCI_DRIVER_SUPPORT_V2> */
(() => {
  'use strict';

  // Additive support probe for SpicyChat Inspector + Test Driver.
  // Appended to the CURRENT Inspector content script by the installer so the
  // user's installed Inspector build/version is preserved exactly.
  const BRIDGE_SOURCE = 'SPICYCHAT_INSPECTOR_BRIDGE';
  const SETTINGS_KEY = 'sci_settings';
  const HEARTBEAT_MS = 5_000;
  const STORY_SAMPLE_MS = 15_000;
  const REQUEST_TTL_MS = 120_000;

  const ATTR = {
    present: 'data-sci-inspector-present',
    ready: 'data-sci-inspector-ready',
    recording: 'data-sci-inspector-recording',
    version: 'data-sci-inspector-version',
    build: 'data-sci-inspector-build',
    heartbeat: 'data-sci-inspector-heartbeat',
    heartbeatSeq: 'data-sci-inspector-heartbeat-seq',
    instance: 'data-sci-inspector-instance',
    storyMounted: 'data-sci-inspector-story-mounted',
    netSeq: 'data-sci-inspector-story-net-seq',
    netAt: 'data-sci-inspector-story-net-at',
    netStatus: 'data-sci-inspector-story-net-status',
    netConversation: 'data-sci-inspector-story-net-conversation',
    netPrevId: 'data-sci-inspector-story-net-prev-id',
    netMessageId: 'data-sci-inspector-story-net-message-id',
    netKind: 'data-sci-inspector-story-net-kind',
    netChainCount: 'data-sci-inspector-story-net-chain-count',
    dailyAt: 'data-sci-inspector-story-daily-limit-at',
    dailyConversation: 'data-sci-inspector-story-daily-limit-conversation',
    dailyCode: 'data-sci-inspector-story-daily-limit-code'
  };

  const instanceId = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  const requests = new Map();
  const chainCounts = new Map();
  let heartbeatSeq = 0;
  let storyNetSeq = 0;
  let recording = false;
  let lastStorySampleAt = 0;
  let storyMountedSampledAt = 0;
  let storyMountedRoute = '';
  let cachedStoryMounted = null;
  let heartbeatTimer = null;
  let stopped = false;
  // Capture our main collector's lifetime object once. If another extension
  // instance is injected later, it cannot redirect this old probe's callbacks.
  const contentLifetime = (() => {
    try { return window.__SCI_INSPECTOR_CONTENT_LIFETIME_V1__ || null; }
    catch (_) { return null; }
  })();
  // Share the main collector's immutable source stamp; do not access runtime
  // manifest APIs from the Driver-support content-script probe.
  const inspectorVersion = contentLifetime?.version || null;
  const inspectorBuildId = contentLifetime?.buildId || null;

  function stopStaleHeartbeat() {
    if (stopped) return;
    stopped = true;
    recording = false;
    if (heartbeatTimer != null) { clearInterval(heartbeatTimer); heartbeatTimer = null; }
    requests.clear();
    chainCounts.clear();
    // Never delete markers belonging to a newer Inspector instance.
    try {
      const el = root();
      if (el?.getAttribute(ATTR.instance) === instanceId) {
        for (const name of Object.values(ATTR)) el.removeAttribute(name);
      }
    } catch (_) {}
    if (contentLifetime?.stopCore) {
      try { contentLifetime.stopCore(); } catch (_) {}
    } else {
      try { window.dispatchEvent(new Event('sci:extension-context-invalidated')); } catch (_) {}
    }
  }
  if (contentLifetime) {
    contentLifetime.stopDriver = stopStaleHeartbeat;
    if (contentLifetime.invalidated) stopStaleHeartbeat();
  }

  function liveExtensionContext() {
    if (stopped || !inspectorVersion || !inspectorBuildId) return false;
    try {
      // Do not call getManifest() or any runtime method from the 5-second
      // heartbeat. After an extension reload, Chrome can remove runtime or
      // make its methods throw even when this old content script still exists.
      // Version was cached once during startup. Actual message failures are
      // handled by the normal sendMessage rejection paths.
      const runtime = typeof chrome === 'undefined' ? null : chrome.runtime;
      if (typeof runtime?.sendMessage !== 'function') {
        stopStaleHeartbeat();
        return false;
      }
      return true;
    } catch (_) {
      stopStaleHeartbeat();
      return false;
    }
  }

  function root() { return document.documentElement || null; }
  function norm(v) { return String(v == null ? '' : v).replace(/\s+/g, ' ').trim(); }
  function isStoryRoute() { return /^\/story\/[0-9a-f-]+\/[0-9a-f-]+(?:\/|$)/i.test(location.pathname); }
  function isChatEndpoint(url) {
    try { return new URL(String(url || ''), location.href).pathname.replace(/\/+$/, '') === '/chat'; }
    catch (_) { return /\/chat(?:\?|$)/.test(String(url || '')); }
  }

  function blockFromNode(node) {
    let cur = node;
    for (let i = 0; cur && i < 14; i++, cur = cur.parentElement) {
      try { if (cur.matches?.('div.w-full.flex.mb-lg.bg-transparent')) return cur; } catch (_) {}
    }
    try { return node?.closest?.('div[class*="mb-lg"][class*="bg-transparent"]') || null; }
    catch (_) { return null; }
  }

  function blockHasMessage(block) {
    if (!block) return false;
    try {
      if (block.querySelector('.generation-stats,[data-message-id],[data-messageid],[id^="message-"]')) return true;
      const direct = block.querySelector('div.break-words.relative.cursor-text, div[class*="break-words"][class*="cursor-text"]');
      if (norm(direct?.textContent)) return true;
    } catch (_) {}
    return false;
  }

  function storyMountedMessages() {
    if (!isStoryRoute()) return null;
    const seen = new Set();
    const add = node => {
      const block = blockFromNode(node);
      if (block && blockHasMessage(block)) seen.add(block);
    };
    try {
      for (const button of document.querySelectorAll('button[aria-label="message-dropdown"]')) add(button);
      for (const stats of document.querySelectorAll('.generation-stats')) add(stats);
      for (const button of document.querySelectorAll('button')) {
        if (norm(button.textContent) === 'Continue Story') add(button);
      }
    } catch (_) {}
    return seen.size;
  }

  async function readRecording() {
    if (!liveExtensionContext()) return false;
    // The core collector owns settings validation. Read the validated state
    // rather than issuing a second, potentially incompatible runtime request.
    // Driver compatibility stays fail-closed until the core has initialized.
    try {
      const core = contentLifetime?.currentRecording?.();
      if (typeof core === 'boolean') recording = core;
    } catch (_) { recording = false; }
    return recording;
  }

  function setAttr(name, value) {
    const el = root();
    if (!el) return;
    try {
      if (value == null || value === '') {
        if (el.hasAttribute(name)) el.removeAttribute(name);
      } else if (el.getAttribute(name) !== String(value)) {
        el.setAttribute(name, String(value));
      }
    } catch (_) {}
  }

  function cachedStoryMountedMessages(now = Date.now()) {
    if (!isStoryRoute()) {
      storyMountedRoute = '';
      cachedStoryMounted = null;
      storyMountedSampledAt = 0;
      return null;
    }
    if (storyMountedRoute !== location.pathname || now - storyMountedSampledAt >= STORY_SAMPLE_MS) {
      cachedStoryMounted = storyMountedMessages();
      storyMountedSampledAt = now;
      storyMountedRoute = location.pathname;
    }
    return cachedStoryMounted;
  }

  function publishHeartbeat() {
    if (!liveExtensionContext()) return;
    const el = root();
    if (!el) return;
    const now = Date.now();
    const mounted = cachedStoryMountedMessages(now);
    setAttr(ATTR.present, '1');
    setAttr(ATTR.ready, '1');
    setAttr(ATTR.recording, recording ? '1' : '0');
    setAttr(ATTR.version, inspectorVersion);
    setAttr(ATTR.build, inspectorBuildId);
    setAttr(ATTR.heartbeat, now);
    setAttr(ATTR.heartbeatSeq, ++heartbeatSeq);
    setAttr(ATTR.instance, instanceId);
    setAttr(ATTR.storyMounted, mounted == null ? null : mounted);
  }

  function heapMetric(key) {
    try {
      const n = Number(performance?.memory?.[key]);
      return Number.isFinite(n) ? n : null;
    } catch (_) { return null; }
  }

  function emit(event) {
    if (!recording || !liveExtensionContext()) return;
    try {
      const returned = chrome.runtime.sendMessage({
        type: 'SCI_EVENT',
        event: {
          ...event,
          ts: event.ts || Date.now(),
          url: location.href,
          pageUrl: location.href,
          inspectorAddon: 'driver-support-v2',
          recordingProducerVersion: inspectorVersion, recordingProducerBuild: inspectorBuildId
        }
      }, () => {
        try {
          const err = chrome.runtime?.lastError;
          if (/extension context invalidated|context invalidated/i.test(String(err?.message || err || ''))) stopStaleHeartbeat();
        } catch (_) {}
      });
      if (returned && typeof returned.then === 'function') returned.catch(error => {
        if (/extension context invalidated|context invalidated/i.test(String(error?.message || error || ''))) stopStaleHeartbeat();
      });
    } catch (error) {
      if (/extension context invalidated|context invalidated/i.test(String(error?.message || error || ''))) stopStaleHeartbeat();
    }
  }

  function emitStoryPressure(now = Date.now()) {
    if (!recording || !isStoryRoute() || now - lastStorySampleAt < STORY_SAMPLE_MS) return;
    lastStorySampleAt = now;
    const mountedMessages = cachedStoryMountedMessages(now);
    if (!Number.isFinite(mountedMessages)) return;
    let domElements = null;
    let resourceEntries = null;
    try { domElements = document.getElementsByTagName('*').length; } catch (_) {}
    try { resourceEntries = performance.getEntriesByType('resource').length; } catch (_) {}
    emit({
      type: 'performance', subtype: 'page-pressure', reason: 'story-mode-driver-support-sample',
      domElements: Number.isFinite(domElements) ? domElements : null,
      mountedMessages,
      jsHeapUsedBytes: heapMetric('usedJSHeapSize'),
      jsHeapTotalBytes: heapMetric('totalJSHeapSize'),
      resourceEntries: Number.isFinite(resourceEntries) ? resourceEntries : null,
      interaction: {
        visibilityState: document.visibilityState || null,
        windowFocused: typeof document.hasFocus === 'function' ? document.hasFocus() : null
      }
    });
  }

  function pruneRequests(now = Date.now()) {
    for (const [id, value] of requests) {
      if (now - Number(value?.ts || 0) > REQUEST_TTL_MS) requests.delete(id);
    }
    if (chainCounts.size > 1000) chainCounts.clear();
  }

  function requestBodyOf(event) {
    const body = event?.body;
    return body && typeof body === 'object' && !Array.isArray(body) ? body : null;
  }

  function handleBridgeNetwork(event) {
    if (!event || event.type !== 'network') return;
    const subtype = String(event.subtype || '');
    const requestId = String(event.requestId || '');
    const url = event.requestedUrl || event.url || event.finalUrl || '';

    if ((subtype === 'xhr-request' || subtype === 'fetch-request') && requestId && isChatEndpoint(url)) {
      const body = requestBodyOf(event);
      if (body?.story_mode === true) {
        requests.set(requestId, { body, ts: Date.now(), url });
        pruneRequests();
      }
      return;
    }

    if (subtype !== 'xhr-response' && subtype !== 'fetch-response') return;
    const req = requestId ? requests.get(requestId) : null;
    if (!req && !isChatEndpoint(url)) return;
    const reqBody = req?.body || {};
    if (reqBody.story_mode !== true) return;
    if (requestId) requests.delete(requestId);

    const status = Number(event.status);
    const responseBody = requestBodyOf(event) || {};
    const message = responseBody?.message && typeof responseBody.message === 'object' ? responseBody.message : null;
    const conversationId = String(reqBody.conversation_id || message?.conversation_id || '');
    const prevId = String(message?.prev_id || reqBody.prev_id || reqBody.alt_message_id || '');
    const messageId = String(message?.id || '');
    const kind = reqBody.prev_id ? 'regen' : 'initial';
    let chainCount = 1;
    if (status >= 200 && status < 300 && prevId) {
      const chainKey = `${conversationId}|${prevId}`;
      chainCount = (chainCounts.get(chainKey) || 0) + 1;
      chainCounts.set(chainKey, chainCount);
    }

    const now = Date.now();
    storyNetSeq += 1;
    setAttr(ATTR.netSeq, storyNetSeq);
    setAttr(ATTR.netAt, now);
    setAttr(ATTR.netStatus, Number.isFinite(status) ? status : 0);
    setAttr(ATTR.netConversation, conversationId || null);
    setAttr(ATTR.netPrevId, prevId || null);
    setAttr(ATTR.netMessageId, messageId || null);
    setAttr(ATTR.netKind, kind);
    setAttr(ATTR.netChainCount, chainCount);

    const errorCode = String(responseBody?.errorCode || '');
    if (status === 429 || errorCode === 'SC-001-5201') {
      setAttr(ATTR.dailyAt, now);
      setAttr(ATTR.dailyConversation, conversationId || null);
      setAttr(ATTR.dailyCode, errorCode || 'SC-001-5201');
    }

    emit({
      type: 'driver-support', subtype: 'story-chat-network',
      requestId: requestId || null,
      status: Number.isFinite(status) ? status : null,
      conversationId: conversationId || null,
      prevId: prevId || null,
      messageId: messageId || null,
      generationKind: kind,
      chainCount,
      dailyLimit: status === 429 || errorCode === 'SC-001-5201',
      errorCode: errorCode || null
    });
  }

  window.addEventListener('message', event => {
    if (stopped || event.source !== window || !event.data || event.data.source !== BRIDGE_SOURCE) return;
    try { handleBridgeNetwork(event.data.event || {}); } catch (_) {}
  }, true);

  try {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (stopped || area !== 'local' || !changes?.[SETTINGS_KEY]) return;
      recording = !!contentLifetime?.currentRecording?.();
      publishHeartbeat();
    });
  } catch (_) {}

  function tick() {
    if (!liveExtensionContext()) return;
    try { recording = !!contentLifetime?.currentRecording?.(); } catch (_) { recording = false; }
    publishHeartbeat();
    emitStoryPressure();
  }

  // Read the initial state once. Subsequent changes arrive via storage.onChanged;
  // 5-second Driver-compatible heartbeats do not wake the service worker for
  // another settings request on every tab.
  readRecording().then(tick).catch(() => tick());
  heartbeatTimer = setInterval(tick, HEARTBEAT_MS);
})();
/* </SCI_DRIVER_SUPPORT_V2> */
