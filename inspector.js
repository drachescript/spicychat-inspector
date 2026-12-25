const $ = s => document.querySelector(s);
let allEvents = [], filtered = [], selectedId = null, storedTotal = 0, viewerRetentionAccounting=null;
const INTEREST_RE = /(sfw|nsfw|safe|safety|moder|filter|restrict|flag|feature|experiment|model|engine|provider|token|context|prompt|memory|lore|generation|temperature|preset|queue|rate|limit|image|warning|blocked|error|slow|performance)/i;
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
const SECRET_KEY_RE = /(authorization|cookie|set-cookie|password|passwd|secret|auth[_-]?token|access[_-]?token|refresh[_-]?token|id[_-]?token|session|jwt|csrf|xsrf|api[_-]?key|client[_-]?secret|p?_?psid|credential)/i;
function isSecretKey(k) {
  // These exact, Inspector-generated report fields contain only bounded counts,
  // timestamps and route categories — not session IDs, credentials or cookies.
  if (k === 'pageStartupSessions' || k === 'pageSessionComparison') return false;
  if (/^(?:typesenseSearchKey|x-typesense-api-key|authInvalidToken)$/i.test(String(k || ''))) return true;
  if (/^(?:token|authtoken|bearertoken|auth|bearer|frontendsign|signature|signingkey|privatekey|otp|verificationcode|accountid|accountuuid|email|emailaddress|phonenumber|passwordconfirmation)$/i.test(String(k||'').replace(/[-_]/g,''))) return true;
  return SECRET_KEY_RE.test(k) || isPrivateIdentifierKey(k);
}
function isSearchCredentialKey(k){return /^(?:typesenseSearchKey|x-typesense-api-key)$/i.test(String(k||''));}
function safeDiagnosticSignals(signals){return Array.isArray(signals)?signals.filter(x=>!/(?:^|[.\[]) *(?:typesenseSearchKey|x-typesense-api-key)(?:$|[.\]])/i.test(String(x?.path||''))):[];}
const PSID_VALUE_RE = /\b(psid)([:=])([A-Za-z0-9_-]{8,})/gi;
const SECRET_VALUE_RE = /(Bearer\s+[A-Za-z0-9._~+/=-]{10,}|\beyJ[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}\b|(^|[?&])(refresh_token|access_token|id_token|token|password|client_secret|session|jwt|api_key|apikey|frontend_sign|p?_?psid)=([^&#]*))/gi;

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

function redactExportString(value) { return inspectorRedactUrlsInText(String(value ?? '').replace(/sct_install_[A-Za-z0-9_-]{43}/g,'[REDACTED_SCT_INSTALLATION]').replace(SECRET_VALUE_RE, '[REDACTED]').replace(PSID_VALUE_RE, (m, key, sep) => `${key}${sep}[REDACTED]`).replace(PRIVATE_IDENTIFIER_VALUE_RE, (m, prefix) => `${prefix}[REDACTED]`)); }

async function msg(data) { const res = await chrome.runtime.sendMessage(data); if (!res?.ok) throw new Error(res?.error || 'Request failed'); return res; }
function esc(v) { return String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
function decodeEscapedText(v) {
  return String(v ?? '').replace(/&(amp|lt|gt|quot|#39);/g, (_, name) => ({ amp:'&', lt:'<', gt:'>', quot:'"', '#39':"'" }[name] || _));
}
function appendSafeInlineMarkup(parent, markup) {
  const tokens = String(markup ?? '').split(/(<\/?(?:strong|em)>)/i);
  const stack = [parent];
  for (const token of tokens) {
    if (!token) continue;
    const lower = token.toLowerCase();
    if (lower === '<strong>' || lower === '<em>') {
      const el = document.createElement(lower === '<strong>' ? 'strong' : 'em');
      stack[stack.length - 1].appendChild(el);
      stack.push(el);
      continue;
    }
    if (lower === '</strong>' || lower === '</em>') {
      if (stack.length > 1) stack.pop();
      continue;
    }
    stack[stack.length - 1].appendChild(document.createTextNode(decodeEscapedText(token)));
  }
}
function appendOverviewExtra(parent, markup) {
  const div = document.createElement('div');
  const m = /^<div>([\s\S]*)<\/div>$/.exec(String(markup ?? ''));
  appendSafeInlineMarkup(div, m ? m[1] : markup);
  parent.appendChild(div);
}
function appendHighlightedJson(parent, json) {
  let raw = '';
  try { raw = JSON.stringify(json, null, 2); } catch (_) { raw = String(json ?? ''); }
  const re = /(sfw|nsfw|safe|safety|moder\w*|filter\w*|restrict\w*|flag\w*|model\w*|engine\w*|token\w*|context\w*|memory\w*|lore\w*|generation\w*|durationMs|transferSize|error)/gi;
  let last = 0;
  for (const match of raw.matchAll(re)) {
    const idx = match.index ?? 0;
    if (idx > last) parent.appendChild(document.createTextNode(raw.slice(last, idx)));
    const mark = document.createElement('mark');
    mark.textContent = match[0];
    parent.appendChild(mark);
    last = idx + match[0].length;
  }
  if (last < raw.length) parent.appendChild(document.createTextNode(raw.slice(last)));
}
function fmtTime(ts) { return new Date(ts).toLocaleTimeString([], { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit', fractionalSecondDigits: 3 }); }
function endpointUrl(e) { return e.finalUrl || e.responseUrl || e.requestedUrl || e.url || ''; }
function endpointLabel(e) { try { const u = new URL(endpointUrl(e)); return `${u.host}${u.pathname}`; } catch (_) { return e.networkMeta?.pathname || endpointUrl(e); } }
function isNetworkRequestEvent(e) { return !!(e?.type === 'network' && (/request$/.test(e.subtype || '') || e.requestCombined === true)); }
function requestBodyOf(e) {
  if (!e || e.type !== 'network') return null;
  if (e.requestCombined === true && e.requestBody != null) return e.requestBody;
  return /request$/.test(e.subtype || '') ? (e.body ?? null) : null;
}
function requestHeadersOf(e) {
  if (!e || e.type !== 'network') return null;
  if (e.requestCombined === true && e.requestHeaders != null) return e.requestHeaders;
  return /request$/.test(e.subtype || '') ? (e.headers ?? null) : null;
}
function requestStartTs(e) { return Number.isFinite(Number(e?.requestStartedAt)) ? Number(e.requestStartedAt) : eventTs(e); }
function inspectorWorkerRoleFromUrl(raw) {
  if (!raw) return null;
  try {
    const u = new URL(String(raw), 'https://spicychat.ai');
    if (!/(?:^|\.)spicychat\.ai$/i.test(u.hostname)) return null;
    // Preserve role identity even in older exports with [REDACTED] query values.
    // Presence is only accepted for known helper markers on SpicyChat pages.
    const flags = [
      ['dsQolBotStatusWorker', 'qol-bot-status-worker'],
      ['dsQolRecommendationWorker', 'qol-recommendation-worker'],
      ['dsQuickDislike', 'qol-recommendation-worker'],
      ['dsQuickLessLike', 'qol-recommendation-worker'],
      ['dsQolQuickDislikeWorker', 'qol-recommendation-worker'],
      ['dsQolQuickLessLikeWorker', 'qol-recommendation-worker'],
      ['dsQolBotBackupWorker', 'qol-bot-backup-worker'],
      ['dsQolLorebookBackupWorker', 'qol-lorebook-backup-worker'],
      ['dsQolLorebookExport', 'qol-lorebook-backup-worker'],
      ['dsQolListingRefillWorker', 'qol-listing-refill-worker'],
      ['dsListingRefill', 'qol-listing-refill-worker'],
      ['dsListFill', 'qol-listing-refill-worker'],
      ['dsQolPersonaRefresh', 'qol-persona-refresh-worker'],
    ];
    for (const [param, role] of flags) {
      const value = u.searchParams.get(param);
      if (value === '1' || value === '[REDACTED]') return role;
    }
  } catch (_) {}
  return null;
}

function recommendationWorkerKindFromUrl(url) {
  if (!url) return null;
  try {
    const u = new URL(String(url));
    if (u.searchParams.get('dsQolBotStatusWorker') === '1') return 'bot-status-worker';
    if (u.searchParams.get('dsQolRecommendationWorker') === '1') return 'recommendation-worker';
    if (u.searchParams.get('dsQuickDislike') === '1') return 'legacy-quick-dislike';
  } catch (_) {
    const raw = String(url);
    if (/(?:[?&])dsQolBotStatusWorker=1(?:&|$)/.test(raw)) return 'bot-status-worker';
    if (/(?:[?&])dsQolRecommendationWorker=1(?:&|$)/.test(raw)) return 'recommendation-worker';
    if (/(?:[?&])dsQuickDislike=1(?:&|$)/.test(raw)) return 'legacy-quick-dislike';
  }
  return null;
}
function isQuickDislikePageUrl(url) { return recommendationWorkerKindFromUrl(url) === 'legacy-quick-dislike'; }
function isRecommendationWorkerPageUrl(url) { const kind=recommendationWorkerKindFromUrl(url); return kind === 'recommendation-worker' || kind === 'legacy-quick-dislike'; }
function buildPageRoleIndex(events) {
  const pageRoles = new Map();
  const startsByTab = new Map();
  for (const e of events) {
    const markerKind = recommendationWorkerKindFromUrl(e.href || e.pageUrl || e.to || e.url);
    const explicitRole = e.pageRole || inspectorWorkerRoleFromUrl(e.href || e.pageUrl || e.to || e.url);
    const canSeedPageRole = (e.type === 'lifecycle' && e.subtype === 'page-start') || !!e.pageRole;
    if (explicitRole && canSeedPageRole && e.pageId && e.pageId !== 'browser-webrequest' && e.browserObserver !== true && !pageRoles.has(e.pageId)) pageRoles.set(e.pageId, { role: explicitRole, kind: markerKind || 'persisted', pageId: e.pageId, tabId: e.tabId ?? null, startTs: eventTs(e) });
    if (e.type === 'lifecycle' && e.subtype === 'page-start' && Number.isInteger(e.tabId)) {
      const arr = startsByTab.get(e.tabId) || [];
      arr.push({ ts:eventTs(e), pageId:e.pageId || null, tabId:e.tabId, role:explicitRole, kind:markerKind || (explicitRole ? 'persisted' : null) });
      startsByTab.set(e.tabId, arr);
    }
  }
  const intervalsByTab = new Map();
  for (const [tabId, starts0] of startsByTab) {
    const starts = starts0.slice().sort((a,b)=>a.ts-b.ts);
    const intervals=[];
    for (let i=0;i<starts.length;i++) {
      const x=starts[i]; if (!x.role) continue;
      intervals.push({ ...x, endTs:i+1<starts.length ? starts[i+1].ts : Infinity });
    }
    if (intervals.length) intervalsByTab.set(tabId, intervals);
  }
  function roleForEvent(e) {
    const direct = e?.pageId ? pageRoles.get(e.pageId) : null;
    if (direct) return direct;
    if (Number.isInteger(e?.tabId)) {
      const ts=eventTs(e), list=intervalsByTab.get(e.tabId) || [];
      for (let i=list.length-1;i>=0;i--) if (ts>=list[i].ts && ts<list[i].endTs) return list[i];
    }
    if (e?.pageRole) return { role:e.pageRole, kind:'persisted', pageId:e.pageId && e.pageId!=='browser-webrequest' ? e.pageId : null, tabId:e.tabId ?? null };
    return null;
  }
  const workerPages=[...pageRoles.values()].filter(x=>/worker$/.test(x.role||''));
  return { pageRoles, intervalsByTab, workerPages, roleForEvent };
}
function isListingRefillPageUrl(url) {
  if (!url) return false;
  try { return new URL(url).searchParams.get('dsListingRefill') === '1'; }
  catch (_) { return /(?:[?&])dsListingRefill=1(?:&|$)/.test(String(url)); }
}
function listingRefillPageNumber(url) {
  try {
    const u = new URL(url || '');
    for (const [k,v] of u.searchParams.entries()) if (/\[page\]$/i.test(k)) { const n = Number(v); return Number.isFinite(n) ? n : null; }
  } catch (_) {}
  return null;
}
function median(values) {
  if (!values.length) return 0;
  const a = values.slice().sort((x,y)=>x-y), m = Math.floor(a.length/2);
  return a.length % 2 ? a[m] : (a[m-1] + a[m]) / 2;
}

function percentile(values, p) {
  if (!values.length) return 0;
  const a = values.slice().sort((x,y)=>x-y);
  const i = Math.min(a.length - 1, Math.max(0, Math.ceil((a.length - 1) * p)));
  return a[i];
}
function eventTs(e) { return Number.isFinite(e?.ts) ? e.ts : 0; }
function routeLabel(url) {
  try {
    const u = new URL(url || '');
    let out = u.pathname || '/';
    if (u.searchParams.get('dsQolBotStatusWorker') === '1') out += '?dsQolBotStatusWorker=1';
    else if (u.searchParams.get('dsQolRecommendationWorker') === '1') out += '?dsQolRecommendationWorker=1';
    else if (u.searchParams.get('dsQuickDislike') === '1') out += '?dsQuickDislike=1';
    else if (u.searchParams.get('dsListingRefill') === '1') out += '?dsListingRefill=1';
    else if (u.searchParams.has('dsQolBotBackupWorker')) out += '?dsQolBotBackupWorker=1';
    else if (u.searchParams.has('dsQolLorebookBackupWorker')) out += '?dsQolLorebookBackupWorker=1';
    return out;
  } catch (_) { return String(url || '(unknown)'); }
}
function linearFit(rows, xKey, yKey) {
  const pts = rows.filter(r => Number.isFinite(r?.[xKey]) && Number.isFinite(r?.[yKey]));
  if (pts.length < 3) return null;
  const xs = pts.map(r=>Number(r[xKey])), ys = pts.map(r=>Number(r[yKey]));
  const mx = xs.reduce((a,b)=>a+b,0)/xs.length, my = ys.reduce((a,b)=>a+b,0)/ys.length;
  let sxx=0,sxy=0,syy=0;
  for(let i=0;i<xs.length;i++){const dx=xs[i]-mx,dy=ys[i]-my;sxx+=dx*dx;sxy+=dx*dy;syy+=dy*dy;}
  if (!sxx || !syy) return null;
  const slope=sxy/sxx, intercept=my-slope*mx;
  let sse=0; for(let i=0;i<xs.length;i++){const d=ys[i]-(intercept+slope*xs[i]);sse+=d*d;}
  return { samples:pts.length, slope:Math.round(slope*10)/10, intercept:Math.round(intercept*10)/10, r2:Math.round((1-sse/syy)*1000)/1000 };
}
function rangeForSorted(items, startTs, endTs) {
  let lo = 0, hi = items.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (eventTs(items[m]) < startTs) lo = m + 1; else hi = m; }
  const out = [];
  for (let i = lo; i < items.length; i++) { const ts = eventTs(items[i]); if (ts > endTs) break; out.push(items[i]); }
  return out;
}
function isChatSuccessResponse(e) {
  return e?.type === 'network' && /response$/.test(e.subtype || '') && String(e.method || '').toUpperCase() === 'POST' && e.status >= 200 && e.status < 300 && /(^|\/)chat$/.test(endpointLabel(e));
}

function buildNativeCharacterRatingDiagnostics(events) {
  const rows = events.filter(e => e.type === 'network' && e.subtype === 'browser-character-rating-response' && e.browserObserver === true);
  const unique = new Set(rows.map(x=>x.botId).filter(Boolean));
  const statusCodes = {};
  for (const e of rows) { const code=String(e.status ?? 'unknown'); statusCodes[code]=(statusCodes[code]||0)+1; }
  const timing = rows.map(e=>Number(e.durationMs)).filter(Number.isFinite);
  const resourceOnly = events.filter(e => e.type==='performance' && e.subtype==='resource' && /prod\.nd-api\.com\/event(?:$|\?)/i.test(String(e.name || ''))).length;
  return {
    confirmedByBrowserObserver:rows.length, successes:rows.filter(e=>e.status>=200&&e.status<300).length,
    failures:rows.filter(e=>e.status===0||e.status>=400).length,
    uniqueBotIds:unique.size, statusCodes, resourceTimingObservations:resourceOnly,
    // A Resource Timing entry alone is NOT proof of HTTP 200.
    unverifiedResourceOnly:rows.length===0 ? resourceOnly : 0,
    averageMs:timing.length ? Math.round(timing.reduce((a,b)=>a+b,0)/timing.length*10)/10 : null
  };
}
// Correlate existing browser-observed negative ratings and native event responses.
// This is a *timeline of observed HTTP activity*, not evidence of native UI
// persistence, QoL completion history, or a guaranteed Dislike action.
function buildFeedbackTransactionTimeline(events) {
  const ratings = [], nativeEvents = [], preflights = [], seenRequests = new Set();
  let duplicateResponseObservations=0;
  for (const e of events) {
    if (e.type !== 'network' || e.browserObserver !== true) continue;
    const ts = Number(e.requestStartedAt) || eventTs(e);
    const status = Number(e.status ?? 0);
    const tabId = Number.isInteger(e.tabId) ? e.tabId : null;
    if (['browser-rating-response','browser-character-rating-response'].includes(e.subtype)&&typeof e.requestId==='string'&&e.requestId){const key=JSON.stringify([e.subtype,e.requestId,tabId,e.requestStartedAt??ts,status]);if(seenRequests.has(key)){duplicateResponseObservations++;continue;}seenRequests.add(key);}
    if (e.subtype === 'browser-rating-response') {
      if (String(e.method || '').toUpperCase() === 'OPTIONS') {
        preflights.push({ts, status, tabId});
      } else if (String(e.method || '').toUpperCase() === 'POST') {
        const id = String(e.requestBody?.itemId || '').toLowerCase();
        if (/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(id))
          ratings.push({id, ts, status, tabId, value:typeof e.requestBody?.rating==='number'&&Number.isFinite(e.requestBody.rating)?e.requestBody.rating:null});
      }
    } else if (e.subtype === 'browser-character-rating-response' && String(e.eventName || '') === 'characterRating') {
      const id = String(e.botId || '').toLowerCase();
      if (/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(id))
        nativeEvents.push({id, ts, status, tabId});
    }
  }
  ratings.sort((a,b)=>a.ts-b.ts);
  nativeEvents.sort((a,b)=>a.ts-b.ts);
  const preflightByTab = new Map();
  for (const p of preflights) {
    const rows = preflightByTab.get(p.tabId) || [];
    rows.push(p);
    preflightByTab.set(p.tabId, rows);
  }
  for (const rows of preflightByTab.values()) rows.sort((a,b)=>a.ts-b.ts);
  let ratingPostsWithFailedPreflight = 0;
  for (const rating of ratings) {
    const rows = preflightByTab.get(rating.tabId) || [];
    // Only same-tab, near-simultaneous preflights can be associated. A
    // preflight is not itself a per-bot success or failure confirmation.
    let best = null, distance = Infinity;
    let low=0, high=rows.length;
    while(low<high){const mid=(low+high)>>1;if(rows[mid].ts<rating.ts-2500)low=mid+1;else high=mid;}
    for(let i=low;i<rows.length && rows[i].ts<=rating.ts+2500;i++){
      const d=Math.abs(rows[i].ts-rating.ts);
      if(d<distance){distance=d;best=rows[i];}
    }
    rating.preflightStatus=best?.status ?? null;
    if (best && (best.status===0 || best.status>=400)) ratingPostsWithFailedPreflight++;
  }
  const byBot = new Map();
  function add(e,kind){
    const row = byBot.get(e.id) || {ratings:[],native:[],firstTs:e.ts,lastTs:e.ts};
    row[kind].push(e); row.firstTs=Math.min(row.firstTs,e.ts);row.lastTs=Math.max(row.lastTs,e.ts);
    byBot.set(e.id,row);
  }
  for(const r of ratings)add(r,'ratings');
  for(const e of nativeEvents)add(e,'native');
  let pairedNativeEvents=0, unpairedNativeEvents=0, successfulRatingOnlyBots=0;
  let repeatedNativeEventBots=0, ratingFailThenSuccessBots=0, crossWorkerRetryBots=0, repeatedSuccessfulRatingBots=0, crossTabSuccessfulRepeatBots=0;
  const recent = [];
  let sequence = 0, repeatedSameValuePosts=0, crossTabSameValuePosts=0, changedValuePosts=0, unknownValueSuccesses=0, botsWithSameValueRepeats=0;
  const repeatIntervals=[];
  for (const [,group] of byBot) {
    const botLabel = `bot ${++sequence}`; // Ephemeral label; no bot ID in summaries.
    const used = new Set();
    let confirmedPairs=0;
    for (const evt of group.native) {
      let matched=-1;
      for(let i=group.ratings.length-1;i>=0;i--){
        const r=group.ratings[i];
        if (r.ts > evt.ts || evt.ts-r.ts > 120000) continue;
        if (!used.has(i) && r.status>=200 && r.status<300) {matched=i;break;}
      }
      if(matched>=0){used.add(matched);confirmedPairs++;pairedNativeEvents++;}
      else unpairedNativeEvents++;
    }
    const successes=group.ratings.filter(r=>r.status>=200 && r.status<300);
    const failures=group.ratings.filter(r=>r.status===0 || r.status>=400);
    let same=0,changed=0,cross=0,previous=null;
    for(const r of successes){if(r.value===null){unknownValueSuccesses++;previous=null;continue;}if(previous){if(r.value===previous.value){same++;repeatIntervals.push(r.ts-previous.ts);if(r.tabId!==null&&previous.tabId!==null&&r.tabId!==previous.tabId)cross++;}else changed++;}previous=r;}
    if(same)botsWithSameValueRepeats++;repeatedSameValuePosts+=same;crossTabSameValuePosts+=cross;changedValuePosts+=changed;
    if(successes.length>1){repeatedSuccessfulRatingBots++;if(new Set(successes.map(x=>x.tabId).filter(x=>x!==null)).size>1)crossTabSuccessfulRepeatBots++;}
    if(successes.length && !group.native.length) successfulRatingOnlyBots++;
    if(group.native.length>1) repeatedNativeEventBots++;
    if(successes.some(s=>failures.some(f=>f.ts<=s.ts && s.ts-f.ts<=900000))){
      ratingFailThenSuccessBots++;
      if(successes.some(s=>failures.some(f=>f.tabId!==s.tabId && f.ts<=s.ts && s.ts-f.ts<=900000)))crossWorkerRetryBots++;
    }
    recent.push({ts:group.lastTs,botLabel,ratingPosts:group.ratings.length,
      ratingHttp2xx:successes.length,ratingFailures:failures.length,
      nativeEvents:group.native.length,nativeHttp2xx:group.native.filter(e=>e.status>=200 && e.status<300).length,
      matchedNearbyRatingEvents:confirmedPairs,repeatedSameValuePosts:same,crossTabSameValuePosts:cross,changedValuePosts:changed,workerTabs:new Set([...group.ratings,...group.native].map(e=>e.tabId).filter(x=>x!==null)).size});
  }
  repeatIntervals.sort((a,b)=>a-b);const mid=Math.floor(repeatIntervals.length/2),medianRepeatIntervalMs=repeatIntervals.length?(repeatIntervals[mid]+repeatIntervals[Math.floor((repeatIntervals.length-1)/2)])/2:null;
  return {duplicateResponseObservations,repeatedSameValuePosts,crossTabSameValuePosts,changedValuePosts,unknownValueSuccesses,botsWithSameValueRepeats,medianRepeatIntervalMs,ratingPosts:ratings.length,ratingHttp2xx:ratings.filter(r=>r.status>=200&&r.status<300).length,
    ratingFailures:ratings.filter(r=>r.status===0||r.status>=400).length,
    preflights:preflights.length,preflight401:preflights.filter(p=>p.status===401).length,
    ratingPostsWithFailedPreflight,nativeEvents:nativeEvents.length,
    nativeHttp2xx:nativeEvents.filter(e=>e.status>=200&&e.status<300).length,
    uniqueBotCount:byBot.size,pairedNativeEvents,unpairedNativeEvents,
    successfulRatingOnlyBots,repeatedNativeEventBots,ratingFailThenSuccessBots,crossWorkerRetryBots,repeatedSuccessfulRatingBots,crossTabSuccessfulRepeatBots,
    recent:recent.sort((a,b)=>b.ts-a.ts).slice(0,12),
    note:'HTTP 2xx confirms request acceptance, not saved recommendation/UI state. Same-bot native event pairing is temporal and cannot prove a persisted Dislike. OPTIONS has no bot ID and is associated by tab/time only. Same-value repeats compare consecutive successful known ratings for a bot; value changes and unknown values are separate. These are observed requests, not proof of redundancy, account identity or QoL version responsibility.'};
}

function buildApiEndpointInventory(events) {
  const routes = new Map();
  // Only response outcomes; request events would double-count transactions.
  for (const e of events) {
    if (e.type !== 'network' || !(/response$/.test(e.subtype||'') || e.requestCombined===true)) continue;
    const method=String(e.method || 'GET').toUpperCase();
    if (!/^(GET|POST|PATCH|PUT|DELETE|OPTIONS)$/.test(method)) continue;
    let url; try { url=new URL(endpointUrl(e)); } catch (_) { continue; }
    if (!/\b(spicychat\.ai|nd-api\.com|recombee\.com)$/.test(url.hostname)) continue;
    // Variable path IDs are replaced; query strings/values are never retained.
    const safeSegments = new Set(['api','v1','v2','v3','cms','banners','queue','app','applications','spicychat','event','events','memories','conversations','characters','character','chatbots','chatbot','users','user','my','public','private','search','clone','suggest_tags','lorebooks','rulebooks','attachments','attach','edit','entries','import','export','tags','multi_search','ratings','bookmarks','chat','chats','messages','history','images','upload','create','update','delete','list','profile','creator','creators','favorites','favorite','following','blocked','recommendations','settings','statistics','stats','oauth2','token','sort','suggestions','page']);
    const path='/' + url.pathname.split('/').filter(Boolean).slice(0,10).map(seg=>safeSegments.has(seg.toLowerCase()) ? seg.toLowerCase() : ':value').join('/');
    const label=`${url.hostname}${path}`.slice(0,180);
    const key=`${method} ${label}`;
    const x=routes.get(key)||{method,endpoint:label,count:0,statuses:{},errors:0,timingSamples:0,totalMs:0,maxMs:0,firstTs:eventTs(e),lastTs:eventTs(e)};
    x.count++; const code=String(e.status??'unknown'); x.statuses[code]=(x.statuses[code]||0)+1;
    if(e.status===0||e.status>=400) x.errors++;
    if(Number.isFinite(Number(e.durationMs))){ const ms=Number(e.durationMs);x.timingSamples++;x.totalMs+=ms;x.maxMs=Math.max(x.maxMs,ms); }
    x.lastTs=Math.max(x.lastTs,eventTs(e)); routes.set(key,x);
  }
  const top=[...routes.values()].sort((a,b)=>b.count-a.count).slice(0,40).map(x=>({
    method:x.method,endpoint:x.endpoint,count:x.count,statuses:x.statuses,errors:x.errors,
    avgMs:x.timingSamples?Math.round(x.totalMs/x.timingSamples*10)/10:null,
    maxMs:Math.round(x.maxMs*10)/10,firstTs:x.firstTs,lastTs:x.lastTs
  }));
  const all=[...routes.values()].map(x=>({
    method:x.method,endpoint:x.endpoint,count:x.count,statuses:x.statuses,errors:x.errors,
    avgMs:x.timingSamples?Math.round(x.totalMs/x.timingSamples*10)/10:null,
    maxMs:Math.round(x.maxMs*10)/10,firstTs:x.firstTs,lastTs:x.lastTs
  }));
  const interesting=all.filter(x=>/\/(?:clone|suggest_tags|attach|attachments|memories|import|export|event)(?:\/|$)/i.test(x.endpoint))
    .sort((a,b)=>b.lastTs-a.lastTs).slice(0,15);
  const errorHotspots=all.filter(x=>x.errors>0).sort((a,b)=>b.errors-a.errors).slice(0,10);
  return {uniqueRoutes:routes.size,top,interesting,errorHotspots,privateBodiesStored:false,queryValuesStored:false};
}
function buildMessageRemountPressure(events) {
  let added=0,removed=0,qolRelated=0,qolOwned=0,batches=0;
  const pages=new Map();
  for(const e of events){
    if(e.type!=='dom'||e.subtype!=='mutation-batch') continue;
    const a=Number(e.stats?.messageNodesAdded||0), r=Number(e.stats?.messageNodesRemoved||0);
    if(!a&&!r)continue;
    added+=a;removed+=r;qolRelated+=Number(e.stats?.qolRelated||0);qolOwned+=Number(e.stats?.qolOwned||0);batches++;
    const page=pages.get(e.pageId)||{pageId:e.pageId,pageUrl:e.pageUrl||e.url||null,added:0,removed:0,batches:0};
    page.added+=a;page.removed+=r;page.batches++;pages.set(e.pageId,page);
  }
  return {added,removed,batches,pairedReplacementsUpperBound:Math.min(added,removed),qolRelatedMutations:qolRelated,qolOwnedMutations:qolOwned,
    attribution:'message-node churn; paired counts are an upper bound, not confirmed native or QoL remounts',
    topPages:[...pages.values()].sort((a,b)=>(b.added+b.removed)-(a.added+a.removed)).slice(0,8)};
}

function buildGenerationRenderDiagnostics(events, windowMs = 8000) {
  const byPage = new Map();
  const pageScope=e=>Number.isSafeInteger(e?.tabId)&&e.tabId>=0&&typeof e.pageId==='string'&&e.pageId&&e.pageId!=='unknown'?JSON.stringify([e.tabId,e.pageId]):null;
  const responseAnchor=e=>Number.isFinite(e.responseReceivedAt)?e.responseReceivedAt:eventTs(e);
  const requestKey=(e,id,anchor)=>{const page=pageScope(e);return page&&typeof id==='string'&&id&&Number.isFinite(anchor)&&anchor>0?JSON.stringify([page,id,anchor]):null;};
  for (const e of events) {
    const key=pageScope(e);if(!key)continue;
    const arr = byPage.get(key) || [];
    arr.push(e); byPage.set(key, arr);
  }
  for (const arr of byPage.values()) arr.sort((a,b)=>eventTs(a)-eventTs(b));
  const generations = events.filter(isChatSuccessResponse).slice().sort((a,b)=>eventTs(a)-eventTs(b));
  // Exact tab/document/request/response-anchor correlation. The 8s final check
  // can be late; never force its timestamp into the rendering timing window.
  const responseCounts=new Map(),domMatchByRequest=new Map();let finalMarkerRows=0,unscopedFinalMarkerRows=0,invalidFinalMarkerTimeRows=0;
  for(const g of generations){const k=requestKey(g,g.requestId,responseAnchor(g));if(k)responseCounts.set(k,(responseCounts.get(k)||0)+1);}
  for(const e of events){
    if(e.type!=='performance'||e.subtype!=='generation-dom-match-result')continue;
    finalMarkerRows++;const k=requestKey(e,e.relatedRequestId,e.generationResponseTs);if(!k){unscopedFinalMarkerRows++;continue;}if(!Number.isFinite(e.ts)||e.ts<e.generationResponseTs){invalidFinalMarkerTimeRows++;continue;}
    // Compare only evidence used by the report. Identical repeated rows count
    // once; disagreeing outcomes, coverage or observed times remain ambiguous.
    const signature=JSON.stringify([e.ts,e.status,e.reason,e.hasReplyId===true,e.priorDomMutationCount||0,e.lateCheck??null,e.intendedDelayMs??null,e.actualDelayMs??null,e.latenessMs??null,e.coverageLimited===true,e.exactReplyPresentAtResponse===true,e.postResponseMessageMutationCount||0,e.signalConfidence]);
    let group=domMatchByRequest.get(k);if(!group){group={row:e,signature,count:0,conflict:false};domMatchByRequest.set(k,group);}group.count++;if(group.signature!==signature)group.conflict=true;
  }
  const rows = [];
  for (const g of generations) {
    const responseTs = responseAnchor(g);
    const key=requestKey(g,g.requestId,responseTs),unique=key!==null&&responseCounts.get(key)===1;
    const group=key===null?null:domMatchByRequest.get(key);
    const finalResultStatus=!key?'unscoped-response':!unique?'ambiguous-response':group?.conflict?'conflicting-final-results':group?'matched':'not-retained';
    const matchingSignal=e=>unique&&requestKey(e,e.relatedRequestId,e.generationResponseTs)===key;
    const arr = byPage.get(pageScope(g)) || [];
    const win = rangeForSorted(arr, responseTs, responseTs + windowMs);
    const dom = win.filter(e => e.type === 'dom' && e.subtype === 'mutation-batch');
    const lts = win.filter(e => e.type === 'performance' && e.subtype === 'long-task');
    const loafs = win.filter(e => e.type === 'performance' && e.subtype === 'long-animation-frame');
    const renderSignal = win.find(e => e.type === 'performance' && e.subtype === 'generation-response-dom-signal' && matchingSignal(e));
    const textSignal = win.find(e=>e.type==='performance' && e.subtype==='generation-reply-text-observed' && matchingSignal(e));
    const domMatchResult = finalResultStatus==='matched'?group.row:null;
    const legacyFirstMessage = win.find(e => e.type === 'performance' && e.subtype === 'generation-first-message-dom' && (!g.requestId || e.relatedRequestId === g.requestId));
    const firstDom = dom[0] || null;
    const pressures = win.filter(e => e.type === 'performance' && e.subtype === 'page-pressure' && (!g.requestId || e.relatedRequestId === g.requestId));
    const startPressure = pressures.find(e => e.reason === 'generation-response') || pressures[0] || null;
    const endPressure = [...pressures].reverse().find(e => e.reason === 'generation-followup-8s') || pressures[pressures.length - 1] || null;
    const topScripts = new Map();
    for (const f of loafs) for (const sc of (f.scripts || [])) {
      const key = sc.sourceURL || sc.sourceKind || '(unknown script)';
      const x = topScripts.get(key) || { source:key, sourceKind:sc.sourceKind || 'unknown-mixed', totalMs:0, count:0 };
      x.totalMs += sc.durationMs || 0; x.count++; topScripts.set(key,x);
    }
    const rankedScripts = [...topScripts.values()].sort((a,b)=>b.totalMs-a.totalMs).slice(0,3).map(x=>({...x,totalMs:Math.round(x.totalMs*10)/10}));
    const longTaskMs = lts.reduce((n,e)=>n+(e.durationMs||0),0);
    const loafBlockingMs = loafs.reduce((n,e)=>n+(e.blockingDurationMs||0),0);
    const domMutations = dom.reduce((n,e)=>n+(e.stats?.totalMutations||0),0);
    const qolRelated = dom.reduce((n,e)=>n+(e.stats?.qolRelated||0),0);
    const noOp = dom.reduce((n,e)=>n+(e.stats?.noOp||0),0);
    rows.push({
      requestId:g.requestId || null, pageId:g.pageId || null, pageUrl:g.pageUrl || g.url || null,
      routeKind:/\/story\//.test(String(g.pageUrl || g.url || '')) ? 'story' : 'chat', responseTs,
      backendMs:g.durationMs || null, windowMs,
      responseDomSignalMs:renderSignal ? (renderSignal.latencyMs ?? Math.max(0,eventTs(renderSignal)-responseTs)) : null,
      responseDomSignalKind:renderSignal?.signalKind || null,
      exactReplyTextObserved:!!textSignal,
      exactReplyTextAtResponse:textSignal?.phase==='already-present-at-response',
      replyTextObservationPhase:textSignal?.phase||null,
      replyTextObservedMs:textSignal && textSignal.phase!=='already-present-at-response' ? (Number(textSignal.latencyMs)||0) : null,
      replyTextChars:textSignal?.textChars??null,
      paintConfirmed:false,
      finalResultStatus, finalResultOutsideWindow:!!domMatchResult&&eventTs(domMatchResult)>responseTs+windowMs,
      finalResultDelayMs:domMatchResult?eventTs(domMatchResult)-responseTs:null,
      finalResultSchedule:domMatchResult?domMatchResult.lateCheck===true?'producer-late':domMatchResult.reason==='hidden-tab-followup-coalesced'?'coalesced':domMatchResult.lateCheck===false?'scheduled-not-flagged-late':'schedule-unavailable':'not-matched',
      finalResultLatenessMs:typeof domMatchResult?.latenessMs==='number'&&Number.isFinite(domMatchResult.latenessMs)&&domMatchResult.latenessMs>=0?domMatchResult.latenessMs:null,
      domMatchStatus:domMatchResult?.status || 'not-recorded',
      domMatchReason:domMatchResult?.reason || (renderSignal?'signal-without-final-check':'not-recorded'),
      domMatchHasReplyId:domMatchResult?.hasReplyId === true,
      domMatchPriorMutations:domMatchResult?.priorDomMutationCount || 0,
      domMatchLateCheck:domMatchResult?.lateCheck === true, domMatchCoverageLimited:domMatchResult?.coverageLimited === true,
      responseDomSignalConfidence:renderSignal?.signalConfidence || null,
      // Confirmed reply timing requires an exact generated reply ID node.
      // A growing/reconstructed message list is not proof of reply rendering.
      firstMessageDomMs:renderSignal?.signalConfidence === 'high' && renderSignal?.matchedReplyId === true && renderSignal?.signalKind === 'reply-id-node-added'
        ? (renderSignal.latencyMs ?? Math.max(0,eventTs(renderSignal)-responseTs)) : null,
      legacyFirstMessageDomMs:legacyFirstMessage ? (legacyFirstMessage.latencyMs ?? Math.max(0,eventTs(legacyFirstMessage)-responseTs)) : null,
      firstDomBatchMs:firstDom ? Math.max(0,eventTs(firstDom)-responseTs) : null,
      longTasks:lts.length, longTaskMs:Math.round(longTaskMs*10)/10, maxLongTaskMs:Math.round(lts.reduce((m,e)=>Math.max(m,e.durationMs||0),0)*10)/10,
      longAnimationFrames:loafs.length, loafBlockingMs:Math.round(loafBlockingMs*10)/10, maxLoafBlockingMs:Math.round(loafs.reduce((m,e)=>Math.max(m,e.blockingDurationMs||0),0)*10)/10,
      domBatches:dom.length, domMutations, qolRelated, noOp, domRecordsSkipped:dom.reduce((n,e)=>n+(e.stats?.budgetSkippedMutationRecords||0),0), messageNodesAdded:dom.reduce((n,e)=>n+(e.stats?.messageNodesAdded||0),0),
      mountedMessagesStart:Number.isFinite(startPressure?.mountedMessages)?startPressure.mountedMessages:null,
      mountedMessagesEnd:Number.isFinite(endPressure?.mountedMessages)?endPressure.mountedMessages:null,
      domElementsStart:Number.isFinite(startPressure?.domElements)?startPressure.domElements:null,
      domElementsEnd:Number.isFinite(endPressure?.domElements)?endPressure.domElements:null,
      heapStartBytes:Number.isFinite(startPressure?.jsHeapUsedBytes)?startPressure.jsHeapUsedBytes:null,
      heapEndBytes:Number.isFinite(endPressure?.jsHeapUsedBytes)?endPressure.jsHeapUsedBytes:null,
      topScripts:rankedScripts,
      autoLagSpikes:win.filter(e=>e.type==='performance'&&e.subtype==='auto-lag-spike').length
    });
  }
  const lt = rows.map(x=>x.longTaskMs), loaf = rows.map(x=>x.loafBlockingMs);
  const first = rows.map(x=>x.responseDomSignalMs).filter(Number.isFinite);
  const confirmedFirst = rows.map(x=>x.firstMessageDomMs).filter(Number.isFinite);
  const legacyFirst = rows.map(x=>x.legacyFirstMessageDomMs).filter(Number.isFinite);
  const textObserved = rows.map(x=>x.replyTextObservedMs).filter(Number.isFinite);
  const worst = rows.slice().sort((a,b)=>b.longTaskMs-a.longTaskMs)[0] || null;
  const messageRanges = [[0,9,'0-9'],[10,19,'10-19'],[20,29,'20-29'],[30,39,'30-39'],[40,49,'40-49'],[50,Infinity,'50+']];
  const mountedMessageBuckets = [];
  for (const [min,max,label] of messageRanges) {
    const list = rows.filter(x=>Number.isFinite(x.mountedMessagesStart) && x.mountedMessagesStart>=min && x.mountedMessagesStart<=max);
    if (!list.length) continue;
    const l=list.map(x=>x.longTaskMs), b=list.map(x=>x.loafBlockingMs);
    mountedMessageBuckets.push({ label, min, max:Number.isFinite(max)?max:null, count:list.length, avgLongTaskMs:Math.round(l.reduce((a,v)=>a+v,0)/l.length*10)/10, medianLongTaskMs:Math.round(median(l)*10)/10, p95LongTaskMs:Math.round(percentile(l,0.95)*10)/10, avgLoafBlockingMs:Math.round(b.reduce((a,v)=>a+v,0)/b.length*10)/10, avgDomMutations:Math.round(list.reduce((a,x)=>a+x.domMutations,0)/list.length*10)/10, avgQolRelated:Math.round(list.reduce((a,x)=>a+x.qolRelated,0)/list.length*10)/10, avgNoOp:Math.round(list.reduce((a,x)=>a+x.noOp,0)/list.length*10)/10 });
  }
  const mountedMessageScaling = linearFit(rows.filter(x=>Number.isFinite(x.mountedMessagesStart)), 'mountedMessagesStart', 'longTaskMs');
  const pageScaling = [];
  const byGenPage = new Map();
  for (const row of rows) { const a=byGenPage.get(row.pageId)||[]; a.push(row); byGenPage.set(row.pageId,a); }
  for (const [pageId,list] of byGenPage) {
    if (list.length < 5) continue;
    const fit = linearFit(list.filter(x=>Number.isFinite(x.mountedMessagesStart)), 'mountedMessagesStart', 'longTaskMs');
    if (!fit) continue;
    pageScaling.push({ pageId, route:routeLabel(list[0]?.pageUrl), generations:list.length, minMounted:Math.min(...list.map(x=>x.mountedMessagesStart).filter(Number.isFinite)), maxMounted:Math.max(...list.map(x=>x.mountedMessagesStart).filter(Number.isFinite)), ...fit });
  }
  pageScaling.sort((a,b)=>b.r2-a.r2 || b.samples-a.samples);
  const routeSummaries = ['chat','story'].map(routeKind => {
    const list = rows.filter(x => x.routeKind === routeKind);
    if (!list.length) return null;
    const l = list.map(x=>x.longTaskMs), b = list.map(x=>x.loafBlockingMs), fm = list.map(x=>x.responseDomSignalMs).filter(Number.isFinite), confirmedFm = list.map(x=>x.firstMessageDomMs).filter(Number.isFinite), legacyFm = list.map(x=>x.legacyFirstMessageDomMs).filter(Number.isFinite);
    const fit = linearFit(list.filter(x=>Number.isFinite(x.mountedMessagesStart)), 'mountedMessagesStart', 'longTaskMs');
    return {
      routeKind, count:list.length,
      avgLongTaskMs:Math.round(l.reduce((a,v)=>a+v,0)/list.length*10)/10,
      medianLongTaskMs:Math.round(median(l)*10)/10,
      p95LongTaskMs:Math.round(percentile(l,0.95)*10)/10,
      avgLoafBlockingMs:Math.round(b.reduce((a,v)=>a+v,0)/list.length*10)/10,
      responseDomSignalSamples:fm.length,
      medianResponseDomSignalMs:fm.length?Math.round(median(fm)*10)/10:null,
      firstMessageDomSamples:confirmedFm.length,
      medianFirstMessageDomMs:confirmedFm.length?Math.round(median(confirmedFm)*10)/10:null,
      legacyFirstMessageDomSamples:legacyFm.length,
      generationsOver1sPostBlock:list.filter(x=>x.longTaskMs>=1000).length,
      minMounted:list.some(x=>Number.isFinite(x.mountedMessagesStart))?Math.min(...list.map(x=>x.mountedMessagesStart).filter(Number.isFinite)):null,
      maxMounted:list.some(x=>Number.isFinite(x.mountedMessagesStart))?Math.max(...list.map(x=>x.mountedMessagesStart).filter(Number.isFinite)):null,
      mountedMessageScaling:fit
    };
  }).filter(Boolean);
  return {
    windowMs, count:rows.length,
    finalResultCoverage:{responseRows:rows.length,matched:rows.filter(x=>x.finalResultStatus==='matched').length,notRetained:rows.filter(x=>x.finalResultStatus==='not-retained').length,unscopedResponses:rows.filter(x=>x.finalResultStatus==='unscoped-response').length,ambiguousResponses:rows.filter(x=>x.finalResultStatus==='ambiguous-response').length,conflictingFinalResults:rows.filter(x=>x.finalResultStatus==='conflicting-final-results').length,matchedOutsideWindow:rows.filter(x=>x.finalResultOutsideWindow).length,scheduledNotFlaggedLate:rows.filter(x=>x.finalResultSchedule==='scheduled-not-flagged-late').length,producerLate:rows.filter(x=>x.finalResultSchedule==='producer-late').length,coalesced:rows.filter(x=>x.finalResultSchedule==='coalesced').length,scheduleUnavailable:rows.filter(x=>x.finalResultSchedule==='schedule-unavailable').length,medianFinalDelayMs:rows.some(x=>Number.isFinite(x.finalResultDelayMs))?median(rows.map(x=>x.finalResultDelayMs).filter(Number.isFinite)):null,medianMeasuredLatenessMs:rows.some(x=>Number.isFinite(x.finalResultLatenessMs))?median(rows.map(x=>x.finalResultLatenessMs).filter(Number.isFinite)):null,retainedFinalMarkerRows:finalMarkerRows,unscopedFinalMarkerRows,invalidFinalMarkerTimeRows,unmatchedFinalMarkerRows:[...domMatchByRequest].reduce((n,[key,g])=>n+(responseCounts.has(key)?0:g.count),0),note:'Exact tab/document/request/response timestamp join; response rows are not unique-generation counts. A missing final marker is not a failed render; late checks remain separate from the 8-second timing window.'},
    avgLongTaskMs:rows.length?Math.round(lt.reduce((a,b)=>a+b,0)/rows.length*10)/10:0,
    medianLongTaskMs:Math.round(median(lt)*10)/10,
    p95LongTaskMs:Math.round(percentile(lt,0.95)*10)/10,
    avgLoafBlockingMs:rows.length?Math.round(loaf.reduce((a,b)=>a+b,0)/rows.length*10)/10:0,
    medianLoafBlockingMs:Math.round(median(loaf)*10)/10,
    responseDomSignalSamples:first.length,
    medianResponseDomSignalMs:first.length?Math.round(median(first)*10)/10:null,
    firstMessageDomSamples:confirmedFirst.length,
    medianFirstMessageDomMs:confirmedFirst.length?Math.round(median(confirmedFirst)*10)/10:null,
    repliesAlreadyPresentAtResponse:rows.filter(x=>x.domMatchStatus==='reply-already-present').length,
    tentativeDomSignals:rows.filter(x=>Number.isFinite(x.responseDomSignalMs)&&!Number.isFinite(x.firstMessageDomMs)).length,
    verifiedPostResponseReplySamples:confirmedFirst.length,
    replyTextObservations:rows.filter(x=>x.exactReplyTextObserved).length,
    replyTextAfterResponseSamples:textObserved.length,
    medianReplyTextObservedMs:textObserved.length?Math.round(median(textObserved)*10)/10:null,
    replyTextAlreadyPresentAtResponse:rows.filter(x=>x.exactReplyTextAtResponse).length,
    timingConfidence:{
      exactReplyNodeAfterResponse:confirmedFirst.length,
      replyAlreadyPresent:rows.filter(x=>x.domMatchStatus==='reply-already-present').length,
      tentativeDomOnly:rows.filter(x=>Number.isFinite(x.responseDomSignalMs)&&!Number.isFinite(x.firstMessageDomMs)).length,
      noResponseDomSignal:rows.filter(x=>!Number.isFinite(x.responseDomSignalMs)).length,
      delayedOrLimited:rows.filter(x=>x.domMatchLateCheck||x.domMatchCoverageLimited).length,
      confirmedFirstVisibleTextSamples:0,
      replyNodeNonemptyTextWithLayout:rows.filter(x=>x.exactReplyTextObserved).length,
      interpretation:'Exact reply-node insertion and nonempty text in a layout box are not proof of a painted frame. Tentative DOM changes are not response-to-visible-text timing.'
    },
    legacyFirstMessageDomSamples:legacyFirst.length,
    generationsOver1sPostBlock:rows.filter(x=>x.longTaskMs>=1000).length,
    missingResponseDomSignal:rows.filter(x=>!Number.isFinite(x.responseDomSignalMs)).length,
    missingFirstMessageDom:rows.filter(x=>!Number.isFinite(x.firstMessageDomMs)).length,
    domMatchOutcomes:Object.entries(rows.reduce((a,x)=>{const k=x.domMatchStatus+' · '+x.domMatchReason;a[k]=(a[k]||0)+1;return a;},{})).sort((a,b)=>b[1]-a[1]).map(([label,count])=>({label,count})).slice(0,10),
    generationsWithDomSamplingGaps:rows.filter(x=>x.domRecordsSkipped>0).length,
    domMatchNotRecorded:rows.filter(x=>x.domMatchStatus==='not-recorded').length,
    domMatchCoverageLimited:rows.filter(x=>x.domMatchCoverageLimited).length,
    mountedMessageBuckets, mountedMessageScaling, pageScaling:pageScaling.slice(0,8), routeSummaries,
    worst,
    recent:rows.slice(-50)
  };
}
function buildRecentPerformanceComparison(events, windowMs = 20*60*1000) {
  if (!events.length) return { available:false, windowMs };
  const maxTs = events.reduce((m,e)=>Math.max(m,eventTs(e)),0), minTs = events.reduce((m,e)=>Math.min(m,eventTs(e)||Infinity),Infinity);
  const summarize = (start,end) => {
    const list = events.filter(e=>eventTs(e)>=start&&eventTs(e)<=end);
    const long=list.filter(e=>e.type==='performance'&&e.subtype==='long-task');
    const loaf=list.filter(e=>e.type==='performance'&&e.subtype==='long-animation-frame');
    const dom=list.filter(e=>e.type==='dom'&&e.subtype==='mutation-batch');
    const gens=list.filter(isChatSuccessResponse);
    const pageMs=new Map();
    for(const e of long){const k=e.pageId||'(unknown)';const x=pageMs.get(k)||{pageId:k,totalMs:0,count:0,pageUrl:e.pageUrl||e.url||''};x.totalMs+=e.durationMs||0;x.count++;pageMs.set(k,x);}
    const topPage=[...pageMs.values()].sort((a,b)=>b.totalMs-a.totalMs)[0]||null;
    return {startTs:start,endTs:end,coverageMs:Math.max(0,Math.min(end,maxTs)-Math.max(start,minTs)),events:list.length,longTasks:long.length,longTaskMs:Math.round(long.reduce((n,e)=>n+(e.durationMs||0),0)*10)/10,maxLongTaskMs:Math.round(long.reduce((m,e)=>Math.max(m,e.durationMs||0),0)*10)/10,loafBlockingMs:Math.round(loaf.reduce((n,e)=>n+(e.blockingDurationMs||0),0)*10)/10,domMutations:dom.reduce((n,e)=>n+(e.stats?.totalMutations||0),0),noOp:dom.reduce((n,e)=>n+(e.stats?.noOp||0),0),qolRelated:dom.reduce((n,e)=>n+(e.stats?.qolRelated||0),0),generations:gens.length,autoLagSpikes:list.filter(e=>e.type==='performance'&&e.subtype==='auto-lag-spike').length,topPage};
  };
  const recent=summarize(maxTs-windowMs,maxTs), previous=summarize(maxTs-windowMs*2,maxTs-windowMs);
  return {available:previous.coverageMs>=Math.min(windowMs,5*60*1000),windowMs,recent,previous,longTaskRatio:previous.longTaskMs>0?Math.round((recent.longTaskMs/previous.longTaskMs)*100)/100:null,loafRatio:previous.loafBlockingMs>0?Math.round((recent.loafBlockingMs/previous.loafBlockingMs)*100)/100:null};
}
function buildPageInstanceHotspots(events) {
  const pages=new Map(),routeCache=new Map();
  // Route parsing is pure for an unchanged URL. Bound the cache to this report.
  const cachedRoute=u=>{if(routeCache.has(u))return routeCache.get(u);const r=routeLabel(u);if(routeCache.size<4096)routeCache.set(u,r);return r;};
  for(const e of events){
    if(!e.pageId)continue;
    const currentUrl=e.pageUrl||e.url||'';
    const x=pages.get(e.pageId)||{pageId:e.pageId,firstUrl:currentUrl,lastUrl:currentUrl,firstTs:eventTs(e),lastTs:eventTs(e),longTasks:0,longTaskMs:0,maxLongTaskMs:0,domMutations:0,noOp:0,qolRelated:0,generations:0,routeChanges:0,routeWork:new Map()};
    x.firstTs=Math.min(x.firstTs,eventTs(e));x.lastTs=Math.max(x.lastTs,eventTs(e));if(!x.firstUrl)x.firstUrl=currentUrl;if(currentUrl)x.lastUrl=currentUrl;
    if(e.type==='lifecycle'&&e.subtype==='route-change')x.routeChanges++;
    const r=cachedRoute(currentUrl); const rw=x.routeWork.get(r)||{route:r,longTaskMs:0,longTasks:0,domMutations:0};
    if(e.type==='performance'&&e.subtype==='long-task'){x.longTasks++;x.longTaskMs+=e.durationMs||0;x.maxLongTaskMs=Math.max(x.maxLongTaskMs,e.durationMs||0);rw.longTasks++;rw.longTaskMs+=e.durationMs||0;}
    if(e.type==='dom'&&e.subtype==='mutation-batch'){x.domMutations+=e.stats?.totalMutations||0;x.noOp+=e.stats?.noOp||0;x.qolRelated+=e.stats?.qolRelated||0;rw.domMutations+=e.stats?.totalMutations||0;}
    if(isChatSuccessResponse(e))x.generations++;
    x.routeWork.set(r,rw); pages.set(e.pageId,x);
  }
  return [...pages.values()].map(x=>{
    const routes=[...x.routeWork.values()].sort((a,b)=>b.longTaskMs-a.longTaskMs||b.domMutations-a.domMutations);
    return {pageId:x.pageId,pageUrl:x.firstUrl,firstUrl:x.firstUrl,lastUrl:x.lastUrl,dominantRoute:routes[0]?.route||routeLabel(x.lastUrl),routes:routes.slice(0,5).map(r=>({...r,longTaskMs:Math.round(r.longTaskMs*10)/10})),routeChanges:x.routeChanges,firstTs:x.firstTs,lastTs:x.lastTs,longTasks:x.longTasks,longTaskMs:Math.round(x.longTaskMs*10)/10,maxLongTaskMs:Math.round(x.maxLongTaskMs*10)/10,domMutations:x.domMutations,noOp:x.noOp,qolRelated:x.qolRelated,generations:x.generations,durationMs:Math.max(0,x.lastTs-x.firstTs)};
  }).sort((a,b)=>b.longTaskMs-a.longTaskMs).slice(0,8);
}
function buildListingRefillDiagnostics(events) {
  const workers = new Map();
  const maxCaptureTs = events.reduce((m,e)=>Math.max(m,eventTs(e)),0);
  for (const e of events) {
    if (e.type !== 'lifecycle' || e.subtype !== 'page-start' || !isListingRefillPageUrl(e.pageUrl || e.url)) continue;
    const fullUrl = e.pageUrl || e.url || '';
    workers.set(e.pageId, {
      pageId:e.pageId, tabId:e.tabId ?? null, startTs:eventTs(e), endTs:eventTs(e), pageHideTs:null,
      route:routeLabel(fullUrl).replace('?dsListingRefill=1',''), pageNumber:listingRefillPageNumber(fullUrl),
      networkResponses:0, bannerResponses:0, appConfigResponses:0, authResponses:0, userResponses:0,
      personaResponses:0, settingsResponses:0, queueResponses:0,
      searchRequests:0, searchResponses:0, search2xx:0, searchStatusZero:0, searchNon2xx:0,
      searchEvents:[], longTasks:0, longTaskMs:0, statuses:new Set()
    });
  }
  if (!workers.size) return {
    workerPages:0, uniqueTabs:0, reusedTabNavigations:0, networkResponses:0, bannerResponses:0,
    searchRequests:0, searchResponses:0, searchRecoveredFailovers:0, unresolvedSearchFailures:0,
    incompleteAtExport:0, repeatedPageFetches:0, pageBacktracks:0, batches:[]
  };

  for (const e of events) {
    const w=workers.get(e.pageId); if(!w) continue;
    w.endTs=Math.max(w.endTs,eventTs(e));
    if(e.type==='lifecycle'&&e.subtype==='page-hide') {
      w.pageHideTs=eventTs(e);
      w.endTs=Math.max(w.endTs,eventTs(e));
    }
    if(e.type==='performance'&&e.subtype==='long-task'){w.longTasks++;w.longTaskMs+=e.durationMs||0;}

    if(e.type==='network'&&/(?:request|response)$/.test(e.subtype||'')){
      const ep=endpointLabel(e);
      const isResponse=/response$/.test(e.subtype||'');
      const isRequest=isNetworkRequestEvent(e);
      const isSearch=/\/multi_search$/.test(ep);
      if(isResponse){
        w.networkResponses++; if(Number.isFinite(e.status))w.statuses.add(e.status);
        if(/\/cms\/banners$/.test(ep))w.bannerResponses++;
        if(/\/v2\/applications\/spicychat$/.test(ep))w.appConfigResponses++;
        if(/auth\.spicychat\.ai\/oauth2\/token$/.test(ep))w.authResponses++;
        if(/prod\.nd-api\.com\/v2\/users$/.test(ep))w.userResponses++;
        if(/prod\.nd-api\.com\/personas$/.test(ep))w.personaResponses++;
        if(/prod\.nd-api\.com\/users\/settings$/.test(ep))w.settingsResponses++;
        if(/prod\.nd-api\.com\/queue$/.test(ep))w.queueResponses++;
      }
      if(isSearch){
        let host=''; try{host=new URL(endpointUrl(e)).host;}catch(_){}
        w.searchEvents.push({ts:eventTs(e),subtype:e.subtype||'',requestId:e.requestId||null,host,status:Number.isFinite(e.status)?e.status:null,durationMs:e.durationMs||0});
        if(isRequest) w.searchRequests++;
        if(isResponse){
          w.searchResponses++;
          if(e.status>=200&&e.status<300) w.search2xx++;
          else if(e.status===0) w.searchStatusZero++;
          else w.searchNon2xx++;
        }
      }
    }
  }

  const list=[...workers.values()].sort((a,b)=>a.startTs-b.startTs);
  let recoveredFailovers=0, unresolvedSearchFailures=0, noSearchResponseWorkers=0;
  for(const w of list){
    const responses=w.searchEvents.filter(x=>/response$/.test(x.subtype)).sort((a,b)=>a.ts-b.ts);
    let recovered=0, unresolved=0;
    for(const r of responses.filter(x=>x.status===0)){
      const later=responses.find(x=>x.ts>r.ts && x.ts-r.ts<=10000 && x.status>=200&&x.status<300);
      if(later) recovered++; else unresolved++;
    }
    recoveredFailovers+=recovered; unresolvedSearchFailures+=unresolved;
    if(w.searchRequests>0 && w.searchResponses===0) noSearchResponseWorkers++;
    w.recoveredFailovers=recovered;
    w.unresolvedSearchFailures=unresolved;
    w.searchOutcome = recovered ? 'recovered-failover'
      : (w.search2xx>0 ? 'success'
      : (w.searchRequests>0 && w.searchResponses===0 ? 'no-response'
      : (w.searchStatusZero||w.searchNon2xx ? 'failed' : 'no-search')));
    w.searchHosts=[...new Set(w.searchEvents.map(x=>x.host).filter(Boolean))];
    w.openAtExportCandidate = !w.pageHideTs && maxCaptureTs>0 && (maxCaptureTs-w.endTs)<=5000;
  }

  const completed=list.filter(w=>!w.openAtExportCandidate);
  const lifetimes=completed.map(w=>Math.max(0,w.endTs-w.startTs));
  const tabs=new Set(list.map(w=>w.tabId).filter(x=>x!==null&&x!==undefined));
  const batches=[]; let cur=[];
  const flush=()=>{
    if(!cur.length)return;
    const routes=[...new Set(cur.map(w=>w.route))];
    const pages=cur.map(w=>w.pageNumber).filter(Number.isFinite);
    let backtracks=0; for(let i=1;i<pages.length;i++) if(pages[i]<pages[i-1]) backtracks++;
    const uniquePages=new Set(pages);
    batches.push({
      route:routes.length===1?routes[0]:'(mixed)',workers:cur.length,
      uniqueTabs:new Set(cur.map(w=>w.tabId).filter(x=>x!==null&&x!==undefined)).size,
      startTs:cur[0].startTs,endTs:cur[cur.length-1].endTs,
      durationMs:Math.max(0,cur[cur.length-1].endTs-cur[0].startTs),
      pages:pages.slice(),minPage:pages.length?Math.min(...pages):null,maxPage:pages.length?Math.max(...pages):null,
      uniquePages:uniquePages.size,repeatedPageFetches:Math.max(0,pages.length-uniquePages.size),pageBacktracks:backtracks,
      networkResponses:cur.reduce((n,w)=>n+w.networkResponses,0),
      bannerResponses:cur.reduce((n,w)=>n+w.bannerResponses,0),
      searchRequests:cur.reduce((n,w)=>n+w.searchRequests,0),
      searchResponses:cur.reduce((n,w)=>n+w.searchResponses,0),
      search2xx:cur.reduce((n,w)=>n+w.search2xx,0),
      recoveredFailovers:cur.reduce((n,w)=>n+w.recoveredFailovers,0),
      unresolvedSearchFailures:cur.reduce((n,w)=>n+w.unresolvedSearchFailures,0),
      incompleteAtExport:cur.filter(w=>w.openAtExportCandidate).length
    });
    cur=[];
  };
  for(const w of list){
    if(!cur.length||(w.route===cur[cur.length-1].route&&w.startTs-cur[cur.length-1].startTs<=5*60*1000))cur.push(w);
    else{flush();cur=[w];}
  }
  flush();

  return {
    workerPages:list.length, uniqueTabs:tabs.size, reusedTabNavigations:Math.max(0,list.length-tabs.size),
    networkResponses:list.reduce((n,w)=>n+w.networkResponses,0), bannerResponses:list.reduce((n,w)=>n+w.bannerResponses,0),
    appConfigResponses:list.reduce((n,w)=>n+w.appConfigResponses,0), authResponses:list.reduce((n,w)=>n+w.authResponses,0),
    userResponses:list.reduce((n,w)=>n+w.userResponses,0), personaResponses:list.reduce((n,w)=>n+w.personaResponses,0),
    settingsResponses:list.reduce((n,w)=>n+w.settingsResponses,0), queueResponses:list.reduce((n,w)=>n+w.queueResponses,0),
    searchRequests:list.reduce((n,w)=>n+w.searchRequests,0), searchResponses:list.reduce((n,w)=>n+w.searchResponses,0),
    search2xx:list.reduce((n,w)=>n+w.search2xx,0), searchStatusZero:list.reduce((n,w)=>n+w.searchStatusZero,0),
    searchRecoveredFailovers:recoveredFailovers, unresolvedSearchFailures, noSearchResponseWorkers,
    longTasks:list.reduce((n,w)=>n+w.longTasks,0),
    longTaskMs:Math.round(list.reduce((n,w)=>n+w.longTaskMs,0)*10)/10,
    avgLifetimeMs:lifetimes.length?Math.round(lifetimes.reduce((a,b)=>a+b,0)/lifetimes.length*10)/10:0,
    medianLifetimeMs:Math.round(median(lifetimes)*10)/10,
    longLivedWorkers:completed.filter(w=>Math.max(0,w.endTs-w.startTs)>=20000).length,
    incompleteAtExport:list.filter(w=>w.openAtExportCandidate).length,
    networkAll2xx:list.every(w=>[...w.statuses].every(s=>s>=200&&s<300)),
    all2xx:list.every(w=>[...w.statuses].every(s=>s>=200&&s<300)),
    successfulSearchWorkers:list.filter(w=>w.searchOutcome==='success'||w.searchOutcome==='recovered-failover').length,
    repeatedPageFetches:batches.reduce((n,b)=>n+b.repeatedPageFetches,0),
    pageBacktracks:batches.reduce((n,b)=>n+b.pageBacktracks,0),
    searchHosts:[...new Set(list.flatMap(w=>w.searchHosts||[]))],
    batches
  };
}
function buildPagePressureGrowthDiagnostics(events) {
  const byPage=new Map();
  for(const e of events){if(e.type!=='performance'||e.subtype!=='page-pressure'||!e.pageId)continue;const a=byPage.get(e.pageId)||[];a.push(e);byPage.set(e.pageId,a);}
  const out=[];
  for(const [pageId,list0] of byPage){
    const list=list0.slice().sort((a,b)=>eventTs(a)-eventTs(b)); if(!list.length)continue;
    const baseline=list.find(e=>e.reason==='startup'&&Number.isFinite(e.domElements))||list.find(e=>Number.isFinite(e.domElements))||list[0];
    const doms=list.filter(e=>Number.isFinite(e.domElements)); if(!doms.length)continue;
    const maxEvent=doms.reduce((a,b)=>(b.domElements||0)>(a.domElements||0)?b:a,doms[0]); const end=doms[doms.length-1];
    let largestJump={delta:0,from:null,to:null,fromTs:null,toTs:null};
    for(let i=1;i<doms.length;i++){const delta=(doms[i].domElements||0)-(doms[i-1].domElements||0);if(delta>largestJump.delta)largestJump={delta,from:doms[i-1].domElements,to:doms[i].domElements,fromTs:doms[i-1].ts,toTs:doms[i].ts};}
    const maxMounted=Math.max(...list.map(e=>Number.isFinite(e.mountedMessages)?e.mountedMessages:0));
    const maxHeap=Math.max(...list.map(e=>Number.isFinite(e.jsHeapUsedBytes)?e.jsHeapUsedBytes:0));
    const maxResources=Math.max(...list.map(e=>Number.isFinite(e.resourceEntries)?e.resourceEntries:0));
    const baselineDom=Number.isFinite(baseline?.domElements)?baseline.domElements:0, maxDom=maxEvent.domElements||0;
    out.push({pageId,baselineDom,maxDom,endDom:end.domElements||0,growth:maxDom-baselineDom,growthRatio:baselineDom?Math.round(maxDom/baselineDom*100)/100:null,largestJump,maxMountedMessages:maxMounted,maxJsHeapUsedBytes:maxHeap,maxResourceEntries:maxResources,maxRoute:routeLabel(maxEvent.pageUrl||maxEvent.url),firstTs:eventTs(list[0]),lastTs:eventTs(list[list.length-1])});
  }
  return out.filter(x=>x.maxDom>=5000||x.growth>=2000||x.maxMountedMessages>=40).sort((a,b)=>b.maxDom-a.maxDom||b.growth-a.growth).slice(0,10);
}
function buildQuickDislikeDiagnostics(events) {
  const workers = new Map();
  for (const e of events) {
    if (e.type === 'lifecycle' && e.subtype === 'page-start' && isQuickDislikePageUrl(e.pageUrl || e.url)) {
      workers.set(e.pageId, {
        pageId: e.pageId, startTs: e.ts || 0, lastTs: e.ts || 0,
        ratingRequests: 0, ratingResponses: 0, rating2xx: 0, eventRequests: 0, eventResponses: 0, event2xx: 0,
        ratingRequestTs: null, ratingResponseTs: null, eventResponseTs: null,
        networkResponses: 0, bannerResponses: 0, appConfigResponses: 0, authResponses: 0,
        userResponses: 0, personaResponses: 0, settingsResponses: 0, queueResponses: 0,
        longTasks: 0, longTaskMs: 0
      });
    }
  }
  for (const e of events) {
    const w = workers.get(e.pageId); if (!w) continue;
    w.lastTs = Math.max(w.lastTs, e.ts || 0);
    if (e.type === 'performance' && e.subtype === 'long-task') { w.longTasks++; w.longTaskMs += e.durationMs || 0; }
    if (e.type !== 'network') continue;
    const ep = endpointLabel(e);
    const isReq = isNetworkRequestEvent(e), isRes = /response$/.test(e.subtype || '');
    const isRating = /recombee\.com\/spicychat-prod\/ratings\/$/.test(ep);
    const isEvent = /prod\.nd-api\.com\/event$/.test(ep);
    if (isRating && isReq) { w.ratingRequests++; if (w.ratingRequestTs == null) w.ratingRequestTs = e.ts || 0; }
    if (isRating && isRes) { w.ratingResponses++; if (e.status >= 200 && e.status < 300) w.rating2xx++; if (w.ratingResponseTs == null) w.ratingResponseTs = e.ts || 0; }
    if (isEvent && isReq) w.eventRequests++;
    if (isEvent && isRes) { w.eventResponses++; if (e.status >= 200 && e.status < 300) w.event2xx++; if (w.eventResponseTs == null) w.eventResponseTs = e.ts || 0; }
    if (!isRes) continue;
    w.networkResponses++;
    if (/prod\.nd-api\.com\/cms\/banners$/.test(ep)) w.bannerResponses++;
    if (/prod\.nd-api\.com\/v2\/applications\/spicychat$/.test(ep)) w.appConfigResponses++;
    if (/auth\.spicychat\.ai\/oauth2\/token$/.test(ep)) w.authResponses++;
    if (/prod\.nd-api\.com\/v2\/users$/.test(ep)) w.userResponses++;
    if (/prod\.nd-api\.com\/personas$/.test(ep)) w.personaResponses++;
    if (/prod\.nd-api\.com\/users\/settings$/.test(ep)) w.settingsResponses++;
    if (/prod\.nd-api\.com\/queue$/.test(ep)) w.queueResponses++;
  }
  const list = [...workers.values()].sort((a,b)=>a.startTs-b.startTs);
  const groups = [];
  for (const w of list) {
    const prev = groups[groups.length-1];
    if (!prev || w.startTs - prev.lastStartTs > 30000) groups.push({ workers:[w], firstStartTs:w.startTs, lastStartTs:w.startTs });
    else { prev.workers.push(w); prev.lastStartTs = w.startTs; }
  }
  const batches = groups.map(g => {
    const ws = g.workers;
    const reqDelays = ws.filter(w=>w.ratingRequestTs != null).map(w=>w.ratingRequestTs-w.startTs);
    const confirmDelays = ws.filter(w=>w.ratingResponseTs != null).map(w=>w.ratingResponseTs-w.startTs);
    const confirmedAt = ws.map(w=>Math.max(w.ratingResponseTs || 0, w.eventResponseTs || 0, w.lastTs || 0));
    const fullConfirmed = ws.filter(w=>w.rating2xx > 0 && w.event2xx > 0).length;
    const endTs = confirmedAt.length ? Math.max(...confirmedAt) : g.lastStartTs;
    const sum = key => ws.reduce((n,w)=>n+(w[key]||0),0);
    return {
      workers: ws.length, firstStartTs: g.firstStartTs, lastStartTs: g.lastStartTs, endTs,
      durationMs: Math.max(0,endTs-g.firstStartTs), fullConfirmed,
      ratingRequests: sum('ratingRequests'), ratingResponses: sum('ratingResponses'), rating2xx: sum('rating2xx'),
      eventRequests: sum('eventRequests'), eventResponses: sum('eventResponses'), event2xx: sum('event2xx'),
      missingRatingConfirmation: ws.filter(w=>!w.rating2xx).length, missingEventConfirmation: ws.filter(w=>!w.event2xx).length,
      avgStartToRatingRequestMs: reqDelays.length ? Math.round(reqDelays.reduce((a,b)=>a+b,0)/reqDelays.length*10)/10 : 0,
      medianStartToRatingRequestMs: reqDelays.length ? Math.round(median(reqDelays)*10)/10 : 0,
      avgStartToRatingResponseMs: confirmDelays.length ? Math.round(confirmDelays.reduce((a,b)=>a+b,0)/confirmDelays.length*10)/10 : 0,
      medianStartToRatingResponseMs: confirmDelays.length ? Math.round(median(confirmDelays)*10)/10 : 0,
      networkResponses: sum('networkResponses'), bannerResponses: sum('bannerResponses'), appConfigResponses: sum('appConfigResponses'),
      authResponses: sum('authResponses'), userResponses: sum('userResponses'), personaResponses: sum('personaResponses'), settingsResponses: sum('settingsResponses'), queueResponses: sum('queueResponses'),
      longTasks: sum('longTasks'), longTaskMs: Math.round(sum('longTaskMs')*10)/10
    };
  });
  return {
    workerPages: list.length,
    fullyConfirmedWorkers: list.filter(w=>w.rating2xx > 0 && w.event2xx > 0).length,
    rating2xx: list.reduce((n,w)=>n+w.rating2xx,0), event2xx: list.reduce((n,w)=>n+w.event2xx,0),
    networkResponses: list.reduce((n,w)=>n+w.networkResponses,0), bannerResponses: list.reduce((n,w)=>n+w.bannerResponses,0),
    batches
  };
}
function summary(e) {
  if (e.type === 'marker' || e.type === 'marker-context') return [e.label || e.subtype || 'marker', e.detail].filter(Boolean).join(' · ');
  if (e.type === 'network') return `${e.method || ''} ${endpointLabel(e)} ${e.status ?? ''}${e.statusZeroHint ? ` · ${e.statusZeroHint}` : ''}`.trim();
  if (e.type === 'performance') {
    let base;
    if (e.subtype === 'resource') base = `${e.durationMs || 0} ms ${e.name || ''}`;
    else if (e.subtype === 'resource-summary') base = `resource summary · ${e.host || 'third-party'} · ${e.requests || 0} request(s) · max ${Math.round(Number(e.maxDurationMs || 0))} ms · ${formatBytes(Number(e.totalTransferSize || 0))}`;
    else if (e.subtype === 'worker-resource-summary') base = `${e.workerRole || 'QoL worker'} resources · ${e.endpointGroup || 'endpoint'} · ${e.requests || 0} request(s) · median ${Math.round(Number(e.medianDurationMs || 0))} ms · p95 ${Math.round(Number(e.p95DurationMs || 0))} ms · max ${Math.round(Number(e.maxDurationMs || 0))} ms`;
    else if (e.subtype === 'resource-timing-maintenance') base = `Resource Timing proactive clear · ${e.proactiveClears || 0} total`;
    else if (e.subtype === 'worker-capture-profile') base = `worker capture profile · ${e.workerRole || 'QoL worker'} · DOM observer ${e.domObserver === false ? 'off' : 'on'}`;
    else if (e.subtype === 'scroll-performance-window') base = `scroll window · ${e.scrollEvents||0} scroll events · worst frame gap ${e.worstFrameGapMs||0} ms · ${e.framesOver100Ms||0} gaps >100ms` ;
    else if (e.subtype === 'generation-dom-match-result') base = `generation DOM check · ${e.status||'unknown'} · ${e.reason||'unspecified'}`;
    else if (e.subtype === 'slow-input-event') base = `slow ${e.eventKind||'input'} event · ${e.durationMs||0} ms`;
    else if (e.subtype === 'qol-trace-link-status') base = `QoL trace connection · ${e.status||'unknown'} · ${e.traceLevel||'unknown'}`;
    else if (e.subtype === 'inspector-self-throttle') base = `Inspector self-protection · ${e.reason || 'pressure'} · ${Math.round(Number(e.durationMs || 0) / 1000)}s summary mode`;
    else if (e.subtype === 'page-pressure') base = `page-pressure · ${e.domElements ?? '?'} DOM element(s)${Number.isFinite(e.mountedMessages) ? ` · ${e.mountedMessages} mounted msg` : ''}${Number.isFinite(e.jsHeapUsedBytes) ? ` · ${formatBytes(e.jsHeapUsedBytes)} JS heap` : ''} · ${e.reason || 'sample'}`;
    else if (e.subtype === 'long-animation-frame') {
      const top = e.scripts?.[0];
      base = `long-animation-frame ${e.durationMs || 0} ms · blocking ${e.blockingDurationMs || 0} ms${top?.sourceURL ? ` · ${top.sourceKind || 'script'} ${top.sourceURL}` : ''}`;
    } else if (e.subtype === 'generation-response-dom-signal') base = `generation DOM signal · ${e.latencyMs ?? '?'} ms after response · ${e.signalConfidence || 'unknown confidence'} · ${e.mountedMessages ?? '?'} mounted msg`;
    else if (e.subtype === 'generation-first-message-dom') base = `legacy generation DOM sample · ${e.latencyMs ?? '?'} ms after response · unverified · ${e.mountedMessages ?? '?'} mounted msg`;
    else if (e.subtype === 'auto-lag-spike') base = `AUTO lag spike · ${(e.rollingLongTaskMs || 0)} ms Long Tasks / ${(e.rollingWindowMs || 0)/1000}s · worst ${e.worstLongTaskMs || 0} ms`;
    else base = `${e.subtype || ''} ${e.durationMs || ''} ms`;
    const a = e.attribution?.source && e.attribution.source !== 'unknown-mixed' ? ` · ${e.attribution.source}` : (e.attribution?.triggerSource ? ` · trigger:${e.attribution.triggerSource}` : '');
    return `${base}${a}`;
  }
  if (e.type === 'error') {
    if (e.subtype === 'resource-error-summary') return `tracker/resource errors · ${e.trackerHost || 'third-party'} · ${e.occurrences || 0} occurrence(s)`;
    return e.message || e.reason || e.subtype || 'error';
  }
  if (e.type === 'websocket') return `${e.subtype || ''} ${e.url || ''}`.trim();
  if (e.type === 'dom') {
    if(e.subtype==='native-navigation-click'||e.subtype==='native-navigation-result')return `${e.subtype} · ${e.control||'unknown'} · ${e.before?.mode||e.after?.mode||'unknown'}${e.reason?' · '+e.reason:''}`;
    if (e.subtype === 'mutation-batch' && e.stats) {
      const p = e.stats.topPatterns?.[0];
      const bits = [`${e.stats.totalMutations || 0} changes`];
      if (e.stats.qolOwned) bits.push(`${e.stats.qolOwned} QoL-owned`);
      else if (e.stats.qolRelated) bits.push(`${e.stats.qolRelated} ds-*`);
      if (e.stats.noOp) bits.push(`${e.stats.noOp} no-op`);
      if (Number.isFinite(e.stats.mountedMessages)) bits.push(`${e.stats.mountedMessages} mounted msg`);
      if (e.stats.messageNodesAdded || e.stats.messageNodesRemoved) bits.push(`msg +${e.stats.messageNodesAdded || 0}/-${e.stats.messageNodesRemoved || 0}`);
      if (e.stats.fastModeUsed) bits.push(`fast summary${e.stats.fastModeMutations ? ` ${e.stats.fastModeMutations}` : ''}`);
      if (p) bits.push(`${p.value} ×${p.count}`);
      return `mutation-batch · ${bits.join(' · ')}`;
    }
    return e.subtype || 'DOM change';
  }
  if (e.type === 'qol') {
    const details = qolTraceReasonFields(e);
    const settings = compactQolOptionsPayload(e);
    const elapsed = e.durationMs ?? settings?.durationMs;
    const duration = (e.subtype === 'operation-end' || settings) && Number.isFinite(elapsed) ? ` · ${Math.round(elapsed*10)/10}ms wall` : '';
    const settingsLabel = settings ? ` · ${settings.manager || settings.key || settings.keys?.join(', ') || 'Settings'}${settings.otherKeyCount ? ` +${settings.otherKeyCount} other key(s)` : ''}` : '';
    return `${e.subtype || 'telemetry'}${e.feature ? ` · ${e.feature}` : ''}${e.operation ? ` · ${e.operation}` : ''}${e.module ? ` · ${e.module}` : ''}${duration}${settingsLabel}${details.trigger ? ` · trigger ${details.trigger}` : ''}${details.reason ? ` · reason ${details.reason}` : ''}${details.phase ? ` · phase ${details.phase}` : ''}`;
  }
  if(e.type==='research'){if(e.subtype==='account-tier-observed')return `Observed account tier · ${safeObservedTier(e.observedTier)}`;if(e.subtype==='account-profile-role-observed')return `Profile role evidence · ${safeObservedRoles(e.observedRoles).join(', ')||'unknown'}`;if(e.subtype==='lorebook-editor-lifecycle')return `Lorebook editor lifecycle · ${e.toolsPresent?'tools present':'tools not observed'} · ${e.hidden?'hidden':'visible/unknown'}`;if(e.subtype==='lorebook-import-form-observed')return `Lorebook form · ${e.phase||'unknown'}${e.saveClick?' · Save click':''}${e.formReplaced?' · control replacement':''}`;}
  if (e.type === 'state') return e.subtype || 'state snapshot';
  if (e.type === 'storage') {
    if (e.subtype === 'chatDraft-write-burst') return `chatDraft burst · ${e.writes || 0} write(s) / ${Math.round(Number(e.durationMs || 0))} ms${e.unchangedWrites ? ` · ${e.unchangedWrites} unchanged` : ''}`;
    if (e.subtype === 'localStorage-draft-activity-summary') return `chatDraft localStorage · ${e.writes || 0} write(s), ${e.removals || 0} removal(s) · ${Math.round(Number(e.windowMs || 0))} ms`;
    return `${e.subtype || ''} ${e.key || ''}`.trim();
  }
  if (e.type === 'driver' && e.subtype === 'heartbeat-summary') return `Driver heartbeat summary · scheduler ${e.schedulerHeartbeats || 0} · Inspector ${e.inspectorProbeHeartbeats || 0}`;
  return e.subtype || e.type || 'event';
}
function isInteresting(e) {
  if (e.type === 'research') return true;
  if (e.type === 'qol') {
    // A display-only noise filter: never discard, merge, or alter raw QoL events.
    const subtype=String(e.subtype||'');
    if (/error|failed|failure|warning|trace-aggregate|setting-change|route-change|performance-mode-change|worker.*(?:crash|replace|lost)/i.test(subtype)) return true;
    if (e.outcome && /error|fail|timeout|cancel|rate-limit/i.test(String(e.outcome))) return true;
    if (Number(e.durationMs||0)>=50) return true;
    if (subtype==='operation-end' && /archive|export|save|import|verify/i.test(`${e.feature||''} ${e.operation||''}`)) return true;
    return false;
  }
  if (e.type === 'marker' || e.type === 'marker-context' || e.type === 'error') return true;
  if (e.signals?.length) return true;
  try { return INTEREST_RE.test(JSON.stringify(e)); } catch (_) { return false; }
}
function classFor(e) { if (e.type === 'marker' || e.type === 'marker-context') return 'marker'; if (e.type === 'error' && e.likelyNonCriticalTracker) return 'interesting'; if (e.type === 'error' || (e.type === 'network' && e.status >= 400)) return 'error'; if (e.type === 'performance' && (e.durationMs || 0) >= 1000) return 'slow'; if (isInteresting(e)) return 'interesting'; return ''; }

function hasCaptureTimeQolOverlap(task) {
  return task.qolOperationOverlapAtCapture === true || !!task.attribution?.qol?.overlappingOperations?.length;
}
function buildLongTaskAttributionDiagnostics(events) {
  const tasks=events.filter(e=>e.type==='performance' && e.subtype==='long-task');
  const framesByPage=new Map();
  for(const e of events){
    if(e.type!=='performance'||e.subtype!=='long-animation-frame')continue;
    const page=e.pageId||'unknown';
    if(!framesByPage.has(page))framesByPage.set(page,[]);
    framesByPage.get(page).push(e);
  }
  for(const frames of framesByPage.values())frames.sort((a,b)=>(a.entryStartTs||eventTs(a))-(b.entryStartTs||eventTs(b)));
  let withFrames=0, withScriptDetail=0, explicitQolOverlap=0;
  const sources=new Map(), worst=[];
  for(const task of tasks){
    const start=Number(task.entryStartTs)||((Number(task.ts)||0)-(Number(task.durationMs)||0));
    const end=Number(task.entryEndTs)||start+(Number(task.durationMs)||0);
    if(!(start>0&&end>=start))continue;
    const frames=(framesByPage.get(task.pageId||'unknown')||[]).filter(e=>{
      const fs=Number(e.entryStartTs)||eventTs(e)-(Number(e.durationMs)||0);
      const fe=Number(e.entryEndTs)||fs+(Number(e.durationMs)||0);
      return fs<=end && fe>=start;
    });
    if(frames.length)withFrames++;
    const kinds=[...new Set(frames.flatMap(e=>(e.scripts||[]).map(x=>String(x.sourceKind||'unknown-mixed'))))];
    if(kinds.length)withScriptDetail++;
    // LoAF script entries are candidates only; their presence does not show
    // which part of the frame was responsible for a browser Long Task.
    const label=kinds.length===0?'unattributed':(kinds.length===1?kinds[0]:'multiple-script-sources');
    const group=sources.get(label)||{source:label,count:0,longTaskMs:0};
    group.count++;group.longTaskMs+=Number(task.durationMs)||0;sources.set(label,group);
    if(hasCaptureTimeQolOverlap(task))explicitQolOverlap++;
    if(Number(task.durationMs||0)>=500) worst.push({ts:task.ts,pageId:task.pageId,route:routeLabel(task.pageUrl||task.url),durationMs:task.durationMs,scriptCandidates:kinds.slice(0,5),inputKind:task.inputCorrelation?.inputKind||null,scrollOverlap:task.inputCorrelation?.scrollTemporalOverlap===true,qolOperationOverlap:hasCaptureTimeQolOverlap(task)});
  }
  return {longTasks:tasks.length,loafFrameOverlap:withFrames,loafScriptCandidates:withScriptDetail,explicitQolOperationOverlap:explicitQolOverlap,captureTimeQolOperationOverlap:explicitQolOverlap,unattributedTasks:tasks.length-withScriptDetail,sourceCandidates:[...sources.values()].sort((a,b)=>b.longTaskMs-a.longTaskMs).map(x=>({...x,longTaskMs:Math.round(x.longTaskMs*10)/10})),worstCorrelations:worst.sort((a,b)=>b.durationMs-a.durationMs).slice(0,15),note:'Capture-time overlaps use only explicit overlap markers on the Long Task event. Export-time reconstructed spans may identify additional overlaps. Neither measure proves causation.'};
}
function buildScrollAndInputDiagnostics(events) {
  const scroll=events.filter(e=>e.type==='performance'&&e.subtype==='scroll-performance-window');
  const inputs=events.filter(e=>e.type==='performance'&&e.subtype==='slow-input-event');
  const long=events.filter(e=>e.type==='performance'&&e.subtype==='long-task');
  const linkedLong=long.filter(e=>e.inputCorrelation?.scrollTemporalOverlap===true);
  const worst=scroll.slice().sort((a,b)=>(b.worstFrameGapMs||0)-(a.worstFrameGapMs||0)).slice(0,12).map(e=>({ts:e.ts,pageId:e.pageId,route:routeLabel(e.pageUrl||e.url),burstId:e.scrollBurstId,trigger:e.trigger,scrollEvents:e.scrollEvents,worstFrameGapMs:e.worstFrameGapMs,framesOver100Ms:e.framesOver100Ms,nearbyLongTaskMs:e.nearbyLongTaskMs}));
  const scriptSources=new Map();
  for(const e of events){if(e.type!=='performance'||e.subtype!=='long-animation-frame')continue;for(const sc of e.scripts||[]){const source=sc.sourceKind||'unknown-mixed';const x=scriptSources.get(source)||{source,scriptTimeMs:0,count:0};x.scriptTimeMs+=Number(sc.durationMs||0);x.count++;scriptSources.set(source,x);}}
  return {scrollWindows:scroll.length,scrollFrameSamples:scroll.reduce((n,e)=>n+(e.sampledFrames||0),0),scrollFrameGapsOver50ms:scroll.reduce((n,e)=>n+(e.framesOver50Ms||0),0),scrollFrameGapsOver100ms:scroll.reduce((n,e)=>n+(e.framesOver100Ms||0),0),scrollLinkedLongTasks:linkedLong.length,scrollLinkedLongTaskMs:Math.round(linkedLong.reduce((n,e)=>n+(e.durationMs||0),0)*10)/10,slowInputEvents:inputs.length,slowInputByKind:Object.entries(inputs.reduce((a,e)=>{const k=e.eventKind||'unknown';a[k]=(a[k]||0)+1;return a;},{})).map(([kind,count])=>({kind,count})),worstScrollWindows:worst,scriptSources:[...scriptSources.values()].sort((a,b)=>b.scriptTimeMs-a.scriptTimeMs).slice(0,8),attributionNote:'Input/scroll proximity and LoAF script entries are correlations, not proof that an extension caused a freeze.'};
}
function buildCaptureHealthDiagnostics(events) {
  const pressure = events.filter(e => e.type === 'performance' && e.subtype === 'page-pressure');
  const lifecycle = events.filter(e => e.type === 'lifecycle');
  const domBatches = events.filter(e => e.type === 'dom' && e.subtype === 'mutation-batch');
  const observerOptimization = SCI_REPORT.observerOptimization(domBatches);
  const resourceBufferFull = events.filter(e=>e.type==='performance'&&e.subtype==='resource-timing-buffer-full');
  const selfThrottle = events.filter(e=>e.type==='performance'&&e.subtype==='inspector-self-throttle');
  const throttleByPage=new Map(), lifecycleByPage=new Map();
  // Report separately: requested 30-second throttle windows are upper bounds,
  // not 30 seconds of lost recording for workers that close milliseconds later.
  for (const e of lifecycle) {
    if (!e.pageId || !['page-hide','page-freeze','page-resume','page-show','page-start'].includes(e.subtype)) continue;
    const list=lifecycleByPage.get(e.pageId)||[];list.push(e);lifecycleByPage.set(e.pageId,list);
  }
  for (const list of lifecycleByPage.values()) list.sort((a,b)=>eventTs(a)-eventTs(b));
  let postCloseThrottleEvents=0,clippedThrottleEvents=0,throttleWindowsWithoutObservedEnd=0;
  for (const e of selfThrottle) {
    const page=e.pageId||'(unknown)',start=Number(e.ts)||0;
    const announcedEnd=start+Math.max(0,Number(e.durationMs)||0);
    if(!throttleByPage.has(page))throttleByPage.set(page,[]);
    const phases=lifecycleByPage.get(page)||[];
    const prior=phases.filter(x=>eventTs(x)<=start).at(-1);
    const closedBefore=prior && ['page-hide','page-freeze'].includes(prior.subtype);
    const nextEnd=phases.find(x=>eventTs(x)>start && ['page-hide','page-freeze'].includes(x.subtype));
    const boundedEnd=closedBefore ? start : Math.min(announcedEnd,nextEnd?eventTs(nextEnd):announcedEnd);
    if(closedBefore)postCloseThrottleEvents++;
    if(boundedEnd<announcedEnd)clippedThrottleEvents++;
    if(!closedBefore&&!nextEnd)throttleWindowsWithoutObservedEnd++;
    throttleByPage.get(page).push({start,announcedEnd,boundedEnd});
  }
  const mergeThrottle=(endKey)=>{
    const merged=[];
    for(const [page,rows] of throttleByPage){
      rows.sort((a,b)=>a.start-b.start);
      for(const x of rows){const end=x[endKey];if(end<=x.start)continue;
        const last=merged[merged.length-1];
        if(last&&last.page===page&&x.start<=last.end)last.end=Math.max(last.end,end);
        else merged.push({page,start:x.start,end});
      }
    }
    return merged;
  };
  const reportedThrottle=mergeThrottle('announcedEnd');
  const mergedThrottle=mergeThrottle('boundedEnd');
  const captureCoverageNotes=events.filter(e=>e.type==='performance'&&['generation-dom-match-result','qol-trace-capture-config','qol-trace-link-status'].includes(e.subtype));
  const resourceSummaries = events.filter(e=>e.type==='performance'&&e.subtype==='resource-summary');
  const workerResourceSummaries = events.filter(e=>e.type==='performance'&&e.subtype==='worker-resource-summary');
  const resourceMaintenance = events.filter(e=>e.type==='performance'&&e.subtype==='resource-timing-maintenance');
  const trackerErrorSummaries = events.filter(e=>e.type==='error'&&e.subtype==='resource-error-summary');
  const maxFinite = (items, getter) => items.reduce((m,e) => { const v = getter(e); return Number.isFinite(v) ? Math.max(m, v) : m; }, 0);
  const reasonCounts = {};
  for (const e of pressure) reasonCounts[e.reason || 'unknown'] = (reasonCounts[e.reason || 'unknown'] || 0) + 1;
  const fastReasonCounts = {};
  for (const e of domBatches) for (const r of (e.stats?.fastModeReasons || [])) fastReasonCounts[r.value || 'unknown'] = (fastReasonCounts[r.value || 'unknown'] || 0) + (r.count || 0);
  return {
    pressureSnapshots: pressure.length,
    generationCachedPressureSnapshots: pressure.filter(e=>e.pressureSampleMode==='generation-recent-cache').length,
    generationPressureSamples: pressure.filter(e=>/^generation-/.test(e.reason||'')).length,
    pressureSamplerVersionObserved: pressure.reduce((m,e)=>Math.max(m,Number(e.pressureSamplerVersion)||0),0),
    pressureSampleModes: pressure.reduce((counts,e)=>{ const mode=e.pressureSampleMode||'unreported'; counts[mode]=(counts[mode]||0)+1; return counts; },Object.create(null)),
    legacyPressureResponseWithFollowupMetadata: pressure.filter(e=>e.reason==='generation-response' && Number(e.pressureSamplerVersion||0)<3 && (e.actualDelayMs!=null || e.coalescedGenerations!=null)).length,
    generationPressureDecisions: Object.entries(pressure.filter(e=>/^generation-/.test(e.reason||''))
      .reduce((counts,e)=>(counts[e.pressureCacheDecision || 'unreported']=(counts[e.pressureCacheDecision || 'unreported']||0)+1,counts),{}))
      .map(([decision,count])=>({decision,count})).sort((a,b)=>b.count-a.count),
    maxDomElements: maxFinite(pressure, e => e.domElements),
    maxMountedMessages: maxFinite(pressure, e => e.mountedMessages),
    maxJsHeapUsedBytes: maxFinite(pressure, e => e.jsHeapUsedBytes),
    maxJsHeapTotalBytes: maxFinite(pressure, e => e.jsHeapTotalBytes),
    pressureReasons: reasonCounts,
    pageShows: lifecycle.filter(e => e.subtype === 'page-show').length,
    pageHides: lifecycle.filter(e => e.subtype === 'page-hide').length,
    pageFreezes: lifecycle.filter(e => e.subtype === 'page-freeze').length,
    pageResumes: lifecycle.filter(e => e.subtype === 'page-resume').length,
    discardedPageStarts: lifecycle.filter(e => e.subtype === 'page-start' && e.wasDiscarded === true).length,
    discardedStarts: lifecycle.filter(e => e.subtype === 'page-start' && e.wasDiscarded === true).slice(-12).map(e=>({ts:e.ts,pageId:e.pageId,route:routeLabel(e.pageUrl||e.url)})),
    maxResourceEntries: Math.max(maxFinite(pressure, e => e.resourceEntries), maxFinite(resourceBufferFull, e => e.resourceEntries)),
    resourceTimingBufferFullEvents: resourceBufferFull.length,
    resourceTimingBufferFullOccurrences: resourceBufferFull.length + resourceBufferFull.reduce((n,e)=>n+(e.suppressedSinceLast || 0),0),
    resourceTimingBufferFullSuppressed: resourceBufferFull.reduce((n,e)=>n+(e.suppressedSinceLast || 0),0),
    resourceTimingBufferClearAttempts: resourceBufferFull.filter(e=>e.clearAttempted === true || typeof e.cleared === 'boolean').length,
    resourceTimingBufferClears: resourceBufferFull.filter(e=>e.cleared === true).length,
    resourceTimingBufferClearFailures: resourceBufferFull.filter(e=>(e.clearAttempted === true || typeof e.cleared === 'boolean') && e.cleared !== true).length,
    inspectorSelfThrottleEvents: selfThrottle.length,
    inspectorSelfThrottleMs: selfThrottle.reduce((n,e)=>n+(Number(e.durationMs)||0),0),
    inspectorSelfThrottleReportedUnionMs: reportedThrottle.reduce((n,x)=>n+Math.max(0,x.end-x.start),0),
    inspectorSelfThrottleUnionMs: mergedThrottle.reduce((n,x)=>n+Math.max(0,x.end-x.start),0),
    inspectorSelfThrottleClippedEvents: clippedThrottleEvents,
    inspectorSelfThrottleAfterPageClose: postCloseThrottleEvents,
    inspectorSelfThrottleUnboundedEvents: throttleWindowsWithoutObservedEnd,
    inspectorSelfThrottleWindows: mergedThrottle.slice(-30).map(x=>({pageId:x.page,startTs:x.start,endTs:x.end,durationMs:x.end-x.start})),
    captureChecks:{generationResults:captureCoverageNotes.filter(e=>e.subtype==='generation-dom-match-result').length,qolCaptureOn:captureCoverageNotes.filter(e=>e.subtype==='qol-trace-capture-config'&&e.enabled===true).length,qolCaptureOff:captureCoverageNotes.filter(e=>e.subtype==='qol-trace-capture-config'&&e.enabled===false).length,qolNoTrace:captureCoverageNotes.filter(e=>e.subtype==='qol-trace-link-status'&&e.status==='no-response').length,qolHandshakeOnly:captureCoverageNotes.filter(e=>e.subtype==='qol-trace-link-status'&&e.status==='handshake-only').length,qolTracesReceived:captureCoverageNotes.filter(e=>e.subtype==='qol-trace-link-status'&&e.status==='trace-received').length},
    inspectorSelfThrottleReasons: Object.entries(selfThrottle.reduce((acc,e)=>{ const k=e.reason||'unknown'; acc[k]=(acc[k]||0)+1; return acc; },{})).sort((a,b)=>b[1]-a[1]).map(([reason,count])=>({reason,count})),
    aggregatedThirdPartyResourceRequests: resourceSummaries.reduce((n,e)=>n+(Number(e.requests)||0),0),
    aggregatedWorkerResourceRequests: workerResourceSummaries.reduce((n,e)=>n+(Number(e.requests)||0),0),
    workerResourceSummaryEvents: workerResourceSummaries.length,
    resourceTimingProactiveClears: resourceMaintenance.length ? Math.max(...resourceMaintenance.map(e=>Number(e.proactiveClears)||0)) : 0,
    aggregatedTrackerErrors: trackerErrorSummaries.reduce((n,e)=>n+(Number(e.occurrences)||0),0),
    observerCallbacks: domBatches.reduce((n,e)=>n+(e.stats?.observerCallbacks || 0),0),
    observerOptimization,
    toolkitObserver:toolkitObserverReport(domBatches),
    observerReplyTextChecksCoalesced: observerOptimization.replyTextChecksCoalesced,
    observerFastSnapshotCacheHits: observerOptimization.fastSnapshotCacheHits,
    observerHiddenReplyCheckPassesSkipped:observerOptimization.hiddenReplyCheckPassesSkipped, observerFastPatternCacheHits:observerOptimization.fastPatternCacheHits,
    observerBudgetSkippedMutationRecords: domBatches.reduce((n,e)=>n+(e.stats?.budgetSkippedMutationRecords || 0),0),
    observerBudgetExceededCallbacks: domBatches.reduce((n,e)=>n+(e.stats?.budgetExceededCallbacks || 0),0),
    observerRecordLimitCallbacks: domBatches.reduce((n,e)=>n+(e.stats?.recordLimitCallbacks || 0),0),
    observerFastModeCallbacks: domBatches.reduce((n,e)=>n+(e.stats?.fastModeCallbacks || 0),0),
    observerFastModeMutations: domBatches.reduce((n,e)=>n+(e.stats?.fastModeMutations || 0),0),
    observerFastModeReasons: Object.entries(fastReasonCounts).sort((a,b)=>b[1]-a[1]).slice(0,8).map(([value,count])=>({value,count})),
    maxObserverCallbackMs: Math.round(maxFinite(domBatches, e => e.stats?.maxObserverCallbackMs || 0)*1000)/1000,
    observerCallbacksOver16ms: domBatches.reduce((n,e)=>n+(e.stats?.observerCallbacksOver16ms || 0),0),
    observerCallbacksOver50ms: domBatches.reduce((n,e)=>n+(e.stats?.observerCallbacksOver50ms || 0),0),
    inspectorObserverMs: Math.round(domBatches.reduce((n,e)=>n+(e.stats?.inspectorObserverMs || 0),0)*1000)/1000,
    inspectorObserverWallMs: Math.round(domBatches.reduce((n,e)=>n+(e.stats?.inspectorObserverWallMs ?? e.stats?.inspectorObserverMs ?? 0),0)*1000)/1000,
    observerTimingContaminatedCallbacks: domBatches.reduce((n,e)=>n+(e.stats?.observerTimingContaminatedCallbacks || 0),0),
    observerTimingContaminatedWallMs: Math.round(domBatches.reduce((n,e)=>n+(e.stats?.observerTimingContaminatedWallMs || 0),0)*1000)/1000,
    staleGenerationFollowupsSkipped: events.filter(e=>e.type==='performance'&&e.subtype==='generation-followup-skipped-late').length,
    inspectorFlushMs: Math.round(domBatches.reduce((n,e)=>n+(e.stats?.inspectorFlushMs || 0),0)*1000)/1000,
    maxObserverBatchMs: Math.round(maxFinite(domBatches, e => e.stats?.inspectorObserverMs || 0)*1000)/1000,
    maxObserverWallBatchMs: Math.round(maxFinite(domBatches, e => e.stats?.inspectorObserverWallMs ?? e.stats?.inspectorObserverMs ?? 0)*1000)/1000,
    observerBatchesOver16ms: domBatches.filter(e => (e.stats?.inspectorObserverMs || 0) >= 16).length,
    observerBatchesOver50ms: domBatches.filter(e => (e.stats?.inspectorObserverMs || 0) >= 50).length,
    avgObserverCallbackMs: (() => {
      const callbacks = domBatches.reduce((n,e)=>n+(e.stats?.observerCallbacks || 0),0);
      const ms = domBatches.reduce((n,e)=>n+(e.stats?.inspectorObserverMs || 0),0);
      return callbacks ? Math.round((ms/callbacks)*1000)/1000 : 0;
    })()
  };
}

function normalizedQolIdentity(e) {
  if (!e || typeof e !== 'object') return { version:null, build:null, revision:null, protocol:null, sessionId:null };
  const q = e.qolIdentity && typeof e.qolIdentity === 'object' ? e.qolIdentity : {};
  const p = e.payload && typeof e.payload === 'object' ? e.payload : {};
  return {
    version: String(e.qolVersion ?? p.qolVersion ?? q.version ?? '').trim() || null,
    build: String(e.qolBuild ?? p.qolBuild ?? q.build ?? '').trim() || null,
    revision: String(e.qolRevision ?? p.qolRevision ?? q.revision ?? '').trim() || null,
    protocol: String(e.traceProtocol ?? p.protocolVersion ?? q.protocol ?? '').trim() || null,
    sessionId: String(e.qolSessionId ?? p.qolSessionId ?? '').trim() || null
  };
}

function compareVersionStrings(a, b) {
  const pa=String(a||'').split(/[^0-9]+/).filter(Boolean).map(Number);
  const pb=String(b||'').split(/[^0-9]+/).filter(Boolean).map(Number);
  const n=Math.max(pa.length,pb.length);
  for(let i=0;i<n;i++){const da=pa[i]||0,db=pb[i]||0;if(da!==db)return da-db;}
  return String(a||'').localeCompare(String(b||''));
}

function buildVersionDiagnostics(events,sharedVersionContext=null) {
  const qolByVersion = new Map();
  const versionContext=sharedVersionContext||SCI_REPORT.qolVersionContext(events);
  const qEvents = events.filter(e => SCI_REPORT.directQolVersion(e).state==='explicit');
  for (const e of qEvents.slice().sort((a,b)=>(a.ts||0)-(b.ts||0))) {
    const identity = normalizedQolIdentity(e);
    const version = SCI_REPORT.directQolVersion(e).version;
    if (!version) continue;
    const x = qolByVersion.get(version) || { version, events: 0, pageIds: new Set(), firstTs: e.ts || 0, lastTs: e.ts || 0, builds: new Set(), revisions: new Set() };
    x.events++; if (e.pageId) x.pageIds.add(e.pageId); if (identity.build) x.builds.add(identity.build); if (identity.revision) x.revisions.add(identity.revision);
    x.firstTs = Math.min(x.firstTs, e.ts || x.firstTs); x.lastTs = Math.max(x.lastTs, e.ts || x.lastTs);
    qolByVersion.set(version, x);
  }
  const qolVersions = [...qolByVersion.values()].sort((a,b)=>compareVersionStrings(a.version,b.version) || a.firstTs-b.firstTs).map(x => ({ version: x.version, events: x.events, pages: x.pageIds.size, firstTs: x.firstTs, lastTs: x.lastTs, builds:[...x.builds], revisions:[...x.revisions] }));

  const inspectorByVersion = new Map();
  for (const e of events) {
    if (e.type !== 'lifecycle' || e.subtype !== 'page-start' || !e.inspectorVersion) continue;
    const version = String(e.inspectorVersion);
    const x = inspectorByVersion.get(version) || { version, pageStarts: 0, firstTs: e.ts || 0, lastTs: e.ts || 0 };
    x.pageStarts++; x.firstTs = Math.min(x.firstTs, e.ts || x.firstTs); x.lastTs = Math.max(x.lastTs, e.ts || x.lastTs);
    inspectorByVersion.set(version, x);
  }
  const inspectorVersions = [...inspectorByVersion.values()].sort((a,b)=>a.firstTs-b.firstTs);

  const byVersion = new Map();
  const bucket = version => {
    const key = version || 'unknown';
    if (!byVersion.has(key)) byVersion.set(key, { version: key, pageStarts: 0, domBatches: 0, totalMutations: 0, qolRelated: 0, noOp: 0, longTasks: 0, longTaskMs: 0, longAnimationFrames: 0, loafBlockingMs: 0 });
    return byVersion.get(key);
  };
  for (const e of events) {
    if(!(e.type==='lifecycle'&&e.subtype==='page-start'||e.type==='dom'&&e.subtype==='mutation-batch'||e.type==='performance'&&['long-task','long-animation-frame'].includes(e.subtype)))continue;
    const resolved=versionContext.resolve(e),x=bucket(resolved.version);
    x.explicitVersionRows=(x.explicitVersionRows||0)+(resolved.basis==='explicit'?1:0);
    x.documentContextRows=(x.documentContextRows||0)+(resolved.basis==='single-version-document-context'?1:0);
    x.unknownVersionRows=(x.unknownVersionRows||0)+(resolved.version===null?1:0);
    if (e.type === 'lifecycle' && e.subtype === 'page-start') x.pageStarts++;
    if (e.type === 'dom' && e.subtype === 'mutation-batch') {
      const st = e.stats || {}; x.domBatches++; x.totalMutations += st.totalMutations || 0; x.qolRelated += st.qolRelated || 0; x.noOp += st.noOp || 0;
    }
    if (e.type === 'performance' && e.subtype === 'long-task') { x.longTasks++; x.longTaskMs += e.durationMs || 0; }
    if (e.type === 'performance' && e.subtype === 'long-animation-frame') { x.longAnimationFrames++; x.loafBlockingMs += e.blockingDurationMs || 0; }
  }
  const performanceByQolVersion = [...byVersion.values()].sort((a,b) => {
    const ai = qolVersions.findIndex(x=>x.version===a.version), bi = qolVersions.findIndex(x=>x.version===b.version); return ai-bi;
  }).map(x => ({ ...x, longTaskMs: Math.round(x.longTaskMs*10)/10, loafBlockingMs: Math.round(x.loafBlockingMs*10)/10, noOpPct: x.totalMutations ? Math.round((x.noOp/x.totalMutations)*1000)/10 : 0, qolRelatedPct: x.totalMutations ? Math.round((x.qolRelated/x.totalMutations)*1000)/10 : 0 }));

  let overlap = null;
  if (qolVersions.length > 1) {
    const newest = qolVersions[qolVersions.length - 1];
    const older = new Set(qolVersions.slice(0,-1).map(x=>x.version));
    const oldAfter = qEvents.filter(e => older.has(SCI_REPORT.directQolVersion(e).version || '') && (e.ts || 0) >= newest.firstTs);
    if (oldAfter.length) {
      const lastOldTs = Math.max(...oldAfter.map(e=>e.ts||0));
      overlap = { newestVersion: newest.version, firstNewestTs: newest.firstTs, lastOlderTs: lastOldTs, durationMs: Math.max(0,lastOldTs-newest.firstTs), olderVersions: [...older], olderTelemetryEventsAfterNewest: oldAfter.length };
    }
  }
  return { qolVersions, inspectorVersions, performanceByQolVersion, mixedQolVersionOverlap: overlap, qolRuntimeVersionCoverage:versionContext.report };
}

function compactInteractionState(i) {
  if (!i || typeof i !== 'object') return undefined;
  const out = {};
  if (typeof i.visibilityState === 'string') out.visibilityState = i.visibilityState;
  if (typeof i.hidden === 'boolean') out.hidden = i.hidden;
  if (typeof i.windowFocused === 'boolean') out.windowFocused = i.windowFocused;
  if (typeof i.documentHasFocus === 'boolean') out.documentHasFocus = i.documentHasFocus;
  if (typeof i.userIdle === 'boolean') out.userIdle = i.userIdle;
  if (Number.isFinite(i.idleForMs)) out.idleForMs = i.idleForMs;
  return Object.keys(out).length ? out : undefined;
}
function compactAttribution(a) {
  if (!a || typeof a !== 'object') return undefined;
  const out = {};
  for (const key of ['source','confidence','triggerSource','executor','observedBy','reason']) if (a[key] != null) out[key] = a[key];
  return Object.keys(out).length ? out : undefined;
}
function decorateCompactProjection(e, out) {
  if(e.type==='qol'||e.type==='error'){const m=SCI_SCANNER.mobileReport([e]);if(Object.keys(m.counts).length)out.mobileRecoveryEvidence=m;}
  if(SCIRuntimeVersion.content(e)){out.recordingProducerVersion=e.recordingProducerVersion;out.recordingProducerBuild=e.recordingProducerBuild;}
  const interaction = compactInteractionState(e.interaction);
  const attribution = compactAttribution(e.attribution);
  const qi = normalizedQolIdentity(e);
  const qv=SCI_REPORT.directQolVersion(e);if(qv.state!=='missing')out.qolVersionEvidence=qv;
  if(e.type==='qol'&&e.subtype==='storage')out.storageForwardingTabEvidence=SCI_REPORT.storageForwardingScope(e);
  if (interaction) out.interaction = interaction;
  if (attribution) out.attribution = attribution;
  if (qi.version || qi.build || qi.revision || qi.protocol) out.qolIdentity = { version:qi.version, build:qi.build, revision:qi.revision, protocol:qi.protocol };
  return out;
}

// Keep numeric routine-summary rows for full-history diagnostics. Raw QoL payloads
// are not copied into this compact projection: only fixed, bounded structural
// labels and counts. This restores aggregate totals without retaining chat text,
// URLs, credentials, worker IDs or arbitrary operation metadata.
function compactQolAggregatePayload(payload) {
  if (!payload || typeof payload !== 'object') return undefined;
  const rows = Array.isArray(payload.rows) ? payload.rows.slice(0, 250) : [];
  const clean = [];
  for (const row of rows) {
    if (!row || typeof row !== 'object') continue;
    const count = Number(row.count);
    if (!Number.isSafeInteger(count) || count <= 0 || count > 10000000) continue;
    const type = safeQolAttributionLabel(row.type) || 'other';
    const feature = safeQolAttributionLabel(row.feature) || 'qol';
    // Operation names can contain more than three words. Keep safe static
    // labels; never propagate endpoints, URLs, identifiers or user text.
    const rawName = typeof row.name === 'string' ? row.name.trim().toLowerCase() : '';
    const name = rawName.length <= 100 &&
      /^[a-z][a-z0-9_.:-]*(?: [a-z][a-z0-9_.:-]*){0,7}$/.test(rawName) &&
      !/(?:^|[._:-])(?:[a-f0-9]{16,}|[0-9]{8,}|auth|secret|token|password|sessionid|userid|chatid|botid)(?:$|[._:-])/.test(rawName)
      ? rawName : 'event';
    const item = {type:type.slice(0,80), feature:feature.slice(0,80), name:name.slice(0,100), count};
    const total = Number(row.wallMsTotal);
    if (Number.isFinite(total) && total >= 0 && total <= 864000000) item.wallMsTotal = total;
    clean.push(item);
  }
  const result = { rows: clean };
  const coalesced = Number(payload.coalescedTotal);
  if (Number.isSafeInteger(coalesced) && coalesced >= 0) result.coalescedTotal = coalesced;
  return result;
}

// Settings events are forwarded by QoL, not measured inside the Options page.
// Keep only bounded structural fields in the full-history projection.
const QOL_OPTIONS_STORAGE_KEYS = new Set([
  'settings','blockedBots','notInterestedBots','favoriteBots','laterBots','openedChats','openedChatMeta',
  'favoriteCreators','followedCreators','creatorBotWatchV1','recentlySeenBots','botOrganization',
  'botAvailability','botArchive','botUnavailableRecoveryV1','botStatusIgnoredIdsV1',
  'botStatusPausedQueueV1','botStatusPausedStaleQueueV1','botStatusLastRunFeedbackV1','botStatusLastRateV1',
  'dsPerformanceBaselineV1','dsBotStatusArchiveUploadStateV1','dsBotStatusArchiveSubmissionStateV1',
  'dsArchivePublicContributionEnabledV1','dsFirstRunSetupPendingV1','dsFirstRunSetupCompletedV1',
  'dsFirstRunOptInDefaultsAppliedV1','quickDislikeHistoryV1','quickDislikeBulkStateV1',
  'quickLessLikeHistoryV1','quickLessLikeBulkStateV1','personas','savedPersonas','oocTemplates','generationProfiles'
]);
function compactQolOptionsPayload(e) {
  if (e?.type !== 'qol' || !/^options-[a-z0-9-]{1,64}$/.test(e.feature || '') || e.subtype === 'trace-aggregate') return undefined;
  const p = e.payload && typeof e.payload === 'object' ? e.payload : {};
  const out = {};
  const number = (key, max = 864000000) => {
    const v = p[key];
    if (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= max) out[key] = v;
  };
  for (const key of ['durationMs','largeStoreWallMs','chromeCallbackWallMs','activeMs','synchronousCallMs','queueDelayMs','yieldMs','indexMs','renderMs','commitMs','timeToInteractiveMs']) number(key);
  for (const key of ['keyCount','largeKeyCount','pages','records','total','shown','matching','archiveRecords','availabilityRecords','otherKeyCount']) number(key, 100000000);
  if (typeof p.manager === 'string' && /^(?:deleted-recovery|saved-copies|bot-availability|bot-status|saved-bots-hub|favorite|later|opened|blocked|not-interested|saved:\d{1,3})$/.test(p.manager)) out.manager = p.manager;
  const key = p.key || e.storageKey || p.storageKey;
  if (QOL_OPTIONS_STORAGE_KEYS.has(key)) out.key = key;
  if (Array.isArray(p.keys)) {
    const keys = p.keys.slice(0,64);
    out.keys = [...new Set(keys.filter(k => QOL_OPTIONS_STORAGE_KEYS.has(k)))];
    out.otherKeyCount = Math.max(out.otherKeyCount || 0, (out.keyCount ?? p.keys.length) - out.keys.length);
  }
  return out;
}
function buildQolOptionsDiagnostics(events) {
  const groups = new Map(), examples = {storage:[], paging:[], render:[], other:[]};
  let observed = 0, timed = 0;
  for (const e of events) {
    const p = compactQolOptionsPayload(e);
    if (!p) continue;
    observed++;
    const durationMs = e.durationMs ?? p.durationMs;
    if (typeof durationMs !== 'number' || !Number.isFinite(durationMs) || durationMs < 0 || durationMs > 864000000) continue;
    timed++;
    const subtype = safeQolAttributionLabel(e.subtype) || 'other';
    const kind = e.feature === 'options-storage' ? (subtype === 'read-large-paged' ? 'paging' : 'storage') : /render/.test(subtype) ? 'render' : 'other';
    const reportedVersion = normalizedQolIdentity(e).version;
    const version = /^\d{1,4}\.\d{1,4}\.\d{1,4}(?:[-+][a-z0-9.-]{1,24})?$/i.test(reportedVersion || '') ? reportedVersion : 'not reported';
    const row = {ts:eventTs(e),kind,feature:safeQolAttributionLabel(e.feature) || 'options',subtype,version,...p,durationMs};
    const label = p.manager || p.key || (p.keys?.length ? p.keys.join(', ') : null) || subtype;
    const key = JSON.stringify([version,kind,row.feature,subtype,label,p.otherKeyCount || 0]);
    let g = groups.get(key);
    if (!g) { g = {version,kind,feature:row.feature,subtype,label,otherKeyCount:p.otherKeyCount || 0,count:0,maxMs:0,slow200:0,slow1000:0}; groups.set(key,g); }
    g.count++; g.maxMs=Math.max(g.maxMs,durationMs); if(durationMs>=200)g.slow200++; if(durationMs>=1000)g.slow1000++;
    if(durationMs>=50) {
      const list=examples[kind]; list.push(row); list.sort((a,b)=>b.durationMs-a.durationMs); if(list.length>12)list.pop();
    }
  }
  return {observed,timed,groups:[...groups.values()].sort((a,b)=>b.maxMs-a.maxMs).slice(0,30),slowExamples:examples,
    interpretation:'Forwarded QoL Settings telemetry only. Versions are reported per event or left unknown; relay tab identity is not a Settings startup measurement. Storage callback wait, paged reads and render wall times are separate observations; overlapping parent reads and child paging must not be added. Missing timings are not zero, and elapsed time is not CPU time.'};
}
// Report only retained top-document shift observations. This is not full-page
// Web Vitals CLS: earlier entries, iframe shifts, recording gaps and pruned
// evidence are outside the scope of this collector.
function buildLayoutShiftDiagnostics(events) {
  const scopes = new Map();
  let invalidBatches=0;
  const pageEvents=new Map();for(const e of events){if(!e.pageId)continue;const a=pageEvents.get(e.pageId)||[];a.push(e);pageEvents.set(e.pageId,a);}for(const a of pageEvents.values())a.sort((a,b)=>eventTs(a)-eventTs(b));
  for (const e of events) {
    if (e.type !== 'performance' || !['layout-shift-capability','layout-shift-batch'].includes(e.subtype)) continue;
    if (!e.pageId || !Number.isSafeInteger(e.layoutEpoch) || e.layoutEpoch < 1) {invalidBatches++; continue;}
    const key=JSON.stringify([e.pageId,e.layoutEpoch]);
    let row=scopes.get(key);
    if (!row) {row={pageId:e.pageId,layoutEpoch:e.layoutEpoch,capability:'not-observed',entries:[],omittedEntries:0,browserDropReports:0,maxBrowserReportedDrops:null};scopes.set(key,row);}
    if (e.subtype==='layout-shift-capability') {
      if (['active','unsupported','observer-failed'].includes(e.status)) row.capability=e.status;
      continue;
    }
    const entries=Array.isArray(e.entries)?e.entries:[];
    for (const v of entries) {
      if (Number.isFinite(v?.startTimeMs)&&v.startTimeMs>=0&&Number.isFinite(v.shiftValue)&&v.shiftValue>=0&&typeof v.hadRecentInput==='boolean') row.entries.push({...v,receiptTs:eventTs(e),pageUrl:e.pageUrl||e.url});
      else row.omittedEntries++;
    }
    if (Number.isSafeInteger(e.omittedEntries)&&e.omittedEntries>=0) row.omittedEntries+=e.omittedEntries;
    if (Number.isSafeInteger(e.browserReportedDrops)&&e.browserReportedDrops>=0) {
      row.browserDropReports++;
      row.maxBrowserReportedDrops=Math.max(row.maxBrowserReportedDrops??0,e.browserReportedDrops);
    }
  }
  let retainedEntries=0, excludedRecentInput=0, omittedEntries=0, maxObservedWindow=null;
  const rows=[];
  const capabilities={active:0,unsupported:0,'observer-failed':0,'not-observed':0};
  for (const row of scopes.values()) {
    capabilities[row.capability]++;
    const sorted=row.entries.sort((a,b)=>a.startTimeMs-b.startTimeMs);
    let first=null,last=null,sum=0,max=null,excluded=0,windowEntries=[],largest=[];
    for (const e of sorted) {
      if(e.hadRecentInput){excluded++;continue;}
      if(first===null||e.startTimeMs-last>=1000||e.startTimeMs-first>=5000){first=e.startTimeMs;sum=0;windowEntries=[];}
      sum+=e.shiftValue; last=e.startTimeMs;windowEntries.push(e);if(max===null||sum>max){max=sum;largest=windowEntries.slice();}
    }
    retainedEntries+=sorted.length;excludedRecentInput+=excluded;omittedEntries+=row.omittedEntries;
    if(max!==null)maxObservedWindow=Math.max(maxObservedWindow??0,max);
    const {entries,...rest}=row;
    let context=null;
    if(largest.length){const absolute=largest.every(e=>Number.isFinite(e.entryStartTs)&&e.entryStartTs>0);
      const t=largest.map(e=>absolute?e.entryStartTs:e.receiptTs).filter(v=>v>0);
      if(t.length){const start=t.reduce((a,b)=>Math.min(a,b),Infinity),end=t.reduce((a,b)=>Math.max(a,b),-Infinity),near=rangeForSorted(pageEvents.get(row.pageId)||[],start-2000,end+2000);
        const features={};for(const e of near){if(e.type!=='qol')continue;const k=safeQolAttributionLabel(e.feature)||'other';features[k]=(features[k]||0)+1;}
        context={startTs:start,endTs:end,timingBasis:absolute?'entry-start':'batch-receipt-only',route:routeLabel(largest[0].pageUrl||''),nearbyQolFeatures:Object.entries(features).sort((a,b)=>b[1]-a[1]).slice(0,8).map(([feature,count])=>({feature,count})),nearbyLongTasks:near.filter(e=>e.type==='performance'&&e.subtype==='long-task').length,nearbyVisibilityChanges:near.filter(e=>e.type==='lifecycle'&&e.subtype==='visibility-change').length,note:'Nearby retained observations within ±2s; no causal attribution. Legacy batch receipt may be delayed.'};}
    }
    rows.push({...rest,retainedEntries:sorted.length,excludedRecentInput:excluded,maxObservedWindow:max,largestWindowContext:context});
  }
  return {captureScopes:scopes.size,capabilities,retainedEntries,excludedRecentInput,omittedEntries,invalidBatches,maxObservedWindow,
    largestObservedWindows:rows.sort((a,b)=>(b.maxObservedWindow??-1)-(a.maxObservedWindow??-1)).slice(0,30),
    scope:'retained top-document observations per capture interval; excludes recent-input shifts; not full-page CLS',
    note:'No retained shift entries is not proof of zero shifts. Browser support, sampling, recording gaps, iframe exclusion and retention limit coverage. Browser drop reports are not summed because their counter scope may vary.'};
}

function toolkitObserverProjection(x){
  if(!x||typeof x!=='object')return null;
  const out={};for(const key of ['callbacks','mutationCalls','candidateWallMs','inspectionCalls','inspectionWallMs','skippedCandidates']){const v=x[key];if(typeof v!=='number'||!Number.isFinite(v)||v<0||v>1e12||(!key.endsWith('Ms')&&!Number.isSafeInteger(v)))return null;out[key]=v;}return out;
}
function toolkitObserverReport(batches){
  const groups=new Map();let sampledBatches=0;
  for(const e of batches){const p=toolkitObserverProjection(e.stats?.toolkitObserver);if(!p||!p.callbacks)continue;sampledBatches++;const version=SCIRuntimeVersion.content(e)||'unknown';const visibility=e.interaction?.visibilityState==='hidden'?'hidden':e.interaction?.visibilityState==='visible'?'visible':'unknown';const key=version+'|'+visibility;const row=groups.get(key)||{version,visibility,batches:0,callbacks:0,mutationCalls:0,candidateWallMs:0,inspectionCalls:0,inspectionWallMs:0,skippedCandidates:0};row.batches++;for(const k of Object.keys(p))row[k]+=p[k];groups.set(key,row);}
  return {sampledBatches,groups:[...groups.values()].map(r=>({...r,candidateWallMs:Math.round(r.candidateWallMs*1000)/1000,inspectionWallMs:Math.round(r.inspectionWallMs*1000)/1000})),note:'Nested mutation callback wall-time only; visibility is sampled at batch flush, not each callback. Includes timing overhead/scheduling, not CPU; not added to observer totals. Initial seed and generation follow-up inspections are outside these counters. Legacy batches lack measurements.'};
}
function compactVersionProjection(e) {
  const out=compactVersionProjectionInner(e);
  if(out) for(const kind of ['recording','bridge','receiver']){
    const v=e[kind+'ProducerVersion'],b=e[kind+'ProducerBuild'],source=kind==='recording'?'content':kind;
    if(SCIRuntimeVersion.valid(v)&&[1,2].some(n=>b===`sci-${source}-${v}-source-v${n}`)){out[kind+'ProducerVersion']=v;out[kind+'ProducerBuild']=b;}
  }
  if(out&&SCIRuntimeVersion.valid(e.installedVersionAtReceipt))out.installedVersionAtReceipt=e.installedVersionAtReceipt;
  return out;
}
function compactVersionProjectionInner(e) {

  if(SCI_SCANNER.isEvent(e))return decorateCompactProjection(e,SCI_SCANNER.safeEvent({type:e.type,subtype:e.subtype,feature:e.feature,id:e.id,ts:e.ts,sourceTs:e.sourceTs,receivedAt:e.receivedAt,pageId:e.pageId,tabId:e.tabId,pageUrl:e.pageUrl,traceSeq:e.traceSeq,qolTraceGroup:e.qolTraceGroup,traceProtocol:e.traceProtocol,qolVersion:e.qolVersion,recordingProducerVersion:e.recordingProducerVersion,recordingProducerBuild:e.recordingProducerBuild,payload:SCI_SCANNER.payload(e)}));
  if(e.type==='counter-maintenance')return SCI_MAINTENANCE.retainedProjection(e,true)||{type:'counter-maintenance',subtype:'invalid',ts:Number.isSafeInteger(e.ts)?e.ts:null};
  const evidence=SCI_REPORT.project(e);if(evidence)return evidence;
  if(e.type==='dom'&&['native-navigation-click','native-navigation-result'].includes(e.subtype))return nativeNavigationProjection(e);
  if (e.type==='performance' && ['layout-shift-capability','layout-shift-batch'].includes(e.subtype)) return {type:e.type,subtype:e.subtype,ts:e.ts,pageId:e.pageId,pageUrl:e.pageUrl||e.url,layoutEpoch:e.layoutEpoch,status:e.status,entries:e.entries,observedEntries:e.observedEntries,omittedEntries:e.omittedEntries,browserReportedDrops:e.browserReportedDrops};
  if(e.type==='research')return researchProjection(e);
  if (e.type === 'qol') {const coordination=SCI_REPORT.coordinationSample(e),lifecycle=SCI_REPORT.lifecycleSample(e),yieldTiming=SCI_REPORT.yieldEvidence(e),syncMetrics=SCI_REPORT.syncMetricSample(e),chatExportEvidence=SCI_REPORT.chatExportSample(e),operationTiming=SCI_REPORT.operationTimingSample(e),toolkitQolGenerationEvidence=SCIToolkitStats.qolGeneration(e);return decorateCompactProjection(e, {
    type:e.type, subtype:e.subtype, ts:e.ts, id:Number.isSafeInteger(e.id)&&e.id>0?e.id:undefined, featureCompatibility:SCI_DIAG.featureCompatibility(e), sourceTs:e.sourceTs, receivedAt:e.receivedAt, pageId:e.pageId, tabId:e.tabId, pageUrl:e.pageUrl||e.url,
    qolVersion:e.qolVersion, qolBuild:e.qolBuild, qolSessionId:e.qolSessionId, traceSessionId:e.traceSessionId, qolTraceGroup:e.qolTraceGroup, qolPageGroup:e.qolPageGroup, traceProtocol:e.traceProtocol,
    traceSeq:e.traceSeq, traceSequenceGapBefore:e.traceSequenceGapBefore, traceBatchIndex:e.traceBatchIndex, traceBatchSize:e.traceBatchSize, transport:e.transport,
    feature:e.feature, module:e.module, category:e.category, operation:e.operation, operationId:e.operationId, parentOperationId:e.parentOperationId,
    workerSessionId:e.workerSessionId, workerGroup:e.workerGroup, requestId:e.requestId, requestFingerprint:e.requestFingerprint, requestedUrl:e.requestedUrl,
    monoMs:e.monoMs, durationMs:e.durationMs, queueDelayMs:e.queueDelayMs, lane:e.lane, priority:e.priority, outcome:e.outcome, status:e.status,
    storageKey:e.storageKey, storageBackend:e.storageBackend, approxBytes:e.approxBytes, records:e.records, settingName:e.settingName,
    counts:e.counts, meta:e.meta,
    ...(toolkitQolGenerationEvidence?{toolkitQolGenerationEvidence}:{}),
    ...(e.subtype==='metrics'?{qolSyncMetricEvidence:syncMetrics}:{}),
    ...(e.subtype==='operation-end'?{qolOperationTimingEvidence:operationTiming}:{}),
    ...(chatExportEvidence?{qolChatExportTerminalEvidence:chatExportEvidence}:{}),
    ...(e.feature==='bot-backup'?{backupHelperEvidence:SCI_REPORT.backupHelperSample(e)}:{}),
    ...(e.feature==='lorebook-import'?{loreImportEvidence:loreImportTerminalProjection(e)}:{}),
    ...(e.feature==='card-filtering'&&e.operation==='hide-cards'&&e.subtype==='operation-end'?{qolCancelReasonEvidence:SCI_REPORT.cancelReasonSample(e)}:{}),
    payload:e.subtype === 'trace-aggregate' ? compactQolAggregatePayload(e.payload) : compactQolOptionsPayload(e) ?? (e.payload && typeof e.payload==='object' ? {
      qolVersion:e.payload.qolVersion, protocolVersion:e.payload.protocolVersion, reason:e.payload.reason, traceLevel:e.payload.traceLevel,
      endpoint:e.payload.endpoint, requestedUrl:e.payload.requestedUrl, durationMs:e.payload.durationMs, status:e.payload.status, ok:e.payload.ok,
      ...(e.subtype==='storage'&&e.payload.phase==='browser-callback-wait'?{phase:'browser-callback-wait'}:{}),
      outcome:e.payload.outcome, counts:e.payload.counts, probeStatus:e.payload.probeStatus, count:e.payload.count, added:e.payload.added, removed:e.payload.removed, updated:e.payload.updated, changed:e.payload.changed, baseline:e.payload.baseline, httpStatus:e.payload.httpStatus, key:e.payload.key, storageKey:e.payload.storageKey, backend:e.payload.backend,
      approxBytes:e.payload.approxBytes, records:e.payload.records, workerType:e.payload.workerType, origin:e.payload.origin, backgroundTs:e.payload.backgroundTs,
      // QoL v0.2.62 reports bookmark-star lifecycle counts without message text or IDs.
      created:e.payload.created, repaired:e.payload.repaired, reused:e.payload.reused,
      waiting:e.payload.waiting, examined:e.payload.examined,
      ...(e.feature==='lorebook-import'?compactLoreJobPayload(e):{}),
      ...(SCI_DIAG.compactFeature(e)||{}),
      ...(SCIGenerationResearch.counters(e)?{counters:{chat:SCIGenerationResearch.counters(e)}}:{}),
      ...(coordination?{startupCoordination:coordination}:{}),
      ...(lifecycle?{lifecycleEvidence:lifecycle}:{}),
      ...(yieldTiming?{explicitYieldEvidence:yieldTiming}:{}),
      ...(SCI_DIAG.compactLookupNetwork(e)||{}),
      ...(e.feature==='generation-quota'?{...(quotaGenerationMetadata(e.payload)||{}),...compactQuotaDiagnosticPayload(e)}:{}),
      ...(e.feature==='quick-dislike'?{elapsedMs:e.payload.elapsedMs,backgroundSeq:e.payload.backgroundSeq,backgroundTs:e.payload.backgroundTs,source:e.payload.source==='background'?'background':undefined,tabId:Number.isSafeInteger(e.payload.tabId)&&e.payload.tabId>=0?e.payload.tabId:undefined}:{}),
      ...(e.feature==='research-export'?{...compactResearchRunPayload(e),operation:e.payload.operation}:{}),
      ...(/^(?:chat-export|chat-export-job|chat-export-manager)$/.test(e.feature||'') ? Object.fromEntries(['pages','expectedCount','rawUniqueCount','duplicateRawRows','missingRawIds','filteredCount','elapsedMs','requestMs','networkMs','retries','authRefreshes','checkpointMs','reusedMessages','newMessages','compressionMs','serializationMs'].filter(k=>typeof e.payload[k]==='number'&&Number.isFinite(e.payload[k])&&e.payload[k]>=0).map(k=>[k,e.payload[k]])) : {})
    } : undefined)
  });}
  if (e.type === 'lifecycle' && e.subtype === 'page-start') return decorateCompactProjection(e, { type:e.type, subtype:e.subtype, ts:e.ts, pageId:e.pageId, tabId:e.tabId, pageRole:e.pageRole||null, qolDislikeHelperProfile:e.qolDislikeHelperProfile, inspectorVersion:e.inspectorVersion, navigationType:['navigate','reload','back_forward','prerender'].includes(e.navigationType)?e.navigationType:null, wasDiscarded:typeof e.wasDiscarded==='boolean'?e.wasDiscarded:undefined, href:e.href, pageUrl:e.pageUrl || e.url });
  if (e.type === 'lifecycle' && e.subtype === 'route-change') return { type:e.type, subtype:e.subtype, ts:e.ts, pageId:e.pageId, tabId:e.tabId, pageRole:e.pageRole||null, pageUrl:e.pageUrl || e.to || e.url, from:e.from, to:e.to };
  if (e.type === 'lifecycle' && ['visibility-change','window-focus','window-blur'].includes(e.subtype)) return {type:e.type,subtype:e.subtype,ts:e.ts,pageId:e.pageId,tabId:e.tabId,visibilityState:e.visibilityState || e.interaction?.visibilityState,pageUrl:e.pageUrl||e.url};
  if (e.type === 'lifecycle' && /^(page-show|page-hide|page-freeze|page-resume|browser-discard-state)$/.test(e.subtype || '')) return decorateCompactProjection(e, { type:e.type, subtype:e.subtype, ts:e.ts, pageId:e.pageId, tabId:e.tabId, pageRole:e.pageRole, persisted:typeof e.persisted==='boolean'?e.persisted:undefined, wasDiscarded:typeof e.wasDiscarded==='boolean'?e.wasDiscarded:undefined, pageUrl:e.pageUrl||e.url, ...(e.deliveryAfterRestore?{deliveryAfterRestore:SCI_REPORT.selfSample(e.deliveryAfterRestore)}:{}), ...(Object.hasOwn(e,'deliveryBeforeDeparture')?{deliveryBeforeDeparture:e.deliveryBeforeDeparture==null?null:SCI_REPORT.departureSample(e)||{invalid:true}}:{}) });
  if (e.type === 'performance' && e.subtype === 'page-pressure') return decorateCompactProjection(e, { type:e.type, subtype:e.subtype, ts:e.ts, pageId:e.pageId, tabId:e.tabId, pageRole:e.pageRole||null, pageUrl:e.pageUrl || e.url, reason:e.reason, inspectorSelfSample:SCI_REPORT.selfSample(e.inspectorSelfSample), generationResearch:SCIGenerationResearch.project(e.generationResearch), pressureSampleMode:e.pressureSampleMode, pressureSamplerVersion:e.pressureSamplerVersion, pressureCacheDecision:e.pressureCacheDecision, cachedMeasurementAgeMs:e.cachedMeasurementAgeMs, relatedRequestId:e.relatedRequestId, generationResponseTs:e.generationResponseTs, backendDurationMs:e.backendDurationMs, actualDelayMs:e.actualDelayMs, coalescedGenerations:e.coalescedGenerations, spikeId:e.spikeId, domElements:e.domElements, mountedMessages:e.mountedMessages, mountedMessageKind:e.mountedMessageKind, jsHeapUsedBytes:e.jsHeapUsedBytes, jsHeapTotalBytes:e.jsHeapTotalBytes, resourceEntries:e.resourceEntries, resourceTimingCapacityHint:e.resourceTimingCapacityHint });
  if (e.type === 'performance' && e.subtype === 'resource-timing-buffer-full') return { type:e.type, subtype:e.subtype, ts:e.ts, pageId:e.pageId, tabId:e.tabId, pageRole:e.pageRole||null, pageUrl:e.pageUrl || e.url, configuredSize:e.configuredSize, resourceEntries:e.resourceEntries, clearAttempted:e.clearAttempted, cleared:e.cleared, clearError:e.clearError, occurrence:e.occurrence, suppressedSinceLast:e.suppressedSinceLast };
  if (e.type === 'dom' && e.subtype === 'mutation-batch') return decorateCompactProjection(e, { loreEditorLegacy:loreEditorLegacySample(e),type:e.type, subtype:e.subtype, ts:e.ts, pageId:e.pageId, tabId:e.tabId, pageRole:e.pageRole||null, pageUrl:e.pageUrl || e.url, stats:{ batchTargetMs:e.stats?.batchTargetMs,batchObservedMs:e.stats?.batchObservedMs,totalMutations:e.stats?.totalMutations||0, qolRelated:e.stats?.qolRelated||0, qolOwned:e.stats?.qolOwned||0, noOp:e.stats?.noOp||0, researchStatusMutations:e.stats?.researchStatusMutations||0, messageNodesAdded:e.stats?.messageNodesAdded||0, messageNodesRemoved:e.stats?.messageNodesRemoved||0, mountedMessages:e.stats?.mountedMessages, observerCallbacks:e.stats?.observerCallbacks, toolkitObserver:toolkitObserverProjection(e.stats?.toolkitObserver), replyTextChecksCoalesced:e.stats?.replyTextChecksCoalesced, fastSnapshotCacheHits:e.stats?.fastSnapshotCacheHits, hiddenReplyCheckPassesSkipped:e.stats?.hiddenReplyCheckPassesSkipped, fastPatternCacheHits:e.stats?.fastPatternCacheHits, inspectorObserverMs:e.stats?.inspectorObserverMs, inspectorObserverWallMs:e.stats?.inspectorObserverWallMs, observerTimingContaminatedCallbacks:e.stats?.observerTimingContaminatedCallbacks||0, observerTimingContaminatedWallMs:e.stats?.observerTimingContaminatedWallMs, inspectorFlushMs:e.stats?.inspectorFlushMs, largeDomMode:e.stats?.largeDomMode===true, fastModeUsed:e.stats?.fastModeUsed===true, fastModeCallbacks:e.stats?.fastModeCallbacks||0, fastModeMutations:e.stats?.fastModeMutations||0, budgetSkippedMutationRecords:e.stats?.budgetSkippedMutationRecords, budgetExceededCallbacks:e.stats?.budgetExceededCallbacks||0, recordLimitCallbacks:e.stats?.recordLimitCallbacks||0, fastModeReasons:(e.stats?.fastModeReasons||[]).slice(0,6), maxObserverCallbackMs:e.stats?.maxObserverCallbackMs||0, observerCallbacksOver16ms:e.stats?.observerCallbacksOver16ms||0, observerCallbacksOver50ms:e.stats?.observerCallbacksOver50ms||0, topPatterns:(e.stats?.topPatterns||[]).slice(0,8) } });
  if (e.type === 'performance' && (e.subtype === 'long-task' || e.subtype === 'long-animation-frame')) return decorateCompactProjection(e, { type:e.type, subtype:e.subtype, ts:e.ts, entryStartTs:e.entryStartTs, entryEndTs:e.entryEndTs, startTimeMs:e.startTimeMs, pageId:e.pageId, tabId:e.tabId, pageRole:e.pageRole||null, durationMs:e.durationMs, blockingDurationMs:e.blockingDurationMs, researchExport:e.researchExport||null, scripts:e.subtype==='long-animation-frame'?(e.scripts||[]).slice(0,8):undefined, inputCorrelation:e.inputCorrelation||null, qolOperationOverlapAtCapture:e.subtype==='long-task'?hasCaptureTimeQolOverlap(e):undefined, attribution:e.attribution||null, pageUrl:e.pageUrl || e.url, url:e.url || e.pageUrl });
  if (e.type === 'performance' && (e.subtype === 'generation-response-dom-signal' || e.subtype === 'generation-reply-text-observed' || e.subtype === 'generation-first-message-dom' || e.subtype === 'auto-lag-spike' || e.subtype === 'generation-followup-skipped-late')) return decorateCompactProjection(e, { type:e.type, subtype:e.subtype, ts:e.ts, pageId:e.pageId, tabId:e.tabId, pageUrl:e.pageUrl || e.url, relatedRequestId:e.relatedRequestId, generationResponseTs:e.generationResponseTs, latencyMs:e.latencyMs, signalKind:e.signalKind, signalConfidence:e.signalConfidence, renderSignalVersion:e.renderSignalVersion,
    phase:e.phase, textChars:e.textChars, hasLayoutBox:e.hasLayoutBox, exactReplyIdMatched:e.exactReplyIdMatched, observation:e.observation, paintConfirmed:e.paintConfirmed, mountedMessagesAtResponse:e.mountedMessagesAtResponse, mountedMessages:e.mountedMessages, mountedDelta:e.mountedDelta, mountedMessageKind:e.mountedMessageKind, generationContentAdded:e.generationContentAdded===true, matchedReplyId:e.matchedReplyId===true, priorMessageReinserted:e.priorMessageReinserted===true, spikeId:e.spikeId, rollingWindowMs:e.rollingWindowMs, rollingLongTaskMs:e.rollingLongTaskMs, longTaskCount:e.longTaskCount, worstLongTaskMs:e.worstLongTaskMs, reason:e.reason, intendedDelayMs:e.intendedDelayMs, actualDelayMs:e.actualDelayMs, latenessMs:e.latenessMs, coalescedCount:e.coalescedCount });
  if (e.type === 'performance' && e.subtype === 'research-export-phase') return {type:e.type,subtype:e.subtype,ts:e.ts,pageId:e.pageId,pageRole:e.pageRole||null,pageUrl:e.pageUrl||e.url,phase:e.phase,previousPhase:e.previousPhase,observation:e.observation};
  if (e.type === 'performance' && e.subtype === 'resource') return decorateCompactProjection(e, { type:e.type, subtype:e.subtype, ts:e.ts, pageId:e.pageId, tabId:e.tabId, name:e.name, initiatorType:e.initiatorType, workerRole:e.workerRole, durationMs:e.durationMs, transferSize:e.transferSize, encodedBodySize:e.encodedBodySize||0, thirdParty:e.thirdParty===true });
  if (e.type === 'performance' && e.subtype === 'resource-summary') return { type:e.type, subtype:e.subtype, ts:e.ts, pageId:e.pageId, tabId:e.tabId, thirdParty:e.thirdParty===true, category:['third-party','api-timing','static-or-app'].includes(e.category)?e.category:undefined, host:e.host, endpointGroup:e.endpointGroup, firstAt:e.firstAt, lastAt:e.lastAt, initiatorType:e.initiatorType, requests:e.requests, totalDurationMs:e.totalDurationMs, maxDurationMs:e.maxDurationMs||0, totalTransferSize:e.totalTransferSize };
  if (e.type === 'performance' && e.subtype === 'worker-resource-summary') return { type:e.type, subtype:e.subtype, ts:e.ts, pageId:e.pageId, pageRole:e.pageRole||null, workerRole:e.workerRole, endpointGroup:e.endpointGroup, initiatorType:e.initiatorType, requests:e.requests||0, totalDurationMs:e.totalDurationMs||0, avgDurationMs:e.avgDurationMs||0, medianDurationMs:e.medianDurationMs||0, p95DurationMs:e.p95DurationMs||0, maxDurationMs:e.maxDurationMs||0, over500ms:e.over500ms||0, over1000ms:e.over1000ms||0, totalTransferSize:e.totalTransferSize||0, firstAt:e.firstAt, lastAt:e.lastAt };
  if (e.type === 'performance' && e.subtype === 'resource-timing-maintenance') return { type:e.type, subtype:e.subtype, ts:e.ts, pageId:e.pageId, configuredSize:e.configuredSize, threshold:e.threshold, proactiveClears:e.proactiveClears||0 };
  if (e.type === 'performance' && e.subtype === 'worker-capture-profile') return { type:e.type, subtype:e.subtype, ts:e.ts, pageId:e.pageId, pageRole:e.pageRole||null, workerRole:e.workerRole, domObserver:e.domObserver, resourceTiming:e.resourceTiming };
  if (e.type === 'performance' && e.subtype === 'generation-dom-match-result') return {type:e.type,subtype:e.subtype,ts:e.ts,pageId:e.pageId,tabId:e.tabId,relatedRequestId:e.relatedRequestId,generationResponseTs:e.generationResponseTs,status:e.status,reason:e.reason,hasReplyId:e.hasReplyId===true,exactReplyPresentAtResponse:e.exactReplyPresentAtResponse===true,priorDomMutationCount:e.priorDomMutationCount||0,postResponseMessageMutationCount:e.postResponseMessageMutationCount||0,lateCheck:typeof e.lateCheck==='boolean'?e.lateCheck:undefined,intendedDelayMs:e.intendedDelayMs,actualDelayMs:e.actualDelayMs,latenessMs:e.latenessMs,coverageLimited:e.coverageLimited===true,signalConfidence:e.signalConfidence};
  if (e.type === 'performance' && e.subtype === 'scroll-performance-window') return {type:e.type,subtype:e.subtype,ts:e.ts,pageId:e.pageId,pageUrl:e.pageUrl||e.url,scrollBurstId:e.scrollBurstId,trigger:e.trigger,durationMs:e.durationMs,scrollEvents:e.scrollEvents,sampledFrames:e.sampledFrames,framesOver50Ms:e.framesOver50Ms,framesOver100Ms:e.framesOver100Ms,worstFrameGapMs:e.worstFrameGapMs,estimatedMissedFrames:e.estimatedMissedFrames,nearbyLongTasks:e.nearbyLongTasks,nearbyLongTaskMs:e.nearbyLongTaskMs,attribution:e.attribution};
  if (e.type === 'performance' && e.subtype === 'slow-input-event') return {type:e.type,subtype:e.subtype,ts:e.ts,pageId:e.pageId,tabId:e.tabId,pageUrl:e.pageUrl||e.url,eventKind:e.eventKind,durationMs:e.durationMs,inputDelayMs:e.inputDelayMs,processingMs:e.processingMs,entryStartTs:e.entryStartTs,attribution:e.attribution};
  if (e.type === 'performance' && (e.subtype === 'qol-trace-link-status' || e.subtype === 'qol-trace-capture-config')) return {type:e.type,subtype:e.subtype,ts:e.ts,pageId:e.pageId,tabId:e.tabId,status:e.status,enabled:e.enabled,traceLevel:e.traceLevel,handshakes:e.handshakes,received:e.received,lastTraceAgeMs:e.lastTraceAgeMs,handshakeResponses:e.handshakeResponses,qolIdentity:e.qolIdentity,reason:e.reason};
  if (e.type === 'performance' && e.subtype === 'inspector-self-throttle') return { type:e.type, subtype:e.subtype, ts:e.ts, pageId:e.pageId, tabId:e.tabId, reason:e.reason, durationMs:e.durationMs||0, queuedEvents:e.queuedEvents||0, eventsThisSecond:e.eventsThisSecond||0, observerWallMs:e.observerWallMs||0, mutationRecords:e.mutationRecords||0 };
  if (e.type === 'lifecycle' && /^(network-offline|network-online)$/.test(e.subtype || '')) return { type:e.type, subtype:e.subtype, ts:e.ts, pageId:e.pageId, tabId:e.tabId, pageUrl:e.pageUrl||e.url };
  if (e.type === 'storage') return { type:e.type, subtype:e.subtype, ts:e.ts, pageId:e.pageId, tabId:e.tabId, key:e.key, storage:e.storage,
    writes:e.writes, suppressedWrites:e.suppressedWrites, removals:e.removals, uniqueKeys:e.uniqueKeys,
    firstAt:e.firstAt, lastAt:e.lastAt, windowMs:e.windowMs, maxValueLength:e.maxValueLength,
    valueLength:e.valueLength, lastValueLength:e.lastValueLength };
  if (e.type === 'error') return decorateCompactProjection(e, { type:e.type, subtype:e.subtype, ts:e.ts, pageId:e.pageId, message:e.message, reason:e.reason, likelyNonCriticalTracker:e.likelyNonCriticalTracker===true, resourceUrl:e.resourceUrl, trackerHost:e.trackerHost, occurrences:e.occurrences||0, sampleResourceUrl:e.sampleResourceUrl });
  if (e.type === 'marker' || e.type === 'marker-context') return { type:e.type, subtype:e.subtype, ts:e.ts, id:e.id, label:e.label, pageId:e.pageId, pageUrl:e.pageUrl||e.url, captureWindow:e.captureWindow, relatedMarkerTs:e.relatedMarkerTs, recentContext:Array.isArray(e.recentContext)?new Array(e.recentContext.length):undefined };
  if (e.type === 'driver' && QUOTA_RESEARCH_ACTIONS.has(e.subtype)) {const research=safeQuotaResearchMarker(e.quotaResearch,true);return research?{type:'driver',subtype:e.subtype,action:e.subtype,role:'counter',ts:e.ts,pageId:e.pageId,tabId:e.tabId,quotaResearch:research}:null;}
  if (e.type === 'driver') return decorateCompactProjection(e, {
    type:e.type, subtype:e.subtype, ts:e.ts, pageId:e.pageId, tabId:e.tabId, pageUrl:e.pageUrl||e.url, url:e.url||e.pageUrl,
    action:e.action, phase:e.phase, role:e.role, driverPageType:e.driverPageType, driverTarget:e.driverTarget, driverLabel:e.driverLabel,
    driverPath:e.driverPath, driverNumber:e.driverNumber, driverAttempt:e.driverAttempt, driverDurationMs:e.driverDurationMs,
    driverHref:e.driverHref, driverTs:e.driverTs, inspectorProbeVersion:e.inspectorProbeVersion, qolExtensionId:e.qolExtensionId,
    probesSinceLast:e.probesSinceLast, schedulerHeartbeats:e.schedulerHeartbeats, inspectorProbeHeartbeats:e.inspectorProbeHeartbeats,
    firstAt:e.firstAt, lastAt:e.lastAt, recording:e.recording, counterEvidence:e.counterEvidence
  });
  if (e.type === 'network' && (/(?:request|response|error|incomplete)$/.test(e.subtype || '') || e.requestCombined === true)) {
    const out = decorateCompactProjection(e, { type:e.type, subtype:e.subtype, ts:e.ts, id:Number.isSafeInteger(e.id)&&e.id>0?e.id:undefined, responseReceivedAt:e.responseReceivedAt, terminalObservedAt:e.terminalObservedAt, requestStartedAt:e.requestStartedAt, incompleteObservedAt:e.incompleteObservedAt, incompleteReason:e.incompleteReason, pagehideObservedAt:e.pagehideObservedAt, pagehidePersisted:e.pagehidePersisted, documentDepartureAt:e.documentDepartureAt, requestCombined:e.requestCombined===true, requestId:e.requestId, pageId:e.pageId, tabId:e.tabId, pageRole:e.pageRole||null, pageUrl:e.pageUrl, url:e.url, finalUrl:e.finalUrl, requestedUrl:e.requestedUrl, method:e.method, status:e.status, durationMs:e.durationMs||0, responseChars:e.responseChars||0, contentLength:e.contentLength??null, responseFingerprint:e.responseFingerprint, requestFingerprint:e.requestFingerprint, errorCode:e.errorCode, dailyCapEvidence:isKnownDailyMessageLimitEvent(e), authInvalidToken:e.authInvalidToken===true, statusZeroHint:e.statusZeroHint, browserObserver:e.browserObserver===true, eventName:e.subtype==='browser-character-rating-response'?e.eventName:undefined, botId:e.subtype==='browser-character-rating-response'?e.botId:undefined, rating:e.subtype==='browser-character-rating-response'?e.rating:undefined, initiator:e.initiator, networkMeta:e.networkMeta, signals:safeDiagnosticSignals(e.signals).slice(0,30) });
    const tk=SCIToolkitStats.generation(e);if(tk)out.toolkitGenerationEvidence=tk;
    const label = endpointLabel(e);
    const loreWitness=SCI_LORE.nativeLorebookWitness(e);if(loreWitness)out.nativeLorebookEvidence=loreWitness;
    const historical=SCIHistoricalModels.project(e,true);if(historical)out.historicalModelEvidence=historical;
    const ground=SCIHistoricalReport.compactGround(e);if(ground)out.body=ground;
    if (/\/lorebooks(?:\/|$)/i.test(label) && /response$/.test(e.subtype||'')) out.loreObservedRequestStart=loreRequestStart(e);
    const reqBody = requestBodyOf(e);
    if (isQuotaGenerationResponse(e)) {out.quotaHeaders=quotaHeaders(e);Object.assign(out,quotaTierProjection(e));}
    if (Number(e.status) === 429) out.errorCode = quotaErrorCode(e);
    if (/(?:^|\/)chat$/.test(label) && reqBody && typeof reqBody==='object') out.requestBody={ inference_model:reqBody.inference_model??null, inference_settings:reqBody.inference_settings||null, conversation_id:reqBody.conversation_id??null, character_id:reqBody.character_id??null, user_persona_id:SCI_LORE.identity(reqBody.user_persona_id), alt_message_id:reqBody.alt_message_id, continue_chat:reqBody.continue_chat };
    else if (/\/spicychat-prod\/ratings\/?$/i.test(label) && reqBody && typeof reqBody==='object') out.requestBody={ itemId:reqBody.itemId??null, rating:reqBody.rating??null, cascadeCreate:reqBody.cascadeCreate??null };
    if (/(?:^|\/)chat$/.test(label) && /-request$/.test(e.subtype||'') && e.requestCombined!==true && out.requestBody) out.body=out.requestBody;
    if (/\/multi_search\/?$/i.test(label)) {
      if(reqBody?.searches)out.requestBody={searches:reqBody.searches.map(x=>({requestedCharacterIds:x.requestedCharacterIds??null}))};
      if(e.body?.results)out.body={results:e.body.results.map(x=>({found:x.found??null,hits:{count:SCI_NATIVE_SETTINGS.count(x.hits)}}))};
    }
    if (/\/users\/settings\/?$/i.test(label) && e.body?.liked_bots)out.body={liked_bots:{count:SCI_NATIVE_SETTINGS.count(e.body.liked_bots)}};
    if (/\/lorebooks(?:\/|$)/i.test(label) && /response$/.test(e.subtype||'') && e.body && typeof e.body==='object' && !Array.isArray(e.body)) {out.body=loreResearchReadRows(e)||{num_entries:e.body.num_entries??null};out.loreObservedRequestStart=loreRequestStart(e);}
    if (/\/characters\/[^/]+\/messages(?:\/[^/?]+)?$/i.test(label) && /response$/.test(e.subtype||'') && e.body && typeof e.body==='object') out.body={ num_messages:e.body.num_messages??null, messageCount:Array.isArray(e.body.messages)?e.body.messages.length:(e.body.messages?.count??null) };
    else if ((e.status===401 || e.authInvalidToken) && e.body && typeof e.body==='object') out.body={ errorCode:e.body.errorCode??e.body?.error?.code??null, message:e.body.message??e.body.error??null };
    return out;
  }
  return null;
}

// A bounded index reader on browsers implementing IDBIndex.getAllRecords.
// Equal timestamp keys are drained in primary-key order before advancing the
// range. The cursor fallback preserves the old ordering and transaction scope.
function scanExportRows(source, indexed, consume, fail, batchSize=512) {
  const batched = indexed && typeof source.getAllRecords === 'function' && typeof IDBKeyRange !== 'undefined' && typeof indexedDB?.cmp === 'function';
  const handle = (req, next) => { req.onerror=()=>fail(req.error||new Error('Inspector export read failed.')); req.onsuccess=()=>{try{next(req.result);}catch(e){fail(e);}}; };
  const cursor = (range, after, done) => {
    const req=source.openCursor(range);
    handle(req,c=>{if(!c){done();return;}const cmp=after===null?1:indexedDB.cmp(c.primaryKey,after);if(cmp<0&&typeof c.continuePrimaryKey==='function'){try{c.continuePrimaryKey(c.key,after);return;}catch(_){/* compatible cursor fallback */}}if(cmp>0)consume(c.value||{});c.continue();});
  };
  if(!batched){cursor(undefined,null,()=>{});return 'cursor';}
  const page = (range, initial=false) => {
    let req;
    try {req=source.getAllRecords({query:range,count:batchSize+1});}
    catch(e){if(initial){cursor(undefined,null,()=>{});return false;}throw e;}
    handle(req,rows=>{
      if(!Array.isArray(rows)||rows.length>batchSize+1)throw Error('Invalid export batch.');
      for(let i=0;i<Math.min(rows.length,batchSize);i++)consume(rows[i].value||{});
      if(rows.length<=batchSize)return;
      const last=rows[batchSize-1],lookahead=rows[batchSize];
      // A distinct lookahead proves there are no more ties; avoid a cursor request.
      if(indexedDB.cmp(last.key,lookahead.key)<0){page(IDBKeyRange.lowerBound(last.key,true));return;}
      // The index can contain arbitrarily many equal timestamp keys. Drain the
      // remainder, without dropping records or counting the previous batch twice.
      cursor(IDBKeyRange.only(last.key),last.primaryKey,()=>page(IDBKeyRange.lowerBound(last.key,true)));
    });return true;
  };
  return page(undefined,true)?'index-record-batches':'cursor';
}

// Count, project and serialize the exact same retained records from one IDB
// cursor transaction. New writes/pruning cannot cause mismatched export scopes.
async function readExportSnapshot(db, button, pseudonymize) {
  const projected=[], eventParts=[];
  const runtimeEvidence=SCIRuntimeVersion.collector();
  let chunk=[],chunkChars=0;
  const flushChunk=()=>{if(chunk.length){eventParts.push(chunk.join(''));chunk=[];chunkChars=0;}};
  let firstTs=null,lastTs=null,scanned=0,projectionMs=0,sanitizeSerializeMs=0,runtimeEvidenceMs=0,sanitizeMs=0,serializeMs=0,chunkAssemblyMs=0,retentionAccounting=null,readMethod='cursor';
  const started=performance.now();
  await new Promise((resolve,reject)=>{
    const tracked=db.objectStoreNames?.contains(RETENTION_STORE)===true;
    const tx=db.transaction(tracked?[STORE,RETENTION_STORE]:STORE,'readonly');
    if(tracked){const accounting=tx.objectStore(RETENTION_STORE).get('current');accounting.onsuccess=()=>{retentionAccounting=SCI_REPORT.retentionAccounting(accounting.result);};}
    const store=tx.objectStore(STORE);
    const indexed=store.indexNames.contains('ts');
    const source=indexed?store.index('ts'):store;
    let cursorError=null;
    const fail=error=>{cursorError=error;try{tx.abort();}catch(_){reject(error);}};
    readMethod=scanExportRows(source,indexed,e=>{
        const evidenceStart=performance.now();runtimeEvidence.add(e);runtimeEvidenceMs+=performance.now()-evidenceStart;
        if(Number.isFinite(e.ts)){firstTs=firstTs==null?e.ts:Math.min(firstTs,e.ts);lastTs=lastTs==null?e.ts:Math.max(lastTs,e.ts);}
        const t=performance.now();const p=compactVersionProjection(e);if(p)projected.push(p);
        const u=performance.now();projectionMs+=u-t;
        const safe=pseudonymize(sanitizeEventForExport(e,p)),s=performance.now();const json=JSON.stringify(safe),end=performance.now();sanitizeMs+=s-u;serializeMs+=end-s;sanitizeSerializeMs+=end-u;
        chunk.push(scanned?',':'',json);chunkChars+=json.length+1;
        if(chunk.length>=512||chunkChars>=1048576)flushChunk();chunkAssemblyMs+=performance.now()-end;
        scanned++;
        if(button&&scanned%500===0)button.textContent=`Reading ${scanned.toLocaleString()} events…`;
    },fail);
    tx.oncomplete=()=>cursorError?reject(cursorError):resolve();
    tx.onerror=()=>reject(cursorError||tx.error||new Error('Inspector export transaction failed.'));
    tx.onabort=()=>reject(cursorError||tx.error||new Error('Inspector export transaction aborted.'));
  });
  const flushStarted=performance.now();flushChunk();chunkAssemblyMs+=performance.now()-flushStarted;
  const cursorWallMs=performance.now()-started;
  return {projected,eventParts,firstTs,lastTs,scanned,retentionAccounting,runtimeEvidence:runtimeEvidence.finish(chrome.runtime.getManifest().version),timing:{readMethod,cursorWallMs,projectionMs,sanitizeSerializeMs,runtimeEvidenceMs,sanitizeMs,serializeMs,chunkAssemblyMs,readWaitAndUnclassifiedWallMs:Math.max(0,cursorWallMs-projectionMs-sanitizeSerializeMs-runtimeEvidenceMs-chunkAssemblyMs)}};
}

function summarizeExportSnapshot({projected,firstTs,lastTs,scanned:total,retentionLimit=null,retentionAccounting=null,runtimeEvidence=null}) {
  const summary = buildSummary(projected, {firstTs,lastTs,retainedEvents:total,retentionLimit,retentionAccounting,runtimeEvidence,scope:"full-retained-projection"});
  return { eventCount: total, firstTs, lastTs, durationMs: firstTs != null && lastTs != null ? Math.max(0,lastTs-firstTs) : 0, ...summary.versionDiagnostics, quickDislike: summary.quickDislike, recommendationFeedback: summary.recommendationFeedback, nativeCharacterRating:summary.nativeCharacterRating, feedbackTransactionTimeline:summary.feedbackTransactionTimeline, apiEndpointInventory:summary.apiEndpointInventory, nativeMemoryProbe:summary.nativeMemoryProbe, messageBookmarkDiagnostics:summary.messageBookmarkDiagnostics, pageStartupSessions:summary.pageStartupSessions, pageStartupCost:summary.pageStartupCost, pageSessionComparison:summary.pageSessionComparison, lorebookOperations:summary.lorebookOperations, nativeLorebookResearch:summary.nativeLorebookResearch, generationResearch:summary.generationResearch, historicalModelResearch:summary.historicalModelResearch, lorebookImportResearch:summary.lorebookImportResearch, generationQuotaResearch:summary.generationQuotaResearch, chatExportResearch:summary.chatExportResearch, favoritesCoverage:summary.favoritesCoverage, inspectorWorkerActivity:summary.inspectorWorkerActivity, qolTraceAvailability:summary.qolTraceAvailability,     rateLimits:summary.rateLimits, researchExport:summary.researchExport, captureConfidence:summary.captureConfidence, performanceByContext:summary.performanceByContext, domRepetition:summary.domRepetition, messageRemountPressure:summary.messageRemountPressure, diagnosticConsistencyWarnings: summary.diagnosticConsistencyWarnings, listingRefill: summary.listingRefill, captureHealth: summary.captureHealth, scrollAndInput: summary.scrollAndInput, layoutShiftDiagnostics:summary.layoutShiftDiagnostics, longTaskAttribution: summary.longTaskAttribution, generationRender: summary.generationRender, recentPerformance: summary.recentPerformance, pageHotspots: summary.pageHotspots, pagePressureGrowth: summary.pagePressureGrowth, autoLagSpikes: summary.autoLagSpikes.count, summary };
}


function buildAuthRefreshRaceDiagnostics(events, invalidToken401) {
  const requests = events.filter(e=>e.type==='network'&&isNetworkRequestEvent(e)&&/auth\.spicychat\.ai\/oauth2\/token$/i.test(endpointLabel(e)));
  const responses = events.filter(e=>e.type==='network'&&/response$/.test(e.subtype||'')&&/auth\.spicychat\.ai\/oauth2\/token$/i.test(endpointLabel(e))&&e.status>=200&&e.status<300);
  const responseById = new Map(responses.filter(e=>e.requestId).map(e=>[e.requestId,e]));
  const pairs = requests.map(req=>({req:{...req,ts:requestStartTs(req)},res:responseById.get(req.requestId) || (req.requestCombined===true && /response$/.test(req.subtype||'') ? req : null)})).filter(x=>x.res&&Number.isFinite(x.req.ts)&&Number.isFinite(x.res.ts));
  const races=[];
  for(const failure of invalidToken401){
    let best=null;
    for(const pair of pairs){
      if(pair.req.ts>failure.ts || pair.res.ts<failure.ts) continue;
      if(failure.ts-pair.req.ts>30000 || pair.res.ts-failure.ts>30000) continue;
      const samePage = pair.req.pageId && failure.pageId && pair.req.pageId===failure.pageId;
      const score=(samePage?0:100000)+(failure.ts-pair.req.ts)+(pair.res.ts-failure.ts);
      if(!best || score<best.score) best={...pair,score,samePage};
    }
    if(best) races.push({
      failureTs:failure.ts, endpoint:endpointLabel(failure), pageId:failure.pageId||null,
      attribution:failure.attribution?.source||'unknown-mixed', refreshRequestId:best.req.requestId||null,
      refreshStartedBefore401Ms:Math.max(0,failure.ts-best.req.ts), refreshCompletedAfter401Ms:Math.max(0,best.res.ts-failure.ts), samePage:best.samePage
    });
  }
  return { count:races.length, races:races.slice(-20) };
}

function buildRecommendationFeedbackDiagnostics(events, roleIndex = buildPageRoleIndex(events)) {
  const isRatingEndpoint = e => /\/spicychat-prod\/ratings\/?$/i.test(endpointLabel(e));
  const terminalById = new Map();
  for (const e of events) {
    if (e.type !== 'network' || !e.requestId || !isRatingEndpoint(e)) continue;
    if (/response$/.test(e.subtype || '') || /error$/.test(e.subtype || '')) terminalById.set(e.requestId, e);
  }

  function classifyRatingCause(req) {
    const pageUrl = req.pageUrl || req.url || '';
    const worker = roleIndex.roleForEvent(req);
    const a = req.attribution || {};
    if (worker?.role === 'qol-recommendation-worker') {
      return {
        source:'qol', action:worker.kind === 'legacy-quick-dislike' ? 'quick-dislike' : 'qol-negative-rating-unknown-mode',
        confidence:'confirmed', reason:'Recommendation worker is confirmed; Less Like vs Dislike is not distinguishable from the worker URL.',
        workerRole:worker.role, workerKind:worker.kind || null, workerPageId:worker.pageId || null
      };
    }
    if (isRecommendationWorkerPageUrl(pageUrl)) {
      const kind = recommendationWorkerKindFromUrl(pageUrl);
      return { source:'qol', action:kind === 'legacy-quick-dislike' ? 'quick-dislike' : 'qol-negative-rating-unknown-mode', confidence:'confirmed', reason:'Recommendation worker URL marker.', workerRole:'qol-recommendation-worker', workerKind:kind, workerPageId:req.pageId||null };
    }
    if (a.source === 'qol' || a.triggerSource === 'qol') return { source:'qol', action:'qol-negative-rating-unknown-mode', confidence:a.confidence || 'correlated', reason:a.reason || 'Page-level QoL attribution.' };
    if (a.source === 'spicychat-native' || a.triggerSource === 'spicychat-native') return { source:'spicychat-native', action:'native-negative-rating-unknown-mode', confidence:a.confidence || 'correlated', reason:a.reason || 'Page-level SpicyChat attribution.' };
    if (a.source === 'other-extension') return { source:'other-extension', action:'other-extension-negative-feedback', confidence:a.confidence || 'confirmed', reason:a.reason || 'Other extension initiator.' };
    if (a.source === 'third-party' && a.triggerSource === 'spicychat-native') return { source:'spicychat-native', action:'native-negative-rating-unknown-mode', confidence:'correlated', reason:'Third-party Recombee request was triggered by SpicyChat page code.' };
    if (req.browserObserver && (a.confidence === 'context-only' || a.executor === 'spicychat-page')) {
      return { source:'unknown-mixed', action:'less-like-or-negative-feedback', confidence:'context-only', reason:a.reason || 'Browser observer only identifies SpicyChat page context.' };
    }
    return { source:a.source || 'unknown-mixed', action:'less-like-or-negative-feedback', confidence:a.confidence || 'unknown', reason:a.reason || 'No stronger initiator evidence.' };
  }

  const raw = events.filter(e => e.type==='network' && isNetworkRequestEvent(e) && String(e.method || '').toUpperCase() === 'POST' && isRatingEndpoint(e) && Number(requestBodyOf(e)?.rating) === -1)
    .map(req => {
      const terminal = terminalById.get(req.requestId) || (req.requestCombined === true && /(?:response|error)$/.test(req.subtype || '') ? req : null);
      const cause = classifyRatingCause(req);
      const terminalIsError = !!(terminal && /error$/.test(terminal.subtype || ''));
      const status = terminal?.status ?? (terminalIsError ? 0 : null);
      const reqBody = requestBodyOf(req) || {};
      const startTs = requestStartTs(req);
      return {
        ts:startTs, lastTs:terminal?.ts ?? req.ts, requestId:req.requestId||null, itemId:reqBody?.itemId||null,
        source:cause.source, action:cause.action, confidence:cause.confidence, attributionReason:cause.reason,
        workerRole:cause.workerRole||null, workerKind:cause.workerKind||null, workerPageId:cause.workerPageId||null,
        browserObserver:req.browserObserver===true, initiator:req.initiator||null, status,
        durationMs:terminal?.durationMs??null, ok:Number.isFinite(status) && status>=200 && status<300,
        pageUrl:req.pageUrl||null, pageId:req.pageId||null, tabId:req.tabId??null,
        error:terminal?.error||null
      };
    }).sort((a,b)=>a.ts-b.ts);

  // Pair the page fetch/XHR observation with the browser webRequest observation so
  // one physical POST remains one attempt while retaining the strongest ownership
  // evidence plus the authoritative browser completion status.
  const pageByItem = new Map();
  const browserByItem = new Map();
  for (const x of raw) {
    const key = x.itemId || '(unknown)';
    const map = x.browserObserver ? browserByItem : pageByItem;
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(x);
  }
  const physicalAttempts = [];
  const keys = new Set([...pageByItem.keys(), ...browserByItem.keys()]);
  for (const key of keys) {
    const page = (pageByItem.get(key) || []).slice().sort((a,b)=>a.ts-b.ts);
    const browserAttempts = (browserByItem.get(key) || []).slice().sort((a,b)=>a.ts-b.ts);
    const usedBrowser = new Set();
    const pairs = [];
    let low = 0;
    for (const p of page) {
      while (low < browserAttempts.length && browserAttempts[low].ts < p.ts - 2500) low++;
      let best = -1, distance = Infinity;
      for (let j = low; j < browserAttempts.length && browserAttempts[j].ts <= p.ts + 2500; j++) {
        const b = browserAttempts[j];
        if (usedBrowser.has(j) || !p.itemId || (p.tabId != null && b.tabId != null && p.tabId !== b.tabId)) continue;
        const d = Math.abs(p.ts - b.ts);
        if (d < distance) { best = j; distance = d; }
      }
      if (best >= 0) usedBrowser.add(best);
      pairs.push([p, best >= 0 ? browserAttempts[best] : null]);
    }
    for (let j=0;j<browserAttempts.length;j++) if (!usedBrowser.has(j)) pairs.push([null,browserAttempts[j]]);
    for (const [p,b] of pairs) {
      if (p && b) {
        const pageResolved = p.source !== 'unknown-mixed' && p.source !== 'third-party';
        const workerEvidence = p.workerRole ? p : (b.workerRole ? b : null);
        physicalAttempts.push({
          ...(pageResolved ? b : p),
          ...(pageResolved ? p : b),
          ts:Math.min(p.ts,b.ts), lastTs:Math.max(p.lastTs||p.ts,b.lastTs||b.ts),
          requestId:p.requestId || b.requestId,
          browserRequestId:b.requestId || null,
          source:workerEvidence ? 'qol' : (pageResolved ? p.source : (b.source !== 'unknown-mixed' ? b.source : p.source)),
          action:workerEvidence ? (workerEvidence.action || 'qol-negative-rating-unknown-mode') : (pageResolved ? p.action : (b.action !== 'less-like-or-negative-feedback' ? b.action : p.action)),
          confidence:workerEvidence ? 'confirmed' : (pageResolved ? p.confidence : (b.confidence || p.confidence)),
          attributionReason:workerEvidence ? workerEvidence.attributionReason : (pageResolved ? p.attributionReason : (b.attributionReason || p.attributionReason)),
          workerRole:workerEvidence?.workerRole || null,
          workerKind:workerEvidence?.workerKind || null,
          workerPageId:workerEvidence?.workerPageId || null,
          status:b.status ?? p.status,
          durationMs:b.durationMs ?? p.durationMs,
          ok:(b.status ?? p.status) >= 200 && (b.status ?? p.status) < 300,
          error:b.error || p.error || null,
          duplicateObservation:true,
          pageRequestId:p.requestId || null
        });
      } else physicalAttempts.push({...(p||b), duplicateObservation:false});
    }
  }
  physicalAttempts.sort((a,b)=>a.ts-b.ts);

  // Collapse only rapid retry attempts for the same bot into one user-level action.
  const transactions=[];
  const lastByItem=new Map();
  for (const a of physicalAttempts) {
    const key=a.itemId || '(unknown)';
    let tx=lastByItem.get(key);
    if (!tx || !a.itemId || tx.successes > 0 || tx.noResponse > 0 || a.ts - tx.lastTs > 2000 || a.source !== tx.source || a.action !== tx.action || (a.workerPageId && tx.workerPageId && a.workerPageId !== tx.workerPageId) || (a.tabId != null && tx.tabId != null && a.tabId !== tx.tabId)) {
      tx={
        itemId:a.itemId||null, source:a.source, action:a.action, confidence:a.confidence,
        workerRole:a.workerRole||null, workerKind:a.workerKind||null, workerPageId:a.workerPageId||null,
        firstTs:a.ts, lastTs:a.lastTs||a.ts, attempts:0, successes:0, failures:0, noResponse:0,
        finalStatus:null, finalError:null, pageUrl:a.pageUrl||null, pageId:a.pageId||null, tabId:a.tabId??null, requestIds:[]
      };
      transactions.push(tx); lastByItem.set(key,tx);
    }
    tx.attempts++;
    tx.lastTs=Math.max(tx.lastTs,a.lastTs||a.ts);
    if (a.ok) tx.successes++;
    else if (a.status == null) tx.noResponse++;
    else tx.failures++;
    tx.finalStatus=a.status;
    tx.finalError=a.error||null;
    if (a.requestId) tx.requestIds.push(a.requestId);
    if (!tx.pageUrl && a.pageUrl) tx.pageUrl=a.pageUrl;
    if (tx.tabId==null && a.tabId!=null) tx.tabId=a.tabId;
    if (!tx.workerRole && a.workerRole) { tx.workerRole=a.workerRole; tx.workerKind=a.workerKind||null; tx.workerPageId=a.workerPageId||null; }
  }
  for (const tx of transactions) tx.ok = tx.successes > 0;

  const itemTxCounts={};
  for (const x of transactions) if(x.itemId) itemTxCounts[x.itemId]=(itemTxCounts[x.itemId]||0)+1;
  const duplicates=Object.entries(itemTxCounts).filter(([,n])=>n>1).sort((a,b)=>b[1]-a[1]).slice(0,20).map(([itemId,count])=>({itemId,count}));
  const bySource={}; for(const x of transactions) bySource[x.source]=(bySource[x.source]||0)+1;
  const byAction={}; for(const x of transactions) byAction[x.action]=(byAction[x.action]||0)+1;
  const attemptBySource={}; for(const x of physicalAttempts) attemptBySource[x.source]=(attemptBySource[x.source]||0)+1;
  const attemptCounts=transactions.map(x=>x.attempts).sort((a,b)=>a-b);
  const medianAttempts=attemptCounts.length ? median(attemptCounts) : 0;

  const preflights = events.filter(e => e.type==='network' && isNetworkRequestEvent(e) && String(e.method || '').toUpperCase()==='OPTIONS' && isRatingEndpoint(e) && (e.browserObserver===true || e.pageId==='browser-webrequest'));
  const recommendationWorkerPages = roleIndex.workerPages.filter(x=>x.role==='qol-recommendation-worker');
  const workerAttempts = physicalAttempts.filter(x=>x.workerRole==='qol-recommendation-worker');
  const workerTransactions = transactions.filter(x=>x.workerRole==='qol-recommendation-worker');
  const workerLatencies = workerAttempts.map(x=>Number(x.durationMs)).filter(Number.isFinite);
  const workerSpacing=[];
  for(let i=1;i<workerAttempts.length;i++) workerSpacing.push(Math.max(0,workerAttempts[i].ts-workerAttempts[i-1].ts));
  const medianSpacing = workerSpacing.length ? median(workerSpacing) : 0;
  const cooldownThreshold = medianSpacing ? Math.max(3000, medianSpacing*2.5) : 3000;
  const cooldowns = workerSpacing.filter(ms=>ms>=cooldownThreshold && ms<=30000);
  const workerStatuses={};
  for(const x of workerAttempts){const k=x.status==null?'no-response':String(x.status);workerStatuses[k]=(workerStatuses[k]||0)+1;}

  const jobs=[];
  let current=null;
  for(const tx of workerTransactions.slice().sort((a,b)=>a.firstTs-b.firstTs)){
    const pageKey=tx.workerPageId || (tx.tabId!=null ? `tab:${tx.tabId}` : '(unknown-worker)');
    if(!current || current.pageKey!==pageKey || tx.firstTs-current.lastActionTs>5*60*1000){
      current={pageKey,startTs:tx.firstTs,endTs:tx.lastTs,lastActionTs:tx.lastTs,actions:0,attempts:0,successes:0,failures:0,retries:0};
      jobs.push(current);
    }
    current.actions++; current.attempts+=tx.attempts; current.successes+=tx.ok?1:0; current.failures+=tx.ok?0:1; current.retries+=Math.max(0,tx.attempts-1);
    current.endTs=Math.max(current.endTs,tx.lastTs); current.lastActionTs=tx.lastTs;
  }
  for(const j of jobs){j.durationMs=Math.max(0,j.endTs-j.startTs);delete j.lastActionTs;}

  const perfByPage=new Map();
  const ensurePerf=(role,e)=>{
    const pageId=role?.pageId || e.pageId || (e.tabId!=null?`tab:${e.tabId}`:'(unknown-worker)');
    if(!perfByPage.has(pageId)) perfByPage.set(pageId,{pageId,tabId:role?.tabId??e.tabId??null,kind:role?.kind||null,firstTs:eventTs(e),lastTs:eventTs(e),longTasks:0,longTaskMs:0,longAnimationFrames:0,loafBlockingMs:0,domMin:null,domMax:null,heapMin:null,heapMax:null,observerCallbacks:0,inspectorObserverMs:0});
    const x=perfByPage.get(pageId); x.firstTs=Math.min(x.firstTs,eventTs(e)); x.lastTs=Math.max(x.lastTs,eventTs(e)); return x;
  };
  for(const seed of recommendationWorkerPages){
    if(!perfByPage.has(seed.pageId)) perfByPage.set(seed.pageId,{pageId:seed.pageId,tabId:seed.tabId??null,kind:seed.kind||null,firstTs:seed.startTs||0,lastTs:seed.startTs||0,longTasks:0,longTaskMs:0,longAnimationFrames:0,loafBlockingMs:0,domMin:null,domMax:null,heapMin:null,heapMax:null,observerCallbacks:0,inspectorObserverMs:0});
  }
  for(const e of events){
    const role=roleIndex.roleForEvent(e); if(role?.role!=='qol-recommendation-worker') continue;
    const x=ensurePerf(role,e);
    if(e.type==='performance'&&e.subtype==='long-task'){x.longTasks++;x.longTaskMs+=e.durationMs||0;}
    if(e.type==='performance'&&e.subtype==='long-animation-frame'){x.longAnimationFrames++;x.loafBlockingMs+=e.blockingDurationMs||0;}
    if(e.type==='performance'&&e.subtype==='page-pressure'){
      if(Number.isFinite(e.domElements)){x.domMin=x.domMin==null?e.domElements:Math.min(x.domMin,e.domElements);x.domMax=x.domMax==null?e.domElements:Math.max(x.domMax,e.domElements);}
      if(Number.isFinite(e.jsHeapUsedBytes)){x.heapMin=x.heapMin==null?e.jsHeapUsedBytes:Math.min(x.heapMin,e.jsHeapUsedBytes);x.heapMax=x.heapMax==null?e.jsHeapUsedBytes:Math.max(x.heapMax,e.jsHeapUsedBytes);}
    }
    if(e.type==='dom'&&e.subtype==='mutation-batch'){x.observerCallbacks+=e.stats?.observerCallbacks||0;x.inspectorObserverMs+=e.stats?.inspectorObserverMs||0;}
  }
  const workerPagesDetail=[...perfByPage.values()].map(x=>({...x,durationMs:Math.max(0,x.lastTs-x.firstTs),longTaskMs:Math.round(x.longTaskMs*10)/10,loafBlockingMs:Math.round(x.loafBlockingMs*10)/10,inspectorObserverMs:Math.round(x.inspectorObserverMs*1000)/1000}));
  const finiteVals=(key)=>workerPagesDetail.map(x=>x[key]).filter(Number.isFinite);
  const domMins=finiteVals('domMin'),domMaxs=finiteVals('domMax'),heapMins=finiteVals('heapMin'),heapMaxs=finiteVals('heapMax');
  const workerPerformance={
    longTasks:workerPagesDetail.reduce((n,x)=>n+x.longTasks,0),
    longTaskMs:Math.round(workerPagesDetail.reduce((n,x)=>n+x.longTaskMs,0)*10)/10,
    longAnimationFrames:workerPagesDetail.reduce((n,x)=>n+x.longAnimationFrames,0),
    loafBlockingMs:Math.round(workerPagesDetail.reduce((n,x)=>n+x.loafBlockingMs,0)*10)/10,
    domElementsMin:domMins.length?Math.min(...domMins):null, domElementsMax:domMaxs.length?Math.max(...domMaxs):null,
    jsHeapUsedMinBytes:heapMins.length?Math.min(...heapMins):null, jsHeapUsedMaxBytes:heapMaxs.length?Math.max(...heapMaxs):null,
    observerCallbacks:workerPagesDetail.reduce((n,x)=>n+x.observerCallbacks,0),
    inspectorObserverMs:Math.round(workerPagesDetail.reduce((n,x)=>n+x.inspectorObserverMs,0)*1000)/1000
  };

  const workerStart = workerAttempts.length ? workerAttempts[0].ts : null;
  const workerEnd = workerAttempts.length ? Math.max(...workerAttempts.map(x=>x.lastTs||x.ts)) : null;
  const uniqueWorkerBotIds = new Set(workerTransactions.map(x=>x.itemId).filter(Boolean));
  return {
    count:transactions.length,
    successes:transactions.filter(x=>x.ok).length,
    failures:transactions.filter(x=>!x.ok && x.failures>0).length,
    noResponse:transactions.filter(x=>!x.ok && x.failures===0).length,
    bySource, byAction, duplicateItems:duplicates,
    attempts:physicalAttempts.length,
    attemptSuccesses:physicalAttempts.filter(x=>x.ok).length,
    attemptFailures:physicalAttempts.filter(x=>x.status!=null&&!x.ok).length,
    attemptNoResponse:physicalAttempts.filter(x=>x.status==null).length,
    attemptBySource,
    retriedTransactions:transactions.filter(x=>x.attempts>1).length,
    retries:transactions.reduce((n,x)=>n+Math.max(0,x.attempts-1),0),
    medianAttempts,
    maxAttempts:attemptCounts.length ? attemptCounts.at(-1) : 0,
    ratingActions:transactions.length,
    ratingPosts:physicalAttempts.length,
    corsPreflights:preflights.length,
    ratingSuccesses:transactions.filter(x=>x.ok).length,
    ratingFailures:transactions.filter(x=>!x.ok && x.failures>0).length,
    ratingNoResponse:transactions.filter(x=>!x.ok && x.failures===0).length,
    workerPages:recommendationWorkerPages.length,
    jobCount:jobs.length,
    jobs,
    workerRatingActions:workerTransactions.length,
    workerRatingPosts:workerAttempts.length,
    workerSuccesses:workerTransactions.filter(x=>x.ok).length,
    workerFailures:workerTransactions.filter(x=>!x.ok && x.failures>0).length,
    workerNoResponse:workerTransactions.filter(x=>!x.ok && x.failures===0).length,
    workerRetries:workerTransactions.reduce((n,x)=>n+Math.max(0,x.attempts-1),0),
    uniqueBotIds:uniqueWorkerBotIds.size,
    duplicateBotIds:Object.values(itemTxCounts).filter(n=>n>1).length,
    startTs:workerStart,
    endTs:workerEnd,
    wallClockMs:workerStart!=null&&workerEnd!=null?Math.max(0,workerEnd-workerStart):0,
    postLatencyAvgMs:workerLatencies.length?Math.round(workerLatencies.reduce((a,b)=>a+b,0)/workerLatencies.length*10)/10:0,
    postLatencyMedianMs:workerLatencies.length?Math.round(median(workerLatencies)*10)/10:0,
    postLatencyP95Ms:workerLatencies.length?Math.round(percentile(workerLatencies,.95)*10)/10:0,
    postLatencyMaxMs:workerLatencies.length?Math.round(Math.max(...workerLatencies)*10)/10:0,
    requestSpacingMedianMs:workerSpacing.length?Math.round(medianSpacing*10)/10:0,
    detectedCooldownPauses:cooldowns.length,
    cooldownThresholdMs:Math.round(cooldownThreshold*10)/10,
    httpStatusDistribution:workerStatuses,
    status429:workerAttempts.filter(x=>x.status===429).length,
    status5xx:workerAttempts.filter(x=>x.status>=500&&x.status<600).length,
    workerPerformance,
    workerPagesDetail,
    recent:transactions.slice(-30),
    recentAttempts:physicalAttempts.slice(-50)
  };
}

function buildQuickDislikeCompatibilityDiagnostics(events, recommendationFeedback) {
  const legacy = buildQuickDislikeDiagnostics(events);
  if (!recommendationFeedback?.workerPages) return { ...legacy, deprecated:true, canonicalField:'recommendationFeedback' };
  return {
    ...legacy,
    deprecated:true,
    canonicalField:'recommendationFeedback',
    workerPages:Math.max(legacy.workerPages||0,recommendationFeedback.workerPages||0),
    fullyConfirmedWorkers:recommendationFeedback.workerFailures===0&&recommendationFeedback.workerNoResponse===0?recommendationFeedback.workerPages:0,
    rating2xx:recommendationFeedback.workerSuccesses,
    currentRecommendationWorkerPages:recommendationFeedback.workerPages,
    note:'Compatibility alias only; fullyConfirmedWorkers describes shared recommendation HTTP worker coverage, not confirmed Dislike operations. Use qolDislikeEvidence for explicit outcomes.'
  };
}


function isKnownDailyMessageLimitEvent(e) {
  if (!e || e.type !== 'network' || Number(e.status) !== 429) return false;
  if (e.dailyCapEvidence === true) return true;
  const code = e.errorCode || e.body?.errorCode || e.body?.error?.code || null;
  const message = String(e.body?.message || e.body?.error?.message || e.errorMessage || '');
  return /(?:daily|per[ -]?day|24[ -]?hour).{0,40}(?:message|limit|quota)|(?:message|quota).{0,40}(?:daily|per[ -]?day|24[ -]?hour)/i.test(message); // Code alone is a rate limit, not proof of daily quota.
}

function buildCounterDriverDiagnostics(events,bounds=null) {
  const raw = events.filter(e => e.type === 'driver' && e.subtype !== 'inspector-probe-heartbeat' && !QUOTA_RESEARCH_ACTIONS.has(e.subtype));
  const primaries = raw.filter(e => typeof e.pageId === 'string' || !Number.isFinite(Number(e.driverTs)));
  const mirrors = raw.filter(e => typeof e.pageId !== 'string' && Number.isFinite(Number(e.driverTs)));

  const keyOf = e => [
    e.subtype || '', e.action || '', e.phase || '', e.role || '',
    e.driverPageType || '', e.driverNumber ?? '', e.driverAttempt ?? '',
    e.driverTarget ?? '', e.driverPath ?? ''
  ].join('|');

  const primaryByKey = new Map();
  for (const e of primaries) {
    const k = keyOf(e);
    if (!primaryByKey.has(k)) primaryByKey.set(k, []);
    primaryByKey.get(k).push(e);
  }
  for (const list of primaryByKey.values()) list.sort((a,b)=>(a.id||0)-(b.id||0) || (a.ts||0)-(b.ts||0));

  const mirroredIds = new Set();
  let mirroredDuplicates = 0;
  const orphanMirrors = [];
  for (const m of mirrors) {
    const list = primaryByKey.get(keyOf(m)) || [];
    let best = null, bestScore = Infinity;
    const targetTs = Number(m.driverTs) || Number(m.ts) || 0;
    for (const p of list) {
      if (mirroredIds.has(p.id)) continue;
      // The duplicate path can be delayed by a blocked main thread. Prefer the
      // same logical marker immediately preceding the mirror, but allow up to
      // 15 seconds so severe stress does not create false extra actions.
      const idGap = Number.isFinite(Number(m.id)) && Number.isFinite(Number(p.id)) ? Number(m.id) - Number(p.id) : 0;
      if (idGap < 0 || idGap > 100) continue;
      const timeGap = Math.abs((Number(p.ts)||0) - targetTs);
      if (timeGap > 15000) continue;
      const score = timeGap + Math.max(0,idGap) * 5;
      if (score < bestScore) { best = p; bestScore = score; }
    }
    if (best) {
      mirroredIds.add(best.id);
      mirroredDuplicates++;
    } else {
      orphanMirrors.push(m);
    }
  }

  // Primary page-bridge events carry richer interaction state. Keep them as the
  // canonical copy, but preserve any unpaired mirror event so diagnostics never
  // silently lose a real Driver marker.
  const logical = [...primaries, ...orphanMirrors].sort((a,b)=>(a.ts||0)-(b.ts||0) || (a.id||0)-(b.id||0));
  const bySubtype = {};
  for (const e of logical) bySubtype[e.subtype || '(unknown)'] = (bySubtype[e.subtype || '(unknown)'] || 0) + 1;

  // Driver v0.1.12 can deliver unprefixed actions through the legacy marker
  // envelope. The structured counter-event-v1 path already canonicalizes
  // send-attempt and confirmed. Count both representations after the existing
  // mirror reconciliation; retain original subtypes for forensic breakdowns.
  // Unprefixed actions must belong to the counter role, not story/explorer.
  const isCounterMarker = (e, legacy, current) => e.subtype === legacy ||
    (e.role === 'counter' && e.subtype === current);
  const sends = logical.filter(e => isCounterMarker(e, 'counter-send', 'send-attempt'));
  const confirms = logical.filter(e => isCounterMarker(e, 'counter-confirmed', 'confirmed'));
  const sendErrors = logical.filter(e => e.subtype === 'counter-send-error');
  const maintenanceReloads = logical.filter(e => isCounterMarker(e, 'counter-maintenance-reload', 'maintenance-reload'));
  const dailyLimits = logical.filter(e => e.subtype === 'counter-daily-limit');
  const stalls = logical.filter(e => e.subtype === 'driver-stalled');
  const heartbeatSummaries = logical.filter(e => e.subtype === 'heartbeat-summary');
  const schedulerHeartbeats = heartbeatSummaries.reduce((n,e)=>n+(Number(e.schedulerHeartbeats)||0),0);
  const inspectorProbeHeartbeats = heartbeatSummaries.reduce((n,e)=>n+(Number(e.inspectorProbeHeartbeats)||0),0);
  const nums = arr => arr.filter(e=>e.driverNumber!==null && e.driverNumber!==undefined && e.driverNumber!=='')
    .map(e => Number(e.driverNumber)).filter(Number.isFinite);
  const sendNums = nums(sends), confirmNums = nums(confirms);
  const sendCountByNumber = {};
  for (const n of sendNums) sendCountByNumber[n] = (sendCountByNumber[n] || 0) + 1;
  const retriedNumbers = Object.entries(sendCountByNumber).filter(([,n])=>n>1).map(([n,count])=>({number:Number(n),attempts:count})).sort((a,b)=>a.number-b.number);
  // Never treat missing/null numeric markers as counter #0, or spread a
  // 100,000+ event endurance run into function arguments.
  const lastConfirmed = confirmNums.length ? confirmNums.reduce((n,v)=>Math.max(n,v),-Infinity) : null;
  let observedChat200 = 0;
  const observedChat429 = [];
  for (const e of events) {
    if (!isChatSuccessResponse(e) && !(e.type==='network' && /response$/.test(e.subtype||'') &&
      String(e.method||'').toUpperCase()==='POST' && Number(e.status)===429 && /(?:^|\/)chat$/.test(endpointLabel(e)))) continue;
    if (Number(e.status)>=200 && Number(e.status)<300) observedChat200++;
    else observedChat429.push({ ts:eventTs(e), requestFingerprint:e.requestFingerprint||null, errorCode:e.errorCode||e.body?.errorCode||null });
  }
  observedChat429.sort((a,b)=>a.ts-b.ts);
  const substantiveDriverMarkers = logical.filter(e=>!['heartbeat-summary','inspector-probe-heartbeat'].includes(String(e.subtype||''))).length;
  const closeLimitPairs=[];
  for (let i=1;i<observedChat429.length;i++) {
    const a=observedChat429[i-1], b=observedChat429[i];
    const gapMs=b.ts-a.ts;
    if (gapMs>=0 && gapMs<=2*60*60*1000) closeLimitPairs.push({firstAt:a.ts,lastAt:b.ts,gapMs,
      sameRequestFingerprint:!!(a.requestFingerprint && a.requestFingerprint===b.requestFingerprint)});
  }

  const timeoutMarkers=logical.filter(e=>isCounterMarker(e,'counter-response-timeout','response-timeout'));
  const confirmationByNumber=new Map();for(const c of confirms){const n=Number(c.driverNumber);if(Number.isInteger(n)&&n>0)confirmationByNumber.set(n,Math.max(confirmationByNumber.get(n)||0,eventTs(c)));}
  const laterConfirmedTimeouts=timeoutMarkers.filter(e=>(confirmationByNumber.get(Number(e.driverNumber))||0)>eventTs(e)).length;
  return {
    recoveryTiming:SCI_DIAG.counterRecovery(logical,events),
    performanceCoordination:SCI_COUNTER_PERF.report(events,logical,bounds),
    performanceSampleCoverage:SCI_COUNTER_PERF.sampleCoverage(events),
    responseTimeouts:timeoutMarkers.length, laterConfirmedTimeouts, timeoutWithoutLaterConfirmation:timeoutMarkers.length-laterConfirmedTimeouts,
    confirmationHttpDifference:confirms.length?new Set(confirmNums).size-observedChat200:null,
    confirmationHttpNote:'Driver-confirmed unique numbers and captured HTTP successes are independent coverage measurements, not an exact per-request reconciliation. A later confirmation is not proof that a new generation was sent.',
    rawEvents: raw.length,
    observedChat200, observedChat429:observedChat429.length,
    recentChat429:observedChat429.slice(-12), closeLimitPairs:closeLimitPairs.slice(-12),
    driverTelemetryStatus:substantiveDriverMarkers?'observed':observedChat200>=500?'missing-during-generation-workload':'not-observed',
    logicalEvents: logical.length,
    mirroredDuplicates,
    orphanMirrors: orphanMirrors.length,
    bySubtype,
    sendAttempts: sends.length,
    uniqueSendNumbers: new Set(sendNums).size,
    confirmed: confirms.length,
    uniqueConfirmedNumbers: new Set(confirmNums).size,
    sendErrors: sendErrors.length,
    maintenanceReloads: maintenanceReloads.length,
    dailyLimits: dailyLimits.length,
    stalls: stalls.length,
    heartbeatSummaries: heartbeatSummaries.length,
    schedulerHeartbeats,
    inspectorProbeHeartbeats,
    startTs: logical.length ? logical[0].ts : null,
    endTs: logical.length ? logical[logical.length-1].ts : null,
    wallClockMs: logical.length > 1 ? Math.max(0,(logical[logical.length-1].ts||0)-(logical[0].ts||0)) : 0,
    firstSendNumber: sendNums.length ? sendNums.reduce((n,v)=>Math.min(n,v),Infinity) : null,
    lastSendNumber: sendNums.length ? sendNums.reduce((n,v)=>Math.max(n,v),-Infinity) : null,
    lastConfirmed,
    nextNumber: lastConfirmed == null ? null : lastConfirmed + 1,
    retriedNumbers: retriedNumbers.slice(-50),
    recent: logical.slice(-30).map(e=>({ subtype:e.subtype, ts:e.ts, number:e.driverNumber??null, attempt:e.driverAttempt??null, pageId:e.pageId }))
  };
}

function buildDiagnosticConsistencyWarnings(events, facts) {
  const warnings=[];
  const push=(code, expected, actual, detail='')=>warnings.push({code,expected,actual,detail});
  const rawLong=events.filter(e=>e.type==='performance'&&e.subtype==='long-task');
  const rawLongMs=Math.round(rawLong.reduce((n,e)=>n+(e.durationMs||0),0)*10)/10;
  if(facts.longTasks!==rawLong.length) push('long-task-count-mismatch',rawLong.length,facts.longTasks,'Headline Long Task count must match stored long-task events.');
  if(Math.abs((facts.longTaskTotalMs||0)-rawLongMs)>0.2) push('long-task-duration-mismatch',rawLongMs,facts.longTaskTotalMs,'Headline Long Task duration must match stored long-task events within rounding tolerance.');
  const rawLoaf=events.filter(e=>e.type==='performance'&&e.subtype==='long-animation-frame');
  if(facts.longAnimationFrames!==rawLoaf.length) push('loaf-count-mismatch',rawLoaf.length,facts.longAnimationFrames,'Headline LoAF count must match stored LoAF events.');
  const rawResponses=events.filter(e=>e.type==='network'&&/response$/.test(e.subtype||''));
  if(facts.networkResponses!==rawResponses.length) push('network-response-count-mismatch',rawResponses.length,facts.networkResponses,'Network response count must match stored response events.');
  const rawClears=events.filter(e=>e.type==='performance'&&e.subtype==='resource-timing-buffer-full'&&e.cleared===true).length;
  if((facts.captureHealth?.resourceTimingBufferClears||0)!==rawClears) push('resource-timing-clear-count-mismatch',rawClears,facts.captureHealth?.resourceTimingBufferClears||0,'Capture health clear count must reflect successful clear events.');
  const roleIndex=facts.pageRoleIndex || buildPageRoleIndex(events);
  const recommendationPageCount=roleIndex.workerPages.filter(x=>x.role==='qol-recommendation-worker').length;
  if((facts.recommendationFeedback?.workerPages||0)!==recommendationPageCount) push('recommendation-worker-page-count-mismatch',recommendationPageCount,facts.recommendationFeedback?.workerPages||0,'Recommendation worker count must match recommendation-only page-role detection (not Bot Backup, Bot Status, or other helpers).');
  const browserRatingPosts=events.filter(e=>e.type==='network'&&isNetworkRequestEvent(e)&&e.browserObserver===true&&String(e.method||'').toUpperCase()==='POST'&&/\/spicychat-prod\/ratings\/?$/i.test(endpointLabel(e))&&Number(requestBodyOf(e)?.rating)===-1).length;
  if(browserRatingPosts>0 && (facts.recommendationFeedback?.ratingPosts||0)<browserRatingPosts) push('rating-post-count-mismatch',browserRatingPosts,facts.recommendationFeedback?.ratingPosts||0,'Canonical physical POST count must not be below browser observations; page-only attempts may extend partial browser coverage.');
  const r=facts.recommendationFeedback;
  if(r && r.ratingActions!==(r.ratingSuccesses+r.ratingFailures+r.ratingNoResponse)) push('recommendation-action-total-mismatch',r.ratingActions,r.ratingSuccesses+r.ratingFailures+r.ratingNoResponse,'Recommendation actions must partition into success/failure/no-response.');
  const d=facts.counterDriver;
  if(d && d.rawEvents && d.logicalEvents+d.mirroredDuplicates!==d.rawEvents) push('driver-dedupe-total-mismatch',d.rawEvents,d.logicalEvents+d.mirroredDuplicates,'Counter Driver raw markers must partition into canonical logical events plus mirrored duplicates.');
  const qt=facts.qolTrace;
  if(qt?.sequenceGaps>0 && !qt?.sequenceCoverage?.knownCoalesced) push('qol-trace-sequence-coverage',0,qt.sequenceGaps,'Unobserved QoL sequence positions; these can reflect filtering, trace limits, or delivery loss. No mechanism can be inferred from position gaps alone.');
  return warnings;
}


function normalizedQolOutcome(value) {
  if (value == null || value === '') return null;
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') return String(value).slice(0,80);
  if (typeof value === 'object') {
    for (const key of ['outcome','status','state','result','message']) {
      const nested=value?.[key];
      if (nested != null && ['string','number','boolean'].includes(typeof nested)) return String(nested).slice(0,80);
    }
    if (typeof value.ok === 'boolean') return value.ok ? 'ok' : 'failed';
    if (typeof value.success === 'boolean') return value.success ? 'success' : 'failed';
  }
  return null;
}
function hasQolTraceSeq(e) { return Number.isSafeInteger(e?.traceSeq) && e.traceSeq >= 0; }
function qolEventRichness(e) {
  let score=0;
  if (hasQolTraceSeq(e)) score+=20;
  if (String(e.transport||'').includes(':batch')) score+=8;
  if (e.traceProtocol) score+=6;
  if (e.category) score+=4;
  if (e.parentOperationId) score+=4;
  if (e.counts) score+=3;
  if (e.meta) score+=2;
  if (e.workerSessionId) score+=2;
  if (e.queueDelayMs != null) score+=2;
  if (e.outcome && e.outcome !== '[object Object]') score+=2;
  return score;
}
function qolDedupeIdentity(e) {
  const page=String(e.pageId||'');
  const session=SCI_DIAG.traceGroup(e);
  const subtype=String(e.subtype||'telemetry');
  const strong=[];
  const boundaryLike=/(?:^|[-_:])(?:operation-?|op-?)?(?:start|begin|started|enter|end|finish|finished|complete|completed|stop|stopped|exit)(?:$|[-_:])/.test(`-${subtype}-`);
  const hasSeq=hasQolTraceSeq(e);
  if (page && session && !hasSeq && e.operationId && boundaryLike) strong.push(`op|${page}|${session}|${e.operationId}|${subtype}`);
  if (page && session && !hasSeq && e.requestId && /network|request|response/.test(subtype)) strong.push(`req|${page}|${session}|${e.requestId}|${subtype}`);
  if (page && session && hasSeq) strong.push(`seq|${page}|${session}|${Number(e.traceSeq)}`);
  const sourceTs=Number(e.sourceTs);
  const bucket=Number.isFinite(sourceTs) ? Math.round(sourceTs) : Math.round(eventTs(e)||0);
  const fallback=['evt',page,session,subtype,e.feature||'',e.module||'',e.operation||'',e.operationId||'',e.requestId||'',bucket].join('|');
  return {strong:[...new Set(strong)],fallback,hasSeq};
}
function dedupeQolDiagnosticEvents(events) {
  const chosen=[];
  const strongToIndex=new Map();
  const fallbackToIndex=new Map();
  for (const e of events) {
    const identity=qolDedupeIdentity(e);
    let existingIndex=null;
    for (const key of identity.strong) {
      if (strongToIndex.has(key)) { existingIndex=strongToIndex.get(key); break; }
    }
    if (existingIndex == null && fallbackToIndex.has(identity.fallback)) {
      const candidateIndex=fallbackToIndex.get(identity.fallback);
      const candidate=chosen[candidateIndex];
      const candidateHasSeq=hasQolTraceSeq(candidate);
      // Same timestamp/shape can represent several distinct v2 events. Only use
      // the fallback to join a no-seq compatibility copy to a seq-bearing event,
      // or to collapse two no-seq legacy copies.
      if (!identity.hasSeq || !candidateHasSeq) existingIndex=candidateIndex;
    }
    if (existingIndex == null) {
      const index=chosen.length;
      chosen.push(e);
      for (const key of identity.strong) strongToIndex.set(key,index);
      if (!fallbackToIndex.has(identity.fallback)) fallbackToIndex.set(identity.fallback,index);
      continue;
    }
    const existing=chosen[existingIndex];
    if (qolEventRichness(e)>qolEventRichness(existing)) chosen[existingIndex]=e;
    for (const key of identity.strong) strongToIndex.set(key,existingIndex);
    const owner=fallbackToIndex.has(identity.fallback) ? chosen[fallbackToIndex.get(identity.fallback)] : null;
    const ownerHasSeq=hasQolTraceSeq(owner);
    if (!fallbackToIndex.has(identity.fallback) || !ownerHasSeq || !identity.hasSeq) fallbackToIndex.set(identity.fallback,existingIndex);
  }
  return chosen;
}
function computeFinalQolSequenceGaps(events) {
  const streams=new Map();
  for (const e of events) {
    if (!hasQolTraceSeq(e)) continue;
    const seq=e.traceSeq;
    const key=`${e.pageId||''}|${SCI_DIAG.traceGroup(e)||e.traceSessionId||e.qolSessionId||'session'}`;
    let set=streams.get(key);
    if (!set) { set=new Set(); streams.set(key,set); }
    set.add(seq);
  }
  let missing=0,gapRuns=0;
  const details=[];
  for (const [stream,set] of streams) {
    const seqs=[...set].sort((a,b)=>a-b);
    let streamMissing=0,streamGapRuns=0;
    for (let i=1;i<seqs.length;i++) {
      const gap=seqs[i]-seqs[i-1]-1;
      if (gap>0) { streamMissing+=gap;streamGapRuns++; }
    }
    missing+=streamMissing;gapRuns+=streamGapRuns;
    if(streamMissing)details.push({stream,first:seqs[0],last:seqs.at(-1),observed:seqs.length,missing:streamMissing,gapRuns:streamGapRuns});
  }
  return {missing,gapRuns,streams:streams.size,details:details.slice(0,20)};
}
function intervalUnionMs(intervals) {
  if (!intervals.length) return 0;
  const sorted=intervals.slice().sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
  let total=0,start=sorted[0][0],end=sorted[0][1];
  for(let i=1;i<sorted.length;i++){
    const [s,e]=sorted[i];
    if(s<=end){end=Math.max(end,e);}
    else{total+=Math.max(0,end-start);start=s;end=e;}
  }
  return total+Math.max(0,end-start);
}
function qolOutcomeIsError(value) {
  const outcome=normalizedQolOutcome(value);
  return SCI_REPORT.outcomeClass(outcome)==='error';
}

// Read-only v2 trace attribution. Only stable, bounded diagnostic labels are
// allowed into aggregates: never echo freeform values, URLs, IDs or page text.
// Missing trigger/reason is reported as missing, not guessed from timing.
function safeQolAttributionLabel(value) {
  if (typeof value !== 'string') return null;
  const label = value.trim().toLowerCase();
  if (!label || label.length > 90 || !/^[a-z][a-z0-9_.:-]*(?: [a-z][a-z0-9_.:-]*){0,2}$/.test(label)) return null;
  if (/(?:^|[._:-])(?:[a-f0-9]{16,}|[0-9]{8,}|auth|secret|token|password|sessionid|userid|chatid|botid)(?:$|[._:-])/.test(label)) return null;
  return label;
}
function qolTraceReasonFields(event) {
  const payload = event?.payload && typeof event.payload === 'object' ? event.payload : {};
  const result = payload.result && typeof payload.result === 'object' ? payload.result : {};
  const resultMeta = result.meta && typeof result.meta === 'object' ? result.meta : {};
  const payloadMeta = payload.meta && typeof payload.meta === 'object' ? payload.meta : {};
  const eventMeta = event?.meta && typeof event.meta === 'object' ? event.meta : {};
  const sources = [eventMeta, payloadMeta, resultMeta, result, payload];
  const label = keys => {
    for (const source of sources) for (const key of keys) {
      const value = safeQolAttributionLabel(source[key]);
      if (value) return value;
    }
    return null;
  };
  const timing = keys => {
    for (const source of [resultMeta, result, eventMeta, payloadMeta, payload, event]) for (const key of keys) {
      const value = source?.[key];
      const number = typeof value === 'number' ? value : null;
      if (number !== null && Number.isFinite(number) && number >= 0 && number <= 86400000) return Math.round(number * 10) / 10;
    }
    return null;
  };
  return {trigger:label(['trigger','triggerReason','source','scheduleSource','triggerSource']),
    reason:label(['reason','dirtyReason','skipReason','cause']),
    phase:label(['phase','stage','step']),
    activeMs:timing(['activeMs','durationActiveMs','activeProcessingMs']),
    synchronousCallMs:timing(['initialSyncCallMs','synchronousCallMs','syncMs']),
    queueDelayMs:timing(['queueDelayMs','waitMs','queueWaitMs'])};
}

function buildQolTraceDiagnostics(events) {
  const qRaw = events.filter(e => e.type === 'qol');
  const q = dedupeQolDiagnosticEvents(qRaw);
  if (!q.length) return {
    events:0, explicitTraceEvents:0, protocols:[], sequenceGaps:0, sequenceGapEvents:0,
    sequenceCoverage:{unobservedPositions:0,streams:0,knownCoalesced:0,sourceAggregationReports:0},
    sourceAggregates:{reports:0,reportedItems:0,operationItems:0,networkItems:0,otherItems:0,wallMsReported:0,top:[]},
    traceVolume:{topFamilies:[],rawQolEvents:0,deduplicatedQolEvents:0,repetitiveFamilies:0},
    operations:{count:0,outcomes:{completed:0,cancelled:0,error:0,skipped:0,unknown:0},totalMs:0,slow50:0,slow200:0,slow1000:0,top:[],
      attribution:{directTriggers:0,inheritedTriggers:0,missingTriggers:0,explicitReasons:0,missingReasons:0,topReasons:[],slowExamples:[]}},
    scheduler:{events:0,deferred:0,coalesced:0,skipped:0,ran:0,queueDelaySamples:0,avgQueueDelayMs:0,p95QueueDelayMs:0},
    storage:{events:0,reads:0,writes:0,totalMs:0,top:[]}, network:{events:0,completed:0,errors:0,cancelled:0,totalMs:0,top:[]},
    workers:{events:0,starts:0,ready:0,jobs:0,heartbeats:0,throttled:0,restarts:0,closed:0,top:[]},
    settingsChanges:0,userActions:0,performanceActions:0,errorEvents:0,backgroundEvents:0,
    longTaskCorrelation:{supported:false,longTasksChecked:0,longTasksOverlappingQol:0,totalOverlapMs:0,topFeatures:[]},
    traceBatches:{events:0,maxBatchSize:0}, traceLevel:null
  };

  const protocolCounts = new Map();
  let explicitTraceEvents = 0, traceLevel = null;
  let traceBatchEvents = 0, maxBatchSize = 0;
  for (const e of q) {
    const protocol = String(e.traceProtocol || e.payload?.protocol || '').trim();
    if (protocol) protocolCounts.set(protocol, (protocolCounts.get(protocol) || 0) + 1);
    if (e.traceProtocol || Number.isFinite(e.traceSeq) || e.parentOperationId || e.category || e.workerSessionId || e.queueDelayMs != null || e.traceBatchSize) explicitTraceEvents++;
    if (e.traceBatchSize) { traceBatchEvents++; maxBatchSize = Math.max(maxBatchSize, Number(e.traceBatchSize) || 0); }
    const maybeLevel = e.payload?.traceLevel || e.payload?.requestedTraceLevel || e.meta?.traceLevel;
    if (maybeLevel) traceLevel = String(maybeLevel);
  }
  // Recompute gaps from the final unique sequence set. Capture-time "gap before"
  // markers are only provisional because a delayed/out-of-order batch can fill
  // them later.
  const sequence = computeFinalQolSequenceGaps(q);
  const sequenceGaps = sequence.missing;
  const sequenceGapEvents = sequence.gapRuns;
  // Source sequence numbers can intentionally skip due to QoL-side aggregation,
  // Inspector sampling, or capture boundaries. A hole alone never proves loss.
  const families = new Map(), coalescedByStream = new Map();
  for (const e of q) {
    const family = `${e.subtype || 'unknown'}${e.feature ? ` · ${e.feature}` : ''}`;
    families.set(family, (families.get(family) || 0) + 1);
    if (e.subtype === 'trace-aggregate') {
      const total = Number(e.payload?.coalescedTotal);
      if (Number.isFinite(total) && total >= 0) {
        const key = `${e.pageId || ''}|${SCI_DIAG.traceGroup(e)||e.traceSessionId || e.qolSessionId || 'session'}`;
        coalescedByStream.set(key, Math.max(coalescedByStream.get(key) || 0, total));
      }
    }
  }
  const knownCoalesced = [...coalescedByStream.values()].reduce((n, x) => n + x, 0);
  // QoL v0.2.87 Normal summarizes short successful operations and requests.
  // The rows are source-reported summaries, NOT reconstructed individual
  // spans; their wall-time totals are never treated as CPU or Long Task time.
  const aggregateFamilies = new Map();
  let aggregateItems = 0, aggregateOps = 0, aggregateNetworks = 0, aggregateWallMs = 0;
  const aggregateReports = q.filter(e => e.subtype === 'trace-aggregate');
  for (const event of aggregateReports) {
    const rows = Array.isArray(event.payload?.rows) ? event.payload.rows.slice(0,250) : [];
    for (const row of rows) {
      if (!row || typeof row !== 'object') continue;
      const count = Number(row.count);
      if (!Number.isSafeInteger(count) || count <= 0 || count > 10000000) continue;
      const type = String(row.type || 'other').slice(0,80);
      const feature = String(row.feature || 'qol').slice(0,80);
      const name = String(row.name || 'event').slice(0,100);
      aggregateItems += count;
      if (type === 'operation-summary' || type === 'operation-end' || type === 'operation-start') aggregateOps += count;
      else if (type === 'network-summary' || /^network[-_:]/.test(type)) aggregateNetworks += count;
      const wallMs = Number(row.wallMsTotal);
      if (Number.isFinite(wallMs) && wallMs >= 0) aggregateWallMs += wallMs;
      const key = JSON.stringify([type,feature,name]);
      aggregateFamilies.set(key,(aggregateFamilies.get(key)||0)+count);
    }
  }
  const sourceAggregates = {
    reports:aggregateReports.length, reportedItems:aggregateItems,
    operationItems:aggregateOps, networkItems:aggregateNetworks,
    otherItems:Math.max(0,aggregateItems-aggregateOps-aggregateNetworks),
    wallMsReported:Math.round(aggregateWallMs*10)/10,
    top:[...aggregateFamilies.entries()].sort((a,b)=>b[1]-a[1]).slice(0,8)
      .map(([key,count])=>{const [type,feature,name]=JSON.parse(key);return {type,feature,name,count};}),
    note:'QoL-side aggregate rows represent routine operations or requests not individually transmitted in Normal mode. Source wall-time totals are not CPU time; aggregates must not be added to reconstructed Long Task duration.'
  };
  const topRoutine = [...families.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8)
    .map(([family, count]) => ({family, count}));
  const sequenceCoverage = {
    unobservedPositions:sequenceGaps,streams:sequence.streams,
    knownCoalesced,sourceAggregationReports:q.filter(e=>e.subtype==='trace-aggregate').length,
    explanation:'Sequence holes are unobserved positions, not proven dropped messages. QoL intentionally coalesces traces; capture filtering, recording boundaries and transport loss may also contribute. Known coalesced counts are cumulative source reports, not a one-for-one subtraction from sequence holes.'
  };
  const traceVolume = {topFamilies:topRoutine,rawQolEvents:qRaw.length,deduplicatedQolEvents:q.length,
    repetitiveFamilies:topRoutine.filter(x=>x.count>=100).length,
    note:'Routine trace events are summarized in this report, but preserved in raw exports for fidelity. Use Interesting only to focus the event list.'};

  const active = new Map();
  const spans = [];
  const isStart = e => /(?:^|[-_:])(operation-?start|op-?start|start|begin|started|enter)(?:$|[-_:])/.test(`-${String(e.subtype||'')}-`) && !/profile/.test(String(e.subtype||''));
  const isEnd = e => /(?:^|[-_:])(operation-?end|op-?end|end|finish|finished|complete|completed|stop|stopped|exit)(?:$|[-_:])/.test(`-${String(e.subtype||'')}-`) && !/profile/.test(String(e.subtype||''));
  for (const e of q.slice().sort((a,b)=>eventTs(a)-eventTs(b))) {
    const opId = e.operationId || null;
    if (!opId) continue;
    const group=SCI_DIAG.traceGroup(e);
    const key = group&&e.pageId?JSON.stringify([e.pageId,group,opId]):null;
    if (isStart(e)) {
      if(key)active.set(key, active.has(key)?null:e);
      continue;
    }
    if (isEnd(e)) {
      const start = key?active.get(key):null;
      if (key) active.delete(key);
      const endTs = Number(e.sourceTs) || eventTs(e);
      const explicitDuration = Number(e.durationMs ?? e.payload?.durationMs);
      const durationMs = Number.isFinite(explicitDuration) ? Math.max(0, explicitDuration) : (start ? Math.max(0, endTs - (Number(start.sourceTs) || eventTs(start))) : null);
      const startTs = start ? (Number(start.sourceTs) || eventTs(start)) : (Number.isFinite(durationMs) ? endTs - durationMs : endTs);
      const startedWith = qolTraceReasonFields(start);
      const endedWith = qolTraceReasonFields(e);
      spans.push({
        pageId:e.pageId || start?.pageId || null, operationId:opId,
        traceGroup:group,
        parentOperationId:e.parentOperationId || start?.parentOperationId || null,
        feature:e.feature || start?.feature || 'unknown', module:e.module || start?.module || null,
        operation:e.operation || start?.operation || 'operation', startTs,endTs,durationMs,
        trigger:startedWith.trigger || endedWith.trigger,
        reason:endedWith.reason || startedWith.reason,
        phase:endedWith.phase || startedWith.phase,
        activeMs:endedWith.activeMs ?? startedWith.activeMs,
        synchronousCallMs:endedWith.synchronousCallMs ?? startedWith.synchronousCallMs,
        queueDelayMs:startedWith.queueDelayMs ?? endedWith.queueDelayMs,
        outcome:normalizedQolOutcome(e.outcome ?? e.payload?.outcome ?? e.payload?.result),
        counts:e.counts || e.payload?.counts || null
      });
    }
  }
  // Preserve completed operation-profile events from older QoL/Inspector combinations
  // only when there was no explicit start/end span with the same operation ID.
  const explicitIds = new Set(spans.map(x=>JSON.stringify([x.pageId,x.traceGroup,x.operationId])));
  for (const e of q) {
    if (e.subtype !== 'operation-profile' || !Number.isFinite(Number(e.durationMs))) continue;
    const key = JSON.stringify([e.pageId,SCI_DIAG.traceGroup(e),e.operationId]);
    if (e.operationId && SCI_DIAG.traceGroup(e) && explicitIds.has(key)) continue;
    const endTs = eventTs(e), durationMs = Math.max(0,Number(e.durationMs)||0);
    const context=qolTraceReasonFields(e);
    spans.push({pageId:e.pageId||null,operationId:e.operationId||null,
      traceGroup:SCI_DIAG.traceGroup(e),parentOperationId:e.parentOperationId||null,
      feature:e.feature||'unknown',module:e.module||null,operation:e.operation||'operation',
      startTs:endTs-durationMs,endTs,durationMs,...context,
      outcome:normalizedQolOutcome(e.outcome),counts:e.counts||null,profileOnly:true});
  }

  // Link child steps to a parent operation without representing a parent's
  // trigger as the child's direct trigger. The grouping remains bounded and
  // runs only while producing a report, never during page recording.
  const completedById = new Map();
  for (const op of spans) if (op.operationId&&op.pageId&&op.traceGroup){const k=JSON.stringify([op.pageId,op.traceGroup,op.operationId]);completedById.set(k,completedById.has(k)?null:op);}
  const causeGroups = new Map();
  let directTriggers = 0, inheritedTriggers = 0, missingTriggers = 0;
  let explicitReasons = 0, missingReasons = 0;
  for (const op of spans) {
    if (!Number.isFinite(op.durationMs)) continue;
    const parent = op.parentOperationId&&op.pageId&&op.traceGroup ? completedById.get(JSON.stringify([op.pageId,op.traceGroup,op.parentOperationId])) : null;
    const inherited = !op.trigger && parent?.trigger ? parent.trigger : null;
    const trigger = op.trigger || inherited || null;
    const source = op.trigger ? 'direct' : inherited ? 'parent' : 'not-provided';
    if (source === 'direct') directTriggers++;
    else if (source === 'parent') inheritedTriggers++;
    else missingTriggers++;
    if (op.reason) explicitReasons++; else missingReasons++;
    op.reportingTrigger = trigger;
    op.reportingTriggerSource = source;
    const label = `${op.feature} · ${op.operation}`;
    const key = JSON.stringify([label,trigger,op.reason,source]);
    const row = causeGroups.get(key) || {feature:op.feature,operation:op.operation,
      trigger:trigger||'not provided',reason:op.reason||'not provided',
      triggerSource:source,runs:0,totalMs:0,maxMs:0,slow50:0,errors:0,cancelled:0};
    row.runs++; row.totalMs+=op.durationMs;
    row.maxMs=Math.max(row.maxMs,op.durationMs);
    if (op.durationMs>=50) row.slow50++;
    if (qolOutcomeIsError(op.outcome)) row.errors++;
    if (SCI_REPORT.outcomeClass(op.outcome)==='cancelled') row.cancelled++;
    causeGroups.set(key,row);
  }
  const roundMs = value => Math.round(value*10)/10;
  const topReasons = [...causeGroups.values()].sort((a,b)=>b.totalMs-a.totalMs||b.maxMs-a.maxMs)
    .slice(0,12).map(row=>({...row,totalMs:roundMs(row.totalMs),maxMs:roundMs(row.maxMs)}));
  const slowExamples = spans.filter(op=>Number.isFinite(op.durationMs) && op.durationMs>=50)
    .sort((a,b)=>b.durationMs-a.durationMs).slice(0,12).map(op=>({
      feature:op.feature,operation:op.operation,trigger:op.reportingTrigger||'not provided',
      triggerSource:op.reportingTriggerSource,reason:op.reason||'not provided',
      phase:op.phase||'not provided',outcome:op.outcome||'unknown',
      durationMs:roundMs(op.durationMs),activeMs:op.activeMs,synchronousCallMs:op.synchronousCallMs,queueDelayMs:op.queueDelayMs,
      scanned:Number(op.counts?.scanned||0),changed:Number(op.counts?.changed||0),
      skipped:Number(op.counts?.skipped||0)
    }));
  const attribution = {directTriggers,inheritedTriggers,missingTriggers,
    explicitReasons,missingReasons,topReasons,slowExamples,
    interpretation:'Only directly published triggers/reasons are confirmed. Parent triggers are explicitly marked inherited; wall time may include asynchronous waiting and does not establish main-thread CPU use.'};

  const opGroups = new Map();
  for (const op of spans) {
    if (!Number.isFinite(op.durationMs)) continue;
    const label = `${op.feature || 'unknown'} · ${op.operation || 'operation'}`;
    const x = opGroups.get(label) || {label,feature:op.feature||'unknown',operation:op.operation||'operation',runs:0,totalMs:0,maxMs:0,durations:[],errors:0,cancelled:0,scanned:0,changed:0};
    x.runs++; x.totalMs += op.durationMs; x.maxMs = Math.max(x.maxMs, op.durationMs); x.durations.push(op.durationMs);
    if (qolOutcomeIsError(op.outcome)) x.errors++;
    if (SCI_REPORT.outcomeClass(op.outcome)==='cancelled') x.cancelled++;
    const c=op.counts||{}; x.scanned += Number(c.scanned||0); x.changed += Number(c.changed||0);
    opGroups.set(label,x);
  }
  const topOps=[...opGroups.values()].map(x=>({
    label:x.label,feature:x.feature,operation:x.operation,runs:x.runs,totalMs:Math.round(x.totalMs*10)/10,
    avgMs:x.runs?Math.round(x.totalMs/x.runs*10)/10:0,medianMs:Math.round(median(x.durations)*10)/10,
    p95Ms:Math.round(percentile(x.durations,0.95)*10)/10,maxMs:Math.round(x.maxMs*10)/10,
    errors:x.errors,cancelled:x.cancelled,scanned:x.scanned,changed:x.changed
  })).sort((a,b)=>b.totalMs-a.totalMs || b.maxMs-a.maxMs).slice(0,20);
  const operationOutcomes={completed:0,cancelled:0,error:0,skipped:0,unknown:0};for(const op of spans)operationOutcomes[SCI_REPORT.outcomeClass(op.outcome)]++;
  const operationTotalMs=spans.reduce((n,x)=>n+(Number.isFinite(x.durationMs)?x.durationMs:0),0);
  const elapsedByStream = new Map();
  let reportedActiveMs = 0, reportedSyncMs = 0, reportedQueueMs = 0;
  let activeSamples = 0, syncSamples = 0, queueSamples = 0;
  for (const op of spans) {
    if (Number.isFinite(op.activeMs)) {activeSamples++;reportedActiveMs += op.activeMs;}
    if (Number.isFinite(op.synchronousCallMs)) {syncSamples++;reportedSyncMs += op.synchronousCallMs;}
    if (Number.isFinite(op.queueDelayMs)) {queueSamples++;reportedQueueMs += op.queueDelayMs;}
    if (Number.isFinite(op.startTs) && Number.isFinite(op.endTs) && op.endTs >= op.startTs) {
      const key = JSON.stringify([op.pageId||null,op.traceGroup||null]);
      const rows = elapsedByStream.get(key) || [];
      rows.push([op.startTs, op.endTs]); elapsedByStream.set(key, rows);
    }
  }
  const timingSummary = {
    spanWallSumMs:Math.round(operationTotalMs*10)/10,
    unionElapsedPerStreamMs:Math.round([...elapsedByStream.values()].reduce((n, rows) => n+intervalUnionMs(rows),0)*10)/10,
    activeSamples, reportedActiveSumMs:Math.round(reportedActiveMs*10)/10,
    synchronousCallSamples:syncSamples,reportedSynchronousCallSumMs:Math.round(reportedSyncMs*10)/10,
    queueSamples,reportedQueueDelaySumMs:Math.round(reportedQueueMs*10)/10,
    interpretation:'Span wall-time sums double count nested and parallel operations; union elapsed is grouped by page and known trace group (unknown groups are combined within their page); it sums independent tabs. QoL-reported active/synchronous/queue timings are non-additive measurements and not browser CPU time. Never subtract them to invent unmeasured CPU time.'
  };

  const schedulerEvents = q.filter(e => e.category === 'scheduler' || /schedule|scheduler|defer|coalesce|queue|lane|idle-slice/i.test(`${e.subtype||''} ${e.operation||''}`));
  const queueDelays=schedulerEvents.map(e=>Number(e.queueDelayMs ?? e.payload?.queueDelayMs)).filter(Number.isFinite);
  const scheduler = {
    events:schedulerEvents.length,
    deferred:schedulerEvents.filter(e=>/defer|deferred/i.test(`${e.subtype||''} ${e.outcome||''}`)).length,
    coalesced:schedulerEvents.filter(e=>/coalesc/i.test(`${e.subtype||''} ${e.outcome||''}`)).length,
    skipped:schedulerEvents.filter(e=>/skip|skipped/i.test(`${e.subtype||''} ${e.outcome||''}`)).length,
    ran:schedulerEvents.filter(e=>/run|execute|executed|complete|end/i.test(`${e.subtype||''} ${e.outcome||''}`)).length,
    queueDelaySamples:queueDelays.length,
    avgQueueDelayMs:queueDelays.length?Math.round(queueDelays.reduce((a,b)=>a+b,0)/queueDelays.length*10)/10:0,
    p95QueueDelayMs:queueDelays.length?Math.round(percentile(queueDelays,0.95)*10)/10:0
  };

  const storageEvents=q.filter(e=>e.category==='storage'||/^storage[-_:]/i.test(e.subtype||'')||/storage/i.test(e.operation||''));
  const storageGroups=new Map();
  let storageReads=0,storageWrites=0,storageTotalMs=0;
  for(const e of storageEvents){
    const action=/read|get/i.test(`${e.subtype||''} ${e.operation||''}`)?'read':(/write|set|put|flush|delete/i.test(`${e.subtype||''} ${e.operation||''}`)?'write':'other');
    if(action==='read')storageReads++; if(action==='write')storageWrites++;
    const ms=Number(e.durationMs??e.payload?.durationMs)||0;storageTotalMs+=ms;
    const key=e.storageKey||e.payload?.key||e.payload?.storageKey||'(unknown)';
    const backend=e.storageBackend||e.payload?.backend||e.payload?.storageBackend||'unknown';
    const gkey=`${backend}|${key}`; const x=storageGroups.get(gkey)||{key,backend,events:0,reads:0,writes:0,totalMs:0,maxMs:0,bytes:0,records:0};
    x.events++; if(action==='read')x.reads++; if(action==='write')x.writes++;x.totalMs+=ms;x.maxMs=Math.max(x.maxMs,ms);x.bytes+=Number(e.approxBytes||e.payload?.approxBytes||0);x.records+=Number(e.records||e.payload?.records||0);storageGroups.set(gkey,x);
  }
  const storageTop=[...storageGroups.values()].map(x=>({...x,totalMs:Math.round(x.totalMs*10)/10,maxMs:Math.round(x.maxMs*10)/10})).sort((a,b)=>b.totalMs-a.totalMs||b.events-a.events).slice(0,12);

  const networkEvents=q.filter(e=>e.category==='network'||/^network[-_:]/i.test(e.subtype||''));
  const networkEnds=networkEvents.filter(e=>/end|response|complete|completed|failed/i.test(e.subtype||''));
  const networkGroups=new Map();let networkErrors=0,networkCancelled=0,networkTotalMs=0;
  for(const e of networkEnds){
    const endpoint=e.requestedUrl||e.payload?.endpoint||e.payload?.requestedUrl||'(unknown)';const feature=e.feature||'unknown';const ms=Number(e.durationMs??e.payload?.durationMs)||0;networkTotalMs+=ms;
    const status=Number((e.status ?? e.payload?.status) || 0);const cancelled=SCI_REPORT.outcomeClass(normalizedQolOutcome(e.outcome??e.payload?.outcome??e.payload?.result))==='cancelled';const bad=(status>=400)||qolOutcomeIsError(e.outcome ?? e.payload?.outcome ?? e.payload?.result)||(!cancelled&&e.payload?.ok===false);if(bad)networkErrors++;if(cancelled)networkCancelled++;
    const key=`${feature}|${endpoint}`;const x=networkGroups.get(key)||{feature,endpoint,count:0,errors:0,totalMs:0,maxMs:0};x.count++;x.errors+=bad?1:0;x.totalMs+=ms;x.maxMs=Math.max(x.maxMs,ms);networkGroups.set(key,x);
  }
  const networkTop=[...networkGroups.values()].map(x=>({...x,totalMs:Math.round(x.totalMs*10)/10,avgMs:x.count?Math.round(x.totalMs/x.count*10)/10:0,maxMs:Math.round(x.maxMs*10)/10})).sort((a,b)=>b.totalMs-a.totalMs||b.count-a.count).slice(0,12);

  const workerEvents=q.filter(e=>e.category==='worker'||/worker|heartbeat|helper/i.test(`${e.subtype||''} ${e.operation||''} ${e.feature||''}`));
  const workerGroups=new Map();
  const workers={events:workerEvents.length,starts:0,ready:0,jobs:0,heartbeats:0,throttled:0,restarts:0,closed:0,top:[]};
  for(const e of workerEvents){
    const text=`${e.subtype||''} ${e.operation||''}`.toLowerCase();
    if(/create|start|spawn/.test(text))workers.starts++;if(/ready/.test(text))workers.ready++;if(/job|item|request/.test(text))workers.jobs++;if(/heartbeat/.test(text))workers.heartbeats++;if(/throttl|background-delay|timer-gap/.test(text))workers.throttled++;if(/restart|replace/.test(text))workers.restarts++;if(/close|closed|stop|complete/.test(text))workers.closed++;
    const label=e.feature||e.payload?.workerType||e.workerGroup||'worker'; const x=workerGroups.get(label)||{label,events:0,jobs:0,throttled:0,restarts:0};x.events++;if(/job|item|request/.test(text))x.jobs++;if(/throttl|background-delay|timer-gap/.test(text))x.throttled++;if(/restart|replace/.test(text))x.restarts++;workerGroups.set(label,x);
  }
  workers.top=[...workerGroups.values()].sort((a,b)=>b.events-a.events).slice(0,10);

  const longTasks=events.filter(e=>e.type==='performance'&&e.subtype==='long-task'&&Number.isFinite(e.entryStartTs)&&Number.isFinite(e.entryEndTs)&&e.entryStartTs>0&&e.entryEndTs>e.entryStartTs&&!!e.pageId);
  const byPage=new Map();for(const op of spans){if(!op.pageId||!Number.isFinite(op.startTs)||!Number.isFinite(op.endTs)||op.endTs<=op.startTs)continue;const a=byPage.get(op.pageId)||[];a.push(op);byPage.set(op.pageId,a);}for(const a of byPage.values())a.sort((x,y)=>x.startTs-y.startTs);
  let ltOverlapCount=0,totalOverlapMs=0;const overlapFeatures=new Map();
  const overlapContext=new Map();
  const stallExamples=[];
  for(const lt of longTasks){
    const list=byPage.get(lt.pageId)||[];
    const allIntervals=[];
    const featureIntervals=new Map();
    const contextIntervals=new Map();
    const candidates=[];
    for(const op of list){
      if(op.startTs>lt.entryEndTs)break;
      if(op.endTs<lt.entryStartTs)continue;
      const start=Math.max(op.startTs,lt.entryStartTs),end=Math.min(op.endTs,lt.entryEndTs);
      if(end<=start)continue;
      allIntervals.push([start,end]);
      const k=op.feature||'unknown';const a=featureIntervals.get(k)||[];a.push([start,end]);featureIntervals.set(k,a);
      const key=JSON.stringify([op.feature,op.operation,op.reportingTrigger,op.reason,op.reportingTriggerSource]);
      const intervals=contextIntervals.get(key)||[];intervals.push([start,end]);contextIntervals.set(key,intervals);
      if(Number(lt.durationMs||0)>=200) candidates.push({feature:op.feature,operation:op.operation,
        trigger:op.reportingTrigger||'not provided',triggerSource:op.reportingTriggerSource,
        reason:op.reason||'not provided',overlapMs:Math.round((end-start)*10)/10});
    }
    if(allIntervals.length){
      ltOverlapCount++;
      totalOverlapMs+=intervalUnionMs(allIntervals);
      for(const [feature,intervals] of featureIntervals) overlapFeatures.set(feature,(overlapFeatures.get(feature)||0)+intervalUnionMs(intervals));
      for(const [key,intervals] of contextIntervals) {
        const row=overlapContext.get(key)||{context:JSON.parse(key),longTasks:0,overlapMs:0};
        row.longTasks++;row.overlapMs+=intervalUnionMs(intervals);overlapContext.set(key,row);
      }
    }
    if(Number(lt.durationMs||0)>=200 && candidates.length){
      candidates.sort((a,b)=>b.overlapMs-a.overlapMs);
      stallExamples.push({ts:eventTs(lt),durationMs:Math.round(Number(lt.durationMs||0)*10)/10,
        candidateOperations:candidates.slice(0,3)});
    }
  }
  stallExamples.sort((a,b)=>b.durationMs-a.durationMs);
  const topTriggerOverlaps=[...overlapContext.values()].sort((a,b)=>b.overlapMs-a.overlapMs)
    .slice(0,10).map(row=>({feature:row.context[0],operation:row.context[1],
      trigger:row.context[2]||'not provided',reason:row.context[3]||'not provided',
      triggerSource:row.context[4]||'not-provided',longTasks:row.longTasks,
      overlapMs:Math.round(row.overlapMs*10)/10}));
  const overlapTop=[...overlapFeatures.entries()].sort((a,b)=>b[1]-a[1]).slice(0,10).map(([feature,ms])=>({feature,overlapMs:Math.round(ms*10)/10}));

  return {
    events:q.length,rawEvents:qRaw.length,deduplicatedEvents:Math.max(0,qRaw.length-q.length),explicitTraceEvents,protocols:[...protocolCounts.entries()].map(([protocol,count])=>({protocol,count})).sort((a,b)=>b.count-a.count),
    sequenceGaps,sequenceGapEvents,sequenceStreams:sequence.streams,sequenceGapDetails:sequence.details,sequenceCoverage,sourceAggregates,traceVolume,traceLevel,
    traceBatches:{events:traceBatchEvents,maxBatchSize},
    operations:{count:spans.length,outcomes:operationOutcomes,totalMs:Math.round(operationTotalMs*10)/10,timingSummary,slow50:spans.filter(x=>(x.durationMs||0)>=50).length,slow200:spans.filter(x=>(x.durationMs||0)>=200).length,slow1000:spans.filter(x=>(x.durationMs||0)>=1000).length,top:topOps,attribution},
    scheduler,
    optionsDiagnostics:buildQolOptionsDiagnostics(q),
    featureDiagnostics:SCI_DIAG.featureEvidence(q),
    ratingLookup:SCI_DIAG.lookupEvidence(q),
    storage:{events:storageEvents.length,reads:storageReads,writes:storageWrites,totalMs:Math.round(storageTotalMs*10)/10,top:storageTop},
    network:{events:networkEvents.length,completed:networkEnds.length,errors:networkErrors,cancelled:networkCancelled,totalMs:Math.round(networkTotalMs*10)/10,top:networkTop},
    workers,
    settingsChanges:q.filter(e=>e.category==='settings'||/setting-change|settings-change/i.test(e.subtype||'')).length,
    userActions:q.filter(e=>e.category==='user-action'||/user-action/i.test(e.subtype||'')).length,
    performanceActions:q.filter(e=>e.category==='performance'||/performance-mode|quiet-(?:start|end)|pressure|startup-quiet|reply-quiet/i.test(e.subtype||'')).length,
    errorEvents:q.filter(e=>e.category==='error'||/error|failed|failure|exception/i.test(e.subtype||'')||e.outcome==='failed').length,
    backgroundEvents:q.filter(e=>e.category==='background'||e.module==='background'||e.payload?.origin==='background'||e.meta?.origin==='background').length,
    longTaskCorrelation:{supported:longTasks.length>0,longTasksChecked:longTasks.length,operationSpansAvailable:[...byPage.values()].reduce((n,a)=>n+a.length,0),longTasksOverlappingQol:ltOverlapCount,totalOverlapMs:Math.round(totalOverlapMs*10)/10,topFeatures:overlapTop,topTriggerOverlaps,stallExamples:stallExamples.slice(0,8)}
  };
}


// Native Memory Probe observability is deliberately evidence-only: the probe
// runs in QoL's separate extension worker, which Inspector cannot interrogate.
// Only explicit v2 diagnostics can prove a probe outcome; page GETs are separate.
function buildNativeMemoryProbeDiagnostics(events) {
  // QoL v0.2.62 emits feature-event: check-attempted, check-succeeded,
  // check-failed. The safe payload uses a status such as baseline, unchanged,
  // succeeded, auth-not-ready, rate-limited, cooldown, etc. Do not infer GET
  // success from page network requests (QoL's request runs in its own worker).
  const completedStatuses = new Set([
    'baseline','initial-baseline','unchanged','succeeded','changes-detected','changes detected',
    'auth-not-ready','auth-rejected','http-failed','invalid-chat-or-auth',
    'access-denied','cooldown','already-checking','rate-limited','server-unavailable',
    'timeout','request-error','extension-error','baseline-storage-error',
    'unknown-response-shape','memory-list-too-large','unexpected-error',
    'success','failed'
  ]);
  const successStatuses = new Set(['baseline','initial-baseline','unchanged','succeeded','changes-detected','changes detected','success']);
  const pageReads = events.filter(e => e.type === 'network' &&
    /\/conversations\/(?:[0-9a-f-]{36}|:id)\/memories(?:[/?#]|$)/i.test(String(e.url || e.finalUrl || e.requestedUrl || '')));
  const rows = [];
  for (const e of events) {
    if (e.type !== 'qol') continue;
    const feature = String(e.feature || '').toLowerCase();
    const operation = String(e.operation || '').toLowerCase();
    const subtype = String(e.subtype || '').toLowerCase();
    if (!/(?:native[-_]?memory[-_]?probe|memory[-_]?quality[-_]?probe|memory[-_]?check)/.test([feature,operation,subtype].join(' '))) continue;
    // Do not trust arbitrary future probe payloads. Take only the explicit
    // already-privacy-filtered count/status fields; never export Memory IDs,
    // content, request URLs, user IDs, or per-memory hashes.
    const meta = e.meta && typeof e.meta === 'object' ? e.meta : {};
    const payload = e.payload && typeof e.payload === 'object' ? e.payload : {};
    const nested = payload.meta && typeof payload.meta === 'object' ? payload.meta : {};
    const merged = {...nested,...payload,...meta};
    const reported = String(merged.probeStatus || merged.status || merged.outcome || e.outcome || '')
      .toLowerCase().trim().replace(/_/g,'-').slice(0,80);
    const isAttempt = /check-attempted|probe-attempted|probe-start|check-start/.test(subtype);
    const isCompletion = /check-succeeded|check-failed|probe-result|check-result|probe-complete|check-complete|operation-end/.test(subtype);
    const status = !isAttempt && completedStatuses.has(reported) ? reported
      : isCompletion ? 'outcome-not-published' : 'activity-only';
    const bounded = key => { const n = Number(merged[key]); return merged[key] != null && Number.isFinite(n) && n >= 0 && n <= 5000 ? Math.floor(n) : null; };
    const rawHttp = merged.httpStatus ?? merged.httpCode ?? e.status;
    const http = Number(rawHttp);
    const duration = Number(merged.durationMs ?? merged.elapsedMs ?? e.durationMs);
    rows.push({ts:eventTs(e), status, source:'qol-diagnostic',
      httpStatus:Number.isInteger(http) && http >= 100 && http <= 599 ? http : null,
      durationMs:Number.isFinite(duration) && duration >= 0 && duration <= 120000 ? Math.round(duration) : null,
      count:bounded('count'),added:bounded('added'),removed:bounded('removed'),updated:bounded('updated'),
      changed:merged.changed === true, baseline:merged.baseline === true,
      success:status !== 'activity-only' && status !== 'outcome-not-published' &&
        (successStatuses.has(status) || (merged.ok === true && completedStatuses.has(status)))});
  }
  // One result per completion, not per started attempt or QoL heartbeat.
  const results = rows.filter(r => r.status !== 'activity-only' && r.status !== 'outcome-not-published');
  const traceSettings = events.filter(e => e.type === 'performance' && e.subtype === 'qol-trace-capture-config');
  const enabledChecks = traceSettings.filter(e => e.enabled === true).length;
  const disabledChecks = traceSettings.filter(e => e.enabled === false).length;
  const successes = results.filter(r => r.success).length;
  return {
    diagnosticCaptureChecks:traceSettings.length,
    tracingEnabledChecks:enabledChecks,
    tracingDisabledChecks:disabledChecks,
    observationReason:results.length ? 'explicit-QoL-result' : rows.length ? 'only-activity-events' :
      traceSettings.length && !enabledChecks ? 'QoL-internals-tracing-disabled' :
      'no-QoL-probe-result-published-or-visible',
    explicitProbeEvents:rows.length, attemptedEvents:rows.filter(r=>r.status==='activity-only').length,
    verifiedResults:results.length, successResults:successes, failureResults:results.length-successes,
    observation:results.length ? 'explicit-probe-result' : rows.length ? 'probe-activity-only' : 'not-observed',
    latest:results.length ? results[results.length-1] : null,
    nativePageMemoryReads:pageReads.length,
    statusCounts:Object.entries(rows.reduce((a,r)=>(a[r.status]=(a[r.status]||0)+1,a),{}))
      .map(([status,count])=>({status,count})),
    note:'QoL v0.2.62 emits privacy-safe Memory Probe status when normal or detailed v2 tracing is enabled. A missing event does not prove that the background probe failed. HTTP 200 is not inferred when QoL does not supply a status code.'
  };
}

// QoL v0.2.62 can tell Inspector when its message-bookmark stars are created,
// reused or repaired. These are QoL-reported counts, not evidence of a specific
// CSS positioning defect and not a reason to add another DOM observer.
function buildMessageBookmarkDiagnostics(events) {
  const rows = events.filter(e=>e.type==='qol' && e.feature==='message-bookmarks' &&
    /^(?:star-reconciled|slow-star-pass)/.test(String(e.subtype||'')));
  const bounded = (obj,key) => {
    const v=obj && obj[key];
    const n=Number(v);
    return v!=null && Number.isFinite(n) && n>=0 && n<=100000 ? n : 0;
  };
  const out={events:rows.length, reconciliations:0, slowPasses:0, starsCreated:0,
    starsRepaired:0, starsReused:0, waitingForToolbar:0, slowestPassMs:0,
    slowPassTotalMs:0, examinedOnSlowPasses:0};
  for(const e of rows) {
    const p=e.payload && typeof e.payload==='object' ? e.payload : {};
    const m=e.meta && typeof e.meta==='object' ? e.meta : {};
    const v={...p,...m};
    if(String(e.subtype).startsWith('star-reconciled')) {
      out.reconciliations++;
      out.starsCreated+=bounded(v,'created');out.starsRepaired+=bounded(v,'repaired');
      out.starsReused+=bounded(v,'reused');out.waitingForToolbar+=bounded(v,'waiting');
    } else {
      out.slowPasses++;
      const ms=bounded(v,'durationMs') || bounded(e,'durationMs');
      out.slowestPassMs=Math.max(out.slowestPassMs,ms);
      out.slowPassTotalMs+=ms;
      out.examinedOnSlowPasses+=bounded(v,'examined');
    }
  }
  return out;
}

function buildPageStoragePressureDiagnostics(events) {
  const starts = events.filter(e=>e.type==='lifecycle' && e.subtype==='page-start').slice().sort((a,b)=>eventTs(a)-eventTs(b));
  const writes = events.filter(e=>e.type==='storage' && e.subtype==='localStorage-set');
  const removals = events.filter(e=>e.type==='storage' && e.subtype==='localStorage-remove');
  const draftRemovalSummaries = events.filter(e=>e.type==='storage' && e.subtype==='sessionStorage-draft-remove-summary');
  const draftRemovalSingles = events.filter(e=>e.type==='storage' && e.subtype==='sessionStorage-remove' && /(?:^|[.:])chatDraft:/i.test(String(e.key||'')));
  const localDraftActivity = events.filter(e=>e.type==='storage' && e.subtype==='localStorage-draft-activity-summary');
  const localDraftWrites = localDraftActivity.reduce((n,e)=>n+Math.max(0,Number(e.writes)||0),0);
  const localDraftRemovals = localDraftActivity.reduce((n,e)=>n+Math.max(0,Number(e.removals)||0),0);
  const suppressedLocalWrites = events.reduce((n,e)=>e.type==='storage'&&e.subtype==='localStorage-write-burst' ? n+Math.max(0,Number(e.suppressedWrites??e.writes)||0) : n,0);
  const xhr = events.filter(e=>e.type==='network' && e.subtype==='xhr-response');
  let maxFiveMinuteStarts=0, left=0;
  for (let right=0;right<starts.length;right++) {
    while(eventTs(starts[right])-eventTs(starts[left])>300000) left++;
    maxFiveMinuteStarts=Math.max(maxFiveMinuteStarts,right-left+1);
  }
  const byKey=new Map();
  const isDraftStorageKey = key => /(?:^|[.:])chatDraft:/i.test(String(key||''));
  const safeKey = key => String(key||'unknown')
    .replace(/[0-9a-f]{8}-[0-9a-f-]{27,}/ig,':id')
    .replace(/\b[0-9a-f]{24,}\b/ig,':id')
    .replace(/^(isPartner_).+/i,'$1:id')
    .slice(0,70);
  for (const e of writes) {
    const k=isDraftStorageKey(e.key || e.storageKey) ? 'spicychat.chatDraft:*' : safeKey(e.key || e.storageKey);
    byKey.set(k,(byKey.get(k)||0)+1);
  }
  for (const e of localDraftActivity) byKey.set('spicychat.chatDraft:*', (byKey.get('spicychat.chatDraft:*')||0)+Math.max(0,Number(e.writes)||0));
  return {
    pageStarts:starts.length, maxFiveMinutePageStarts:maxFiveMinuteStarts,
    storageSetEvents:writes.length + suppressedLocalWrites + localDraftWrites,
    storageRemoveEvents:removals.length + localDraftRemovals,
    storageSetRecordEvents:writes.length, storageRemoveRecordEvents:removals.length,
    localDraftWrites:localDraftWrites + writes.filter(e=>/(?:^|[.:])chatDraft:/i.test(String(e.key||''))).length,
    localDraftRemovals:localDraftRemovals + removals.filter(e=>/(?:^|[.:])chatDraft:/i.test(String(e.key||''))).length,
    localDraftSummaryEvents:localDraftActivity.length,
    sessionDraftRemovals:draftRemovalSingles.length + draftRemovalSummaries.reduce((n,e)=>n+(Number(e.removals)||0),0),
    sessionDraftSummaryEvents:draftRemovalSummaries.length,
    xhrResponses:xhr.length,
    leadingWriteKeys:[...byKey].sort((a,b)=>b[1]-a[1]).slice(0,6).map(([key,count])=>({key,count})),
    interpretation:maxFiveMinuteStarts>=20 ? 'high-page-start-burst' : maxFiveMinuteStarts>=10 ? 'moderate-page-start-burst' : 'no-significant-page-start-burst',
    note:'Frequent starts and writes may reflect deliberate testing, reloads, multiple tabs, or site behavior. This report does not determine the cause.'
  };
}

function buildPageStartupCostDiagnostics(events) {
  const starts = new Map();
  for (const event of events) {
    if (event.type === 'lifecycle' && event.subtype === 'page-start' && event.pageId) {
      const ts = eventTs(event);
      if (!starts.has(event.pageId) || ts < starts.get(event.pageId).startedAt) {
        starts.set(event.pageId, {pageId:event.pageId, startedAt:ts, route:routeLabel(event.pageUrl||event.href||event.url).replace(/\b[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}\b/ig, ':id'),
          longTasks:0, longTaskMs:0, worstTaskMs:0, domMutations:0, qolRelated:0, qolOwned:0});
      }
    }
  }
  const windowMs = 10000;
  for (const event of events) {
    const row = starts.get(event.pageId);
    if (!row || eventTs(event) < row.startedAt || eventTs(event) - row.startedAt > windowMs) continue;
    if (event.type === 'performance' && event.subtype === 'long-task') {
      row.longTasks++;
      row.longTaskMs += Number(event.durationMs || 0);
      row.worstTaskMs = Math.max(row.worstTaskMs, Number(event.durationMs || 0));
    } else if (event.type === 'dom' && event.subtype === 'mutation-batch') {
      row.domMutations += Number(event.stats?.totalMutations || 0);
      row.qolRelated += Number(event.stats?.qolRelated || 0);
      row.qolOwned += Number(event.stats?.qolOwned || 0);
    }
  }
  const samples = [...starts.values()].map(row => ({...row, longTaskMs:Math.round(row.longTaskMs*10)/10,
    worstTaskMs:Math.round(row.worstTaskMs*10)/10}));
  const measured = samples.filter(x=>x.longTasks || x.domMutations);
  return {windowMs, pageStarts:samples.length, measured:samples.length ? measured.length : 0,
    avgBlockingMs:measured.length ? Math.round(measured.reduce((n,x)=>n+x.longTaskMs,0)/measured.length*10)/10 : 0,
    highestBlocking:samples.slice().sort((a,b)=>b.longTaskMs-a.longTaskMs).slice(0,8),
    note:'First ten seconds after page start; QoL-related is heuristic classification and QoL-owned is explicit DOM ownership, not measured QoL execution time.'};
}

function buildPageStartupSessions(events) {
  const starts = events.filter(e=>e.type==='lifecycle'&&e.subtype==='page-start').slice().sort((a,b)=>eventTs(a)-eventTs(b));
  const sessions=[];let current=null;
  for(const e of starts){
    const ts=eventTs(e),url=String(e.pageUrl||e.href||e.url||'');
    if(!current||ts-current.lastTs>90000){
      current={startTs:ts,lastTs:ts,starts:0,cloneStarts:0,workerStarts:0,tabIds:new Set(),routeTabCounts:new Map()};
      sessions.push(current);
    }
    current.lastTs=ts;current.starts++;
    if (/(?:[?&])dsQolLorebookClone(?:=|&|$)/i.test(url))current.cloneStarts++;
    if (/(?:[?&])dsQol(?:RecommendationWorker|BotStatusWorker)|dsQuickDislike|dsListingRefill/i.test(url) || /qol-.*worker/i.test(String(e.pageRole||'')))current.workerStarts++;
    if(Number.isInteger(e.tabId))current.tabIds.add(e.tabId);
    // Same route and same tab starting repeatedly is a lead, not proof of
    // unwanted reload. Avoid leaking IDs, URL parameters and page contents.
    const tab=Number.isInteger(e.tabId)?e.tabId:'unknown';
    const key=`${tab}|${routeLabel(url)}`;
    current.routeTabCounts.set(key,(current.routeTabCounts.get(key)||0)+1);
  }
  const summarized=sessions.filter(s=>s.starts>=2).map(s=>({
    startTs:s.startTs,endTs:s.lastTs,durationMs:s.lastTs-s.startTs,
    pageStarts:s.starts,cloneStarts:s.cloneStarts,workerStarts:s.workerStarts,
    distinctTabs:s.tabIds.size,repeatedSameTabRouteStarts:[...s.routeTabCounts.values()].reduce((n,c)=>n+Math.max(0,c-1),0)
  }));
  return {sessions:sessions.length,multiStartSessions:summarized.length,
    top:summarized.sort((a,b)=>b.pageStarts-a.pageStarts).slice(0,8),
    clonePageStarts:summarized.reduce((n,s)=>n+s.cloneStarts,0),
    note:'Page starts may be intentional new tabs, clone actions, helper workers or reloads. Same-tab/route repeats are candidates for review, not confirmed loops.'};
}

function buildPageSessionComparison(events) {
  const sessions = new Map();
  const longByPage = new Map();
  const pressureByPage = new Map();
  const genByPage = new Map();
  const round = x => Math.round(x * 10) / 10;
  const sorted = events.slice().sort((a,b)=>eventTs(a)-eventTs(b));
  for (const e of sorted) {
    if (!e.pageId) continue;
    const ts = eventTs(e);
    if (e.type === 'lifecycle' && e.subtype === 'page-start') {
      const row = sessions.get(e.pageId);
      if (!row || ts < row.startedAt) {
        sessions.set(e.pageId, {pageId:e.pageId,startedAt:ts,lastAt:ts,
          route:routeLabel(e.pageUrl||e.url||e.href||'').replace(/\b[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}\b/ig, ':id').replace(/\b[0-9]{8,}\b/g, ':id'), generations:0,
          longTasks:0,longTaskMs:0,worstTaskMs:0,startupLongTaskMs:0,
          domMutations:0,qolOwnedMutations:0,qolRelatedMutations:0,
          lagSpikes:0,backendTotalMs:0,backendCount:0});
      }
    }
    if (e.type === 'performance' && e.subtype === 'long-task') {
      const items = longByPage.get(e.pageId)||[];items.push(e);longByPage.set(e.pageId,items);
    }
    if (e.type === 'performance' && e.subtype === 'page-pressure') {
      const items = pressureByPage.get(e.pageId)||[];items.push(e);pressureByPage.set(e.pageId,items);
    }
    if (isChatSuccessResponse(e)) {
      const items = genByPage.get(e.pageId)||[];items.push(e);genByPage.set(e.pageId,items);
    }
  }
  for (const e of sorted) {
    const row = sessions.get(e.pageId);if (!row) continue;
    const ts = eventTs(e);if (ts < row.startedAt) continue;
    row.lastAt=Math.max(row.lastAt,ts);
    if (e.type === 'performance' && e.subtype === 'long-task') {
      const ms = Number(e.durationMs)||0;
      row.longTasks++;row.longTaskMs+=ms;row.worstTaskMs=Math.max(row.worstTaskMs,ms);
      if (ts-row.startedAt <= 10000) row.startupLongTaskMs+=ms;
    } else if (e.type === 'performance' && e.subtype === 'auto-lag-spike') row.lagSpikes++;
    else if (e.type === 'dom' && e.subtype === 'mutation-batch') {
      row.domMutations+=Number(e.stats?.totalMutations)||0;
      row.qolOwnedMutations+=Number(e.stats?.qolOwned)||0;
      row.qolRelatedMutations+=Number(e.stats?.qolRelated)||0;
    } else if (isChatSuccessResponse(e)) {
      row.generations++;
      if (Number.isFinite(e.durationMs)) {row.backendTotalMs+=e.durationMs;row.backendCount++;}
    }
  }
  const result=[];
  for (const row of sessions.values()) {
    const p=pressureByPage.get(row.pageId)||[];
    const heap=p.filter(e=>Number.isFinite(e.jsHeapUsedBytes));
    const mounted=p.map(e=>Number(e.mountedMessages)).filter(Number.isFinite);
    const l=longByPage.get(row.pageId)||[];
    const post=[];
    for (const g of genByPage.get(row.pageId)||[]) {
      const ts=Number.isFinite(g.responseReceivedAt)?g.responseReceivedAt:eventTs(g);
      const win=rangeForSorted(l,ts,ts+8000);
      post.push(win.reduce((n,e)=>n+(Number(e.durationMs)||0),0));
    }
    const qolVersion=p.map(e=>String(e.qolIdentity?.version||'')).filter(Boolean).slice(-1)[0]||null;
    result.push({pageId:row.pageId,startedAt:row.startedAt,durationMs:Math.max(0,row.lastAt-row.startedAt),
      route:row.route,qolVersion,generations:row.generations,longTasks:row.longTasks,
      longTaskMs:round(row.longTaskMs),worstTaskMs:round(row.worstTaskMs),startupLongTaskMs:round(row.startupLongTaskMs),
      lagSpikes:row.lagSpikes,domMutations:row.domMutations,
      qolOwnedMutations:row.qolOwnedMutations,qolRelatedMutations:row.qolRelatedMutations,
      avgBackendMs:row.backendCount?round(row.backendTotalMs/row.backendCount):null,
      avgPostResponseBlockingMs:post.length?round(post.reduce((a,b)=>a+b,0)/post.length):null,
      p95PostResponseBlockingMs:post.length?round(percentile(post,0.95)):null,
      maxMountedMessages:mounted.length?Math.max(...mounted):null,
      firstHeapBytes:heap.length?heap[0].jsHeapUsedBytes:null,
      lastHeapBytes:heap.length?heap[heap.length-1].jsHeapUsedBytes:null,
      peakHeapBytes:heap.length?Math.max(...heap.map(e=>e.jsHeapUsedBytes)):null});
  }
  result.sort((a,b)=>b.generations-a.generations||b.longTaskMs-a.longTaskMs);
  const withGenerations=result.filter(x=>x.generations>0);
  return {totalPageSessions:result.length,chatSessions:withGenerations.length,
    topByGenerations:result.slice(0,12),
    worstStartups:result.slice().sort((a,b)=>b.startupLongTaskMs-a.startupLongTaskMs).slice(0,6),
    worstPerGeneration:withGenerations.slice().sort((a,b)=>(b.avgPostResponseBlockingMs||0)-(a.avgPostResponseBlockingMs||0)).slice(0,8),
    note:'Per-page comparisons are observational. Post-response windows can overlap; native Long Task time is not QoL-owned time. Heap growth is sample-to-sample, not an allocation trace; QoL-related DOM counts are heuristic.'};
}

// Diagnostic 5 batch (v0.1.3). All analyses consume existing captured
// records; they add no page listeners, network requests, or DOM observers.
function buildLorebookOperationDiagnostics(events) {
  const rows=[];
  for (const e of events) {
    if(e?.type!=='network'||!/(?:xhr|fetch)-response$/.test(e.subtype||'')) continue;
    let url; try {url=new URL(endpointUrl(e));} catch(_){continue;}
    if(!/(?:^|\.)nd-api\.com$|(?:^|\.)spicychat\.ai$/i.test(url.hostname))continue;
    const path=url.pathname, m=/^\/(?:api\/)?(?:v\d+\/)?lorebooks(?:\/([^/]+))?(?:\/(entries)(?:\/([^/]+))?)?\/?$/i.exec(path);
    if(!m)continue;
    const method=String(e.method||'GET').toUpperCase();
    const action=!m[1] ? (method==='GET'?'list':method==='POST'?'create-book':'book-other')
      :m[2] ? (method==='POST'?'create-entry':method==='GET'?'read-entry':method==='DELETE'?'delete-entry':method==='PUT'||method==='PATCH'?'update-entry':'entry-other')
        :(method==='GET'?'load-book-and-entries':method==='PUT'||method==='PATCH'?'update-book':method==='DELETE'?'delete-book':'book-other');
    const body=e.body&&typeof e.body==='object'&&!Array.isArray(e.body)?e.body:null;
    const entries=Array.isArray(body?.entries)?body.entries.length:null;
    const total=body?.num_entries==null?null:Number(body.num_entries);
    const pageId=e.pageId||'(no page)',bookId=m[1]||null;
    rows.push({ts:requestStartTs(e),end:eventTs(e),pageId,bookId,action,status:Number(e.status)||0,
      durationMs:Number(e.durationMs)||0,entryCount:entries,totalEntries:Number.isFinite(total)?total:null,
      cursorPresent:url.searchParams.has('lastSortPriority')||url.searchParams.has('cursor')||url.searchParams.has('last_id'),
      pageUrl:e.pageUrl||null});
  }
  rows.sort((a,b)=>a.ts-b.ts);
  const counts={},statuses={}; let errors=0;
  const pageStats=new Map(),books=new Map(),createGaps=[],followingRefreshes=[];
  const createsByPageBook=new Map();
  for(const r of rows){
    counts[r.action]=(counts[r.action]||0)+1;
    statuses[String(r.status)]=(statuses[String(r.status)]||0)+1;
    if(r.status===0||r.status>=400)errors++;
    const p=pageStats.get(r.pageId)||{pageId:r.pageId,route:routeLabel(r.pageUrl),requests:0,errors:0,firstTs:r.ts,lastTs:r.end};
    p.requests++;p.errors+=r.status===0||r.status>=400?1:0;p.firstTs=Math.min(p.firstTs,r.ts);p.lastTs=Math.max(p.lastTs,r.end);pageStats.set(r.pageId,p);
    if(!r.bookId)continue;
    const b=books.get(r.bookId)||{bookId:r.bookId,loads:0,creates:0,updates:0,deletes:0,errors:0,latestReportedTotal:null,maxEntriesInResponse:0,loadsWithCursor:0,firstTs:r.ts,lastTs:r.end};
    if(r.action==='load-book-and-entries'){b.loads++; if(r.cursorPresent)b.loadsWithCursor++; if(r.entryCount!=null)b.maxEntriesInResponse=Math.max(b.maxEntriesInResponse,r.entryCount);if(r.totalEntries!=null)b.latestReportedTotal=r.totalEntries;}
    if(r.action==='create-entry')b.creates++;if(r.action==='update-entry')b.updates++;if(r.action==='delete-entry')b.deletes++;
    if(r.status===0||r.status>=400)b.errors++;b.lastTs=Math.max(b.lastTs,r.end);books.set(r.bookId,b);
    if(r.action==='create-entry'&&r.status>=200&&r.status<300){
      const key=r.pageId+'|'+r.bookId;
      const list=createsByPageBook.get(key)||[];if(list.length)createGaps.push(r.ts-list[list.length-1].ts);list.push(r);createsByPageBook.set(key,list);
    }
  }
  // Nearest subsequent same-page/book load within 5s is *associated*, never
  // called a causally induced refresh; overlapping operations can be intentional.
  for(const r of rows){
    if(r.action!=='load-book-and-entries'||!r.bookId)continue;
    const list=createsByPageBook.get(r.pageId+'|'+r.bookId)||[];
    let lo=0,hi=list.length;
    while(lo<hi){const mid=(lo+hi)>>1;if(list[mid].end<=r.ts)lo=mid+1;else hi=mid;}
    if(lo>0&&r.ts-list[lo-1].end>=0&&r.ts-list[lo-1].end<=5000)followingRefreshes.push({delayMs:r.ts-list[lo-1].end,bookId:r.bookId,pageId:r.pageId});
  }
  const topBooks=[...books.values()].sort((a,b)=>b.creates+b.loads-a.creates-a.loads).slice(0,12);
  const recentActivity=rows.slice(-15).map(r=>({ts:r.ts,action:r.action,status:r.status,durationMs:r.durationMs,pageId:r.pageId,bookId:r.bookId,entriesInResponse:r.entryCount,reportedTotal:r.totalEntries,cursorPresent:r.cursorPresent}));
  const mismatches=topBooks.filter(b=>b.latestReportedTotal!=null&&b.latestReportedTotal>b.maxEntriesInResponse&&b.loads>0).map(b=>({bookId:b.bookId,reportedTotal:b.latestReportedTotal,largestObservedPage:b.maxEntriesInResponse,loads:b.loads,interpretation:'A larger reported total than any single observed page is not proof of missing entries; pagination/aggregation must be verified.'}));
  return {observedRequests:rows.length,byOperation:counts,statuses,errors,booksObserved:books.size,
    medianSuccessfulCreateSpacingMs:createGaps.length?Math.round(median(createGaps)):null,
    adjacentCreateToLoadPairs:followingRefreshes.length,
    medianCreateToLoadMs:followingRefreshes.length?Math.round(median(followingRefreshes.map(x=>x.delayMs))):null,
    observedCursorLoads:rows.filter(r=>r.action==='load-book-and-entries'&&r.cursorPresent).length,
    topBooks,recentActivity,paginationCandidates:mismatches,
    busiestPages:[...pageStats.values()].sort((a,b)=>b.requests-a.requests).slice(0,8),
    limitations:'Reads, writes, and nearby loads are network observations. The page may use multiple requests per UI operation. A reported entry total greater than a page response does not by itself prove an incomplete backup. No entry content, keywords, or cursor values are used.'};
}
function buildInspectorWorkerActivityDiagnostics(events,roleIndex=buildPageRoleIndex(events)) {
  const pages=new Map();
  const ensure=(pageId,role,ts)=>{const key=pageId||'(unattributed)';const p=pages.get(key)||{pageId:key,role:role||'unknown-worker',firstTs:ts,lastTs:ts,requestsObserved:0,resourceTimingOnly:0,summaryRequests:0,summaryEvents:0,responseErrors:0,statusCodes:{},uniqueCharacterIds:new Set(),endpointGroups:new Map(),longTasks:0,longTaskMs:0,closedObserved:false};p.firstTs=Math.min(p.firstTs,ts);p.lastTs=Math.max(p.lastTs,ts);pages.set(key,p);return p;};
  for(const [pageId,r] of roleIndex.pageRoles){if(/worker/i.test(r.role||''))ensure(pageId,r.role,r.startTs);}
  for(const e of events){
    const r=roleIndex.roleForEvent(e),role=r?.role||e.pageRole;
    if(!/worker/i.test(role||''))continue;
    const ts=eventTs(e),p=ensure(r?.pageId||e.pageId,role,ts);
    if(e.type==='performance'&&e.subtype==='worker-resource-summary'){
      const count=Math.max(0,Number(e.requests)||0);p.summaryRequests+=count;p.summaryEvents++;
      const key=e.endpointGroup||'(unknown endpoint)';p.endpointGroups.set(key,(p.endpointGroups.get(key)||0)+count);
    }
    if(e.type==='performance'&&e.subtype==='resource')p.resourceTimingOnly++;
    if(e.type==='network'&&/(?:xhr|fetch)-response$/.test(e.subtype||'')){
      p.requestsObserved++;if(Number(e.status)===0||Number(e.status)>=400)p.responseErrors++;
      const code=String(e.status??'unknown');p.statusCodes[code]=(p.statusCodes[code]||0)+1;
      const url=endpointUrl(e),m=/\/v2\/characters\/([0-9a-f-]{12,})(?:[/?]|$)/i.exec(url);
      if(m)p.uniqueCharacterIds.add(m[1]);
    }
    if(e.type==='performance'&&e.subtype==='long-task'){p.longTasks++;p.longTaskMs+=Number(e.durationMs)||0;}
    if(e.type==='lifecycle'&&/^(page-hide|page-unload|page-freeze)$/.test(e.subtype||''))p.closedObserved=true;
  }
  const all=[...pages.values()].map(p=>({pageId:p.pageId,role:p.role,firstTs:p.firstTs,lastTs:p.lastTs,observedSpanMs:Math.max(0,p.lastTs-p.firstTs),requestsObserved:p.requestsObserved,resourceTimingOnly:p.resourceTimingOnly,summaryRequests:p.summaryRequests,summaryEvents:p.summaryEvents,responseErrors:p.responseErrors,statusCodes:p.statusCodes,uniqueCharacterIds:p.uniqueCharacterIds.size,endpointGroups:[...p.endpointGroups].sort((a,b)=>b[1]-a[1]).slice(0,5).map(([group,requests])=>({group,requests})),longTasks:p.longTasks,longTaskMs:Math.round(p.longTaskMs),closedObserved:p.closedObserved}));
  all.sort((a,b)=>b.summaryRequests-a.summaryRequests||b.requestsObserved-a.requestsObserved);
  return {workerPages:all.length,byRole:Object.entries(all.reduce((a,p)=>(a[p.role]=(a[p.role]||0)+1,a),{})).map(([role,pages])=>({role,pages})),
    browserObservedResponses:all.reduce((a,p)=>a+p.requestsObserved,0),resourceTimingSummarizedRequests:all.reduce((a,p)=>a+p.summaryRequests,0),
    workerRequestsNotSummed:'Browser responses and Resource Timing aggregates can overlap; treat these as separate observation layers, not additive totals.',
    top:all.slice(0,12),limits:'Worker close may not be observable. An observed span is not confirmed worker lifetime. Cache hits, job completion, and deduplication require explicit QoL traces; HTTP successes do not prove a bot was updated.'};
}
function buildQolTraceAvailabilityDiagnostics(events) {
  const configs=events.filter(e=>e.type==='performance'&&e.subtype==='qol-trace-capture-config').sort((a,b)=>eventTs(a)-eventTs(b));
  const links=events.filter(e=>e.type==='performance'&&e.subtype==='qol-trace-link-status').sort((a,b)=>eventTs(a)-eventTs(b));
  const traceEvents=events.filter(e=>e.type==='qol'&&/trace|operation|profile/i.test(`${e.subtype||''} ${e.category||''}`));
  const on=configs.filter(e=>e.enabled===true).length,off=configs.filter(e=>e.enabled===false).length;
  const last=configs.at(-1),latestLink=links.at(-1);
  const state=last?.enabled===false?(on?'disabled-at-last-check':'disabled'):traceEvents.length?'traces-observed':!on?'not-configured-or-unobserved':latestLink?.status==='handshake-only'?'handshake-only':latestLink?.status==='no-response'?'no-response':'enabled-no-trace-observed';
  return {state,configChecks:configs.length,enabledChecks:on,disabledChecks:off,latestTraceLevel:last?.traceLevel??null,
    latestConfigurationTs:last?.ts??null,latestLinkStatus:latestLink?.status??null,
    linkStatuses:Object.entries(links.reduce((a,x)=>(a[x.status||'unknown']=(a[x.status||'unknown']||0)+1,a),{})).map(([status,count])=>({status,count})),
    explicitTraceEvents:traceEvents.length,
    recommendation:state==='disabled'?'Detailed QoL internals was disabled in all observed checks; no measured QoL operation overlap can be inferred. Enable it temporarily for a targeted reproduction.':state==='disabled-at-last-check'?'Tracing was turned off at the last observed check; earlier operation traces may still exist in the capture.':state==='not-configured-or-unobserved'?'No capture configuration is observable. This is not a proven QoL connection failure.':state==='traces-observed'?'Operation traces were observed; overlap still establishes timing correlation, not causation.':'Tracing was enabled but operations were not observed. Verify the handshake and reproduce the feature while capturing.',
    note:'Capture checks may span multiple pages and settings changes; latest state applies only to the latest observed check.'};
}
function buildCoverageConfidenceDiagnostics(events,captureHealth) {
  const c=captureHealth||buildCaptureHealthDiagnostics(events),
    recordsSkipped=c.observerBudgetSkippedMutationRecords||0;
  const gen=events.filter(e=>e.type==='performance'&&e.subtype==='generation-dom-match-result');
  const limited=gen.filter(e=>e.domMatchCoverageLimited||e.coverageLimited||e.skippedDomSampling||e.lateCheck).length;
  const byPage=new Map();
  for(const e of events){
    if(e.type!=='dom'||e.subtype!=='mutation-batch')continue;
    const skipped=Number(e.stats?.budgetSkippedMutationRecords)||0;
    const limitCallbacks=Number(e.stats?.budgetExceededCallbacks||0)+Number(e.stats?.recordLimitCallbacks||0);
    if(!skipped&&!limitCallbacks)continue;
    const key=e.pageId||'(unknown)';const row=byPage.get(key)||{pageId:key,route:routeLabel(e.pageUrl),skippedMutationRecords:0,budgetLimitCallbacks:0};row.skippedMutationRecords+=skipped;row.budgetLimitCallbacks+=limitCallbacks;byPage.set(key,row);
  }
  return {level:recordsSkipped||c.inspectorSelfThrottleUnionMs>0?'sampled-with-gaps':c.inspectorSelfThrottleEvents?'throttle-notices-no-observed-active-window':'no-recorded-throttle',
    skippedMutationRecords:recordsSkipped,budgetLimitCallbacks:c.observerBudgetExceededCallbacks||0,recordLimitCallbacks:c.observerRecordLimitCallbacks||0,
    selfThrottleEvents:c.inspectorSelfThrottleEvents||0,selfThrottleUnionMs:c.inspectorSelfThrottleUnionMs||0,
    selfThrottleReportedUnionMs:c.inspectorSelfThrottleReportedUnionMs||0,
    selfThrottleAfterPageClose:c.inspectorSelfThrottleAfterPageClose||0,
    resourceTimingBufferFullOccurrences:c.resourceTimingBufferFullOccurrences||0,
    generationChecks:gen.length,generationLimitedChecks:limited,
    topPages:[...byPage.values()].sort((a,b)=>b.skippedMutationRecords-a.skippedMutationRecords).slice(0,8),
    note:'Skipped records describe Inspector sampling, not missing application mutations in absolute terms. A lack of recorded throttling cannot establish complete coverage. Long Task and DOM comparisons must account for capture gaps.'};
}

// Use accepted cumulative visit counters and existing event categories only.
function buildOptimizationLeads(events,routePerformance,domRepetition){
  const rows=[];
  for(const route of routePerformance.routes||[]){
    for(const [step,m] of Object.entries(route.steps||{})){
      if(!Number.isFinite(m.calls)||!Number.isFinite(m.totalWallMs)||m.calls<=0||m.totalWallMs<0)continue;
      rows.push({version:route.version??null,route:route.route,step,calls:m.calls,totalWallMs:Math.round(m.totalWallMs*100)/100,meanWallMs:Math.round(m.totalWallMs/m.calls*100)/100,maxWallMs:m.maxWallMs});
    }
  }
  const volume={domBatches:0,runtimeOperations:0,scannerMarkers:0,retainedEvents:events.length};
  for(const e of events){
    if(e.type==='dom'&&e.subtype==='mutation-batch')volume.domBatches++;
    if(e.type==='qol'&&e.feature==='runtime'&&['operation-start','operation-end','trace-aggregate'].includes(e.subtype))volume.runtimeOperations++;
    if(SCI_SCANNER.isEvent(e))volume.scannerMarkers++;
  }
  return {eventVolume:volume,topRepeatedSteps:rows.sort((a,b)=>b.totalWallMs-a.totalWallMs).slice(0,15),topDomPatterns:(domRepetition.top||[]).slice(0,8),note:'Accepted producer route counters, including earlier work in retained visit snapshots. Step wall times may overlap; repetition is an optimization lead, not CPU time or causal attribution. Event volume excludes pruned events.'};
}
function buildDomRepetitionDiagnostics(events) {
  // Use Inspector's existing bounded topPatterns samples. Never rescan the DOM.
  // Pattern totals are observations in summaries, not the total number of
  // actual DOM operations or evidence that the site/QoL caused a Long Task.
  const patterns = new Map();
  let recordedBatches = 0, sampledPatterns = 0, wideBatches=0, wideMutations=0, wideObservedMs=0;
  const persona = { attributeChanges: 0, childReplacements: 0, batches: 0 };
  for (const event of events) {
    if (event.type !== 'dom' || event.subtype !== 'mutation-batch') continue;
    if(event.stats?.batchTargetMs===2000){wideBatches++;wideMutations+=Math.max(0,Number(event.stats.totalMutations)||0);wideObservedMs+=Math.max(0,Number(event.stats.batchObservedMs)||0);}
    const samples = event.stats?.topPatterns;
    if (!Array.isArray(samples) || !samples.length) continue;
    recordedBatches++;
    let personaBatch = false;
    const route = routeLabel(event.pageUrl || event.url || '');
    for (const sample of samples.slice(0, 12)) {
      const pattern = String(sample?.value || sample?.pattern || '').slice(0, 180);
      const count = Math.max(0, Math.floor(Number(sample?.count || 0)));
      if (!pattern || !count) continue;
      sampledPatterns += count;
      const key = `${route}${pattern}`;
      const row = patterns.get(key) || { route, pattern, count: 0, batches: 0 };
      row.count += count;
      row.batches++;
      patterns.set(key, row);
      if (/^\/personas(?:\/|$)/i.test(route) && /ds-persona-description-toggle/i.test(pattern)) {
        personaBatch = true;
        if (/@aria-expanded\b|@data-ds-expanded\b/i.test(pattern)) persona.attributeChanges += count;
        if (/children\s*\+|children\s*-|childList|textContent/i.test(pattern)) persona.childReplacements += count;
      }
    }
    if (personaBatch) persona.batches++;
  }
  return {
    observedBatchesWithPatterns: recordedBatches,
    hiddenListBatching:{batches:wideBatches,mutations:wideMutations,observedWallMs:wideObservedMs,note:'Wider retained windows, not estimated saved CPU or lost events.'},
    sampledPatternOccurrences: sampledPatterns,
    personaToggle: persona,
    top: [...patterns.values()].sort((a, b) => b.count - a.count).slice(0, 12),
    note: 'Counts are drawn from bounded mutation-batch top-pattern samples. They may omit mutations and are not unique user actions; repeated patterns are optimization leads, not causal attribution.'
  };
}

function buildPerformanceContextDiagnostics(events,roleIndex=buildPageRoleIndex(events)) {
  // A network event can be stored before page-start. Seed routes from lifecycle
  // events instead of permanently treating the first event as the page type.
  // SPA route changes are attributed by timestamp, not reclassified retroactively.
  const byPage=new Map(), segments=new Map(), groups=new Map();
  const contextFor=(url,role)=>{
    if(/worker$/.test(role||''))return 'worker';
    const route=routeLabel(url);
    if(/^\/(?:[a-z]{2}\/)?(?:chat|story)(?:\/|$)/i.test(route))return 'chat';
    if(/^\/(?:rulebooks?|my-creations\/rulebooks)(?:\/|$)/i.test(route))return 'rulebook';
    if(/\/lorebook(?:\/|$)/i.test(route))return 'lorebook';
    if(/^\/personas(?:\/|$)/i.test(route))return 'personas';
    if(/\/favorite-bots(?:\/|$)/i.test(route))return 'favorites';
    if(/^\/(?:my-creations|chatbot\/edit)(?:\/|$)/i.test(route))return 'creator';
    if(/^\/chats(?:\/|$)/i.test(route))return 'chat-list';
    return 'other';
  };
  for(const e of events){
    if(!e.pageId||e.pageId==='browser-webrequest'||e.type!=='lifecycle'||!['page-start','route-change'].includes(e.subtype))continue;
    const route=e.subtype==='route-change'?(e.to||e.pageUrl):(e.href||e.pageUrl||e.url);
    const page=byPage.get(e.pageId)||[];
    page.push({ts:eventTs(e),url:route,context:contextFor(route,roleIndex.roleForEvent(e)?.role||e.pageRole)});
    byPage.set(e.pageId,page);
  }
  for(const rows of byPage.values())rows.sort((a,b)=>a.ts-b.ts);
  for(const e of events){
    if(!e.pageId||e.pageId==='browser-webrequest')continue;
    const ts=eventTs(e), role=roleIndex.roleForEvent(e)?.role||e.pageRole||'';
    const routeRows=byPage.get(e.pageId)||[];
    let current=null,lo=0,hi=routeRows.length;
    while(lo<hi){const mid=(lo+hi)>>1;if(routeRows[mid].ts<=ts){current=routeRows[mid];lo=mid+1;}else hi=mid;}
    // Out-of-order timestamps or older captures can lack page-start; use the
    // nearest recorded page route, not the request URL of an unrelated API.
    const route=current||routeRows[0]||null;
    const context=/worker$/.test(role)?'worker':(route?.context||contextFor(e.pageUrl||e.href||e.to||'',role));
    const key=`${e.pageId}::${context}`;
    const p=segments.get(key)||{pageId:e.pageId,context,minTs:ts,maxTs:ts,events:0,gens:0,longTasks:0,longTaskMs:0,hiddenLongTasks:0,focusedLongTasks:0,unknownFocusLongTasks:0};
    p.minTs=Math.min(p.minTs,ts);p.maxTs=Math.max(p.maxTs,ts);p.events++;segments.set(key,p);
    if(isChatSuccessResponse(e))p.gens++;
    if(e.type==='performance'&&e.subtype==='long-task'){
      p.longTasks++;p.longTaskMs+=Number(e.durationMs)||0;
      if(e.interaction?.hidden===true)p.hiddenLongTasks++;
      else if(e.interaction?.hidden===false&&(e.interaction?.windowFocused===true||e.interaction?.documentHasFocus===true))p.focusedLongTasks++;
      else p.unknownFocusLongTasks++;
    }
  }
  for(const p of segments.values()){
    const g=groups.get(p.context)||{context:p.context,pages:0,measuredMinutes:0,generations:0,longTasks:0,longTaskMs:0,focusedLongTasks:0,hiddenLongTasks:0,unknownFocusLongTasks:0};
    g.pages++;g.measuredMinutes+=Math.max(0,p.maxTs-p.minTs)/60000;g.generations+=p.gens;g.longTasks+=p.longTasks;g.longTaskMs+=p.longTaskMs;g.focusedLongTasks+=p.focusedLongTasks;g.hiddenLongTasks+=p.hiddenLongTasks;g.unknownFocusLongTasks+=p.unknownFocusLongTasks;groups.set(p.context,g);
  }
  return {groups:[...groups.values()].map(g=>({...g,measuredMinutes:Math.round(g.measuredMinutes*10)/10,longTaskMs:Math.round(g.longTaskMs),longTaskMsPerObservedMinute:g.measuredMinutes>=1?Math.round(g.longTaskMs/g.measuredMinutes*10)/10:null,longTaskMsPerGeneration:g.generations?Math.round(g.longTaskMs/g.generations):null})).sort((a,b)=>b.longTaskMs-a.longTaskMs),
    note:'Contexts use page-start and observed SPA route transitions, not API endpoints. A route segment is not necessarily a new browser tab. Windows include possible idle time; per-minute values are descriptive, not matched foreground benchmarks. Long Tasks and generations are observational, not causal attribution.'};
}

function buildSevereFreezeTimeline(events,roleIndex=buildPageRoleIndex(events)) {
  // Derived from existing events; does not create observers, extra page work or
  // record private text. Existing Inspector auto-lag captures are left intact.
  const tasks=events.filter(e=>e.type==='performance'&&e.subtype==='long-task'&&Number(e.durationMs)>=1000)
    .sort((a,b)=>Number(b.durationMs)-Number(a.durationMs));
  const pageEvents=new Map();
  for(const e of events){if(!e.pageId)continue;const list=pageEvents.get(e.pageId)||[];list.push(e);pageEvents.set(e.pageId,list);}
  for(const rows of pageEvents.values())rows.sort((a,b)=>eventTs(a)-eventTs(b));
  const top=tasks.slice(0,8).map(task=>{
    const durationMs=Number(task.durationMs)||0;
    const end=Number.isFinite(task.entryEndTs)?task.entryEndTs:eventTs(task);
    const start=Number.isFinite(task.entryStartTs)?task.entryStartTs:end-durationMs;
    const near=rangeForSorted(pageEvents.get(task.pageId)||[],start-15000,end+10000);
    const dom=near.filter(e=>e.type==='dom'&&e.subtype==='mutation-batch');
    const network=near.filter(e=>e.type==='network'&&/response$/.test(e.subtype||''));
    const errors=near.filter(e=>e.type==='error'&&e.likelyNonCriticalTracker!==true);
    const trace=near.filter(e=>e.type==='qol'&&(/trace|operation|activity-tag/i.test(`${e.subtype||''} ${e.category||''}`)||Number.isFinite(e.traceSeq)));
    const features=new Map();
    for(const e of trace){const feature=String(e.feature||e.module||'unknown').slice(0,80);features.set(feature,(features.get(feature)||0)+1);}
    const nearbyQolFeatures=[...features].sort((a,b)=>b[1]-a[1]).slice(0,6).map(([feature,count])=>({feature,count}));
    const labels={};for(const e of network){const status=String(e.status??'unknown');labels[status]=(labels[status]||0)+1;}
    const role=roleIndex.roleForEvent(task)?.role||task.pageRole||null;
    return {pageId:task.pageId,ts:eventTs(task),startTs:start,endTs:end,durationMs:Math.round(durationMs),pageContext:/worker$/.test(role||'')?'worker':(routeLabel(task.pageUrl||task.url)||'(unknown)'),workerRole:role,
      hidden:task.interaction?.hidden??null,focused:task.interaction?.windowFocused??task.interaction?.documentHasFocus??null,
      nearbyRecordedEvents:near.length,nearbyDomBatches:dom.length,nearbyDomMutations:dom.reduce((n,e)=>n+(Number(e.stats?.totalMutations)||0),0),nearbySkippedMutations:dom.reduce((n,e)=>n+(Number(e.stats?.budgetSkippedMutationRecords)||0),0),nearbyNetworkResponses:network.length,networkStatuses:labels,nearbyNonTrackerErrors:errors.length,nearbyQolTraceEvents:trace.length,nearbyQolFeatures,
      nearbyAutoLagMarkers:near.filter(e=>e.type==='performance'&&e.subtype==='auto-lag-spike').length};
  });
  return {count:tasks.length,thresholdMs:1000,top,coverage:'Only recorded Long Tasks are considered. Nearby DOM/network/QoL events show temporal association, not the cause of a freeze. Gaps and hidden-tab timer suspension can prevent complete timelines.'};
}

// Passive export-time research only. Never infer an account quota from local traffic.
function isQuotaGenerationResponse(e) {
  if(e?.type!=='network'||!/(?:xhr|fetch)-response$/.test(e.subtype||'')||String(e.method||'').toUpperCase()!=='POST')return false;
  try {const u=new URL(endpointUrl(e));return /(?:^|\.)(?:nd-api\.com|spicychat\.ai)$/i.test(u.hostname)&&/^\/chat\/?$/.test(u.pathname);} catch(_){return false;}
}
function quotaErrorCode(e){const v=String(e.errorCode||e.body?.errorCode||e.body?.error?.code||'');return /^[A-Za-z0-9_-]{1,64}$/.test(v)?v:null;}
function quotaHeaders(e){
  const result={};for(const [k,v] of Object.entries(e.quotaHeaders||e.headers||{})){
    const key=k.toLowerCase(), value=String(v).trim();
    if(!/^(?:retry-after|(?:x-)?rate-?limit(?:-limit|-remaining|-reset|-policy)?)$/.test(key))continue;
    if(/^\d{1,15}(?:\.\d{1,3})?$/.test(value)|| (key==='retry-after'&&/^[A-Za-z]{3}, \d{2} [A-Za-z]{3} \d{4} \d{2}:\d{2}:\d{2} GMT$/.test(value)))result[key]=value;
  }return result;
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
const QUOTA_TIER_REFERENCE={free:2000,'get-a-taste':2000,'true-supporter':5000,'all-in':5000};
const QUOTA_TIER_EVIDENCE=new Set(['native-account-label-at-response','profile-role-at-response','profile-and-label-at-response','conflicting-tier-evidence-at-response','unknown-tier-at-response']);
function quotaTierProjection(e){
  if(!QUOTA_TIER_EVIDENCE.has(e.tierEvidence))return {};
  // Old recordings only contain a native label; never retrofit a role.
  if(e.tierNativeLabel===undefined&&e.tierEvidence==='native-account-label-at-response')return {observedTier:safeObservedTier(e.observedTier),tierEpoch:safeResearchCount(e.tierEpoch),tierEvidence:e.tierEvidence};
  const nativeLabel=safeObservedTier(e.tierNativeLabel),age=safeResearchCount(e.tierProfileAgeMs),roles=age!==null&&age<=300000?safeObservedRoles(e.tierProfileRoles):[];
  const resolved=resolveQuotaTier(nativeLabel,roles);
  return {observedTier:resolved.tier,tierEpoch:safeResearchCount(e.tierEpoch),tierEvidence:resolved.evidence,tierNativeLabel:nativeLabel,tierProfileRoles:roles,tierProfileAgeMs:roles.length?age:null};
}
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
// Recovery counters are reported observations, not unique generation IDs or a quota ledger.
function compactQuotaDiagnosticPayload(e){
  const p=e.payload||{}, out={};
  if(['generation-recovery','quota-storage-error'].includes(e.subtype)){
    for(const k of ['backgroundSeq','backgroundTs','recovered','unverified','expired','pending','duplicate','matched']){const n=safeResearchCount(p[k]);if(n!==null)out[k]=n;}
    if(typeof p.originalTimestampPreserved==='boolean')out.originalTimestampPreserved=p.originalTimestampPreserved;
    if(typeof p.operation==='string'&&/^[a-z][a-z-]{0,39}$/.test(p.operation))out.operation=p.operation;
  }
  return out;
}
function buildQuotaRecoveryDiagnostics(events){
  const seen=new Set(), byOperation={}, fields=['recovered','unverified','expired','pending','duplicate','matched'];
  const positiveSamples=Object.fromEntries(fields.map(k=>[k,0])), maxReported=Object.fromEntries(fields.map(k=>[k,null]));
  let recoveryMarkers=0, storageErrors=0, duplicateMarkers=0, timestampPreservedSamples=0;
  const recent=[], storageErrorsByOperation={};
  for(const e of events){
    if(e.type!=='qol'||e.feature!=='generation-quota'||!['generation-recovery','quota-storage-error'].includes(e.subtype))continue;
    const p=compactQuotaDiagnosticPayload(e), ts=eventTs(e), rawOp=p.operation||e.operation;
    const operation=['pending','summary','read','write','reconcile','recover','recovered','unverified','expired','duplicate','matched','resolve','migration','network-confirmed'].includes(rawOp)?rawOp:'other-or-unreported';
    const key=JSON.stringify(p.backgroundTs!=null&&p.backgroundSeq!=null?[e.subtype,p.backgroundTs,p.backgroundSeq,operation]:[e.subtype,e.pageId,e.traceSeq??null,ts,operation]);
    if(seen.has(key)){duplicateMarkers++;continue;}seen.add(key);
    if(e.subtype==='quota-storage-error'){storageErrors++;storageErrorsByOperation[operation]=(storageErrorsByOperation[operation]||0)+1;}
    else{recoveryMarkers++;byOperation[operation]=(byOperation[operation]||0)+1;for(const k of fields){if(p[k]!=null){maxReported[k]=Math.max(maxReported[k]??0,p[k]);if(p[k]>0)positiveSamples[k]++;}}if(p.originalTimestampPreserved===true)timestampPreservedSamples++;}
    const {backgroundSeq,backgroundTs,operation:ignored,...counts}=p;recent.push({ts,pageId:e.pageId,kind:e.subtype,operation,...counts});
  }
  return {availability:recoveryMarkers?'observed':'not-observed',recoveryMarkers,byOperation,positiveSamples,maxReported,timestampPreservedSamples,storageErrors,storageErrorsByOperation,duplicateMarkers,recent:recent.sort((a,b)=>a.ts-b.ts).slice(-40),note:'QoL-reported samples; maxima and positive marker counts are not unique recovered generations, a pending ledger, or additional HTTP successes. No recovery markers is not proof of zero recovery.'};
}
function buildQuotaUiDiscrepancies(witnesses){
  const samples=witnesses.filter(e=>e.subtype==='quota-ui-observed'&&e.pageId&&e.quotaState?.renderedState==='count'&&safeResearchCount(e.quotaState.renderedCount)!==null&&safeResearchCount(e.quotaState.renderedCeiling)>0).sort((a,b)=>eventTs(a)-eventTs(b));
  const last=new Map(), recent=[];let samePageDecreaseCandidates=0,crossPageDifferenceCandidates=0;
  for(const e of samples){const q=e.quotaState, ts=eventTs(e), prev=last.get(e.pageId);
    if(prev&&prev.quotaState.renderedCeiling===q.renderedCeiling&&prev.quotaState.renderedCount>q.renderedCount){samePageDecreaseCandidates++;recent.push({kind:'same-page-decrease',ts,pageId:e.pageId,priorTs:eventTs(prev),priorCount:prev.quotaState.renderedCount,count:q.renderedCount,ceiling:q.renderedCeiling});}
    // Compare only close samples from distinct pages. Same ceiling does not establish account identity.
    for(const [pageId,other] of last){if(pageId===e.pageId||ts-eventTs(other)>10000)continue;const o=other.quotaState;if(o.renderedCeiling===q.renderedCeiling&&o.renderedCount!==q.renderedCount){crossPageDifferenceCandidates++;recent.push({kind:'cross-page-difference',ts,pageId,otherPageId:e.pageId,priorTs:eventTs(other),priorCount:o.renderedCount,count:q.renderedCount,ceiling:q.renderedCeiling});}}
    last.set(e.pageId,e);
  }
  return {samples:samples.length,samePageDecreaseCandidates,crossPageDifferenceCandidates,recent:recent.slice(-30),note:'Local rendered-count candidates only. Rolling expiry, account changes, stale snapshots and different accounts can explain differences; a cross-page comparison is not a reset or verified shared account.'};
}
function researchProjection(e){
  const toolkit=SCIToolkitStats.project(e);if(toolkit)return toolkit;
  const out={type:'research',subtype:e.subtype,ts:e.ts,pageId:e.pageId,tabId:e.tabId,pageUrl:e.pageUrl||e.url};
  if(['quota-ui-observed','quota-state-observed'].includes(e.subtype)){const p=quotaStateProjection(e.quotaState,e.quotaProjection);return {...out,quotaState:p.state,quotaProjection:p.validation};}
  if(e.subtype==='driver-link-observed')return {...out,linkCounts:Object.fromEntries(['probes','markers','invalidMarkers','unrecognizedEnvelopes','notRecording','receiptRequests'].map(k=>[k,safeResearchCount(e.linkCounts?.[k])]))};
  if(e.subtype==='driver-delivery-test')return {...out,receiptRef:typeof e.receiptRef==='string'&&/^dt-[a-f0-9]{16,64}$/.test(e.receiptRef)?e.receiptRef:null};
  if(e.subtype==='account-tier-observed')return {...out,observedTier:safeObservedTier(e.observedTier),priorTier:e.priorTier==null?null:safeObservedTier(e.priorTier),tierEpoch:safeResearchCount(e.tierEpoch),source:'native-account-label'};
  if(e.subtype==='account-profile-role-observed'){const roles=safeObservedRoles(e.observedRoles),label=safeObservedTier(e.observedTier),resolved=resolveQuotaTier(label,roles);return {...out,observedTier:label,observedRoles:roles,subscriptionMetadataPresent:e.subscriptionMetadataPresent===true,source:'native-profile-response',resolvedTier:resolved.tier,tierEvidence:resolved.evidence};}
  if(e.subtype==='lorebook-editor-lifecycle'){
    const bool=v=>typeof v==='boolean'?v:null;
    const keys=['toolsAdded','toolsRemoved','expansionClassWrites','nodeLimitOmitted','recordLimitOmitted'];
    const churn=Object.fromEntries(['visible','hidden'].map(k=>[k,Object.fromEntries(keys.map(f=>[f,safeResearchCount(e.churn?.[k]?.[f])]))]));
    return {...out,editorEpoch:safeResearchCount(e.editorEpoch),trigger:['dom-batch','save-click','visibility-change','window-focus','window-blur','lorebook-response','startup-settled','recording-resumed'].includes(e.trigger)?e.trigger:'unknown',...Object.fromEntries(['formPresent','submitPresent','toolsPresent','expanded','jobPresent','hidden','focused','qolHiddenPaused'].map(k=>[k,bool(e[k])])),churn};
  }
  if(e.subtype==='lorebook-import-form-observed'){
    const phase=['update-fields-unverified','form-changed-before-submit','keyword-input-changed','watchdog-interrupted','interrupted','completed','paused','cancelled','preparing','running'].includes(e.phase)?e.phase:'unclassified';
    const trigger=['dom-batch','save-click','visibility-change','lorebook-response','startup-settled','recording-resumed','window-focus','window-blur'].includes(e.trigger)?e.trigger:'unknown';
    const counts=e.counts&&typeof e.counts==='object'?Object.fromEntries(['processed','total','created','skipped','remaining'].map(k=>[k,safeResearchCount(e.counts[k])])):null;
    return {...out,phase,lastInterruptionReason:['update-fields-unverified','watchdog-interrupted','keyword-input-changed','form-changed-before-submit','interrupted'].includes(e.lastInterruptionReason)?e.lastInterruptionReason:null,structuralPhase:loreStructuralPhase(e),trigger,counts,formEpoch:safeResearchCount(e.formEpoch),formPresent:e.formPresent===true,savePresent:e.savePresent===true,saveEnabled:typeof e.saveEnabled==='boolean'?e.saveEnabled:null,formReplaced:e.formReplaced===true,formRemoved:e.formRemoved===true,saveClick:e.saveClick===true,hidden:typeof e.hidden==='boolean'?e.hidden:null,qolHiddenPaused:typeof e.qolHiddenPaused==='boolean'?e.qolHiddenPaused:null};
  }
  return null;
}
function buildTierResearch(events,rows){
  const observations=events.filter(e=>e.type==='research'&&e.subtype==='account-tier-observed').map(researchProjection).sort((a,b)=>a.ts-b.ts);
  const profiles=events.filter(e=>e.type==='research'&&e.subtype==='account-profile-role-observed').map(researchProjection);
  const byTier={}, scopes=new Map();
  for(const r of rows){const tier=safeObservedTier(r.tier);const stat=byTier[tier]||={responses:0,successfulResponses:0,rateLimitedResponses:0,otherResponses:0,observedPageEpochs:0,largestObservedPageEpochRolling24h:0};stat.responses++;if(r.status>=200&&r.status<300)stat.successfulResponses++;else if(r.status===429)stat.rateLimitedResponses++;else stat.otherResponses++;
    if(!r.pageId||r.tierEpoch==null||tier==='unknown')continue;
    const key=JSON.stringify([r.pageId,r.tierEpoch,tier]);let scope=scopes.get(key);if(!scope){scope={tier,times:[]};scopes.set(key,scope);}if(r.status>=200&&r.status<300)scope.times.push(r.ts);
  }
  for(const {tier,times} of scopes.values()){const stat=byTier[tier];stat.observedPageEpochs++;let lo=0,peak=0;for(let i=0;i<times.length;i++){while(times[lo]<=times[i]-86400000)lo++;peak=Math.max(peak,i-lo+1);}stat.largestObservedPageEpochRolling24h=Math.max(stat.largestObservedPageEpochRolling24h,peak);}
  const roleCounts={},resolvedProfileTierCounts={},nativeLabelCounts={},evidenceCounts={};for(const p of profiles){const t=p.resolvedTier||'unknown';resolvedProfileTierCounts[t]=(resolvedProfileTierCounts[t]||0)+1;}for(const o of observations){nativeLabelCounts[o.observedTier]=(nativeLabelCounts[o.observedTier]||0)+1;}for(const p of profiles)for(const role of p.observedRoles)roleCounts[role]=(roleCounts[role]||0)+1;for(const r of rows){const key=r.tierEvidence||'not-recorded';evidenceCounts[key]=(evidenceCounts[key]||0)+1;}for(const [tier,stat] of Object.entries(byTier))stat.supportReportedQuota=QUOTA_TIER_REFERENCE[tier]??null;
  return {responsesWithKnownTier:rows.filter(r=>safeObservedTier(r.tier)!=='unknown').length,responsesWithoutKnownTier:rows.filter(r=>safeObservedTier(r.tier)==='unknown').length,byTier,tierObservations:observations.length,knownLabelTransitions:observations.filter(e=>e.priorTier&&e.priorTier!=='unknown'&&e.observedTier!=='unknown'&&e.priorTier!==e.observedTier).length,recentTierObservations:observations.slice(-50).map(({ts,observedTier,priorTier,tierEpoch})=>({ts,observedTier,priorTier,tierEpoch})),profileObservations:profiles.length,profilesWithRole:profiles.filter(e=>e.observedRoles.length).length,observedRoleCounts:roleCounts,resolvedProfileTierCounts,nativeLabelCounts,latestProfileObservations:profiles.slice().sort((a,b)=>a.ts-b.ts).slice(-20).map(({ts,observedTier,resolvedTier,tierEvidence})=>({ts,observedTier,resolvedTier,tierEvidence})),profileEvidenceConflicts:profiles.filter(e=>e.tierEvidence==='conflicting-tier-evidence-at-response').length,responseEvidenceCounts:evidenceCounts,supportReportedQuotaByTier:QUOTA_TIER_REFERENCE,coverage:'Explicit support-confirmed role mapping (Free, paid_minimal, paid_basic, paid_premium); legacy free accepted, unpaid unmapped. Profile roles used only in the same document within five minutes of observation. Conflicts remain unknown. Historical generation events without tier evidence are not retroactively assigned. Tier totals are local responses, not account quotas. No account identity across pages/devices; label changes alone do not prove subscription changes.'};
}
function buildLoreFormResearch(events){
  const samples=events.filter(e=>e.type==='research'&&e.subtype==='lorebook-import-form-observed').map(researchProjection).sort((a,b)=>a.ts-b.ts);
  const lastByPage=new Map();let interruptionTransitions=0;
  for(const e of samples){const prev=lastByPage.get(e.pageId);if(['form-changed-before-submit','update-fields-unverified'].includes(e.phase)&&prev?.phase!==e.phase)interruptionTransitions++;lastByPage.set(e.pageId,e);}
  return {observations:samples.length,saveClickEvents:samples.filter(e=>e.saveClick).length,formReplacements:samples.filter(e=>e.formReplaced).length,formRemovals:samples.filter(e=>e.formRemoved).length,formChangedBeforeSubmitTransitions:interruptionTransitions,latestObservations:[...lastByPage.values()].slice(-20).map(({ts,phase,counts,formPresent,savePresent,saveEnabled,formEpoch,hidden,qolHiddenPaused})=>({ts,phase,counts,formPresent,savePresent,saveEnabled,formEpoch,hidden,qolHiddenPaused})),recentInterruptions:samples.filter(e=>['update-fields-unverified','form-changed-before-submit','keyword-input-changed','watchdog-interrupted','interrupted'].includes(e.phase)).slice(-30).map(({ts,phase,counts,formPresent,saveEnabled,hidden,qolHiddenPaused,trigger,formReplaced})=>({ts,phase,counts,formPresent,saveEnabled,hidden,qolHiddenPaused,trigger,formReplaced})),coverage:'Sampled native form structure and QoL job status. Save click events (including programmatic clicks) do not establish a submission or success. Absence of a click or sampled replacement does not prove none occurred. No entry values, names, keywords or raw status text retained.'};
}
function buildObservedRestrictionSpans(rows){
  const scopes=new Map();
  for(const r of rows){const key=Number.isInteger(r.tabId)?`tab:${r.tabId}`:r.pageId?`page:${r.pageId}`:null;if(!key)continue;const list=scopes.get(key)||[];list.push(r);scopes.set(key,list);}
  const completed=[],active=[];let total=0,early=0;
  for(const list of scopes.values()){
    let span=null,prevSuccess=null,successBefore=0;
    const finish=()=>{if(!span)return;total++;if(span.firstObservedSuccessTs!==null&&span.firstObservedSuccessTs-span.first429Ts<86400000)early++;completed.push(span);};
    for(const r of list){
      if(r.status===429){
        if(span&&span.firstObservedSuccessTs!==null){span.nextObservedRestrictionTs=r.ts;finish();span=null;}
        if(!span){span={first429Ts:r.ts,last429BeforeSuccessTs:r.ts,priorSuccessTs:prevSuccess,successesBeforeFirst429:successBefore,priorSuccessObserved:prevSuccess!==null,observed429s:0,firstObservedSuccessTs:null,lastObservedSuccessTs:null,successfulResponsesBeforeNext429:0,nextObservedRestrictionTs:null};successBefore=0;}
        span.last429BeforeSuccessTs=r.ts;span.observed429s++;
      }else if(r.status>=200&&r.status<300){prevSuccess=r.ts;successBefore++;if(span){if(span.firstObservedSuccessTs===null)span.firstObservedSuccessTs=r.ts;span.lastObservedSuccessTs=r.ts;span.successfulResponsesBeforeNext429++;}}
    }
    if(span)active.push(span);
  }
  const decorate=s=>({...s,first429ToObservedSuccessMs:s.firstObservedSuccessTs===null?null:s.firstObservedSuccessTs-s.first429Ts,last429ToObservedSuccessMs:s.firstObservedSuccessTs===null?null:s.firstObservedSuccessTs-s.last429BeforeSuccessTs,offsetFrom24hReferenceMs:s.firstObservedSuccessTs===null?null:s.firstObservedSuccessTs-s.first429Ts-86400000});
  return {scopes:scopes.size,closedSpans:total,closedSpansWithObservedSuccessBefore24h:early,recentClosedSpans:completed.sort((a,b)=>a.first429Ts-b.first429Ts).slice(-100).map(decorate),openSpans:active.sort((a,b)=>a.first429Ts-b.first429Ts).slice(-100).map(decorate),note:'Isolated by observed browser tab (or page fallback), not verified account. First observed 429 is not necessarily quota exhaustion. Success before the 24h reference is descriptive, not proof of a quota reset, and successive successful responses are not proof of sustained availability. Repeated 429s preserve the first observed timestamp. No predicted reset or countdown.'};
}
function buildTargetedQuotaResearch(events){
  const groups=new Map();let invalid=0,duplicates=0,conflicts=0,valid=0;
  for(const e of events){if(e.type!=='driver'||!QUOTA_RESEARCH_ACTIONS.has(e.subtype))continue;const m=safeQuotaResearchMarker(e.quotaResearch,true);if(!m){invalid++;continue;}valid++;const g=groups.get(m.runId)||{runId:m.runId,markers:new Map(),conflictingSequences:0};groups.set(m.runId,g);const row={...m,action:e.subtype,capturedAt:eventTs(e),tabId:Number.isInteger(e.tabId)?e.tabId:null};const prev=g.markers.get(m.sequence);if(prev){duplicates++;const {capturedAt:_,tabId:__,...a}=prev,{capturedAt:___,tabId:____,...b}=row;if(JSON.stringify(a)!==JSON.stringify(b)){conflicts++;g.conflictingSequences++;}continue;}g.markers.set(m.sequence,row);}
  const runs=[];
  for(const g of groups.values()){const markers=[...g.markers.values()].sort((a,b)=>a.sequence-b.sequence),first=markers[0],last=markers.at(-1);let gaps=0;for(let n=1;n<markers.length;n++)gaps+=Math.max(0,markers[n].sequence-markers[n-1].sequence-1);const modes=[...new Set(markers.map(m=>m.mode))],tests=[...new Set(markers.map(m=>m.testCase))];runs.push({runId:g.runId,mode:modes.length===1?modes[0]:'conflict',testCase:tests.length===1?tests[0]:'conflict',uniqueMarkers:markers.length,conflictingSequences:g.conflictingSequences,missingSequenceNumbersWithinObservedRange:gaps,firstSequence:first.sequence,lastSequence:last.sequence,startObserved:markers.some(m=>m.action==='quota-research-start'),endObserved:markers.some(m=>m.action==='quota-research-end'),firstCapturedAt:markers.reduce((min,m)=>Math.min(min,m.capturedAt),Infinity),lastCapturedAt:markers.reduce((max,m)=>Math.max(max,m.capturedAt),0),lastPhase:last.phase||null,observationMarkers:markers.filter(m=>m.action==='quota-research-observation').length,recentMarkers:markers.slice(-40).map(({tabId,...m})=>m)});}
  runs.sort((a,b)=>a.lastCapturedAt-b.lastCapturedAt);
  return {validMarkerEvents:valid,invalidMarkerEvents:invalid,duplicateSequenceEvents:duplicates,conflictingSequenceEvents:conflicts,uniqueRuns:runs.length,liveRuns:runs.filter(r=>r.mode==='live').length,simulatedRuns:runs.filter(r=>r.mode==='simulated').length,conflictingRuns:runs.filter(r=>r.mode==='conflict'||r.testCase==='conflict'||r.conflictingSequences).length,recentRuns:runs.slice(-50),note:'Driver-reported test markers, not proof of network requests or server behavior. Simulated and live runs are labeled separately. Missing sequence numbers may indicate partial capture; no heartbeat implies persistence. Marker evidence does not change generation counts or cooldowns.'};
}
function quotaConversationScope(raw,tier){
  if(!QUOTA_TIER_REFERENCE[tier])return null;
  try{const u=new URL(raw);if(u.hostname!=='spicychat.ai')return null;const m=/^\/(?:[a-z]{2}\/)?chat\/([a-f0-9-]{36})\/([a-f0-9-]{36})\/?$/i.exec(u.pathname);return m?JSON.stringify([m[1].toLowerCase(),m[2].toLowerCase(),tier]):null;}catch(_){return null;}
}
function buildQuotaWitnessComparisons(witnesses, rows, gapsByTab, timesByTab, successByScope, conversationTimes, candidatesByScope, firstByTabTier, firstByConversation, lower){
  const ordered=witnesses.slice().sort((a,b)=>a.ts-b.ts),statesByDoc=new Map(),priorByScope=new Map(),responseTimes=new Map();
  const totals={stateSamples:0,uiSamples:0,legacyStateSamples:0,unsupportedFields:0,invalidFields:0,nullFields:0,normalizedFields:0,invalidEnvelopes:0,stateSamplesWithStorageErrors:0,pairedUiSamples:0,unpairedUiSamples:0,countMismatchCandidates:0,renderedCountMismatchCandidates:0,renderedCeilingMismatchCandidates:0,labelCeilingMismatchCandidates:0,labelRenderedCountMismatchCandidates:0,labelRenderedStateMismatchCandidates:0,displayMismatchCandidates:0,expiredActiveEstimateCandidates:0,prematurePassedEstimateCandidates:0,olderAnchorCandidates:0,estimatePassedBeforeCandidateDeadline:0,localObservationExceedsReported:0,cycleRefChanges:0,sameCycleAnchorChanges:0,manualEstimateResets:0};
  const recent=[],transitions=[];
  const push=(a,v,max)=>{a.push(v);if(a.length>max)a.shift();};
  const docKey=w=>Number.isInteger(w.tabId)&&typeof w.pageId==='string'&&w.pageId?JSON.stringify([w.tabId,w.pageId]):null;
  for(const r of rows){const k=docKey(r);if(k){const a=responseTimes.get(k)||[];a.push(r.ts);responseTimes.set(k,a);}}
  for(const w of ordered){const s=w.quotaState,validation=w.quotaProjection,k=docKey(w),tier=s.tier,scope=quotaConversationScope(w.pageUrl,tier),knownTier=!!QUOTA_TIER_REFERENCE[tier];
    const tabScope=knownTier&&Number.isInteger(w.tabId)?JSON.stringify([w.tabId,tier]):null;
    const a=tabScope&&firstByTabTier.get(tabScope)<=w.ts?successByScope.get(tabScope):null,ct=scope&&firstByConversation.get(scope)<=w.ts?conversationTimes.get(scope):null;
    const tabTimes=timesByTab.get(w.tabId),covered=!!tabTimes?.length&&tabTimes[0]<=w.ts-86400000;
    const gs=gapsByTab.get(w.tabId)||[];let gl=0,gh=gs.length;while(gl<gh){const m=(gl+gh)>>1;if(gs[m].toTs<=w.ts-86400000)gl=m+1;else gh=m;}const overlapsGap=gl<gs.length&&gs[gl].fromTs<w.ts;
    const localCoverage=!covered?'incomplete-time-span':overlapsGap?'observation-gap':'time-span-only';
    // A zero needs scoped observations; absence of all matching generation rows is unknown.
    const count=a?lower(a,w.ts)-lower(a,w.ts-86400000):null,cc=ct?lower(ct,w.ts)-lower(ct,w.ts-86400000):null;
    const row={ts:w.ts,tabId:w.tabId,source:w.subtype,...s,projection:validation,sameTabTierObserved24h:count,sameConversationTierObserved24h:cc,observedCountDifference:count!==null&&Number.isInteger(s.observed24hCount)?count-s.observed24hCount:null,localCoverage,accountWideCoverageEstablished:false};
    const localMax=Math.max(count??-1,cc??-1);
    if(Number.isInteger(s.observed24hCount)&&localMax>s.observed24hCount){row.localUndercountCandidate=localMax-s.observed24hCount;totals.localObservationExceedsReported++;}
    if(w.subtype==='quota-state-observed'){
      totals.stateSamples++;if(!validation.captureValidationKnown)totals.legacyStateSamples++;
      for(const field of ['unsupportedFields','invalidFields','nullFields','normalizedFields'])totals[field]+=validation[field];totals.invalidEnvelopes+=validation.invalidEnvelope;
      if(s.storageErrors>0)totals.stateSamplesWithStorageErrors++;
      if(s.transitionReason==='manual-estimate-reset')totals.manualEstimateResets++;
      // Prefer explicit conversation/tier across reloads, otherwise same document only.
      // Neither correlation proves the account is unchanged.
      const sk=scope||(k&&knownTier?JSON.stringify([k,tier]):null),prior=sk?priorByScope.get(sk):null,ps=prior?.quotaState;
      if(ps){const sameRef=!!s.cycleRef&&s.cycleRef===ps.cycleRef,refChanged=!!s.cycleRef&&!!ps.cycleRef&&s.cycleRef!==ps.cycleRef,anchorChanged=Number.isInteger(s.initialRestrictionAt)&&Number.isInteger(ps.initialRestrictionAt)&&s.initialRestrictionAt!==ps.initialRestrictionAt;
        if(refChanged)totals.cycleRefChanges++;if(sameRef&&anchorChanged)totals.sameCycleAnchorChanges++;
        if(refChanged||anchorChanged||s.restrictionState!==ps.restrictionState||s.transitionReason==='manual-estimate-reset')push(transitions,{ts:w.ts,tabId:w.tabId,correlation:docKey(prior)===k?'same-document':'same-conversation-tier-candidate',previousCycleRef:ps.cycleRef??null,cycleRef:s.cycleRef??null,previousInitialRestrictionAt:ps.initialRestrictionAt??null,initialRestrictionAt:s.initialRestrictionAt??null,previousEstimatedDeadline:ps.estimatedDeadline??null,estimatedDeadline:s.estimatedDeadline??null,previousRestrictionState:ps.restrictionState??null,restrictionState:s.restrictionState??null,firstRecoveryAt:s.firstRecoveryAt??null,sustainedRecoveryAt:s.sustainedRecoveryAt??null,transitionReason:s.transitionReason??null,cycleRefChanged:refChanged,sameCycleAnchorChanged:sameRef&&anchorChanged,manualEstimateReset:s.transitionReason==='manual-estimate-reset'},100);
      }
      if(sk)priorByScope.set(sk,w);if(k)statesByDoc.set(k,w);
      if(s.countdownVisible===true&&Number.isInteger(s.estimatedDeadline)&&s.estimatedDeadline<=w.ts){row.expiredActiveEstimateCandidate=true;totals.expiredActiveEstimateCandidates++;}
    }else{
      totals.uiSamples++;const prior=k?statesByDoc.get(k):null,ps=prior?.quotaState,age=prior?w.ts-prior.ts:null;
      if(!prior||age<0||age>120000||!knownTier||ps.tier!==tier){totals.unpairedUiSamples++;row.stateComparison='no-recent-matching-document-tier-state';}
      else{
        totals.pairedUiSamples++;const rs=responseTimes.get(k)||[],intervening=lower(rs,w.ts)-lower(rs,prior.ts),comparable=intervening===0;
        row.stateComparison={stateTs:prior.ts,ageMs:age,interveningGenerationResponses:intervening,reportedCount:ps.observed24hCount??null,reportedCeiling:ps.quotaCeiling??null,reportedDeadline:ps.estimatedDeadline??null,reportedRestrictionState:ps.restrictionState??null,reportedCountdownVisible:ps.countdownVisible??null,reportedStorageErrors:ps.storageErrors??null,comparisonScope:'same-document-tier',status:comparable?'candidate-comparison':'generation-response-between-samples'};
        const cmp=row.stateComparison;
        if(comparable&&Number.isInteger(ps.observed24hCount)&&Number.isInteger(s.observed24hCount)&&ps.observed24hCount!==s.observed24hCount){cmp.labelCountMismatch=true;totals.countMismatchCandidates++;}
        if(comparable&&Number.isInteger(ps.observed24hCount)&&Number.isInteger(s.renderedCount)&&ps.observed24hCount!==s.renderedCount){cmp.renderedCountMismatch=true;totals.renderedCountMismatchCandidates++;}
        if(comparable&&Number.isInteger(ps.quotaCeiling)&&Number.isInteger(s.quotaCeiling)&&ps.quotaCeiling!==s.quotaCeiling){cmp.labelCeilingMismatch=true;totals.labelCeilingMismatchCandidates++;}
        if(comparable&&Number.isInteger(ps.quotaCeiling)&&Number.isInteger(s.renderedCeiling)&&ps.quotaCeiling!==s.renderedCeiling){cmp.renderedCeilingMismatch=true;totals.renderedCeilingMismatchCandidates++;}
        const expired=Number.isInteger(ps.estimatedDeadline)&&ps.estimatedDeadline<=w.ts,expected=typeof ps.countdownVisible==='boolean'?(expired?false:ps.countdownVisible):null;
        if(comparable&&s.displayState==='estimate-passed'&&Number.isInteger(ps.estimatedDeadline)&&!expired&&ps.countdownVisible===true){cmp.prematurePassedLabelCandidate=true;totals.prematurePassedEstimateCandidates++;}
        if(comparable&&expected!==null&&typeof s.countdownVisible==='boolean'&&expected!==s.countdownVisible){cmp.countdownMismatch=true;totals.displayMismatchCandidates++;}
        if(comparable&&expired&&s.renderedState==='estimate-active'){cmp.expiredActiveEstimateCandidate=true;totals.expiredActiveEstimateCandidates++;}
      }
      if(Number.isInteger(s.renderedCount)&&Number.isInteger(s.observed24hCount)&&s.renderedCount!==s.observed24hCount){row.labelRenderedCountMismatch=true;totals.labelRenderedCountMismatchCandidates++;}
      if(s.renderedState&&s.renderedState!=='unknown'&&s.displayState&&s.displayState!=='unknown'&&s.displayState!==s.renderedState){row.labelRenderedStateMismatch=true;totals.labelRenderedStateMismatchCandidates++;}
    }
    // Compare only an independently observed candidate that already existed at sample time.
    // A candidate deadline is a reference, not server state.
    const cs=scope?candidatesByScope.get(scope)||[]:[];let l=0,h=cs.length;while(l<h){const m=(l+h)>>1;if(cs[m].anchorTs<=w.ts)l=m+1;else h=m;}
    const candidate=cs[l-1];if(candidate){row.observedCandidateAnchor=candidate.anchorTs;row.observedCandidateDeadline=candidate.supportReferenceDeadline;
      if(Number.isInteger(s.initialRestrictionAt)&&s.initialRestrictionAt<candidate.anchorTs&&s.restrictionState==='restricted'){row.olderAnchorCandidate=true;totals.olderAnchorCandidates++;}
      if((s.displayState==='estimate-passed'||s.renderedState==='estimate-passed')&&w.ts<candidate.supportReferenceDeadline){row.estimatePassedBeforeObservedCandidateDeadline=true;totals.estimatePassedBeforeCandidateDeadline++;}
    }
    push(recent,row,100);
  }
  return {totals,recent,cycleTransitions:transitions,note:'Reported QoL snapshots are committed Inspector observations, not proof of QoL storage commits. UI label and visible text are sampled separately; recent same-document/tier comparisons are candidates, not proof of stale state. Other-tab activity, asynchronous rendering or rolling-window expiry can change counts between samples. Account-wide coverage is never established by Inspector; a larger QoL count can reflect other conversations/devices. Local undercount candidates are scoped observed lower bounds, subject to account identity and correlation limits. Manual estimate resets are not server resets or deletion of history.'};
}
function buildQuotaTrackerDiagnostics(events,rows){
  const witnesses=[],links=new Map(),tests=[],timesByTab=new Map(),successByScope=new Map(),firstByTabTier=new Map(),firstByConversation=new Map(),qolByKey=new Map(),nativeByKey=new Map(),conversationRows=new Map(),driverRefs=new Map();
  let repeatedDriverRefs=0,conflictingDriverRefs=0;
  const key=(p,at,status)=>JSON.stringify([p,at,status]);
  const add=(map,k,v)=>{const list=map.get(k)||[];list.push(v);map.set(k,list);};
  for(const e of events){
    const t=eventTs(e);if(t&&Number.isInteger(e.tabId)&&((e.type==='lifecycle'&&['page-start','route-change','visibility-change'].includes(e.subtype))||(e.type==='performance'&&e.subtype==='page-pressure')||isQuotaGenerationResponse(e)))add(timesByTab,e.tabId,t);
    if(e.type==='driver'&&typeof e.counterEvidence?.markerRef==='string'){const ref=e.counterEvidence.markerRef,sig=JSON.stringify(e.counterEvidence);if(driverRefs.has(ref)){repeatedDriverRefs++;if(driverRefs.get(ref)!==sig)conflictingDriverRefs++;}else driverRefs.set(ref,sig);}
    if(e.type==='qol'&&e.feature==='generation-quota'){const m=quotaGenerationMetadata(e.payload);if(m&&e.pageId){const k=key(e.pageId,m.at,m.status),set=qolByKey.get(k)||new Map();set.set(JSON.stringify(m),m);qolByKey.set(k,set);}}
    if(e.type==='research'&&['quota-state-observed','quota-ui-observed','driver-link-observed','driver-delivery-test'].includes(e.subtype)){const r=researchProjection(e);if(!r)continue;if(r.subtype==='driver-link-observed'){const prior=links.get(r.pageId);if(!prior||r.ts>=prior.ts)links.set(r.pageId,r);}else if(r.subtype==='driver-delivery-test')tests.push(r);else witnesses.push(r);}
  }
  for(const r of rows){
    if(r.pageId)add(nativeByKey,key(r.pageId,r.ts,r.status),r);
    if(Number.isInteger(r.tabId)&&QUOTA_TIER_REFERENCE[r.tier]){const k=JSON.stringify([r.tabId,r.tier]);if(!firstByTabTier.has(k)){firstByTabTier.set(k,r.ts);successByScope.set(k,[]);}if(r.status>=200&&r.status<300)successByScope.get(k).push(r.ts);}
    if(r.conversationScope){if(!firstByConversation.has(r.conversationScope))firstByConversation.set(r.conversationScope,r.ts);add(conversationRows,r.conversationScope,r);}
  }
  let matched=0,conflicts=0,ambiguous=0;const qolTypes={};
  // The two independent hooks can timestamp the same response a few ms apart.
  // Non-exact response times require both request starts, and reciprocal uniqueness.
  const toleranceMs=10;
  const startsAgree=(r,m)=>r.startTs!==null&&m.startedAt!==null&&Math.abs(r.startTs-m.startedAt)<=2;
  const compatible=(r,m)=>Math.abs(r.ts-m.at)<=toleranceMs&&(r.ts===m.at||startsAgree(r,m))&&(r.startTs===null||m.startedAt===null||startsAgree(r,m));
  const ticks=t=>Array.from({length:2*toleranceMs+1},(_,i)=>t-toleranceMs+i);
  for(const r of rows){if(!r.pageId)continue;const candidates=[];for(const t of ticks(r.ts))for(const m of (qolByKey.get(key(r.pageId,t,r.status))||new Map()).values())if(compatible(r,m))candidates.push(m);if(candidates.length!==1){if(candidates.length>1)ambiguous++;continue;}const m=candidates[0];let reciprocal=0;for(const t of ticks(m.at))for(const other of nativeByKey.get(key(r.pageId,t,r.status))||[])if(compatible(other,m))reciprocal++;if(reciprocal!==1){ambiguous++;continue;}matched++;const kind=m.kind;if(r.status>=200&&r.status<300)qolTypes[kind]=(qolTypes[kind]||0)+1;if(r.kind==='unknown')r.kind='qol-reported-'+kind;else if(r.kind.replace(/-candidate$/,'')!==kind)conflicts++;}
  const gaps=[],gapsByTab=new Map();let gapCount=0;for(const [tabId,list] of timesByTab){list.sort((a,b)=>a-b);for(let j=1;j<list.length;j++){const ms=list[j]-list[j-1];if(ms>=1800000){gapCount++;const gap={tabId,fromTs:list[j-1],toTs:list[j],durationMs:ms};gaps.push(gap);add(gapsByTab,tabId,gap);}}}
  const lower=(a,v)=>{let l=0,h=a.length;while(l<h){const m=(l+h)>>1;if(a[m]<=v)l=m+1;else h=m;}return l;};
  const candidates=[];const conversationTimes=new Map(),candidatesByScope=new Map();let scopeNo=0;
  for(const [scope,list] of conversationRows){scopeNo++;const tier=list[0].tier,ceiling=QUOTA_TIER_REFERENCE[tier];const times=list.filter(r=>r.status>=200&&r.status<300).map(r=>r.ts);conversationTimes.set(scope,times);let since=0,anchor=null;
    for(const r of list){if(r.status>=200&&r.status<300){since++;if(anchor){if(anchor.firstObservedSuccessTs===null)anchor.firstObservedSuccessTs=r.ts;anchor.successesAfterAnchor++;}continue;}if(r.status!==429)continue;
      if(since>=ceiling){if(anchor){candidates.push(anchor);add(candidatesByScope,scope,anchor);}anchor={scopeNo,tier,ceiling,anchorTs:r.ts,supportReferenceDeadline:r.ts+86400000,precedingObservedSuccesses:since,firstObservedSuccessTs:null,successesAfterAnchor:0,last429Ts:r.ts,subsequent429s:0};since=0;}
      else if(anchor){anchor.last429Ts=r.ts;anchor.subsequent429s++;}
    }if(anchor){candidates.push(anchor);add(candidatesByScope,scope,anchor);}
  }
  const comparison=buildQuotaWitnessComparisons(witnesses,rows,gapsByTab,timesByTab,successByScope,conversationTimes,candidatesByScope,firstByTabTier,firstByConversation,lower);
  const ui=comparison.recent;
  return {recoveryDiagnostics:buildQuotaRecoveryDiagnostics(events),uiDiscrepancies:buildQuotaUiDiscrepancies(witnesses),countComparison:buildQuotaCountComparison(witnesses),qolGenerationTypeCorrelation:{matchedResponses:matched,conflictingCandidates:conflicts,ambiguousCandidates:ambiguous,successfulQolReportedTypes:qolTypes,note:'Unique reciprocal document/status/time match; up to 10ms response difference only with request starts within 2ms. QoL labels are independent observations, not additional generations.'},quotaWitnessCount:witnesses.length,recentQuotaWitnesses:ui,quotaStateValidation:comparison.totals,quotaCycleTransitions:comparison.cycleTransitions,quotaComparisonNote:comparison.note,driverLinkLatest:[...links.values()].sort((a,b)=>a.ts-b.ts).slice(-30).map(({ts,tabId,linkCounts})=>({ts,tabId,linkCounts})),storedDeliveryTests:tests.length,recentDeliveryTests:tests.sort((a,b)=>a.ts-b.ts).slice(-20).map(({ts,tabId,receiptRef})=>({ts,tabId,receiptRef})),structuredDriverMarkerRefs:{unique:driverRefs.size,repeated:repeatedDriverRefs,conflicting:conflictingDriverRefs},coverageGaps:{gapCount,recent:gaps.sort((a,b)=>b.durationMs-a.durationMs).slice(0,50),thresholdMs:1800000,source:'page lifecycle, pressure and native generation observations'},conversationCycleCandidates:{scopes:conversationRows.size,candidateCount:candidates.length,recent:candidates.sort((a,b)=>a.anchorTs-b.anchorTs).slice(-50),note:'Same explicit conversation route and tier across documents/tabs, never verified account identity. Candidate anchor requires at least tier-ceiling observed successes before a 429; later smaller recovery does not replace anchor. Only a descriptive support-reference deadline, not server state or a complete quota-cycle classification.'},note:'UI samples and QoL-reported state are not server data. Same conversation and tier do not establish account identity; do not merge unrelated conversations. Gaps mean no selected retained observations in a tab, not proven suspension. No automatic quota reset or countdown inferred.'};
}
function buildGenerationQuotaResearch(events,captureBounds=null){
  const rows=[],seen=new Set(),requests=new Map();let first=null,last=null;
  const exactRequestEvidence=SCIHistoricalReport.requestEvidence(events);
  for(const e of events){const ts=eventTs(e);if(ts>0){first=first==null?ts:Math.min(first,ts);last=last==null?ts:Math.max(last,ts);}if(e.type==='network'&&e.requestId&&isNetworkRequestEvent(e))requests.set(`${e.pageId||''}|${e.requestId}`,e);}
  for(const e of events){if(!isQuotaGenerationResponse(e)||!eventTs(e))continue;const key=e.requestId?`${e.pageId||''}|${e.requestId}`:null;if(key&&seen.has(key))continue;if(key)seen.add(key);
    const req=requestBodyOf(requests.get(key)||e),status=e.status==null?null:Number(e.status);let kind='unknown';
    if(req?.continue_chat===true)kind='continuation';else if(typeof req?.alt_message_id==='string'&&req.alt_message_id)kind='regeneration-candidate';else if(req?.continue_chat===false&&Object.prototype.hasOwnProperty.call(req,'alt_message_id')&&req.alt_message_id===null)kind='normal-candidate';
    const exact=exactRequestEvidence(e);if(exact.source==='matched-incomplete'||exact.source==='matched-start')kind=exact.kind??kind;else if(['conflicting','ambiguous'].includes(exact.source))kind='unknown';
    const tier=quotaTierProjection(e);rows.push({ts:eventTs(e),status:Number.isFinite(status)?status:null,kind,code:quotaErrorCode(e),headers:quotaHeaders(e),tier:safeObservedTier(tier.observedTier),tierEpoch:tier.tierEpoch??null,tierEvidence:tier.tierEvidence||null,pageId:e.pageId,tabId:e.tabId,startTs:safeResearchCount(e.requestStartedAt),conversationScope:quotaConversationScope(e.pageUrl||e.href||'',safeObservedTier(tier.observedTier))});
  }
  if(Number.isFinite(captureBounds?.firstTs))first=captureBounds.firstTs;if(Number.isFinite(captureBounds?.lastTs))last=captureBounds.lastTs;
  rows.sort((a,b)=>a.ts-b.ts);const trackerDiagnostics=buildQuotaTrackerDiagnostics(events,rows);const success=rows.filter(r=>r.status>=200&&r.status<300),times=success.map(r=>r.ts),limits=rows.filter(r=>r.status===429),windows={},types={};
  for(const r of success)types[r.kind]=(types[r.kind]||0)+1;
  for(const h of [1,6,12,24,48]){const ms=h*3600000;let lo=0,peak=0;for(let i=0;i<times.length;i++){while(times[lo]<=times[i]-ms)lo++;peak=Math.max(peak,i-lo+1);}const end=last??0;windows[h+'h']={peak,atCaptureEnd:times.filter(t=>t>end-ms&&t<=end).length,fullTimeSpanObserved:first!=null&&last-first>=ms};}
  let episode=null,prevSuccess=null,successSinceRestriction=0,episodes=[],episodeCount=0;
  for(const r of rows){if(r.status===429){if(!episode){episode={first429Ts:r.ts,last429Ts:r.ts,priorSuccessTs:prevSuccess,successfulResponsesSincePreviousEpisode:successSinceRestriction,attempts429:0};successSinceRestriction=0;episodeCount++;}episode.last429Ts=r.ts;episode.attempts429++;}else if(r.status>=200&&r.status<300){if(episode){episodes.push({...episode,firstObservedSuccessTs:r.ts,observedGapMs:r.ts-episode.last429Ts});episode=null;}prevSuccess=r.ts;successSinceRestriction++;}}
  return {captureAvailability:{generationResponses:rows.length?'observed':'not-observed',quotaSnapshots:trackerDiagnostics.quotaStateValidation.stateSamples?'observed':'not-observed',quotaButton:trackerDiagnostics.quotaStateValidation.uiSamples?'observed':'not-observed',serverUsage:null,note:'No captured activity is not proof of zero account usage or a disabled tracker.'},trackerDiagnostics,requestLifecycle:SCI_DIAG.generationLifecycle(events),recoveryComparison:SCI_DIAG.quotaHistory(rows),tierResearch:buildTierResearch(events,rows),targetedResearch:buildTargetedQuotaResearch(events),restrictionSpans:buildObservedRestrictionSpans(rows),supportReference:{quotaByTier:QUOTA_TIER_REFERENCE,restrictionReferenceHours:24,intendedReset:"full-reset-reported-not-verified",additional429ExtendsRestriction:"reported-no-not-independently-verified",sharedErrorCode:"SC-001-5201",upgradeCeiling:"reported-immediate-not-independently-verified"},observedResponses:rows.length,successfulResponses:success.length,rateLimitedResponses:limits.length,otherResponses:rows.length-success.length-limits.length,firstCaptureTs:first,lastCaptureTs:last,windows,generationTypes:types,recoveryEpisodeCount:episodeCount,recoveryEpisodes:episodes.slice(-100),unresolvedEpisode:episode,rateLimitSamples:limits.slice(-100).map(r=>({ts:r.ts,code:r.code,headers:r.headers})),coverage:'Captured HTTP responses across observed tabs, potentially multiple accounts; not server quota consumption. Missing events, other devices and retention can undercount. Recovery timestamps are observed attempts, not exact reset times. No quota or countdown inferred.',historyRetention:'Existing Inspector retention; export recordings for cross-day comparisons.'};
}
// Report-only evidence. All grouping keys and entry IDs remain internal to this calculation.
function loreResearchEndpoint(e){
  if(e.type!=='network'||!/(?:xhr|fetch)-response$/.test(e.subtype||''))return null;
  try{const u=new URL(endpointUrl(e));if(!/(?:^|\.)(?:nd-api\.com|spicychat\.ai)$/i.test(u.hostname))return null;const m=/^\/(?:api\/)?(?:v\d+\/)?lorebooks\/([^/]+)(\/entries(?:\/([^/]+))?)?\/?$/i.exec(u.pathname);return m?{u,book:m[1],entries:!!m[2],entry:m[3]||null}:null;}catch(_){return null;}
}
function loreResearchReadRows(e){
  const body=e.body;if(!Array.isArray(body?.entries))return null;
  // Older projections have sparse arrays; never treat them as verified IDs.
  return {num_entries:body.num_entries??null,entries:Array.from(body.entries.slice(0,1000),x=>({id:typeof x?.id==='string'&&x.id.length<=128&&!/^\[.*\]$/.test(x.id)?x.id:null,...SCI_LORE.entryMetadata(x)})),entryProjectionTruncated:body.entryProjectionTruncated===true||body.entries.length>1000};
}
function buildLorePaginationResearch(events){
  const rows=[],seen=new Set();
  for(const e of events){const p=loreResearchEndpoint(e);if(!p||!e.pageId||String(e.method||'GET').toUpperCase()!=='GET'||!e.body||!Array.isArray(e.body.entries))continue;
    const key=e.requestId?`${e.pageId}|${e.requestId}`:null;if(key&&seen.has(key))continue;if(key)seen.add(key);
    const params=p.u.searchParams;const signature=[...new Set([...params.keys()].filter(k=>!['lastEntryId','lastSortPriority'].includes(k)))].sort().join('|');
    const row=loreResearchReadRows(e);rows.push({scope:JSON.stringify([e.pageId,p.book,p.entries,signature]),book:p.book,pageId:e.pageId,ts:eventTs(e),start:loreRequestStart(e),status:e.status,total:safeResearchCount(row.num_entries),ids:row.entries.map(x=>x.id),truncated:row.entryProjectionTruncated,entryCursor:params.has('lastEntryId'),priorityCursor:params.has('lastSortPriority'),view:params.has('view')});
  }
  rows.sort((a,b)=>(a.start??a.ts)-(b.start??b.ts));const active=new Map(),completed=[];let initialReads=0,cursorReads=0,repeatedHeads=0,missingIds=0;
  const finish=s=>{if(!s)return;if(s.pages<2&&!s.cursorPages)return;const coverage=s.expected!==null&&s.missingIds===0&&!s.truncated&&s.stableTotal&&s.failed===0&&s.anchored&&s.ids.size===s.expected;completed.push({firstTs:s.firstTs,lastTs:s.lastTs,elapsedMs:Math.max(0,s.lastTs-s.firstTs),pages:s.pages,expectedEntries:s.expected,uniqueEntries:s.ids.size,rowOccurrences:s.rowOccurrences,duplicateRows:s.duplicates,missingIdRows:s.missingIds,failedResponses:s.failed,compositeCursorPages:s.compositePages,entryCursorPages:s.cursorPages,priorityOnlyPages:s.priorityOnlyPages,viewParameter:s.view,anchoredStart:s.anchored,stableReportedTotal:s.stableTotal,truncated:s.truncated,overlappingRequests:s.overlap,completeObservedCoverage:coverage&&!s.overlap});};
  for(const r of rows){if(r.entryCursor)cursorReads++;else initialReads++;const unknownStart=r.start===null;if(unknownStart)r.start=r.ts;let s=active.get(r.scope);const sameHead=s&&!r.entryCursor&&s.pages===1&&s.expected===r.total&&r.start>=s.lastTs&&r.start-s.lastTs<=5000&&r.ids.length>0&&r.ids.every((id,i)=>id&&id===s.head[i])&&s.head.length===r.ids.length;
    if(sameHead)repeatedHeads++;
    if(!s||r.start-s.lastTs>30000||(!r.entryCursor&&!sameHead)||r.total!==s.expected){finish(s);s={firstTs:r.start,lastTs:r.start,pages:0,expected:r.total,stableTotal:r.total!==null,anchored:!r.entryCursor,ids:new Set(),head:r.ids,missingIds:0,duplicates:0,rowOccurrences:0,cursorPages:0,compositePages:0,priorityOnlyPages:0,failed:0,truncated:false,overlap:false,view:r.view};active.set(r.scope,s);}
    if(unknownStart||(s.pages&&r.start<s.lastTs))s.overlap=true;s.lastTs=Math.max(s.lastTs,r.ts);s.pages++;s.cursorPages+=Number(r.entryCursor);s.compositePages+=Number(r.entryCursor&&r.priorityCursor);s.priorityOnlyPages+=Number(!r.entryCursor&&r.priorityCursor);s.truncated||=r.truncated;s.stableTotal&&=r.total===s.expected;
    if(!(r.status>=200&&r.status<300)){s.failed++;continue;}for(const id of r.ids){s.rowOccurrences++;if(!id){s.missingIds++;missingIds++;}else if(s.ids.has(id))s.duplicates++;else s.ids.add(id);}
  }for(const s of active.values())finish(s);
  return {readsWithEntryArrays:rows.length,initialOrPriorityOnlyReads:initialReads,entryCursorReads:cursorReads,rapidIdenticalHeadPairs:repeatedHeads,missingIdRows:missingIds,candidateSequences:completed.length,completeObservedSequences:completed.filter(s=>s.completeObservedCoverage).length,recentSequences:completed.sort((a,b)=>a.lastTs-b.lastTs).slice(-50),largestCompleteSequences:completed.filter(s=>s.completeObservedCoverage).sort((a,b)=>b.uniqueEntries-a.uniqueEntries).slice(0,10),note:'Candidate sequences group same document, book and query-key shape, with a 30-second gap boundary; rapid identical head pairs may be refreshes. Cursor values are redacted. Complete observed ID coverage is not proof of a saved backup, consistent snapshot or job ownership. Missing IDs and overlapping requests prevent completeness claims. No entry IDs emitted in summary.'};
}
function loreRequestStart(e){if(Object.prototype.hasOwnProperty.call(e,'loreObservedRequestStart'))return e.loreObservedRequestStart;const start=e.requestStartedAt;return typeof start==='number'&&Number.isFinite(start)&&start>0?start:typeof e.durationMs==='number'&&Number.isFinite(e.durationMs)&&e.durationMs>=0?eventTs(e)-e.durationMs:null;}
function loreStructuralPhase(e){return e.saveClick?'save-click-observed':e.formRemoved?'form-removed-observed':e.formPresent?(e.saveEnabled===true?'form-save-enabled':e.saveEnabled===false?'form-save-disabled':'form-present'):'no-form-observed';}
function compactLoreJobPayload(e){
  const r=loreJobMarker(e);if(!r)return {};
  return {phase:r.phase,completed:r.processed,total:r.total,retries:r.retries,resumes:r.resumes,remaining:r.remaining,pending:r.pending,previousEntryConfirmed:r.previousEntryConfirmed};
}
function loreJobMarker(e){
  if(e.type!=='qol'||e.feature!=='lorebook-import')return null;
  const p=e.payload||{},m=e.meta||p.meta||{},c=e.counts||p.counts||{};
  const phases=['preparing','running','interrupted','cancelled','completed','paused','execute','opening-native-editor','preparing-form','validating-form','submitting','awaiting-response','verifying-creation','saving-checkpoint','preparing-next-entry','background-suspended','watchdog-interrupted','recovering-form','native-step-interrupted','update-fields-unverified','form-recovery','existing-entry-reconciled'];
  const actions=['get','start','resume','commit','stop','finish','baseline','operation-start','operation-end','phase','progress','interruption'];
  const phase=phases.includes(p.phase)?p.phase:phases.includes(e.phase)?e.phase:null;
  const action=actions.includes(e.subtype)?e.subtype:null;if(!phase&&!action)return null;
  const operation=['persistent-native-import','native-entry-batch'].includes(e.operation)?e.operation:null;
  const outcome=['interrupted','cancelled','completed','paused','success','error','failed','running','ok'].includes(e.outcome||p.outcome)?e.outcome||p.outcome:null;
  const result={ts:eventTs(e),action,operation,phase,outcome};
  for(const [k,v] of Object.entries({processed:p.processed??p.completed??c.scanned,total:p.total,retries:p.retries??m.retries,resumes:p.resumes??m.resumes,remaining:p.remaining??m.remaining,formRecoveries:m.formRecoveries})){result[k]=safeResearchCount(v);}
  for(const k of ['pending','previousEntryConfirmed']){const v=m[k]??p[k]??(k==='pending'?p.pendingWrite:p.previousConfirmed);result[k]=typeof v==='boolean'?v:null;}
  return result;
}
function buildLorePhaseResearch(events){
  const scopes=new Map();const counts={},structuralCounts={},markerCounts={},timeline=[],interruptions=[];let paired=0,unmatchedRequests=0,ambiguousRequests=0,unmatchedClicks=0,hiddenPaired=0,missingRequestStart=0,unscoped=0;const delays=[],byMethod={POST:{responses:0,pairedCandidates:0,unmatchedRequests:0,ambiguousRequests:0,missingRequestStart:0},PATCH:{responses:0,pairedCandidates:0,unmatchedRequests:0,ambiguousRequests:0,missingRequestStart:0}};
  const get=(e,book)=>{if(!Number.isSafeInteger(e.tabId)||e.tabId<0||!e.pageId||!book)return null;const key=JSON.stringify([e.tabId,e.pageId,book]);let s=scopes.get(key);if(!s){s={clicks:[],requests:[],samples:[],markers:[]};scopes.set(key,s);}return s;};
  const pageBook=e=>{try{return /\/lorebook\/edit\/([^/]+)\/entries\/?$/i.exec(new URL(e.pageUrl||e.url).pathname)?.[1]||null;}catch(_){return null;}};
  const requestSeen=new Set();
  for(const e of events){if(e.type==='research'&&e.subtype==='lorebook-import-form-observed'){const r=researchProjection(e);counts[r.phase]=(counts[r.phase]||0)+1;structuralCounts[r.structuralPhase]=(structuralCounts[r.structuralPhase]||0)+1;const s=get(e,pageBook(e));if(!s){unscoped++;continue;}s.samples.push(r);if(r.saveClick)s.clicks.push(r);}
    else if(e.type==='qol'&&e.feature==='lorebook-import'){const r=loreJobMarker(e);if(!r)continue;const key=r.outcome||r.phase||r.action||'unknown';markerCounts[key]=(markerCounts[key]||0)+1;const s=get(e,pageBook(e));if(s)s.markers.push(r);else unscoped++;}
    else {const p=loreResearchEndpoint(e);const method=String(e.method||'').toUpperCase();if(!p?.entries||!(method==='POST'&&!p.entry||method==='PATCH'&&p.entry))continue;const s=get(e,p.book);if(!s){unscoped++;continue;}const key=e.requestId?JSON.stringify([e.tabId,e.pageId,e.subtype,e.requestId,loreRequestStart(e)]):null;if(key&&requestSeen.has(key))continue;if(key)requestSeen.add(key);const start=loreRequestStart(e);byMethod[method].responses++;if(start===null){missingRequestStart++;byMethod[method].missingRequestStart++;}s.requests.push({ts:eventTs(e),start,method,status:typeof e.status==='number'?e.status:null});}}
  for(const s of scopes.values()){
    s.clicks.sort((a,b)=>a.ts-b.ts);s.requests.sort((a,b)=>(a.start??a.ts)-(b.start??b.ts));s.samples.sort((a,b)=>a.ts-b.ts);s.markers.sort((a,b)=>a.ts-b.ts);const used=new Set();let lo=0;
    for(const r of s.requests){if(r.start===null){unmatchedRequests++;byMethod[r.method].unmatchedRequests++;continue;}while(lo<s.clicks.length&&s.clicks[lo].ts<r.start-10000)lo++;const candidates=[];for(let i=lo;i<s.clicks.length&&s.clicks[i].ts<=r.start+100;i++)if(!used.has(i))candidates.push(i);if(candidates.length!==1){if(candidates.length>1){ambiguousRequests++;byMethod[r.method].ambiguousRequests++;}else{unmatchedRequests++;byMethod[r.method].unmatchedRequests++;}continue;}const i=candidates[0],click=s.clicks[i];used.add(i);paired++;byMethod[r.method].pairedCandidates++;if(click.hidden)hiddenPaired++;delays.push(Math.max(0,r.start-click.ts));timeline.push({ts:r.ts,kind:'save-response-candidate',method:r.method,clickToRequestMs:Math.round(r.start-click.ts),responseMs:Math.round(r.ts-r.start),status:r.status,hiddenAtClick:click.hidden,qolHiddenPausedAtClick:click.qolHiddenPaused});}
    unmatchedClicks+=s.clicks.length-used.size;
    let prior=null;for(const r of s.samples){const sig=JSON.stringify([r.phase,r.lastInterruptionReason,r.structuralPhase,r.hidden,r.qolHiddenPaused]);if(sig!==prior){timeline.push({ts:r.ts,kind:'form-state',phase:r.phase,lastInterruptionReason:r.lastInterruptionReason,structuralPhase:r.structuralPhase,hidden:r.hidden,qolHiddenPaused:r.qolHiddenPaused,counts:r.counts});prior=sig;}}
    for(const r of s.markers)timeline.push({kind:'qol-marker',...r});
    // Report explicit interruption transitions, not every sampled copy of the status.
    let lastPhase=null,ri=0,lastSuccess=null,si=0,lastSample=null;const byResponse=s.requests.slice().sort((a,b)=>a.ts-b.ts);
    const transitions=[...s.samples.map(x=>({ts:x.ts,phase:x.phase,source:'form-status',sample:x})),...s.markers.map(x=>({ts:x.ts,phase:x.outcome||x.phase,source:'qol-marker',marker:x}))].sort((a,b)=>a.ts-b.ts);
    for(const r of transitions){while(ri<byResponse.length&&byResponse[ri].ts<=r.ts){const q=byResponse[ri++];if(q.status>=200&&q.status<300)lastSuccess=q;}while(si<s.samples.length&&s.samples[si].ts<=r.ts)lastSample=s.samples[si++];const interrupt=['native-step-interrupted','update-fields-unverified','watchdog-interrupted','keyword-input-changed','form-changed-before-submit','interrupted'].includes(r.phase);if(interrupt&&r.phase!==lastPhase){interruptions.push({ts:r.ts,phase:r.phase,source:r.source,lastReportedInterruptionReason:lastSample?.lastInterruptionReason??null,msSinceLastObservedSuccessfulWrite:lastSuccess?Math.max(0,r.ts-lastSuccess.ts):null,lastSuccessfulWriteMethod:lastSuccess?.method??null,lastSuccessfulWriteTs:lastSuccess?.ts??null,msSinceLastObservedSuccessfulCreate:lastSuccess?.method==='POST'?Math.max(0,r.ts-lastSuccess.ts):null,lastSuccessfulCreateTs:lastSuccess?.method==='POST'?lastSuccess.ts:null,formPresent:lastSample?.formPresent??null,hidden:lastSample?.hidden??null,qolHiddenPaused:lastSample?.qolHiddenPaused??null,formSampleAgeMs:lastSample?Math.max(0,r.ts-lastSample.ts):null,pending:r.marker?.pending??null});}if(r.phase&&r.phase!=='unclassified'&&r.phase!=='execute')lastPhase=r.phase;}
  }
  return {statusCounts:counts,structuralPhaseCounts:structuralCounts,explicitMarkerCounts:markerCounts,unscopedObservations:unscoped,submissionCorrelation:{pairedCandidates:paired,ambiguousRequests,unmatchedRequests,unmatchedClicks,missingRequestStart,byMethod,hiddenAtMatchedClick:hiddenPaired,medianClickToRequestMs:delays.length?Math.round(median(delays)):null},recentTimeline:timeline.sort((a,b)=>a.ts-b.ts).slice(-150),recentInterruptionEvidence:interruptions.sort((a,b)=>a.ts-b.ts).slice(-50),note:'Same-document and book candidate matching only (10s before request start, 100ms clock tolerance). Clicks, structure, and explicit job markers are distinct evidence; absent form or click does not prove failure. Background flags are observations, not causation. No names, keywords or contents retained.'};
}

// Producer checkpoint totals are observations, not unique cross-run entry counts.
// A later native write is never credited to an interrupted run.
function loreImportTerminalProjection(e){
  if(e.type!=='qol'||e.feature!=='lorebook-import')return null;
  const p=e.payload||{},m=e.meta||p.meta||{},c=e.counts||p.counts||{};
  const outcome=v=>['completed','interrupted','paused','cancelled','failed','error','not-started'].includes(v)?v:null;
  const phase=v=>['preparing-form','validating-form','opening-native-editor','submitting','awaiting-response','verifying-creation','saving-checkpoint','preparing-next-entry','recovering-form','background-suspended','native-step-interrupted','update-fields-unverified','watchdog-interrupted','keyword-input-changed','form-changed-before-submit'].includes(v)?v:null;
  const fieldFailure=v=>['none','unclassified','form-unavailable','name-readback','body-readback','chip-readback','chip-input-not-empty','chip-input-unavailable','manual-interaction','ambiguous-entry','list-not-ready','editor-changed','entry-identity','editor-already-open','visibility-changed','submit-unavailable','baseline-mismatch','post-save-list-not-ready'].includes(v)?v:null;
  const recoveryOutcome=v=>['none','retrying','exhausted','remounted-exact','stage-recovered','readback-recovered','verified-live-match'].includes(v)?v:null;
  const interruptionCategory=v=>['field-verification-failed','native-step-failed','post-save-list-not-ready','watchdog-stall','route-changed','cancelled-or-watchdog','import-stopped'].includes(v)?v:null;
  const reason=v=>['update-fields-unverified','watchdog-interrupted','keyword-input-changed','form-changed-before-submit','native-step-interrupted','interrupted'].includes(v)?v:null;
  const boolean=v=>typeof v==='boolean'?v:null;
  const number=v=>Number.isSafeInteger(v)&&v>=0&&v<=1e9?v:null;
  const get=(a,k)=>a&&Object.hasOwn(a,k)?a[k]:undefined;
  const agree=(values,check)=>{const v=values.filter(x=>x!==undefined);return v.length&&v.every(x=>x===v[0])?check(v[0]):null;};
  // All values are fixed vocabulary, finite counts or booleans; no IDs or text.
  // Compact inputs are revalidated as well; arbitrary fields are not propagated.
  if(Object.hasOwn(e,'loreImportEvidence')){
    const x=e.loreImportEvidence;if(!x||typeof x!=='object'||Array.isArray(x))return null;
    const schemas={summary:{outcome,created:number,updated:number,skipped:number,verified:number,validationFailures:number,mergeConflicts:number,nativeFailures:number,failureCountsPartial:boolean,countScope:v=>v==='checkpoint-total'?v:null,durationMs:number,reconciledExisting:number},interruption:{previousPhase:phase,reason,index:number,processed:number,pendingWrite:boolean,previousConfirmed:boolean,hidden:boolean,fieldFailure,recoveryOutcome,interruptionCategory},recovery:{phase:v=>['form-recovery','existing-entry-reconciled','interrupted','watchdog-interrupted'].includes(v)?v:null,index:number,processed:number,pendingWrite:boolean,previousConfirmed:boolean,hidden:boolean,previousPhase:phase,fieldFailure,recoveryOutcome,interruptionCategory},terminal:{outcome,processed:number,remaining:number,pending:boolean,retries:number,resumes:number,formRecoveries:number,fieldFailure,recoveryOutcome,interruptionCategory,reconciledExisting:number},'checkpoint-stop':{processed:number,total:number,retries:number,resumes:number},start:{}};
    const expected=e.subtype==='import-summary'?'summary':e.subtype==='phase'?(x.kind==='recovery'?'recovery':'interruption'):e.subtype==='operation-end'&&e.operation==='persistent-native-import'?'terminal':e.subtype==='stop'?'checkpoint-stop':e.subtype==='operation-start'&&e.operation==='persistent-native-import'||['start','resume'].includes(e.subtype)?'start':null;
    if(x.kind!==expected||!Object.hasOwn(schemas,expected)||expected==='recovery'&&!schemas.recovery.phase(x.phase))return null;
    return {kind:expected,...Object.fromEntries(Object.entries(schemas[expected]).map(([k,validate])=>[k,validate(x[k])]))};
  }
  if(e.subtype==='import-summary')return {kind:'summary',outcome:agree([e.outcome??undefined,p.outcome],outcome),created:number(p.created),updated:number(p.updated),skipped:number(p.skipped),verified:number(p.verified),validationFailures:number(p.validationFailures),mergeConflicts:number(p.mergeConflicts),nativeFailures:number(p.nativeFailures),failureCountsPartial:boolean(p.failureCountsPartial),countScope:p.countScope==='checkpoint-total'?'checkpoint-total':null,durationMs:number(p.durationMs),reconciledExisting:number(p.reconciledExisting)};
  if(e.subtype==='phase'&&p.phase==='native-step-interrupted')return {kind:'interruption',previousPhase:phase(p.previousPhase),reason:reason(p.interruptionReason??p.reason),index:number(p.index),processed:number(p.processed),pendingWrite:boolean(p.pendingWrite),previousConfirmed:boolean(p.previousConfirmed),hidden:boolean(p.hidden),fieldFailure:fieldFailure(p.fieldFailure),recoveryOutcome:recoveryOutcome(p.recoveryOutcome),interruptionCategory:interruptionCategory(p.interruptionCategory)};
  if(e.subtype==='phase'&&['form-recovery','existing-entry-reconciled','interrupted','watchdog-interrupted'].includes(p.phase))return {kind:'recovery',phase:p.phase,index:number(p.index),processed:number(p.processed),pendingWrite:boolean(p.pendingWrite),previousConfirmed:boolean(p.previousConfirmed),hidden:boolean(p.hidden),previousPhase:phase(p.previousPhase),fieldFailure:fieldFailure(p.fieldFailure),recoveryOutcome:recoveryOutcome(p.recoveryOutcome),interruptionCategory:interruptionCategory(p.interruptionCategory)};
  if(e.subtype==='operation-end'&&e.operation==='persistent-native-import')return {kind:'terminal',outcome:agree([e.outcome??undefined,p.outcome],outcome),processed:agree([get(c,'scanned'),get(p.counts,'scanned')],number),remaining:agree([get(m,'remaining'),get(p.meta,'remaining')],number),pending:agree([get(m,'pending'),get(p.meta,'pending')],boolean),retries:agree([get(m,'retries'),get(p.meta,'retries')],number),resumes:agree([get(m,'resumes'),get(p.meta,'resumes')],number),formRecoveries:agree([get(m,'formRecoveries'),get(p.meta,'formRecoveries'),get(p.result?.meta,'formRecoveries')],number),fieldFailure:agree([get(m,'fieldFailure'),get(p.meta,'fieldFailure'),get(p.result?.meta,'fieldFailure')],fieldFailure),recoveryOutcome:agree([get(m,'recoveryOutcome'),get(p.meta,'recoveryOutcome'),get(p.result?.meta,'recoveryOutcome')],recoveryOutcome),interruptionCategory:agree([get(m,'interruptionCategory'),get(p.meta,'interruptionCategory'),get(p.result?.meta,'interruptionCategory')],interruptionCategory),reconciledExisting:agree([get(m,'reconciledExisting'),get(p.meta,'reconciledExisting'),get(p.result?.meta,'reconciledExisting')],number)};
  if(e.subtype==='stop'&&p.phase==='interrupted')return {kind:'checkpoint-stop',processed:number(p.completed),total:number(p.total),retries:number(p.retries),resumes:number(p.resumes)};
  if(e.subtype==='operation-start'&&e.operation==='persistent-native-import'||['start','resume'].includes(e.subtype))return {kind:'start'};
  return null;
}
function buildLoreImportTerminalResearch(events){
  const groups=new Map(),seen=new Map(),conflicted=new Set(),requests=new Map();let duplicateMarkers=0,conflictingMarkers=0,unscopedMarkers=0,duplicateResponses=0,conflictingResponses=0,unscopedResponses=0;
  const ts=e=>Number.isSafeInteger(e.sourceTs)&&e.sourceTs>0?e.sourceTs:eventTs(e);
  const pageBook=e=>{try{const u=new URL(e.pageUrl||e.url);if(!['spicychat.ai','www.spicychat.ai'].includes(u.hostname))return null;return /^\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?lorebook\/edit\/([^/]+)\/entries\/?$/i.exec(u.pathname)?.[1]||null;}catch{return null;}};
  const scope=(e,book)=>Number.isSafeInteger(e.tabId)&&e.tabId>=0&&typeof e.pageId==='string'&&e.pageId.length&&book?JSON.stringify([e.tabId,e.pageId,book]):null;
  const group=k=>{if(!groups.has(k))groups.set(k,{markers:[],writes:[],reads:[]});return groups.get(k);};
  const validTime=t=>Number.isFinite(t)&&t>0;
  for(const e of events){
    const m=loreImportTerminalProjection(e);
    if(m){const k=scope(e,pageBook(e)),t=ts(e);if(!k||!validTime(t)){unscopedMarkers++;continue;}
      const key=JSON.stringify([k,m.kind,t,Number.isSafeInteger(e.traceSeq)?e.traceSeq:null]),sig=JSON.stringify(m);
      if(seen.has(key)){if(seen.get(key).sig===sig)duplicateMarkers++;else{conflictingMarkers++;conflicted.add(key);}continue;}
      const row={key,t,m,sig};seen.set(key,row);group(k).markers.push(row);continue;
    }
    const ep=loreResearchEndpoint(e),method=String(e.method||'').toUpperCase();if(!ep||ep.u.hostname!=='prod.nd-api.com')continue;
    const isWrite=ep.entries&&(method==='POST'&&!ep.entry||method==='PATCH'&&!!ep.entry),isRead=method==='GET'&&!ep.entry;if(!isWrite&&!isRead)continue;
    const k=scope(e,ep.book),t=eventTs(e);if(!k||!validTime(t)){unscopedResponses++;continue;}
    if(pageBook(e)!==ep.book)continue; // strict same document and editor book
    const start=loreRequestStart(e),status=Number.isInteger(e.status)?e.status:null;
    const transport=e.subtype.startsWith('xhr')?'xhr':'fetch';const key=typeof e.requestId==='string'&&e.requestId?JSON.stringify([k,transport,e.requestId,start]):null;
    const row={t,start,method,status,key,conflict:false};
    if(key&&requests.has(key)){const old=requests.get(key);if(old.method===method&&old.status===status&&old.t===t)duplicateResponses++;else{conflictingResponses++;old.conflict=true;}continue;}
    if(key)requests.set(key,row);group(k)[isWrite?'writes':'reads'].push(row);
  }
  const outcomes={},byKind={},details=[],unpairedInterruptions=[];const recovery={phaseObservations:0,phaseCounts:{},fieldFailures:{},recoveryOutcomes:{},interruptionCategories:{},terminalFieldFailures:{},terminalRecoveryOutcomes:{},terminalInterruptionCategories:{},recent:[],currentRun:{formRecoverySamples:0,reportedFormRecoveriesSum:null,reconciledSamples:0,reportedReconciledSum:null},checkpoint:{reconciledSamples:0,maxReportedReconciled:null}};let summaryMarkers=0,terminalWithoutSummary=0,pairedInterruptionMarkers=0,ambiguousInterruptionMarkers=0,postInterruptionSuccessfulUpdates=0,postInterruptionSuccessfulCreates=0;
  const success=r=>!r.conflict&&r.status>=200&&r.status<300;
  const add=(o,k)=>o[k]=(o[k]||0)+1;
  const near=(rows,t,kind,span=2000)=>rows.filter(r=>r.m.kind===kind&&Math.abs(r.t-t)<=span);
  for(const g of groups.values()){
    const rows=g.markers.filter(r=>!conflicted.has(r.key)).sort((a,b)=>a.t-b.t||a.key.localeCompare(b.key));
    for(const {t,m} of rows){
      if(m.kind==='recovery'||m.kind==='interruption'){recovery.phaseObservations++;add(recovery.phaseCounts,m.phase||'native-step-interrupted');add(recovery.fieldFailures,m.fieldFailure??'unknown');add(recovery.recoveryOutcomes,m.recoveryOutcome??'unknown');add(recovery.interruptionCategories,m.interruptionCategory??'unknown');recovery.recent.push({ts:t,...m});}
      if(m.kind==='terminal'){add(recovery.terminalFieldFailures,m.fieldFailure??'unknown');add(recovery.terminalRecoveryOutcomes,m.recoveryOutcome??'unknown');add(recovery.terminalInterruptionCategories,m.interruptionCategory??'unknown');if(m.formRecoveries!==null){recovery.currentRun.formRecoverySamples++;recovery.currentRun.reportedFormRecoveriesSum=(recovery.currentRun.reportedFormRecoveriesSum??0)+m.formRecoveries;}if(m.reconciledExisting!==null){recovery.currentRun.reconciledSamples++;recovery.currentRun.reportedReconciledSum=(recovery.currentRun.reportedReconciledSum??0)+m.reconciledExisting;}}
      if(m.kind==='summary'&&m.reconciledExisting!==null){recovery.checkpoint.reconciledSamples++;recovery.checkpoint.maxReportedReconciled=Math.max(recovery.checkpoint.maxReportedReconciled??0,m.reconciledExisting);}
    }
    const summaries=rows.filter(r=>r.m.kind==='summary'),terminals=rows.filter(r=>r.m.kind==='terminal'),interruptions=rows.filter(r=>r.m.kind==='interruption');
    // A same-scope close-time pair must be unique in both directions. Otherwise do not merge.
    const pair=(r,kind,base)=>{const a=near(rows,r.t,kind);return a.length===1&&near(rows,a[0].t,base).length===1?a[0]:null;};
    const matchedTerminals=new Set(),matchedInterruptions=new Set();const sessions=[];
    for(const s of summaries){summaryMarkers++;const end=pair(s,'terminal','summary');if(end)matchedTerminals.add(end.key);sessions.push({s,end,anchor:s});}
    for(const end of terminals)if(!matchedTerminals.has(end.key)&&!near(summaries,end.t,'summary').length){terminalWithoutSummary++;sessions.push({s:null,end,anchor:end});}
    sessions.sort((a,b)=>a.anchor.t-b.anchor.t);
    const sortedWrites=g.writes.filter(r=>!r.conflict).sort((a,b)=>a.t-b.t),sortedReads=g.reads.filter(r=>!r.conflict).sort((a,b)=>a.t-b.t);
    for(let i=0;i<sessions.length;i++){
      const {s,end,anchor}=sessions[i],a=s?.m,b=end?.m,t=anchor.t;
      const outcome=a&&b&&a.outcome!==b.outcome?'conflicting':a?.outcome??b?.outcome??'unknown';
      const kind=a&&a.created!==null&&a.updated!==null?a.created>0&&a.updated>0?'mixed':a.created>0?'creation':a.updated>0?'replacement':a.skipped>0?'skip-only':'no-confirmed-write':'unknown';
      const r={ts:t,outcome,terminalPairOffsetMs:s&&end?end.t-s.t:null,terminalPairStatus:s&&end?(a.outcome===null||b.outcome===null?'missing-outcome':a.outcome===b.outcome?'agree':'disagree'):'unpaired',summaryOutcome:a?.outcome??null,terminalOutcome:b?.outcome??null,kind,source:s&&end?'summary-and-terminal':s?'summary-only':'terminal-only',created:a?.created??null,updated:a?.updated??null,skipped:a?.skipped??null,verified:a?.verified??null,countScope:a?.countScope??null,processed:b?.processed??null,remaining:b?.remaining??null,pending:b?.pending??null,retries:b?.retries??null,resumes:b?.resumes??null,formRecoveries:b?.formRecoveries??null,currentRunReconciledExisting:b?.reconciledExisting??null,checkpointReconciledExisting:a?.reconciledExisting??null,terminalFieldFailure:b?.fieldFailure??null,terminalRecoveryOutcome:b?.recoveryOutcome??null,terminalInterruptionCategory:b?.interruptionCategory??null,failureCountsPartial:a?.failureCountsPartial??null,validationFailures:a?.validationFailures??null,mergeConflicts:a?.mergeConflicts??null,nativeFailures:a?.nativeFailures??null};
      if(r.processed!==null&&r.remaining!==null)r.total=r.processed+r.remaining;else r.total=null;
      if(outcome==='interrupted'){
        const candidates=near(interruptions,t,'interruption').filter(x=>x.t<=t),match=candidates.length===1&&sessions.filter(y=>Math.abs(y.anchor.t-candidates[0].t)<=2000).length===1?candidates[0]:null;
        if(candidates.length&&!match)ambiguousInterruptionMarkers++;
        if(match){matchedInterruptions.add(match.key);pairedInterruptionMarkers++;r.interruption={ts:match.t,...match.m};delete r.interruption.kind;const lastWrite=sortedWrites.filter(w=>success(w)&&w.t<=match.t).at(-1),lastRead=sortedReads.filter(w=>success(w)&&w.t<=match.t).at(-1);r.lastSuccessfulWrite=lastWrite?{method:lastWrite.method,status:lastWrite.status,msBeforeInterruption:match.t-lastWrite.t}:null;r.lastSuccessfulRead=lastRead?{msBeforeInterruption:match.t-lastRead.t}:null;}
        const stop=near(rows,t,'checkpoint-stop');if(stop.length===1&&sessions.filter(y=>Math.abs(y.anchor.t-stop[0].t)<=2000).length===1){const m=stop[0].m;r.checkpointStop={processed:m.processed,total:m.total,retries:m.retries,resumes:m.resumes};}
        // Stop at the next observed job boundary, including a later terminal with no retained start.
        const nextStart=rows.find(x=>x.m.kind==='start'&&x.t>t)?.t??Infinity,boundary=Math.min(nextStart,sessions[i+1]?.anchor.t??Infinity);
        const later=sortedWrites.filter(w=>success(w)&&Number.isFinite(w.start)&&w.start>t&&w.t<boundary);
        r.laterSuccessfulWriteCandidates={creates:later.filter(w=>w.method==='POST').length,updates:later.filter(w=>w.method==='PATCH').length,firstDelayMs:later.length?later[0].t-t:null};postInterruptionSuccessfulUpdates+=r.laterSuccessfulWriteCandidates.updates;postInterruptionSuccessfulCreates+=r.laterSuccessfulWriteCandidates.creates;
      }
      add(outcomes,outcome);const k=byKind[kind]||={observations:0,outcomes:{},reportedCreated:0,reportedUpdated:0,createdSamples:0,updatedSamples:0};k.observations++;add(k.outcomes,outcome);if(r.created!==null){k.reportedCreated+=r.created;k.createdSamples++;}if(r.updated!==null){k.reportedUpdated+=r.updated;k.updatedSamples++;}details.push(r);
    }
    for(const x of interruptions)if(!matchedInterruptions.has(x.key))unpairedInterruptions.push({ts:x.t,...x.m});
  }
  recovery.recent.sort((a,b)=>a.ts-b.ts);recovery.detailOmitted=Math.max(0,recovery.recent.length-80);recovery.recent=recovery.recent.slice(-80);recovery.note='Phase marker counts are observations (producer may coalesce), not unique entries or saves. Current-run sums are reported per terminal observation; checkpoint reconciliation is a sampled maximum, not a sum across resumes. Reconciliation never increments native created or updated. Unknown labels and missing fields remain unknown.';
  return {schemaVersion:1,recoveryEvidence:recovery,summaryMarkers,terminalWithoutSummary,observedTerminalGroups:details.length,outcomes,terminalPairStatusCounts:details.reduce((o,r)=>(add(o,r.terminalPairStatus),o),{}),recentConflictingTerminalPairs:details.filter(r=>r.terminalPairStatus==='disagree'||r.terminalPairStatus==='missing-outcome').sort((a,b)=>a.ts-b.ts).slice(-20).map(r=>({ts:r.ts,summaryOutcome:r.summaryOutcome,terminalOutcome:r.terminalOutcome,offsetMs:r.terminalPairOffsetMs,status:r.terminalPairStatus,processed:r.processed,remaining:r.remaining})),byKind,pairedInterruptionMarkers,ambiguousInterruptionMarkers,unpairedInterruptionMarkers:unpairedInterruptions.length,duplicateMarkers,conflictingMarkers,unscopedMarkers,duplicateResponses,conflictingResponses,unscopedResponses,postInterruptionSuccessfulUpdates,postInterruptionSuccessfulCreates,recent:details.sort((a,b)=>a.ts-b.ts).slice(-80),recentUnpairedInterruptions:unpairedInterruptions.sort((a,b)=>a.ts-b.ts).slice(-30),detailOmitted:Math.max(0,details.length-80),note:'Same tab/document/book; unique close-time marker pairs within 2s. Counts are producer-reported checkpoint totals, not verified distinct entries across resumes. A native-step interruption is independent of UI form classification. Prior HTTP success is not proof of checkpoint commit. Later writes are only candidates before the next observed job boundary and are not attributed to the interrupted run. Missing markers do not prove failure or completion; no identities or entry text emitted.'};
}

function loreEditorLegacySample(e){
  // Scope before reading sampled node descriptors; do not retain the descriptors.
  const url=e.pageUrl||e.url||'';if(typeof url!=='string'||!url.includes('/lorebook/edit/'))return null;
  let u;try{u=new URL(url);}catch(_){return null;}
  if(!['spicychat.ai','www.spicychat.ai'].includes(u.hostname)||!/^\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?lorebook\/edit\/[^/]+\/entries\/?$/i.test(u.pathname))return null;
  const count=v=>Number.isSafeInteger(v)&&v>=0&&v<=1000000?v:null;
  if(e.loreEditorLegacy){const a=count(e.loreEditorLegacy.toolsAdded),b=count(e.loreEditorLegacy.toolsRemoved);return a===null||b===null?null:{toolsAdded:a,toolsRemoved:b};}
  if(!Array.isArray(e.changes))return null;
  const out={toolsAdded:0,toolsRemoved:0};
  for(const c of e.changes.slice(0,256))for(const [k,f] of [['added','toolsAdded'],['removed','toolsRemoved']])for(const n of (Array.isArray(c[k])?c[k].slice(0,16):[]))if(typeof n?.class==='string'&&n.class.split(/\s+/).includes('ds-creation-bulk-tools'))out[f]++;
  return out;
}
function buildLoreEditorLifecycleResearch(events){
  const scopes=new Map(), keys=['toolsAdded','toolsRemoved','expansionClassWrites','nodeLimitOmitted','recordLimitOmitted'];
  const empty=()=>Object.fromEntries(keys.map(k=>[k,0]));
  const churn={visible:empty(),hidden:empty()},historicalPatterns={toolsAdded:0,toolsRemoved:0,expansionClassWrites:0};
  const samples={editor:0,importForm:0,activeVisible:0,activeHidden:0,activeUnknownVisibility:0,activeHiddenPaused:0,activeHiddenPauseUnknown:0};
  const transitions={toolsLost:0,toolsRestored:0,expansionLost:0,expansionRestored:0,toolsLostNearVisibility:0,expansionLostNearVisibility:0};
  let unscoped=0,legacyBatches=0;const recent=[];
  for(const e of events){
    if(!['research','lifecycle','dom'].includes(e.type))continue;
    const url=e.pageUrl||e.url||'';if(typeof url!=='string'||!url.includes('/lorebook/edit/'))continue;
    let u;try{u=new URL(url);}catch(_){continue;}
    if(!['spicychat.ai','www.spicychat.ai'].includes(u.hostname)||!/^\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?lorebook\/edit\/[^/]+\/entries\/?$/i.test(u.pathname))continue;
    const relevant=e.type==='research'&&['lorebook-editor-lifecycle','lorebook-import-form-observed'].includes(e.subtype)||e.type==='lifecycle'&&['visibility-change','window-focus','window-blur'].includes(e.subtype)||e.type==='dom'&&e.subtype==='mutation-batch';
    if(!relevant)continue;
    if(!Number.isSafeInteger(e.tabId)||e.tabId<0||typeof e.pageId!=='string'||!e.pageId||!Number.isFinite(e.ts)){unscoped++;continue;}
    const k=JSON.stringify([e.tabId,e.pageId,u.pathname]);let rows=scopes.get(k);if(!rows)scopes.set(k,rows=[]);rows.push(e);
  }
  for(const rows of scopes.values()){
    rows.sort((a,b)=>a.ts-b.ts);let last=null,visibilityTs=null;
    for(const e of rows){
      if(e.type==='lifecycle'){visibilityTs=e.ts;continue;}
      if(e.type==='dom'){
        const legacy=loreEditorLegacySample(e);let found=!!(legacy?.toolsAdded||legacy?.toolsRemoved);if(legacy){historicalPatterns.toolsAdded+=legacy.toolsAdded;historicalPatterns.toolsRemoved+=legacy.toolsRemoved;}for(const p of (Array.isArray(e.stats?.topPatterns)?e.stats.topPatterns.slice(0,8):[])){
          const v=typeof p.value==='string'?p.value:'', n=safeResearchCount(p.count);if(n===null)continue;
          // Legacy top patterns are sampled, not exhaustive or necessarily exact node counts.
          if(v.includes('ds-lorebook-content-expanded')&&v.includes('@class')){historicalPatterns.expansionClassWrites+=n;found=true;}

        }if(found)legacyBatches++;continue;
      }
      const r=researchProjection(e);if(!r)continue;
      if(e.subtype==='lorebook-import-form-observed'){
        samples.importForm++;if(!['running','preparing'].includes(r.phase))continue;
        if(r.hidden===true){samples.activeHidden++;if(r.qolHiddenPaused===true)samples.activeHiddenPaused++;else if(r.qolHiddenPaused===null)samples.activeHiddenPauseUnknown++;}else if(r.hidden===false)samples.activeVisible++;else samples.activeUnknownVisibility++;
        continue;
      }
      samples.editor++;for(const b of ['visible','hidden'])for(const f of keys)churn[b][f]+=r.churn[b][f]??0;
      const changes=[];const near=visibilityTs!==null&&r.ts-visibilityTs<=2000;
      if(last?.formPresent===true&&r.formPresent===true&&last.editorEpoch!==null&&last.editorEpoch===r.editorEpoch){
        for(const [f,lost,restored,nearKey] of [['toolsPresent','toolsLost','toolsRestored','toolsLostNearVisibility'],['expanded','expansionLost','expansionRestored','expansionLostNearVisibility']]){
          if(last[f]===true&&r[f]===false){transitions[lost]++;if(near)transitions[nearKey]++;changes.push(lost);}else if(last[f]===false&&r[f]===true){transitions[restored]++;changes.push(restored);}
        }
      }
      if(changes.length){recent.push({ts:r.ts,changes,hidden:r.hidden,focused:r.focused,qolHiddenPaused:r.qolHiddenPaused,jobPresent:r.jobPresent,msSinceVisibilityOrFocus:visibilityTs===null?null:r.ts-visibilityTs});}
      last=r;
    }
  }
  return {schemaVersion:1,scopes:scopes.size,samples,churn,transitions,unscoped,legacySampledEvidence:{batches:legacyBatches,...historicalPatterns},recentTransitions:recent.sort((a,b)=>a.ts-b.ts).slice(-40),note:'Structural samples and observed direct-node mutation counts only; visibility is at observer callback, not mutation time. Class writes are not necessarily toggles. Legacy sampled node counts and top-pattern class writes are incomplete and overlap dedicated observations; do not sum. Hidden active samples are not job durations or proof of blocked work. No entry values or identities retained.'};
}
function buildLorebookImportResearch(events){
  const groups=new Map(),life=new Map();let captureEnd=0;
  for(const e of events){const ts=eventTs(e);captureEnd=Math.max(captureEnd,ts);if(e.type==='lifecycle'&&['visibility-change','page-start','page-hide','page-freeze','page-resume'].includes(e.subtype)&&e.tabId!=null){const list=life.get(e.tabId)||[];list.push({ts,kind:e.subtype,visibility:e.visibilityState||e.interaction?.visibilityState||null});life.set(e.tabId,list);}
    if(e.type!=='network'||!/(?:xhr|fetch)-response$/.test(e.subtype||'')||String(e.method||'').toUpperCase()!=='POST'||e.status<200||e.status>=300)continue;
    let u;try{u=new URL(endpointUrl(e));}catch(_){continue;}if(!/(?:^|\.)(?:nd-api\.com|spicychat\.ai)$/i.test(u.hostname))continue;const m=/^\/(?:api\/)?(?:v\d+\/)?lorebooks\/([^/]+)\/entries\/?$/i.exec(u.pathname);if(!m)continue;
    const list=groups.get(m[1])||[];list.push({start:requestStartTs(e),end:ts,pageId:e.pageId,tabId:e.tabId});groups.set(m[1],list);
  }
  const gaps=[],books=[];let successfulCreates=0;
  for(const list of groups.values()){list.sort((a,b)=>a.start-b.start);successfulCreates+=list.length;const bookLabel=`book ${books.length+1}`;for(let i=1;i<list.length;i++){const a=list[i-1],b=list[i],ms=b.start-a.end;if(ms<30000)continue;const markers=(life.get(b.tabId)||[]).filter(x=>x.ts>=a.end&&x.ts<=b.start);gaps.push({bookLabel,afterCreate:i,beforeCreate:i+1,fromTs:a.end,toTs:b.start,durationMs:ms,pageChanged:!!(a.pageId&&b.pageId&&a.pageId!==b.pageId),visibilityChanges:markers.filter(x=>x.kind==='visibility-change').length,pageStarts:markers.filter(x=>x.kind==='page-start').length,lastVisibleTs:markers.filter(x=>x.kind==='visibility-change'&&x.visibility==='visible').at(-1)?.ts??null});}books.push({bookLabel,successfulCreates:list.length,firstTs:list[0].start,lastTs:list.at(-1).end,trailingObservationMs:Math.max(0,captureEnd-list.at(-1).end)});}
  return {editorLifecycle:buildLoreEditorLifecycleResearch(events),terminalResearch:buildLoreImportTerminalResearch(events),formResearch:buildLoreFormResearch(events),phaseResearch:buildLorePhaseResearch(events),paginationResearch:buildLorePaginationResearch(events),successfulCreates,booksObserved:books.length,gapCount:gaps.length,gapTotalMs:gaps.reduce((n,x)=>n+x.durationMs,0),gaps:gaps.sort((a,b)=>b.durationMs-a.durationMs).slice(0,100),books:books.slice(0,30),note:'Observed successful creation responses only. Gaps may include manual restarts, deliberate pauses or interruption. Trailing capture time is not proof of an active stalled job. No names, contents, keywords or IDs retained in this research summary.'};
}
function buildChatExportResearch(events){
  const rows=[],resources=[],ops=[],networkByKey=new Map();
  const path=(v)=>{try{const u=new URL(v);return /(?:^|\.)(?:nd-api\.com|spicychat\.ai)$/i.test(u.hostname)&&/\/characters\/[^/]+\/messages(?:\/[^/]+)?\/?$/i.test(u.pathname)?u:null;}catch(_){return null;}};
  for(const e of events){if(e.type==='network'&&/(?:xhr|fetch)-response$/.test(e.subtype||'')&&String(e.method||'GET').toUpperCase()==='GET'){const u=path(endpointUrl(e));if(!u)continue;const key=`${e.pageId||''}|${u.href}`;const list=networkByKey.get(key)||[];list.push(eventTs(e));networkByKey.set(key,list);const n=Array.isArray(e.body?.messages)?e.body.messages.length:e.body?.messageCount??e.body?.messages?.count;rows.push({ts:eventTs(e),durationMs:e.durationMs||0,status:e.status,older:u.searchParams.has('last_id'),rowCount:Number.isFinite(n)?n:null});}
    else if(e.type==='performance'&&e.subtype==='resource'){const u=path(e.name);if(u)resources.push({key:`${e.pageId||''}|${u.href}`,ts:eventTs(e),durationMs:e.durationMs||0});}
    else if(e.type==='qol'&&/^(?:chat-export|chat-export-job|chat-export-manager)$/.test(e.feature||'')){const out={ts:eventTs(e),phase:safeQolAttributionLabel(e.operation||e.subtype)||'unknown',outcome:safeQolAttributionLabel(e.outcome||e.payload?.outcome)||null};for(const k of ['pages','expectedCount','rawUniqueCount','duplicateRawRows','missingRawIds','filteredCount','elapsedMs','requestMs','networkMs','retries','authRefreshes','checkpointMs','reusedMessages','newMessages','compressionMs','serializationMs']){const v=e.meta?.[k]??e.payload?.[k];if(typeof v==='number'&&Number.isFinite(v)&&v>=0)out[k]=v;}for(const k of ['scanned','changed','skipped','errors']){const v=e.counts?.[k];if(typeof v==='number'&&Number.isFinite(v)&&v>=0)out[k]=v;}ops.push(out);}
  }
  // Resource timing can mirror an API response; pair at most once by page, URL and nearby time.
  for(const list of networkByKey.values())list.sort((a,b)=>a-b);let resourceOnly=0,matched=0;const used=new Map();for(const r of resources.sort((a,b)=>a.ts-b.ts)){const list=networkByKey.get(r.key)||[];let i=used.get(r.key)||0;while(i<list.length&&list[i]<r.ts-2500)i++;if(i<list.length&&Math.abs(list[i]-r.ts)<=2500){matched++;i++;}else resourceOnly++;used.set(r.key,i);}
  const reported=rows.filter(r=>r.rowCount!==null);return {historyResponses:rows.length,olderPageResponses:rows.filter(r=>r.older).length,successfulResponses:rows.filter(r=>r.status>=200&&r.status<300).length,failedResponses:rows.filter(r=>r.status===0||r.status>=400).length,resourceObservations:resources.length,resourceMatchedObservations:matched,resourceOnlyObservations:resourceOnly,reportedRowCountPages:reported.length,reportedRowOccurrences:reported.reduce((n,r)=>n+r.rowCount,0),medianResponseMs:rows.length?Math.round(median(rows.map(r=>r.durationMs))):null,reportedOperations:ops.slice(-100),note:'Native history loads and export requests share endpoints; counts are not a verified export or unique message total. Resource-only observations do not establish HTTP status. Explicit QoL markers are needed to establish job completion, cache reuse, or download status.'};
}

function buildRateLimitDiagnostics(events) {
  const network=events.filter(e=>e.type==='network'&&/(?:xhr|fetch)-response$/.test(e.subtype||'')&&Number(e.status)===429);
  const byCode={};const endpoints=new Map();const samples=[];
  for(const e of network){const code=String(e.errorCode||e.body?.errorCode||e.body?.error?.code||'unknown');byCode[code]=(byCode[code]||0)+1;
    const endpoint=endpointLabel(e).replace(/\b[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}\b/ig,':id');endpoints.set(endpoint,(endpoints.get(endpoint)||0)+1);
    samples.push({ts:eventTs(e),endpoint,status:429,code,pageId:e.pageId||null});
  }
  return {http429:network.length,byErrorCode:byCode,byEndpoint:[...endpoints].sort((a,b)=>b[1]-a[1]).slice(0,8).map(([endpoint,count])=>({endpoint,count})),recent:samples.slice(-10),
    dailyCapConfirmed:network.filter(isKnownDailyMessageLimitEvent).length,note:'429/SC-001-5201 is an observed rate limit, not by itself evidence of a daily message allowance being exhausted. Distinct explicit daily-cap evidence is required.'};
}

// v0.1.4: compare list size to actual native and probe search coverage.
// Counts are diagnostic metadata, never raw favorite identifiers.
function buildFavoritesCoverageDiagnostics(events){
  const settings=[],searches=[];
  for(const e of events){
    if(e.type!=='network'||!/(?:xhr|fetch)-response$/.test(e.subtype||''))continue;
    const ep=endpointUrl(e).split('?')[0];
    if(/\/users\/settings\/?$/i.test(ep)){
      const n=SCI_NATIVE_SETTINGS.count(e.body?.liked_bots);
      if(Number.isFinite(n))settings.push({ts:eventTs(e),count:n,pageId:e.pageId||null});
    }else if(/\/multi_search\/?$/i.test(ep)){
      const search=e.requestBody?.searches?.[0],res=e.body?.results?.[0];
      if(Number.isFinite(search?.requestedCharacterIds)||Number.isFinite(res?.found))searches.push({ts:eventTs(e),pageId:e.pageId||null,requestedIds:Number.isFinite(search?.requestedCharacterIds)?search.requestedCharacterIds:null,
        found:Number.isFinite(res?.found)?res.found:null,returned:SCI_NATIVE_SETTINGS.count(res?.hits),status:e.status});
    }
  }
  settings.sort((a,b)=>a.ts-b.ts);
  const native=searches.filter(x=>x.requestedIds!=null).sort((a,b)=>b.requestedIds-a.requestedIds||b.ts-a.ts)[0]||null;
  const latest=settings.at(-1)||null;
  const related=native?settings.filter(x=>x.ts<=native.ts&&native.ts-x.ts<=300000).sort((a,b)=>b.ts-a.ts)[0]||null:null;
  const comparable=!!(native&&related&&related.count>=native.requestedIds);
  const probes=searches.filter(x=>x.requestedIds!=null&&x.requestedIds<=100);
  return {accountFavoriteCount:latest?.count??null,accountFavoriteCountTs:latest?.ts??null,
    accountCountNearNativeSearch:related?.count??null,accountCountNearNativeSearchTs:related?.ts??null,
    nativeRequestedIds:native?.requestedIds??null,nativeSearchTs:native?.ts??null,
    nativeIndexedFound:native?.found??null,nativeReturnedHits:native?.returned??null,
    nativeSearchObservations:native?searches.filter(x=>x.requestedIds===native.requestedIds).length:0,
    smallBatchSearchesObserved:probes.length,smallBatchRequestedIdOccurrences:probes.reduce((n,x)=>n+x.requestedIds,0),smallBatchFoundOccurrences:probes.reduce((n,x)=>n+(x.found||0),0),
    notIncludedInNativeQuery:comparable?related.count-native.requestedIds:null,
    comparisonScope:comparable?'account-count-observed-within-5m-before-native-search':'no-comparable-account-snapshot',
    coverage:'Latest saved-favorites count and largest observed native search may come from different browsing moments. Only a compatible account snapshot within 5 minutes BEFORE that request is compared. Typesense found is total matching hits, not page-returned hits. No unique omitted-ID verification or proof of deletion.'};
}

// INSPECTOR_V015_DISLIKE_TIMING_RULEBOOK_OVERLAY
// Inspector 0.1.5 diagnostic addition: report-only computation, no new capture hooks.
// All session attribution is derived from already recorded page-start and
// fetch-response events. No IDs, URLs, messages or raw request bodies leave
// this summary, and browser-observed HTTP acceptance is not native UI proof.
function buildQolDislikeHelperLatency(events) {
  const sessions = [];
  const byPage = new Map();
  const byTab = new Map();
  const isDislikeHelperUrl = value => {
    if (!value) return false;
    try {
      const u = new URL(String(value), 'https://spicychat.ai');
      return /(?:^|\.)spicychat\.ai$/i.test(u.hostname) && u.searchParams.has('dsQuickDislike');
    } catch (_) { return false; }
  };
  for (const e of events) {
    if (e?.type !== 'lifecycle' || e.subtype !== 'page-start' || !e.pageId ||
        !isDislikeHelperUrl(e.href || e.pageUrl || e.url)) continue;
    const row = { pageId: e.pageId, tabId: Number.isInteger(e.tabId) ? e.tabId : null,
      startTs: eventTs(e), firstPostTs: null, firstPostDurationMs: null,
      firstPostStatus: null, postCount: 0 };
    sessions.push(row);
    byPage.set(row.pageId, row);
    if (row.tabId !== null) {
      const rows = byTab.get(row.tabId) || [];
      rows.push(row);
      byTab.set(row.tabId, rows);
    }
  }
  for (const e of events) {
    if (e?.type !== 'network' || e.subtype !== 'fetch-response' ||
        String(e.method || '').toUpperCase() !== 'POST') continue;
    // Use one page-level fetch layer, never count the duplicate browser
    // webRequest response or the OPTIONS preflight as a second rating.
    const endpoint = endpointUrl(e);
    if (!/recombee\.com\/(?:[^?#]*\/)?ratings\//i.test(endpoint)) continue;
    const row = byPage.get(e.pageId);
    if (!row) continue;
    const requestTs = Number(e.requestStartedAt);
    const ts = Number.isFinite(requestTs) && requestTs >= row.startTs
      ? requestTs : eventTs(e) - Math.max(0, Number(e.durationMs) || 0);
    if (ts < row.startTs) continue;
    row.postCount++;
    if (row.firstPostTs === null || ts < row.firstPostTs) {
      row.firstPostTs = ts;
      row.firstPostStatus = Number(e.status) || 0;
      row.firstPostDurationMs = Math.max(0, Number(e.durationMs) || 0);
    }
  }
  const pct = (values, fraction) => {
    if (!values.length) return null;
    const sorted = values.slice().sort((a,b)=>a-b);
    return Math.round(sorted[Math.max(0, Math.min(sorted.length - 1, Math.ceil((sorted.length - 1) * fraction)))]);
  };
  const postWaits = sessions.filter(x=>x.firstPostTs !== null)
    .map(x=>Math.max(0, x.firstPostTs - x.startTs));
  const postTimes = sessions.filter(x=>x.firstPostDurationMs !== null)
    .map(x=>x.firstPostDurationMs);
  const betweenSessionGaps = [];
  for (const rows of byTab.values()) {
    rows.sort((a,b)=>a.startTs-b.startTs);
    for(let i=1;i<rows.length;i++) {
      const prior = rows[i-1],next = rows[i];
      if(prior.firstPostTs === null) continue;
      const end = prior.firstPostTs + (prior.firstPostDurationMs || 0);
      if(next.startTs >= end) betweenSessionGaps.push(next.startTs-end);
    }
  }
  return {
    workerPageStarts: sessions.length,
    pagesWithObservedRatingPost: postWaits.length,
    pagesWithoutObservedRatingPost: sessions.length - postWaits.length,
    observedRatingHttp2xx: sessions.filter(x=>x.firstPostStatus >= 200 && x.firstPostStatus < 300).length,
    multiplePostsOnSameWorkerPage: sessions.filter(x=>x.postCount > 1).length,
    pageStartToRatingPost: {
      samples: postWaits.length, medianMs: pct(postWaits,0.5), p95Ms: pct(postWaits,0.95), maxMs: pct(postWaits,1)
    },
    ratingRequestDuration: {
      samples: postTimes.length, medianMs: pct(postTimes,0.5), p95Ms: pct(postTimes,0.95), maxMs: pct(postTimes,1)
    },
    betweenWorkerPageGaps: {
      samples: betweenSessionGaps.length,
      medianMs: pct(betweenSessionGaps,0.5), maxMs: pct(betweenSessionGaps,1),
      over30s: betweenSessionGaps.filter(ms=>ms >= 30000).length
    },
    note: 'These are observed browser/page intervals, not QoL-internal stage timings. Hidden Settings timers, intentional pacing, inactive tabs and native UI loading cannot be distinguished here. A page without a captured POST is not necessarily a failed Dislike; a successful POST is not verification of a persisted native rating.'
  };
}

function isResearchExportEvent(e) {
  if (e?.pageRole === 'qol-research-export' || e?.researchExport) return true;
  const url = String(e?.pageUrl || e?.url || e?.href || '');
  try { const u = new URL(url); const flag=u.searchParams.get('ds-research-export'); return u.pathname === '/chats' && (flag === '1' || flag === '[REDACTED]'); }
  catch (_) { return /(?:\?|&)ds-research-export=(?:1|\[REDACTED\])(?:&|$)/.test(url) && /\/chats/.test(url); }
}

// Report-only telemetry. Do not interpret a missing worker or terminal marker as failure.
function diagnosticNumber(v) { return typeof v==='number' && Number.isFinite(v) && v>=0 ? v : null; }
const RESEARCH_BOUNDARY_PHASES = new Set(['speed-startup','speed-discovery-start','speed-discovery-reused','speed-interruption','speed-cancelled','startup','normal-run-configuration','discovery-checkpoint-reused','fresh-index-initialized','retrieval-resumed','github-staging-incomplete','discovery-start','discovery-complete','scan-terminal','retrieval-start','retrieval-loop-complete','worker-entry-drain-observed','archive-assembly-start','archive-assembly-complete','download-initiation','download-verification-start','download-verified','speed-part-verified','speed-part-recovered','verified-checkpoints-start','verified-checkpoints-progress','verified-checkpoints-complete','local-export-complete','github-staging-start','github-staging-complete','terminal-completion']);
const RESEARCH_OUTCOMES = new Set(['completed','failed','cancelled','aborted','paused','success','stopped','interrupted']);
function compactResearchRunPayload(e) {
  const p=e.payload||{}, out={};
  const reasons=['explicit-fresh-export','resume-or-rebuild-export'];
  if(reasons.includes(p.reason))out.reason=p.reason;
  for(const k of ['durationMs','launchWaitMs','selectedConversations','queuedConversations','skippedFromQueue','olderAudits','githubSummaries'])if(diagnosticNumber(p[k])!==null)out[k]=p[k];
  if(RESEARCH_OUTCOMES.has(p.outcome))out.outcome=p.outcome;
  if(RESEARCH_BOUNDARY_PHASES.has(p.phase))out.phase=p.phase;
  if(['hidden','visible'].includes(p.visibility))out.visibility=p.visibility;
  for(const k of ['at','phaseAt','lastRetrievalStepAt','outstandingWorkerJobs','partNumber','entries','bytes','conversations','messages','completed','configured'])if(diagnosticNumber(p[k])!==null)out[k]=p[k];
  if(typeof p.id==='string'&&/^op-[a-z0-9-]{1,32}$/i.test(p.id))out.id=p.id;
  const phaseNames=['launchToRun','downloadPermission','exportDbOpen','checkpointDispatchSync','checkpointRead','selectionCheckpointRead','checkpointWrite','discovery','incrementalIndexRead','githubResearchIndexRead','startupBeforeHistory','historyParsing','historyReadTotal','memoryParsing','memoryReadTotal','characterReadTotal','worker-serialization','worker-encoding','worker-compression','worker-crc32','worker-zipAssembly','storyStateIndex','linkedLorebookRead','discoveryGlobalRequests','discoveryPerBotRequests','nativePacingRequested','nativePacingActual','githubNewestPageVerification','workplanBuildSync'];
  const phases=p.meta?.phases||p.phases||{};out.phases={};
  for(const k of phaseNames){const v=phases[k];if(!v||typeof v!=='object')continue;const row={};for(const f of ['wallMs','count','calls','maxWallMs'])if(diagnosticNumber(v[f])!==null)row[f]=v[f];if(Object.keys(row).length)out.phases[k]=row;}
  out.counts={};for(const k of ['scanned','changed','skipped'])if(diagnosticNumber(p.counts?.[k])!==null)out.counts[k]=p.counts[k];
  if(diagnosticNumber(p.meta?.verifiedParts??p.verifiedParts)!==null)out.verifiedParts=p.meta?.verifiedParts??p.verifiedParts;
  if(['launch-handler-entered','launch-confirmed','confirmation-opened','confirmation-closed'].includes(e.subtype)&&SCI_REPORT.confirmationMode(p)!==undefined)out.confirmationMode=SCI_REPORT.confirmationMode(p);
  if(['launch-handler-entered','launch-confirmed'].includes(e.subtype)&&p.action==='speed'){out.action='speed';if(e.subtype==='launch-confirmed'&&typeof p.confirmationWallMs==='number'&&Number.isFinite(p.confirmationWallMs)&&p.confirmationWallMs>=0&&p.confirmationWallMs<=86400000)out.confirmationWallMs=p.confirmationWallMs;}
  return SCI_DIAG.compactResearch(p,out);
}
function researchRunTiming(events,row){
  if(!row.pageId||!Number.isFinite(row.endTs)||row.endTs<row.startTs)return null;
  const local=events.filter(e=>e.pageId===row.pageId&&eventTs(e)<=row.endTs).sort((a,b)=>eventTs(a)-eventTs(b));
  const within=local.filter(e=>eventTs(e)>=row.startTs);
  const phases=within.filter(e=>e.type==='performance'&&e.subtype==='research-export-phase');
  const lastPhase=label=>phases.filter(e=>e.phase===label).at(-1)?.ts??null;
  const lastRetrieval=within.filter(e=>e.type==='qol'&&e.feature==='research-export'&&e.subtype==='phase-outlier'&&['retrieve-history','retrieve-character-metadata','retrieve-native-memories','retrieve-linked-lorebook'].includes(e.operation||e.payload?.operation)).at(-1)?.ts??null;
  const processing=lastPhase('conversation-processing'),save=lastPhase('archive-save-verify'),finished=phases.find(e=>e.phase==='finished')?.ts??null;
  const durationAfter=t=>t===null?null:row.endTs-t;
  const changes=local.filter(e=>e.type==='lifecycle'&&e.subtype==='visibility-change'&&['hidden','visible'].includes(e.visibilityState||e.interaction?.visibilityState));
  const after=processing??lastRetrieval;
  let hiddenMs=0,visibleMs=0,unknownMs=0,lastVisible=null;
  if(after!==null){let state=changes.filter(e=>eventTs(e)<=after).at(-1);let vis=state?(state.visibilityState||state.interaction?.visibilityState):null, cursor=after;
    const add=ms=>{if(vis==='hidden')hiddenMs+=ms;else if(vis==='visible')visibleMs+=ms;else unknownMs+=ms;};
    for(const e of changes){const ts=eventTs(e);if(ts<=after)continue;add(ts-cursor);cursor=ts;vis=e.visibilityState||e.interaction?.visibilityState;if(vis==='visible')lastVisible=ts;}
    add(row.endTs-cursor);
  }
  return {lastRetrievalOutlierTs:lastRetrieval,lastConversationProcessingTs:processing,lastArchiveSaveVerifyTs:save,firstFinishedProgressTs:finished,lastVisibleTransitionTs:lastVisible,afterLastRetrievalOutlierMs:durationAfter(lastRetrieval),afterLastConversationProcessingMs:durationAfter(processing),afterArchiveSaveVerifyMs:durationAfter(save),afterFirstFinishedProgressMs:durationAfter(finished),afterLastVisibleTransitionMs:durationAfter(lastVisible),visibilityIntervalStartTs:after,observedHiddenStateMs:after===null?null:hiddenMs,observedVisibleStateMs:after===null?null:visibleMs,unknownVisibilityMs:after===null?null:unknownMs,note:'Last retained outlier/progress observations are not retrieval completion timestamps. Finished progress is not a terminal operation receipt. Visibility intervals use last observed state, not measured suspension or CPU time; gaps and concurrent runs can limit association.'};
}
// New QoL phase boundaries support messages-only exports even when no normal
// operation-start/end marker is emitted. Work exclusively with bounded fields.
function addStructuredResearchRuns(events,runs,criticalEvidence,normalEvidence){
  const pages=new Map(),seen=new Set();
  for(const e of events){
    if(!e.pageId||e.type!=='qol'||e.feature!=='research-export'||!['phase-boundary','phase-outlier','visibility-transition'].includes(e.subtype))continue;
    const p=compactResearchRunPayload(e), ts=eventTs(e);
    if(!ts)continue;
    if(e.subtype!=='phase-outlier'&&!p.phase)continue;
    const op=e.operation||e.payload?.operation||null;
    const key=JSON.stringify([e.pageId,e.tabId??null,SCI_DIAG.traceGroup(e),e.subtype,ts,e.traceSeq??null,op,p.phase,p.partNumber,p.verifiedParts,p.conversations,p.outcome,p.bytes]);
    if(seen.has(key))continue;seen.add(key);
    const row={ts,subtype:e.subtype,operation:op,tabId:e.tabId,session:SCI_DIAG.traceGroup(e),traceSeq:e.traceSeq,eventId:Number.isSafeInteger(e.id)&&e.id>0?e.id:null,...p};
    const a=pages.get(e.pageId)||[];a.push(row);pages.set(e.pageId,a);
    if(e.subtype==='phase-boundary'&&p.phase==='speed-startup')runs.push({pageId:e.pageId,startTs:ts,endTs:null,kind:'speed',mode:'messages-only-speed',outcome:'terminal-not-observed',startup:null,completion:null,_qolSession:row.session,_speedTabId:e.tabId});
  }
  for(const a of pages.values())a.sort((a,b)=>a.ts-b.ts);
  runs.sort((a,b)=>a.startTs-b.startTs);
  const grouped=new Map();for(const r of runs){const a=grouped.get(r.pageId)||[];a.push(r);grouped.set(r.pageId,a);}
  // Bound Speed terminal association by the next observed export start. A new
  // start never proves that the earlier run ended. Missing receipts stay unknown.
  for(const a of grouped.values())for(let i=0;i<a.length;i++){
    const r=a[i],next=a[i+1]?.startTs??Infinity;
    if(r.kind==='normal'){
      // Normal's operation-end and ordinary phase boundary precede cleanup and
      // its critical terminal. Use occurrence time rather than delivery order.
      // Do not manufacture a run for a terminal with no observed start.
      const scope=e=>e.pageId===r.pageId&&eventTs(e)>=r.startTs&&eventTs(e)<next&&(!r._normalSession||r._normalSession===SCI_DIAG.traceGroup(e));
      const boundaries=(pages.get(r.pageId)||[]).filter(e=>e.ts>=r.startTs&&e.ts<next&&(!r._normalSession||r._normalSession===e.session)&&e.subtype==='phase-boundary');
      const terminals=boundaries.filter(e=>e.phase==='terminal-completion');
      const starts=boundaries.filter(e=>e.phase==='startup'||e.phase==='speed-startup');
      const rows=normalEvidence.rows.filter(({e,p})=>scope(e)&&p.mode!=='speed');
      const markers=rows.filter(x=>x.e.subtype==='normal-terminal-completion');
      const conflicts=normalEvidence.conflictingRows.filter(({e})=>scope(e));
      const c=markers.length===1?markers[0]:null,t=terminals.length===1?terminals[0]:null;
      if(!rows.length&&!conflicts.length)continue;
      const originalEnd=r.endTs,originalCompletion=r.completion;
      r._originalNormalEnd={endTs:originalEnd,completion:originalCompletion,outcome:r.outcome};
      const mismatch=(a,b)=>a!=null&&b!=null&&a!==b;
      const otherStartup=starts.some(x=>x.phase!=='startup'||(x.ts!==r.startTs&&!(Number.isSafeInteger(r._normalStartSeq)&&x.traceSeq===r._normalStartSeq+1)));
      const ambiguous=starts.length>1||otherStartup||terminals.length>1||markers.length>1||conflicts.some(x=>x.e.subtype==='normal-terminal-completion')||!!(c&&((t&&(eventTs(c.e)<t.ts||mismatch(c.p.outcome,t.outcome)||mismatch(c.p.verifiedParts,t.verifiedParts)))||(originalEnd!=null&&(eventTs(c.e)<originalEnd||mismatch(c.p.outcome,originalCompletion?.outcome??(r.outcome==='unknown'?null:r.outcome))||mismatch(c.p.verifiedParts,originalCompletion?.verifiedParts)))));
      if(ambiguous){r._normalAmbiguous=true;continue;}
      if(c?.p.outcome){
        r.endTs=eventTs(c.e);r.outcome=c.p.outcome;
        r.completion={...originalCompletion,...c.p,phases:{...originalCompletion?.phases,...c.p.phases},operationEndTs:originalEnd,terminalEvidence:originalEnd!=null?'qol-operation-end-and-normal-terminal-event':t?'qol-phase-boundary-and-normal-terminal-event':'qol-normal-terminal-event'};
        r._normalTerminalAccepted=true;
      }
      // Cleanup can follow operation-end. With no critical terminal, do not
      // extend a known run past its end on the basis of cleanup alone.
      r._criticalNormalRows=rows.filter(x=>eventTs(x.e)<=(r.endTs??Infinity));
      r._normalConflictParts=conflicts.filter(x=>x.e.subtype==='normal-part-verified').map(x=>x.p.partNumber).filter(n=>Number.isSafeInteger(n)&&n>0);
      r._normalCleanupConflict=conflicts.some(x=>x.e.subtype==='normal-resource-cleanup');
      continue;
    }
    if(r.kind!=='speed')continue;
    const boundary=(pages.get(r.pageId)||[]).filter(e=>e.ts>=r.startTs&&e.ts<next&&(!Number.isSafeInteger(r._speedTabId)||!Number.isSafeInteger(e.tabId)||r._speedTabId===e.tabId)&&(!r._qolSession||r._qolSession===e.session)&&e.subtype==='phase-boundary');
    const terminals=boundary.filter(e=>e.phase==='terminal-completion');
    const matches=({e})=>e.pageId===r.pageId&&eventTs(e)>=r.startTs&&eventTs(e)<next&&(!r._qolSession||r._qolSession===SCI_DIAG.traceGroup(e));
    r._criticalSpeedRows=criticalEvidence.rows.filter(matches);
    const criticalTerminals=r._criticalSpeedRows.filter(x=>x.e.subtype==='speed-terminal-completion');
    const c=criticalTerminals.length===1?criticalTerminals[0]:null,t=terminals.length===1?terminals[0]:null;
    const conflict=criticalEvidence.conflictingRows.some(x=>matches(x)&&x.e.subtype==='speed-terminal-completion');
    if(conflict||terminals.length>1||criticalTerminals.length>1||(c&&t&&((eventTs(c.e)>t.ts)||(c.p.outcome&&t.outcome&&c.p.outcome!==t.outcome)||(c.p.verifiedParts!=null&&t.verifiedParts!=null&&c.p.verifiedParts!==t.verifiedParts))))r.terminalAmbiguous=true;
    else if(t||c?.p.outcome){
      r.endTs=t?.ts??eventTs(c.e);r.outcome=t?.outcome||c?.p.outcome||'unknown';
      r.completion={verifiedParts:t?.verifiedParts??c?.p.verifiedParts??null,reportedDurationMs:null,terminalEvidence:t&&c?'qol-phase-boundary-and-critical-event':t?'qol-phase-boundary':'qol-speed-terminal-event'};
    }
    // A matching receipt can arrive after the next attempt starts. Only its
    // original source time, bounded by an observed start, may close an attempt.
    r._criticalSpeedRows=r._criticalSpeedRows.filter(x=>eventTs(x.e)<=(r.endTs??Infinity));
  }
  for(const a of grouped.values())for(let i=0;i<a.length;i++){
    const r=a[i],next=a[i+1]?.startTs??Infinity;
    const overlaps=a.some(o=>o!==r&&o.startTs<=(r.endTs??Infinity)&&(o.endTs??Infinity)>=r.startTs);
    if(overlaps){r.structured={association:'ambiguous-overlapping-starts',note:'No phase or part metrics assigned across overlapping runs.'};
      // A terminal on an overlapping Speed scope is not uniquely attributable.
      if(r.kind==='speed'){r.endTs=null;r.completion=null;r.outcome='terminal-not-observed';}else if(r._normalTerminalAccepted&&r._originalNormalEnd)Object.assign(r,r._originalNormalEnd);continue;}
    if(r._normalAmbiguous){r.structured={association:'ambiguous-normal-critical-markers',note:'Conflicting or multiple normal run boundaries; critical evidence not attributed.'};continue;}
    if(r.terminalAmbiguous){r.structured={association:'ambiguous-terminal-markers',note:'Multiple terminal markers; no completion inferred.'};continue;}
    const group=r._qolSession||(r._criticalNormalRows?.length?r._normalSession:null);
    const within=(pages.get(r.pageId)||[]).filter(e=>e.ts>=r.startTs&&e.ts<next&&(!(r.kind==='speed'&&Number.isSafeInteger(r._speedTabId))||r._speedTabId===e.tabId)&&(!group||group===e.session)&&e.ts<=(r.endTs??Infinity));
    const boundaries=within.filter(e=>e.subtype==='phase-boundary');
    if(!boundaries.length&&!r._criticalNormalRows?.length)continue;
    const first=phase=>boundaries.find(e=>e.phase===phase)||null;
    const last=phase=>boundaries.filter(e=>e.phase===phase).at(-1)||null;
    const discovery=first('discovery-complete'), retrieval=first('retrieval-start'), terminal=last('terminal-completion');
    const discoveryOutliers=within.filter(e=>e.subtype==='phase-outlier'&&e.operation==='discover-conversations'&&(!retrieval||e.ts<=retrieval.ts));
    const discoveryReported=discoveryOutliers.length===1?discoveryOutliers[0]:null;
    const counts=boundaries.filter(e=>e.phase==='verified-checkpoints-complete'&&Number.isSafeInteger(e.conversations));
    const cumulative=r.kind==='speed'?counts.filter(e=>Number.isSafeInteger(e.verifiedParts)):[];
    const lastCount=cumulative.at(-1)||null, intervals=[];let counterRegressions=0;
    for(let j=1;j<cumulative.length;j++){
      const a=cumulative[j-1],b=cumulative[j],delta=b.conversations-a.conversations,ms=b.ts-a.ts;
      if(delta<0||b.verifiedParts<a.verifiedParts){counterRegressions++;continue;}
      if(delta>0&&ms>0&&b.verifiedParts>a.verifiedParts)intervals.push({fromTs:a.ts,toTs:b.ts,additionalReportedVerifiedConversations:delta,elapsedMs:ms,conversationsPerMinute:delta*60000/ms});
    }
    const byPart=new Map();
    for(const b of boundaries){if(!Number.isSafeInteger(b.partNumber)||b.partNumber<1)continue;
      const part=byPart.get(b.partNumber)||{partNumber:b.partNumber,assemblyStartTs:null,assemblyCompleteTs:null,downloadStartTs:null,downloadVerifiedTs:null,verifiedBytes:null,verificationMarkers:0,checkpointCompleteTs:null};
      if(b.phase==='archive-assembly-start')part.assemblyStartTs=b.ts;
      if(b.phase==='archive-assembly-complete')part.assemblyCompleteTs=b.ts;
      if(b.phase==='download-verification-start')part.downloadStartTs=b.ts;
      if(b.phase==='download-verified'){part.verificationMarkers++;part.downloadVerifiedTs=b.ts;part.verifiedBytes=b.bytes??null;}
      if(b.phase==='verified-checkpoints-complete')part.checkpointCompleteTs=b.ts;
      byPart.set(b.partNumber,part);
    }
    const parts=[...byPart.values()].sort((a,b)=>a.partNumber-b.partNumber);
    for(const p of parts){p.downloadVerificationMs=p.verificationMarkers===1&&p.downloadStartTs!==null&&p.downloadVerifiedTs>=p.downloadStartTs?p.downloadVerifiedTs-p.downloadStartTs:null;}
    const unique=parts.filter(p=>p.verificationMarkers===1), ambiguousParts=parts.filter(p=>p.verificationMarkers>1).length;
    const pacing=r.completion?.phases||{};
    const complete=last('retrieval-loop-complete'), localComplete=last('local-export-complete');
    const phases={};for(const b of boundaries){const v=phases[b.phase]||{firstTs:b.ts,lastTs:b.ts,count:0};v.lastTs=b.ts;v.count++;phases[b.phase]=v;}
    const failures=within.filter(e=>e.subtype==='phase-outlier'&&['failed','cancelled','aborted','stopped','interrupted'].includes(e.outcome));
    const safeFailures=new Set(['discover-conversations','retrieve-history','retrieve-character-metadata','retrieve-native-memories','retrieve-linked-lorebook','assemble-and-verify-zip','githubStagingTotal']);
    r.structured={association:'unique-document-run-window',boundaryCount:boundaries.length,phases,
      discoveryReportedMs:discoveryReported?.durationMs??r.startup?.phases?.discovery?.wallMs??null,discoveryOutcome:discoveryReported?.outcome??null,
      discoveryBoundaryElapsedMs:discovery?discovery.ts-r.startTs:null,selectedConversations:discovery?.conversations??retrieval?.conversations??r.startup?.selectedConversations??null,
      retrievalStartTs:retrieval?.ts??null,retrievalCompleteTs:complete?.ts??null,localExportCompleteTs:localComplete?.ts??null,terminalBoundaryTs:terminal?.ts??null,
      retrievalToTerminalMs:complete&&terminal&&terminal.ts>=complete.ts?terminal.ts-complete.ts:null,
      retrievalToLocalCompletionMs:complete&&localComplete&&localComplete.ts>=complete.ts?localComplete.ts-complete.ts:null,
      lastObservedBoundaryTs:boundaries.at(-1)?.ts??null,elapsedThroughLastBoundaryMs:boundaries.length?boundaries.at(-1).ts-r.startTs:null,
      reportedVerifiedConversations:lastCount?.conversations??null,reportedVerifiedParts:lastCount?.verifiedParts??terminal?.verifiedParts??(r.kind==='normal'&&r._normalTerminalAccepted?r.completion?.verifiedParts:null)??null,
      reportedMessages:lastCount?.messages??terminal?.messages??null,checkpointCounterRegressions:counterRegressions,
      observedVerificationIntervals:intervals.slice(-100),observedVerificationIntervalCount:intervals.length,
      partNumbersObserved:parts.length,uniquelyObservedVerifiedDownloads:unique.length,ambiguousPartNumbers:ambiguousParts,
      observedVerifiedDownloadBytes:unique.length&&unique.every(p=>p.verifiedBytes!==null)?unique.reduce((n,p)=>n+p.verifiedBytes,0):null,parts:parts.slice(-100),
      nativePacingRequestedMs:pacing.nativePacingRequested?.wallMs??null,nativePacingActualMs:pacing.nativePacingActual?.wallMs??null,
      reportedFailureOutliers:failures.length,recentFailureOutliers:failures.slice(-20).map(e=>({ts:e.ts,eventId:e.eventId,traceSeq:e.traceSeq??null,operation:safeFailures.has(e.operation)?e.operation:'other-or-unreported',outcome:e.outcome,durationMs:e.durationMs??null,failureClass:e.failureClass??null,responseStatus:e.responseStatus??null,retryCount:e.retryCount??null,observedStructure:e.observedStructure??null,willRetry:e.willRetry??null})),
      note:'Phase and part evidence is QoL-reported, not independent ZIP validation. Speed checkpoint counts may include resumed work; interval rates use differences between observed checkpoints only. Download verification does not imply checkpoint persistence or whole-run completion. Missing metrics are unknown. Wall times may overlap.'};
    if(r.kind==='normal'){
      const configuration=within.filter(x=>x.subtype==='phase-boundary'&&x.phase==='normal-run-configuration');
      const critical=r._criticalNormalRows||[],commits=critical.filter(x=>x.e.subtype==='normal-part-verified'),cleanups=critical.filter(x=>x.e.subtype==='normal-resource-cleanup');
      const groups=new Map();for(const c of commits){const n=c.p.partNumber;if(!Number.isSafeInteger(n)||n<1)continue;const a=groups.get(n)||[];a.push(c);groups.set(n,a);}
      const conflictParts=new Set(r._normalConflictParts||[]);for(const [n,a] of groups)if(a.length!==1)conflictParts.add(n);
      const partCommits=[...groups].filter(([n])=>!conflictParts.has(n)).map(([,a])=>({ts:eventTs(a[0].e),...a[0].p}));
      const terminalMarker=r._normalTerminalAccepted?critical.find(x=>x.e.subtype==='normal-terminal-completion'):null;
      const cleanupCandidate=cleanups.length===1?cleanups[0]:null;
      const cleanupMismatch=!!(cleanupCandidate&&terminalMarker&&((cleanupCandidate.p.outcome!=null&&cleanupCandidate.p.outcome!==terminalMarker.p.outcome)||(cleanupCandidate.p.verifiedParts!=null&&terminalMarker.p.verifiedParts!=null&&cleanupCandidate.p.verifiedParts!==terminalMarker.p.verifiedParts)));
      const cleanupAmbiguous=cleanups.length>1||!!r._normalCleanupConflict||cleanupMismatch;
      const cleanup=cleanupCandidate&&!cleanupAmbiguous?{ts:eventTs(cleanupCandidate.e),...cleanupCandidate.p}:null;
      r.structured.normalDetails={configuration:configuration.length===1?configuration[0]:null,criticalDelivery:SCI_DIAG.criticalDelivery(critical),partCommitMarkers:commits.length,uniquelyObservedPartCommits:partCommits.length,ambiguousCommitParts:conflictParts.size,partCommits:partCommits.slice(-100),cleanup,cleanupAmbiguous,terminalMarker:terminalMarker?{ts:eventTs(terminalMarker.e),...terminalMarker.p}:null,reportedPartsThisAttempt:terminalMarker?.p.verifiedParts??null,processedConversations:terminalMarker?.p.conversations??null,selectedConversations:terminalMarker?.p.selected??null,historicalRetentionFailures:terminalMarker?.p.historicalRetentionFailures??null,note:'Normal part messagesRead and memoriesRead are running totals, not per-part counts. A part commit is distinct from download evidence; processed conversations are not necessarily verified. Database released means the exporter reference was released, not measured memory reclamation.'};
    }
  }
}
function buildStructuredResearchTerminalCoverage(runs){
  const blank=()=>({runs:0,matched:0,conflictingOrAmbiguous:0,notObserved:0,completedWithoutMatched:0,phaseBoundaryObserved:0,completedWithoutPhaseBoundary:0,byOutcome:{}});
  const out={normal:blank(),speed:blank()};
  for(const r of runs){const row=out[r.kind];if(!row)continue;row.runs++;
    const normal=r.structured?.normalDetails,speed=r.structured?.speedDetails;
    const matched=r.kind==='normal'?!!normal?.terminalMarker:speed?.terminalMarker==='matched';
    const ambiguous=String(r.structured?.association||'').startsWith('ambiguous')||r.terminalAmbiguous===true||speed?.terminalMarker==='conflicting';
    const boundary=!ambiguous&&r.structured?.association==='unique-document-run-window'&&Number.isFinite(r.structured?.terminalBoundaryTs)&&r.structured.terminalBoundaryTs>=r.startTs&&(r.endTs==null||r.structured.terminalBoundaryTs<=r.endTs);
    if(matched&&!ambiguous)row.matched++;else if(ambiguous)row.conflictingOrAmbiguous++;else row.notObserved++;
    if(boundary)row.phaseBoundaryObserved++;
    const outcome=RESEARCH_OUTCOMES.has(r.outcome)||r.outcome==='terminal-not-observed'?r.outcome:'unknown';
    const o=row.byOutcome[outcome]||{runs:0,matched:0,conflictingOrAmbiguous:0,notObserved:0,phaseBoundaryObserved:0};o.runs++;
    o[ambiguous?'conflictingOrAmbiguous':matched?'matched':'notObserved']++;if(boundary)o.phaseBoundaryObserved++;row.byOutcome[outcome]=o;
    if(['completed','success'].includes(r.outcome)){if(!matched||ambiguous)row.completedWithoutMatched++;if(!boundary)row.completedWithoutPhaseBoundary++;}
  }
  return out;
}
function buildResearchRunDiagnostics(events) {
  const runs=[], active=new Map(), seen=new Set();let unmatchedStartup=0,unmatchedEnd=0;
  for(const e of events){if(e.type!=='qol'||e.feature!=='research-export'||!['operation-start','startup-ready','operation-end'].includes(e.subtype))continue;
    const raw=e.payload||{}, p=compactResearchRunPayload(e), op=e.operationId||p.id, ts=eventTs(e);
    if((e.operation||raw.operation)!=='run-resumable-archive')continue;
    if(!e.pageId)continue;
    const dedup=JSON.stringify([e.pageId,SCI_DIAG.traceGroup(e),e.subtype,op||null,ts]);if(seen.has(dedup))continue;seen.add(dedup);
    const key=JSON.stringify([e.pageId,op,SCI_DIAG.traceGroup(e)]);
    if(e.subtype==='operation-start'){if(!op||active.has(key))continue;const row={pageId:e.pageId,startTs:ts,endTs:null,kind:'normal',mode:p.reason||'unknown',outcome:'terminal-not-observed',startup:null,completion:null,_normalSession:SCI_DIAG.traceGroup(e),_normalStartSeq:e.traceSeq};runs.push(row);active.set(key,row);}
    else if(e.subtype==='startup-ready'){const candidates=[...active.entries()].filter(([k,v])=>JSON.parse(k)[0]===e.pageId&&(!v._normalSession||v._normalSession===SCI_DIAG.traceGroup(e))&&!v.startup&&v.startTs<=ts);if(candidates.length!==1){unmatchedStartup++;continue;}candidates[0][1].startup={ts,...p};}
    else {const row=active.get(key);if(!row){unmatchedEnd++;continue;}row.endTs=ts;row.outcome=p.outcome||(['completed','failed','cancelled','aborted','paused','success'].includes(e.outcome)?e.outcome:'unknown');row.completion={durationMs:diagnosticNumber(e.durationMs),...p};active.delete(key);}
  }
  const critical=SCI_DIAG.criticalSpeedEvidence(events,compactResearchRunPayload);
  const normalCritical=SCI_DIAG.criticalSpeedEvidence(events,compactResearchRunPayload,SCI_DIAG.isCriticalNormal);
  addStructuredResearchRuns(events,runs,critical,normalCritical);
  SCI_DIAG.enrichResearch(events,runs,compactResearchRunPayload);
  const associated=new Set(runs.filter(r=>r.structured?.association==='unique-document-run-window').flatMap(r=>r._criticalSpeedRows||[]));
  const criticalDelivery={...SCI_DIAG.criticalDelivery(critical.rows),duplicateCopies:critical.duplicates,conflictingIdentities:critical.conflictingIdentities,unassociatedMarkers:critical.rows.length-associated.size+critical.unscoped};
  const normalAssociated=new Set(runs.filter(r=>r.structured?.association==='unique-document-run-window').flatMap(r=>r._criticalNormalRows||[]));
  const normalCriticalDelivery={...SCI_DIAG.criticalDelivery(normalCritical.rows),duplicateCopies:normalCritical.duplicates,conflictingIdentities:normalCritical.conflictingIdentities,unassociatedMarkers:normalCritical.rows.length-normalAssociated.size+normalCritical.unscoped};
  for(const r of runs){for(const k of ['_criticalSpeedRows','_qolSession','_speedTabId','_criticalNormalRows','_normalSession','_normalStartSeq','_normalAmbiguous','_normalTerminalAccepted','_normalConflictParts','_normalCleanupConflict','_originalNormalEnd'])delete r[k];}
  const outcomes={},byKind={normal:0,speed:0};for(const r of runs){outcomes[r.outcome]=(outcomes[r.outcome]||0)+1;byKind[r.kind]++;}
  const structuredTerminalCoverage=buildStructuredResearchTerminalCoverage(runs);
  const nonCompletedRuns=runs.filter(r=>!['completed','success'].includes(r.outcome)).map(r=>{
    const x=r.structured||{},phases=Object.entries(x.phases||{}).filter(([k,v])=>RESEARCH_BOUNDARY_PHASES.has(k)&&Number.isFinite(v.lastTs)).sort((a,b)=>b[1].lastTs-a[1].lastTs);
    return {kind:r.kind,outcome:r.outcome,startTs:r.startTs,endTs:r.endTs,association:x.association??null,lastObservedPhase:phases[0]?.[0]??null,lastObservedPhaseTs:phases[0]?.[1].lastTs??null,reportedFailureOutliers:x.reportedFailureOutliers??null,recentFailureOutliers:x.recentFailureOutliers??[],speedFailureEvidence:x.speedFailureEvidence??null,reportedVerifiedParts:x.reportedVerifiedParts??null,reportedVerifiedConversations:x.reportedVerifiedConversations??null,note:'Last observed phase is not a proven failure cause; unobserved terminal is not a failure.'};
  });
  for(const r of runs.slice(-20)){
    const overlaps=runs.some(o=>o!==r&&o.pageId===r.pageId&&o.startTs<=(r.endTs??Infinity)&&(o.endTs??Infinity)>=r.startTs);
    r.timing=overlaps?{note:'Overlapping runs on the same document; phase association unavailable.'}:researchRunTiming(events,r);
  }
  return {runs:runs.length,byKind,outcomes,retainedSpeedFailures:SCI_DIAG.retainedSpeedFailures(events,compactResearchRunPayload),structuredTerminalCoverage,nonCompletedRunCount:nonCompletedRuns.length,recentNonCompletedRuns:nonCompletedRuns.slice(-20),unmatchedStartup,unmatchedEnd,criticalDelivery,normalCriticalDelivery,recent:runs.slice(-20),note:'QoL-reported wall times may overlap and include network/storage waits. A missing terminal marker is not proof of interruption or failure. Cache reuse counts require explicit telemetry or archive manifest evidence; faster discovery alone does not establish a cache hit.'};
}
function buildDislikeFailureDiagnostics(events) {
  const workers=[], posts=new Map(), failures=[], seen=new Set(), reasons={};
  for(const e of events){if(e.type==='lifecycle'&&e.subtype==='page-start'&&e.pageId&&isQuickDislikePageUrl(e.pageUrl||e.url||e.href))workers.push({pageId:e.pageId,ts:eventTs(e)});
    if(e.type==='network'&&e.browserObserver===true&&e.subtype==='browser-rating-response'&&String(e.method).toUpperCase()==='POST'&&e.pageId){const list=posts.get(e.pageId)||[];list.push({ts:eventTs(e),status:e.status});posts.set(e.pageId,list);}
    if(e.type!=='qol'||e.feature!=='quick-dislike'||e.subtype!=='quickdislikefailed')continue;
    const p=e.payload||{}, ts=eventTs(e), key=JSON.stringify([e.pageId,p.backgroundSeq??e.traceSeq??null,p.backgroundTs??ts]);if(seen.has(key))continue;seen.add(key);
    const status=p.status??e.status;const reason=['rating-button-not-found','rating-timeout','rating-request-failed','unavailable','timeout'].includes(status)?status:'other-or-unreported';
    const elapsedMs=diagnosticNumber(p.elapsedMs);reasons[reason]=(reasons[reason]||0)+1;failures.push({ts,reason,elapsedMs});
  }
  workers.sort((a,b)=>a.ts-b.ts);let uniqueWorkerCandidates=0,ambiguousWorkerCandidates=0,noWorkerCandidate=0,matchedWithoutObservedPost=0,matchedWithObservedPost=0;
  for(const f of failures){const start=f.elapsedMs===null?null:f.ts-f.elapsedMs;const candidates=start===null?[]:workers.filter(w=>w.ts>=start-1000&&w.ts<=f.ts);if(candidates.length!==1){f.workerCorrelation=candidates.length?'ambiguous':'not-observed';if(candidates.length)ambiguousWorkerCandidates++;else noWorkerCandidate++;continue;}
    uniqueWorkerCandidates++;const w=candidates[0], rows=(posts.get(w.pageId)||[]).filter(p=>p.ts>=w.ts&&p.ts<=f.ts);f.workerCorrelation='unique-temporal-candidate';f.observedRatingPosts=rows.length;f.observedRating2xx=rows.filter(p=>p.status>=200&&p.status<300).length;if(rows.length)matchedWithObservedPost++;else matchedWithoutObservedPost++;
  }
  return {reportedFailures:failures.length,byReason:reasons,controlDiscoveryFailures:reasons['rating-button-not-found']||0,uniqueWorkerCandidates,ambiguousWorkerCandidates,noWorkerCandidate,matchedWithoutObservedPost,matchedWithObservedPost,recent:failures.slice(-30),note:'Explicit QoL failure reports are independent of HTTP failures. Worker linkage is temporal only, not bot identity; missing observed POST is not proof that no request occurred.'};
}
function buildQuotaCountComparison(witnesses) {
  const scopes=new Map();let samples=0,divergentSamples=0,flatOrFallingWhileCycleIncreases=0;
  for(const w of witnesses){if(w.subtype!=='quota-state-observed')continue;const s=w.quotaState||{};if(!w.pageId||!s.cycleRef||!Number.isInteger(s.observed24hCount)||!Number.isInteger(s.estimatedCycleCount))continue;
    const key=JSON.stringify([w.pageId,s.tier,s.cycleRef]), prior=scopes.get(key), row={ts:w.ts,rolling24h:s.observed24hCount,estimatedCycle:s.estimatedCycleCount,retainedGenerations:s.retainedGenerationCount??null,coverage:s.coverage??null};samples++;if(row.rolling24h!==row.estimatedCycle)divergentSamples++;
    if(prior&&row.ts>prior.ts&&row.estimatedCycle>prior.estimatedCycle&&row.rolling24h<=prior.rolling24h)flatOrFallingWhileCycleIncreases++;
    if(!prior||row.ts>=prior.ts)scopes.set(key,row);
  }
  return {samples,divergentSamples,flatOrFallingWhileCycleIncreases,recent:[...scopes.values()].sort((a,b)=>a.ts-b.ts).slice(-20),note:'Both values are QoL estimates, not server quota. A flat or falling rolling count can coexist with increasing cycle usage; these observations alone do not prove storage failure.'};
}

function buildResearchExportDiagnostics(events) {
  const pages = new Map();
  const entry = e => {
    const id = e.pageId || '(unknown)';
    if (!pages.has(id)) pages.set(id, {pageId:id,progressMutations:0,
      sampledDomBatches:0,phaseMarkers:0,phases:[],longTasks:0,longTaskMs:0,
      worstLongTaskMs:0,severeLongTasks:0,topFreezes:[]});
    return pages.get(id);
  };
  for (const e of events) {
    if (!isResearchExportEvent(e)) continue;
    const row = entry(e);
    if (e.type === 'dom' && e.subtype === 'mutation-batch') {
      row.sampledDomBatches++;
      row.progressMutations += Number(e.stats?.researchStatusMutations)||0;
      // Legacy recordings: topPatterns is a bounded, incomplete sample.
      if (!e.stats?.researchStatusMutations) {
        const legacy = (e.stats?.topPatterns || []).filter(p => /(?:^|\W)pre(?:\W|$).*children/i.test(String(p.value||p.pattern||'')));
        row.legacyProgressPatternSamples = (row.legacyProgressPatternSamples||0) + legacy.reduce((n,p)=>n+(Number(p.count)||0),0);
      }
    }
    if (e.type==='performance' && e.subtype==='research-export-phase') {
      row.phaseMarkers++;
      if (row.phases.length < 40) row.phases.push({ts:eventTs(e),phase:e.phase||'unknown'});
    }
    if (e.type==='performance' && e.subtype==='long-task') {
      const ms = Number(e.durationMs)||0;
      row.longTasks++;row.longTaskMs+=ms;row.worstLongTaskMs=Math.max(row.worstLongTaskMs,ms);
      if (ms>=1000)row.severeLongTasks++;
      if (ms>=500) {
        row.topFreezes.push({ts:eventTs(e),durationMs:ms,phase:e.researchExport?.phase||'not-observed',
          phaseObservedAt:e.researchExport?.phaseObservedAt||null,
          source:'longtask-with-last-observed-progress-phase'});
        row.topFreezes.sort((a,b)=>b.durationMs-a.durationMs);
        if(row.topFreezes.length>8) row.topFreezes.length=8;
      }
    }
  }
  const result=[...pages.values()].map(r=>({...r,longTaskMs:Math.round(r.longTaskMs*10)/10}));
  result.sort((a,b)=>b.worstLongTaskMs-a.worstLongTaskMs);
  return {runDiagnostics:buildResearchRunDiagnostics(events),pages:result.length,progressMutations:result.reduce((n,r)=>n+r.progressMutations,0),
    legacyProgressPatternSamples:result.reduce((n,r)=>n+(r.legacyProgressPatternSamples||0),0),
    longTasks:result.reduce((n,r)=>n+r.longTasks,0),
    severeLongTasks:result.reduce((n,r)=>n+r.severeLongTasks,0),
    worstLongTaskMs:result[0]?.worstLongTaskMs||0,top:result.slice(0,8),
    phaseAttribution:'Last observed progress phase is a temporal clue, not proof of where CPU time was spent. No QoL phase timings are measured without explicit telemetry.',
    coverage:'DOM counts include processed samples only; legacy PRE-pattern samples are not exact and are reported separately.'};
}

function buildSummary(events, captureBounds = null) {
  const netResponses = events.filter(e => e.type === 'network' && /response$/.test(e.subtype || ''));
  const allErrors = events.filter(e => e.type === 'error' || (e.type === 'network' && e.status >= 400));
  const trackerNoiseErrors = allErrors.filter(e => e.type === 'error' && e.likelyNonCriticalTracker);
  const dailyMessageLimitEvents = allErrors.filter(isKnownDailyMessageLimitEvent);
  const errors = allErrors.filter(e => !(e.type === 'error' && e.likelyNonCriticalTracker) && !isKnownDailyMessageLimitEvent(e));
  const slow = netResponses.filter(e => (e.durationMs || 0) >= 1000);
  // Canonical Long Task set: every stored PerformanceObserver long-task event.
  // Earlier builds deduplicated by pageId/startTime/duration only in this headline
  // summary, which made it disagree with page/version diagnostics from the same
  // capture. Capture-time PerformanceObserver de-duplication already prevents
  // duplicate delivery, so summary-time dropping is both unnecessary and lossy.
  const longTasks = events.filter(e => e.type === 'performance' && e.subtype === 'long-task');
  const longAnimationFrames = events.filter(e => e.type === 'performance' && e.subtype === 'long-animation-frame');
  const loafScriptCounts = new Map();
  for (const e of longAnimationFrames) {
    for (const script of (e.scripts || [])) {
      const key = script.sourceURL || script.sourceKind || '(unknown script)';
      const x = loafScriptCounts.get(key) || { count: 0, totalMs: 0, sourceKind: script.sourceKind || 'unknown-mixed' };
      x.count++;
      x.totalMs += script.durationMs || 0;
      loafScriptCounts.set(key, x);
    }
  }
  const topLongAnimationFrameScripts = [...loafScriptCounts.entries()]
    .sort((a,b) => b[1].totalMs - a[1].totalMs)
    .slice(0, 8)
    .map(([source,x]) => ({ source, ...x, totalMs: Math.round(x.totalMs * 10) / 10 }));
  const thirdParty = events.filter(e => e.type === 'performance' && e.subtype === 'resource' && e.thirdParty);
  const mainResourceSummaryEvents = events.filter(e => e.type === 'performance' && e.subtype === 'resource-summary');
  const individualMainResources = events.filter(e => e.type === 'performance' && e.subtype === 'resource' && !e.workerRole);
  const mainResourceTiming = {
    summaryEvents: mainResourceSummaryEvents.length,
    aggregateTimingObservations: mainResourceSummaryEvents.reduce((n, e) => n + (Number(e.requests) || 0), 0),
    individualTimingObservations: individualMainResources.length,
    apiTimingObservations: mainResourceSummaryEvents.filter(e => e.category === 'api-timing').reduce((n, e) => n + (Number(e.requests) || 0), 0),
    staticTimingObservations: mainResourceSummaryEvents.filter(e => e.category === 'static-or-app').reduce((n, e) => n + (Number(e.requests) || 0), 0),
    thirdPartyTimingObservations: mainResourceSummaryEvents.filter(e => e.thirdParty === true).reduce((n, e) => n + (Number(e.requests) || 0), 0),
    note:'Aggregated Resource Timing observations are not unique HTTP requests. Individual slow outliers are stored separately, and fetch/XHR status events may describe the same requests.'
  };
  const workerResourceSummaryEvents = events.filter(e => e.type === 'performance' && e.subtype === 'worker-resource-summary');
  const workerResourceGroups = new Map();
  for (const e of workerResourceSummaryEvents) {
    const key = `${e.workerRole || 'worker'}|${e.endpointGroup || 'endpoint'}`;
    const x = workerResourceGroups.get(key) || { workerRole:e.workerRole||'worker', endpointGroup:e.endpointGroup||'endpoint', requests:0, totalDurationMs:0, maxDurationMs:0, over500ms:0, over1000ms:0 };
    x.requests += Number(e.requests)||0; x.totalDurationMs += Number(e.totalDurationMs)||0; x.maxDurationMs = Math.max(x.maxDurationMs, Number(e.maxDurationMs)||0); x.over500ms += Number(e.over500ms)||0; x.over1000ms += Number(e.over1000ms)||0;
    workerResourceGroups.set(key,x);
  }
  const staticWorkerEndpoint = value => /(?:^spicychat\.ai\/(?:assets|cdn-cgi|app-shell|media)\/|^spicychat-cdn-or-other-api\/|^google-fonts\/|^third-party\/|^fonts\.(?:googleapis|gstatic)\.com\/|^static\.cloudflareinsights\.com\/|\/static-assets\/|\.(?:js|css|mjs|woff2?|ttf|png|jpe?g|webp|svg|gif)(?:$|\?))/i.test(String(value||''));
  const apiWorkerEndpoint = value => /(?:nd-api\.com|recombee\.com|\/api\/|\/v\d+\/|\/multi_search)/i.test(String(value||''));
  const workerResources = {
    summaryEvents: workerResourceSummaryEvents.length,
    requests: workerResourceSummaryEvents.reduce((n,e)=>n+(Number(e.requests)||0),0),
    staticAssetTimingObservations:workerResourceSummaryEvents.filter(e=>!apiWorkerEndpoint(e.endpointGroup)&&staticWorkerEndpoint(e.endpointGroup)).reduce((n,e)=>n+(Number(e.requests)||0),0),
    apiTimingObservations:workerResourceSummaryEvents.filter(e=>apiWorkerEndpoint(e.endpointGroup)).reduce((n,e)=>n+(Number(e.requests)||0),0),
    pagesWithSummary:new Set(workerResourceSummaryEvents.map(e=>e.pageId).filter(Boolean)).size,
    note:'These are Resource Timing observations, not unique network requests. API response events may describe the same work; counts must not be added.',
    top:[...workerResourceGroups.values()].map(x=>({...x,avgDurationMs:x.requests?Math.round(x.totalDurationMs/x.requests*10)/10:0,totalDurationMs:Math.round(x.totalDurationMs*10)/10,maxDurationMs:Math.round(x.maxDurationMs*10)/10})).sort((a,b)=>b.requests-a.requests||b.totalDurationMs-a.totalDurationMs).slice(0,10)
  };
  const storage = events.filter(e => e.type === 'storage');
  const nsfw = { true: 0, false: 0 };
  const models = new Set();
  for (const e of events) for (const s of (e.signals || [])) {
    if (/is_nsfw$/i.test(s.path)) nsfw[String(!!s.value)]++;
    if (/(inference_model|engine|provider|\.model)$/i.test(s.path) && typeof s.value === 'string') models.add(s.value);
  }

  const domainBytes = {};
  for (const e of thirdParty) {
    let h = '';
    try { h = new URL(e.name).host; } catch (_) { continue; }
    domainBytes[h] = (domainBytes[h] || 0) + (e.transferSize || e.encodedBodySize || 0);
  }
  const topThirdParty = Object.entries(domainBytes).sort((a,b)=>b[1]-a[1]).slice(0,8);

  const endpointStats = {};
  for (const e of netResponses) {
    const label = endpointLabel(e) || '(unknown)';
    const x = endpointStats[label] ||= { count: 0, errors: 0, totalMs: 0, maxMs: 0, chars: 0 };
    x.count++; x.errors += e.status >= 400 ? 1 : 0; x.totalMs += e.durationMs || 0; x.maxMs = Math.max(x.maxMs, e.durationMs || 0); x.chars += e.responseChars || 0;
  }
  const topEndpoints = Object.entries(endpointStats).sort((a,b)=>b[1].count-a[1].count).slice(0,12).map(([endpoint,x])=>({ endpoint, ...x, avgMs: x.count ? Math.round((x.totalMs/x.count)*10)/10 : 0 }));

  const invalidToken401 = netResponses.filter(e => e.status === 401 && (e.authInvalidToken === true || e.errorCode === 'SC-001-6004' || e.body?.errorCode === 'SC-001-6004' || /invalid or expired token/i.test(JSON.stringify(e.body || ''))));
  const authStorms = [];
  let storm = [];
  for (const e of invalidToken401.slice().sort((a,b)=>a.ts-b.ts)) {
    if (!storm.length || e.ts - storm[storm.length-1].ts <= 5000) storm.push(e);
    else { if (storm.length >= 3) authStorms.push(storm); storm = [e]; }
  }
  if (storm.length >= 3) authStorms.push(storm);
  const authRefreshRaces = buildAuthRefreshRaceDiagnostics(events, invalidToken401);
  const pageRoleIndex = buildPageRoleIndex(events);
  const recommendationFeedback = buildRecommendationFeedbackDiagnostics(events, pageRoleIndex);
  const nativeCharacterRating = buildNativeCharacterRatingDiagnostics(events);
  const feedbackTransactionTimeline = {...buildFeedbackTransactionTimeline(events),qolDislikeFailures:buildDislikeFailureDiagnostics(events)};
  const apiEndpointInventory = buildApiEndpointInventory(events);
  const messageRemountPressure = buildMessageRemountPressure(events);
  const nativeMemoryProbe = buildNativeMemoryProbeDiagnostics(events);
  const messageBookmarkDiagnostics = buildMessageBookmarkDiagnostics(events);
  const pageStoragePressure = buildPageStoragePressureDiagnostics(events);
  const pageStartupSessions = buildPageStartupSessions(events);
  const pageStartupCost = buildPageStartupCostDiagnostics(events);
  const pageSessionComparison = buildPageSessionComparison(events);
  const lorebookOperations = buildLorebookOperationDiagnostics(events);
  const favoritesCoverage = buildFavoritesCoverageDiagnostics(events);
  const inspectorWorkerActivity = buildInspectorWorkerActivityDiagnostics(events,pageRoleIndex);
  const qolTraceAvailability = buildQolTraceAvailabilityDiagnostics(events);
  const rateLimits = buildRateLimitDiagnostics(events);
  const captureHealth = buildCaptureHealthDiagnostics(events);
  const captureConfidence = buildCoverageConfidenceDiagnostics(events,captureHealth);
  const performanceByContext = buildPerformanceContextDiagnostics(events,pageRoleIndex);
  const domRepetition = buildDomRepetitionDiagnostics(events);
  const severeFreezeTimeline = buildSevereFreezeTimeline(events,pageRoleIndex);
  const qolDislikeHelperLatency = buildQolDislikeHelperLatency(events);

  const statusZeroLikelyNavigation = netResponses.filter(e => e.status === 0 && /navigation|hidden|abort|unload/i.test(e.statusZeroHint || '')).length;

  // Connectivity episodes are based on browser online/offline lifecycle hints. They
  // are evidence of local connectivity changes, not by themselves proof that
  // SpicyChat was down. Duplicate events from multiple open tabs are collapsed.
  const connectivityRaw = events.filter(e => e.type === 'lifecycle' && /^(network-offline|network-online)$/.test(e.subtype || '')).slice().sort((a,b)=>a.ts-b.ts);
  const connectivityCollapsed = [];
  for (const e of connectivityRaw) {
    const kind = e.subtype === 'network-offline' ? 'offline' : 'online';
    const prev = connectivityCollapsed[connectivityCollapsed.length - 1];
    if (prev && prev.kind === kind && e.ts - prev.lastTs <= 5000) { prev.lastTs = e.ts; prev.count++; }
    else connectivityCollapsed.push({ kind, ts: e.ts, lastTs: e.ts, count: 1 });
  }
  const offlineWindows = [];
  let offlineStart = null;
  for (const x of connectivityCollapsed) {
    if (x.kind === 'offline') {
      if (offlineStart == null) offlineStart = x.ts;
    } else if (offlineStart != null) {
      offlineWindows.push({ startTs: offlineStart, endTs: x.ts, durationMs: Math.max(0, x.ts - offlineStart) });
      offlineStart = null;
    }
  }
  if (offlineStart != null) {
    const endTs = events.reduce((m,e)=>Math.max(m,e.ts||0), offlineStart);
    offlineWindows.push({ startTs: offlineStart, endTs, durationMs: Math.max(0, endTs - offlineStart), openEnded: true });
  }
  const firstPartyFailures = netResponses.filter(e => {
    if (!(e.status === 0 || e.status >= 400)) return false;
    try { const h = new URL(endpointUrl(e)).hostname; return /(^|\.)spicychat\.ai$|(^|\.)nd-api\.com$/.test(h); } catch (_) { return false; }
  });
  let firstPartyFailuresNearOutage = 0, reconnectPageStarts = 0;
  for (const w of offlineWindows) {
    firstPartyFailuresNearOutage += firstPartyFailures.filter(e => e.ts >= w.startTs - 30000 && e.ts <= w.endTs + 30000).length;
    reconnectPageStarts += events.filter(e => e.type === 'lifecycle' && e.subtype === 'page-start' && e.ts >= w.endTs && e.ts <= w.endTs + 60000).length;
  }
  const connectivitySummary = {
    events: connectivityRaw.length,
    offlineWindows: offlineWindows.length,
    totalOfflineMs: offlineWindows.reduce((n,w)=>n+w.durationMs,0),
    longestOfflineMs: offlineWindows.reduce((m,w)=>Math.max(m,w.durationMs),0),
    firstPartyFailuresNearOutage,
    reconnectPageStarts,
    windows: offlineWindows.slice(-10)
  };

  const requestBursts = [];
  const byEndpoint = {};
  for (const e of netResponses) (byEndpoint[endpointLabel(e) || '(unknown)'] ||= []).push(e);
  for (const [endpoint, list] of Object.entries(byEndpoint)) {
    const ordered = list.slice().sort((a,b)=>a.ts-b.ts);
    let cluster = [];
    const flush = () => {
      if (cluster.length >= 4) requestBursts.push({ endpoint, count: cluster.length, startTs: cluster[0].ts, endTs: cluster[cluster.length-1].ts, durationMs: cluster[cluster.length-1].ts-cluster[0].ts, statuses: [...new Set(cluster.map(x=>x.status))] });
      cluster = [];
    };
    for (const e of ordered) {
      if (!cluster.length || e.ts - cluster[cluster.length-1].ts <= 1200) cluster.push(e);
      else { flush(); cluster = [e]; }
    }
    flush();
  }
  requestBursts.sort((a,b)=>b.count-a.count || a.durationMs-b.durationMs);

  const storageCounts = {};
  for (const e of storage) {
    const key = e.key || '(none)';
    const writes = e.subtype?.includes('write-burst') ? (e.writes || 1) : (/-(set)$/.test(e.subtype || '') ? 1 : 0);
    if (!writes) continue;
    const x = storageCounts[key] ||= { writes: 0, events: 0, burstEvents: 0 };
    x.writes += writes; x.events++; if (e.subtype?.includes('write-burst')) x.burstEvents++;
  }
  const topStorageKeys = Object.entries(storageCounts).sort((a,b)=>b[1].writes-a[1].writes).slice(0,10).map(([key,x])=>({key,...x}));

  const routeLong = {};
  for (const e of longTasks) {
    let route = '(unknown)';
    try { route = new URL(e.pageUrl || e.url || '').pathname || '/'; } catch (_) {}
    const x = routeLong[route] ||= { count: 0, totalMs: 0, maxMs: 0 };
    x.count++; x.totalMs += e.durationMs || 0; x.maxMs = Math.max(x.maxMs, e.durationMs || 0);
  }
  const topLongTaskRoutes = Object.entries(routeLong).sort((a,b)=>b[1].totalMs-a[1].totalMs).slice(0,8).map(([route,x])=>({route,...x,totalMs:Math.round(x.totalMs*10)/10}));

  // Duplicate-response diagnostics are page/session aware. The same settings/profile
  // response once on five separate page starts is normal startup behavior; only
  // repeated identical responses inside the same page instance are candidates for
  // avoidable duplicate traffic. Aggregate those same-page bursts afterward so
  // endpoints such as /cms/banners still show how consistently they repeat.
  const duplicateSessionMap = {};
  for (const e of netResponses) {
    if (!e.responseFingerprint) continue;
    const pageKey = e.pageId || (Number.isInteger(e.tabId) ? `tab:${e.tabId}` : 'page:unknown');
    const endpoint = endpointLabel(e);
    const key = `${pageKey}|${endpoint}|${e.responseFingerprint}`;
    const size = e.responseChars || e.contentLength || 0;
    const x = duplicateSessionMap[key] ||= { pageKey, endpoint, fingerprint: e.responseFingerprint, count: 0, chars: 0, firstChars: size, totalMs: 0 };
    x.count++; x.chars += size; x.totalMs += e.durationMs || 0;
  }
  const duplicateAggregate = {};
  for (const x of Object.values(duplicateSessionMap)) {
    if (x.count < 2) continue;
    const key = `${x.endpoint}|${x.fingerprint}`;
    const a = duplicateAggregate[key] ||= { endpoint:x.endpoint, fingerprint:x.fingerprint, count:0, chars:0, totalMs:0, repeatedPages:0, avoidableResponses:0, approxAvoidableChars:0 };
    a.count += x.count;
    a.chars += x.chars;
    a.totalMs += x.totalMs;
    a.repeatedPages++;
    a.avoidableResponses += Math.max(0, x.count - 1);
    a.approxAvoidableChars += Math.max(0, x.chars - x.firstChars);
  }
  const duplicateResponses = Object.values(duplicateAggregate)
    .sort((a,b)=>b.avoidableResponses-a.avoidableResponses || b.approxAvoidableChars-a.approxAvoidableChars)
    .slice(0,20)
    .map(x => ({ ...x, avgMs: x.count ? Math.round((x.totalMs/x.count)*10)/10 : 0 }));
  const quickDislike = buildQuickDislikeCompatibilityDiagnostics(events, recommendationFeedback);
  const listingRefill = buildListingRefillDiagnostics(events);
  const generationRender = buildGenerationRenderDiagnostics(events);
  const recentPerformance = buildRecentPerformanceComparison(events);
  const pageHotspots = buildPageInstanceHotspots(events);
  const pagePressureGrowth = buildPagePressureGrowthDiagnostics(events);
  const autoLagSpikes = events.filter(e=>e.type==='performance'&&e.subtype==='auto-lag-spike');

  const requestById = new Map();
  for (const e of events) {
    if (!e?.requestId || e.type !== 'network') continue;
    if (/request$/.test(e.subtype || '') || e.requestCombined === true) requestById.set(e.requestId, e);
  }
  const chatGenerations = netResponses.filter(e => /(^|\/)chat$/.test(endpointLabel(e)) && String(e.method || '').toUpperCase() === 'POST' && e.status >= 200 && e.status < 300);
  const generationTimeline = chatGenerations.map(e => {
    const req = requestById.get(e.requestId);
    const findSignal = (obj, re) => (obj?.signals || []).find(s => re.test(s.path || ''))?.value;
    const reqBody = requestBodyOf(req);
    const settings = reqBody?.inference_settings || null;
    return {
      ts: e.ts, durationMs: e.durationMs || null,
      is_nsfw: findSignal(e, /\.is_nsfw$/i),
      engine: findSignal(e, /\.engine$/i) || null,
      model: reqBody?.inference_model || findSignal(req, /(inference_model|\.model)$/i) || findSignal(e, /(inference_model|\.model)$/i) || null,
      settings: settings ? { max_new_tokens: settings.max_new_tokens ?? null, temperature: settings.temperature ?? null, top_p: settings.top_p ?? null, top_k: settings.top_k ?? null } : null,
      requestId: e.requestId || null
    };
  });
  let generationNsfwTrue = 0, generationNsfwFalse = 0, generationClassifierFlips = 0, prevClass;
  for (const g of generationTimeline) {
    if (g.is_nsfw === true) generationNsfwTrue++;
    if (g.is_nsfw === false) generationNsfwFalse++;
    if (typeof g.is_nsfw === 'boolean') { if (typeof prevClass === 'boolean' && prevClass !== g.is_nsfw) generationClassifierFlips++; prevClass = g.is_nsfw; }
  }

  const markerWindows = events.filter(e => e.type === 'marker').map(m => {
    const beforeMs = m.captureWindow?.beforeMs ?? 90000, afterMs = m.captureWindow?.afterMs ?? 30000;
    const win = events.filter(e => e !== m && e.ts >= m.ts - beforeMs && e.ts <= m.ts + afterMs);
    const nw = win.filter(e => e.type === 'network' && /response$/.test(e.subtype || ''));
    const gens = nw.filter(e => /(^|\/)chat$/.test(endpointLabel(e)) && String(e.method || '').toUpperCase() === 'POST');
    const classifierSequence = gens.map(g => (g.signals || []).find(s => /\.is_nsfw$/i.test(s.path || ''))?.value).filter(v => typeof v === 'boolean');
    const followups = events.filter(e => e.type === 'marker-context' && e.relatedMarkerTs === m.ts);
    return { markerId: m.id, subtype: m.subtype, label: m.label, ts: m.ts, url: m.url, beforeMs, afterMs, events: win.length, networkResponses: nw.length, errors: win.filter(e => ((e.type === 'error' && !e.likelyNonCriticalTracker) || (e.type === 'network' && e.status >= 400)) && !isKnownDailyMessageLimitEvent(e)).length, longTasks: win.filter(e => e.type === 'performance' && e.subtype === 'long-task').length, chatGenerations: gens.length, classifierSequence, recentContextEmbedded: Array.isArray(m.recentContext) ? m.recentContext.length : 0, followupContexts: followups.length, followupRecentContextEmbedded: followups.reduce((n,f)=>n+(Array.isArray(f.recentContext)?f.recentContext.length:0),0) };
  });

  const attributionCounts = { qolConfirmed: 0, qolLikely: 0, spicychatNative: 0, thirdParty: 0, otherExtension: 0, unknownMixed: 0 };
  for (const e of events) {
    const a = e.attribution || {};
    if (a.source === 'qol') {
      if (a.confidence === 'confirmed') attributionCounts.qolConfirmed++; else attributionCounts.qolLikely++;
    } else if (a.source === 'spicychat-native') attributionCounts.spicychatNative++;
    else if (a.source === 'third-party') attributionCounts.thirdParty++;
    else if (a.source === 'other-extension') attributionCounts.otherExtension++;
    else if (a.source === 'unknown-mixed') attributionCounts.unknownMixed++;
  }
  let latestQol=null,qolEventCount=0;
  for(const e of events){const q=normalizedQolIdentity(e);if(e.type!=='qol'&&!q.version)continue;qolEventCount++;if((q.version||q.build||/handshake|presence|ready|init/.test(e.subtype||''))&&(!latestQol||eventTs(e)>eventTs(latestQol)))latestQol=e;}
  const latestQolIdentity = normalizedQolIdentity(latestQol);
  const qolVersionContext=SCI_REPORT.qolVersionContext(events);
  const qolRoutePerformance=SCI_REPORT.routePerformance(events,qolVersionContext);
  const optimizationLeads=buildOptimizationLeads(events,qolRoutePerformance,domRepetition);
  const versionDiagnostics = buildVersionDiagnostics(events,qolVersionContext);

  const scrollAndInput = buildScrollAndInputDiagnostics(events);
  const longTaskAttribution = buildLongTaskAttributionDiagnostics(events);

  const domBatches = events.filter(e => e.type === 'dom' && e.subtype === 'mutation-batch');
  const domSummary = { batches: domBatches.length, totalMutations: 0, qolRelated: 0, qolOwned: 0, noOp: 0, messageNodesAdded: 0, messageNodesRemoved: 0, maxMountedMessages: 0, topPatterns: [] };
  const domPatternCounts = new Map();
  for (const e of domBatches) {
    const st = e.stats || {};
    domSummary.totalMutations += st.totalMutations || (Array.isArray(e.changes) ? e.changes.length : 0);
    domSummary.qolRelated += st.qolRelated || 0;
    domSummary.qolOwned += st.qolOwned || 0;
    domSummary.noOp += st.noOp || 0;
    domSummary.messageNodesAdded += st.messageNodesAdded || 0;
    domSummary.messageNodesRemoved += st.messageNodesRemoved || 0;
    if (Number.isFinite(st.mountedMessages)) domSummary.maxMountedMessages = Math.max(domSummary.maxMountedMessages, st.mountedMessages);
    for (const p of (st.topPatterns || [])) domPatternCounts.set(p.value, (domPatternCounts.get(p.value) || 0) + (p.count || 0));
  }
  domSummary.topPatterns = [...domPatternCounts.entries()].sort((a,b)=>b[1]-a[1]).slice(0,8).map(([pattern,count])=>({pattern,count}));

  const focusLong = {};
  let qolOverlappedLongTasks = 0;
  for (const e of longTasks) {
    const i = e.interaction || {};
    const key = i.hidden ? 'hidden' : (i.userIdle ? 'idle' : (i.documentHasFocus || i.windowFocused ? 'focused' : 'blurred'));
    const x = focusLong[key] ||= { count: 0, totalMs: 0 };
    x.count++; x.totalMs += e.durationMs || 0;
    if (e.attribution?.triggerSource === 'qol') qolOverlappedLongTasks++;
  }
  for (const x of Object.values(focusLong)) x.totalMs = Math.round(x.totalMs * 10) / 10;

  const domTs = domBatches.map(e => e.ts).filter(Number.isFinite).sort((a,b)=>a-b);
  function nearestDistance(sorted, value) {
    if (!sorted.length || !Number.isFinite(value)) return Infinity;
    let lo=0, hi=sorted.length;
    while (lo<hi) { const mid=(lo+hi)>>1; if (sorted[mid] < value) lo=mid+1; else hi=mid; }
    return Math.min(lo < sorted.length ? Math.abs(sorted[lo]-value) : Infinity, lo > 0 ? Math.abs(sorted[lo-1]-value) : Infinity);
  }
  let longNearDom500=0, longNearDom1000=0;
  for (const e of longTasks) { const d=nearestDistance(domTs,e.ts); if (d<=500) longNearDom500++; if (d<=1000) longNearDom1000++; }
  const domLongCorrelation = { within500ms: longNearDom500, within1000ms: longNearDom1000, totalLongTasks: longTasks.length };

  // Large-chat pressure: correlate Long Tasks with the nearest sampled mounted-message
  // count, and summarize native message-history pagination. This helps distinguish
  // "loaded a lot of chat history" pressure from generic page churn.
  const chatDomSamples = domBatches
    .filter(e => Number.isFinite(e.stats?.mountedMessages))
    .map(e => ({ ts: e.ts, count: e.stats.mountedMessages, pageId: e.pageId, pageUrl: e.pageUrl }))
    .sort((a,b)=>a.ts-b.ts);
  const chatDomPressure = {
    maxMountedMessages: domSummary.maxMountedMessages || 0, longTaskBuckets: {},
    historyResponses: 0, historyFailures: 0, olderHistoryPages: 0, maxReportedMessages: 0,
    resourceOnlyHistoryPages: 0, resourceOnlyOlderHistoryPages: 0, resourceOnlyHistoryTotalMs: 0, resourceOnlyHistoryMaxMs: 0
  };
  const bucketName = n => n >= 200 ? '200+' : n >= 150 ? '150-199' : n >= 100 ? '100-149' : n >= 50 ? '50-99' : '0-49';
  for (const e of longTasks) {
    let best = null, bestD = Infinity;
    for (let i = chatDomSamples.length - 1; i >= 0; i--) {
      const x = chatDomSamples[i];
      const d = Math.abs(x.ts - e.ts);
      if (d > bestD && x.ts < e.ts) break;
      if (x.pageId === e.pageId && d < bestD) { best = x; bestD = d; }
      if (e.ts - x.ts > 2500 && best) break;
    }
    if (!best || bestD > 2500) continue;
    const k = bucketName(best.count);
    const b = chatDomPressure.longTaskBuckets[k] ||= { count: 0, totalMs: 0, maxMs: 0 };
    b.count++; b.totalMs += e.durationMs || 0; b.maxMs = Math.max(b.maxMs, e.durationMs || 0);
  }
  for (const b of Object.values(chatDomPressure.longTaskBuckets)) b.totalMs = Math.round(b.totalMs * 10) / 10;
  const historyNetworkKeys = new Set();
  for (const e of netResponses) {
    const u = endpointUrl(e);
    if (!/\/characters\/[^/?]+\/messages(?:\/[^/?]+)?(?:\?|$)/.test(u)) continue;
    const okHistory = e.status == null || (e.status >= 200 && e.status < 300);
    if (okHistory) chatDomPressure.historyResponses++; else chatDomPressure.historyFailures++;
    try { if (okHistory && new URL(u).searchParams.has('last_id')) chatDomPressure.olderHistoryPages++; } catch (_) {}
    historyNetworkKeys.add(`${e.pageId || ''}|${u}`);
    const n = e.body && typeof e.body === 'object' ? Number(e.body.num_messages) : NaN;
    if (Number.isFinite(n)) chatDomPressure.maxReportedMessages = Math.max(chatDomPressure.maxReportedMessages, n);
  }
  // Some extension/background API history requests bypass the page fetch/XHR bridge
  // but remain visible through Resource Timing. Count only resource entries that do
  // not have an equivalent captured network response so the two observation layers
  // cannot double-count the same page request. Status is unavailable at this layer,
  // therefore these are reported separately as resource-only timings rather than as
  // confirmed successful responses.
  for (const e of events) {
    if (e.type !== 'performance' || e.subtype !== 'resource') continue;
    const u = e.name || e.url || '';
    if (!/\/characters\/[^/?]+\/messages(?:\/[^/?]+)?(?:\?|$)/.test(u)) continue;
    if (historyNetworkKeys.has(`${e.pageId || ''}|${u}`)) continue;
    chatDomPressure.resourceOnlyHistoryPages++;
    const d = Number(e.durationMs) || 0;
    chatDomPressure.resourceOnlyHistoryTotalMs += d;
    chatDomPressure.resourceOnlyHistoryMaxMs = Math.max(chatDomPressure.resourceOnlyHistoryMaxMs, d);
    try { if (new URL(u).searchParams.has('last_id')) chatDomPressure.resourceOnlyOlderHistoryPages++; } catch (_) {}
  }
  chatDomPressure.resourceOnlyHistoryTotalMs = Math.round(chatDomPressure.resourceOnlyHistoryTotalMs * 10) / 10;
  chatDomPressure.resourceOnlyHistoryMaxMs = Math.round(chatDomPressure.resourceOnlyHistoryMaxMs * 10) / 10;

  const invalidTokenAttribution = {};
  for (const e of invalidToken401) {
    const source=e.attribution?.source;
    const k = ['qol','spicychat-native','unknown-mixed','other-extension','third-party','inspector-self','test-driver','browser','unknown','native'].includes(source)?source:'unknown-mixed';
    invalidTokenAttribution[k] = (invalidTokenAttribution[k] || 0) + 1;
  }

  const researchExport = buildResearchExportDiagnostics(events);
  const counterDriver = buildCounterDriverDiagnostics(events,captureBounds);
  const qolTrace = buildQolTraceDiagnostics(events);
  // Final export-time interval reconstruction is more reliable than provisional
  // capture-time attribution, especially when v1/v2 telemetry arrives out of order.
  qolOverlappedLongTasks = Number(qolTrace?.longTaskCorrelation?.longTasksOverlappingQol || 0);
  const reconstructed = qolTrace?.longTaskCorrelation;
  longTaskAttribution.reconstructedQolOperationOverlap = reconstructed?.supported && reconstructed.operationSpansAvailable > 0 ? reconstructed.longTasksOverlappingQol : null;
  longTaskAttribution.reconstructedQolTasksChecked = reconstructed?.longTasksChecked || 0;
  longTaskAttribution.reconstructedQolSpansAvailable = reconstructed?.operationSpansAvailable || 0;
  const canonicalLongTaskTotalMs = Math.round(longTasks.reduce((n,e)=>n+(e.durationMs||0),0)*10)/10;
  const diagnosticConsistencyWarnings = buildDiagnosticConsistencyWarnings(events, {
    longTasks: longTasks.length,
    longTaskTotalMs: canonicalLongTaskTotalMs,
    longAnimationFrames: longAnimationFrames.length,
    networkResponses: netResponses.length,
    captureHealth,
    recommendationFeedback,
    pageRoleIndex,
    counterDriver,
    qolTrace
  });
  // Full export already has exact raw stamps from the readonly cursor. Never
  // reconstruct missing bridge/receiver stamps from the compact projection.
  let runtimeEvidence=captureBounds?.runtimeEvidence||null;
  if(!runtimeEvidence&&captureBounds?.scope!=='full-retained-projection'){const collector=SCIRuntimeVersion.collector();for(const event of events)collector.add(event);runtimeEvidence=collector.finish(typeof chrome!=='undefined'?chrome.runtime?.getManifest?.().version:null);}
  diagnosticConsistencyWarnings.push(...SCIRuntimeVersion.warnings(runtimeEvidence));

  return {
    totalEvents: events.length,
    tabDiscardDiagnostics: SCI_REPORT.discardReport(events),
    departureDelivery: SCI_REPORT.departureDelivery(events),
    backupHelperWorkload: SCI_REPORT.backupHelperWorkload(events),
    recordingCoverage: SCI_REPORT.coverage(events,captureBounds,captureHealth,researchExport?.runDiagnostics),
    inspectorSelfPerformance: SCI_REPORT.selfPerformance(events,captureHealth),
    generationResearch: {...SCIGenerationResearch.report(events),toolkit:SCIToolkitStats.report(events)},
    historicalModelResearch: SCIHistoricalReport.report(events),
    cumulativeWorkload: SCI_REPORT.workload(events),
    startupAndDialogEvidence: SCI_REPORT.startupAndDialogEvidence(events),
    multiTabEvidence: SCI_REPORT.multiTabEvidence(events),
    sharedScanner: SCI_SCANNER.report(events),
    mobileRecovery: SCI_SCANNER.mobileReport(events),
    qolListingPerformance: SCI_REPORT.listingPerformance(events),
    qolDislikeEvidence: SCI_REPORT.dislikeEvidence(events),
    severeListingEvidence: SCI_REPORT.severeListingEvidence(events),
    adaptivePhaseCoverage: SCI_REPORT.lifecyclePhaseCoverage(events,qolVersionContext),
    qolRoutePerformance,
    optimizationLeads,
    qolSyncCounters: SCI_REPORT.syncCounterReport(events,qolVersionContext),
    qolOperationTiming: SCI_REPORT.operationTimingReport(events),
    prolongedCooperativeYields: SCI_REPORT.prolongedYieldReport(events),
    performanceByProducer: SCIRuntimeVersion.performanceByProducer(events),
    qolChatExportEvidence: SCI_REPORT.chatExportEvidence(events),
    qolDislikeHelperCoverage: SCI_REPORT.dislikeHelperCoverage(events),
    diagnosticProtocolCompatibility: SCI_DIAG.compatibilityReport(events),
    attributionCounts,
    qolTelemetry: {
      count: qolEventCount,
      version: (versionDiagnostics.qolVersions || []).length === 1 ? (versionDiagnostics.qolVersions[0]?.version || latestQolIdentity.version || null) : null,
      versions: (versionDiagnostics.qolVersions || []).map(x => x.version),
      mixedVersions: (versionDiagnostics.qolVersions || []).length > 1,
      newestObservedVersion: (versionDiagnostics.qolVersions || []).length ? versionDiagnostics.qolVersions[versionDiagnostics.qolVersions.length - 1].version : (latestQolIdentity.version || null),
      latestEventVersion: latestQolIdentity.version || null,
      build: latestQolIdentity.build || null,
      sessionId: latestQolIdentity.sessionId || null,
      latestPageGroup:Number.isSafeInteger(latestQol?.qolPageGroup)&&latestQol.qolPageGroup>0?latestQol.qolPageGroup:null,
      latestTraceGroup:Number.isSafeInteger(latestQol?.qolTraceGroup)&&latestQol.qolTraceGroup>0?latestQol.qolTraceGroup:null
    },
    versionDiagnostics,
    captureHealth,
    scrollAndInput,
    layoutShiftDiagnostics:buildLayoutShiftDiagnostics(events),
    longTaskAttribution,
    domSummary,
    nativeNavigation:buildNativeNavigationDiagnostics(events),
    longTaskInteraction: focusLong,
    qolOverlappedLongTasks,
    domLongCorrelation,
    chatDomPressure,
    invalidTokenAttribution,
    authRefreshRaces,
    recommendationFeedback,
    nativeCharacterRating,
    feedbackTransactionTimeline,
    apiEndpointInventory,
    messageRemountPressure,
    nativeMemoryProbe,
    messageBookmarkDiagnostics,
    pageStoragePressure,
    pageStartupSessions,
    pageStartupCost,
    pageSessionComparison,
    lorebookOperations,
    nativeLorebookResearch: SCI_LORE.report(events),
    lorebookImportResearch: buildLorebookImportResearch(events),
    generationQuotaResearch: buildGenerationQuotaResearch(events, captureBounds),
    chatExportResearch: buildChatExportResearch(events),
    favoritesCoverage,
    inspectorWorkerActivity,
    qolTraceAvailability,
    rateLimits,
    captureConfidence,
    performanceByContext,
    domRepetition,
    severeFreezeTimeline,
    researchExport,
    qolDislikeHelperLatency,
    counterDriver,
    qolTrace,
    dailyMessageLimits: {
      count: dailyMessageLimitEvents.length,
      errorCode: dailyMessageLimitEvents.length ? 'SC-001-5201' : null,
      recent: dailyMessageLimitEvents.slice(-10).map(e=>({ts:e.ts,pageId:e.pageId||null,endpoint:endpointLabel(e),status:e.status}))
    },
    diagnosticConsistencyWarnings,
    networkResponses: netResponses.length,
    errors: errors.length,
    trackerNoiseErrors: trackerNoiseErrors.length,
    slowRequests: slow.length,
    longTasks: longTasks.length,
    longTaskTotalMs: canonicalLongTaskTotalMs,
    longAnimationFrames: longAnimationFrames.length,
    longAnimationFrameTotalMs: Math.round(longAnimationFrames.reduce((n,e)=>n+(e.durationMs||0),0)*10)/10,
    longAnimationFrameBlockingMs: Math.round(longAnimationFrames.reduce((n,e)=>n+(e.blockingDurationMs||0),0)*10)/10,
    topLongAnimationFrameScripts,
    thirdPartyResources: thirdParty.length,
    mainResourceTiming,
    workerResources,
    nsfwSignals: nsfw,
    models: [...models].slice(0,20),
    invalidToken401s: invalidToken401.length,
    authStorms: authStorms.map(group => ({ count: group.length, startTs: group[0].ts, endTs: group[group.length-1].ts, durationMs: group[group.length-1].ts-group[0].ts, endpoints: [...new Set(group.map(endpointLabel))].slice(0,10) })),
    statusZeroLikelyNavigation,
    connectivity: connectivitySummary,
    requestBursts: requestBursts.slice(0,20),
    topStorageKeys,
    topLongTaskRoutes,
    duplicateResponses,
    quickDislike,
    listingRefill,
    generationRender,
    recentPerformance,
    pageHotspots,
    pagePressureGrowth,
    autoLagSpikes: { count:autoLagSpikes.length, recent:autoLagSpikes.slice(-20) },
    chatGenerationSummary: { count: generationTimeline.length, nsfwTrue: generationNsfwTrue, nsfwFalse: generationNsfwFalse, classifierFlips: generationClassifierFlips, avgMs: generationTimeline.length ? Math.round((generationTimeline.reduce((n,g)=>n+(g.durationMs||0),0)/generationTimeline.length)*10)/10 : 0, note: 'is_nsfw is treated as a per-message classifier, not proof of a persistent SFW mode.' },
    generationTimeline: generationTimeline.slice(-100),
    markerWindows,
    topEndpoints,
    topThirdParty: topThirdParty.map(([host, bytes]) => ({ host, bytes })),
    largestResponses: netResponses.slice().sort((a,b)=>(b.responseChars||b.contentLength||0)-(a.responseChars||a.contentLength||0)).slice(0,8).map(e=>({ endpoint:endpointLabel(e), chars:e.responseChars || null, bytes:e.contentLength || null, ms:e.durationMs || null, status:e.status }))
  };
}

function renderOverview() {
  const s = buildSummary(allEvents,{scope:"ui-sample",retainedEvents:storedTotal,retentionAccounting:viewerRetentionAccounting});
  const chips = [
    ['Stored events', storedTotal.toLocaleString()], ['Loaded sample', s.totalEvents.toLocaleString()], ['Network', s.networkResponses.toLocaleString()], ['Errors', s.errors], ['Tracker-block noise', s.trackerNoiseErrors],
    ['Slow ≥1s', s.slowRequests], ['Long tasks', `${s.longTasks} / ${(s.longTaskTotalMs/1000).toFixed(1)}s`], ['LoAFs', `${s.longAnimationFrames} / ${(s.longAnimationFrameBlockingMs/1000).toFixed(1)}s block`], ['3rd-party resources', s.thirdPartyResources],
    ['401 invalid-token', s.invalidToken401s], ['HTTP 429', s.rateLimits?.http429 || 0], ['Daily cap (explicit)', s.dailyMessageLimits?.count || 0], ['Auth storms', s.authStorms.length], ['Req bursts', s.requestBursts.length], ['Status 0 nav/abort', s.statusZeroLikelyNavigation], ['Offline windows', s.connectivity?.offlineWindows || 0],
    ['NSFW true signals', s.nsfwSignals.true], ['NSFW false signals', s.nsfwSignals.false]
  ];
  if (s.qolTelemetry.count) chips.push(['QoL internals', s.qolTelemetry.count]);
  if (s.nativeMemoryProbe?.verifiedResults) chips.push(['QoL Memory Probe', `${s.nativeMemoryProbe.verifiedResults} result(s)`]);
  if (s.nativeCharacterRating?.confirmedByBrowserObserver) chips.push(['Native Dislike events', `${s.nativeCharacterRating.successes}/${s.nativeCharacterRating.confirmedByBrowserObserver} HTTP 2xx`]);
  if (s.qolTrace?.operations?.count) chips.push(['QoL trace ops', s.qolTrace.operations.count]);
  const extra = [];
  const cov=s.recordingCoverage,own=s.inspectorSelfPerformance,compat=s.diagnosticProtocolCompatibility;
  const runtime=SCIRuntimeVersion.collector();for(const event of allEvents)runtime.add(event);
  const versions=runtime.finish(chrome.runtime.getManifest().version),consistency=versions.runtimeConsistency,relations=consistency.relationships;
  extra.push(`<div><strong>Runtime version evidence (loaded sample):</strong> installed ${esc(versions.installedVersionAtExport??'unknown')} · exporter ${esc(versions.exporterVersion)}${consistency.installedExporterMismatch===true?" (installed/exporter mismatch)":""} · producer ${esc(versions.recordingProducerVersion??'unknown')} · ${relations.contentBridge.mismatchRows}/${relations.contentBridge.comparableRows} content/bridge mismatches among comparable network rows · ${relations.contentInstalledAtReceipt.mismatchRows} content/receipt manifest mismatches · ${relations.contentReceiverSource.mismatchRows} content/receiver source mismatches · ${consistency.unstampedRows} unstamped rows. <em>Missing stamps remain unknown; reload/reopen stale extension tabs if mismatches persist. Full retained evidence is in the recording export.</em></div>`);
  extra.push(`<div><strong>Latest comparable runtime observation (loaded sample, not live state):</strong> ${Object.entries(relations).map(([k,r])=>`${esc(k)}: ${r.lastComparableTs===null?'unknown':`${r.latestComparableMatchRows} match / ${r.latestComparableMismatchRows} mismatch at ${esc(new Date(r.lastComparableTs).toISOString())}`}`).join(' · ')}.</div>`);
  extra.push(`<div><strong>Retained evidence:</strong> ${esc(cov.status)} · ${cov.documentsWithoutObservedStart} document(s) without observed start · ${esc(cov.issues.join(", ")||"no explicit limitations")}.</div>`);
  if(viewerRetentionAccounting){const r=viewerRetentionAccounting;extra.push(`<div><strong>Automatic retention pruning:</strong> ${r.prunedEvents.toLocaleString()} committed deletions since ${esc(new Date(r.trackingStartedAt).toISOString())} · ${r.completeSinceClear?'tracking covers this database/clear epoch':'earlier deletions unknown'}.</div>`);}
  if(own.pressureSamples)extra.push(`<div><strong>Inspector sampled overhead:</strong> ${own.sampledEmitCalls??"unknown"} timed emit calls · ${own.meanSampledEmitWallMs===null?"unknown":own.meanSampledEmitWallMs.toFixed(3)+" ms mean"} · ${own.deliveryUnconfirmed??"unknown"} unconfirmed entries at latest samples. Not total CPU.</div>`);
  if(own.pendingCoverage?.positivePendingDocuments){const p=own.pendingCoverage;extra.push(`<div><strong>Pending delivery context:</strong> ${p.positivePendingDocuments} documents with positive last-sampled pending counters · ${Object.entries(p.byLastEvidence).map(([k,v])=>`${esc(k)}: ${v.documents} docs / ${v.pending} pending`).join(" · ")}. Historical samples, not confirmed loss or current backlog.</div>`);}
  if(s.departureDelivery?.validDocumentEpochSamples){const d=s.departureDelivery;extra.push(`<div><strong>Departure delivery samples:</strong> ${d.validDocumentEpochSamples} document observations (${d.byBoundary['bfcache-hide']?.documents||0} BFCache, ${d.byBoundary['non-persisted-hide']?.documents||0} non-persisted; ${d.backupHelperDocuments} backup helpers) · ${d.pending??'unknown'} submitted pending · ${d.queuedBeforeFlush??'unknown'} queued before final flush · ${d.additionalAcknowledgedStored??'unknown'} additional acknowledged stored since comparable pressure samples. Not final delivery receipts.</div>`);}
  if(cov.retentionLimit!==null)extra.push(`<div><strong>Retention threshold:</strong> ${esc(cov.retentionThresholdState)} · ${cov.retentionExcessRows??'unknown'} retained rows above threshold · ${esc(cov.historicalPruningState)}. Excess is not deletion count.</div>`);
  if(compat.observed)extra.push(`<div><strong>Feature diagnostic compatibility:</strong> ${compat.recognized}/${compat.observed} mapped feature markers · ${compat.rejectedFields} rejected known fields · ${compat.unknownFields} null known fields. Unmapped is not necessarily unsupported.</div>`);
  if(s.generationQuotaResearch?.observedResponses){const q=s.generationQuotaResearch;extra.push(`<div><strong>Generation quota research:</strong> ${q.successfulResponses} successful response(s) · ${q.rateLimitedResponses} HTTP 429 · observed rolling 24h peak ${q.windows['24h'].peak} · ${q.recoveryEpisodes.length} observed recovery episode(s). <em>Support-reported quota reference; local observations do not establish actual reset time or countdown.</em></div>`);}
  if(s.generationQuotaResearch?.tierResearch){const t=s.generationQuotaResearch.tierResearch;if(t.tierObservations||t.profileObservations||t.responsesWithKnownTier)extra.push(`<div><strong>Subscription tier evidence:</strong> ${t.responsesWithKnownTier} generation response(s) with observed tier · ${t.responsesWithoutKnownTier} unknown · ${t.knownLabelTransitions} observed label change(s) · ${t.profilesWithRole}/${t.profileObservations} profile response(s) with allowlisted role evidence · ${t.responseEvidenceCounts['conflicting-tier-evidence-at-response']||0} conflicting generation observation(s). Resolved profile tier evidence: ${Object.entries(t.resolvedProfileTierCounts||{}).map(([tier,n])=>`${esc(tier)} ×${n}`).join(' · ')||'not observed'}. <em>Role mapping is support-confirmed; actual account usage remains unknown.</em></div>`);}
  if(s.generationQuotaResearch?.captureAvailability){const a=s.generationQuotaResearch.captureAvailability;extra.push(`<div><strong>Quota observation coverage:</strong> native responses ${esc(a.generationResponses)} · QoL state ${esc(a.quotaSnapshots)} · quota button ${esc(a.quotaButton)}. <em>Server account usage unavailable; no observations do not mean zero usage.</em></div>`);}
  if(s.generationQuotaResearch?.trackerDiagnostics?.countComparison?.samples){const c=s.generationQuotaResearch.trackerDiagnostics.countComparison;extra.push(`<div><strong>Quota rolling versus cycle:</strong> ${c.divergentSamples}/${c.samples} state samples differed · ${c.flatOrFallingWhileCycleIncreases} same-document transitions with cycle rising while rolling usage stayed flat or fell. <em>${esc(c.note)}</em></div>`);}
  if(s.generationQuotaResearch?.trackerDiagnostics?.recoveryDiagnostics){const r=s.generationQuotaResearch.trackerDiagnostics.recoveryDiagnostics,u=s.generationQuotaResearch.trackerDiagnostics.uiDiscrepancies;if(r.recoveryMarkers||r.storageErrors||u.samePageDecreaseCandidates||u.crossPageDifferenceCandidates)extra.push(`<div><strong>Quota recovery evidence:</strong> ${r.recoveryMarkers} recovery marker(s) · ${r.positiveSamples.recovered} positive recovery sample(s) · ${r.storageErrors} storage error marker(s) · ${u.samePageDecreaseCandidates} same-page decrease / ${u.crossPageDifferenceCandidates} cross-page difference candidate(s). <em>Not unique generations or verified account resets.</em></div>`);}
  if(s.generationQuotaResearch?.trackerDiagnostics){const d=s.generationQuotaResearch.trackerDiagnostics;extra.push(`<div><strong>Quota tracker witnesses:</strong> ${d.quotaWitnessCount} state/UI sample(s) · ${d.qolGenerationTypeCorrelation.matchedResponses} QoL/network matches · ${d.storedDeliveryTests} stored Driver delivery test(s) · ${d.coverageGaps.gapCount} tab observation gap(s) ≥30 min. Not authoritative account usage.</div>`);if(d.quotaStateValidation){const v=d.quotaStateValidation;extra.push(`<div><strong>Quota-state compatibility:</strong> ${v.stateSamples} state sample(s) · ${v.normalizedFields} normalized field(s) · ${v.unsupportedFields+v.invalidFields} rejected field(s) · ${v.pairedUiSamples} paired UI sample(s) · ${v.countMismatchCandidates+v.renderedCountMismatchCandidates} count mismatch candidate(s) · ${v.olderAnchorCandidates} older anchor candidate(s) · ${v.prematurePassedEstimateCandidates+v.expiredActiveEstimateCandidates} state/UI estimate mismatch candidate(s) · ${v.cycleRefChanges} cycle reference change(s) · ${v.manualEstimateResets} manual estimate reset(s). Older discarded values cannot be restored; local comparisons are not server quota evidence.</div>`);}}
  if(s.generationQuotaResearch?.targetedResearch?.validMarkerEvents){const r=s.generationQuotaResearch.targetedResearch;extra.push(`<div><strong>Targeted quota tests:</strong> ${r.validMarkerEvents} stored marker(s) · ${r.liveRuns} live run(s) · ${r.simulatedRuns} simulated run(s) · ${r.conflictingSequenceEvents} conflicting sequence(s). <em>Driver-reported evidence, not server-confirmed tests.</em></div>`);}
  if(s.lorebookImportResearch?.editorLifecycle){const l=s.lorebookImportResearch.editorLifecycle;if(l.samples.editor||l.samples.importForm||l.legacySampledEvidence.batches)extra.push(`<div><strong>Lorebook editor lifecycle:</strong> ${l.samples.editor} dedicated observations · ${l.churn.visible.toolsRemoved+l.churn.hidden.toolsRemoved} direct control removals · ${l.transitions.toolsLost} sampled control losses · ${l.transitions.expansionLost} expansion losses · ${l.samples.activeHidden} hidden active import samples (${l.samples.activeHiddenPaused} with QoL pause marker). ${l.legacySampledEvidence.batches} legacy sampled mutation batches. <em>Sampled correlation, not a causal or complete mutation trace.</em></div>`);}
  if(s.lorebookImportResearch?.terminalResearch?.observedTerminalGroups){const t=s.lorebookImportResearch.terminalResearch;extra.push(`<div><strong>Lorebook import outcomes:</strong> ${t.observedTerminalGroups} terminal observations · ${t.outcomes.completed||0} completed · ${t.outcomes.interrupted||0} interrupted · ${t.pairedInterruptionMarkers} paired interruption markers · ${t.postInterruptionSuccessfulUpdates} subsequent successful PATCH candidates (not credited to imports). <em>Producer checkpoints, not independent entry verification.</em></div>`);}
  if(s.lorebookImportResearch?.terminalResearch?.recentConflictingTerminalPairs?.length){const t=s.lorebookImportResearch.terminalResearch;const r=t.recentConflictingTerminalPairs.at(-1);extra.push(`<div><strong>Lorebook terminal evidence:</strong> ${t.terminalPairStatusCounts.disagree||0} explicit disagreements · ${t.terminalPairStatusCounts['missing-outcome']||0} pairs with missing outcomes. Latest: summary ${esc(r.summaryOutcome||'unknown')} / operation ${esc(r.terminalOutcome||'unknown')} (${r.offsetMs} ms offset). <em>Paired producer markers, not an independent job outcome.</em></div>`);}
  if(s.lorebookImportResearch?.terminalResearch?.recoveryEvidence){const x=s.lorebookImportResearch.terminalResearch.recoveryEvidence; if(x.phaseObservations||x.currentRun.formRecoverySamples||x.checkpoint.reconciledSamples||x.currentRun.reconciledSamples)extra.push(`<div><strong>Lorebook recovery:</strong> ${x.phaseCounts['form-recovery']||0} recovery markers · ${x.phaseCounts['existing-entry-reconciled']||0} reconciliation markers · ${x.currentRun.reportedFormRecoveriesSum??'unknown'} reported successful recoveries (${x.currentRun.formRecoverySamples} run samples) · ${x.currentRun.reportedReconciledSum??'unknown'} current-run reconciliations (${x.currentRun.reconciledSamples} samples) · checkpoint reconciliation max ${x.checkpoint.maxReportedReconciled??'unknown'}. Field categories: ${Object.entries(x.fieldFailures).map(([k,v])=>`${esc(k)} ×${v}`).join(', ')||'unknown'}. Recovery outcomes: ${Object.entries(x.recoveryOutcomes).map(([k,v])=>`${esc(k)} ×${v}`).join(', ')||'unknown'}. Terminal classifications: ${Object.entries(x.terminalInterruptionCategories).map(([k,v])=>`${esc(k)} ×${v}`).join(', ')||'unknown'}. Not native saves.</div>`);}
  if(s.lorebookImportResearch?.formResearch?.observations){const f=s.lorebookImportResearch.formResearch;extra.push(`<div><strong>Lorebook import form:</strong> ${f.observations} sampled states · ${f.saveClickEvents} observed Save clicks · ${f.formReplacements} sampled form/control replacements · ${f.formChangedBeforeSubmitTransitions} observed pre-submit interruptions. <em>Clicks do not prove successful submission.</em></div>`);}
  if(s.lorebookImportResearch?.phaseResearch){const p=s.lorebookImportResearch.phaseResearch,c=p.submissionCorrelation;if(c.pairedCandidates||c.unmatchedClicks||p.recentInterruptionEvidence.length)extra.push(`<div><strong>Lorebook phase evidence:</strong> ${c.pairedCandidates} candidate Save-to-request matches · ${c.ambiguousRequests} ambiguous requests · ${c.unmatchedClicks} unmatched clicks · ${p.recentInterruptionEvidence.length} recent interruption signals. <em>Signals can describe the same run; see terminal observations for grouped evidence.</em></div>`);}
  if(s.lorebookImportResearch?.paginationResearch?.readsWithEntryArrays){const p=s.lorebookImportResearch.paginationResearch,b=p.largestCompleteSequences[0];extra.push(`<div><strong>Lorebook pagination:</strong> ${p.entryCursorReads} entry-cursor reads · ${p.completeObservedSequences} candidate sequences with complete observed ID coverage${b?` · largest ${b.uniqueEntries}/${b.expectedEntries} entries`:''} · ${p.rapidIdenticalHeadPairs} rapid repeated heads. <em>Does not verify saved backup or exact cursor values.</em></div>`);}
  if(s.lorebookImportResearch?.successfulCreates){const l=s.lorebookImportResearch;extra.push(`<div><strong>Lorebook import research:</strong> ${l.successfulCreates} successful create response(s) · ${l.gapCount} gaps ≥30s · ${Math.round(l.gapTotalMs/1000)}s in those gaps. <em>Visibility and reload correlations are not evidence of automatic resume.</em></div>`);}
  if(s.chatExportResearch?.historyResponses || s.chatExportResearch?.resourceOnlyObservations || s.chatExportResearch?.reportedOperations?.length){const x=s.chatExportResearch;extra.push(`<div><strong>Chat export research:</strong> ${x.historyResponses} history response(s) · ${x.resourceOnlyObservations} additional resource-only observation(s) · ${x.reportedOperations.length} reported export operation(s). <em>History traffic may be native; only explicit markers establish export outcomes.</em></div>`);}
  if(s.historicalModelResearch){const h=s.historicalModelResearch;extra.push(`<div><strong>Historical generation model research:</strong> history pages with pre-projection evidence ${h.historyResponsesWithWitness}/${h.historyResponses} · inspected bot rows ${h.botRows} · unique identified bot messages ${h.uniqueBotMessages} · candidate-bearing bot rows ${h.historyCandidateValueRows} · alternative rows ${h.alternativeBotRows} · 90+ day row observations ${h.ageBuckets.days90To364+h.ageBuckets.days365Plus} · generation engine ground truth ${h.generationMessagesWithEngine} · recovered withheld witnesses ${h.generationMessagesRecoveredFromWithheldWitness} · requested-model evidence ${h.requestedModelEvidence?.knownRequestedModelObservations??'?'} / ${h.requestedModelEvidence?.successfulResponseObservations??'?'} success observations · late metadata matches ${h.requestedModelEvidence?.bySource?.['matched-incomplete']??0} · later exact-ID matches ${h.matchedLaterHistoryMessages} · engine agreement ${h.matchedEngineAgreement} · conflict ${h.matchedEngineConflict} · no recognized historical engine ${h.matchedNoRecognizedHistoricalEngine} · unknown/withheld ${h.matchedEngineUnknownOrWithheld} · truncated pages ${h.truncatedPages}. <em>Legacy filtered pages are not evidence of missing fields. Candidate coverage is not exhaustive.</em></div>`);}
  if(s.generationResearch){const g=s.generationResearch,m=g.metadataStorage,c=g.context,h=g.story;extra.push(`<div><strong>Generation research:</strong> metadata storage markers ${m.observedMarkers??'unknown'} · timed ${m.timedMarkers??'unknown'} · mean ${m.meanWallMs==null?'unknown':Math.round(m.meanWallMs*10)/10+'ms'} · native displayed capacity ${c.latestNativeCapacity?.tokens??'unknown'} · QoL estimate samples ${c.qolEstimateSamples} · reported prompt + reserve samples ${c.qolPromptSamples} · Story Clock ${h.clockSamples} · Story Moments ${h.momentSamples}. <em>Retained observations only; capacity is not context allocation and mounted journals are not full history.</em></div>`);}
  if(s.generationResearch?.toolkit?.observations||s.generationResearch?.toolkit?.deliveriesSeen){const t=s.generationResearch.toolkit,c=t.counts;extra.push(`<div><strong>Toolkit generation statistics:</strong> ${t.observations} observations · absent ${c.absent||0} · empty ${c.empty||0} · ID-only ${c['id-only']||0} · timestamp-only ${c['timestamp-only']||0} · partial ${c.partial||0} · populated ${c.populated||0} · unknown ${c.unknown||0} · hidden ${t.hidden} · identity mismatch ${t.mismatch} · ${t.lost} loss / ${t.recovered} recovery candidates · ${t.deliveriesSeen} observed page events · ${t.eventMatches?.exactBoth??0} exact native + QoL matches · ${t.eventMatches?.duplicateCandidates??0} duplicate candidates · ${t.eventMatches?.unmatchedNative??0} without retained native match · ${t.eventMatches?.identityUnavailable??0} identity unavailable · ${t.matchedAffectedObservations}/${t.affectedObservations} affected observations matched to prior generations. <em>Mounted UI and observed page-event evidence only; Toolkit content-script processing and persistence are unobservable. Exact correlations and coverage limits in generationResearch.toolkit.</em></div>`);}
  if(s.generationResearch?.toolkit){const t=s.generationResearch.toolkit,late=t.lateVisibleStates||{},ctx=t.observationContext||{};extra.push(`<div><strong>Toolkit observation timing:</strong> ${Object.values(ctx['hidden-at-observation']||{}).reduce((a,b)=>a+b,0)} hidden observations · ${Object.values(ctx['early-generation']||{}).reduce((a,b)=>a+b,0)} early visible observations · ${Object.entries(late).map(([k,v])=>esc(k)+': '+v).join(' · ')||'no revision-2 visible 8s witnesses'} · ${t.classificationRevisions?.legacy||0} legacy classifications. <em>Later witnesses are not persistence proof; no retrospective reclassification.</em></div>`);}
  if(s.captureHealth?.toolkitObserver?.sampledBatches){const t=s.captureHealth.toolkitObserver;extra.push(`<div><strong>Toolkit observer timing:</strong> ${t.sampledBatches} measured batches · ${t.groups.reduce((n,g)=>n+g.candidateWallMs,0).toFixed(2)} ms candidate collection · ${t.groups.reduce((n,g)=>n+g.inspectionWallMs,0).toFixed(2)} ms targeted inspection · ${t.groups.reduce((n,g)=>n+g.skippedCandidates,0)} skipped candidates/records. <em>Nested wall time, not CPU.</em></div>`);}
  if(s.nativeLorebookResearch?.observed){const l=s.nativeLorebookResearch;extra.push(`<div><strong>Native Lorebook research:</strong> ${l.inventory.distinctObservedEntries} observed entries in ${l.inventory.books} books · ${l.attachments.successfulResponses} successful Persona attach responses · ${l.generation.priorPersonaAttachResponse} generation responses with prior Persona attachment evidence · ${l.chatbot?.observedResponses??0} Chatbot detail observations · ${l.attachments.shapeWitnesses??0} Persona schema witnesses. <em>Native activation, effective attachments and token allocation remain unknown.</em></div>`);}
  if(s.lorebookOperations?.observedRequests){
    const l=s.lorebookOperations,c=l.byOperation||{};
    extra.push(`<div><strong>Lorebook operations:</strong> ${l.observedRequests} observed API response(s) across ${l.booksObserved} book(s) · ${c['create-entry']||0} entry creations · ${c['load-book-and-entries']||0} book/entry reads · ${c['update-entry']||0} entry updates · ${l.errors} failed requests${l.observedCursorLoads?` · ${l.observedCursorLoads} cursor-bearing read(s)`:''}${l.medianSuccessfulCreateSpacingMs!=null?` · median entry creation spacing ${l.medianSuccessfulCreateSpacingMs}ms`:''}${l.adjacentCreateToLoadPairs?` · ${l.adjacentCreateToLoadPairs} reads within 5s after an entry POST (median delay ${l.medianCreateToLoadMs}ms)`:''}. <em>Nearby requests do not prove an automatic refresh; reported totals do not verify backup completeness. Details are in the export.</em></div>`);
    if(l.paginationCandidates?.length)extra.push(`<div><strong>Lorebook page-size checks:</strong> ${l.paginationCandidates.length} book(s) reported more entries than were present in their largest observed single response. <em>This can be normal pagination, not a confirmed missing-entry bug.</em></div>`);
  }
  if(s.favoritesCoverage?.nativeRequestedIds!=null){
    const f=s.favoritesCoverage;
    extra.push(`<div><strong>Favorites search coverage:</strong> ${f.accountFavoriteCount!=null?`${f.accountFavoriteCount.toLocaleString()} latest observed saved IDs · `:''}${f.nativeRequestedIds.toLocaleString()} IDs in the largest observed native search${f.nativeIndexedFound!=null?` · ${f.nativeIndexedFound.toLocaleString()} indexed hits reported`:''}${f.notIncludedInNativeQuery!=null?` · ${f.notIncludedInNativeQuery.toLocaleString()} IDs not present in that native request`:''}${f.smallBatchSearchesObserved?` · ${f.smallBatchSearchesObserved} small-batch search(es) observed`:''}. <em>${esc(f.coverage)}</em></div>`);
  }
  const criticalDelivery=s.researchExport?.runDiagnostics?.criticalDelivery;
  if(criticalDelivery&&(criticalDelivery.markers||criticalDelivery.conflictingIdentities||criticalDelivery.unassociatedMarkers))extra.push(`<div><strong>Speed critical delivery:</strong> ${criticalDelivery.markers} retained marker(s) · ${criticalDelivery.receivedOver1sLater} received over 1s later (${criticalDelivery.timedMarkers} timed) · ${criticalDelivery.duplicateCopies} duplicate copies · ${criticalDelivery.conflictingIdentities} conflicting identities · ${criticalDelivery.unassociatedMarkers} unassociated. <em>${esc(criticalDelivery.note)}</em></div>`);
  const normalDelivery=s.researchExport?.runDiagnostics?.normalCriticalDelivery;
  if(normalDelivery&&(normalDelivery.markers||normalDelivery.conflictingIdentities||normalDelivery.unassociatedMarkers))extra.push(`<div><strong>Normal export critical delivery:</strong> ${normalDelivery.markers} retained marker(s) · ${normalDelivery.receivedOver1sLater} received over 1s later · ${normalDelivery.duplicateCopies} duplicate copies · ${normalDelivery.conflictingIdentities} conflicting identities · ${normalDelivery.unassociatedMarkers} unassociated. <em>${esc(normalDelivery.note)}</em></div>`);
  const normalRun=s.researchExport?.runDiagnostics?.recent?.filter(r=>r.kind==='normal'&&r.structured?.normalDetails).at(-1);
  if(normalRun){const n=normalRun.structured.normalDetails;extra.push(`<div><strong>Normal export:</strong> ${esc(normalRun.outcome)} · ${n.reportedPartsThisAttempt??'unknown'} reported verified parts · ${n.processedConversations??'unknown'} processed conversations · ${n.uniquelyObservedPartCommits} unique part commit marker(s) · cleanup ${n.cleanup?'observed':'not observed'} · historical metadata retention failures ${n.historicalRetentionFailures??'unknown'}. <em>${esc(n.note)}</em></div>`);}
  if(s.researchExport?.runDiagnostics?.runs){const d=s.researchExport.runDiagnostics;extra.push(`<div><strong>Research Export runs:</strong> ${d.runs} observed · ${Object.entries(d.outcomes).map(([k,v])=>`${esc(k)} ×${v}`).join(' · ')}. ${d.recent.slice(-4).map(r=>`${esc(r.mode)}: discovery ${(r.structured?.discoveryReportedMs??r.startup?.phases?.discovery?.wallMs)!=null?((r.structured?.discoveryReportedMs??r.startup.phases.discovery.wallMs)/1000).toFixed(1)+'s':'not observed'}, ${esc(r.outcome)}`).join(' | ')}. <em>${esc(d.note)}</em></div>`);}
  if(s.researchExport?.runDiagnostics?.runs){const latest=s.researchExport.runDiagnostics.recent.filter(r=>r.kind==='speed'&&r.structured?.association==='unique-document-run-window').at(-1);if(latest){const d=latest.structured;extra.push(`<div><strong>Speed export (latest observed attempt):</strong> ${esc(latest.outcome)} · ${d.selectedConversations??'unknown'} discovered · ${d.reportedVerifiedConversations??'unknown'} reported checkpoint-verified conversations · ${d.reportedVerifiedParts??'unknown'} reported parts · ${d.uniquelyObservedVerifiedDownloads} uniquely observed download verifications${d.observedVerifiedDownloadBytes!=null?` · ${d.observedVerifiedDownloadBytes.toLocaleString()} reported verified bytes`:''}. <em>Partial part receipts are not terminal completion.</em></div>`);}}
  if(s.researchExport?.runDiagnostics?.runs){const d=s.researchExport.runDiagnostics.recent.filter(r=>r.structured?.speedDetails).at(-1)?.structured.speedDetails;if(d)extra.push(`<div><strong>Speed diagnostic detail:</strong> ${d.selectionReused===true?"reused selection":d.selectionReused===false?"new selection":"selection reuse unknown"} · ${d.expandedHistoryPageObservations} expanded page observation(s) · ${d.stagedConversations??"unknown"} staged · ${d.verifiedPartsThisAttempt??"unknown"} verified parts this attempt · phase timing scopes ${Object.values(d.scopedMetrics).filter(x=>x.available).length}/4 · cleanup ${d.cleanup?"observed":"not observed"}. <em>Scoped and aggregate times overlap; cleanup does not prove RAM reclamation.</em></div>`);}
  if(s.researchExport?.runDiagnostics?.runs){const r=s.researchExport.runDiagnostics.recent.filter(x=>x.structured?.speedFailureEvidence).at(-1);const f=r?.structured.speedFailureEvidence;if(f&&(f.historyFailureObservations||f.discoveryFailureObservations||f.interruptionObservations||f.conflictingIdentities||f.unscoped)){
    const detail=x=>`${esc(x.failureClass??'unreported')} · HTTP ${x.responseStatus??'unknown'} · page ${x.pageIndex??'unknown'} · retry ${x.retryCount??'unknown'} · limit ${x.requestedPageLimit??'unknown'} · ${x.willRetry===false?'no retry':x.willRetry===true?'will retry':'retry decision unknown'}`;
    const b=f.recentInterruptions.at(-1),a=f.recentFailures.at(-1),o=f.recentOutliers.filter(x=>x.association==='unique-same-stream-operation-time').at(-1),token=o?.tokenActivity;
    const cleanup=r.structured.speedDetails?.cleanup;
    extra.push(`<div><strong>Speed export interruption evidence:</strong> ${b?esc(b.phase)+' · '+detail(b):'boundary not observed'}${a?' · latest request failure: '+detail(a):''} · ${f.linkedOutliers} uniquely associated operation outlier(s) · ${f.conflictingIdentities} conflicting identities · ${f.unscoped} unscoped.${token?.count?` Token endpoint response in failed operation (${token.recent.at(-1).beforeFailureMs} ms before failure); account and rotation unverified.`:''}${cleanup?` · ${cleanup.liveHistoriesCheckpointed??'unknown'} histories checkpointed this attempt · ${cleanup.verifiedConversations??'unknown'} archive-verified conversations.`:''} <em>${esc(f.note)}</em></div>`);
  }}
  {const f=s.researchExport?.runDiagnostics?.retainedSpeedFailures;
    if(f&&(f.markers||f.unscoped||f.conflictingIdentities)){
      const last=f.recent.at(-1);extra.push(`<div><strong>Retained Speed failure markers:</strong> ${f.historyFailures} history · ${f.discoveryFailures} discovery · ${f.interruptions} interruptions · ${f.cancellations} cancellation boundaries · ${f.unscoped} unscoped · ${f.conflictingIdentities} conflicting identities${last?` · latest ${esc(last.failureClass??last.phase??'unreported')} · HTTP ${last.responseStatus??'unknown'} · page ${last.pageIndex??'unknown'} · retry ${last.retryCount??'unknown'}`:''}. <em>${esc(f.note)}</em></div>`);
    }
  }
  if(s.researchExport?.runDiagnostics?.runs){const timed=s.researchExport.runDiagnostics.recent.filter(r=>r.timing?.afterLastConversationProcessingMs!=null);if(timed.length){const t=timed.at(-1).timing;extra.push(`<div><strong>Research Export late-stage observations:</strong> ${(t.afterLastConversationProcessingMs/60000).toFixed(1)} min from last conversation-processing marker to terminal receipt · ${(t.observedHiddenStateMs/60000).toFixed(1)} min in last-observed hidden state. <em>Not measured finalization or suspension duration.</em></div>`);}}
  if(s.researchExport?.pages){const r=s.researchExport;extra.push(`<div><strong>Research Export pressure:</strong> ${r.pages} exporter page(s) · ${r.progressMutations.toLocaleString()} processed progress updates${r.legacyProgressPatternSamples?` · ${r.legacyProgressPatternSamples.toLocaleString()} legacy PRE pattern samples`:''} · ${r.longTasks} Long Task(s), worst ${Math.round(r.worstLongTaskMs).toLocaleString()}ms${r.top[0]?.topFreezes?.[0]?` · last observed progress phase near worst freeze: ${esc(r.top[0].topFreezes[0].phase)}`:''}. <em>Progress stage is not CPU attribution; detailed page timelines are in the export. No new observers are used.</em></div>`);}
  if(s.qolTraceAvailability){const t=s.qolTraceAvailability;extra.push(`<div><strong>QoL trace availability:</strong> ${esc(t.state)} · ${t.configChecks} configuration checks (${t.enabledChecks} enabled, ${t.disabledChecks} disabled) · ${t.explicitTraceEvents} observed trace event(s)${t.latestLinkStatus?` · latest connection ${esc(t.latestLinkStatus)}`:''}. <em>${esc(t.recommendation)}</em></div>`);}
  if ((s.severeFreezeTimeline?.count || 0) > 0 && !s.qolTraceAvailability?.explicitTraceEvents) {
    extra.push(`<div><strong>Stutter attribution incomplete:</strong> ${s.severeFreezeTimeline.count} recorded Long Task(s) ≥1 second but no detailed QoL trace events were available. For the next targeted reproduction, enable <strong>Detailed QoL internals → Normal</strong> in Inspector's popup. <em>The freezes are real, but cannot be assigned to QoL or native SpicyChat from absent tracing; Normal is opt-in and Deep has greater overhead.</em></div>`);
  }
  if(s.backupHelperWorkload?.observedHelperDocuments||s.backupHelperWorkload?.verifiedFieldMarkers){const b=s.backupHelperWorkload;extra.push(`<div><strong>Bot backup helpers:</strong> ${b.observedHelperDocuments} observed helper documents · ${b.verifiedFieldMarkers} producer-verified field markers · ${b.markersByAction['helper-navigation']||0} navigation markers · median ${b.medianVerifiedWallMs??'unknown'} ms. Not verified backup files.</div>`);}
  if(s.researchExport?.runDiagnostics?.structuredTerminalCoverage){const c=s.researchExport.runDiagnostics.structuredTerminalCoverage;extra.push(`<div><strong>Structured Research Export terminal coverage:</strong> ${Object.entries(c).map(([k,v])=>`${esc(k)} ${v.matched}/${v.runs} matched, ${v.completedWithoutMatched} reported completed without matched structured terminal; ${v.completedWithoutPhaseBoundary} without terminal phase boundary`).join(' · ')}. Missing marker is not failure.</div>`);}
  if(s.inspectorWorkerActivity?.workerPages){const w=s.inspectorWorkerActivity;extra.push(`<div><strong>Worker activity:</strong> ${w.workerPages} worker page(s) · ${w.browserObservedResponses.toLocaleString()} directly observed API responses · ${w.resourceTimingSummarizedRequests.toLocaleString()} Resource Timing aggregated requests. Most active: ${w.top.slice(0,3).map(x=>`${esc(x.role)} ${x.summaryRequests} resource timing(s), ${x.requestsObserved} API response(s)`).join(' | ')}. <em>These request layers may overlap; neither establishes unique bot checks or cache efficiency.</em></div>`);}
  if(s.captureConfidence){const c=s.captureConfidence;extra.push(`<div><strong>Capture coverage:</strong> ${esc(c.level)} · ${c.skippedMutationRecords.toLocaleString()} budget-skipped mutation record(s) · ${c.selfThrottleEvents} throttle notice(s) / ${(c.selfThrottleUnionMs/1000).toFixed(1)}s of page-lifecycle-bounded windows${c.selfThrottleAfterPageClose?` · ${c.selfThrottleAfterPageClose} notice(s) after page hide/freeze`:''} · ${c.resourceTimingBufferFullOccurrences} resource buffer-full occurrence(s). <em>Announced windows are not measured data loss; windows without observed page ends remain upper bounds.</em></div>`);}
  if(s.rateLimits?.http429){const r=s.rateLimits;extra.push(`<div><strong>Rate limits:</strong> ${r.http429} HTTP 429 response(s), codes ${Object.entries(r.byErrorCode).map(([k,v])=>`${esc(k)} ×${v}`).join(', ')}. <em>SC-001-5201 / “Too many requests” is not automatically a daily message cap.</em></div>`);}
  if(s.severeFreezeTimeline?.top?.length){const f=s.severeFreezeTimeline,near=f.top[0].nearbyQolFeatures||[];extra.push(`<div><strong>Severe Long Task windows:</strong> ${f.count} task(s) ≥1s; worst ${f.top[0].durationMs.toLocaleString()}ms on ${esc(f.top[0].pageContext)}, with ${f.top[0].nearbyDomBatches} nearby DOM batch(es), ${f.top[0].nearbyNetworkResponses} network response(s) and ${f.top[0].nearbyQolTraceEvents} QoL trace event(s)${near.length?` · observed QoL features ${near.map(x=>`${esc(x.feature)} ×${x.count}`).join(', ')}`:''}. <em>Nearby activity does not establish causation; detailed windows are in the export.</em></div>`);}
  if(s.performanceByContext?.groups?.length){const contexts=s.performanceByContext.groups.filter(x=>x.longTasks);if(contexts.length)extra.push(`<div><strong>Long Tasks by page context:</strong> ${contexts.map(x=>`${esc(x.context)} ${x.longTasks} / ${(x.longTaskMs/1000).toFixed(1)}s${x.longTaskMsPerObservedMinute!=null?` (${x.longTaskMsPerObservedMinute.toFixed(0)}ms per observed minute)`:''}`).join(' · ')}. <em>Time spans include possible idle periods; no QoL/native attribution is implied.</em></div>`);}
  if(s.domRepetition?.personaToggle?.attributeChanges || s.domRepetition?.personaToggle?.childReplacements){const p=s.domRepetition.personaToggle;extra.push(`<div><strong>Persona toggle DOM repetition:</strong> ${p.attributeChanges.toLocaleString()} sampled attribute changes · ${p.childReplacements.toLocaleString()} sampled child changes across ${p.batches} mutation batch(es). <em>Source: bounded Inspector DOM patterns; this suggests checking idempotent UI updates, not a proven cause of lag.</em></div>`);}
  if (s.qolDislikeHelperLatency?.workerPageStarts) {
    const d=s.qolDislikeHelperLatency, w=d.pageStartToRatingPost, r=d.ratingRequestDuration, g=d.betweenWorkerPageGaps;
    extra.push(`<div><strong>QoL Dislike helper timing:</strong> ${d.pagesWithObservedRatingPost}/${d.workerPageStarts} helper page(s) had a captured rating POST · median page-start → POST ${w.medianMs ?? '—'}ms · median POST ${r.medianMs ?? '—'}ms · ${d.pagesWithoutObservedRatingPost} page(s) without a captured POST${g.over30s ? ` · ${g.over30s} gap(s) ≥30s between a prior POST and the next worker page` : ''}. <em>Observed intervals only; these do not isolate native UI wait or prove the saved rating. Additional details are in the export.</em></div>`);
  }
  if (s.nativeCharacterRating) {
    const x=s.nativeCharacterRating;
    extra.push(`<div><strong>Native characterRating:</strong> ${x.confirmedByBrowserObserver} browser-observed event response(s) · ${x.successes} HTTP 2xx · ${x.failures} error(s) · ${x.uniqueBotIds} bot ID(s). ${!x.confirmedByBrowserObserver && x.resourceTimingObservations ? `Resource Timing saw ${x.resourceTimingObservations} request(s), but their HTTP outcomes were not captured.` : ''} <em>This is separate from the Recombee negative rating; it is not evidence of QoL's saved-history state.</em></div>`);
  }
  if(s.feedbackTransactionTimeline?.qolDislikeFailures?.reportedFailures){const f=s.feedbackTransactionTimeline.qolDislikeFailures;extra.push(`<div><strong>Legacy QoL Dislike failure markers:</strong> ${f.reportedFailures} reported (includes unconfirmed results; not actual failure count) · ${f.controlDiscoveryFailures} rating control not found · ${f.uniqueWorkerCandidates} unique temporal worker candidate(s), ${f.ambiguousWorkerCandidates} ambiguous · ${f.matchedWithoutObservedPost} candidate(s) without observed rating POST. <em>${esc(f.note)}</em></div>`);}
  if (s.feedbackTransactionTimeline?.ratingPosts || s.feedbackTransactionTimeline?.nativeEvents || s.feedbackTransactionTimeline?.preflights) {
    const f=s.feedbackTransactionTimeline;
    extra.push(`<div><strong>Feedback HTTP timeline:</strong> ${f.ratingHttp2xx}/${f.ratingPosts} Recombee POST(s) HTTP 2xx · ${f.ratingFailures} failed/aborted rating POST(s) · ${f.preflight401} CORS preflight 401(s) · ${f.nativeHttp2xx}/${f.nativeEvents} native characterRating event(s) HTTP 2xx · ${f.pairedNativeEvents} native event(s) with nearby successful same-bot rating · ${f.ratingFailThenSuccessBots} bot(s) with a failed-then-successful rating (${f.crossWorkerRetryBots} observed across worker tabs). ${f.repeatedNativeEventBots} bot(s) had repeated native event requests. ${f.repeatedSameValuePosts??0} consecutive same-value successful repeats (${f.crossTabSameValuePosts??0} across tabs); ${f.changedValuePosts??0} rating changes; ${f.unknownValueSuccesses??0} successful requests without a captured rating value. <em>Pairing is temporal; API acceptance does not verify the visible Dislike, and no saved feedback history is inferred.</em></div>`);
  }
  if (s.apiEndpointInventory?.top?.length) {
    const a=s.apiEndpointInventory;
    extra.push(`<div><strong>Privacy-safe API inventory:</strong> ${a.uniqueRoutes} normalized method/endpoint combination(s). Most frequent: ${a.top.slice(0,5).map(x=>`${esc(x.method)} ${esc(x.endpoint)} (${x.count})`).join(' · ')}. No query-string values or response text are copied into this inventory.</div>`);
    if(a.interesting?.length) extra.push(`<div><strong>Notable native API routes:</strong> ${a.interesting.slice(0,7).map(x=>`${esc(x.method)} ${esc(x.endpoint)} ×${x.count}`).join(' · ')}. Paths are templated; this is observation, not an API stability guarantee.</div>`);
    if(a.errorHotspots?.length) extra.push(`<div><strong>API error hotspots:</strong> ${a.errorHotspots.slice(0,5).map(x=>`${esc(x.method)} ${esc(x.endpoint)} ${x.errors}/${x.count} errors`).join(' · ')}.</div>`);
  }
  if (s.nativeMemoryProbe) {
    const m=s.nativeMemoryProbe, x=m.latest;
    extra.push(`<div><strong>QoL background Memory Probe:</strong> ${m.verifiedResults ? `${m.verifiedResults} explicit result(s) (${m.successResults||0} succeeded, ${m.failureResults||0} failed) · most recent ${esc(x.status)}${x.httpStatus ? ` · HTTP ${x.httpStatus}` : ''}${x.durationMs != null ? ` · ${x.durationMs}ms` : ''}${x.count != null ? ` · ${x.count} Memories` : ''}${x.added != null ? ` · +${x.added}/-${x.removed ?? 0}/~${x.updated ?? 0}` : ''}` : m.explicitProbeEvents ? `${m.explicitProbeEvents} diagnostic activity event(s), but no confirmed result` : 'Not observed — result unverified'}. ${m.nativePageMemoryReads} native page Memory GET record(s) (not proof of a QoL background check). <em>Background probe results require explicit QoL diagnostic events; absence is not evidence of failure. Memory text and IDs are not included in this summary.</em> ${m.observationReason==='QoL-internals-tracing-disabled' ? `Detailed QoL internals was off in all ${m.diagnosticCaptureChecks} observed configuration checks.` : ''}</div>`);
  }
  if (s.messageBookmarkDiagnostics?.events) {
    const b=s.messageBookmarkDiagnostics;
    extra.push(`<div><strong>QoL message-bookmark stars:</strong> ${b.reconciliations} reconciliation event(s) · ${b.starsCreated} created · ${b.starsRepaired} repaired · ${b.starsReused} reused · ${b.waitingForToolbar} waiting for native toolbars${b.slowPasses ? ` · ${b.slowPasses} slow pass(es), worst ${b.slowestPassMs.toFixed(0)}ms` : ''}. <em>These are QoL-reported counters, not proof of detached-star positioning or native rendering blame; require normal/detailed tracing.</em></div>`);
  }
  if (s.pageStoragePressure?.pageStarts) {
    const p=s.pageStoragePressure;
    extra.push(`<div><strong>Page/storage pressure:</strong> ${p.pageStarts} page starts (maximum ${p.maxFiveMinutePageStarts} within five minutes); ${p.storageSetEvents} localStorage writes, ${p.storageRemoveEvents} removals, ${p.xhrResponses} XHR response(s)${p.sessionDraftRemovals ? ` · ${p.sessionDraftRemovals.toLocaleString()} session chat-draft removals (${p.sessionDraftSummaryEvents} summarized burst(s))` : ''}${p.localDraftRemovals || p.localDraftWrites ? ` · local chat-draft ${p.localDraftWrites.toLocaleString()} writes / ${p.localDraftRemovals.toLocaleString()} removals (${p.localDraftSummaryEvents} summarized burst(s))` : ''}. Top normalized write keys: ${p.leadingWriteKeys.slice(0,4).map(k=>`${esc(k.key)} ×${k.count}`).join(', ')}. <em>These counts do not identify which extension or user action initiated the activity.</em></div>`);
  }
  if (s.pageSessionComparison?.chatSessions) {
    const p=s.pageSessionComparison, busiest=p.topByGenerations?.[0], slowest=p.worstPerGeneration?.[0];
    extra.push(`<div><strong>Per-page chat comparison:</strong> ${p.chatSessions} session(s) with successful generations${busiest ? ` · busiest ${esc(busiest.route)} ${busiest.generations} generations · avg 8s post-response blocking ${busiest.avgPostResponseBlockingMs?.toFixed(0) ?? '?'}ms` : ''}${slowest ? ` · slowest averaged ${slowest.avgPostResponseBlockingMs?.toFixed(0) ?? '?'}ms over ${slowest.generations} generations` : ''}. <em>Windows may overlap; QoL attribution is not implied. Full per-session details are in the export.</em></div>`);
  }
  if(s.pageStartupCost?.measured) {
    const p=s.pageStartupCost, worst=p.highestBlocking[0];
    extra.push(`<div><strong>First 10s startup costs:</strong> ${p.measured}/${p.pageStarts} page start(s) with measured work; average ${p.avgBlockingMs.toFixed(0)}ms accumulated Long Tasks${worst ? ` · worst ${worst.longTaskMs.toFixed(0)}ms on ${esc(worst.route)} (${worst.longTasks} tasks)` : ''}. <em>QoL-related DOM changes are not proof QoL caused the blocking.</em></div>`);
  }
  if(s.pageStartupSessions?.multiStartSessions) {
    const p=s.pageStartupSessions;
    extra.push(`<div><strong>Page-start sessions:</strong> ${p.multiStartSessions} cluster(s) with multiple starts · ${p.top[0]?.pageStarts || 0} starts in the busiest 90-second-separated cluster · ${p.top[0]?.distinctTabs || 0} distinct tab(s) · ${p.clonePageStarts} Lorebook clone-marker start(s). <em>Multiple tabs and intentional cloning are not automatically reload loops.</em></div>`);
  }
  if(s.startupAndDialogEvidence){const r=s.startupAndDialogEvidence,p=r.startup.peak,c=r.blockingConfirmation;
    if(p)extra.push(`<div><strong>Peak 30-second startup window:</strong> ${p.distinctTabs} distinct tabs / ${p.documents} documents in ${(p.spanMs/1000).toFixed(2)}s · ${p.documentStartVisibility.visible} visible / ${p.documentStartVisibility.hidden} hidden / ${p.documentStartVisibility.unknown} unknown starts. Retained starts, not active-tab count.</div>`);
    if(c.validScopedRows||c.invalidConfirmations)extra.push(`<div><strong>Speed Export confirmation evidence:</strong> ${c.matchedLongTasks} matched Long Task(s), ${c.matchedLongTaskMs.toFixed(1)}ms observed · ${c.validScopedRows} valid confirmation markers · ${c.invalidConfirmations} invalid/unscoped. Temporal match only; raw Long Task totals unchanged.</div>`);
    const a=r.asyncConfirmation,w=r.intentionalScheduling;
    if(a&&(a.pairedIntervals||a.unpairedRows||a.ambiguousRows||a.invalidRows||a.explicitAsyncLaunchRows||a.otherModeLaunchRows))extra.push(`<div><strong>Async export confirmations:</strong> ${a.pairedIntervals} paired decision interval(s) · maximum ${a.maximumDecisionWallMs??'?'}ms · ${a.unpairedRows} unpaired / ${a.ambiguousRows} ambiguous / ${a.invalidRows} invalid markers. User-decision wall time, not Long Task attribution.</div>`);
    if(w?.sampleRows)extra.push(`<div><strong>QoL intentional scheduling:</strong> ${w.sampleRows} retained counter sample(s) · ${Object.entries(w.fields).map(([k,v])=>`${esc(k)}: ${v.maximumReported??'unknown'} (${v.samples} samples)`).join(' · ')}. Reported maxima, not sums, deltas or computational stall time.</div>`);
  }
  if(s.multiTabEvidence){const m=s.multiTabEvidence,r=m.reactivation,l=m.qolLifecycle,g=m.memoryGrowth;
    const ms=v=>v==null?'unknown':Number(v).toFixed(1),mb=v=>v==null?'unknown':(v/1048576).toFixed(1)+' MiB';
    extra.push(`<div><strong>Multi-tab workload:</strong> ${Object.entries(m.byState).map(([k,v])=>`${esc(k)}: ${v.longTaskRows} Long Tasks / ${ms(v.longTaskMs)}ms; ${v.frameRows} long animation frames; ${v.qolDeferralEvidenceRows} QoL metric rows with positive deferral counters`).join(' · ')}. <em>Visibility/focus at observation; not CPU or process attribution.</em></div>`);
    if(m.backgroundActivity.flaggedDocuments)extra.push(`<div><strong>Background activity candidates:</strong> ${m.backgroundActivity.flaggedDocuments} document(s) with ≥3 hidden-at-observation Long Tasks and ≥250ms in a fixed UTC minute. ${m.backgroundActivity.top.slice(0,5).map(x=>`document #${x.documentOrdinal}: ${x.peakMinute.rows} tasks / ${ms(x.peakMinute.ms)}ms in peak minute`).join(' · ')}. Not evidence of unnecessary work.</div>`);
    if(l.metricRows||l.handshakeRows||l.pageFreezeRows||l.pageResumeRows||Object.values(l.linkStatusRows).some(Boolean))extra.push(`<div><strong>QoL lifecycle evidence:</strong> ${l.activeHandshakeRows}/${l.handshakeRows} explicit present/active handshake(s); ${l.metricRows} scheduler counter sample(s); ${l.pageFreezeRows} browser freeze / ${l.pageResumeRows} resume markers. ${l.documentCoverage.withPositiveDeferralSamples} document(s) with sampled positive deferral counters, ${l.documentCoverage.withPositiveDeferralsAndTraceReceived} also have retained trace receipts (not necessarily simultaneous). Link observations: ${Object.entries(l.linkStatusRows).map(([k,v])=>`${esc(k)} ${v}`).join(' · ')}. ${Object.entries(l.fields).filter(([,v])=>v.samples).map(([k,v])=>`${esc(k)} max ${v.maximumReported} (${v.samples} samples)`).join(' · ')}. <em>Missing telemetry or intentional waiting is not failure. Adaptive lifecycle field samples are not proof of feature suspension or memory savings.</em></div>`);
    if(l.adaptivePhaseCodes?.samples)extra.push(`<div><strong>QoL adaptive lifecycle:</strong> ${esc(l.adaptiveLifecycleState)} · phase code samples ${l.adaptivePhaseCodes.counts.map(x=>`${x.code} ×${x.samples}`).join(' · ')}. Numeric codes are not interpreted as named states. Generation counters alone do not establish lifecycle transitions.</div>`);
    if(r.observedHiddenToVisibleTransitions)extra.push(`<div><strong>Tab reactivation pressure:</strong> ${r.pairedFreshPressureTransitions}/${r.observedHiddenToVisibleTransitions} observed hidden-to-visible transitions paired with fresh same-document pressure samples within 10min before / 2min after (${r.nearPairedFreshPressureTransitions} within 30s on both sides); ${r.missingBefore} missing before / ${r.missingAfter} missing after. Heap median paired delta ${mb(r.metrics.heapBytes.medianPairedDelta)}, DOM ${r.metrics.domElements.medianPairedDelta??'unknown'}, mounted messages ${r.metrics.mountedMessages.medianPairedDelta??'unknown'}. Fresh post-activation samples ${r.observedFreshAfter}, median observation delay ${ms(r.afterSampleDelays.medianMs)}ms; ${r.postTaskWindows.windowsWithRetainedTasks} windows with retained Long Tasks, ${r.postInputWindows.windowsWithRetainedSlowInputs} with slow input. <em>Observation delays are not wake latency.</em></div>`);
    if(m.thirdPartyResources.rows)extra.push(`<div><strong>Third-party resource evidence:</strong> ${m.thirdPartyResources.rows} retained rows. ${m.thirdPartyResources.groups.filter(x=>x.hostGroup==='announcekit'||x.initiator==='frame').map(x=>`${esc(x.hostGroup)} / ${esc(x.initiator)} / ${esc(x.representation)}: ${x.reportedRequests} reported request(s)`).join(' · ')||'No AnnounceKit/frame-initiated rows retained'}. Individual and aggregate observations may overlap; not a frame census.</div>`);
    if(g.comparableDocuments)extra.push(`<div><strong>Retained JS heap growth:</strong> ${g.positiveDeltaDocuments}/${g.comparableDocuments} comparable document(s) increased, ${g.negativeDeltaDocuments} decreased; median paired delta ${mb(g.medianPairedDeltaBytes)}. <em>Sampled same-document heap, not a leak diagnosis. Do not sum shared browser process memory.</em></div>`);
  }
  if(s.cumulativeWorkload){
    const w=s.cumulativeWorkload,b=w.startupBursts.top[0],c=w.storageCallbacks,i=w.inputOverlap;
    extra.push(`<div><strong>Cumulative browser workload:</strong> ${w.startupBursts.count} startup burst(s) (≥3 distinct tabs within 5s)${b?` · busiest ${b.distinctStartingTabs} tabs / ${b.startingDocuments} documents at ${esc(new Date(b.startTs).toISOString())} · next 30s accumulated Long Tasks ${b.longTaskMs.toFixed(1)}ms across observed documents, union ${b.longTaskUnionMs.toFixed(1)}ms`:''} · storage callback-wait samples ${c.observations}, peak overlapping forwarding tabs ${c.peakOverlappingForwardingTabs??'?'} · slow input waits with overlapping Long Tasks: same document ${i.sameDocument}, other tab ${i.otherTab} / ${i.measured}. <em>Temporal overlap is not causal attribution, and summed renderer durations are not browser CPU or freeze duration.</em></div>`);
    const o=w.observerByWorkload.slice(0,4);if(o.length)extra.push(`<div><strong>Inspector observer workload:</strong> ${o.map(r=>`${esc(r.workload)} / ${esc(r.visibility)}: ${r.callbacks??'?'} callbacks, ${r.wallMs==null?'?':r.wallMs.toFixed(1)}ms wall`).join(' · ')}. <em>Visibility is at observation/flush time, not every callback.</em></div>`);
  }
  if(s.captureHealth?.observerBudgetSkippedMutationRecords) {
    const h=s.captureHealth;
    extra.push(`<div><strong>DOM sampling gaps:</strong> ${h.observerBudgetSkippedMutationRecords} mutation record(s) skipped to keep Inspector responsive; ${h.observerBudgetExceededCallbacks} callback(s) hit the time budget and ${h.observerRecordLimitCallbacks} hit the record limit. <em>DOM totals describe processed records only; browser Long Tasks and network timing continue independently.</em></div>`);
  }
  if (s.generationRender?.count) {
    const outcomes=s.generationRender.domMatchOutcomes||[];
    const already=outcomes.filter(x=>String(x.label).startsWith('reply-already-present')).reduce((n,x)=>n+Number(x.count||0),0);
    const unmatched=outcomes.filter(x=>String(x.label).startsWith('unmatched')).reduce((n,x)=>n+Number(x.count||0),0);
    if(already||unmatched) extra.push(`<div><strong>Generation visibility:</strong> ${already} reply/replies already present when the response was observed (not a render failure); ${unmatched} unmatched outcome(s). <em>Already-present replies have no measurable response-to-first-render latency and must not be counted as failed rendering.</em></div>`);
  }
  if (s.captureHealth?.generationPressureSamples) {
    const h=s.captureHealth, decisions=(h.generationPressureDecisions||[]).slice(0,3).map(x=>`${esc(x.decision)} ${x.count}`).join(' · ');
    extra.push(`<div><strong>Generation pressure sampling:</strong> ${h.generationCachedPressureSnapshots||0}/${h.generationPressureSamples} snapshots reused cached DOM/resource counts · sampler ${h.pressureSamplerVersionObserved ? `v${h.pressureSamplerVersionObserved}` : 'unverified/older runtime'}${decisions ? ` · ${decisions}` : ''}. <em>Cached counts are not fresh DOM measurements. If the sampler is unverified, reload tabs after the extension update before comparing performance.</em></div>`);
  }
  if(s.captureHealth?.legacyPressureResponseWithFollowupMetadata) extra.push(`<div><strong>Legacy pressure metadata:</strong> ${s.captureHealth.legacyPressureResponseWithFollowupMetadata.toLocaleString()} generation-response snapshot(s) carry follow-up fields from a pre-v3 pressure sampler. Ignore those follow-up fields on response snapshots; request-linked samples remain preserved.</div>`);
  if(s.generationRender?.count&&s.generationRender.finalResultCoverage){const c=s.generationRender.finalResultCoverage;extra.push(`<div><strong>Generation final-check coverage:</strong> ${c.matched}/${c.responseRows} exact matches · ${c.matchedOutsideWindow} after render window (expected for scheduled final checks) · ${c.producerLate||0} producer-flagged late · ${c.scheduleUnavailable||0} schedule unknown · ${c.notRetained} without retained result · ${c.unscopedResponses} unscoped · ${c.ambiguousResponses+c.conflictingFinalResults} ambiguous/conflicting. Missing or late checks do not establish failed rendering.</div>`);}
  if(s.generationRender?.generationsWithDomSamplingGaps) extra.push(`<div><strong>Generation DOM coverage:</strong> ${s.generationRender.generationsWithDomSamplingGaps} response window(s) overlapped Inspector DOM sampling gaps; ${s.generationRender.domMatchNotRecorded} lacked a finalized DOM match event. Missing signals are not automatically rendering failures.</div>`);
  if (s.messageRemountPressure?.batches) {
    const m=s.messageRemountPressure;
    extra.push(`<div><strong>Message-node churn:</strong> ${m.added} added / ${m.removed} removed across ${m.batches} DOM batches. These are message-container changes, not confirmed QoL-caused remounts.</div>`);
  }
  if (s.models.length) extra.push(`<div><strong>Models/engines seen:</strong> ${s.models.map(esc).join(', ')}</div>`);
  if (s.dailyMessageLimits?.count) extra.push(`<div><strong>Known SpicyChat daily-message limit:</strong> ${s.dailyMessageLimits.count} SC-001-5201 response(s). <em>Shown separately from generic Errors because this is an expected product limit, not a network failure.</em></div>`);
  if (s.counterDriver?.driverTelemetryStatus==='missing-during-generation-workload') {
    const d=s.counterDriver;
    const close=d.closeLimitPairs?.length?` · ${d.closeLimitPairs.length} rate-limit pair(s) within two hours${d.closeLimitPairs.some(p=>p.sameRequestFingerprint)?' (at least one matching request fingerprint)':''}`:'';
    extra.push(`<div><strong>Counter Driver evidence gap:</strong> ${d.observedChat200.toLocaleString()} successful native chat POST response(s) and ${d.observedChat429} chat 429 response(s) were observed, but no Counter Driver state-transition markers arrived${close}. <em>This does not establish that Counter initiated these requests, nor confirm numbered progress, cooldowns or retries. If this was a Counter run, check that Driver telemetry is enabled and emitted while Inspector is recording.</em></div>`);
  }
  if(s.counterDriver?.responseTimeouts){const d=s.counterDriver;extra.push(`<div><strong>Counter timeout recovery:</strong> ${d.responseTimeouts} timeout marker(s) · ${d.laterConfirmedTimeouts} with later same-number confirmation in this capture · ${d.timeoutWithoutLaterConfirmation} without. <em>${esc(d.confirmationHttpNote)}</em></div>`);}
  if(s.counterDriver?.performanceCoordination){
    const p=s.counterDriver.performanceCoordination,m=p.maintenance,c=p.continuity;
    if(p.driverDocuments)extra.push(`<div><strong>Counter performance:</strong> ${p.driverDocuments} marked document(s) · ${p.performance.longTasks} Long Tasks · ${p.longTaskMsPerRetainedDocumentMinute??'?'} ms / retained document-minute · ${p.longTaskMsPerConfirmedDocumentNumber??'?'} ms / confirmed document-number. Reload dispatch markers ${m.requests}; observed same-tab navigation ${m.navigationObserved}; ready ${m.completed}; ambiguous ${m.ambiguous}; navigation not observed ${m.unobserved}. <em>Retained spans and confirmation observations are not complete runtime or generation coverage.</em></div>`);
    if(p.tabCohorts?.count)extra.push(`<div><strong>Counter tab cohorts:</strong> ${p.tabCohorts.count} observed tab identities; ${p.tabCohorts.rows.map((r,i)=>`#${i+1}: ${r.performance.longTasks} tasks · ${r.longTaskMsPerSuccessfulScopedHttpGeneration??'?'} ms / scoped HTTP success · ${r.activeLongTaskOverlapMsPerWindowMinute??'?'} ms active overlap / window-minute`).join(' | ')}. <em>Observed spans only; not a controlled benchmark.</em></div>`);
    if(p.workloadComparison?.comparisons.length)extra.push(`<div><strong>Counter workload change:</strong> ${p.workloadComparison.comparisons.map(r=>`#${r.baselineCohort} → #${r.candidateCohort}: ${r.perSuccess.baseline} → ${r.perSuccess.candidate} ms / scoped HTTP success (${r.perSuccess.ratio??'?'}×; ${esc(r.classification)})`).join(' | ')}. <em>Descriptive comparison, not causal or controlled.</em></div>`);
    if(p.phasePartition?.validTaskRows)extra.push(`<div><strong>Counter task interval partition:</strong> ${Object.entries(p.phasePartition.segmentsMs).filter(([,v])=>v>0).map(([k,v])=>`${esc(k)} ${v} ms`).join(' · ')}; ${p.phasePartition.missingOrInvalidTaskIntervals} unavailable/invalid intervals. <em>Exclusive interval segments, not CPU or paint latency.</em></div>`);
    const w=p.maintenanceProtocol;if(w&&(w.wireObservations||w.invalidWireObservations))extra.push(`<div><strong>Structured Counter maintenance:</strong> ${w.phaseObservations.reserved} reserved · ${w.phaseObservations.dispatched} dispatched · ${w.phaseObservations.cancelled} cancelled · ${w.unconflictedProducerCompletions} unconflicted producer completions · ${w.verifiedCompletions} independently correlated completions. Unified scoped dispatch attempts ${w.dispatchAttempts}; exact legacy co-emissions ${w.exactLegacyCoemissions}; identity conflicts ${w.identityConflicts}; terminal conflicts ${w.terminalConflicts}; ambiguous phases ${w.ambiguousPhases}; invalid retained observations ${w.invalidWireObservations}. <em>Legacy counts above are separate evidence views, not additional attempts. Retention and missing phases limit coverage.</em></div>`);
    if(w?.byDispatchVisibility){const v=w.byDispatchVisibility,q=w.phaseCoverage;extra.push(`<div><strong>Structured dispatch visibility:</strong> ${v.visible.producerCompletions} visible · ${v.hidden.producerCompletions} hidden · ${v.unknown.producerCompletions} unknown among unconflicted producer completions. ${q.completeTriples}/${q.cleanOperations} clean operations with all three retained phases; ${q.missingReservation} without reservation, ${q.missingDispatch} without dispatch, ${q.missingTerminal} without terminal. Missing phases do not establish failure.</div>`);}
    if(c.incompleteObservations)extra.push(`<div><strong>Network continuity:</strong> ${c.incompleteObservations} incomplete request observation(s) · explicit interruption times ${c.explicitInterruptionObservation} · later exact terminal observations ${c.withLaterTerminal} · incomplete identities without terminal ${c.withoutTerminal}. <em>Incomplete records are not HTTP results.</em></div>`);
  }
  if (s.counterDriver?.logicalEvents) {
    const d=s.counterDriver;
    const retryText=d.retriedNumbers?.length?` · ${d.retriedNumbers.length} number(s) retried`:'';
    const progress=d.lastConfirmed!=null?` · last confirmed ${d.lastConfirmed}${d.nextNumber!=null?` → next ${d.nextNumber}`:''}`:'';
    const runtime=d.wallClockMs?` · runtime ${(d.wallClockMs/3600000).toFixed(2)}h`:'';
    extra.push(`<div><strong>Counter/Test Driver:</strong> ${d.sendAttempts.toLocaleString()} send attempt(s) · ${d.confirmed.toLocaleString()} confirmed · ${d.sendErrors} send error(s) · ${d.maintenanceReloads} maintenance reload(s) · ${d.dailyLimits} daily-limit marker(s) · ${d.stalls} stalled marker(s)${retryText}${progress}${runtime} · collapsed ${d.mirroredDuplicates.toLocaleString()} duplicate mirror marker(s)${d.orphanMirrors?` · ${d.orphanMirrors} unpaired mirror(s) preserved`:''}.</div>`);
  }
  if (s.qolTelemetry.count) {
    const versionText = s.qolTelemetry.mixedVersions
      ? ` · mixed runtimes ${s.qolTelemetry.versions.map(esc).join(' + ')}${s.qolTelemetry.newestObservedVersion ? ` · newest observed ${esc(s.qolTelemetry.newestObservedVersion)}` : ''}`
      : (s.qolTelemetry.version ? ` · QoL ${esc(s.qolTelemetry.version)}` : '');
    extra.push(`<div><strong>QoL compatibility:</strong> ${s.qolTelemetry.count} identity/telemetry sample(s)${versionText}${s.qolTelemetry.build ? ` · build ${esc(s.qolTelemetry.build)}` : ''}.${s.qolTelemetry.mixedVersions && s.qolTelemetry.latestEventVersion && s.qolTelemetry.latestEventVersion !== s.qolTelemetry.newestObservedVersion ? ` <em>The most recent heartbeat came from an older still-open tab (${esc(s.qolTelemetry.latestEventVersion)}); it is not treated as the current extension version.</em>` : ''}</div>`);
  }
  if(s.qolDislikeEvidence){const d=s.qolDislikeEvidence,o=d.outcomes;if(Object.values(o).some(Boolean)||d.excludedRows||d.conflicts)extra.push(`<div><strong>Explicit QoL Dislike outcomes:</strong> ${o.confirmed} confirmed marker(s) · ${o.unconfirmed} unconfirmed · ${o.failed} explicit failure · ${o.unknown} unknown · ${d.reuseCandidates} same-document helper reuse candidates · ${d.pairedCloseRows} paired closure markers. Shared recommendation HTTP traffic excluded; not confirmed persistence or unique bots.</div>`);}
  if(s.severeListingEvidence?.severeRows){const d=s.severeListingEvidence;extra.push(`<div><strong>Severe Long Task clusters:</strong> ${d.severeRows} task(s) ≥1s · ${d.clusterCount} clusters (${d.repeatedClusters} repeated) with ≤10s gaps in the same document and route. Summed task time is not continuous freeze time.</div>`);}
  if(s.severeListingEvidence?.favoritesHeap?.comparableHeapDocuments){const h=s.severeListingEvidence.favoritesHeap,p=h.topPairs[0];extra.push(`<div><strong>Favorites heap/listing evidence:</strong> ${h.comparableHeapDocuments} comparable fresh sample pairs · ${h.positiveGrowthDocuments} grew${p?` · largest paired delta ${Math.round(p.deltaHeapBytes/1048576*10)/10} MiB, ${p.pairedListingSpans} exact listing spans within interval`:''}. Temporal context only; not leak or allocation attribution.</div>`);}
  if(s.adaptivePhaseCoverage?.groups?.length)extra.push(`<div><strong>Adaptive phase coverage:</strong> ${s.adaptivePhaseCoverage.groups.map(x=>`${esc(x.version||'version unknown')} (${esc(x.versionBasis)}): code ${x.code}${x.explicitName?` (explicit: ${esc(x.explicitName)})`:x.sourceMappedName?` (source mapping: ${esc(x.sourceMappedName)})`:''} ×${x.samples}`).join(' · ')}. Unknown versions/codes remain unmapped.</div>`);
  if(s.performanceByProducer?.versions.length)extra.push(`<div><strong>Performance by observed Inspector producer:</strong> ${s.performanceByProducer.versions.map(r=>`${esc(r.version??'unknown')}: ${r.longTasks} tasks / ${Math.round(r.longTaskMs)} ms, max ${r.maxTaskMs??'unknown'} ms; ${r.severeTasks} severe`).join(' · ')}. Different workloads, not a controlled comparison.</div>`);
  if(s.prolongedCooperativeYields?.prolongedOperations)extra.push(`<div><strong>Prolonged cooperative waits:</strong> ${s.prolongedCooperativeYields.prolongedOperations} operations (≥60 s wall, ≥90% explicit yield). Not synchronous freezes. See aggregate examples in export.</div>`);
  if(s.counterDriver?.performanceSampleCoverage?.retainedMarkers){const x=s.counterDriver.performanceSampleCoverage;extra.push(`<div><strong>Counter passive samples:</strong> ${x.retainedMarkers} retained marker(s) · ${x.withMeasurements} with numeric measurements · ${x.identityOnly} identity-only (${x.measurementEnvelope?.['not-supplied']??0} explicitly not supplied) · ${x.cooldownSamples} with a future recorded cooldown deadline. Retention is not a returned receipt.</div>`);}
  if(s.qolRoutePerformance?.observedSnapshots){const r=s.qolRoutePerformance;extra.push(`<div><strong>QoL route performance:</strong> ${r.acceptedVisits} visits across ${r.scopes} document/reset/version scopes · ${r.unavailableSnapshots} unavailable · ${r.rejectedOtherSnapshots} other rejected · ${r.conflictingSnapshots} conflicting snapshots${r.invalidSnapshots?` (${Object.entries(r.invalidReasons||{}).map(([k,v])=>`${esc(k)}: ${v}`).join(" · ")})`:""} · ${r.conflictingVisits} conflicting visits · ${r.stepsUnavailableVisits} visits without step detail. Producer snapshots, not added to browser totals.</div>`);}
  if(s.qolRoutePerformance?.unavailableSnapshots){const r=s.qolRoutePerformance;extra.push(`<div><strong>Route scope availability:</strong> ${Object.entries(r.unavailableOrigins||{}).map(([k,v])=>esc(k)+': '+v).join(' · ')||'unknown'}. <em>Historical unavailable scopes cannot be recovered; no inferred scope or accepted invalid snapshot.</em></div>`);}
  if(s.qolSyncCounters?.overlapSamples||s.qolSyncCounters?.ledgerSamples){const r=s.qolSyncCounters;extra.push(`<div><strong>QoL overlap and model ledger:</strong> ${r.overlapSamples} overlap samples · ${r.ledgerSamples} ledger samples. See version-scoped sampled maxima in export; no CPU attribution or imported generations.</div>`);}
  if(s.qolChatExportEvidence?.terminalMarkers||s.qolChatExportEvidence?.excludedRows){const r=s.qolChatExportEvidence;extra.push(`<div><strong>QoL Chat Export verification:</strong> ${r.terminalMarkers} operation-end markers · ${r.files.confirmed} producer-confirmed files · ${r.files.unconfirmed} unconfirmed · ${r.files.interrupted} interrupted · ${r.files.error} file errors · ${r.excludedRows} unscoped · ${r.auditMarkers??0} chain audits · ${r.repairMarkers??0} repair markers. Chain completeness is separate from native count and download outcome.</div>`);}
  if(s.qolChatExportEvidence?.terminalMarkers||s.qolChatExportEvidence?.excludedRows){
    const r=s.qolChatExportEvidence,f=r.recentFailures.at(-1),c=r.outputReceiptCoverage;
    extra.push(`<div><strong>Chat export stages:</strong> ${Object.entries(r.failureStages||{}).map(([k,v])=>esc(k)+' ×'+v).join(' · ')||'no classified failure markers'}${f?` · latest ${esc(f.stage)} / ${esc(f.errorKind??f.outcome??'unknown')}, pages ${f.pages??'unknown'}, HTTP ${f.lastHttpStatus??'unknown'}, checkpoint ${esc(f.checkpointAction??'unknown')}`:''} · file receipt ${esc(c?.file??'unknown')} · clipboard receipt ${esc(c?.clipboard??'unknown')} (${r.clipboard?.confirmed??0} producer-confirmed copies) · Android native save receipt unavailable. <em>Capture verification and output receipt are separate.</em></div>`);
  }
  if(s.qolDislikeHelperCoverage?.exactJobRouteCandidates||s.qolDislikeHelperCoverage?.flagOnlyDocuments){const r=s.qolDislikeHelperCoverage;extra.push(`<div><strong>Dislike helper route coverage:</strong> ${r.exactJobRouteCandidates} exact-job route candidates · ${r.flagOnlyDocuments} flag-only documents. Not proof of lightweight startup or vote persistence.</div>`);}
  if(s.qolListingPerformance?.coverage?.candidateRows){const p=s.qolListingPerformance,f=p.routes.favorites,c=p.cardFiltering,y=c.yieldTiming,r=c.restarts,x=p.storageListingCorrelation;
    extra.push(`<div><strong>Favorites storage churn:</strong> ${f.reads} read(s) / ${f.writes} write(s), ${f.successfulWrites} successful / ${f.failedWrites} failed / ${f.unknownWriteOutcome} unknown write outcomes · ${f.writeByteSamples} payload-size samples, ${f.approxWriteBytes==null?'unknown':formatBytes(f.approxWriteBytes)} approximate cumulative write payload · maximum read/write callback wall ${f.maxReadCallbackMs??'unknown'} / ${f.maxWriteCallbackMs??'unknown'}ms. Not physical disk traffic or CPU.</div>`);
    extra.push(`<div><strong>Card filtering:</strong> ${c.outcomes.completed} completed · ${c.outcomes.cancelled} cancelled · ${c.outcomes.error} error · ${c.outcomes.skipped+c.outcomes.unknown} skipped/unknown. ${c.positiveErrorCountEnds}/${c.reportedErrorCountSamples} ends with positive reported error count. Explicit yield timing ${y.validSamples} valid / ${y.invalidSamples} invalid / ${y.missingSamples} unavailable${y.slowestWall?` · slowest timed wall ${y.slowestWall.wallMs}ms (${y.slowestWall.activeMs}ms reported active, ${y.slowestWall.yieldMs}ms explicit yield; ${esc(y.slowestWall.outcome)})`:''}. Active-minus-yield is not CPU.</div>`);
    if(c.cancelReasons)extra.push(`<div><strong>Card cancellation reasons:</strong> ${Object.entries(c.cancelReasons).map(([k,v])=>`${esc(k)} ×${v}`).join(', ')||'none observed'}. Missing/invalid labels are unknown; no inferred cause.</div>`);
    extra.push(`<div><strong>Listing restart and storage proximity:</strong> ${r.overlappingNextStarts} overlapping next starts / ${r.nextStartWithinWindow} next starts within ${r.windowMs}ms after cancellation, of ${r.pairedCancelledSpans} paired cancelled spans. ${x.spansWithEither}/${x.eligiblePairedListingSpans} listing spans overlapped a write callback or started within ${x.afterCallbackWindowMs}ms afterward in the same forwarding document and trace group. Excluded ${p.coverage.unscopedRows} unscoped and ${p.coverage.conflictingRows} conflicting rows. Temporal candidates, not causality.</div>`);
  }
  if(s.optimizationLeads?.topRepeatedSteps?.length){
    const o=s.optimizationLeads;
    extra.push(`<div><strong>Optimization leads:</strong> ${o.eventVolume.domBatches} DOM batches · ${o.eventVolume.runtimeOperations} runtime operation markers · ${o.eventVolume.scannerMarkers} scanner markers.</div>`);
    for(const x of o.topRepeatedSteps.slice(0,5))extra.push(`<div>${esc(x.route)} / ${esc(x.step)}: ${x.calls} calls · ${x.totalWallMs} ms wall · ${x.meanWallMs} ms/call · QoL ${esc(x.version??'unknown')}.</div>`);
    extra.push(`<div class="muted">${esc(o.note)}</div>`);
  }
  if(s.mobileRecovery){const m=s.mobileRecovery;extra.push(`<div><strong>Sync / recovery evidence:</strong> ${esc(JSON.stringify(m.counts))} · quarantine maximum ${m.quarantineMax??'unavailable'} · ${m.unclassifiedReloads} unclassified reloads. ${esc(m.note)}</div>`);}
  if(s.sharedScanner?.markers){
    const x=s.sharedScanner,l=x.legacy,t=x.structured;
    extra.push(`<div><strong>Shared scanner:</strong> ${x.markers} markers · ${x.duplicates} duplicate copies · ${x.conflictingIdentities} conflicting identities · ${t.markers} structured markers. Legacy segments: ${l.segments}.</div>`);
    for(const row of l.recentSegments.slice(0,5))extra.push(`<div>Legacy scanner segment: ${row.firstRequests} → ${row.lastRequests} requests · ${row.lastCompleted} complete / ${row.lastPending} pending · ${row.requestsPerMinute??'unknown'} requests/min during observed span.</div>`);
    for(const [task,row] of Object.entries(t.tasks))extra.push(`<div>Scanner ${esc(task)}: ${row.requestAttempts} request attempts · median ${row.requestMs.medianMs??'unknown'} ms · p95 ${row.requestMs.p95Ms??'unknown'} ms · ${row.cacheHits} cache hits · ${row.reused} reused.</div>`);
    for(const [key,row] of Object.entries(t.timing))extra.push(`<div>${esc(key)}: ${row.samples} samples · median ${row.medianMs??'unknown'} ms · p95 ${row.p95Ms??'unknown'} ms.</div>`);
    if(x.additions)extra.push(`<details><summary>Extended scanner measurements and December 21 baseline</summary><pre>${esc(JSON.stringify(x.additions,null,2))}</pre></details>`);
    extra.push(`<div class="muted">${esc(x.note)}</div>`);
  }
  if (s.qolTrace?.events) {
    const t=s.qolTrace, op=t.operations||{}, lc=t.longTaskCorrelation||{};
    const proto=(t.protocols||[]).map(x=>`${esc(x.protocol)} ×${x.count}`).join(', ');
    const top=op.top?.[0];
    extra.push(`<div><strong>QoL Trace:</strong> ${t.explicitTraceEvents.toLocaleString()} detailed event(s) · ${op.count.toLocaleString()} operation span(s) · ${(op.totalMs/1000).toFixed(2)}s summed operation <em>wall time (not CPU; nested spans double count)</em> · slow ≥50ms ${op.slow50}, ≥200ms ${op.slow200}, ≥1s ${op.slow1000}${top?` · top ${esc(top.label)} ${(top.totalMs/1000).toFixed(2)}s summed wall across ${top.runs} run(s)`:''}${t.deduplicatedEvents?` · ${t.deduplicatedEvents.toLocaleString()} duplicate transport event(s) collapsed`:''}${t.sequenceGaps?` · ${t.sequenceGaps.toLocaleString()} unobserved trace sequence position(s) (not proven lost events)`:' · no internal sequence holes observed'}${proto?` · protocol ${proto}`:''}.</div>`);
    if(op.outcomes)extra.push(`<div><strong>QoL operation outcomes:</strong> ${op.outcomes.completed} completed · ${op.outcomes.cancelled} cancelled · ${op.outcomes.error} errors · ${op.outcomes.skipped} skipped · ${op.outcomes.unknown} unknown. Cancellation alone is not an error.</div>`);
    if (op.timingSummary) {const x=op.timingSummary;if(x.unionElapsedPerStreamMs!=null)extra.push(`<div><strong>QoL timing interpretation:</strong> union elapsed per page/session ${(x.unionElapsedPerStreamMs/1000).toFixed(2)}s (may overlap between tabs)${x.activeSamples?` · ${x.activeSamples} QoL-reported active sample(s), ${(x.reportedActiveSumMs/1000).toFixed(2)}s summed`:''}${x.synchronousCallSamples?` · ${x.synchronousCallSamples} initial synchronous-call sample(s), ${(x.reportedSynchronousCallSumMs/1000).toFixed(2)}s summed`:''}${x.queueSamples?` · ${x.queueSamples} queue-delay sample(s), ${(x.reportedQueueDelaySumMs/1000).toFixed(2)}s summed`:''}. <em>QoL active and synchronous timings are estimates supplied by QoL, not a CPU profiler. Do not subtract them from wall time to infer CPU time.</em></div>`);}
    if(t.sourceAggregates?.reports){const a=t.sourceAggregates;extra.push(`<div><strong>QoL Normal-mode aggregates:</strong> ${a.reportedItems.toLocaleString()} source-reported summarized event(s) across ${a.reports} aggregation report(s) · ${a.operationItems.toLocaleString()} operation item(s) · ${a.networkItems.toLocaleString()} network item(s)${a.top?.[0]?` · top ${esc(a.top[0].feature)} / ${esc(a.top[0].name)} (${a.top[0].count.toLocaleString()})`:''}. <em>These were summarized by QoL, not individually observed spans or CPU measurements; detailed span counts above intentionally exclude them.</em></div>`);}
    if(t.sequenceCoverage?.unobservedPositions){const c=t.sequenceCoverage;extra.push(`<div><strong>Trace sequence coverage:</strong> ${c.unobservedPositions.toLocaleString()} unobserved position(s) across ${c.streams} stream(s); QoL reported at least ${c.knownCoalesced.toLocaleString()} cumulative coalesced trace(s) in ${c.sourceAggregationReports} aggregation report(s). <em>These totals do not match one-to-one, and sequence holes alone do not establish transport loss.</em></div>`);}
    if(t.traceVolume?.topFamilies?.[0])extra.push(`<div><strong>Trace event volume:</strong> top families ${t.traceVolume.topFamilies.slice(0,5).map(x=>`${esc(x.family)} ×${x.count.toLocaleString()}`).join(' · ')}. <em>These routine events remain in raw exports; Interesting only hides routine noise from the UI.</em></div>`);
    if (op.attribution && op.count) {
      const a=op.attribution;
      extra.push(`<div><strong>QoL trigger/reason coverage:</strong> direct triggers ${a.directTriggers}/${op.count} · inherited from parent ${a.inheritedTriggers} · missing triggers ${a.missingTriggers} · explicit reasons ${a.explicitReasons}/${op.count}. <em>Parent context is marked as inherited, not a confirmed direct trigger. Missing means QoL did not publish a usable diagnostic label.</em></div>`);
      if (a.topReasons?.length) extra.push(`<div><strong>Top QoL work by trigger and reason (wall time):</strong> ${a.topReasons.slice(0,6).map(row=>`${esc(row.feature)} / ${esc(row.operation)} ← ${esc(row.trigger)}${row.triggerSource==='parent'?' (parent)':''} · reason ${esc(row.reason)} · ${row.runs} run(s), ${(row.totalMs/1000).toFixed(2)}s total, ${row.maxMs.toFixed(1)}ms max`).join(' | ')}.</div>`);
      if (a.slowExamples?.length) extra.push(`<div><strong>Slowest QoL operations with attribution:</strong> ${a.slowExamples.slice(0,5).map(row=>`${esc(row.feature)} / ${esc(row.operation)} · ${row.durationMs.toFixed(1)}ms wall${Number.isFinite(row.activeMs)?` (${row.activeMs.toFixed(1)}ms QoL-reported active)`:''}${Number.isFinite(row.synchronousCallMs)?` · ${row.synchronousCallMs.toFixed(1)}ms reported initial synchronous call`:''}${Number.isFinite(row.queueDelayMs)?` · ${row.queueDelayMs.toFixed(1)}ms reported queue delay`:''} · trigger ${esc(row.trigger)}${row.triggerSource==='parent'?' (parent)':''} · reason ${esc(row.reason)} · phase ${esc(row.phase)} · outcome ${esc(row.outcome)}`).join(' | ')}. <em>Wall time is not CPU time. Timings and labels are only as complete as QoL's reported events.</em></div>`);
    }
    if (t.scheduler?.events) extra.push(`<div><strong>QoL scheduler:</strong> ${t.scheduler.events} event(s) · deferred ${t.scheduler.deferred} · coalesced ${t.scheduler.coalesced} · skipped ${t.scheduler.skipped}${t.scheduler.queueDelaySamples?` · queue delay avg ${t.scheduler.avgQueueDelayMs.toFixed(1)}ms / p95 ${t.scheduler.p95QueueDelayMs.toFixed(1)}ms`:''}.</div>`);
    if (t.storage?.events) extra.push(`<div><strong>QoL storage trace:</strong> ${t.storage.events} event(s) · reads ${t.storage.reads} / writes ${t.storage.writes} · ${(t.storage.totalMs/1000).toFixed(2)}s measured${t.storage.top?.[0]?` · top ${esc(t.storage.top[0].backend)}:${esc(t.storage.top[0].key)} ${(t.storage.top[0].totalMs/1000).toFixed(2)}s`:''}.</div>`);
    if (t.optionsDiagnostics?.observed) {
      const d=t.optionsDiagnostics;
      const fmt = row => `${esc(row.manager || row.key || row.keys?.join(', ') || row.subtype)}${row.otherKeyCount ? ` +${row.otherKeyCount} other key(s)` : ''} · ${row.durationMs.toFixed(1)}ms wall${Number.isFinite(row.chromeCallbackWallMs)?` · callback ${row.chromeCallbackWallMs.toFixed(1)}ms`:''}${Number.isFinite(row.largeStoreWallMs)?` · paging wait ${row.largeStoreWallMs.toFixed(1)}ms`:''}${Number.isFinite(row.pages)?` · ${row.pages} pages`:''}${Number.isFinite(row.records)?` · ${row.records.toLocaleString()} records`:''}${Number.isFinite(row.shown)?` · ${row.shown} shown / ${row.total ?? '?'} total`:''} · QoL ${esc(row.version)} · ${new Date(row.ts).toISOString()}`;
      extra.push(`<div><strong>QoL Settings diagnostics:</strong> ${d.observed} forwarded event(s), ${d.timed} with measured duration. <em>${esc(d.interpretation)}</em></div>`);
      for(const [kind,label] of [['storage','Settings storage calls'],['paging','Settings paged reads'],['render','Settings manager renders'],['other','Other Settings work']]) {
        const rows=d.slowExamples[kind]||[];
        if(rows.length)extra.push(`<div><strong>${label} (slowest):</strong> ${rows.slice(0,3).map(fmt).join(' | ')}.</div>`);
      }
    }
    if (t.featureDiagnostics?.observed) {
      const d=t.featureDiagnostics;
      extra.push(`<div><strong>QoL feature evidence:</strong> ${d.observed} retained marker(s) · ${d.features.map(f=>`${esc(f.feature)}: ${f.observed}${f.markersWithoutMetrics?` (${f.markersWithoutMetrics} without metrics)`:''}`).join(' | ')}. <em>${esc(d.note)}</em></div>`);
      for(const f of d.features) {
        const latest=f.recent.at(-1);if(!latest)continue;
        const details=Object.entries(latest).filter(([k])=>!['ts','diagnosticEvent','source','backgroundTs'].includes(k)).map(([k,v])=>`${esc(k)}=${esc(String(v))}`).join(' · ');
        extra.push(`<div><strong>${esc(f.feature)} — latest retained marker:</strong> ${esc(latest.diagnosticEvent)}${details?` · ${details}`:' · no detail metrics retained'}.</div>`);
      }
    }
    if(t.ratingLookup&&(t.ratingLookup.detailed||t.ratingLookup.aggregated||t.ratingLookup.ratingSummaries)){
      const l=t.ratingLookup;
      extra.push(`<div><strong>QoL message-count/rating lookup:</strong> ${l.detailed} detailed completion(s) · ${l.aggregated} aggregated request observation(s) · ${l.failed} observed failures · mean ${l.meanMs===null?'unknown':Math.round(l.meanMs)+' ms'} · rating availability ${l.ratingSummaries?'see explicit summary':'unknown (no summary)'}. <em>${esc(l.note)}</em></div>`);
    }
    if (t.network?.events) extra.push(`<div><strong>QoL network trace:</strong> ${t.network.completed} completed request(s) · ${t.network.errors} error(s) · ${(t.network.totalMs/1000).toFixed(2)}s measured request time${t.network.top?.[0]?` · top ${esc(t.network.top[0].feature)} ${esc(t.network.top[0].endpoint)}`:''}.</div>`);
    if (t.workers?.events) extra.push(`<div><strong>QoL workers:</strong> ${t.workers.events} trace event(s) · starts ${t.workers.starts} · ready ${t.workers.ready} · jobs ${t.workers.jobs} · throttled ${t.workers.throttled} · restarts ${t.workers.restarts} · closed ${t.workers.closed}.</div>`);
    if (lc.supported && lc.operationSpansAvailable > 0) extra.push(`<div><strong>Long Task ↔ explicit QoL span correlation:</strong> ${lc.longTasksOverlappingQol}/${lc.longTasksChecked} timestamped Long Task(s) overlapped QoL operation span(s), with ${(lc.totalOverlapMs/1000).toFixed(2)}s aggregate interval overlap${lc.topFeatures?.[0]?` · most overlap ${esc(lc.topFeatures[0].feature)} ${(lc.topFeatures[0].overlapMs/1000).toFixed(2)}s`:''}. <em>Overlap is correlation, not automatic proof of causation.</em></div>`);
    if (lc.topTriggerOverlaps?.length) extra.push(`<div><strong>Long Task overlap by QoL trigger/reason:</strong> ${lc.topTriggerOverlaps.slice(0,5).map(row=>`${esc(row.feature)} / ${esc(row.operation)} ← ${esc(row.trigger)}${row.triggerSource==='parent'?' (parent)':''} · reason ${esc(row.reason)} · ${row.longTasks} task(s), ${row.overlapMs.toFixed(1)}ms interval overlap`).join(' | ')}. <em>Nested operation spans can overlap the same task; context-group totals must not be added together.</em></div>`);
    if (lc.stallExamples?.length) extra.push(`<div><strong>Slow Long Task ↔ QoL context samples:</strong> ${lc.stallExamples.slice(0,4).map(row=>`${new Date(row.ts).toISOString()} · ${row.durationMs.toFixed(1)}ms task · ${row.candidateOperations.map(op=>`${esc(op.feature)} / ${esc(op.operation)} ← ${esc(op.trigger)} · ${esc(op.reason)} (${op.overlapMs.toFixed(1)}ms)`).join(', ')}`).join(' | ')}. <em>Matching times do not identify the executing script or prove causation.</em></div>`);
  }
  const vd = s.versionDiagnostics || {};
  if ((vd.qolVersions || []).length) {
    const versions = vd.qolVersions.map(x => `${esc(x.version)} (${x.pages} page${x.pages===1?'':'s'})`).join(' → ');
    const overlap = vd.mixedQolVersionOverlap ? ` · mixed-version overlap ${(vd.mixedQolVersionOverlap.durationMs/60000).toFixed(1)} min; older tabs were still emitting after ${esc(vd.mixedQolVersionOverlap.newestVersion)} first appeared` : '';
    extra.push(`<div><strong>QoL versions in loaded sample:</strong> ${versions}${overlap}.</div>`);
  }
  if(vd.qolRuntimeVersionCoverage){const c=vd.qolRuntimeVersionCoverage;extra.push(`<div><strong>QoL runtime version coverage:</strong> ${c.documentCoverage.singleVersion} single-version document(s), ${c.documentCoverage.multipleVersions} mixed, ${c.documentCoverage.conflictingOrInvalid} conflicting/invalid, ${c.documentCoverage.noVersion} with no version evidence. ${c.attribution.explicit} explicit rows, ${c.attribution['single-version-document-context']} contextual rows; remaining rows not attributed. Context is not proof of installed version or runtime connection.</div>`);}
  if ((vd.inspectorVersions || []).length > 1) extra.push(`<div><strong>Inspector runtimes in loaded sample:</strong> ${vd.inspectorVersions.map(x => `${esc(x.version)} (${x.pageStarts} page start${x.pageStarts===1?'':'s'})`).join(' → ')}. <em>Already-open tabs can keep an older content script until reload/navigation.</em></div>`);
  const ac = s.attributionCounts;
  if (Object.values(ac).some(Boolean)) extra.push(`<div><strong>Attribution:</strong> confirmed QoL ${ac.qolConfirmed}, likely QoL ${ac.qolLikely}, native SpicyChat ${ac.spicychatNative}, third-party ${ac.thirdParty}, other extension ${ac.otherExtension}, unknown/mixed ${ac.unknownMixed}.</div>`);
  if(s.nativeNavigation?.clicks||s.nativeNavigation?.results){const n=s.nativeNavigation;extra.push(`<div><strong>Native navigation:</strong> ${n.clicks} click(s) · ${n.results} follow-up(s) · ${n.sampled} comparable same-mode sample(s) · ${n.otherMenuChanged} same-mode other-menu change candidate(s) · ${n.miniToFull} mini→full menu activation(s), target open ${n.miniTargetOpened}, closed ${n.miniTargetClosed} · linked prior target toggled ${n.priorToggle}, preserved ${n.priorPreserved}, unknown ${n.priorUnknown} · linked other menu changed ${n.crossModeOtherChanged} · ${n.unpaired} unpaired / ${n.ambiguous} ambiguous correlation(s). <em>${esc(n.note)}</em></div>`);for(const r of n.recent.slice(0,5))extra.push(`<div>${esc(r.control)} · ${esc(r.before?.mode||'unknown')} → ${esc(r.after?.mode||'unknown')} · ${esc(r.reason)}${r.changedMenus.length?' · changed: '+esc(r.changedMenus.join(', ')):''}${r.transition?' · prior collapse '+esc(String(r.transition.priorCollapseRef??'unknown'))+' · target '+esc(r.transition.targetRelation)+' · other '+esc(r.transition.otherRelation):''}</div>`);}
  if (s.domSummary.batches) extra.push(`<div><strong>DOM churn:</strong> ${s.domSummary.totalMutations.toLocaleString()} mutations · ${s.domSummary.qolOwned.toLocaleString()} QoL-owned · ${s.domSummary.qolRelated.toLocaleString()} direct/owned ds-related · ${s.domSummary.noOp.toLocaleString()} no-op${s.domSummary.topPatterns[0] ? ` · top: ${esc(s.domSummary.topPatterns[0].pattern)} ×${s.domSummary.topPatterns[0].count}` : ''}.</div>`);
  if(s.captureHealth?.observerHiddenReplyCheckPassesSkipped!=null||s.captureHealth?.observerFastPatternCacheHits!=null)extra.push(`<div><strong>Observer reuse:</strong> ${s.captureHealth.observerHiddenReplyCheckPassesSkipped??'unknown'} hidden reply-check passes skipped · ${s.captureHealth.observerFastPatternCacheHits??'unknown'} callback-local pattern cache hits. Counts, not measured CPU savings.</div>`);
  if (s.captureHealth?.pressureSnapshots) extra.push(`<div><strong>Page pressure:</strong> ${s.captureHealth.pressureSnapshots} snapshot(s) · max ${s.captureHealth.maxDomElements.toLocaleString()} DOM element(s)${s.captureHealth.maxMountedMessages ? ` · max ${s.captureHealth.maxMountedMessages} mounted message(s)` : ''}${s.captureHealth.maxJsHeapUsedBytes ? ` · max JS heap ${formatBytes(s.captureHealth.maxJsHeapUsedBytes)}` : ''}${s.captureHealth.maxResourceEntries ? ` · max ${s.captureHealth.maxResourceEntries} Resource Timing entries` : ''}${s.captureHealth.resourceTimingBufferFullEvents ? ` · buffer-full events ${s.captureHealth.resourceTimingBufferFullEvents} · clear attempts ${s.captureHealth.resourceTimingBufferClearAttempts||0} / ${s.captureHealth.resourceTimingBufferClears||0} succeeded${s.captureHealth.resourceTimingBufferClearFailures ? ` / ${s.captureHealth.resourceTimingBufferClearFailures} failed` : ''}` : ''}${s.captureHealth.observerFastModeCallbacks ? ` · fast observer ${s.captureHealth.observerFastModeCallbacks} callback(s) / ${s.captureHealth.observerFastModeMutations.toLocaleString()} mutation(s)` : ''}.</div>`);
  if (s.captureHealth && (s.captureHealth.pageFreezes || s.captureHealth.pageResumes || s.captureHealth.discardedPageStarts)) extra.push(`<div><strong>Browser page lifecycle (not Long Tasks):</strong> freeze ${s.captureHealth.pageFreezes} · resume ${s.captureHealth.pageResumes} · discarded/reloaded starts ${s.captureHealth.discardedPageStarts} · pagehide ${s.captureHealth.pageHides} · pageshow ${s.captureHealth.pageShows}. <em>Page freeze is a browser lifecycle signal, not a measured multi-second main-thread stall.</em></div>`);
  if (s.longTaskAttribution?.longTasks) extra.push(`<div><strong>Long Task attribution candidates:</strong> ${s.longTaskAttribution.loafFrameOverlap} / ${s.longTaskAttribution.longTasks} tasks overlapped Long Animation Frames; ${s.longTaskAttribution.loafScriptCandidates} had at least one script-source category, ${s.longTaskAttribution.captureTimeQolOperationOverlap ?? s.longTaskAttribution.explicitQolOperationOverlap} had explicit capture-time QoL overlap markers. Export-time reconstruction: ${s.longTaskAttribution.reconstructedQolOperationOverlap == null ? 'unavailable (no usable operation spans or task intervals)' : `${s.longTaskAttribution.reconstructedQolOperationOverlap}/${s.longTaskAttribution.reconstructedQolTasksChecked} timestamped tasks overlapped recorded QoL spans`}. These are separate evidence layers, not additive or proof of causation.</div>`);
  if (s.layoutShiftDiagnostics?.captureScopes) {const l=s.layoutShiftDiagnostics;extra.push(`<div><strong>Layout shifts (retained top-document observations, not full CLS):</strong> ${l.retainedEntries} entries · ${l.excludedRecentInput} recent-input exclusions · ${l.omittedEntries} omitted entries · largest observed window ${l.maxObservedWindow==null?'unavailable':l.maxObservedWindow.toFixed(4)} · ${l.capabilities.active} active / ${l.capabilities.unsupported} unsupported / ${l.capabilities['observer-failed']} failed capture intervals.</div>`);}
  if (s.scrollAndInput?.scrollWindows || s.scrollAndInput?.slowInputEvents) extra.push(`<div><strong>Scroll &amp; input:</strong> ${s.scrollAndInput.scrollWindows} human-input-correlated scroll window(s) · ${s.scrollAndInput.scrollFrameGapsOver100ms} sampled frame gap(s) &gt;100ms · ${s.scrollAndInput.scrollLinkedLongTasks} temporally overlapping Long Task(s) · ${s.scrollAndInput.slowInputEvents} slow Event Timing entry/entries. These are correlations, not causality.</div>`);
  if (s.generationRender?.count) extra.push(`<div><strong>Reply timing confidence:</strong> ${s.generationRender.repliesAlreadyPresentAtResponse||0} reply/replies already present at network observation; ${s.generationRender.verifiedPostResponseReplySamples||0} exact post-response reply node matches; ${s.generationRender.tentativeDomSignals||0} tentative DOM-change signals · ${s.generationRender.timingConfidence?.noResponseDomSignal||0} without a DOM signal · ${s.generationRender.timingConfidence?.delayedOrLimited||0} late/limited checks. None of these is a direct measurement of first visible text.</div>`);
  if (s.generationRender?.domMatchOutcomes?.length) extra.push(`<div><strong>Generation DOM checks:</strong> ${s.generationRender.domMatchOutcomes.slice(0,5).map(x=>`${esc(x.label)} (${x.count})`).join(' · ')}.</div>`);
  if (s.captureHealth?.captureChecks) {const c=s.captureHealth.captureChecks;extra.push(`<div><strong>QoL tracing status:</strong> opt-in enabled in ${c.qolCaptureOn} captured page/settings state(s), disabled in ${c.qolCaptureOff}; ${c.qolTracesReceived} trace-received signal(s), ${c.qolHandshakeOnly} handshake-only signal(s), ${c.qolNoTrace} no-response signal(s). Check opt-in and whether meaningful operations occurred before concluding the protocol is broken.</div>`);}
  if (s.captureHealth && (s.captureHealth.inspectorSelfThrottleEvents || s.captureHealth.aggregatedThirdPartyResourceRequests || s.captureHealth.aggregatedWorkerResourceRequests || s.captureHealth.aggregatedTrackerErrors || s.captureHealth.resourceTimingProactiveClears)) extra.push(`<div><strong>Inspector self-protection:</strong> throttle notices ${s.captureHealth.inspectorSelfThrottleEvents || 0}${s.captureHealth.inspectorSelfThrottleEvents ? ` (${(s.captureHealth.inspectorSelfThrottleUnionMs/1000).toFixed(1)}s page-lifecycle-bounded windows; ${(s.captureHealth.inspectorSelfThrottleReportedUnionMs/1000).toFixed(1)}s announced upper-bound windows; ${s.captureHealth.inspectorSelfThrottleAfterPageClose||0} already hidden/frozen)` : ''} · aggregated third-party resource timings ${s.captureHealth.aggregatedThirdPartyResourceRequests || 0} · aggregated QoL-worker resource timings ${s.captureHealth.aggregatedWorkerResourceRequests || 0} · proactive Resource Timing clears ${s.captureHealth.resourceTimingProactiveClears || 0} · aggregated tracker/resource errors ${s.captureHealth.aggregatedTrackerErrors || 0}.</div>`);
  if (s.captureHealth && (s.captureHealth.inspectorObserverMs || s.captureHealth.inspectorFlushMs)) {
    const slow = s.captureHealth.observerBatchesOver50ms || 0;
    const warning = (s.captureHealth.avgObserverCallbackMs || 0) >= 4 || slow > 0
      ? ` <strong>Capture-overhead warning:</strong> observer work is high enough to potentially perturb this page; interpret performance comparisons cautiously.`
      : '';
    const actualCb = s.captureHealth.maxObserverCallbackMs ? ` · worst measured callback ${s.captureHealth.maxObserverCallbackMs.toFixed(1)} ms · callbacks ≥16 ms ${s.captureHealth.observerCallbacksOver16ms || 0}, ≥50 ms ${s.captureHealth.observerCallbacksOver50ms || 0}` : '';
    const fastReasons = (s.captureHealth.observerFastModeReasons || []).length ? ` · fast-mode reasons ${s.captureHealth.observerFastModeReasons.map(x=>`${esc(x.value)} ×${x.count}`).join(', ')}` : '';
    extra.push(`<div><strong>Inspector DOM bookkeeping:</strong> ${s.captureHealth.inspectorObserverMs.toFixed(1)} ms inside MutationObserver callbacks + ${s.captureHealth.inspectorFlushMs.toFixed(1)} ms preparing stored batches across ${s.captureHealth.observerCallbacks.toLocaleString()} callback(s) · avg ${(s.captureHealth.avgObserverCallbackMs || 0).toFixed(2)} ms/callback · worst stored 500ms batch ${(s.captureHealth.maxObserverBatchMs || 0).toFixed(1)} ms · stored batches ≥16 ms ${s.captureHealth.observerBatchesOver16ms || 0}, ≥50 ms ${slow}${actualCb}${fastReasons}. <em>This measures Inspector's own DOM capture work, not page work.</em>${warning}</div>`);
  }
  if (s.chatDomPressure?.maxMountedMessages || s.chatDomPressure?.historyResponses) {
    const buckets = Object.entries(s.chatDomPressure.longTaskBuckets || {}).map(([k,x]) => `${k} msg: ${x.count}/${(x.totalMs/1000).toFixed(1)}s`).join(', ');
    extra.push(`<div><strong>Large-chat pressure:</strong> max ${s.chatDomPressure.maxMountedMessages || 'n/a'} mounted message node(s) · successful history responses ${s.chatDomPressure.historyResponses}${s.chatDomPressure.historyFailures ? ` · ${s.chatDomPressure.historyFailures} failed history response(s)` : ''}${s.chatDomPressure.olderHistoryPages ? ` (${s.chatDomPressure.olderHistoryPages} older-page load${s.chatDomPressure.olderHistoryPages===1?'':'s'})` : ''}${s.chatDomPressure.resourceOnlyHistoryPages ? ` · ${s.chatDomPressure.resourceOnlyHistoryPages} resource-only history timing(s)${s.chatDomPressure.resourceOnlyOlderHistoryPages ? ` (${s.chatDomPressure.resourceOnlyOlderHistoryPages} cursor page${s.chatDomPressure.resourceOnlyOlderHistoryPages===1?'':'s'})` : ''}` : ''}${s.chatDomPressure.maxReportedMessages ? ` · API-reported messages ${s.chatDomPressure.maxReportedMessages}` : ''}${buckets ? ` · Long Tasks by mounted size: ${esc(buckets)}` : ''}.</div>`);
  }
  if (s.longTasks) extra.push(`<div><strong>Long Task ↔ DOM:</strong> ${s.domLongCorrelation.within500ms}/${s.longTasks} within 500 ms · ${s.domLongCorrelation.within1000ms}/${s.longTasks} within 1s · ${s.longTaskAttribution?.reconstructedQolOperationOverlap == null ? "QoL span overlap unavailable" : `${s.qolOverlappedLongTasks} overlapped reconstructed completed QoL operation span(s)`}.</div>`);
  if (s.connectivity?.offlineWindows) extra.push(`<div><strong>Connectivity:</strong> ${s.connectivity.offlineWindows} offline window(s) · ${(s.connectivity.totalOfflineMs/1000).toFixed(1)}s total · longest ${(s.connectivity.longestOfflineMs/1000).toFixed(1)}s · first-party failures near outage ${s.connectivity.firstPartyFailuresNearOutage} · page starts within 60s of reconnect ${s.connectivity.reconnectPageStarts}. <em>Browser online/offline is a connectivity hint, not proof of a SpicyChat outage.</em></div>`);
  if (s.longAnimationFrames) extra.push(`<div><strong>Long Animation Frames:</strong> ${s.longAnimationFrames} frame(s) · ${(s.longAnimationFrameTotalMs/1000).toFixed(1)}s duration · ${(s.longAnimationFrameBlockingMs/1000).toFixed(1)}s blocking${s.topLongAnimationFrameScripts[0] ? ` · top script: ${esc(s.topLongAnimationFrameScripts[0].source)} (${(s.topLongAnimationFrameScripts[0].totalMs/1000).toFixed(1)}s)` : ''}.</div>`);
  if (Object.keys(s.longTaskInteraction).length) extra.push(`<div><strong>Long Tasks by page state:</strong> ${Object.entries(s.longTaskInteraction).map(([k,x]) => `${esc(k)} ${x.count}/${(x.totalMs/1000).toFixed(1)}s`).join(', ')}.</div>`);
  if (s.authStorms.length) extra.push(`<div><strong>401 storms:</strong> ${s.authStorms.length} invalid/expired-token storm(s). Attribution: ${Object.entries(s.invalidTokenAttribution).map(([k,v]) => `${esc(k)} ${v}`).join(', ') || 'unknown'}.</div>`);
  if (s.authRefreshRaces?.count) extra.push(`<div><strong>Auth refresh race:</strong> ${s.authRefreshRaces.count} invalid-token request(s) fired while a successful OAuth refresh was already in flight. Latest refresh completed ${s.authRefreshRaces.races.at(-1)?.refreshCompletedAfter401Ms ?? '?'} ms after the 401.</div>`);
  if (s.recommendationFeedback?.count || s.recommendationFeedback?.workerPages) {
    const r=s.recommendationFeedback;
    const attempts = r.ratingPosts != null ? ` · rating POSTs ${r.ratingPosts.toLocaleString()}${r.corsPreflights!=null ? ` · CORS preflights ${r.corsPreflights.toLocaleString()}` : ''}` : '';
    const retries = r.retries ? ` · retries ${r.retries}${r.retriedTransactions ? ` across ${r.retriedTransactions} action(s)` : ''}` : '';
    const actions = Object.entries(r.byAction||{}).map(([k,v])=>`${esc(k)} ${v}`).join(', ');
    extra.push(`<div><strong>Recommendation feedback:</strong> ${r.count||0} bot action(s) · ${r.successes||0} succeeded${r.failures ? ` · ${r.failures} failed` : ''}${r.noResponse ? ` · ${r.noResponse} no response` : ''} · sources ${Object.entries(r.bySource||{}).map(([k,v])=>`${esc(k)} ${v}`).join(', ') || 'unknown'}${actions ? ` · actions ${actions}` : ''}${attempts}${retries}${r.duplicateItems?.length ? ` · ${r.duplicateItems.length} bot ID(s) acted on again later` : ''}.</div>`);
    if (r.workerPages) {
      const wp=r.workerPerformance||{};
      const domRange=wp.domElementsMin!=null&&wp.domElementsMax!=null?` · DOM ${wp.domElementsMin.toLocaleString()}–${wp.domElementsMax.toLocaleString()}`:'';
      const heapRange=wp.jsHeapUsedMinBytes!=null&&wp.jsHeapUsedMaxBytes!=null?` · JS heap ${formatBytes(wp.jsHeapUsedMinBytes)}–${formatBytes(wp.jsHeapUsedMaxBytes)}`:'';
      extra.push(`<div><strong>QoL recommendation-feedback worker (mode may be unknown):</strong> ${r.workerPages} page(s) · ${r.jobCount||0} job(s) · ${r.workerRatingActions||0} action(s), ${r.workerSuccesses||0} succeeded${r.workerFailures?` / ${r.workerFailures} failed`:''} · ${r.uniqueBotIds||0} unique bot ID(s) · runtime ${(r.wallClockMs/60000).toFixed(2)}m · POST median ${(r.postLatencyMedianMs||0).toFixed(1)}ms / p95 ${(r.postLatencyP95Ms||0).toFixed(1)}ms · request spacing median ${(r.requestSpacingMedianMs||0).toFixed(1)}ms · detected cooldowns ${r.detectedCooldownPauses||0} · Long Tasks ${wp.longTasks||0}/${((wp.longTaskMs||0)/1000).toFixed(2)}s · LoAFs ${wp.longAnimationFrames||0}/${((wp.loafBlockingMs||0)/1000).toFixed(2)}s block${domRange}${heapRange}.</div>`);
    }
  }
  if (s.chatGenerationSummary.count) extra.push(`<div><strong>Chat generations:</strong> ${s.chatGenerationSummary.count} · classifier true ${s.chatGenerationSummary.nsfwTrue} / false ${s.chatGenerationSummary.nsfwFalse} · ${s.chatGenerationSummary.classifierFlips} flip(s) · avg ${(s.chatGenerationSummary.avgMs/1000).toFixed(1)}s. <em>Per-message classifier only.</em></div>`);
  if (s.generationRender?.count) { const g=s.generationRender; const buckets=(g.mountedMessageBuckets||[]).map(x=>`${x.label}: ${(x.avgLongTaskMs/1000).toFixed(2)}s avg`).join(', '); extra.push(`<div><strong>Post-generation render (${(g.windowMs/1000).toFixed(0)}s window):</strong> ${g.count} generation(s) · avg Long Task ${(g.avgLongTaskMs/1000).toFixed(2)}s · median ${(g.medianLongTaskMs/1000).toFixed(2)}s · p95 ${(g.p95LongTaskMs/1000).toFixed(2)}s · avg LoAF blocking ${(g.avgLoafBlockingMs/1000).toFixed(2)}s · ${g.generationsOver1sPostBlock} generation(s) with ≥1s post-response Long Tasks${g.medianResponseDomSignalMs!=null ? ` · median tentative DOM-change signal ${g.medianResponseDomSignalMs.toFixed(0)}ms` : ''}${g.missingResponseDomSignal ? ` · ${g.missingResponseDomSignal} generation(s) without confirmed DOM signal` : ''}${g.legacyFirstMessageDomSamples ? ` · ${g.legacyFirstMessageDomSamples} legacy/unverified DOM sample(s) excluded` : ''}${g.mountedMessageScaling ? ` · mounted-message slope ${g.mountedMessageScaling.slope.toFixed(1)} ms/msg (R² ${g.mountedMessageScaling.r2.toFixed(2)})` : ''}${buckets ? ` · by mounted size: ${esc(buckets)}` : ''}.</div>`); const routes=(g.routeSummaries||[]).map(r=>`${r.routeKind==='story'?'Story':'/chat'}: ${r.count} gen · ${(r.avgLongTaskMs/1000).toFixed(2)}s avg${r.maxMounted!=null?` · mounted ${r.minMounted}-${r.maxMounted}`:''}${r.mountedMessageScaling?` · slope ${r.mountedMessageScaling.slope.toFixed(1)} ms/msg`:''}`).join(' | '); if(routes) extra.push(`<div><strong>Generation render by route:</strong> ${esc(routes)}.</div>`); }
  if (s.generationRender?.replyTextObservations) { const g=s.generationRender;extra.push(`<div><strong>Exact reply text witness:</strong> ${g.replyTextObservations} reply container(s) with nonempty text and layout geometry · ${g.replyTextAfterResponseSamples} observed after response${g.medianReplyTextObservedMs!=null?` (median ${g.medianReplyTextObservedMs.toFixed(0)}ms)`:''} · ${g.replyTextAlreadyPresentAtResponse} already present at response. <em>Observation is not first paint or verified screen visibility. Content is not saved.</em></div>`); }
  if (s.mainResourceTiming?.aggregateTimingObservations) { const r=s.mainResourceTiming;extra.push(`<div><strong>Page resource timing:</strong> ${r.aggregateTimingObservations.toLocaleString()} ordinary timing observation(s) in ${r.summaryEvents} aggregate event(s) · ${r.apiTimingObservations.toLocaleString()} API · ${r.staticTimingObservations.toLocaleString()} static/app · ${r.thirdPartyTimingObservations.toLocaleString()} third-party · ${r.individualTimingObservations} individual outlier(s). <em>These timings may describe the same requests as HTTP response events; they are not additional requests.</em></div>`); }
  if (s.workerResources?.requests) { const w=s.workerResources,top=(w.top||[]).slice(0,4).map(x=>`${x.workerRole} ${x.endpointGroup}: ${x.requests} timing(s) · avg ${x.avgDurationMs.toFixed(0)}ms · max ${x.maxDurationMs.toFixed(0)}ms`).join(' | '); extra.push(`<div><strong>QoL worker resources:</strong> ${w.requests.toLocaleString()} Resource Timing observation(s) across ${w.pagesWithSummary} page(s) in ${w.summaryEvents} summary event(s) · ${w.staticAssetTimingObservations} static/third-party timing(s), ${w.apiTimingObservations} API timing(s)${top?` · ${esc(top)}`:''}. <em>Timing observations can overlap observed HTTP responses; these are not unique requests.</em></div>`); }
  if (s.recentPerformance?.available) { const r=s.recentPerformance.recent,p=s.recentPerformance.previous,mins=s.recentPerformance.windowMs/60000; extra.push(`<div><strong>Recent performance:</strong> last ${mins.toFixed(0)}m Long Tasks ${(r.longTaskMs/1000).toFixed(1)}s vs prior ${(p.longTaskMs/1000).toFixed(1)}s${s.recentPerformance.longTaskRatio!=null ? ` (${s.recentPerformance.longTaskRatio.toFixed(1)}×)` : ''} · LoAF block ${(r.loafBlockingMs/1000).toFixed(1)}s vs ${(p.loafBlockingMs/1000).toFixed(1)}s · DOM ${r.domMutations.toLocaleString()} vs ${p.domMutations.toLocaleString()} · generations ${r.generations} vs ${p.generations}.</div>`); }
  if (s.autoLagSpikes?.count) extra.push(`<div><strong>Automatic lag spikes:</strong> ${s.autoLagSpikes.count} trigger(s) captured; each adds immediate + 10s page-pressure context with a 30s cooldown.</div>`);
  if (s.pageHotspots?.length) extra.push(`<div><strong>Worst page instance:</strong> ${esc(s.pageHotspots[0].dominantRoute || routeLabel(s.pageHotspots[0].pageUrl))} · ${(s.pageHotspots[0].longTaskMs/1000).toFixed(1)}s Long Tasks / ${s.pageHotspots[0].longTasks} · ${s.pageHotspots[0].domMutations.toLocaleString()} mutations over ${(s.pageHotspots[0].durationMs/60000).toFixed(1)}m${s.pageHotspots[0].routeChanges ? ` · ${s.pageHotspots[0].routeChanges} SPA route change(s)` : ''}.</div>`);
  if (s.pagePressureGrowth?.length) { const p=s.pagePressureGrowth[0]; extra.push(`<div><strong>Largest DOM pressure growth:</strong> ${esc(p.maxRoute)} · ${p.baselineDom.toLocaleString()} → ${p.maxDom.toLocaleString()} element(s) (${p.growth>=0?'+':''}${p.growth.toLocaleString()})${p.largestJump?.delta ? ` · largest sampled jump +${p.largestJump.delta.toLocaleString()}` : ''}${p.maxMountedMessages ? ` · max ${p.maxMountedMessages} mounted message(s)` : ''}${p.maxResourceEntries ? ` · Resource Timing ${p.maxResourceEntries}` : ''}.</div>`); }
  if (s.duplicateResponses.length) extra.push(`<div><strong>Repeated identical responses in the same page session:</strong> ${s.duplicateResponses.slice(0,4).map(x => `${esc(x.endpoint)} (${x.avoidableResponses} extra across ${x.repeatedPages} page${x.repeatedPages===1?'':'s'})`).join(', ')}</div>`);
  if (s.listingRefill?.workerPages) { const b=s.listingRefill.batches?.[s.listingRefill.batches.length-1]; extra.push(`<div><strong>Listing refill helpers:</strong> ${s.listingRefill.workerPages} page boot(s) across ${s.listingRefill.uniqueTabs} tab(s) · ${s.listingRefill.networkResponses} network response(s) · ${s.listingRefill.bannerResponses} banner response(s) · ${s.listingRefill.searchResponses} search response(s)${s.listingRefill.searchRecoveredFailovers ? ` · ${s.listingRefill.searchRecoveredFailovers} recovered Typesense failover(s)` : ''}${s.listingRefill.unresolvedSearchFailures ? ` · ${s.listingRefill.unresolvedSearchFailures} unresolved search failure(s)` : ''} · median completed lifetime ${(s.listingRefill.medianLifetimeMs/1000).toFixed(1)}s${s.listingRefill.longLivedWorkers ? ` · ${s.listingRefill.longLivedWorkers} completed helper(s) lived ≥20s` : ''}${s.listingRefill.incompleteAtExport ? ` · ${s.listingRefill.incompleteAtExport} still-open/export-cutoff helper(s)` : ''}${s.listingRefill.repeatedPageFetches ? ` · ${s.listingRefill.repeatedPageFetches} repeated refill page fetch(es)` : ''}${s.listingRefill.pageBacktracks ? ` · ${s.listingRefill.pageBacktracks} pagination backtrack(s)` : ''}${b ? ` · latest ${esc(b.route)} pages ${b.minPage ?? '?'}–${b.maxPage ?? '?'} (${b.workers} helper(s))` : ''}.</div>`); }
  if (s.diagnosticConsistencyWarnings?.length) extra.push(`<div><strong>Diagnostic consistency warnings:</strong> ${s.diagnosticConsistencyWarnings.map(x=>`${esc(x.code)} (expected ${esc(x.expected)}, got ${esc(x.actual)}${x.status?', '+esc(x.status):''})`).join(' · ')}.</div>`);
  if (s.markerWindows.length) extra.push(`<div><strong>Preserved markers:</strong> ${s.markerWindows.length} marker(s); each stores compact recent context and triggers a pinned state snapshot.</div>`);
  if (s.requestBursts.length) extra.push(`<div><strong>Request bursts:</strong> ${s.requestBursts.slice(0,3).map(x => `${esc(x.endpoint)} (${x.count} in ${(x.durationMs/1000).toFixed(1)}s)`).join(', ')}</div>`);
  if (s.topStorageKeys.length) extra.push(`<div><strong>Top storage writers:</strong> ${s.topStorageKeys.slice(0,4).map(x => `${esc(x.key)} (${x.writes.toLocaleString()} writes)`).join(', ')}</div>`);
  if (s.topLongTaskRoutes.length) extra.push(`<div><strong>Main-thread hotspots:</strong> ${s.topLongTaskRoutes.slice(0,4).map(x => `${esc(x.route)} (${(x.totalMs/1000).toFixed(1)}s / ${x.count})`).join(', ')}</div>`);
  if (s.topThirdParty.length) extra.push(`<div><strong>Top third-party transfer candidates:</strong> ${s.topThirdParty.map(x => `${esc(x.host)} (${formatBytes(x.bytes)})`).join(', ')}</div>`);
  const overview = $('#overview');
  overview.replaceChildren();
  const chipWrap = document.createElement('div');
  chipWrap.className = 'summaryChips';
  for (const [label, value] of chips) {
    const span = document.createElement('span');
    const bold = document.createElement('b');
    bold.textContent = String(value ?? '');
    span.appendChild(bold);
    span.appendChild(document.createTextNode(String(label ?? '')));
    chipWrap.appendChild(span);
  }
  overview.appendChild(chipWrap);
  for (const markup of extra) appendOverviewExtra(overview, markup);
}
function formatBytes(n) { if (!n) return '0 B'; const u=['B','KB','MB','GB']; let i=0,v=n; while(v>=1024&&i<u.length-1){v/=1024;i++;} return `${v.toFixed(i?1:0)} ${u[i]}`; }

function applyFilters() {
  const q = $('#search').value.trim().toLowerCase(), t = $('#typeFilter').value, interestingOnly = $('#interestingOnly').checked;
  filtered = allEvents.filter(e => {
    if (t && e.type !== t) return false;
    if (interestingOnly && !isInteresting(e)) return false;
    if (q) { try { if (!JSON.stringify(e).toLowerCase().includes(q)) return false; } catch (_) { return false; } }
    return true;
  });
  render();
}
function render() {
  const box = $('#events');
  $('#count').textContent = `${filtered.length.toLocaleString()} / ${allEvents.length.toLocaleString()} events`;
  box.replaceChildren();
  if (!filtered.length) {
    const empty = document.createElement('div');
    empty.className = 'empty';
    empty.textContent = 'No matching events.';
    box.appendChild(empty);
    return;
  }
  const frag = document.createDocumentFragment();
  for (const e of filtered) {
    const btn = document.createElement('button');
    btn.className = `event ${classFor(e)}${selectedId === e.id ? ' selected' : ''}`;
    btn.dataset.id = String(e.id);
    const time = document.createElement('span');
    time.className = 'time';
    time.textContent = fmtTime(e.ts);
    const type = document.createElement('span');
    type.className = 'type';
    type.textContent = String(e.type ?? '');
    const sum = document.createElement('span');
    sum.className = 'summary';
    sum.textContent = summary(e);
    btn.append(time, type, sum);
    btn.onclick = () => select(Number(btn.dataset.id));
    frag.appendChild(btn);
  }
  box.appendChild(frag);
}
async function select(id) {
  selectedId = id;
  let e = null;
  try { e = await getLocalEventById(id); } catch (_) {}
  if (!e) e = allEvents.find(x => x.id === id);
  if (!e) return;
  const detail = $('#detail');
  detail.replaceChildren();
  const head = document.createElement('div');
  head.className = 'detailHead';
  const title = document.createElement('strong');
  title.textContent = `${String(e.type ?? '')} / ${String(e.subtype || '')}`;
  const when = document.createElement('span');
  when.textContent = new Date(e.ts).toLocaleString();
  head.append(title, when);
  const pre = document.createElement('pre');
  appendHighlightedJson(pre, sanitizeEventForExport(e));
  detail.append(head, pre);
  render();
}
const UI_EVENT_LIMIT = 3000;

function compactUiEvent(e) {
  if (!e || typeof e !== 'object') return e;
  const out = { ...e };
  delete out.headers;
  if (out.type === 'network') {
    const label = endpointLabel(out);
    const reqBody = requestBodyOf(out);
    const isChatRequest = /(^|\/)chat$/.test(label) && isNetworkRequestEvent(out) && String(out.method || '').toUpperCase() === 'POST';
    const isAuthError = out.status === 401 || out.errorCode === 'SC-001-6004' || out.authInvalidToken === true;
    delete out.requestHeaders;
    if (isChatRequest && reqBody && typeof reqBody === 'object') {
      out.requestBody = {
        inference_model: reqBody.inference_model ?? null,
        inference_settings: reqBody.inference_settings ? {
          max_new_tokens: reqBody.inference_settings.max_new_tokens ?? null,
          temperature: reqBody.inference_settings.temperature ?? null,
          top_p: reqBody.inference_settings.top_p ?? null,
          top_k: reqBody.inference_settings.top_k ?? null
        } : null,
        conversation_id: reqBody.conversation_id ?? null,
        character_id: reqBody.character_id ?? null,
        alt_message_id: reqBody.alt_message_id ?? null,
        continue_chat: reqBody.continue_chat ?? null
      };
    } else if (/\/spicychat-prod\/ratings\/?$/i.test(label) && reqBody && typeof reqBody === 'object') {
      out.requestBody = { itemId: reqBody.itemId ?? null, rating: reqBody.rating ?? null, cascadeCreate: reqBody.cascadeCreate ?? null };
    } else {
      delete out.requestBody;
    }
    if (/\/characters\/[^/]+\/messages(?:\/[^/?]+)?$/i.test(label) && out.body && typeof out.body === 'object') {
      out.body = { num_messages: out.body.num_messages ?? null };
    } else if (isAuthError && out.body && typeof out.body === 'object') {
      out.body = { errorCode: out.body.errorCode ?? out.body?.error?.code ?? null, message: out.body.message ?? out.body.error ?? null };
    } else {
      delete out.body;
    }
  } else if (out.type === 'marker' || out.type === 'marker-context') {
    if (Array.isArray(out.recentContext)) out.recentContextCount = out.recentContext.length;
    delete out.recentContext;
    delete out.state;
    delete out.html;
  } else if (out.type === 'state') {
    delete out.value;
    delete out.snapshot;
    delete out.html;
  }
  return out;
}

// The count can stay unchanged at the retention cap while new rows replace old
// ones. Read count, newest insertion key, and (when needed) the recent sample
// inside one readonly transaction. No change to the viewer refresh cadence.
async function getLocalViewerSnapshot(db, prior, force=false, limit=UI_EVENT_LIMIT) {
  return await new Promise((resolve,reject)=>{
    const tracked=db.objectStoreNames?.contains(RETENTION_STORE)===true;
    const tx=db.transaction(tracked?[STORE,RETENTION_STORE]:STORE,'readonly'),store=tx.objectStore(STORE);
    const out=[];let total=null,latestKey=null,countReady=false,keyReady=false,accountingReady=!tracked,retentionAccounting=null,changed=false,error=null;
    const fail=e=>{error=e;try{tx.abort();}catch(_){reject(e);}};
    function maybeRead(){
      if(!countReady||!keyReady||!accountingReady)return;
      changed=force||!prior||prior.total!==total||prior.latestKey!==latestKey||JSON.stringify(prior.retentionAccounting??null)!==JSON.stringify(retentionAccounting);
      if(!changed)return;
      try{const source=store.indexNames.contains('ts')?store.index('ts'):store,req=source.openCursor(null,'prev');
        req.onsuccess=()=>{try{const cursor=req.result;if(!cursor||out.length>=limit)return;out.push(compactUiEvent(cursor.value));if(out.length<limit)cursor.continue();}catch(e){fail(e);}};
      }catch(e){fail(e);}
    }
    if(tracked){const read=tx.objectStore(RETENTION_STORE).get('current');read.onsuccess=()=>{retentionAccounting=SCI_REPORT.retentionAccounting(read.result);accountingReady=true;maybeRead();};}
    const count=store.count(),last=store.openKeyCursor(null,'prev');
    count.onsuccess=()=>{total=count.result||0;countReady=true;maybeRead();};
    last.onsuccess=()=>{latestKey=last.result?.primaryKey??null;keyReady=true;maybeRead();};
    tx.oncomplete=()=>resolve({total,latestKey,changed,retentionAccounting,events:changed?out.reverse():null});
    tx.onerror=tx.onabort=()=>reject(error||tx.error||new Error('Viewer snapshot interrupted.'));
  });
}

async function getLocalEventById(id) {
  const db = await openLocalDb();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readonly');
      const req = tx.objectStore(STORE).get(id);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  } finally { db.close(); }
}

let viewerRefreshBusy=false, viewerExportBusy=false,viewerClearBusy=false,viewerSnapshot=null;
async function refresh(force = false) {
  if(viewerRefreshBusy||viewerExportBusy||viewerClearBusy)return;
  viewerRefreshBusy=true;let db=null;
  const box = $('#events');
  try {
    db = await openLocalDb();
    const snapshot=await getLocalViewerSnapshot(db,viewerSnapshot,force);
    db.close();db=null;
    if(!snapshot.changed)return;
    allEvents=snapshot.events;
    storedTotal=snapshot.total;viewerRetentionAccounting=snapshot.retentionAccounting;
    renderOverview();
    applyFilters();
    viewerSnapshot={total:snapshot.total,latestKey:snapshot.latestKey,retentionAccounting:snapshot.retentionAccounting};
  } catch (err) {
    console.error('Inspector refresh failed', err);
    if (box) {
      box.replaceChildren();
      const empty = document.createElement('div');
      empty.className = 'empty';
      const strong = document.createElement('strong');
      strong.textContent = 'Inspector UI load failed.';
      empty.appendChild(strong);
      empty.appendChild(document.createElement('br'));
      empty.appendChild(document.createTextNode(String(err?.message || err)));
      empty.appendChild(document.createElement('br'));
      empty.appendChild(document.createElement('br'));
      empty.appendChild(document.createTextNode('The capture database was not cleared. Export can still read IndexedDB directly.'));
      box.appendChild(empty);
    }
    $('#count').textContent = 'UI load error';
  } finally {if(db)try{db.close();}catch(_){}viewerRefreshBusy=false;}
}

function exportFingerprintText(text) {
  let h = 0x811c9dc5;
  const s = String(text ?? '');
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return `fnv1a32:${(h >>> 0).toString(16).padStart(8, '0')}`;
}
function exportFingerprintValue(value) {
  let text = '';
  try { text = typeof value === 'string' ? value : JSON.stringify(value); }
  catch (_) { text = String(value ?? ''); }
  return exportFingerprintText(text);
}
function exportLorebookUrl(event) {
  return event?.finalUrl || event?.responseUrl || event?.requestedUrl || event?.url || event?.networkMeta?.endpoint || '';
}
function isLorebookApiExportUrl(url) {
  if (!url) return false;
  try { return /(?:^|\/)lorebooks(?:\/|$)/i.test(new URL(String(url)).pathname || ''); }
  catch (_) { return /(?:^|\/)lorebooks(?:[/?#]|$)/i.test(String(url)); }
}
function redactLorebookExportPayload(value, depth = 0, stats = { contentFields:0, keywordFields:0 }) {
  if (depth > 18 || value == null) return { value, stats };
  if (Array.isArray(value)) return { value:value.map(v=>redactLorebookExportPayload(v, depth+1, stats).value), stats };
  if (typeof value !== 'object') return { value, stats };
  const out = {};
  let privacy = value._inspectorLorebookPrivacy && typeof value._inspectorLorebookPrivacy === 'object' ? { ...value._inspectorLorebookPrivacy } : null;
  for (const [k,v] of Object.entries(value)) {
    const lower=String(k).toLowerCase();
    if (lower==='content') {
      if (v === '[REDACTED_LOREBOOK_CONTENT]') { out[k]=v; continue; }
      let chars=0; if(typeof v==='string') chars=v.length; else { try{chars=JSON.stringify(v).length;}catch(_){chars=String(v??'').length;} }
      out[k]='[REDACTED_LOREBOOK_CONTENT]'; privacy=privacy||{}; privacy.content={chars,fingerprint:exportFingerprintValue(v)}; stats.contentFields++; continue;
    }
    if (lower==='keywords') {
      if (v === '[REDACTED_LOREBOOK_KEYWORDS]') { out[k]=v; continue; }
      let count=null,chars=0;
      if(Array.isArray(v)){count=v.length;for(const item of v){if(typeof item==='string')chars+=item.length;else{try{chars+=JSON.stringify(item).length;}catch(_){chars+=String(item??'').length;}}}}
      else if(typeof v==='string'){count=v?1:0;chars=v.length;}
      else { try{chars=JSON.stringify(v).length;}catch(_){chars=String(v??'').length;} }
      out[k]='[REDACTED_LOREBOOK_KEYWORDS]'; privacy=privacy||{}; privacy.keywords={count,chars,fingerprint:exportFingerprintValue(v)}; stats.keywordFields++; continue;
    }
    if (k === '_inspectorLorebookPrivacy') continue;
    out[k]=redactLorebookExportPayload(v,depth+1,stats).value;
  }
  if(privacy) out._inspectorLorebookPrivacy=privacy;
  return {value:out,stats};
}
// Bounded cache of pure field-name rules, never payload values. Unusual or
// long keys still run the original checks without being cached.
const exportKeyPolicyCache=new Map();
function exportKeyPolicy(k){
  const cached=exportKeyPolicyCache.get(k);if(cached!==undefined)return cached;
  const rule=(/sct_install_[A-Za-z0-9_-]{43}/.test(k)?1:0)|(isSecretKey(k)?2:0)|(/^(?:locationHash|urlHash|fragment)$/i.test(k)?4:0)|(/^(?:search|queryString)$/i.test(k)?8:0);
  if(exportKeyPolicyCache.size<512&&/^[A-Za-z_][A-Za-z_0-9]{0,63}$/.test(k))exportKeyPolicyCache.set(k,rule);
  return rule;
}
function sanitizeForExport(value, depth = 0, parentKey = "") {
  if (depth > 12) return '[MAX_DEPTH]';
  if (value == null || ['number','boolean'].includes(typeof value)) return value;
  if (typeof value === 'string') return redactExportString(value);
  if (Array.isArray(value)) return value.map(v => sanitizeForExport(v, depth + 1, parentKey));
  if (typeof value === 'object') {
    const out = {};
    const credentialPair=isSearchCredentialKey(value.key)||isSearchCredentialKey(value.name)||/(?:^|[.\[]) *(?:typesenseSearchKey|x-typesense-api-key)(?:$|[.\]])/i.test(String(value.path||''));
    for (const [k,v] of Object.entries(value)) {const rule=exportKeyPolicy(k);if(rule&1)continue;out[k] = credentialPair && k==='value' ? '[REDACTED]' : parentKey === 'pageStartupSessions' && k === 'sessions' && typeof v === 'number' ? v : (rule&2) && !SCI_NATIVE_SETTINGS.technicalMetric(k,v) ? '[REDACTED]' : ((rule&4) || (k==='hash' && typeof v==='string' && v.startsWith('#'))) ? '[REDACTED_FRAGMENT]' : (rule&8) && typeof v === 'string' ? inspectorSafeUrl(v) : sanitizeForExport(v, depth + 1, k);}
    return out;
  }
  return String(value);
}
function exportDomTextMeta(value) {
  const text=String(value??'');
  return text ? { chars:text.length, fingerprint:exportFingerprintValue(text) } : null;
}
function sanitizeLegacyDomMutationForExport(event) {
  if (!event || event.type!=='dom' || event.subtype!=='mutation-batch') return event;
  const safe={...event};
  const scrubDesc=d=>{
    if(!d||typeof d!=='object')return d;
    const out={...d};
    if(typeof out.text==='string'){out.textMeta=exportDomTextMeta(out.text);delete out.text;}
    return out;
  };
  safe.changes=(safe.changes||[]).map(ch=>{
    if(!ch||typeof ch!=='object')return ch;
    const out={...ch,target:scrubDesc(ch.target),added:(ch.added||[]).map(scrubDesc),removed:(ch.removed||[]).map(scrubDesc)};
    if(typeof out.oldText==='string'){out.oldTextMeta=exportDomTextMeta(out.oldText);delete out.oldText;}
    if(typeof out.newText==='string'){out.newTextMeta=exportDomTextMeta(out.newText);delete out.newText;}
    if(out.kind==='characterData'){
      if(typeof out.oldValue==='string'){out.oldTextMeta=exportDomTextMeta(out.oldValue);delete out.oldValue;}
      if(typeof out.newValue==='string'){out.newTextMeta=exportDomTextMeta(out.newValue);delete out.newValue;}
    }
    if(typeof out.pattern==='string' && /(?:children|text)\s+["']/.test(out.pattern)) out.pattern=`${out.kind||'mutation'}:${out.target?.node||'node'} text changed`;
    return out;
  });
  if(safe.stats?.topPatterns) safe.stats={...safe.stats,topPatterns:safe.stats.topPatterns.map(x=>({...x,value:typeof x?.value==='string'&&/(?:children|text)\s+["']/.test(x.value)?'DOM text changed':x.value}))};
  return safe;
}
function exportPrivateMeta(value, kind = 'private-payload') {
  let text = '';
  try { text = typeof value === 'string' ? value : JSON.stringify(value); }
  catch (_) { text = String(value ?? ''); }
  const out = { redacted:true, kind, chars:text.length, fingerprint:exportFingerprintValue(value) };
  if (Array.isArray(value)) out.count = value.length;
  else if (value && typeof value === 'object') out.keys = Object.keys(value).slice(0,80);
  return out;
}
function parseExportPrivacyBody(value) {
  if (typeof value !== 'string') return { value, parseFailed:false };
  try { return { value:JSON.parse(value), parseFailed:false }; }
  catch (_) { return { value, parseFailed:true }; }
}
function exportPick(obj, keys) {
  const out={}; if(!obj||typeof obj!=='object') return out;
  for(const key of keys) if(obj[key]!==undefined) out[key]=obj[key];
  return out;
}
function exportSafeInferenceSettings(value) {
  if(!value||typeof value!=='object') return null;
  return exportPick(value,['max_new_tokens','temperature','top_p','top_k','min_p','repetition_penalty','frequency_penalty','presence_penalty']);
}
function sanitizeChatRequestForExport(value) {
  const parsed=parseExportPrivacyBody(value);
  if(parsed.parseFailed||!parsed.value||typeof parsed.value!=='object'||Array.isArray(parsed.value)) return exportPrivateMeta(value,'chat-request');
  const v=parsed.value;
  const out=exportPick(v,['conversation_id','character_id','user_persona_id','language','inference_model','autopilot','continue_chat','alt_message_id']);
  Object.assign(out,SCI_NATIVE_SETTINGS.generationMetrics(v));
  out.inference_settings=exportSafeInferenceSettings(v.inference_settings);
  if(v.message!==undefined) out.message=exportPrivateMeta(v.message,'chat-user-message');
  if(v.prompt!==undefined) out.prompt=exportPrivateMeta(v.prompt,'chat-prompt');
  if(v.messages!==undefined) out.messages=exportPrivateMeta(v.messages,'chat-message-history');
  out._inspectorPrivacy={redacted:true,policy:'chat-request-metadata-only'};
  return out;
}
function sanitizeChatResponseForExport(value) {
  const parsed=parseExportPrivacyBody(value);
  if(parsed.parseFailed||!parsed.value||typeof parsed.value!=='object'||Array.isArray(parsed.value)) return exportPrivateMeta(value,'chat-response');
  const v=parsed.value,out=exportPick(v,['engine','provider','capped_message_id','finish_reason','model']);
  Object.assign(out,SCI_NATIVE_SETTINGS.generationMetrics(v));
  const m=v.message;
  if(m&&typeof m==='object'&&!Array.isArray(m)){
    out.message=exportPick(m,['conversation_id','character_id','role','id','prev_id','parent_id','next_id','createdAt','updatedAt','is_nsfw','moderation_status']);
    Object.assign(out.message,SCI_NATIVE_SETTINGS.generationMetrics(m));
    if(m.content!==undefined) out.message.content=exportPrivateMeta(m.content,'chat-generated-content');
  } else if(m!==undefined) out.message=exportPrivateMeta(m,'chat-generated-content');
  if(v.content!==undefined) out.content=exportPrivateMeta(v.content,'chat-generated-content');
  out._inspectorPrivacy={redacted:true,policy:'chat-response-metadata-only'};
  return out;
}
function sanitizeMessageRecordForExport(m) {
  if(!m||typeof m!=='object'||Array.isArray(m)) return exportPrivateMeta(m,'message');
  const out=exportPick(m,['conversation_id','character_id','role','id','prev_id','parent_id','next_id','createdAt','updatedAt','is_nsfw','moderation_status']);
  Object.assign(out,SCI_NATIVE_SETTINGS.generationMetrics(m));
  if(m.content!==undefined) out.content=exportPrivateMeta(m.content,'message-content');
  return out;
}
function sanitizePersonaRecordForExport(p) {
  if(!p||typeof p!=='object'||Array.isArray(p)) return exportPrivateMeta(p,'persona');
  const out=exportPick(p,['id','avatar_url','createdAt','updatedAt']);
  if(p.name!==undefined) out.name=exportPrivateMeta(p.name,'persona-name');
  if(p.highlights!==undefined) out.highlights=exportPrivateMeta(p.highlights,'persona-highlights');
  if(p.description!==undefined) out.description=exportPrivateMeta(p.description,'persona-description');
  out._inspectorPrivacy={redacted:true,policy:'persona-metadata-only'};
  return out;
}
function sanitizeHistoryForExport(value) {
  const parsed=parseExportPrivacyBody(value),v=parsed.value;
  if(parsed.parseFailed||!v||typeof v!=='object') return exportPrivateMeta(value,'conversation-history');
  if(Array.isArray(v)) return {messages:v.map(sanitizeMessageRecordForExport),count:v.length,_inspectorPrivacy:{redacted:true,policy:'message-history-metadata-only'}};
  const out=exportPick(v,['conversation_id','num_messages','createdAt','updatedAt','next_id','last_id']);
  if(v.label!==undefined) out.label=exportPrivateMeta(v.label,'conversation-label');
  if(v.userPersona!==undefined) out.userPersona=sanitizePersonaRecordForExport(v.userPersona);
  if(Array.isArray(v.messages)) out.messages=v.messages.map(sanitizeMessageRecordForExport);
  else if(v.messages!==undefined) out.messages=exportPrivateMeta(v.messages,'conversation-messages');
  out._inspectorPrivacy={redacted:true,policy:'message-history-metadata-only'};
  return out;
}
function sanitizePersonaForExport(value) {
  const parsed=parseExportPrivacyBody(value);
  if(parsed.parseFailed) return exportPrivateMeta(value,'persona-payload');
  return Array.isArray(parsed.value)?parsed.value.map(sanitizePersonaRecordForExport):sanitizePersonaRecordForExport(parsed.value);
}
function sanitizeUserForExport(value) {
  const parsed=parseExportPrivacyBody(value),root=parsed.value;
  if(parsed.parseFailed||!root||typeof root!=='object') return exportPrivateMeta(value,'user-profile');
  const user=root.user&&typeof root.user==='object'?root.user:root;
  const safeUser=exportPick(user,['application_id','default_persona_id','age_verification','subscription']);
  if(user.id!==undefined)safeUser.id='[REDACTED]';
  for(const key of ['name','username','email','avatar_url','highlights']) if(user[key]!==undefined) safeUser[key]=exportPrivateMeta(user[key],`user-${key}`);
  safeUser._inspectorPrivacy={redacted:true,policy:'user-profile-metadata-only'};
  return root.user&&typeof root.user==='object'?{user:safeUser}:safeUser;
}
function sanitizeSettingsForExport(value) {
  const parsed=parseExportPrivacyBody(value),v=parsed.value;
  if(parsed.parseFailed||!v||typeof v!=='object'||Array.isArray(v)) return exportPrivateMeta(value,'user-settings');
  const out=exportPick(v,['version','show_nsfw','auto_response_enabled','tts_include_narration']);
  if(v.selected_languages!==undefined) out.selected_languages=exportPrivateMeta(v.selected_languages,'selected-languages');
  if(v.selected_tags!==undefined) out.selected_tags=exportPrivateMeta(v.selected_tags,'selected-tags');
  if(v.liked_bots!==undefined) out.liked_bots={redacted:true,kind:'liked-bots',count:Number.isFinite(v.liked_bots?.count)?v.liked_bots.count:Array.isArray(v.liked_bots)?v.liked_bots.length:null,fingerprint:v.liked_bots?.redacted===true?(v.liked_bots.fingerprint||null):exportFingerprintValue(v.liked_bots)};
  if(v.userId!==undefined) out.userId=exportPrivateMeta(v.userId,'user-id');
  out._inspectorPrivacy={redacted:true,policy:'user-settings-metadata-only',keyCount:Object.keys(v).length};
  return out;
}
const EXPORT_CHARACTER_PRIVATE_FIELD_RE=/^(?:greeting|definition|description|scenario|personality|prompt|system_prompt|post_history_instructions|example_dialogue|mes_example|first_mes|chatText|messageText|messages|content)$/i;
function sanitizeCharacterForExport(value,depth=0){
  if(depth>12||value==null||typeof value==='number'||typeof value==='boolean')return value;
  if(typeof value==='string')return redactExportString(value);
  if(Array.isArray(value))return value.slice(0,1000).map(v=>sanitizeCharacterForExport(v,depth+1));
  if(typeof value!=='object')return String(value);
  const out={};
  for(const [k,v] of Object.entries(value).slice(0,1500)){
    if(isSecretKey(k))out[k]='[REDACTED]';
    else if(EXPORT_CHARACTER_PRIVATE_FIELD_RE.test(k))out[k]=exportPrivateMeta(v,`character-${String(k).toLowerCase()}`);
    else if(/^(?:email|highlights)$/i.test(k))out[k]=exportPrivateMeta(v,`private-${String(k).toLowerCase()}`);
    else out[k]=sanitizeCharacterForExport(v,depth+1);
  }
  return out;
}
function sanitizeErrorForExport(value){
  const parsed=parseExportPrivacyBody(value),v=parsed.value;
  if(parsed.parseFailed||!v||typeof v!=='object'||Array.isArray(v))return exportPrivateMeta(value,'error-body');
  const out={};
  for(const key of ['errorCode','code','status','statusCode','type'])if(v[key]!==undefined)out[key]=v[key];
  if(typeof v.message==='string')out.message=redactExportString(v.message).slice(0,500);
  else if(typeof v.error==='string')out.error=redactExportString(v.error).slice(0,500);
  else if(v.error&&typeof v.error==='object')out.error=sanitizeCharacterForExport(v.error);
  out._inspectorPrivacy={redacted:true,policy:'error-fields-only'};
  return out;
}
function exportNetworkPath(url){try{return new URL(String(url)).pathname||'';}catch(_){return String(url||'');}}
function exportIsCoreHost(url){try{const h=new URL(String(url)).hostname.toLowerCase();return h==='spicychat.ai'||h.endsWith('.spicychat.ai')||h==='nd-api.com'||h.endsWith('.nd-api.com');}catch(_){return false;}}
function isNativeMemoryApiExportUrl(url) {
  if (!exportIsCoreHost(url)) return false;
  const path = exportNetworkPath(url);
  return /(?:^|\/)memories(?:\/|$)/i.test(path) && /(?:^|\/)(?:v\d+\/)?conversations\//i.test(path);
}
function isRulebookApiExportUrl(url){return /^\/(?:api\/)?(?:v\d+\/)?rulebooks?(?:\/|$)/i.test(exportNetworkPath(url))&&exportIsCoreHost(url);}
const EXPORT_GENERIC_NETWORK_PRIVATE_KEY_RE=/(?:email|e[_-]?mail|phone|highlights|persona(?:text|description)|full[_-]?text|raw[_-]?body)/i;
function scrubGenericNetworkPrivateFieldsForExport(value,depth=0){
  if(depth>12||value==null||typeof value==='number'||typeof value==='boolean')return value;
  if(typeof value==='string')return redactExportString(value);
  if(Array.isArray(value))return value.slice(0,1000).map(v=>scrubGenericNetworkPrivateFieldsForExport(v,depth+1));
  if(typeof value!=='object')return String(value);
  const out={};
  for(const [k,v] of Object.entries(value).slice(0,1500)){
    if(isSecretKey(k))out[k]='[REDACTED]';
    else if(EXPORT_GENERIC_NETWORK_PRIVATE_KEY_RE.test(k))out[k]=exportPrivateMeta(v,`private-${String(k).toLowerCase()}`);
    else out[k]=scrubGenericNetworkPrivateFieldsForExport(v,depth+1);
  }
  return out;
}
const EXPORT_PRIVATE_RECORD_PASSTHROUGH = new Set([
  'id','character_id','conversation_id','user_persona_id',
  'last_message_id','prev_id','next_id','application_id','request_id',
  'memory_type','is_pinned',
  'createdAt','updatedAt','created_at','updated_at','deletedAt',
  'type','visibility','language','role','status','state','model',
  'is_nsfw','avatar_is_nsfw','aicq_manual_review_required',
  'has_lorebooks','has_private_lorebook','definition_visible','group_addable',
  'num_messages','message_count','num_entries','token_count','total',
  'version','published_at','num_rules','num_meters','num_hidden_meters',
  'num_attached_characters','num_attached_personas','has_hidden_meters',
  'cover_is_nsfw','cloned_from','errorCode','code','statusCode',
  'rating_score','rating_count','num_messages_24h','definition_size_category','group_size_category','has_rulebook','has_sfw_lorebooks','avatar_is_blurred','lora_status','count','limit','offset','page',
  'lastKey','fingerprint','__duplicate_body__','__truncated__'
]);
// Authored strings use arbitrary field names (persona/dialogue/greeting/last_text_message,
// including fields nested under a character or conversation). Preserve only a small
// fixed diagnostic vocabulary; everything else becomes length/fingerprint metadata.
function sanitizePrivateRecordForExport(value, kind = 'authoring', depth = 0) {
  if (depth > 12) return exportPrivateMeta(value, `${kind}-depth-limit`);
  if (value == null || typeof value === 'number' || typeof value === 'boolean') return value;
  if (typeof value === 'string') return exportPrivateMeta(value, kind);
  if (Array.isArray(value)) {
    if (value.length && value.every(v => v == null || typeof v !== 'object')) return exportPrivateMeta(value, `${kind}-values`);
    const items = value.slice(0, 1500).map(v => sanitizePrivateRecordForExport(v, kind, depth + 1));
    return value.length > items.length ? { count:value.length, items, truncated:true } : items;
  }
  if (typeof value !== 'object') return exportPrivateMeta(value, kind);
  if (value.redacted === true && Object.keys(value).every(k => ['redacted','kind','chars','fingerprint','count','keys'].includes(k))) return value;
  const out = {};
  for (const [key, v] of Object.entries(value).slice(0, 1600)) {
    if (isSecretKey(key) && !SCI_NATIVE_SETTINGS.technicalMetric(key,v)) { out[key] = '[REDACTED]'; continue; }
    const technical=SCI_NATIVE_SETTINGS.technicalArray(key,v);if(technical!==null){out[key]=technical;continue;}
    if (EXPORT_PRIVATE_RECORD_PASSTHROUGH.has(key)) {
      // Only preserve primitive identifiers/numbers/enums. A forged object under a
      // normally harmless key must not become a bypass.
      out[key] = (v == null || typeof v === 'number' || typeof v === 'boolean') ? v
        : (typeof v === 'string' && v.length <= 180 ? redactExportString(v) : exportPrivateMeta(v, `${kind}-${key}`));
    } else if (v && typeof v === 'object' && !Array.isArray(v) && v.redacted === true && Object.keys(v).every(x => ['redacted','kind','chars','fingerprint','count','keys'].includes(x))) {
      out[key] = v;
    } else if (v && typeof v === 'object' && !Array.isArray(v)) {
      out[key] = sanitizePrivateRecordForExport(v, `${kind}-${key}`, depth + 1);
    } else if (Array.isArray(v) && v.some(x => x && typeof x === 'object')) {
      out[key] = sanitizePrivateRecordForExport(v, `${kind}-${key}`, depth + 1);
    } else {
      out[key] = exportPrivateMeta(v, `${kind}-${key}`);
    }
  }
  return out;
}
function sanitizePrivateApiBodyForExport(value, kind) {
  const parsed = parseExportPrivacyBody(value);
  if (parsed.parseFailed) return exportPrivateMeta(value, kind);
  return sanitizePrivateRecordForExport(parsed.value, kind);
}

function sanitizeSearchForExport(value,role){
  if(value==null)return value;
  let v=value;
  if(typeof v==='string'){try{v=JSON.parse(v);}catch(_){return {_inspectorPrivacy:{redacted:true,policy:'typesense-metadata-only',parseFailed:true}};}}
  if(!v||typeof v!=='object')return {_inspectorPrivacy:{redacted:true,policy:'typesense-metadata-only',parseFailed:true}};
  if(v.__duplicate_body__===true)return {__duplicate_body__:true,fingerprint:typeof v.fingerprint==='string'?v.fingerprint:null,_inspectorPrivacy:{redacted:true,policy:'typesense-metadata-only'}};
  const out={_inspectorPrivacy:{redacted:true,policy:'typesense-metadata-only'}};
  if(role==='request'&&Array.isArray(v.searches)){
    out.searchCount=v.searches.length;
    out.searches=v.searches.slice(0,20).map(x=>{
      const filter=typeof x?.filter_by==='string'?x.filter_by:'';
      const ids=/character_id:\[([^\]]*)\]/i.exec(filter);
      return {collection:typeof x?.collection==='string'?x.collection.slice(0,90):null,
        page:Number.isFinite(x?.page)?x.page:null,per_page:Number.isFinite(x?.per_page)?x.per_page:null,
        requestedCharacterIds:Number.isFinite(x?.requestedCharacterIds)?x.requestedCharacterIds:ids?(ids[1].match(/\b[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}\b/gi)||[]).length:null,
        filterPresent:typeof x?.filterPresent==='boolean'?x.filterPresent:!!filter,
        filterClauseNames:(Array.isArray(x?.filterClauseNames)?x.filterClauseNames:[...new Set([...filter.matchAll(/(?:^|&&)\s*([a-z][a-z0-9_]*)\s*:/gi)].map(m=>m[1].toLowerCase()))]).filter(k=>/^[a-z0-9_]{1,48}$/.test(k)).slice(0,24)};
    });
  }
  if(role==='response'&&Array.isArray(v.results)){
    out.resultCount=v.results.length;
    out.results=v.results.slice(0,20).map(x=>({found:Number.isFinite(x?.found)?x.found:null,
      hits:{count:Array.isArray(x?.hits)?x.hits.length:Number.isFinite(x?.hits?.count)?x.hits.count:null},
      out_of:Number.isFinite(x?.out_of)?x.out_of:null,page:Number.isFinite(x?.page)?x.page:null,
      error:x?.error!=null?{reported:true}:null}));
  }
  return out;
}

// Exact observed native message mutation route: never retain edited message text.
function isNativeMessageRecordRoute(url){
  try{const u=new URL(url);return u.origin==='https://prod.nd-api.com'&&/^\/messages\/(?:[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}|\[(?:UUID|ID)-[1-9]\d{0,8}\])\/?$/i.test(decodeURIComponent(u.pathname));}catch(_){return false;}
}
function privateMessageMutationMetadata(value){
  if(typeof value==='string'){try{value=JSON.parse(value);}catch(_){value=null;}}
  const out={};if(value&&typeof value==='object'&&!Array.isArray(value)){
    for(const k of ['id','conversation_id','character_id','prev_id']){const v=value[k];if(v===null||SCIHistoricalModels.identity(v,true))out[k]=v;}
    for(const k of ['createdAt','updatedAt'])if(Number.isSafeInteger(value[k])&&value[k]>=946684800000&&value[k]<=4102444800000)out[k]=value[k];
    if(['bot','assistant','user','system'].includes(value.role))out.role=value.role;
    if(typeof value.is_alternative==='boolean')out.is_alternative=value.is_alternative;
    if(Object.prototype.hasOwnProperty.call(value,'content'))out.content={redacted:true,kind:'message-content'};
  }
  out._inspectorPrivacy={redacted:true,policy:'message-operation-metadata-only'};return out;
}
function sanitizeNetworkPayloadForExport(value,{url,role,status}){
  if(value==null)return value;
  const path=exportNetworkPath(url);
  const scoped=SCI_NATIVE_SETTINGS.route(url);if(scoped)return SCI_NATIVE_SETTINGS.project(value,scoped);
  if(isNativeMessageRecordRoute(url))return privateMessageMutationMetadata(value);
  if(/\/multi_search\/?$/i.test(path))return sanitizeSearchForExport(value,role);
  if(isNativeMemoryApiExportUrl(url))return sanitizePrivateApiBodyForExport(value,'native-memory');
  if(isRulebookApiExportUrl(url))return sanitizePrivateApiBodyForExport(value,'rulebook');
  if(role==='response'&&Number(status)>=400)return sanitizeErrorForExport(value);
  if(/(?:^|\/)chat\/?$/i.test(path))return role==='request'?sanitizeChatRequestForExport(value):sanitizeChatResponseForExport(value);
  if(/\/characters\/[^/]+\/messages(?:\/[^/?]+)?\/?$/i.test(path))return sanitizeHistoryForExport(value);
  if(/\/personas(?:\/|$)/i.test(path))return sanitizePersonaForExport(value);
  if(/\/v2\/users\/?$/i.test(path))return sanitizeUserForExport(value);
  if(/\/users\/settings\/?$/i.test(path))return sanitizeSettingsForExport(value);
  if(/\/(?:v2\/)?(?:users\/)?characters(?:\/|$)/i.test(path)||/\/characters\/suggest_tags\/?$/i.test(path))return sanitizePrivateApiBodyForExport(value,'character-authoring');
  if(/\/v2\/conversations(?:\/|$)/i.test(path))return sanitizePrivateApiBodyForExport(value,'conversation-preview');
  if(/\/save-image\/?$/i.test(path))return exportPrivateMeta(value,'image-upload');
  if(!exportIsCoreHost(url)&&!/\/spicychat-prod\/ratings\/?$/i.test(path))return exportPrivateMeta(value,role==='request'?'third-party-request':'third-party-response');
  return scrubGenericNetworkPrivateFieldsForExport(value);
}
function applyNetworkExportPrivacy(event){
  if(!event||event.type!=='network')return event;
  const safe={...event},url=exportLorebookUrl(safe),subtype=String(safe.subtype||'');
  if(Array.isArray(safe.signals))safe.signals=safeDiagnosticSignals(safe.signals);
  if(safe.historicalModelEvidence!==undefined){const w=SCIHistoricalModels.project(safe,true);if(w)safe.historicalModelEvidence=w;else delete safe.historicalModelEvidence;}
  if(safe.nativeLorebookEvidence!==undefined){const witness=SCI_LORE.nativeLorebookWitness(safe);if(witness)safe.nativeLorebookEvidence=witness;else delete safe.nativeLorebookEvidence;}
  if(isLorebookApiExportUrl(url)){
    for(const field of ['body','requestBody']){
      if(safe[field]==null)continue;
      let body=safe[field];
      if(typeof body==='string'){try{body=JSON.parse(body);}catch(_){safe[field]={__redacted_lorebook_body__:true,chars:body.length,fingerprint:exportFingerprintValue(body)};continue;}}
      if(body&&typeof body==='object')safe[field]=redactLorebookExportPayload(body,0,{contentFields:0,keywordFields:0}).value;
    }
    safe.lorebookPrivacy={...(safe.lorebookPrivacy||{}),redacted:true,policy:'metadata-structure-only'};
    return safe;
  }
  if(isNativeMemoryApiExportUrl(url)) {
    if(safe.requestBody!=null)safe.requestBody=sanitizePrivateApiBodyForExport(safe.requestBody,'native-memory');
    if(safe.body!=null)safe.body=sanitizePrivateApiBodyForExport(safe.body,'native-memory');
    if(Array.isArray(safe.signals))safe.signals=[];
    safe.memoryPrivacy={redacted:true,policy:'native-memory-metadata-only'};
    return safe;
  }
  if(isRulebookApiExportUrl(url)) {
    if(safe.requestBody!=null)safe.requestBody=sanitizePrivateApiBodyForExport(safe.requestBody,'rulebook');
    if(safe.body!=null)safe.body=sanitizePrivateApiBodyForExport(safe.body,'rulebook');
    // Older recordings can contain extracted signals derived from rule text.
    if(Array.isArray(safe.signals))safe.signals=[];
    safe.rulebookPrivacy={redacted:true,policy:'authored-text-metadata-only'};
    return safe;
  }
  if(/\/multi_search\/?$/i.test(exportNetworkPath(url))){
    if(Array.isArray(safe.signals))safe.signals=[];
    safe.searchPrivacy={redacted:true,policy:SCI_NATIVE_SETTINGS.route(url)==='typesense'?'public-search-bounded-v1':'typesense-metadata-only',...(safe.body?._inspectorPrivacy?.policy==='typesense-metadata-only'||safe.requestBody?._inspectorPrivacy?.policy==='typesense-metadata-only'?{historicalMetadataOnly:true}:{})};
  }
  if(isNativeMessageRecordRoute(url)&&Array.isArray(safe.signals))safe.signals=[];
  if(safe.requestBody!=null)safe.requestBody=sanitizeNetworkPayloadForExport(safe.requestBody,{url,role:'request',status:safe.status});
  if(safe.body!=null){const role=/(?:request|incomplete)$/.test(subtype)&&!/response$/.test(subtype)?'request':'response';safe.body=sanitizeNetworkPayloadForExport(safe.body,{url,role,status:safe.status});}
  return safe;
}

function stripQuotaAccountScope(value,depth=0){
  if(depth>16)return '[MAX_DEPTH]';
  if(Array.isArray(value))return value.map(v=>stripQuotaAccountScope(v,depth+1));
  if(!value||typeof value!=='object')return value;
  const out={};for(const [k,v] of Object.entries(value)){if(/^(?:scope|account[-_]?scope(?:[-_]?id)?|account[-_]?(?:id|uuid))$/i.test(k))continue;out[k]=stripQuotaAccountScope(v,depth+1);}return out;
}
function sanitizeEventForExport(event, projected=null) {
  if(SCI_SCANNER.isEvent(event))event=SCI_SCANNER.safeEvent(event);
  const reuse=projected&&typeof projected==='object'&&projected.type===event.type&&projected.subtype===event.subtype&&projected.ts===event.ts&&projected.traceSeq===event.traceSeq?projected:null;
  if(event.type==='counter-maintenance')return SCI_MAINTENANCE.retainedProjection(event,true)||{type:'counter-maintenance',subtype:'invalid',ts:Number.isSafeInteger(event.ts)?event.ts:null};
  if(event.type==='qol'&&event.feature==='generation-quota')event=stripQuotaAccountScope(event);
  if(event.type==='qol'&&event.feature==='generation-quota'&&event.subtype==='account')event={...event,payload:{accountEvidenceObserved:true},meta:null,counts:null};
  if(event.type==='driver'&&QUOTA_RESEARCH_ACTIONS.has(event.subtype)){const p=reuse||compactVersionProjection(event);return sanitizeForExport(p?{...p,id:typeof event.id==='number'?event.id:undefined}:{type:'driver',subtype:'quota-research-invalid',ts:event.ts});}
  if(event.type==='research')return sanitizeForExport({...((reuse||researchProjection(event))||{type:'research',subtype:'unknown',ts:event.ts}),id:typeof event.id==='number'?event.id:undefined});
  const safe = sanitizeLegacyDomMutationForExport(SCI_NATIVE_SETTINGS.sanitizeEvent(event,sanitizeForExport));
  if(event.type==='qol'){
    const metrics=reuse&&Object.hasOwn(reuse,'qolSyncMetricEvidence')?reuse.qolSyncMetricEvidence:SCI_REPORT.syncMetricSample(event),ce=reuse?.qolChatExportTerminalEvidence??SCI_REPORT.chatExportSample(event),timing=reuse&&Object.hasOwn(reuse,'qolOperationTimingEvidence')?reuse.qolOperationTimingEvidence:SCI_REPORT.operationTimingSample(event);
    if(event.subtype==='metrics')safe.qolSyncMetricEvidence=metrics;
    if(ce)safe.qolChatExportTerminalEvidence=ce;
    if(event.feature==='lorebook-import')safe.loreImportEvidence=reuse&&Object.hasOwn(reuse,'loreImportEvidence')?reuse.loreImportEvidence:loreImportTerminalProjection(event);
    if(event.feature==='card-filtering'&&event.operation==='hide-cards'&&event.subtype==='operation-end')safe.qolCancelReasonEvidence=reuse&&Object.hasOwn(reuse,'qolCancelReasonEvidence')?reuse.qolCancelReasonEvidence:SCI_REPORT.cancelReasonSample(event);
    if(event.subtype==='operation-end')safe.qolOperationTimingEvidence=timing;
  }
  return applyNetworkExportPrivacy(safe);
}


// Extra opt-in protection for diagnostics shared outside the user's machine.
// Keeps equal identifiers equal *within one export*, never across exports.
function makeShareSafePseudonymizer() {
  const tokens=new Map();
  const pseudo=(value,kind='ref')=>{
    const raw=String(value);
    // Same raw identifier in a field and in a URL gets the same replacement.
    if(!tokens.has(raw))tokens.set(raw,`[${kind.toUpperCase()}-${tokens.size+1}]`);
    return tokens.get(raw);
  };
  const uuid=/\b[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}\b/ig;
  const userId=/\bkp:[A-Za-z0-9._-]{10,}\b/g;
  const identifierKeys=/^(?:id|botid|characterid|lorebookid|userid|creator_user_id|conversationid|messageid|pageid|sessionid|workerSessionId|traceSessionId|requestId|driverTarget|itemId|character_id|conversation_id|alt_message_id|jobId|bulkRunId|runId|helperSessionId|accountScope|accountScopeId|accountId|accountUuid)$/i;
  const labelKeys=/^(?:name|creator_username|displayName|username|creatorName|botName|lorebookName|characterName)$/i;
  function transform(value,key='',depth=0) {
    if(key==='maintenanceEvidence')return SCI_MAINTENANCE.aliasEvent(value,x=>pseudo(x.toLowerCase(),'uuid'))||null;
    if(depth>24)return '[MAX_DEPTH]';
    if(value==null||typeof value==='boolean'||typeof value==='number')return value;
    if(Array.isArray(value))return value.map(x=>transform(x,key,depth+1));
    if(typeof value==='string'){
      if(/fingerprint|(?:response|request)hash/i.test(key))return '[REDACTED_FINGERPRINT]';
      if(labelKeys.test(key))return pseudo(value,'name');
      if(identifierKeys.test(key)&&value.length>=4&&!/^\[.*\]$/.test(value))return pseudo(value,'id');
      return value.replace(uuid,m=>pseudo(m.toLowerCase(),'uuid')).replace(userId,m=>pseudo(m,'user'));
    }
    if(typeof value==='object'){
      const out={};for(const [k,v] of Object.entries(value))out[k]=transform(v,k,depth+1);return out;
    }
    return null;
  }
  return transform;
}

const DB_NAME = 'spicychat-inspector', STORE = 'events', RETENTION_STORE='retentionAccounting';
function openLocalDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME);
    req.onupgradeneeded=()=>req.transaction.abort();
    req.onsuccess = () => {const db=req.result;db.onversionchange=()=>db.close();resolve(db);};
    req.onerror = () => reject(req.error || new Error('Could not open Inspector database.'));
  });
}
let lastExportTiming=null;
function renderExportTiming(receipt){
  lastExportTiming=receipt;
  const panel=$('#exportTiming'),save=$('#exportTimingSave');
  if(panel)panel.textContent=JSON.stringify(receipt,null,2);
  if(save)save.disabled=false;
}
async function exportJson() {
  if(viewerExportBusy||viewerRefreshBusy||viewerClearBusy){if(viewerRefreshBusy)$('#count').textContent='Viewer refresh in progress; retry export when ready.';return;}
  viewerExportBusy=true;
  const started=performance.now(),receipt={schemaVersion:1,startedAt:new Date().toISOString(),outcome:'started'};
  const button = $('#export');
  const original = button.textContent;
  button.disabled = true;$('#refresh').disabled=true;$('#clear').disabled=true;
  let db=null;
  try {
    db = await openLocalDb();receipt.openDbWallMs=performance.now()-started;
    const version = chrome.runtime.getManifest().version;receipt.inspectorVersion=version;receipt.exporterVersion=SCIRuntimeVersion.EXPORTER_VERSION;
    const shareSafe = $('#shareSafeExport')?.checked === true;
    receipt.pseudonymized=shareSafe;
    const pseudonymize = shareSafe ? makeShareSafePseudonymizer() : x => x;
    const recentSample=allEvents.slice(),recentSampleCount=recentSample.length;
    button.textContent='Reading retained events…';
    const snapshot=await readExportSnapshot(db,button,pseudonymize);
    Object.assign(receipt,snapshot.timing,{retainedEvents:snapshot.scanned});
    db.close(); db=null;
    const total=snapshot.scanned;
    button.textContent='Summarizing diagnostics…';
    let retentionLimit=null;const settingsStart=performance.now();
    try { retentionLimit=(await msg({type:"SCI_GET_SETTINGS"})).settings?.maxEvents??null; } catch(_) {}
    receipt.settingsWallMs=performance.now()-settingsStart;
    // Release the event loop after closing the cursor transaction so the progress
    // label can paint before expensive local summary construction.
    await new Promise(resolve=>setTimeout(resolve,0));
    const summaryStart=performance.now();
    const fullCaptureVersions=sanitizeForExport(summarizeExportSnapshot({...snapshot,retentionLimit}));
    receipt.fullSummaryWallMs=performance.now()-summaryStart;
    const recentSummaryStart=performance.now();
    const recentSampleSummary=buildSummary(sanitizeForExport(recentSample),{scope:"ui-sample",retainedEvents:total,retentionLimit});
    receipt.recentSampleSummaryWallMs=performance.now()-recentSummaryStart;
    receipt.summaryWallMs=performance.now()-summaryStart;
    snapshot.projected.length=0; // release projection once both summary calculations have finished
    recentSample.length=0; // local copy only
    const meta = {
      exportPreparationTiming:{...receipt,outcome:'pre-compression',note:'Wall time; full export timing is available separately in the local viewer.'},
      exportedAt: new Date().toISOString(), extension: 'SpicyChat Inspector', version, versionMeaning:'legacy installed manifest version at export, not recording producer', installedVersionAtExport:version, exporterVersion:SCIRuntimeVersion.EXPORTER_VERSION, recordingProducerVersion:snapshot.runtimeEvidence.recordingProducerVersion, runtimeVersionEvidence:snapshot.runtimeEvidence, shareSafePseudonymized:shareSafe,
      storedEvents: total,
      exportSnapshot:{method:snapshot.timing.readMethod==='index-record-batches'?"single-readonly-index-record-batches":"single-readonly-cursor",retainedEvents:total,serializedEvents:total,retentionAccounting:snapshot.retentionAccounting,scope:"retained records only; not recording completeness"},
      note: 'Defense-in-depth sanitization is applied at capture/storage and again during export. Sensitive network payloads are metadata-only by default: chat text/history, persona text, account/profile fields, character-authoring text, Rulebook instructions/descriptions/labels, image uploads, third-party payloads, Lorebook entry content/keywords and native Memory text are redacted while diagnostic counts/IDs/status/model fields and fingerprints are retained where useful. Confirmed first-message render timing excludes unverified DOM signals. Export reads IndexedDB directly and uses gzip when supported. DOM batches retain aggregate counts but only a compact representative sample. Attribution is evidence-based.',
      summaryScope: 'full capture compact projection (not raw event count)', loadedSampleEvents: recentSampleCount,
      eventCountScopes:{storedEvents:total,fullProjectionEvents:fullCaptureVersions.summary?.totalEvents??null,recentLoadedSampleEvents:recentSampleCount,projectionOmitsLowValueEvents:true},
      networkPrivacyPolicy: { chatText:'redacted', conversationHistory:'metadata-only', personaText:'metadata-only', accountProfile:'metadata-only', characterAuthoringText:'metadata-only', rulebookAuthoredText:'metadata-only', lorebookEntryContent:'redacted', lorebookEntryKeywords:'redacted', nativeMemoryContent:'redacted', userSettings:'bounded technical settings; personal fields and unclassified free text withheld',favoritesAndCollections:'bounded known resource IDs and membership; user-authored labels withheld; size limits explicit',urlQueryValues:'typed native pagination, worker flags and verified public search parameters retained; other values redacted', urlFragments:'redacted', imageUploads:'metadata-only', thirdPartyBodies:'metadata-only', typesenseSearch:'bounded public search metadata; pinned public key on exact native endpoint; personal filters and private query text withheld', retainedDiagnostics:['IDs where useful','status/error codes','model/inference settings','NSFW flags','timestamps','lengths/counts','fnv1a32 fingerprints'] },
      lorebookPrivacyPolicy: { entryContent: 'redacted', entryKeywords: 'redacted', retainedDiagnostics: ['IDs','names','versions','timestamps','lengths/counts','fnv1a32 fingerprints'], scope: 'SpicyChat /lorebooks API request/response bodies' },
      summary: fullCaptureVersions.summary,
      diagnosticConsistencyWarnings: fullCaptureVersions.summary?.diagnosticConsistencyWarnings || [],
      recentSampleSummary,
      fullCaptureVersions
    };
    const blobStart=performance.now();
    const parts = ['{"meta":', JSON.stringify(pseudonymize(meta)), ',"events":['];
    // Avoid argument-spread limits on large recordings.
    for(const part of snapshot.eventParts)parts.push(part);
    parts.push(']}');
    button.textContent = 'Building file…';
    const rawBlob = new Blob(parts, { type: 'application/json' });
    snapshot.eventParts.length=0;parts.length=0;
    receipt.blobPreparationWallMs=performance.now()-blobStart;receipt.rawBytes=rawBlob.size;
    let blob = rawBlob;receipt.compressionWallMs=null;
    let ext = '.json';
    if (typeof CompressionStream === 'function') {
      button.textContent = 'Compressing export…';
      const compressionStart=performance.now();
      const compressed = rawBlob.stream().pipeThrough(new CompressionStream('gzip'));
      blob = await new Response(compressed).blob();receipt.compressionWallMs=performance.now()-compressionStart;
      ext = '.json.gz';
    }
    const url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = `spicychat-inspector-${new Date().toISOString().replace(/[:.]/g,'-')}${ext}`;
    receipt.outputBytes=blob.size;receipt.outputFilename=a.download;
    const downloadStart=performance.now();
    if(chrome.downloads?.download && chrome.downloads?.search){
      try {
        const id=await chrome.downloads.download({url,filename:a.download,saveAs:false});
        receipt.downloadId=id;receipt.outcome='download-requested';receipt.downloadInitiationWallMs=performance.now()-downloadStart;
        const deadline=Date.now()+30000;
        while(Date.now()<deadline){const [item]=await chrome.downloads.search({id});if(item?.state==='complete'||item?.state==='interrupted'){receipt.outcome=item.state==='complete'?'download-complete':'download-interrupted';receipt.downloadTerminalWallMs=performance.now()-downloadStart;break;}await new Promise(r=>setTimeout(r,500));}
      } finally {setTimeout(()=>URL.revokeObjectURL(url),60000);}
    } else {a.click();receipt.outcome='download-requested';receipt.downloadInitiationWallMs=performance.now()-downloadStart;setTimeout(()=>URL.revokeObjectURL(url),60000);}
    receipt.downloadCompletionObservable=!!chrome.downloads?.search;
  } catch (err) {
    receipt.outcome='failed';
    console.error('Inspector export failed', err);
    alert(`Export failed: ${err?.message || err}`);
  } finally {
    if(db)try{db.close();}catch(_){}
    button.disabled = false;
    button.textContent = original;$('#refresh').disabled=false;$('#clear').disabled=false;viewerExportBusy=false;exportKeyPolicyCache.clear();
    receipt.elapsedWallMs=performance.now()-started;receipt.finishedAt=new Date().toISOString();renderExportTiming(receipt);
  }
}

const versionEl = $('#version'); if (versionEl) versionEl.textContent = `v${chrome.runtime.getManifest().version}`;
$('#refresh').onclick = () => refresh(true); $('#export').onclick = exportJson;
$('#exportTimingSave').onclick=()=>{if(!lastExportTiming)return;const u=URL.createObjectURL(new Blob([JSON.stringify(lastExportTiming,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=u;a.download='inspector-export-timing.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),10000);};
$('#clear').onclick = async () => {
  if(viewerExportBusy||viewerRefreshBusy||viewerClearBusy)return;
  if (!confirm('Clear all captured inspector events?')) return;
  viewerClearBusy=true;$('#export').disabled=true;$('#refresh').disabled=true;$('#clear').disabled=true;
  try {await msg({ type: 'SCI_CLEAR_EVENTS' });
  selectedId = null;
  const detail = $('#detail');
  detail.replaceChildren();
  const empty = document.createElement('div');
  empty.className = 'empty';
  empty.textContent = 'Select an event to inspect it.';
  detail.appendChild(empty);
  } catch(err){alert(`Clear failed: ${err?.message||err}`);}finally{viewerClearBusy=false;$('#export').disabled=false;$('#refresh').disabled=false;$('#clear').disabled=false;}
  await refresh(true);
};
$('#search').oninput = applyFilters; $('#typeFilter').onchange = applyFilters; $('#interestingOnly').onchange = applyFilters;
refresh(true); setInterval(() => { if (!document.hidden) refresh(false); }, 10000);
