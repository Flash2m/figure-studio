// A small, allowlisted appearance format. No source rows, names, IDs, positions,
// statistics, links, units, tick lists or field assignments cross the boundary.
const swatchTypes = {
  point: "点",
  rule: "线段",
  path: "路径",
  rect: "矩形",
  text: "文字",
  shape: "形状",
  axis: "坐标轴",
  grid: "网格",
  legend: "图例",
  labelSet: "标签组",
  paper: "纸张",
  region: "选区",
  barSeries: "柱形系列",
  lineSeries: "折线系列",
  umapSeries: "散点系列",
  matrix: "热图单元格",
};
const swatchGroups = {
  颜色与透明度:
    "color ink stroke opacity alpha fillAlpha insideColor missing bandAlpha dotColor dotEdge errColor",
  文字: "font size labelColor bold italic spacing halo",
  轮廓与标记: "thick dash border r noFill point marker dotBorder errWidth cap",
  箭头: "startMark endMark head headUnits headWidth startScale endScale customTip tipColor",
  刻度: "tick direction side",
  网格: "grid gridColor gridWidth gridOpacity minorWidth minorOpacity minorLength",
  引线: "leaderDash leaderColor leaderWidth",
  排版: "angle route routeAt routeOffset corner orient upright radialGap gap itemSpace rowGap boxMode boxFit boxScaleX boxScaleY boxWidth boxHeight boxPad boxAlignY",
};
const swatchNames = {
  color: "颜色",
  ink: "默认文字",
  stroke: "描边",
  opacity: "不透明度",
  alpha: "不透明度",
  fillAlpha: "填充透明度",
  insideColor: "框内颜色",
  missing: "缺失颜色",
  bandAlpha: "带透明度",
  dotColor: "观测点",
  dotEdge: "点描边",
  errColor: "误差线",
  font: "字体",
  size: "字号",
  labelColor: "标签颜色",
  bold: "粗体",
  italic: "斜体",
  spacing: "字距",
  halo: "文字描边",
  thick: "线宽",
  dash: "线型",
  border: "描边宽",
  r: "圆角",
  noFill: "无填充",
  point: "点半径",
  marker: "标记",
  dotBorder: "点边宽",
  errWidth: "误差线宽",
  cap: "端帽",
  startMark: "起点",
  endMark: "终点",
  head: "箭头长度",
  headUnits: "长度单位",
  headWidth: "箭头宽度",
  startScale: "起点比例",
  endScale: "终点比例",
  customTip: "单独着色",
  tipColor: "标记色",
  tick: "刻度长",
  direction: "刻度方向",
  side: "对侧轴线",
  grid: "显示网格",
  gridColor: "网格色",
  gridWidth: "网格宽",
  gridOpacity: "网格不透明度",
  minorWidth: "次刻度宽",
  minorLength: "次刻度长",
  minorOpacity: "次网格不透明度",
  leaderDash: "引线样式",
  leaderColor: "引线色",
  leaderWidth: "引线宽",
  angle: "角度",
  route: "路径",
  routeAt: "转折位置",
  routeOffset: "转折偏移",
  corner: "拐角",
  orient: "文字方向",
  upright: "正向",
  radialGap: "径向距离",
  gap: "间距",
  itemSpace: "图例项目净距",
  rowGap: "行距",
  boxMode: "文字框",
  boxFit: "适配",
  boxScaleX: "字宽比例",
  boxScaleY: "字高比例",
  boxWidth: "框宽",
  boxHeight: "框高",
  boxPad: "框留白",
  boxAlignY: "纵向对齐",
};
const swatchGrid = "grid gridColor gridWidth gridOpacity dash minorLength minorWidth minorOpacity";
const swatchStroke =
  "dash thick startMark endMark head headUnits headWidth startScale endScale customTip tipColor route routeAt routeOffset corner";
