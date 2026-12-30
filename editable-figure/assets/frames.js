// Plot sizes have one shared implementation for inspector inputs, axis
// handles and percentage zoom. Data extents and paper zoom are independent.
function baseFrame() {
  return f.type === "heat"
    ? { ...heatBase }
    : { x: 100, y: 139, w: 715, h: 343, ...(f.type === "layers" ? f.frame : {}) };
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
  const gapX = Math.max(24, original.width - base.x - base.w);
  const gapY = Math.max(24, original.height - base.y - base.h);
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
      "<small>自动扩纸时包含未裁剪的文字层。固定纸张、图层裁剪和手动位置保留。</small>";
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
function fitLabelExtents() {
  const b=plot.outsideLabels;
  const pad=(overflow)=> overflow>0 && overflow<=4000 ? Math.ceil(overflow+14) : 0;
  const left=pad(-b.left-paper.left),top=pad(-b.top-paper.top);
  paper={...paper,left:paper.left+left,top:paper.top+top,
    width:paper.width+left+pad(b.right+paper.left-paper.width),
    height:paper.height+top+pad(b.bottom+paper.top-paper.height)};
}
