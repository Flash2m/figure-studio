// Shared discrete scale. Breaks are 1-based counts of completed categories.
// All marks, guides, ticks and the inverse map share the same centres.
const categoryDefaults = {
  breaks: [],
  categoryGap: 0,
  fixedPitch: false,
  categoryPitch: 20,
  categoryOffset: null,
};
function discreteAxis(v, band, count) {
  const breaks = [...(v.breaks || [])].sort((a, b) => a - b);
  const start = (band.size * (v.startPad || 0)) / 100,
    end = (band.size * (v.endPad || 0)) / 100;
  const available = Math.max(0.01, band.size - start - end);
  const gap = breaks.length ? Math.min(v.categoryGap || 0, (available * 0.95) / breaks.length) : 0;
  const maxPitch = (available - gap * breaks.length) / count;
  const pitch = v.fixedPitch ? Math.min(maxPitch, v.categoryPitch) : maxPitch;
  const total = pitch * count + gap * breaks.length;
  const maxOffset = Math.max(0, available - total);
  const offset = clamp(v.categoryOffset ?? maxOffset / 2, 0, maxOffset);
  function pos(value, bias = 0) {
    let coord = (value + 0.5) * pitch;
    for (const cut of breaks) {
      const d = value + 0.5 - cut;
      if (d < -1e-9) break;
      if (Math.abs(d) < 1e-9) {
        coord += (gap * (Math.sign(bias) + 1)) / 2;
        break;
      }
      coord += gap;
    }
    return band.at((start + offset + (v.reverse ? total - coord : coord)) / band.size);
  }
  function invert(px) {
    let coord = (px - band.at(0)) * Math.sign(band.at(1) - band.at(0)) - start - offset;
    if (v.reverse) coord = total - coord;
    for (const cut of breaks) {
      if (coord < cut * pitch) break;
      if (coord <= cut * pitch + gap) return cut - 0.5;
      coord -= gap;
    }
    return coord / pitch - 0.5;
  }
  return { pos, invert, count, gap, pitch, maxPitch, offset, maxOffset };
}

// Rectangle ranges on a reordered categorical scale may become disconnected.
// Project by original cell ownership, then coalesce only touching screen spans.
// The same source ID, paint, selection and visibility cover every component.
function rangeCells(axis, row, start, end) {
  const scale = axis.discrete;
  if (!scale || start == null || end == null || start?.frame != null || end?.frame != null) return null;
  const a = field(row, start),
    b = field(row, end),
    lo = Math.min(a, b),
    hi = Math.max(a, b);
  if (!(hi > lo) || lo < -0.5 || hi > (scale.sourceCount ?? scale.count) - 0.5) return null;
  const first = Math.floor(lo + 0.5 + 1e-9),
    last = Math.ceil(hi - 0.5 - 1e-9);
  return first < last ? { first, last, lo, hi } : null;
}
function intervalRuns(axis, row, start, end, mode) {
  const scale = axis.discrete;
  if (!scale || mode === "ends" || (!scale.slots && (!scale.gap || mode !== "members"))) return null;
  const cells = rangeCells(axis, row, start, end);
  if (!cells) return null;
  const { first, last, lo, hi } = cells;
  const parts = [];
  for (let i = first; i <= last; i++) {
    if (scale.sourceCount && scale.slots[i] == null) continue;
    const slot = scale.slots?.[i] ?? i;
    const a = scale.pos(slot + Math.max(-0.5, lo - i), 1);
    const b = scale.pos(slot + Math.min(0.5, hi - i), -1);
    parts.push([Math.min(a, b), Math.max(a, b)]);
  }
  if (!parts.length) return null;
  const runs = [];
  for (const [a, b] of parts.sort((p, q) => p[0] - q[0])) {
    if (runs.length && a - runs.at(-1)[1] < 1e-7) runs.at(-1)[1] = Math.max(runs.at(-1)[1], b);
    else runs.push([a, b]);
  }
  return runs;
}
function categoricalRect(item, enc, row, X, Y, v, from, to) {
  if (X.space || item.spec.layout || v.coverage === "ends") return null;
  const xs = intervalRuns(X, row, enc.x, enc.x2, v.coverage);
  const ys = intervalRuns(Y, row, enc.y, enc.y2, v.coverage);
  if (!xs && !ys) return null;
  const runsX = xs || [[Math.min(from[0], to[0]), Math.max(from[0], to[0])]];
  const runsY = ys || [[Math.min(from[1], to[1]), Math.max(from[1], to[1])]];
  const center = [(runsX[0][0] + runsX.at(-1)[1]) / 2, (runsY[0][0] + runsY.at(-1)[1]) / 2];
  let body = "",
    largest = -1;
  for (const [x1, x2] of runsX)
    for (const [y1, y2] of runsY) {
      const w = Math.max(0, ((x2 - x1) * v.span) / 100 - v.insetX);
      const h = Math.max(0, ((y2 - y1) * (v.heightSpan ?? 100)) / 100 - v.insetY);
      const x = (x1 + x2) / 2,
        y = (y1 + y2) / 2;
      body += rect(x - w / 2, y - h / 2, w, h, v.noFill ? "none" : v.color, v.r, v.stroke, v.thick);
      if (w * h > largest) {
        largest = w * h;
        const at = plus(center, turnVector(x - center[0], y - center[1], v.angle || 0));
        item.pin = chartPin(at, w, h, "rect", v.angle || 0);
      }
    }
  return around(body, center, v.angle || 0);
}
function spanOptions(o) {
  const { axes, spec } = o;
  if (!axes || spec.space || spec.layout || (!axes.X.discrete && !axes.Y.discrete)) return "";
  const enc = spec.encode;
  const rows = rec.get("L." + spec.id).rows;
  if (!rows.some((r) => rangeCells(axes.X, r, enc.x, enc.x2) || rangeCells(axes.Y, r, enc.y, enc.y2)))
    return "";
  return (
    controls(o.id, o.val).choice("coverage", "跨类别区间", [
      ["auto", "重排时保留成员"],
      ["members", "按成员分段"],
      ["ends", "只连接两端"],
    ]) +
    "<small>分段后仍可整体选中。按成员分段还会留出分组间距。只连接两端会覆盖重排后夹在中间的新类别。</small>"
  );
}

