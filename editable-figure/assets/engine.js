"use strict";
const $ = (s) => document.querySelector(s),
  $$ = (s) => [...document.querySelectorAll(s)];
const project = JSON.parse($("#project").textContent);
const INIT = "<!doctype html>\n" + document.documentElement.outerHTML;
const esc = (x) =>
  String(x ?? "").replace(
    /[&<>"']/g,
    (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[m],
  );
const clamp = (n, a, b) => Math.max(a, Math.min(b, n)),
  round = (n) => Math.round(n * 100) / 100;
const copy = (o) => structuredClone(o),
  avg = (v) => v.reduce((a, b) => a + b, 0) / v.length;
const sd = (a) =>
  a.length < 2 ? 0 : Math.sqrt(a.reduce((t, x) => t + (x - avg(a)) ** 2, 0) / (a.length - 1));
const uid = () => Math.random().toString(36).slice(2, 11);
const safeColor = (c) => (/^#[a-f0-9]{6}$/i.test(c) ? c : "#253147");
const face = 'Arial, "Microsoft YaHei", sans-serif',
  ink = "#24324b";
const openAt = new URLSearchParams(location.hash.slice(1));
const figNo = Number(openAt.get("fig"));
let active =
    Number.isInteger(figNo) && figNo > 0 && figNo <= project.figures.length
      ? figNo - 1
      : clamp(project.active || 0, 0, project.figures.length - 1),
  f,
  E,
  rec,
  paper,
  plot,
  selected = [],
  mode = "select",
  drag = null,
  zoom = 1,
  fit = true,
  mini = false,
  tab = "props",
  dirty = false,
  focusChar = -1;
const undoStacks = project.figures.map(() => []),
  redoStacks = project.figures.map(() => []);
const types = { bar: "柱状图", line: "折线图", heat: "热图", umap: "UMAP", vector: "矢量图" };
function activate(i) {
  active = i;
  f = project.figures[i];
  E = f.edits ??= {};
  selected = [];
  focusChar = -1;
  tab = f.type==="vector"?"page":"axes";
  scopeOrigin=null;
}
function snapshot() {
  return JSON.stringify(E);
}
function remember(before) {
  if (before === snapshot()) return;
  addUndo(active,before);
  detectChanges();
  status();
  return true;
}
function act(fn, refresh = true) {
  const b = snapshot();
  fn();
  if (f.type==="layers" && brushLinks().length) {
    const issue=brushAxisIssue();
    if (issue) {
      f.edits=E=JSON.parse(b);
      notify(issue);
    }
  }
  remember(b);
  if (refresh) render();
}
function undo(redo = false) {
  let [from, to] = redo ? [redoStacks[active], undoStacks[active]] : [undoStacks[active], redoStacks[active]];
  if (!from.length) return;
  if (from.at(-1)?.album) return undoAlbum(from.at(-1),redo);
  const entry = from.pop();
  // Ordinary edits stay compact. A table swap stores the previous immutable
  // model once, together with the overrides that belong to those records.
  if (typeof entry === "string") {
    to.push(snapshot());
    f.edits = E = JSON.parse(entry);
  } else {
    to.push(modelEntry());
    installModel(entry.model, JSON.parse(entry.edits));
  }
  detectChanges();
  render();
}
const put = (id, obj) => (E[id] = { ...E[id], ...obj });
function register(id, name, kind, def = {}, extra = {}) {
  const val = { ...def, ...E[id] };
  if (extra.node && extra.box && val.motionBasis) [val.dx,val.dy]=extra.box.offset;
  if (extra.liveLabel) val.text = def.text;
  else if (kind === "text" && E[id]?.bindText) bindTextValue(id, val);
  rec.set(id, { id, name, kind, def, val, tree: true, ...extra });
  if (extra.placement) placeMover(id, ...extra.placement);
  return val;
}
// Layout can advance a second object when the first moves. Re-express the
// requested paper position in the new local coordinates, once, in layout
// order. Only the ordinary dx/dy overrides survive the gesture.
function placeMover(id, x, y) {
  const o = rec.get(id);
  o.placement = [x, y];
  const target = rec.get("paper").destinations?.get(id);
  if (!target) return;
  const delta = { dx: round(target[0]-x), dy: round(target[1]-y) };
  Object.assign(o.val, delta);
  put(id, delta);
}
function obj(id, name, kind, def, draw, extra = {}) {
  const effects = extra.vector ? bundleEffects(id) : null;
  if (effects?.tint) applyBundlePaint(id, def.kind || kind, def);
  const v = register(id, name, kind, def, extra);
  if (effects) rec.get(id).blocked = !!effects.hiddenBy;
  const body = draw(v);
  if (v.hide || effects?.hiddenBy) return "";
  return `<g data-id="${esc(id)}" opacity="${(v.opacity ?? 1) * (effects?.alpha ?? 1)}" transform="translate(${v.dx || 0} ${v.dy || 0})">${body}</g>`;
}
function line(x, y, x2, y2, c, w = 1, dash = "") {
  return `<line x1="${x}" y1="${y}" x2="${x2}" y2="${y2}" stroke="${c}" stroke-width="${w}" stroke-dasharray="${dash || "none"}"/>`;
}
function rect(x, y, w, h, c, r = 0, stroke = "none", lw = 0) {
  return `<rect x="${x}" y="${y}" width="${Math.max(0, w)}" height="${Math.max(0, h)}" rx="${r}" fill="${c}" stroke="${stroke}" stroke-width="${lw}"/>`;
}
const circle = (x, y, r, c, stroke = "none", w = 0) =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}" stroke="${stroke}" stroke-width="${w}"/>`;
function path(d, c, stroke = "none", w = 0, dash = "") {
  return `<path d="${d}" fill="${c}" stroke="${stroke}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round" stroke-dasharray="${dash || "none"}"/>`;
}
function marker(x, y, r, c, t, edge = "none", lw = 0) {
  if (t === "square") return rect(x - r, y - r, 2 * r, 2 * r, c, 0, edge, lw);
  if (t === "diamond")
    return path(`M${x} ${y - r * 1.3}l${r} ${r * 1.3} -${r} ${r * 1.3} -${r} -${r * 1.3}Z`, c, edge, lw);
  if (t === "triangle") return path(`M${x} ${y - r * 1.25}l${r * 1.15} ${2.1 * r}h${-2.3 * r}Z`, c, edge, lw);
  return circle(x, y, r, c, edge, lw);
}
function textMarkup(v, x, y) {
  let chars = [...String(v.text)],
    body = esc(v.text);
  if (v.chars)
    body = chars
      .map((c, i) => {
        let s = v.chars[i];
        if (!s) return esc(c);
        return `<tspan fill="${s.color ?? v.color}" font-size="${s.size ?? v.size}" font-style="${s.italic == null ? "inherit" : s.italic ? "italic" : "normal"}" font-weight="${s.bold == null ? "inherit" : s.bold ? "bold" : "normal"}" baseline-shift="${s.shift || 0}">${esc(c)}</tspan>`;
      })
      .join("");
  return `<text x="${x}" y="${y}" fill="${v.color}" text-anchor="${v.align}" font-family="${esc(v.font || paper.font)}" font-weight="${v.bold ? "700" : "400"}" font-size="${v.size}" letter-spacing="${v.spacing || 0}" font-style="${v.italic ? "italic" : "normal"}" transform="rotate(${v.angle || 0} ${x} ${y})" paint-order="stroke" stroke="${v.halo ? paper.color : "none"}" stroke-width="${v.halo || 0}" stroke-linejoin="round" xml:space="preserve">${body}</text>`;
}
function label(id, name, text, x, y, size = 17, opt = {}, extra = {}) {
  const d = { text: String(text), size, color: paper.ink, angle: 0, align: "middle", ...opt };
  if (extra.vector && !extra.boxFitInfo) {
    const state = bindTextValue(id, { ...d, ...E[id] });
    if (state.boxMode === "fixed") extra.boxFitInfo = fitTextBox(state, boxFrame(state, extra, [x, y]));
  }
  return obj(
    id,
    name,
    "text",
    d,
    (v) => {
      const style = extra.drawStyle ? { ...v, ...extra.drawStyle } : v;
      return extra.boxFitInfo ? boxMarkup(style, x, y, extra.boxFitInfo) : textMarkup(style, x, y);
    },
    { move: true, x, y, ...extra },
  );
}
// Derived numbers can be styled or moved like any other label, but their
// content is always read from the source on redraw or reimport.
function valueLabel(id, name, value, x, y, style, owner, note, meta = {}) {
  const def = { ...textFace(style), color: style.color, align: style.align || "middle" };
  if (meta.valueBox) def.fitValue = !!style.fitValue;
  const state = { ...def, size: style.size, ...E[id], text: String(value) };
  const boxFitInfo =
    meta.valueBox && state.fitValue
      ? fitTextBox({ ...state, boxFit: "shrink", boxScaleX: 92, boxScaleY: 88 }, meta.valueBox)
      : null;
  return label(id, name, value, x, boxFitInfo ? y : y + state.size * 0.34, style.size, def, {
    owner,
    liveLabel: true,
    valueNote: note,
    tree: false,
    boxFitInfo,
    ...meta,
  });
}
function drawVector(s, custom = false, pins = null) {
  const { id, kind: k, name, x, y } = s;
  const def = vectorBase(s);
  if (k === "line" || k === "arrow" || k === "path") {
    def.endMark = s.endMark ?? (k === "arrow" ? "triangle" : "none");
    def.headUnits = s.headUnits ?? (k === "arrow" ? "px" : "stroke");
    def.head = s.head ?? (k === "arrow" ? 12 : 6);
    def.headWidth = s.headWidth ?? (k === "arrow" ? 96 : 90);
  }
  if (k === "text") return freeText(s, custom, pins);
  return obj(
    id,
    name,
    "shape",
    def,
    (v) => {
      if (pins?.refs.length && ["line", "arrow"].includes(k)) return freeStroke(v, pins);
      let { w, h, thick: t, stroke: e, color: c } = v,
        m = "";
      const a = v.noFill ? "none" : c;
      if (k === "ellipse")
        m = `<ellipse cx="${w / 2}" cy="${h / 2}" rx="${w / 2}" ry="${h / 2}" fill="${a}" stroke="${e}" stroke-width="${t}"/>`;
      if (k === "rect") m = rect(0, 0, w, h, a, v.r, e, t);
      if (k === "line" || k === "arrow")
        m = openStroke(
          [
            [0, 0],
            [w, h],
          ],
          v,
          true,
        );
      if (k === "path")
        m = v.closed
          ? path(pathCommands(v.points, v.smooth, true), a, e, t, v.dash)
          : openStroke(v.points, { ...v, color: e }, false, v.smooth);
      if (k === "lipid") {
        m =
          line(-w / 5, 0, -w / 5, h, e, t) +
          line(w / 5, 0, w / 5, h, e, t) +
          circle(0, 0, w / 2, c) +
          circle(0, h, w / 2, c);
      }
      if (k === "helix") {
        let p = "",
          q = "";
        for (let i = 0; i <= 80; i++) {
          let u = (i / 80) * w,
            b = h * 0.46 * Math.cos((i / 80) * Math.PI * 4);
          if (i % 4 === 0) m += line(u, h / 2 - b, u, h / 2 + b, "#ac93a0", 1.6);
          p += (i ? "L" : "M") + u + " " + (h / 2 - b);
          q += (i ? "L" : "M") + u + " " + (h / 2 + b);
        }
        m += path(p, "none", c, t) + path(q, "none", e, t);
      }
      return `<g transform="translate(${x} ${y}) rotate(${v.angle}) scale(${(v.scale || 100) / 100})">${m}</g>`;
    },
    { move: pins?.refs.length !== 2, custom, vector: true, x, y, pins, refs: pins?.refs },
  );
}
function scene(index, thumbnail = false, interactive = false, destinations = null) {
  mini = thumbnail;
  rec = new Map();
  paper = register(
    "paper",
    "画布",
    "paper",
    { width: 900, height: 580, top: 0, left: 0, color: "#ffffff", ink: ink, font: face, transparent: false },
    { tree: false },
  );
  rec.get("paper").batch=thumbnail || (interactive && !preciseDisplay);
  rec.get("paper").destinations = destinations;
  plot = register("plot", f.type === "heat" ? "横轴与纵轴" : "绘图区", "plot", baseFrame(), {
    tree: f.type !== "vector",
  });
  if (paper.fixedSize) plot.expand = false;
  if (f.type !== "layers") {
    frameSize();
    registerBundles();
  }
  // Reserve the heading before layout. Bound headings also read the resolved
  // axis/region values once the chart has been computed.
  const makeTitle = () => label("title", "主标题", f.title, 55, 57, 29, { align: "start", bold: true });
  const makeSub = () => f.subtitle
    ? label("sub", "副标题", currentCaption(), 56, 85, 16, { align: "start", color: "#6e788c" })
    : "";
  let title = makeTitle(), sub = makeSub();
  const chart =
    f.type === "vector"
      ? ""
      : f.type === "heat"
        ? heatChart()
        : f.type === "layers"
          ? layerChart(index)
          : standardChart();
  if (E.title?.bindText) title = makeTitle();
  if (E.sub?.bindText) sub = makeSub();
  const heading = rec.get("title").val;
  const accessibleTitle =
    !heading.hide && heading.opacity !== 0 && String(heading.text ?? "").trim() ? heading.text : "图形";
  const shapes = [...(f.shapes || []), ...(E.additions || [])];
  indexVectors(shapes);
  const labels = drawDataLabels();
  const ordering = E.order || shapes.map((s) => s.id);
  const vectors = shapes
    .sort((a, b) => ordering.indexOf(a.id) - ordering.indexOf(b.id))
    .map((s) => drawFree(s, !!E.additions?.some((c) => c.id === s.id)))
    .join("");
  if (f.type==="layers") relationNotices();
  if (plot.expand && !paper.fixedSize) {
    fitFurniture(rec.get("title"));
    fitFurniture(rec.get("sub"));
  }
  if (plot.outsideLabels) fitLabelExtents();
  return `<svg xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${esc(accessibleTitle)}" viewBox="0 0 ${paper.width} ${paper.height}" width="${paper.width}" height="${paper.height}">${paper.transparent ? "" : rect(0, 0, paper.width, paper.height, paper.color)}<g id="${mini ? "minicontent" + index : "content"}" transform="translate(${paper.left} ${paper.top})">${title}${sub}${chart}${labels}${vectors}</g></svg>`;
}
function thumbnail(i) {
  const cache = [f, E, rec, paper, plot, mini];
  f = project.figures[i];
  E = f.edits || {};
  let markup = scene(i, true).replaceAll("data-id=", "data-mini=");
  [f, E, rec, paper, plot, mini] = cache;
  return markup;
}
