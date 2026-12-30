// A text box owns only presentation. Use real ink bounds rather than advance
// width or font line height. Keep editable SVG text instead of tracing paths.
const boxKeys = [
  "boxMode",
  "boxFit",
  "boxWidth",
  "boxHeight",
  "boxScaleX",
  "boxScaleY",
  "boxPad",
  "boxAlignY",
];
function inkBounds(v) {
  const size = Math.max(0.01, v.size || 15),
    k = 256 / size,
    text = String(v.text ?? "");
  const spacing = v.spacing || 0;
  let pen = 0,
    left = Infinity,
    right = -Infinity,
    top = Infinity,
    bottom = -Infinity;
  const run = (t, st = {}) => {
    const s = (st.size ?? size) * k,
      shift = st.shift || 0;
    measure.font =
      ((st.italic ?? v.italic) ? "italic " : "") +
      ((st.bold ?? v.bold) ? "700 " : "400 ") +
      s +
      "px " +
      (v.font || paper.font);
    const m = measure.measureText(t);
    left = Math.min(left, pen - m.actualBoundingBoxLeft / k);
    right = Math.max(right, pen + m.actualBoundingBoxRight / k);
    top = Math.min(top, -m.actualBoundingBoxAscent / k - shift);
    bottom = Math.max(bottom, m.actualBoundingBoxDescent / k - shift);
    pen += m.width / k + spacing;
  };
  if (v.chars || spacing) [...text].forEach((c, i) => run(c, v.chars?.[i]));
  else run(text);
  return { w: right - left, h: bottom - top, cx: (left + right) / 2, cy: (top + bottom) / 2 };
}
function canUseArea(o) {
  const e = o.spec?.encode;
  return !!(e && e.x2 != null && e.y2 != null && !o.spec.space);
}
function boxFrame(v, meta, anchor, other) {
  switch (v.boxMode) {
    case "area": {
      if (!canUseArea(meta) || !other) return;
      const b = boundsOf([anchor, other]);
      return { w: b.width, h: b.height, center: b.center };
    }
    case "node": {
      const n = meta.textNode;
      if (!n) return;
      const follow = v.follow !== false && v.followSize !== false;
      return {
        w: follow ? n.w : n.width,
        h: follow ? n.h : n.height,
        angle: v.follow !== false && v.followTurn !== false ? n.angle : 0,
        center: anchor,
      };
    }
    case "fixed":
      return { w: v.boxWidth ?? 128, h: v.boxHeight ?? 32, center: anchor };
  }
}
function fitTextBox(v, frame) {
  if (!frame) return;
  const pad = Math.max(0, v.boxPad ?? 0);
  const width = Math.max(0, (frame.w * (v.boxScaleX ?? 100)) / 100 - 2 * pad);
  const height = Math.max(0, (frame.h * (v.boxScaleY ?? 100)) / 100 - 2 * pad);
  const b = inkBounds(v);
  if (!width || !height || !(b.w > 0 && b.h > 0)) return { empty: true, width, height };
  let sx = width / b.w,
    sy = height / b.h;
  if (v.boxFit !== "stretch") sx = sy = Math.min(sx, sy, v.boxFit === "contain" ? Infinity : 1);
  const w = b.w * sx,
    h = b.h * sy;
  const ax = v.align === "start" ? -1 : v.align === "end" ? 1 : 0;
  const ay = v.boxAlignY === "top" ? -1 : v.boxAlignY === "bottom" ? 1 : 0;
  return {
    sx,
    sy,
    cx: b.cx,
    cy: b.cy,
    w,
    h,
    width,
    height,
    offset: [(ax * (width - w)) / 2, (ay * (height - h)) / 2],
  };
}
function boxMarkup(v, x, y, fit) {
  if (fit.empty) return "";
  const { sx, sy, cx, cy, offset } = fit;
  const body = textMarkup({ ...v, align: "start", angle: 0 }, 0, 0);
  // A transformed text run includes ascenders and descenders outside the ink.
  // Keep selection, hit testing and alignment confined to the visible box.
  return `<g transform="translate(${x} ${y}) rotate(${v.angle || 0}) translate(${offset[0]} ${offset[1]})"><rect data-fit-hit="" x="${-fit.w / 2}" y="${-fit.h / 2}" width="${fit.w}" height="${fit.h}" fill="transparent"/><g transform="scale(${sx} ${sy}) translate(${-cx} ${-cy})" text-rendering="geometricPrecision">${body}</g></g>`;
}
const fitsToBox = v => !!v.boxMode && v.boxMode !== "off" && ["stretch", "contain"].includes(v.boxFit);
const stretchesText = v => fitsToBox(v) && v.boxFit === "stretch";
function acceptsBox(o, mode) {
  if (o.layers) return o.layers.every(l => acceptsBox(l, mode));
  if (mode === "area") return canUseArea(o);
  if (mode === "node") return !!o.spec?.layout?.nodes;
  return !!o.scope || !!o.vector;
}
function boxPanel(o, targets = [o]) {
  const v = o.val,
    c = controls(o.id, v);
  const options = [["off", "按字号排版"]];
  if (targets.every((r) => acceptsBox(r, "area"))) options.push(["area", "数据区间"]);
  if (targets.every((r) => acceptsBox(r, "node"))) options.push(["node", "关联节点"]);
  options.push(["fixed", "固定宽高"]);
  const mode = v.boxMode || "off";
  const mixed = o.mixed?.has("boxMode") || targets.some((r) => (r.val.boxMode || "off") !== mode);
  let body = c.choice("boxMode", "文字框", options, "off");
  if (mixed)
    body = body
      .replace(" selected", "")
      .replace("<option", "<option disabled selected>多种设置</option><option");
  if (mode !== "off" && !mixed) {
    if (mode === "fixed")
      body +=
        c.num("boxWidth", "宽 px", 1, 3000, 0.5, 128, false) +
        c.num("boxHeight", "高 px", 1, 3000, 0.5, 32, false);
    body +=
      c.choice(
        "boxFit",
        "适配方式",
        [
          ["shrink", "放不下时缩小"],
          ["contain", "等比缩放"],
          ["stretch", "分别拉伸宽高"],
        ],
        "shrink",
      ) +
      c.num("boxScaleX", "占宽 %", 1, 220, 1, 100) +
      c.num("boxScaleY", "占高 %", 1, 220, 1, 100) +
      c.num("boxPad", "内边距 px", 0, 80, 0.25) +
      (stretchesText(v) ? "" : c.choice(
        "boxAlignY",
        "上下对齐",
        [
          ["middle", "居中"],
          ["top", "靠上"],
          ["bottom", "靠下"],
        ],
        "middle",
      )) +
      '<small data-fit-note="' +
      esc(o.id) +
      '"></small>' +
      "<small>" +
      (mode === "area"
        ? "宽高取自两组数据坐标，随轴长同步。"
        : mode === "node"
          ? "宽高跟随节点，位置由锚点和偏移控制。"
          : "宽高为画布像素。") +
      ((v.boxFit ?? "shrink") === "shrink" ? "字号为上限。" : "以框的大小为准，调占比可改变尺寸。") +
      (mode === "fixed" ? "" : "框内文字暂停自动避让。") +
      "</small>";
  } else if (!mixed) body += "<small>可给文字限定宽高，长标签只在放不下时缩小。</small>";
  if (targets.some((r) => boxKeys.some((k) => E[r.id]?.[k] != null)))
    body += button(o.id === "multi" ? "resetMultiTextBox" : "resetTextBox", "恢复文字框");
  return section("文字适配", body, mode !== "off", o.id === "multi" ? "multiTextFit" : "textFit");
}
function boxNotes() {
  for (const e of $$("[data-fit-note]")) {
    const q = rec.get(e.dataset.fitNote)?.boxFitInfo;
    e.textContent = !q
      ? ""
      : q.empty
        ? "当前内边距过大或没有可显示的文字。"
        : "实际字形 " + round(q.w) + " × " + round(q.h) + " px";
  }
}
