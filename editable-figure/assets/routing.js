// Optional connector geometry. Endpoints always come from the same data or
// node anchors as the original path. Explicit source vertices stay in memory.
const routeChoices = [
  ["original", "按原始顶点"],
  ["straight", "直连"],
  ["elbowX", "先横后竖"],
  ["elbowY", "先竖后横"],
  ["stepX", "横 → 竖 → 横"],
  ["stepY", "竖 → 横 → 竖"],
  ["curveX", "水平出入曲线"],
  ["curveY", "垂直出入曲线"],
  ["arc", "单弧线"],
];
function routeFields(o, leader = false) {
  const v = o.val,
    c = controls(o.id, v),
    route = v.route || "original";
  const options = leader ? routeChoices.slice(1) : routeChoices;
  const pick = c.choice(
    "route",
    leader ? "引线路径" : "连接方式",
    options,
    leader && route === "original" ? "straight" : "original",
  );
  const at = route.startsWith("step")
    ? c.num("routeAt", "转折位置 %", -100, 200, 0.5, 50)
    : route.startsWith("curve")
      ? c.num("routeAt", "弯曲幅度 %", 0, 200, 0.5, 50)
      : "";
  const offset =
    route === "arc"
      ? c.num("routeOffset", "弧高 px", -500, 500, 0.5, 32)
      : route.startsWith("step")
        ? c.num("routeOffset", "转折偏移 px", -500, 500, 0.5, 0)
        : "";
  const corner =
    route.startsWith("step") || route.startsWith("elbow") ? c.num("corner", "转角半径", 0, 100, 0.5, 0) : "";
  const note =
    route !== "original" && !leader
      ? "<small>以首尾为锚点。中间顶点会保留，切回原始顶点即可恢复。</small>"
      : "";
  return pick + at + offset + corner + note;
}
function routePanel(o) {
  return section("连接路径", routeFields(o), true, "routing");
}
function routePoints(a, b, v) {
  const [x, y] = a,
    [u, w] = b;
  const ratio = (v.routeAt ?? 50) / 100,
    off = v.routeOffset ?? 0;
  const h = x + (u - x) * ratio + off,
    k = y + (w - y) * ratio + off;
  switch (v.route) {
    case "elbowX":
      return [a, [u, y], b];
    case "elbowY":
      return [a, [x, w], b];
    case "stepX":
      return [a, [h, y], [h, w], b];
    case "stepY":
      return [a, [x, k], [u, k], b];
    case "curveX":
      return [a, [x + (u - x) * ratio, y], [u - (u - x) * ratio, w], b];
    case "curveY":
      return [a, [x, y + (w - y) * ratio], [u, w - (w - y) * ratio], b];
    case "arc": {
      const gap = Math.hypot(u - x, w - y) || 1,
        bend = ((v.routeOffset ?? 32) * 2) / gap;
      return [a, [(x + u) / 2 + (w - y) * bend, (y + w) / 2 + (x - u) * bend], b];
    }
    default:
      return [a, b];
  }
}
function connectorCommands(points, v) {
  const n = points.length;
  if (v.route === "arc" || v.route === "curveX" || v.route === "curveY") {
    return (
      "M" +
      points[0].join(" ") +
      (n === 3 ? "Q" : "C") +
      points
        .slice(1)
        .map((p) => p.join(" "))
        .join(" ")
    );
  }
  const r = v.corner || 0;
  if (!r || n < 3) return pathCommands(points);
  let d = "M" + points[0].join(" ");
  for (let i = 1; i < n - 1; i++) {
    const p = points[i],
      u = minus(points[i - 1], p),
      w = minus(points[i + 1], p);
    const a = Math.hypot(...u),
      b = Math.hypot(...w);
    const amount = Math.min(a / 2, b / 2, r);
    if (amount === 0) {
      d += "L" + p.join(" ");
      continue;
    }
    const m = plus(
        p,
        u.map((x) => (amount * x) / a),
      ),
      k = plus(
        p,
        w.map((x) => (amount * x) / b),
      );
    d += "L" + m.join(" ") + "Q" + p.join(" ") + " " + k.join(" ");
  }
  return d + "L" + points.at(-1).join(" ");
}
function connectorStroke(a, b, v, showCaps = false) {
  const points = routePoints(a, b, v);
  const isCurve = ["arc", "curveX", "curveY"].includes(v.route);
  const actual = points.map((p) => p.slice());
  const distance = (p, q) => Math.hypot(...minus(p, q));
  const full = distance(a, b);
  let extra = "";
  for (const start of [true, false]) {
    const xy = start ? a : b;
    const other = (start ? points : [...points].reverse()).find((p) => distance(p, xy) > 0.000001);
    if (!other) continue;
    const dir = minus(xy, other),
      len = Math.hypot(...dir);
    const kind = v[start ? "startMark" : "endMark"];
    if (kind && kind !== "none") {
      const tip = tipMarkup(
        kind,
        xy,
        dir,
        v,
        Math.min(full * 0.48, len * 0.9),
        v[start ? "startScale" : "endScale"],
      );
      extra += tip.markup;
      const trimmed = minus(
        xy,
        dir.map((z) => (z * tip.trim) / len),
      );
      const end = start ? 0 : points.length - 1;
      for (let j = end; actual[j] && distance(points[j], xy) < 1e-6; j += start ? 1 : -1) {
        actual[j] = trimmed;
        if (isCurve) break;
      }
    } else if (showCaps && v.cap) {
      const side = [(-dir[1] * v.cap) / 2 / len, (dir[0] * v.cap) / 2 / len];
      extra += line(...minus(xy, side), ...plus(xy, side), v.color, v.thick);
    }
  }
  const d = connectorCommands(actual, v);
  return (
    path(d, "none", v.color, v.thick, v.dash) +
    extra +
    path(connectorCommands(points, v), "none", "transparent", Math.max(v.thick, 9))
  );
}
// End a label leader on the nearest edge of the rotated text box. If the
// anchor lies inside that box the leader is completely hidden.
function leaderGeometry(anchor, xy, m, dir, v) {
  const [x, y] = turnVector(...minus(anchor, xy), -dir.angle);
  const start = dir.align === "middle" ? -m.width / 2 : dir.align === "end" ? -m.width : 0;
  const p = [clamp(x, start, start + m.width), clamp(y, -m.up, m.down)];
  const length = Math.hypot(p[0] - x, p[1] - y);
  const gap = (v.leaderGap ?? 3) + (v.halo || 0) / 2;
  const t = Math.max(0, 1 - gap / (length || 1));
  const to = plus(xy, turnVector(x + t * (p[0] - x), y + t * (p[1] - y), dir.angle));
  return { d: connectorCommands(routePoints(anchor, to, v), v), visible: length > gap };
}
function dragLeader(o, lead, x, y) {
  const info = o.leaderInfo;
  if (!info) return;
  const next = leaderGeometry(info.anchor, [o.x + x, o.y + y], info.metrics, o.drawStyle, o.val);
  lead.setAttribute("d", next.d);
  lead.setAttribute("opacity", Math.hypot(x, y) > (o.val.leaderMin ?? 34) && next.visible ? 1 : 0);
}
