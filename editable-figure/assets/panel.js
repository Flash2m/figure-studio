// One inspector, one instance of each input. The front of the panel is a
// projection of real, currently valid controls. All others stay reachable.
const panelPrefs = {pins:Object.assign(Object.create(null),project.sidePreferences?.pins||{})};
let currentPanel=null, scopeOrigin=null;

function firstAxis() {
  return ["axisx","axisy"].find(id=>rec.has(id) && !rec.get(id).val.hide) || "plot";
}
function panelObject() {
  if (tab==="page") return {...rec.get("paper"),val:paper};
  const o=rec.get(selected.at(-1));
  // Opening a file must not select a drawing object or draw resize grips.
  if (!o && tab==="axes") return rec.get(firstAxis());
  return o;
}

function panelRows(pane,o) {
  const rows=[], seen=new Set();
  for (const el of pane.querySelectorAll("[data-target][data-prop]")) {
    const {target:id,prop:key}=el.dataset, row=el.closest(".row");
    if (!row || seen.has(row) || id==="char" || !el.matches("input,select,textarea")) continue;
    seen.add(row);
    const title=row.querySelector("span")?.textContent||el.getAttribute("aria-label")||key;
    const section=row.closest("details")?.querySelector(":scope > summary")?.textContent.trim()||"";
    const name=rec.get(id)?.name || (id==="multi"?"多选":section);
    const sig=(id===o?.id?"self":id)+"|"+key;
    rows.push({id,key,sig,title,name,section,node:row.closest(".impactInline")||row});
  }
  return rows;
}

// Keys are in editing order. A capability absent from this object is skipped.
// Only explicitly shared controls (e.g. plot length) may come from another object.
function basicKeys(o) {
  if (selected.length>1) return "paintTarget paintWidth color size boxScaleX boxScaleY point marker stroke thick border dash opacity angle hide";
  if (!o) return "";
  if (o.kind==="axis") {
    const dims="sizePx xGap yGap xFixedTotal yFixedTotal w h min max";
    return o.val.hide?"hide "+dims:dims+" step logStep nearStep color thick labels size labelColor autoAngle angle";
  }
  if (o.kind==="grid") return "grid gridColor gridWidth gridOpacity dash";
  if (o.kind==="plot") return "w h sizePx xGap yGap xFixedTotal yFixedTotal lockAspect expand autoAngle x y";
  if (o.kind==="paper") return "width height fixedSize color transparent left top font ink";
  if (o.kind==="text" || o.mark==="text") return "text size boxScaleX boxScaleY boxFit color font bold italic align angle opacity";
  if (o.kind==="scale") return "hi max center mid lo min barW barH";
  if (o.kind==="guide") return (o.channel==="color"?"colorLo colorHi colorMin colorMax ":"")+"length thick size color gap opacity hide";
  if (o.kind==="legend") return "autoFit dock vertical "+(o.val.autoFit?
    (!o.val.vertical && o.spacing?.stacked?"rowGap itemSpace":"itemSpace"):"gap")+" size marker color";
  if (o.kind==="matrix") return "gap r missing nums fitValue size precision color";
  if (o.kind==="labels" || o.kind==="anno") return "size color gap autoAngle angle barH";
  if (o.kind==="bundle") return "tint color paintFill paintLine paintText paintValues paintEdge paintWidth opacity hide";
  if (o.kind==="dataGroup") return "color name opacity hide carryHide";
  if (o.kind==="region") return "vertex0_0 vertex1_0 vertex0_1 vertex1_1 name color fill stroke thick opacity hide lock";
  if (o.kind==="space") return "zoom rotation outerPx innerPx dx dy mirror lock";
  if (o.kind==="shape") return "color stroke thick opacity dash r noFill angle scale w h";
  if (o.kind==="series" || o.kind==="group") {
    const origin=rec.get(scopeOrigin);
    if (origin?.owner===o.id || o.kind==="series" && rec.get(origin?.owner)?.kind==="group") {
      if (origin?.kind==="error") return "errColor errWidth cap error";
      if (origin?.kind==="band") return "bandAlpha band color";
      if (origin?.kind==="point") return "point marker dotColor dotEdge dotBorder dots jitter stroke border color alpha";
      if (origin?.kind==="bar") return "color alpha stroke thick r dots error";
    }
    return "color alpha stroke thick border dash r point marker dots error band labels";
  }
  if (o.kind==="bar" || o.kind==="cell") return "color opacity stroke thick r";
  if (o.kind==="point" || o.mark==="point") return "color point capRadius innerGap marker opacity stroke border thick hide";
  if (o.mark==="rect") return "color opacity stroke thick noFill span heightSpan angle hide";
  if (o.mark==="path" || o.mark==="rule") return "color thick dash opacity stroke noFill cap hide";
  return "text name color fill size thick dash opacity point marker stroke cap gap angle weight hide lock";
}
function primaryRows(rows,o) {
  const available=rows.filter(c=>{
    if (selected.length>1) return c.id==="multi";
    if (o?.kind==="grid") return c.id===o.axis;
    if (o?.kind==="guide" && o.channel==="color" && c.id===o.owner) return true;
    if (o?.scope==="kind" && rec.get(c.id)?.scope==="layer") return true;
    if (o?.kind==="axis" && c.id==="plot") return c.key===(o.hor?"w":"h") || ["xGap","yGap","xFixedTotal","yFixedTotal"].includes(c.key);
    if ((o?.kind==="plot" || o?.kind==="axis") && c.key==="sizePx")
      return o.kind==="axis" || bandDefs(rec.get(c.id).key).length<=4;
    if (o?.kind==="plot" && rec.has("matrix"))
      return c.id==="heatSize" || c.id==="plot" && ["lockAspect","expand"].includes(c.key) ||
        ["cols","anno"].includes(c.id) && c.key==="autoAngle";
    return c.id===o?.id;
  });
  const keys=basicKeys(o).split(" ");
  const mapped = new Map();
  if (selected.length <= 1 && (o?.scope === "kind" || o?.scope === "layer")) {
    for (const [key, { sources }] of scopeMappings(o)) {
      const prop = channels[key].prop;
      const fields = channelQuickKeys(key);
      mapped.set(prop, [...sources].flatMap(layer => fields.flatMap(k =>
        available.filter(c => c.id === layer.id && c.key === k))));
      if (!keys.includes(prop)) keys.push(prop);
    }
  }
  let front=keys.flatMap(key=>{
    const own=available.filter(c=>c.key===key);
    return own.concat(mapped.get(key) || []);
  });
  // A specialised control group may have no appearance (e.g. a calculation).
  if (!front.length && available.length) front=available.slice(0,5);
  return front;
}