const swatchText = "size font bold italic spacing halo";
const swatchFields = {
  point: "color opacity angle point marker stroke thick",
  rect: "color opacity stroke thick r noFill angle",
  rule: "color opacity cap " + swatchStroke,
  path: "color opacity noFill stroke " + swatchStroke,
  text:
    "color opacity angle orient upright radialGap leaderDash leaderWidth leaderColor route routeAt routeOffset corner " +
    swatchText +
    " " +
    boxKeys.join(" "),
  shape:
    "color opacity stroke angle thick dash noFill r startMark endMark head headUnits headWidth startScale endScale customTip tipColor",
  axis: "color thick tick direction side labelColor " + swatchText + " " + swatchGrid,
  grid: swatchGrid,
  legend: "color marker gap itemSpace rowGap " + swatchText,
  labelSet: "color " + swatchText,
  paper: "color ink font",
  region: "color fillAlpha insideColor thick dash opacity",
  barSeries: "color stroke alpha thick r dotColor dotEdge point marker dotBorder errColor errWidth cap",
  lineSeries: "color stroke alpha thick point marker border dash bandAlpha",
  umapSeries: "color alpha point marker stroke border labelColor " + swatchText,
  matrix: "color r gap missing " + swatchText,
};
const tipValues = ["none", "triangle", "open", "diamond", "bar", "dot"];
const swatchEnums = {
  marker: ["circle", "square", "diamond", "triangle"],
  startMark: tipValues,
  endMark: tipValues,
  direction: [-1, 1],
  headUnits: ["px", "stroke"],
  route: ["original", "straight", "elbowX", "elbowY", "stepX", "stepY", "curveX", "curveY", "arc"],
  orient: ["fixed", "autoX", "radial", "tangent", "along"],
  boxFit: ["contain", "shrink", "stretch"],
  boxMode: ["area", "node", "fixed", "off"],
  boxAlignY: ["top", "middle", "bottom"],
};
function isSwatchValue(k, v, type) {
  if (k === "marker" && type === "legend") return Number.isFinite(v) && v >= 2 && v <= 50;
  if (Object.hasOwn(swatchEnums, k)) return swatchEnums[k].includes(v);
  if (k === "font") return fonts.some((pair) => pair[0] === v);
  if (["grid", "side", "noFill", "bold", "italic", "upright", "customTip"].includes(k))
    return typeof v === "boolean";
  if (["dash", "leaderDash"].includes(k))
    return (
      typeof v === "string" &&
      (v === "" ||
        v === "none" ||
        (/^[\s\d.,]+$/.test(v) &&
          v
            .trim()
            .split(/[,\s]+/)
            .every((s) => s !== "" && Number.isFinite(+s) && +s <= 10000)))
    );
  if (k.endsWith("Color") || ["ink", "color", "dotEdge", "stroke", "missing"].includes(k))
    return typeof v === "string" && /^#[a-f\d]{6}$/i.test(v);
  if (!Number.isFinite(v)) return false;
  if (/alpha|opacity/i.test(k)) return v >= 0 && v <= 1;
  if (["angle", "spacing", "routeAt", "routeOffset", "radialGap"].includes(k)) return Math.abs(v) <= 4000;
  if (["size", "boxScaleX", "boxScaleY", "boxWidth", "boxHeight"].includes(k) && v <= 0) return false;
  return v >= 0 && v <= 4000;
}
function swatchType(o) {
  if (!o) return "";
  if (o.kind === "series" || o.kind === "group") return f.type + "Series";
  if (o.kind === "dataLabels") return "text";
  if (["labels", "anno", "scale", "guide"].includes(o.kind)) return "labelSet";
  return o.mark || o.kind;
}
function swatchId(o) {
  return o.kind === "grid" ? o.axis : o.id;
}
function availableSwatch(o) {
  const type = swatchType(o);
  if (!Object.hasOwn(swatchFields, type)) return null;
  const v = rec.get(swatchId(o)).val;
  const base = { ...v },
    values = {};
  if (swatchFields[type].split(" ").includes("italic")) {
    base.font = base.font || paper.font;
    base.italic ??= false;
    base.bold ??= false;
    base.spacing ??= 0;
    base.halo ??= 0;
  }
  if (type === "axis") base.labelColor ??= base.color;
  if (type === "grid" || type === "axis") base.dash ??= "";
  for (const k of swatchFields[type].split(" ")) {
    if (!o.mixed?.has(k) && isSwatchValue(k, base[k], type) && acceptsSwatch(o, k, base)) values[k] = base[k];
  }
  if (!Object.keys(values).length) return null;
  return { format: "figure-studio-style", version: 1, type, values };
}
function acceptsSwatch(o, k, values) {
  if (o.kind==="legend") {
    if (k==="gap" && o.val.autoFit && o.val.itemSpace!=null) return false;
    if (k==="itemSpace" && (!o.val.autoFit || !o.val.vertical && o.val.columns===1)) return false;
    if (k==="rowGap" && (!o.val.autoFit || o.val.vertical)) return false;
  }
  if (boxKeys.includes(k) && (!values.boxMode || !acceptsBox(o, values.boxMode))) return false;
  if (o.kind === "axis" || o.kind === "grid") {
    const axis = rec.get(swatchId(o));
    if (axis.cat && k.startsWith("minor")) return false;
  }
  if (o.scope && o.scope !== "item")
    for (const [key, binding] of scopeMappings(o))
      if (binding.all && channels[key].prop === k) return false;
  return true;
}
function readSwatch(raw) {
  let payload;
  try {
    payload = JSON.parse(raw.replace(/^\uFEFF/, ""));
  } catch {
    throw Error("请选择 Figure Studio 导出的样式 JSON。");
  }
  const { format, version, type, values } = payload || {};
  if (
    format !== "figure-studio-style" ||
    version !== 1 ||
    typeof type !== "string" ||
    !Object.hasOwn(swatchFields, type) ||
    !values ||
    typeof values !== "object" ||
    Array.isArray(values) ||
    !Object.keys(values).length
  )
    throw Error("不支持此文件。请使用「导出样式」生成的 JSON。");
  const keys = swatchFields[type].split(" ");
  for (const [k, v] of Object.entries(values))
    if (!keys.includes(k) || !isSwatchValue(k, v, type)) throw Error("含未知属性或无效值，已停止导入。");
  return { format, version, type, values };
}

