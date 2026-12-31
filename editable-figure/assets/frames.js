// Plot sizes have one shared implementation for inspector inputs, axis
// handles and percentage zoom. Data extents and paper zoom are independent.
function baseFrame() {
  return f.type === "heat"
    ? { ...heatBase }
    : { x: 100, y: 139, w: 715, h: 343, expand: f.type!=="vector", ...(f.type === "layers" ? f.frame : {}) };
}
function unitAspectAvailable() {
  return (
    f.type === "layers" &&
    !f.xLabels &&
    !f.yLabels &&
    f.xRange &&
    f.yRange &&
    ["x", "y"].every(
      (key) => (effectiveAxis(key).axisScale ?? "linear") === "linear",
    )
  );
}
function unitsAspect(ranges) {
  const gaps = {};
  const span = (key) => {
    const [min, max] = ranges[key] || f[key + "Range"];
    const a = effectiveAxis(key);
    const b = bandParts(key, a.band);
    gaps[key] = (plot[key + "Gap"] || 0) * (b.count - 1);
    return ((a.max ?? max) - (a.min ?? min)) / (1 - ((a.startPad || 0) + (a.endPad || 0)) / 100) / b.ratio;
  };
  const ratio = span("x") / span("y");
  return { ratio, gaps };
}
const minimumHeight = () => (f.type === "heat" ? 35 : 40);
function fitAspect(key, px, ratio, gaps = { x: 0, y: 0 }) {
  // Solve the ratio on data extents, not on the space taken by separators.
  // The effective gap is min(requested, 0.9 * length). The inverse below
  // is valid in both branches, including resizing from either dimension.
  const used = (length, g) => Math.max(length - g, length * 0.1);
  const full = (size, g) => Math.min(size + g, size * 10);
  const lo = Math.max(used(40, gaps.x), used(minimumHeight(), gaps.y) * ratio);
  const hi = Math.min(used(1800, gaps.x), used(1800, gaps.y) * ratio);
  if (!(ratio > 0) || lo > hi + 1e-9) return null;
  const width = clamp(key === "w" ? used(px, gaps.x) : used(px, gaps.y) * ratio, lo, hi);
  return {
    w: clamp(full(width, gaps.x), 40, 1800),
    h: clamp(full(width / ratio, gaps.y), minimumHeight(), 1800),
  };
}
function frameSize(ranges = {}) {
  const base = rec.get("plot").def;
  plot.aspectRatio ??= plot.w / plot.h;
  if (plot.lockAspect) {
    let ratio = plot.aspectRatio;
    if (unitAspectAvailable() && plot.aspectMode === "units") {
      plot.unitRule = unitsAspect(ranges);
      ratio = plot.unitRule.ratio;
    }
    const fit = fitAspect("w", plot.w, ratio, plot.unitRule?.gaps);
    if (fit) Object.assign(plot, fit);
    else plot.aspectWarning = true;
  }
  if (f.type === "layers") reserveOuterAxes();
  if (!plot.expand || f.type === "heat") return;
  const original = rec.get("paper").def;
  // Keep a compact sheet compact. A saved size below the default sheet
  // should not gain the missing width/height as extra blank space.
  const gapX = Math.max(0, Math.min(paper.width,original.width) - base.x - base.w);
  const gapY = Math.max(0, Math.min(paper.height,original.height) - base.y - base.h);
  paper = {
    ...paper,
    width: Math.max(paper.width, Math.ceil(paper.left + plot.x + plot.w + gapX - 0.00001)),
    height: Math.max(paper.height, Math.ceil(paper.top + plot.y + plot.h + gapY - 0.00001)),
  };
}
function resizePlot(key, px, start = plot, constrain = false) {
  const fixed = start.lockAspect && !start.aspectWarning;
  const aspect =
    fixed || constrain
      ? fitAspect(key, round(px), start.unitRule?.ratio ?? start.w / start.h, start.unitRule?.gaps)
      : null;
  const size = aspect || { [key]: clamp(round(px), key === "h" ? minimumHeight() : 40, 1800) };
  if (f.type === "heat") size.expand = E.plot?.expand ?? true;
  put("plot", size);
}
function changeAspect(key, val) {
  const size = { w: plot.w, h: plot.h };
  if (key === "lockAspect") {
    put("plot", { ...size, lockAspect: val, aspectRatio: plot.w / plot.h });
  } else if (key === "aspectMode") {
    put("plot", { ...size, aspectMode: val, aspectRatio: plot.w / plot.h });
  } else if (key === "aspectRatio") {
    if (!Number.isFinite(val) || val < 40 / 1800 || val > 1800 / minimumHeight()) return false;
    put("plot", { aspectRatio: val, lockAspect: true, aspectMode: "ratio", ...fitAspect("w", plot.w, val) });
  }
  return true;
}
function aspectPreset(original) {
  const b = baseFrame();
  act(() => changeAspect("aspectRatio", original ? b.w / b.h : 1));
}
function aspectControls(full = true) {
  const c = controls("plot", plot);
  let out = c.bool("lockAspect", "锁定宽高比", false);
  if (full && plot.lockAspect) {
    if (unitAspectAvailable())
      out += c.choice(
        "aspectMode",
        "保持比例",
        [
          ["ratio", "绘图区宽高"],
          ["units", "X、Y 单位等长"],
        ],
        "ratio",
      );
    if (plot.aspectMode !== "units" || !unitAspectAvailable()) {
      out += c.num("aspectRatio", "宽 ÷ 高", 40 / 1800, 1800 / minimumHeight(), "any", 1, false);
    }
    out +=
      '<div class="twobtn">' +
      button("frameOriginal", "原图比例") +
      button("frameSquare", "正方形") +
      "</div>";
  }
  out += '<small class="aspect-note"></small>';
  if (full && f.type !== "heat") out += c.bool("expand", "放大时自动扩展纸张");
  if (full && f.type==="layers" && plot.expand)
    out+=c.bool("expandLabels","容纳区外文字",true)+
      "<small>扩纸会给标题和图例留白。此选项还包括未裁剪的文字层，保留手动位置。</small>";
  return out;
}
function aspectNote() {
  for (const el of $$(".aspect-note")) {
    el.textContent = plot.aspectWarning
      ? "单位跨度差异超出轴长限制，暂时使用独立尺寸。"
      : round(plot.w) +
        " × " +
        round(plot.h) +
        " px　" +
        (plot.lockAspect ? "比例 " + Number((plot.w / plot.h).toFixed(4)) + " ∶ 1" : "可独立调整宽高");
    el.classList.toggle("warning", !!plot.aspectWarning);
  }
}
// Measure unclipped layer text in plot coordinates. Apply margins only once,
// after layout, so a label moving near a page edge does not alter the scale.
function extendForLabel(b) {
  const e=plot.outsideLabels ??= {left:Infinity,top:Infinity,right:-Infinity,bottom:-Infinity};
  for (const k of ["left","top"]) e[k]=Math.min(e[k],b[k]);
  for (const k of ["right","bottom"]) e[k]=Math.max(e[k],b[k]);
}
function fitFurniture(o,parent) {
  const v=o?.val;
  if (!plot.expand || paper.fixedSize || !v?.text || v.hide || v.opacity===0 ||
      parent?.hide || parent?.opacity===0) return;
  extendForLabel(labelPolygon(o.x+(v.dx||0)+(parent?.dx||0),o.y+(v.dy||0)+(parent?.dy||0),
    labelMetrics(v.text,v),{angle:v.angle||0,align:v.align||"middle"},Math.max(2,(v.halo||0)/2)));
}
function fitLabelExtents() {
  const b=plot.outsideLabels;
  const pad=(overflow)=> overflow>0 && overflow<=4000 ? Math.ceil(overflow+14) : 0;
  const left=pad(-b.left-paper.left),top=pad(-b.top-paper.top);
  paper={...paper,left:paper.left+left,top:paper.top+top,
    width:paper.width+left+pad(b.right+paper.left-paper.width),
    height:paper.height+top+pad(b.bottom+paper.top-paper.height)};
}

