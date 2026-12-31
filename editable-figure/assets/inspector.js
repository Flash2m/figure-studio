const palettes = [
  ["#536dd6", "#21a994", "#ef865d", "#9362ce", "#e6af43", "#de608b"],
  ["#155a99", "#77bcda", "#df4b52", "#65ae93", "#f9aa58", "#8455b2"],
  ["#337778", "#78aa95", "#e1bd76", "#ce715b", "#965052", "#50455f"],
  ["#355070", "#6d597a", "#b56576", "#e56b6f", "#eaac8b", "#ffcf9f"],
  ["#191e28", "#414753", "#646f7b", "#919ba5", "#aeb6bf", "#ced4db"],
];
const fonts = [
  [face, "Arial"],
  ['"Microsoft YaHei", sans-serif', "微软雅黑"],
  ['"Times New Roman", serif', "Times New Roman"],
  ["Georgia, serif", "Georgia"],
  ['"SimSun", serif', "宋体"],
  ['"SimHei", sans-serif', "黑体"],
  ["Calibri, sans-serif", "Calibri"],
  ["Helvetica, sans-serif", "Helvetica"],
  ["Verdana, sans-serif", "Verdana"],
];
const attrs = (id, key) => `data-target="${esc(id)}" data-prop="${key}"`;
function controls(id, v) {
  const row = (name, el) => `<label class="row"><span>${name}</span>${el}</label>`;
  const num = (key, name, min = 0, max = 100, step = 1, def = 0, slider = true) => {
    let n = v[key] ?? def,
      p = attrs(id, key),
      params = `min="${min}" max="${max}" step="${step}"`;
    return row(
      name,
      `<div class="numeric">${slider ? `<input type="range" aria-label="${name} 滑块" ${p} ${params} value="${n}">` : ""}<input aria-label="${name}" type="number" ${p} ${params} value="${step === "any" ? n : round(n)}"></div>`,
    );
  };
  const color = (key, name, def = "#24324b") => {
    const c = safeColor(v[key] ?? def);
    return row(
      name,
      `<div class="colorfield"><input aria-label="${name}" type="color" ${attrs(id, key)} value="${c}"><input type="text" class="hex" aria-label="${name} HEX" ${attrs(id, key)} value="${c}" maxlength="7"></div>`,
    );
  };
  const bool = (key, name, def = false) =>
    row(
      name,
      `<input type="checkbox" role="switch" aria-label="${name}" ${attrs(id, key)} ${(v[key] ?? def) ? "checked" : ""}>`,
    );
  const str = (key, name) =>
    row(name, `<input type="text" aria-label="${name}" ${attrs(id, key)} value="${esc(v[key])}">`);
  const choice = (key, name, items, def) => {
    let current = String(key === "font" ? v[key] || def : (v[key] ?? def ?? ""));
    const pattern = ["dash", "leaderDash", "borderDash"].includes(key);
    if (pattern && !items.some(([value]) => String(value) === current)) {
      if (current === "none") current = "";
      else items = [...items, [current, "自定 · " + esc(current)]];
    }
    const select = `<select aria-label="${name}" ${attrs(id, key)}>${items.map(([value, text]) => `<option value="${esc(value)}" ${current === String(value) ? "selected" : ""}>${text}</option>`).join("")}</select>`;
    if (!pattern) return row(name, select);
    const title = "自定" + name + "的线段和间隔";
    const preview = `<svg viewBox="0 0 48 12" aria-hidden="true"><path d="M2 6H46" stroke="currentColor" stroke-width="2" stroke-dasharray="${esc(current || "none")}"/></svg>`;
    return `<div class="row"><span>${name}</span><div class="dashField">${select}<button type="button" title="${title}" aria-label="${title}" data-pattern>${preview}</button></div></div>`;
  };
  const range = (key, name) => num(key, name, -1e9, 1e9, "any", 0, false);
  const opacity = () => num("opacity", "不透明度", 0, 1, 0.01, 1);
  const size = (name = "字号") =>
    num("size", name, Math.min(v.size ?? 2, 2), Math.max(100, v.size || 0), 0.5, 16);
  const thick = () => num("thick", "线宽", 0, Math.max(24, v.thick || 0), 0.1, 1.5);
  const dash = () =>
    choice(
      "dash",
      "线型",
      [
        ["", "实线"],
        ["8 5", "虚线"],
        ["2 4", "点线"],
        ["10 4 2 4", "点划线"],
      ],
      "",
    );
  const marker = () =>
    choice(
      "marker",
      "点形",
      [
        ["circle", "圆形"],
        ["square", "方形"],
        ["triangle", "三角"],
        ["diamond", "菱形"],
      ],
      "circle",
    );
  const angle = () => num("angle", "旋转 °", Math.min(-180, v.angle || 0), Math.max(180, v.angle || 0), 1);
  const pos = () =>
    num("dx", "水平偏移", -1500, 1500, 0.5, 0, false) + num("dy", "垂直偏移", -1500, 1500, 0.5, 0, false);
  return { row, num, color, bool, str, choice, range, opacity, size, thick, dash, marker, angle, pos };
}

