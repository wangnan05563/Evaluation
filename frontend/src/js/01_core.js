// 后端专属端口 8020（8000 与 MorningBrief/20_News 冲突，见 README / dev-shell/main.js）。
// 页面由后端同源提供时直接复用 origin；file:// 直接打开时回退到 127.0.0.1:8020，
// 避免硬编码端口与实际监听端口不一致导致 fetch 直接 Failed to fetch。
const API=(location.protocol==='http:'||location.protocol==='https:')?location.origin:'http://127.0.0.1:8020';
// T03724：UFP 口径与母版成品表一致——按类别默认权重（母版无复杂度列），复杂度仅作记录。
const WEIGHT={ILF:10,EIF:7,EI:4,EO:5,EQ:4}; const WEIGHT_PRE={ILF:35,EIF:15};
const STD_WEIGHT={ILF:{低:7,中:10,高:15},EIF:{低:5,中:7,高:10},EI:{低:3,中:4,高:6},EO:{低:4,中:5,高:7},EQ:{低:3,中:4,高:6}};
let cxMode='企业母版';   // T06188：企业母版（默认）/ 标准IFPUG（DET/RET/FTR）
const REUSE={低:1,中:2/3,高:1/3}; const MODIFY={新增:1,修改:.8,删除:.2};
const CATCOLOR={ILF:'c-ILF',EIF:'c-EIF',EI:'c-EI',EO:'c-EO',EQ:'c-EQ'};
let items=[]; let gSummary=null; let gSid=null; let curFile=null;
const $=s=>document.querySelector(s);
/* T01555（批次5）：动态文案注册表——写入「驻留 DOM」的文案时记录 (元素, 组合函数)，
   语言切换后 setLang 调 dynPaint() 按当前字典重算重绘。瞬时提示（toast/confirm/prompt）
   不进表：弹出即定语言、消失即失效，调用点直接用 t()/tf() 即可。 */
const __dyn=[];
function dynBind(el,fn,mode){const ex=__dyn.find(d=>d.el===el);
  if(ex){ex.fn=fn;ex.mode=mode;}else __dyn.push({el,fn,mode});
  const v=fn();
  if(v!=null){
    if(mode==="html"){el.innerHTML=v;}else{el.textContent=v;}
  }}
function dynText(sel,fn){const el=typeof sel==="string"?$(sel):sel;if(el){dynBind(el,fn,"text");}return el;}
function dynHtml(sel,fn){const el=typeof sel==="string"?$(sel):sel;if(el){dynBind(el,fn,"html");}return el;}
function dynClear(sel){const el=typeof sel==="string"?$(sel):sel;const i=__dyn.findIndex(d=>d.el===el);if(i>=0)__dyn.splice(i,1);}
function dynPaint(){let htmlPainted=false;for(const d of __dyn){if(!document.body.contains(d.el))continue;
  const v=d.fn();if(v!=null){if(d.mode==="html"){d.el.innerHTML=v;htmlPainted=true;}else d.el.textContent=v;}}
  // T01556：html 模式重绘会重建 <i data-lucide> 占位，补一次图标化，避免切语言后图标消失
  if(htmlPainted)window.lucide&&lucide.createIcons();}
// 数据域中文值（低/中/高、新增/修改/删除）是 REUSE/MODIFY 的字典键，
// 迁移的是「显示文本」：option 显式带 value=原中文值，label 走 t()，后端与计算不受影响。
const LV={低:"low",中:"mid",高:"high",新增:"new",修改:"change",删除:"del"};
// 属性转义：system 等字段可能含引号/尖括号，拼进 HTML 属性前必须转义
const escAttr=s=>String(s??'').replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;").replaceAll("'","&#39;");
/* T06173/WCAG 4.1.2：配置页/表格内存在大量“视觉有标题、程序无名称”的输入控件。
   统一按最近的表头、.f-w 字段名或卡片标题补 aria-label；已有 name 的控件不覆盖。 */
function _a11yTableName(el){
  const tr=el.closest("tr");
  if(!tr)return "";
  const cell=el.closest("td,th"),table=tr.closest("table");
  if(!cell||!table)return "";
  const idx=[...tr.children].indexOf(cell),th=table.querySelectorAll("thead th")[idx];
  return th?th.textContent.replaceAll(/\s+/g," ").trim():"";
}
function _a11yWrapName(el){
  const wrap=el.closest(".fill,.cfg-row,.field,.form-row");
  const lab=wrap&&wrap.querySelector(".f-w,.lbl,.cap,.sw-label");
  return lab?lab.textContent.replaceAll(/\s+/g," ").trim():"";
}
function _a11yCardName(el){
  const card=el.closest(".glass.pad,.card");
  const title=card&&card.querySelector(".card-title");
  return title?(title.querySelector("span")||title).textContent.replaceAll(/\s+/g," ").trim():"";
}
function a11yLabelControls(root=document){
  const scope=root&&root.querySelectorAll?root:document;
  scope.querySelectorAll("input,select,textarea").forEach(el=>{
    const type=(el.getAttribute("type")||"").toLowerCase();
    if(type==="hidden"||type==="file")return;
    if(el.getAttribute("aria-label")||el.getAttribute("aria-labelledby")||el.closest("label"))return;
    let name=_a11yTableName(el)||_a11yWrapName(el)||_a11yCardName(el);
    if(!name&&el.getAttribute("placeholder"))name=el.getAttribute("placeholder").trim();
    if(!name&&el.id)name=el.id;
    if(name)el.setAttribute("aria-label",name.slice(0,96));
  });
}
a11yLabelControls();
document.addEventListener("DOMContentLoaded",()=>{a11yLabelControls();setTimeout(()=>a11yLabelControls(),600);});
function confidenceOf(it){
  if(!it)return null;
  const v=it.confidence;
  if(v==null||v==="")return null;
  const n=Number(v);
  if(!Number.isFinite(n))return null;
  return Math.max(0,Math.min(1,n>1?n/100:n));
}
function confBadge(it){
  const c=confidenceOf(it);
  if(c==null)return "";
  const pct=Math.round(c*100), lv=c<0.7?"low":c<0.85?"mid":"high";
  const label=(typeof tf==="function")?tf("review.confidence.short",{n:pct}):"置信 "+pct+"%";
  return `<span class="rwb-conf-badge ${lv}" title="${escAttr(label)}">${escAttr(label)}</span>`;
}
function isAiOrigin(it){
  return !!it && (it.origin==="ai"||it.origin==="llm"||it.origin==="rule");
}
window.isAiOrigin=isAiOrigin;
function canConfirmItem(it){
  if(!it)return false;
  if(it.can_confirm===false)return false;
  if(it.origin==="manual")return true;
  if(isAiOrigin(it)){
    return Array.isArray(it.evidence)&&it.evidence.some(e=>e&&String(e.quote||"").trim());
  }
  return true;   // 历史数据/粘贴导入未标记来源，保持旧交互不变
}
window.canConfirmItem=canConfirmItem;
window.confidenceOf=confidenceOf;
window.confBadge=confBadge;
function badge(it){return (it.ok?'<span class="stat st-ok"><i aria-hidden="true" data-lucide="circle-check"></i>'+t("review.dock.ok")+'</span>':'<span class="stat st-md"><i aria-hidden="true" data-lucide="clock-3"></i>'+t("review.badge.pending")+'</span>')+confBadge(it);}
function cxInt(v,d){const n=Number.parseInt(v,10);return Number.isFinite(n)?n:d;}
function cxDefaultDet(type){return (type==='ILF'||type==='EIF')?20:10;}
function _stdIlf(d,r){
  if(r<=1)return d<=50?'低':'中';
  if(r<=5)return d<=19?'低':(d<=50?'中':'高');
  return d<=19?'中':'高';
}
function _stdEi(d,f){
  if(f<=2)return d<=4?'低':(d<=15?'中':'高');
  return d<=4?'中':'高';
}
function _stdOther(d,f){
  if(f<=3)return d<=5?'低':(d<=19?'中':'高');
  return d<=5?'中':'高';
}
function stdComplexity(it){
  const d=Math.max(1,cxInt(it.det,cxDefaultDet(it.type)));
  const r=Math.max(1,cxInt(it.ret,2));
  const f=Math.max(0,cxInt(it.ftr,1));
  if(it.type==='ILF'||it.type==='EIF')return _stdIlf(d,r);
  if(it.type==='EI')return _stdEi(d,f);
  return _stdOther(d,f);
}
function stdUfp(it){const w=STD_WEIGHT[it.type];return w?w[stdComplexity(it)]:(WEIGHT[it.type]||0);}
function ufp(it){if(cxMode==='标准IFPUG'){return stdUfp(it);}const m=$("#methodSel");return (m&&m.value==="预估功能点"&&WEIGHT_PRE[it.type]!=null)?WEIGHT_PRE[it.type]:WEIGHT[it.type];}
function onMethodChange(){if(items.length)render();}
function cxHintText(){
  const en=(document.documentElement.lang||"zh").toLowerCase().startsWith("en");
  if(cxMode==='标准IFPUG')return en
    ?'Standard IFPUG: UFP is calculated from the DET/RET/FTR complexity matrix and matches the manual matrix.'
    :'已切换标准 IFPUG：UFP 按 DET/RET/FTR 复杂度矩阵计算，结果与手工矩阵一致。';
  return en
    ?'Enterprise template: UFP uses category default weights; complexity is recorded for review only.'
    :'已按 IFPUG 初识，请人工复核类别与复杂度；企业母版按类别默认权重计算 UFP。';
}
function refreshCxHint(){
  const hint=$("#cxHint");if(hint)dynText(hint,cxHintText);
  const th=$("#cxColHead");if(th)th.title=cxMode==='标准IFPUG'
    ?'标准 IFPUG：按 DET/RET/FTR 判定低/中/高并取标准权重'
    :'企业母版：复杂度仅作记录，UFP 按类别默认权重计算';
}
function onCxModeChange(){
  const sel=$("#cxModeSel");cxMode=sel?sel.value:'企业母版';
  if(cxMode==='标准IFPUG')items.forEach(it=>{
    it.det=cxInt(it.det,cxDefaultDet(it.type));it.ret=cxInt(it.ret,2);it.ftr=cxInt(it.ftr,1);it.cx=stdComplexity(it);
  });
  refreshCxHint();render();saveFormState();
}
function us(it){return ufp(it)*REUSE[it.reuse]*MODIFY[it.modify];}
function optHTML(v,cur,label){return `<option value="${v}" ${v===cur?"selected":""}>${label}</option>`;}
function cxCellHTML(it){return `<select class="pick" aria-label="${t("review.th.cx")} ${it.seq}" data-k="cx" data-seq="${it.seq}">${['低','中','高'].map(c=>optHTML(c,it.cx,t("common.lv."+LV[c]))).join('')}</select>`;}
function stdCxHTML(it){
  const d=cxInt(it.det,cxDefaultDet(it.type)),r=cxInt(it.ret,2),f=cxInt(it.ftr,1),cx=stdComplexity(it);
  const inp=(k,v,lab,max)=>{
    const maxAttr=max?`max="${max}"`:'';
    return `<input class="pick" type="number" min="0" ${maxAttr} step="1" value="${v}" data-k="${k}" data-seq="${it.seq}" aria-label="${lab} ${it.seq}" style="width:42px;padding:2px 3px;font-size:11px">`;
  };
  return `<div style="display:flex;gap:3px;align-items:center;flex-wrap:wrap" title="DET / RET / FTR">`+
    inp('det',d,'DET',null)+inp('ret',r,'RET',null)+inp('ftr',f,'FTR',null)+
    `<span class="cat ${CATCOLOR[it.type]}" data-cx="${it.seq}" style="min-width:28px;text-align:center">${cx}</span></div>`;
}
function reuseHTML(it){return `<select class="pick" aria-label="${t("review.th.reuse")} ${it.seq}" data-k="reuse" data-seq="${it.seq}">${['低','中','高'].map(v=>optHTML(v,it.reuse,t("common.lv."+LV[v]))).join('')}</select>`;}
function modHTML(it){return `<select class="pick" aria-label="${t("review.th.modify")} ${it.seq}" data-k="modify" data-seq="${it.seq}">${['新增','修改','删除'].map(v=>optHTML(v,it.modify,t("common.mod."+LV[v]))).join('')}</select>`;}
function typeCell(it){return `<select class="pick" aria-label="${t("review.th.count_item")} ${it.seq}" data-k="type" data-seq="${it.seq}">${Object.keys(CATCOLOR).map(t=>"<option "+(t===it.type?" selected":"")+">"+t+"</option>").join('')}</select>`;}
function refreshRow(it){const tr=document.querySelector(`#tbody .rowr[data-seq="${it.seq}"]`);if(!tr)return;
tr.querySelector('[data-u]').textContent=ufp(it);tr.querySelector('[data-s]').textContent=us(it).toFixed(2);const ct=tr.querySelector(".cat");ct.className="cat "+CATCOLOR[it.type];ct.textContent=it.type;
const cx=tr.querySelector('[data-cx]');if(cx)cx.textContent=it.cx;}
function refreshTotals(){
  const okT=items.filter(x=>x.ok),tU=items.reduce((a,x)=>a+ufp(x),0),tS=items.reduce((a,x)=>a+us(x),0).toFixed(2);
  $("#okCnt").textContent=okT.length;$("#leftCnt").textContent=items.length-okT.length;
  // listCnt 由 render() 按当前筛选结果写入；这里不再覆盖，否则筛选/搜索后计数恒为总数。
  $("#treeUfp").textContent=tU;$("#dockUfp").textContent=tU;$("#dockUs").textContent=tS;$("#goRes").disabled=okT.length!==items.length;
}
function buildTree(){
  const sys={};items.forEach(x=>sys[x.system]=(sys[x.system]||0)+1);
  // 首节点"全部功能点"用于清除过滤；节点通过 data-sys 携带系统名，点击经 filterSys(this) 传递，避免内联字符串拼接转义问题
  // FR-UI05：树节点是可点击控件，须补 role=button + tabindex=0 + Enter/Space 键效，
  // 否则键盘用户无法按模块筛选（SonarQube Web:S6848 交互元素键盘等价）。
  // data-sys 用 escAttr 转义后同时拼进 data 属性与 keydown 的 this 引用需谨慎——
  // 故 keydown 直接复用 onclick 的表达式文本（this 绑定同一元素，天然安全）。
  const tnode=(sysAttr,icon,label)=>`<div class="tnode"${sysAttr} role="button" tabindex="0" onclick="filterSys(this)" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();filterSys(this)}"><i aria-hidden="true" data-lucide="${icon}"></i>${label}</div>`;
  $("#tree").innerHTML=
    tnode(' data-sys=""',"layers",`${t("review.tree.all")} <span class="cnt">${items.length}</span>`)+
    Object.entries(sys).map(([k,n]) =>
    tnode(` data-sys="${escAttr(k)}"`,"folder",`${escAttr(k)} <span class="cnt">${n}</span>`)).join("");
  window.lucide&&lucide.createIcons();
}
let sortState=null;   // M3/FR-1.4：{key,dir} 作用于渲染副本，items 原序与 seq 引用稳定
let curSeq=null;      // 键盘焦点行
function visibleItems(){  // 筛选（叠加 AND，仅隐藏不丢数据）+ 搜索 + 排序
  const q=($("#q").value||"").trim().toLowerCase();
  const fs=$("#fSys").value,ft=$("#fType").value,fr=$("#fReuse").value,todo=$("#fTodo").checked;
  let arr=items.filter(it=>{
    if(fs&&it.system!==fs)return false;
    if(ft&&it.type!==ft)return false;
    if(fr&&it.reuse!==fr)return false;
    if(todo&&it.ok)return false;
    if(q&&!(String(it.desc||"")+String(it.count_item||"")+String(it.system||"")).toLowerCase().includes(q))return false;
    return true;
  });
  if(window.RWB&&RWB.filter) arr=arr.filter(it=>RWB.match(it));
  if(sortState){const{key,dir}=sortState;
    arr=[...arr].sort((a,b)=>{const va=key==="us"?us(a):a[key],vb=key==="us"?us(b):b[key];
      return (va>vb?1:va<vb?-1:0)*dir;});}
  else if(window.RWB&&RWB.riskSort) arr=[...arr].sort((a,b)=>RWB.score(b)-RWB.score(a));
  else if(window.RWB&&RWB.confSort) arr=RWB.sortByConfidence(arr);
  return arr;
}
function syncSysFilter(){const sel=$("#fSys");if(!sel)return;
const cur=sel.value;
  const sys=[...new Set(items.map(x=>x.system))];
  sel.innerHTML='<option value="">'+t("review.filter.sys")+'</option>'+sys.map(s=>`<option ${s===cur?"selected":""}>${s}</option>`).join("");}
