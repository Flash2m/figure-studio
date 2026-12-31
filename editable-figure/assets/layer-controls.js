// Scope selection and style controls are based on mark capabilities, not chart names.
let copiedStyle = null;
const layerPick = (id, label, active = false) =>
  `<button class="${active ? "active" : ""}" data-pick="${id}">${esc(label)}</button>`;
function layerBrowser() {
  const list = orderedLayers()
    .map((spec) => {
      const id = "L." + spec.id,
        obj = rec.get(id);
      return `<div class="entry"><button data-pick="${id}"><span>${esc(spec.name)}</span><small>${markDefs[spec.mark].name} · ${obj.rows.length}</small></button><button title="显隐图层" data-hide="${id}">${ic(obj.val.hide ? "hide" : "eye")}</button></div>`;
    })
    .join("");
  const kinds = [...rec.values()]
    .filter((r) => r.scope === "kind")
    .map((r) => layerPick(r.id, r.name + (r.val.hide ? " · 隐藏" : "")))
    .join("");
  return (
    filterButton() +
    spaceList() +
    regionList() +
    transformPanels() +
    section(
      "数据图层",
      `<div class="layerList">${list}</div><div class="kindList">${kinds}</div><small>${f.layers.some((l) => l.layout?.node) ? "拖动节点可带动连线和标签。按 Shift 多选，方向键微调。" : "点图中元素可单独修改，或切换到同组、整层、全图同类。"}</small>`,
    )
  );
}
function scopeNav(o,origin) {
  const links=[];
  const item=origin?.scope==="item" && origin.mark===o.mark &&
    [origin.id,origin.subset,"L."+origin.spec.id,"K."+origin.mark].includes(o.id) ? origin : o;
  if (item.scope==="item") links.push([item.id,"单个"]);
  if (item.subset || item.scope==="subset")
    links.push([item.subset || item.id,"同组","当前图层中的同组对象"]);
  if (item.spec) links.push(["L."+item.spec.id,"整层",item.spec.name]);
  links.push(["K."+item.mark,"全部"+markDefs[item.mark].name,"所有图层中的同类对象"]);
  return links.length>1?scopeButtons(links,o.id):"";
}
function layerMembers(o) {
  const list = [...rec.values()].filter(
    (r) => r.spec === o.spec && r.scope === "item" && (!o.groupId || o.groupId === r.groupId),
  );
  const groups = [...rec.values()].filter(
    (r) => r.spec === o.spec && r.scope === "subset" && o.scope === "layer",
  );
  const options = (list.length>3000 ? list.slice(0,160) : list)
    .map((r) => `<option value="${r.id}">${r.val.hide || r.blocked ? "[隐藏] " : ""}${esc(r.name)}</option>`)
    .join("");
  return section(
    "组与单项 · " + list.length,
    (groups.length
      ? '<div class="kindList">' +
        groups.map((r) => layerPick(r.id, rec.get(r.groupId).name + (r.val.hide ? " · 隐藏" : ""))).join("") +
        "</div>"
      : "") +
      (list.length>3000?'<input type="search" placeholder="输入名称或 ID，搜索全部记录" aria-label="搜索当前图层" data-search-member="'+esc(o.id)+'"><small data-member-count>显示前 160 项，可按 ID 搜索全部 '+list.length+' 项。</small>':"")+
      '<select aria-label="选择单个元素" data-member><option value="">按名称选择，含已隐藏项</option>' +
      options +
      "</select>",
  );
}
function frameAnchorPanel(o) {
  const {encode} = o.spec;
  let fields = marginChoices(rec.values()).some(e=>e.o===o) ? button("layerMargins","轴外排版") : "";
  for (const ch of positionChannels(o)) {
    if (encode[ch]?.frame == null) continue;
    const {frame, offset = 0} = encode[ch];
    const extent = Math.max(4000, Math.abs(offset));
    fields += controls(o.id, o.val).num(frameOffsetKey(ch),
      ch.toUpperCase() + " " + round(frame*100) + "% 偏移 px", -extent, extent, "any", offset, false);
  }
  return fields ? section("贴边定位", fields +
    "<small>相对当前分区，X 从左到右、Y 从下到上。偏移正值向右、向下，调整轴长时保留间距。区外内容需关闭图层裁剪。</small>",false) : "";
}
function markControls(o) {
  const { val: v, scope, mark, id, spec } = o;
  const { size, angle, color, opacity, thick, marker, dash, bool, num, choice } = controls(id, v);
  const single = scope === "item",
    layer = scope === "layer";
  let out =
    (selected.length <= 1 ? filterButton() : "") +
    layoutPanel(o) + motionPanel(o) +
    (mark === "path" ? vertexPanel(o) : "") +
    ownerPanel(o) +
    (mark === "text" ? constraintPanel(o) : "") +
    (layer ? layerRollup(o) + frameAnchorPanel(o) + axisBindingPanel(o) + regionList(spec) + transformPanels(spec.data) : "");
  if (single) out += (selected.length<=1 ? rowPicker([o.id]) : "") + bundleTools(o);
  if (scope === "kind") {
    const items = orderedLayers()
      .filter((l) => l.mark === mark)
      .map((l) => layerPick("L." + l.id, l.name))
      .join("");
    out += section("适用图层", '<div class="kindList">' + items + "</div>");
  }
  if (o.groupId)
    out +=
      '<div class="kindList cross">' +
      layerPick(o.groupId, "所有同组对象 · " + rec.get(o.groupId).name) +
      "</div>";
  const sources = o.layers || [o];
  const bindings = scopeMappings(o);
  const auto = (k) => bindings.get(k)?.all;
  const scales = scope === "kind" ? kindMappingPanels(bindings) : mappingPanels(o);
  out += overridePanel(o);
  if (scales) out += scales;
  let fields = "";
  if (mark === "text" && single) {
    fields = opacity() + bool("avoid", "自动避让");
  } else {
    if (!auto("color")) fields += color("color", mark === "rule" ? "线条颜色" : "颜色");
    if (mark === "point") {
      if (!auto("radius")) fields += num("point", "点半径", 0, radiusLimit(v.point), 0.1);
      if (single && spec?.layout) fields += '<small id="radiusReadout">'+radiusReadout(o)+'</small>';
      fields += marker() + color("stroke", "点描边") + (auto("thick") ? "" : thick());
    }
    if (mark === "rule") {
      const bothMarked = [v.startMark,v.endMark].every(m => m && m !== "none");
      fields += (auto("thick") ? "" : thick()) + dash() +
        (bothMarked ? "<small>两端已有标记，移除任一端的标记后可调端帽长度。</small>" :
          num("cap", "端帽长度", 0, 55, 0.5));
    }
    if (mark === "path" || mark === "rect") {
      if (mark === "rect") {
        const polar = sources.every(s => s.axes?.X.space?.kind === "polar");
        fields += rectPanel(controls(id,v),v,polar) + spanOptions(o);
      } else if (sources.some(s => !s.spec.layout?.node && !s.axes.X.space && s.spec.encode.x != null)) {
        fields += num("span", "相对宽度 %", 1, 250, .5, 100);
      }
      if (mark === "path") fields += bool("closed", "闭合路径") + dash();
      if (mark === "rect" || v.closed || o.mixed?.has("closed")) fields += bool("noFill", "无填充") + color("stroke", "描边");
      if (!auto("thick")) fields += thick();
    }
    if (mark === "text")
      fields +=
        (auto("size") || fitsToBox(v) ? "" : size()) +
        typeControls({ choice, bool, num }) +
        (stretchesText(v) ? "" : choice("align", "对齐", [
          ["start", "左对齐"],
          ["middle", "居中"],
          ["end", "右对齐"],
        ])) +
        (auto("angle") ? "" : angle()) +
        bool("avoid", "自动避让") +
        (layer && !spec.space && !spec.layout ? bool("spreadLabels","同行标题横向避让")+
          "<small>同层水平居中的文字挤在一起时向两侧让开。单项锁定或手调位置后保留该行。</small>" : "") +
        bool("leader", "移动时引线") +
        num("dx", "水平偏移", -500, 500, 0.5, 0, false) +
        num("dy", "垂直偏移", -500, 500, 0.5, 0, false);
    if (["point", "rect"].includes(mark) && !spec?.layout?.node && !(mark === "rect" && v.sizeGuard) && !auto("angle")) fields += angle();
    if (mark === "point" && v.marker === "circle" && !o.mixed?.has("marker") && !auto("angle") && !spec?.layout?.node)
      fields += "<small>圆形旋转后外观相同。改用方形、三角或菱形可查看角度。</small>";
    if (!auto("opacity")) fields += opacity();
  }
  fields += hideControl(o, "隐藏" + (single ? "此项" : scope === "kind" ? "此类" : layer ? "此层" : "此组"));
  if (layer) fields += bool("clip", "裁剪至绘图区");
  fields += hitChoice(o);
  if (bindings.size || (single && boundChannels(spec).some(k => rec.get("L." + spec.id).val[k + "On"])))
    fields += "<small>数值映射优先于批量样式。单项覆盖会改变该项与图例的对应关系，点恢复可重新关联。</small>";
  else if (!single) fields += "<small>范围更小的手动设置优先。点对应对象的恢复按钮可让它重新跟随。</small>";
  out += section(single ? "单项设置" : "统一样式", fields);
  if (mark === "rule" || (mark === "path" && !v.closed)) out += endpointPanel(o);
  if (mark === "rule") out += vectorPanel(o, auto);
  if (mark === "text") out += boxPanel(o) + directionPanel(o) + avoidancePanel(o);
  if (single && mark === "text") return out+notePanel(o);
  if (layer) out += stackPanel(o)+channelCreator(o);
  if (layer || scope === "subset") out += layerMembers(o);
  if (layer)
    out += section(
      "图层顺序",
      '<div class="twobtn">' + button("layerFront", "置于顶层") + button("layerBack", "置于底层") + "</div>",
    );
  return out;
}
function layerAction(a, o) {
  if (!o) return;
  if (a === "layerFront" || a === "layerBack") {
    const id = o.spec.id,
      order = orderedLayers()
        .map((l) => l.id)
        .filter((i) => i !== id);
    return act(() => {
      E.layerOrder = a === "layerFront" ? [...order, id] : [id, ...order];
    });
  }
}

function filterMembers(input) {
  const o=rec.get(input.dataset.searchMember), word=input.value.trim().toLowerCase();
  if (!o) return;
  let hits=0;
  const matches=[];
  for (const r of rec.values()){
    if (r.spec!==o.spec || r.scope!=="item" || (o.groupId && o.groupId!==r.groupId)) continue;
    if (word&&!r.name.toLowerCase().includes(word)&&!r.id.toLowerCase().includes(word)) continue;
    hits++;
    if (matches.length<160) matches.push(r);
    else if (r.dataRow?.id.toLowerCase()===word||r.id.toLowerCase()===word) matches[0]=r;
  }
  const parent=input.parentElement;
  parent.querySelector("[data-member-count]").textContent="匹配 "+hits+" 项，显示 "+matches.length+" 项";
  parent.querySelector("[data-member]").innerHTML='<option value="">按名称选择，含已隐藏项</option>'+
    matches.map(r=>`<option value="${r.id}">${r.val.hide||r.blocked?"[隐藏] ":""}${esc(r.name)} · ${esc(r.dataRow.id)}</option>`).join("");
}
