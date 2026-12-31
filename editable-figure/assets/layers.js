// A layer describes a mark and field bindings. Identifiers, never row numbers,
// carry edits across layout changes, source reordering and HTML round trips.
const markDefs = {
  point: { name: "点", style: { point: 5, marker: "circle", stroke: "#ffffff", thick: 1 } },
  rule: {
    name: "线段",
    style: {
      thick: 1.8,
      dash: "",
      cap: 0,
      length: 100,
      angle: 0,
      pivot: "start",
      angleMode: "relative",
      lengthUnits: "percent",
    },
  },
  rect: {
    name: "矩形",
    style: {
      r: 0,
      inset: 0,
      span: 100,
      heightSpan: 100,
      coverage: "auto",
      noFill: false,
      stroke: "#24324b",
      thick: 0,
    },
  },
  path: {
    name: "路径",
    style: { closed: false, span: 100, noFill: false, stroke: "#24324b", thick: 1.6, dash: "" },
  },
  text: { name: "文字", style: { size: 15, align: "middle", angle: 0, halo: 0, avoid: true, leader: true } },
};
const markStyle = (mark) => ({
  opacity: 1,
  color: mark === "text" ? paper.ink : "#536dd6",
  ...markDefs[mark].style,
  ...(mark === "text" ? { size: markTextSize() } : {}),
});
const field = (row, binding) => (typeof binding === "string" ? row[binding] : binding);
function orderedLayers() {
  const order = E.layerOrder || [];
  return [...f.layers].sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
}
function markVertices(enc, row, X, Y, v, link) {
  const node = link.box;
  if (node) return node.points.map((p) => node.local(p));
  let points = pathVertices(X, Y, row, enc);
  if (!X.space && enc.x != null && v.span !== 100) {
    const mid = X.bind(row, enc.x);
    points = points.map(([x, y]) => [mid + ((x - mid) * v.span) / 100, y]);
  }
  return link.pathMap ? link.pathMap(points) : points;
}
function markShape(kind, enc, row, X, Y, v, link, id, buffer, alpha, raise) {
  const item = rec.get(id);
  const node = link.box;
  if (kind === "path") {
    const source = markVertices(enc, row, X, Y, v, link);
    const state = item.vertexState = vertexPath(enc,row,source,v,link);
    if (!state.runs.length) return "";
    const points = state.runs.reduce((a,b)=>a.length>=b.length ? a : b);
    if (!node) item.pin = outlinePin(points, state.closed);
    if (!state.closed) {
      const style = vertexStyle(v.closed ? {...v,color:v.stroke} : v,state);
      return state.runs.map(run=>openStroke(run,style)).join("");
    }
    const d = pathCommands(points, false, true);
    const fill = v.closed && !v.noFill ? v.color : "none";
    const edge = v.closed ? v.stroke : v.color;
    return (
      path(d, fill, edge, v.thick, v.dash) +
      (fill === "none" ? path(d, "none", "transparent", Math.max(v.thick, 9)) : "")
    );
  }
  const from = vertex(X, Y, row, enc);
  if (kind === "point") {
    if(item.stackY!=null)from[1]=item.stackY;
    const at = link.anchor ? link.anchor(from) : from;
    const radius = item.visibleRadius = resolvedRadius(v, link, at, id);
    if (!node)
      item.pin = chartPin(at, radius * 2, radius * 2, "point", (v.angle || 0) + (link.turn || 0), {
        marker: v.marker,
      });
    if (buffer) {
      if (!item.blocked&&!item.missing&&!v.hide)
        buffer.add(id,at[0]+(v.dx||0),at[1]+(v.dy||0),radius,v,(v.opacity??1)*alpha,(v.angle||0)+(link.turn||0),raise);
      return "";
    }
    return around(
      marker(...at, radius, v.color, v.marker, v.stroke, v.thick),
      at,
      (v.angle || 0) + (link.turn || 0),
    );
  }
  const to = vertex(X, Y, row, enc, true);
  if (kind === "rect") {
    // Preserve the original edges without throwing away manual styling.
    v = rectGeometry(v);
    if (X.space?.kind === "polar") return polarSector(X.space, row, enc, v, item);
    const parts = categoricalRect(item, enc, row, X, Y, v, from, to);
    if (parts !== null) return parts;
    const { center, width, height } = boundsOf([from, to]);
    const at = link.anchor ? link.anchor(center) : center;
    const w = node?.w ?? Math.max(0, (width * v.span) / 100 - v.insetX) * (v.sizeGuard && v.guardAxis !== "height" ? 1 : link.scale?.[0] ?? 1);
    const h =
      node?.h ?? Math.max(0, (height * (v.heightSpan ?? 100)) / 100 - v.insetY) * (v.sizeGuard && v.guardAxis !== "width" ? 1 : link.scale?.[1] ?? 1);
    const angle = v.sizeGuard ? 0 : (v.angle || 0) + (link.turn || 0);
    if (!node) item.pin = chartPin(at, w, h, "rect", angle);
    return around(
      rect(at[0] - w / 2, at[1] - h / 2, w, h, v.noFill ? "none" : v.color, v.r, v.stroke, v.thick),
      at,
      angle,
    );
  }
  const pair = link.endpoints ? link.endpoints(from, to) : [from, to];
  const ends = vectorEndpoints(pair, v);
  item.pin = outlinePin(ends, false);
  return openStroke(ends, v, true);
}