function sortBy(key){if(!sortState||sortState.key!==key)sortState={key,dir:1};
  else if(sortState.dir===1)sortState={key,dir:-1};else sortState=null;
render();}
/* T01501（S3776）：原为 forEach 内双层嵌套判空 + 三元套三元（排序列判定 + aria-sort 判定），
   复杂度超阈值。拆为「取排序态」与「取 aria-sort 值」两个纯函数，循环体只做赋值。*/
function sortDirOf(key){
  if(!sortState)return 0;            // 0=未排序
  if(sortState.key!==key)return 0;
  return sortState.dir;               // 1=升序 -1=降序
}
function ariaSortOf(key){
  const d=sortDirOf(key);
  return d===0?"none":(d===1?"ascending":"descending");
}
function updateSortInd(){
  ["desc","type","us"].forEach(k=>{
    const d=sortDirOf(k);
    const el=document.getElementById("s-"+k);
    if(el)el.textContent=d===0?"":(d===1?"▲":"▼");
    // FR-UI05：aria-sort 同步实际排序状态，读屏才能播报当前列与升降序（WCAG 1.3.1）
    const th=document.querySelector(`.ct-h[onclick*="sortBy('${k}')"]`);
    if(th)th.setAttribute("aria-sort",ariaSortOf(k));
  });
}
function clearFilters(){$("#q").value="";["fSys","fType","fReuse"].forEach(id=>$("#"+id).value="");
  $("#fTodo").checked=false;sortState=null;render();toast(t("review.filter.cleared"));}
