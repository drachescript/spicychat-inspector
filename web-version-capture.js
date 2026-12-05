/* Archive-owned spicychat-web-capture-v1, schemaVersion 1.
 * Port of Archive main 5521fd2: scripts/web_version_archive.py Structure and
 * scripts/web_capture_import.py validate. Keep the vocabulary synchronized;
 * do not introduce aliases, arbitrary fields or private values.
 * Operates in the extension's isolated world and popup, not MAIN world.
 */
(function(root){
  'use strict';
  const CONTRACT='spicychat-web-capture-v1', MAX_NODES=20000, MAX_WALK=100000;
  const ROUTES='home recommendations chat my-chats favorites my-chatbots chatbot-create chatbot-edit chatbot-profile personas persona-edit lorebooks lorebook-create lorebook-edit rulebooks rulebook-create rulebook-edit creator-analytics settings other'.split(' ');
  const STATES='default modal menu expanded collapsed loading empty error editor settings other'.split(' ');
  const TAGS=new Set('html head body main header footer nav section article aside div span p h1 h2 h3 h4 h5 h6 ul ol li dl dt dd table thead tbody tr th td form label input textarea select option button a img picture figure figcaption dialog details summary fieldset legend progress meter svg'.split(' '));
  const VOID=new Set(['input','img']);
  const ROLES=new Set('button link dialog alert alertdialog tab tablist tabpanel menu menubar menuitem list listbox option combobox checkbox radio switch slider textbox searchbox navigation main banner contentinfo region status progressbar presentation none'.split(' '));
  const INPUT_TYPES=new Set('text search email password number checkbox radio range hidden file submit button reset date time url tel color'.split(' '));
  const SKIP=new Set(['script','style','template','noscript','iframe','object','embed','svg']);
  const BOOLEAN='disabled required multiple readonly hidden checked selected open'.split(' ');
  const ARIA='aria-expanded aria-selected aria-checked aria-hidden aria-disabled aria-pressed'.split(' ');
  const VERSION=/^[0-9]{1,5}\.[0-9]{1,5}\.[0-9]{1,5}(?:-[a-zA-Z0-9.-]{1,30})?$/;
  const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const METHODS=new Set(['GET','POST','PATCH','PUT','DELETE','OPTIONS','HEAD']);
  const API_ROUTES=new Set(['/characters/:botId','/characters/:botId/conversations','/chat','/personas','/personas/:personaId','/personas/:personaId/lorebook/attach','/lorebooks','/lorebooks/:lorebookId','/rulebooks','/rulebooks/:rulebookId']);
  const COUNT_KEYS=new Set([...TAGS,...[...ROLES].map(x=>'role:'+x),...[...INPUT_TYPES].map(x=>'input:'+x)]);
  const FIELDS=['contract','schemaVersion','version','observedAt','producer','captureType','route','state','structureSha256','counts','structureTruncated','apiEvidence'];
  const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
  const exactKeys=(v,keys)=>object(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.prototype.hasOwnProperty.call(v,k));
  const tagOf=e=>String(e.localName||'').toLowerCase();
  const validVersion=v=>typeof v==='string'&&VERSION.test(v)&&!/[\r\n]/.test(v);
  const statusOK=v=>Number.isInteger(v)&&v>=100&&v<=599;
  function validUtc(v){
    if(typeof v!=='string'||!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,6})?Z$/.test(v)||v.slice(0,4)==='0000')return false;
    const d=new Date(v);return Number.isFinite(d.getTime())&&d.toISOString().slice(0,19)===v.slice(0,19);
  }
  function versionOf(doc){
    let version=null, found=false;
    // Meta elements in the ignored subtrees are not version evidence. Read only
    // the fixed meta name and version value, never arbitrary DOM attributes.
    const metas=doc.querySelectorAll('meta[name]');
    if(metas.length>MAX_WALK)return null;
    for(const el of metas){
      if(String(el.getAttribute('name')||'').toLowerCase()!=='app-version')continue;
      let p=el.parentElement, ignored=false;
      while(p){if(SKIP.has(tagOf(p))){ignored=true;break;}p=p.parentElement;}
      if(ignored)continue;
      const value=el.getAttribute('content');
      if(!validVersion(value)||(found&&version!==value))return null;
      found=true;version=value;
    }
    return found?version:null;
  }
  function projectStructure(doc){
    if(!doc?.documentElement)throw new Error('No rendered document.');
    // Reproduce the canonical normalized start/end token stream. Only element
    // nodes are visited. Unknown wrappers are transparent; ignored subtrees
    // (including SVG) are skipped. No outerHTML, text, values or raw snapshots.
    const parts=[], counts=Object.create(null), stack=[], openCounts=Object.create(null);
    let nodes=0, walked=0, structureTruncated=false;
    const inc=k=>{counts[k]=(counts[k]||0)+1;};
    const start=el=>{
      const tag=tagOf(el);
      if(!TAGS.has(tag))return;
      if(nodes>=MAX_NODES){structureTruncated=true;return;}
      nodes++;inc(tag);
      const kept=Object.create(null),role=el.getAttribute('role');
      if(ROLES.has(role)){kept.role=role;inc('role:'+role);}
      if(tag==='input'){
        const type=el.getAttribute('type');if(INPUT_TYPES.has(type)){kept.type=type;inc('input:'+type);}
      }
      for(const key of BOOLEAN)if(el.hasAttribute(key))kept[key]='';
      for(const key of ARIA){const value=el.getAttribute(key);if(value==='true'||value==='false'||value==='mixed')kept[key]=value;}
      // All retained values consist of fixed ASCII tokens; Python html.escape
      // is therefore an identity on them. Keep lexicographic attribute order.
      parts.push('<'+tag+Object.keys(kept).sort().map(k=>' '+k+'="'+kept[k]+'"').join('')+'>');
      if(!VOID.has(tag)){stack.push(tag);openCounts[tag]=(openCounts[tag]||0)+1;}
    };
    const end=tag=>{
      // The Python normalizer closes a matching open token and any descendants.
      // Preserve its end-tag behavior even after the retained-node limit.
      if(VOID.has(tag)||!openCounts[tag])return;
      while(stack.length){const t=stack.pop();openCounts[t]--;parts.push('</'+t+'>');if(t===tag)break;}
    };
    const rootElement=doc.documentElement;
    let el=rootElement;
    while(el){
      if(++walked>MAX_WALK){structureTruncated=true;break;}
      const tag=tagOf(el),ignored=SKIP.has(tag);
      if(!ignored)start(el);
      if(!ignored&&!VOID.has(tag)&&el.firstElementChild){el=el.firstElementChild;continue;}
      // Close the current leaf (unless ignored), then ascend until a sibling.
      if(!ignored)end(tag);
      while(el!==rootElement&&!el.nextElementSibling){el=el.parentElement;end(tagOf(el));}
      if(el===rootElement)break;
      el=el.nextElementSibling;
    }
    while(stack.length)parts.push('</'+stack.pop()+'>');
    return {normalized:'<!doctype html>\n<!-- inert structural snapshot; all text and dynamic attributes omitted -->\n'+parts.join('\n')+'\n',counts:Object.fromEntries(Object.entries(counts).sort(([a],[b])=>a<b?-1:a>b?1:0)),structureTruncated};
  }
  function routeTemplate(value){
    if(typeof value!=='string'||value.length>4096)return null;
    let u;try{u=new URL(value);}catch(_){return null;}
    // Exact observed native API host only; no aliases for versioned paths,
    // redirects, arbitrary path segments, encoded UUIDs or other origins.
    if(u.origin!=='https://prod.nd-api.com'||u.username||u.password)return null;
    const path=u.pathname;
    if(['/chat','/personas','/lorebooks','/rulebooks'].includes(path))return path;
    const p=path.split('/');
    if(p[0]!==''||!UUID.test(p[2]||''))return null;
    if(p[1]==='characters'){
      if(p.length===3)return '/characters/:botId';
      if(p.length===4&&p[3]==='conversations')return '/characters/:botId/conversations';
    }
    if(p[1]==='personas'){
      if(p.length===3)return '/personas/:personaId';
      if(p.length===5&&p[3]==='lorebook'&&p[4]==='attach')return '/personas/:personaId/lorebook/attach';
    }
    if(p.length===3&&p[1]==='lorebooks')return '/lorebooks/:lorebookId';
    if(p.length===3&&p[1]==='rulebooks')return '/rulebooks/:rulebookId';
    return null;
  }
  function nativeAttributed(event){
    // Conservative subset of Inspector's existing attribution. No extension
    // wrapper, QoL-correlated, unknown, browser-only or Driver claim is promoted.
    return event?.type==='network'&&event.attribution?.source==='spicychat-native'&&
      event.attribution.confidence==='confirmed'&&event.initiatorSourceHint==='spicychat-page'&&
      !/(?:chrome|moz|safari-web)-extension:\/\//i.test(String(event.initiator||''));
  }
  function evidenceCollector(){
    let scopeVersion=null,epoch=0;const rows=new Map();
    function reset(){epoch++;scopeVersion=null;rows.clear();}
    function scope(doc){const v=versionOf(doc);if(v!==scopeVersion){reset();scopeVersion=v;}return v;}
    function start(event,doc){
      if(!nativeAttributed(event)||!['fetch-request','xhr-request'].includes(event.subtype)||!METHODS.has(event.method))return null;
      const route=routeTemplate(event.requestedUrl||event.url);if(!route)return null;
      const version=scope(doc);return version?{epoch,version,method:event.method,routeTemplate:route,subtype:event.subtype}:null;
    }
    function finish(event,prior,request,doc){
      if(!prior||prior.epoch!==epoch||!nativeAttributed(event)||!statusOK(event.status)||event.method!==prior.method||event.subtype!==prior.subtype.replace('request','response'))return;
      if(routeTemplate(event.requestedUrl)!==prior.routeTemplate||routeTemplate(event.finalUrl)!==prior.routeTemplate)return;
      // Require the actual requested and response path to match in memory;
      // equal templates alone could conceal a redirect to another entity.
      try{const a=new URL(event.requestedUrl),b=new URL(event.finalUrl),c=new URL(request.requestedUrl||request.url);if(a.origin!==b.origin||a.pathname!==b.pathname||a.origin!==c.origin||a.pathname!==c.pathname)return;}catch(_){return;}
      if(scope(doc)!==prior.version||prior.epoch!==epoch)return;
      const item={method:prior.method,routeTemplate:prior.routeTemplate,status:event.status,classification:'observed-passive'};
      const key=JSON.stringify(item);if(!rows.has(key)&&rows.size<100)rows.set(key,item);
    }
    function snapshot(doc){if(!scope(doc))return [];return [...rows.values()].map(x=>({...x}));}
    return Object.freeze({start,finish,snapshot,reset});
  }
  function validate(manifest){
    if(!exactKeys(manifest,FIELDS)||manifest.contract!==CONTRACT||manifest.schemaVersion!==1||!validVersion(manifest.version)||
      !validUtc(manifest.observedAt)||
      manifest.producer!=='inspector'||manifest.captureType!=='authenticated-structure-only'||!ROUTES.includes(manifest.route)||!STATES.includes(manifest.state)||
      typeof manifest.structureSha256!=='string'||manifest.structureSha256.length!==64||!(/^[0-9a-f]{64}$/).test(manifest.structureSha256)||typeof manifest.structureTruncated!=='boolean'||!object(manifest.counts))return false;
    let n=0;for(const [k,v] of Object.entries(manifest.counts)){if(!COUNT_KEYS.has(k)||!Number.isInteger(v)||v<1||v>MAX_NODES)return false;if(TAGS.has(k))n+=v;}
    if(n>MAX_NODES||!Array.isArray(manifest.apiEvidence)||manifest.apiEvidence.length>100)return false;
    return manifest.apiEvidence.every(e=>exactKeys(e,['method','routeTemplate','status','classification'])&&METHODS.has(e.method)&&API_ROUTES.has(e.routeTemplate)&&statusOK(e.status)&&e.classification==='observed-passive');
  }
  async function capture(doc,route,state,apiEvidence=[]){
    if(!ROUTES.includes(route)||!STATES.includes(state))throw new Error('Choose an approved route and UI state.');
    const version=versionOf(doc);if(!version)throw new Error('Native app-version is missing, invalid or conflicting.');
    const observedAt=new Date().toISOString();
    const structure=projectStructure(doc);
    if(versionOf(doc)!==version)throw new Error('Native version changed during capture.');
    const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(structure.normalized));
    const structureSha256=Array.from(new Uint8Array(digest),x=>x.toString(16).padStart(2,'0')).join('');
    const manifest={contract:CONTRACT,schemaVersion:1,version,observedAt,producer:'inspector',captureType:'authenticated-structure-only',route,state,structureSha256,counts:structure.counts,structureTruncated:structure.structureTruncated,apiEvidence};
    if(!validate(manifest))throw new Error('Capture did not satisfy the Archive contract.');
    return manifest;
  }
  root.SCIWebVersionCapture=Object.freeze({ROUTES:Object.freeze(ROUTES),STATES:Object.freeze(STATES),versionOf,projectStructure,routeTemplate,evidenceCollector,validate,capture});
})(globalThis);
