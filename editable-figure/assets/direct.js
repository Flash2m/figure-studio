// Small, contextual additions to the normal controls. Reuse real fields so
// searching, pinning, keyboard entry and undo all address the same property.
function directContext(o) {
  if (!o) return;
  const el=document.createElement("div");
  el.className="directContext";
  const bits=[];
  if (fitsToBox(o.val))
    bits.push(stretchesText(o.val) ? "文字填满文字框。调占宽和占高可改变字形尺寸。" :
      "文字等比适配，宽高先达到上限的一边决定字号。可切换为按字号排版。");
  originHints(o,bits);
  if (["series","group"].includes(o.kind)) {
    if (f.type === "bar" && !o.val.dots) bits.push("散点已关闭，开启「显示散点」后可查看点半径和点形。");
    if (f.type === "umap" && !o.val.labels) bits.push("开启「分群标签」可查看文字样式。");
  }
  if (o.kind === "matrix" && !o.val.nums)
    bits.push("开启「显示数值」后才能看到数值字号、精度和文字颜色。");
  if (o.kind === "grid" && o.val.hide)
    bits.push("网格线已关闭，开启后显示下方样式。");
  if (o.kind === "guide" && o.val.hide)
    bits.push("图例已隐藏，关闭「隐藏图例」后可查看效果。");
  if (o.kind==="axis" && o.val.hide)
    bits.push("此轴已隐藏。轴长和范围仍影响数据，显示坐标轴后可调整刻度外观。");
  if (o.kind==="region" && rectangleRegion(o)) {
    const peers=brushPeers(o);
    if (peers.length) bits.push('<div id="peerResults" aria-live="polite">'+peerResults(o)+'</div>');
    if (o.val.lock) bits.push("范围已锁定，可在下方解除。");
  }
  if (o.spec?.space) {
    const ref=spaceRef(o.spec);
    if (rec.has(ref)) bits.push('<button data-pick="'+esc(ref)+'">坐标布局 · '+esc(rec.get(ref).name)+' ↗</button>');
  }
  if (o.scope === "subset" || o.scope === "layer" && o.sizeMaster) {
    for (const [key, {sources}] of scopeMappings(o)) {
      const [source] = sources;
      if (source !== o) bits.push(mappingLink(source, key, "整层" + channels[key].label + "映射"));
    }
  }
  if (o.scope==="item" && o.mark!=="text") {
    if (o.node) {
      const peers=[o.id], edges=rec.get("paper").motion?.get(o.id)||[];
      for (const r of rec.values()) if (r.refs?.includes(o.id) && r.val.follow!==false) peers.push(r.id);
      const label=o.val.lock?"已锁定位置":edges.length?"受约束的节点":"可拖动节点";
      bits.push(peers.length===1?label:label+' · <button data-peek-ids="'+esc(JSON.stringify(peers))+
        '" data-direct-section="'+(edges.length?"连边几何约束":"节点位置与大小")+'">'+(peers.length-1)+' 项跟随'+
        (edges.length?"，"+edges.length+" 条连边有约束":"")+' ↗</button>');
    } else if (o.parentNode && o.refs?.length===1 && o.val.follow!==false) {
      const parent=rec.get(o.refs[0]);
      if (parent) bits.push('跟随 <button data-pick="'+esc(parent.id)+'" data-peek-ids="'+esc(JSON.stringify(o.refs))+'">'+
        esc(parent.spec?.name || parent.name)+' ↗</button>');
    } else if (o.mark==="point" && !o.move) bits.push("位置由数据决定");
  }
  if (!bits.length) return;
  el.innerHTML=bits.join(" · ");
  return el;
}
function peerResults(o) {
  return brushPeers(o).map(t=>'<button data-pick="'+esc(t.id)+'" data-peek-ids="'+esc(JSON.stringify([o.id,t.id]))+'">'+
    esc(t.name)+" · "+t.summary.n+" / "+t.summary.total+(t.val.lock?" · 已锁定":"")+' ↗</button>').join(" ");
}
function updateBrushQuick(o) {
  if ($("#peerResults")) $("#peerResults").innerHTML=peerResults(o);
}
function edgeControls(pane,box,o) {
  for (const [k,[i,j,title]] of Object.entries(brushDimensions)) {
    const input=box.querySelector('[data-prop="vertex'+i+'_'+j+'"]');
    if (!input) continue;
    input.disabled=!!o.val.lock;
    const toggle=pane.querySelector('[data-prop="share_'+k+'"]');
    if (!toggle) continue;
    const edges=brushMembers(o.region.id,k), active=edges.filter(id=>id!==o.region.id).map(id=>rec.get("R."+id)).filter(Boolean);
    const list=active.map(v=>v.name).join("、");
    const brief=active.map(v=>{
      const [first,...rest]=v.name.split(/\s+/);
      return rest.length && o.name.endsWith(" "+rest.join(" ")) && first!==o.name.split(/\s+/)[0] ? first:v.name;
    }).join("、");
    const wrap=document.createElement("div");
    wrap.className="edgeQuick";
    const edge=input.closest(".row"), share=toggle.closest(".row");
    const show=share.querySelector("span");
    show.dataset.linked=list?"与 "+brief+" 共享":"仅本框";
    share.title=list?"关闭后仅改本框的 "+title:"开启后同步 "+title+" 到 "+brushPeers(o).map(t=>t.name).join("、");
    share.classList.add("edgeSwitch");
    edge.before(wrap);wrap.append(edge,share);
    wrap.dataset.peekIds=JSON.stringify(edges.map(id=>"R."+id));
  }
}
function decorateKind(pane,o) {
  for (const row of pane.querySelectorAll(".row")) {
    const el = row.querySelector("[data-prop]");
    if (el?.dataset.target !== o.id || !o.mixed.has(el.dataset.prop)) continue;
    row.classList.add("mixed");
    const entry = row.querySelector("input[type=number], .hex");
    if (entry) {
      entry.value = "";
      entry.placeholder = "多种值";
    } else if (el.tagName === "SELECT" && !el.selectedOptions[0]?.disabled) {
      const opt = new Option("多种值","__mixed__",true,true);
      opt.disabled = true;
      el.prepend(opt);
      el.value = opt.value;
    } else if (el.type === "checkbox") {
      el.indeterminate = true;
      row.querySelector("span").append(" · 多种值");
    }
  }
}
function mappingLink(layer, key, title) {
  return '<button data-map-go="'+esc(layer.id)+'" data-map-key="'+key+'">'+esc(title)+' ↗</button>';
}
function mappingHints(box, o) {
  if (o.scope !== "kind" && o.scope !== "layer") return;
  for (const [key, {all, sources}] of scopeMappings(o)) {
    const row = (target, prop) => box.querySelector('[data-target="'+CSS.escape(target.id)+'"][data-prop="'+prop+'"]')?.closest(".row");
    if (!all) row(o, channels[key].prop)?.insertAdjacentHTML("afterend",
      '<small class="mappedField">仅用于未映射'+channels[key].label+'的图层</small>');
    for (const source of sources) {
      const last = channelQuickKeys(key).map(prop => row(source, prop)).filter(Boolean).at(-1);
      if (!last) continue;
      const name = o.scope === "kind" ? source.name+" · " : "";
      const field = source.spec.encode[key].field;
      const range = key === "radius" ? '<span data-radius-range="'+esc(source.id)+'"></span>' : "";
      last.insertAdjacentHTML("afterend", '<small class="mappedField"><span>'+esc(name+field)+range+
        '</span>'+mappingLink(source, key, "调映射")+'</small>');
    }
  }
}
function connectQuickRows(pane,box,o) {
  mappingHints(box,o);
  if (rectangleRegion(o)) edgeControls(pane,box,o);
  for (const row of box.querySelectorAll(".row")) {
    const input=row.querySelector("[data-target][data-prop]");
    if (!input || input.dataset.target!==o.id) continue;
    const key=input.dataset.prop;
    if (input.disabled) continue;
    if (o.kind==="legend" && (key==="itemSpace" || key==="gap")) {
      const m=o.spacing;
      if (!m || m.count<2) input.closest(".row").querySelectorAll("input").forEach(e=>e.disabled=true);
      const note=!m || m.count<2?"至少显示两个项目才能调间距。":
        key==="gap"?(o.val.heldLegend?.gap===o.val.gap?"保留原排布。改间距后统一相邻符号的起点距离。":"手动设置相邻符号的起点距离，过小可能重叠。"):
        m.stacked && !o.val.vertical?"每行一项，改行间留白可调整纵向间距。":
        (o.val.itemSpace!=null?'自动换行，保留指定净距。<button data-action="resetLegendSpace">恢复自动</button>':
          m.max==null?"每行一个项目，可调行间留白。":'当前净距 '+m.space+(m.max>m.space?"–"+m.max:"")+' px，拖动可统一留白。');
      row.insertAdjacentHTML("afterend",'<small class="mappedField">'+note+'</small>');
    }
    if (key==="stroke" || key==="color" && (o.mark==="rule" || o.mark==="path" && !o.val.closed)) {
      const w=o.val.border != null && o.val.thick == null ? "border" : "thick";
      if ((key!=="stroke" || !["path","rule"].includes(o.mark) || o.val.closed) && !o.mixed?.has(w) && o.val[w]===0 && box.querySelector('[data-prop="'+w+'"]'))
        row.insertAdjacentHTML("afterend",'<small class="mappedField">'+(key==="stroke"?"描边":"线条")+'宽度为 0，已隐藏<button data-enable-edge="'+esc(o.id)+'" data-width-key="'+w+'">设为 1 px</button></small>');
    }
    const map=mappedField(o,key);
    if (map) {
      const hint=document.createElement("small");
      hint.className="mappedField";
      const override=Object.hasOwn(E[o.id]||{},key);
      const cover=key==="color" && !override && colourDriver(o)!=="mapping";
      const title=override?(key==="text"&&o.rawValue!=null?"手动覆盖，数字已固定":"手动覆盖"):cover?"当前颜色另有来源":"跟随数据";
      hint.classList.toggle("notice-warn",override||cover);
      hint.innerHTML='<span>'+title+' · '+esc(map)+'</span>';
      if (override) hint.innerHTML+=resetTag(o,key,"恢复跟随");
      else if (key==="text"&&o.rawValue!=null&&!o.val.bindText)
        hint.innerHTML+='<button data-direct-section="numberAffixes">加单位 ↗</button><span class="numberWarning">直接改内容会固定数字</span>';
      else if (key!=="text" && !cover && o.spec) {
        const channel=key==="point"?"radius":key;
        hint.innerHTML+=mappingLink(rec.get("L."+o.spec.id),channel,"调映射");
      }
      row.after(hint);
    }
  }
  attachExceptions(box,o);
  connectVisibility(box,o);
  updateQuickStates(box,o);
}
function mappedField(o,key) {
  if (o.kind==="cell" && key==="color") return "色阶";
  if (o.scope!=="item" || !o.spec) return "";
  if (key==="text") return o.spec.encode.text?.field || (typeof o.spec.encode.text==="string" ? o.spec.encode.text : "");
  const k=key==="point"?"radius":key, enc=o.spec.encode[k];
  if (enc && channels[k] && rec.get("L."+o.spec.id)?.val[k+"On"] && Number.isFinite(o.dataRow?.[enc.field]))
    return channels[k].label+" ← "+enc.field;
  return "";
}
function resetTag(o,key,label,setting) {
  const name=setting?"恢复"+setting:"恢复"+(overrideNames[key]||({dx:"水平偏移",dy:"垂直偏移",text:"内容",border:"描边宽度"})[key]||key)+"跟随";
  return '<button class="clearOne" data-clear-prop="'+esc(key)+'" data-clear-target="'+esc(o.id)+'" title="'+esc(name)+'" aria-label="'+esc(name)+'">'+(label||ic("reset"))+'</button>';
}
function updateQuickStates(box=$("#fields .quickRows"),o=panelObject()) {
  if (!box || !o || selected.length>1) return;
  for (const row of box.querySelectorAll(".row")) {
    const el=row.querySelector("[data-target][data-prop]");
    if (!el || row.querySelector(".clearOne")) continue;
    const k=el.dataset.prop;
    const source=rec.get(el.dataset.target);
    if (source?.scope==="layer" && Object.hasOwn(E[source.id]||{},k) &&
        boundChannels(source.spec).some(key=>channelQuickKeys(key).includes(k))) {
      const title = row.querySelector("span");
      title?.insertAdjacentHTML("afterend",resetTag(source,k,"",title.textContent));
      continue;
    }
    if (el.dataset.target!==o.id) continue;
    if (mappedField(o,k)) continue;
    if (Object.hasOwn(E[o.id]||{},k) && (overrideNames[k] || ["dx","dy","text","border"].includes(k)))
      row.querySelector("span")?.insertAdjacentHTML("afterend",resetTag(o,k));
  }
}
function restoreOne(b) {
  const id=b.dataset.clearTarget,key=b.dataset.clearProp,o=rec.get(id);
  if (!o || !E[id] || !Object.hasOwn(E[id],key)) return;
  if (o.scope==="layer" && !validChannelChange(o,key,o.def[key]))
    return notify("当前映射范围与原值冲突，请先调整另一端。");
  act(()=>{
    delete E[id][key];
    if (key==="angle" && o.def.orient==="autoX" && E[id].orient==="fixed") delete E[id].orient;
    if (key==="angle" && (o.hor || ["anno","cols"].includes(id))) delete E[id].autoAngle;
    if (key==="text") {delete E[id].chars;focusChar=-1;}
    if (!Object.keys(E[id]).length) delete E[id];
  });
  cuePanel(key,id);
}