// FR-UI07：emptyState / errorBox 已迁至 22_fr_ui04_ui07_动效_空态插画.js（补插画与语义容器），
// 本模块只保留列表渲染，避免两处定义互相覆盖（后定义者胜出会静默改行为）。
function _liteRowHTML(it){
  const blocked=!canConfirmItem(it);
  const ckTitle=blocked?(typeof t==="function"?t("review.evidence.no_confirm"):"该项没有原文证据，不能确认"):"";
  return `<div class="rowr ${it.ok?'done':''}" data-seq="${it.seq}" data-sys="${escAttr(it.system)}" role="row" title="10k 紧凑模式：使用批量操作编辑">
      <div class="ct-c ct-ck" role="gridcell"><input type="checkbox" class="ck" aria-label="选择功能项 ${it.seq}" ${it.ok?'checked':''} ${blocked?'disabled aria-disabled="true"':''} title="${escAttr(ckTitle)}"></div>
      <div class="ct-c" role="gridcell"><div class="desc" role="button" tabindex="0" aria-expanded="false" title="${escAttr(it.desc||it.count_item||'')}">${it.desc||it.count_item}</div></div>
      <div class="ct-c" role="gridcell"><div class="cat ${CATCOLOR[it.type]}">${it.type}</div><div style="font-size:11px;color:var(--muted);margin-top:4px">${it.count_item}</div></div>
      <div class="ct-c" role="gridcell">${escAttr(it.cx||'')}</div>
      <div class="ct-c num" role="gridcell" data-u>${ufp(it)}</div><div class="ct-c" role="gridcell">${it.reuse||''}</div><div class="ct-c" role="gridcell">${it.modify||'新增'}</div><div class="ct-c num" role="gridcell" data-s>${us(it).toFixed(2)}</div>
      <div class="ct-c" role="gridcell"><span class="rowst"><span class="stat ${it.ok?'st-ok':'st-md'}">${it.ok?t("review.dock.ok"):t("review.badge.pending")}</span></span></div>
    </div>`;
}
function _fullRowHTML(it){
  const blocked=!canConfirmItem(it);
  const ckTitle=blocked?(typeof t==="function"?t("review.evidence.no_confirm"):"该项没有原文证据，不能确认"):"";
  return `<div class="rowr ${it.ok?'done':''}" data-seq="${it.seq}" data-sys="${escAttr(it.system)}" role="row">
      <div class="ct-c ct-ck" role="gridcell"><input type="checkbox" class="ck" aria-label="选择功能项 ${it.seq}" ${it.ok?'checked':''} ${blocked?'disabled aria-disabled="true"':''} title="${escAttr(ckTitle)}"></div>
      <div class="ct-c" role="gridcell"><div class="descline"><div class="desc" role="button" tabindex="0" aria-expanded="false" title="${escAttr(it.desc||it.count_item||'')}">${it.desc||it.count_item}</div><button class="toggle" onclick="toggleBasis(${it.seq})" title="${t("review.basis.title")}" aria-label="${t("review.basis.title")}" aria-expanded="false"><i aria-hidden="true" data-lucide="chevron-down" style="width:13px;height:13px;vertical-align:-2px"></i></button></div>${it.stable_id?`<div style="font-size:10px;color:var(--muted);font-family:ui-monospace,Consolas,monospace;margin-top:2px" title="稳定功能ID">${escAttr(it.stable_id)}</div>`:''}<div class="basis">${it.basis||''}</div></div>
      <div class="ct-c" role="gridcell"><div class="cat ${CATCOLOR[it.type]}">${it.type}</div><div style="font-size:11px;color:var(--muted);margin-top:4px">${it.count_item}</div></div>
      <div class="ct-c" role="gridcell"><div style="display:flex;gap:4px;align-items:flex-start;flex-wrap:wrap">${typeCell(it)}${cxMode==='标准IFPUG'?stdCxHTML(it):cxCellHTML(it)}</div></div>
      <div class="ct-c num" role="gridcell" data-u>${ufp(it)}</div><div class="ct-c" role="gridcell">${reuseHTML(it)}</div><div class="ct-c" role="gridcell">${modHTML(it)}</div><div class="ct-c num" role="gridcell" data-s>${us(it).toFixed(2)}</div>
      <div class="ct-c" role="gridcell"><span class="rowst">${badge(it)}</span></div>
    </div>`;
}
function rowHTML(it,lite){return lite?_liteRowHTML(it):_fullRowHTML(it);}
function _clearTable(tb){
  tb.classList.remove("virtual");tb.style.height="";tb.__ctPool=null;tb.__ctRows=null;tb.__ctTotalH=null;tb.removeAttribute("role");
}
function _renderEmpty(light,icon,titleKey,bodyKey,extra){
  const tb=$("#tbody");
  _clearTable(tb);
  tb.innerHTML=`<div class="ct-empty">${emptyState(icon,t(titleKey),t(bodyKey),extra)}</div>`;
  if(!light){refreshTotals();window.lucide&&lucide.createIcons();}
}
function _renderVirtual(arr,lite,light){
  const tb=$("#tbody");
  if(!light){tb.innerHTML="";tb.__ctPool=null;tb.__ctRows=null;tb.__ctTotalH=null;}
  tb.setAttribute("role","rowgroup");
  ctRenderVirtual(tb,arr,it=>rowHTML(it,lite),curSeq,window.__showb);
  ctBindScroll(tb,()=>render({light:true}));
  if(!light){refreshTotals();window.lucide&&lucide.createIcons();}
}
function _renderRows(arr,lite){
  const tb=$("#tbody");
  _clearTable(tb);
  tb.setAttribute("role","rowgroup");
  tb.innerHTML=arr.map(it=>rowHTML(it,lite).replace('class="rowr',`class="rowr ${it.seq===curSeq?'cur':''} ${window.__showb&&window.__showb.has(it.seq)?'showb':''}`)).join("");
  refreshTotals();window.lucide&&lucide.createIcons();
}
function render(opts){   // FR-3.3：light 模式跳过树重建/筛选/汇总/图标，仅重画虚拟窗口
  const light=opts&&opts.light;
  if(!light&&window.RWB) setTimeout(()=>RWB.onRender(),0);
  if(!light){buildTree();syncSysFilter();updateSortInd();}
  const arr=light&&window.__ctArr?window.__ctArr:visibleItems();
  if(!light)window.__ctArr=arr;
  const lite=items.length>CT.liteLimit;   // 10k 级列表：紧凑只读行，编辑走批量操作
  const vrEl=$("#v-review");if(vrEl)vrEl.classList.toggle("ct-lite",lite);
  if(!light){$("#listCnt").textContent=tf("review.count",{n:arr.length});
    const bb=$("#batchBar");bb.style.display=arr.length?"flex":"none";$("#batchCnt").textContent=arr.length;}
  if(!items.length){_renderEmpty(light,"inbox","review.empty.title","review.empty.body","");return;}
  if(!arr.length){_renderEmpty(light,"search-x","review.empty2.title","review.empty2.body",'<button class="btn btn-ghost" onclick="clearFilters()">'+t("review.empty2.btn")+'</button>');return;}
  if(!window.__showb)window.__showb=new Set();   // FR-3.3：展开状态改 Set 驱动（虚拟路径可还原）
  if(arr.length>CT.threshold){   // FR-3.3（UI03）：虚拟滚动窗口渲染
    _renderVirtual(arr,lite,light);
    return;
  }
  _renderRows(arr,lite);
}
function _handleRowCheck(ck){
  const row=ck.closest(".rowr"),seq=+row.dataset.seq,it=items.find(x=>x.seq===seq);
  if(!it)return;
  if(ck.checked && !canConfirmItem(it)){
    ck.checked=false;
    if(window.toast)toast(t("review.evidence.no_confirm"));
    return;
  }
  if(it.ok===ck.checked)return;
  pushUndo("确认状态");
  it.ok=ck.checked;row.classList.toggle("done",ck.checked);
  if(isAiOrigin(it)){it.human_decision=it.ok?"confirmed":"unconfirmed";it.decision_at=it.ok?new Date().toISOString():null;}
  const rs=row.querySelector(".rowst");if(rs)rs.innerHTML=badge(it);
  window.lucide&&lucide.createIcons();refreshTotals();saveFormState();updateUndoUI();
  if(window.ReviewPerf)ReviewPerf.action("row_toggle",{seq,ok:it.ok});
}
function _handleFieldChange(s){
  if(!s.dataset.k)return;
  const it=items.find(x=>x.seq===+s.dataset.seq);if(!it)return;
  if(String(it[s.dataset.k])===String(s.value))return;
  pushUndo("编辑 "+(s.dataset.k||""));
  recordRej(it,s.dataset.k,it[s.dataset.k],s.value);it[s.dataset.k]=s.value;
  if(cxMode==='标准IFPUG'&&['type','det','ret','ftr'].includes(s.dataset.k)){
    it.det=cxInt(it.det,cxDefaultDet(it.type));it.ret=cxInt(it.ret,2);it.ftr=cxInt(it.ftr,1);it.cx=stdComplexity(it);
  }
  refreshRow(it);refreshTotals();saveFormState();updateRejBadge();updateUndoUI();
}
$("#tbody").addEventListener("change",e=>{
  const ck=e.target.closest(".ck");
  if(ck){_handleRowCheck(ck);return;}
  _handleFieldChange(e.target);
});
$("#q").addEventListener("input",e=>{render();});   // M3：搜索纳入统一筛选（叠加 AND）
// UI-UX：超长描述默认 3 行钳制（见 20_components.css .desc），点击在「全文展开 / 收起」间切换。
// 事件委托挂 document：同时覆盖复核表(#tbody)与 PERT 两张表；短描述未溢出时点击不响应。
// FR-UI05：desc 为可交互元素，补 role=button + tabindex + Enter/Space 键效 + aria-expanded
// （与 .step/.tnode/.sortable 同一口径），键盘用户可展开全文。
const descToggle=d=>{
  if(d.classList.contains("exp")||d.scrollHeight>d.clientHeight+2){
    d.classList.toggle("exp");
    d.setAttribute("aria-expanded",d.classList.contains("exp")?"true":"false");
  }
};
document.addEventListener("click",e=>{const d=e.target.closest(".desc");if(d)descToggle(d);});
document.addEventListener("keydown",e=>{
  if(e.key!=="Enter"&&e.key!==" ")return;
  const d=e.target&&e.target.closest?e.target.closest(".desc"):null;
  if(d){e.preventDefault();descToggle(d);}
});
function toggleBasis(seq){
  const row=document.querySelector(`#tbody [data-seq="${seq}"]`);
  if(row){row.classList.toggle("showb");const on=row.classList.contains("showb");const btn=row.querySelector(".toggle");if(btn){btn.setAttribute("aria-expanded",on?"true":"false");}on?window.__showb.add(seq):window.__showb.delete(seq);}
  else{window.__showb.has(seq)?window.__showb.delete(seq):window.__showb.add(seq);render();}   // 虚拟路径：窗口外行走状态重渲
}
function showAllBasis(){items.forEach(it=>{window.__showb.add(it.seq);const row=document.querySelector(`#tbody [data-seq="${it.seq}"]`);if(row)row.classList.add("showb");});
  if($("#tbody").classList.contains("virtual"))render();}   // 虚拟路径重渲窗口
// 按功能模块过滤：此前用 tr.textContent.includes(sys) 判断，但表格行并不展示 system 字段，
// 导致点击模块标题后所有行都被隐藏（数据"消失"）。改为按行内 data-sys 精确匹配。
function filterSys(node){
  const sys=(node&&node.dataset)?node.dataset.sys:"";
  document.querySelectorAll("#tree .tnode").forEach(n=>n.classList.toggle("on",n===node));
  document.querySelectorAll("#tbody .rowr").forEach(tr=>{
    tr.style.display=(!sys||tr.dataset.sys===sys)?"":"none";
  });
}
// 全选/全不选：同步每行勾选态、状态徽标与底部统计（render 内部会刷新）
function toggleAllCk(v){
  if(!items.length)return;
  pushUndo("批量确认");
  let blocked=0;
  const nowIso=()=>new Date().toISOString();
  items.forEach(it=>{
    if(v && !canConfirmItem(it)){blocked++;return;}
    it.ok=!!v;
    if(isAiOrigin(it)){
      it.human_decision=v?"confirmed":"unconfirmed";
      it.decision_at=v?nowIso():null;
    }
  });
  render();
  saveFormState();updateUndoUI();
  if(blocked)toast((typeof tf==="function")?tf("review.evidence.blocked_n",{n:blocked}):("有 "+blocked+" 项无原文证据，已跳过确认"));
  else toast(t(v?"review.toast.all_ok":"review.toast.all_no"));
}
function goStep(s){document.body.dataset.step=s;
  const v=document.querySelector(`#v-${s}`);if(v){v.classList.remove("step-anim");void v.offsetWidth;v.classList.add("step-anim");}   // FR-3.4：步骤过渡（reduced-motion 下自动禁用）
  $("#st1").classList.toggle("on",s==="upload");$("#st2").classList.toggle("on",s==="review");$("#st3").classList.toggle("on",s==="result");
  if(s==="result")buildResult();
  if(s==="result"){foldApply();rAnchorWatch();}window.scrollTo({top:0,behavior:'smooth'});
  saveFormState();}
// 步骤条导航入口（与 PERT 步骤条点击行为一致）：未识别出功能点时禁止跳到审核/结果，避免空页
function goStepNav(s){
  if((s==="review"||s==="result") && (!items || !items.length)){
    toast(t("work.need_recog"));return;
  }
  goStep(s);
}

/* ============ 页面导航 ============ */
let llmCfg=null;  // 配置中心当前配置（含 provider 与 llm）
let lastRecogMeta=null;  // T06195：最近一次识别的 meta（模型/提示词版本/证据覆盖），审计同源
let providers={};
let PERT_PHASES=["需求分析","系统设计","开发","实施","公共及远程","现场维护"];
/* T01556（批次6）：阶段名是数据域值（随项目落库），迁移口径与 GEN_STAGE_KEYS 相同——
   value 保持中文原值，显示标签经映射表走 t()，未知值原样显示。 */
const PERT_PHASE_KEYS={"需求分析":"pert.phase.req","系统设计":"pert.phase.design","开发":"pert.phase.dev","实施":"pert.phase.impl","公共及远程":"pert.phase.common_remote","现场维护":"pert.phase.on_site"};
function pertPhaseLabel(p){const k=PERT_PHASE_KEYS[p];
  return (k&&__I18N&&__I18N[k])?t(k):String(p??"");}   // 字典未就绪/缺键时回退中文原值（数据即文案）
