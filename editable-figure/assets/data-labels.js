// Labels bind to the same stable mark IDs as the record window. Keep the
// chosen field names, not rendered strings, so a recomputation stays live.
const tagSides = [
  ["top", "上方"],
  ["bottom", "下方"],
  ["right", "右侧"],
  ["left", "左侧"],
  ["inside", "居中"],
];
function tagColumns(rows) {
  const fields = new Set();
  for (const r of rows)
    for (const [key, x] of Object.entries(r.value))
      if (key && x != null && typeof x !== "object") fields.add(key);
  return [...fields];
}
function hasNumericTag(rows, style) {
  return [style.first, style.second].some(k => k && rows.some(r => Number.isFinite(r.value[k])));
}
function tagValue(row, style) {
  function token(k) {
    if (!k || !Object.hasOwn(row, k)) return "";
    const x = row[k];
    if (x == null || typeof x === "object") return "";
    return typeof x === "number" && style.digits >= 0
      ? x.toFixed(clamp(Math.round(style.digits), 0, 10))
      : String(x);
  }
  const txt = [token(style.first), token(style.second)].filter(Boolean).join(style.joiner ?? " · ");
  return txt ? (style.prefix || "") + txt + (style.suffix || "") : "";
}
function tagLayout(target, v) {
  const [c, s] = turnVector(1, 0, target.angle);
  const side = v.tagSide;
  const w = (Math.abs(c * target.w) + Math.abs(s * target.h)) / 2 + v.tagGap;
  const h = (Math.abs(s * target.w) + Math.abs(c * target.h)) / 2 + v.tagGap;
  const dx = side === "left" ? -w : side === "right" ? w : 0;
  const dy = side === "top" ? -h : side === "bottom" ? h + v.size * 0.74 : v.size * 0.34;
  return {
    dx: dx + v.tagX,
    dy: dy + v.tagY,
    align: side === "left" ? "end" : side === "right" ? "start" : "middle",
  };
}
function drawDataLabels() {
  if (!E.dataLabels?.length) return "";
  const sources = new Map(recordTables().map((t) => [t.key, t]));
  const occupied = rec.get("paper").labelObstacles || [];
  const mock = (range) => ({ pos: (v) => v, band: { lo: 0, hi: range }, bind: (r, k) => r[k] });
  const X = mock(paper.width),
    Y = mock(paper.height);
  let out = "";
  for (const def of E.dataLabels) {
    const { source, targets, first, second, name, tagSide, digits } = def;
    const key = "N." + def.id,
      table = sources.get(source);
    const wanted = new Set(targets);
    const rows = table?.data.filter((r) => wanted.has(r.id)) || [];
    const fields = tagColumns(rows.length ? rows : table?.data || []);
    const avoid = targets.length <= 100;
    const v = register(
      key,
      E[key]?.name || name,
      "dataLabels",
      {
        name,
        first,
        second,
        tagSide,
        digits,
        joiner: " · ",
        prefix: "",
        suffix: "",
        size: 14,
        bold: true,
        italic: false,
        color: paper.ink,
        opacity: 1,
        angle: 0,
        spacing: 0,
        tagGap: 7,
        tagX: 0,
        tagY: 0,
        leader: true,
        leaderColor: "#5D738A",
        leaderMin: 22,
        leaderWidth: 1,
        avoid: avoid && tagSide !== "inside",
        avoidPoints: avoid && tagSide !== "inside" && !!rec.get("paper").buildPointGrid,
        avoidLines: false,
        halo: 2.5,
      },
      { fields, definition: def, mark: "text", members: [] },
    );
    const parent = rec.get(key);
    parent.numericTag = hasNumericTag(rows, v);
    let shown = 0,
      body = "";
    for (const r of rows) {
      const target = visualTarget(r.id);
      const id = key + "." + r.id,
        text = tagValue(r.value, v);
      if (!target || (!text && !E[id]?.text)) continue;
      const at = portCenter(target, {}),
        blocked = !!(target.hidden || v.hide);
      const row = { x: at[0], y: at[1], text };
      const style = { ...v, ...tagLayout(target, v), hide: false };
      const meta = { leaderTarget: target, refs: [r.id], owner: key, tagTarget: r.id, tree: false, blocked };
      const label = annotationLabel(
        id,
        "数据标注 · " + (target.name || r.id),
        row,
        { x: "x", y: "y", text: "text" },
        X,
        Y,
        style,
        meta,
        blocked ? [] : occupied,
      );
      parent.members.push(id);
      if (!blocked && label) {
        body += label;
        shown++;
      }
    }
    parent.info = (table?.name || "数据表") + " · 已显示 " + shown + " / " + targets.length;
    if (!v.hide) out += '<g data-id="' + key + '">' + body + "</g>";
  }
  return out;
}
function labelFields(o) {
  const { id, val: v, fields } = o,
    c = controls(id, v);
  const list = fields.map((k) => [k, esc(k)]);
  const members = o.members
    .map(
      (key) =>
        '<option value="' +
        esc(key) +
        '">' +
        esc(rec.get(key).val.text) +
        " · " +
        esc(rec.get(key).tagTarget) +
        "</option>",
    )
    .join("");
  return (
    section(
      "标注内容",
      button("tagMembers", "调整标注范围…") +
        c.str("name", "图层名称") +
        c.choice("first", "主字段", list) +
        c.choice("second", "附加字段", [["", "无"], ...list]) +
        (v.second ? c.str("joiner", "分隔文字") : "") +
        c.str("prefix", "前缀") +
        c.str("suffix", "后缀") +
        (o.numericTag ? c.num("digits", "小数位", -1, 10, 1, -1, false) +
          "<small>−1 保留原数值。跟随所选记录的当前字段值，不会改写来源。空值不显示。</small>" : ""),
    ) +
    section(
      "相对位置",
      c.choice("tagSide", "位置", tagSides) +
        c.num("tagGap", "距对象 px", -60, 200, 0.5) +
        c.num("tagX", "横向偏移", -500, 500, 0.5) +
        c.num("tagY", "纵向偏移", -500, 500, 0.5) +
        c.bool("avoid", "标注间避让") +
        c.bool("leader", "显示引线") +
        c.bool("hide", "隐藏整层") +
        (manualPositions(o).length ? button("releaseLabels", "恢复未锁定的自动位置") : ""),
    ) +
    section("文字样式", c.size() + c.color("color", "颜色") + typeControls(c) + c.angle() + c.opacity()) +
    avoidancePanel(o) +
    directionPanel(o) +
    section(
      "单项标注",
      (members
        ? '<select data-member="tag" aria-label="选择单条标注"><option value="">选择单条标注…</option>' +
          members +
          "</select>"
        : "") +
        "<small>可以单独拖动、锁定或改写文字。来源隐藏或重新计算后原 ID 消失，标注随之隐藏。</small>" +
        button("tagRemove", "移除本层标注"),
    )
  );
}
function tagTools(o) {
  return section(
    "字段关联",
    layerPick(o.tagTarget, "定位来源 · " + rec.get(o.tagTarget).name) +
      (E[o.id]?.text != null
        ? button("tagRestore", "恢复字段文字")
        : "<small>改写这条文字后，内容将不再自动更新。位置仍会跟随图元。</small>") +
      controls(o.id, o.val).bool("hide", "隐藏此条"),
  );
}
function tagAction(a, o) {
  if (a === "tagSelected") return openRecords(true);
  if (a === "tagMembers" && o?.kind === "dataLabels") return openRecords(false, o);
  if (a === "tagRestore" && o?.tagTarget)
    return act(() => {
      delete E[o.id].text;
      delete E[o.id].chars;
    });
  if (a === "tagRemove" && o?.kind === "dataLabels")
    return act(() => {
      E.dataLabels = E.dataLabels.filter((v) => "N." + v.id !== o.id);
      if (!E.dataLabels.length) delete E.dataLabels;
      delete E[o.id];
      for (const id of Object.keys(E)) if (id.startsWith(o.id + ".")) delete E[id];
      selected = [];
    });
}
function buildDataLabels(table, selectedRows) {
  const rows = selectedRows.filter((r) => visualTarget(r.id));
  const cols = tagColumns(rows);
  if (!cols.length || !rows.length) return notify("这些记录没有可标注的图元或字段。");
  const modal = $("#modal"),
    body = modal.querySelector(".modalBody");
  const view = document.createElement("div");
  view.id = "labelSetup";
  const options = cols.map((k) => '<option value="' + esc(k) + '">' + esc(k) + "</option>").join("");
  const row = (label, control) => '<label class="row"><span>' + label + "</span>" + control + "</label>";
  view.innerHTML = `<h3>按字段标注</h3><p>${esc(table.name)} · ${rows.length} 条记录</p>
    ${row("主字段", '<select id="tagFirst">' + options + "</select>")}
    ${row("附加字段", '<select id="tagSecond"><option value="">无</option>' + options + "</select>")}
    ${row("小数位", '<input id="tagDigits" type="number" min="-1" max="10" step="1" value="-1">')}
    ${row("位置", '<select id="tagSide">' + tagSides.map(([k, title]) => '<option value="' + k + '">' + title + "</option>").join("") + "</select>")}
    <div id="tagPreview"></div>
    <small>数字设为 −1 时保留原精度。新增标注层跟随这些对象，单条文字可另改。${rows.length > 100 ? "数量较多，初始关闭自动避让。" : ""}</small>
    <div class="twobtn"><button id="tagBack">返回表格</button><button id="tagCreate" class="primary">新建标注层</button></div>`;
  body.hidden = true;
  modal.appendChild(view);
  const first = $("#tagFirst"),
    second = $("#tagSecond"),
    digits = $("#tagDigits"),
    side = $("#tagSide");
  const preferred = table.layer?.encode?.name;
  first.value = [preferred, "id", "数值", "均值", "Y", "name", cols[0]].find((k) => cols.includes(k));
  function settings() {
    return { first: first.value, second: second.value, digits: digits.disabled ? -1 : +digits.value, tagSide: side.value };
  }
  function preview() {
    digits.disabled = !hasNumericTag(rows, {first:first.value, second:second.value});
    const options = settings(),
      examples = rows.map((r) => tagValue(r.value, options)).filter(Boolean);
    const valid = digits.disabled || (!!digits.value && digits.validity.valid);
    $("#tagPreview").textContent = !valid
      ? "小数位请填 −1 到 10 的整数。"
      : !examples.length
        ? "这些字段没有可显示的值。"
        : examples.slice(0, 3).join("　 |　") +
          (examples.length > 3 ? "　…" : "") +
          (examples.length !== rows.length ? "　跳过 " + (rows.length - examples.length) + " 个空值" : "");
    $("#tagCreate").disabled = !valid || !examples.length;
  }
  $("#tagBack").onclick = () => {
    view.remove();
    body.hidden = false;
  };
  view.oninput = preview;
  $("#tagCreate").onclick = () => {
    const set = {
      id: "n" + uid(),
      name: "标注 · " + table.name,
      source: table.key,
      targets: rows.map((r) => r.id),
      ...settings(),
    };
    modal.close();
    act(() => {
      (E.dataLabels ??= []).push(set);
      selected = ["N." + set.id];
      tab = "props";
      focusChar = -1;
    });
    cuePanel();
    locateInTree("N." + set.id);
  };
  preview();
  first.focus();
}