// Reserve the same minimum for the inspector and for rendering. Keep a
// smaller saved length intact so shrinking the symbols can restore it.
function guideLength(id, v, required) {
  rec.get(id).lengthFloor = Math.max(25, Math.ceil(required));
  return Math.max(v.length, required);
}
// Resolve after all layers, independent of their z order. Keep the user's
// full length as the requested value. The ramp and ticks share the fitted one.
function fitRampLength(id,v,x,y,n) {
  if (!plot.sideNotes || v.avoidNotes===false || v.lock || v.hide) return n;
  const left=x+(v.dx||0), right=left+v.thick+v.gap+v.size*4;
  const start=y+19+(v.dy||0);
  let length=n;
  for (const b of plot.sideNotes) {
    if (b.right<=left || b.left>=right || b.top<=start) continue;
    length=Math.min(length, Math.floor(b.top-start-v.size/2-6));
  }
  length=Math.max(25,length);
  if (length<n) rec.get(id).fittedLength=length;
  return length;
}
function layerGuide(spec, k, channel, top, index, enabled) {
  if (!["color", "radius"].includes(k)) return numericGuide(spec, k, channel, top, enabled);
  const ownerLayer = rec.get("L." + spec.id);
  const fit = rec.get(ownerLayer.sizeMaster || ownerLayer.id).radiusFit ?? 1;
  const largest = (channel.radiusHi * (channel.radiusGain ?? 100) * fit) / 100;
  const s = spec.encode[k],
    color = k === "color",
    id = "guide." + spec.id + "." + k;
  const owner = "L." + spec.id;
  const x = plot.x + plot.w + (plot.rightAxis || 0) + 38,
    y = top;
  const title = String(s.title || s.field);
  return obj(
    id,
    title + " · " + (color ? "色标" : "大小图例"),
    "guide",
    {
      size: 14,
      color: paper.ink,
      length: 110,
      autoFit: true,
      thick: 14,
      gap: 12,
      digits: -1,
      hide: s.guide === false,
    },
    (v) => {
      const symbols=color?null:symbolValues(v,channel[k+"Min"],channel[k+"Max"]);
      const step=Math.max(v.size+5,2*largest+6);
      const requested = guideLength(id, v, color ? 0 : tickPins(v).length?step*Math.max(1,symbols.length-1):4*largest+12);
      const n = color ? fitRampLength(id,v,x,y,requested) : requested;
      const advance = n + 70 + (color ? 0 : 2 * largest);
      rec.get(id).advance = advance;
      const legendText = (key, str, u, t, bold = false) =>
        label(
          id + "." + key,
          title + " · " + str,
          str,
          u,
          t,
          v.size,
          { ...textFace(v), align: "start", bold: bold || v.bold, color: v.color },
          { tree: false, owner: id },
        );
      let body = rect(x - 8, y - 22, 118, n + 62, "transparent") + legendText("title", title, x, y, true);

      const stops = color ? rampPoints(channel) : null;
      const values = color
        ? colorTicks(id, stops, n, v)
        : symbols;
      let right =
        x +
        paintedMetrics(E[id + ".title"]?.text ?? title, {
          ...textFace(v),
          size: v.size,
          bold: true,
          ...E[id + ".title"],
        }).width;
      if (color) {
        const tag = "ramp" + index + "_" + spec.id + (mini ? "m" : "");
        body += rampGradient(tag, stops);
        body += rect(x, y + 19, v.thick, n, "url(#" + tag + ")", 2);
      }
      const extra = rec.get(id).tickExtra || 0;
      rec.get(id).advance += extra;
      values.forEach((entry,indexInGuide) => {
        const { value, key: i } = entry;
        const text = entry.text ?? guideNumber(value, v.digits);
        const tick = E[id + "." + i] || {};
        right = Math.max(
          right,
          x +
            (color ? v.thick : 2 * largest) +
            v.gap +
            (tick.dx || 0) +
            paintedMetrics(tick.text ?? text, {
              ...textFace(v),
              size: v.size,
              ...tick,
            }).width,
        );
        const cy = y + (color ? 19 + entry.pos : 24 + largest + n*(values.length>1?indexInGuide/(values.length-1):0.5));
        if (color) body += tickLeader(entry, x + v.thick, y + 19, v.gap, v);
        if (!color) body += circle(x + largest, cy, scaledValue(channel, k, value) * fit, "#f1f4f9", v.color, 1);
        body += legendText(
          i,
          text,
          x + (color ? v.thick : 2 * largest) + v.gap,
          cy + v.size * 0.35,
        );
      });
      if (enabled && !v.hide) {
        rec.get(id).edge = right + (v.dx || 0);
        fitExtent(right, y + n + extra + (color ? 19 : 24 + 2 * largest) + v.size,
          plot.expand ? {...v,autoFit:true} : v);
        for (const key of ["title",...values.map(t=>t.key)]) fitFurniture(rec.get(id+"."+key),v);
      }
      return body;
    },
    { move: true, owner, channel: k, placement: [x, y] },
  );
}
// Resolve style once per layer. Nodes and their dependents use the same resolved
// values regardless of drawing order. The encoder never writes into input rows.
function prepareLayer(spec, rows, axes) {
  spec = encodedSpec(spec);
  axes = marginAxes(spec, axes);
  const { id: key, mark } = spec;
  const lid = "L." + key,
    kid = "K." + mark;
  const source = {
    ...markStyle(mark),
    ...(spec.layout?.node ? { angle: 0, heightSpan: 100 } : {}),
    ...(spec.layout?.nodes
      ? {
          ...portDefaults(spec.layout),
          follow: true,
          followSize: true,
          followTurn: true,
          followHide: true,
          keepGap: true,
          smooth: spec.layout.shape === "ribbon" ? 100 : 0,
        }
      : {}),
    ...spec.style,
    ...(mark === "text" ? { size: markTextSize(spec.style?.size) } : {}),
    ...scaleDefaults(spec),
    clip: spec.clip ?? mark !== "text",
  };
  const shared = { ...E[kid] };
  delete shared.hide;
  const lv = register(
    lid,
    spec.name,
    "markScope",
    { ...source, ...shared },
    { scope: "layer", mark, spec, rows, axes, info: markDefs[mark].name + " · " + rows.length + " 项" },
  );
  const stack=rec.get(lid).stack=stackLayout(spec,rows,axes,lv);
  const overrides = { ...E[lid] };
  delete overrides.hide;
  return {
    spec,
    rows,
    axes,
    lid,
    lv,
    source,
    shared,
    overrides,
    stack,
    mapped: boundChannels(spec),
    stops: lv.colorOn ? rampPoints(lv) : null,
    off: lv.hide || rec.get(kid).val.hide || axes.X.space?.val.hide,
  };
}
// "All of this kind" is a view of the inherited layer styles. It must not
// write defaults into the project or include channels owned by a mapping.
function resolveKindStyles(plans) {
  for (const mark of new Set(plans.map(p => p.spec.mark))) {
    const o = rec.get("K." + mark);
    o.layers = plans.filter(p => p.spec.mark === mark).map(p => rec.get(p.lid));
    o.mixed = new Set();
    const props = new Map(allowedChannels(mark).map(k => [channels[k].prop, k]));
    const keys = new Set(o.layers.flatMap(l => Object.keys(l.val)));
    for (const key of keys) {
      if (key === "hide" || key === "clip" || Object.hasOwn(E[o.id] || {}, key)) continue;
      const channel = props.get(key);
      const layers = o.layers.filter(l => !(channel && l.val[channel + "On"]));
      if (!layers.length) continue;
      const value = layers[0].val[key];
      if (layers.some(l => l.val[key] !== value)) o.mixed.add(key);
      else if (value != null) o.val[key] = value;
    }
  }
}
function rowAppearance(plan, row) {
  const { spec, source, shared, overrides, lv, stops } = plan;
  const { id: key, mark, encode: enc } = spec;
  const id = "M." + key + "." + row.id;
  const group = enc.group ? rec.get("g." + field(row, enc.group)) : null;
  const sid = group ? "S." + key + "." + field(row, enc.group) : null;
  const groupStyle = group ? { color: group.val.color } : {};
  const groupOverride = group && E[group.id]?.color ? groupStyle : {};
  const base = { ...source, ...groupStyle, ...shared, ...overrides, ...groupOverride };
  if (group && !rec.has(sid)) {
    register(sid, spec.name + " · " + group.name, "markScope", base, {
      scope: "subset",
      mark,
      spec,
      axes: plan.axes,
      tree: false,
      groupId: group.id,
    });
  }
  const subsetEdit = { ...E[sid] };
  delete subsetEdit.hide;
  const style = { ...base, ...subsetEdit };
  const info = [];
  const summary=rec.get("A."+spec.data);
  if (summary?.result) {
    const {raw,out}=summary.val, name=raw||out;
    info.push("当前汇总 "+name+" = "+row[name]);
  }
  if(plan.axes.X.space?.kind==="polar"&&enc.x!=null)polarReadout(plan,row,info);
  else for (const k of ["x", "y", "x2", "y2"]) {
    if (enc[k] == null) continue;
    if (enc[k]?.frame != null) {
      const {frame, offset} = enc[k];
      info.push(k.toUpperCase() + " 固定在绘图区 " + round(frame * 100) + "%" +
        (offset ? " " + (offset > 0 ? "+" : "") + round(offset) + " px" : ""));
    }
    else info.push(k.toUpperCase() + " " + field(row, enc[k]));
  }
  if (enc.weights != null) info.push("三项权重 " + spaceDatum(row, enc, false).map(round).join(" / "));
  mapValues(plan, row, style, info);
  const tone = lv.colorOn && Number.isFinite(row[enc.color?.field])
    ? { value: row[enc.color.field], color: style.color } : null;
  const effects = bundleEffects(id);
  if (effects.tint) applyBundlePaint(id, mark, style, lv);
  return {
    id,
    group,
    sid,
    style,
    info,
    tone,
    hidden: plan.off || group?.val.hide || group?.blocked || E[sid]?.hide || effects.hiddenBy,
    alpha: effects.alpha * (group?.alpha ?? 1),
  };
}
function layerChart(index) {
  const { tables, ranges } = deriveTables();
  rec.get("paper").baseTables=tables;
  syncAxes(ranges,tables);
  frameSize(ranges);
  const entries = registerDataGroups();
  registerBundles(tables);
  indexFragments(tables);
  propagateVisibility(tables,false);
  const { contexts, defs, grid, svg } = layerCoordinates(index, ranges, tables);
  propagateVisibility(tables,true);
  // Keep the tree order of older projects even though axes can now read groups.
  for (const entry of entries) {
    const group = rec.get(entry.id);
    rec.delete(entry.id);
    rec.set(entry.id, group);
  }
  const occupied = [...(rec.get("paper").fixedLabels || [])];
  rec.get("paper").labelObstacles = occupied;
  let content = "",
    guides = "",
    top = plot.y + 12;
  const layers = orderedLayers(),
    selections = registerRegions(tables, contexts);
  for (const kind of new Set(layers.map((l) => l.mark))) {
    register("K." + kind, "全部" + markDefs[kind].name, "markScope", markStyle(kind), {
      scope: "kind",
      mark: kind,
      tree: false,
    });
  }
  const viewTables=applyRollups(tables);
  const plans = layers.map((l) => prepareLayer(l, viewTables[l.data], contexts.get(l.id)));
  linkRadiusScales(plans);
  resolveKindStyles(plans);
  const nodes = nodeIndex(plans);
  rec.get("paper").nodes = nodes;
  installVertexSources(plans,nodes);
  if (plans.some((p) => p.spec.mark === "point"))
    rec.get("paper").buildPointGrid = () => collectLayerPoints(plans, nodes);
  if (plans.some((p) => ["rule", "path"].includes(p.spec.mark) || p.axes.X.space?.edgePoints))
    rec.get("paper").buildSegmentGrid = () => collectLayerPoints(plans, nodes, true);
  for (const plan of plans) {
    const {
      spec,
      rows,
      lid,
      lv,
      off,
      axes: { X, Y, clip },
    } = plan;
    const { id: key, mark, encode: enc } = spec;
    const rowAngles = textRowAngles(plan, nodes);
    const buffer=mark==="point" ? pointBuffer(rows.length) : null;
    let body = "", raised = "";
    for (const row of rows) {
      const node = nodes.get(key + "." + row.id);
      const {
        id,
        group,
        sid,
        style,
        info,
        tone,
        hidden: invisible,
        alpha,
      } = node?.appearance || rowAppearance(plan, row);
      const baseSwatch = style.color;
      const highlight = selections.marks.get(id);
      regionPaint(style, highlight, mark, lv, !!node);
      const originalName = String((enc.name && field(row, enc.name)) ?? row.id);
      const sum=rec.get("A."+spec.data);
      const name=sum?.result ? "原名 "+originalName+" · 现值 "+row[sum.val.raw||sum.val.out] : originalName;
      const link = node
        ? { node: true, move: true, box: node }
        : bindLayout(spec, row, { ...style, ...E[id] }, nodes);
      const meta = {
        ...link,
        axes: plan.axes,
        blocked: !!invisible,
        effectiveAlpha: alpha,
        tone,
        highlightOwner: highlight && (highlight.regionOwner || selections.owners.get(highlight)),
        highlightRelated: !!highlight?.regionOwner,
        colorHighlight: highlight && (["text","rule"].includes(mark) || (mark==="path" && !style.closed) || highlight.highlight!=="stroke") ? highlight : null,
        stackY: plan.stack?.positions.get(row.id),
        dataRow: row,
        rowAngle: rowAngles?.get(id),
        rowShift: plan.rowShifts?.get(id),
        tree: false,
        scope: "item",
        spec,
        mark,
        subset: sid,
        groupId: group?.id,
        // Only member overrides are candidates for a group-colour mismatch.
        // Intentional highlights on a whole bundle or region have their own policy.
        independentColor:!!group && (E[id]?.color!=null || E[sid]?.color!=null && E[sid].color===style.color),
        info: info.join("  ·  "),
      };
      const hidden = invisible || link.missing;
      if (group && !hidden && !lv.colorOn && !E[id]?.hide) group.swatches.add(baseSwatch);
      if (buffer) {
        const v=register(id,name,"mark",style,meta);
        markShape(mark,enc,row,X,Y,v,link,id,buffer,alpha,highlight?.raise);
        continue;
      }
      const item =
        mark === "text"
          ? annotationLabel(id, name, row, enc, X, Y, style, meta, hidden ? [] : occupied)
          : obj(id, name, "mark", style, (v) => markShape(mark, enc, row, X, Y, v, link, id), meta);
      if (!hidden && item) {
        const fragment = alpha !== 1 ? `<g opacity="${alpha}">${item}</g>` : item;
        if (highlight?.raise) raised += fragment;
        else body += fragment;
      }
    }
    if (buffer && !off) body=buffer.paint();
    if (!off) content += `<g data-id="${lid}" ${lv.clip ? 'clip-path="url(#' + clip + ')"' : ""}>${body}${raised}</g>`;
  }
  for (const plan of plans) {
    const {spec,lv,off}=plan, {id:key,encode:enc}=spec;
    for (const k of plan.mapped) {
      if (!enc[k]) continue;
      const guide = layerGuide(spec, k, lv, top, index, !off && lv[k + "On"]);
      const go = rec.get("guide." + key + "." + k),
        gv = go.val;
      if (!gv.hide && !off && lv[k + "On"])
        top += (go.advance ?? gv.length + 70) + (gv.autoFit ? Math.max(0, gv.dy || 0) : 0);
      if (!off && lv[k + "On"]) guides += guide;
    }
  }
  indexMotion();
  return (
    defs +
    grid +
    content +
    drawRegions(selections.regions) +
    svg +
    guides +
    (entries.length && f.legend !== "none" ? legend(entries, f.legend === "right") : "")
  );
}
