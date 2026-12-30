// Selections live in source coordinates. A view transform, label drag or
// colour change does not affect the denominator. Excluding hidden items
// is an explicit, reversible choice.
const regionDefaults = {
  display: "both",
  digits: 1,
  prefix: "",
  suffix: "",
  includeEdge: true,
  rectMatch: "center",
  excludeHidden: false,
  raise: true,
  relatedRaise: true,
  showLabel: true,
  color: "#16578a",
  thick: 2,
  dash: "",
  fillAlpha: 0.035,
  opacity: 1,
  related: "none",
  relatedLayer: "",
  relatedWidth: 1.8,
  relatedEdge: "#ffffff",
  relatedScale: 100,
  highlightEdge: "#ffffff",
  highlightScale: 100,
  highlight: "stroke",
  insideColor: "#088f85",
  highlightWidth: 1.8,
  labelSide: "top",
  gap: 12,
};
function regionDefs() {
  return [...(f.regions || []), ...(E.addedRegions || [])];
}
function regionEligible(spec) {
  if (!["point","rect"].includes(spec?.mark) || spec.layout || spec.space) return false;
  const fields=regionFields(spec);
  return fields.some((k)=>typeof k === "string") &&
    fields.every((k)=>typeof k === "string" || (spec.mark === "rect" && Number.isFinite(k)));
}
function rectangleVertices(vertices) {
  const [[x, y], [u, v]] = vertices;
  return [
    [x, y],
    [u, y],
    [u, v],
    [x, v],
  ];
}
function regionBounds(points) {
  const x = points.map((p) => p[0]),
    y = points.map((p) => p[1]);
  return [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)];
}
function boxCorners(a, b) {
  return [
    [Math.min(a[0], b[0]), Math.min(a[1], b[1])],
    [Math.max(a[0], b[0]), Math.max(a[1], b[1])],
  ];
}
function regionTurn([x, y], [u, v], [i, j]) {
  return (u - x) * (j - y) - (v - y) * (i - x);
}
function onSegment(a, b, c) {
  return [0, 1].every((i) => c[i] >= Math.min(a[i], b[i]) && c[i] <= Math.max(a[i], b[i]));
}
function properRegion(shape, vertices) {
  if (!vertices.every((p) => p.length === 2 && p.every(Number.isFinite))) return false;
  if (shape === "rect") return vertices.length === 2 && vertices[0].every((x, i) => x < vertices[1][i]);
  const n = vertices.length;
  if (n < 3 || new Set(vertices.map((p) => p.join(","))).size !== n) return false;
  let area = 0;
  for (let i = 0; i < n; i++) {
    const a = vertices[i],
      b = vertices[(i + 1) % n],
      prev = vertices[(i + n - 1) % n];
    area += regionTurn(vertices[0], a, b);
    if (regionTurn(prev, a, b) === 0 && !onSegment(prev, b, a)) return false;
    for (let j = i + 2; j < n; j++) {
      if (!i && j === n - 1) continue;
      const c = vertices[j],
        d = vertices[(j + 1) % n],
        ac = regionTurn(a, b, c),
        ad = regionTurn(a, b, d),
        ca = regionTurn(c, d, a),
        cb = regionTurn(c, d, b);
      if (
        (!ac && onSegment(a, b, c)) ||
        (!ad && onSegment(a, b, d)) ||
        (!ca && onSegment(c, d, a)) ||
        (!cb && onSegment(c, d, b)) ||
        (Math.sign(ac) * Math.sign(ad) < 0 && Math.sign(ca) * Math.sign(cb) < 0)
      )
        return false;
    }
  }
  return !!area && Number.isFinite(area);
}
function regionPredicate(v) {
  const vertices = v.vertices;
  const [x, y, u, w] = regionBounds(vertices);
  return (i, j) => {
    if (i < x || i > u || j < y || j > w) return false;
    if (v.shape === "rect") return v.includeEdge || (i > x && i < u && j > y && j < w);
    let inside = false;
    const p = [i, j];
    for (let k = 0; k < vertices.length; k++) {
      const a = vertices[k],
        b = vertices[(k + 1) % vertices.length];
      const cross = regionTurn(a, b, p);
      // Scale the boundary tolerance to the operands of the determinant.
      const tol =
        8 * Number.EPSILON * (Math.abs((b[0] - a[0]) * (j - a[1])) + Math.abs((b[1] - a[1]) * (i - a[0])));
      if (Math.abs(cross) <= tol && onSegment(a, b, p)) return v.includeEdge;
      if (a[1] > j !== b[1] > j && cross > 0 === b[1] > a[1]) inside = !inside;
    }
    return inside;
  };
}
function regionSummary(v, total, n) {
  const fraction = n + "/" + total;
  const percent = total ? ((100 * n) / total).toFixed(v.digits) + "%" : "—";
  const text = { count: String(n), fraction, percent, both: fraction + " · " + percent }[v.display];
  return { n, total, percent, text: v.prefix + text + v.suffix };
}
function regionView(v, axes) {
  const data = v.shape === "rect" ? rectangleVertices(v.vertices) : v.vertices;
  return data.map(([a, b]) => [axes.X.pos(a), axes.Y.pos(b)]);
}
function regionFitsAxes(axes, vertices) {
  return vertices.every(
    ([x, y]) =>
      Number.isFinite(x) &&
      Number.isFinite(y) &&
      (axes.X.v.axisScale !== "log" || x > 0) &&
      (axes.Y.v.axisScale !== "log" || y > 0),
  );
}
// A straight segment in a source table need not be straight on a nonlinear
// axis. Subdivide the edge in source units to keep the painted area and the
// membership predicate consistent. Only the real vertices get edit handles.
function projectedBoundary(v, axes, view) {
  const { X, Y } = axes;
  const curved = [X, Y].some((a) => a.v.axisScale === "log" || a.v.axisScale === "symlog");
  const cuts = [X, Y].map((a) => [...(a.fold?.breaks || []), ...(a.discrete?.gap ? a.v.breaks.map((i) => i - 0.5) : [])]);
  if (v.shape === "rect" || v.vertices.length < 3 || (!curved && !cuts[0].length && !cuts[1].length))
    return view;
  const pts = v.vertices,
    n = pts.length,
    out = [];
  const push = (p) => {
    if (!out.length || Math.hypot(...minus(p, out.at(-1))) > 1e-9) out.push(p);
  };
  function edge(a, b, p, q, level) {
    if (!curved) {
      push(p);
      return;
    }
    const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    const u = [X.pos(m[0]), Y.pos(m[1])];
    const [x, y] = minus(q, p),
      [i, j] = minus(u, p);
    const error = Math.abs(x * j - y * i) / (Math.hypot(x, y) || 1);
    if (level < 2 || (level < 15 && error > 0.075)) {
      edge(a, m, p, u, level + 1);
      edge(m, b, u, q, level + 1);
    } else push(p);
  }
  pts.forEach((a, i) => {
    const j = (i + 1) % n,
      b = pts[j],
      d = minus(b, a);
    // A category break has two pixel positions at one data value. Draw
    // the incoming and outgoing limits; only bridge over actual whitespace.
    const stops = [0, 1];
    for (let k = 0; k < 2; k++) {
      if (!d[k]) continue;
      for (const cut of cuts[k]) {
        const t = (cut - a[k]) / d[k];
        if (t > 0 && t < 1) stops.push(t);
      }
    }
    stops.sort((u, w) => u - w);
    const at = (t) => [a[0] + t * d[0], a[1] + t * d[1]];
    const project = (r, sign) => [X.pos(r[0], d[0] * sign), Y.pos(r[1], d[1] * sign)];
    push(view[i]);
    for (let k = 1; k < stops.length; k++) {
      if (stops[k] - stops[k - 1] < 1e-12) continue;
      const u = at(stops[k - 1]),
        w = at(stops[k]);
      const p = project(u, 1),
        q = project(w, -1);
      edge(u, w, p, q, 0);
      if (k < stops.length - 1 || Math.hypot(...minus(q, view[j])) > 1e-9) push(q);
    }
  });
  return out;
}
function regionToData(axes, point) {
  return [axes.X.invert(point[0]), axes.Y.invert(point[1])];
}
// Linking is a display join, independent of membership and denominator.
// Keep legacy explicit bundle joins. A sample-wide styling collection need
// not widen a one-record selection on another layer.
function regionLinks(o, spec, tables, marks) {
  const v=o.val, rows=tables[spec.data], markId=(key)=>"M."+spec.id+"."+key;
  const sourceIds=new Set(rows.map((r)=>r.id)), selectedIds=new Set(o.members);
  const peers=f.layers.filter((l)=>l!==spec);
  const linked=new Set(knownBundles().length ? companions(rows.map((r)=>markId(r.id))) : []);
  const usable=(a)=>a!=null && a!=="";
  const byField=(s,r)=>s.encode.bundle && r[s.encode.bundle];
  const allKeys=new Set(rows.map((r)=>byField(spec,r)).filter(usable));
  o.relatedIds=[];
  o.statIds=new Set();
  o.relatedHidden=[];
  o.relatedLayers=[];
  o.joinChoices=[];
  const candidates={
    bundle:(s,r)=>linked.has("M."+s.id+"."+r.id),
    encoded:(s,r)=>allKeys.has(byField(s,r)),
    row:(s)=>s.data===spec.data,
    id:(s,r)=>sourceIds.has(r.id),
  };
  const options=[
    ["row","同一数据表 · 同一行"],
    ["encoded","仅匹配集合字段值"],
    ["bundle","所有直接关联集合"],
    ["id","按记录 ID（可跨表）"],
  ];
  for (const [k,name] of options) {
    const possible=k==="id" ? peers.some((s)=>s.data!==spec.data && tables[s.data].some((r)=>candidates.id(s,r))) :
      k==="row" ? peers.some((s)=>s.data===spec.data) :
      k==="bundle" ? linked.size>0 :
      allKeys.size && peers.some((s)=>s.encode.bundle && tables[s.data].some((r)=>candidates.encoded(s,r)));
    if (possible || v.relatedVia===k) o.joinChoices.push([k,name]);
  }
  if (!peers.length || !o.joinChoices.length) return;
  const modes=o.joinChoices.map(([k])=>k);
  // Do not infer cross-table identity just because two tables reuse numbers.
  v.relatedVia ??= v.related!=="none" ? "bundle" :
    modes.includes("encoded") ? "encoded" : modes.includes("bundle") ? "bundle" :
    modes.includes("row") ? "row" : "bundle";
  if (!modes.includes(v.relatedVia)) o.joinChoices.push([v.relatedVia,"无集合关联"]);
  const via=v.relatedVia;
  const matching=via==="bundle" ? new Set(companions(o.members.map(markId))) :
    via==="encoded" ? new Set(rows.filter((r)=>selectedIds.has(r.id)).map((r)=>byField(spec,r)).filter(usable)) :
    selectedIds;
  for (const other of peers) {
    let has=false;
    for (const row of tables[other.data]) {
      if (!candidates[via](other,row)) continue;
      has=true;
      if (v.relatedLayer && v.relatedLayer!==other.id && v.statLayer!==other.id) break;
      const id = "M." + other.id + "." + row.id;
      if (!matching.has(via==="bundle" ? id : via==="encoded" ? byField(other,row) : row.id)) continue;
      if (v.statLayer===other.id) o.statIds.add(row.id);
      if (v.relatedLayer && v.relatedLayer!==other.id) continue;
      o.relatedIds.push(id);
      if (sourceHidden(other,row,true,tables)) o.relatedHidden.push(id);
      if (!v.hide && v.related !== "none") {
        marks.set(id, {
          regionOwner:o.id,
          highlight: v.related,
          insideColor: v.relatedColor ?? v.insideColor,
          highlightWidth: v.relatedWidth,
          highlightEdge: v.relatedEdge,
          highlightScale: v.relatedScale,
          raise: v.relatedRaise,
        });
      }
    }
    if (has || v.relatedLayer === other.id) o.relatedLayers.push([other.id, other.name]);
  }
}
function highlightFields(o, linked=false) {
  const v=o.val, c=controls(o.id,v);
  const layers=linked ? o.relatedLayers.filter(([k])=>!v.relatedLayer || k===v.relatedLayer).map(([k])=>rec.get("L."+k))
                      : [rec.get("L."+o.region.layer)];
  const key=linked ? "related" : "highlight", mode=v[key];
  const label=linked ? "联动高亮" : (o.rectSource ? "命中矩形" : "命中点");
  let html=c.choice(key,label,[
    ["stroke","描边"], ["fill","填充"], ["both","填充和描边"], ["none",linked ? "关闭" : "不改色"],
  ]);
  if (mode==="none") return html;
  html+=linked ? c.color("relatedColor","联动颜色",v.insideColor) : c.color("insideColor","高亮颜色");
  if (mode==="both") html+=c.color(key+"Edge","描边颜色");
  if (mode!=="fill") html+=c.num(key+"Width",linked ? "联动线宽" : "描边宽度",0.1,12,0.1);
  if (layers.some((l)=>l?.mark==="point" && !l.val.radiusOn && !l.spec.layout?.node))
    html+=c.num(key+"Scale","点半径 %",10,500,1,100);
  if (layers.some((l)=>l?.val.colorOn && (mode!=="stroke" || ["rule","text"].includes(l.mark))))
    html+='<small class="notice-warn">会暂时覆盖命中项的数值配色。需要保留色阶时，可对色块或点使用描边。</small>';
  if (layers.some((l)=>l?.val.radiusOn || l?.val.thickOn))
    html+="<small>数值映射的点半径与线宽保持不变。</small>";
  return html+c.bool(linked ? "relatedRaise" : "raise", (linked ? "联动" : "命中")+"高亮在层内置顶");
}
function regionLinkPanel(o) {
  if (!o.joinChoices.length) return "";
  const { id, val: v } = o,
    c = controls(id, v),
    n = o.relatedIds.length;
  return section(
    "跨层联动",
    c.choice("relatedVia","关联依据",o.joinChoices) +
      c.choice("relatedLayer", "目标图层", [["", "全部关联层"], ...o.relatedLayers.map(([k,name])=>[k,esc(name)])], "") +
      (v.relatedVia==="id" ? '<small class="notice-warn">跨表时请核对 ID 含义，避免把不同记录的相同编号配在一起。</small>' :
       v.relatedVia==="bundle" ? "<small>同一对象可属于多个集合。一对一联动可改用同表同一行或集合字段值。</small>" :
       v.relatedVia==="encoded" ? "<small>只匹配两层记录中的集合字段值，不依赖手动增删的集合成员。</small>" : "") +
      "<small>命中 "+o.members.length+" 条记录，关联 "+n+" 项。</small>" +
      highlightFields(o,true) +
      (o.relatedHidden.length ? "<small>关联项中有 "+o.relatedHidden.length+" 个已隐藏。</small>" : "") +
      (n ? button("queryRelated", "选中关联的 " + n + " 个对象") : "<small>当前没有对应的对象。</small>") +
      "<small>联动范围不影响来源计数。文字与开放线条只换色。单项手动设置优先。</small>",
    true,
    "regionLinks",
  );
}
function registerRegions(tables, contexts) {
  const regions = [],
    marks = new Map();
  for (const r of regionDefs()) {
    const id = "R." + r.id,
      spec = f.layers.find((l) => l.id === r.layer);
    const axes = contexts.get(spec.id);
    const def = {
      ...regionDefaults,
      ...r.style,
      shape: r.shape,
      vertices: r.vertices,
      name: r.name,
      filter: r.filter || null,
    };
    const v = register(id, E[id]?.name || r.name, "region", def, {
      region: r,
      axes,
      move: true,
      userRegion: E.addedRegions?.some((a) => a.id === r.id),
    });
    const o = rec.get(id);
    const include = markPredicate(v, spec);
    const matched = [];
    o.rectSource = spec.mark === "rect";
    o.hiddenIds = [];
    o.excludedCount = 0;
    let total = 0;
    const fields = regionFields(spec);
    for (const row of tables[spec.data]) {
      if (v.filter && row[v.filter.field] !== v.filter.value) continue;
      const coords = fields.map((ch) => field(row,ch));
      if (!coords.every(Number.isFinite)) continue;
      const hidden = sourceHidden(spec,row);
      if (hidden && v.excludeHidden) { o.excludedCount++; continue; }
      total++;
      if (!include(...coords)) continue;
      if (hidden) o.hiddenIds.push(row.id);
      matched.push(row.id);
      if (!v.hide && v.highlight !== "none") marks.set("M." + spec.id + "." + row.id, v);
    }
    o.summary = regionSummary(v, total, matched.length);
    o.members = matched;
    regionLinks(o, spec, tables, marks);
    aggregateSelection(o,tables);
    o.view = regionView(v, axes);
    o.info = spec.name + (v.filter ? " · " + v.filter.field + " = " + v.filter.value : "");
    regions.push(o);
  }
  return { regions, marks, owners:new Map(regions.map(r=>[r.val,r.id])) };
}
function regionPaint(mark, v, kind, layer, node) {
  if (!v) return;
  const line = kind === "rule" || kind === "text" || (kind === "path" && !mark.closed);
  if (line || v.highlight !== "stroke") mark.color = v.insideColor;
  if (!line && v.highlight !== "fill") {
    mark.stroke = v.highlight === "both" ? v.highlightEdge : v.insideColor;
    if (!layer.thickOn) mark.thick = v.highlightWidth;
  }
  if (kind==="point" && !layer.radiusOn && !node && v.highlightScale!==100)
    mark.point *= v.highlightScale/100;
}
function regionLabelAnchor(o) {
  const [x, y, u, w] = regionBounds(o.view),
    cx = (x + u) / 2,
    cy = (y + w) / 2;
  const { gap, labelSide } = o.val;
  return {
    top: [cx, y - gap, "middle"],
    bottom: [cx, w + gap + 13, "middle"],
    inside: [cx, cy + 5, "middle"],
    left: [x - gap, cy + 5, "end"],
    right: [u + gap, cy + 5, "start"],
  }[labelSide];
}
function drawRegions(regions) {
  return regions
    .map((o) => {
      const v = o.val,
        id = o.id;
      const d = pathCommands(projectedBoundary(v, o.axes, o.view), false, true);
      const [x, y, align] = regionLabelAnchor(o);
      const valueId = id + ".label";
      const caption = label(
        valueId,
        o.name + " · 数值",
        o.summary.text,
        x,
        y,
        15,
        { align, bold: true, color: v.color, halo: 3, follow: true },
        { owner: id, liveLabel: true, refs: [id], tree: false },
      );
      if (v.hide) return "";
      const labelStyle = rec.get(valueId)?.val;
      if (v.showLabel && labelStyle && !labelStyle.hide) {
        rec
          .get("paper")
          .labelObstacles?.push(
            labelPolygon(
              x + (labelStyle.dx || 0),
              y + (labelStyle.dy || 0),
              labelMetrics(o.summary.text, labelStyle),
              labelStyle,
              Math.max(2, labelStyle.halo || 0),
            ),
          );
      }
      // The centre stays available for point selection; the wider invisible
      // stroke supplies a reliable drag target even along a dashed outline.
      return (
        '<g data-id="' +
        id +
        '" opacity="' +
        v.opacity +
        '">' +
        '<path d="' +
        d +
        '" fill="' +
        v.color +
        '" fill-opacity="' +
        v.fillAlpha +
        '" pointer-events="none"/>' +
        path(d, "none", v.color, v.thick, v.dash) +
        path(d, "none", "transparent", Math.max(v.thick, 12)) +
        "</g>" +
        (v.showLabel ? caption : "")
      );
    })
    .join("");
}
function regionResults() {
  return regionDefs().map((r) => {
    const o = rec.get("R." + r.id),
      v = o.val,
      summary = o.summary;
    const spec = rec.get("L." + r.layer).spec;
    return {
      id: r.id,
      name: v.name,
      layer: r.layer,
      table: spec.data,
      fields: regionFields(spec),
      mark: spec.mark,
      ...(o.rectSource ? { rectMatch: v.rectMatch } : {}),
      excludeHidden: v.excludeHidden,
      excludedCount: o.excludedCount,
      hiddenIds: o.hiddenIds,
      shownCount: summary.n - o.hiddenIds.length,
      filter: v.filter,
      shape: v.shape,
      vertices: v.vertices,
      ...(rectangleRegion(o) && brushPeers(o).length ? {sharedEdges:Object.fromEntries(brushKeys.map(k=>[k,brushMembers(r.id,k).filter(id=>id!==r.id)]))}:{}),
      includeEdge: v.includeEdge,
      visible: !v.hide,
      count: summary.n,
      total: summary.total,
      ratio: summary.total ? summary.n / summary.total : null,
      label: summary.text,
      ...(o.stats ? {statistics:o.stats} : {}),
      ids: o.members,
      ...(v.related !== "none" ? { relatedVia: v.relatedVia, relatedLayer: v.relatedLayer, relatedObjects: o.relatedIds, relatedHidden: o.relatedHidden } : {}),
    };
  });
}
// Inspector and commands. Display-only text is independent of the data region.
let activeVertex = 0;
// Expose categorical fields for editing a population without changing source data.
// The selected field/value is stored, not a fragile row position or UI index.
function regionOptions(o) {
  const { rows, spec } = rec.get("L." + o.region.layer);
  const list = [null];
  for (const key of Object.keys(rows[0] || {})) {
    if (["id", ...regionFields(spec)].includes(key)) continue;
    const values = new Set();
    const valid = rows.every((r) => {
      const value = r[key];
      if (!["number", "boolean", "string"].includes(typeof value)) return false;
      values.add(value);
      return values.size <= 80;
    });
    if (!valid || values.size < 2) continue;
    for (const value of values) list.push({ field: key, value });
  }
  const filter = o.val.filter;
  let which = list.findIndex((t) => (!t ? !filter : t.field === filter?.field && t.value === filter?.value));
  if (which < 0) which = list.push(filter) - 1;
  return { which, list };
}
function regionFilter(o) {
  const { which, list } = regionOptions(o);
  if (list.length < 2) return "";
  const options = list.map((s, i) => {
    const title = s
      ? s.field + " = " + (typeof s.value === "string" ? JSON.stringify(s.value) : s.value)
      : o.rectSource ? "全层有效矩形" : "全层有效点";
    return '<option data-column="'+esc(s?.field)+'" value="' + i + '" ' + (i === which ? "selected" : "") + ">" + esc(title) + "</option>";
  });
  const c=controls(o.id,o.val);
  const keys=[...new Set(list.slice(1).map(r=>r.field))];
  const narrow=list.length>14 && keys.length>1 ? c.row("缩小候选范围",'<select aria-label="筛选分母字段" data-region-columns><option value="">全部字段</option>'+
    keys.map(k=>'<option value="'+esc(k)+'">'+esc(k)+'</option>').join("")+'</select>'):"";
  return narrow+c.row(
    "统计分母",
    '<select aria-label="统计分母" ' + attrs(o.id, "filterChoice") + ">" + options.join("") + "</select>",
  );
}
function regionPanel(o) {
  const { id, val: v, region: r, summary: s } = o;
  const c = controls(id, v);
  const box = v.shape === "rect";
  const vertex = (i, k, title) => {
    const key = "vertex" + i + "_" + k;
    return controls(id, { [key]: +v.vertices[i][k].toPrecision(13) }).num(
      key,
      title,
      -1e15,
      1e15,
      "any",
      0,
      false,
    );
  };
  let coords = "";
  if (box)
    coords =
      vertex(0, 0, "X 下限") +
      vertex(1, 0, "X 上限") +
      vertex(0, 1, "Y 下限") +
      vertex(1, 1, "Y 上限") +
      button("regionPolygon", "转为可编辑多边形");
  else {
    activeVertex = clamp(activeVertex, 0, v.vertices.length - 1);
    const select =
      '<select aria-label="选择顶点" data-region-vertex>' +
      v.vertices
        .map(
          (_, i) =>
            '<option value="' +
            i +
            '" ' +
            (i === activeVertex ? "selected" : "") +
            ">顶点 " +
            (i + 1) +
            "</option>",
        )
        .join("") +
      "</select>";
    coords =
      c.row("当前顶点", select) +
      vertex(activeVertex, 0, "X 坐标") +
      vertex(activeVertex, 1, "Y 坐标") +
      '<div class="twobtn">' +
      button("regionInsert", "后插顶点") +
      button("regionRemove", "删除顶点") +
      "</div>";
  }
  const result =
    '<div class="region-result"><div><strong id="regionFraction">' +
    s.n +
    " / " +
    s.total +
    "</strong>" +
    '<span id="regionPercent">' +
    s.percent +
    '</span></div><small id="regionScope">' + regionVisibility(o) + '</small></div>';
  const dragSteps=box?["X","Y"].map(k=>o.axes[k].v.axisScale==="linear"?
    c.num("snapStep"+k,k+" 拖动步长",0,1e12,"any",0,false):"").join(""):"";
  const geometry =
    '<fieldset class="region-coords" ' +
    (v.lock ? "disabled" : "") +
    ">" +
    regionFilter(o) +
    c.bool("excludeHidden", "排除已隐藏的记录") +
    (o.rectSource ? c.choice("rectMatch", "矩形判定", [
      ["center", "中心落入"], ["intersect", "与选区相交"], ["contain", "完全包含"],
    ]) + "<small>按原始坐标判定，忽略格间距、旋转和描边。</small>" : "") +
    c.bool("includeEdge", o.rectSource ? "计入边界接触" : "计入边界点") +
    coords +
    button("regionRestore", "恢复初始范围") +
    "</fieldset>";
  return (
    result +
    section(
      "统计范围",
      c.bool("lock", "锁定范围") +
        geometry +
        "<small>拖动边线移动范围，拖动角点改变形状。坐标与计数同步更新，拖动数值只改变排版。</small>",
    ) +
    (dragSteps?section("拖动吸附",dragSteps+
      "<small>从拖动起点按轴单位移动，0 为连续。仅单独拖动选框或角点时生效，输入边界值可精调。</small>",false,"dragSteps"):"")+
    (selected.length>1 && selected.every(id=>rectangleRegion(rec.get(id))) ? "" : brushPanel(o)) +
    statPanel(o) +
    section(
      "统计标注",
      c.bool("showLabel", "显示数值") +
        c.choice("display", "显示内容", [
          ["percent", "占比"],
          ["count", "计数"],
          ["fraction", "计数 / 总数"],
          ["both", "计数及占比"],
        ]) +
        c.num("digits", "小数位", 0, 6) +
        c.str("prefix", "前缀") +
        c.str("suffix", "后缀") +
        c.choice("labelSide", "相对位置", [
          ["top", "上方"],
          ["right", "右侧"],
          ["bottom", "下方"],
          ["left", "左侧"],
          ["inside", "中心"],
        ]) +
        (v.labelSide === "inside"
          ? controls(id + ".label", rec.get(id + ".label")?.val || {}).pos()
          : c.num("gap", "标注间距", -100, 160)) +
        layerPick(id + ".label", "编辑数值样式与位置"),
    ) +
    section(
      "选区与高亮",
      highlightFields(o) +
        c.color("color", "边框颜色") +
        c.thick() +
        c.dash() +
        c.num("fillAlpha", "区域底色", 0, 1, 0.01) +
        c.opacity() +
        "<small>单项样式覆盖优先。多选区分别计数，重叠部分按最后一个可见高亮显示。</small>",
    ) +
    regionLinkPanel(o) +
    section(
      "来源与导出",
      (o.members.length ? button("queryRegion", "选中命中的 " + o.members.length + (o.rectSource ? " 个矩形" : " 个点")) : "") +
        c.str("name", "选区名称") +
        layerPick("L." + r.layer, "选择数据图层") +
        button("regionDownload", "下载各选区统计和成员 ID", "data") +
        hitChoice(o) +
        c.bool("hide", "隐藏选区") +
        (o.userRegion ? button("regionDelete", "移除这个选区") : ""),
    )
  );
}
function regionList(spec) {
  if (f.type !== "layers") return "";
  const regions = regionDefs().filter((r) => !spec || spec.id === r.layer);
  if (spec && !regionEligible(spec)) return "";
  if (spec && orderConflict(spec))
    return section("区域统计", "<small>当前轴已重排。还原原始顺序后可画连续数据选区。</small>");
  if (!spec && !regions.length) return "";
  let html = regions
    .map((r) => {
      const id = "R." + r.id,
        o = rec.get(id);
      return (
        '<div class="entry"><button data-pick="' +
        id +
        '"><span>' +
        esc(o.name) +
        "</span><small>" +
        o.summary.n +
        " / " +
        o.summary.total +
        " · " +
        o.summary.percent +
        "</small></button>" +
        '<button data-hide="' +
        id +
        '" aria-label="显隐选区">' +
        ic(o.val.hide ? "hide" : "eye") +
        "</button></div>"
      );
    })
    .join("");
  html = '<div class="layerList">' + html + "</div>";
  if (spec)
    html +=
      '<div class="twobtn">' +
      button("regionDrawBox", "框选统计") +
      button("regionDrawPoly", "多边形统计") +
      "</div>";
  if (!spec) html += button("regionDownload", "下载统计和成员 ID", "data");
  return section("区域统计", html);
}
function updateRegionResult() {
  const o = rec.get(selected.at(-1));
  if (o?.kind !== "region") return;
  for (const el of $$("[data-brush-summary]")) if (el.dataset.brushSummary===o.id) el.innerHTML=brushNote(o);
  updateBrushQuick(o);
  if ($("#selectionStats")) $("#selectionStats").innerHTML=statReadout(o);
  if ($("#regionScope")) $("#regionScope").textContent = regionVisibility(o);
  if ($("#regionFraction")) $("#regionFraction").textContent = o.summary.n + " / " + o.summary.total;
  if ($("#regionPercent")) $("#regionPercent").textContent = o.summary.percent;
}
function updateRegion(o, key, val) {
  if (o.val.lock && ["includeEdge", "rectMatch", "excludeHidden"].includes(key)) return false;
  if (key==="brushPeer" || key.startsWith("share_")) return brushSetting(o,key,val);
  if (key === "statLayer") {
    put(o.id,{statLayer:val,statField:"",statGroup:"",statGroup2:"",statWeight:"",statFocus:""});
    return true;
  }
  if (key==="statGroup") put(o.id,{statGroup2:"",statFocus:""});
  if (key==="statGroup2") put(o.id,{statFocus:""});
  if (key === "filterChoice") {
    if (o.val.lock) return false;
    put(o.id, { filter: regionOptions(o).list[+val] });
    return true;
  }
  if (key.startsWith("vertex")) {
    if (o.val.lock) return false;
    const [i, k] = key.slice(6).split("_").map(Number);
    const pts = copy(o.val.vertices);
    pts[i][k] = val;
    if (!regionFitsAxes(o.axes, pts)) {
      if (editing) editing.reason = "对数轴上的选区坐标必须大于 0。";
      return false;
    }
    if (!properRegion(o.val.shape, pts)) return false;
    return writeRegionVertices(o,pts);
  }
  if (key === "name" && !val.trim()) return false;
  if (key==="related" && o.val.relatedVia) put(o.id,{relatedVia:o.val.relatedVia});
  put(o.id, { [key]: val });
  return true;
}
function regionAction(a, o) {
  if (a === "regionDownload") {
    return download(
      f.name + "_regions.json",
      serialize({ name: f.name, regions: regionResults() }),
      "application/json",
    );
  }
  if (a === "regionDrawBox" || a === "regionDrawPoly") {
    if (!regionEligible(o?.spec)) return;
    if (orderConflict(o.spec)) return notify("请先还原类别顺序，以保持选区连续。");
    return beginRegion(o.spec.id, a === "regionDrawBox" ? "rect" : "polygon");
  }
  if (a === "regionFinish") return finishRegion();
  if (!o?.region) return;
  const { id, val: v } = o;
  if (a === "regionDelete" && o.userRegion)
    return act(() => {
      unlinkBrush([o.region.id]);
      detachWindow(o.region.id);
      E.addedRegions = E.addedRegions.filter((r) => r.id !== o.region.id);
      delete E[id];
      delete E[id + ".label"];
      selected = ["L." + o.region.layer];
    });
  if (v.lock) return notify("请先解锁统计范围");
  if (a === "regionRestore")
    return act(() => {
      unlinkBrush([o.region.id]);
      if (E[id]) {
        for (const key of ["shape", "vertices", "filter", "includeEdge", "rectMatch", "excludeHidden"]) delete E[id][key];
      }
      activeVertex = 0;
    });
  if (a === "regionPolygon" && v.shape === "rect")
    return act(() => {
      unlinkBrush([o.region.id]);
      put(id, { shape: "polygon", vertices: rectangleVertices(v.vertices) });
      activeVertex = 0;
    });
  if (a === "regionInsert" || a === "regionRemove") {
    const pts = copy(v.vertices);
    const i = activeVertex;
    if (a === "regionInsert") {
      const next = pts[(i + 1) % pts.length];
      pts.splice(
        i + 1,
        0,
        pts[i].map((a, k) => (a + next[k]) / 2),
      );
    } else {
      if (pts.length <= 3) return notify("多边形至少保留三个顶点");
      pts.splice(i, 1);
    }
    if (!properRegion("polygon", pts)) return notify("更改后边线会相交或重叠");
    act(() => {
      activeVertex = a === "regionInsert" ? i + 1 : Math.min(i, pts.length - 1);
      put(id, { vertices: pts });
    });
  }
}
// Temporary outlines live in the selection overlay, outside the SVG exporter.
let regionDraft = null;
function regionHandles(o) {
  if (o.val.shape === "rect") {
    const [[lx, ty], , [rx, by]] = o.view;
    const cx = (lx + rx) / 2,
      cy = (ty + by) / 2;
    const extra = (v) => Math.sign(v) * Math.max(0, 11 / zoom - Math.abs(v));
    return o.view
      .map(([u, v], i) =>
        grip(paper.left + u, paper.top + v, extra(u - cx), extra(v - cy), "region" + i, "拖动调整选区边界"),
      )
      .join("");
  }
  return o.view.map(([u, v], i) => dot(paper.left + u, paper.top + v, "region" + i)).join("");
}
function moveRegion(o, origin, dx, dy, handle = false, snap = false) {
  const shape = o.val.shape;
  const initial = origin?.vertices || o.def.vertices;
  const axes = o.axes;
  if(snap&&shape==="rect"){
    const step=(k,delta)=>{
      const axis=axes[k],unit=o.val["snapStep"+k];
      if(!(unit>0)||axis.v.axisScale!=="linear")return delta;
      const size=Math.abs(axis.pos(axis.v.min+unit)-axis.pos(axis.v.min));
      return size>1e-9?Math.round(delta/size)*size:delta;
    };
    dx=step("X",dx);
    dy=step("Y",dy);
  }
  // Convert the pointer delta with the current, possibly reversed axis scales.
  const moved = ([x, y]) => [
    dx ? +axes.X.invert(axes.X.pos(x) + dx).toPrecision(14) : x,
    dy ? +axes.Y.invert(axes.Y.pos(y) + dy).toPrecision(14) : y,
  ];
  let vertices;
  if (handle) {
    const index = +handle.slice(6);
    const corners = shape === "rect" ? rectangleVertices(initial) : copy(initial);
    if (shape === "rect") vertices = boxCorners(moved(corners[index]), corners[(index + 2) % 4]);
    else {
      activeVertex = index;
      corners[index] = moved(corners[index]);
      vertices = corners;
    }
  } else vertices = initial.map(moved);
  if (!properRegion(shape, vertices) || !regionFitsAxes(axes, vertices)) return false;
  return writeRegionVertices(o,vertices,true);
}
function beginRegion(layer, shape) {
  const axes = rec.get("L." + layer).axes;
  regionDraft = { layer, shape, axes, points: [], vertices: [] };
  setMode("region");
  const poly = shape === "polygon";
  $("#hint").textContent = poly ? "依次单击顶点，回车或双击完成，Esc 取消" : "拖动绘制矩形统计区，Esc 取消";
  $("#handles").innerHTML = "";
  $("#fields").innerHTML =
    '<div class="region-drawing"><strong>' +
    (poly ? "绘制多边形" : "绘制矩形") +
    "</strong><p>" +
    (poly
      ? "在图上按顺序选取至少三个顶点。回车或双击完成，退格键撤回一个顶点。"
      : "在图上拖出矩形范围。松开后可用数值微调四条边。") +
    '</p><div class="twobtn">' +
    (poly ? button("regionFinish", "完成绘制") : "") +
    button("cancelDrawing", "取消") +
    "</div></div>";
  if (innerWidth < 850) $("main").classList.remove("mobileRight");
}
function cancelRegion() {
  regionDraft = null;
  drag = null;
  setMode("select");
  handles();
  inspector();
}
function draftPoint(e) {
  const p = coords(e);
  return [p.x - paper.left, p.y - paper.top];
}
function regionPreview(at) {
  const d = regionDraft;
  if (!d || !d.points.length) return;
  const pts = d.shape === "rect" ? rectangleVertices(boxCorners(d.points[0], at)) : [...d.points, at];
  const vertices = pts.map((p) => regionToData(d.axes, p));
  const view = vertices.map(([x, y]) => [d.axes.X.pos(x), d.axes.Y.pos(y)]);
  const boundary = projectedBoundary({ shape: d.shape, vertices }, d.axes, view);
  const dots = view
    .slice(0, d.points.length)
    .map(([x, y]) => circle(x, y, 4 / zoom, "#4558ce", "white", 1 / zoom))
    .join("");
  $("#handles").innerHTML =
    `<svg width="100%" height="100%" viewBox="0 0 ${paper.width} ${paper.height}"><g transform="translate(${paper.left} ${paper.top})"><polygon fill="#5866d6" fill-opacity=".11" stroke="#4558ce" stroke-dasharray="5 4" stroke-width="1.8" points="${boundary.map((p) => p.join(",")).join(" ")}"/>${dots}</g></svg>`;
}
function regionPointerDown(e) {
  const p = draftPoint(e);
  if (regionDraft.shape === "rect") regionDraft.points = [p];
  else {
    const pts = regionDraft.points,
      prev = pts.at(-1);
    if (prev && Math.hypot(p[0] - prev[0], p[1] - prev[1]) * zoom < 3) return;
    if (pts.length >= 3 && Math.hypot(p[0] - pts[0][0], p[1] - pts[0][1]) * zoom < 7) return finishRegion();
    pts.push(p);
  }
  regionPreview(p);
}
function finishRegion(end) {
  const d = regionDraft;
  if (!d) return;
  if (d.shape === "rect" && (!d.points.length || !end)) return;
  let vertices = d.points.map((p) => regionToData(d.axes, p));
  if (d.shape === "rect") {
    if (d.points[0].some((v, i) => Math.abs(v - end[i]) * zoom < 3)) {
      d.points = [];
      $("#handles").innerHTML = "";
      return notify("请拖出有宽度和高度的矩形");
    }
    vertices = boxCorners(vertices[0], regionToData(d.axes, end));
  }
  vertices = vertices.map((p) => p.map((t) => +t.toPrecision(13)));
  if (!regionFitsAxes(d.axes, vertices)) return notify("选区超出坐标轴可表示范围。");
  if (!properRegion(d.shape, vertices))
    return notify("需要至少三个不共线的顶点，边线不能相交。按退格键撤回。");
  const id = "u" + uid(),
    n = regionDefs().length + 1;
  regionDraft = null;
  setMode("select");
  act(() => {
    (E.addedRegions ??= []).push({
      id,
      name: "选区 " + n,
      layer: d.layer,
      shape: d.shape,
      vertices,
      style: {
        color: palettes[0][(n - 1) % palettes[0].length],
        insideColor: palettes[0][(n - 1) % palettes[0].length],
      },
    });
    selected = ["R." + id];
    activeVertex = 0;
    tab = "props";
  }, false);
  render(false);
  cuePanel();
}
function draftKey(e) {
  if (!regionDraft) return false;
  if (e.key === "Escape") cancelRegion();
  else if (e.key === "Enter") finishRegion();
  else if (e.key === "Backspace" || e.key === "Delete") {
    regionDraft.points.pop();
    $("#handles").innerHTML = "";
    if (regionDraft.points.length) regionPreview(regionDraft.points.at(-1));
  } else if (!["s", "z", "y", "d"].includes(e.key.toLowerCase()) || !(e.ctrlKey || e.metaKey)) return true;
  e.preventDefault();
  return true;
}
