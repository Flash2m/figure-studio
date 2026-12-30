// A transform reads source rows and produces fresh views. Only parameter
// overrides are persisted. Output names are bound by ordinary layer encodings.
const operators = {
  histogram: {
    title: "分箱与核密度",
    fields: {
      bins: ["分箱数", 1, 200, 1],
      bandwidth: ["核带宽", 0.001, 10000, "any"],
      samples: ["曲线分段", 20, 500, 1],
    },
  },
  density: {
    title: "分组核密度",
    fields: { bandwidth: ["核带宽", 0.001, 10000, "any"], samples: ["曲线分段", 20, 500, 1] },
  },
  summary: {
    title: "分组统计",
    fields: {
      lower: ["下分位 %", 0, 99.99, "any"],
      upper: ["上分位 %", 0.01, 100, "any"],
      center: [
        "中心值",
        [
          ["median", "中位数"],
          ["mean", "均值"],
        ],
      ],
    },
  },
  interval: {
    title: "估计值区间",
    fields: { factor: ["标准误倍数", 0, 100, "any"], digits: ["小数位", 0, 6, 1] },
  },
  threshold: {
    title: "阈值分组",
    fields: { cutoff: ["绝对值阈值", 0, 1e9, "any"], limit: ["概率上限", 1e-12, 1, "any"] },
  },
};
const calcId = (t) => "calc." + t.id;
function setAnalysis(o, key, val) {
  const v = { ...o.val, ...E[o.id], [key]: val };
  if (v.lower >= v.upper) return false;
  put(o.id, { [key]: val });
  return true;
}
function transformPanels(table) {
  return (f.transforms || [])
    .map((t) => {
      const id = calcId(t),
        o = rec.get(id);
      if (table && !o.outputs.includes(table)) return "";
      const c = controls(id, o.val),
        op = operators[t.op];
      let html = "";
      for (const [key, [name, min, max, step]] of Object.entries(op.fields)) {
        if (!(key in o.val)) continue;
        html += Array.isArray(min) ? c.choice(key, name, min) : c.num(key, name, min, max, step, 0, false);
      }
      return section(
        "统计参数 · " + op.title,
        html + "<small>" + esc(o.info) + "</small>" + button("resetCalc-" + t.id, "恢复统计参数"),
      );
    })
    .join("");
}
function currentCaption() {
  if (!f.transforms) return f.subtitle;
  return f.subtitle.replace(/\{([\w-]+)\.([\w]+)\}/g, (token, id, key) => {
    const t = f.transforms.find((t) => t.id === id);
    if (!t || !(key in t.params)) return token;
    const n = E[calcId(t)]?.[key] ?? t.params[key];
    return n === "median" ? "Median" : n === "mean" ? "Mean" : n;
  });
}
function quantile(a, p) {
  const x = (a.length - 1) * p,
    i = Math.floor(x);
  return a[i] + (x - i) * (a[Math.ceil(x)] - a[i]);
}
function gaussianSeries(values, domain, v) {
  const [a, b] = domain,
    h = v.bandwidth;
  return Array.from({ length: v.samples + 1 }, (_, i) => {
    const at = a + ((b - a) * i) / v.samples;
    let sum = 0;
    for (const value of values) sum += Math.exp(-0.5 * ((at - value) / h) ** 2);
    return [at, sum / (h * Math.sqrt(2 * Math.PI))];
  });
}
function deriveTables() {
  const tables = { ...f.data },
    ranges = {};
  function extend(key, value) {
    if (!f[key + "Range"] || !Number.isFinite(value)) return;
    const r = (ranges[key] ??= [...f[key + "Range"]]);
    if (value < r[0]) r[0] = Math.floor(value / r[2]) * r[2];
    if (value > r[1]) r[1] = Math.ceil(value / r[2]) * r[2];
    if ((r[1] - r[0]) / r[2] > 14) r[2] *= Math.ceil((r[1] - r[0]) / (r[2] * 10));
  }
  for (const t of f.transforms || []) {
    const id = calcId(t),
      op = operators[t.op],
      rows = f.data[t.source],
      target = t.target || t.source;
    const v = register(id, op.title, "analysis", t.params, {
      tree: false,
      outputs: [target, t.curve, t.guides, t.boundary].filter(Boolean),
    });
    const o = rec.get(id);
    o.info = rows.length + " 条输入 · " + t.field;
    if (t.op === "histogram") {
      const [lo, hi] = t.domain,
        width = (hi - lo) / v.bins;
      const bins = Array.from({ length: v.bins }, (_, i) => ({
        id: v.bins === t.params.bins ? f.data[target][i].id : "bin" + v.bins + "_" + i,
        x: lo + i * width,
        end: lo + (i + 1) * width,
        y: 0,
      }));
      const vals = rows.map((r) => r[t.field]).filter((x) => x >= lo && x <= hi);
      for (const value of vals) bins[Math.min(v.bins - 1, Math.floor((value - lo) / width))].y++;
      tables[target] = bins;
      const pts = gaussianSeries(vals, t.domain, v).map(([x, y]) => [x, y * width]);
      tables[t.curve] = [{ ...f.data[t.curve][0], pts }];
      extend("y", Math.max(...bins.map((b) => b.y), ...pts.map((p) => p[1])));
      o.info = vals.length + " 条区间内观测 · 组距 " + Number(width.toPrecision(5)) + " · 曲线按计数缩放";
    } else if (t.op === "density" || t.op === "summary") {
      const buckets = new Map();
      for (const row of rows) {
        const k = row[t.group];
        if (!buckets.has(k)) buckets.set(k, []);
        buckets.get(k).push(row[t.field]);
      }
      tables[target] = f.data[target].map((row) => {
        const vals = buckets.get(row[t.group]);
        if (t.op === "density") {
          const grid = gaussianSeries(vals, t.domain, v);
          const peak = Math.max(...grid.map((p) => p[1]));
          const edge = grid.filter((p) => p[1] > peak * 0.001);
          if (edge.length < 2) edge.splice(0, edge.length, ...grid);
          const side = (sign) =>
            edge.map(([y, d]) => [row[t.position] + (sign * t.width * d) / (peak || 1), y]);
          return { ...row, [t.points]: [...side(1), ...side(-1).reverse()] };
        }
        vals.sort((a, b) => a - b);
        return {
          ...row,
          [t.lower]: quantile(vals, v.lower / 100),
          [t.upper]: quantile(vals, v.upper / 100),
          [t.center]: v.center === "mean" ? avg(vals) : quantile(vals, 0.5),
        };
      });
      o.info += t.op === "summary" ? " · 分位数按包含端点的线性插值计算" : " · 每组独立归一，保留观测值";
    } else if (t.op === "interval") {
      tables[target] = rows.map((row) => {
        const x = row[t.field],
          d = v.factor * row[t.error],
          lo = (x - d).toFixed(v.digits),
          hi = (x + d).toFixed(v.digits);
        extend(t.axis, +lo);
        extend(t.axis, +hi);
        return {
          ...row,
          [t.low]: +lo,
          [t.high]: +hi,
          [t.label]: x.toFixed(v.digits) + "  [" + lo + ", " + hi + "]",
        };
      });
      o.info += " ± 倍数 × " + t.error + " · 修改倍数不会重新拟合模型";
    } else if (t.op === "threshold") {
      let matched = 0;
      tables[target] = rows.map((row) => {
        const x = row[t.field],
          pass = Math.abs(x) >= v.cutoff && (!t.probability || row[t.probability] <= v.limit);
        if (pass) matched++;
        return { ...row, [t.group]: t.classes[pass ? (x < 0 ? 0 : 2) : 1] };
      });
      tables[t.guides] = f.data[t.guides].map((r, i) => ({ ...r, [t.axis]: i ? v.cutoff : -v.cutoff }));
      if (t.boundary)
        tables[t.boundary] = f.data[t.boundary].map((r) => ({
          ...r,
          [t.axis === "x" ? "y" : "x"]: -Math.log10(v.limit),
        }));
      o.info += " · 符合条件 " + matched + " 条。仅重分组，不重算显著性。";
    }
  }
  return { tables, ranges };
}
