// Match editable sources rather than rendered pixels. An inherited red point
// must keep inheriting its group. A value sampled from a ramp is never a stop.
const paletteFields = {
  color: "颜色",
  stroke: "描边",
  ink: "默认文字和轴线",
  dotColor: "点颜色",
  dotEdge: "点描边",
  errColor: "误差线",
  gridColor: "网格",
  borderColor: "边界",
  tickColor: "刻度",
  titleColor: "标题",
  labelColor: "标签",
  insideColor: "选区高亮",
  relatedColor: "跨层高亮",
  leaderColor: "引线",
  tipColor: "线端标记",
  missing: "缺失值",
  lo: "低值",
  hi: "高值",
  center: "中值",
  colorLo: "低值",
  colorHi: "高值",
};
function editableColors() {
  const entries = [],
    known = new Set();
  const add = (id, k, value, sub = null) => {
    if (typeof value !== "string" || !/^#[a-f0-9]{6}$/i.test(value)) return;
    const tag = id + "/" + k + "/" + (sub ?? "");
    if (known.has(tag)) return;
    known.add(tag);
    const name =
      (rec.get(id)?.name || id) +
      " · " +
      (k === "chars" ? "单字" : k === "colorStops" ? "色阶节点" : paletteFields[k]);
    entries.push({
      id,
      k,
      sub,
      value: value.toLowerCase(),
      name,
      ramp: k === "colorStops" || ["lo", "hi", "center", "colorLo", "colorHi"].includes(k),
      bg: id === "paper" && k === "color",
    });
  };
  for (const o of rec.values()) {
    const { id, kind, scope, val: v } = o;
    if ((scope && scope !== "layer") || ["point", "error", "bar", "cell", "bracket"].includes(kind)) continue;
    if (kind === "text" && (o.owner || o.spaceOwner) && !o.vector) continue;
    if (kind === "bundle" && !v.tint) continue;
    const parent = rec.get(o.owner);
    for (const k of Object.keys(paletteFields)) {
      if (v[k] == null) continue;
      if (
        k === "color" &&
        v.color === paper.ink &&
        ["text", "axis", "guide", "legend", "scale", "stats", "labels", "anno"].includes(kind) &&
        !o.vector &&
        !o.axisSpec?.style?.color &&
        id !== "sub"
      )
        continue;
      if (parent && parent.val[k] === v[k] && k !== "color") continue;
      if (scope === "layer") {
        if (E["K." + o.mark]?.[k] != null) continue;
        if (
          k === "color" &&
          (o.spec.encode.group || v.colorOn || (o.mark === "text" && !o.spec.style?.color))
        )
          continue;
      }
      add(id, k, v[k]);
    }
    if (kind === "scale" || scope === "layer")
      v.colorStops?.forEach((s, i) => add(id, "colorStops", s.color, i));
  }
  // Include all explicit styles, even for unseen points or hidden parent layers.
  // Never descend into the raw data, saved labels, expressions or identifiers.
  for (const [id, v] of Object.entries(E)) {
    if (!v || typeof v !== "object" || Array.isArray(v)) continue;
    for (const k of Object.keys(paletteFields)) add(id, k, v[k]);
    if (Array.isArray(v.colorStops)) v.colorStops.forEach((s, i) => add(id, "colorStops", s.color, i));
    if (v.chars) for (const [index, c] of Object.entries(v.chars)) add(id, "chars", c.color, index);
  }
  return entries;
}
function replaceColors(slots, next) {
  const writes = new Map();
  for (const { id, k, sub } of slots) {
    const values = writes.get(id) || {};
    if (sub == null) values[k] = next;
    else {
      values[k] ??= copy(E[id]?.[k] ?? rec.get(id)?.val[k]);
      values[k][sub].color = next;
    }
    writes.set(id, values);
  }
  for (const [id, q] of writes) put(id, q);
}
function paletteDialog(o) {
  const entries = editableColors(),
    colors = new Map();
  for (const s of entries) {
    if (s.bg) continue;
    const labels = colors.get(s.value) || [];
    labels.push(s.name);
    colors.set(s.value, labels);
  }
  const requested = safeColor(o?.val.color).toLowerCase();
  const start = colors.has(requested) ? requested : colors.keys().next().value || requested;
  const swatches = [...colors]
    .map(
      ([hex, names]) =>
        `<button class="inkChoice" data-swatch="${hex}" aria-label="${hex}" title="${esc(hex.toUpperCase() + "  " + names.slice(0, 5).join("、") + (names.length > 5 ? "…" : ""))}" style="--sample:${hex}"></button>`,
    )
    .join("");
  const control = (k, n) =>
    `<label>${n}<span><input id="${k}Color" type="color" value="${start}" aria-label="${n}"><input id="${k}Hex" type="text" maxlength="7" value="${start.toUpperCase()}" aria-label="${n} HEX" autocomplete="off" spellcheck="false"></span></label>`;
  popup(
    "替换本图中的相同颜色",
    '<div class="color-replace"><div class="inkChoices">' +
      swatches +
      "</div>" +
      '<div class="inkPair">' +
      control("old", "原色") +
      control("new", "新颜色") +
      "</div>" +
      '<div class="inkOptions"><label><input type="checkbox" id="replaceRamp" checked> 包含色阶节点</label>' +
      '<label><input type="checkbox" id="replaceBackground"> 包含纸张背景</label></div>' +
      '<div class="inkTarget" aria-live="polite"></div><small>只改当前图，包含隐藏对象。数据映射生成的中间色会随色阶变化。</small>' +
      button("swap", "应用到本图") +
      "</div>",
  );
  const input = (k) => $("#" + k + "Color"),
    field = (k) => $("#" + k + "Hex");
  const current = () =>
    entries.filter(
      (s) =>
        s.value === input("old").value &&
        (!s.bg || $("#replaceBackground").checked) &&
        (!s.ramp || $("#replaceRamp").checked),
    );
  const refresh = () => {
    const slots = current(),
      err = ["old", "new"].some((k) => field(k).getAttribute("aria-invalid") === "true");
    for (const el of $$(".inkChoice"))
      el.setAttribute("aria-pressed", el.dataset.swatch === input("old").value);
    $(".inkTarget").textContent = err
      ? "请填写六位十六进制颜色，例如 #3456AB。"
      : !slots.length
        ? "没有匹配的可编辑颜色。"
        : slots.length +
          " 处设置 · " +
          slots
            .slice(0, 4)
            .map((s) => s.name)
            .join("、") +
          (slots.length > 4 ? "…" : "");
    $('.color-replace [data-action="swap"]').disabled =
      err || !slots.length || input("new").value === input("old").value;
  };
  for (const k of ["old", "new"]) {
    input(k).oninput = () => {
      field(k).value = input(k).value.toUpperCase();
      field(k).removeAttribute("aria-invalid");
      refresh();
    };
    field(k).oninput = () => {
      const hex = field(k).value.trim().replace(/^#?/, "#");
      const ok = /^#[\da-f]{6}$/i.test(hex);
      field(k).setAttribute("aria-invalid", !ok);
      if (ok) input(k).value = hex;
      refresh();
    };
  }
  $(".inkChoices").onclick = (e) => {
    const b = e.target.closest("[data-swatch]");
    if (!b) return;
    input("old").value = b.dataset.swatch;
    input("old").oninput();
  };
  $("#replaceBackground").onchange = $("#replaceRamp").onchange = refresh;
  $('.color-replace [data-action="swap"]').onclick = () => {
    const next = input("new").value,
      slots = current();
    if (!slots.length || input("old").value === next) return;
    $("#modal").close();
    act(() => replaceColors(slots, next));
    notify("已替换 " + slots.length + " 处颜色设置");
  };
  refresh();
}
