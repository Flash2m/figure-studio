// Resolve only the shapes which are actually hit, respecting SVG clipping,
// pointer-events and stacking. Use the same ID as a direct canvas click.
function pointerHits(e) {
  const art = $("#art"),
    seen = new Set(),
    ids = [];
  for (const el of document.elementsFromPoint(e.clientX, e.clientY)) {
    if (!art.contains(el)) continue;
    if (el.dataset.cloud!=null) {
      for (const id of cloudIds(el,e)) {
        if (seen.has(id)) continue;
        seen.add(id); loadPoint(id);
        if (rec.has(id)) ids.push(id);
      }
      continue;
    }
    const id = el.closest("[data-id]")?.dataset.id;
    if (!id || seen.has(id)) continue;
    seen.add(id);
    loadPoint(id);
    if (rec.has(id)) ids.push(id);
  }
  return ids;
}
// Expanded hit strokes are a fallback, not painted pixels. Keep the real
// SVG stacking order for Alt cycling and the complete context menu above.
function clickTarget(e) {
  const direct = e.target.closest("[data-id]")?.dataset.id;
  if (!direct || !$("#art").contains(e.target)) return direct;
  // Fitted type uses its measured glyph box as the only pointer target.
  // It is not an enlarged hit stroke. The glyphs themselves ignore pointer events.
  const proxy = (el) =>
    !el.hasAttribute("data-fit-hit") &&
    (el.getAttribute("stroke") === "transparent" || el.getAttribute("fill") === "transparent");
  const modeOf = (id) => rec.get(id)?.val.hitMode ?? (rec.get(id)?.kind === "region" ? "wide" : "auto");
  const policy = modeOf(direct);
  if (e.target.dataset.cloud==null && (policy === "wide" || (!proxy(e.target) && policy !== "through"))) return direct;
  let fallback;
  for (const el of document.elementsFromPoint(e.clientX, e.clientY)) {
    if (!$("#art").contains(el)) continue;
    if (el.dataset.cloud!=null) {
      for (const id of cloudIds(el,e)) {loadPoint(id); if (modeOf(id)!=="through") return id;}
      continue;
    }
    const id = el.closest("[data-id]")?.dataset.id;
    if (!id) continue;
    const mode = modeOf(id);
    if (mode === "through") continue;
    if (proxy(el) && mode !== "wide") {
      if (mode === "auto") fallback ??= id;
      continue;
    }
    // A grid or canvas behind a stroke should not shrink its useful target.
    if (fallback && ["grid", "paper", "plot"].includes(rec.get(id)?.kind)) continue;
    return id;
  }
  return fallback;
}
function hitChoice(o) {
  const wide = o.kind === "region";
  return controls(o.id, o.val).choice("hitMode", "画布点选", [
    ["auto", "优先可见图形"],
    ["wide", "按图层顺序，含扩展区"],
    ["exact", "只选实际图形"],
    ["through", "穿透，保留右键选择"],
  ], wide ? "wide" : "auto") +
    (o.val.hitMode === "through" ? "<small>左键会选到下层。右键、Alt 单击或图层列表可找回。</small>" : "");
}
function treeOwner(o) {
  if (!o) return "";
  if (o.tree) return o.id;
  if (o.spec) return "L." + o.spec.id;
  return o.owner || "";
}
function locateInTree(id) {
  const root = $("#tree"),
    owner = treeOwner(rec.get(id));
  if (!root.clientHeight) return;
  const hit = [...root.querySelectorAll("[data-pick]")].find(
    (el) => el.dataset.pick === id || el.dataset.pick === owner,
  );
  if (!hit) return;
  const b = hit.getBoundingClientRect(),
    p = root.getBoundingClientRect();
  if (b.top < p.top) root.scrollTop += b.top - p.top - 6;
  else if (b.bottom > p.bottom) root.scrollTop += b.bottom - p.bottom + 6;
}
function startCycle(e, d) {
  const hits = pointerHits(e),
    id = selected.at(-1);
  if (hits.includes(id) && movable(id)) {
    drag = { ...d, handle: null, hits, ids: movementTargets() };
    return;
  }
  cycleHits(hits);
}
function cycleHits(ids) {
  if (!ids.length) return;
  const pos = (ids.indexOf(selected.at(-1)) + 1) % ids.length;
  pick(ids[pos]);
  const o = rec.get(ids[pos]);
  if (ids.length > 1) notify(String(pos + 1) + " / " + ids.length + " · " + o.name + " · 右键查看此处对象");
}
function hitMenu(e) {
  if (mode !== "select" || drag || pendingPin || regionDraft || e.shiftKey || !$("#sheet").contains(e.target))
    return;
  const ids = pointerHits(e);
  if (!ids.length) return;
  e.preventDefault();
  chooseHitList(ids);
}
function chooseHitList(ids) {
  dismissCandidate();
  const terms=[];
  const names = ids.map((id, i) => {
    const o = rec.get(id),
      parent = treeOwner(o);
    const source = parent && parent !== id ? rec.get(parent) : null;
    const r=o.dataRow;
    const sub = [source?.name, r?.id, o.info].filter(Boolean).join(" · ");
    const fields=Object.entries(r||{}).filter(([,v])=>v!=null && typeof v!=="object")
      .map(([k,v])=>k+"="+v).join(" ");
    terms.push([id,o.name,sub,fields].join(" ").normalize("NFKC").toLowerCase());
    const row = source
      ? '<button data-hit-parent="' +
        i +
        '" title="' +
        esc(source.name) +
        '">' +
        (source.scope === "layer" ? "整层" : "上级") +
        "</button>"
      : "";
    return (
      '<div class="hit-row' +
      (selected.includes(id) ? " here" : "") +
      '"><button data-hit="' +
      i +
      '" title="' +
      esc(id) +
      '"><span>' +
      esc(o.name) +
      "</span>" +
      (sub ? "<small>" + esc(sub) + "</small>" : "") +
      "</button>" +
      row +
      "</div>"
    );
  });
  popup(
    "此处对象 · " + ids.length,
    '<div class="hit-filter"><input id="hitFind" type="search" aria-label="筛选此处对象" placeholder="名称、行 ID、图层、字段值"><span id="hitCount" aria-live="polite"></span></div>'+
    '<small>在命中对象中查找。↑ ↓ 选择，回车确认，Shift 加选。Alt 单击画布可逐个切换。</small>'+
    '<div id="hitOptions"></div>',
  );
  const list = $("#hitOptions");
  list.onpointerover=ev=>{
    const b=ev.target.closest("[data-hit]");
    if (b && spotOwner!==b) showSpot(b,[ids[+b.dataset.hit]]);
  };
  list.onpointerleave=clearSpot;
  $("#modal").addEventListener("close",clearSpot,{once:true});
  list.onclick = (ev) => {
    const b = ev.target.closest("button");
    if (!b) return;
    const { hit, hitParent } = b.dataset;
    const id = hit !== undefined ? ids[+hit] : treeOwner(rec.get(ids[+hitParent]));
    $("#modal").close();
    if (id) pick(id, ev.shiftKey);
  };
  const input=$("#hitFind");
  let activeIndex=0,hits=[];
  function markChoice() {
    list.querySelector(".candidate")?.classList.remove("candidate");
    const item=hits[activeIndex];
    if (!item) return;
    item.classList.add("candidate");
    item.scrollIntoView({block:"nearest"});
  }
  function filterHits() {
    const query=input.value.normalize("NFKC").toLowerCase().trim();
    const keywords=query.split(/\s+/);
    const found=ids.map((_,i)=>i).filter(i=>keywords.every(s=>terms[i].includes(s)));
    if (query) {
      const exact=i=>[ids[i],rec.get(ids[i]).dataRow?.id].some(v=>String(v||"").toLowerCase()===query);
      found.sort((a,b)=>Number(exact(b))-Number(exact(a)));
    }
    list.innerHTML=found.length ? found.map(i=>names[i]).join("") :
      '<small>此处没有匹配的对象。清空搜索可恢复全部候选。</small>';
    $("#hitCount").textContent=found.length+" / "+ids.length;
    list.scrollTop=0;
    activeIndex=0;
    hits=[...list.querySelectorAll("[data-hit]")];
    markChoice();
  }
  input.oninput=filterHits;
  input.onkeydown=(ev)=>{
    if (ev.isComposing || !hits.length || !["Enter","ArrowUp","ArrowDown"].includes(ev.key)) return;
    ev.preventDefault();
    if (ev.key==="Enter") hits[activeIndex].dispatchEvent(new MouseEvent("click",{bubbles:true,shiftKey:ev.shiftKey}));
    else {
      activeIndex=(activeIndex+(ev.key==="ArrowDown"?1:-1)+hits.length)%hits.length;
      markChoice();
    }
  };
  filterHits();
  input.focus({preventScroll:true});
}

