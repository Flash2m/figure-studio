function mixColor(a, b, t) {
  let u = safeColor(a),
    v = safeColor(b);
  return (
    "#" +
    [1, 3, 5]
      .map((i) =>
        Math.round((1 - t) * parseInt(u.slice(i, i + 2), 16) + t * parseInt(v.slice(i, i + 2), 16))
          .toString(16)
          .padStart(2, "0"),
      )
      .join("")
  );
}
const heatBase = { x: 115, y: 154, w: 505, h: 350 };
const measure = document.createElement("canvas").getContext("2d");
function labelMetrics(text, style) {
  const chars = [...String(text)];
  let width = Math.max(0, chars.length - 1) * (style.spacing || 0),
    up = 0,
    down = 0;
  const run = (value, local = {}) => {
    const size = local.size ?? style.size;
    measure.font =
      ((local.italic ?? style.italic) ? "italic " : "") +
      ((local.bold ?? style.bold) ? "700 " : "400 ") +
      size +
      "px " +
      (style.font || paper.font);
    const m = measure.measureText(value);
    width += Math.max(m.width, m.actualBoundingBoxLeft + m.actualBoundingBoxRight);
    up = Math.max(up, m.actualBoundingBoxAscent + (local.shift || 0));
    down = Math.max(down, m.actualBoundingBoxDescent - (local.shift || 0));
  };
  if (style.chars) chars.forEach((char, i) => run(char, style.chars[i]));
  else run(String(text));
  return { width, up, down };
}

// Test the centred horizontal fit first. Once inclined, adjacent text runs
// separate along the normal to their baselines. Stop at 90° even if too dense.
function horizontalAngle(items, size) {
  let fits = true,
    required = 0;
  for (let i = 1; i < items.length; i++) {
    const l = items[i - 1],
      r = items[i],
      distance = Math.max(0.001, r.x - l.x);
    const margin = Math.max(3, size * 0.24);
    if (distance < (l.width + r.width) / 2 + margin) fits = false;
    required = Math.max(required, (l.down + r.up + margin) / distance);
  }
  return fits ? 0 : -Math.min(90, Math.ceil((Math.asin(Math.min(1, required)) * 180) / Math.PI / 5) * 5);
}
function horizontalLabels(id, entries, top = false) {
  const style = rec.get(id).val;
  style.autoAngle = E[id]?.autoAngle ?? (E[id]?.angle == null && (style.autoAngle ?? true));
  const items = entries
    .filter((e) => !E[e.id]?.hide)
    .map((e) => {
      const v = { ...style, ...E[e.id] };
      return { ...e, ...paintedMetrics(v.text ?? e.text, v), x: e.x + (v.dx || 0), override: E[e.id]?.angle };
    })
    .sort((a, b) => a.x - b.x);
  if (style.autoAngle) style.angle = horizontalAngle(items, style.size);
  let depth = 0;
  const metrics = new Map();
  for (const item of items) {
    const a = item.override ?? style.angle,
      rad = (a * Math.PI) / 180;
    const sin = Math.sin(rad),
      cos = Math.cos(rad);
    const align = a === 0 ? "middle" : a < 0 === top ? "start" : "end";
    const shift = ((item.down - item.up) * sin) / 2;
    const height = Math.abs(sin) * item.width + Math.abs(cos) * (top ? item.up : item.down);
    depth = Math.max(depth, height);
    metrics.set(item.id, { angle: a, align, shift });
  }
  return { depth, get: (key) => metrics.get(key) || { angle: 0, align: "middle", shift: 0 } };
}

