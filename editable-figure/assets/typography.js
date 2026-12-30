// Shared by label collections, measurement and individual SVG text. Only
// inherit type, not placement, data bindings, marker opacity or symbol colour.
const faceKeys = ["font", "bold", "italic", "spacing", "halo"];
function textFace(v) {
  const face = {};
  for (const key of faceKeys) if (v[key] != null) face[key] = v[key];
  return face;
}
function typeControls(c, weight = "粗体") {
  return (
    c.choice("font", "字体", fonts, paper.font) +
    c.bool("bold", weight) +
    c.bool("italic", "斜体") +
    c.num("spacing", "字距", -5, 24, 0.1) +
    c.num("halo", "背景描边", 0, 20, 0.5)
  );
}
function resetTextFaces(ids) {
  const keys = [...faceKeys, "size", "color", "fitValue"];
  const changed = ids.filter((id) => rec.get(id)?.kind === "text" && keys.some((k) => E[id]?.[k] != null));
  if (!changed.length) return notify("文字已跟随上级样式。");
  act(() => {
    for (const id of changed) {
      for (const k of keys) delete E[id][k];
      if (!Object.keys(E[id]).length) delete E[id];
    }
  });
}
// Painted strokes extend half their width beyond the glyph. The regular
// annotation avoidance code accounts for its own margin separately.
function paintedMetrics(text, style) {
  const m = labelMetrics(text, style);
  const padding = (style.halo || 0) / 2;
  return { width: m.width + 2 * padding, up: m.up + padding, down: m.down + padding };
}

// Global commands change style sources, never freeze a generated label by
// creating an override on each tick or data row. Explicit exceptions stay local.
function steppedSize(value, delta) {
  return round(clamp(value + delta, 2, Math.max(100, value)));
}
function inheritedSize(o) {
  if (o.ownSize) return false;
  return !!(o.scope || o.spaceOwner || Number.isFinite(rec.get(o.owner)?.val.size));
}
function shiftTypography(delta) {
  const touched = new Set();
  const step = (id, v, k) => {
    if (!Number.isFinite(v[k])) return;
    const key = id + "/" + k;
    if (touched.has(key)) return;
    touched.add(key);
    put(id, { [k]: steppedSize(v[k], delta) });
  };
  // Include explicit styles on ticks and characters which are currently hidden.
  for (const [id, v] of Object.entries(E)) {
    if (!v || typeof v !== "object" || Array.isArray(v)) continue;
    step(id, v, "size");
    step(id, v, "titleSize");
    if (v.chars)
      for (const c of Object.values(v.chars))
        if (Number.isFinite(c.size)) c.size = steppedSize(c.size, delta);
  }
  const all = rec.get("K.text");
  if (all && E[all.id]?.size == null) {
    // A shift preserves differences between the initial layer styles. A later
    // absolute edit on the layer or whole mark kind still has precedence.
    const sizes = [...rec.values()]
      .filter((r) => r.scope === "layer" && r.mark === "text")
      .map((r) => markTextSize(r.spec.style?.size));
    if (sizes.some((n) => steppedSize(n, delta) !== n)) {
      const shift = (E[all.id]?.sizeShift || 0) + delta;
      if (shift) put(all.id, { sizeShift: shift });
      else if (E[all.id]) {
        delete E[all.id].sizeShift;
        if (!Object.keys(E[all.id]).length) delete E[all.id];
      }
    }
  }
  for (const o of rec.values()) {
    if (inheritedSize(o)) {
      if (o.scope === "layer" && o.mark === "text" && o.val.sizeOn) {
        const { sizeGain = 100, sizeLo, sizeHi } = o.val;
        if (sizeGain > 0 && Number.isFinite(sizeLo) && Number.isFinite(sizeHi)) {
          const diff = clamp((delta * 100) / sizeGain, 2 - sizeLo, 100 - sizeHi);
          if (diff) put(o.id, { sizeLo: sizeLo + diff, sizeHi: sizeHi + diff });
        }
      }
      continue;
    }
    step(o.id, o.val, "size");
    step(o.id, o.val, "titleSize");
  }
}
function uniformType() {
  // Clear the overrides which can inherit the page font. For an explicitly
  // authored font, an empty value tells SVG and the text measurer to use the page.
  for (const [id, v] of Object.entries(E))
    if (id !== "paper" && v && typeof v === "object" && Object.hasOwn(v, "font")) delete v.font;
  for (const o of rec.values()) {
    if (o.id === "paper" || o.scope === "item" || o.scope === "subset" || o.spaceOwner) continue;
    const own =
      o.spec?.style?.font ||
      o.definition?.style?.font ||
      (o.kind === "axis" ? o.def.font : o.vector ? o.def.font : null);
    if (own) put(o.id, { font: "" });
  }
}
function markTextSize(base = markDefs.text.style.size) {
  const delta = E["K.text"]?.sizeShift || 0;
  return delta ? steppedSize(base, delta) : base;
}