// Preserve the scale of a decorative layer around the selected edge. The
// original fields stay live, including both ends of rectangles and rules.
function marginAxes(spec, axes) {
  const edit=E["L."+spec.id];
  if (!edit || spec.space) return axes;
  let out=axes;
  for (const dir of ["X","Y"]) {
    const pin=edit["margin"+dir], axis=axes[dir];
    if (!pin || axis.discrete || !(axis.band.size>0)) continue;
    const scale=pin.size/axis.band.size;
    const rescale=(p,factor)=>{
      // Mixed label columns retain the data mapping for every interior row.
      if (pin.edge===-1 && p>=axis.band.lo && p<=axis.band.hi) return p;
      const anchor=pin.edge===-1 ? (p<axis.band.lo ? axis.band.lo : axis.band.hi) : axis.band.at(pin.edge);
      return anchor+(p-anchor)*factor;
    };
    const bind=(row,ch,bias)=>{
      const p=axis.bind(row,ch,bias);
      return ch?.frame!=null ? p : rescale(p,scale);
    };
    out={...out,[dir]:{...axis,bind,pos:(value,bias)=>rescale(axis.pos(value,bias),scale),
      invert:px=>axis.invert(rescale(px,1/scale))}};
  }
  return out;
}
function outsideSide(o,ch,axis,value) {
  if (axis.discrete || value==null || value?.frame!=null) return null;
  const side=n=>n<axis.v.min ? 0 : n>axis.v.max ? 1 : null;
  let s;
  if (Number.isFinite(value)) s=side(value);
  else {
    if (typeof value!=="string" || o.spec.layout || o.spec.stack || !o.rows.length) return null;
    s=side(o.rows[0][value]);
    if (s==null || !o.rows.every(row=>Number.isFinite(row[value]) && side(row[value])===s)) return null;
  }
  return s==null || !axis.v.reverse ? s : 1-s;
}
function pathSide(o,axis,dir) {
  const i=dir==="X"?0:1;
  let edge;
  for (const row of o.rows) for (const pair of field(row,o.spec.encode.points)) {
    const side=outsideSide(o,dir,axis,pair[i]);
    if (side==null || edge!=null && side!==edge) return null;
    edge=side;
  }
  return edge;
}
function marginChoices(objects) {
  const choices=[], panels=new Set(), symbols=new Map();
  for (const o of objects) {
    if (o.scope!=="layer" || o.spec.space || o.spec.stack ||
        o.spec.layout && !(o.mark==="text" && !o.spec.layout.to && o.val.fromAnchor==="source")) continue;
    const {X,Y}=o.axes;
    const hiddenPair=X.v.hide && Y.v.hide;
    const entry={o};
    for (const dir of ["X","Y"]) {
      const axis=o.axes[dir], key=dir.toLowerCase(), saved=E[o.id]?.["margin"+dir];
      if (saved) { entry[dir]=saved; continue; }
      if (axis.discrete || !(axis.band.size>0) || o.val.hide || o.val.clip || rec.get("K."+o.mark)?.val.hide) continue;
      if (o.mark==="path") {
        const edge=pathSide(o,axis,dir);
        if (edge!=null) entry[dir]={size:axis.band.size,edge};
        continue;
      }
      const cols=[key,key+"2"].filter(ch=>o.spec.encode[ch]!=null);
      const sides=cols.map(ch=>outsideSide(o,ch,axis,o.spec.encode[ch]));
      if (sides[0]!=null && sides.every(edge=>edge===sides[0]))
        entry[dir]={size:axis.band.size,edge:sides[0]};
      else if (o.mark==="text" && cols.length===1 && typeof o.spec.encode[key]==="string" &&
          o.rows.some(r=>outsideSide(o,key,axis,r[o.spec.encode[key]])!=null))
        entry[dir]={size:axis.band.size,edge:-1};
    }
    // A whole secondary panel laid out on two hidden axes needs one
    // vertical origin, even for its cells, rules and labels inside Y.
    if (hiddenPair && entry.X && entry.X.edge!==-1) {
      entry.panel=X.id+"/"+Y.id+"/"+entry.X.edge;
      if (o.mark==="rect") panels.add(entry.panel);
    }
    if (entry.Y && entry.Y.edge!==-1 && o.rows.length===1 && ["point","text"].includes(o.mark)) {
      entry.row=X.id+"/"+Y.id+"/"+field(o.rows[0],o.spec.encode.y);
      if (o.mark==="point" && o.spec.encode.x!=null && o.spec.encode.x?.frame==null) {
        const p=X.bind(o.rows[0],o.spec.encode.x);
        const row=symbols.get(entry.row) || {left:p,right:p};
        row.left=Math.min(row.left,p);
        row.right=Math.max(row.right,p);
        symbols.set(entry.row,row);
      }
    }
    if (entry.X || entry.Y) choices.push(entry);
  }
  for (const e of choices) {
    const {o}=e;
    if (symbols.has(e.row) && !E[o.id]?.marginX && !o.axes.X.discrete && o.axes.X.band.size>0 &&
        o.spec.encode.x!=null && o.spec.encode.x?.frame==null) {
      // A label can straddle the boundary even if its symbol is inside.
      const {left,right}=symbols.get(e.row), band=o.axes.X.band;
      e.X={size:band.size,edge:left+right>band.lo+band.hi ? 1 : 0};
    }
    if (panels.has(e.panel) && !o.val.clip && !E[o.id]?.marginY && o.spec.encode.y!=null &&
        o.spec.encode.y?.frame==null && o.spec.encode.y2?.frame==null && !o.axes.Y.discrete &&
        o.axes.Y.band.size>0) {
      e.Y={size:o.axes.Y.band.size,edge:1};
      e.sidePanel=true;
    }
  }
  return choices;
}
function reviewMargins(only) {
  const choices=marginChoices(rec.values()).filter(e=>!only || e.o.id===only);
  const hasPins=choices.some(e=>E[e.o.id]?.marginX || E[e.o.id]?.marginY);
  const rows=choices.map(({o,X,Y,sidePanel},i)=>{
    const cell=(dir,pin)=>{
      if (!pin) return "<span>—</span>";
      const edge=pin.edge===-1?"仅轴外":(dir==="X"?["左边","右边"]:["下边","上边"])[pin.edge];
      const saved=!!E[o.id]?.["margin"+dir];
      const checked=saved || !hasPins && (only || pin.edge!==-1);
      return '<label><input type="checkbox" data-margin="'+i+'" data-dir="'+dir+'" '+(checked?"checked":"")+'> '+
        edge+(saved?" · 已固定":"")+'</label>';
    };
    return '<div><span>'+esc(o.name)+'<small>'+esc(o.id)+(sidePanel?" · 侧栏整体":"")+
      '</small></span>'+cell("X",X)+cell("Y",Y)+'</div>';
  }).join("");
  popup("轴外排版", '<section id="marginReview"><p>勾选后以当前间距为准，改轴长时跟随所选边缘。取消勾选恢复随轴缩放。原表和手调偏移保留。</p>'+
    (rows ? '<p>请取消勾选真实数据。换轴、改量程或换表后请复核。隐藏双轴的侧栏可连同内部行列一起固定。</p>'+
      '<div class="marginRows"><div><b>图层</b><b>横向</b><b>纵向</b></div>'+rows+'</div>'+
      '<div class="checkActions"><button type="button" id="toggleMargins">全部取消</button>'+
      button("close","取消")+'<button type="button" id="applyMargins" class="primary">应用定位</button></div>' :
      '<p>没有可批量固定的轴外图层。此处只列出未裁剪、同一方向各端点均在轴外同一侧的普通图层及已固定项。</p>'+button("close","返回"))+'</section>');
  if (!rows) return;
  const inputs=$$("#marginReview [data-margin]"), toggle=$("#toggleMargins");
  const sync=()=>toggle.textContent=inputs.some(t=>t.checked)?"全部取消":"全部勾选";
  toggle.onclick=()=>{const checked=!inputs.some(t=>t.checked);for(const t of inputs)t.checked=checked;sync();};
  $("#marginReview").onchange=sync;
  sync();
  $("#applyMargins").onclick=()=>{
    $("#modal").close();
    act(()=>{
      for (const t of inputs) {
        const entry=choices[+t.dataset.margin], id=entry.o.id, dir=t.dataset.dir, prop="margin"+dir;
        if (t.checked) put(id,{[prop]:entry[dir]});
        else if (E[id]?.[prop]) {
          delete E[id][prop];
          if (!Object.keys(E[id]).length) delete E[id];
        }
      }
    });
  };
}
