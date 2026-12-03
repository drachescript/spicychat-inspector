/* Native navigation reporting; extracted unchanged from inspector.js. */
// Native navigation: only the fixed controls and bounded structural evidence.
function nativeNavigationProjection(e) {
  if(e?.type!=='dom'||!['native-navigation-click','native-navigation-result'].includes(e.subtype))return null;
  if(!['sidebar','create','my-creations'].includes(e.control)||!Number.isSafeInteger(e.navigationRef)||e.navigationRef<1)return null;
  const labels=['Create','My Creations','Create-dropdown','My Creations-dropdown','navigation-button-menu-toggle-desktop'];
  const safeLabel=v=>labels.includes(v)?v:null;
  const items={create:['Navigation-CreateChatbotLink','nav-create-lorebook','nav-create-rulebook','nav-create-group','Navigation-CreateVoiceLink'],'my-creations':['Navigation-MyChatbotsLink','Navigation-MyLorebooksLink','nav-my-rulebooks','Navigation-MyGroupChatsLink','Navigation-MyVoicesLink']};
  const state=s=>{
    if(!s||typeof s!=='object')return null;
    const menus={};
    for(const [k,allowed] of Object.entries(items)) {
      const m=s.menus?.[k];if(!m||typeof m!=='object')continue;
      const filter=a=>Array.isArray(a)?allowed.filter(id=>a.includes(id)):[];
      menus[k]={present:m.present===true,label:safeLabel(m.label),ariaExpanded:typeof m.ariaExpanded==='boolean'?m.ariaExpanded:null,chevron:['up','down'].includes(m.chevron)?m.chevron:null,inlineItems:filter(m.inlineItems),outsideItems:filter(m.outsideItems)};
    }
    return {mode:['full','mini','unknown','unavailable'].includes(s.mode)?s.mode:'unknown',declaredWidthPx:Number.isFinite(s.declaredWidthPx)&&s.declaredWidthPx>=0&&s.declaredWidthPx<=10000?s.declaredWidthPx:null,menus};
  };
  const row={type:'dom',subtype:e.subtype,ts:e.ts,pageId:e.pageId,tabId:e.tabId,pageUrl:e.pageUrl||e.url,navigationRef:e.navigationRef,control:e.control};
  if(e.subtype==='native-navigation-click')return {...row,label:safeLabel(e.label),before:state(e.before)};
  return {...row,reason:['followup-sample','superseded','intervening-click','intervening-input','route-changed','capture-disabled','pagehide','freeze'].includes(e.reason)?e.reason:'unknown',elapsedMs:Number.isFinite(e.elapsedMs)&&e.elapsedMs>=0?e.elapsedMs:null,syntheticSidebarClicks:Number.isSafeInteger(e.syntheticSidebarClicks)&&e.syntheticSidebarClicks>=0&&e.syntheticSidebarClicks<=2?e.syntheticSidebarClicks:null,syntheticTargetClicks:Number.isSafeInteger(e.syntheticTargetClicks)&&e.syntheticTargetClicks>=0&&e.syntheticTargetClicks<=2?e.syntheticTargetClicks:null,after:state(e.after)};
}
function buildNativeNavigationDiagnostics(events) {
  const byRef=new Map();let clicks=0,results=0,unpaired=0,ambiguous=0;
  for(const e of events){const p=nativeNavigationProjection(e);if(!p)continue;
    if(p.subtype==='native-navigation-click')clicks++;else results++;
    if(!p.pageId){unpaired++;continue;}
    const key=JSON.stringify([p.tabId??null,p.pageId,p.navigationRef]);
    const row=byRef.get(key)||{click:null,result:null,duplicate:false};
    const slot=p.subtype==='native-navigation-click'?'click':'result';if(row[slot])row.duplicate=true;else row[slot]=p;byRef.set(key,row);
  }
  const recent=[],history=new Map();let sampled=0,otherMenuChanged=0,miniToFull=0,miniTargetOpened=0,miniTargetClosed=0,priorToggle=0,priorPreserved=0,priorUnknown=0,crossModeOtherChanged=0;
  const scope=e=>JSON.stringify([e.tabId??null,e.pageId,e.pageUrl??null]);
  const openState=(s,k)=>{
    const m=s?.menus?.[k];if(s?.mode!=='full'||!m?.present)return null;
    // A disagreement between explicit indicators and mounted items is unknown.
    const signals=[];if(typeof m.ariaExpanded==='boolean')signals.push(m.ariaExpanded);
    if(m.chevron==='up'||m.chevron==='down')signals.push(m.chevron==='up');
    if(m.inlineItems.length)signals.push(true);
    return signals.length&&signals.every(v=>v===signals[0])?signals[0]:null;
  };
  const states=s=>Object.fromEntries(['create','my-creations'].map(k=>[k,openState(s,k)]));
  // Process by click chronology, not the input array or result arrival order.
  const rows=[...byRef.values()].sort((a,b)=>(a.click?.ts??a.result?.ts??0)-(b.click?.ts??b.result?.ts??0));
  for(const r of rows){
    const c=r.click,a=r.result,identity=c||a,k=scope(identity),prior=history.get(k);history.delete(k);
    if(r.duplicate){ambiguous++;continue;}
    if(!c||!a||c.control!==a.control||!Number.isFinite(c.ts)||!Number.isFinite(a.ts)||a.ts<c.ts||scope(c)!==scope(a)){unpaired++;continue;}
    const before=c.before,after=a.after,changedMenus=[];
    const valid=a.reason==='followup-sample'&&before&&after;
    const comparable=valid&&before.mode===after.mode&&['full','mini'].includes(before.mode);
    if(comparable){sampled++;
      for(const menu of ['create','my-creations']){
        const b=before.menus[menu],n=after.menus[menu];if(!b?.present||!n?.present)continue;
        if(JSON.stringify([b.ariaExpanded,b.chevron,b.inlineItems,b.outsideItems])!==JSON.stringify([n.ariaExpanded,n.chevron,n.inlineItems,n.outsideItems]))changedMenus.push(menu);
      }
      if(c.control!=='sidebar'&&changedMenus.some(m=>m!==c.control))otherMenuChanged++;
    }
    // Retain only the explicitly observed state immediately before an observed collapse.
    // Any subsequent tracked navigation action consumes or invalidates that reference.
    if(valid&&c.control==='sidebar'&&before.mode==='full'&&after.mode==='mini')history.set(k,{ref:c.navigationRef,ts:a.ts,menus:states(before)});
    let transition=null;
    if(valid&&before.mode==='mini'&&after.mode==='full'&&c.control!=='sidebar'){
      miniToFull++;
      const final=states(after),observedPrior=prior&&prior.ts<=c.ts&&prior.ref+1===c.navigationRef?prior:null;
      const previous=observedPrior?.menus?.[c.control]??null,current=final[c.control];
      if(current===true)miniTargetOpened++;else if(current===false)miniTargetClosed++;
      const relation=previous===null||current===null?'unknown':previous===current?'preserved':'toggled';
      if(relation==='unknown')priorUnknown++;else if(relation==='preserved')priorPreserved++;else priorToggle++;
      const other=c.control==='create'?'my-creations':'create';
      const otherBefore=observedPrior?.menus?.[other]??null,otherAfter=final[other];
      const otherRelation=otherBefore===null||otherAfter===null?'unknown':otherBefore===otherAfter?'preserved':'changed';
      if(otherRelation==='changed')crossModeOtherChanged++;
      transition={kind:'mini-to-full',priorCollapseRef:observedPrior?.ref??null,priorFullMenus:observedPrior?.menus??null,resultFullMenus:final,targetRelation:relation,otherMenu:other,otherRelation};
    }
    recent.push({ts:c.ts,pageId:c.pageId,tabId:c.tabId,navigationRef:c.navigationRef,control:c.control,label:c.label,before,after,reason:a.reason,elapsedMs:a.elapsedMs,syntheticSidebarClicks:a.syntheticSidebarClicks,syntheticTargetClicks:a.syntheticTargetClicks,comparable:!!comparable,changedMenus,transition});
  }
  return {clicks,results,unpaired,ambiguous,sampled,otherMenuChanged,miniToFull,miniTargetOpened,miniTargetClosed,priorToggle,priorPreserved,priorUnknown,crossModeOtherChanged,recent:recent.sort((a,b)=>b.ts-a.ts).slice(0,30),note:'Bounded DOM observations, not handler tracing. Width is declared CSS width; items are mounted (not proven visible). Mini state is unknown. A prior full state is linked only to the immediately preceding retained sidebar collapse in the same page/route; unseen changes remain possible. Closed target after mini activation is not proof of wrong-menu activation. Known synthetic control clicks are counted separately; their source is not proven.'};
}