function styleTools(o) {
  const type = swatchType(o);
  if (!Object.hasOwn(swatchTypes, type)) return "";
  return section(
    "样式复用",
    '<div data-swatch="' +
      esc(o.id) +
      '"><div class="twobtn">' +
      button("copyStyle", "复制样式") +
      button("applyStyle", "粘贴样式") +
      '</div><div class="twobtn">' +
      button("saveStyle", "导出样式") +
      button("loadStyle", "导入样式…") +
      "</div>" +
      button("chooseStyle", "选择粘贴项…") +
      "<small>同一图集可直接复制。跨文件用样式 JSON，不含原始数据。只调整同类型对象。</small></div>",
    false,
  );
}
function swatchTargets(owner, payload) {
  const ids = selected.length && selected.includes(owner.id) ? selected : [owner.id];
  return ids.map((id) => rec.get(id)).filter((o) => o && swatchType(o) === payload.type);
}
function swatchPlan(targets, payload, include) {
  const plan = [],
    keys = new Set();
  let skipped = 0;
  for (const o of targets) {
    const patch = {};
    for (const [k, v] of Object.entries(payload.values)) {
      if (include && !include.has(k)) continue;
      if (!acceptsSwatch(o, k, payload.values)) {
        skipped++;
        continue;
      }
      patch[k] = v;
      keys.add(k);
    }
    if (Object.keys(patch).length) plan.push([swatchId(o), patch]);
  }
  return { plan, skipped, keys };
}
function putSwatch(moves) {
  if (!moves.plan.length) return notify("没有可以应用的样式。");
  act(() => {
    for (const [id, patch] of moves.plan) put(id, patch);
  });
  notify(
    "已应用到 " +
      moves.plan.length +
      " 个对象" +
      (moves.skipped ? "，跳过 " + moves.skipped + " 项不兼容或已映射属性" : ""),
  );
}
function swatchValue(k, v) {
  if (k === "font") return fonts.find((row) => row[0] === v)?.[1] || "默认字体";
  if (k === "dash" || k === "leaderDash") return !v || v === "none" ? "实线" : v;
  if (typeof v === "boolean") return v ? "开" : "关";
  const labels = {
    triangle: "三角",
    open: "空心箭头",
    diamond: "菱形",
    none: "无",
    circle: "圆",
    square: "方形",
    dot: "圆点",
    bar: "端线",
    px: "像素",
    stroke: "随线宽",
    original: "原始路径",
    straight: "直线",
    curveX: "横向曲线",
    curveY: "纵向曲线",
    stepX: "横向折线",
    stepY: "纵向折线",
    elbowX: "横向拐角",
    elbowY: "纵向拐角",
    arc: "弧线",
    along: "沿线",
    autoX: "自动",
    radial: "径向",
    tangent: "切向",
    fixed: "固定",
    off: "关闭",
    area: "数据区域",
    node: "节点",
    shrink: "仅缩小",
    contain: "等比",
    stretch: "拉伸",
    top: "顶部",
    middle: "居中",
    bottom: "底部",
  };
  return String(labels[v] ?? v);
}
function swatchDialog(owner, local = null) {
  const type = swatchType(owner);
  const upload = local
    ? ""
    : '<label class="styleUpload">选择样式 JSON<input type="file" accept=".json,application/json" id="styleFile"></label>';
  popup(
    (local ? "选择粘贴项" : "导入样式") + " · " + swatchTypes[type],
    '<div id="styleDialog">' +
      upload +
      '<p id="styleNotice" aria-live="polite"></p><div id="stylePreview"></div>' +
      '<div id="styleOptions" hidden><button id="styleAll">全选</button><button id="styleNone">清空选择</button></div>' +
      '<div class="twobtn">' +
      button("close", "取消") +
      '<button class="primary" id="styleApply" disabled>应用</button></div></div>',
  );
  const preview = $("#stylePreview"),
    options = $("#styleOptions"),
    apply = $("#styleApply"),
    note = $("#styleNotice");
  let payload = null,
    targets = [],
    ticket = 0;
  function message(s, error = false) {
    note.classList.toggle("warning", error);
    note.textContent = s;
  }
  function reset() {
    preview.innerHTML = "";
    options.hidden = true;
    apply.disabled = true;
    payload = null;
    message("只读取外观设置，保留目标图的数据、内容、轴范围和位置。");
  }
  function picked() {
    return new Set($$("#stylePreview input:checked").map((input) => input.value));
  }
  function refresh() {
    const keys = picked();
    const { plan, skipped } = swatchPlan(targets, payload, keys);
    apply.disabled = !plan.length;
    apply.textContent = "应用于 " + plan.length + " 个对象（" + keys.size + " 项）";
    message(
      (targets.length === 1 ? "当前值 → 导入值。" : "") +
        "仅调整" +
        swatchTypes[type] +
        "外观，保留数据与位置。" +
        (skipped ? "有 " + skipped + " 项不兼容或使用字段映射，会自动跳过。" : ""),
    );
  }
  function show(file) {
    reset();
    if (type !== file.type)
      return message("文件是" + swatchTypes[file.type] + "样式，请在图中选中同类型对象后再导入。", true);
    payload = file;
    targets = swatchTargets(owner, file);
    const { keys } = swatchPlan(targets, file);
    if (!keys.size) return message("当前对象没有可用的样式项。", true);
    const current = availableSwatch(owner)?.values || {};
    function display(k, v) {
      const swatch =
        typeof v === "string" && /^#[a-f\d]{6}$/i.test(v) ? '<i style="background:' + v + '"></i>' : "";
      return swatch + esc(v === undefined ? "默认" : swatchValue(k, v));
    }
    const groups = Object.entries(swatchGroups).map(([label, params]) => {
      const rows = params
        .split(" ")
        .filter((k) => Object.hasOwn(file.values, k))
        .map((k) => {
          const value = file.values[k];
          let diff =
            targets.length === 1 && current[k] !== value
              ? "<span>" + display(k, current[k]) + " → </span>"
              : "";
          return (
            '<label><input type="checkbox" value="' +
            k +
            '" ' +
            (keys.has(k) ? "checked" : "disabled") +
            "><b>" +
            swatchNames[k] +
            "</b><span>" +
            (keys.has(k) ? diff + display(k, value) : "已映射或不兼容") +
            "</span></label>"
          );
        });
      return rows.length ? "<h4>" + label + "</h4>" + rows.join("") : "";
    });
    preview.innerHTML = groups.join("");
    options.hidden = false;
    refresh();
  }
  function toggleAll(state) {
    for (const input of $$("#stylePreview input:enabled")) input.checked = state;
    refresh();
  }
  reset();
  preview.addEventListener("change", refresh);
  $("#styleAll").onclick = () => toggleAll(true);
  $("#styleNone").onclick = () => toggleAll(false);
  apply.onclick = () => {
    if (!payload || apply.disabled) return;
    const plan = swatchPlan(targets, payload, picked());
    $("#modal").close();
    putSwatch(plan);
  };
  if (local) {
    show(local);
    return;
  }
  $("#styleFile").onchange = async (e) => {
    const file = e.target.files[0],
      n = ++ticket;
    reset();
    if (!file) return;
    if (file.size > 100000) return message("请选择单个对象的样式文件。", true);
    try {
      const raw = await file.text();
      if (n === ticket && preview.isConnected) show(readSwatch(raw));
    } catch (error) {
      if (n === ticket && preview.isConnected) message(error.message, true);
    }
  };
}
function swatchAction(action, o) {
  o = o || rec.get($("#fields [data-swatch]")?.dataset.swatch);
  if (!o) return;
  if (action === "loadStyle") return swatchDialog(o);
  if (action === "copyStyle" || action === "saveStyle") {
    const payload = availableSwatch(o);
    if (!payload) return notify("没有可复用的外观属性。");
    if (action === "saveStyle")
      return download(
        "Figure Studio - " + swatchTypes[payload.type] + "样式.json",
        JSON.stringify(payload, null, 2),
        "application/json",
      );
    copiedStyle = payload;
    return notify("已复制" + swatchTypes[payload.type] + "样式");
  }
  if (!copiedStyle) return notify("请先复制样式");
  if (action === "chooseStyle") return swatchDialog(o, copiedStyle);
  const targets = swatchTargets(o, copiedStyle);
  if (!targets.length) return notify("请选择同类型对象");
  putSwatch(swatchPlan(targets, copiedStyle));
}
