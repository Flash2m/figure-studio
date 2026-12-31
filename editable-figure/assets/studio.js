const icons = {
  arrange: "M4 5h16M7 10h10M7 15h10M4 20h16M3 9v7M21 9v7",
  impact: "M4 8h5l5-5h6m-3-2 3 2-3 3M4 8v8h5l5 5h6m-3-3 3 3-3 2M9 8v8M4 8a2 2 0 1 1 .01 0",
  select: "M4 3l16 9-7 1 4 7-3 1-4-7-5 5z",
  pan: "M6 12V6a1.5 1.5 0 013 0v5-7a1.5 1.5 0 013 0v7-6a1.5 1.5 0 013 0v6-4a1.5 1.5 0 013 0v9a6 6 0 01-6 6h-1q-3 0-5-3l-4-6q0-3 4-1z",
  text: "M4 6V4h16v2M12 4v16m-4 0h8",
  arrow: "M4 20L20 4M9 4h11v11",
  line: "M4 20L20 4",
  rect: "M4 4h16v16H4z",
  ellipse: "M21 12a9 9 0 11-18 0 9 9 0 0118 0",
  path: "M5 18Q6 3 19 6M3 16h4v4H3zM17 4h4v4h-4zM4 5h1M5 5v10M6 5h11",
  undo: "M9 5L3 11l6 6M4 11h10q7 0 7 8",
  redo: "M15 5l6 6-6 6M20 11H10q-7 0-7 8",
  reset: "M3 5v6h6M4 10a8.5 8.5 0 118 11",
  save: "M5 3h12l4 4v14H3V3h2M8 3v6h8V3M8 21v-7h8v7",
  export: "M12 15V3M7 8l5-5 5 5M4 14v6h16v-6",
  down: "M6 9l6 6 6-6",
  layers: "M3 7l9-4 9 4-9 4zM3 12l9 4 9-4M3 17l9 4 9-4",
  data: "M3 4h18v16H3zM3 10h18M3 15h18M10 10v10",
  eye: "M2 12Q12-3 22 12Q12 27 2 12M15 12a3 3 0 11-6 0 3 3 0 016 0",
  hide: "M2 2l20 20M2 12q4-7 8-7m4 0q4 0 8 7l-3 4M3 13q6 9 13 5",
  minus: "M5 12h14",
  plus: "M5 12h14M12 5v14",
  fit: "M4 9V4h5m6 0h5v5M4 15v5h5m6 0h5v-5",
  close: "M5 5l14 14M19 5L5 19",
  compare: "M12 2v20M9 4H3v16h6M15 4h6v16h-6",
  find: "M21 21l-5.2-5.2M17.5 10.25a7.25 7.25 0 11-14.5 0 7.25 7.25 0 0114.5 0",
  help: "M22 12a10 10 0 11-20 0 10 10 0 0120 0M9 9a3 3 0 116 0c0 2-3 2-3 5M12 17h.1",
  axis: "M4 3v17h17M8 15l4-6 4 3 5-7",
  left: "M3 4h18v16H3zM9 4v16",
  right: "M3 4h18v16H3zM15 4v16",
  lock: "M5 10h14v11H5zM8 10V7a4 4 0 018 0v3",
  free: "M5 10h14v11H5zM8 10V7a4 4 0 018-2",
  bar: "M4 20v-8h3v8zM11 20V4h3v16zM18 20V8h3v12z",
};
function ic(n) {
  return `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${icons[n] || icons.layers}"/></svg>`;
}
function tool(a, t, n = a) {
  return `<button data-action="${a}" title="${t}" aria-label="${t}">${ic(n)}</button>`;
}
const tools = {
  select: "选择 / 拖动 (V)",
  pan: "平移画布 (H)",
  text: "添加文字 (T)",
  arrow: "箭头",
  line: "直线",
  rect: "矩形",
  ellipse: "椭圆",
  path: "可编辑路径",
};
function mount() {
  $("#app").innerHTML =
    `<header><div class="brand"><svg width="31" height="31" viewBox="0 0 32 32"><rect width="32" height="32" rx="9" fill="#4d57ce"/><path d="M8 23V9h16M13 23v-9h9M18 23v-4h4" stroke="white" stroke-width="2.8" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>Figure Studio</div>
 <div class="project">${esc(project.name || "未命名图集")}</div><span id="dirty"></span><div class="spacer"></div>
 ${tool("undo", "撤销 (Ctrl+Z)")}${tool("redo", "重做 (Ctrl+Shift+Z)")}<b class="sep"></b>${tool("help", "使用帮助")}${button("save", "保存可编辑版", "save")}<button class="primary" data-action="export">${ic("export")}导出图片${ic("down")}</button></header>
 <main><aside id="left"><div class="caption">图形<span>${project.figures.length}</span></div><div id="gallery"></div>
 <div class="caption layerTitle">对象与图层${ic("layers")}</div><div id="tree"></div></aside>
 <section id="stage"><div id="toolbar">${tool("left", "收起或展开图层")}<div class="spacer"></div><div class="tools">${Object.entries(
   tools,
 )
   .map(([k, n]) => `<button data-tool="${k}" aria-label="${n}" title="${n}">${ic(k)}</button>`)
   .join("")}</div><div class="spacer"></div>${tool("right", "收起或展开属性")}</div>
 <div id="viewport"><div id="workspace"><div id="sheet"><div id="art"></div><div id="handles"></div></div></div></div>
 <div id="foot">${button("info", "绘图数据", "data")}<span id="hint"></span><button id="axisNotice" hidden></button><div class="spacer"></div><div class="zoom">${button("compare", "对照", "compare")}<button data-action="preview" title="隐藏编辑框，保留选择 (P)" aria-pressed="false">${ic("eye")}预览</button>${tool("minus", "缩小")}<button id="percent" data-action="actual"></button>${tool("plus", "放大")}${tool("fit", "适合窗口")}</div></div></section>
 <aside id="right">${panelDock()}<div id="tabs"></div><div id="fields"></div></aside></main>
 <dialog id="modal"></dialog><div id="toast"></div>`;
}
function status() {
  $("#dirty").textContent = dirty ? "有修改" : "";
  for (const k of ["undo", "redo"])
    $('[data-action="' + k + '"]').disabled = !(k === "undo" ? undoStacks : redoStacks)[active].length;
}
let toastTimer;
function notify(msg) {
  $("#toast").textContent = msg;
  $("#toast").classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $("#toast").classList.remove("show"), 3000);
}
function setMode(k) {
  if (k !== "pin") pendingPin = null;
  mode = k;
  document.body.dataset.mode = k;
  $$("[data-tool]").forEach((b) => b.classList.toggle("active", b.dataset.tool === k));
  $("#hint").textContent =
    k === "pin"
      ? "点选跟随目标，Esc 取消"
      : k === "select"
        ? (f.synthetic ? "模拟示例  ·  " : "") + "点选对象改样式，双击改文字"
        : k === "pan"
          ? "拖动画布平移"
          : "在画布中点击或拖动添加，Esc 取消";
}
function gallery() {
  if ($("#gallery").children.length===project.figures.length) {
    for (const b of $$("#gallery .thumb")) b.classList.toggle("active",+b.dataset.fig===active);
    return;
  }
  $("#gallery").innerHTML = project.figures
    .map(
      (g, i) =>
        `<button class="thumb ${i === active ? "active" : ""}" data-fig="${i}"><div class="thumbArt">${hasManyPoints(g) && i===active?"":thumbnail(i)}</div><div><span>FIG. ${String(i + 1).padStart(2, "0")}</span><strong>${esc(g.name)}</strong></div></button>`,
    )
    .join("");
}
let thumbTimer;
function refreshThumb() {
  clearTimeout(thumbTimer);
  if (rec.get("paper").clouds?.size) {
    const el=$(".thumb.active .thumbArt");
    if (el) el.innerHTML=$("#art").innerHTML.replaceAll("data-id=","data-mini=")
      .replace(/ id="([^"]+)"/g,' id="thumb'+active+'-$1"').replace(/url\(#/g,'url(#thumb'+active+'-');
    return;
  }
  thumbTimer = setTimeout(() => {
    thumbTimer=0;
    const el = $(".thumb.active .thumbArt");
    if (el) el.innerHTML = thumbnail(active);
  }, 220);
}
function tree() {
  const root = $("#tree"),
    sy = root.scrollTop,
    items = [...rec.values()].filter((o) => o.tree);
  const bundleList = knownBundles(),
    sets = bundleList.filter((b) => b.userBundle || bundleList.length <= 12);
  const ancestors = new Set(selected.map((id) => treeOwner(rec.get(id))));
  items.push(...sets);
  root.innerHTML = items
    .map((o) => {
      const { id, val: v } = o;
      const icon =
        { text: "text", axis: "axis", shape: v.kind, group: "bar", series: "layers", plot: "fit" }[o.kind] ||
        "layers";
      const shown = !["plot", "series", "matrix"].includes(o.kind);
      const hidden = v.hide || o.blocked;
      const indent = o.ancestors?.length ? Math.min(64, 13 * o.ancestors.length) : 0;
      const context = o.hiddenBy ? "随 " + rec.get(o.hiddenBy).name + " 隐藏" : "";
      return `<div class="layer ${selected.includes(id) ? "active" : ancestors.has(id) ? "located" : ""} ${hidden ? "hidden" : ""}" style="margin-left:${indent}px"><button data-pick="${id}" title="${esc(context || o.name)}">${["group", "dataGroup", "annotation", "shape"].includes(o.kind) ? `<i style="background:${safeColor(v.color)}"></i>` : ic(icon)}<span>${o.kind === "bundle" ? "集合 · " : ""}${esc(o.name)}</span></button>${o.move ? `<button title="锁定或解锁位置" class="${v.lock ? "locked" : ""}" data-lock="${id}">${ic(v.lock ? "lock" : "free")}</button>` : ""}${shown ? `<button title="预览显隐的影响" data-impact="${id}">${ic("impact")}</button><button title="${esc(context || "显隐对象")}" data-hide="${id}">${ic(hidden ? "hide" : "eye")}</button>` : ""}</div>`;
    })
    .join("");
  root.scrollTop = sy;
}
let currentArtwork;
function draw(destinations = null) {
  dismissCandidate();
  clearSpot();
  currentArtwork = scene(active,false,true,destinations);
  $("#art").innerHTML = currentArtwork;
  const warning = [...rec.values()].find((o) => o.scaleIssue || o.alignIssue || o.areaIssue);
  const dataButton=$("#foot [data-action=info]");
  dataButton.classList.toggle("hasNotice",!!hasDataIssue());
  dataButton.title=hasDataIssue()?hasDataIssue()+" 处数据建议复核":"查看绘图数据"+(canImportTable()?"、导入新表":"");
  const notice = $("#axisNotice");
  notice.hidden = !warning;
  if (!warning) {notice.textContent=""; notice.title=""; delete notice.dataset.pick;}
  $("#hint").hidden = !!warning;
  if (warning) {
    notice.dataset.pick = warning.id;
    notice.textContent = warning.name + (warning.areaIssue ? " 区域约束需检查" : warning.scaleIssue ? " 暂用线性轴" : " 暂未对齐") + " · 查看原因";
    notice.title = warning.areaIssue || warning.scaleIssue || warning.alignIssue;
  }
  selected.forEach(loadPoint);
  selected = selected.filter((s) => rec.has(s));
  autosize();
  syncGeometry();
  refreshThumb();
}
function render(keep = true, destinations = null) {
  draw(destinations);
  tree();
  inspector(keep);
  status();
  setMode(mode);
}
function switchFigure(i) {
  if (thumbTimer && i!==active && $(".thumb.active .thumbArt") && !hasManyPoints(f))
    $(".thumb.active .thumbArt").innerHTML=thumbnail(active);
  regionDraft = null;
  pendingPin = null;
  drag = null;
  clearTimeout(thumbTimer);
  activate(i);
  preciseDisplay=false;
  zoom = 1;
  fit = true;
  $("#tabs").innerHTML =
    (f.type === "vector" ? "" : '<button data-tab="axes">坐标轴</button>') +
    '<button data-tab="page">画布</button>' +
    (f.type === "heat" ? '<button data-tab="scale">色阶</button>' : "") +
    '<button data-tab="props">属性</button>' +
    tool("find", "查找设置或对象 (/)");
  gallery();
  render(false);
  $("#tree").scrollTop = 0;
  setMode("select");
}
function autosize() {
  const p = $("#viewport"),
    s = $("#sheet");
  if (!paper || !p.clientWidth) return;
  if (fit)
    zoom = Math.max(0.08, Math.min((p.clientWidth - 54) / paper.width, (p.clientHeight - 54) / paper.height));
  s.style.width = paper.width * zoom + "px";
  s.style.height = paper.height * zoom + "px";
  $("#percent").textContent = Math.round(zoom * 100) + "%";
  handles();
}
const artEl = (id) => $('#art [data-id="' + CSS.escape(id) + '"]');
function artCache(ids) {
  if (ids.length <= 18) return null;
  const wanted = new Set(ids), cache = new Map();
  for (const el of $$("#art [data-id]")) {
    if (wanted.delete(el.dataset.id)) cache.set(el.dataset.id, el);
    if (!wanted.size) break;
  }
  return cache;
}
function hitBox(id, cache) {
  const point=rec.get("paper").byPoint?.get(id);
  if (point) return cloudBox(point);
  const el = cache ? cache.get(id) : artEl(id);
  if (!el) return null;
  const target = rec.get(id)?.boxFitInfo ? el.querySelector("[data-fit-hit]") || el : el;
  const b = target.getBoundingClientRect(),
    r = $("#sheet").getBoundingClientRect();
  return { x: (b.left - r.left) / zoom, y: (b.top - r.top) / zoom, w: b.width / zoom, h: b.height / zoom };
}
function dot(x, y, key, title = "") {
  return `<span class="dot" data-handle="${key}" title="${esc(title)}" style="left:${x * zoom}px;top:${y * zoom}px"></span>`;
}
// Resize grips belong to the screen overlay. Keep the centre free for moving
// tiny objects at any zoom. The geometry and drag deltas stay in paper units.
function grip(x, y, dx, dy, key, title = "") {
  const len = Math.hypot(dx, dy) * zoom;
  const stem =
    len > 6
      ? `<span class="grip-stem" style="left:${x * zoom}px;top:${y * zoom}px;width:${len}px;transform:rotate(${Math.atan2(dy, dx)}rad)"></span>`
      : "";
  return stem + dot(x + dx, y + dy, key, title);
}
function endGrip(x, y, cx, cy, key, title = "", sign = 1) {
  const dx = x - cx,
    dy = y - cy,
    len = Math.hypot(dx, dy);
  const gap = Math.max(0, 15 / zoom - len);
  return grip(x, y, gap * (len ? dx / len : sign), gap * (len ? dy / len : 0), key, title);
}
function tinyTarget(id, x, y, w, h) {
  if (Math.min(Math.abs(w), Math.abs(h)) * zoom >= 10) return "";
  return `<span class="grip-move" data-id="${esc(id)}" title="拖动移动，外侧圆点调整尺寸" style="left:${x * zoom}px;top:${y * zoom}px"></span>`;
}
let cleanView = false,
  individualHandles = false;
