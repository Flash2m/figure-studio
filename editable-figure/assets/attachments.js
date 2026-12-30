// Free annotations are a layout layer. Pins refer to rendered marks by
// stable ID, never to a transient DOM element or to a copy of a data row.
let pendingPin = null;
function chartPin(center, w, h, kind = "rect", angle = 0, more = {}) {
  return { center, origin: center, offset: [0, 0], w, width: w, h, height: h, kind, angle, ...more };
}
function outlinePin(points, closed, angle = 0) {
  const { center, width, height } = boundsOf(points);
  return chartPin(
    center,
    width,
    height,
    closed ? "path" : "rect",
    angle,
    closed ? { points, local: (p) => p } : { points },
  );
}
function vectorBase(s) {
  return { w: 100, h: 50, angle: 0, thick: 2, stroke: "#263653", r: 0, ...s };
}
function indexVectors(shapes) {
  const bag = new Map();
  for (const s of shapes) {
    const v = { ...vectorBase(s), ...E[s.id] };
    if (!["ellipse", "rect", "lipid", "helix", "path"].includes(v.kind)) continue;
    const origin = [v.x + (v.dx || 0), v.y + (v.dy || 0)],
      zoom = (v.scale || 100) / 100;
    const world = (p) => plus(origin, turnVector(p[0] * zoom, p[1] * zoom, v.angle));
    let node;
    if (v.kind === "path") {
      node = outlinePin(v.points.map(world), v.closed);
    } else {
      const c = world([v.kind === "lipid" ? 0 : v.w / 2, v.h / 2]);
      node = chartPin(c, v.w * zoom, v.h * zoom, v.kind === "ellipse" ? "ellipse" : "rect", v.angle);
    }
    bag.set(s.id, { ...node, id: s.id, name: s.name, hidden: !!(v.hide || bundleEffects(s.id)?.hiddenBy) });
  }
  rec.get("paper").vectorTargets = bag;
}
function visualTarget(id) {
  if (!id) return null;
  const v = rec.get("paper").vectorTargets?.get(id);
  if (v) return v;
  loadPoint(id);
  const o = rec.get(id);
  if (!o) return null;
  const box = o.box || o.pin;
  if (!box) return null;
  const target = {
    ...box,
    id,
    name: o.name,
    hidden: !!(box.hidden || o.val.hide || o.blocked || o.missing || rec.get(o.owner)?.val.hide),
  };
  if (!o.box) {
    target.offset = [o.val.dx || 0, o.val.dy || 0];
    if (o.kind === "point") {
      target.w = target.h = target.width = target.height = 2 * o.val.point;
      target.marker = o.val.marker;
    }
  }
  return target;
}
function pinAt(o) {
  const exact = visualTarget(o.id);
  return exact && !exact.hidden ? exact : null;
}
function placedEnds(v) {
  const sc = (v.scale || 100) / 100,
    a = plus([v.x, v.y], [v.dx || 0, v.dy || 0]);
  return [a, plus(a, turnVector(v.w * sc, v.h * sc, v.angle))];
}
function storeEnds(v, points) {
  const [a, b] = points;
  const span = turnVector(...minus(b, a), -v.angle);
  const k = (v.scale || 100) / 100;
  return { dx: a[0] - v.x, dy: a[1] - v.y, w: span[0] / k, h: span[1] / k };
}
function vectorPins(s) {
  const v = { ...vectorBase(s), ...E[s.id] };
  const a = visualTarget(v.pinFrom),
    b = visualTarget(v.pinTo);
  const refs = [v.pinFrom, v.pinTo].filter(Boolean);
  const blocked = !!((v.pinFrom && (!a || a.hidden)) || (v.pinTo && (!b || b.hidden)));
  const raw = placedEnds(v);
  const style = {
    fromAnchor: v.kind === "text" ? "center" : "edge",
    toAnchor: "edge",
    fromGap: 2,
    toGap: 2,
    ...v,
  };
  function at(node, side, index, other) {
    if (!node) return raw[index];
    const toward = other ? portCenter(other, style) : raw[1 - index];
    const port = portPosition(node, style, side, toward, raw[index]);
    if (v.kind === "text") return port;
    return plus(port, [v[side + "X"] || 0, v[side + "Y"] || 0]);
  }
  return {
    ends: [at(a, "from", 0, b), at(b, "to", 1, a)],
    refs,
    blocked,
    missing: !!((v.pinFrom && !a) || (v.pinTo && !b)),
  };
}
function freeText(s, custom, pins) {
  const { id, name, x, y } = s;
  const attached = pins?.refs.length;
  const xy = attached && !pins.missing ? pins.ends[0] : [x, y];
  const base = { align: "middle", color: paper.ink, size: s.size || 19, ...s };
  const meta = { custom, vector: true, pins, refs: pins?.refs, basePoint: [x, y] };
  if (!attached) return label(id, name, s.text, x, y, s.size || 19, base, meta);
  meta.leaderTarget = visualTarget(E[id]?.pinFrom ?? s.pinFrom);
  const mock = (range) => ({ pos: (v) => v, band: { lo: 0, hi: range }, bind: (r, k) => r[k] });
  const row = { x: xy[0], y: xy[1], text: s.text };
  return annotationLabel(
    id,
    name,
    row,
    { x: "x", y: "y", text: "text" },
    mock(paper.width),
    mock(paper.height),
    { leader: true, leaderMin: 8, follow: true, ...base },
    meta,
    [],
  );
}
function freeStroke(v, pins) {
  if (!pins?.refs.length) return null;
  const offset = [v.dx || 0, v.dy || 0];
  const endpoints = pins.ends.map((p) => minus(p, offset));
  return openStroke(endpoints, v, true);
}
function drawFree(s, custom) {
  const edit = E[s.id];
  const active = (edit?.pinFrom ?? s.pinFrom) || (edit?.pinTo ?? s.pinTo);
  const pins = active ? vectorPins(s) : null;
  const body = drawVector(s, custom, pins);
  if (pins?.blocked) {
    const obj = rec.get(s.id);
    if (obj.val.followHide !== false) {
      obj.blocked = true;
      return "";
    }
  }
  return body;
}
function dropPin(o, side) {
  const v = o.val;
  if (!o.pins) return;
  const key = side === "from" ? "pinFrom" : "pinTo";
  const patch = { [key]: "" };
  if (o.kind === "text") {
    Object.assign(patch, { dx: o.x + (v.dx || 0) - o.basePoint[0], dy: o.y + (v.dy || 0) - o.basePoint[1] });
  } else {
    Object.assign(patch, storeEnds(v, o.pins.ends));
  }
  put(o.id, patch);
}
function releaseFollowers(id) {
  for (const o of rec.values())
    if (o.pins) {
      if (o.val.pinFrom === id) dropPin(o, "from");
      if (o.val.pinTo === id) dropPin(o, "to");
    }
}
function pinDrag(o, d, dx, dy) {
  const from = d.handle === "pinFrom",
    v = d.orig;
  const side = from ? "from" : "to";
  if (v[d.handle]) {
    put(o.id, {
      [side + "X"]: round((v[side + "X"] || 0) + dx),
      [side + "Y"]: round((v[side + "Y"] || 0) + dy),
    });
  } else {
    const ends = placedEnds(v),
      i = from ? 0 : 1;
    ends[i] = plus(ends[i], [dx, dy]);
    put(o.id, storeEnds(v, ends));
  }
}
function pinHandles(o) {
  const ends = o.pins?.ends || placedEnds(o.val);
  const cx = paper.left + (ends[0][0] + ends[1][0]) / 2,
    cy = paper.top + (ends[0][1] + ends[1][1]) / 2;
  return ends
    .map(([x, y], i) =>
      endGrip(
        x + paper.left,
        y + paper.top,
        cx,
        cy,
        i ? "pinTo" : "pinFrom",
        (i ? "终点" : "起点") + (o.val[i ? "pinTo" : "pinFrom"] ? " · 拖动调整相对偏移" : " · 拖动定位"),
        i ? 1 : -1,
      ),
    )
    .join("");
}
function pinPanel(o) {
  if (!o.vector || !["text", "line", "arrow"].includes(o.val.kind)) {
    if (o.pin || o.box || (o.vector && rec.get("paper").vectorTargets?.has(o.id)))
      return '<div class="pinQuick">' + button("pinLabel", "添加跟随标注", "text") + "</div>";
    return "";
  }
  const text = o.kind === "text",
    v = o.val;
  const c = controls(o.id, v);
  let html = "";
  for (const side of text ? ["from"] : ["from", "to"]) {
    const key = side === "from" ? "pinFrom" : "pinTo";
    const end = text ? "文字" : side === "from" ? "起点" : "终点";
    const id = v[key],
      target = visualTarget(id);
    const active = pendingPin?.owner === o.id && pendingPin.side === side;
    if (active) {
      html +=
        '<div class="pinPick"><small>请点选画布中的目标对象</small>' +
        button("pinCancel", "取消选择") +
        "</div>";
      continue;
    }
    if (!id) {
      html += button(key, end + "关联到对象…");
      continue;
    }
    html +=
      `<div class="pinCurrent"><strong>${end}</strong>${target ? `<button class="link" data-pick="${esc(id)}">${esc(target.name)} ↗</button>` : "<span>目标暂不可见</span>"}</div>` +
      '<div class="twobtn">' +
      button(key, "更换目标") +
      button("pinDetach-" + side, "解除关联") +
      "</div>";
    const choices = [
      ["center", "对象中心"],
      ["relative", "相对位置 %"],
    ];
    if (!text) choices.push(["edge", "沿对象边界"]);
    const mode = v[side + "Anchor"] || (text ? "center" : "edge");
    html += c.choice(side + "Anchor", end + "定位", choices, mode);
    if (mode === "relative")
      html +=
        c.num(side + "U", "局部 X %", -100, 200, 0.5, 50) + c.num(side + "V", "局部 Y %", -100, 200, 0.5, 50);
    if (mode === "edge") html += c.num(side + "Gap", "边界留白 px", -60, 120, 0.5, 2);
    if (!text) html += c.range(side + "X", end + " X 偏移") + c.range(side + "Y", end + " Y 偏移");
  }
  if (text && v.pinFrom && (v.fromAnchor || "center") === "center" && v.leader)
    html += c.bool("leaderEdge", "引线从边界出发", true);
  if (v.pinFrom || v.pinTo) html += c.bool("followHide", "跟随目标显隐", true);
  html +=
    "<small>" +
    (text ? "拖动文字调整相对位置。" : "拖动线端可调整位置。") +
    "解除关联时保留当前位置。</small>";
  return section("跟随对象", html, true, "tracking");
}
function pinAction(a, o) {
  if (a === "pinCancel") return cancelPin();
  if (!o) return;
  if (a === "pinLabel") {
    const target = pinAt(o);
    if (!target) return notify("请先显示目标");
    const bar = o.kind === "bar";
    const loc = bar ? { fromAnchor: "relative", fromU: 50, fromV: o.barEnd ?? 0 } : { fromAnchor: "center" };
    const center = portPosition(target, loc, "from", null, target.center);
    const side = center[0] + paper.left > paper.width * 0.68 ? -1 : 1;
    const y = center[1] + paper.top < 105 || (bar && loc.fromV === 100) ? 1 : -1;
    const id = "user" + uid();
    act(() => {
      const item = {
        id,
        kind: "text",
        name: "跟随标注",
        pinFrom: o.id,
        ...loc,
        leader: true,
        color: paper.ink,
        leaderColor: "#60728A",
        size: 16,
        halo: 3,
        leaderMin: 8,
        align: side > 0 ? "start" : "end",
        text: o.name || "新标注",
        x: center[0],
        y: center[1],
        dx: side * Math.min(102, Math.max(38, target.w / 2 + 14)),
        dy: y * (bar ? 44 : Math.min(120, Math.max(36, target.h / 2 + 15))),
      };
      (E.additions ??= []).push(item);
      if (E.order) E.order.push(id);
      selected = [id];
      focusChar = -1;
      tab = "props";
    });
    focusText();
    return;
  }
  if (a.startsWith("pinDetach-")) return act(() => dropPin(o, a.split("-")[1]));
  if (a === "pinFrom" || a === "pinTo") {
    pendingPin = { owner: o.id, side: a === "pinFrom" ? "from" : "to" };
    setMode("pin");
    $("main").classList.remove("mobileRight");
    inspector(true);
    notify("点选要跟随的图形或数据点，Esc 取消");
  }
}
function cancelPin() {
  pendingPin = null;
  setMode("select");
  inspector(true);
}
function pinPointer(id) {
  const { owner, side } = pendingPin;
  const selectedTarget = rec.get(id);
  if (selectedTarget?.refs?.length === 1 && selectedTarget.kind === "text") id = selectedTarget.refs[0];
  const o = rec.get(owner),
    target = visualTarget(id);
  if (!o) return cancelPin();
  if (!target || target.hidden || id === owner) {
    notify("请点选可见的点、矩形、路径或图形。Esc 取消");
    return;
  }
  const key = side === "from" ? "pinFrom" : "pinTo";
  if (o.val[side === "from" ? "pinTo" : "pinFrom"] === id) return notify("请选择另一个目标，Esc 取消");
  const patch = { [key]: id };
  if (o.kind === "text") {
    const anchor = portPosition(target, { fromAnchor: "center", ...o.val }, "from", null, target.center);
    const [dx, dy] = minus([o.x + (o.val.dx || 0), o.y + (o.val.dy || 0)], anchor);
    Object.assign(patch, { dx, dy, leader: o.val.leader ?? true });
  } else {
    patch[side + "X"] = 0;
    patch[side + "Y"] = 0;
  }
  setMode("select");
  act(() => put(owner, patch));
}