let pertPid=null, pertItems=[], pertSummary=null;
const PAGE_INIT={
  config:[()=>bindConfig(),()=>typeof initWindowBehavior==="function"&&initWindowBehavior(),()=>rulesLoad(),()=>ratesLoad(),
    ()=>typeof themeTokenPanel==="function"&&themeTokenPanel(),()=>typeof evalInit==="function"&&evalInit()],
  flow:[()=>typeof flowInit==="function"&&flowInit()],
  team:[()=>window.RbacAuth&&RbacAuth.teamInit()],
  fast:[()=>fastRender()],pert:[()=>pertInit()],help:[()=>loadAppInfo()],
};
function _runPageInit(p){
  (PAGE_INIT[p]||[]).forEach(fn=>{if(typeof fn==="function")fn();});
}
function _teamPageDenied(){
  if(!window.RbacAuth||!RbacAuth.workgroup){toast(tl("team.standalone","单机版不启用团队与权限"));return true;}
  if(!RbacAuth.user){RbacAuth.showGate(!!(RbacAuth.state&&RbacAuth.state.bootstrapRequired));return true;}
  return false;
}
function _configPageDenied(){
  return !!(window.RbacAuth&&RbacAuth.workgroup&&!RbacAuth.can("settings.read"));
}
function _flowPageDenied(){
  if(window.RbacAuth&&RbacAuth.workgroup&&!RbacAuth.can("project.read")){toast(tl("rbac.denied.project","当前角色无权查看项目"));return true;}
  if(document.body.dataset.deployMode!=="workgroup"){toast(t("flow.mode.need_workgroup"));return true;}
  return false;
}
function _pageAccessDenied(p){
  if(document.body.classList.contains('auth-locked')&&p!=="work"){
    if(window.RbacAuth)RbacAuth.showGate(!!(RbacAuth.state&&RbacAuth.state.bootstrapRequired));
    return true;
  }
  if(p==="team")return _teamPageDenied();
  if(p==="config"&&_configPageDenied()){
    toast(tl("rbac.denied.config","当前角色无权访问配置中心"));return true;
  }
  if(p==="flow")return _flowPageDenied();
  return false;
}
function goPage(p){
  // T06199：工作组未登录时门禁锁住 .wrap；命令面板等入口也不能绕过。
  if(_pageAccessDenied(p))return;
  document.body.dataset.page=p;
  document.querySelectorAll(".m-item").forEach(b=>b.classList.toggle("on",b.dataset.page===p));
  _runPageInit(p);
  window.scrollTo({top:0,behavior:'smooth'});
  saveFormState();
}

/* ============ PERT 三点估算 ============ */
function pertFillPhase(){
  const sel=$("#pertPhase");
  // T01556：原按「option 数≠阶段数」才重建——语言切换后数量不变不会重绘，标签停在旧语言。
  // 改为每次重建（value 显式钉住中文数据值），并保留当前选中项。
  const cur=sel.value;
  sel.innerHTML=PERT_PHASES.map(x=>`<option value="${x}" ${x===cur?"selected":""}>${pertPhaseLabel(x)}</option>`).join("");
}
function pertInit(){pertFillPhase();pertLoadProjects();pertSyncStart();renderPert();window.lucide&&lucide.createIcons();}
function pertStep(s){
  // 切换 PERT 步骤视图（in=需求输入/edit=估算录入/gen=结果生成），与 IFPUG 步骤条风格一致
  document.body.dataset.pertstep=s;
  const map={in:1,edit:2,gen:3};
  Object.keys(map).forEach(k=>{$("#pst"+map[k]).classList.toggle("on",k===s);});
  if(s==="gen"){if(typeof calibrationRender==="function"){calibrationRender();}if(typeof monteCarloRender==="function"){monteCarloRender();}}   // T06191/T06192：实际值校准 + 蒙特卡洛
  window.lucide&&lucide.createIcons();
  saveFormState();
}
// T01555（批次5）：pertMark 已退役——生成态框改 dynText 状态驱动，切语言可重绘
async function pertPost(path,payload){
  const r=await fetch(API+path,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)});
  return r.json();
}
async function pertLoadProjects(){
  // 拉取项目列表填充左侧下拉，供快速切换历史项目
  try{
    const r=await pertPost("/api/pert/projects",{});
    const sel=$("#pertProjSel");
    sel.innerHTML='<option value="">'+t("pert.ppl.select")+'</option>'+
      (r.projects||[]).map(p=>`<option value="${p.id}">${p.name}</option>`).join("");
    if(pertPid)sel.value=pertPid;
  }catch(e){/* 列表拉取失败不阻塞主流程 */}
}
/* T00929：暂存文档与候选都和「当前项目」强相关，切换/新建项目时一并作废，
   否则会出现「用 A 项目的文档往 B 项目拆分导入」且界面无任何提示。 */
function pertClearStaged(){
  const had=!!pertFile;
  pertFile=null;          // 先清文件，pertCandClear 才会把 #pertUpName 复位为空
  pertCandClear();        // 清候选区（其内的三值/勾选同样属于上一份文档）
  dynClear("#pertStartMsg");$("#pertStartMsg").textContent="";
  pertSyncStart();        // 触发按钮回到禁用态
  return had;
}
async function pertPickProj(){
  const id=+$("#pertProjSel").value;if(!id)return;
  if(pertClearStaged())toast(t("pert.staged_cleared"));
  pertPid=id;await pertRefresh();
  pertStep('edit');           // 选中项目后进入估算录入
}
async function pertNew(){
  const name=$("#pertName").value.trim();if(!name){toast(t("pert.need_name"));return;}
  const r=await pertPost("/api/pert/project",{name,estimator:$("#pertEst").value.trim()});
  if(!r.ok){toast(r.msg?lm(r):t("pert.create_fail"));return;}
  const hadStaged=pertClearStaged();
  pertPid=r.project_id;
  toast(t(hadStaged?"pert.created_staged":"pert.created"));
  $("#pertName").value="";
  await pertLoadProjects();   // 新建后刷新下拉，使新项目可见
  await pertRefresh();
  pertStep('edit');           // 建好后进入估算录入
}
async function pertRefresh(){
  if(!pertPid)return;
  const r=await pertPost("/api/pert/list",{project_id:pertPid});
  if(!r.ok){toast(lm(r));return;}
  $("#pertCur").textContent=r.project.name;
  $("#pertEst").value=r.project.estimator;
  pertItems=r.items;
  renderPert();
  applyPertSummary(r.summary);
  if(document.body.dataset.pertstep==="gen"){if(typeof calibrationRender==="function"){calibrationRender();}if(typeof monteCarloRender==="function"){monteCarloRender();}}
}
async function pertAdd(){
  if(!pertPid){toast(t("pert.need_project"));return;}
  const d=$("#pertD").value.trim();if(!d){toast(t("pert.need_desc"));return;}
  const M=Number.parseFloat($("#pertM").value);
  if(Number.isNaN(M)){toast(t("pert.need_m"));return;}
  // 乐观/悲观留空时默认取最可能值，降低录入门槛
  const O=$("#pertO").value===""?M:Number.parseFloat($("#pertO").value);
  const P=$("#pertP").value===""?M:Number.parseFloat($("#pertP").value);
  if(Number.isNaN(O)||Number.isNaN(P)){toast(t("common.need_number"));return;}
  if(!(O<=M&&M<=P)){toast(t("pert.order_hint"));return;}
  const r=await pertPost("/api/pert/item",{project_id:pertPid,phase:$("#pertPhase").value,
    desc:d,optimistic:O,most_likely:M,pessimistic:P});
  if(!r.ok){toast(r.msg?lm(r):t("pert.add_fail"));return;}
  // 清空录入行，阶段下拉保留便于连续录入同阶段
  $("#pertD").value="";$("#pertO").value="";$("#pertM").value="";$("#pertP").value="";
  await pertRefresh();
}
async function pertDel(id){
  if(!confirm(t("pert.confirm_del")))return;
  await pertPost("/api/pert/delete",{project_id:pertPid,id});
  await pertRefresh();
}
function pertExp(o,m,p){return (o+4*m+p)/6;}
function pertSig(o,p){return (p-o)/6;}
function pertEditCell(id,field,el){
  // 行内编辑：点击数值单元格 → 变 input，失焦/回车提交，Esc 取消
  const old=(el.dataset&&el.dataset.v!==undefined)?el.dataset.v:el.textContent.trim();
  const inp=document.createElement("input");
  inp.type="number";inp.min="0";inp.step="0.1";inp.value=old;
  inp.style.cssText="width:58px;padding:4px 6px;border:1px solid var(--brand);border-radius:6px;text-align:center;font-family:var(--ff);font-size:13px";
  el.textContent="";el.appendChild(inp);inp.focus();inp.select();
  const commit=async()=>{
    const v=inp.value;if(v===old){el.textContent=old||"—";return;}
    const num=v===""?null:Number.parseFloat(v);
    if(v!==""&&Number.isNaN(num)){el.textContent=old||"—";toast(t("common.need_number"));return;}
    const it=pertItems.find(x=>x.id===id);
    const tri={optimistic:it.optimistic,most_likely:it.most_likely,pessimistic:it.pessimistic};
    tri[field]=num;
    // 三值填齐才校验 O≤M≤P，允许逐步补填
    const full=tri.optimistic!=null&&tri.most_likely!=null&&tri.pessimistic!=null;
    if(full&&!(tri.optimistic<=tri.most_likely&&tri.most_likely<=tri.pessimistic)){
      el.textContent=old||"—";toast(t("pert.order_hint"));return;
    }
    el.dataset.v=num;el.textContent=num==null?"—":num;   // 先本地更新，避免等待期间闪烁
    const r=await pertPost("/api/pert/item",{project_id:pertPid,id,
      phase:it.phase,desc:it.desc,...tri});
    if(r.ok){await pertRefresh();}else{el.dataset.v=old;el.textContent=old||"—";toast(r.msg?lm(r):t("pert.update_fail"));}
  };
  inp.addEventListener("blur",commit);
  inp.addEventListener("keydown",e=>{if(e.key==="Enter")inp.blur();
if(e.key==="Escape"){el.textContent=old||"—";}});
}
function renderPert(){
  $("#pertCount").textContent=tf("pert.edit.count",{n:pertItems.length});
  $("#pertTbody").innerHTML=pertItems.map(it=>{
    const has=it.optimistic!=null&&it.most_likely!=null&&it.pessimistic!=null;
    const e=has?pertExp(it.optimistic,it.most_likely,it.pessimistic):null;
    const s=has?pertSig(it.optimistic,it.pessimistic):null;
    const triCell=field=>`<td class="num" data-v="${it[field]??''}" style="cursor:pointer" title="${it[field]==null?t('pert.cell.todo'):t('pert.cell.edit')}" onclick="pertEditCell(${it.id},'${field}',this)">${it[field]==null?'—':it[field]}</td>`;
    return `<tr>
      <td><span class="cat" style="background:var(--brand-soft);color:var(--brand-ink)">${pertPhaseLabel(it.phase||'开发')}</span></td>
      <td><div class="desc" role="button" tabindex="0" aria-expanded="false" title="${escAttr(it.desc)}">${it.desc}${has?'':' <span style="color:var(--danger-ink);font-size:11px">'+t('pert.row.pending')+'</span>'}</div></td>
      ${triCell('optimistic')}${triCell('most_likely')}${triCell('pessimistic')}
      <td class="num">${has?e.toFixed(2):'—'}</td><td class="num">${has?s.toFixed(2):'—'}</td>
      <td><button class="toggle" onclick="pertDel(${it.id})" title="${t('pert.del.title')}" aria-label="${t('pert.del.title')}"><i aria-hidden="true" data-lucide="trash-2" style="width:13px;height:13px;vertical-align:-2px"></i></button></td>
    </tr>`;
  }).join("");
  window.lucide&&lucide.createIcons();
}
function applyPertSummary(s){
  if(!s)return;
  $("#pTotal").textContent=s.total_days;
  $("#pIdeal").textContent=s.ideal_person_month;
  $("#pAdj").textContent="+"+(s.adjust_sum*100).toFixed(0)+"%";
  $("#pActual").textContent=s.actual_person_month;
  pertSummary=s;
  renderPertPhases(s);
}
/* 结果页阶段分布：后端 summary.phases 已按六阶段汇总，展示出来才能解释总人天来自哪里；
   表格同时给出条目数、预期人天与占比，便于生成前发现阶段投入失衡。 */
