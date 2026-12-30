// Synchronization is by data values. Band position, physical length, grid
// appearance and edited labels remain local to each view.
const syncOptions = {
  syncRange: ["min", "max", "axisScale", "logBase", "logConstant"],
  syncTicks: ["step", "majorTicks", "nearStep", "logStep", "minorCount"],
  syncDirection: ["reverse"],
  syncPadding: ["startPad", "endPad"],
};
function syncCompatible(a,b) {
  return !a.unit?.trim() || !b.unit?.trim() || a.unit.trim()===b.unit.trim();
}
function syncFields(v,cross=false) {
  return Object.keys(syncOptions)
    .filter((p) => v[p] ?? (p !== "syncPadding" && !(cross && p==="syncDirection")))
    .flatMap((p) => syncOptions[p]);
}
function syncAxes(ranges, tables) {
  const all = new Map();
  for (const ax of axisDefinitions()) {
    if (ax.labels) continue;
    const [min, max, step] = ax.primary ? ranges[ax.key] || ax.range : ax.range;
    const v = {
      ...numericAxisDefaults,
      min,
      max,
      step,
      reverse: false,
      startPad: 0,
      endPad: 0,
      ...ax.style,
      ...E[axisRef(ax.id)],
    };
    all.set(ax.id, { ax, v, children: [], fields: [], patch: {} });
  }
  for (const a of all.values()) {
    const key = a.v.syncAxis;
    if (!key) continue;
    const b = all.get(key);
    const cross = b && b.ax.key !== a.ax.key;
    if (!b || b === a || (cross && !a.v.syncCross) || b.v.syncAxis || !syncCompatible(a.v,b.v)) {
      a.warning = "请选单位一致的独立数值轴，跨方向时需开启横纵轴互联。";
      continue;
    }
    a.fields = syncFields(a.v,cross);
    a.master = b.ax.id;
    b.children.push(a.ax.id);
    for (const k of a.fields) a.patch[k] = b.v[k];
    if (a.fields.includes("axisScale")) {
      const reason =
        axisIssue({ ...a.v, ...a.patch }, a.ax.key, a.ax.id, tables) ||
        axisIssue(b.v, b.ax.key, b.ax.id, tables);
      if (reason) {
        a.warning = b.warning = reason;
        a.patch.axisScale = b.patch.axisScale = "linear";
      }
    }
  }
  for (const a of all.values()) {
    if (a.master && a.fields.includes("axisScale") && all.get(a.master).warning)
      a.patch.axisScale = "linear";
  }
  rec.get("plot").syncAxes = all;
}
function effectiveAxis(key) {
  const group = rec.get("plot")?.syncAxes?.get(key);
  return group ? { ...group.v, ...group.patch } : { ...f.axisStyle?.[key], ...E[axisRef(key)] };
}
function linkedKey(o, k) {
  return o?.sync?.master && o.sync.fields.includes(k) ? axisRef(o.sync.master) : o.id;
}
function axisSyncPanel(o) {
  if (!o.sync) return "";
  const group = o.sync,
    axes = rec.get("plot").syncAxes;
  const name = (key) => esc(axes.get(key)?.ax.name || key);
  const members = group.children;
  const c = controls(o.id, o.val);
  let body = "";
  if (members.length) {
    body =
      "<small>修改共用项会同步更新下列坐标轴。点轴名可以单独解除联动。</small>" +
      '<div class="kindList">' +
      members.map((k) => layerPick(axisRef(k), axes.get(k).ax.name)).join("") +
      "</div>";
  } else {
    const opts = [...axes]
      .filter(([key, x]) => key !== o.token && (x.ax.key === o.key || group.v.syncCross) && !x.v.syncAxis && syncCompatible(group.v,x.v))
      .map(([key,a]) => [key, (a.ax.key==="x"?"横 · ":"纵 · ")+name(key)+(a.v.unit?" ("+esc(a.v.unit)+")":"")]);
    if (axes.size<2 && !group.v.syncAxis) return "";
    body = c.bool("syncCross","允许横纵轴互联")+
      c.choice("syncAxis", "同步到", [["", "独立设置"], ...opts], "");
    if (!opts.length) body += "<small>暂时没有可选轴。可核对单位，或开启横纵轴互联。</small>";
    if (group.master) {
      body +=
        c.bool("syncRange", "范围和尺度", true) +
        c.bool("syncTicks", "刻度位置和步长", true) +
        c.bool("syncDirection", "轴方向", axes.get(group.master).ax.key===o.key) +
        c.bool("syncPadding", "两端留白", false) +
        "<small>以 " +
        name(group.master) +
        " 为准。在任一轴可改共用值。选择独立设置可恢复本轴原值。</small>" +
        layerPick(axisRef(group.master), "前往 " + axes.get(group.master).ax.name);
    } else
      body += "<small>用于同单位的数值轴，允许位于不同区段。连接时暂停参考值对齐和隐藏位置收拢。</small>";
  }
  body += c.str("unit","单位标记") +
    "<small>单位只用于核对，不做换算。留空时请自行确认量纲。跨方向默认保留各自方向。</small>";
  if (group.warning) body += '<small class="warning">' + esc(group.warning) + "</small>";
  return section("跨区坐标轴同步", body, !!(members.length || group.master || group.warning));
}
function validateSync(o, key, value) {
  if (!o.sync) return "";
  if (key==="unit") {
    if (/[<>"'&]|url\s*\(/i.test(value)) return "单位请用普通文字或符号。";
    for (const k of [...o.sync.children,o.sync.master].filter(Boolean)) {
      if (!syncCompatible({unit:value},rec.get(axisRef(k)).val)) return "请先解除不同单位轴之间的同步。";
    }
  }
  if (key === "syncAxis" && value) {
    const a = rec.get(axisRef(value));
    if (!a?.sync || (a.key !== o.key && !o.val.syncCross) || !syncCompatible(a.val,o.val) || a === o || a.val.syncAxis || o.sync.children.length)
      return "请选择单位相符的独立数值轴。";
  }
  if ((key === "syncAxis" || key === "syncRange") && value) {
    const master = key === "syncAxis" ? value : o.val.syncAxis;
    if (master && (key === "syncRange" || o.val.syncRange !== false)) {
      const source = rec.get(axisRef(master));
      return axisIssue(source.val, o.key, o.token);
    }
  }
  if (["min", "max", "axisScale"].includes(key)) {
    for (const token of o.sync.children) {
      const child = rec.get(axisRef(token));
      if (!child?.sync?.fields.includes(key)) continue;
      const why = axisIssue({ ...child.val, [key]: value }, child.key, token);
      if (why) return child.name + " · " + why;
    }
  }
  return "";
}