function panelScopes(o) {
  if (!o || selected.length>1) return "";
  const origin=rec.get(scopeOrigin), group=rec.get(origin?.owner);
  if (group?.kind==="group" && [origin.id,group.id,"series"].includes(o.id) &&
      ["bar","point","error","band"].includes(origin.kind)) {
    const label={bar:"柱子",point:"散点",error:"误差线",band:"区间带"}[origin.kind];
    return scopeButtons([[origin.id,"单个"],[group.id,"同组"],["series","全部"+label]],o.id);
  }
  if (o.scope) return scopeNav(o,origin);
  if (!o.owner || !rec.has(o.owner)) return "";
  const parent=rec.get(o.owner);
  const label=o.liveLabel && !o.valueNote?"编辑统计范围":"调整整组";
  return '<button class="link parentLink" data-pick="'+esc(o.owner)+'">'+label+' · '+esc(parent.name)+' ↗</button>';
}
function scopeButtons(entries,id) {
  return '<div class="seg scopes" aria-label="调整范围">'+entries.map(([key,label,hint])=>
    '<button data-scope-pick data-pick="'+esc(key)+'" aria-pressed="'+(id===key)+'" class="'+(id===key?'active':'')+
    '" title="'+esc(hint || rec.get(key)?.name)+'">'+esc(label)+'</button>').join("")+'</div>';
}

