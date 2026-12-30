// Endpoint decorations are drawn with their stroke, in the same editable
// object. They follow the actual screen-space tangent after all projections.
const endpointTypes = [
  ["none", "无"],
  ["triangle", "实心箭头"],
  ["open", "开口箭头"],
  ["dot", "圆点"],
  ["diamond", "菱形"],
  ["bar", "端线"],
];
function vectorEndpoints(pair, v) {
  const [p, q] = pair;
  const stroke = minus(q, p),
    length = Math.hypot(...stroke);
  const scale = v.length ?? 100;
  const next = v.lengthUnits === "px" ? scale : (length * scale) / 100;
  const angle =
    (v.angle || 0) + (v.angleMode === "fixed" ? 0 : (Math.atan2(stroke[1], stroke[0]) * 180) / Math.PI);
  if (next === length && v.angleMode !== "fixed" && !v.angle) return pair;
  const delta = minus(turnVector(next, 0, angle), stroke);
  const origin = v.pivot === "end" ? 1 : v.pivot === "center" ? 0.5 : 0;
  return [
    minus(
      p,
      delta.map((d) => d * origin),
    ),
    plus(
      q,
      delta.map((d) => d * (1 - origin)),
    ),
  ];
}
function tipMarkup(kind, point, dir, v, limit, amount) {
  if (!kind || kind === "none" || !limit) return { markup: "", trim: 0 };
  const base = (v.head ?? 6) * (v.headUnits === "px" ? 1 : v.thick);
  const length = Math.min((base * (amount ?? 100)) / 100, limit);
  if (length <= 0) return { markup: "", trim: 0 };
  const half = (length * (v.headWidth ?? 90)) / 200;
  const color = v.customTip ? (v.tipColor ?? v.color) : v.color;
  const angle = (Math.atan2(dir[1], dir[0]) * 180) / Math.PI;
  let glyph = "",
    trim = 0;
  if (kind === "triangle") {
    glyph = path(`M0 0L${-length} ${-half}V${half}Z`, color);
    trim = length * 0.68;
  } else if (kind === "open") {
    glyph = path(`M${-length} ${-half}L0 0L${-length} ${half}`, "none", color, v.thick);
  } else if (kind === "bar") {
    glyph = line(0, -half, 0, half, color, v.thick);
  } else if (kind === "diamond") {
    glyph = path(`M0 0L${-length / 2} ${-half}L${-length} 0L${-length / 2} ${half}Z`, color);
    trim = length * 0.5;
  } else if (kind === "dot") {
    glyph = circle(-length / 2, 0, length / 2, color);
    trim = length * 0.5;
  }
  return { markup: `<g transform="translate(${point.join(" ")}) rotate(${angle})">${glyph}</g>`, trim };
}
function trimStart(points, distance) {
  if (!distance) return points;
  let left = distance;
  for (let i = 1; i < points.length; i++) {
    const u = minus(points[i], points[i - 1]),
      n = Math.hypot(...u);
    if (n > left) {
      return [
        plus(
          points[i - 1],
          u.map((x) => (x * left) / n),
        ),
        ...points.slice(i),
      ];
    }
    left -= n;
  }
  return [points.at(-1), points.at(-1)];
}
function pathCommands(points, smooth = false, closed = false) {
  const first = "M" + points[0].join(" ");
  return (
    first +
    points
      .slice(1)
      .map((p, i) => {
        if (!smooth) return "L" + p.join(" ");
        const end = i === points.length - 2 ? p : p.map((x, j) => (x + points[i][j]) / 2);
        return " Q" + points[i].join(" ") + " " + end.join(" ");
      })
      .join("") +
    (closed ? "Z" : "")
  );
}
function openStroke(points, v, straight = false, smooth = false) {
  const a = points[0],
    b = points.at(-1);
  if (v.route && v.route !== "original") {
    if (v.route !== "straight") return connectorStroke(a, b, v, straight);
    points = [a, b];
    straight = true;
  }
  const active = (kind) => kind && kind !== "none";
  let linePoints = points,
    extra = "";
  if (active(v.startMark) || active(v.endMark)) {
    let total = 0,
      startDir,
      endDir;
    for (let i = 1; i < points.length; i++) {
      const d = minus(points[i], points[i - 1]),
        length = Math.hypot(...d);
      if (!length) continue;
      total += length;
      startDir ??= d.map((x) => -x);
      endDir = d;
    }
    const span = total * (active(v.startMark) && active(v.endMark) ? 0.48 : 0.9);
    const from = tipMarkup(v.startMark, a, startDir, v, span, v.startScale);
    const to = tipMarkup(v.endMark, b, endDir, v, span, v.endScale);
    extra = from.markup + to.markup;
    linePoints = trimStart(points, from.trim);
    if (to.trim) linePoints = trimStart([...linePoints].reverse(), to.trim).reverse();
  }
  if (straight) {
    if (v.cap) {
      const angle = Math.atan2(b[1] - a[1], b[0] - a[0]);
      const d = [(Math.sin(angle) * v.cap) / 2, (-Math.cos(angle) * v.cap) / 2];
      const cap = (p) => line(...minus(p, d), ...plus(p, d), v.color, v.thick);
      if (!active(v.startMark)) extra += cap(a);
      if (!active(v.endMark)) extra += cap(b);
    }
    return (
      line(...linePoints[0], ...linePoints.at(-1), v.color, v.thick, v.dash) +
      extra +
      line(...a, ...b, "transparent", Math.max(v.thick, 10))
    );
  }
  const d = pathCommands(linePoints, smooth);
  return (
    path(d, "none", v.color, v.thick, v.dash) +
    extra +
    path(
      linePoints === points ? d : pathCommands(points, smooth),
      "none",
      "transparent",
      Math.max(v.thick, 9),
    )
  );
}
function endpointPanel(o) {
  const v = o.val,
    c = controls(o.id, v);
  const active = key => o.mixed?.has(key) || (v[key] && v[key] !== "none");
  const marked = active("startMark") || active("endMark");
  const units = v.headUnits ?? "stroke";
  const title = units === "px" ? "标记长 px" : "长度 / 线宽";
  return (
    routePanel(o) +
    section(
      "线端标记",
      c.choice("startMark", "起点", endpointTypes, "none") +
        c.choice("endMark", "终点", endpointTypes, "none") +
        (marked
          ? c.choice(
              "headUnits",
              "大小依据",
              [
                ["stroke", "随线宽"],
                ["px", "固定像素"],
              ],
              units,
            ) +
            c.num("head", title, 0.1, units === "px" ? 120 : 30, 0.1, units === "px" ? 12 : 6) +
            c.num("headWidth", "相对宽度 %", 5, 250, 0.5, 90) +
            (active("startMark") ? c.num("startScale", "起点大小 %", 1, 300, 0.5, 100) : "") +
            (active("endMark") ? c.num("endScale", "终点大小 %", 1, 300, 0.5, 100) : "") +
            c.bool("customTip", "标记单独配色") +
            (v.customTip ? c.color("tipColor", "标记颜色", v.color) : "") +
            "<small>方向随线段或路径末端变化。标记过长时按线长收紧。</small>"
          : ""),
      !!marked,
    )
  );
}
function vectorPanel(o, mapped = () => false) {
  const c = controls(o.id, o.val);
  return section(
    "长度与方向",
    c.choice(
      "pivot",
      "固定端",
      [
        ["start", "起点"],
        ["center", "中心"],
        ["end", "终点"],
      ],
      "start",
    ) +
      c.choice(
        "lengthUnits",
        "长度单位",
        [
          ["percent", "原长的百分比"],
          ["px", "固定像素"],
        ],
        "percent",
      ) +
      (!mapped("length")
        ? c.num("length", o.val.lengthUnits === "px" ? "长度 px" : "相对长度 %", 0, 1000, 0.5, 100)
        : "") +
      c.choice(
        "angleMode",
        "角度依据",
        [
          ["relative", "沿原方向旋转"],
          ["fixed", "从正右方开始"],
        ],
        "relative",
      ) +
      (!mapped("angle") ? c.angle() : "") +
      "<small>正角度顺时针。长度与方向在坐标变换和节点联动后生效。</small>",
    false,
  );
}