function renderPertPhases(s){
  const box=$("#pertPhaseBox");if(!box)return;
  const ps=(s&&Array.isArray(s.phases))?s.phases:[];
  if(!ps.length){box.innerHTML='<div class="cfg-note">'+t("pert.phase.empty")+'</div>';return;}
  const totalDays=ps.reduce((a,p)=>a+(Number(p.days)||0),0);
  const totalCount=ps.reduce((a,p)=>a+(Number(p.count)||0),0);
  const zeroCount=ps.filter(p=>(Number(p.count)||0)===0).length;
  const rows=ps.map(p=>{
    const pct=Math.max(0,Math.min(100,Number(p.pct)||0));
    return `<tr>
      <td><span class="cat" style="background:var(--brand-soft);color:var(--brand-ink)">${pertPhaseLabel(p.phase||'开发')}</span></td>
      <td class="num">${(Number(p.days)||0).toFixed(2)}</td>
      <td class="num">${Number(p.count)||0}</td>
      <td><div style="display:flex;align-items:center;gap:8px;min-width:120px">
        <div style="height:6px;flex:1;background:var(--brand-soft);border-radius:3px"><i style="display:block;height:6px;width:${pct}%;background:var(--brand);border-radius:3px"></i></div>
        <span class="num" style="width:44px;text-align:right">${pct.toFixed(1)}%</span>
      </div></td>
    </tr>`;
  }).join("");
  const zeroNote=zeroCount?`<p class="cfg-note" style="margin:8px 0 0">${tf("pert.phase.zero_note",{n:zeroCount})}</p>`:'';
  box.innerHTML=`<div class="card-title" style="margin-bottom:8px"><i aria-hidden="true" data-lucide="layers"></i><span>${t("pert.phase.title")}</span></div>
    <div style="overflow:auto"><table id="pertPhaseTable">
      <thead><tr><th>${t("pert.th.phase")}</th><th class="num">${t("pert.phase.days")}</th><th class="num">${t("pert.phase.items")}</th><th>${t("pert.phase.pct")}</th></tr></thead>
      <tbody>${rows}</tbody>
      <tfoot><tr><td><b>${t("pert.phase.total")}</b></td><td class="num"><b>${totalDays.toFixed(2)}</b></td><td class="num"><b>${totalCount}</b></td><td><b>100.0%</b></td></tr></tfoot>
    </table></div>
    ${zeroNote}`;
  window.lucide&&lucide.createIcons();
}
async function pertGen(){
  if(!pertPid){toast(t("pert.need_project"));return;}
  if(!pertItems||!pertItems.length){toast(t("pert.no_items"));return;}
  const box=$("#pertBox");box.className="cfg-test wait";dynText(box,()=>t("pert.gen.wait"));
  try{
    const r=await pertPost("/api/pert/generate",{project_id:pertPid,est_date:new Date().toISOString().slice(0,10)});
    if(!r.ok){box.className="cfg-test bad";dynText(box,()=>lm(r));return;}
    box.className="cfg-test ok";
    dynText(box,()=>tf("pert.gen.done",{sid:r.sid,d:r.summary.total_days,m:r.summary.actual_person_month}));
    await downloadPert(r.sid);
  }catch(e){box.className="cfg-test bad";dynText(box,()=>e.message);}
}
async function downloadPert(sid){
  const url=API+"/api/download?s="+encodeURIComponent(sid);
  const r=await fetch(url);
  const blob=await r.blob();
  const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download=sid;
  document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove();},800);
}

/* PERT 从需求文档导入（AI 拆分功能点 + 评估工作量，勾选确认后落库）
   T00928：上传文档只暂存文件（不再选中即自动识别），由「上传文档开始识别」按钮显式触发，
   并按配置中心「启用大模型辅助识别」开关决定走 AI 分析或离线分析。 */
let pertCands=[];
let pertImportSource="local";   // 最近一次导入来源：llm=AI 拆分（确认导入时替换）/ local=本地追加
let pertFile=null;              // 暂存待识别的需求文档（.docx/.doc/.pdf）
document.addEventListener("DOMContentLoaded",()=>{
  const dropEl=$("#pertDrop"),upEl=$("#pertUpFile");
  if(!dropEl)return;
  dropEl.addEventListener("click",()=>upEl.click());
  // FR-UI05：PERT 拖放区键盘不可达，补 Enter/Space 走同一 file 路径
  dropEl.addEventListener("keydown",e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();upEl.click();}});
  // FR-UI04：原用 dragover 加高亮、dragleave 移除，鼠标划过子元素时高亮反复闪烁。
  // bindDropZone 改用 enter/leave 深度计数，只在真正离开时才熄灭。
  bindDropZone(dropEl,pertSetFile);
  upEl.addEventListener("change",()=>{if(upEl.files[0])pertSetFile(upEl.files[0]);
upEl.value="";});
  const ta=$("#pertTextArea");
  if(ta)ta.addEventListener("input",pertSyncStart);   // 粘贴文本同样点亮触发按钮
});
/* 触发按钮可用性：有暂存文档或已粘贴文本才可点击（禁用态随文件上传变化） */
function pertSyncStart(){
  const btn=$("#pertStartBtn");
  if(!btn)return;
  const hasText=!!($("#pertTextArea").value||"").trim();
  btn.disabled = !(pertFile||hasText);
}
function pertSetFile(f){
  const ext=(f.name||"").toLowerCase().split(".").pop();
  if(!["docx","doc","pdf"].includes(ext)){toast(t("pert.pick_doc"));return;}
  pertFile=f;
  dynText("#pertUpName",()=>pertFile?tf("pert.ready",{name:pertFile.name}):"");
  $("#pertDrop").style.borderColor="var(--brand)";
  dynClear("#pertStartMsg");$("#pertStartMsg").textContent="";
  pertSyncStart();
}
/* 配置中心「启用大模型辅助识别」开关状态：配置中心已加载时以开关当前状态为准，
   未加载返回 null，由后端回退读取已保存配置（与 IFPUG 页 startBtn 同口径）。 */
function pertLlmEnabled(){
  if(!llmCfg)return null;
  const sw=$("#llmSwitch");
  return sw?sw.classList.contains("on"):!!(llmCfg.llm&&llmCfg.llm.enabled);
}
async function pertStart(){
  if(!pertPid){toast(t("pert.need_project"));return;}
  const btn=$("#pertStartBtn"),msg=$("#pertStartMsg"),text=($("#pertTextArea").value||"").trim();
  if(!pertFile&&!text){toast(t("pert.need_doc_text"));return;}
  const on=pertLlmEnabled();
  btn.disabled=true;
  dynText(msg,()=>t(on===false?"pert.an.off":on===true?"pert.an.on":"pert.an.cfg"));
  try{
    const payload={project_id:pertPid};
    if(on!==null)payload.llm_enabled=on;
    if(pertFile){payload.name=pertFile.name;payload.b64=await toB64(pertFile);}
    else{payload.text=text;}
    const resp=await fetch(API+"/api/pert/import",{method:"POST",headers:{"Content-Type":"application/json"},
      body:JSON.stringify(payload)});
    const res=await resp.json();
    if(!res.ok)throw new Error(res.msg?lm(res):t("pert.an_fail"));
    pertCands=(res.candidates||[]).map((c,i)=>({...c,seq:i+1,checked:true}));
    pertImportSource=res.source||"local";
    dynText("#pertUpName",()=>((pertFile?pertFile.name:t("pert.text"))+" · "+tf("pert.edit.count",{n:pertCands.length})));
    dynText("#pertCandSrc",()=>res.source==="llm"?t("pert.src.llm"):t("pert.src.local"));
    pertRenderCands();
    pertStep('edit');           // 候选确认区位于步骤2，识别后自动切过去
    toast(res.source==="llm"?tf("pert.cand.llm",{n:pertCands.length})
                            :tf("pert.cand.local",{n:pertCands.length}));
    dynText(msg,()=>"");
  }catch(e){dynText(msg,()=>tf("pert.an.failed",{msg:e.message}));toast(e.message);}
  pertSyncStart();
}
function pertRenderCands(){
  const box=$("#pertCandBox");
  if(!pertCands.length){box.style.display="none";return;}
  const inp=(c,field)=>`<input type="number" min="0" step="0.1" value="${c[field]==null?'':c[field]}" data-pert-cand="${field}" data-cand="${c.seq}" style="width:60px;padding:4px 4px;border:1px solid var(--line);border-radius:6px;text-align:center;font-size:12px">`;
  $("#pertCandTbody").innerHTML=pertCands.map(c=>`
    <tr>
      <td style="text-align:center"><input type="checkbox" data-cb="${c.seq}" ${c.checked?'checked':''} onchange="pertCandToggle(${c.seq},this.checked)"></td>
      <td><select data-cand-phase="${c.seq}" style="padding:4px 2px;border:1px solid var(--line);border-radius:6px;font-size:12px;background:var(--card)">${PERT_PHASES.map(ph=>`<option value="${ph}" ${ph===c.phase?'selected':''}>${pertPhaseLabel(ph)}</option>`).join("")}</select></td>
      <td><div class="desc" role="button" tabindex="0" aria-expanded="false" title="${escAttr(c.desc)}">${c.desc}</div></td>
      <td>${inp(c,'optimistic')}</td><td>${inp(c,'most_likely')}</td><td>${inp(c,'pessimistic')}</td>
    </tr>`).join("");
  box.style.display="block";
  pertCandSyncAll();
  window.lucide&&lucide.createIcons();
}
/* 候选全选框与逐行勾选双向同步：批量按钮/单行变更后重算母框状态，
   避免出现「所有行已勾选但表头全选框仍未勾」的误导态。 */
