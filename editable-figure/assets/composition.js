// Measure effective labels, including font and per-character edits, in page units.
function fitExtent(right, bottom, v) {
  if (!v.autoFit || v.hide || paper.fixedSize) return;
  paper = {
    ...paper,
    width: Math.max(paper.width, Math.ceil(right + (v.dx || 0) + paper.left + 15)),
    height: Math.max(paper.height, Math.ceil(bottom + (v.dy || 0) + paper.top + 15)),
  };
}
function labelBottom(o) {
  if (!o || o.val.hide || !o.val.text) return 0;
  const s = o.val,
    m = labelMetrics(s.text, s),
    a = ((s.angle || 0) * Math.PI) / 180;
  const left = s.align === "start" ? 0 : s.align === "end" ? -m.width : -m.width / 2;
  return (
    o.y +
    (s.dy || 0) +
    Math.max(left * Math.sin(a), (left + m.width) * Math.sin(a)) +
    Math.max(-m.up * Math.cos(a), m.down * Math.cos(a)) +
    (s.halo || 0)
  );
}
function belowAxis() {
  let edge = plot.y + plot.h;
  if (!rec.get("axisx")?.val.hide)
    for (const item of rec.values()) if (item.owner === "axisx") edge = Math.max(edge, labelBottom(item));
  return edge + 21;
}
// Turning off flow should not unroll a wrapped legend or shift unequal
// labels. Keep the current symbol locations until spacing is edited. A
// change in membership or ordering invalidates the saved row assignment.
function toggleLegendFlow(o,on) {
  const v=o.val, layout=o.spacing?.layout;
  if (!on && layout) {
    const gap=o.spacing.pitch??v.gap;
    put(o.id,{gap,heldLegend:{...layout,gap,automaticGap:E[o.id]?.gap??null}});
  } else if (on && v.heldLegend && E[o.id]) {
    if (v.heldLegend.automaticGap==null) delete E[o.id].gap;
    else E[o.id].gap=v.heldLegend.automaticGap;
    delete E[o.id].heldLegend;
  }
}
function heldRows(v,entries) {
  const layout=v.heldLegend;
  if (v.autoFit || !layout || layout.vertical!==v.vertical || layout.dock!==v.dock ||
      !Array.isArray(layout.rows) || !layout.rows.length) return;
  let n=0;
  const rows=[];
  for (const band of layout.rows) {
    if (![band.x,band.y].every(Number.isFinite) || !Array.isArray(band.items) || !band.items.length) return;
    const items=[];
    for (const item of band.items) {
      const e=entries[n++];
      if (!e || e.id!==item.id || !Number.isFinite(item.left)) return;
      const left=v.gap===layout.gap?item.left:items.length*v.gap;
      items.push({...e,left});
    }
    const end=items.at(-1);
    rows.push({items,width:end.left+end.width,x:plot.x+band.x,y:plot.y+band.y});
  }
  if (n!==entries.length) return;
  if (rows.length>1 && rows.every(r=>r.items.length===1) && v.gap!==layout.gap)
    rows.forEach((r,i)=>r.y=rows[0].y+i*v.gap);
  return rows;
}
function legend(entries, vertical) {
  return obj(
    "legend",
    "图例",
    "legend",
    {
      size: 16,
      gap: (E.legend?.vertical ?? vertical) ? 36 : 150,
      dock: "auto",
      marker: 13,
      vertical,
      color: paper.ink,
      autoFit: true,
      rowGap: 10,
      columns: 0,
      ...(f.type==="layers" ? f.legendStats : {}),
    },
    (v) => {
      const offset = v.marker + (f.type === "line" ? 18 : 10);
      const entriesShown = countedLegend(entries,v)
        .filter((e) => !e.hide)
        .map((e) => {
          const s = { text: e.name, size: v.size, ...textFace(v), ...E["legend." + e.id] };
          const m = paintedMetrics(s.text, s),
            a = ((s.angle || 0) * Math.PI) / 180;
          return {
            ...e,
            width:
              offset +
              Math.abs(m.width * Math.cos(a)) +
              Math.abs((m.up + m.down) * Math.sin(a)) +
              Math.max(0, s.flowOffset?.[0] ?? s.dx ?? 0),
            height:
              Math.max(v.marker, v.size, m.up + m.down + Math.abs(m.width * Math.sin(a))) +
              Math.abs(s.flowOffset?.[1] ?? s.dy ?? 0),
          };
        });
      if (!entriesShown.length) return "";
      const h = Math.max(...entriesShown.map((e) => e.height)),
        edgePad = paper.fixedSize ? 0 : 18,
        limit = paper.width - 2 * edgePad;
      const right = v.dock === "right" || (v.dock === "auto" && v.vertical);
      const gap =
        v.autoFit && !v.vertical && E.legend?.gap == null
          ? Math.min(v.gap, plot.w / entriesShown.length)
          : v.gap;
      const custom=v.autoFit && v.itemSpace!=null;
      const step = custom?h+v.itemSpace:v.autoFit ? Math.max(v.gap, h + v.rowGap) : v.gap;
      const held=heldRows(v,entriesShown);
      const rows=held||[];
      let row;
      if (!held) for (const e of entriesShown) {
        let next = row ? row.next : 0;
        if (
          !row ||
          v.vertical ||
          (v.autoFit && ((v.columns && row.items.length >= v.columns) || next + e.width > limit))
        ) {
          row = { items: [] };
          rows.push(row);
          next = 0;
        }
        row.items.push({ ...e, left: next });
        row.width = next + e.width;
        row.next = next + (custom ? e.width+v.itemSpace : v.autoFit ? Math.max(gap, e.width + 16) : v.gap);
      }
      const stacked=rows.length>1 && rows.every(r=>r.items.length===1);
      const pitch = v.vertical ? step : stacked && held ? rows[1].y-rows[0].y : h+v.rowGap;
      const spaces=[], pitches=[];
      if (stacked) {spaces.push(pitch-h);pitches.push(pitch);}
      else for (const r of rows) for (let j=1;j<r.items.length;j++) {
        const prev=r.items[j-1],advance=r.items[j].left-prev.left;
        pitches.push(advance);spaces.push(advance-prev.width);
      }
      rec.get("legend").spacing={
        count:entriesShown.length,stacked,
        layout:{vertical:v.vertical,dock:v.dock,rows:[]},
        space:custom && !(!v.vertical && stacked)?v.itemSpace:spaces.length?Math.max(0,round(Math.min(...spaces))):16,
        max:spaces.length?round(Math.max(...spaces)):null,
        pitch:pitches.length?round(Math.max(...pitches)):null
      };
      const topEdge = Math.max(labelBottom(rec.get("title")), labelBottom(rec.get("sub"))) + 7;
      let start = right
        ? plot.y + 38
        : plot.y - (plot.topAxis || 0) - Math.max(28, h / 2 + 11) - (rows.length - 1) * pitch;
      if (v.dock === "bottom" || (v.autoFit && !right && start - h / 2 < topEdge))
        start = belowAxis() + h / 2;
      let side = plot.x + plot.w + (plot.rightAxis || 0) + 40;
      if (right && v.autoFit)
        for (const item of rec.values())
          if (item.kind === "guide" && item.edge) side = Math.max(side, item.edge + 24);
      const rowX = row => held ? row.x : right ? side : plot.x + (plot.w - row.width) / 2;
      placeMover("legend", rowX(rows[0]), held ? rows[0].y : start);
      let inset = 0;
      if (v.autoFit) {
        // All rows share one translation, including at a paper edge. Report
        // remaining travel relative to the visible (possibly clamped) origin.
        const box = rec.get("legend"), dx = v.dx || 0, dy = v.dy || 0;
        const widest = rows.reduce((a,b) => a.width >= b.width ? a : b);
        const left = edgePad - paper.left - rowX(widest);
        const far = right ? Infinity : Math.max(left, left + limit - widest.width);
        const top = (paper.fixedSize ? 0 : 14) + h / 2 - paper.top;
        const actual = clamp(dx, left, far);
        inset = actual - dx;
        start = Math.max(start, top - dy);
        box.placement = [rowX(rows[0]) + inset, start];
        box.motionBounds = [[left - actual, far - actual], [top - start - dy, Infinity]];
      }
      return rows
        .map((row, i) => {
          const t = held ? row.y : start + pitch * i;
          const x = rowX(row) + inset;
          const spacing=rec.get("legend").spacing;
          if (v.autoFit) spacing.layout.rows.push({x:x-plot.x,y:t-plot.y,items:row.items.map(({id,left})=>({id,left}))});
          if (!spacing.grip && (stacked || row.items.length>1)) {
            spacing.grip=stacked?[x+v.marker/2-16/zoom,t+pitch/2]:
              [x+(row.items[0].width+row.items[1].left)/2,t-h/2-12/zoom];
          }
          fitExtent(x + row.width, t + h / 2, held && v.gap===v.heldLegend.gap ? {...v,autoFit:true}:v);
          return row.items
            .map(({ id, name, color, swatches, left, width, liveCount, marker: shape, dash, alpha }) => {
              const u = x + left;
              const colors = swatches?.size ? [...swatches] : [color],
                piece = v.marker / colors.length;
              const symbol =
                f.type === "line"
                  ? `<g opacity="${alpha ?? 1}">` +
                    line(u - 4, t, u + v.marker + 9, t, color, 3, dash) +
                    marker(u + (v.marker + 5) / 2, t, v.marker * 5 / 13, color, shape) + "</g>"
                  : colors
                      .map((c, j) =>
                        rect(
                          u + j * piece,
                          t - v.marker / 2,
                          piece,
                          v.marker,
                          c,
                          colors.length === 1 ? 3 : 0,
                        ),
                      )
                      .join("");
              return (
                rect(u - 6, t - h / 2 - 4, width + 12, h + 8, "transparent") +
                '<g data-id="' +
                id +
                '">' +
                symbol +
                "</g>" +
                label(
                  "legend." + id,
                  "图例 · " + name,
                  name,
                  u + offset,
                  t + v.size * 0.34,
                  v.size,
                  { ...textFace(v), align: "start", color: v.color },
                  { owner:"legend", flowItem:true, tree:false,liveLabel:liveCount,valueNote:liveCount ? "随图例计数更新，可在图例中更换范围，在分组中改名。" : "" },
                )
              );
            })
            .join("");
        })
        .join("");
    },
    { move: true },
  );
}

