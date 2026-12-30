// Forward and inverse maps are used by the axis, marks, region gestures and
// explicit frame anchors. A logarithm always operates on a positive value.
const numericAxisDefaults = {
  axisScale: "linear",
  logBase: 10,
  logStep: 1,
  logConstant: 1,
  majorTicks: null,
  minorCount: 0,
  minorLength: 3,
  minorWidth: 1,
  minorGrid: false,
  minorOpacity: 0.42,
};

// A secondary numeric axis can follow a reference on its primary axis.
// All adjustments are in scale space. Never feed the fitted limits back
// into the user's requested range: undo, widening and unlinking stay exact.
const axisLinkDefaults = { alignMode: "off", mainAnchor: 0, axisAnchor: 0, followReverse: false };
function alignedAxis(o, main, band) {
  const raw = o.val;
  if (!main || main.discrete || o.cat) return raw;
  const v = { ...raw, reverse: raw.followReverse ? main.v.reverse : raw.reverse };
  if (!raw.alignMode || raw.alignMode === "off") return v;
  function fallback(reason) {
    o.alignIssue = reason;
    return v;
  }
  const { mainAnchor: a, axisAnchor: b } = v;
  if ((main.v.axisScale === "log" && a <= 0) || (v.axisScale === "log" && b <= 0))
    return fallback("对数轴请选大于 0 的对齐值。");
  if (a < main.v.min || a > main.v.max) return fallback("主轴对齐值在显示范围外。");
  const start = band.at((v.startPad || 0) / 100),
    end = band.at(1 - (v.endPad || 0) / 100);
  let t = (main.pos(a) - start) / (end - start);
  if (!Number.isFinite(t) || t < -1e-8 || t > 1 + 1e-8)
    return fallback("对齐位置超出本轴。请检查区段、留白与对齐值。");
  t = clamp(v.reverse ? 1 - t : t, 0, 1);
  const scale = axisMapping(v);
  const x = scale.forward(b),
    l = scale.forward(v.min),
    h = scale.forward(v.max);
  let span = h - l;
  if (v.alignMode === "expand") {
    if ((t < 1e-8 && l < x) || (1 - t < 1e-8 && h > x))
      return fallback("对齐值落在轴端，无法同时保留两侧。可选「平移范围」。");
    span = Math.max(span, t < 1e-8 ? 0 : (x - l) / t, 1 - t < 1e-8 ? 0 : (h - x) / (1 - t));
  }
  const lo = scale.inverse(x - t * span),
    hi = scale.inverse(x + (1 - t) * span);
  if (![lo, hi, hi - lo].every(Number.isFinite) || hi <= lo || (v.axisScale === "log" && lo <= 0))
    return fallback("对齐后的范围超出可显示精度，请调整对齐值。");
  const fit = { ...v, min: lo, max: hi };
  o.axisView = fit;
  return fit;
}
function alignmentPanel(o) {
  if (o.sync?.master || o.sync?.children.length) return "";
  if (o.kind !== "axis" || !o.axisSpec || o.axisSpec.primary || o.cat || rec.get("axis" + o.key)?.cat)
    return "";
  const v = o.val,
    c = controls(o.id, v),
    label = o.key.toUpperCase(),
    active = v.alignMode !== "off";
  let body = c.choice("alignMode", "范围联动", [
    ["off", "独立范围"],
    ["expand", "扩展范围"],
    ["shift", "平移范围"],
  ]);
  if (active) {
    body +=
      c.range("mainAnchor", "主轴对齐值") +
      c.range("axisAnchor", "本轴对齐值") +
      '<small id="alignedLimits"></small><small>' +
      (v.alignMode === "expand"
        ? "保留输入范围，按需扩展一端。两值均填 0 时对齐零点。"
        : "保持刻度跨度，移出范围的内容可能被裁切。") +
      "</small>";
  }
  body += c.bool("followReverse", "方向跟随主轴");
  return section("与主 " + label + " 轴对齐", body, active || v.followReverse, "alignment");
}
function alignmentNote() {
  const note = $("#alignedLimits"),
    o = panelObject();
  if (!note || !o) return;
  const v = o.axisView || o.val;
  const num = (x) => Number(x.toPrecision(7));
  note.textContent = o.alignIssue
    ? "暂按输入范围显示。" + o.alignIssue
    : "实际显示 " + num(v.min) + " 到 " + num(v.max);
  note.classList.toggle("warning", !!o.alignIssue);
}