function pertCandSyncAll(){
  const all=$("#pertCandAll");
  if(!all)return;
  const boxes=[...document.querySelectorAll("#pertCandTbody input[data-cb]")];
  const n=boxes.filter(x=>x.checked).length;
  all.checked=!!boxes.length&&n===boxes.length;
  all.indeterminate=n>0&&n<boxes.length;
}
function pertCandToggle(seq,v){const c=pertCands.find(x=>x.seq===seq);if(c){c.checked=v;}pertCandSyncAll();}
function pertCandAll(v){
  pertCands.forEach(c=>c.checked=!!v);
  document.querySelectorAll("#pertCandTbody input[data-cb]").forEach(el=>el.checked=!!v);
  pertCandSyncAll();
}
function pertCandClear(){
  pertCands=[];$("#pertCandBox").style.display="none";
  // 暂存文档保留，便于调整后再次触发；仅把提示文案还原为「已就绪」
  dynText("#pertUpName",()=>pertFile?tf("pert.ready",{name:pertFile.name}):"");
  pertSyncStart();
}
async function pertCandConfirm(){
  const sel=pertCands.filter(c=>{const cb=document.querySelector(`#pertCandTbody input[data-cb="${c.seq}"]`);return cb&&cb.checked;});
  if(!sel.length){toast(t("pert.pick_import"));return;}
  // 启用大模型（source=llm）时，AI 拆分结果应为录入区唯一内容：替换而非追加，避免重复
  const replace = pertImportSource==="llm";
  if(replace && pertItems && pertItems.length &&
     !confirm(t("pert.confirm_replace"))){
    return;
  }
  const items=sel.map(c=>{
    const phase=document.querySelector(`#pertCandTbody select[data-cand-phase="${c.seq}"]`).value;
    const g=f=>{const el=document.querySelector(`#pertCandTbody input[data-pert-cand="${f}"][data-cand="${c.seq}"]`);return el?el.value:"";};
    const num=v=>v.trim()===""?null:Number.parseFloat(v);
    return {desc:c.desc,phase,system:c.system,optimistic:num(g('optimistic')),most_likely:num(g('most_likely')),pessimistic:num(g('pessimistic'))};
  });
  const r=await pertPost("/api/pert/import/confirm",{project_id:pertPid,items,replace});
  if(!r.ok){toast(r.msg?lm(r):t("pert.import_fail"));return;}
  const allFull=items.every(i=>i.optimistic!=null&&i.most_likely!=null&&i.pessimistic!=null);
  toast(replace?tf("pert.import.replaced",{n:r.added}):tf(allFull?"pert.import.added_full":"pert.import.added",{n:r.added}));
  pertCandClear();
  await pertRefresh();
}

/* 默认大模型配置（本地 26_MTask 为跨实例，此处以配置中心存储为准） */
const LLM_DEFAULTS={enabled:false,api:"https://api.openai.com/v1",model:"gpt-4o-mini",key:""};
async function bindConfig(){
  try{
    const r=await fetch(API+"/api/config",{method:"GET"});
    const res=await r.json();
    providers=res.providers||{};
    llmCfg=res.config||{llm:LLM_DEFAULTS,provider:"openai"};
    llmCfg.llm=llmCfg.llm||LLM_DEFAULTS;
    renderConfigFields();
    if(typeof applyDeploymentMode==="function")applyDeploymentMode((llmCfg.deployment||{}).mode||"standalone");   // T06198：部署模式回显
    // 回显项目上下文目录配置与已渲染摘要
    await bindContextSection();
    renderUpdateSection(res);
    renderRecalcSection();
    window.lucide&&lucide.createIcons();
    // 断点续录：无草稿时以后端已保存值为快照基线；有未提交草稿则按域覆盖恢复
    if(!cfgHasDraft())cfgWriteSnapAll();
    cfgRestoreDraft();
    a11yLabelControls();
  }catch(e){toast(tf("config.load_failed",{msg:e.message}));}
}
/** 渲染大模型配置字段：开发商下拉 + 启用开关 + API/模型/Key。 */
function providerLabel(k,fallback){
  const key=`config.provider.${k}`;
  return (__I18N&&__I18N[key])?t(key):(fallback||k);
}
function renderProviderOptions(){
  const sel=$("#providerSel");
  if(!sel)return;
  // llmCfg 在配置未加载完成时为 null：先判空再取 provider，否则语言切换重渲染会抛 null 解引用
  const cur=sel.value || (llmCfg && llmCfg.provider) || "";
  sel.innerHTML=Object.entries(providers).map(([k,v])=>`<option value="${k}">${providerLabel(k,v.label)}</option>`).join("");
  if(cur && Array.from(sel.options).some(o=>o.value===cur))sel.value=cur;
}
function renderConfigFields(){
  renderProviderOptions();
  const sel=$("#providerSel");
  sel.value=llmCfg.provider;
  $("#llmSwitch").classList.toggle("on",!!llmCfg.llm.enabled);
  $("#llmSwitch").setAttribute("aria-checked",llmCfg.llm.enabled?"true":"false");   // FR-UI05：程序化设值同步 aria-checked
  $("#llmApi").value=llmCfg.llm.api||"";
  $("#llmModel").value=llmCfg.llm.model||"";
  $("#llmKey").value=llmCfg.llm.key||"";
  renderModels(PROVIDERS_DEFAULT_MODELS(llmCfg.provider));
}
/** 回显项目上下文目录与已渲染摘要（失败不阻塞配置页）。 */
async function bindContextSection(){
  try{
    const cr=await fetch(API+"/api/context",{method:"GET"});
    const cj=await cr.json();
    if($("#ctxDir"))$("#ctxDir").value=cj.context_dir||"";
    if($("#ctxOut")){$("#ctxOut").textContent=cj.rendered||"";}
  }catch(e){/* 上下文回显失败不阻塞配置页 */}
}
/** 回显更新源输入框与内置默认地址（T05688：留空时也能看到实际生效的地址）。 */
function renderUpdateSection(res){
  if($("#updUrl"))$("#updUrl").value=llmCfg.update_url||"";
  if($("#updDefaultUrl"))$("#updDefaultUrl").textContent=(res.update_source&&res.update_source.default_url)||"";
}
/** T00962：回显成品表公式缓存策略（后端缺省 async/120）。 */
function renderRecalcSection(){
  if(!$("#recalcMode"))return;
  const rc=llmCfg.recalc||{},m=String(rc.mode||"async");
  if([...$("#recalcMode").options].some(o=>o.value===m))$("#recalcMode").value=m;
  $("#recalcTimeout").value=(rc.timeout!=null&&rc.timeout!=="")?rc.timeout:120;
}
/* ===== 配置中心断点续录与选项记忆恢复 =====
 * 草稿（wl_cfg_draft_v1）：表单变化防抖写入，白名单字段；
 * 快照（wl_cfg_saved_v1）：各保存按钮成功后按域更新，代表「已提交到后端」的真实状态；
 * 脱敏：API Key 未勾选「记住」时不落盘草稿（key 存空串），重开后需重新输入。
 */
const CFG_DRAFT_KEY="wl_cfg_draft_v1",CFG_SNAP_KEY="wl_cfg_saved_v1";
const CFG_DOMAINS={llm:["enabled","provider","api","model","key","rememberKey"],ctx:["ctxDir"],upd:["updUrl"],rc:["recalcMode","recalcTimeout"]};
const CFG_DOM_KEYS={llm:"config.dom.llm",ctx:"config.dom.ctx",upd:"config.dom.upd",rc:"config.dom.rc"};
function cfgCollect(){
  return {enabled:$("#llmSwitch").classList.contains("on"),provider:$("#providerSel").value,
    api:$("#llmApi").value.trim(),model:$("#llmModel").value.trim(),
    key:$("#rememberKey").checked?$("#llmKey").value.trim():"",   // 脱敏：未勾「记住」不落盘明文
    rememberKey:$("#rememberKey").checked,ctxDir:$("#ctxDir").value.trim(),updUrl:$("#updUrl").value.trim(),
    recalcMode:$("#recalcMode")?$("#recalcMode").value:"async",
    recalcTimeout:$("#recalcTimeout")?$("#recalcTimeout").value:"120"};
}
function cfgPick(src,dom){return CFG_DOMAINS[dom].reduce((o,k)=>{o[k]=src[k]!==undefined?src[k]:null;return o;},{});}
function cfgSnapDomain(dom){
  try{const s=JSON.parse(localStorage.getItem(CFG_SNAP_KEY)||"null");return cfgPick((s&&s.fields)||{},dom);}
  catch(e){return {};}
}
function cfgWriteSnap(dom){
  try{
    const s=JSON.parse(localStorage.getItem(CFG_SNAP_KEY)||"null")||{fields:{}};
    s.fields={...s.fields,...cfgPick(cfgCollect(),dom)};
    localStorage.setItem(CFG_SNAP_KEY,JSON.stringify(s.fields));
  }catch(e){/* localStorage 不可用时静默跳过 */}
}
function cfgWriteSnapAll(){Object.keys(CFG_DOMAINS).forEach(d=>cfgWriteSnap(d));}
function cfgHasDraft(){try{return !!localStorage.getItem(CFG_DRAFT_KEY);}catch(e){return false;}}
function cfgSaveDraft(){
  try{localStorage.setItem(CFG_DRAFT_KEY,JSON.stringify({fields:cfgCollect(),ts:Date.now()}));}
  catch(e){/* 隐私模式等场景不阻塞主流程 */}
}
function cfgRefreshDraft(){
  // 域保存成功后重算草稿：所有域都与快照一致则清除（已无未提交内容）
  try{
    const d=JSON.parse(localStorage.getItem(CFG_DRAFT_KEY)||"null");
    if(!d)return;
    const dirty=Object.keys(CFG_DOMAINS).some(dom=>JSON.stringify(cfgPick(d.fields,dom))!==JSON.stringify(cfgSnapDomain(dom)));
    if(!dirty)localStorage.removeItem(CFG_DRAFT_KEY);
  }catch(e){}
}
// FR-UI05/T01501（S3776）：原为一条 8 分支的 if/else if 链，认知复杂度超阈值。
// 改为「字段 → 处理器」分派表：新增字段只加一条映射，不再加一层嵌套判断。
const CFG_FIELD_HANDLERS={
  enabled(v){const sw=$("#llmSwitch");sw.classList.toggle("on",!!v);sw.setAttribute("aria-checked",v?"true":"false");},
  provider(v){const sel=$("#providerSel");if(sel.querySelector(`option[value="${v}"]`))sel.value=v;},
  rememberKey(v){$("#rememberKey").checked=!!v;},
  ctxDir(v){$("#ctxDir").value=v||"";},
  updUrl(v){$("#updUrl").value=v||"";},
  recalcMode(v){const el=$("#recalcMode");if(!el)return;
    const m=String(v||"async");if([...el.options].some(o=>o.value===m))el.value=m;},
  recalcTimeout(v){const el=$("#recalcTimeout");if(el)el.value=(v==null||v==="")?"":v;},
  key(v){if(v)$("#llmKey").value=v;},   // T01574：未勾「记住」时草稿把 key 脱敏成空串，是占位而非用户清空意图；空值不得覆盖后端已存 Key，否则持久化的 Key 重开被抹掉（返显失败）
  api(v){$("#llmApi").value=v||"";},
  model(v){$("#llmModel").value=v||"";},
};
function cfgApplyField(k,v){
  const h=CFG_FIELD_HANDLERS[k];
  if(h)h(v);
}
function cfgRestoreDraft(){
  try{
    const d=JSON.parse(localStorage.getItem(CFG_DRAFT_KEY)||"null");
    if(!d||!d.fields)return;
    const dirty=[];
    Object.keys(CFG_DOMAINS).forEach(dom=>{
      if(JSON.stringify(cfgPick(d.fields,dom))!==JSON.stringify(cfgSnapDomain(dom))){
        dirty.push(dom);
        CFG_DOMAINS[dom].forEach(k=>cfgApplyField(k,d.fields[k]));
      }
    });
    if(dirty.length){
      toast(tf("config.draft.restored",{list:dirty.map(x=>t(CFG_DOM_KEYS[x])).join(t("common.list_sep"))}));
    }else{
      localStorage.removeItem(CFG_DRAFT_KEY);
    }
  }catch(e){/* 恢复失败不阻塞配置页 */}
}
// 表单变化防抖记草稿（事件委托：input/change 覆盖文本与下拉，click 覆盖开关与勾选）
let cfgDraftTimer=null;
function cfgScheduleDraft(){clearTimeout(cfgDraftTimer);cfgDraftTimer=setTimeout(cfgSaveDraft,600);}
(function(){
  const pg=document.querySelector("#pg-config");
  if(!pg)return;
  pg.addEventListener("input",cfgScheduleDraft);
  pg.addEventListener("change",cfgScheduleDraft);
  pg.addEventListener("click",e=>{
    if(e.target.closest(".switch")||e.target.id==="rememberKey")cfgScheduleDraft();
  });
})();
function onProviderChange(){
  // 选择预设厂商时自动填充 API 地址（避免手动录入），并刷新可用模型清单
  const key=$("#providerSel").value;
  const meta=providers[key];
  if(!meta)return;
  if(meta.api)$("#llmApi").value=meta.api;
  renderModels(PROVIDERS_DEFAULT_MODELS(key));
  if(meta.models&&meta.models.length)$("#llmModel").value=meta.models[0];
  toast(tf("config.autofilled",{label:meta.label}));
  cfgSaveDraft();   // JS 程序设值不触发 input 事件，手动记草稿
}
async function openDirPicker(){
  // 优先走本地服务弹原生目录选择对话框（返回绝对路径，选择后自动填入输入框）；
  // 本地服务不可用（纯静态部署）时回退浏览器目录选择器（仅能取到一级目录名）。
  try{
    const r=await fetch(API+"/api/pickdir",{method:"POST",headers:{"Content-Type":"application/json"},body:"{}"});
    const res=await r.json();
    if(res.ok&&res.path){
      $("#ctxDir").value=res.path;
      toast(tf("config.dir.picked",{path:res.path}));
      return;
    }
    if(res.canceled)return;   // 用户在原生对话框取消，不改动输入框
  }catch(e){/* 本地服务不可达，回退浏览器选择器 */}
  const picker=$("#dirPicker");
  picker.onchange=()=>{
    const f=picker.files&&picker.files[0];
    if(f&&f.webkitRelativePath){
      const dir=f.webkitRelativePath.split("/")[0];
      $("#ctxDir").value=dir;
      toast(tf("config.dir.picked",{path:dir}));
    }
    picker.value="";
  };
  picker.click();
}
async function saveCtxDir(){
  const dir=$("#ctxDir").value.trim();
  try{
    const r=await fetch(API+"/api/context/config",{method:"POST",headers:{'Content-Type':'application/json'},body:JSON.stringify({context_dir:dir})});
    const res=await r.json();
    if(!res.ok)throw new Error(res.msg?lm(res):t("common.save_fail"));
    toast(t("config.ctx.saved"));
    cfgWriteSnap("ctx");cfgRefreshDraft();   // 域快照更新：其余未提交域的草稿继续保留
    // 保存后立即尝试扫描，便于看到效果
    await analyzeCtx();
  }catch(e){toast(tf("common.save_failed",{msg:e.message}));}
}
async function analyzeCtx(){
  const dir=$("#ctxDir").value.trim();
  const box=$("#ctxOut");
  box.className="cfg-test wait";box.textContent=t("config.ctx.scanning");
  if(!dir){box.className="cfg-test";box.textContent="";toast(t("config.ctx.need_saved"));return;}
  try{
    const r=await fetch(API+"/api/context/analyze",{method:"POST",headers:{'Content-Type':'application/json'},body:JSON.stringify({context_dir:dir})});
    const res=await r.json();
    if(!res.ok)throw new Error(res.msg?lm(res):t("config.ctx.scan_fail"));
    box.className="cfg-test ok";box.style.whiteSpace="pre-wrap";box.textContent=res.rendered;
  }catch(e){box.className="cfg-test bad";box.style.whiteSpace="pre-wrap";box.textContent=e.message;}
}
function PROVIDERS_DEFAULT_MODELS(key){return (providers[key]&&providers[key].models)||[];}
/* ============ 版本检测与一键更新（T00880；T01548 批次4a：动态文案 i18n 化） ============ */
let verLatest=null;   // 最近一次检测结果 {latest,url,notes,hasUpdate}
// T01548：更新区状态文案不再直接写中文，而是记录「状态」到 __ver/__dl，
// 由 verPaint() 按当前语言从字典组合后重绘；切换语言时 setLang() 会再调 verPaint()。
let __ver={kind:'unchecked'};  // unchecked|checking|failed|netfail|found|uptodate
let __dl=null;                 // null|start|downloading|done|failed|error|lost|installer
/* T01668（FR-ENG05）：服务端消息渲染统一入口。
   入参可为响应对象——优先 msgKey+msgArgs 查字典（英文态直译），否则回退 msg 原文；
   也可为纯字符串（异常文本/进度错误，原样透传）。
   原「中文原文→key」过渡映射表（LM_SERVER_MSGS/LM_SERVER_TPL）已删除：
   服务端 msgKey 化后不再需要，防「后端新增消息、前端映射表漏登记」的架构性漂移。 */