function discretePanel(o) {
  if (!o.discrete) return "";
  const v = o.val,
    id = o.id,
    c = controls(id, { ...v, breaks: (v.breaks || []).join(", ") });
  const fixed = v.fixedPitch
    ? c.num("categoryPitch", "类别间距 px", 0.1, 300, 0.1, 20) +
      c.num("categoryOffset", o.hor ? "起始偏移 px" : "底部偏移 px", 0, 1800, 0.1, o.discrete.offset, false) +
      button("categoryCenter", "整体居中")
    : "";
  return section(
    "分类与组距",
    c.str("breaks", "分组断点") +
      "<small>填入各组末项的序号，省略最后一组。例：每组 4 项，共 12 项，填 4, 8。</small>" +
      c.num("categoryGap", "额外组距 px", 0, 250, 0.5) +
      c.bool("fixedPitch", "固定类别间距") +
      fixed +
      '<small id="discreteNote"></small><small>共用此轴的图层与刻度同步。空间不足时只收紧排版，拉宽后恢复。</small>' +
      button("categoryReset", "恢复分类布局"),
    true,
    "categorySpacing",
  );
}
function updateDiscreteNote(update) {
  const note = $("#discreteNote"),
    o = panelObject();
  if (!note || !o?.discrete) return;
  const { pitch, gap, maxOffset, offset } = o.discrete;
  const v = o.val,
    packed =
      (v.fixedPitch && v.categoryPitch > pitch + 0.01) || (v.breaks.length && v.categoryGap > gap + 0.01);
  if (v.fixedPitch && document.activeElement?.dataset.prop !== "categoryOffset")
    update(o.id, "categoryOffset", offset);
  note.textContent =
    "当前中心距 " +
    round(pitch) +
    " px，附加组距 " +
    round(gap) +
    " px" +
    (v.fixedPitch ? "，偏移上限 " + round(maxOffset) + " px" : "") +
    (!v.breaks.length ? "。填写分组断点后才会增加组距" : packed ? "。已按可用空间收紧" : "");
  note.classList.toggle("warning", !!packed);
}
function changeDiscrete(o, key, val) {
  if (key === "breaks") {
    const src = val.trim();
    const numbers = src
      ? src
          .split(/[，,、;\s]+/)
          .filter(Boolean)
          .map(Number)
      : [];
    if (
      numbers.some((x) => !Number.isInteger(x) || x < 1 || x >= (o.discrete.sourceCount ?? o.discrete.count)) ||
      new Set(numbers).size !== numbers.length
    ) {
      if (editing) editing.reason = "请填写小于类别数的正整数，不得重复。";
      return false;
    }
    put(o.id, { breaks: numbers.sort((a, b) => a - b) });
    return true;
  }
  if (key === "fixedPitch" && val && E[o.id]?.categoryPitch == null) {
    put(o.id, { fixedPitch: true, categoryPitch: Math.min(300, Math.max(0.1, round(o.discrete.pitch))) });
    return true;
  }
  put(o.id, { [key]: val });
  return true;
}
function discreteAction(a, o) {
  if (!o?.discrete) return;
  act(() => {
    if (a === "categoryCenter") put(o.id, { categoryOffset: null });
    else if (E[o.id]) for (const k in categoryDefaults) delete E[o.id][k];
  });
}
