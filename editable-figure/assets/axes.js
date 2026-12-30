// Named numeric or categorical scales. A layer picks one per direction.
// Bands let several scales occupy the same track without sharing their units.
function axisRef(id) {
  return id === "x" || id === "y" ? "axis" + id : "axis." + id;
}
const axisDirection = (side) => (["top", "bottom"].includes(side) ? "x" : "y");
const sideNames = { bottom: "下", top: "上", left: "左", right: "右" };
function axisDefinitions() {
  return [
    ...["x", "y"].map((key) => ({
      id: key,
      key,
      primary: true,
      name: key.toUpperCase() + " 轴",
      style: f.axisStyle?.[key] || {},
      range: f[key + "Range"],
      labels: f[key + "Labels"],
      title: f[key + "Title"] || "",
    })),
    ...[...(f.axes || []), ...(E.addedAxes || [])].map((a) => ({ ...a, key: axisDirection(a.side) })),
  ];
}
function axisFor(spec, key) {
  if (spec.space)
    return (
      E[spaceRef(spec)]?.[key + "Axis"] ?? f.spaces.find((s) => s.id === spec.space)[key + "Axis"] ?? key
    );
  const choice = E["L." + spec.id]?.[key + "Axis"] ?? spec[key + "Axis"] ?? key;
  return choice;
}
function bandDefs(key) {
  const order = E.plot?.[key + "Order"];
  let rows = (f.bands?.[key] || []).map((b) => ({ ...b, ...E["band." + key + "." + b.id] }));
  if (order) rows.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
  return rows;
}
// When shrinking, keep at least a tenth of each dimension for the bands.
// Keep the requested spacing, so growing the frame restores it automatically.
function bandGapInfo(key, count) {
  const n = Math.max(0, count - 1);
  const length = key === "x" ? plot.w : plot.h;
  const cap = n ? (0.9 * length) / n : 0;
  const wanted = plot[key + "Gap"] || 0;
  return { cap, wanted, gap: clamp(wanted, 0, cap) };
}
function bandParts(key, target) {
  const parts = bandDefs(key);
  const full = { ratio: 1, offset: 0, index: 0, gap: 0, count: 1 };
  if (!target || !parts.length) return full;
  const idx = parts.findIndex((p) => p.id === target);
  if (idx < 0) return full;
  const largest = Math.max(...parts.map(p=>p.weight));
  const relative = parts.map(p=>Math.max(1e-12,p.weight/largest));
  const sum = relative.reduce((a,b)=>a+b,0);
  const { gap } = bandGapInfo(key, parts.length);
  return {
    ratio: relative[idx] / sum,
    offset: relative.slice(0,idx).reduce((a,b)=>a+b,0) / sum,
    index: idx,
    gap,
    count: parts.length,
  };
}
function axisBand(key, target) {
  const parts = bandParts(key, target),
    hor = key === "x";
  const length = (hor ? plot.w : plot.h) - parts.gap * (parts.count - 1);
  const size = parts.ratio * length;
  const start = parts.offset * length + parts.gap * parts.index;
  const lo = hor ? plot.x + start : plot.y + plot.h - start - size;
  const hi = lo + size;
  return { lo, hi, size, at: (t) => (hor ? lo + size * t : hi - size * t) };
}
function layerCoordinates(index, ranges, tables) {
  const axes = new Map(),
    clipping = new Map();
  let defs = "",
    grid = "",
    svg = "";
  const tag = "plotClip" + index + (mini ? "m" : "");
  function makeClip(x, y, w, h) {
    const key = [x, y, w, h].join("|");
    if (clipping.has(key)) return clipping.get(key);
    const id = tag + (clipping.size ? "_" + clipping.size : "");
    clipping.set(key, id);
    defs += '<clipPath id="' + id + '">' + rect(x, y, w, h, "white") + "</clipPath>";
    return id;
  }
  makeClip(plot.x, plot.y, plot.w, plot.h);
  for (const key of ["x", "y"]) {
    for (const b of f.bands?.[key] || []) {
      const id = "band." + key + "." + b.id;
      register(id, b.name, "band", { weight: b.weight }, { tree: false, key, band: b });
    }
  }
  fitAxisPairs();
  for (const spec of axisDefinitions()) {
    const labels = spec.labels;
    const range = labels
      ? [-0.5, labels.length - 0.5, 1]
      : spec.primary
        ? ranges[spec.key] || spec.range
        : spec.range;
    const ax = axis(spec.key, range, labels, null, spec, tables, axes.get(spec.key));
    axes.set(spec.id, ax);
    grid += ax.grid;
    svg += ax.svg;
  }
  const contexts = new Map(),
    spaces = new Map();
  for (const def of f.spaces || []) {
    const s = spaceCoordinates(def, axes, tables);
    if (s.outline) {
      s.clip = tag + "_projected_" + def.id;
      defs += '<clipPath id="' + s.clip + '">' + path(s.outline, "white") + "</clipPath>";
    }
    spaces.set(def.id, s);
    grid += s.grid;
    svg += s.svg;
  }
  for (const spec of f.layers) {
    const X = axes.get(axisFor(spec, "x")) || axes.get("x");
    const Y = axes.get(axisFor(spec, "y")) || axes.get("y");
    const clip = makeClip(X.band.lo, Y.band.lo, X.band.size, Y.band.size);
    const space = spaces.get(spec.space);
    if (space) contexts.set(spec.id, { X: { ...X, space }, Y: { ...Y, space }, clip: space.clip || clip });
    else contexts.set(spec.id, { X, Y, clip });
  }
  return { contexts, grid, svg, defs: "<defs>" + defs + "</defs>" };
}
function formatTick(value, v) {
  const fmt = v.numberFormat || "decimal";
  const num = fmt === "percent" ? value * 100 : value;
  let text;
  if (fmt === "scientific") text = v.digits < 0 ? num.toExponential() : num.toExponential(v.digits);
  else text = v.digits < 0 ? String(+num.toPrecision(12)) : num.toFixed(v.digits);
  return (v.prefix || "") + text + (fmt === "percent" ? "%" : "") + (v.suffix || "");
}
function tickValues(v, categories, layout) {
  if (categories)
    return categories.map((t, i) => [layout ? i + 0.5 : i, (v.prefix || "") + t + (v.suffix || ""), i]);
  return numericTicks(v);
}
function axis(key, range, categories, layout, spec, tables, main) {
  const hor = key === "x",
    token = spec?.id || key,
    id = axisRef(token),
    gridId = "grid." + token,
    extra = spec && !spec.primary,
    name = spec?.name || (hor ? "X 轴" : "Y 轴"),
    [min, max, step] = range;
  const style = spec?.style || f.axisStyle?.[key] || {};
  let v = register(
    id,
    name,
    "axis",
    {
      ...numericAxisDefaults,
      ...(extra && !categories ? axisLinkDefaults : {}),
      ...(categories && !layout ? categoryDefaults : {}),
      min,
      max,
      step,
      reverse: false,
      color: paper.ink,
      thick: 1.6,
      tick: 6,
      direction: 1,
      gap: 10,
      size: 17,
      angle: 0,
      grid: !extra && !hor && f.type !== "umap" && !E[id]?.hide && !style.hide,
      gridColor: "#dfe5ee",
      gridWidth: 1,
      gridOpacity: 1,
      dash: "",
      digits: -1,
      side: false,
      labels: true,
      placement: spec?.side || (hor ? "bottom" : "left"),
      offset: 0,
      titleGap: hor ? 69 : 65,
      band: "",
      across: "",
      prefix: "",
      suffix: "",
      numberFormat: "decimal",
      ...style,
    },
    { hor, cat: !!categories, key, axisSpec: spec, token, gridId, categories },
  );
  const sync = rec.get("plot").syncAxes?.get(token);
  if (sync) {
    rec.get(id).sync = sync;
    Object.assign(v,sync.patch);
    if (sync.master || sync.children.length) Object.assign(v,{alignMode:"off",followReverse:false});
  }
  const issue = categories ? "" : axisIssue(v, key, token, tables);
  if (categories || issue) v.axisScale = "linear";
  if (issue) rec.get(id).scaleIssue = issue;
  const { band, cross } = fittedBands(token,key,v);
  if (extra) v = alignedAxis(rec.get(id), main, band);
  const axisObject = rec.get(id);
  const fold = axisObject.compaction = collectSlots(axisObject,tables);
  const useFold = fold?.active.length && fold.removed.length && !categories &&
    fold.forward(v.max) - fold.forward(v.min) > fold.pitch * 1e-9;
  const mapping = useFold ? fold : axisMapping(v),
    lo = mapping.forward(v.min),
    hi = mapping.forward(v.max);
  const { x } = plot,
    far = v.placement === "top" || v.placement === "right";
  const dir = hor ? (far ? -1 : 1) : far ? 1 : -1;
  const edge = (dir > 0 ? cross.hi : cross.lo) + dir * v.offset;
  const order = categories ? orderedIndices(categories.length, v.categoryOrder) : [];
  const custom = order.some((i, k) => i !== k) && !hasRegionAxis(token);
  rec.get(id).customOrder = custom;
  const slots = custom ? slotIndex(order) : null;
  const reflow = categories && !layout ? slotProjection(axisObject, custom ? order : categories.map((_,i)=>i), band, v) : null;
  const discrete = reflow?.scale || (categories && !layout ? discreteAxis(v, band, categories.length) : null);
  if (discrete && !reflow) discrete.slots = slots;
  rec.get(id).discrete = discrete;
  const pos = (value, bias = 0) => {
    if (reflow) return reflow.pos(value,bias);
    if (slots) {
      const delta = layout ? 0.5 : 0;
      value = projectedSlot(value - delta, slots, bias) + delta;
    }
    if (discrete) return discrete.pos(value, bias);
    if (layout)
      return x + layout.first + ((v.reverse ? categories.length - value : value) - 0.5) * layout.pitch;
    const r = (mapping.forward(value) - lo) / (hi - lo);
    const t = v.reverse ? 1 - r : r;
    const start = (v.startPad || 0) / 100,
      end = (v.endPad || 0) / 100;
    return band.at(start + t * (1 - start - end));
  };
  const invert = (px) => {
    if (reflow) return reflow.invert(px);
    if (discrete) {
      const n = discrete.invert(px);
      return slots ? projectedSlot(n, order) : n;
    }
    const t = (px - pos(v.min)) / (pos(v.max) - pos(v.min));
    return mapping.inverse(lo + t * (hi - lo));
  };
  // A frame anchor is local to the fitted band. Offset in SVG units after
  // projection so a positive vertical offset always moves down the page.
  const bind = (row, ch, bias = 0) => ch?.frame == null
    ? pos(field(row, ch), bias) : band.at(ch.frame) + (ch.offset ?? 0);
  const vals = foldedTicks(tickValues(v, categories, layout),axisObject,v);
  const titleText = spec?.title ?? (extra ? "" : (f[key + "Title"] ?? ""));
  const gridName = (extra ? name + " · " : "") + (hor ? "纵向网格线" : "横向网格线");
  register(gridId, gridName, "grid", { hide: !v.grid }, { axis: id });
  let grid = "",
    ticks = "",
    labels = "";
  const places =
    hor && v.labels
      ? horizontalLabels(
          id,
          vals.map(([n, text, i]) => ({ id: id + ".t" + i, text, x: pos(n) })),
          far,
        )
      : null;
  const off = (v.direction > 0 ? v.tick : 0) + v.gap;
  let widest = 0;
  if (!categories && v.minorCount && !(fold && v.compactEnabled !== false && v.compactLabels === "index") && (!fold || fold.active.length)) {
    let aux = "";
    for (const n of minorTicks(vals, v)) {
      if (fold?.gone(n)) continue;
      const t = pos(n),
        tip = edge + dir * v.minorLength * v.direction;
      if (v.minorLength && v.minorWidth)
        ticks += hor
          ? line(t, edge, t, tip, v.color, v.minorWidth)
          : line(edge, t, tip, t, v.color, v.minorWidth);
      if (v.grid && v.minorGrid) {
        const pair = hor ? [t, cross.lo, t, cross.hi] : [cross.lo, t, cross.hi, t];
        aux += line(...pair, v.gridColor, v.gridWidth, v.dash);
      }
    }
    if (aux) grid += '<g opacity="' + v.minorOpacity + '">' + aux + "</g>";
  }
  for (const [n, str, index] of vals) {
    const t = pos(n);
    if (v.grid) {
      const ends = hor ? [t, cross.lo, t, cross.hi] : [cross.lo, t, cross.hi, t];
      grid +=
        line(...ends, v.gridColor, v.gridWidth, v.dash) +
        line(...ends, "transparent", Math.max(9, v.gridWidth));
    }
    const tip = edge + dir * v.tick * v.direction;
    ticks += hor ? line(t, edge, t, tip, v.color, v.thick) : line(edge, t, tip, t, v.color, v.thick);
    const tickId = id + ".t" + index;
    const place = places?.get(tickId);
    if (!v.labels) continue;
    labels += label(
      tickId,
      name + " · " + str,
      str,
      hor ? t + place.shift : edge + dir * off,
      hor ? edge + dir * off + (far ? -v.size * 0.17 : v.size * 0.83) : t + v.size * 0.33,
      v.size,
      {
        align: hor ? place.align : far ? "start" : "end",
        color: v.labelColor ?? v.color,
        ...textFace(v),
        angle: hor ? place.angle : v.angle,
      },
      { tree: false, owner: id },
    );
    if (!hor) {
      const tick = rec.get(tickId).val;
      if (!tick.hide) {
        const m = paintedMetrics(tick.text, tick),
          a = ((tick.angle || 0) * Math.PI) / 180;
        widest = Math.max(
          widest,
          Math.abs(m.width * Math.cos(a)) + Math.abs((m.up + m.down) * Math.sin(a)) + dir * (tick.dx || 0),
        );
      }
    }
  }
  const tickDepth = hor ? off + (far ? 0.17 : 0.83) * v.size + (places?.depth || 0) : off + widest;
  const autoTitle = (hor ? !!places?.depth : !!v.labels) && v.fitTitle !== false;
  const titleOffset = autoTitle ? Math.max(v.titleGap, tickDepth + 26) : v.titleGap;
  const titleAt = hor
    ? [(band.lo + band.hi) / 2, edge + dir * titleOffset]
    : [edge + dir * titleOffset, (band.lo + band.hi) / 2];
  const title = label(
    id + ".title",
    name + "标题",
    titleText,
    ...titleAt,
    extra ? 16 : 19,
    { angle: hor ? 0 : far ? 90 : -90, bold: true, color: v.color },
    { owner: id, ownSize: true, placement: titleAt },
  );
  if(!v.hide && title && f.type==="layers" && plot.expand && plot.expandLabels!==false && !paper.fixedSize){
    const t=rec.get(id+".title").val;
    if(t.text&&!t.hide&&t.opacity!==0){
      const [x,y]=titleAt;
      extendForLabel(labelPolygon(x+(t.dx||0),y+(t.dy||0),labelMetrics(t.text,t),
        {align:t.align||"middle",angle:t.angle||0},Math.max(2,(t.halo||0)/2)));
    }
  }
  const spine = (coord, c, w) =>
    hor ? line(band.lo, coord, band.hi, coord, c, w) : line(coord, band.lo, coord, band.hi, c, w);
  const svg =
    spine(edge, v.color, v.thick) +
    (v.side ? spine(dir > 0 ? cross.lo : cross.hi, v.color, v.thick) : "") +
    ticks +
    spine(edge, "transparent", 14) +
    labels +
    title;
  if (!v.hide && far) {
    const t = rec.get(id + ".title").val;
    const depth =
      Math.max(0, v.labels ? tickDepth : v.tick, t.text && !t.hide ? titleOffset + t.size * 0.75 : 0) +
      v.offset;
    if (hor) plot.topAxis = Math.max(plot.topAxis || 0, depth - (cross.lo - plot.y));
    else {
      plot.rightAxis = Math.max(plot.rightAxis || 0, depth - (plot.x + plot.w - cross.hi));
      fitExtent(plot.x + plot.w + plot.rightAxis, 0, { autoFit: v.autoFit !== false });
    }
  }
  if (grid) grid = `<g data-id="${gridId}" opacity="${v.gridOpacity}">${grid}</g>`;
  return {
    v,
    pos,
    grid,
    band,
    id,
    invert,
    bind,
    discrete,
    fold,
    svg: v.hide ? "" : `<g data-id="${id}">${svg}</g>`,
  };
}
function axisMembers(o) {
  if (f.type !== "layers") return "";
  const axisOpts = axisDefinitions()
    .filter((a) => a.key === o.key)
    .map((a) => [a.id, esc(a.name)]);
  const bound = f.layers.filter((l) => axisFor(l, o.key) === o.token);
  const list =
    '<div class="kindList">' + bound.map((l) => layerPick("L." + l.id, l.name)).join("") + "</div>";
  const name = o.hor ? "X" : "Y";
  const group = f.layers
    .filter((l) => !l.space)
    .map((l) => {
      const key = o.key + "Axis";
      const c = controls("L." + l.id, { [key]: axisFor(l, o.key) });
      return c.choice(key, esc(l.name), axisOpts);
    })
    .join("");
  const projected = (f.spaces || [])
    .map((s) => {
      const id = "P." + s.id,
        options = axisDefinitions()
          .filter((a) => a.key === o.key && !a.labels)
          .map((a) => [a.id, esc(a.name)]);
      return controls(id, rec.get(id).val).choice(o.key + "Axis", esc(s.name), options);
    })
    .join("");
  const created = E.addedAxes?.some((a) => a.id === o.token);
  const custom = created ? button("removeAxis", "删除副轴并恢复原绑定") : "";
  return section(
    name + " 轴绑定 · " + bound.length + " 层",
    (bound.length ? list : "<small>当前没有图层绑定此轴。</small>") +
      "<small>改绑后使用目标轴的范围和位置。数据值保持不变。</small>" +
      group +
      projected +
      custom,
    false,
    "boundLayers",
  );
}
function axisPane() {
  if (f.type !== "layers") return "";
  const additional = axisDefinitions().filter((a) => !a.primary);
  const options = additional
    .map((a) => {
      const id = axisRef(a.id);
      const v = rec.get(id).val;
      return layerPick(
        id,
        sideNames[v.placement] + " · " + a.name + (v.hide ? "（隐藏）" : ""),
        selected.includes(id),
      );
    })
    .join("");
  return (
    '<div class="axis-list">' +
    (options ? '<div class="kindList">' + options + "</div>" : "") +
    '<div class="twobtn">' +
    button("addAxisX", "＋ 上方 X 轴") +
    button("addAxisY", "＋ 右侧 Y 轴") +
    "</div></div>"
  );
}
function axisBindingPanel(o) {
  if (o.scope !== "layer") return "";
  if (o.spec.space) return spaceList(o.spec.space);
  const list = axisDefinitions();
  if (list.length <= 2) return "";
  let fields = "";
  for (const key of ["x", "y"]) {
    const axes = list.filter((a) => a.key === key);
    if (axes.length < 2) continue;
    const id = axisFor(o.spec, key),
      prop = key + "Axis";
    fields += controls(o.id, { [prop]: id }).choice(
      prop,
      key.toUpperCase() + " 轴",
      axes.map((a) => [a.id, esc(a.name)]),
    );
  }
  return section(
    "绑定坐标轴",
    fields +
      '<div class="kindList">' +
      ["x", "y"]
        .map((key) => {
          const id = axisRef(axisFor(o.spec, key)),
            r = rec.get(id);
          return layerPick(id, "编辑 " + r.name);
        })
        .join("") +
      "</div>",
  );
}
function axisPosition(o) {
  const c = controls(o.id, o.val),
    hor = o.hor;
  let html =
    c.choice(
      "placement",
      "位置",
      hor
        ? [
            ["bottom", "下方"],
            ["top", "上方"],
          ]
        : [
            ["left", "左侧"],
            ["right", "右侧"],
          ],
    ) +
    c.num("offset", "向外偏移 px", -200, 360, 0.5) +
    c.num("titleGap", "标题距离 px", 0, 260, 0.5) +
    c.bool("fitTitle", "标题自动避让", true) +
    c.bool("autoFit", "为坐标轴保留空间", true) +
    c.bool("hide", "隐藏轴线与刻度");
  if (f.type === "layers") {
    const other = hor ? "y" : "x";
    for (const dir of [o.key, other]) {
      const bands = bandDefs(dir);
      if (!bands.length) continue;
      html += c.choice(dir === o.key ? "band" : "across", dir === o.key ? "所在区段" : "对侧范围", [
        ["", "完整范围"],
        ...bands.map((b) => [b.id, esc(b.name)]),
      ]);
    }
  }
  return section("位置与标题", layerPick(o.id + ".title", "编辑轴标题") + html, false);
}
function axisLabelStyle(o) {
  const c = controls(o.id, o.val);
  return section(
    "刻度文字",
    c.color("labelColor", "刻度颜色", o.val.color) +
      typeControls(c) +
      c.str("prefix", "前缀") +
      c.str("suffix", "后缀") +
      (o.cat
        ? ""
        : c.choice("numberFormat", "数值格式", [
            ["decimal", "常规"],
            ["scientific", "科学计数"],
            ["percent", "比例转百分数"],
          ])) +
      "<small>单独改过的文字保留原样。点选相应文字后恢复，可重新跟随。</small>",
    false,
  );
}
function bandWeightField(id,b) {
  // The slider follows the local order of magnitude. Typing supports full precision.
  const scale = Math.max(b.weight, rec.get(id).def.weight);
  const step = Math.max(Number.MIN_VALUE,Math.min(b.weight,10 ** (Math.floor(Math.log10(scale))-2)));
  const high = Math.min(Number.MAX_VALUE,scale*2);
  const p = attrs(id,"weight"), name = esc(b.name);
  return controls(id,b).row(name,
    '<div class="numeric"><input type="range" aria-label="'+name+' 滑块" '+p+' min="'+step+'" max="'+high+
    '" step="any" value="'+b.weight+'"><input aria-label="'+name+'" type="number" '+p+
    ' min="5e-324" max="'+Number.MAX_VALUE+'" step="any" value="'+b.weight+'"></div>');
}
function bandControls() {
  let out = "";
  for (const key of ["y", "x"]) {
    let bands = bandDefs(key);
    if (!bands.length) continue;
    if (key === "y") bands.reverse();
    let fields = "";
    for (const b of bands) {
      const id = "band." + key + "." + b.id;
      fields +=
        (bands.length>1?panelPixelField(bandPlan(key),bandDefs(key).findIndex(t=>t.id===b.id)):"")+
        bandWeightField(id,b) +
        '<div class="geometry-note"><small data-band-size="' +
        id +
        '"></small>' +
        button("bandUp-" + id, key === "x" ? "左移" : "上移") +
        button("bandDown-" + id, key === "x" ? "右移" : "下移") +
        "</div>";
    }
    if (bands.length > 1) {
      fields+=panelSpacingFields(bandPlan(key));
    }
    out += section(
      (key === "x" ? "横向" : "纵向") + "区段比例",
      fields +
        "<small>各区段按权重分配轴长。共用同一区段的轴和数据层会一起移动。</small>" +
        button("resetBands-" + key, "恢复区段布局"),
    );
  }
  return out;
}
function bandNotes(update) {
  for (const el of $$("[data-band-gap]")) {
    const k = el.dataset.bandGap;
    const { gap, cap, wanted } = bandGapInfo(k, bandDefs(k).length);
    update("plot", k + "Gap", gap, cap);
    el.classList.toggle("notice-warn",wanted>cap+.005);
    el.textContent =
      "相邻区段间隔，上限 " +
      round(cap) +
      " px" +
      (wanted > cap + 0.005 ? "。已临时压缩，拉长后恢复到 " + round(wanted) + " px" : "");
  }
  for (const el of $$("[data-band-size]")) {
    const r = rec.get(el.dataset.bandSize);
    if (!r) continue;
    const { size } = axisBand(r.key, r.band.id);
    el.textContent = round(size) + " px";
  }
}
function axisAction(action, o) {
  if (action.startsWith("band")) {
    const id = action.slice(action.indexOf("-") + 1);
    const r = rec.get(id);
    const list = bandDefs(r.key).map((b) => b.id);
    const i = list.indexOf(r.band.id);
    const delta = (action.startsWith("bandUp") ? 1 : -1) * (r.key === "y" ? 1 : -1);
    const j = i + delta;
    if (j < 0 || j >= list.length) return notify("已在最外侧");
    [list[i], list[j]] = [list[j], list[i]];
    act(() => put("plot", { [r.key + "Order"]: list }));
    return;
  }
  if (action.startsWith("resetBands-")) {
    const k = action.at(-1);
    return act(() => {
      for (const b of bandDefs(k)) delete E["band." + k + "." + b.id];
      if (E.plot) {
        delete E.plot[k + "Order"];
        delete E.plot[k + "Gap"];
        delete E.plot[k + "FixedTotal"];
      }
    });
  }
  if (action === "removeAxis") {
    if (!E.addedAxes?.some((a) => a.id === o.token)) return;
    act(() => {
      E.addedAxes = E.addedAxes.filter((a) => a.id !== o.token);
      for (const k of Object.keys(E)) if (k === o.id || k.startsWith(o.id + ".")) delete E[k];
      for (const pair of rec.get("plot").pairs.values())
        if (pair.x===o.token || pair.y===o.token) delete E[pair.id];
      for (const child of o.sync?.children || []) put(axisRef(child), {syncAxis:""});
      for (const l of f.layers) {
        const e = E[l.space ? spaceRef(l) : "L." + l.id],
          k = o.key + "Axis";
        if (e?.[k] === o.token) delete e[k];
      }
      selected = ["axis" + o.key];
      tab = "axes";
    });
    return;
  }
  const key = action === "addAxisX" ? "x" : "y",
    hor = key === "x";
  const axis0 = rec.get("axis" + key),
    base = axis0.val;
  const range = axis0.cat ? [0, 100, 20] : [base.min, base.max, base.step];
  const side = hor ? "top" : "right";
  const others = axisDefinitions().filter((a) => a.key === key);
  const same = others.filter((a) => {
    const v = rec.get(axisRef(a.id)).val;
    return v.placement === side && !v.hide;
  });
  const offset = same.length ? Math.max(...same.map((a) => rec.get(axisRef(a.id)).val.offset)) + 78 : 0;
  const id = "a" + uid();
  let n = others.length + 1;
  while (others.some((a) => a.name === key.toUpperCase() + n + " 轴")) n++;
  const style = {
    size: 14,
    grid: false,
    offset,
    color: palettes[0][n % palettes[0].length],
    band: base.band,
  };
  act(() => {
    (E.addedAxes ??= []).push({ id, name: key.toUpperCase() + n + " 轴", title: "", side, range, style });

    selected = [axisRef(id)];
    tab = "axes";
  }, false);
  render(false);
  cueSection("boundLayers");
  notify("副轴已添加。请在轴绑定中选择使用它的数据层。");
}