function primaryBlock(pane,key) {
  return pane.querySelector(':scope > details[data-section="'+CSS.escape(key)+'"]');
}
function panelShortcuts(pane,o) {
  const multi=selected.length>1;
  const name=multi?primaryBlock(pane,"multi")?.querySelector("summary").textContent || "已选 "+selected.length+" 个对象":o?.name||f.name;
  $("#dockTitle").textContent=name;
  $("#dockTitle").title=name;
  const group=multi?"multi":o?[o.kind,o.scope,o.mark].filter(Boolean).join("."):"overview";
  const choices=panelRows(pane,o);
  const ordered=primaryRows(choices,o);
  const defaults=new Set(ordered.map(c=>c.sig));
  const saved=panelPrefs.pins[group];
  const pins=Array.isArray(saved) && (!saved.length||choices.some(c=>saved.includes(c.sig))) ? new Set(saved):defaults;
  // Keep a pinned appearance control accessible when another figure uses
  // a field instead of a constant for that property.
  if (pins !== defaults && !multi && (o?.scope === "kind" || o?.scope === "layer")) {
    for (const [key, {all}] of scopeMappings(o)) {
      if (!all || !pins.has("self|" + channels[key].prop)) continue;
      const fields = channelQuickKeys(key);
      for (const c of ordered) if (fields.includes(c.key)) pins.add(c.sig);
    }
  }
  currentPanel={choices,group,pins,defaults};
  const top=document.createDocumentFragment();
  const move=el=>{if(el) top.append(el);};
  move(pane.querySelector(":scope > .seg.axisTabs"));
  if (!multi) {
    move(pane.querySelector(":scope > .object"));
    if (o?.kind==="region") move(pane.querySelector(".region-result"));
    move(pane.querySelector(":scope > .scopes, :scope > .parentLink"));
    if (o?.scope && o.groupId) move(pane.querySelector(":scope > .cross"));
    move(scopeReadout(o,top));
    move(directContext(o));
    if (o?.kind==="guide" && o.channel==="color") move(pane.querySelector(".gradientPreview"));
  } else {
    const h=document.createElement("div");
    h.className="object";
    h.innerHTML="<strong>"+esc(name)+"</strong>";
    top.append(h);
  }
  if (!o) {
    move(pane.querySelector(".selectionHint"));
    if (f.layers) move(primaryBlock(pane,"数据图层"));
    else move(primaryBlock(pane,"分组配色"));
    move(primaryBlock(pane,"矢量编辑"));
    move(primaryBlock(pane,"单元格"));
    move(primaryBlock(pane,"柱组布局"));
    move(primaryBlock(pane,"折线与区间"));
    move(primaryBlock(pane,"点云样式"));
  }
  const box=document.createElement("div");
  box.className="fields quickRows";
  const unique=new Set();
  const take=c=>{
    if (!pins.has(c.sig) || unique.has(c.node)) return;
    unique.add(c.node);
    const next=c.node.nextElementSibling;
    box.append(c.node);
    if (next?.matches(".geometry-note,#radiusReadout,.ringHint,[data-band-gap]")) box.append(next);
  };
  const live=pane.querySelector(".boundReadout,.liveReadout");
  if (!multi && live) box.append(live);
  if (!multi && o && (o.kind==="axis" || o.kind==="plot")) box.insertAdjacentHTML("afterbegin",localBandHints(o));
  if (o?.kind==="axis" && !multi && o.scaleIssue) move(pane.querySelector(".warning"));
  for (const c of ordered) take(c);
  for (const c of choices) take(c);
  if (multi) {
    const note=pane.querySelector(".paintReadout");
    const anchor=box.querySelector('[data-prop="color"]') || box.querySelector('[data-prop="paintTarget"]');
    if (note && anchor) anchor.closest(".row").after(note);
    decorateMulti(box);
  } else if (o) connectQuickRows(pane,box,o);
  if (box.children.length) top.append(box);
  if (o?.kind==="plot" && !multi) move(pane.querySelector('[data-action="reviewMargins"]'));
  if (o?.kind==="guide" && !multi) move(primaryBlock(pane,"guideRamp"));
  if (!multi) {
    move(pane.querySelector(":scope > .grid-shortcuts"));
    if (o?.kind==="paper") {
      move(pane.querySelector(".paperHint"));
      move(primaryBlock(pane,"全图配色"));
      const palette=primaryBlock(pane,"分组配色");
      if (palette) {palette.open=false;move(palette);}
    }
    if (o?.kind==="series") {
      const colors=primaryBlock(pane,"分组配色");
      if (colors) {colors.open=false;move(colors);}
    }
    if (o && ["bar","series","group"].includes(o.kind)) move(primaryBlock(pane,"柱组布局"));
    if (o?.scope==="layer") move(primaryBlock(pane,"贴边定位"));
    if (o?.kind==="text") move(primaryBlock(pane,"逐字编辑"));
    if (o?.kind==="cell" && box.querySelector(".mappedField")) pane.querySelector(".mappingNote")?.remove();
  }
  for (const section of pane.querySelectorAll(":scope > details")) {
    const fields=section.querySelector(":scope > .fields");
    if (fields && !fields.childElementCount && !fields.textContent.trim()) section.remove();
  }
  const more=document.createElement("details");
  more.className="panelMore";
  more.dataset.section="panelMore";
  more.innerHTML='<summary>更多设置'+ic("down")+'</summary>';
  const actions=document.createElement("div");
  actions.className="panelActions";
  actions.innerHTML=(choices.length?button("panelChoose","自定常用"):"")+
    (pane.querySelector("[data-prop]") || box.children.length?button("impact","影响预览","impact"):"")+
    (f.layers?button("relations","联动设置"):"")+
    (albumSource(o)?button("albumStyle","应用到其他图…"):"")+
    (o?.kind==="paper" ?button("arrange","排版建议","arrange"):"");
  if (actions.children.length) more.append(actions);
  if (multi) {
    const tip=pane.querySelector(".last-selection");
    if (tip) {
      const tail=document.createElement("details");
      tail.className="lastOnly";
      tail.dataset.section="lastOnly";
      tail.innerHTML="<summary>"+esc(tip.textContent)+ic("down")+"</summary>";
      while (tip.nextSibling) tail.append(tip.nextSibling);
      tip.replaceWith(tail);
    }
  }
  more.append(...pane.childNodes);
  if (o && !box.children.length && !top.querySelector("input,select,textarea")) more.open=true;
  if (more.children.length>1) top.append(more);
  pane.replaceChildren(top);
}

