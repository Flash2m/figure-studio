// Points, rectangles and closed paths use a common port model. Relative
// anchors use the local, unrotated box. Edge anchors meet the transformed
// outline along the line between the two live node centres.
function portDefaults(layout) {
  const mode = layout.toNodes && layout.toNodes !== layout.nodes ? "center" : "source";
  return { fromAnchor: mode, fromU: 50, fromV: 50, fromGap: 0, toAnchor: mode, toU: 50, toV: 50, toGap: 0 };
}
function portCenter(node, style) {
  return plus(style.followSize === false ? node.center : node.origin, node.offset);
}
function edgeCross(points, vec) {
  const cross = ([x, y], [a, b]) => x * b - y * a;
  let best = Infinity;
  for (let i = 0; i < points.length; i++) {
    const p = points[i],
      q = points[(i + 1) % points.length],
      d = minus(q, p);
    const divisor = cross(vec, d);
    if (Math.abs(divisor) < 1e-9) continue;
    const t = cross(p, d) / divisor,
      s = cross(p, vec) / divisor;
    if (s >= -1e-7 && s <= 1 + 1e-7 && t >= 0) best = Math.min(best, t);
  }
  return best;
}
function portDirection(start, stop, style, reverse) {
  if (!start || !stop || !style.route || style.route === "original" || style.route === "straight")
    return stop;
  const points = reverse ? routePoints(stop, start, style).reverse() : routePoints(start, stop, style);
  return points.slice(1).find((p) => Math.hypot(...minus(p, start)) > 1e-8) || stop;
}
function nodeOutline(node, style, w, h, origin) {
  if (node.kind === "point") {
    if (node.marker === "diamond")
      return [
        [0, -h * 1.3],
        [w, 0],
        [0, h * 1.3],
        [-w, 0],
      ];
    if (node.marker === "triangle")
      return [
        [0, -h * 1.25],
        [w * 1.15, h * 0.85],
        [-w * 1.15, h * 0.85],
      ];
    if (node.marker !== "square") return null;
  }
  if (node.kind === "path" && node.points?.length >= 3) {
    return node.points.map((q) => minus(node.local(q, style.followSize !== false, false, false), origin));
  }
  return [
    [-w, -h],
    [w, -h],
    [w, h],
    [-w, h],
  ];
}
function portPosition(node, style, side, other, p) {
  const mode = style[side + "Anchor"] || "source";
  const anchor = portCenter(node, style);
  if (mode === "center") return anchor;
  if (mode === "source") return plus(p, node.delta(p, style));
  const fit = style.followSize !== false;
  const width = fit ? node.w : node.width,
    height = fit ? node.h : node.height;
  const angle = style.followTurn === false ? 0 : node.angle;
  let local;
  if (mode === "relative") {
    local = [
      width * ((style[side + "U"] ?? 50) / 100 - 0.5),
      height * ((style[side + "V"] ?? 50) / 100 - 0.5),
    ];
  } else {
    const guide = portDirection(anchor, other, style, side === "to");
    const toward = minus(guide || p, anchor);
    const length = Math.hypot(...toward);
    if (length < 1e-8) return anchor;
    const dir = turnVector(...toward.map((x) => x / length), -angle);
    const shape = nodeOutline(node, style, width / 2, height / 2, fit ? node.origin : node.center);
    let d =
      node.kind === "ellipse"
        ? 1 / Math.hypot((dir[0] * 2) / width, (dir[1] * 2) / height)
        : shape
          ? edgeCross(shape, dir)
          : width / 2;
    if (!Number.isFinite(d)) d = 0;
    const r = d + (style[side + "Gap"] || 0);
    local = dir.map((z) => r * z);
  }
  return plus(anchor, turnVector(...local, angle));
}
function portControls(o, side, two) {
  const c = controls(o.id, o.val),
    v = o.val;
  const mode = v[side + "Anchor"] || "source";
  const label = two ? (side === "from" ? "起点" : "终点") : "锚点";
  const options = [
    ["source", "跟随原数据位置"],
    ["center", "节点中心"],
    ["relative", "相对位置 %"],
  ];
  if (two) options.push(["edge", "沿节点边界"]);
  let result = "";
  if (o.scope === "item") {
    const nodes = rec.get("paper").nodes;
    const list = [["", "使用原始关联"]];
    for (const [key, node] of nodes) {
      const target = rec.get(node.id);
      if (target) {
        const rowId = key.split(".").at(-1);
        list.push([
          key,
          esc(target.spec.name + " · " + target.name + (target.name === rowId ? "" : " (" + rowId + ")")),
        ]);
      }
    }
    result += c.choice(side + "Ref", label + "节点", list, "");
  }
  result += c.choice(side + "Anchor", label + "吸附", options, "source");
  if (mode === "relative")
    result +=
      c.num(side + "U", "局部 X %", -100, 200, 0.5, 50) + c.num(side + "V", "局部 Y %", -100, 200, 0.5, 50);
  if (mode === "edge") result += c.num(side + "Gap", "边界留白 px", -60, 120, 0.5);
  return result;
}
function portPanel(o) {
  const l = o.spec.layout;
  if (l.shape === "ribbon") return "";
  return section(
    "节点锚点",
    portControls(o, "from", !!l.to) +
      (l.to ? portControls(o, "to", true) : "") +
      "<small>相对位置按节点自身宽高计算，左上为 0%，中心为 50%。调整关联只影响排版，不改原始数据。</small>",
    !!l.toNodes,
    "ports",
  );
}