function heatRowSize(style, rows, ch) {
  if (!plot.compact) return style.size;
  const angle = (style.angle * Math.PI) / 180;
  let factor = 1;
  for (const name of rows) {
    const width = Math.max(1, paintedMetrics(name, style).width);
    const limit = Math.max(
      Math.abs(Math.sin(angle)) / width,
      Math.abs(Math.cos(angle)) / (1.16 * style.size),
    );
    factor = Math.min(factor, Math.max(1, ch - 2) * limit);
  }
  return clamp(Math.floor(style.size * factor * 10) / 10, 2, style.size);
}
function heatChart() {
  const { x, w, h } = plot,
    rows = f.rows,
    cols = f.cols,
    cw = w / cols.length,
    ch = h / rows.length;
  const matrix = register("matrix", "矩阵与数值", "matrix", {
    gap: 1,
    r: 1,
    nums: false,
    size: 11,
    color: "#24324b",
    missing: "#ccd1d9",
    precision: 1,
  });
  const scale = register(
    "scale",
    "色阶与色标",
    "scale",
    {
      min: -2.5,
      max: 2.5,
      mid: 0,
      lo: "#3258b8",
      center: "#fbf8f4",
      hi: "#d64039",
      size: 14,
      color: paper.ink,
      barW: 16,
      barH: 135,
      title: "Z score",
    },
    { move: true },
  );
  const stops = rampPoints(scale, true);
  const tint = (t) => (t === null ? matrix.missing : rampColor(stops, t));
  let cells = "",
    anns = "",
    texts = "",
    key = "",
    col = 0;
  const R = register("rows", "行名", "labels", {
    size: 14,
    color: paper.ink,
    angle: 0,
    gap: 10,
    bold: false,
  });
  const C = register("cols", "列名", "labels", {
    size: 14,
    color: paper.ink,
    angle: 0,
    gap: 18,
    bold: false,
  });
  const A = register("anno", "分组注释条", "anno", {
    barH: 10,
    gap: 6,
    size: 15,
    color: paper.ink,
    bold: true,
    angle: 0,
  });
  const order = heatOrder();
  const rowSlots = slotIndex(order.rowIds),
    colSlots = slotIndex(order.columnIds);
  const orderedGroups = order.groupIds.map((i) => f.groups[i]);
  const rowSize = heatRowSize(R, rows, ch);
  const columns = horizontalLabels(
    "cols",
    cols.map((text, j) => ({ text, id: "c" + j, x: x + (colSlots[j] + 0.5) * cw })),
  );
  let start = 0;
  const heads = orderedGroups.map((g) => {
    const center = x + (start + g.count / 2) * cw;
    start += g.count;
    return { text: g.name, id: "ga." + g.id, x: center, hidden: E["g." + g.id]?.hide };
  });
  const groups = horizontalLabels(
    "anno",
    heads.filter((g) => !g.hidden),
    true,
  );
  // Reserve room for the upper labels. Do not overwrite a manually placed plot.
  const heading = f.subtitle && !E.sub?.hide ? 98 : E.title?.hide ? 12 : 70;
  if (!A.hide && E.plot?.y == null && A.autoAngle)
    plot.y = Math.max(plot.y, Math.ceil(heading + A.gap + A.barH + 9 + groups.depth));
  const y = plot.y;
  rows.forEach((n, i) => {
    let b = y + ch * rowSlots[i];
    if (!R.hide)
      texts += label(
        "r" + i,
        "行 · " + n,
        n,
        x - R.gap,
        b + ch * 0.5 + rowSize * 0.32,
        rowSize,
        { ...textFace(R), color: R.color, angle: R.angle, align: "end" },
        { tree: false, owner: "rows" },
      );
    cols.forEach((m, j) => {
      let a = x + colSlots[j] * cw,
        t = f.values[i][j],
        gapX = Math.min(matrix.gap, cw * 0.9),
        gapY = Math.min(matrix.gap, ch * 0.9);
      if (!i && !C.hide) {
        const placement = columns.get("c" + j);
        texts += label(
          "c" + j,
          "列 · " + m,
          m,
          a + cw * 0.5 + placement.shift,
          y + h + C.gap,
          C.size,
          {
            color: C.color,
            angle: placement.angle,
            align: placement.align,
            ...textFace(C),
          },
          { owner: "cols", tree: false },
        );
      }
      const key = "cell" + i + "_" + j,
        name = n + " / " + m;
      cells += obj(
        key,
        name,
        "cell",
        { color: tint(t), stroke: "#172033", thick: 0, r: matrix.r },
        (v) =>
          rect(a + gapX / 2, b + gapY / 2, cw - gapX, ch - gapY, v.color, v.r, v.stroke, v.thick) +
          (matrix.nums
            ? valueLabel(
                key + ".value",
                name + " · 数值",
                t == null ? "–" : t.toFixed(matrix.precision),
                a + cw / 2,
                b + ch / 2,
                matrix,
                "matrix",
                "内容来自绘图数据，小数位跟随整组设置。",
                { counterpart: key, valueBox: { w: cw - gapX, h: ch - gapY } },
              )
            : ""),
        {
          pin: chartPin([a + cw / 2, b + ch / 2], cw - gapX, ch - gapY),
          tree: false,
          owner: "matrix",
          counterpart: matrix.nums ? key + ".value" : null,
          info: "数值  " + (t ?? "缺失"),
        },
      );
    });
  });
  for (let g of orderedGroups) {
    let a = x + col * cw,
      len = cw * g.count;
    const placement = groups.get("ga." + g.id);
    anns += obj(
      "g." + g.id,
      g.name,
      "annotation",
      { color: g.color },
      (v) =>
        rect(a + 1, y - A.gap - A.barH, len - 2, A.barH, v.color, 2) +
        label(
          "ga." + g.id,
          g.name,
          g.name,
          a + len / 2 + placement.shift,
          y - A.gap - A.barH - 9,
          A.size,
          { ...textFace(A), color: A.color, angle: placement.angle, align: placement.align },
          { owner: "anno", tree: false },
        ),
      { owner: "anno" },
    );
    col += g.count;
  }
  let u = x + w + 70,
    b = y + 48;
  if (!scale.hide) {
    const s = scale;
    key = label(
      "scale.title",
      "色标标题",
      s.title,
      u,
      b - 17,
      16,
      { ...textFace(s), align: "start", color: s.color, bold: true },
      { owner: "scale", tree: false, ownSize: true },
    );
    const gid = "ramp" + (mini ? "mini" : "main") + project.figures.indexOf(f);
    key += rampGradient(gid, stops) + rect(u, b, s.barW, s.barH, "url(#" + gid + ")");
    for (const tick of colorTicks("scale", stops, s.barH, s)) {
      const { key: j, value: t } = tick;
      const v = b + tick.pos;
      key += tickLeader(tick, u + s.barW, b, 12, s);
      key += label(
        "scale.t" + j,
        "色标刻度",
        t,
        u + s.barW + 12,
        v + s.size * 0.35,
        s.size,
        { ...textFace(s), align: "start", color: s.color },
        { owner: "scale", tree: false },
      );
    }
    if (plot.expand)
      fitExtent(u + s.barW, b + s.barH + rec.get("scale").tickExtra + s.size, { ...s, autoFit: true });
  }
  // Grow the output page only on a size edit. Keep saved paper dimensions intact.
  if (plot.expand) {
    const right = x + w + paper.left;
    const bottom = y + h + paper.top;
    paper = {
      ...paper,
      width: Math.max(paper.width, Math.ceil(right + (scale.hide ? 30 : 160 + scale.barW + (scale.dx || 0)))),
      height: Math.max(
        paper.height,
        Math.ceil(bottom + (C.hide ? 30 : C.gap + Math.max(58, columns.depth + 20))),
      ),
    };
  }
  return `<g data-id="matrix">${cells}</g>${texts}${A.hide ? "" : anns}<g data-id="scale" transform="translate(${scale.dx || 0} ${scale.dy || 0})">${key}</g>`;
}

