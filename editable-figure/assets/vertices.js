// A polyline may reference independent marks by row ID. Build targets on
// demand so matching and visibility do not depend on the SVG paint order.
function installVertexSources(plans, nodes) {
  const sources = new Map();
  rec.get("paper").vertexSources = sources;
  for (const plan of plans) {
    const {
        spec,
        axes: { X, Y },
      } = plan,
      enc = spec.encode;
    if (spec.mark !== "point" && !(spec.layout?.node && spec.mark === "rect")) continue;
    let cache;
    sources.set(spec.id, {
      spec,
      get() {
        if (cache) return cache;
        const byId = new Map(),
          byPosition = new Map();
        for (const r of plan.rows) {
          const node = nodes.get(spec.id + "." + r.id);
          const a = node?.appearance || rowAppearance(plan, r),
            v = { ...a.style, ...E[a.id] };
          const link = node ? {} : bindLayout(spec, r, v, nodes);
          const p = node ? node.origin : vertex(X, Y, r, enc);
          const center = plus(link.anchor ? link.anchor(p) : p, node?.offset || [v.dx || 0, v.dy || 0]);
          byId.set(r.id, {
            center,
            name: (enc.name && field(r, enc.name)) || r.id,
            hidden: !!(v.hide || a.hidden || link.missing || !a.alpha || v.opacity === 0),
          });
          // Ambiguous raw coordinates must never silently choose a record.
          if (spec.mark !== "point") continue;
          const raw = X.space ? spaceDatum(r, enc, false) : [field(r, enc.x), field(r, enc.y)];
          if (!raw.every(Number.isFinite)) continue;
          const key = JSON.stringify(raw);
          byPosition.set(key, byPosition.has(key) ? "" : r.id);
        }
        return (cache = { byId, byPosition });
      },
    });
  }
}
function matchVertexIds(enc, row, source) {
  const positions = source.get().byPosition;
  return field(row, enc.points).map((p) => positions.get(JSON.stringify(p)) || "");
}
function vertexPath(enc, row, points, v, link) {
  const whole = { runs: [points], closed: v.closed };
  if (!v.vertexLayer || link.box || link.pathMap) return whole;
  const source = rec.get("paper").vertexSources.get(v.vertexLayer);
  if (!source) return whole;
  const ids =
    (v.vertexLinks?.source === v.vertexLayer && v.vertexLinks.rows?.[row.id]) ||
    (enc.vertexIds && field(row, enc.vertexIds)) ||
    matchVertexIds(enc, row, source);
  const refs = source.get().byId,
    runs = [[]];
  let gaps = 0,
    count = 0,
    moved = false;
  const policy = v.vertexHide==="whole" ? "keep" : v.vertexHide || "break";
  for (let i = 0; i < points.length; i++) {
    let p = points[i];
    if (ids[i]) {
      const record = refs.get(ids[i]);
      if (record) count++;
      if (!record || record.hidden) {
        gaps++;
        if (policy !== "keep") {
          if (policy === "break") runs.push([]);
          continue;
        }
      } else if (v.vertexMove !== false) {
        p = minus(record.center, [v.dx || 0, v.dy || 0]);
        moved = true;
      }
    }
    runs.at(-1).push(p);
  }
  if (v.closed && runs.length > 1) runs[0] = runs.pop().concat(runs[0]);
  const closed = v.closed && !(gaps && policy === "break") && runs[0].length >= 3;
  return { runs: runs.filter((r) => r.length > 1), closed, ids, count, gaps, moved };
}
function vertexStyle(v, state) {
  // Routing via only the two endpoints would discard intermediate anchors.
  return state.ids && v.route && v.route !== "original" ? { ...v, route: "original" } : v;
}
let activePathVertex = 0;
function vertexPanel(o) {
  const sources = rec.get("paper").vertexSources;
  if (!sources?.size || !o.spec || o.spec.layout || !["item", "layer"].includes(o.scope)) return "";
  const v = o.val,
    { choice, bool, row } = controls(o.id, v),
    layer = v.vertexLayer;
  let out = choice("vertexLayer", "顶点来源", [
    ["", "原始坐标"],
    ...[...sources].map(([k, s]) => [k, esc(s.spec.name)]),
  ]);
  if (!layer)
    return section(
      "逐顶点联动",
      out + "<small>选择来源后按原始坐标精确配对，重合或无匹配的顶点留在原处。可逐点指定。</small>",
      false,
    );
  out +=
    choice(
      "vertexHide",
      "来源隐藏时",
      [
        ["whole", "隐藏整条连接"],
        ["break", "在此断开"],
        ["skip", "跨过并连线"],
        ["keep", "保留原坐标"],
      ],
      "break",
    ) + bool("vertexMove", "跟随位置", true);
  if (v.vertexHide==="whole") {
    const rows=rec.get("L."+o.spec.id).rows;
    out+=choice("fragmentBy","同一连接标识",[["","每行独立"],...linkColumns(rows)],o.spec.encode.bundle||"")+
      "<small>任一关联顶点隐藏时，隐藏同层、标识相同的全部片段。隐藏片段本身不影响顶点。</small>";
  }
  const source = sources.get(layer);
  if (!source) return section("逐顶点联动", out + "<small>找不到来源，已沿用原路径。</small>");
  if (v.route && v.route !== "original") out += "<small>联动期间按顶点连线，解除后恢复原走线。</small>";
  if (o.scope === "item" && o.vertexState?.ids) {
    const { ids, count, gaps, runs } = o.vertexState;
    activePathVertex = clamp(activePathVertex, 0, ids.length - 1);
    out += `<small>匹配 ${count} / ${ids.length}　隐藏或缺失 ${gaps}　可见路径 ${runs.length} 段</small>`;
    out += row(
      "选择顶点",
      `<select data-path-index aria-label="选择顶点">${ids.map((id, i) => `<option value="${i}" ${activePathVertex === i ? "selected" : ""}>${i + 1} · ${esc(id || "未关联")}</option>`).join("")}</select>`,
    );
    const opts = [
      ["", "保留原坐标"],
      ...[...source.get().byId].map(([id, a]) => [id, esc(id + (a.name === id ? "" : " · " + a.name))]),
    ];
    out += controls(o.id, { vertexRef: ids[activePathVertex] }).choice("vertexRef", "关联记录", opts);
  } else if (o.scope === "layer") {
    const states = [...rec.values()]
      .filter((m) => m.spec === o.spec && m.vertexState?.ids && m.val.vertexLayer === layer)
      .map((m) => m.vertexState);
    const total = (fn) => states.reduce((n, p) => n + fn(p), 0);
    out += `<small>${states.length} 条路径　匹配 ${total((p) => p.count)} / ${total((p) => p.ids.length)}　隐藏或缺失 ${total((p) => p.gaps)}</small><small>选中单条路径可更换任意顶点的关联记录。闭合轮廓断开后暂停填充。</small>`;
  }
  return section("逐顶点联动", out + button("matchVertices", "重新按坐标配对"));
}
function bindVertexLayer(o, layer) {
  const source = rec.get("paper").vertexSources.get(layer);
  if (layer && !source) return false;
  const rows = {};
  if (source) {
    const enc = o.spec.encode;
    for (const r of o.scope === "item" ? [o.dataRow] : o.rows) rows[r.id] = matchVertexIds(enc, r, source);
  }
  put(o.id, { vertexLayer: layer, vertexLinks: { source: layer, rows } });
  activePathVertex = 0;
  return true;
}
function setVertexRef(o, val) {
  const paths = o.vertexState?.ids;
  if (!paths || activePathVertex >= paths.length) return false;
  const ids = [...paths];
  ids[activePathVertex] = val;
  put(o.id, { vertexLinks: { source: o.val.vertexLayer, rows: { [o.dataRow.id]: ids } } });
  return true;
}
// Resolve split paths before compaction, region statistics and rollups. Raw
// coordinates or stable IDs identify rows even if the point moved on paper.
function indexFragments(tables) {
  const page=rec.get("paper"), byLayer=page.fragments=new Map(), indices=new Map();
  const lookup=token=>{
    if (indices.has(token)) return indices.get(token);
    const spec=f.layers.find(l=>l.id===token);
    if (!spec) return;
    const byId=new Map(),byPosition=new Map(), enc=spec.encode;
    for (const r of tables[spec.data]) {
      byId.set(r.id,r);
      if (spec.mark!=="point") continue;
      const xy=spaceDatum(r,enc,false);
      if (!xy.every(Number.isFinite)) continue;
      const k=JSON.stringify(xy);
      byPosition.set(k,byPosition.has(k)?"":r.id);
    }
    const entry={spec,byId,get:()=>({byPosition})};
    indices.set(token,entry);
    return entry;
  };
  for (const spec of f.layers) {
    if (spec.mark!=="path" || spec.layout) continue;
    const units=new Map(),enc=spec.encode;
    const lv={...spec.style,...E["K.path"],...E["L."+spec.id]};
    for (const row of tables[spec.data]) {
      const id="M."+spec.id+"."+row.id;
      const sub=enc.group && E["S."+spec.id+"."+field(row,enc.group)];
      const v={...lv,...sub,...E[id]};
      if (v.vertexHide!=="whole" || !v.vertexLayer || v.ownerFree) continue;
      const source=lookup(v.vertexLayer);
      if (!source) continue;
      const by=v.fragmentBy ?? enc.bundle;
      const k=by && row[by]!=null && row[by]!=="" ? JSON.stringify([v.vertexLayer,by,row[by]]) : id;
      if (!units.has(k)) units.set(k,{source,members:[],refs:new Set()});
      const unit=units.get(k);
      unit.members.push(id);
      const ids=(v.vertexLinks?.source===v.vertexLayer && v.vertexLinks.rows?.[row.id]) ||
        (enc.vertexIds && field(row,enc.vertexIds)) || matchVertexIds(enc,row,source);
      for (const key of ids) if (key) unit.refs.add(key);
    }
    if (units.size) byLayer.set(spec.id,[...units.values()]);
  }
}
function fragmentParents(token) {
  return new Set((rec.get("paper").fragments?.get(token)||[]).map(u=>u.source.spec.id));
}
function inheritFragments(spec,tables,checkSlots,causes) {
  for (const unit of rec.get("paper").fragments.get(spec.id)||[]) {
    const {source,refs}=unit;
    for (const id of refs) {
      const row=source.byId.get(id);
      if (row && !sourceHidden(source.spec,row,checkSlots,tables)) continue;
      for (const key of unit.members) causes.set(key,"L."+source.spec.id);
      break;
    }
  }
}
