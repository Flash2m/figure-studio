// Compute directions from the anchor at render time. Angle remains an editable
// offset. Automatic layout only changes the display, never a table coordinate.
const normalAngle = (d) => (((d % 360) + 540) % 360) - 180;
const unitAngle = ([x, y]) => (Math.atan2(y, x) * 180) / Math.PI;
function textRowAngles(plan, nodes) {
  const {
      spec,
      rows,
      axes: { X, Y },
    } = plan,
    enc = spec.encode;
  if (spec.mark !== "text") return null;
  const lines = new Map(),
    angles = new Map();
  for (const row of rows) {
    const { id, style, hidden } = rowAppearance(plan, row);
    const v = bindTextValue(id, { ...style, text: formattedLabel(id,style,spec,row,enc), ...E[id] });
    if (hidden || v.hide) continue;
    const link = bindLayout(spec, row, v, nodes);
    if (link.missing) continue;
    const p = noteAnchor(vertex(X, Y, row, enc),v);
    const base =
      v.boxMode === "area" && canUseArea({ spec }) ? boundsOf([p, vertex(X, Y, row, enc, true)]).center : p;
    const [x, y] = link.anchor ? link.anchor(base) : base;
    const key = Math.round((y+(plan.lv.spreadLabels ? v.dy||0 : 0)) * 10);
    if (!lines.has(key)) lines.set(key, []);
    lines.get(key).push({ id, v, x: x + (v.dx || 0) });
  }
  for (const line of lines.values()) {
    if (line.length>1 && plan.lv.spreadLabels && line.every(({id,v})=>
        v.align==="middle" && !v.angle && (!v.orient || v.orient==="fixed") &&
        !v.lock && !v.boxMode && E[id]?.dx==null && E[id]?.dy==null)) {
      plan.rowShifts ??= new Map();
      spreadRow(line,plan.rowShifts);
    }
    if (!line.some((q) => q.v.orient === "autoX")) continue;
    const items = line.sort((a, b) => a.x - b.x).map((it) => ({ ...it, ...paintedMetrics(it.v.text, it.v) }));
    const angle = horizontalAngle(
      items,
      items.reduce((m, q) => Math.max(m, q.v.size), 0),
    );
    for (const { id } of items) angles.set(id, angle);
  }
  return angles;
}

// Pack only colliding runs. Pool adjacent blocks around their mean ideal
// position, so even a middle collision can make room on either side.
function spreadRow(line,shifts) {
  const blocks=[];
  let cursor=0;
  for (const t of line.sort((a,b)=>a.x-b.x)) {
    const width=paintedMetrics(t.v.text,t.v).width;
    t.base=cursor+width/2;
    cursor+=width+6;
    let block={mean:t.x-t.base,count:1};
    while (blocks.length && blocks.at(-1).mean>block.mean) {
      const a=blocks.pop(), count=a.count+block.count;
      block={mean:(a.mean*a.count+block.mean*block.count)/count,count};
    }
    blocks.push(block);
  }
  let i=0;
  for (const block of blocks) for (let j=0;j<block.count;j++) {
    const t=line[i++];
    shifts.set(t.id,block.mean+t.base-t.x);
  }
}