// The old v1 layout assigns an equal slot to each time point. An explicit gap
// changes the pitch between clusters, keeping every bar and within-cluster gap intact.
function barLayout(series) {
  const n = f.labels.length,
    count = f.groups.length,
    slot = plot.w / n;
  const span = (slot * series.width) / 100 / count;
  const bw = span * (1 - series.space / 100);
  const occupied = (count - 1) * span + bw;
  const max = n < 2 ? 0 : Math.max(0, (plot.w - n * occupied) / (n - 1));
  const auto = series.groupGap == null;
  const gap = n < 2 ? 0 : clamp(auto ? slot - occupied : series.groupGap, 0, max);
  const pitch = auto ? slot : occupied + gap;
  const spare = Math.max(0, plot.w - occupied - (n - 1) * pitch);
  const visible = orderedIndices(count, series.categoryOrder)
    .map((k, i) => (E["g." + f.groups[k].id]?.hide ? -1 : i))
    .filter((i) => i >= 0);
  const inset = (visible[0] ?? 0) * span;
  const tail = (count - 1 - (visible.at(-1) ?? count - 1)) * span;
  const maxLeft = spare + inset + tail;
  const centered = series.axisGap == null;
  const left = centered ? spare / 2 + inset : clamp(series.axisGap, 0, maxLeft);
  return { span, bw, gap, max, auto, pitch, centered, left, maxLeft, first: left - inset + occupied / 2 };
}