function patternEditor(trigger) {
  const select = trigger.parentElement.querySelector("select");
  const { target, prop } = select.dataset;
  const source = rec.get(target)?.val || {};
  const ink = safeColor(
    prop === "leaderDash" ? source.leaderColor || source.color : source.gridColor || source.color,
  );
  const width = clamp(
    prop === "leaderDash" ? source.leaderWidth || 1 : source.gridWidth || source.thick || 1.5,
    1,
    6,
  );
  popup(
    "自定" + select.getAttribute("aria-label"),
    `<form id="patternEdit">
      <label>线段、间隔（px）<input type="text" id="patternValue" autocomplete="off" value="${esc(select.value)}" placeholder="例如 8 4 2 4"></label>
      <small>按线段、空白交替填写。用空格或逗号分开，可填小数。留空恢复实线。</small>
      <svg class="patternView" aria-label="线型预览"><line x1="1%" y1="50%" x2="99%" y2="50%" stroke="${ink}" stroke-width="${width}"/></svg>
      <p id="patternHint" aria-live="polite"></p>
      <div class="twobtn"><button type="button" data-action="close">取消</button><button type="submit" id="applyPattern" class="primary">应用线型</button></div>
    </form>`,
  );
  const field = $("#patternValue"),
    hint = $("#patternHint"),
    apply = $("#applyPattern"),
    preview = $(".patternView line");
  function parse() {
    const raw = field.value.trim(),
      parts = raw ? raw.split(/[，,、\s]+/) : [];
    const values = parts.map(Number);
    const bad =
      raw &&
      (parts.some((v) => !/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(v)) ||
        !Number.isFinite(values.reduce((a, b) => a + b, 0)) ||
        !values.some((n) => n > 0));
    apply.disabled = !!bad;
    hint.classList.toggle("warning", !!bad);
    hint.textContent = bad
      ? "请填写非负数，至少一个大于 0。"
      : !raw
        ? "实线"
        : values.length % 2
          ? "奇数项按 SVG 规则重复一次，组成完整的线段和间隔。"
          : "每 " + values.length / 2 + " 组线段与间隔重复。";
    if (bad) return;
    const pattern = values.join(" ");
    preview.setAttribute("stroke-dasharray", pattern || "none");
    return pattern;
  }
  field.addEventListener("input", parse);
  $("#patternEdit").addEventListener("submit", (event) => {
    event.preventDefault();
    const pattern = parse();
    if (pattern == null) return;
    $("#modal").close();
    act(() => setProp(target, prop, pattern));
  });
  parse();
  field.select();
}

const section = (title, content, open = true, key = title) =>
  `<details data-section="${esc(key)}" ${open ? "open" : ""}><summary>${title}${ic("down")}</summary><div class="fields">${content}</div></details>`;
const button = (action, title, icon = "") =>
  `<button data-action="${action}" title="${title}">${icon ? ic(icon) : ""}${title}</button>`;
function groupPanel() {
  if (!f.groups?.length) return "";
  let colors = f.groups
    .map((g) => {
      const id = "g." + g.id,
        v = rec.get(id)?.val || g;
      return `<div class="groupRow"><button data-pick="${id}">${esc(rec.get(id)?.name || g.name)}</button><input type="color" aria-label="${esc(g.name)} 配色" value="${v.color}" ${attrs(id, "color")}><input class="hex" aria-label="${esc(g.name)} HEX" type="text" maxlength="7" value="${v.color}" ${attrs(id, "color")}></div>`;
    })
    .join("");
  return section(
    "分组配色",
    colors +
      `<div class="palettes">${palettes
        .map(
          (p, i) =>
            `<button title="配色方案 ${i + 1}" data-palette="${i}">${p
              .slice(0, 4)
              .map((c) => `<i style="background:${c}"></i>`)
              .join("")}</button>`,
        )
        .join("")}</div>`,
  );
}
function barLayoutPanel() {
  const a=controls("series",rec.get("series").val);
  return section("柱组布局",
    a.num("width","组宽 %",10,100)+a.num("space","组内柱距 %",0,95)+barSpacing(),false);
}
function barSpacing() {
  const layout = barLayout(rec.get("series").val);
  return (
    (f.labels.length < 2
      ? ""
      : controls("series", { groupGap: layout.gap }).num("groupGap", "组间距 px", 0, round(layout.max), 0.1) +
        `<div class="geometry-note"><small id="gapNote"></small>${button("autoGap", "自动")}</div>`) +
    controls("series", { axisGap: layout.left }).num("axisGap", "距 Y 轴 px", 0, round(layout.maxLeft), 0.1) +
    `<div class="geometry-note"><small id="leftNote"></small>${button("centerBars", "居中")}</div>`
  );
}