// Clicks keep keyboard focus on the drawing. Search and double-click explicitly
// request text/number entry. Reveal within this scroller only, never move the art.
let lastCue, cueTimer;
function markSetting(node, focus=false) {
  const pane=node?.closest("#modal") || $("#fields");
  if (!node || !pane.contains(node)) return;
  for (let p=node.parentElement; p && p!==pane; p=p.parentElement)
    if (p.tagName==="DETAILS") p.open=true;
  const row=node.closest(".row,.groupRow")||node;
  clearTimeout(cueTimer);
  if (lastCue) lastCue.classList.remove("foundSetting");
  const r=row.getBoundingClientRect(), p=pane.getBoundingClientRect();
  const room=pane.clientHeight;
  if (r.top<p.top+3 || r.bottom>p.top+room-3)
    pane.scrollTop+=r.top-p.top-Math.max(0,(room-r.height)*.40);
  row.classList.add("foundSetting");
  lastCue=row;
  cueTimer=setTimeout(()=>{row.classList.remove("foundSetting");lastCue=null;},1350);
  if (focus) {
    const target=row.querySelector("input[type=number],input[type=text]:not(.hex),select") || node;
    target.focus({preventScroll:true});
    if (target.type==="number" || target.type==="text") target.select();
  }
}
function cueSection(key) {
  const group=$('#fields details[data-section="'+CSS.escape(key)+'"]');
  if (!group) return;
  showPropertyDock();
  markSetting(group.querySelector("[data-prop]")||group.querySelector("summary"));
}
function cuePanel(prop="", target="", notice=false) {
  const pane=$("#fields"), o=panelObject();
  showPropertyDock();
  const query=(key,id)=>pane.querySelector((id?'[data-target="'+CSS.escape(id)+'"]':'')+'[data-prop="'+CSS.escape(key)+'"]');
  const visible=sel=>[...pane.querySelectorAll(sel)].find(el=>el.getClientRects().length);
  const issue=notice && pane.querySelector(o?.areaIssue ? "#areaStatus":o?.alignIssue ? "#alignedLimits":".warning");
  const preferred=issue || prop && query(prop,target);
  const key=o?.kind==="axis" && !o.val.hide && localAxisPlan(o)?"sizePx":o?.kind==="region" && rectangleRegion(o)?"vertex0_0":o?.kind==="grid"?"gridColor":o?.kind==="point"||o?.mark==="point"?"point":
    o?.kind==="axis" && !o.val.hide ? o.hor?"w":"h":basicKeys(o).split(" ")[0];
  const node=preferred || visible('.quickRows [data-prop="'+key+'"]') ||
    key==="point" && visible('.quickRows [data-prop="radiusGain"]') ||
    visible(".quickRows [data-prop],.quickRows .boundReadout,.quickRows .liveReadout") ||
    visible(".row, .groupRow, .entry button, summary");
  markSetting(node);
}