// Preserve intentional click-through. A normal click still selects the
// foreground target. Offer the same precise list as right-click, incl. touch.
function dismissCandidate() {
  $("#nearPick")?.remove();
  $("#nearNote")?.remove();
}
function nearChip(id,label,anchorX,anchorY,button=false) {
  const el=document.createElement(button?"button":"span");
  el.id=id;
  el.textContent=label;
  $("#stage").append(el);
  const v=$("#viewport").getBoundingClientRect(), w=el.offsetWidth,h=el.offsetHeight;
  el.style.left=clamp(anchorX+12,v.left+4,Math.max(v.left+4,v.right-w-4))+"px";
  el.style.top=(anchorY+22+h<v.bottom ? anchorY+18:Math.max(v.top+4,anchorY-h-18))+"px";
  return el;
}
function suggestCandidates(d) {
  if (cleanView || !d.near?.length || d.moved || !$("#sheet")) return;
  const ids=d.near.filter(id=>rec.has(id));
  if (!ids.length || ids.length===1 && d.clicked===ids[0]) return;
  const o=rec.get(ids[0]);
  const name=o.spec?.name||o.name;
  const el=nearChip("nearPick",ids.length>1?"此处有 "+ids.length+" 个对象 ›":"可选 · "+name+" ›",d.sx,d.sy,true);
  el.title="选择此处对象。也可以右键查看，按 Alt 单击切换。";
  el.onclick=()=>{
    if (ids.length>1) chooseHitList(ids);
    else pick(ids[0]);
  };
}
function watchNearby() {
  const pane=$("#viewport");
  pane.addEventListener("scroll",dismissCandidate);
  let timer;
  pane.addEventListener("pointermove",e=>{
    clearTimeout(timer);
    $("#nearNote")?.remove();
    if (mode!=="select" || drag || pendingPin || cleanView || $("#nearPick") || e.pointerType==="touch") return;
    const id=e.target.closest("[data-id]")?.dataset.id;
    const o=rec.get(id);
    if (!o || !(o.val.hitMode==="through" || o.node || o.refs?.length || o.mark==="point")) return;
    timer=setTimeout(()=>{
      if (drag || mode!=="select" || $("#nearPick") || !e.target.isConnected || $("#modal").open || cleanView) return;
      const label=o.val.hitMode==="through"?"单击后可选穿透对象":
        o.val.lock?"已锁定":o.node?(rec.get("paper").motion?.has(o.id)?"拖动会联动节点":"可拖动"):
        o.mark==="point" && !o.move?(o.refs?.length?"跟随节点":"数据定位"):"";
      if (label) nearChip("nearNote",(o.spec?.name||o.name)+" · "+label,e.clientX,e.clientY);
    },350);
  },{passive:true});
  pane.addEventListener("pointerleave",()=>{clearTimeout(timer);$("#nearNote")?.remove();});
  document.addEventListener("pointerdown",e=>{if (!e.target.closest("#nearPick")) dismissCandidate();},true);
  document.addEventListener("keydown",e=>{if (e.key==="Escape") dismissCandidate();});
}