function textDirection(anchor, row, enc, X, Y, v, autoAngle) {
  const center = X.space?.origin || [(X.band.lo + X.band.hi) / 2, (Y.band.lo + Y.band.hi) / 2];
  const pivot = [
    v.centerX != null ? X.pos(v.centerX) : center[0],
    v.centerY != null ? Y.pos(v.centerY) : center[1],
  ];
  const direction = minus(anchor, pivot);
  const radial = unitAngle(direction);
  const orient = v.orient || "fixed";
  let angle = orient === "autoX" ? (autoAngle ?? 0) : v.angle || 0,
    align = v.align;
  const around = orient === "radial" || orient === "tangent";
  const gap = around ? v.radialGap || 0 : 0;
  let offset = turnVector(gap, 0, radial);
  if (around) angle += radial + (orient === "tangent" ? 90 : 0);
  if (orient === "along") angle += unitAngle(minus(vertex(X, Y, row, enc, true), vertex(X, Y, row, enc)));
  angle = normalAngle(angle);
  if (orient !== "fixed" && v.upright !== false && Math.abs(angle) > 90.000001) {
    angle = normalAngle(angle + 180);
    align = align === "middle" ? align : align === "start" ? "end" : "start";
  }
  if (orient !== "fixed" && v.centerLine !== false)
    offset = plus(offset, turnVector(0, v.size * 0.34, angle));
  return { angle, align, offset, radial, around };
}
function labelPolygon(x, y, m, dir, margin) {
  const left = dir.align === "middle" ? -m.width / 2 : dir.align === "end" ? -m.width : 0;
  const a = left - margin,
    b = left + m.width + margin,
    top = -m.up - margin,
    bottom = m.down + margin;
  const points = [
    [a, top],
    [b, top],
    [b, bottom],
    [a, bottom],
  ].map((p) => plus([x, y], turnVector(...p, dir.angle)));
  const { center, width, height } = boundsOf(points);
  return {
    points,
    left: center[0] - width / 2,
    right: center[0] + width / 2,
    top: center[1] - height / 2,
    bottom: center[1] + height / 2,
    angle: dir.angle,
  };
}
function labelsTouch(a, b) {
  if (a.left >= b.right || a.right <= b.left || a.top >= b.bottom || a.bottom <= b.top) return false;
  if (!a.angle && !b.angle) return true;
  for (const angle of [a.angle, b.angle]) {
    const [c, s] = turnVector(1, 0, angle);
    for (const [u, v] of [
      [c, s],
      [-s, c],
    ]) {
      const proj = (box) => box.points.map(([x, y]) => x * u + y * v);
      const r = proj(a),
        t = proj(b);
      if (Math.max(...r) <= Math.min(...t) || Math.max(...t) <= Math.min(...r)) return false;
    }
  }
  return true;
}
function formattedLabel(id,base,spec,row,enc) {
  const value=summaryText(spec,row,enc);
  if(!Number.isFinite(field(row,enc.text)))return value;
  return (E[id]?.valuePrefix??base.valuePrefix??"")+value+(E[id]?.valueSuffix??base.valueSuffix??"");
}
function annotationLabel(id, name, row, enc, X, Y, base, meta, occupied) {
  if(Number.isFinite(field(row,enc.text)))meta.rawValue=field(row,enc.text);
  const def = { ...base, text: formattedLabel(id,base,meta.spec,row,enc) };
  const v = bindTextValue(id, { ...def, ...E[id] });
  const point=noteAnchor(vertex(X,Y,row,enc),v);
  meta.noteAnchor=point;
  const frame = boxFrame(v, meta, point, v.boxMode === "area" ? vertex(X, Y, row, enc, true) : null);
  const ref = frame?.center || point;
  const anchor = meta.anchor ? meta.anchor(ref) : ref;
  const fit = fitTextBox(v, frame);
  const dir = textDirection(anchor, row, enc, X, Y, frame ? { ...v, centerLine: false } : v, meta.rowAngle);
  const oriented=followNoteDirection(v,dir);
  if(oriented!=null)v.text=oriented;
  if (frame) {
    dir.angle = normalAngle(dir.angle + (frame.angle || 0));
    dir.align = "middle";
  }
  let [x, y] = plus(plus(anchor, dir.offset), meta.textInset || [0, 0]);
  x+=meta.rowShift||0;
  const m = fit
    ? { width: fit.w || 0, up: (fit.h || 0) / 2, down: (fit.h || 0) / 2 }
    : labelMetrics(v.text, v);
  let dx = v.dx ?? 0,
    dy = v.dy ?? 0;
  const auto =
    (!fit || v.boxMode === "fixed") &&
    (v.avoid || v.avoidPoints || v.avoidLines) &&
    E[id]?.dx == null &&
    E[id]?.dy == null &&
    !v.lock;
  const [fx, fy] = fit?.offset ? turnVector(...fit.offset, dir.angle) : [0, 0];
  const bounds = () => labelPolygon(x + dx + fx, y + dy + fy, m, dir, Math.max(1.5, v.halo / 2 || 0));
  if (auto && (v.avoidPoints || v.avoidLines)) {
    [dx, dy] = clearPlacement([dx, dy], [x, y], m, dir, v, occupied);
    def.dx = dx;
    def.dy = dy;
  } else if (auto) {
    const initial = [dx, dy];
    for (let i = 0; i < 25; i++) {
      const shift = dir.around
        ? turnVector(i * (v.size + 2), 0, dir.radial)
        : [0, (i % 2 ? 1 : -1) * Math.ceil(i / 2) * (v.size + 3)];
      [dx, dy] = plus(initial, shift);
      const b = bounds();
      const inside = dir.around
        ? b.top >= 0 && b.bottom <= paper.height
        : b.top >= Y.band.lo && b.bottom <= Y.band.hi;
      if (inside && !occupied.some((other) => labelsTouch(b, other))) break;
      if (i === 24) [dx, dy] = initial;
    }
    def.dx = dx;
    def.dy = dy;
  }
  if (meta.mark==="text" && meta.spec) {
    constrainLabel(v,meta,ref,bounds(),occupied);
    [x,y]=plus([x,y],meta.containment.shift);
  }
  if (!v.hide && !fit?.empty) {
    const box=bounds();
    occupied.push(box);
    if (rec.get("paper").labelObstacles===occupied && !rec.get("L."+meta.spec?.id)?.val.clip &&
        v.opacity!==0) {
      if (box.left>=plot.x+plot.w-1) (plot.sideNotes??=[]).push(box);
      if (plot.expand && plot.expandLabels!==false && !paper.fixedSize) extendForLabel(box);
    }
  }
  const drawStyle = { align: dir.align, angle: dir.angle, ...(oriented!=null?{text:oriented}:{}) };
  let origin = anchor,
    inside = false;
  if (meta.leaderTarget && v.leaderEdge !== false && (v.fromAnchor || "center") === "center") {
    const portStyle = { ...v, fromAnchor: "edge", fromGap: 2 };
    origin = portPosition(meta.leaderTarget, portStyle, "from", [x + dx, y + dy], anchor);
    inside = Math.hypot(...minus(origin, anchor)) > Math.hypot(dx, dy);
  }
  const leaderInfo = { anchor: origin, metrics: m };
  const text = label(id, name, def.text, x, y, v.size, def, {
    ...meta,
    drawStyle,
    leaderInfo,
    boxFitInfo: fit,
  });
  if (!text || !v.leader || fit?.empty) return text;
  const next = leaderGeometry(origin, [x + dx, y + dy], m, drawStyle, v);
  const leader = `<path data-lead="${id}" d="${next.d}" fill="none" stroke="${v.leaderColor || v.color}" stroke-linejoin="round" stroke-width="${v.leaderWidth ?? 0.9}" stroke-dasharray="${v.leaderDash || "none"}" opacity="${Math.hypot(dx, dy) > (v.leaderMin ?? 34) && next.visible && !inside ? 1 : 0}" pointer-events="none"/>`;
  return leader + text;
}
function directionPanel(o) {
  const v = o.val,
    c = controls(o.id, v),
    enc = o.spec?.encode;
  const options = [
    ["fixed", "固定角度"],
    ["radial", "沿半径"],
    ["tangent", "沿圆周切线"],
  ];
  if (o.scope) options.splice(1, 0, ["autoX", "同行自动转向"]);
  if (enc && (enc.x2 != null || enc.y2 != null || enc.weights2 != null))
    options.push(["along", "沿两端方向"]);
  const orient = v.orient || "fixed";
  const polar = orient === "radial" || orient === "tangent";
  const center = o.axes?.X.space?.origin;
  const axis = o.axes;
  const coord = axis
    ? [
        axis.X.invert(center?.[0] ?? (axis.X.band.lo + axis.X.band.hi) / 2),
        axis.Y.invert(center?.[1] ?? (axis.Y.band.lo + axis.Y.band.hi) / 2),
      ]
    : [0, 0];
  const custom = v.centerX != null || v.centerY != null;
  const measured =
    o.drawStyle && orient !== "fixed"
      ? "<small>当前方向 " + round(o.drawStyle.angle) + "°。旋转值用于微调相对角度。</small>"
      : "";
  let fields = c.choice("orient", "文字方向", options, "fixed");
  if (orient === "autoX") {
    fields +=
      "<small>同一高度的文字在相邻标签将重叠前旋转，至 90° 后保留原字号。手调角度会切回固定方向。</small>" +
      (o.drawStyle ? "<small>当前角度 " + round(o.drawStyle.angle) + "°</small>" : "");
  } else if (orient !== "fixed") {
    fields += c.bool("upright", "自动翻正", true) + c.bool("centerLine", "文字上下居中", true);
    if (polar) {
      fields += c.num("radialGap", "径向偏移 px", -200, 200, 0.5);
      if (axis)
        fields +=
          c.num("centerX", "中心 X", -1e12, 1e12, "any", round(coord[0]), false) +
          c.num("centerY", "中心 Y", -1e12, 1e12, "any", round(coord[1]), false) +
          (custom ? button("restoreCenter", "重新跟随中心") : "");
    }
    fields += measured;
  }
  if (v.leader)
    fields +=
      routeFields(o, true) +
      c.num("leaderGap", "引线留白", 0, 80, 0.5, 3) +
      c.num("leaderMin", "引线起显距离", 0, 400, 0.5, 34) +
      c.color("leaderColor", "引线颜色", v.color) +
      c.num("leaderWidth", "引线宽", 0.1, 12, 0.1, 0.9) +
      c.choice(
        "leaderDash",
        "引线样式",
        [
          ["", "实线"],
          ["5 3", "虚线"],
          ["1 3", "点线"],
        ],
        "",
      );
  return section("方向与引线", fields, true, "directions");
}