function rotationToggle(id, title) {
  return controls(id, rec.get(id).val).bool("autoAngle", title);
}

function gridPanel(axisId,showSwitch=true) {
  const v = rec.get(axisId).val;
  const { bool, color, num, dash } = controls(axisId, v);
  const name = rec.get(axisId).hor ? "纵向网格线" : "横向网格线";
  return section(
    name,
    (showSwitch?bool("grid", "显示" + name):"") +
      (!v.grid && !showSwitch ? "<small>网格线已关闭，可在坐标轴面板上方开启。</small>" : "") +
      color("gridColor", "网格颜色") +
      num("gridWidth", "网格线宽", 0, 6, 0.1) +
      num("gridOpacity", "不透明度", 0, 1, 0.01) +
      dash(),
  );
}

function gridShortcuts() {
  return (
    '<div class="grid-shortcuts">' +
    ["y", "x"]
      .map((key) => {
        const g = rec.get("grid." + key);
        return `<div><button data-pick="${g.id}" title="编辑${g.name}">${g.name}</button><input type="checkbox" role="switch" aria-label="显示${g.name}" ${attrs(g.axis, "grid")} ${g.val.hide ? "" : "checked"}></div>`;
      })
      .join("") +
    "</div>"
  );
}

function heatDimensions() {
  const scale = controls("heatSize", {
    w: (100 * plot.w) / heatBase.w,
    h: (100 * plot.h) / heatBase.h,
  });
  return section(
    "横纵轴缩放",
    scale.num("w", "横轴 X %", 10, 300, 0.1) +
      scale.num("h", "纵轴 Y %", 10, 300, 0.1) +
      `<div class="geometry-note"><small id="heatNote"></small>${button("heatReset", "恢复 100%")}</div>` +
      aspectControls() +
      controls("plot", plot).bool("expand", "放大时自动扩展纸张", true) +
      rotationToggle("anno", "组名自动旋转") +
      rotationToggle("cols", "列名自动旋转") +
      controls("plot", plot).bool("compact", "行名过密时缩小字号"),
  );
}

// Keep live readouts and the paired px/% inputs up to date without remounting
// the active slider or interrupting a partially typed number.
function syncGeometry() {
  updateRegionResult();
  updateNodeDimensions();
  const update = (id, key, n, max) => {
    for (const input of $$('#fields [data-target="' + id + '"][data-prop="' + key + '"]')) {
      if (max != null) input.max = round(max);
      if (id === "heatSize") {
        input.min = Math.min(10, round(n));
        input.max = Math.max(300, round(n));
      }
      if (input !== document.activeElement || input.type === "range") input.value = round(n);
    }
  };
  // Editing sample type or the radius scale may move the minimum during a drag.
  for (const el of $$('#fields input[data-prop="length"][data-target^="guide."]')) {
    const guide = rec.get(el.dataset.target);
    if (guide?.kind !== "guide") continue;
    const { min, max, value } = guideLengthLimits(guide);
    el.min = min;
    el.max = max;
    if (el !== document.activeElement || el.type === "range") el.value = round(value);
  }
  const fixed = $('#fields input[data-target="paper"][data-prop="fixedSize"]');
  if (fixed) {
    fixed.checked = !!paper.fixedSize;
    for (const k of ["width", "height", "left", "top"]) update("paper", k, paper[k]);
  }
  aspectNote();
  pairNotes();
  bandNotes(update);
  syncPanelLengths();
  boxNotes();
  updateDiscreteNote(update);
  alignmentNote();
  for (const key of ["w", "h"]) update("plot", key, plot[key]);
  const gapNote = $("#gapNote");
  const leftNote = $("#leftNote");
  if (leftNote && f.type === "bar") {
    const { left, maxLeft, centered } = barLayout(rec.get("series").val);
    update("series", "axisGap", left, maxLeft);
    leftNote.textContent = (centered ? "居中 · " : "") + "整组平移，上限 " + round(maxLeft) + " px";
    if (maxLeft < 0.1 || (!centered && E.series.axisGap > maxLeft + 0.01))
      leftNote.textContent = "减小组间距或组宽可腾出空间";
  }
  for (const id of [
    "axisx",
    "cols",
    "anno",
    ...(f.type === "layers"
      ? axisDefinitions()
          .filter((a) => !a.primary && a.key === "x")
          .map((a) => axisRef(a.id))
      : []),
  ]) {
    const style = rec.get(id)?.val;
    if (!style) continue;
    const toggle = $('#fields [data-target="' + id + '"][data-prop="autoAngle"]');
    if (toggle) toggle.checked = style.autoAngle;
    if (style.autoAngle) update(id, "angle", style.angle);
  }
  if (gapNote && f.type === "bar") {
    const { gap, max, auto } = barLayout(rec.get("series").val);
    update("series", "groupGap", gap, max);
    gapNote.textContent = (auto ? "自动 · " : "") + "相邻组净距，上限 " + round(max) + " px";
    if (max < 0.1 || (!auto && E.series.groupGap > max + 0.01))
      gapNote.textContent = "空间不足，减小组宽可增大间距";
  }
  const heatNote = $("#heatNote");
  if (heatNote && f.type === "heat") {
    for (const key of ["w", "h"]) {
      update("heatSize", key, (100 * plot[key]) / heatBase[key]);
    }
    heatNote.textContent = round(plot.w) + " × " + round(plot.h) + " px";
    update("plot", "y", plot.y);
  }
}

