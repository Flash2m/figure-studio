// A permutation maps source ordinals to presentation slots. IDs, data tables,
// field mappings, statistical comparisons and manual edits stay on source rows.
function orderedIndices(count, order) {
  const base = Array.from({ length: count }, (_, i) => i);
  return Array.isArray(order) &&
    order.length === count &&
    new Set(order).size === count &&
    order.every((i) => Number.isInteger(i) && i >= 0 && i < count)
    ? order.slice()
    : base;
}
function slotIndex(order) {
  const positions = [];
  order.forEach((i, k) => (positions[i] = k));
  return positions;
}
function projectedSlot(x, slots, bias = 0) {
  // For intervals sharing an exact boundary, retain the owner on the side
  // pointed to by the opposite endpoint.
  const i = Math.floor(x + 0.5 + (bias < 0 ? -1e-9 : 0));
  return i >= 0 && i < slots.length ? slots[i] + (x - i) : x;
}
function heatOrder() {
  const groups = orderedIndices(f.groups.length, E.anno?.categoryOrder);
  const memberships = f.groups.flatMap((g, k) => Array(g.count).fill(k));
  const columns = orderedIndices(f.cols.length, E.cols?.categoryOrder);
  const byGroup = f.groups.map(() => []);
  for (const c of columns) byGroup[memberships[c]].push(c);
  return {
    groupIds: groups,
    columnIds: groups.flatMap((k) => byGroup[k]),
    byGroup,
    rowIds: orderedIndices(f.rows.length, E.rows?.categoryOrder),
  };
}
function hasRegionAxis(token) {
  if (f.type !== "layers") return false;
  return regionDefs().some((r) => {
    const layer = f.layers.find((l) => l.id === r.layer);
    return layer && ["x", "y"].some((d) => axisFor(layer, d) === token);
  });
}
function orderConflict(layer) {
  return ["x", "y"].some((k) => rec.get(axisRef(axisFor(layer, k)))?.customOrder);
}
function orderEntry(o) {
  let caption;
  if (o.cat && o.categories?.length > 1) {
    if (hasRegionAxis(o.token))
      return "<small>该轴关联数据选区。可整体反向，任意重排会把连续选区拆开。</small>";
    caption = "调整类别顺序";
  } else if (o.id === "rows" && f.rows?.length > 1) caption = "调整行顺序";
  else if (o.id === "cols" && f.cols?.length > 1) caption = "调整组内列顺序";
  else if (o.id === "anno" && f.groups?.length > 1) caption = "调整分组顺序";
  else if (o.id === "series" && f.groups?.length > 1)
    caption = f.type === "bar" ? "调整组内柱子顺序" : "调整系列顺序";
  else return "";
  return (
    button("orderCategories", caption + (o.val.categoryOrder?.some((i, k) => i !== k) ? " · 已调整" : "")) +
    (o.discrete && o.val.breaks?.length ? button("orderBlocks", "移动整段类别") : "")
  );
}
function sortFields(o, n) {
  const fields = [];
  if (o.kind === "axis" && f.type === "bar") {
    for (const g of f.groups) fields.push({ name: g.name + " · 均值", values: g.values.map(avg) });
    return fields;
  }
  if (o.kind !== "axis" || f.type !== "layers") return fields;
  for (const l of f.layers) {
    if (l.space || axisFor(l, o.key) !== o.token) continue;
    const rows = rec.get("L." + l.id).rows;
    if (rows.length !== n) continue;
    const enc = l.encode,
      key = enc[o.key],
      end = enc[o.key + "2"];
    if (key == null || key?.frame != null || end?.frame != null) continue;
    const positions = rows.map((row) =>
      end == null ? field(row, key) : (field(row, key) + field(row, end)) / 2,
    );
    if (
      positions.some(
        (x) => !Number.isFinite(x) || x < -0.0001 || x > n - 1 + 0.0001 || Math.abs(x - Math.round(x)) > 1e-6,
      )
    )
      continue;
    const ordinals = positions.map(Math.round);
    if (new Set(ordinals).size !== n) continue;
    const byRank = slotIndex(ordinals);
    for (const field of Object.keys(rows[0])) {
      if (field === key || field === end || field === "id" || !rows.every((r) => Number.isFinite(r[field])))
        continue;
      fields.push({ name: l.name + " · " + field, values: byRank.map((i) => rows[i][field]) });
    }
  }
  return fields;
}
function editOrder(o, whole = false) {
  const { id, val: v } = o;
  const axis = o.kind === "axis";
  if (axis && hasRegionAxis(o.token)) return notify("该轴有连续选区，可改用反向。");
  const columns = id === "cols";
  const group = id === "anno" || id === "series";
  const vertical = axis && !o.hor;
  const flip = axis && vertical !== !!v.reverse;
  const initial = axis ? o.categories : group ? f.groups.map((g) => g.name) : f[id];
  const n = initial.length;
  let labels = initial.map((label, i) => {
    const item = axis
      ? id + ".t" + i
      : group
        ? (id === "anno" ? "ga." : "legend.g.") + f.groups[i].id
        : (columns ? "c" : "r") + i;
    return String(E[item]?.text ?? label);
  });
  const ord = orderedIndices(n, v.categoryOrder);
  const previous = ord.slice();
  const cuts = axis ? [0, ...(v.breaks || []).slice().sort((a, b) => a - b), n] : [0, n];
  const blocks = cuts.slice(1).map((stop, i) => ord.slice(cuts[i], stop));
  const segmented = !whole && cuts.length > 2;
  if (whole)
    labels = blocks.map((items) => {
      const names = flip ? [...items].reverse() : items;
      return (
        labels[names[0]] +
        (names.length > 1 ? " … " + labels[names.at(-1)] : "") +
        " · " +
        names.length +
        " 项"
      );
    });
  const heat = columns ? heatOrder() : null;
  const source = whole ? blocks.map((_, i) => i) : ord;
  const all = columns ? heat.byGroup.map((arr) => arr.slice()) : [flip ? source.reverse() : source];
  const limits = flip ? cuts.map((c) => n - c).reverse() : cuts;
  const groupAt = (k) => limits.findIndex((limit) => limit > k) - 1;
  let part = columns ? (heat.groupIds.find((k) => all[k].length > 1) ?? heat.groupIds[0]) : 0;
  let list = all[part],
    activeIndex = 0,
    dragging = null;
  const fields = [{ name: "名称", values: labels }, ...(whole ? [] : sortFields(o, n))];
  if (id === "rows" || columns) {
    const options = columns ? f.rows : f.cols;
    options.forEach((value, i) =>
      fields.push({
        name: (columns ? "行" : "列") + " · " + value,
        values: initial.map((_, j) => (columns ? f.values[i][j] : f.values[j][i])),
      }),
    );
  }
  const option = (i, label) => '<option value="' + i + '">' + esc(label) + "</option>";
  const title = whole
    ? o.name + " · 整段顺序"
    : axis
      ? o.name + " · 类别顺序"
      : columns
        ? "热图 · 组内列顺序"
        : id === "rows"
          ? "热图 · 行顺序"
          : id === "anno"
            ? "热图 · 分组顺序"
            : "系列顺序";
  const info = whole
    ? "每一段由当前分组断点确定。移动后更新断点，段内顺序保留。"
    : columns
      ? "分组保持连续。去「分组注释条」可移动整组。"
      : id === "series"
        ? f.type === "bar"
          ? "各类别内的柱、散点、组间比较和图例随系列一起移动。"
          : "调整绘制顺序和图例，后面的系列会绘制在上层。"
        : axis && f.type === "layers"
          ? "共享此轴的图层一起移动。跨类别的线仍按原记录相连。"
          : "标签和样式跟随原始记录。";
  popup(
    title,
    `<div id="ordering">
    <p>${info}</p>
    ${columns ? '<label class="orderGroup">当前分组<select id="orderGroup" aria-label="当前分组">' + heat.groupIds.map((i) => option(i, f.groups[i].name)).join("") + "</select></label>" : ""}
    ${segmented ? '<label class="orderGroup">范围<select id="orderScope" aria-label="排序范围"><option value="inside">各段内部 · 保留分组</option><option value="all">全部类别 · 保留断点位置</option><option value="remove">全部类别 · 去掉分组间距</option></select></label>' : ""}
    <div class="orderSort"><select id="orderKey" aria-label="排序依据">${fields.map((a, i) => option(i, a.name)).join("")}</select>
      <button id="orderAsc">升序</button><button id="orderDesc">降序</button></div>
    <div class="orderIntro"><small>${vertical || id === "rows" ? "从上到下" : "按显示顺序"} · 拖动条目或用箭头调整</small>
      <button id="orderOriginal">原始顺序</button><button id="orderReverse">倒序</button></div>
    <div class="orderList" id="orderList"></div>
    <div class="orderMove"><span>移到第</span><input type="number" min="1" step="1" id="orderIndex" aria-label="目标序号">
      <span>项</span><button id="orderJump">移动</button><span class="spacer"></span><span id="orderNote"></span></div>
    <div class="twobtn">${button("close", "取消")}<button class="primary" id="orderApply">应用顺序</button></div>
    </div>`,
  );
  const holder = $("#orderList"),
    move = $("#orderIndex"),
    sort = $("#orderKey");
  const within = () => segmented && $("#orderScope").value === "inside";
  function show(focus = true) {
    const option = fields[+sort.value];
    holder.innerHTML = list
      .map((i, k) => {
        const value = option.values[i];
        return `<div draggable="true" data-order="${k}" class="${k === activeIndex ? "chosen" : ""} ${segmented && k && limits.includes(k) ? "orderBreak" : ""}">
        <span aria-hidden="true">⠿</span><button class="orderName" title="${esc(labels[i])}"><small>${k + 1}</small><span>${esc(labels[i])}</span></button>
        ${+sort.value ? '<span class="orderVal" title="' + esc(value) + '">' + esc(value == null ? "—" : +value.toPrecision(6)) + "</span>" : ""}
        <button data-move="-1" aria-label="上移一位" ${!k || (within() && limits.includes(k)) ? "disabled" : ""}>↑</button>
        <button data-move="1" aria-label="下移一位" ${k === list.length - 1 || (within() && limits.includes(k + 1)) ? "disabled" : ""}>↓</button></div>`;
      })
      .join("");
    move.max = list.length;
    move.value = activeIndex + 1;
    $("#orderNote").textContent = "共 " + list.length + " 项";
    const current = holder.children[activeIndex];
    if (focus && current) {
      const { top, bottom } = current.getBoundingClientRect(),
        b = holder.getBoundingClientRect();
      if (top < b.top) holder.scrollTop += top - b.top - 2;
      else if (bottom > b.bottom) holder.scrollTop += bottom - b.bottom + 2;
    }
  }
  function moveTo(from, to) {
    if (!Number.isInteger(to) || to < 0 || to >= list.length) return;
    if (within() && groupAt(to) !== groupAt(from)) {
      $("#orderNote").textContent = "请在同一段内移动";
      return;
    }
    const [item] = list.splice(from, 1);
    list.splice(to, 0, item);
    activeIndex = to;
    show();
  }
  holder.onclick = (e) => {
    const el = e.target.closest("[data-order]");
    if (!el) return;
    const i = +el.dataset.order,
      arrow = e.target.closest("[data-move]");
    if (arrow) moveTo(i, i + Number(arrow.dataset.move));
    else {
      activeIndex = i;
      show();
    }
  };
  holder.ondragstart = (e) => {
    const row = e.target.closest("[data-order]");
    if (!row) return;
    dragging = +row.dataset.order;
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", String(dragging));
  };
  holder.ondragover = (e) => {
    if (dragging == null) return;
    e.preventDefault();
    const row = e.target.closest("[data-order]");
    holder.querySelector(".landing")?.classList.remove("landing");
    if (row) row.classList.add("landing");
  };
  holder.ondragend = () => {
    dragging = null;
    holder.querySelector(".landing")?.classList.remove("landing");
  };
  holder.ondrop = (e) => {
    const row = e.target.closest("[data-order]");
    e.preventDefault();
    if (row && dragging != null) moveTo(dragging, +row.dataset.order);
    dragging = null;
  };
  function reorder(fn) {
    const current = list[activeIndex];
    if (within()) {
      for (let j = 0; j < limits.length - 1; j++) {
        const temp = list.slice(limits[j], limits[j + 1]);
        fn(temp);
        list.splice(limits[j], temp.length, ...temp);
      }
    } else fn(list);
    activeIndex = list.indexOf(current);
    show(false);
    holder.scrollTop = 0;
  }
  function arrange(direction) {
    const values = fields[+sort.value].values;
    const collator = new Intl.Collator("zh-CN", { numeric: true });
    reorder((items) =>
      items.sort((a, b) => {
        const x = values[a],
          y = values[b];
        if (x == null || y == null) return +(x == null) - +(y == null);
        return (
          direction *
          (typeof x === "number" && typeof y === "number" ? x - y : collator.compare(String(x), String(y)))
        );
      }),
    );
  }
  $("#orderAsc").onclick = () => arrange(1);
  $("#orderDesc").onclick = () => arrange(-1);
  $("#orderReverse").onclick = () => reorder((items) => items.reverse());
  $("#orderOriginal").onclick = () =>
    reorder((items) =>
      items.sort((a, b) => (whole ? (flip ? -1 : 1) * (blocks[a][0] - blocks[b][0]) : flip ? b - a : a - b)),
    );
  $("#orderJump").onclick = () => {
    if (move.value && move.reportValidity()) moveTo(activeIndex, +move.value - 1);
  };
  move.onkeydown = (e) => {
    if (e.key === "Enter") $("#orderJump").click();
  };
  sort.onchange = () => show(false);
  if (segmented)
    $("#orderScope").onchange = () => {
      list.splice(0, list.length, ...(flip ? [...previous].reverse() : previous));
      activeIndex = 0;
      show();
    };
  if (columns) {
    $("#orderGroup").value = part;
    $("#orderGroup").onchange = (e) => {
      part = +e.target.value;
      list = all[part];
      activeIndex = 0;
      show();
    };
  }
  $("#orderApply").onclick = () => {
    const indexes = columns ? all.flat() : flip ? list.slice().reverse() : list;
    const next = whole ? indexes.flatMap((i) => blocks[i]) : indexes;
    const remove = segmented && $("#orderScope").value === "remove";
    $("#modal").close();
    if (!remove && !next.some((k, i) => k !== previous[i])) return;
    act(() => {
      if (whole) {
        let position = 0;
        put(id, { breaks: indexes.slice(0, -1).map((i) => (position += blocks[i].length)) });
      } else if (remove) put(id, { breaks: [] });
      if (next.every((k, i) => k === i) && !o.def?.categoryOrder) {
        if (E[id]) delete E[id].categoryOrder;
      } else put(id, { categoryOrder: next.slice() });
    });
  };
  show();
}