function previewSwitch() {
  cleanView = !cleanView;
  const el = $('[data-action="preview"]');
  el.setAttribute("aria-pressed", String(cleanView));
  el.title = cleanView ? "显示编辑框 (P)" : "隐藏编辑框，保留选择 (P)";
  el.innerHTML = ic(cleanView ? "hide" : "eye") + (cleanView ? "显示框" : "预览");
  handles();
}
function handles() {
  if (regionDraft) {
    if (regionDraft.points.length) regionPreview(regionDraft.points.at(-1));
    return;
  }
  if (cleanView) {
    $("#handles").innerHTML = "";
    return;
  }
  let out = "";
  const combined = !individualHandles && selected.length > 10;
  let l = Infinity,
    t = Infinity,
    r = -Infinity,
    bottom = -Infinity;
  const cache = artCache(selected);
  for (const id of selected) {
    const o = rec.get(id);
    if (!o || (o.val.hide && o.kind !== "axis")) continue;
    let b = hitBox(id, cache),
      v = o.val;
    if (["axis", "plot", "matrix"].includes(o.kind)) {
      b = { ...plot, x: plot.x + paper.left, y: plot.y + paper.top };
      out +=
        dot(b.x + b.w, b.y + b.h, "both") +
        dot(b.x + b.w, b.y + b.h / 2, "w") +
        dot(b.x + b.w / 2, b.y + b.h, "h") +
        dot(b.x, b.y, "origin");
    }
    if (o.kind==="legend" && selected.length===1) out+=legendHandle(o);
    if (o.kind==="plot" || o.kind==="axis") out+=partitionHandles(o);
    if (o.kind === "space" && !v.lock && selected.length === 1) {
      out += spaceHandles(o);
      continue;
    }
    if (!b) continue;
    if (combined) {
      l = Math.min(l, b.x);
      t = Math.min(t, b.y);
      r = Math.max(r, b.x + b.w);
      bottom = Math.max(bottom, b.y + b.h);
      continue;
    }
    if (o.node && !v.lock && selected.length === 1) {
      out += nodeHandles(o);
      continue;
    }
    if (o.kind === "region" && !v.lock && selected.length === 1) {
      out += regionHandles(o);
      continue;
    }
    if (o.kind === "shape" && !v.lock && selected.length === 1) {
      const point = (u, t, key) => {
        let angle = (v.angle * Math.PI) / 180,
          sc = (v.scale || 100) / 100;
        return dot(
          paper.left + v.x + (v.dx || 0) + sc * (u * Math.cos(angle) - t * Math.sin(angle)),
          paper.top + v.y + (v.dy || 0) + sc * (u * Math.sin(angle) + t * Math.cos(angle)),
          key,
        );
      };
      if (["arrow", "line"].includes(v.kind)) out += pinHandles(o);
      else if (v.kind === "path") v.points.forEach(([u, t], i) => (out += point(u, t, "node" + i)));
      else {
        const sc = (v.scale || 100) / 100;
        const [u, t] = turnVector(sc * v.w * 0.5, sc * v.h * 0.5, v.angle || 0);
        const cx = paper.left + v.x + (v.dx || 0) + u,
          cy = paper.top + v.y + (v.dy || 0) + t;
        out +=
          tinyTarget(o.id, cx, cy, v.w * sc, v.h * sc) +
          endGrip(cx + u, cy + t, cx, cy, "shape", "拖动改变尺寸");
      }
    }
    out += `<span class="outline" style="left:${b.x * zoom - 3}px;top:${b.y * zoom - 3}px;width:${b.w * zoom + 6}px;height:${b.h * zoom + 6}px"></span>`;
  }
  if (combined && Number.isFinite(l)) {
    out +=
      '<span class="outline aggregate" style="left:' +
      (l * zoom - 4) +
      "px;top:" +
      (t * zoom - 4) +
      "px;width:" +
      ((r - l) * zoom + 8) +
      "px;height:" +
      ((bottom - t) * zoom + 8) +
      'px"></span>';
  }
  $("#handles").innerHTML = out;
}
function pick(id, multi = false, deferPanel = false, fromScope = false) {
  dismissCandidate();
  if (pendingPin) {
    if (id) return pinPointer(id);
    return cancelPin();
  }
  paintSelection = null;
  if (selected.at(-1) !== id) activeVertex = 0;
  if (id) loadPoint(id);
  if (!id || !rec.has(id)) selected = [];
  else if (multi) selected = selected.includes(id) ? selected.filter((s) => s !== id) : [...selected, id];
  else selected = [id];
  if (!fromScope) scopeOrigin=selected.length===1?selected[0]:null;
  const obj=rec.get(selected.at(-1));
  tab = selected.length>1?"props":obj?.id==="scale"?"scale":
    ["axis","plot","grid"].includes(obj?.kind)?"axes":obj?.id==="paper"?"page":"props";
  focusChar = -1;
  handles();
  tree();
  if (id && selected.includes(id)) locateInTree(id);
  inspector();
  if (id && !deferPanel) cuePanel();
}
function lockPosition(id, val) {
  const o = rec.get(id);
  if (val && o?.kind === "text" && o.leaderInfo && (o.val.avoid || o.val.avoidPoints || o.val.avoidLines))
    put(id, { dx: o.val.dx || 0, dy: o.val.dy || 0 });
  put(id, { lock: val });
  return true;
}
function setProp(id, key, val) {
  if (key === "lock" && id !== "multi") return lockPosition(id, val);
  if (id === "plot" && ["lockAspect", "aspectMode", "aspectRatio"].includes(key))
    return changeAspect(key, val);
  if (id === "heatSize" || (id === "plot" && ["w", "h"].includes(key))) {
    resizePlot(key, id === "heatSize" ? (val * heatBase[key]) / 100 : val);
    return true;
  }
  if (
    id === "paper" &&
    !paper.fixedSize &&
    (["width", "height"].includes(key) || (key === "fixedSize" && val))
  ) {
    put("paper", {
      width: paper.width,
      height: paper.height,
      left: paper.left,
      top: paper.top,
      fixedSize: true,
    });
  }
  if (id === "plot" && key === "expand" && val && paper.fixedSize) put("paper", { fixedSize: false });
  if (id === "char") {
    const o = rec.get(selected.at(-1)),
      ch = copy(o.val.chars || {});
    ch[focusChar] = { ...ch[focusChar], [key]: val };
    put(o.id, { chars: ch });
    return true;
  }
  if (id === "multi") {
    if (multiPaintChange(key, val)) return true;
    for (const s of selected) {
      const o = rec.get(s);
      if (key === "size" && (o.kind !== "text" || fitsToBox(o.val))) continue;
      if (key==="sizeGuard" && val && new Set(selected.map(k=>dimensionGuard(rec.get(k).val))).size>1)
        put(s,{guardAxis:"both"});
      if (key==="guardAxis") {
        if (val) put(s,{sizeGuard:true,guardAxis:val});
        continue;
      }
      if (key === "angle" && o.mark === "text" && o.val.orient === "autoX") put(s, { orient: "fixed" });
      if (key === "headUnits") {
        setProp(s, key, val);
        continue;
      }
      if (key === "color" && !("color" in o.val)) continue;
      if (key === "opacity" && o.kind === "group") put(s, { alpha: val });
      else put(s, { [key]: val });
    }
    return true;
  }
  const o = rec.get(id);
  if (!o) return false;
  if (o.kind==="space" && ["innerPx","outerPx"].includes(key)) return ringSize(o,key,val);
  if (o.kind==="band" && key==="sizePx") return setPanelPixels(o,val);
  if (o.kind==="rollup") return rollupSetting(o,key,val);
  if (o.kind==="legend" && key==="autoFit") toggleLegendFlow(o,val);
  if (o.kind==="legend" && key.startsWith("count")) return populationSetting(o,key,val);
  if (o.node && (key==="dx" || key==="dy")) return motionInput(o,key,val);
  if (o.kind==="axis" && key==="syncCross" && !val && o.sync?.master &&
      rec.get(axisRef(o.sync.master)).key!==o.key) put(id,{syncAxis:""});
  if (o.kind === "axis" && linkedKey(o,key) !== id) return setProp(linkedKey(o,key),key,val);
  if (o.kind === "bundle" && key === "tint" && val && E[id]?.paintValues == null) {
    const counts = paintCounts(o.val.members.map((s) => rec.get(s)).filter(Boolean));
    put(id, { ...paintDefaults(id), paintText: !counts.fill, paintEdge: counts.mapped ? "mapped" : "off", tint: true });
    return true;
  }
  if (key === "areaRule") {
    const {current}=areaLayerName(o);
    const choices=[...closedNodes().keys()].filter(k=>k.startsWith(current+"."));
    const k=choices.includes(o.val.areaTarget) ? o.val.areaTarget : choices[0];
    if (!k || !o.containment) return false;
    const rules={...o.val.areaRules};
    if (val) rules[k]=val;
    else delete rules[k];
    setAreaRules(o,rules);
    return true;
  }
  if (key==="ownerLayer") {
    if (val && ownerCycle(o.spec.id,val)) return false;
    put(id,{ownerLayer:val,ownerKey:"id",ownerMatch:"id",ownerOther:"",ownerPolicy:"any"});
    return true;
  }
  if ((key==="vertexHide" && val==="whole" && ownerCycle(o.spec.id,o.val.vertexLayer)) ||
      (key==="vertexLayer" && o.val.vertexHide==="whole" && ownerCycle(o.spec.id,val))) {
    if (editing) editing.reason="该图层已跟随当前路径显隐。请先解除反向跟随。";
    return false;
  }
  if (key==="vertexHide" && val==="whole" && o.val.fragmentBy==null && o.spec?.encode.bundle)
    put(id,{fragmentBy:o.spec.encode.bundle});
  if (key === "vertexLayer") return bindVertexLayer(o,val);
  if (key === "vertexRef") return setVertexRef(o,val);
  if (key === "headUnits") {
    const width = Math.max(0.01, o.val.thick || 1),
      previous = o.val.head ?? 6;
    const head = val === "px" ? clamp(previous * width, 0.1, 120) : clamp(previous / width, 0.1, 30);
    put(id, { headUnits: val, head: round(head) });
    return true;
  }
  if (key === "fromRef" || key === "toRef") {
    const mode = key.slice(0, -3) + "Anchor";
    if (val && o.val[mode] === "source") put(id, { [mode]: "center" });
  }
  if (key === "pinFrom" || key === "pinTo") return false;
  if (o.kind==="axis" && key==="compactBy") {
    put(id,{compactBy:val,compactAlso:[]});
    return true;
  }
  if(key==="rowPitch"&&o.stack){
    const ratio=pitchRatio(o);
    if(!ratio)return false;
    resizePlot("h",val/ratio);
    return true;
  }
  if(o.noteAnchor&&["edgeX","edgeY"].includes(key)){
    const i=key==="edgeX"?0:1;
    const gap=o.noteAnchor[i]-noteAnchor(o.noteAnchor,{[key]:val})[i];
    put(id,{[key]:val,["edgeGap"+key.at(-1)]:round(gap)});
    return true;
  }
  if (o.kind==="axis" && key.startsWith("includeSlot_")) {
    const also=new Set(o.val.compactAlso||[]), source=key.slice(12);
    if (val) also.add(source); else also.delete(source);
    put(id,{compactAlso:[...also]});
    return true;
  }
  if (o.discrete && Object.hasOwn(categoryDefaults, key)) return changeDiscrete(o, key, val);
  if (key === "angle" && o.mark === "text" && o.val.orient === "autoX") put(id, { orient: "fixed" });
  const issue = checkAxisEdit(o, key, val);
  if (issue) {
    if (editing) editing.reason = issue;
    return false;
  }
  if (key === "hide" && canBundle(o)) return toggleVisibility(id, val);
  if (key === "name" && !String(val).trim()) return false;
  if (o.kind === "dataGroup" && key === "parent" && val && !allowedParent(o, rec.get("g." + val)))
    return false;
  if (o.kind === "space" && ["divisions", "spokes", "digits"].includes(key)) val = Math.round(val);
  if ((colorGuide(o)||numericKeyGuide(o)) && key === "tickValues") return choosePins(id, val);
  if (o.kind === "region") return updateRegion(o, key, val);
  if ((o.liveLabel || o.val.bindText) && key === "text") return false;
  if (o.kind === "analysis") return setAnalysis(o, key, val);
  if (o.scope === "layer" && key.endsWith("Field")) {
    setChannel(o, key.slice(0, -5), val);
    return true;
  }
  if (
    (o.kind === "scale" || (o.spec?.encode.color && o.scope === "layer")) &&
    /^(stop|colorMin|colorMax|min$|max$|mid$)/.test(key)
  )
    return rampEdit(o, key, val);
  if (o.scope === "layer" && !validChannelChange(o, key, val)) return false;
  if ((o.kind === "axis" && o.hor) || ["cols", "anno"].includes(id)) {
    if (key === "angle") put(id, { autoAngle: false });
    if (key === "autoAngle" && !val) put(id, { angle: o.val.angle });
  }
  let next = { ...o.val, [key]: val };
  if (
    (o.kind === "axis" || o.kind === "scale") &&
    (next.min >= next.max || (o.kind === "scale" && (next.min >= next.mid || next.mid >= next.max)))
  )
    return false;
  if (key === "thick" && val > 0 && o.kind === "shape" && o.val.stroke === "none")
    put(id, { stroke: safeColor(o.val.stroke) });
  put(id, { [key]: val });
  if (key === "text") {
    delete E[id].chars;
    focusChar = -1;
  }
  return true;
}
let editing = null,
  drawTimer;
