// Numeric encodings are capabilities of marks. A data field and a display
// range can be bound without changing input records or per-item overrides.
const channels = {
  color: { label: "颜色", prop: "color", marks: "*", defaults: ["#d6e9fb", "#1b578c"] },
  radius: {
    label: "半径",
    prop: "point",
    marks: ["point"],
    // Radius controls and handles use the same plot-aware radiusLimit().
    defaults: [2, 14],
    unit: "px",
  },
  thick: {
    label: "线宽",
    prop: "thick",
    marks: ["rule", "path", "rect", "point"],
    limits: [0, 24, 0.1],
    defaults: [0.8, 6],
    unit: "px",
  },
  opacity: { label: "不透明度", prop: "opacity", marks: "*", limits: [0, 1, 0.01], defaults: [0.2, 1] },
  angle: {
    label: "角度",
    prop: "angle",
    marks: ["point", "rule", "text", "rect"],
    limits: [-360, 360, 0.5],
    defaults: [-90, 90],
    unit: "°",
  },
  length: { label: "长度", prop: "length", marks: ["rule"], limits: [0, 1000, 0.5], defaults: [35, 180] },
  size: {
    label: "字号",
    prop: "size",
    marks: ["text"],
    limits: [2, 100, 0.5],
    defaults: [10, 24],
    unit: "px",
  },
};
function allowedChannels(mark) {
  return Object.keys(channels).filter((k) => channels[k].marks === "*" || channels[k].marks.includes(mark));
}
function boundChannels(spec) {
  return allowedChannels(spec.mark).filter((k) => spec.encode[k]);
}
// A kind has no spec of its own. Resolve its controls from the live layer
// records, including mappings created/disabled in the editor. A shared scale
// has just one editable owner, even when several layers read from it.
function scopeMappings(o) {
  const bindings = new Map();
  if (!o.scope || o.scope === "item") return bindings;
  const layers = o.scope === "kind"
    ? o.layers
    : [rec.get("L." + o.spec.id)];
  for (const key of allowedChannels(o.mark)) {
    const mapped = layers.filter(l => l?.spec.encode[key] && l.val[key + "On"]);
    if (!mapped.length) continue;
    const sources = new Set(mapped.map(l => key === "radius" && l.sizeMaster ? rec.get(l.sizeMaster) : l));
    bindings.set(key, { all: mapped.length === layers.length, sources });
  }
  return bindings;
}
function channelQuickKeys(key) {
  if (key === "color" || key === "angle") return [key + "Lo", key + "Hi"];
  if (key === "radius") return ["radiusGain", "radiusHi"];
  return [key + "Gain"];
}
function channelControl(o, key, prop) {
  const c = controls(o.id, o.val), channel = channels[key];
  if (key === "color") return c.color(prop, prop === "colorLo" ? "低值颜色" : "高值颜色");
  if (prop === key + "Gain") return c.num(prop, channel.label + "缩放 %", 1, 500, 1, 100);
  const limits = key === "radius" ? [0, radiusLimit(Math.max(o.val.radiusHi, o.val.radiusLo)), .1] : channel.limits;
  return c.num(prop, (prop === key + "Lo" ? "最小" : "最大") + channel.label, ...limits);
}
function kindMappingPanels(bindings) {
  let out = "";
  for (const [key, { sources }] of bindings) {
    for (const layer of sources) {
      const title = layer.name + " · " + channels[key].label + "映射";
      out += section(esc(title), channelQuickKeys(key).map(prop => channelControl(layer, key, prop)).join(""),
        true, "map-" + key + "-" + layer.id);
    }
  }
  return out;
}
const frameChannels = ["x","x2","y","y2"];
const frameOffsetKey = ch => "frameOffset" + ch.toUpperCase();
function positionChannels(o) {
  const {spec, val} = o;
  if (spec.space || spec.mark === "path") return [];
  const link = spec.layout;
  if (!link?.nodes || val.follow === false) return frameChannels;
  // An attached endpoint uses its node port instead of the fallback position.
  if (!link.to && val.fromAnchor !== "source" && (o.mark === "text" || o.mark === "point")) return [];
  if (link.to) return frameChannels.filter(ch => {
    const end = ch.length === 2;
    return (end ? val.toAnchor : val.fromAnchor) === "source" ||
      (!end && spec.encode[ch+"2"] == null && val.toAnchor === "source");
  });
  return frameChannels;
}
function encodedSpec(spec) {
  const edit = E["L." + spec.id];
  if (!edit) return spec;
  let encode = edit.channels && { ...spec.encode, ...edit.channels };
  for (const ch of frameChannels) {
    const offset = edit[frameOffsetKey(ch)];
    if (spec.encode[ch]?.frame == null || !Number.isFinite(offset)) continue;
    encode ??= { ...spec.encode };
    encode[ch] = { ...spec.encode[ch], offset };
  }
  return encode ? { ...spec, encode } : spec;
}
function scaleDefaults(spec) {
  const d = {};
  for (const k of boundChannels(spec)) {
    const s = spec.encode[k];
    if (k === "color") d.colorStops = s.stops || [];
    Object.assign(d, {
      [k + "On"]: s.enabled !== false,
      [k + "Min"]: s.domain[0],
      [k + "Max"]: s.domain[1],
      [k + "Lo"]: s.range[0],
      [k + "Hi"]: s.range[1],
      [k + "Gain"]: s.gain ?? 100,
      [k + "Reverse"]: !!s.reverse,
      [k + "Mode"]: s.mode || (k === "radius" ? "area" : "linear"),
    });
  }
  return d;
}
function scaledValue(style, key, value, stops) {
  if (key === "color") return rampColor(stops || rampPoints(style), value);
  const min = style[key + "Min"],
    max = style[key + "Max"];
  const a = style[key + "Lo"],
    b = style[key + "Hi"],
    gain = (style[key + "Gain"] ?? 100) / 100;
  let t = clamp((value - min) / (max - min), 0, 1);
  const mode = style[key + "Mode"];
  if (mode === "log" && min > 0)
    t = (Math.log(clamp(value, min, max)) - Math.log(min)) / (Math.log(max) - Math.log(min));
  if (mode === "sqrt") t = Math.sqrt(t);
  if (style[key + "Reverse"]) t = 1 - t;
  const v = mode === "area" ? Math.sqrt(a * a + (b * b - a * a) * t) : a + (b - a) * t;
  return key === "opacity" ? clamp(v * gain, 0, 1) : v * gain;
}
function mapValues(plan, row, style, info) {
  const { spec, lv, stops, mapped } = plan;
  for (const k of mapped) {
    const field = spec.encode[k].field,
      value = row[field];
    if (Number.isFinite(value) && lv[k + "On"]) style[channels[k].prop] = scaledValue(lv, k, value, stops);
    info.push(field + " " + (value ?? "—"));
  }
}
function validChannelChange(o, key, value) {
  const next = { ...o.val, ...E[o.id], [key]: value };
  for (const k of boundChannels(o.spec)) {
    if (next[k + "Min"] >= next[k + "Max"]) return false;
    if (k !== "color" && next[k + "Lo"] >= next[k + "Hi"]) return false;
    if (next[k + "Mode"] === "log" && next[k + "Min"] <= 0) return false;
  }
  return true;
}
function numericFields(o) {
  if (o.fields) return o.fields;
  o.fields = Object.keys(o.rows[0] || {}).filter(
    (k) => k !== "id" && o.rows.every((r) => Number.isFinite(r[k])),
  );
  return o.fields;
}
function dataRange(rows, field) {
  let a = Infinity,
    b = -Infinity;
  for (const r of rows) {
    a = Math.min(a, r[field]);
    b = Math.max(b, r[field]);
  }
  if (a === b) return [a - 1, b + 1];
  return [a, b];
}
function clearChannelValues(id, key) {
  if (!E[id]) return;
  for (const suffix of ["On", "Min", "Max", "Lo", "Hi", "Mode", "Reverse", "Gain", "Stops"])
    delete E[id][key + suffix];
}
function setChannel(o, key, field) {
  if (!allowedChannels(o.mark).includes(key) || !numericFields(o).includes(field)) return;
  const id = o.id,
    domain = dataRange(o.rows, field),
    prev = o.spec.encode[key];
  const range = prev ? [o.val[key + "Lo"], o.val[key + "Hi"]] : [...channels[key].defaults];
  const spec = { field, title: field, domain, range };
  if (prev && key === "color" && o.val.colorStops?.length) {
    const old = o.val.colorMax - o.val.colorMin;
    spec.stops = o.val.colorStops.map((s) => ({
      ...s,
      value: domain[0] + ((s.value - o.val.colorMin) / old) * (domain[1] - domain[0]),
    }));
  }
  clearChannelValues(id, key);
  put(id, { channels: { ...E[id]?.channels, [key]: spec } });
  const guide = "guide." + o.spec.id + "." + key;
  for (const k of Object.keys(E)) if (k === guide || k.startsWith(guide + ".")) delete E[k];
}
function channelAction(action, o) {
  if (!o) return;
  if (action.startsWith("release-")) {
    const prop = action.slice(8),
      list = styleDescendants(o);
    return act(() => {
      for (const id of list) if (E[id]) delete E[id][prop];
    });
  }
  if (o.scope !== "layer") return;
  if (action === "channelAdd") {
    const prop = $("#mapChannel").value,
      field = $("#mapField").value;
    act(() => setChannel(o, prop, field));
    cueSection("map-"+prop);
    return;
  }
  const key = action.split("-")[1];
  if (!channels[key]) return;
  if (action.startsWith("channelReset-"))
    return act(() => {
      clearChannelValues(o.id, key);
      if (E[o.id]?.channels) delete E[o.id].channels[key];
      const guide = "guide." + o.spec.id + "." + key;
      for (const k of Object.keys(E)) if (k === guide || k.startsWith(guide + ".")) delete E[k];
    });
  if (action.startsWith("channelRange-"))
    return act(() => {
      const [lo, hi] = dataRange(o.rows, o.spec.encode[key].field);
      const patch = { [key + "Min"]: lo, [key + "Max"]: hi };
      if (o.val[key + "Mode"] === "log" && lo <= 0) patch[key + "Mode"] = "linear";
      if (key === "color") {
        patch.colorStops = o.val.colorStops.map((s) => ({
          ...s,
          value: lo + ((s.value - o.val.colorMin) / (o.val.colorMax - o.val.colorMin)) * (hi - lo),
        }));
      }
      put(o.id, patch);
    });
}
function scalePanel(o, key) {
  const spec = o.spec.encode[key];
  if (!spec) return "";
  const v = o.val,
    c = controls(o.id, v),
    color = key === "color",
    radius = key === "radius";
  const guideId = "guide." + o.spec.id + "." + key;
  const guide = rec.get(guideId);
  const channel = channels[key],
    title = radius ? "大小" : channel.label;
  const prop = key + "Field";
  const fields = numericFields(o).map((k) => [k, esc(k)]);
  const field = controls(o.id, { [prop]: spec.field }).choice(prop, "数据字段", fields);
  if (radius && o.sizeMaster) {
    return section("共用半径映射 · "+esc(spec.field),field+
      "<small>范围、插值、缩放取自 "+esc(rec.get(o.sizeMaster).name)+"。切换「关联半径」为独立大小可恢复本层设置。</small>"+
      layerPick(o.sizeMaster,"调整共用半径") + layerPick(guideId,"编辑图例"));
  }
  const modes = [
    ["linear", "线性"],
    ["sqrt", "平方根"],
  ];
  if (radius) modes.unshift(["area", "面积正比"]);
  if (v[key + "Min"] > 0) modes.push(["log", "对数"]);
  const ends = channelControl(o, key, key + "Lo") + channelControl(o, key, key + "Hi");
  const scale = color
    ? ends + rampPanel(o)
    : ends +
      c.choice(key + "Mode", "插值", modes) +
      c.bool(key + "Reverse", "反向映射") +
      (key === "angle" ? "" : channelControl(o, key, key + "Gain"));
  const source = f.layers.find((l) => l.id === o.spec.id);
  const origin = !!source.encode[key];
  const note = color
    ? "颜色按节点分段插值。"
    : key === "opacity"
      ? "放大后最大不透明度为 1。"
      : key === "length"
        ? v.lengthUnits === "px"
          ? "长度按像素。"
          : "长度按原始线长的百分比。"
        : key === "angle"
          ? "角度顺时针为正。"
          : "单位为像素。";
  return section(
    title + "映射 · " + esc(spec.field),
    c.bool(key + "On", "启用" + title + "映射") +
      field +
      c.range(key + "Min", "下限") +
      c.range(key + "Max", "上限") +
      '<div class="twobtn">' +
      button("channelRange-" + key, "取数据范围") +
      button("channelReset-" + key, origin ? "恢复映射" : "移除映射") +
      "</div>" +
      scale +
      '<div class="twobtn">' +
      layerPick(guideId, "编辑图例") +
      '<button data-hide="' +
      guideId +
      '">' +
      (guide.val.hide ? "显示图例" : "隐藏图例") +
      "</button></div>" +
      "<small>" +
      note +
      "超出范围取端点值，单项设置优先。</small>",
    true,
    "map-" + key,
  );
}
function channelCreator(o) {
  const fields = numericFields(o);
  const free = allowedChannels(o.mark).filter((k) => !o.spec.encode[k]);
  if (!fields.length || !free.length) return "";
  const fieldOptions = fields.map((k) => '<option value="' + esc(k) + '">' + esc(k) + "</option>").join("");
  const channelOptions = free
    .map((k) => '<option value="' + k + '">' + channels[k].label + "</option>")
    .join("");
  const row = controls(o.id, o.val).row;
  return section(
    "添加数值映射",
    row("样式", '<select id="mapChannel" aria-label="映射样式">' + channelOptions + "</select>") +
      row("数据字段", '<select id="mapField" aria-label="新映射字段">' + fieldOptions + "</select>") +
      button("channelAdd", "建立映射") +
      "<small>用本层数值控制样式。建立后可调整数据范围、比例和图例。</small>",
    false,
  );
}
const overrideNames = {
  boxMode: "文字框",
  boxFit: "适配方式",
  boxScaleX: "占宽",
  boxScaleY: "占高",
  boxWidth: "文字框宽",
  boxHeight: "文字框高",
  boxPad: "文字内边距",
  boxAlignY: "上下对齐",
  color: "颜色",
  point: "半径",
  thick: "线宽",
  opacity: "不透明度",
  angle: "角度",
  length: "长度",
  size: "字号",
  span: "相对宽度",
  heightSpan: "相对高度",
  inset: "内缩",
  stroke: "描边",
  marker: "点形",
  dash: "线型",
  startMark: "起点",
  endMark: "终点",
  head: "标记长",
  font: "字体",
  bold: "粗体",
  italic: "斜体",
  align: "对齐",
  spacing: "字距",
  halo: "文字描边",
  r: "圆角",
  route: "路径",
  routeAt: "转折比例",
  routeOffset: "路径偏移",
  corner: "转角",
  orient: "方向模式",
  radialGap: "径向偏移",
};
function styleDescendants(o) {
  if (o.scope === "item") return [o.id];
  const ids = [];
  for (const id of Object.keys(E)) {
    const r = rec.get(id);
    if (!r?.scope || r.id === o.id || r.mark !== o.mark) continue;
    if (
      o.scope === "kind" ||
      (r.spec === o.spec && (o.scope === "layer" || (r.scope === "item" && r.subset === o.id)))
    )
      ids.push(id);
  }
  return ids;
}
function scopeOverrides(o) {
  return o.mark === "text" ? {...overrideNames, dx:"水平偏移", dy:"垂直偏移"} : overrideNames;
}
function overridePanel(o) {
  const existing = styleDescendants(o),
    buttons = [];
  for (const [key, title] of Object.entries(scopeOverrides(o))) {
    const count = existing.filter((id) => E[id]?.[key] != null).length;
    if (count) buttons.push(button("release-" + key, title + (o.scope === "item" ? "" : " · " + count)));
  }
  if (!buttons.length) return "";
  return section(
    o.scope === "item" ? "恢复跟随" : "单独修改的样式",
    '<div class="kindList">' +
      buttons.join("") +
      "</div>" +
      "<small>点击某项，只清除该项的单独设置。其他属性、文字和显隐保持不变。</small>",
    o.scope !== "item",
    "overrides",
  );
}
function mappingPanels(o) {
  if (o.scope !== "layer") return "";
  return boundChannels(o.spec)
    .map((k) => scalePanel(o, k))
    .join("");
}
function numericGuide(spec, k, style, top, enabled) {
  const s = spec.encode[k],
    id = "guide." + spec.id + "." + k,
    owner = "L." + spec.id;
  const x = plot.x + plot.w + (plot.rightAxis || 0) + 38;
  const title = String(s.title || s.field);
  return obj(
    id,
    title + " · " + channels[k].label + "图例",
    "guide",
    {
      size: 14,
      color: paper.ink,
      length: 98,
      autoFit: true,
      gap: 12,
      digits: -1,
      hide: s.guide === false,
    },
    (v) => {
      const items = symbolValues(v,style[k+"Min"],style[k+"Max"]).map(({value,key})=>{
        const amount = scaledValue(style, k, value);
        const unit = k === "length" ? (style.lengthUnits === "px" ? "px" : "%") : channels[k].unit || "";
        return { value, key, amount, glyph: String(+amount.toFixed(2)) + unit };
      });
      let width = k === "thick" ? 38 : k === "opacity" ? 27 : 0;
      let height = v.size + 4;
      for (const {key:i,amount,glyph} of items) {
        if (k === "thick") height = Math.max(height, amount);
        else if (k !== "opacity") {
          const item = { ...v, ...E[id + ".sample" + i] },
            m = paintedMetrics(glyph, item);
          const sampleStyle = E[id + ".sample" + i];
          width = Math.max(width, m.width + Math.max(0, sampleStyle?.flowOffset?.[0] ?? sampleStyle?.dx ?? 0));
          height = Math.max(height, m.up + m.down);
        }
      }
      const length = guideLength(id, v, (height + 10) * Math.max(1,items.length-1));
      const first = top + v.size + 12 + height / 2;
      const text = (key, value, x1, y, bold = false) =>
        label(
          id + "." + key,
          title + " · " + value,
          value,
          x1,
          y,
          v.size,
          { ...textFace(v), align: "start", bold: bold || v.bold, color: v.color },
          { tree: false, owner: id },
        );
      let right =
        x + paintedMetrics(E[id + ".title"]?.text ?? title, { ...v, bold: true, ...E[id + ".title"] }).width;
      let body = text("title", title, x, top, true);
      items.forEach(({ value, amount, glyph, key:i }, index) => {
        const cy = first + length*(items.length>1?index/(items.length-1):0.5);
        const ty = cy + v.size * 0.34;
        if (k === "thick") body += line(x, cy, x + width, cy, v.color, amount);
        else if (k === "opacity")
          body += '<g opacity="' + amount + '">' + rect(x, cy - 7, width, 14, v.color, 2) + "</g>";
        else
          body += valueLabel(
            id + ".sample" + i,
            title + " · 映射示例",
            glyph,
            x,
            cy,
            { ...v, align: "start" },
            id,
            "示例值跟随图层的数值映射更新。",
            { flowItem:true },
          );
        const label = guideNumber(value, v.digits),
          x2 = x + width + v.gap;
        body += text(i, label, x2, ty);
        const tick = rec.get(id + "." + i);
        right = Math.max(right, x2 + (tick.val.dx || 0) + paintedMetrics(tick.val.text, tick.val).width);
      });
      const bottom = first + length + height / 2;
      const item = rec.get(id);
      item.advance = bottom - top + 42;
      if (enabled && !v.hide) {
        item.edge = right + (v.dx || 0);
        fitExtent(right, bottom, plot.expand ? {...v,autoFit:true} : v);
        for (const key of ["title",...items.map(t=>t.key)]) fitFurniture(rec.get(id+"."+key),v);
      }
      return rect(x - 8, top - 22, right - x + 16, bottom - top + 30, "transparent") + body;
    },
    { owner, channel: k, move: true, placement: [x, top] },
  );
}