function guideLengthLimits(o) {
  const min = o.lengthFloor ?? 25;
  const value = Math.max(min, o.val.length);
  return { min, value, max: Math.max(400, min * 2, Math.ceil(value)) };
}
function properties(o) {
  const { kind: k, id, val: v } = o,
    t = f.type;
  const fields = controls(id, v);
  const { row, num, color, bool, str, choice, range, opacity, size, thick, dash, marker, angle, pos } =
    fields;
  let out = "";
  if (k === "dataLabels") return labelFields(o) + styleTools(o);
  if (o.tagTarget) out += tagTools(o);
  const other = rec.get(o.counterpart);
  if (other)
    out += `<button class="link" data-pick="${esc(other.id)}">选中${other.kind === "text" ? "对应文字" : "所在图元"} · ${esc(other.name)} ↗</button>`;
  if (k === "rollup") return rollupPanel(o);
  if (k === "band") return bandControls()+pairPanel();
  if (k === "pair") return pairPanel(o);
  if (k === "space") return spacePanel(o);
  if (o.spaceOwner) out += spaceList(o.spaceOwner.slice(2));
  if (k === "region") return regionPanel(o) + styleTools(o);
  if (k === "paper") {
    out += section(
      "纸张",
      bool("fixedSize", "固定纸张尺寸") +
        num("width", "宽度 px", 200, Math.max(4000, v.width || 0), 1, 900, false) +
        num("height", "高度 px", 180, Math.max(4000, v.height || 0), 1, 580, false) +
        color("color", "背景颜色") +
        bool("transparent", "透明背景") +
        num("left", "左侧留白", -4000, 4000, 1, 0, false) +
        num("top", "顶部留白", -4000, 4000, 1, 0, false) +
        '<small class="paperHint">修改宽高会固定尺寸。关闭后，纸张随内容自动扩展。</small>',
    );
    out += section(
      "全图文字",
      choice("font", "默认字体", fonts, face) +
        color("ink", "默认颜色") +
        `<div class="twobtn">${button("smaller", "字号 −1") + button("larger", "字号 +1")}</div>` +
        button("uniform", "统一全图字体") +
        "<small>加减字号保留层级和局部差异。统一字体会将单独设置过的字体恢复为默认字体。</small>",
    );
    out += groupPanel() + section("全图配色", button("recolor", "替换本图中的相同颜色"),false);
    if (hasManyPoints(f)) out+=section("密集点显示",
      button("pointDisplay",preciseDisplay?"开启点层加速":"切换为逐点矢量预览")+
      "<small>当前为"+(preciseDisplay?"逐点矢量，编辑大图可能较慢":"加速预览，极细描边和透明度以导出为准")+"。两种模式均可点选单项，SVG 导出保留每个可见点。切换图形时恢复加速。</small>");
    out += pageFittingControls(v);
    out += section(
      "版本与数据",
        button("json", "导出项目 JSON", "save") +
        button("compare", "对照打开时的版本", "compare") +
        button("resetall", "恢复到打开时", "reset"),
    );
    return out;
  }
  if (k === "plot")
    return (
      (t === "heat" ? heatDimensions() : "") +
      section(
        "绘图区",
        num("w", "宽度 / X 轴", 40, 1800, 0.01, 0, t !== "heat") +
          num("h", "高度 / Y 轴", t === "heat" ? 35 : 40, 1800, 0.01, 0, t !== "heat") +
          (t === "heat" ? "" : aspectControls()) +
          (t === "layers" ? button("reviewMargins","轴外排版") : "") +
          num("x", "左边距", -500, 1600, 1, 0, false) +
          num("y", "上边距", -500, 1200, 1, 0, false) +
          (t === "heat"
            ? "<small>组名与列名按各自空间旋转，竖直后保持字号。关闭自动旋转或直接调整角度可手动排版。</small>"
            : "<small>拖动图中蓝色手柄可调整绘图区。文字、点和线宽保持原大小。</small>"),
      ) +
      (t === "layers" ? bandControls() + pairPanel() + spaceList() : "")
    );
  if (k === "grid") return gridPanel(o.axis) + styleTools(o);
  if (o.scope) {
    out += markControls(o);
    if (k !== "text") return out + styleTools(o);
  }
  if (k === "dataGroup") return dataGroupPanel(o);
  if (k === "bundle") return bundlePanel(o);
  if (k === "guide") {
    if (o.channel==="color" && rec.has(o.owner)) {
      const source=rec.get(o.owner),c=controls(source.id,source.val);
      out+=section("色阶节点",c.color("colorLo","低值颜色")+c.color("colorHi","高值颜色")+
        c.range("colorMin","色标下限")+c.range("colorMax","色标上限")+rampPanel(source),false,"guideRamp");
    }
    const {min, max, value} = guideLengthLimits(o);
    out += section(
      "数值图例",
      size() +
        color("color", "文字颜色") +
        bool("autoFit", "越界时扩展画布") +
        (o.channel==="color" ? bool("avoidNotes","避让右侧说明",true) +
          (o.fittedLength ? "<small>当前色带已缩至 "+round(o.fittedLength)+" px，空间足够后恢复。</small>" : "") : "") +
        controls(id, {length:value}).num("length", "长度", min, max) +
        (o.channel === "color" ? num("thick", "色带宽度", 3, 55) : "") +
        num("gap", "文字间距", 0, 60) +
        num("digits", "小数位", -1, 9, 1, -1) +
        "<small>−1 为自动。手动指定的刻度值和单独编辑的文字保留原样。</small>" +
        opacity() +
        bool("hide", "隐藏图例"),
    );
  }
  if (k === "axis") {
    const n = o.hor ? "w" : "h",
      a = controls("plot", plot);
    out += section(
      "轴长与范围",
      localAxisControls(o)+a.num(n, localAxisPlan(o)?(o.hor?"整体宽度 px":"整体高度 px"):"轴长 px", 40, 1800, 0.01) +
        aspectControls(false) +
        (o.cat
          ? orderEntry(o)
          : range("min", "最小值") +
            range("max", "最大值") +
            scaleFields(o) +
            num("digits", "小数位", -1, 9, 1, -1, false) +
            `<small>小数位 −1 自动显示，最多显示 201 个刻度。</small>`) +
        (v.followReverse ? "" : bool("reverse", "反向")) +
        (t === "layers"
          ? num("startPad", o.hor ? "左留白 %" : "下留白 %", 0, 49, 0.5) +
            num("endPad", o.hor ? "右留白 %" : "上留白 %", 0, 49, 0.5)
          : "") +
        button("resetaxis", "恢复轴长与范围"),
    );
    out +=
      axisSyncPanel(o) + pairPanel(o) +
      alignmentPanel(o) +
      discretePanel(o) +
      slotPanel(o) +
      axisMembers(o) +
      axisPosition(o) +
      gridPanel(id,!["axisx","axisy"].includes(id)) +
      (o.cat ? "" : minorPanel(o));
    out +=
      section(
        "轴线与刻度",
        color("color", "轴线颜色") +
          thick() +
          bool("side", "对侧轴线") +
          num("tick", "刻度长度", 0, 30) +
          choice("direction", "刻度方向", [
            [1, "向外"],
            [-1, "向内"],
          ]) +
          bool("labels", "显示刻度值") +
          size("刻度字号") +
          (o.hor ? rotationToggle(id, "刻度自动旋转") : "") +
          angle() +
          num("gap", "文字间距", -20, 60),
      ) + axisLabelStyle(o);
  }
  if (k === "text") {
    if(o.rawValue!=null&&!v.bindText){
      const c=controls(o.id,{valuePrefix:v.valuePrefix??"",valueSuffix:v.valueSuffix??""});
      out+=section("数值格式",c.str("valuePrefix","数值前缀")+c.str("valueSuffix","数值后缀")+
        "<small>"+(E[o.id]?.text!=null?"内容已手写，恢复跟随后生效。":"只在数值前后加文字，数值仍跟随数据更新。")+"</small>",true,"numberAffixes");
    }
    out += section(
      "文字",
      (o.liveLabel
        ? `<small class="liveReadout">当前值 ${esc(v.text)}。${esc(o.valueNote || "跟随统计范围更新。请在选区内调整数值格式。")}</small>`
        : v.bindText
          ? '<small class="boundReadout">' + esc(v.text) + (readBoundText(v.bindText.text).missing ? " · 来源不可用" : "") + "</small>"
          : str("text", "内容")) +
        bindingButton(o) +
        (fitsToBox(v) ? "" : size()) +
        color("color", "文字颜色") +
        (o.valueBox ? bool("fitValue", "超出时自动缩小") : "") +
        (stretchesText(v) ? "" : choice("align", "对齐", [
          ["start", "左对齐"],
          ["middle", "居中"],
          ["end", "右对齐"],
        ])) +
        typeControls(fields) +
        angle() +
        (o.owner || o.spaceOwner || o.scope === "item"
          ? button("inheritText", "恢复继承的文字样式") +
            "<small>恢复字体、字号、字形、字距、颜色和描边。保留文字内容、单字设置、角度与位置。</small>"
          : "") +
        ("leader" in v ? bool("leader", "移动时引线") : ""),
    );
    if (o.vector && !o.scope) out += boxPanel(o);
    if (o.leaderInfo && !o.scope) out += directionPanel(o) + avoidancePanel(o);
    const chars = [...String(v.text)],
      key = focusChar;
    let html = `<div class="chars">${chars.map((q, i) => `<button class="${key === i ? "active" : ""}" data-char="${i}">${esc(q === " " ? "␣" : q)}</button>`).join("")}</div>`;
    if (key >= 0 && key < chars.length) {
      const a = controls("char", {
        color: v.color,
        size: v.size,
        bold: v.bold,
        italic: v.italic,
        ...v.chars?.[key],
      });
      html +=
        a.color("color", "字符颜色") +
        a.size("字符字号") +
        a.bool("bold", "单字加粗") +
        a.bool("italic", "单字斜体") +
        a.num("shift", "基线偏移", -40, 40, 0.5) +
        button("resetchar", "恢复这个字");
    }
    if (!o.liveLabel) out += section("逐字编辑", html, key >= 0);
  }
  if (k === "legend")
    out += legendCountPanel(o) + section(
      "图例",
      bool("autoFit", "自动排版") +
        choice("dock", "停靠位置", [
          ["auto", "自动"],
          ["top", "上方"],
          ["right", "右侧"],
          ["bottom", "下方"],
        ]) +
        bool("vertical", "纵向排列") +
        (v.autoFit
          ? (v.vertical ? "" : num("rowGap", "行间留白", 0, Math.max(250,v.rowGap),.5) +
              num("columns", "每行上限", 0, 30) +
              "<small>0 表示按可用宽度换行。关闭自动排版可自由摆放。</small>") +
            (!v.vertical && v.columns===1 ? "" :
              controls(id,{itemSpace:v.itemSpace??o.spacing?.space??16}).num("itemSpace","项目净距 px",0,Math.max(250,v.itemSpace??0,o.spacing?.space??0),.5))
          : num("gap", "项目间距", 0, Math.max(350,v.gap),.5)) +
        size() +
        num("marker", "符号大小", 2, 50) +
        color("color", "文字颜色") +
        `<small>拖动图例空白或在下方调整整组位置。选中文字可单独修改。</small>`,
    );
  if (k === "group" || k === "series") {
    if (k === "series") out += orderEntry(o);
    if (k === "group")
      out += section("分组", color("color", "组颜色") + num("alpha", "不透明度", 0, 1, 0.01, 1));
    if (t === "bar") {
      out += barLayoutPanel();
      out += section(
        "柱形",
          num("r", "圆角", 0, 35, 0.5) +
          color("stroke", "描边") +
          thick() +
          (k === "series" ? num("alpha", "不透明度", 0, 1, 0.01) : ""),
      );
      out += section(
        "原始观测",
        bool("dots", "显示散点") +
          color("dotColor", "点颜色") +
          num("point", "点半径", 0.1, 20, 0.1) +
          marker() +
          num("jitter", "抖动 %", 0, 100) +
          color("dotEdge", "描边颜色") +
          num("dotBorder", "描边宽度", 0, 6, 0.1),
      );
      out += section(
        "误差线 · SD",
        bool("error", "显示误差线") +
          color("errColor", "线颜色") +
          num("errWidth", "粗细", 0.1, 10, 0.1) +
          num("cap", "端帽宽度", 0, 60),
      );
    } else {
      out += section(
        t === "umap" ? "点云样式" : "数据点",
        num("point", "点半径", 0, 22, 0.1) +
          marker() +
          (k === "series" ? num("alpha", "不透明度", 0, 1, 0.01) : "") +
          color("stroke", "点描边") + num("border", "描边宽度", 0, 10, 0.1) +
          (t === "umap" ? bool("labels", "分群标签") + size("标签字号") : ""),
      );
      if (t === "umap") out += avoidancePanel(o);
      if (t === "line")
        out += section(
          "折线与区间",
          thick() + dash() + bool("band", "显示区间带") + num("bandAlpha", "区间透明度", 0, 1, 0.01),
        );
    }
  }
  if (k === "stats" || k === "bracket" || k === "error")
    out += section(
      "线条设置",
      color("color", "颜色") +
        thick() +
        num("cap", k === "error" ? "端帽宽度" : "端线高度", 0, 60) +
        (k !== "error" ? size() + num("gap", "离数据距离", -50, 100) : ""),
    );
  if (k === "matrix")
    out += section(
      "单元格",
      num("gap", "格间距", 0, 18, 0.1) +
        num("r", "圆角", 0, 20, 0.1) +
        color("missing", "缺失颜色") +
        bool("nums", "显示数值") +
        bool("fitValue", "数值超出时缩小") +
        size("数值字号") +
        num("precision", "小数位", 0, 6) +
        color("color", "数值颜色"),
    );
  if (k === "scale")
    out +=
      section(
        "连续色阶",
        color("hi", "高值颜色") +
          range("max", "上限") +
          color("center", "中点颜色") +
          range("mid", "中点值") +
          color("lo", "低值颜色") +
          range("min", "下限") +
          button("flip", "交换高低颜色") +
          rampPanel(o),
      ) +
      section(
        "色标",
        num("barW", "色标宽度", 3, 65) +
          num("barH", "色标高度", 20, 500) +
          size() +
          color("color", "文字颜色"),
      );
  if (colorGuide(o)) out += guideTickFields(o);
  else if(numericKeyGuide(o))out+=symbolTickFields(o);
  if (k === "labels" || k === "anno")
    out += section(
      "标签与间距",
      orderEntry(o) +
        size() +
        color("color", "颜色") +
        num("gap", "间距", -30, 80) +
        (id === "cols" || id === "anno" ? rotationToggle(id, "自动旋转") : "") +
        angle() +
        (k === "anno" ? num("barH", "色条高度", 1, 80) : ""),
    );
  if (["point", "cell", "bar", "annotation", "band"].includes(k))
    out += section(
      "精细调整",
      color("color", "颜色") +
        opacity() +
        (k === "point"
          ? marker() +
            num("point", "点半径", 0.1, 30, 0.1) +
            color("stroke", "点描边", "#ffffff") +
            num("border", "描边宽度", 0, 10, 0.1)
          : ["cell", "bar"].includes(k)
            ? color("stroke", "描边") + thick() + num("r", "圆角", 0, 50, 0.1)
            : "") +
        (k === "cell" ? '<small class="mappingNote">单格改色将覆盖色阶映射。恢复对象可重新关联数值。</small>' : ""),
    );
  if (k === "shape") {
    const l = ["line", "arrow"].includes(v.kind),
      p = v.kind === "path";
    out += section(
      "外观",
      (p && !v.closed ? "" : color("color", l ? "线条" : "填充")) +
        (!l ? color("stroke", "描边") : "") +
        thick() +
        opacity() +
        (l || p ? dash() : "") +
        (v.kind === "rect" ? num("r", "圆角", 0, 100) : "") +
        (["ellipse", "rect"].includes(v.kind) || (p && v.closed) ? bool("noFill", "无填充") : ""),
    );
    if (l || (p && !v.closed)) out += endpointPanel(o);
    if (!(l && o.pins))
      out += section(
        "变换",
        angle() +
          num("scale", "缩放 %", 5, 500, 1, 100) +
          (p
            ? bool("closed", "闭合路径") +
              bool("smooth", "平滑曲线") +
              button("morepoint", "细分路径") +
              `<small>拖动节点改变轮廓，双击节点可删除。</small>`
            : num("w", l ? "终点 ΔX" : "宽度", l ? -2000 : 1, 2000, 0.5, 100, false) +
              num("h", l ? "终点 ΔY" : "高度", l ? -2000 : 1, 2000, 0.5, 60, false)),
      );
  }
  const cloud = (k === "group" || k === "series") && t === "umap";
  const test = k === "stats" || k === "bracket";
  if (cloud || test || ["labels", "anno", "matrix", "legend", "scale", "guide"].includes(k)) {
    const ticks = k === "guide" || k === "scale";
    out += section(
      k === "matrix" ? "数值文字" : ticks ? "图例文字" : "整组文字",
      (cloud || test ? color("labelColor", "文字颜色", cloud ? paper.ink : v.color) : "") +
        typeControls(fields, ticks ? "刻度加粗" : "粗体") +
        "<small>单独改过的属性会保留。点选文字可恢复继承的样式。</small>",
      false,
      "textFace",
    );
  }
  if (o.move)
    out += section("位置", bool("lock", "锁定拖动") + pos() + button("resetpos", "恢复位置", "reset"));
  out += styleTools(o);
  if (o.vector || ["bar", "point", "cell", "annotation"].includes(k)) out += hitChoice(o);
  if (o.vector)
    out += section(
      "对象与层级",
      `<div class="twobtn">${button("front", "置于顶层") + button("back", "置于底层") + button("duplicate", "复制") + button("delete", o.custom ? "删除" : "隐藏")}</div>`,
    );
  return out;
}
function inspector(keep = false) {
  panePending=false;
  clearSpot();
  const pane = $("#fields"),
    scroll = pane.scrollTop;
  const paneKey = [active, tab, ...selected].join("|");
  const states = new Map();
  if (keep && pane.dataset.scope === paneKey) {
    for (const el of pane.querySelectorAll("details[data-section]")) states.set(el.dataset.section, el.open);
  }
  let inner = "";
  const o=panelObject();
  if (tab==="axes" && rec.has("axisx")) {
    const names=[["axisx","X 轴"],["axisy","Y 轴"],["plot","绘图区"]];
    inner+='<div class="seg axisTabs">'+names.map(([id,name])=>
      layerPick(id,name,o?.id===id || o?.axis===id)).join("")+"</div>";
    if (o?.kind!=="grid" && rec.has("grid.y")) inner+=gridShortcuts();
    inner+=axisPane();
  }
  if (!o) {
    inner+='<p class="selectionHint">点选图中的对象，调整它的外观和位置。</p>';
    if (f.type === "layers") inner += layerBrowser();
    inner += bundleOverview() + groupPanel();
    if (f.type === "vector") {
      const list=[...rec.values()].filter(v=>v.vector).map(v=>layerPick(v.id,v.name)).join("");
      inner+=section("矢量编辑",'<div class="kindList">'+list+'</div>'+
        '<small>拖动形状调整位置，按 Shift 多选。路径上的蓝色节点可以拖动。</small>');
    }
    else if (f.type !== "layers") inner += properties(rec.get(f.type === "heat" ? "matrix" : "series"));
  } else {
    if (selected.length > 1) inner += multiPanel(o);
    if (o.id!=="paper") {
      const info=o.info?'<small title="'+esc(o.info)+'">'+esc(o.info.replace(/(\b[XY]2?\s+-?\d+\.\d{6,})(?![\deE])/g,s=>
        s.replace(/-?\d+\.\d+$/,v=>String(+Number(v).toPrecision(6)))))+'</small>':"";
      inner+='<div class="object"><div><strong>'+esc(o.name)+'</strong>'+button("reset","恢复","reset")+
        '</div>'+info+'</div>'+panelScopes(o);
    }
    if (selected.length === 1) inner += pinPanel(o);
    if (o.vector) inner += bundleTools(o) + (getMemberships(o.id).length ? hideControl(o, "隐藏此项") : "");
    inner += properties(o);
    if (o.kind === "matrix" || o.kind === "cell") inner += heatDimensions();
    if (o.kind === "bar") inner += barLayoutPanel();
    if (o.kind === "series") inner += groupPanel();
    if (o.val.color && o.val.color !== "none" && o.id !== "paper")
      inner += section(
        "批量改色",
        button("recolor", "替换本图中的相同颜色") +
          "<small>可选择原色或输入色值，支持文字、标记、网格、选区和色阶。</small>",
        false,
      );
  }
  pane.dataset.scope = paneKey;
  pane.innerHTML = inner;
  attachImpactButtons(pane);
  panelShortcuts(pane,o);
  if (o?.mixed?.size && selected.length === 1) decorateKind(pane,o);
  for (const el of pane.querySelectorAll("details[data-section]"))
    if (states.has(el.dataset.section)) el.open = states.get(el.dataset.section);
  syncGeometry();
  pane.scrollTop = keep && states.size ? scroll : 0;
  for (const b of $$("#tabs [data-tab]")) {
    b.classList.toggle("active", b.dataset.tab===tab);
    b.setAttribute("aria-pressed",String(b.dataset.tab===tab));
  }
}
