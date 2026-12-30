// A colour may identify a class, carry a number or simply make an annotation
// readable. Resolve these roles after numeric scales and before item overrides.
function paintRole(kind, style, mapping) {
  const text = kind === "text";
  const line = ["rule", "line", "arrow", "helix"].includes(kind) || (kind === "path" && !style.closed);
  const fill = !text && !line;
  const border = fill && "stroke" in style && "thick" in style;
  return { text, line, fill, border, mapped: !!mapping?.colorOn, widthMapped: !!mapping?.thickOn };
}
function objectPaintRole(o) {
  return paintRole(o.mark || (o.vector && o.val.kind) || o.kind, o.val,
    o.kind === "cell" ? { colorOn: true } : o.spec ? rec.get("L." + o.spec.id)?.val : null);
}
function paintCounts(objects) {
  const counts = { text: 0, line: 0, fill: 0, mapped: 0, border: 0, mappedBorder: 0 };
  for (const o of objects) {
    const r = objectPaintRole(o);
    if (r.mapped) counts.mapped++;
    if (r.border) counts.border++;
    if (r.mapped && r.border) counts.mappedBorder++;
    counts[r.text ? "text" : r.line ? "line" : "fill"]++;
  }
  return counts;
}
function selectedPaint(style, role, paint) {
  const { text, line, border, mapped, widthMapped } = role;
  const direct = text ? paint.paintText : line ? paint.paintLine : paint.paintFill;
  if (direct && (!mapped || paint.paintValues)) style.color = paint.color;
  if (border && (paint.paintEdge === "all" || (paint.paintEdge === "mapped" && mapped && !paint.paintValues))) {
    style.stroke = paint.color;
    if (!widthMapped) style.thick = paint.paintWidth;
  }
}
function applyBundlePaint(id, kind, style, mapping) {
  for (const b of getMemberships(id)) {
    if (!b.val.tint) continue;
    const role = paintRole(kind, style, mapping);
    selectedPaint(style, role, b.val);
  }
}
// A stored tint from an older editable document had no role switches.
function paintDefaults(id) {
  const legacy = E[id]?.tint && E[id]?.paintValues == null;
  return {
    paintFill: true, paintLine: true, paintText: !!legacy, paintValues: !!legacy,
    paintEdge: legacy ? "off" : "mapped", paintWidth: 1.8,
  };
}
// Compare each layer with its own scale. Distinct numeric values can share
// a display colour through rounding, clamping or a deliberate item override.
function toneSummary(objects) {
  const layers=new Map();
  for (const o of objects) {
    if (!o.tone) continue;
    if (!layers.has(o.spec.id)) layers.set(o.spec.id,[]);
    layers.get(o.spec.id).push(o);
  }
  let html="";
  for (const rows of layers.values()) {
    const values=new Set(rows.map((o)=>o.tone.value));
    const base=new Set(rows.map((o)=>o.tone.color.toLowerCase()));
    const now=new Set(rows.map((o)=>o.val.color.toLowerCase()));
    const overrides=rows.filter((o)=>o.tone.color.toLowerCase()!==o.val.color.toLowerCase()).length;
    const name=layers.size>1 ? esc(rows[0].spec.name)+" · " : "";
    const chips=[...now].slice(0,16).filter((s)=>/^#[0-9a-f]{6}$/.test(s))
      .map((s)=>'<i style="background:'+s+'" title="'+s+'"></i>').join("");
    html+='<div class="toneSummary"><span>'+name+values.size+" 个数值 · 色阶 "+base.size+" 色 · 当前 "+now.size+" 色</span>"+
      '<div>'+chips+'</div>'+
      (overrides ? "<small>"+overrides+" 项显示颜色与色阶不同。</small>" : "")+
      (values.size>base.size ? "<small>有数值映射为同一色值。可调整色阶范围或颜色节点。</small>" : "")+"</div>";
  }
  return html;
}
function bundlePaintPanel(o) {
  const c = controls(o.id, o.val);
  const members = o.val.members.map((id) => rec.get(id)).filter(Boolean);
  const count = paintCounts(members);
  const n = (name, k) => name + " · " + count[k];
  const override = members.filter((m) => E[m.id]?.color || E[m.id]?.stroke || E[m.id]?.thick != null).length;
  const v = o.val;
  let s = c.bool("tint", "统一成员颜色") + toneSummary(members);
  if (!v.tint) return s + (count.mapped || count.text
    ? "<small>集合含 "+count.text+" 项文字、"+count.mapped+" 项数值配色。启用后可分别选择填充、线条、文字和描边。</small>" : "");
  s += c.color("color", "集合颜色");
  if (count.fill) s += c.bool("paintFill", n("填充", "fill"));
  if (count.line) s += c.bool("paintLine", n("线条", "line"));
  if (count.text) s += c.bool("paintText", n("文字", "text"));
  if (count.fill && count.text && v.paintText && v.paintFill)
    s += '<small class="notice-warn">文字和底色可能同色。可关闭文字改色，单独调字色。</small>';
  if (count.mapped) {
    s += c.bool("paintValues", n("覆盖数值配色", "mapped"));
    s += v.paintValues
      ? '<small class="notice-warn">已允许覆盖数值配色。色标仍表示原映射。</small>'
      : "<small>数值颜色受保护。可用描边突出这些对象。</small>";
  }
  if (count.border) {
    s += c.choice("paintEdge", "同步描边", [
      ["off", "不改描边"], ["mapped", "仅受保护的色块或点"], ["all", "所有可描边成员"],
    ]);
    if (v.paintEdge === "all" || (v.paintEdge === "mapped" && count.mappedBorder && !v.paintValues))
      s += c.num("paintWidth", "描边宽度", 0, 20, 0.1, 1.8);
  }
  if (override)
    s += '<small>' + override + " 项有独立颜色或边线设置，优先于集合。可全选成员后恢复对应属性。</small>";
  return s;
}

// Per-selection intent is transient. The resulting per-object edits are permanent
// like all other multi edits, and keep normal Ctrl+Z / release behaviour.
let paintSelection = null;
function multiPaintPatch(role, state, color, anyFill) {
  const target = state.target || "auto";
  const patch = {};
  if (target === "values" && !role.mapped) return patch;
  const mappedOnly = target === "values" || target === "all";
  selectedPaint(patch, role, {
    color,
    paintText: mappedOnly || target === "text" || (target === "auto" && !anyFill),
    paintFill: mappedOnly || target === "auto" || target === "fill",
    paintLine: mappedOnly || target === "auto" || target === "line",
    paintValues: mappedOnly,
    paintEdge: target === "edge" ? "all" : target === "auto" ? "mapped" : "off",
    paintWidth: state.width || 1.8,
  });
  return patch;
}
function multiPaintPanel(items, control) {
  const all = items.filter((r)=>"color" in r.val);
  const count = paintCounts(all);
  const mixed = count.text && count.fill;
  if (!mixed && !count.mapped && !count.border && !count.line) return control.color("color", "统一颜色");
  const signature = JSON.stringify([active, selected]);
  if (paintSelection?.signature !== signature) {
    paintSelection = { signature, target: "auto", width: 1.8 };
  }
  const state = paintSelection;
  const opts = [["auto", "保留数值色与叠加文字"]];
  if (count.fill) opts.push(["fill", "仅普通填充"]);
  if (count.line) opts.push(["line", "仅普通线条"]);
  if (count.text) opts.push(["text", "仅普通文字"]);
  if (count.border) opts.push(["edge", "仅描边"]);
  if (count.mapped) opts.push(["values", "仅覆盖数值配色"]);
  opts.push(["all", count.mapped ? "全部颜色，含数值映射" : "全部颜色，含文字"]);
  if (!opts.some(([k]) => k === state.target)) state.target = "auto";
  const c = controls("multi", { paintTarget: state.target, paintWidth: state.width });
  let s = c.choice("paintTarget", "改色范围", opts) + toneSummary(all);
  if (state.target === "edge" || (state.target === "auto" && count.mappedBorder))
    s += c.num("paintWidth", "改色时描边宽", 0.1, 20, 0.1, 1.8);
  let colors = 0, borders = 0, current;
  const totals=new Set();
  for (const o of all) {
    const patch = multiPaintPatch(objectPaintRole(o),state,"#000000",count.fill);
    if ("color" in patch) { colors++; current=o.val.color;totals.add(current); }
    if ("stroke" in patch) { borders++; current=o.val.stroke;totals.add(current); }
  }
  if (colors || borders)
    s += controls("multi", { color: /^#[0-9a-f]{6}$/i.test(current) ? current : ink }).color("color", "统一颜色");
  const notes=[];
  if (colors) notes.push(colors+" 项原色");
  if (borders) notes.push(borders+" 项描边");
  const keep=all.length-colors-borders;
  s+='<div class="paintReadout" data-varies="'+(totals.size>1)+'"><small>'+
    (notes.length?"改"+notes.join("、")+(keep?"，保留 "+keep+" 项":""):"此范围无可改项，可切换改色范围。")+"</small>";
  if ((state.target === "all" || state.target === "values") && count.mapped)
    s += '<small class="notice-warn">将覆盖 '+count.mapped+' 项数值配色。色标仍表示原映射。</small>';
  if (state.target === "all" && mixed)
    s += '<small class="notice-warn">叠加文字会与底色同色。</small>';
  if (state.target === "auto" && (count.mapped || mixed))
    s += "<small>有填充对象时保留叠加文字。数值配色受保护，可用描边突出。</small>";
  return s+"</div>";
}
function multiPaintChange(key, value) {
  if (key === "paintTarget" || key === "paintWidth") {
    paintSelection[key === "paintTarget" ? "target" : "width"] = value;
    return true;
  }
  if (key !== "color") return false;
  const all = selected.map((id) => rec.get(id)).filter((o) => o && "color" in o.val);
  const state = paintSelection?.signature === JSON.stringify([active, selected]) ? paintSelection : {};
  const anyFill = all.some((o) => objectPaintRole(o).fill);
  for (const o of all) {
    const patch = multiPaintPatch(objectPaintRole(o),state,value,anyFill);
    if (Object.keys(patch).length) put(o.id, patch);
  }
  return true;
}

