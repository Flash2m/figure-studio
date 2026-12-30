// Coordinate spaces bind related layers to one pair of scales. Geometry is
// computed in data units first, then positioned on paper. This leaves text,
// marker radii and stroke widths independent of the camera.
function spaceRef(spec) {
  return "P." + spec.space;
}
function spaceOptions(def) {
  const tern = def.kind === "ternary",
    polar = def.kind === "polar";
  return {
    dx: 0,
    dy: 0,
    rotation: 0,
    zoom: 100,
    mirror: false,
    lock: false,
    autoFit: true,
    xAxis: def.xAxis || "x",
    yAxis: def.yAxis || "y",
    grid: tern,
    border: tern,
    gridWidth: 1.2,
    gridColor: "#d6dfe9",
    gridOpacity: 1,
    dash: "",
    borderWidth: 1.8,
    borderColor: paper.ink,
    borderDash: "",
    divisions: 5,
    spokes: 12,
    ticks: tern,
    showAngles: false,
    showTitles: tern,
    tickGap: 16,
    tickAngle: 0,
    along: false,
    size: 13,
    font: paper.font,
    tickColor: "#637691",
    titleGap: 28,
    titleSize: 18,
    titleColor: paper.ink,
    titleBold: true,
    digits: -1,
    percent: false,
    order: "012",
    flipTicks: false,
    first: true,
    second: true,
    third: true,
    period: polar ? (def.period ?? 360) : 360,
    radius: def.radius ?? 1,
    ...def.style,
  };
}
function spaceCoordinates(def, axes, tables) {
  const id = "P." + def.id;
  const v = register(id, def.name, "space", spaceOptions(def), { definition: def });
  const X = axes.get(v.xAxis),
    Y = axes.get(v.yAxis);
  const corners = def.corners || [
    [0, 0],
    [100, 0],
    [50, Math.sqrt(3) * 50],
  ];
  const average = (k) => corners.reduce((sum, p) => sum + p[k], 0) / 3;
  const center =
    def.center ||
    (def.kind === "ternary"
      ? [average(0), average(1)]
      : def.kind === "polar"
        ? [0, 0]
        : [(X.v.min + X.v.max) / 2, (Y.v.min + Y.v.max) / 2]);
  const pivot = [X.pos(center[0]), Y.pos(center[1])];
  const origin = plus(pivot, [v.dx, v.dy]);
  const turn = ([x, y]) => turnVector(((v.mirror ? -x : x) * v.zoom) / 100, (y * v.zoom) / 100, v.rotation);
  const project = ([x, y]) => plus(origin, turn(minus([X.pos(x), Y.pos(y)], pivot)));
  const ring=def.kind==="polar" && !X.discrete && !Y.discrete && X.v.axisScale==="linear" &&
    Y.v.axisScale==="linear"?annulus(def,v,tables):null;
  const polar = ([angle, r]) => project(plus(center, turnVector(ring?ring.radius(r):r, 0, (angle * 360) / v.period)));
  const triangle = corners.map(project);
  const ternary = (weights) => {
    const total = weights[0] + weights[1] + weights[2];
    return [0, 1].map((k) => weights.reduce((sum, w, i) => sum + (w * triangle[+v.order[i]][k]) / total, 0));
  };
  const point = def.kind === "polar" ? polar : def.kind === "ternary" ? ternary : project;
  if (v.autoFit && !v.hide) {
    const pts =
      def.kind === "polar"
        ? Array.from({ length: 72 }, (_, i) => polar([(i * v.period) / 72, v.radius]))
        : def.kind === "ternary"
          ? triangle
          : [X.v.min, X.v.max].flatMap((x) => [Y.v.min, Y.v.max].map((y) => project([x, y])));
    fitExtent(Math.max(...pts.map((p) => p[0])), Math.max(...pts.map((p) => p[1])), { autoFit: true });
  }
  const space = { id, def, val: v, kind: def.kind, origin, center, point, X, Y, ring, corners: triangle };
  rec.get(id).space = space;
  const guides = spaceGuides(space);
  return { ...space, ...guides };
}
function spaceDatum(row, enc, end) {
  if (enc.weights != null) {
    const w = (end && enc.weights2) || enc.weights;
    return Array.isArray(w) ? w.map((ch) => field(row, ch)) : field(row, w);
  }
  return ["x", "y"].map((k) => field(row, (end ? enc[k + "2"] : undefined) ?? enc[k]));
}
// An interval in an angle/radius space is a sector. Keep the seam unwrapped,
// e.g. a 20 degree span crossing zero is [350,370].
function polarSector(s, row, enc, v, item) {
  const [a, r0] = spaceDatum(row, enc, false),
    [b, r1] = spaceDatum(row, enc, true);
  const mid = (a + b) / 2,
    r = (r0 + r1) / 2;
  // Preserve the exact projection of legacy files. A manually remapped
  // central hole can collapse the unit circle, so measure at the outer edge.
  const sample=s.ring && s.val.ringHole!=null?s.ring.outer:1;
  const units=Math.hypot(...minus(s.point([mid,sample]),s.origin))/sample;
  const pad = v.insetX / Math.max(0.00001, units);
  if (dimensionGuard(v) === "area") {
    // Do not run past the centre or wrap twice when exchanging angle for depth.
    const factor = clamp(v.span / 100, r ? Math.abs(r1-r0)/(2*r) : 1,
      Math.abs(b-a) ? s.val.period/Math.abs(b-a) : 1);
    v = {...v,span:100*factor,heightSpan:100/factor};
  }
  const da =
    (Math.sign(b - a) *
      Math.max(
        0,
        (Math.abs(b - a) * v.span) / 100 - (pad * s.val.period) / (Math.PI * 2 * Math.max(1e-9, Math.abs(r))),
      )) /
    2;
  const dr = Math.max(0, (Math.abs(r1 - r0) * (v.heightSpan ?? 100)) / 100 - v.insetY / Math.max(.00001,units)) / 2;
  const curve = (radius, sign) => {
    if (!radius) return [s.origin];
    const segments = clamp(Math.ceil((360 * Math.abs(da)) / s.val.period), 2, 360);
    return Array.from({ length: segments + 1 }, (_, i) =>
      s.point([mid + sign * da * ((2 * i) / segments - 1), radius]),
    );
  };
  const points = curve(r + dr, 1).concat(curve(Math.max(0, r - dr), -1));
  if (item) {
    item.pin = outlinePin(points, true, v.angle);
    item.pin.center = item.pin.origin = s.point([mid, r]);
  }
  const d = pathCommands(points, false, true);
  return around(path(d, v.noFill ? "none" : v.color, v.stroke, v.thick, v.dash), s.point([mid, r]), v.angle);
}
function spaceGuides(s) {
  const { id, def, val: v, origin, point } = s;
  const group = (g) => (g && !v.hide ? `<g data-id="${id}">${g}</g>` : "");
  let grid = "",
    border = "",
    labels = "",
    outline = "";
  const n = v.divisions;
  const trace = (ps) => path(pathCommands(ps), "none", v.gridColor, v.gridWidth, v.dash);
  const tick = (value, angular = false) =>
    (v.digits < 0 ? String(round(value)) : value.toFixed(v.digits)) +
    (angular ? (v.period === 360 ? "°" : "") : v.percent ? "%" : "");
  const tag = (key, name, text, pt, angle = 0, title = false) => {
    const size = title ? v.titleSize : v.size;
    const offset = title ? 0 : v.tickAngle;
    const a = normalAngle(angle + (Math.abs(normalAngle(angle)) > 90 ? 180 : 0) + offset);
    const xy = plus(pt, turnVector(0, 0.34 * size, a));
    const tid = id + "." + key;
    const item = label(
      tid,
      name,
      text,
      ...xy,
      size,
      {
        ...textFace(v),
        color: title ? v.titleColor : v.tickColor,
        bold: title ? v.titleBold : v.bold,
        angle: a,
      },
      { tree: false, spaceOwner: id },
    );
    const m = rec.get(tid).val;
    if (item && !v.hide) {
      labels += item;
      const box = labelPolygon(xy[0] + (m.dx || 0), xy[1] + (m.dy || 0), paintedMetrics(m.text, m), m, 0);
      (rec.get("paper").fixedLabels ??= []).push(box);
      fitExtent(box.right, box.bottom, { autoFit: v.autoFit });
    }
  };
  const unit = (vec) => {
    const r = Math.hypot(...vec) || 1;
    return vec.map((q) => q / r);
  };
  const step = (a, vec, h) =>
    plus(
      a,
      unit(vec).map((q) => q * h),
    );
  const tickKey = (i, j) => {
    const gcd = (a, b) => (b ? gcd(b, a % b) : a);
    const d = gcd(i, j);
    return i / d + "of" + j / d;
  };
  if (def.kind === "ternary") {
    const axes = [0, 1, 2].map((k) => point([0, 1, 2].map((j) => +(k === j))));
    const names = def.titles || ["A", "B", "C"];
    s.edgePoints = axes;
    outline = pathCommands(axes, false, true);
    for (let i = 0; i < 3; i++) {
      const a = axes[i],
        d = v.flipTicks ? 2 : 1,
        b = axes[(i + d) % 3],
        c = axes[(i + 3 - d) % 3];
      if (v.showTitles)
        tag("title" + i, "端元 · " + names[i], names[i], step(a, minus(a, origin), v.titleGap), 0, true);
      if (!v[["first", "second", "third"][i]]) continue;
      const edge = minus(a, b);
      let normal = [edge[1], -edge[0]];
      const inside = minus(c, a);
      if (inside[0] * normal[0] + inside[1] * normal[1] > 0) normal = normal.map((x) => -x);
      for (let j = 1; j < n; j++) {
        const t = j / n;
        const mix = (p) => p.map((x, k) => x + (a[k] - x) * t);
        const x = mix(b),
          y = mix(c);
        if (v.grid) grid += trace([x, y]);
        if (v.ticks)
          tag(
            "tick" + i + "." + tickKey(j, n),
            names[i] + " · 刻度",
            tick(t * 100),
            step(x, normal, v.tickGap),
            v.along ? unitAngle(edge) : 0,
          );
      }
    }
  }
  if (def.kind === "polar") {
    const curve = (r) => Array.from({ length: 180 }, (_, i) => point([(i * v.period) / 180, r]));
    s.edgePoints = curve(v.radius);
    outline = pathCommands(s.edgePoints, false, true);
    for (let i = 0; i < v.spokes; i++) {
      const angle = (i * v.period) / v.spokes;
      const end = point([angle, v.radius]);
      if (v.grid && v.second) grid += trace([origin, end]);
      if (v.showAngles)
        tag(
          "theta." + tickKey(i, v.spokes),
          "角度刻度",
          tick(angle, true),
          step(end, minus(end, origin), v.tickGap),
          v.along ? unitAngle(minus(end, origin)) + 90 : 0,
        );
    }
    for (let j = 1; j <= n; j++) {
      const r = (v.radius * j) / n;
      if (v.grid && v.first && j < n) grid += trace([...curve(r), point([0, r])]);
      if (v.ticks) {
        const p = point([v.flipTicks ? v.period / 2 : 0, r]);
        const angle = unitAngle(minus(p, origin));
        tag(
          "radius." + tickKey(j, n),
          "径向刻度",
          tick(v.percent ? (r / v.radius) * 100 : r),
          plus(p, turnVector(0, -v.tickGap, angle)),
          v.along ? angle : 0,
        );
      }
    }
  }
  if (outline && v.border)
    border = `<g data-outline="${id}">${path(outline, "none", v.borderColor, v.borderWidth, v.borderDash)}${path(outline, "none", "transparent", Math.max(8, v.borderWidth))}</g>`;
  const gridGroup = grid ? `<g data-grid="${id}" opacity="${v.gridOpacity}">${grid}</g>` : "";
  return { grid: group(gridGroup), svg: group(border + labels), outline };
}
function spaceList(id) {
  if (!f.spaces?.length) return "";
  const items = f.spaces.filter((s) => !id || s.id === id);
  return (
    '<div class="kindList cross">' +
    items.map((s) => layerPick("P." + s.id, "坐标系 · " + s.name)).join("") +
    "</div>"
  );
}
function spacePanel(o) {
  const { id, val: v, definition: def } = o;
  const { num, choice, bool, color, size, dash, pos } = controls(id, v);
  const tern = def.kind === "ternary",
    polar = def.kind === "polar";
  const types = { polar: "极坐标", ternary: "三元坐标", plane: "平面坐标" };
  const layers = f.layers.filter((l) => l.space === def.id);
  let intro =
    "<small>拖中心点平移，拖上方圆点旋转，拖右侧方点缩放。按住 Shift 每 15° 对齐。文字字号、线宽和数据保持原值。</small>";
  let main =
    num("rotation", "旋转 °", -180, 180, 0.5) +
    num("zoom", "缩放 %", 1, 400, .01) +
    bool("mirror", "水平镜像") +
    pos() +
    '<div class="twobtn">' +
    button("spaceReset", "恢复位置与角度") +
    layerPick("plot", "绘图区比例") +
    "</div>";
  if (tern) {
    const labels = def.titles || ["A", "B", "C"];
    const options = ["012", "021", "102", "120", "201", "210"].map((order) => [
      order,
      [0, 1, 2].map((i) => esc(labels[order.indexOf(i)])).join(" → "),
    ]);
    main +=
      choice("order", "端元顺序", options) +
      "<small>以原始三个顶点为序。按各行总量归一化，轴值表示百分比。</small>";
  }
  if (polar)
    main += ringControls(o)+
      num("period", "一圈的值", 1e-8, 1e9, "any", 360, false) +
      num("radius", "外圈半径", 1e-8, 1e9, "any", 1, false);
  let out = section(
    types[def.kind] + " · " + layers.length + " 层",
    intro +
      main +
      bool("autoFit", "自动扩展右侧和下方") +
      bool("lock", "锁定拖动") +
      bool("hide", "隐藏整个坐标系"),
    true,
    "space",
  );
  if (tern || polar) {
    const names = def.titles || ["A", "B", "C"];
    const individual = tern
      ? ["first", "second", "third"].map((key, i) => bool(key, esc(names[i]) + " 刻度与网格")).join("")
      : bool("first", "显示内圈") + bool("second", "显示辐射线");
    out += section(
      "网格与边界",
      bool("grid", "显示网格") +
        num("divisions", polar ? "径向等分" : "等分数量", 2, 40, 1) +
        (polar ? num("spokes", "角度等分", 2, 72, 1) : "") +
        individual +
        color("gridColor", "网格颜色") +
        num("gridWidth", "网格线宽", 0, 12, 0.1) +
        num("gridOpacity", "网格不透明度", 0, 1, 0.01) +
        dash() +
        bool("border", "显示外框") +
        color("borderColor", "边界颜色") +
        num("borderWidth", "边界线宽", 0, 18, 0.1) +
        choice("borderDash", "边界线型", [
          ["", "实线"],
          ["6 4", "虚线"],
          ["1 3", "点线"],
        ]),
      true,
      "spaceGrid",
    );
    out += section(
      "坐标文字",
      bool("ticks", polar ? "半径刻度" : "显示刻度") +
        (polar ? bool("showAngles", "显示角度刻度") : "") +
        bool("flipTicks", polar ? "半径刻度换边" : "刻度换边") +
        bool("percent", "显示百分比") +
        num("digits", "小数位数", -1, 6, 1) +
        "<small>−1 自动精简尾零。可单独点选或拖动图中的文字。</small>" +
        typeControls({ choice, bool, num }, "刻度加粗") +
        size("刻度字号") +
        color("tickColor", "刻度颜色") +
        num("tickGap", "刻度间距", -100, 150, 0.5) +
        bool("along", polar ? "沿切线和半径" : "沿边线排列") +
        num("tickAngle", "附加角度 °", -180, 180, 0.5) +
        (tern
          ? bool("showTitles", "显示端元名") +
            num("titleSize", "端元字号", 2, 100, 0.5) +
            color("titleColor", "端元颜色") +
            bool("titleBold", "端元加粗") +
            num("titleGap", "端元间距", -100, 180, 0.5)
          : ""),
      true,
      "spaceText",
    );
  }
  const options = axisDefinitions().filter((a) => !a.labels);
  let fields = "";
  for (const key of ["x", "y"]) {
    const list = options.filter((a) => a.key === key);
    if (list.length > 1)
      fields += choice(
        key + "Axis",
        key.toUpperCase() + " 轴",
        list.map((a) => [a.id, esc(a.name)]),
      );
  }
  return (
    out +
    section(
      "联动图层",
      fields +
        '<div class="kindList">' +
        layers.map((l) => layerPick("L." + l.id, l.name)).join("") +
        "</div>",
      true,
      "spaceMembers",
    )
  );
}
function spaceHandles(o) {
  const s = o.space,
    v = o.val;
  const origin = plus(s.origin, [paper.left, paper.top]);
  const radius = clamp((Math.min(s.X.band.size, s.Y.band.size) * 0.4 * v.zoom) / 100, 40, 350);
  const at = (x, y) => plus(origin, turnVector(x, y, v.rotation));
  const a = at(0, -radius),
    b = at(radius, 0);
  const [p, q] = origin;
  return (
    `<svg class="space-handles" width="${paper.width * zoom}" height="${paper.height * zoom}" aria-hidden="true"><path d="M${a[0] * zoom} ${a[1] * zoom} L${p * zoom} ${q * zoom} L${b[0] * zoom} ${b[1] * zoom}" fill="none" stroke="#5565d8" stroke-opacity=".75" stroke-dasharray="4 4"/></svg>` +
    dot(...origin, "spacePan", "平移坐标系") +
    dot(...a, "spaceTurn", "旋转 · Shift 每 15° 对齐") +
    dot(...b, "spaceScale", "等比缩放")+ringHandles(s)
  );
}
function dragSpace(o, d, dx, dy, snap) {
  const v = d.orig;
  if (v.lock) return;
  const p = minus([d.x, d.y], d.spaceOrigin),
    q = plus(p, [dx, dy]);
  if (d.handle==="spaceInner" || d.handle==="spaceOuter") {
    const r=d.ring??=ringGeometry(o.space);
    if (!r) return;
    const outer=d.handle==="spaceOuter";
    const n=(outer?r.diameter:r.hole)+2*(dx*r.unit[0]+dy*r.unit[1]);
    return ringSize(o,outer?"outerPx":"innerPx",round(n),r);
  }
  if (d.handle === "spacePan") put(o.id, { dx: round(v.dx + dx), dy: round(v.dy + dy) });
  if (d.handle === "spaceTurn") {
    const angle = v.rotation + unitAngle(q) - unitAngle(p);
    put(o.id, { rotation: round(normalAngle(snap ? 15 * Math.round(angle / 15) : angle)) });
  }
  if (d.handle === "spaceScale")
    put(o.id, { zoom: clamp(round((v.zoom * Math.hypot(...q)) / Math.max(1, Math.hypot(...p))), 1, 400) });
}
