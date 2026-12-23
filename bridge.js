(() => {
  if (window.__SPICYCHAT_INSPECTOR_BRIDGE__) return;
  window.__SPICYCHAT_INSPECTOR_BRIDGE__ = true;

  const script = document.currentScript;
  const PAGE_ID = script?.dataset?.sciPageId || 'unknown';
  let historicalResearchEnabled=script?.dataset?.sciHistoricalResearch!=='off';
  const SOURCE = 'SPICYCHAT_INSPECTOR_BRIDGE';
  const BRIDGE_VERSION = '0.1.38';
  const BRIDGE_BUILD = 'sci-bridge-0.1.38-source-v2';
  const MAX_BODY = 200000;
  const PREVIEW_BODY = 14000;
  let requestSeq = 0;
  let lastPageHideAt = 0;
  const storageBursts = new Map();
  let draftRemovals = null;
  const DRAFT_REMOVAL_SUMMARY_MS = 5000;
  // The native site writes/removes namespaced chatDraft keys repeatedly during
  // generation. Count localStorage operations without storing per-conversation
  // identifiers or sending a window message for each write/removal.
  let localDraftActivity = null;
  const LOCAL_DRAFT_SUMMARY_MS = 5000;
  function flushLocalDraftActivity(reason = 'interval') {
    const state = localDraftActivity;
    if (!state) return;
    localDraftActivity = null;
    if (state.timer) clearTimeout(state.timer);
    emit({ type: 'storage', subtype: 'localStorage-draft-activity-summary',
      storage: 'localStorage', key: 'spicychat.chatDraft:*',
      writes: state.writes, removals: state.removals,
      uniqueKeys: state.keys.size, uniqueKeysCapped: state.keys.size >= 100,
      firstAt: state.firstAt, lastAt: state.lastAt,
      windowMs: Math.max(0, state.lastAt - state.firstAt),
      maxValueLength: state.maxValueLength, reason,
      privacyNote: 'chat-draft-identifiers-and-values-omitted' });
  }
  function noteLocalDraftActivity(key, kind, value) {
    const now = Date.now();
    if (!localDraftActivity) localDraftActivity = {
      writes: 0, removals: 0, keys: new Set(), firstAt: now, lastAt: now,
      maxValueLength: 0, timer: setTimeout(flushLocalDraftActivity, LOCAL_DRAFT_SUMMARY_MS)
    };
    const state = localDraftActivity;
    if (kind === 'write') {
      state.writes++;
      state.maxValueLength = Math.max(state.maxValueLength, String(value ?? '').length);
    } else state.removals++;
    state.lastAt = now;
    if (state.keys.size < 100) state.keys.add(String(key));
  }
  function isChatDraftKey(key) { return /(?:^|[.:])chatDraft:/i.test(String(key || '')); }

  function flushDraftRemovals(reason = 'interval') {
    const s = draftRemovals;
    if (!s) return;
    draftRemovals = null;
    if (s.timer) clearTimeout(s.timer);
    emit({ type: 'storage', subtype: 'sessionStorage-draft-remove-summary',
      key: 'spicychat.chatDraft:*', removals: s.count,
      uniqueKeys: s.keys.size, uniqueKeysCapped: s.keys.size >= 100,
      firstAt: s.firstAt, lastAt: s.lastAt, windowMs: Math.max(0, s.lastAt - s.firstAt),
      reason, privacyNote: 'chat-draft-identifiers-omitted' });
  }

  function noteDraftRemoval(key) {
    const now = Date.now();
    if (!draftRemovals) draftRemovals = { count: 0, firstAt: now, lastAt: now,
      keys: new Set(), timer: setTimeout(flushDraftRemovals, DRAFT_REMOVAL_SUMMARY_MS) };
    draftRemovals.count++;
    draftRemovals.lastAt = now;
    if (draftRemovals.keys.size < 100) draftRemovals.keys.add(String(key));
  }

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
  const INTEREST_RE = /(sfw|nsfw|safe|safety|moder|filter|restrict|flag|feature|experiment|model|engine|provider|token|context|prompt|memory|lore|generation|temperature|top[_-]?[pk]|preset|queue|rate|limit|image|error|warning|status)/i;
  const JWT_RE = /\beyJ[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}\b/g;
  const BEARER_RE = /\bBearer\s+[A-Za-z0-9._~+/=-]{10,}/gi;
  const PSID_VALUE_RE = /\b(psid)([:=])([A-Za-z0-9_-]{8,})/gi;
  const URLENC_SECRET_RE = /(^|[?&])(refresh_token|access_token|id_token|token|password|client_secret|session|jwt)=([^&]*)/gi;
  const QUERY_SECRET_RE = /([?&])(refresh_token|access_token|id_token|token|password|client_secret|session|jwt|api_key|apikey|frontend_sign|p?_?psid)=([^&#]*)/gi;

  function redactString(s) {
    if (typeof s !== 'string') return s;
    return s
      .replace(/sct_install_[A-Za-z0-9_-]{43}/g,'[REDACTED_SCT_INSTALLATION]')
      .replace(JWT_RE, '[REDACTED_JWT]')
      .replace(BEARER_RE, 'Bearer [REDACTED]')
      .replace(URLENC_SECRET_RE, (m, prefix, key) => `${prefix}${key}=[REDACTED]`)
      .replace(QUERY_SECRET_RE, (m, prefix, key) => `${prefix}${key}=[REDACTED]`)
      .replace(PSID_VALUE_RE, (m, key, sep) => `${key}${sep}[REDACTED]`)
      .replace(PRIVATE_IDENTIFIER_VALUE_RE, (m, prefix) => `${prefix}[REDACTED]`);
  }

  function redactUrl(url) {
    try {
      const u = new URL(String(url), location.href);
      u.username='';u.password='';if(u.hash)u.hash='[REDACTED_FRAGMENT]';
      for (const key of [...u.searchParams.keys()]) {
        if (SCI_NATIVE_SETTINGS.route(u.href)==='typesense' ? !u.searchParams.getAll(key).every(v=>SCI_NATIVE_SETTINGS.pagination(u,key,v)) : (isSecretKey(key) || /(^|_)(token|key|secret|password|session)(_|$)/i.test(key))) u.searchParams.set(key, '[REDACTED]');
      }
      return u.href;
    } catch (_) {
      return redactString(String(url || ''));
    }
  }


  function fingerprintText(value) {
    const text = typeof value === 'string' ? value : (() => { try { return JSON.stringify(value); } catch (_) { return String(value ?? ''); } })();
    let h = 0x811c9dc5;
    for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193); }
    return `fnv1a-${(h >>> 0).toString(16).padStart(8, '0')}-${text.length}`;
  }

  function sanitize(value, depth = 0, seen = new WeakSet()) {
    if (depth > 8) return '[MAX_DEPTH]';
    if (value == null || typeof value === 'number' || typeof value === 'boolean') return value;
    if (typeof value === 'string') return redactString(value.length > MAX_BODY ? value.slice(0, MAX_BODY) + '...[TRUNCATED]' : value);
    if (typeof value === 'bigint') return `${value}n`;
    if (typeof value === 'function') return `[Function ${value.name || 'anonymous'}]`;
    if (Array.isArray(value)) return value.slice(0, 500).map(v => sanitize(v, depth + 1, seen));
    if (typeof value === 'object') {
      if (seen.has(value)) return '[CIRCULAR]';
      seen.add(value);
      const out = {};
      let count = 0;
      for (const key of Object.keys(value)) {
        if (count++ > 700) { out.__truncated__ = true; break; }
        let v;
        try { v = value[key]; } catch (_) { continue; }
        out[key] = isSecretKey(key) && !SCI_NATIVE_SETTINGS.technicalMetric(key,v) ? '[REDACTED]' : sanitize(v, depth + 1, seen);
      }
      return out;
    }
    return String(value);
  }

  function extractInteresting(value, path = '$', depth = 0, out = []) {
    if (depth > 8 || out.length >= 250 || value == null) return out;
    if (Array.isArray(value)) {
      for (let i = 0; i < Math.min(value.length, 120); i++) extractInteresting(value[i], `${path}[${i}]`, depth + 1, out);
      return out;
    }
    if (typeof value !== 'object') return out;
    for (const [key, val] of Object.entries(value)) {
      if (out.length >= 250) break;
      const p = `${path}.${key}`;
      if (INTEREST_RE.test(key) && !isSecretKey(key)) {
        if (val == null || ['string','number','boolean'].includes(typeof val)) out.push({ path: p, value: sanitize(val) });
        else if (Array.isArray(val) && val.length <= 20) out.push({ path: p, value: sanitize(val) });
      }
      extractInteresting(val, p, depth + 1, out);
    }
    return out;
  }

  function isNativeMemoryUrl(url) {
    try {
      const u = new URL(String(url || ''), location.href);
      if (!(u.hostname === 'nd-api.com' || u.hostname.endsWith('.nd-api.com') || u.hostname === 'spicychat.ai' || u.hostname.endsWith('.spicychat.ai'))) return false;
      return /(?:^|\/)memories?(?:\/|$)/i.test(u.pathname);
    } catch (_) { return false; }
  }
  function nativeMemoryMeta(value) {
    let text = '';
    try { text = typeof value === 'string' ? value : JSON.stringify(value); }
    catch (_) { text = String(value ?? ''); }
    return { redacted: true, kind: 'native-memory-content', chars: text.length, fingerprint: fingerprintText(value) };
  }
  const MEMORY_SAFE_FIELDS = new Set(['id', 'conversation_id', 'memory_type', 'type', 'is_pinned', 'createdAt', 'updatedAt', 'created_at', 'updated_at', 'deletedAt']);
  function scrubNativeMemoryBody(value, depth = 0) {
    if (depth > 14) return nativeMemoryMeta(value);
    if (typeof value === 'string') {
      try { value = JSON.parse(value); } catch (_) { return nativeMemoryMeta(value); }
    }
    if (value == null || typeof value === 'number' || typeof value === 'boolean') return value;
    if (Array.isArray(value)) return value.slice(0, 1000).map(v => scrubNativeMemoryBody(v, depth + 1));
    if (typeof value !== 'object') return nativeMemoryMeta(value);
    // Recognize already-redacted snapshots and preserve their original meta.
    if (value.redacted === true && Object.keys(value).every(k => ['redacted','kind','chars','fingerprint','count','keys'].includes(k))) return value;
    const out = {};
    for (const [key, item] of Object.entries(value).slice(0, 1200)) {
      if(/sct_install_[A-Za-z0-9_-]{43}/.test(key))continue;
      if (key === 'content' || key === 'text' || key === 'description' || key === 'summary') {
        out[key] = item && typeof item === 'object' && item.redacted === true
          ? scrubNativeMemoryBody(item, depth + 1) : nativeMemoryMeta(item);
      } else if (MEMORY_SAFE_FIELDS.has(key)) {
        out[key] = item == null || typeof item === 'boolean' || typeof item === 'number'
          ? item : (typeof item === 'string' && item.length <= 180 ? redactString(item) : nativeMemoryMeta(item));
      } else if (['data','memories','items','results'].includes(key) && item && typeof item === 'object') {
        out[key] = scrubNativeMemoryBody(item, depth + 1);
      } else if (key === '__duplicate_body__' && typeof item === 'boolean') out[key] = item;
      else if (key === 'fingerprint' && typeof item === 'string' && /^fnv1a-/.test(item)) out[key] = item;
      else out[key] = nativeMemoryMeta(item);
    }
    return out;
  }
  function scrubNativeMemoryEvent(event) {
    if (event?.type !== 'network' || !isNativeMemoryUrl(event.finalUrl || event.requestedUrl || event.url)) return event;
    const safe = { ...event };
    for (const field of ['body','requestBody']) if (safe[field] != null) safe[field] = scrubNativeMemoryBody(safe[field]);
    safe.memoryPrivacy = { redacted: true, policy: 'native-memory-metadata-only' };
    return safe;
  }
  function emit(event) {
    const ts = Date.now();
    const requestStart = /^(?:fetch|xhr)-request$/.test(event.subtype||'') ? {requestStartedAt: ts} : {};
    window.postMessage({ source: SOURCE, pageId: PAGE_ID, event: SCI_NATIVE_SETTINGS.sanitizeEvent(scrubNativeMemoryEvent({ ...event, ...requestStart, ts, bridgeProducerVersion: BRIDGE_VERSION, bridgeProducerBuild: BRIDGE_BUILD }),sanitize) }, '*');
    return ts;
  }

  function headersToObject(headers) {
    const out = {};
    try {
      new Headers(headers || {}).forEach((v, k) => {
        out[k] = isSecretKey(k) ? '[REDACTED]' : redactString(v);
      });
    } catch (_) {}
    return out;
  }

  function contentLength(headers) {
    try {
      const raw = new Headers(headers || {}).get('content-length');
      if (raw === null || raw.trim() === '') return null;
      const n = Number(raw);
      return Number.isFinite(n) && n >= 0 ? n : null;
    } catch (_) { return null; }
  }

  // v0.1.4: aggregate sensitive, potentially huge favorites and Typesense bodies
  // in the page before they cross the window message bridge. Do not store IDs,
  // individual search hits, names, query strings, or raw filter values.
  const SEARCH_ID_RE = /\b[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}\b/gi;
  function compactSearchEnvelope(value, url, role) {
    const scoped=SCI_NATIVE_SETTINGS.route(url);if(scoped)return SCI_NATIVE_SETTINGS.project(value,scoped);
    let path = '';
    try { path = new URL(String(url || ''), location.href).pathname; } catch (_) {}
    if (!/\/(?:multi_search|users\/settings)\/?$/i.test(path)) return null;
    if (typeof value === 'string') {
      try { value = JSON.parse(value); } catch (_) {
        return { _inspectorPrivacy: { redacted:true, policy:'favorites-search-unparseable', parseFailed:true } };
      }
    }
    if (!value || typeof value !== 'object') return { _inspectorPrivacy: {redacted:true,policy:'favorites-search-unexpected-body'} };
    if (/\/users\/settings\/?$/i.test(path)) {
      if (role !== 'response') return null;
      const liked = value.liked_bots;
      return {
        version: typeof value.version === 'number' ? value.version : null,
        show_nsfw: typeof value.show_nsfw === 'boolean' ? value.show_nsfw : null,
        liked_bots: liked && liked.redacted === true ? liked : {
          redacted:true,kind:'liked-bots',count:Array.isArray(liked)?liked.length:null,
          fingerprint:Array.isArray(liked)?fingerprintText(liked):null
        },
        _inspectorPrivacy:{redacted:true,policy:'user-settings-metadata-only',keyCount:Object.keys(value).length}
      };
    }
    const safeResults = Array.isArray(value.results) ? value.results.slice(0,20).map(v => ({
      found:Number.isFinite(v?.found)?v.found:null,
      hits:Array.isArray(v?.hits)?{count:v.hits.length}:null,
      out_of:Number.isFinite(v?.out_of)?v.out_of:null,
      page:Number.isFinite(v?.page)?v.page:null,
      error:v?.error != null ? {reported:true} : null
    })) : null;
    const safeSearches = Array.isArray(value.searches) ? value.searches.slice(0,20).map(v => {
      const filter=typeof v?.filter_by==='string'?v.filter_by:'';
      const matches=filter.match(/character_id:\[([^\]]*)\]/i);
      return {
        collection:typeof v?.collection==='string'?v.collection.slice(0,90):null,
        per_page:Number.isFinite(v?.per_page)?v.per_page:null,
        page:Number.isFinite(v?.page)?v.page:null,
        requestedCharacterIds:matches?(matches[1].match(SEARCH_ID_RE)||[]).length:null,
        filterPresent:!!filter,
        filterClauseNames:[...new Set([...filter.matchAll(/(?:^|&&)\s*([a-z][a-z0-9_]*)\s*:/gi)].map(x=>x[1].toLowerCase()))].slice(0,24)
      };
    }) : null;
    const out={_inspectorPrivacy:{redacted:true,policy:'typesense-metadata-only'},searchCount:safeSearches?.length??null,resultCount:safeResults?.length??null};
    if(safeSearches)out.searches=safeSearches;
    if(safeResults)out.results=safeResults;
    return out;
  }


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

  function parseBodyText(text, contentType = '', url = '', role = 'response', historyMeta = null) {
    if (typeof text !== 'string') return text;
    // Parse the original JSON before masking inline IDs: replacing a bare
    // numeric userId inside JSON text would otherwise invalidate the JSON.
    const trimmed = text.trim();
    if (!trimmed) return '';
    let parsed;
    if (/json|graphql/i.test(contentType) || trimmed.startsWith('{') || trimmed.startsWith('[')) {
      try { parsed = JSON.parse(trimmed); } catch (_) {}
    }
    if(historicalResearchEnabled&&historyMeta)SCIHistoricalModels.attach(historyMeta,parsed,text.length>SCIHistoricalModels.MAX_TEXT);
    const compact = compactSearchEnvelope(parsed === undefined ? trimmed : parsed, url, role);
    if (compact) return compact;
    const safeParsed = parsed === undefined ? undefined : sanitize(parsed);
    const safeText = redactString(text);
    if (safeText.length > MAX_BODY) {
      return {
        __truncated__: true,
        __originalChars__: safeText.length,
        __preview__: safeText.slice(0, PREVIEW_BODY),
        __interesting__: safeParsed ? extractInteresting(safeParsed) : []
      };
    }
    return safeParsed ?? safeText;
  }

  function bodyFromInit(body, url = '') {
    if (body == null) return null;
    if (typeof body === 'string') {
      const trimmed = body.trim();
      if (trimmed.startsWith('{') || trimmed.startsWith('[')) return parseBodyText(body, 'application/json', url, 'request');
      if (/^[^=&\s]+=[^&]*(?:&[^=&\s]+=[^&]*)*$/.test(trimmed)) {
        try {
          const out = {};
          for (const [k, v] of new URLSearchParams(trimmed)) out[k] = isSecretKey(k) ? '[REDACTED]' : redactString(v);
          return out;
        } catch (_) {}
      }
      return redactString(body.length > MAX_BODY ? body.slice(0, MAX_BODY) + '...[TRUNCATED]' : body);
    }
    if (body instanceof URLSearchParams) {
      const out = {};
      for (const [k, v] of body.entries()) out[k] = isSecretKey(k) ? '[REDACTED]' : redactString(v);
      return out;
    }
    if (body instanceof FormData) {
      const out = {};
      for (const [k, v] of body.entries()) out[k] = isSecretKey(k) ? '[REDACTED]' : (typeof v === 'string' ? redactString(v) : `[File ${v?.name || ''}]`);
      return out;
    }
    return `[${body?.constructor?.name || typeof body}]`;
  }

  function nextRequestId(kind) {
    requestSeq += 1;
    return `${kind}-${Date.now().toString(36)}-${requestSeq}`;
  }

  function shortInitiatorStack() {
    try {
      return String(new Error().stack || '').split('\n').slice(3, 10).join('\n').slice(0, 2400);
    } catch (_) { return ''; }
  }

  function initiatorSourceHint(stack) {
    const s = String(stack || '');
    if (/chrome-extension:\/\//i.test(s)) return 'extension';
    if (/https:\/\/spicychat\.ai\/(?:assets\/)?/i.test(s)) return 'spicychat-page';
    return null;
  }
  function keepInitiator(stack, status, durationMs) {
    return /chrome-extension:\/\//i.test(String(stack || '')) || status >= 400 || durationMs >= 750 || status === 0;
  }

  function resourceTimingFor(url, startedAt) {
    try {
      const entries = performance.getEntriesByName(url, 'resource');
      if (!entries.length) return null;
      let best = entries[entries.length - 1];
      if (Number.isFinite(startedAt)) {
        best = entries.slice().reverse().find(e => Math.abs((e.startTime || 0) - startedAt) < 5000) || best;
      }
      return {
        initiatorType: best.initiatorType || null,
        startTimeMs: Math.round((best.startTime || 0) * 10) / 10,
        durationMs: Math.round((best.duration || 0) * 10) / 10,
        transferSize: best.transferSize || 0,
        encodedBodySize: best.encodedBodySize || 0,
        decodedBodySize: best.decodedBodySize || 0,
        protocol: best.nextHopProtocol || null
      };
    } catch (_) { return null; }
  }

  function statusZeroHint(meta) {
    if (meta?.aborted) return 'xhr-abort';
    if (lastPageHideAt && Date.now() - lastPageHideAt < 2500) return 'page-navigation/unload';
    if (document.visibilityState === 'hidden') return 'page-hidden/navigation';
    return null;
  }

  addEventListener('pagehide', () => { lastPageHideAt = Date.now(); }, true);
  addEventListener('beforeunload', () => { lastPageHideAt = Date.now(); }, true);

  // fetch
  const nativeFetch = window.fetch;
  if (nativeFetch) {
    window.fetch = async function(input, init) {
      const started = performance.now();
      const rawUrl = typeof input === 'string' ? input : input?.url;
      const requestedUrl = redactUrl(rawUrl);
      const method = init?.method || input?.method || 'GET';
      const requestId = nextRequestId('f');
      const initiator = shortInitiatorStack();
      const requestBody = bodyFromInit(init?.body, requestedUrl);
      const initiatorHint = initiatorSourceHint(initiator);
      const requestStartedAt = emit({ type: 'network', subtype: 'fetch-request', requestId, method, url: requestedUrl, requestedUrl, headers: headersToObject(init?.headers || input?.headers), body: requestBody, requestFingerprint: fingerprintText(`${method}|${requestedUrl}|${JSON.stringify(requestBody ?? null)}`), initiator: initiatorHint === 'extension' ? initiator : null, initiatorSourceHint: initiatorHint });
      try {
        const response = await nativeFetch.apply(this, arguments);
        const responseReceivedAt = Date.now();
        const meta = {
          type: 'network', subtype: 'fetch-response', requestId, requestStartedAt, method,
          url: redactUrl(response.url || requestedUrl), requestedUrl, finalUrl: redactUrl(response.url || requestedUrl),
          status: response.status, ok: response.ok,
          responseReceivedAt,
          durationMs: Math.round((performance.now() - started) * 10) / 10,
          headers: headersToObject(response.headers),
          contentType: response.headers.get('content-type') || '',
          contentLength: contentLength(response.headers)
        };
        // Same response clone as ordinary diagnostics; no additional read.
        if(historicalResearchEnabled&&response.url)SCIHistoricalModels.attach(meta,undefined);
        meta.resourceTiming = resourceTimingFor(meta.finalUrl, started);
        meta.initiatorSourceHint = initiatorSourceHint(initiator);
        if (keepInitiator(initiator, meta.status, meta.durationMs)) meta.initiator = initiator;
        try {
          const clone = response.clone();
          const ct = meta.contentType;
          if (/json|text|javascript|graphql|xml|html/i.test(ct)) {
            clone.text().then(text => {
              const body=parseBodyText(text,ct,meta.finalUrl,'response',response.url?meta:null);
              emit({...meta,responseChars:text.length,responseFingerprint:fingerprintText(redactString(text)),body});
            }).catch(() => emit(meta));
          } else emit(meta);
        } catch (_) { emit(meta); }
        return response;
      } catch (err) {
        emit({ type: 'network', subtype: 'fetch-error', requestId, requestStartedAt, terminalObservedAt: Date.now(), method, url: requestedUrl, requestedUrl, error: String(err), errorName: err?.name || null, likelyAbort: err?.name === 'AbortError' || (lastPageHideAt && Date.now() - lastPageHideAt < 2500), initiator, initiatorSourceHint: initiatorSourceHint(initiator), durationMs: Math.round(performance.now() - started) });
        throw err;
      }
    };
  }

  // XMLHttpRequest
  const XHR = window.XMLHttpRequest;
  if (XHR) {
    const nativeOpen = XHR.prototype.open;
    const nativeSend = XHR.prototype.send;
    const nativeSetHeader = XHR.prototype.setRequestHeader;

    XHR.prototype.open = function(method, url) {
      this.__sci = { method, rawUrl: String(url), requestedUrl: redactUrl(url), url: redactUrl(url), headers: {}, started: 0, startedAt: 0, requestId: nextRequestId('x'), aborted: false, initiator: shortInitiatorStack() };
      return nativeOpen.apply(this, arguments);
    };
    XHR.prototype.setRequestHeader = function(k, v) {
      if (this.__sci) this.__sci.headers[k] = isSecretKey(k) ? '[REDACTED]' : redactString(String(v));
      return nativeSetHeader.apply(this, arguments);
    };
    XHR.prototype.send = function(body) {
      const meta = this.__sci || { method: 'GET', url: '', requestId: nextRequestId('x') };
      meta.started = performance.now();
      meta.startedAt = meta.started;
      this.addEventListener('abort', () => { meta.aborted = true; }, { once: true });
      const requestBody = bodyFromInit(body, meta.requestedUrl);
      const xhrInitiatorHint = initiatorSourceHint(meta.initiator);
      const requestStartedAt = emit({ type: 'network', subtype: 'xhr-request', requestId: meta.requestId, method: meta.method, url: meta.url, requestedUrl: meta.requestedUrl || meta.url, headers: meta.headers, body: requestBody, requestFingerprint: fingerprintText(`${meta.method}|${meta.requestedUrl || meta.url}|${JSON.stringify(requestBody ?? null)}`), initiator: xhrInitiatorHint === 'extension' ? meta.initiator : null, initiatorSourceHint: xhrInitiatorHint });
      this.addEventListener('loadend', () => {
        let responseBody = null;
        let responseChars = null;
        let responseFingerprint = null;
        let ct = '';
        let responseHeaders = {};
        const historyMeta={type:'network',subtype:'xhr-response',method:meta.method,status:this.status,requestedUrl:meta.requestedUrl,finalUrl:redactUrl(this.responseURL||'')};
        if(historicalResearchEnabled&&this.responseURL)SCIHistoricalModels.attach(historyMeta,undefined);
        try {
          const rawHeaders = this.getAllResponseHeaders() || '';
          rawHeaders.trim().split(/[\r\n]+/).forEach(line => {
            const i = line.indexOf(':');
            if (i <= 0) return;
            const k = line.slice(0, i).trim().toLowerCase();
            const v = line.slice(i + 1).trim();
            responseHeaders[k] = isSecretKey(k) ? '[REDACTED]' : redactString(v);
          });
          ct = responseHeaders['content-type'] || '';
          if (!this.responseType || this.responseType === 'text') {
            const text = this.responseText || '';
            responseChars = text.length;
            responseFingerprint = fingerprintText(redactString(text));
            responseBody = parseBodyText(text, ct, this.responseURL || meta.requestedUrl, 'response',this.responseURL?historyMeta:null);
          } else if (this.responseType === 'json') {
            if(historicalResearchEnabled&&this.responseURL)SCIHistoricalModels.attach(historyMeta,this.response);
            responseBody = compactSearchEnvelope(this.response, this.responseURL || meta.requestedUrl, 'response') || this.response;
            responseFingerprint = fingerprintText(sanitize(this.response));
          }
          else responseBody = `[${this.responseType || 'unknown'} response]`;
        } catch (_) {}
        const finalUrl = redactUrl(this.responseURL || meta.url || meta.requestedUrl || '');
        const responseReceivedAt = Date.now();
        const durationMs = Math.round((performance.now() - meta.started) * 10) / 10;
        const zeroHint = this.status === 0 ? statusZeroHint(meta) : null;
        emit({
          type: 'network', subtype: 'xhr-response', requestId: meta.requestId, requestStartedAt, method: meta.method,
          url: finalUrl, requestedUrl: meta.requestedUrl || meta.url, finalUrl,
          endpointCorrected: !!finalUrl && !!meta.requestedUrl && finalUrl !== meta.requestedUrl,
          status: this.status, durationMs, responseReceivedAt,
          statusZeroHint: zeroHint, aborted: !!meta.aborted,
          contentType: ct, contentLength: contentLength(responseHeaders), responseChars, responseFingerprint,
          resourceTiming: resourceTimingFor(finalUrl, meta.startedAt),
          initiator: keepInitiator(meta.initiator, this.status, durationMs) ? meta.initiator : null,
          initiatorSourceHint: initiatorSourceHint(meta.initiator),
          headers: responseHeaders, body: responseBody, historicalModelEvidence:historyMeta.historicalModelEvidence
        });
      }, { once: true });
      return nativeSend.apply(this, arguments);
    };
  }

  // WebSocket
  const NativeWS = window.WebSocket;
  if (NativeWS) {
    function WrappedWebSocket(url, protocols) {
      const ws = protocols === undefined ? new NativeWS(url) : new NativeWS(url, protocols);
      const wsUrl = redactUrl(url);
      emit({ type: 'websocket', subtype: 'open-attempt', url: wsUrl });
      ws.addEventListener('open', () => emit({ type: 'websocket', subtype: 'open', url: wsUrl }));
      ws.addEventListener('close', e => emit({ type: 'websocket', subtype: 'close', url: wsUrl, code: e.code, reason: redactString(e.reason || '') }));
      ws.addEventListener('error', () => emit({ type: 'websocket', subtype: 'error', url: wsUrl }));
      ws.addEventListener('message', e => emit({ type: 'websocket', subtype: 'message-in', url: wsUrl, data: typeof e.data === 'string' ? parseBodyText(e.data) : `[${e.data?.constructor?.name || 'binary'}]` }));
      const nativeSend = ws.send;
      ws.send = function(data) {
        emit({ type: 'websocket', subtype: 'message-out', url: wsUrl, data: typeof data === 'string' ? parseBodyText(data) : `[${data?.constructor?.name || 'binary'}]` });
        return nativeSend.apply(this, arguments);
      };
      return ws;
    }
    WrappedWebSocket.prototype = NativeWS.prototype;
    Object.setPrototypeOf(WrappedWebSocket, NativeWS);
    for (const k of ['CONNECTING','OPEN','CLOSING','CLOSED']) WrappedWebSocket[k] = NativeWS[k];
    window.WebSocket = WrappedWebSocket;
  }

  // SPA navigation. Useful when correlating network/state changes with a screen/action.
  const nativePushState = history.pushState;
  const nativeReplaceState = history.replaceState;
  function routeEvent(kind, from) { emit({ type: 'lifecycle', subtype: 'route-change', kind, from, to: location.href }); }
  history.pushState = function() { const from = location.href; const r = nativePushState.apply(this, arguments); routeEvent('pushState', from); return r; };
  history.replaceState = function() { const from = location.href; const r = nativeReplaceState.apply(this, arguments); routeEvent('replaceState', from); return r; };
  addEventListener('popstate', () => routeEvent('popstate', null));
  addEventListener('hashchange', e => emit({ type: 'lifecycle', subtype: 'route-change', kind: 'hashchange', from: e.oldURL, to: e.newURL }));

  // localStorage/sessionStorage change interception. High-frequency writes are coalesced
  // so long captures preserve write counts without logging every keystroke-sized draft update.
  function flushStorageBurst(id) {
    const b = storageBursts.get(id);
    if (!b) return;
    clearTimeout(b.timer);
    storageBursts.delete(id);
    if (b.suppressed <= 0) return;
    const windowMs = Math.max(0, b.lastTs - b.firstTs);
    emit({
      type: 'storage', subtype: `${b.label}-write-burst`, storage: b.label, key: b.key,
      writes: b.suppressed, suppressedWrites: b.suppressed, totalWritesIncludingInitial: b.suppressed + 1, windowMs,
      avgIntervalMs: b.suppressed ? Math.round((windowMs / b.suppressed) * 10) / 10 : null,
      lastValueLength: b.lastValueLength,
      privacyNote: isChatDraftKey(b.key) ? 'draft-value-omitted' : null
    });
  }

  function recordStorageSet(label, key, value) {
    if (label === 'localStorage' && isChatDraftKey(key)) {
      noteLocalDraftActivity(key, 'write', value);
      return;
    }
    const id = `${label}::${key}`;
    const now = Date.now();
    const existing = storageBursts.get(id);
    if (existing && now - existing.lastTs <= 350) {
      existing.suppressed += 1;
      existing.lastTs = now;
      existing.lastValueLength = String(value ?? '').length;
      clearTimeout(existing.timer);
      existing.timer = setTimeout(() => flushStorageBurst(id), 900);
      return;
    }
    if (existing) flushStorageBurst(id);
    const omitDraftValue = isChatDraftKey(key);
    emit({
      type: 'storage', subtype: `${label}-set`, key,
      value: isSecretKey(key) ? '[REDACTED]' : (omitDraftValue ? '[DRAFT_VALUE_OMITTED]' : redactString(String(value).slice(0, MAX_BODY))),
      valueLength: String(value ?? '').length
    });
    storageBursts.set(id, { label, key, firstTs: now, lastTs: now, suppressed: 0, lastValueLength: String(value ?? '').length, timer: setTimeout(() => flushStorageBurst(id), 900) });
  }

  function patchStoragePrototype() {
    let proto;
    try { proto = Object.getPrototypeOf(localStorage); } catch (_) { return; }
    if (!proto || proto.__sciPatched) return;
    const set = proto.setItem;
    const remove = proto.removeItem;
    const clear = proto.clear;
    const labelFor = obj => { try { if (obj === sessionStorage) return 'sessionStorage'; } catch (_) {} return 'localStorage'; };
    proto.setItem = function(k, v) {
      const label = labelFor(this);
      recordStorageSet(label, String(k), v);
      return set.apply(this, arguments);
    };
    proto.removeItem = function(k) {
      const label = labelFor(this);
      flushStorageBurst(`${label}::${k}`);
      const result = remove.apply(this, arguments);
      if (label === 'sessionStorage' && isChatDraftKey(k)) noteDraftRemoval(k);
      else if (label === 'localStorage' && isChatDraftKey(k)) noteLocalDraftActivity(k, 'remove');
      else emit({ type: 'storage', subtype: `${label}-remove`, key: k });
      return result;
    };
    proto.clear = function() {
      const label = labelFor(this);
      for (const id of [...storageBursts.keys()]) if (id.startsWith(`${label}::`)) flushStorageBurst(id);
      if (label === 'sessionStorage') flushDraftRemovals('storage-cleared');
      if (label === 'localStorage') flushLocalDraftActivity('storage-cleared');
      emit({ type: 'storage', subtype: `${label}-clear` });
      return clear.apply(this, arguments);
    };
    try { Object.defineProperty(proto, '__sciPatched', { value: true }); } catch (_) {}
  }
  patchStoragePrototype();
  addEventListener('pagehide', () => {
    flushDraftRemovals('pagehide');
    flushLocalDraftActivity('pagehide');
  }, true);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      flushDraftRemovals('hidden');
      flushLocalDraftActivity('hidden');
    }
  }, true);

  function snapshotStorage(storage) {
    const out = {};
    try {
      for (let i = 0; i < storage.length; i++) {
        const k = storage.key(i);
        if (!k) continue;
        const v = storage.getItem(k);
        out[k] = isSecretKey(k) ? '[REDACTED]' : parseBodyText(v || '');
      }
    } catch (err) { out.__error__ = String(err); }
    return out;
  }

  function snapshotInterestingGlobals() {
    const hits = {};
    let names = [];
    try { names = Object.getOwnPropertyNames(window); } catch (_) {}
    for (const name of names) {
      if (!INTEREST_RE.test(name) || isSecretKey(name)) continue;
      try {
        const v = window[name];
        if (['string','number','boolean'].includes(typeof v) || (v && typeof v === 'object')) hits[name] = sanitize(v, 0, new WeakSet());
      } catch (_) {}
      if (Object.keys(hits).length >= 120) break;
    }
    return hits;
  }

  async function snapshotState(options = {}) {
    const payload = {
      type: 'state', subtype: 'snapshot',
      pinned: !!options.pinned, reason: options.reason || null, markerSubtype: options.markerSubtype || null,
      location: { href: redactUrl(location.href), pathname: location.pathname, search: redactString(location.search) },
      localStorage: snapshotStorage(localStorage),
      sessionStorage: snapshotStorage(sessionStorage),
      globals: snapshotInterestingGlobals(),
      indexedDbDatabases: []
    };
    try { if (indexedDB.databases) payload.indexedDbDatabases = await indexedDB.databases(); } catch (_) {}
    emit(payload);
  }

  window.addEventListener('message', e => {
    const d = e.data;
    if (e.source !== window || !d || d.source !== 'SPICYCHAT_INSPECTOR_CONTENT' || d.pageId !== PAGE_ID) return;
    if (d.command === 'ping') {
      emit({ type: 'lifecycle', subtype: 'bridge-pong' });
      return;
    }
    if(d.command==='historical-model-research'&&typeof d.payload?.enabled==='boolean'){historicalResearchEnabled=d.payload.enabled;return;}
    if (d.command === 'snapshot-state') snapshotState(d.payload || {});
  });

  emit({ type: 'lifecycle', subtype: 'bridge-installed', href: redactUrl(location.href) });
})();