function lm(x){
  if(x==null)return x;
  if(typeof x==='object'){
    if(x.msgKey)return tf(x.msgKey,x.msgArgs||{});
    x=x.msg;
    if(x==null)return x;
  }
  return x;}
function verStateText(){
  const v=__ver;
  if(v.kind==='checking')return t("help.upd.checking");
  if(v.kind==='failed')return v.manual?tf("help.upd.failed_detail",{msg:lm(v)})
    :(v.msgKey==="help.upd.msg_unconfigured"?t("help.upd.unconfigured"):t("help.upd.auto_failed"));
  if(v.kind==='netfail')return tf("help.upd.failed_detail",{msg:v.msg});
  if(v.kind==='found')return tf("help.upd.found",{v:v.latest});
  if(v.kind==='uptodate')return t("help.upd.uptodate");
  return t("help.ver.unchecked");
}
function dlText(){
  const d=__dl;
  if(!d)return t("help.ver.preparing");
  if(d.kind==='start')return t("help.upd.dl_start");
  if(d.kind==='downloading')return t("help.upd.downloading");
  if(d.kind==='done')return t("help.upd.dl_done");
  if(d.kind==='failed'||d.kind==='error')return tf("help.upd.dl_failed",{msg:lm(d.msg||t("help.upd.unknown_err"))});
  if(d.kind==='lost')return t("help.upd.progress_lost");
  if(d.kind==='installer')return t("help.upd.installer_started");
  return t("help.ver.preparing");
}
function verPaint(){
  const st=$("#verState");
  if(st&&__ver.kind!=='unchecked'){        // 未检测态保留原 data-i18n 节点，交给 applyI18n
    st.textContent=verStateText();
    if(__ver.color)st.style.color=__ver.color;
  }
  const nt=$("#verNotes");
  if(nt&&__ver.kind==='found'&&__ver.notes)nt.textContent=t("help.upd.notes")+"\n"+__ver.notes;
  const pt=$("#verProgTxt");
  if(pt&&__dl)pt.textContent=dlText();
}
async function loadAppInfo(){
  try{
    const r=await fetch(API+"/api/app-info");
    const res=await r.json();
    if($("#verNow"))$("#verNow").textContent=res.version||"—";
  }catch(e){if($("#verNow"))$("#verNow").textContent="—";}
  window.lucide&&lucide.createIcons();
  checkUpdate(false);   // 进帮助页自动静默检测一次
}
// T01501（S3776）：原 checkUpdate 把「失败 / 有更新 / 无更新」三种终态的 DOM 操作
// 全塞在 try 里，与请求、异常处理交织。拆为三个渲染函数后主流程只做「取数 → 分派」，
// 各分支的文案与显隐规则集中可查，改文案不必读控制流。
function renderUpdateFailed(st,res,manual){
  __ver={kind:'failed',msg:res.msg,msgKey:res.msgKey,msgArgs:res.msgArgs,manual};verPaint();
  $("#verUpdBtn").style.display="none";
  if(manual)toast(lm(res));
}
function renderUpdateFound(st,res,manual){
  verLatest=res;
  __ver={kind:'found',latest:res.latest,notes:res.notes||"",color:"var(--ok)"};verPaint();
  $("#verUpdBtn").style.display="";
  const nt=$("#verNotes");
  if(res.notes){nt.style.display="";nt.className="cfg-test ok";}
  if(manual)toast(tf("help.upd.found_toast",{v:res.latest}));
}
function renderUpToDate(st,manual){
  __ver={kind:'uptodate',color:"var(--ok)"};verPaint();
  $("#verUpdBtn").style.display="none";
  $("#verNotes").style.display="none";
  if(manual)toast(t("help.upd.uptodate"));
}
async function checkUpdate(manual){
  const st=$("#verState");if(!st)return;
  __ver={kind:'checking',color:"var(--muted)"};verPaint();
  try{
    const r=await fetch(API+"/api/update/check");
    const res=await r.json();
    if(!res.ok){renderUpdateFailed(st,res,manual);return;}
    if(res.hasUpdate)renderUpdateFound(st,res,manual);
    else renderUpToDate(st,manual);
  }catch(e){
    __ver={kind:'netfail',msg:e.message};verPaint();
    if(manual)toast(tf("help.upd.failed_detail",{msg:e.message}));
  }
}
async function doUpdate(){
  if(!verLatest||!verLatest.url){toast(t("help.upd.no_pkg"));return;}
  const wrap=$("#verProgWrap");
  wrap.style.display="";
  $("#verRetryBtn").style.display="none";
  $("#verInstallBtn").style.display="none";
  __dl={kind:'start'};verPaint();
  try{
    const r=await fetch(API+"/api/update/download",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({url:verLatest.url})});
    const res=await r.json();
    if(!res.ok)throw new Error(res.msg?lm(res):t("help.upd.dl_start_fail"));
    pollUpdateProgress();
  }catch(e){
    __dl={kind:'failed',msg:e.message};verPaint();
    $("#verRetryBtn").style.display="";
  }
}
let verPollTimer=null;
async function pollUpdateProgress(){
  clearTimeout(verPollTimer);
  try{
    const r=await fetch(API+"/api/update/progress");
    const res=await r.json();
    const pct=res.total>0?Math.floor(res.received*100/res.total):0;
    $("#verProgBar").style.width=pct+"%";
    $("#verProgPct").textContent=res.total>0?(pct+"%（"+(res.received/1048576).toFixed(1)+" / "+(res.total/1048576).toFixed(1)+" MB）"):((res.received/1048576).toFixed(1)+" MB");
    if(res.state==="downloading"){__dl={kind:'downloading'};verPaint();}
    else if(res.state==="done"){
      __dl={kind:'done'};verPaint();
      $("#verInstallBtn").style.display="";
      toast(t("help.upd.dl_done_toast"));
      return;
    }else if(res.state==="error"){
      __dl={kind:'error',msg:res.error||t("help.upd.unknown_err")};verPaint();
      $("#verRetryBtn").style.display="";
      return;
    }
  }catch(e){__dl={kind:'lost'};verPaint();}
  verPollTimer=setTimeout(pollUpdateProgress,800);
}
async function installUpdate(){
  if(!confirm(t("help.upd.confirm_install")))return;
  try{
    const r=await fetch(API+"/api/update/install",{method:"POST",headers:{"Content-Type":"application/json"},body:"{}"});
    const res=await r.json();
    if(!res.ok)throw new Error(res.msg?lm(res):t("help.upd.installer_fail"));
    __dl={kind:'installer'};verPaint();
  }catch(e){toast(tf("help.upd.install_failed",{msg:lm(e.message)}));}
}
async function saveUpdateUrl(){
  const url=$("#updUrl").value.trim();
  try{
    const r=await fetch(API+"/api/update/config",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({update_url:url})});
    const res=await r.json();
    if(!res.ok)throw new Error(res.msg?lm(res):t("help.upd.save_fail"));
    // T05688：off=停用、空=恢复内置 GitHub Releases、其他=自定义源，三种终态不同提示
    toast(/^(off|disable|disabled)$/i.test(url)?t("help.upd.save_off")
      :(url?t("help.upd.save_ok"):t("help.upd.save_default")));
    if($("#updDefaultUrl")&&res.default_url)$("#updDefaultUrl").textContent=res.default_url;
    cfgWriteSnap("upd");cfgRefreshDraft();
  }catch(e){toast(tf("help.upd.save_failed_detail",{msg:lm(e.message)}));}
}
function readCfgForm(){
  const enabled=$("#llmSwitch").classList.contains("on");
  return {provider:$("#providerSel").value,
    llm:{enabled,api:$("#llmApi").value.trim(),model:$("#llmModel").value.trim(),key:$("#llmKey").value.trim()}};
}
async function saveCfg(){
  const cfg=readCfgForm();
  if(cfg.llm.enabled&&(!cfg.llm.api||!cfg.llm.key)){toast(t("config.need_api_key"));return;}
  try{
    const r=await fetch(API+"/api/config",{method:"POST",headers:{'Content-Type':'application/json'},body:JSON.stringify(cfg)});
    const res=await r.json();
    if(!res.ok)throw new Error(res.msg?lm(res):t("common.save_fail"));
    toast(t("config.saved"));
    cfgWriteSnap("llm");cfgRefreshDraft();
  }catch(e){toast(tf("common.save_failed",{msg:e.message}));}
}
async function saveRecalcCfg(){
  // T00962：成品表公式缓存策略（mode + timeout）单独保存，不与大模型配置混在一次提交
  const mode=$("#recalcMode").value,tv=Number.parseFloat($("#recalcTimeout").value);
  if(!(tv>=5&&tv<=1800)){toast(t("config.recalc.timeout_range"));return;}
  try{
    const r=await fetch(API+"/api/config",{method:"POST",headers:{'Content-Type':'application/json'},body:JSON.stringify({recalc:{mode,timeout:tv}})});
    const res=await r.json();
    if(!res.ok)throw new Error(res.msg?lm(res):t("common.save_fail"));
    toast(tf("config.recalc.saved",{mode:t(mode==="async"?"config.recalc.bg":mode==="sync"?"config.recalc.sync_short":"config.recalc.none_short")}));
    cfgWriteSnap("rc");cfgRefreshDraft();
  }catch(e){toast(tf("common.save_failed",{msg:e.message}));}
}
async function testCfg(){
  const cfg=readCfgForm();
  const box=$("#cfgTestBox");
  box.className="cfg-test wait";dynText(box,()=>t("config.test.connecting"));
  try{
    const r=await fetch(API+"/api/config/test",{method:"POST",headers:{'Content-Type':'application/json'},body:JSON.stringify(cfg)});
    let res; try{res=await r.json()}catch(_){throw new Error(tf("config.test.non_json",{code:r.status,api:API}))}
    if(res.ok){
      box.className="cfg-test ok";
      dynText(box,()=>tf("config.test.ok",{s:res.elapsed_s,m:res.model,r:res.reply||t("config.test.empty")}));
    }else{
      box.className="cfg-test bad";
      dynText(box,()=>tf("config.test.failed",{msg:lm(res)}));
    }
  }catch(e){
    box.className="cfg-test bad";
    dynText(box,()=>tf("config.test.failed_hint",{msg:e.message,api:API}));
  }
}
async function fetchModels(){
  // readCfgForm 的结果由 saveCfg 内部自行读取，此处不再暂存
  await saveCfg();  // 先落盘，后端 /models 用已存 key
  const box=$("#cfgTestBox");
  box.className="cfg-test wait";dynText(box,()=>t("config.models.fetching"));
  try{
    const r=await fetch(API+"/api/config/models",{method:"GET"});
    const res=await r.json();
    if(!res.ok)throw new Error(res.msg?lm(res):t("config.models.fail"));
    renderModels(res.models);
    box.className="cfg-test ok";
    dynText(box,()=>tf("config.models.count",{n:res.models.length,p:llmCfg.provider}));
  }catch(e){box.className="cfg-test bad";dynText(box,()=>tf("config.models.failed_detail",{msg:e.message}));}
}
function renderModels(list){
  const box=$("#modelList");
  if(!list||!list.length){dynHtml(box,()=>'<span style="font-size:12px;color:var(--muted)">'+t("config.models.none")+'</span>');return;}
  // FR-UI05：模型芯片是可点选控件，补 role=button + tabindex=0 + Enter/Space 键效
  // T01555：芯片本身是数据（模型名），重绘只重建同一 HTML，语言切换无副作用
  dynHtml(box,()=>{const cur=$("#llmModel").value;return list.map(m=>`<span class="model-chip${m===cur?' sel':''}" role="button" tabindex="0" data-m="${escAttr(m)}" onclick="pickModel(this.dataset.m)" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();pickModel(this.dataset.m)}">${escAttr(m)}</span>`).join("")+"";});
}
function pickModel(m){$("#llmModel").value=m;
  document.querySelectorAll(".model-chip").forEach(c=>c.classList.toggle("sel",c.dataset.m===m));
}
function openConsole(){
  const key=$("#providerSel").value;
  const url=(providers[key]&&providers[key].console)||"";
  if(url)window.open(url,"_blank");else toast(t("config.console.none"));
}
function resetCfg(){
  $("#llmSwitch").classList.remove("on");
  $("#llmApi").value=LLM_DEFAULTS.api;$("#llmModel").value=LLM_DEFAULTS.model;$("#llmKey").value="";
  const box=$("#cfgTestBox");box.className="cfg-test";box.textContent="";dynClear(box);
  toast(t("config.reset.done"));
  cfgSaveDraft();   // 默认值尚未提交，同样纳入草稿续录
}