// One ordered, numeric scale drives both the mark fills and the exported gradient.
// Keep the legacy middle and end tick IDs stable when inserting stops.
function rampPoints(v, legacy = false) {
  const low = legacy ? v.min : v.colorMin,
    high = legacy ? v.max : v.colorMax;
  const points = [
    { value: low, color: legacy ? v.lo : v.colorLo, key: 2 },
    { value: high, color: legacy ? v.hi : v.colorHi, key: 0 },
  ];
  if (legacy) points.push({ value: v.mid, color: v.center, key: 1 });
  (v.colorStops || []).forEach((p, i) => points.push({ ...p, key: "s" + i }));
  return points.sort((a, b) => a.value - b.value);
}
function rampColor(points, value) {
  const i = points.findIndex((p) => value <= p.value);
  if (i < 0) return points.at(-1).color;
  if (!i || value === points[i].value) return points[i].color;
  const a = points[i - 1],
    b = points[i];
  return mixColor(a.color, b.color, (value - a.value) / (b.value - a.value));
}
function rampGradient(tag, points) {
  const max = points.at(-1).value,
    min = points[0].value;
  return (
    '<defs><linearGradient id="' +
    tag +
    '" x2="0%" y2="100%">' +
    [...points]
      .reverse()
      .map((p) => '<stop offset="' + (max - p.value) / (max - min) + '" stop-color="' + p.color + '"/>')
      .join("") +
    "</linearGradient></defs>"
  );
}
function rampPanel(o) {
  const v = o.val,
    points = rampPoints(v, o.kind === "scale");
  let html =
    '<div class="gradientPreview" style="background:linear-gradient(90deg,' +
    points
      .map(
        (p) =>
          safeColor(p.color) +
          " " +
          ((p.value - points[0].value) * 100) / (points.at(-1).value - points[0].value) +
          "%",
      )
      .join(",") +
    ')"></div>';
  for (const p of points) {
    if (typeof p.key !== "string") continue;
    const i = +p.key.slice(1),
      c = controls(o.id, { ["stopValue" + i]: p.value, ["stopColor" + i]: p.color });
    html +=
      c.range("stopValue" + i, "节点数值") +
      c.color("stopColor" + i, "节点颜色") +
      button("rampDelete-" + i, "移除此节点");
  }
  return (
    html +
    '<div class="twobtn">' +
    button("rampAdd", "添加节点") +
    button("rampZero", "零点设为白色") +
    button("rampReverse", "反转配色") +
    button("rampReset", "恢复色阶") +
    "</div><small>节点使用数据值。添加后可改数值和颜色，过密时只省略部分刻度文字。</small>"
  );
}
function rampEdit(o, key, val) {
  const legacy = o.kind === "scale",
    v = { ...o.val, ...E[o.id] },
    m = /^stop(Value|Color)(\d+)$/.exec(key);
  let patch = { [key]: val };
  if (m) {
    const colorStops = copy(v.colorStops);
    colorStops[+m[2]][m[1].toLowerCase()] = val;
    patch = { colorStops };
  }
  Object.assign(v, patch);
  const pts = rampPoints(v, legacy);
  if (pts[0].key !== 2 || pts.at(-1).key !== 0 || pts.some((p, i) => i && p.value <= pts[i - 1].value))
    return false;
  put(o.id, patch);
  return true;
}
function rampAction(a, o) {
  const v = o.val,
    legacy = o.kind === "scale",
    pts = rampPoints(v, legacy),
    colorStops = copy(v.colorStops || []);
  const lo = legacy ? "lo" : "colorLo",
    hi = legacy ? "hi" : "colorHi";
  let patch = { colorStops };
  if (a === "rampReset")
    return act(() => {
      for (const key of [
        lo,
        hi,
        "colorStops",
        ...(legacy ? ["min", "mid", "max", "center"] : ["colorMin", "colorMax"]),
      ])
        if (E[o.id]) delete E[o.id][key];
    });
  if (a === "rampReverse") {
    const colors = pts.map((p) => p.color).reverse();
    pts.forEach(({ key }, i) => {
      if (typeof key === "string") colorStops[+key.slice(1)].color = colors[i];
      else patch[[hi, "center", lo][key]] = colors[i];
    });
  } else if (a === "rampZero") {
    if (pts[0].value > 0 || pts.at(-1).value < 0) return notify("当前范围不含零，请先调整上下限");
    const zero = pts.find((p) => p.value === 0);
    if (!zero) colorStops.push({ value: 0, color: "#ffffff" });
    else if (typeof zero.key === "string") colorStops[+zero.key.slice(1)].color = "#ffffff";
    else patch[[hi, "center", lo][zero.key]] = "#ffffff";
  } else if (a === "rampAdd") {
    let gap = 0,
      value;
    pts.slice(1).forEach((p, i) => {
      if (p.value - pts[i].value > gap) {
        gap = p.value - pts[i].value;
        value = pts[i].value + gap / 2;
      }
    });
    if (pts.some((p) => p.value === value)) return notify("节点过近，无法继续细分");
    colorStops.push({ value, color: rampColor(pts, value) });
  } else {
    const removed = +a.split("-")[1];
    colorStops.splice(removed, 1);
    // Edits to other tick labels must stay with their numeric stop.
    const prefix = legacy ? "scale.ts" : "guide." + o.spec.id + ".color.s";
    return act(() => {
      for (let i = removed; i < colorStops.length; i++) {
        const next = E[prefix + (i + 1)];
        if (next) E[prefix + i] = next;
        else delete E[prefix + i];
      }
      delete E[prefix + colorStops.length];
      put(o.id, patch);
    });
  }
  act(() => put(o.id, patch));
}