function reserveOuterAxes() {
  let top = -Infinity,
    right = 0;
  for (const a of axisDefinitions()) {
    const id = axisRef(a.id);
    const v = { ...a.style, ...E[id] };
    if (v.hide || v.autoFit === false || v.across) continue;
    const side = v.placement || a.side;
    if (!["top", "left"].includes(side)) continue;
    if (a.primary && side === "left" && !v.offset) continue;
    const title = E[id + ".title"];
    const tick = v.labels === false ? 0 : (v.size || 17) * 1.45 + (v.tick ?? 6) + (v.gap ?? 10);
    const extent =
      (v.offset || 0) +
      Math.max(tick, !title?.hide && (title?.text ?? a.title) ? (v.titleGap ?? 69) + (title?.size || 16) : 0);
    if (side === "top") top = Math.max(top, extent);
    else right = Math.max(right, 16 + extent - plot.x - paper.left);
  }
  const header = [rec.get("title"), rec.get("sub")];
  const origin = plot.y;
  const reserve = offset => {
    const bottom = header.map(o => {
      const dy = o && offset?.get(o.id);
      return labelBottom(dy == null ? o : { ...o, val:{ ...o.val, dy } });
    });
    return Math.max(0, Math.ceil(Math.max(...bottom) + 14 + top - origin));
  };
  const down = reserve();
  if (Number.isFinite(top)) rec.get("plot").headerShift = offset => reserve(offset)-down;
  if (down || right) {
    // Preserve the title's position within the header, independent of axis removal.
    plot.y += down;
    if (paper.fixedSize) return;
    paper = {
      ...paper,
      left: paper.left + Math.ceil(right),
      width: paper.width + Math.ceil(right),
      height: paper.height + down,
    };
  }
}