function axisMapping(v) {
  const base = Math.log(v.logBase || 10),
    constant = v.logConstant || 1;
  if (v.axisScale === "log") {
    return { forward: (x) => Math.log(x) / base, inverse: (t) => Math.exp(t * base) };
  }
  if (v.axisScale === "symlog") {
    return {
      forward: (x) => (Math.sign(x) * Math.log1p(Math.abs(x) / constant)) / base,
      inverse: (t) => Math.sign(t) * Math.expm1(Math.abs(t) * base) * constant,
    };
  }
  return { forward: (x) => x, inverse: (x) => x };
}
function axisIssue(v, key, token, tables = null, only = null) {
  if (!v.axisScale || v.axisScale === "linear") return "";
  const dim = key === "x" ? 0 : 1;
  const log = v.axisScale === "log";
  if (log && !(v.min > 0)) return "对数轴的最小值须大于 0。请先改下限，或使用对称对数。";
  if (f.type === "layers") {
    for (const spec of only ? [only] : f.layers) {
      if (!only && axisFor(spec, key) !== token) continue;
      if (spec.space) return "投影坐标系需绑定线性轴，才能保留几何比例。";
      if (!log) continue;
      const enc = spec.encode;
      const rows = tables?.[spec.data] || rec.get("L." + spec.id)?.rows || f.data[spec.data];
      const vals = [enc[key], enc[key + "2"]].filter((c) => c != null && c?.frame == null);
      for (const row of rows) {
        if (
          vals.some((ch) => field(row, ch) <= 0) ||
          (enc.points && field(row, enc.points).some((p) => p[dim] <= 0))
        )
          return "图层「" + spec.name + "」含零或负值。请用对称对数，或将图层绑定至其他轴。";
      }
      for (const r of regionDefs()) {
        if (r.layer !== spec.id) continue;
        if ((E["R." + r.id]?.vertices || r.vertices).some((p) => p[dim] <= 0))
          return "选区「" + r.name + "」包含非正坐标，请改用对称对数。";
      }
    }
  } else if (log) {
    if (f.type === "bar") return "柱形以零为基线。如需压缩数量级，可用对称对数。";
    for (const g of f.groups || []) {
      if (
        g.values.some((p) => p[dim] <= 0 || (key === "y" && f.type === "line" && (p[2] <= 0 || p[3] <= 0))) ||
        g.anchor?.[dim] <= 0
      )
        return "数据或区间包含非正数，请使用对称对数。";
    }
  }
  return "";
}
function checkAxisEdit(o, key, value) {
  if (f.type==="layers" && ["unit","xAxis","yAxis"].includes(key)) {
    const warning=brushAxisIssue(brushLinks(),o.id,key,value);
    if (warning) return warning;
  }
  const why = validateSync(o,key,value);
  if (why) return why;
  if (o.kind === "axis" && ["axisScale", "min", "max"].includes(key))
    return axisIssue({ ...o.val, [key]: value }, o.key, o.token);
  if ((o.scope === "layer" || o.kind === "space") && (key === "xAxis" || key === "yAxis")) {
    const target = rec.get(axisRef(value));
    if (!target) return "轴已不存在。";
    if (target.customOrder && o.scope === "layer" && regionDefs().some((r) => r.layer === o.spec.id))
      return "请先恢复该轴的类别顺序，避免拆开连续选区。";
    if (o.kind === "space" && target.val.axisScale !== "linear") return "投影坐标系只能绑定线性轴。";
    if (o.scope === "layer") return axisIssue(target.val, target.key, target.token, null, o.spec);
  }
  return "";
}
function symmetricStep(v) {
  const span = v.max - v.min;
  if (v.nearStep > 0) return Math.max(v.nearStep, span / 200);
  const n = span / v.step;
  if (n >= 2 && n <= 10) return v.step;
  const goal = span / 6,
    base = 10 ** Math.floor(Math.log10(goal));
  return base * ([1, 2, 5, 10].find((x) => x * base >= goal) || 10);
}
function numericTicks(v) {
  const values = [];
  const add = (n, text) => {
    if (!Number.isFinite(n)) return;
    const x = Object.is(n, -0) ? 0 : n;
    if (x < v.min && Math.abs(x - v.min) > Math.abs(v.min) * 1e-12) return;
    if (x > v.max && Math.abs(x - v.max) > Math.abs(v.max) * 1e-12) return;
    values.push([x, text == null ? formatTick(x, v) : String(text), x]);
  };
  const signed = v.axisScale === "symlog",
    constant = v.logConstant || 1;
  // Within one base interval the linear part dominates. Use evenly spaced
  // original values around zero, rather than a stack of vanishing powers.
  const nearZero = signed && Math.max(Math.abs(v.min), Math.abs(v.max)) <= constant * (v.logBase || 10);
  if (v.majorTicks?.length) {
    for (const item of v.majorTicks) {
      if (typeof item === "number") add(item);
      else add(item.value, item.text);
    }
  } else if (v.axisScale === "log" || (signed && !nearZero)) {
    const symmetric = v.axisScale === "symlog";
    const base = v.logBase || 10,
      log = (x) => Math.log(x) / Math.log(base);
    const c = symmetric ? v.logConstant : 1;
    if (symmetric) add(0);
    const powers = (lo, hi, sign) => {
      if (!(hi > 0)) return;
      const first = symmetric && lo <= c ? 0 : Math.ceil(log(lo) - log(c) - 1e-10);
      const last = Math.floor(log(hi) - log(c) + 1e-10);
      const step = Math.max(v.logStep || 1, Math.ceil((last - first) / (symmetric ? 96 : 199)));
      for (let k = Math.ceil(first / step) * step; k <= last; k += step) {
        add(+(sign * c * base ** k).toPrecision(12));
      }
    };
    powers(v.min, v.max, 1);
    if (symmetric) powers(-v.max, -v.min, -1);
    if (values.length < 2) {
      if (!values.some((r) => r[0] === v.min)) add(v.min);
      if (!values.some((r) => r[0] === v.max)) add(v.max);
    }
  } else {
    const gap = nearZero ? symmetricStep(v) : Math.max(v.step, (v.max - v.min) / 200);
    const start = Math.ceil(v.min / gap - 1e-9) * gap;
    for (let i = 0; i <= 200 && start + i * gap <= v.max + gap * 1e-7; i++) {
      const n = Number((start + i * gap).toPrecision(11));
      const num = Math.abs(n) < gap * 1e-7 ? 0 : n;
      values.push([num, formatTick(num, v), num]);
    }
  }
  return values.sort((a, b) => a[0] - b[0]);
}
function minorTicks(values, v) {
  const out = [];
  if (!v.minorCount) return out;
  for (let i = 1; i < values.length; i++) {
    const a = values[i - 1][0],
      b = values[i][0];
    for (let k = 1; k <= v.minorCount; k++) out.push(a + ((b - a) * k) / (v.minorCount + 1));
  }
  return out;
}
function scaleFields(o) {
  const v = o.val,
    c = controls(o.id, v);
  const choice = c.choice(
    "axisScale",
    "刻度尺度",
    [
      ["linear", "线性"],
      ["log", "对数"],
      ["symlog", "对称对数"],
    ],
    "linear",
  );
  const symmetric = v.axisScale === "symlog";
  let out = choice;
  if (o.scaleIssue) out += '<small class="warning">已暂用线性轴。' + esc(o.scaleIssue) + "</small>";
  if (v.axisScale !== "linear") {
    out +=
      c.num("logBase", "对数底数", 1.01, 100, "any", 10, false) +
      (symmetric ? c.num("logConstant", "零点附近尺度", 1e-12, 1e12, "any", 1, false) : "");
    if (!v.majorTicks?.length) {
      if (symmetric && Math.max(Math.abs(v.min), Math.abs(v.max)) <= v.logConstant * v.logBase)
        out +=
          c.num("nearStep", "近零刻度步长", 1e-12, 1e12, "any", symmetricStep(v), false) +
          "<small>近零范围按原值等距取刻度。可自定义主刻度。</small>";
      else out += c.num("logStep", "指数间隔", 1, 50, 1, 1, false);
    }
    out += symmetric
      ? "<small>可包含负数与零。使用 sign(x) × log(1 + |x| / 近零尺度)，刻度显示原值。</small>"
      : "<small>范围、数据、选区坐标都需为正数。刻度显示原值。</small>";
  } else if (!v.majorTicks?.length) {
    out += c.num("step", "刻度步长", 1e-12, 1e12, "any", 1, false);
  }
  const custom = v.majorTicks?.length;
  out += button("editTicks", custom ? "编辑自定刻度 · " + custom + " 个" : "自定义主刻度…");
  if (custom) out += button("autoTicks", "恢复自动刻度");
  return out;
}
function minorPanel(o) {
  const v = o.val,
    c = controls(o.id, v);
  return section(
    "次刻度与辅助网格",
    c.num("minorCount", "每段次刻度", 0, 12, 1) +
      (!v.minorCount ? "<small>当前无次刻度。数量大于 0 时应用下面的设置。</small>" : "") +
      c.num("minorLength", "次刻度长度", 0, 40, 0.5, 3) +
      c.num("minorWidth", "次刻度线宽", 0, 10, 0.1, 1) +
      c.bool("minorGrid", "显示辅助网格") +
      c.num("minorOpacity", "相对不透明度", 0, 1, 0.01, 0.42) +
      "<small>按原始数值等分相邻主刻度，10 倍区间可设 8 条。网格沿用主网格样式和总开关。</small>",
    !!v.minorCount,
    "minor",
  );
}
function tickAction(a, o) {
  const v = o.axisView || o.val,
    id = linkedKey(o,"majorTicks");
  if (a === "autoTicks") return act(() => put(id, { majorTicks: null }));
  const current = v.majorTicks || numericTicks(v).map((x) => x[0]);
  const lines = current.map((item) =>
    typeof item === "number" ? String(item) : item.value + (item.text != null ? " = " + item.text : ""),
  );
  popup(
    "自定义主刻度 · " + o.name,
    '<div class="tick-editor"><p>每行一个原始数值，也可用逗号分隔。需要标签时单独写一行，如 0.5 = 基准的一半。</p>' +
      '<textarea spellcheck="false" aria-label="主刻度清单">' +
      esc(lines.join("\n")) +
      "</textarea>" +
      "<small>按数值排序，仅显示范围内的刻度。单独编辑过的标签仍优先，可在图中选中后点恢复。</small>" +
      '<div class="tick-status" aria-live="polite"></div><div class="twobtn">' +
      button("close", "取消") +
      '<button id="applyTicks" class="primary">应用</button></div></div>',
  );
  const input = $(".tick-editor textarea"),
    status = $(".tick-status"),
    apply = $("#applyTicks");
  let ticks;
  function parse() {
    const seen = new Set();
    ticks = [];
    let error = "";
    for (const raw of input.value.split(/\r?\n/)) {
      const line = raw.trim();
      if (!line) continue;
      const parts = line.includes("=") ? [line] : line.split(/[，,、;；\s]+/);
      for (const part of parts.filter(Boolean)) {
        const i = part.indexOf("="),
          token = (i < 0 ? part : part.slice(0, i)).trim(),
          x = Number(token);
        const text = i < 0 ? "" : part.slice(i + 1).trim();
        if (
          !/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(token) ||
          !Number.isFinite(x) ||
          (v.axisScale === "log" && x <= 0)
        )
          error = "请输入有效刻度值。对数刻度须为正数。";
        else if (seen.has(x)) error = "有重复刻度 " + x + "。";
        else if (seen.size >= 201) error = "最多输入 201 个主刻度。";
        if (error) break;
        seen.add(x);
        ticks.push(text ? { value: x, text } : x);
      }
      if (error) break;
    }
    const count = [...seen].filter((x) => x >= v.min && x <= v.max).length;
    if (!count && !error) error = "至少需要一个落在当前范围内的刻度。";
    status.textContent = error || "共 " + ticks.length + " 个刻度，当前显示 " + count + " 个。";
    status.classList.toggle("warning", !!error);
    apply.disabled = !!error;
  }
  input.addEventListener("input", parse);
  apply.addEventListener("click", () => {
    parse();
    if (apply.disabled) return;
    $("#modal").close();
    act(() => put(id, { majorTicks: ticks }));
  });
  parse();
  input.focus();
}
