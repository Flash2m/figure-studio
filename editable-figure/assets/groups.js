// Group hierarchy controls population-wide visibility; bundles are named
// selections of individual objects, orthogonal to groups and layer membership.
function registerDataGroups() {
  const all = (f.groups || []).map((g) => {
    const id = "g." + g.id;
    register(
      id,
      E[id]?.name || g.name,
      "dataGroup",
      {
        name: g.name,
        color: g.color,
        opacity: 1,
        parent: g.parent || "",
        cascade: g.cascade !== false,
        inheritVisibility: g.inheritVisibility !== false,
        inheritOpacity: g.inheritOpacity !== false,
        carryHide: g.carryHide ?? false,
      },
      { children: [], ancestors: [], token: g.id, manualColor:E[id]?.color!=null },
    );
    return rec.get(id);
  });
  for (const g of all) {
    const p = g.val.parent && rec.get("g." + g.val.parent);
    if (p) p.children.push(g.id);
  }
  for (const g of all) {
    const seen = new Set([g.id]);
    let item = g,
      visible = true,
      alpha = true;
    g.alpha = g.val.opacity;
    while (item.val.parent) {
      const p = rec.get("g." + item.val.parent);
      if (!p || seen.has(p.id)) break;
      seen.add(p.id);
      g.ancestors.push(p.id);
      visible = visible && item.val.inheritVisibility && p.val.cascade;
      alpha = alpha && item.val.inheritOpacity && p.val.cascade;
      if (visible && p.val.hide) g.hiddenBy ??= p.id;
      if (alpha) g.alpha *= p.val.opacity;
      item = p;
    }
    g.blocked = !!g.hiddenBy;
    g.swatches = new Set();
  }
  return all.map((g) => ({
    ...g.val,
    id: g.id,
    name: g.name,
    hide: g.val.hide || g.blocked,
    swatches: g.swatches,
  }));
}
function allowedParent(o, p) {
  return !p || (p.id !== o.id && !p.ancestors.includes(o.id));
}
function dataGroupPanel(o) {
  const { id, val: v } = o;
  const c = controls(id, v);
  const list = [...rec.values()].filter((r) => r.groupId === id && r.scope === "subset");
  const choices = (f.groups || []).map((g) => rec.get("g." + g.id)).filter((p) => allowedParent(o, p));
  const family = o.hiddenBy
    ? '<div class="follow-note">当前随「' +
      esc(rec.get(o.hiddenBy).name) +
      "」隐藏。关闭跟随显隐可单独显示。</div>"
    : "";
  const children = o.children.map((i) => layerPick(i, rec.get(i).name)).join("");
  const link = v.parent ? layerPick("g." + v.parent, "上级 · " + rec.get("g." + v.parent).name) : "";
  return (
    section(
      "跨图层分组",
      c.str("name", "分组名称") +
        c.color("color", "组颜色") +
        c.opacity() +
        c.bool("hide", "隐藏此组") +
        (o.hasBundles ? c.bool("carryHide", "同时隐藏同集合成员") +
          "<small>包括同集合的文字、底色和其他图元。独立显隐的成员除外。</small>" : "") +
        family +
        slotLinks(list) +
        '<div class="kindList">' +
        list.map((r) => layerPick(r.id, r.spec.name)).join("") +
        "</div><small>选择图层，只调整其中的这一组。数值颜色映射独立控制。</small>",
    ) +
    section(
      "分组层级",
      c.choice("parent", "归入上级", [["", "无上级"], ...choices.map((p) => [p.token, esc(p.name)])]) +
        (v.parent
          ? c.bool("inheritVisibility", "跟随上级显隐") +
            c.bool("inheritOpacity", "叠加上级透明度") +
            '<div class="kindList">' +
            link +
            "</div>"
          : "") +
        (children ? c.bool("cascade", "联动下级分组") + '<div class="kindList">' + children + "</div>" : "") +
        "<small>上下级保留各自的颜色与显隐状态。隐藏父组再恢复，不会打开原本已隐藏的下级。</small>",
    )
  );
}
const getMemberships = (id) => rec.get("paper")?.membership?.get(id) || [];
function activeBundle(id) {
  if (E[id]?.solo) return null;
  const sets = getMemberships(id);
  return sets.find((b) => b.val.syncHide && b.val.hide) || sets.find((b) => b.val.syncHide);
}
function bundleEffects(id, checkSlots = true) {
  const sets = getMemberships(id);
  let alpha = 1,
    tint,
    hiddenBy;
  for (const b of sets) {
    if (!E[id]?.solo && (b.val.hide || b.blockedBy)) hiddenBy ??= b.blockedBy || b.id;
    alpha *= b.val.opacity;
    if (b.val.tint) tint = b.val.color;
  }
  hiddenBy ??= rec.get("paper")?.ownerCauses?.get(id);
  if (checkSlots && rec.get("paper")?.collapsedMarks?.has(id)) hiddenBy ??= "plot";
  return { alpha, tint, hiddenBy };
}
function registerBundles(tables = {}) {
  const index = new Map(),
    membership = new Map();
  rec.get("paper").membership = membership;
  function add(b) {
    const item = { ...b, members: new Set(b.members || []) };
    index.set(b.id, item);
    return item;
  }
  for (const b of [...(f.bundles || []), ...(E.addedBundles || [])]) add(b);
  for (const l of f.layers || []) {
    if (!l.encode.bundle) continue;
    for (const row of tables[l.data]) {
      const key = row[l.encode.bundle];
      if (key == null || key === "") continue;
      const b = index.get(key) || add({ id: key, name: String(key) });
      b.members.add("M." + l.id + "." + row.id);
    }
  }
  const sets = [];
  for (const b of index.values()) {
    const id = "B." + b.id;
    const v = register(
      id,
      E[id]?.name || b.name,
      "bundle",
      {
        name: b.name,
        members: [...b.members],
        syncHide: b.syncHide ?? false,
        color: "#4958cc",
        opacity: 1,
        tint: false,
        ...paintDefaults(id),
        hide: false,
      },
      { tree: false, token: b.id, userBundle: E.addedBundles?.some((r) => r.id === b.id) },
    );
    const o = rec.get(id);
    o.info = v.members.length + " 个成员";
    sets.push(o);
    for (const key of v.members) {
      if (!membership.has(key)) membership.set(key, []);
      membership.get(key).push(o);
    }
  }
  rec.get("paper").bundles = sets;
  if (sets.length) for (const layer of f.layers || []) {
    if (!layer.encode.group) continue;
    for (const row of tables[layer.data]) {
      const bundles = membership.get("M." + layer.id + "." + row.id);
      if (!bundles?.length) continue;
      const group = rec.get("g." + field(row,layer.encode.group));
      if (!group) continue;
      group.hasBundles = true;
      if (group.val.carryHide && (group.val.hide || group.blocked))
        for (const b of bundles) b.blockedBy ??= group.id;
    }
  }
}
function knownBundles() {
  return rec.get("paper")?.bundles || [];
}
function canBundle(o) {
  return o?.scope === "item" || !!o?.vector;
}
function objectTitle(o) {
  return (o?.spec ? o.spec.name + " · " : "") + (o?.name || "未显示");
}
function bundleOverview() {
  const list = knownBundles();
  if (!list.length) return "";
  const rows = list
    .map(
      (o) =>
        '<div class="entry"><button data-pick="' +
        o.id +
        '"><span>' +
        esc(o.name) +
        "</span><small>" +
        o.val.members.length +
        ' 项</small></button><button data-hide="' +
        o.id +
        '" aria-label="显隐集合">' +
        ic(o.val.hide ? "hide" : "eye") +
        "</button></div>",
    )
    .join("");
  return section(
    "跨层集合 · " + list.length,
    '<div class="layerList bundle-list">' +
      rows +
      "</div><small>集合按对象 ID 关联图层。Shift 多选数据项或绘制的对象，可新建集合。</small>",
    true,
    "bundleList",
  );
}
// Resolve exactly one hop. An annotation shared by two sets should never
// cause the second set's unrelated records to be included transitively.
function companions(ids) {
  const source = new Set(ids),
    links = new Set(),
    result = new Set();
  for (const id of source) {
    for (const b of getMemberships(id)) {
      if (links.has(b.id)) continue;
      links.add(b.id);
      for (const next of b.val.members) if (!source.has(next)) result.add(next);
    }
  }
  return [...result];
}
// Row identity includes the table. Same protein names and equal IDs from
// another table must not lead to accidental cross-edits.
function rowCompanions(ids) {
  const start=new Set(ids), rows=new Map(), result=[];
  for (const id of start) {
    const o=rec.get(id);
    if (!o?.spec || !o.dataRow || o.scope!=="item") continue;
    if (!rows.has(o.spec.data)) rows.set(o.spec.data,new Set());
    rows.get(o.spec.data).add(o.dataRow.id);
  }
  for (const l of f.layers||[]) for (const key of rows.get(l.data)||[]) {
    const id="M."+l.id+"."+key;
    if (!start.has(id) && rec.has(id)) result.push(id);
  }
  return result;
}
function rowPicker(ids) {
  const other=rowCompanions(ids);
  if (!other.length) return "";
  const groups=new Map();
  for (const id of other) {
    const k=rec.get(id).spec.id;
    groups.set(k,(groups.get(k)||0)+1);
  }
  const opts=[["","同表同行 · 跨层选取…"],["+","保留当前并加选 "+other.length+" 项"],["*","仅选其余同行对象 · "+other.length]];
  for (const [k,total] of groups) {
    const name=rec.get("L."+k).name+" · "+total;
    opts.push(["+"+k,"加选「"+name+"」"],["@"+k,"仅选「"+name+"」"]);
  }
  return '<div class="row-pick"><select data-row-pick="'+(ids.length===1?esc(ids[0]):"")+
    '" aria-label="同表同行跨层选取">'+opts.map(([v,name])=>'<option value="'+esc(v)+'">'+esc(name)+'</option>').join("")+
    '</select><small>按数据表和行 ID 匹配，包含隐藏项。名称相同的其他行保持独立。</small></div>';
}
function jumpRows(el) {
  if (!el.value) return;
  const ids=el.dataset.rowPick?[el.dataset.rowPick]:selected;
  const layer=el.value.slice(1);
  const targets=rowCompanions(ids).filter(id=>!layer || rec.get(id).spec.id===layer);
  applySelection(el.value.startsWith("+")?[...ids,...targets]:targets);
}
function relatedPicker(ids) {
  const targets = companions(ids).filter((id) => rec.has(id));
  if (!targets.length) return "";
  const groups = new Map();
  for (const id of targets) {
    const layer = rec.get(id).spec?.id || "";
    groups.set(layer, 1 + (groups.get(layer) || 0));
  }
  let choices =
    '<option value="">转到关联对象…</option>' +
    '<option value="+">保留当前并加选 ' +
    targets.length +
    " 项</option>";
  if (groups.size > 1) choices += '<option value="*">仅选全部关联项 · ' + targets.length + "</option>";
  for (const [key, n] of groups) {
    const label = key ? rec.get("L." + key).name : "其他对象";
    choices += '<option value="@' + key + '">仅选「' + esc(label) + "」 · " + n + "</option>";
  }
  const scope = ids.length > 1 ? "" : ids[0];
  return '<select data-related-pick="' + esc(scope) + '" aria-label="转到关联对象">' + choices + "</select>";
}
function jumpRelated(el) {
  const start = el.dataset.relatedPick;
  const ids = start ? [start] : selected;
  const targets = companions(ids).filter((id) => rec.has(id));
  const mode = el.value;
  if (!mode) return;
  applySelection(
    mode === "+"
      ? [...ids, ...targets]
      : mode === "*"
        ? targets
        : targets.filter((id) => (rec.get(id).spec?.id || "") === mode.slice(1)),
  );
}
function bundleTools(o) {
  if (!canBundle(o)) return "";
  const list = getMemberships(o.id);
  if (!list.length) return "";
  const links = list
    .map(
      (b) =>
        '<div class="bundle-row">' +
        layerPick(b.id, b.name + (b.val.hide ? " · 已隐藏" : "")) +
        '<button data-bundle-pick="' +
        b.id +
        '">全选 ' +
        b.val.members.length +
        " 项</button></div>",
    )
    .join("");
  const c = controls(o.id, o.val);
  return section(
    "所属集合",
    links +
      relatedPicker([o.id]) +
      c.bool("solo", "仅此项独立显隐") +
      (activeBundle(o.id)
        ? "<small>此项的显隐操作会联动「" + esc(activeBundle(o.id).name) + "」。可切到独立显隐。</small>"
        : ""),
  );
}
function hideControl(o, title) {
  const b = activeBundle(o.id);
  const state = b ? { hide: b.val.hide || o.val.hide } : o.val;
  return controls(o.id, state).bool("hide", b ? "隐藏关联集合" : title);
}
function bundleMultiPanel() {
  const ids = selected.filter((i) => canBundle(rec.get(i)));
  if (ids.length < 2) return "";
  const list = knownBundles().filter((b) => ids.some((i) => !b.val.members.includes(i)));
  const join = list.length
    ? '<select data-join aria-label="加入现有集合"><option value="">加入现有集合…</option>' +
      list.map((b) => '<option value="' + b.id + '">' + esc(b.name) + "</option>").join("") +
      "</select>"
    : "";
  return (
    '<div class="bundle-multi">' +
    button("bundleCreate", "用所选 " + ids.length + " 项新建集合") +
    join +
    relatedPicker(ids) + rowPicker(ids) +
    "</div>"
  );
}
function bundlePanel(o) {
  const c = controls(o.id, o.val);
  const rows = o.val.members
    .map((id) => {
      const member = rec.get(id);
      const title = member ? objectTitle(member) : id + " · 暂无数据";
      return (
        '<div class="entry">' +
        layerPick(id, title) +
        '<button title="移出集合" aria-label="移出集合" data-detach="' +
        id +
        '">×</button></div>'
      );
    })
    .join("");
  return (
    section(
      "跨层集合",
      c.str("name", "集合名称") +
        c.bool("hide", "隐藏整个集合") +
        c.bool("syncHide", "单项操作联动显隐") +
        "<small>开启后，从任一联动成员操作显隐，全部关联成员同步变化。已独立的成员保留自己的状态。</small>" +
        bundlePaintPanel(o) +
        c.opacity() +
        "<small>透明度与成员原设置相乘。集合颜色不会覆盖单项改色。</small>" +
        button("bundleSelect", "全选成员 · " + o.val.members.length),
    ) +
    section(
      "成员与范围",
      '<div class="layerList bundle-list">' +
        rows +
        "</div>" +
        "<small>点名称调整单项，× 仅解除关联。可用 Shift 多选其他数据项后加入本集合。</small>" +
        (o.userBundle ? button("bundleDelete", "解散集合，保留所有对象") : ""),
    )
  );
}
function selectBundle(id) {
  const o = rec.get(id);
  if (!o) return;
  const ids = o.val.members.filter((i) => rec.has(i));
  if (!ids.length) return notify("暂无可选成员");
  applySelection(ids);
}
function joinSelection(id) {
  const bundle = rec.get(id);
  if (!bundle) return;
  act(() => {
    const ids = selected.filter((s) => canBundle(rec.get(s)));
    put(id, { members: [...new Set([...bundle.val.members, ...ids])] });
    selected = [id];
    tab = "props";
  }, false);
  render(false);
  cuePanel();
}
function excludeMember(bundle, id) {
  if (bundle?.kind !== "bundle") return;
  put(bundle.id, { members: bundle.val.members.filter((m) => m !== id) });
}
function bundleAction(a, o) {
  if (a === "bundleCreate") {
    const members = selected.filter((s) => canBundle(rec.get(s)));
    if (members.length < 2) return;
    const id = "s" + uid();
    act(() => {
      (E.addedBundles ??= []).push({
        id,
        name: "集合 " + (knownBundles().length + 1),
        members,
        syncHide: false,
      });
      selected = ["B." + id];
      tab = "props";
    }, false);
    render(false);
    cuePanel("name");
    return;
  }
  if (o?.kind !== "bundle") return;
  if (a === "bundleSelect") return selectBundle(o.id);
  if (a === "bundleDelete" && o.userBundle)
    return act(() => {
      E.addedBundles = E.addedBundles.filter((r) => r.id !== o.token);
      delete E[o.id];
      selected = [];
    });
}
function toggleVisibility(id, hide) {
  const o = rec.get(id);
  if (!o) return false;
  if (o.kind === "grid") put(o.axis, { grid: !hide });
  else if (o.kind === "dataGroup" && o.hiddenBy && !hide) put(id, { inheritVisibility: false, hide: false });
  else {
    const bundle = activeBundle(id);
    if (bundle) {
      put(bundle.id, { hide });
      if (!hide && o.val.hide) put(id, { hide: false });
    } else put(id, { hide });
  }
  return true;
}