function chooseShortcuts() {
  if (!currentPanel) return;
  const {choices,pins,group,defaults}=currentPanel;
  popup("自定常用设置",`<div id="pinChoices" class="draft">
    <small>同类对象共享常用项，保存可编辑版后仍可使用。未勾选的选项仍在「更多设置」里。</small>
    <input type="search" placeholder="筛选设置或分区" aria-label="筛选常用设置">
    <div class="pinItems">${choices.map((c,i)=>`<label><input type="checkbox" value="${i}"${pins.has(c.sig)?" checked":""}>${esc(c.title)}<small>${esc(c.section||c.name)}</small></label>`).join("")}</div>
    <div class="draftActions"><button id="pinDefault">恢复推荐</button><span class="spacer"></span>${button("close","取消")}<button class="primary" id="pinApply">确定</button></div></div>`);
  const search=$("#pinChoices input[type=search]"), boxes=$$("#pinChoices label input");
  search.oninput=()=>{
    const word=searchKey(search.value);
    for(const b of boxes) b.parentElement.hidden=!searchKey(b.parentElement.textContent).includes(word);
  };
  $("#pinDefault").onclick=()=>boxes.forEach((b,i)=>b.checked=defaults.has(choices[i].sig));
  $("#pinApply").onclick=()=>{
    const next=new Set(boxes.filter(b=>b.checked).map(b=>choices[+b.value].sig));
    if (next.size===defaults.size && [...next].every(k=>defaults.has(k))) delete panelPrefs.pins[group];
    else panelPrefs.pins[group]=[...next];
    detectChanges();status();
    $("#modal").close();
    inspector();
  };
}
// On a narrow screen a dock occupies its own strip. Resizing changes the
// viewport only. It must not move the art under an active pointer drag.
function panelDock() {
  return '<div id="dock"><div id="dockHandle" role="separator" aria-orientation="horizontal" aria-label="调整属性栏高度" tabindex="0"><b></b></div><strong id="dockTitle"></strong>'+tool("right","收起属性栏","down")+'</div>';
}
function setupPanels() {
  const main=$("main"), bar=$("#dockHandle");
  const mobile=matchMedia("(max-width:849px)");
  const compact=matchMedia("(min-width:850px) and (max-width:1100px)");
  function size(value) {
    const height=main.clientHeight;
    const min=Math.min(185,height*.45),max=Math.max(min,Math.min(innerHeight*.65,height-154));
    const px=clamp(Math.round(value),Math.round(min),Math.round(max));
    main.style.setProperty("--dock",px+"px");
    bar.setAttribute("aria-valuenow",px);bar.setAttribute("aria-valuemin",Math.round(min));bar.setAttribute("aria-valuemax",Math.round(max));
  }
  let ratio=.43;
  const adjust=value=>{size(value);ratio=Number(bar.getAttribute("aria-valuenow"))/Math.max(1,main.clientHeight);};
  bar.onpointerdown=e=>{
    if (e.button!==0) return;
    e.preventDefault();
    bar.setPointerCapture(e.pointerId);
    const y=e.clientY,start=$("#right").getBoundingClientRect().height;
    bar.onpointermove=p=>{if(p.pointerId===e.pointerId) adjust(start+y-p.clientY);};
  };
  bar.onlostpointercapture=()=>bar.onpointermove=null;
  bar.onkeydown=e=>{
    if (!["ArrowUp","ArrowDown","Home","End"].includes(e.key)) return;
    e.preventDefault();e.stopPropagation();
    const delta=e.key==="Home"?-10000:e.key==="End"?10000:e.key==="ArrowUp"?24:-24;
    adjust(Number(bar.getAttribute("aria-valuenow"))+delta);
  };
  main.classList.toggle("noleft",compact.matches);
  compact.onchange=()=>main.classList.toggle("noleft",compact.matches);
  mobile.onchange=()=>{
    main.classList.remove("mobileLeft","mobileRight","noright");
  };
  const resize=()=>size(main.clientHeight*ratio);
  new ResizeObserver(resize).observe(main);
  resize();

}
function showPropertyDock() {
  const main=$("main");
  const collapsed=main.classList.contains("noright");
  main.classList.remove("mobileLeft","noright");
  if (innerWidth<850) main.classList.add("mobileRight");
  else if (collapsed) autosize();
}
