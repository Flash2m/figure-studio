// Node geometry and dependent geometry share this mapping. Positions are in
// unzoomed SVG units; the paper origin and UI zoom never enter the data table.
function vertex(X, Y, row, enc, end = false) {
  if (X.space) return X.space.point(spaceDatum(row, enc, end));
  function one(axis, key) {
    const channel = (end ? enc[key + "2"] : undefined) ?? enc[key];
    if (channel != null) {
      const other = end ? enc[key] : enc[key + "2"];
      const bias =
        axis.discrete && other != null && other?.frame == null ? field(row, other) - field(row, channel) : 0;
      return axis.bind(row, channel, bias);
    }
    return key === "x" ? plot.x + (end ? plot.w : 0) : plot.y + (end ? plot.h : 0);
  }
  return [one(X, "x"), one(Y, "y")];
}
function pathVertices(X, Y, row, enc) {
  if (X.space) return field(row, enc.points).map(X.space.point);
  return field(row, enc.points).map(([x, y]) => [X.pos(x), Y.pos(y)]);
}
const turnVector = (x, y, degrees) => {
  if (!degrees) return [x, y];
  const a = (degrees * Math.PI) / 180,
    c = Math.cos(a),
    s = Math.sin(a);
  return [c * x - s * y, s * x + c * y];
};
const plus = ([x, y], [u, v]) => [x + u, y + v];
const minus = ([x, y], [u, v]) => [x - u, y - v];
function around(body, center, angle) {
  return angle ? '<g transform="rotate(' + angle + " " + center.join(" ") + ')">' + body + "</g>" : body;
}
function boundsOf(points) {
  let x = Infinity,
    y = Infinity,
    u = -Infinity,
    v = -Infinity;
  for (const [i, j] of points) {
    x = Math.min(i, x);
    y = Math.min(j, y);
    u = Math.max(i, u);
    v = Math.max(j, v);
  }
  return { center: [(x + u) / 2, (y + v) / 2], width: u - x, height: v - y };
}
function nodeGeometry(plan, row, fit = 1, appearance = rowAppearance(plan,row)) {
  const {
    spec,
    source,
    axes: { X, Y },
  } = plan;
  const { style, id } = appearance;
  const raw = { ...style, ...E[id] }, enc = spec.encode, kind = spec.mark;
  const v = kind === "rect" ? rectGeometry(raw) : raw;
  let points, center, width, height, w, h;
  if (kind === "point") {
    center = vertex(X, Y, row, enc);
    const initial = enc.radius && Number.isFinite(row[enc.radius.field]) ? scaledValue(source, "radius", row[enc.radius.field]) : source.point;
    width = height = 2 * initial;
    w = h = 2 * v.point * fit;
  } else {
    points =
      kind === "path" ? pathVertices(X, Y, row, enc) : [vertex(X, Y, row, enc), vertex(X, Y, row, enc, true)];
    ({ center, width, height } = boundsOf(points));
    w = Math.max(0, (width * v.span) / 100 - (v.insetX || 0));
    h = Math.max(0, (height * (v.heightSpan ?? 100)) / 100 - (v.insetY || 0));
  }
  const scale = [width ? w / width : 1, height ? h / height : 1];
  // A path may explicitly name the X pivot for asymmetric distributions.
  const pivot = kind === "path" && enc.x != null ? [X.bind(row, enc.x), center[1]] : center;
  const origin = [center[0] + (center[0] - pivot[0]) * (scale[0] - 1), center[1]];
  const offset = nodeOffset(v,plan.axes),
    angle = v.angle || 0;
  // For labels outside the old frame, keep their absolute clearance. A point
  // inside the node retains its two fractional coordinates within the node.
  function local(p, fit = true, turn = true, keepGap = false) {
    const r = minus(p, center);
    const ext = [width / 2, height / 2];
    const factor = kind === "point" && keepGap && width ? Math.min(1, ext[0] / (Math.hypot(...r) || 1)) : 1;
    const scaled = r.map((a, i) => {
      if (!fit) return a;
      const inside = kind === "point" ? a * factor : keepGap ? clamp(a, -ext[i], ext[i]) : a;
      return a + inside * (scale[i] - 1);
    });
    return plus(fit ? origin : center, turnVector(...scaled, turn ? angle : 0));
  }
  const delta = (p, style) => {
    if (!angle && w === width && h === height) return offset;
    return plus(offset, minus(local(p, style.followSize, style.followTurn, style.keepGap), p));
  };
  return {
    appearance,
    id,
    marker: v.marker, corner: v.r || 0,
    fit, guard: dimensionGuard(v), channelRadius: style.point,
    points,
    width,
    height,
    w,
    h,
    scale,
    center,
    origin,
    offset,
    angle,
    local,
    delta,
    kind,
    hidden: !!(appearance.hidden || v.hide),
  };
}
function nodeIndex(plans) {
  const index = new Map();
  for (const plan of plans) {
    if (!plan.spec.layout?.node) continue;
    const batch = plan.rows.map((row) => nodeGeometry(plan,row));
    const fit = plan.spec.mark === "point" ? pointFit(plan,batch) : 1;
    plan.rows.forEach((row,i) => index.set(plan.spec.id + "." + row.id,
      fit === 1 ? batch[i] : nodeGeometry(plan,row,fit,batch[i].appearance)));
  }
  return index;
}
function bindLayout(spec, row, style, nodes) {
  const l = spec.layout;
  if (!l?.nodes) return {};
  const a = nodes.get(style.fromRef || l.nodes + "." + row[l.from]);
  const b = l.to ? nodes.get(style.toRef || (l.toNodes || l.nodes) + "." + row[l.to]) : null;
  if (!a || (l.to && !b)) return { missing: true };
  const refs = b ? [a, b] : [a];
  const offset = (k) => [style[k + "X"] || 0, style[k + "Y"] || 0];
  const shift = (node, p, k) => {
    if (style.follow === false) return offset(k);
    const toward = node === a ? b : a;
    const other = toward ? portCenter(toward, style) : null;
    return plus(minus(portPosition(node, style, k, other, p), p), offset(k));
  };
  const anchor = (p) => plus(p, shift(a, p, "from"));
  const singlePoints = (points) => {
    if (!style.fromAnchor || style.fromAnchor === "source" || style.follow === false)
      return points.map(anchor);
    const moved = points.map((p) => plus(p, a.delta(p, style)));
    const delta = minus(anchor(points[0]), moved[0]);
    return moved.map((p) => plus(p, delta));
  };
  const endpoints = (p, q) => (b ? [anchor(p), plus(q, shift(b, q, "to"))] : singlePoints([p, q]));
  const pathMap = (points) => {
    if (!b) return singlePoints(points);

    const n = points.length,
      paired = l.shape === "ribbon",
      m = paired ? n / 2 - 1 : n - 1;
    // Each side of a ribbon must track its own source AND destination.
    // Reversing the second edge preserves crossings and unequal end widths.
    const ends = [[shift(a, points[0], "from"), shift(b, points[m], "to")]];
    if (paired) ends.push([shift(a, points[n - 1], "from"), shift(b, points[m + 1], "to")]);
    return points.map(([x, y], i) => {
      const reverse = paired && i > m,
        t = (reverse ? n - 1 - i : i) / m;
      const u = t + (style.smooth ?? 0) * 0.01 * t * (1 - t) * (2 * t - 1);
      const [p, q] = ends[+reverse],
        bend = 4 * t * (1 - t);
      return [
        x + p[0] + (q[0] - p[0]) * u + (style.bendX || 0) * bend,
        y + p[1] + (q[1] - p[1]) * u + (style.bendY || 0) * bend,
      ];
    });
  };
  return {
    anchor,
    endpoints,
    pathMap,
    parentNode: a,
    sharedSize: !!rec.get('L.'+spec.id)?.sizeMaster,
    textNode: spec.mark === "text" ? a : undefined,
    refs: refs.map((r) => r.id),
    ribbon: l.shape === "ribbon",
    turn: style.follow && style.followTurn ? a.angle : 0,
    scale: style.follow && style.followSize ? a.scale : [1, 1],
    missing: style.followHide && refs.some((r) => r.hidden),
  };
}
// Direct manipulation changes dimensions around the centre, independently
// of the node translation. A separate handle controls rotation.
function nodeHandles(o) {
  const { origin, offset, w, h, angle, width, height } = o.box;
  const [x, y] = plus(plus(origin, offset), [paper.left, paper.top]);
  const dotAt = (a, b, key, title) => {
    const [u, v] = turnVector(a, b, angle);
    return dot(x + u, y + v, key, title);
  };
  const outline = `<span class="outline nodeBounds" style="left:${(x - w / 2) * zoom - 3}px;top:${(y - h / 2) * zoom - 3}px;width:${w * zoom + 6}px;height:${h * zoom + 6}px;transform:rotate(${angle}deg)"></span>`;
  const guard = o.box.guard;
  const rotate = guard ? '' : dotAt(w / 2, -h / 2 - 24 / zoom, "layoutTurn", "拖动旋转节点，按 Shift 吸附至 15°");
  const base = outline + tinyTarget(o.id, x, y, w, h);
  const resize = (a, b, k, title) => {
    const [u, v] = turnVector(a, b, angle);
    return endGrip(x + u, y + v, x, y, k, title);
  };
  if (o.mark === "point") return base + resize(w / 2, 0, "layoutRadius", "拖动改变点半径") + rotate;
  return (
    base +
    rotate +
    (width > 0 && (!guard || guard === 'height' || guard === 'area') ? resize(w / 2, 0, "layoutW", "拖动改变节点宽度") : "") +
    (height > 0 && (!guard || guard === 'width' || guard === 'area') ? resize(0, h / 2, "layoutH", "拖动改变节点高度") : "") +
    (!guard && width > 0 && height > 0 && Math.min(w, h) * zoom >= 24
      ? dotAt(w / 2, h / 2, "layoutWH", "拖动改变宽高，按 Shift 保持比例")
      : "")
  );
}
function dragNode(o, d, dx, dy, snap) {
  const n = d.nodeBox,
    patch = {};
  const [u, v] = turnVector(dx, dy, -n.angle);
  const handle = d.handle;
  if (handle === "layoutTurn") {
    const [cx, cy] = plus(plus(n.origin, n.offset), [paper.left, paper.top]);
    const a = d.x - cx,
      b = d.y - cy;
    const change = ((Math.atan2(b + dy, a + dx) - Math.atan2(b, a)) * 180) / Math.PI;
    const raw = n.angle + change;
    const deg = snap ? Math.round(raw / 15) * 15 : Math.round(raw);
    patch.angle = (((deg % 360) + 540) % 360) - 180;
  } else if (handle === "layoutRadius") {
    patch.point = clamp(round(d.orig.point + u / (n.fit || 1)), 0, radiusLimit(d.orig.point));
  } else {
    const growX = handle.includes("W"),
      growY = handle.includes("H");
    const fit = (a) => clamp(round(a), 1, 250);
    const targetW = n.w + 2 * u,
      targetH = n.h + 2 * v;
    let w = targetW,
      h = targetH;
    if (n.guard === 'area') {
      const ratio = growX ? targetW / n.width : n.height / Math.max(targetH, .001);
      return put(o.id, {areaWidth:clamp(round(ratio*100),10,1000)});
    }
    if (n.guard) snap = false;
    if (snap && n.w && n.h) {
      const scale = !growY || (growX && Math.abs(u / n.w) > Math.abs(v / n.h)) ? w / n.w : h / n.h;
      w = scale * n.w;
      h = scale * n.h;
    }
    const inset = d.orig.inset || 0;
    if (n.width && (growX || snap)) patch.span = fit(((w + inset) * 100) / n.width);
    if (n.height && (growY || snap)) patch.heightSpan = fit(((h + inset) * 100) / n.height);
  }
  put(o.id, patch);
}
function layoutPanel(o) {
  const spec = o.spec;
  if (!spec?.layout) return "";
  const c = controls(o.id, o.val);
  const single = o.scope === "item",
    layout = spec.layout;
  const related = single
    ? o.refs || [...rec.values()].filter((r) => r.refs?.includes(o.id)).map((r) => r.id)
    : [];
  const jump = related.length
    ? '<select data-member aria-label="关联对象"><option value="">跳转关联对象 · ' +
      related.length +
      "</option>" +
      related.map((id) => '<option value="' + id + '">' + esc(rec.get(id)?.name) + "</option>").join("") +
      "</select>"
    : "";
  if (layout.node) {
    let dimensions = "";
    if (spec.mark === 'point') dimensions = nodeFitPanel(o,c);
    if (spec.mark === 'path')
      dimensions =
        c.num("span", "相对宽度 %", 1, 250, 0.5, 100) + c.num("heightSpan", "相对高度 %", 1, 250, 0.5, 100);
    const status = single ? '<small id="nodeDimensions"></small>' : "";
    return section(
      single ? "节点位置与大小" : "节点布局",
      (single ? c.bool("lock", "锁定拖动") + c.range("dx", "水平偏移") + c.range("dy", "垂直偏移") : "") +
        dimensions +
        (!o.val.sizeGuard && (single || !o.val.angleOn) ? c.angle() : "") +
        status +
        "<small>拖动圆点调整尺寸，拖动上方手柄旋转。按 Shift 保持比例或吸附到 15°。关联位置在原始数据上计算。</small>" +
        (single
          ? '<div class="twobtn">' +
            button("resetpos", "恢复位置") +
            button("resetGeometry", "恢复尺寸与角度") +
            "</div>"
          : o.scope === "layer"
            ? button("resetNodes", "恢复本层节点位置")
            : "") +
        jump,
    );
  }
  const curve =
    spec.mark === "path" && layout.to && (!o.val.route || o.val.route === "original" || o.val.closed)
      ? c.num("smooth", "端点平滑 %", 0, 100) +
        c.num("bendX", "水平弯曲", -500, 500, 0.5) +
        c.num("bendY", "垂直弯曲", -500, 500, 0.5)
      : "";
  const mode =
    c.bool("follow", "跟随节点位置") +
    c.bool("followSize", "跟随节点缩放", true) +
    c.bool("followTurn", "跟随节点旋转", true) +
    c.bool("keepGap", "保留外侧间距", true) +
    c.bool("followHide", "跟随节点显隐", true);
  const offsets =
    c.range("fromX", layout.to ? "起点 X 偏移" : "锚点 X 偏移") +
    c.range("fromY", layout.to ? "起点 Y 偏移" : "锚点 Y 偏移") +
    (layout.to ? c.range("toX", "终点 X 偏移") + c.range("toY", "终点 Y 偏移") : "");
  return (
    section(
      single ? "关联节点" : "联动布局",
      mode +
        pointLinkPanel(o,c) +
        "<small>跟随位置关闭后，缩放和旋转跟随也暂停。保留外侧间距可让节点外的标注维持距离。</small>" +
        curve +
        jump +
        (o.scope === "layer"
          ? layerPick("L." + layout.nodes, "选择节点层") +
            (layout.toNodes ? layerPick("L." + layout.toNodes, "选择终点层") : "")
          : ""),
    ) +
    portPanel(o) +
    section("微调锚点", offsets + button("resetAnchors", "恢复锚点与弯曲"), false)
  );
}
function updateNodeDimensions() {
  const o = rec.get(selected.at(-1)),
    el = $("#nodeDimensions");
  if ($('#nodeFitNote') && o?.fitNote) $('#nodeFitNote').textContent = o.fitNote;
  for (const hint of $$("#fields [data-radius-range]")) {
    const layer = rec.get(hint.dataset.radiusRange);
    if (!layer?.val.radiusOn) continue;
    const factor = layer.val.radiusGain / 100 * (layer.radiusFit ?? 1);
    hint.textContent = " · 映射半径 " + round(layer.val.radiusLo * factor) + "–" + round(layer.val.radiusHi * factor) + " px";
  }
  if ($("#radiusReadout")) {
    $("#radiusReadout").textContent=radiusReadout(o);
    $("#radiusReadout").classList.toggle("notice-warn",!!o?.radiusOutside);
  }
  if (!o?.box || !el) return;
  const { w, h, angle } = o.box;
  el.textContent = "尺寸 " + round(w) + " × " + round(h) + " px　旋转 " + round(angle) + "°";
}