/* 上传 */
const drop=$("#drop"),file=$("#file");
drop.addEventListener("click",()=>file.click());
// FR-UI05：拖放区原为纯 div+click，键盘不可达（SonarQube Web:S6848）。
// 补 Enter/Space 键效走同一 file.click() 路径，与鼠标点击行为完全一致。
drop.addEventListener("keydown",e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();file.click();}});
// FR-UI04：上传区原先只有 dragover 的 preventDefault，拖入时毫无视觉反馈（无高亮）。
// 改用 bindDropZone：dragenter/leave 计数防子元素抖动，且 drop 后才取文件。
bindDropZone(drop,setFile);
file.addEventListener("change",()=>{if(file.files[0])setFile(file.files[0]);});
function setFile(f){curFile=f;histClearCtx();if(f.name.endsWith(".docx")){$("#fname").textContent=f.name;drop.classList.add("has");$("#startBtn").disabled=false;}else{toast(t("work.pick_docx"));}}
function rstFile(){curFile=null;histClearCtx();drop.classList.remove("has");file.value="";$("#startBtn").disabled=true;}

// T01079：必须监听 onerror——文件失效（被移动/删除/无权限）时 onload 永不触发，
// 无 reject 的 Promise 会让识别流程无限挂起、按钮永久灰显。
function toB64(f){return new Promise((res,rej)=>{const r=new FileReader();r.onload=()=>res(r.result.split(",")[1]);r.onerror=()=>rej(new Error(t("work.read_fail")));r.readAsDataURL(f);});}

// 开关（质量特性 / 大模型启用）点击切换 on 态
// FR-UI05：switch 原为 span+click，键盘不可达、读屏不播报状态。
// 统一走 toggleSwitch：同步 class + aria-checked，并支持 Enter/Space 键效。
function toggleSwitch(el){const on=el.classList.toggle("on");el.setAttribute("aria-checked",on?"true":"false");return on;}
document.querySelectorAll(".switch").forEach(s=>{
  s.addEventListener("click",()=>toggleSwitch(s));
  s.addEventListener("keydown",e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();toggleSwitch(s);}});
});
// T06180：识别结果落地从点击处理器抽出，供同步旧路径与长任务续跑共用。
function applyRecognitionResult(res,mk){
  if(items.length)pushUndo("重新识别");
  lastRecogMeta=res.meta||null;
  window.lastRecogMeta=lastRecogMeta;
  items=res.items.map((it,i)=>({...it,seq:i+1,cx:it.cx||"中",ok:false,
    origin:it.origin||"",confidence:it.confidence,
    evidence:Array.isArray(it.evidence)?it.evidence:[],
    can_confirm:it.can_confirm!==false,
    _ai:{type:it.type,reuse:it.reuse||"中",modify:it.modify||"修改"}}));
  redoStack.length=0;updateUndoUI();
  if(mk)dynText(mk,()=>tf("work.recog.done",{n:items.length})+(res.meta&&res.meta.llm_enabled_effective?t("work.recog.llm_on"):""));
  render();goStep("review");
}
window.LTASK_ON_RECOGNIZED=(res,meta)=>{
  applyRecognitionResult(res,$("#progressMark"));
  if(meta&&meta.restored)toast("已恢复上次识别结果");
};
function _recognizeParams(){
  if(!llmCfg)return {};
  return {llm_enabled:llmCfg.llm.enabled,llm_api:llmCfg.llm.api,llm_model:llmCfg.llm.model,llm_key:llmCfg.llm.key};
}
async function _runRecognition(params,mk){
  if(window.LTASK){
    // T06180：识别走长任务通道（真实阶段进度 + 取消 + 断点续跑）
    const res=await LTASK.createAndRun(curFile,params);
    applyRecognitionResult(res,mk);
    return;
  }
  const resp=await fetch(API+"/api/recognize",{method:"POST",headers:{"Content-Type":"application/json"},
    body:JSON.stringify({name:curFile.name,b64:await toB64(curFile),params})});
  const res=await resp.json();
  if(!res.ok)throw new Error(res.msg?lm(res):t("work.recog_fail"));
  applyRecognitionResult(res,mk);
}
function _resetStartButton(b){
  b.disabled=false;
  b.innerHTML='<i aria-hidden="true" data-lucide="sparkles" style="width:15px;height:15px"></i><span data-i18n="work.start_btn">'+t("work.start_btn")+'</span>';
  window.lucide&&lucide.createIcons();
}
function _showRecogError(err,mk){
  if(err&&err.code==="canceled"){dynText(mk,()=>"已取消，可继续未完成任务");return;}
  dynText(mk,()=>tf("work.recog.failed",{msg:err.message}));toast(err.message);
}
$("#startBtn").addEventListener("click",async ()=>{
  if(!curFile)return;
  const b=$("#startBtn");b.disabled=true;const mk=$("#progressMark");dynText(mk,()=>t("work.uploading"));
  try{
    await _runRecognition(_recognizeParams(),mk);
  }catch(err){
    _showRecogError(err,mk);
  }
  _resetStartButton(b);
});
// T06188：复杂度口径提示随模式/语言切换刷新（dynText 已注册可重绘）
(function(){
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",refreshCxHint,{once:true});
  else refreshCxHint();
})();