function inputEvent(e) {
  const el = e.target;
  if (el.dataset.searchMember) return filterMembers(el);
  if (!el.dataset.prop) return;
  const { target: id, prop: key } = el.dataset;
  if (id==="multi") el.closest(".row")?.classList.remove("mixed");
  if (!editing) editing = { before: snapshot(), artwork: currentArtwork, id, key, el };
  let val = el.type === "checkbox" ? el.checked : el.value;
  if (["number", "range"].includes(el.type)) {
    if (val === "" || !Number.isFinite(+val) || +val < +el.min || +val > +el.max) return;
    val = el.step === "1" ? Math.round(+val) : +val;
  }
  if (el.classList.contains("hex") && !/^#[a-f0-9]{6}$/i.test(val)) return;
  if (key === "direction") val = +val;
  editing.reason = "";
  if (!setProp(id, key, val)) {
    el.classList.add("invalid");
    return;
  }
  el.classList.remove("invalid");
  for (const peer of $$('[data-prop="' + key + '"]'))
    if (peer !== el && peer.dataset.target === id) peer.value = val;
  if (!drawTimer)
    drawTimer = requestAnimationFrame(() => {
      drawTimer = 0;
      draw();
    });
}
// A number/text field commits on blur, between pointerdown and click.
// Replacing the panel or tree then swallows the user's next click and Tab.
// Finish the model transaction now and refresh the controls after the gesture.
let panePress=null, panePending=false;
function settleInspector() {
  if (!panePending || editing || panePress) return;
  const el=document.activeElement;
  if (el.closest("#fields") && el.matches("select,input[type=color],input[type=range],textarea")) return;
  const restore=el.closest("#fields") && el.matches("input[data-prop]") ? {
    target:el.dataset.target,prop:el.dataset.prop,type:el.type,
    start:el.selectionStart,end:el.selectionEnd
  }:null;
  if (!restore && el.closest("#fields,#tree")) return;
  tree();
  inspector(true);
  if (!restore) return;
  const next=$$("#fields input[data-prop]").find(t=>t.dataset.target===restore.target &&
    t.dataset.prop===restore.prop && t.type===restore.type);
  if (!next || next.disabled) return;
  next.focus({preventScroll:true});
  if (restore.start!=null) next.setSelectionRange(restore.start,restore.end);
}
function watchTransfers() {
  document.addEventListener("pointerdown",e=>{
    if (editing || panePending) panePress=e.target.closest("#fields,#tree");
  },true);
  for (const type of ["pointerup","pointercancel"]) window.addEventListener(type,()=>{
    if (!panePress) return;
    panePress=null;
    if (panePending) requestAnimationFrame(settleInspector);
  },true);
  document.addEventListener("focusout",()=>{
    if (panePending) requestAnimationFrame(settleInspector);
  });
  window.addEventListener("blur",()=>{panePress=null;});
}
// Compare the rendered scene across a complete gesture, not adjacent slider
// events. No model scans or DOM serialization during drag.
function unchangedStyle(id,key) {
  const o = rec.get(id), v = o?.val;
  if (!o) return;
  if (o.kind === "space") {
    if (!v.grid && ["gridColor","gridWidth","gridOpacity","dash","divisions","spokes"].includes(key))
      return "当前坐标系未显示网格，打开「显示网格」后可查看。";
    if (!v.border && key.startsWith("border")) return "请开启「显示外框」查看边界样式。";
    if (!v.ticks && ["size","font","digits","tickAngle","tickGap","tickColor"].includes(key))
      return "请打开坐标系的刻度显示后查看文字设置。";
  }
  if (o.kind === "axis") {
    if (["gridColor","gridWidth","gridOpacity","dash"].includes(key) && !v.grid)
      return "已设置网格样式，请打开对应的网格线查看。";
    if (key.startsWith("minor") && key !== "minorCount" && !v.minorCount)
      return "每段次刻度为 0，调大数量后可查看次刻度和辅助网格。";
    if (key === "minorOpacity" && !(v.minorGrid && v.grid))
      return "请同时打开网格线和辅助网格查看不透明度。";
    if (key === "categoryGap" && !v.breaks?.length)
      return "请先填写分组断点，额外组距只加在相邻组之间。";
    if (key === "titleGap" && v.fitTitle !== false)
      return "自动避让会保留标题与刻度的最小间距，请检查标题和避让设置。";
  }
  if (["series","group"].includes(o.kind)) {
    if (f.type === "bar" && !v.dots && ["point","marker","jitter","dotColor","dotEdge","dotBorder"].includes(key))
      return "散点已关闭，开启「显示散点」即可查看。";
    if (f.type === "bar" && !v.error && ["errColor","errWidth","cap"].includes(key))
      return "开启「显示误差线」后，含多个观测值的柱子会显示误差线。";
    if (f.type === "umap" && !v.labels && ["size","labelColor","font","bold","italic","spacing"].includes(key))
      return "开启「分群标签」即可查看标签样式。";
    if (f.type === "line" && !v.band && key === "bandAlpha") return "开启「显示区间带」即可查看透明度。";
  }
  if (o.kind === "matrix" && !v.nums && ["precision","size","font","color","bold","italic","spacing"].includes(key))
    return "已设置数值样式，开启「显示数值」即可查看。";
  if (key === "leaderMin" && v.leader) return "引线起显距离是阈值，移动文字跨过该距离时引线才会切换。";
  if (o.kind === "legend" && key === "rowGap") return "行间距在图例换行时生效。";
  if (!["color","stroke","thick","border","opacity","alpha","size","font","bold","italic","angle","marker","point","gap","dash","span","heightSpan","length","r","cap","inset","dx","dy","precision","digits","boxScaleX","boxScaleY"].includes(key)) return;
  if (v.hide || o.blocked) return "该对象已隐藏，显示后可查看样式。";
  if (fitsToBox(v) && v.boxFit === "contain" && key.startsWith("boxScale"))
    return "文字等比适配时，较紧的一边限制文字大小，请试调另一边。";
  if (o.scope && o.scope !== "item") {
    const title = scopeOverrides(o)[key];
    if (title && styleDescendants(o).some(child => E[child]?.[key] != null))
      return "画面未变化。可在「更多设置 → 单独修改的样式」中恢复“" + title + "”跟随。";
    return "当前图形未变化，请检查显隐、数据映射和尺寸限制。";
  }
}
function finishEdit(e) {
  if (!editing) return;
  const el = editing.el;
  const invalid = el.classList.contains("invalid");
  const incomplete =
    el.validity?.badInput ||
    el.validity?.rangeUnderflow ||
    el.validity?.rangeOverflow ||
    (el.type === "number" && el.value === "") ||
    (el.classList.contains("hex") && !/^#[a-f0-9]{6}$/i.test(el.value));
  if (invalid || incomplete || editing.cancelled) f.edits = E = JSON.parse(editing.before);
  if (invalid && !editing.cancelled)
    notify(
      editing.reason
        ? editing.reason
        : editing.id.startsWith("R.")
          ? "请检查范围、顶点或名称，边线不能相交"
          : editing.id.startsWith("calc.")
            ? "下分位数需小于上分位数"
            : editing.id === "scale" || /^(stop|color)/.test(editing.key)
              ? "色阶节点需位于上下限之间，且数值不能重复"
              : "请确保下限小于上限，使用对数时下限需大于零",
    );
  const reset = editing.cancelled || incomplete || invalid;
  const b = editing.before;
  const {artwork, id, key} = editing;
  const transfer=panePress || editing.tab;
  editing = null;
  if (drawTimer) {
    cancelAnimationFrame(drawTimer);
    drawTimer = 0;
  }
  const changed = remember(b);
  draw();
  if (changed && artwork === currentArtwork) {
    const hint = unchangedStyle(id,key);
    if (hint) notify(hint);
  }
  if (transfer) {
    panePending=true;
    if (panePress!==$("#tree")) tree();
    return;
  }
  tree();
  if (
    panePending || reset || rec.get(el.dataset.target)?.scope === "kind" ||
    (rec.get(el.dataset.target)?.kind === "dataLabels" && ["first","second"].includes(el.dataset.prop)) ||
    e?.target?.dataset.target === "multi" ||
    e?.target?.dataset.prop === "color" && (rec.get(el.dataset.target)?.kind==="cell" || rec.get(el.dataset.target)?.scope || ["bundle","dataGroup"].includes(rec.get(el.dataset.target)?.kind)) ||
    e?.target?.dataset.target?.startsWith("R.") ||
    e?.target?.dataset.target?.startsWith("A.") ||
    e?.target?.dataset.prop?.startsWith("count") ||
    (e?.target?.dataset.prop === "hide" && selected.some((id) => getMemberships(id).length > 0)) ||
    e?.target?.dataset.prop === "text" ||
    /(?:On|Field|Mode|Min|Max)$/.test(e?.target?.dataset.prop) ||
    (rec.get(e?.target?.dataset.target)?.scope === "item" && overrideNames[e?.target?.dataset.prop]) ||
    /^(stop|colorLo|colorHi|colorMin|colorMax|lo$|hi$|center$|mid$|min$|max$)/.test(
      e?.target?.dataset.prop,
    ) ||
    e?.target?.dataset.target?.startsWith("calc.") ||
    e?.target?.dataset.prop?.startsWith("includeSlot_") ||
    [
      "lock",
      "fixedSize", "expand",
      "splitMargins",
      "logConstant",
      "logBase",
      "avoidLines",
      "avoidPoints",
      "fromRef",
      "toRef",
      "fromAnchor",
      "toAnchor",
      "fixedPitch",
      "categoryOffset",
      "dash",
      "leaderDash",
      "borderDash",
      "alignMode",
      "followReverse",
      "axisScale",
      "route",
      "orient",
      "leader",
      "centerX",
      "centerY",
      "upright",
      "startMark",
      "endMark",
      "headUnits",
      "customTip",
      "lengthUnits",
      "parent",
      "inheritVisibility",
      "syncHide",
      "solo",
      "tint",
      "tickValues", "tickDisplay", "tickEnds", "tickClearance",
      "edgeX","edgeY","turnWithSpace","rotation","mirror","rowPitch","stackStep","valueSuffix","valuePrefix",
      "edgeMode", "areaLayer", "areaTarget", "areaRule", "areaMode", "areaGap", "areaFollow", "areaAvoid", "areaIgnoreHidden",
      "vertexLayer", "vertexRef", "vertexHide", "vertexMove", "fragmentBy",
      "ownerLayer", "ownerKey", "ownerMatch", "ownerOther", "ownerFree", "ownerPolicy",
      "syncAxis", "syncRange", "syncTicks", "syncDirection", "syncPadding",
      "sizeGuard", "guardAxis", "sizeLink", "nodeFit", "capRadius", "followSize", "follow", "hitMode", "compactBy", "compactEnabled", "compactLabels", "compactTies", "carryHide", "hide",
      "paintValues", "paintEdge", "paintText", "paintFill", "paintLine",
      "name",
      "xAxis",
      "yAxis",
      "lockAspect",
      "aspectMode",
      "aspectRatio", "weight", "syncCross", "unit",
      "autoFit","itemSpace","columns","thick","border","noFill","xFixedTotal","yFixedTotal","sizePx","xGap","yGap","innerPx","outerPx","zoom",
      "vertical",
      "colorOn",
      "radiusOn",
      "closed", "boxFit", "dots", "labels", "nums", "grid", "minorCount", "minorGrid",
    ].includes(e?.target?.dataset.prop) ||
    e?.target?.classList.contains("invalid") ||
    e?.target?.validity?.badInput ||
    e?.target?.validity?.rangeUnderflow ||
    e?.target?.validity?.rangeOverflow ||
    e?.target?.value === "" ||
    (e?.target?.classList.contains("hex") && !/^#[a-f0-9]{6}$/i.test(e.target.value))
  )
    inspector(true);
  else updateQuickStates();
}
function coords(e) {
  const b = $("#sheet").getBoundingClientRect();
  return { x: (e.clientX - b.left) / zoom, y: (e.clientY - b.top) / zoom };
}
function startDrag(e) {
  dismissCandidate();
  if (e.button === 2) return;
  // Blurring an editor can replace the current SVG. Remember the actual hit.
  const inSheet=$("#sheet").contains(e.target), inArt=$("#art").contains(e.target);
  const id=clickTarget(e), handle=e.target.dataset.handle;
  if (document.activeElement?.matches("input,select")) document.activeElement.blur();
  const p=coords(e);
  const d = {
    ...p,
    handle,
    sx: e.clientX,
    sy: e.clientY,
    before: snapshot(),
    zoom,
    original: copy(E),
    origPlot: { ...plot },
  };
  if (mode === "pan" || e.button === 1) {
    drag = { ...d, pan: true, left: $("#viewport").scrollLeft, top: $("#viewport").scrollTop };
    e.preventDefault();
    return;
  }
  if (!inSheet) {
    if (!regionDraft) pick();
    return;
  }
  e.preventDefault();
  if (regionDraft) return regionPointerDown(e);
  if (pendingPin) return pinPointer(id);
  if (mode !== "select") {
    drag = { ...d, add: mode };
    return;
  }
  if (e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey) return startCycle(e, d);
  if (!handle) {
    if (e.shiftKey || e.ctrlKey || e.metaKey) {
      pick(id, true);
      return;
    }
    d.clicked=id;
    if (inArt) d.near=pointerHits(e);
    // Drag from any part of a selected container. A click without motion
    // still selects the child, even when it represents a different object.
    if (!selected.includes(id)) {
      const hit = e.target.closest("[data-id]");
      if (id && hit?.dataset.id === id && hasMovingAncestor(hit)) d.solo = id;
      else pick(id, false, true);
    } else if (id && selected.length > 1) d.solo = id;
    if (!id) {
      drag = { ...d, box: true };
      return;
    }
  }
  if (handle==="legendGap") {
    const {space,stacked}=rec.get("legend").spacing;
    d.legendGap=space;
    d.legendStacked=stacked;
  }
  if (handle?.startsWith("space"))
    d.spaceOrigin = plus(rec.get(selected.at(-1)).space.origin, [paper.left, paper.top]);
  if (handle?.startsWith("layout")) d.nodeBox = rec.get(selected.at(-1)).box;
  if (handle?.startsWith("region")) {
    activeVertex = +handle.slice(6);
    inspector(true);
  }
  d.ids = movementTargets();
  d.orig = copy(rec.get(selected.at(-1))?.val || {});
  if (handle || id) drag = d;
}
function movable(id) {
  const o = rec.get(id);
  if (!o?.move || o.val.lock) return false;
  const follows = s => selected.includes(s) && rec.get(s)?.move && !rec.get(s).val.lock;
  // A line with only one pinned endpoint still has a free end to move.
  if (o.kind === "text" && (o.val.follow || o.pins || o.tagTarget) && o.refs?.some(follows)) return false;
  return !o.areaOwners?.every(follows);
}
function hasMovingAncestor(el, moving) {
  for (let p = el?.parentElement; p?.ownerSVGElement; p = p.parentElement) {
    const id = p.dataset.id;
    if (id && (moving ? moving.has(id) : selected.includes(id) && movable(id))) return true;
  }
  return false;
}
function movementTargets() {
  // SVG transforms propagate through the rendered hierarchy. Keep the full
  // selection for styling, but apply motion only to its outermost movers.
  // Style ownership and ID prefixes do not imply spatial containment.
  const ids = selected.filter(movable);
  if (selected.length < 2 || !ids.length) return ids;
  const moving = new Set(ids);
  // When a locked container is included in the marquee, leave its contents
  // together. An explicitly selected child alone remains independently editable.
  for (const id of selected) {
    const o = rec.get(id);
    if (o?.move && o.val.lock) moving.add(id);
  }
  const cache = artCache(ids);
  return ids.filter(id => !hasMovingAncestor(cache ? cache.get(id) : artEl(id), moving));
}
function movementPlan(ids) {
  const items = ids.map(id => rec.get(id));
  const headerShift = rec.get("plot")?.headerShift;
  const headers = headerShift ? items.filter(o => o.id==="title" || o.id==="sub") : [];
  const bounds = [[-Infinity,Infinity],[-Infinity,Infinity]];
  for (const o of items) o.motionBounds?.forEach(([min,max],i) => {
    bounds[i][0] = Math.max(bounds[i][0], min);
    bounds[i][1] = Math.min(bounds[i][1], max);
  });
  return {
    items, nodes: motionStart(ids),
    headerShift, headers, bounds,
    regions: items.filter(o => o.kind === "region"),
    redraw: (headers.length > 0 && items.length > 1) ||
      items.some(o => o.node || o.kind === "region" || o.vector),
  };
}
// Some unselected nodes move indirectly via a constrained edge. A label
// inside several contours inherits their mean displacement, even when only
// one contour was dragged. Use the solver's actual motion for both cases.
function inheritedMotion(o, nodes) {
  if (!nodes || o.kind !== "text") return [0,0];
  const owners = o.areaOwners || ((o.val.follow || o.tagTarget || o.pins) && o.refs);
  if (!owners?.length) return [0,0];
  const delta = [0,0];
  for (const id of owners) {
    const p = nodes.at.get(id);
    if (!p) continue;
    delta[0] += (p.x-p.base[0])/owners.length;
    delta[1] += (p.y-p.base[1])/owners.length;
  }
  return delta;
}
// One transaction per pointer sample, keyboard step or alignment command.
// Always use the geometry at gesture start, including computed offsets.
function applyMovement(plan, motion, pointer=false) {
  const { items, nodes, regions, headers } = plan;
  // Constrain a translation once for the entire selection. Alignment and
  // distribution instead supply an individual destination for each mover.
  const shift = Array.isArray(motion) && motion.map((d,i) => clamp(d,...plan.bounds[i]));
  const requested = id => shift || motion.get(id);
  // A header can push the entire plot down. Use only the residual movement
  // for plot-relative geometry. Independent placement anchors account for
  // this shift themselves when they are resolved in layout order.
  const lift = headers.length
    ? plan.headerShift(new Map(headers.map(o => [o.id,round((o.val.dy||0)+requested(o.id)[1])])))
    : 0;
  const delta = id => {
    const d = requested(id);
    if (!lift) return d;
    const o = rec.get(id);
    const onPlot = o.axes || rec.get(o.owner)?.kind === "axis" || o.tagTarget ||
      (o.pins && o.refs?.every(s => rec.get(s)?.axes));
    return onPlot && !o.placement ? [d[0],d[1]-lift] : d;
  };
  const prior = E;
  if (regions.length) f.edits = E = { ...E };
  for (const o of regions) {
    if (moveRegion(o, o.val, ...delta(o.id),false,pointer&&selected.length===1)) continue;
    f.edits = E = prior;
    if (!drag?.brushWarning) brushFailure("选区边界无效，已保留整组上次有效位置。");
    return false;
  }
  if (nodes) {
    const targets = new Map(nodes.moving.map(id => [id, plus(nodes.at.get(id).offset, delta(id))]));
    if (!commitMotion(nodes, targets)) {
      f.edits = E = prior;
      return false;
    }
  }
  const destinations = new Map();
  for (const o of items) {
    if (o.node || o.kind === "region") continue;
    const [dx,dy] = minus(delta(o.id), inheritedMotion(o,nodes));
    const x = round((o.val.dx || 0) + dx), y = round((o.val.dy || 0) + dy);
    put(o.id, { dx:x, dy:y });
    // A manual move of selected labels must not also widen their slots or
    // increase every row's pitch. Retain the pre-existing spacing allowance.
    if (items.length > 1 && o.flowItem && !o.val.flowOffset)
      put(o.id, { flowOffset:[o.val.dx || 0, o.val.dy || 0] });
    if (o.placement && (items.length > 1 || o.motionBounds))
      destinations.set(o.id, plus(o.placement,[x,y]));
  }
  plan.destinations = destinations;
  return true;
}
function moveSelection(ids, delta) {
  const before = snapshot(), plan = movementPlan(ids);
  if (!applyMovement(plan, delta)) return;
  render(true, plan.destinations);
  remember(before);
}
function moveDrag(e) {
  const d = drag;
  if (regionDraft && !d?.pan) return regionPreview(draftPoint(e));
  if (!d) return;
  const mx = e.clientX - d.sx,
    my = e.clientY - d.sy;
  if (Math.hypot(mx, my) < 3 && !d.moved) return;
  d.moved = true;
  if (d.pan) {
    $("#viewport").scrollLeft = d.left - mx;
    $("#viewport").scrollTop = d.top - my;
    return;
  }
  d.brushWarning="";
  d.motionWarning="";
  let dx = round(mx / d.zoom),
    dy = round(my / d.zoom),
    handle = d.handle;
  if (d.add || d.box) {
    $("#handles").innerHTML =
      `<div class="outline new" style="left:${(d.x + Math.min(0, dx)) * zoom}px;top:${(d.y + Math.min(0, dy)) * zoom}px;width:${Math.abs(mx)}px;height:${Math.abs(my)}px"></div>`;
    return;
  }
  if (handle) {
    const o = d.orig,
      id = selected.at(-1);
    if (handle === "pinFrom" || handle === "pinTo") pinDrag(rec.get(id), d, dx, dy);
    else if (handle==="legendGap") dragLegendGap(d,dx,dy);
    else if (handle.startsWith("split-") || handle.startsWith("interval-")) dragPartition(d,dx,dy);
    else if (handle.startsWith("space")) dragSpace(rec.get(id), d, dx, dy, e.shiftKey);
    else if (handle.startsWith("layout")) dragNode(rec.get(id), d, dx, dy, e.shiftKey);
    else if (handle.startsWith("region")) {
      d.invalid = !moveRegion(rec.get(id), o, dx, dy, handle,true);
    } else if (handle === "shape" || handle.startsWith("node")) {
      let a = (-o.angle * Math.PI) / 180,
        sc = (o.scale || 100) / 100,
        u = (dx * Math.cos(a) - dy * Math.sin(a)) / sc,
        t = (dx * Math.sin(a) + dy * Math.cos(a)) / sc;
      if (handle === "shape") {
        const l = ["arrow", "line"].includes(o.kind);
        put(id, {
          w: round(l ? o.w + u : Math.max(1, o.w + u)),
          h: round(l ? o.h + t : Math.max(1, o.h + t)),
        });
      } else {
        const pts = copy(o.points),
          i = +handle.slice(4);
        pts[i] = [round(pts[i][0] + u), round(pts[i][1] + t)];
        put(id, { points: pts });
      }
    } else {
      let p = d.origPlot;
      if (handle === "origin") put("plot", { x: round(p.x + dx), y: round(p.y + dy) });
      if (handle === "both" && (p.lockAspect || e.shiftKey)) {
        const ratio = (p.w * dx + p.h * dy) / (p.w * p.w + p.h * p.h);
        resizePlot("w", p.w * (1 + ratio), p, e.shiftKey);
      } else {
        if (["both", "w"].includes(handle)) resizePlot("w", p.w + dx, p, e.shiftKey);
        if (["both", "h"].includes(handle)) resizePlot("h", p.h + dy, p, e.shiftKey);
      }
    }
  } else {
    d.plan ??= movementPlan(d.ids);
    if (!applyMovement(d.plan, [dx,dy],true)) return;
    if (d.plan.redraw) return draw(d.plan.destinations);
    const cache = artCache(d.ids);
    for (const o of d.plan.items) {
      const id = o.id, {dx:xx,dy:yy} = E[id];
      const el = cache ? cache.get(id) : artEl(id);
      if (el) el.setAttribute("transform", "translate(" + xx + " " + yy + ")");
      if (o.val.leader) {
        const lead = $('#art [data-lead="' + id + '"]');
        if (lead) dragLeader(o, lead, xx, yy);
      }
    }
  }
  if (handle) draw();
  else handles();
}
function endDrag(e) {
  const d = drag;
  if (regionDraft && !d?.pan) {
    if (regionDraft.shape === "rect" && e.button === 0) finishRegion(draftPoint(e));
    return;
  }
  if (!d) return;
  drag = null;
  if (d.pan) return;
  if (d.hits && !d.moved) return cycleHits(d.hits);
  if (d.solo && !d.moved) return pick(d.solo);
  if (d.box) {
    if (!d.moved) {
      tab="page";
      inspector();
      cuePanel("color","paper");
      suggestCandidates(d);
      return;
    }
    const p = coords(e);
    if (d.moved)
      selected = [...rec.values()]
        .filter((o) => {
          if (!o.move || o.val.hide) return false;
          const b = hitBox(o.id);
          if (!b) return false;
          let u = b.x + b.w / 2,
            t = b.y + b.h / 2;
          return (d.x - u) * (p.x - u) <= 0 && (d.y - t) * (p.y - t) <= 0;
        })
        .map((o) => o.id);
    handles();
    tree();
    inspector();
    if (selected.length) cuePanel();
    return;
  }
  if (d.add) {
    let k = d.add,
      p = coords(e),
      l = ["arrow", "line"].includes(k);
    let w = d.moved ? p.x - d.x : 105,
      h = d.moved ? p.y - d.y : l ? -48 : 56;
    let x = d.x,
      y = d.y;
    if (!l) {
      x += Math.min(0, w);
      y += Math.min(0, h);
      w = Math.max(5, Math.abs(w));
      h = Math.max(5, Math.abs(h));
    }
    let s = {
      kind: k,
      id: "user" + uid(),
      name: tools[k].split(" ")[0],
      x: round(x - paper.left),
      y: round(y - paper.top),
      w: round(w),
      h: round(h),
      color: l || k === "text" ? ink : "#b7c9fc",
      stroke: "#465ac4",
      thick: 2,
    };
    if (k === "text") Object.assign(s, { text: "新文字", size: 20 });
    if (k === "path")
      Object.assign(s, {
        points: [
          [0, h],
          [w * 0.25, 0],
          [w * 0.65, h * 0.55],
          [w, 0],
        ],
        closed: false,
      });
    (E.additions ??= []).push(s);
    if (E.order) E.order.push(s.id);
    selected = [s.id];
    scopeOrigin=s.id;
    tab = "props";
    focusChar = -1;
    setMode("select");
  }
  if (d.motionWarning) notify(d.motionWarning);
  if (d.brushWarning) notify(d.brushWarning);
  else if (d.invalid) notify("边线相交或面积为零，已保留上次有效范围");
  if (d.moved || d.add) {
    render(!d.add, d.plan?.destinations);
    remember(d.before);
    if (d.add) cuePanel();
    if (d.add === "text") focusText();
  } else if (d.clicked) {cuePanel();suggestCandidates(d);}
  else if (d.handle==="w" || d.handle==="h") {
    const id=rec.has("matrix")?"heatSize":"plot";
    if (!$("#fields [data-target="+id+"][data-prop="+d.handle+"]")) pick("plot",false,true);
    cuePanel(d.handle,id);
  }
}
function cancel() {
  if (pendingPin) return cancelPin();
  if (regionDraft) return cancelRegion();
  if (drag) {
    f.edits = E = drag.original;
    drag = null;
    render();
  } else pick();
  setMode("select");
}
function focusText() {
  const el = $('#fields [data-prop="text"]');
  if (el) markSetting(el,true);
}
function align(a) {
  const isX = a.endsWith("x"),
    center = (b) => (isX ? b.x + b.w / 2 : b.y + b.h / 2);
  const places = movementTargets()
    .filter((s) => hitBox(s))
    .map((s) => [s, center(hitBox(s))])
    .sort((a, b) => a[1] - b[1]);
  const n = places.length;
  if (n<2) return notify("请选择至少两个可移动对象");
  const min=places[0][1],max=places[n-1][1];
  const changes=new Map(places.map(([s,v],i)=>{
    const delta=(a.startsWith("align") ? (min+max)/2 : min+i*(max-min)/(n-1))-v;
    return [s,isX ? [delta,0] : [0,delta]];
  }));
  moveSelection([...changes.keys()], changes);
}

function popup(title, body) {
  const modal = $("#modal");
  modal.innerHTML = `<div class="modalTitle"><strong>${esc(title)}</strong>${tool("close", "关闭")}</div><div class="modalBody">${body}</div>`;
  if (!modal.open) modal.showModal();
}
function serialize(doc) {
  return JSON.stringify(doc).replaceAll("<", "\\u003c");
}
function download(name, data, type) {
  const blob = data instanceof Blob ? data : new Blob([data], { type });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 20000);
}
function saveHtml(single) {
  project.active = active;
  const data = single ? { version: 1, name: f.name, figures: [f], active: 0 } : project;
  if (Object.keys(panelPrefs.pins).length) data.sidePreferences=panelPrefs;
  else delete data.sidePreferences;
  const file = INIT.replace(
    /(<script id="project" type="application\/json">)[\s\S]*?(<\/script>)/,
    (_, a, b) => a + serialize(data) + b,
  );
  download((single ? f.name : project.name || f.name) + "_可编辑.html", file, "text/html;charset=utf-8");
  if (!single) {
    markProjectSaved();
    status();
  }
  notify("已请求下载可编辑副本，保留数据和修改。");
}
function exportSvg() {
  const svg = $("#art svg").cloneNode(true);
  for (const key of ["data-id", "data-grid", "data-outline", "data-spot"])
    svg.querySelectorAll("[" + key + "]").forEach((el) => el.removeAttribute(key));
  svg.querySelectorAll("[data-lead]").forEach((el) => {
    if (el.getAttribute("opacity") === "0") el.remove();
    else el.removeAttribute("data-lead");
  });
  svg.querySelectorAll('[stroke="transparent"],[fill="transparent"]').forEach((el) => el.remove());
  return expandBuffers(svg,rec.get("paper").clouds);
}
async function exportImage(action) {
  const svg = exportSvg();
  if (action === "svg") {
    download(f.name + ".svg", svg, "image/svg+xml");
    return;
  }
  const factor = Number($("#ratio").value);
  if (paper.width * paper.height * factor * factor > 64000000) return notify("请降低 PNG 倍率或缩小纸张");
  const img = new Image(),
    url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
  try {
    img.src = url;
    await img.decode();
    const c = document.createElement("canvas");
    c.width = paper.width * factor;
    c.height = paper.height * factor;
    c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
    const blob = await new Promise((res) => c.toBlob(res, "image/png"));
    if (!blob) throw Error("编码失败");
    download(f.name + "_" + factor + "x.png", blob);
  } catch {
    notify("PNG 生成失败，请降低倍率后重试");
  } finally {
    URL.revokeObjectURL(url);
  }
}
function action(a) {
  const o=panelObject(), id=o?.id, v=o?.val;
  if (a === "albumStyle") return openAlbumStyle(o);
  if (a === "syncColor") return syncGroupColor(o);
  if (a === "panelChoose") return chooseShortcuts();
  if (a === "pointDisplay") {
    preciseDisplay=!preciseDisplay;
    render();
    return;
  }
  if (a === "arrange") return openArrangement();
  if (a === "impact") return previewImpact();
  if (a === "find") return openFinder();
  if (a === "relations") return relationOverview();
  if (a === "importTable") return openImport();
  if (a === "reviewData") return openDataReview();
  if (a === "clearLegendText") return act(()=>{for (const id of o.overrides||[]) delete E[id].text;});
  if (a.startsWith("rollup-")) return rollupAction(a);
  if (a.startsWith("restorePair-")) return act(()=>{delete E[a.slice(12)];});
  if (a.startsWith("showSlots-")) {
    const target = a.slice(10);
    return revealSetting({ id: target, target, prop: "compactBy" });
  }
  if (a === "bindText") return bindingDialog(o);
  if (a === "detachText") return detachBinding(o);
  if ((a === "resetTextBox" || a === "resetMultiTextBox") && o)
    return act(() => {
      for (const id of a === "resetTextBox" ? [o.id] : selected)
        if (E[id]) for (const k of boxKeys) delete E[id][k];
    });
  if (a === "releaseLabels") return releaseLabelPositions(o);
  if (a.startsWith("pin")) return pinAction(a, o);
  if (a.startsWith("bundle")) return bundleAction(a, o);
  if (
    ["addAxisX", "addAxisY", "removeAxis"].includes(a) ||
    a.startsWith("band") ||
    a.startsWith("resetBands-")
  )
    return axisAction(a, o);
  if (a.startsWith("brush-")) return brushAction(a,o);
  if (a.startsWith("region")) return regionAction(a, o);
  if (a === "cancelDrawing") return cancelRegion();
  if (a.startsWith("channel") || a.startsWith("release-")) return channelAction(a, o);
  if (a.startsWith("keepTick-") || a === "clearGuideTicks") return toggleGuideTick(o, a);
  if (a.startsWith("ramp")) return rampAction(a, o?.kind==="guide"?rec.get(o.owner):o);
  if (a.startsWith("tag")) return tagAction(a, o);
  if (a === "preview") return previewSwitch();
  if (a === "individualHandles") {
    if (cleanView) previewSwitch();
    individualHandles = !individualHandles;
    handles();
    inspector(true);
    return;
  }
  if ((a === "orderCategories" || a === "orderBlocks") && o) return editOrder(o, a === "orderBlocks");
  if (a === "categoryCenter" || a === "categoryReset") return discreteAction(a, o);
  if ((a === "editTicks" || a === "autoTicks") && o?.kind === "axis") return tickAction(a, o);
  if (a === "queryOpen") return queryDialog(o);
  if (a === "queryRelated" && o?.kind === "region") return applySelection(o.relatedIds);
  if (a === "queryRegion" && o?.kind === "region")
    return applySelection(o.members.map((m) => "M." + o.region.layer + "." + m));
  if (a.startsWith("multi")) return multiAction(a);
  if (a === "resetRing") return act(()=>{if(E[id]) delete E[id].ringHole;});
  if (a === "spaceReset")
    return act(() => {
      if (E[id]) for (const key of ["zoom", "rotation", "dx", "dy", "mirror","ringHole"]) delete E[id][key];
    });
  if (a === "restoreCenter")
    return act(() => {
      if (E[id]) {
        delete E[id].centerX;
        delete E[id].centerY;
      }
    });
  if (a.startsWith("resetCalc-"))
    return act(() => {
      delete E["calc." + a.slice(10)];
    });
  if (a === "resetGeometry" || a === "resetAnchors")
    return act(() => {
      const keys =
        a === "resetGeometry"
          ? ["span", "heightSpan", "angle", "point", "inset","areaWidth"]
          : [
              "fromX",
              "fromY",
              "toX",
              "toY",
              "smooth",
              "bendX",
              "bendY",
              "fromRef",
              "toRef",
              "fromAnchor",
              "toAnchor",
              "fromU",
              "fromV",
              "toU",
              "toV",
              "fromGap",
              "toGap",
            ];
      if (E[id]) for (const k of keys) delete E[id][k];
    });
  if (a === "resetNodes")
    return act(() => {
      const nodes=[...rec.values()].filter(r=>r.node && r.spec===o.spec && !r.val.lock);
      const targets=new Map(nodes.map(r=>[r.id,[r.def.dx||0,r.def.dy||0]]));
      if (!commitMotion(motionStart([...targets.keys()]),targets)) return;
      for (const r of nodes) if (E[r.id]) {
        delete E[r.id].dx;
        delete E[r.id].dy;
        delete E[r.id].motionBasis;
        if (!Object.keys(E[r.id]).length) delete E[r.id];
      }
    });
  if (["copyStyle", "applyStyle", "saveStyle", "loadStyle", "chooseStyle"].includes(a))
    return swatchAction(a, o);
  if (a === "captureAreas" || a === "clearAreas") return changeAreas(o,a === "clearAreas");
  if (a==="inheritMotion" || a.startsWith("clearMotion-")) return motionAction(a,o);
  if (a === "matchVertices") return act(()=>bindVertexLayer(o,o.val.vertexLayer));
  if (["layerFront", "layerBack"].includes(a)) return layerAction(a, o);
  if (a === "undo" || a === "redo") return undo(a === "redo");
  if (["minus", "actual", "plus", "fit"].includes(a)) {
    fit = a === "fit";
    zoom = a === "actual" ? 1 : clamp(zoom * (a === "plus" ? 1.2 : 1 / 1.2), 0.08, 5);
    autosize();
    return;
  }
  if (a === "left" || a === "right") {
    const main = $("main");
    if (innerWidth < 850) {
      const k = a === "left" ? "mobileLeft" : "mobileRight";
      main.classList.remove(a === "left" ? "mobileRight" : "mobileLeft");
      main.classList.toggle(k);
    } else {
      main.classList.toggle("no" + a);
      // The next click must use the resized paper, even before ResizeObserver runs.
      autosize();
    }
    return;
  }
  if (a === "close") return $("#modal").close();
  if (a === "help") return quickGuide();
  if (a === "derived") {
    const params = Object.fromEntries(f.transforms.map((t) => [t.id, rec.get(calcId(t)).val]));
    const data = Object.fromEntries(f.layers.map((l) => [l.data, rec.get("L." + l.id).rows]));
    return download(f.name + "_computed.json", serialize({ params, data }), "application/json");
  }
  if (a === "info") return openRecords();
  if (a === "source") {
    const { edits, ...source } = f;
    return download(
      f.name + "_source.json",
      serialize({ version: 1, name: f.name, figures: [source] }),
      "application/json",
    );
  }
  if (a === "json") {
    project.active = active;
    return download("FigureStudio.json", serialize(project), "application/json");
  }
  if (a === "save") return saveHtml(false);
  if (a === "reviewLayout") return showLayoutReview();
  if (a === "export")
    return popup(
      "导出当前图",
      `<p>${esc(f.name)}　${paper.width} × ${paper.height} px</p>${exportCheckLine()}<div class="exportRow">${button("svg", "矢量 SVG", "export") + button("print", "打印 / PDF", "export")}</div><div class="exportRow"><select id="ratio" aria-label="PNG 倍率">${[1, 2, 3, 4, 6].map((n) => `<option value="${n}" ${n === 3 ? "selected" : ""}>${n}×　${paper.width * n} × ${paper.height * n}</option>`).join("")}</select>${button("png", "下载 PNG", "export")}</div><hr>${button("single", "仅保存本图为可编辑 HTML", "save")}<small>可编辑文件包含本图数据。上方「保存可编辑版」会保存整个图集。</small>`,
    );
  if (a === "svg" || a === "png") return exportImage(a);
  if (a === "single") return saveHtml(true);
  if (a === "print") {
    $("#modal").close();
    window.print();
    return;
  }
  if (a === "compare") return compareFigure();
  if (a === "resetall") return confirmRestore();
  if (a === "confirmedreset" || a === "cleanOverrides") return restoreFigure(a === "cleanOverrides");
  if (a === "uniform") return act(uniformType);
  if (a === "smaller" || a === "larger") return act(() => shiftTypography(a === "larger" ? 1 : -1));
  if (a === "fitpaper") return fitVisiblePage();
  if (a === "recolor") return paletteDialog(o);
  if (a === "swap") return;
  if (a === "flip") {
    let s = rec.get("scale").val;
    return act(() => put("scale", { hi: s.lo, lo: s.hi }));
  }
  if (a === "autoGap")
    return act(() => {
      if (E.series) delete E.series.groupGap;
    });
  if (a === "centerBars")
    return act(() => {
      if (E.series) delete E.series.axisGap;
    });
  if (a === "frameOriginal" || a === "frameSquare") return aspectPreset(a === "frameOriginal");
  if (a === "reviewMargins") return reviewMargins();
  if (a === "layerMargins") return reviewMargins(o.id);
  if (a === "heatReset")
    return act(() => {
      if (E.plot) {
        delete E.plot.w;
        delete E.plot.h;
        delete E.plot.aspectRatio;
      }
    });
  if (a === "resetaxis") {
    const axis = o?.kind === "axis" ? id : "axisy";
    return act(() => {
      if (E[axis])
        for (const k of [
          "min",
          "max",
          "step",
          "reverse",
          "startPad",
          "endPad",
          "axisScale",
          "logBase",
          "logStep",
          "logConstant",
          "majorTicks",
          "alignMode",
          "mainAnchor",
          "axisAnchor",
          "syncAxis", "syncRange", "syncTicks", "syncDirection", "syncPadding", "syncCross", "fitAlign",
          "followReverse",
        ])
          delete E[axis][k];
      const sizeKey = rec.get(axis).hor ? "w" : "h";
      if (plot.lockAspect) resizePlot(sizeKey, rec.get("plot").def[sizeKey]);
      else if (E.plot) delete E.plot[sizeKey];
    });
  }
  if (!o) return;
  if (a === "reset")
    return act(() => {
      if (o.node && (o.val.dx!==o.def.dx || o.val.dy!==o.def.dy) &&
          !commitMotion(motionStart([id]),new Map([[id,[o.def.dx||0,o.def.dy||0]]]))) return;
      if (o.kind==="region") unlinkBrush([o.region.id]);
      if (o.kind === "grid") {
        if (E[o.axis])
          for (const key of ["grid", "gridColor", "gridWidth", "gridOpacity", "dash"]) delete E[o.axis][key];
      } else delete E[id];
    });
  if (a === "resetpos")
    return act(() => {
      if (o.node && !commitMotion(motionStart([id]),new Map([[id,[o.def.dx||0,o.def.dy||0]]]))) return;
      if (E[id]) {
        delete E[id].dx;
        delete E[id].dy;
        delete E[id].motionBasis;
      }
    });
  if (a === "inheritText") return resetTextFaces([id]);
  if (a === "inheritMultiText") return resetTextFaces(selected);
  if (a === "resetchar")
    return act(() => {
      if (E[id]?.chars) delete E[id].chars[focusChar];
    });
  if (a.startsWith("align") || a.startsWith("distribute")) return align(a);
  if (a === "morepoint")
    return act(() => {
      let nodes = v.points.flatMap(([x, y], i, pts) => {
        let next = pts[i + 1] || (v.closed ? pts[0] : null);
        return next
          ? [
              [x, y],
              [(x + next[0]) / 2, (y + next[1]) / 2],
            ]
          : [[x, y]];
      });
      put(id, { points: nodes });
    });
  if (a === "delete")
    return act(() => {
      for (const s of selected) {
        const r = rec.get(s);
        if (r.custom) {
          releaseFollowers(s);
          for (const b of getMemberships(s)) {
            if (b.userBundle) {
              const item = E.addedBundles.find((u) => u.id === b.token);
              item.members = item.members.filter((m) => m !== s);
            }
            put(b.id, { members: (E[b.id]?.members || b.val.members).filter((m) => m !== s) });
          }
          E.additions = E.additions.filter((t) => t.id !== s);
          delete E[s];
        } else if ((r.tree || r.scope || r.tagTarget) && !["plot", "series", "matrix"].includes(r.kind))
          toggleVisibility(s, true);
      }
      selected = [];
    });
  if (a === "duplicate")
    return act(() => {
      const ids = [];
      for (const s of selected) {
        const r = rec.get(s);
        if (!r.vector) continue;
        const item = {
          ...copy(r.val),
          id: "user" + uid(),
          dx: (r.val.dx || 0) + 15,
          dy: (r.val.dy || 0) + 15,
        };
        (E.additions ??= []).push(item);
        if (E.order) E.order.push(item.id);
        ids.push(item.id);
      }
      if (ids.length) selected = ids;
    });
  if (a === "front" || a === "back")
    return act(() => {
      const ids = [...rec.values()].filter((r) => r.vector).map((r) => r.id);
      const others = ids.filter((s) => !selected.includes(s)),
        selves = ids.filter((s) => selected.includes(s));
      E.order = a === "front" ? [...others, ...selves] : [...selves, ...others];
    });
}
mount();
setupPanels();
setupFileDrop();
switchFigure(active);
const openObject = openAt.get("object");
loadPoint(openObject);
if (openObject && rec.has(openObject)) {
  const property = openAt.get("prop");
  // Open a specific panel control without executing it or changing the figure.
  if (property && /^[a-zA-Z][a-zA-Z0-9_-]{0,79}$/.test(property))
    revealSetting({ id:openObject, target:openObject, prop:property });
  else pick(openObject);
}
$("#gallery .thumb.active")?.scrollIntoView({ block: "nearest", inline: "nearest" });
new ResizeObserver(autosize).observe($("#viewport"));
watchScopes();
watchTransfers();
watchNearby();
$("#fields").addEventListener("input", inputEvent);
$("#fields").addEventListener("change", finishEdit);
$("#fields").addEventListener("focusout", (e) => {
  if (editing?.el === e.target) finishEdit(e);
});
$("#fields").addEventListener("change", (e) => {
  if (e.target.hasAttribute("data-path-index")) {
    activePathVertex = +e.target.value;
    return inspector(true);
  }
  if (e.target.hasAttribute("data-region-columns")) return narrowRegionOptions(e.target);
  if (e.target.hasAttribute("data-row-pick")) return jumpRows(e.target);
  if (e.target.hasAttribute("data-related-pick")) return jumpRelated(e.target);
  if (e.target.hasAttribute("data-join") && e.target.value) joinSelection(e.target.value);
  if (e.target.hasAttribute("data-region-vertex")) {
    activeVertex = +e.target.value;
    inspector(true);
  }
  if (e.target.hasAttribute("data-member") && e.target.value) pick(e.target.value);
});
$("#viewport").addEventListener("pointerdown", startDrag);
$("#viewport").addEventListener("contextmenu", hitMenu);
window.addEventListener("pointermove", moveDrag);
window.addEventListener("pointerup", endDrag);
window.addEventListener("pointercancel", cancel);
$("#viewport").addEventListener("dblclick", (e) => {
  if (regionDraft) return finishRegion();
  const id = selected.at(-1),
    o = rec.get(id),
    k = e.target.dataset.handle;
  if (k?.startsWith("node") && o?.val.points.length > 2) {
    const points = copy(o.val.points);
    points.splice(+k.slice(4), 1);
    act(() => put(id, { points }));
  } else if (o?.liveLabel) pick(o.owner);
  else if (o?.val.bindText) bindingDialog(o);
  else if (o?.kind === "text") focusText();
});
$("#viewport").addEventListener(
  "wheel",
  (e) => {
    if (e.ctrlKey) {
      e.preventDefault();
      action(e.deltaY < 0 ? "plus" : "minus");
    }
  },
  { passive: false },
);
document.addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  const d = b.dataset;
  if (
    regionDraft &&
    !["regionFinish", "cancelDrawing", "plus", "minus", "fit", "actual", "left", "right"].includes(d.action)
  )
    cancelRegion();
  if (d.fig !== undefined) {
    $("main").classList.remove("mobileLeft", "mobileRight");
    switchFigure(+d.fig);
  }
  if (d.action) action(d.action);
  if (d.tool) setMode(d.tool);
  if (d.tab) {
    tab = d.tab;
    focusChar = -1;
    scopeOrigin=null;
    selected = tab==="axes"?[firstAxis()]:tab==="scale"?["scale"]:[];
    inspector();
    tree();
    handles();
    cuePanel();
  }
  if (d.contextGo) {
    pick(d.contextGo,false,true);
    return cuePanel(d.contextProp,d.contextGo);
  }
  if (d.mapGo) {
    pick(d.mapGo,false,true);
    return cueSection("map-"+d.mapKey);
  }
  if (d.enableEdge) return act(()=>setProp(d.enableEdge,d.widthKey,1));
  if (d.action==="resetLegendSpace") return act(()=>{if(E.legend)delete E.legend.itemSpace;});
  if (d.delta) return nudgeSelection(b);
  if (d.clearProp) return restoreOne(b);
  if (d.directSection) return cueSection(d.directSection);
  if (d.pattern !== undefined) patternEditor(b);
  if (d.bundlePick) selectBundle(d.bundlePick);
  if (d.detach) act(() => excludeMember(rec.get(selected.at(-1)), d.detach));
  if (d.pick && b.id==="axisNotice" && !pendingPin) {
    pick(d.pick,false,true);
    cuePanel("","",true);
  } else if (d.pick) pick(d.pick, e.shiftKey || e.ctrlKey, false, d.scopePick!==undefined);
  if (d.impact) return previewImpact(d.impact, !d.previewKey, d.previewKey || "hide");
  if (d.hide || d.lock) {
    let id = d.hide || d.lock,
      k = d.hide ? "hide" : "lock";
    act(() =>
      d.hide
        ? toggleVisibility(id, !(rec.get(id).val.hide || rec.get(id).blocked))
        : lockPosition(id, !rec.get(id).val[k]),
    );
  }
  if (d.palette !== undefined)
    act(() => f.groups.forEach((g, i) => put("g." + g.id, { color: palettes[d.palette][i % 6] })));
  if (d.char !== undefined) {
    focusChar = +d.char;
    inspector(true);
    cuePanel("color","char");
  }
});
window.addEventListener("keydown", (e) => {
  const k = e.key.toLowerCase(),
    ctrl = e.ctrlKey || e.metaKey;
  if ($("#modal").open) return;
  if (draftKey(e)) return;
  if (ctrl && k === "s") {
    e.preventDefault();
    document.activeElement.blur();
    action("save");
    return;
  }
  if (e.target.matches("input,select,textarea")) {
    if (editing?.el===e.target) {
      if (k==="escape") editing.cancelled=true;
      editing.tab=k==="tab";
    }
    if (e.key === "Enter" || k === "escape") e.target.blur();
    return;
  }
  if (k === "/" || (ctrl && k === "k")) {
    e.preventDefault();
    return openFinder();
  }
  if (k === "escape") return cancel();
  if (ctrl && ["z", "y", "d"].includes(k)) {
    e.preventDefault();
    action(k === "d" ? "duplicate" : k === "y" || e.shiftKey ? "redo" : "undo");
    return;
  }
  if (ctrl || e.altKey) return;
  if (k === "delete" || k === "backspace") {
    e.preventDefault();
    action("delete");
  }
  if (["h", "t", "v"].includes(k)) setMode({ h: "pan", t: "text", v: "select" }[k]);
  if (k === "p") action("preview");
  if (k.startsWith("arrow") && selected.length) {
    e.preventDefault();
    let x = (k === "arrowright") - (k === "arrowleft"),
      y = (k === "arrowdown") - (k === "arrowup"),
      s = e.shiftKey ? 10 : 1;
    moveSelection(movementTargets(), [s*x,s*y]);
  }
});
window.addEventListener("beforeunload", (e) => {
  if (dirty) {
    e.preventDefault();
    e.returnValue = "";
  }
});
