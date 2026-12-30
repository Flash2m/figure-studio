// Labels can avoid visible data points independently of text-to-text collision.
// Bin the centres once per render and test circles against each rotated label.
// A manual offset is an explicit choice and takes priority over placement.
function pointGrid() {
  const cells = new Map(),
    size = 48;
  let largest = 0;
  const segments = [];
  const segment = (a, b, r) => segments.push([a[0], a[1], r, b[0], b[1]]);
  const index = (n) => Math.floor(n / size);
  function add(p, r, marker) {
    if (!r || !p.every(Number.isFinite)) return;
    const d = r * ({ square: 1.42, diamond: 1.3, triangle: 1.45 }[marker] || 1);
    const key = index(p[0]) + "," + index(p[1]);
    largest = Math.max(largest, d);
    if (!cells.has(key)) cells.set(key, []);
    cells.get(key).push([p[0], p[1], d]);
  }
  function near(p, want) {
    const bag = [],
      r = want + largest;
    if (segments.length)
      return segments.filter(
        ([x, y, d, u, v]) =>
          Math.max(x, u) + d >= p[0] - r &&
          Math.min(x, u) - d <= p[0] + r &&
          Math.max(y, v) + d >= p[1] - r &&
          Math.min(y, v) - d <= p[1] + r,
      );
    if (!p.every(Number.isFinite) || r > 5000) return [...cells.values()].flat();
    for (let i = index(p[0] - r); i <= index(p[0] + r); i++) {
      for (let j = index(p[1] - r); j <= index(p[1] + r); j++) {
        const cell = cells.get(i + "," + j);
        if (cell) for (const pt of cell) bag.push(pt);
      }
    }
    return bag;
  }
  return { add, segment, near };
}
// The visible stroke follows the same vertices as the renderer. A curve
// is sampled for label placement only. Its exported SVG stays parametric.
function strokeGuide(points, v) {
  if (!v.route || v.route === "original") return points;
  const p = routePoints(points[0], points.at(-1), v);
  if (!["curveX", "curveY", "arc"].includes(v.route)) return p;
  return Array.from({ length: 25 }, (_, i) => {
    let temp = p;
    const t = i / 24;
    while (temp.length > 1)
      temp = temp.slice(1).map(([x, y], k) => [temp[k][0] * (1 - t) + x * t, temp[k][1] * (1 - t) + y * t]);
    return temp[0];
  });
}
function crossesBox(x, y, u, v, l, r, top, bottom) {
  // Clip a segment in local label coordinates, including a stroke margin.
  const dx = u - x,
    dy = v - y;
  let a = 0,
    b = 1;
  if (Math.abs(dx) < 1e-10) {
    if (x < l || x > r) return false;
  } else {
    const low = (l - x) / dx,
      high = (r - x) / dx;
    a = Math.max(a, Math.min(low, high));
    b = Math.min(b, Math.max(low, high));
  }
  if (Math.abs(dy) < 1e-10) return a <= b && y >= top && y <= bottom;
  const m = (top - y) / dy,
    n = (bottom - y) / dy;
  return Math.max(a, Math.min(m, n)) <= Math.min(b, Math.max(m, n));
}
function collectLayerPoints(plans, nodes, lines = false) {
  const field = pointGrid();
  if (lines)
    for (const space of new Set(plans.map((p) => p.axes.X.space))) {
      const pts = space?.edgePoints;
      if (pts && space.val.border && !space.val.hide)
        pts.forEach((p, i) => field.segment(p, pts[(i + 1) % pts.length], space.val.borderWidth / 2));
    }
  for (const plan of plans) {
    const {
      spec,
      axes: { X, Y },
    } = plan;
    if (plan.off || (lines ? !["rule", "path"].includes(spec.mark) : spec.mark !== "point")) continue;
    for (const row of plan.rows) {
      const id = "M." + spec.id + "." + row.id;
      const o = rec.get(id);
      const node = nodes.get(spec.id + "." + row.id);
      const paint = o ? null : node?.appearance || rowAppearance(plan, row);
      const v = o?.val || { ...paint.style, ...E[id] };
      if (
        v.hide ||
        v.opacity === 0 ||
        o?.blocked ||
        o?.effectiveAlpha === 0 ||
        paint?.hidden ||
        paint?.alpha === 0
      )
        continue;
      const move = [v.dx || 0, v.dy || 0];
      const link = o || (node ? { box: node } : bindLayout(spec, row, v, nodes));
      if (link.missing) continue;
      if (lines) {
        if (!(v.thick > 0)) continue;
        let state = o?.vertexState;
        if (!state && spec.mark === "path")
          state = vertexPath(spec.encode,row,markVertices(spec.encode,row,X,Y,v,link),v,link);
        if (state?.closed) continue;
        if (!state) {
          const from = vertex(X, Y, row, spec.encode),
            to = vertex(X, Y, row, spec.encode, true);
          state = {runs:[o?.pin?.points || vectorEndpoints(link.endpoints ? link.endpoints(from, to) : [from, to], v)]};
        }
        for (const run of state.runs) {
          const points = strokeGuide(run,vertexStyle(v,state)).map((p) => plus(p, move));
          for (let i = 1; i < points.length; i++) {
            const p = points[i - 1],
              q = points[i];
            if (
              plan.lv.clip &&
              (Math.max(p[0], q[0]) < X.band.lo ||
                Math.min(p[0], q[0]) > X.band.hi ||
                Math.max(p[1], q[1]) < Y.band.lo ||
                Math.min(p[1], q[1]) > Y.band.hi)
            )
              continue;
            field.segment(p, q, v.thick / 2);
          }
        }
        continue;
      }
      const from = o?.pin?.center || vertex(X, Y, row, spec.encode);
      if(!o?.pin&&plan.stack?.positions.has(row.id))from[1]=plan.stack.positions.get(row.id);
      const p = !o?.pin && link.anchor ? link.anchor(from) : from;
      const xy = plus(p, move);
      if (plan.lv.clip && (xy[0] < X.band.lo || xy[0] > X.band.hi || xy[1] < Y.band.lo || xy[1] > Y.band.hi))
        continue;
      field.add(xy, (o?.visibleRadius ?? resolvedRadius(v,link,p,id)) + (v.thick || 0) / 2, v.marker);
    }
  }
  return field;
}
function collectScatterPoints(theme, X, Y) {
  const grid = pointGrid();
  for (const g of f.groups) {
    const id = "g." + g.id,
      group = { ...theme, ...E[id] };
    if (group.hide) continue;
    g.values.forEach((pair, i) => {
      const point = E[id + ".p" + i];
      if (point?.hide || !(point?.opacity ?? group.alpha ?? 1)) return;
      const p = [X.pos(pair[0]), Y.pos(pair[1])];
      if (p[0] < X.band.lo || p[0] > X.band.hi || p[1] < Y.band.lo || p[1] > Y.band.hi) return;
      grid.add(
        p,
        (point?.point ?? group.point) + (point?.border ?? group.border ?? 0) / 2,
        point?.marker || group.marker,
      );
    });
  }
  return grid;
}
function clearPlacement(start, base, m, dir, v, occupied) {
  const owner = rec.get("paper");
  const grid = v.avoidPoints ? (owner.pointGrid ??= owner.buildPointGrid?.()) : null;
  const lines = v.avoidLines ? (owner.segmentGrid ??= owner.buildSegmentGrid?.()) : null;
  const distance = clamp(v.avoidRange ?? 84, 0, 500),
    pad = (v.avoidPadding ?? 2) + (v.halo || 0) / 2;
  const center = plus(base, start);
  const windowSize = distance + m.width + pad + m.up + m.down;
  const points = grid?.near(center, windowSize) || [],
    segments = lines?.near(center, windowSize) || [];
  const [c, s] = turnVector(1, 0, dir.angle);
  const left = dir.align === "middle" ? -m.width / 2 : dir.align === "end" ? -m.width : 0;
  let best = start,
    score = Infinity;
  function test(delta) {
    const offset = plus(start, delta);
    const [x, y] = plus(base, offset);
    const box = labelPolygon(x, y, m, dir, pad);
    const outside =
      box.left + paper.left < 0 ||
      box.right + paper.left > paper.width ||
      box.top + paper.top < 0 ||
      box.bottom + paper.top > paper.height;
    let n = (outside ? 1000000 : 0) + (v.avoid && occupied.some((b) => labelsTouch(box, b)) ? 100000 : 0);
    for (const [a, b, r] of points) {
      const u = c * (a - x) + s * (b - y),
        z = -s * (a - x) + c * (b - y);
      const dx = u - clamp(u, left, left + m.width),
        dy = z - clamp(z, -m.up, m.down);
      if (dx * dx + dy * dy < (r + pad) ** 2) n++;
      if (n >= score) break;
    }
    if (n < score)
      for (const [a, b, r, u, z] of segments) {
        const g = r + pad;
        if (
          crossesBox(
            c * (a - x) + s * (b - y),
            -s * (a - x) + c * (b - y),
            c * (u - x) + s * (z - y),
            -s * (u - x) + c * (z - y),
            left - g,
            left + m.width + g,
            -m.up - g,
            m.down + g,
          )
        )
          n++;
        if (n >= score) break;
      }
    if (n < score) {
      best = offset;
      score = n;
    }
    return !n;
  }
  if (test([0, 0])) return start;
  const step = Math.max(6, Math.min(16, v.size * 0.66));
  for (let i = 1; i <= Math.ceil(distance / step); i++) {
    for (const a of [0, 180, 90, -90, 45, -45, 135, -135, 22.5, -22.5, 157.5, -157.5]) {
      const angle = (dir.around ? dir.radial : -90) + a;
      if (test(turnVector(Math.min(i * step, distance), 0, angle))) return best;
    }
  }
  return best;
}
function manualPositions(o) {
  if (
    o.kind !== "dataLabels" &&
    o.scope !== "layer" &&
    o.scope !== "kind" &&
    o.scope !== "subset" &&
    !(f.type === "umap" && ["group", "series"].includes(o.kind))
  )
    return [];
  const found = [];
  for (const [id, edit] of Object.entries(E)) {
    if (edit?.dx == null && edit?.dy == null) continue;
    const member = rec.get(id);
    if (!member || member.kind !== "text" || member.val.lock) continue;
    if (
      (o.kind === "dataLabels" && member.owner === o.id) ||
      (o.scope === "layer" && member.spec?.id === o.spec.id) ||
      (o.scope === "kind" && member.mark === "text") ||
      (o.scope === "subset" && member.subset === o.id) ||
      (o.kind === "group" && member.owner === o.id) ||
      (o.kind === "series" && member.owner?.startsWith("g."))
    )
      found.push(id);
  }
  return found;
}
function releaseLabelPositions(o) {
  act(() => {
    for (const id of manualPositions(o)) {
      delete E[id].dx;
      delete E[id].dy;
    }
  });
}
function avoidancePanel(o) {
  const v = o.val,
    c = controls(o.id, v);
  const { buildPointGrid: points, buildSegmentGrid: lines } = rec.get("paper");
  if (
    !(points || lines) ||
    !(o.mark === "text" || o.leaderInfo || (f.type === "umap" && ["series", "group"].includes(o.kind)))
  )
    return "";
  const positioned = o.kind === "text" && (E[o.id]?.dx != null || E[o.id]?.dy != null);
  const count = manualPositions(o).length;
  const note = positioned
    ? "当前使用手动位置。点「恢复位置」后自动避让才会生效。"
    : "优先保留原位。空间不足时，选择遮挡较少的位置。";
  return section(
    "标记避让",
    (points ? c.bool("avoidPoints", "文字避开数据点") : "") +
      (lines ? c.bool("avoidLines", "文字避开线条") : "") +
      (v.avoidPoints || v.avoidLines
        ? c.num("avoidPadding", "标记留白 px", 0, 40, 0.5, 2) +
          c.num("avoidRange", "最大移动 px", 0, 300, 1, 84) +
          "<small>" +
          note +
          "</small>" +
          (count && o.kind !== "dataLabels"
            ? button("releaseLabels", "恢复自动位置 · " + count) +
              "<small>仅清除未锁定文字的单独位置，不改变内容和格式。</small>"
            : "")
        : ""),
    true,
    "avoidPoints",
  );
}
