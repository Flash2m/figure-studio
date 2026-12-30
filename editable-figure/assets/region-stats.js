// Aggregate only members of a single selected layer. Row IDs give each
// contributing row at most one vote even when it belongs to several bundles.
const statLabels = {
  mean: "均值",
  median: "中位数",
  sum: "求和",
  min: "最小值",
  max: "最大值",
  sd: "样本标准差",
  q1: "下四分位数",
  q3: "上四分位数",
  weighted: "加权均值",
  valid: "有效数",
};
function statGroup(row, keys) {
  const values = keys.map((key) => row[key] ?? null);
  // The text-binding grammar only accepts word characters. Use a reversible
  // encoding of the field names and typed values, independent of sort order.
  const token =
    "g_" +
    Array.from(new TextEncoder().encode(JSON.stringify([keys, values])), (b) =>
      b.toString(16).padStart(2, "0"),
    ).join("");
  return {
    token,
    values,
    label: values.map((x) => (x == null ? "缺失" : String(x))).join(" / "),
    rows: [],
  };
}
function summarizeRows(rows, v) {
  const vals = [];
  let m = 0,
    squares = 0,
    total = 0,
    w = 0,
    weighted = 0,
    weights = 0;
  for (const r of rows) {
    const x = r[v.statField];
    if (!Number.isFinite(x)) continue;
    vals.push(x);
    total += x;
    const d = x - m;
    m += d / vals.length;
    squares += d * (x - m);
    const weight = r[v.statWeight];
    if (v.statWeight && Number.isFinite(weight) && weight > 0) {
      w += weight;
      weighted += (x - weighted) * (weight / w);
      weights++;
    }
  }
  vals.sort((a, b) => a - b);
  const n = vals.length;
  function quantile(q) {
    if (!n) return null;
    const t = (n - 1) * q,
      i = Math.floor(t);
    return vals[i] + (vals[Math.ceil(t)] - vals[i]) * (t - i);
  }
  const stats = {
    rows: rows.length,
    valid: n,
    missing: rows.length - n,
    sum: n ? total : null,
    mean: n ? m : null,
    min: vals[0] ?? null,
    max: vals.at(-1) ?? null,
    median: quantile(0.5),
    q1: quantile(0.25),
    q3: quantile(0.75),
    sd: n > 1 ? Math.sqrt(Math.max(0, squares) / (n - 1)) : null,
    weighted: w > 0 && Number.isFinite(w) ? weighted : null,
    weightedCount: weights,
    weightSum: w,
  };
  for (const key of Object.keys(stats)) if (!Number.isFinite(stats[key])) stats[key] = null;
  stats.value = stats[v.statOp || "mean"] ?? null;
  return stats;
}
function aggregateSelection(o, tables) {
  const v = o.val;
  if (!v.statField) return;
  const layer = v.statLayer || o.region.layer;
  const spec = f.layers.find((l) => l.id === layer);
  if (!spec) return;
  const groups = new Map(),
    keys = [v.statGroup, v.statGroup2].filter(Boolean);
  const related = layer !== o.region.layer;
  const ids = related ? o.statIds : new Set(o.members);
  const hits = [];
  let excluded = 0;
  for (const r of tables[spec.data]) {
    let group;
    if (keys.length) {
      const key = JSON.stringify(keys.map((k) => r[k] ?? null));
      group = groups.get(key);
      if (!group) groups.set(key, (group = statGroup(r, keys)));
    }
    if (!ids.has(r.id)) continue;
    if (related && v.excludeHidden && sourceHidden(spec, r, true, tables)) {
      excluded++;
      continue;
    }
    hits.push(r);
    if (group) group.rows.push(r);
  }
  const result = (o.stats = {
    layer,
    table: spec.data,
    field: v.statField,
    operation: v.statOp || "mean",
    weight: v.statWeight || null,
    by: keys,
    excluded,
    ids: hits.map((r) => r.id),
    relatedVia: related ? v.relatedVia : null,
    ...summarizeRows(hits, v),
    groups: Array.from(groups.values(), ({ token, values, label, rows }) => ({
      token,
      values,
      label,
      ...summarizeRows(rows, v),
    })),
  });
  if (v.statDisplay === "only" || v.statDisplay === "append") {
    const target = v.statFocus ? result.groups.find((g) => g.token === v.statFocus) : result;
    const fieldText = v.statName || v.statField + " · " + statLabels[result.operation];
    const text =
      (target?.label && !v.statName ? target.label + " · " : "") +
      fieldText +
      " " +
      statFormat(target?.value, v) +
      (v.statUnit || "");
    o.summary.text = v.statDisplay === "only" ? text : o.summary.text + "   " + text;
  }
}
function statFormat(value, v) {
  return Number.isFinite(value) ? value.toFixed(clamp(v.statDigits ?? 2, 0, 9)) : "—";
}
function statBindings(o) {
  const s = o.stats;
  if (!s) return [];
  if (o.statEntries) return o.statEntries;
  const name = s.field + " · ";
  const rows = [
    ["value", name + "当前汇总", s.value],
    ["missing", name + "缺失数", s.missing],
    ["rows", name + "参与记录数", s.rows],
  ];
  if (s.weight)
    rows.push(
      ["weightSum", name + "权重和", s.weightSum],
      ["weightedCount", name + "权重有效数", s.weightedCount],
    );
  for (const [key, label] of Object.entries(statLabels)) {
    if (key === "weighted" && !s.weight) continue;
    rows.push([key, name + label, s[key]]);
  }
  for (const g of s.groups) {
    rows.push([g.token, name + g.label + " · " + statLabels[s.operation], g.value]);
    rows.push([
      g.token + "_n",
      name + g.label + " · 有效数",
      s.operation === "weighted" ? g.weightedCount : g.valid,
    ]);
    if (s.weight) rows.push([g.token + "_w", name + g.label + " · 权重和", g.weightSum]);
  }
  o.statEntries = rows;
  return rows;
}
function statReadout(o) {
  const v = o.val,
    s = o.stats;
  if (!s) return "";
  const n = (r) => (s.operation === "weighted" ? r.weightedCount : r.valid);
  const fmt = (r) => statFormat(r.value, v);
  const head =
    '<div class="summaryHead"><strong>' +
    esc(statLabels[s.operation]) +
    "　" +
    fmt(s) +
    esc(v.statUnit) +
    "</strong>" +
    "<span>有效 " +
    n(s) +
    " / " +
    s.rows +
    "</span></div>";
  const weighted = s.operation === "weighted";
  const wsum = (r) => (r.weightSum == null ? "—" : String(+r.weightSum.toPrecision(10)));
  const detail = !s.groups.length
    ? ""
    : '<div class="statScroll"><table><thead><tr><th>分组</th><th>有效</th>' +
      (weighted ? "<th>权重和</th>" : "") +
      "<th>" +
      esc(statLabels[s.operation]) +
      "</th></tr></thead><tbody>" +
      s.groups
        .map(
          (g) =>
            "<tr><td>" +
            esc(g.label) +
            "</td><td>" +
            n(g) +
            "</td>" +
            (weighted ? "<td>" + wsum(g) + "</td>" : "") +
            "<td>" +
            fmt(g) +
            "</td></tr>",
        )
        .join("") +
      "</tbody></table></div>";
  return (
    head +
    (weighted ? "<small>参与汇总的权重和 " + wsum(s) + "</small>" : "") +
    detail +
    (s.excluded ? "<small>已排除 " + s.excluded + " 条隐藏的关联记录。</small>" : "")
  );
}
function statPanel(o) {
  const v = o.val,
    c = controls(o.id, v);
  const target = v.statLayer || o.region.layer;
  const from = rec.get("L." + target);
  if (!from) return "";
  const rows = from.rows;
  const keys = [...new Set(rows.flatMap((r) => Object.keys(r)))];
  const numbers = keys.filter((k) => k !== "id" && rows.some((r) => Number.isFinite(r[k])));
  const groups = keys.filter(
    (k) =>
      k !== "id" && rows.some((r) => r[k] != null && ["boolean", "string", "number"].includes(typeof r[k])),
  );
  const opts = (a) => a.map((k) => [k, esc(k)]);
  const pick = [["", "选区来源层"], ...o.relatedLayers.map(([k, name]) => [k, esc(name)])];
  if (v.statLayer && !pick.some(([key]) => key === v.statLayer))
    pick.push([v.statLayer, "当前未匹配 · " + esc(from.name)]);
  let html = pick.length > 1 ? c.choice("statLayer", "取值图层", pick, "") : "";
  if (v.statLayer)
    html += "<small>使用「跨层联动」的关联依据。只统计指定层，每条关联记录计一次。原选区分母不变。</small>";
  if (!numbers.length && !v.statField && !html) return "";
  html += c.choice("statField", "数值字段", [["", "不汇总"], ...opts(numbers)], "");
  if (v.statField) {
    const op = v.statOp || "mean";
    html += c.choice("statOp", "汇总方式", Object.entries(statLabels), "mean");
    if (op === "weighted")
      html +=
        c.choice("statWeight", "权重字段", [["", "请选择权重"], ...opts(numbers)], "") +
        "<small>仅计入数值有效、权重大于零的记录。</small>";
    html += c.choice("statGroup", "按字段分组", [["", "合并全部"], ...opts(groups)], "");
    if (v.statGroup)
      html += c.choice(
        "statGroup2",
        "再按字段分组",
        [["", "仅第一项"], ...opts(groups.filter((x) => x !== v.statGroup))],
        "",
      );
    html +=
      '<div id="selectionStats" aria-live="polite">' +
      statReadout(o) +
      "</div>" +
      c.num("statDigits", "汇总小数位", 0, 9, 1, 2) +
      c.choice(
        "statDisplay",
        "图上显示",
        [
          ["panel", "仅面板和导出"],
          ["append", "追加到计数"],
          ["only", "只显示汇总"],
        ],
        "panel",
      );
    if (v.statDisplay && v.statDisplay !== "panel") {
      if (o.stats?.groups.length)
        html += c.choice(
          "statFocus",
          "显示分组",
          [["", "全部记录"], ...o.stats.groups.map((g) => [g.token, esc(g.label)])],
          "",
        );
      html += c.str("statName", "数值前文字") + c.str("statUnit", "单位");
    }
    html +=
      "<small>空值不补零，无有效读数显示破折号。分组读数也可在文字的「绑定动态数值」中插入。</small>" +
      "<small>可在下方下载汇总和成员 ID。</small>";
  }
  return section("选区数值汇总", html, !!v.statField);
}
function narrowRegionOptions(el) {
  const choice = $("#fields [data-prop='filterChoice']");
  if (!choice) return;
  for (const opt of choice.options)
    opt.hidden = !!(el.value && opt.value !== "0" && opt.dataset.column !== el.value && !opt.selected);
}
