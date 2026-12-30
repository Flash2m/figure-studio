// Closed layout nodes define display regions. Geometry stays separate from
// the data: moving a boundary never recomputes a count or a membership.
function closedNodes() {
  const p = rec.get("paper");
  if (p.closedNodes) return p.closedNodes;
  const out = (p.closedNodes = new Map());
  for (const [id, n] of p.nodes || []) {
    const v = { ...n.appearance.style, ...E[n.id] };
    if (n.kind === "path" && (!v.closed || n.points.length < 3)) continue;
    const c = plus(n.origin, n.offset);
    let raw = nodeOutline(n, {}, n.w / 2, n.h / 2, n.origin);
    if (n.kind === "rect" && n.corner > 0) {
      const r = Math.min(n.corner, n.w / 2, n.h / 2);
      raw = raw.flatMap(([x, y], i) =>
        Array.from({ length: 9 }, (_, j) => {
          const a = Math.PI * (1 + i / 2 + j / 16);
          return [x - Math.sign(x) * r + r * Math.cos(a), y - Math.sign(y) * r + r * Math.sin(a)];
        }),
      );
    }
    const pts = raw?.map((q) => plus(c, turnVector(...q, n.angle)));
    const b = pts ? boundsOf(pts) : { center: c, width: n.w, height: n.h };
    out.set(id, { n, c, pts, b });
  }
  return out;
}
function shapeContains(s, x, y) {
  const p = s.pts;
  if (!p) return Math.hypot(x - s.c[0], y - s.c[1]) <= s.n.w / 2;
  let inside = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const a = p[i],
      b = p[j];
    if (a[1] > y !== b[1] > y && x < a[0] + ((y - a[1]) * (b[0] - a[0])) / (b[1] - a[1])) inside = !inside;
  }
  return inside;
}
// Transform contours into the reference frame of the rotated label once.
// A corner-only test would miss a concave indentation or a small exclusion.
function contourTest(shape, inside, angle, w, h) {
  if (w === 0 && h === 0) return (x, y) => shapeContains(shape, x, y) === inside;
  const [c, s] = turnVector(1, 0, angle);
  const u = (x, y) => x * c + y * s,
    v = (x, y) => -x * s + y * c;
  if (!shape.pts)
    return (x, y) => {
      const dx = x - shape.c[0],
        dy = y - shape.c[1],
        px = Math.abs(u(dx, dy)),
        py = Math.abs(v(dx, dy));
      return inside
        ? Math.hypot(px + w, py + h) <= shape.n.w / 2
        : Math.hypot(Math.max(0, px - w), Math.max(0, py - h)) >= shape.n.w / 2;
    };
  const path = shape.pts.map(([x, y]) => [u(x, y), v(x, y)]);
  const edges = path.map(([x, y], i) => {
    const [a, b] = path[(i + 1) % path.length],
      dx = a - x,
      dy = b - y;
    return [
      Math.min(a, x),
      Math.max(a, x),
      Math.min(b, y),
      Math.max(b, y),
      dx,
      dy,
      dx * y - dy * x,
      Math.abs(dx) * h + Math.abs(dy) * w,
    ];
  });
  return (x, y) => {
    if (shapeContains(shape, x, y) !== inside) return false;
    const a = u(x, y),
      b = v(x, y);
    for (const e of edges) {
      if (e[0] > a + w || e[1] < a - w || e[2] > b + h || e[3] < b - h) continue;
      if (Math.abs(e[4] * b - e[5] * a - e[6]) <= e[7]) return false;
    }
    return true;
  };
}
function regionDelta(shapes, ref, linked) {
  if (!shapes.length || linked) return [0, 0];
  const s = shapes.reduce(
    (p, q) => plus(p, q.n.delta(ref, { followSize: true, followTurn: true })),
    [0, 0],
  );
  return s.map((a) => a / shapes.length);
}
function labelCenter(b) {
  return [(b.left + b.right) / 2, (b.top + b.bottom) / 2];
}
function constrainLabel(v, meta, ref, box, occupied) {
  const here = labelCenter(box),
    state = { ref, center: here, shift: [0, 0] };
  meta.containment = state;
  if (!v.areaRules || v.areaMode === "off" || v.hide || meta.blocked || meta.missing) return;
  const nodes = closedNodes(),
    inside = [],
    outside = [];
  for (const [id, side] of Object.entries(v.areaRules)) {
    const q = nodes.get(id);
    if (!q) {
      meta.areaIssue = "关联轮廓未闭合或不存在，请检查区域约束";
      return;
    }
    if (q.n.hidden && v.areaIgnoreHidden) continue;
    (side === "in" ? inside : outside).push(q);
  }
  if (!inside.length && !outside.length) return;
  const centerOnly = v.areaMode === "center",
    gap = v.areaGap ?? 2;
  const half = (i) => (centerOnly ? 0 : gap + Math.hypot(...minus(box.points[i], box.points[i - 1])) / 2);
  const w = half(1),
    h = half(2);
  const tests = [...inside, ...outside].map((shape, i) =>
    contourTest(shape, i < inside.length, box.angle, w, h),
  );
  const delta =
    v.areaFollow === false || !inside.length
      ? [0, 0]
      : minus(regionDelta(inside, ref, meta.anchor), v.areaBase || [0, 0]);
  if (v.areaFollow !== false && !meta.anchor && inside.length)
    meta.areaOwners = inside.map(shape => shape.n.id);
  const goal = plus(here, delta);
  const a = (box.right - box.left) / 2,
    b = (box.bottom - box.top) / 2;
  let left = a - paper.left,
    top = b - paper.top,
    right = paper.width - a - paper.left,
    bottom = paper.height - b - paper.top;
  for (const {
    b: {
      center: [x, y],
      width,
      height,
    },
  } of inside) {
    left = Math.max(left, x - width / 2);
    right = Math.min(right, x + width / 2);
    top = Math.max(top, y - height / 2);
    bottom = Math.min(bottom, y + height / 2);
  }
  let best,
    fallback,
    dist = Infinity,
    altDist = Infinity;
  function consider(x, y) {
    const d = (x - goal[0]) ** 2 + (y - goal[1]) ** 2;
    if (d >= dist || x < left || x > right || y < top || y > bottom) return;
    for (const test of tests) if (!test(x, y)) return;
    if (v.areaAvoid !== false) {
      const c = { left: x - a, right: x + a, top: y - b, bottom: y + b, angle: box.angle };
      for (const other of occupied) {
        if (
          c.left >= other.right ||
          c.right <= other.left ||
          c.top >= other.bottom ||
          c.bottom <= other.top
        )
          continue;
        if (!c.points) c.points = box.points.map((p) => plus(p, [x - here[0], y - here[1]]));
        if (labelsTouch(c, other)) {
          if (d < altDist) {
            fallback = [x, y];
            altDist = d;
          }
          return;
        }
      }
    }
    best = [x, y];
    dist = d;
  }
  if (v.lock) consider(...here);
  else if (left <= right && top <= bottom) {
    consider(...goal);
    if (dist > 0) {
      const x = clamp(goal[0], left, right),
        y = clamp(goal[1], top, bottom);
      consider(x, y);
      // Local rings handle slight movement. A bounded second pass finds
      // disconnected components, followed by a subpixel refinement.
      for (let r = 1; r <= 128 && r * r <= dist + 1; r *= 1.45) {
        for (let i = 0; i < 32; i++)
          consider(x + r * Math.cos((i * Math.PI) / 16), y + r * Math.sin((i * Math.PI) / 16));
      }
      const sx = Math.max(1, (right - left) / 42),
        sy = Math.max(1, (bottom - top) / 42);
      if (!best || dist > Math.min(sx, sy) ** 2) {
        for (let j = top; j <= bottom; j += sy) for (let i = left; i <= right; i += sx) consider(i, j);
      }
      for (let d = Math.max(sx, sy, 4); d >= 0.2 && (best || fallback); d /= 2) {
        const [cx, cy] = best || fallback;
        for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) consider(cx + i * d, cy + j * d);
      }
    }
  }
  if (!best)
    meta.areaIssue = fallback
      ? "指定区域内文字可能重叠，请调整位置或大小"
      : v.lock
        ? "锁定位置不符合区域约束"
        : "未找到可放置文字的位置，已保留原位。请调整轮廓、间距或字号";
  state.center = best || fallback || here;
  state.shift = minus(state.center, here);
}
function areaMembers(o) {
  return o.scope === "item"
    ? [o]
    : [...rec.values()].filter((t) => t.scope === "item" && t.spec === o.spec && t.containment);
}
function areaLayerName(o) {
  const keys = [...closedNodes().keys()];
  for (const t of areaMembers(o)) keys.push(...Object.keys(t.val.areaRules || {}));
  const sources = [...new Set(keys.map((k) => k.split(".")[0]))];
  const current = o.val.areaLayer;
  return { sources, current: sources.includes(current) ? current : sources[0] };
}
function changeAreas(o, clear = false) {
  const { current } = areaLayerName(o),
    shapes = closedNodes();
  if (!clear && ![...shapes].some(([id, q]) => id.startsWith(current + ".") && !q.n.hidden))
    return notify("请先显示并闭合要绑定的轮廓");
  const members = areaMembers(o);
  act(() => {
    for (const t of members) {
      if (!t.containment) continue;
      const rules = { ...(t.val.areaRules || {}) };
      for (const key of Object.keys(rules)) if (key.startsWith(current + ".")) delete rules[key];
      if (!clear)
        for (const [key, q] of shapes) {
          if (!key.startsWith(current + ".") || q.n.hidden) continue;
          rules[key] = shapeContains(q, ...t.containment.center) ? "in" : "out";
        }
      setAreaRules(t, rules);
    }
  });
}
function setAreaRules(t, rules) {
  const selected = Object.entries(rules)
    .filter(([, v]) => v === "in")
    .map(([id]) => closedNodes().get(id))
    .filter(Boolean);
  const delta = regionDelta(selected, t.containment.ref, t.anchor);
  const areaBase = minus(delta, t.containment.shift);
  put(t.id, { areaRules: rules, areaBase });
}
function constraintPanel(o) {
  if (!o.spec || !["layer", "item"].includes(o.scope) || !rec.get("paper").nodes?.size) return "";
  const members = areaMembers(o),
    { sources, current } = areaLayerName(o);
  const active = members.filter((t) => Object.keys(t.val.areaRules || {}).length);
  if (!current && !active.length) return "";
  const { choice, num, bool } = controls(o.id, o.val);
  let out = choice(
    "areaLayer",
    "轮廓图层",
    sources.map((k) => [k, esc(rec.get("L." + k).name)]),
    current,
  );
  out +=
    '<div class="twobtn">' +
    button("captureAreas", "按当前位置绑定") +
    button("clearAreas", "解除本层约束") +
    "</div>";
  out += "<small>按文字中心记录与所选图层可见轮廓的内外关系。只调整排版，原值和分组不变。</small>";
  if (o.scope === "item") {
    const options = [...closedNodes()]
      .filter(([id]) => id.startsWith(current + "."))
      .map(([id, q]) => [id, esc((rec.get(q.n.id)?.name || id) + " · " + id.split(".")[1])]);
    const k = options.some(([id]) => id === o.val.areaTarget) ? o.val.areaTarget : options[0]?.[0];
    if (k)
      out +=
        controls(o.id, { areaTarget: k }).choice("areaTarget", "指定轮廓", options) +
        controls(o.id, { areaRule: o.val.areaRules?.[k] }).choice("areaRule", "位置关系", [
          ["", "不限"],
          ["in", "必须在内"],
          ["out", "必须在外"],
        ]);
    const rules = Object.entries(o.val.areaRules || {});
    if (rules.length)
      out += `<small>${rules.map(([key, side]) => esc(key) + (side === "in" ? " 内" : " 外")).join("　")}</small>`;
  }
  if (active.length) {
    const issues = active.filter((t) => t.areaIssue);
    out += choice(
      "areaMode",
      "检查范围",
      [
        ["fit", "完整文字框"],
        ["center", "仅文字中心"],
        ["off", "暂停约束"],
      ],
      "fit",
    );
    if (!["center", "off"].includes(o.val.areaMode)) out += num("areaGap", "边界间距 px", 0, 80, 0.5, 2);
    out +=
      bool("areaFollow", "随内部轮廓移动", true) +
      bool("areaAvoid", "避让已有文字", true) +
      bool("areaIgnoreHidden", "忽略已隐藏轮廓", false);
    out += `<small id="areaStatus">${esc(o.areaIssue || "已绑定 " + active.length + " 项　待检查 " + issues.length + " 项")}</small>`;
  }
  return section("文字区域约束", out, !!active.length);
}
