// The inspector projects immutable input or the current computed table onto
// object IDs. Sorting and filtering only affect this dialog.
function recordTables() {
  const tables = [];
  function add(key, name, rows, object, source = "原始记录", layer = null, input = null) {
    const data = rows.map((value, index) => ({ id: object?.(value, index), index, value }));
    tables.push({ key, name, data, source, layer, input });
  }
  if (f.type === "layers") {
    const seen = new Set();
    for (const l of f.layers) {
      const rows = rec.get("L." + l.id).rows;
      const original = rows === f.data[l.data];
      add(
        "L." + l.id,
        l.name,
        rows,
        (r) => "M." + l.id + "." + r.id,
        (original ? "输入表" : "计算表") + " · " + l.data,
        l,
      );
      if (original) seen.add(l.data);
    }
    for (const [name, rows] of Object.entries(f.data)) {
      if (!seen.has(name)) add("T." + name, "原始表 · " + name, rows, null, "计算前输入");
    }
  } else if (f.type === "heat") {
    const groups = f.groups.flatMap((g) => Array(g.count).fill(g.name));
    add(
      "cells",
      "矩阵单元格",
      f.values.flatMap((row, i) =>
        row.map((value, j) => ({
          行名: f.rows[i],
          列名: f.cols[j],
          分组: groups[j],
          数值: value,
          行号: i + 1,
          列号: j + 1,
        })),
      ),
      (r) => "cell" + (r.行号 - 1) + "_" + (r.列号 - 1), "原始记录", null,
      {columns:["数值"], nullable:true,
        write:(model,r)=>{ model.values[r.行号-1][r.列号-1]=r.数值; }},
    );
  } else if (f.type === "bar") {
    const summaries = [],
      points = [];
    for (const g of f.groups)
      g.values.forEach((values, k) => {
        const base = { 组名: g.name, 类别: f.labels[k], 组ID: g.id, 类别序号: k + 1 };
        summaries.push({
          ...base,
          数量: values.length,
          均值: avg(values),
          标准差: values.length > 1 ? sd(values) : null,
        });
        values.forEach((v, i) => points.push({ ...base, 观测序号: i + 1, 数值: v }));
      });
    const bar = (r) => "g." + r.组ID + ".b" + (r.类别序号 - 1);
    add("summary", "柱形汇总", summaries, bar, "按输入观测计算");
    add("points", "原始观测", points, (r) => bar(r) + ".p" + (r.观测序号 - 1), "原始记录", null,
      {columns:["数值"], write:(_,r,groups)=>{ groups.get(r.组ID).values[r.类别序号-1][r.观测序号-1]=r.数值; }});
    if (f.tests?.length) add("tests", "统计标记", f.tests, (_, i) => "test" + i);
  } else if (f.type === "line" || f.type === "umap") {
    const rows = f.groups.flatMap((g) =>
      g.values.map(([x, y, a, b], k) => ({
        组名: g.name,
        序号: k + 1,
        X: x,
        Y: y,
        ...(a != null ? { 下限: a, 上限: b } : {}),
        组ID: g.id,
      })),
    );
    add("points", "数据点", rows, (r) => "g." + r.组ID + ".p" + (r.序号 - 1), "原始记录", null,
      {columns:["X","Y","下限","上限"].filter(k=>k in rows[0]), write:(_,r,groups)=>{
        if ("下限" in r && !(r.下限<=r.Y && r.Y<=r.上限))
          throw Error("记录 "+r.id+" 的 Y 值不在上下限内。");
        groups.get(r.组ID).values[r.序号-1]="下限" in r ? [r.X,r.Y,r.下限,r.上限] : [r.X,r.Y];
      }});
  } else if (f.type === "vector") {
    add("objects", "矢量对象", f.shapes, (r) => r.id, "初始对象");
  }
  if (E.additions?.length) add("added", "图上新增对象", E.additions, (r) => r.id, "新增时的记录");
  return tables;
}
const recordValue = (v) => (v == null ? "" : typeof v === "object" ? JSON.stringify(v) : String(v));
function openRecords(labels = false, editingSet = null) {
  const tables = recordTables();
  const last = rec.get(selected.at(-1));
  const owner = last?.kind === "region" ? last : rec.get(last?.owner);
  const focus = new Set(selected);
  if (last?.kind === "bundle") for (const id of last.val.members) focus.add(id);
  const labelLayer = last?.kind === "dataLabels" ? last : owner?.kind === "dataLabels" ? owner : null;
  if (labelLayer)
    for (const id of last.tagTarget ? [last.tagTarget] : labelLayer.definition.targets) focus.add(id);
  const key = labelLayer
    ? labelLayer.definition.source
    : owner?.kind === "region"
      ? "L." + owner.region.layer
      : last?.spec
        ? "L." + last.spec.id
        : null;
  const current =
    tables.find((t) => t.key === key) || tables.find((t) => t.data.some((r) => focus.has(r.id))) || tables[0];
  const opt = (value, text) => '<option value="' + esc(value) + '">' + esc(text) + "</option>";
  const inputTools=!labels && canImportTable()
    ? '<div class="record-input">'+button("importTable","导入新表","data")+(f.layers?dataReviewEntry():"")+'</div>':"";
  const buttons =
    button("source", "下载原始数据", "data") +
    (regionDefs().length ? button("regionDownload", "下载选区与成员") : "") +
    (f.transforms?.length ? button("derived", "下载参数与结果") : "");
  const tools = tables.length
    ? `<div id="records">
    <div class="record-tools"><select id="recordTable" aria-label="数据表">${tables.map((t) => opt(t.key, t.name + " · " + t.data.length)).join("")}</select>
    <select id="recordScope" aria-label="记录范围"></select>
    <input type="search" id="recordFind" aria-label="在当前表查找" placeholder="搜任意字段或对象 ID"></div>
    <div class="record-info"><span id="recordSource"></span><span id="recordCount" aria-live="polite"></span></div>
    <div class="record-scroll"><table aria-label="绘图记录"><thead></thead><tbody></tbody></table></div>
    <section id="recordMore" hidden><button id="recordHide">收起</button><pre></pre></section>
    <div class="record-pages"><button id="recordMatches">勾选匹配项</button><button id="recordClear">清空勾选</button>
      <span class="spacer"></span><button id="recordPrev">上一页</button><span id="recordPage"></span><button id="recordNext">下一页</button></div>
    <div class="record-final"><span id="recordNote"></span><button id="recordJson">下载勾选记录</button><button id="recordLabel">按字段标注</button><button class="primary" id="recordApply">在图中选择</button></div></div>`
    : "";
  popup(
    editingSet ? "调整标注范围 · " + editingSet.name : "绘图数据 · " + f.name,
    `${inputTools}<div class="record-origin">${f.synthetic ? "<b>模拟数据</b>" : ""}${esc((f.synthetic ? f.source?.replace(/^模拟数据[，。]?仅用于编辑试调[。.]?/, "") : f.source) || "数据来自此文件。")}</div>${tools}<div class="record-downloads">${buttons}</div>`,
  );
  if (!tables.length) return;
  const root = $("#records"),
    find = $("#recordFind"),
    scope = $("#recordScope"),
    scroll = root.querySelector(".record-scroll");
  const title = root.querySelector("thead"),
    body = root.querySelector("tbody");
  const pageSize = 50;
  const remembered = new Map();
  let table, cols, matched, page, sort, direction, basket, ranges;
  function available(r) {
    if (!r.id) return false;
    if (f.type === "umap" && table.key === "points") return !rec.get("g." + r.value.组ID)?.val.hide;
    return rec.has(r.id);
  }
  function switchTable(t) {
    table = t;
    $("#recordTable").value = table.key;
    $("#recordSource").textContent = t.source;
    page = 0;
    sort = -1;
    direction = 1;
    find.value = "";
    cols = [...new Set(t.data.flatMap((r) => Object.keys(r.value)))];
    const init = t.data.filter((r) => focus.has(r.id));
    if (!remembered.has(t.key)) remembered.set(t.key, new Set(init));
    basket = remembered.get(t.key);
    ranges = new Map([["all", t.data]]);
    let menu = opt("all", "全部记录");
    if (init.length) {
      ranges.set("focus", init);
      menu += opt("focus", "当前对象 · " + init.length);
    }
    for (const r of regionDefs()) {
      if (r.layer !== t.layer?.id) continue;
      const selection = rec.get("R." + r.id),
        ids = new Set(selection.members);
      ranges.set(
        selection.id,
        t.data.filter((row) => ids.has(row.value.id)),
      );
      menu += opt(selection.id, selection.name + " · " + ids.size);
    }
    scope.innerHTML = menu;
    scope.value = editingSet ? "all" : ranges.has(owner?.id) ? owner.id : init.length > 0 ? "focus" : "all";
    refresh();
  }
  function refresh() {
    const query = find.value.trim().toLocaleLowerCase();
    matched = ranges
      .get(scope.value)
      .filter(
        (r) =>
          !query ||
          r.id?.toLowerCase().includes(query) ||
          Object.values(r.value).some((x) => recordValue(x).toLocaleLowerCase().includes(query)),
      );
    if (sort >= 0) {
      const key = cols[sort];
      const collator = new Intl.Collator("zh-CN", { numeric: true });
      matched.sort((a, b) => {
        const x = a.value[key],
          y = b.value[key];
        if (x == null || y == null) return +(x == null) - +(y == null);
        return (
          direction *
          (typeof x === "number" && typeof y === "number"
            ? x - y
            : collator.compare(recordValue(x), recordValue(y)))
        );
      });
    }
    page = 0;
    showPage();
  }
  function pageRows() {
    return matched.slice(page * pageSize, (page + 1) * pageSize);
  }
  function statusRows() {
    const n = basket.size,
      enabled = [...basket].filter(available).length;
    const all = pageRows(),
      checked = all.filter((r) => basket.has(r)).length;
    $("#checkPage").checked = !!checked && checked === all.length;
    $("#checkPage").indeterminate = checked > 0 && checked < all.length;
    $("#checkPage").disabled = !all.length;
    $("#recordApply").disabled = !enabled || n !== enabled;
    $("#recordLabel").disabled =
      !enabled ||
      n !== enabled ||
      table.layer?.mark === "text" ||
      table.key === "tests" ||
      (["objects", "added"].includes(table.key) && ![...basket].every((r) => visualTarget(r.id)));
    $("#recordApply").textContent = editingSet
      ? "更新标注 · " + enabled + " 项"
      : enabled
        ? "在图中选择 " + enabled + " 项"
        : "在图中选择";
    $("#recordJson").disabled = $("#recordClear").disabled = !n;
    $("#recordMatches").disabled = !matched.length;
    const hidden = n - matched.reduce((a, r) => a + Number(basket.has(r)), 0);
    $("#recordCount").textContent =
      "找到 " +
      matched.length +
      " / " +
      table.data.length +
      " 条　已勾选 " +
      n +
      (hidden ? "（含范围外 " + hidden + " 条）" : "");
    $("#recordNote").textContent =
      n && n !== enabled
        ? "有 " + (n - enabled) + " 条没有独立图元或上级已隐藏，可下载记录。"
        : "原始数据只读。排序和查找不会改变画布。";
    for (const row of body.querySelectorAll("[data-row]")) {
      const marked = basket.has(table.data[+row.dataset.row]);
      row.classList.toggle("checked", marked);
      row.querySelector("input").checked = marked;
    }
  }
  function cell(v, j) {
    const text = v === null ? "空值" : recordValue(v);
    const title = text.length > 74 ? text.slice(0, 72) + "…" : text;
    return (
      '<td class="' +
      (typeof v === "number" ? "num" : "") +
      '"><button data-cell="' +
      j +
      '" title="' +
      esc(title) +
      '">' +
      esc(title) +
      "</button></td>"
    );
  }
  function showPage() {
    $("#recordMore").hidden = true;
    title.innerHTML =
      '<tr><th><input id="checkPage" aria-label="勾选本页" type="checkbox"></th><th>图中定位</th>' +
      cols
        .map(
          (k, i) =>
            '<th aria-sort="' +
            (sort === i ? (direction > 0 ? "ascending" : "descending") : "none") +
            '">' +
            '<button data-sort="' +
            i +
            '" title="按 ' +
            esc(k) +
            ' 排序">' +
            esc(k) +
            "<span>" +
            (sort === i ? (direction > 0 ? "↑" : "↓") : "↕") +
            "</span></button></th>",
        )
        .join("") +
      "</tr>";
    body.innerHTML =
      pageRows()
        .map((r) => {
          const num = r.index + 1;
          const locate = available(r)
            ? '<button data-locate="' + r.index + '" title="' + esc(r.id) + '">定位</button>'
            : '<span title="当前没有独立图元">—</span>';
          return (
            '<tr data-row="' +
            r.index +
            '"><td><input aria-label="勾选第 ' +
            num +
            ' 行" type="checkbox"></td><td>' +
            locate +
            "</td>" +
            cols.map((k, j) => cell(Object.hasOwn(r.value, k) ? r.value[k] : undefined, j)).join("") +
            "</tr>"
          );
        })
        .join("") ||
      '<tr><td class="empty" colspan="' +
        (cols.length + 2) +
        '">没有匹配的记录。可以切换范围或修改搜索词。</td></tr>';
    const pages = Math.max(1, Math.ceil(matched.length / pageSize));
    $("#recordPage").textContent = page + 1 + " / " + pages;
    $("#recordPrev").disabled = page === 0;
    $("#recordNext").disabled = page + 1 >= pages;
    scroll.scrollTop = 0;
    statusRows();
  }
  function activate(rows) {
    const ids = rows.map((r) => r.id);
    for (const id of ids) loadPoint(id);
    $("#modal").close();
    $("main").classList.remove("noright");
    if (ids.length === 1) pick(ids[0]);
    else applySelection(ids);
    if (ids.length) locateInTree(ids.at(-1));
  }
  $("#recordTable").onchange = (e) => switchTable(tables.find((t) => t.key === e.target.value));
  scope.onchange = find.oninput = refresh;
  $("#recordPrev").onclick = () => {
    page--;
    showPage();
  };
  $("#recordNext").onclick = () => {
    page++;
    showPage();
  };
  $("#recordClear").onclick = () => {
    basket.clear();
    statusRows();
  };
  $("#recordMatches").onclick = () => {
    matched.forEach((r) => basket.add(r));
    statusRows();
  };
  $("#recordHide").onclick = () => {
    $("#recordMore").hidden = true;
  };
  $("#recordApply").onclick = () => {
    if (!editingSet) return activate([...basket]);
    const def = editingSet.definition;
    const targets = [...basket].map((r) => r.id);
    $("#modal").close();
    act(() => {
      def.targets = targets;
      selected = [editingSet.id];
    });
  };
  $("#recordLabel").onclick = () => buildDataLabels(table, [...basket]);
  $("#recordJson").onclick = () =>
    download(
      f.name + "_records.json",
      serialize({
        figure: f.name,
        synthetic: !!f.synthetic,
        source: f.source ?? "",
        table: table.name,
        layer: table.layer?.id ?? null,
        description: table.source,
        records: [...basket].map((r) => ({ row: r.index + 1, object: r.id ?? null, value: r.value })),
      }),
      "application/json",
    );
  title.onchange = (e) => {
    const mark = e.target.checked;
    for (const row of pageRows())
      if (mark) basket.add(row);
      else basket.delete(row);
    statusRows();
  };
  title.onclick = (e) => {
    const el = e.target.closest("[data-sort]");
    if (!el) return;
    const j = +el.dataset.sort;
    if (sort !== j) {
      sort = j;
      direction = 1;
    } else if (direction === 1) direction = -1;
    else sort = -1;
    refresh();
  };
  body.onchange = (e) => {
    const row = table.data[+e.target.closest("tr").dataset.row];
    if (e.target.checked) basket.add(row);
    else basket.delete(row);
    statusRows();
  };
  body.onclick = (e) => {
    const el = e.target.closest("button");
    if (!el) return;
    const r = table.data[+el.closest("tr").dataset.row];
    if (el.hasAttribute("data-locate")) return activate([r]);
    const field = cols[+el.dataset.cell];
    $("#recordMore").hidden = false;
    $("#recordMore pre").textContent =
      (r.id || "第 " + (r.index + 1) + " 条") + "  /  " + field + "　" + recordValue(r.value[field]);
  };
  if (editingSet) {
    $("#recordTable").disabled = true;
    $("#recordLabel").hidden = true;
  }
  switchTable(current);
  if (labels && !$("#recordLabel").disabled) $("#recordLabel").click();
}