function standardChart() {
  const bar = f.type === "bar",
    um = f.type === "umap";
  if (um) {
    plot.w = E.plot?.w ?? 585;
    plot.y = E.plot?.y ?? 112;
    plot.h = E.plot?.h ?? 376;
  }
  const { x, y, w, h } = plot;
  const theme = register(
    "series",
    bar ? "柱子与散点" : um ? "点云与标签" : "折线与区间",
    "series",
    bar
      ? {
          width: 78,
          space: 16,
          r: 1,
          stroke: "#ffffff",
          thick: 0,
          alpha: 0.85,
          dots: true,
          jitter: 56,
          point: 4.4,
          dotColor: "#273245",
          dotEdge: "#ffffff",
          dotBorder: 1.1,
          error: true,
          errColor: "#25334b",
          errWidth: 1.8,
          cap: 17,
          marker: "circle",
        }
      : um
        ? {
            point: 2.45,
            alpha: 0.78,
            stroke: "#ffffff",
            border: 0,
            marker: "circle",
            labels: true,
            size: 17,
            bold: true,
            halo: 5,
            labelColor: paper.ink,
          }
        : {
            point: 5.7,
            alpha: 1,
            marker: "circle",
            thick: 3.4,
            band: true,
            bandAlpha: 0.16,
            stroke: "#ffffff",
            border: 1.6,
            dash: "",
          },
  );
  const layout = bar ? barLayout(theme) : null;
  const X = axis("x", bar ? [0, f.labels.length, 1] : f.xRange, bar ? f.labels : null, layout),
    Y = axis("y", f.yRange);
  const px = X.pos,
    py = Y.pos;
  const scatterLabels = [];
  const pointCount=um ? f.groups.reduce((n,g)=>n+g.values.length,0) : 0;
  if (um) {
    rec.get("paper").mapPoint = ([a, b]) => [round(px(a)), round(py(b))];
    rec.get("paper").buildPointGrid = () => collectScatterPoints(theme, X, Y);
  }
  let entries = [],
    marks = "",
    top = "",
    bands = "",
    bars = {},
    peaks = {};
  for (const [slot, j] of orderedIndices(f.groups.length, theme.categoryOrder).entries()) {
    const g = f.groups[j];
    const id = "g." + g.id,
      v = register(id, g.name, "group", { ...theme, color: g.color }, { owner: "series" });
    entries.push({ id, name: g.name, ...v });
    if (v.hide) continue;
    let m = "",
      overlay = "",
      band = "";
    if (bar) {
      const { span, bw } = layout;
      g.values.forEach((arr, i) => {
        const center = px(i + 0.5) + (slot - (f.groups.length - 1) / 2) * span,
          mean = avg(arr),
          dev = sd(arr),
          u = py(mean),
          zero = py(0);
        bars[j + "_" + i] = center;
        peaks[i] = Math.min(peaks[i] ?? Infinity, py(mean + dev), ...arr.map(py));
        let key = id + ".b" + i;
        m += obj(
          key,
          g.name + " · " + f.labels[i],
          "bar",
          { color: v.color, stroke: v.stroke, thick: v.thick, r: v.r, opacity: v.alpha },
          (a) =>
            rect(center - bw / 2, Math.min(zero, u), bw, Math.abs(u - zero), a.color, a.r, a.stroke, a.thick),
          {
            pin: chartPin([center, (zero + u) / 2], bw, Math.abs(u - zero)),
            barEnd: u > zero ? 100 : 0,
            owner: id,
            tree: false,
            info: "均值 " + round(mean) + "  ·  SD " + round(dev),
          },
        );
        if (v.error && arr.length > 1)
          overlay += obj(
            key + ".sd",
            "误差线 · " + g.name,
            "error",
            { color: v.errColor, thick: v.errWidth, cap: v.cap },
            (a) => {
              let t = py(mean + dev),
                b = py(mean - dev);
              return (
                line(center, t, center, b, a.color, a.thick) +
                line(center - a.cap / 2, t, center + a.cap / 2, t, a.color, a.thick) +
                line(center - a.cap / 2, b, center + a.cap / 2, b, a.color, a.thick)
              );
            },
            { tree: false, owner: id },
          );
        if (v.dots)
          arr.forEach((z, k) => {
            let jitter = ((((k * 0.61803399 + 0.33) % 1) - 0.5) * bw * v.jitter) / 100;
            overlay += pointObject(
              key + ".p" + k,
              g.name,
              center + jitter,
              py(z),
              { ...v, color: v.dotColor, stroke: v.dotEdge, border: v.dotBorder },
              id,
              "观测值 " + z,
            );
          });
      });
    } else if (um) {
      const points = g.values;
      const buffer=pointBuffer(pointCount);
      for (let i = 0; i < points.length; i += mini && !buffer ? 13 : 1) {
        let [a, b] = points[i],
          key = id + ".p" + i,
          d = E[key];
        if (d?.hide) continue;
        let z = d ? { ...v, ...d } : v;
        if (buffer) {
          buffer.add(key,round(px(a)),round(py(b)),z.point,z,z.opacity??v.alpha);
          continue;
        }
        m += `<g data-id="${key}" opacity="${z.opacity ?? v.alpha}">${marker(round(px(a)), round(py(b)), z.point, z.color, z.marker, z.stroke, z.border)}</g>`;
      }
      if (buffer) m=buffer.paint();
      if (v.labels) {
        const [a, b] = g.anchor || [avg(points.map((t) => t[0])), avg(points.map((t) => t[1]))];
        const key = id + ".label",
          u = px(a),
          t = py(b);
        if (u >= x && u <= x + w && t >= y && t <= y + h) {
          top += annotationLabel(
            key,
            "标签 · " + g.name,
            { a, b, name: g.name },
            { x: "a", y: "b", text: "name" },
            X,
            Y,
            {
              avoidPoints: v.avoidPoints,
              avoidPadding: v.avoidPadding,
              avoidRange: v.avoidRange,
              avoid: true,
              ...textFace(v),
              leader: true,
              size: v.size,
              leaderColor: v.color,
              leaderWidth: 1.5,
              align: "middle",
              color: v.labelColor,
            },
            { owner: id, axes: { X, Y }, textInset: [0, 5] },
            scatterLabels,
          );
        }
      }
    } else {
      const coords = g.values.map(([a, b, l, h]) => [px(a), py(b), py(l), py(h)]);
      const d = (index, reverse = false) =>
        (reverse ? [...coords].reverse() : coords).map((p) => [p[0], p[index]].join(" ")).join("L");
      if (v.band)
        band = obj(
          id + ".band",
          g.name + " · 区间",
          "band",
          { color: v.color, opacity: v.bandAlpha },
          (a) => path("M" + d(2) + "L" + d(3, true) + "Z", a.color),
          { tree: false, owner: id },
        );
      m = path("M" + d(1), "none", v.color, v.thick, v.dash);
      if (v.alpha !== 1) m = `<g opacity="${v.alpha}">${m}</g>`;
      coords.forEach(([u, t], i) => {
        if (v.point)
          overlay += pointObject(
            id + ".p" + i,
            g.name,
            u,
            t,
            v,
            id,
            "X / Y  " + g.values[i].slice(0, 2).join(" / "),
          );
      });
    }
    const wrap = (a) => `<g data-id="${id}">${a}</g>`;
    marks += wrap(m + overlay);
    bands += wrap(band);
  }
  if (bar && f.tests?.length) {
    const cfg = register("stats", "显著性标记", "stats", {
      color: paper.ink,
      thick: 1.5,
      cap: 7,
      gap: 15,
      bold: true,
      size: 21,
    });
    if (!cfg.hide)
      f.tests.forEach((test, i) => {
        const { i: q, a, b, label: t } = test;
        let l = bars[a + "_" + q],
          r = bars[b + "_" + q];
        if (l == null || r == null || peaks[q] < y || peaks[q] > y + h) return;
        top += obj(
          "test" + i,
          "组间比较 " + (i + 1),
          "bracket",
          { ...cfg },
          (z) => {
            let v = peaks[q] - z.gap;
            return (
              path(`M${l} ${v + z.cap}V${v}H${r}V${v + z.cap}`, "none", z.color, z.thick) +
              label(
                "test" + i + ".label",
                "比较标记",
                t,
                (l + r) / 2,
                v - 5,
                z.size,
                { ...textFace(z), color: z.labelColor ?? z.color },
                {
                  tree: false,
                  owner: "test" + i,
                  info: test.p != null ? "P = " + test.p.toPrecision(4) : "",
                },
              )
            );
          },
          { move: true, tree: false, owner: "stats" },
        );
      });
  }
  const pad = f.type === "line" ? 7 : 0,
    clip = "clip" + (mini ? "mini" : "main") + project.figures.indexOf(f);
  return `<defs><clipPath id="${clip}">${rect(x - pad, y - pad, w + 2 * pad, h + pad * 2, "white")}</clipPath></defs>${X.grid}${Y.grid}<g clip-path="url(#${clip})">${bands}${marks}</g>${X.svg}${Y.svg}${top}${legend(entries, um)}`;
}
function pointObject(key, name, x, y, v, id, info) {
  return obj(
    key,
    name + " · 数据点",
    "point",
    { color: v.color, point: v.point, stroke: v.stroke, border: v.border, marker: v.marker,
      opacity: f.type === "line" ? v.alpha : 1 },
    (z) => marker(x, y, z.point, z.color, z.marker, z.stroke, z.border),
    { pin: chartPin([x, y], 0, 0, "point"), tree: false, owner: id, info },
  );
}
function loadPoint(id) {
  if (!id || rec.has(id) || f.type !== "umap") return;
  const hit = id.match(/^g\.([\w-]+)\.p(\d+)$/);
  if (!hit) return;
  const parent = "g." + hit[1],
    g = f.groups.find((g) => g.id === hit[1]),
    pt = g?.values[+hit[2]];
  if (!pt || !rec.has(parent)) return;
  const v = rec.get(parent).val;
  register(
    id,
    g.name + " · 点 " + (Number(hit[2]) + 1),
    "point",
    { color: v.color, marker: v.marker, point: v.point, stroke: v.stroke, border: v.border, opacity: v.alpha },
    {
      pin: chartPin(rec.get("paper").mapPoint(pt), 0, 0, "point"),
      tree: false,
      owner: parent,
      info: "X / Y  " + pt.join(" / "),
    },
  );
}
