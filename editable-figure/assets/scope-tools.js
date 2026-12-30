// Selection membership and colour inheritance are different. Resolve the latter
// in the same order as rowAppearance, regionPaint and register, even when the
// actual colour strings happen to be identical.
function groupMembers(o,origin) {
  if (!o) return [];
  if (o.scope==="item") return [o];
  if (o.kind==="bundle") return o.val.members.map(id=>rec.get(id)).filter(Boolean);
  if (o.scope || o.kind==="dataGroup") {
    const out=[];
    for (const m of rec.values()) {
      if (m.scope!=="item") continue;
      if (o.kind==="dataGroup" ? m.groupId===o.id :
          o.scope==="subset" ? m.subset===o.id :
          o.scope==="layer" ? m.spec===o.spec : m.mark===o.mark) out.push(m);
    }
    return out;
  }
  if (!origin || !["point","bar","error","band"].includes(origin.kind)) return [];
  if (o===origin) return [o];
  if (f.type==="umap") {
    const out=[];
    for (const g of f.groups) {
      const owner="g."+g.id;
      if (o.id!=="series" && owner!==o.id || rec.get(owner)?.val.hide) continue;
      for (let i=0;i<g.values.length;i++) {
        const id=owner+".p"+i;
        if (!E[id]?.hide) out.push({id,owner,kind:"point"});
      }
    }
    return out;
  }
  return [...rec.values()].filter(m=>m.kind===origin.kind && (o.id==="series" || m.owner===o.id));
}
function colourDriver(m,request="",edits=E) {
  if (edits[m.id]?.color!=null || request===m.id) return m.id;
  if (m.colorHighlight)
    return m.colorHighlight.regionOwner || [...rec.values()].find(r=>r.val===m.colorHighlight)?.id || "highlight";
  const sets=getMemberships(m.id);
  if (sets.length) {
    const role=objectPaintRole(m);
    for (let i=sets.length-1;i>=0;i--) {
      const {id,val}=sets[i];
      if (val.tint && (!role.mapped || val.paintValues) &&
          (role.text?val.paintText:role.line?val.paintLine:val.paintFill)) return id;
    }
  }
  if (m.tone || m.kind==="cell") return "mapping";
  if (!m.spec) return m.owner;
  const lid="L."+m.spec.id, kid="K."+m.mark;
  for (const id of [m.subset,m.groupId,lid,kid])
    if (id && (edits[id]?.color!=null || id===request)) return id;
  return m.groupId || lid;
}
function driverTitle(id) {
  const item=rec.get(id);
  if (!item) return id==="mapping"?"数值映射":"选区强调";
  return item.kind==="bundle" ? "集合 · "+item.name : item.kind==="region" ? "选区 · "+item.name :
    item.scope==="item"?"单独改色":item.scope==="subset"?"层内组色":
    item.kind==="dataGroup"?"跨层组色":item.scope==="layer"?"图层颜色":"同类颜色";
}
function scopeStats(o,origin) {
  const members=groupMembers(o,origin), other=new Map(), follows=[], visible=[];
  const standard=!o.scope && o.kind!=="dataGroup" && o.kind!=="bundle";
  const layers=new Set();
  for (const m of members) {
    if (m.val?.hide || m.blocked || m.missing || m.effectiveAlpha===0) continue;
    visible.push(m.id);
    if (m.spec) layers.add(m.spec.id);
    if (standard) continue;
    const id=colourDriver(m,o.id);
    if (id===o.id) follows.push(m.id);
    else other.set(id,(other.get(id)||0)+1);
  }
  const hidden=members.length-visible.length;
  const count=visible.length+" 项"+(layers.size>1?" · "+layers.size+" 层":"");
  const brief=count+(standard?"":" · "+follows.length+" 项跟随改色")+(hidden?" · 隐藏 "+hidden:"");
  return {members,visible,other,follows,brief,standard};
}
function scopeReadout(o,top) {
  const buttons=[...top.querySelectorAll("[data-scope-pick],.cross [data-pick]")];
  if (!o || !buttons.length && !["dataGroup","bundle"].includes(o.kind) && !o.scope) return;
  const info=document.createElement("div"), origin=rec.get(scopeOrigin);
  info.className="scopeInfo";
  info.setAttribute("aria-live","polite");
  const stats=scopeStats(o,origin);
  for (const b of buttons) {
    b.dataset.peekScope=b.dataset.pick;
    const target=rec.get(b.dataset.pick);
    if(target?.scope==="subset"){
      const n=groupMembers(target).length;
      b.setAttribute("aria-label",b.textContent.trim());
      b.dataset.subcount=n;
      b.title=rec.get(target.groupId).name+" · 本层 "+n+" 项";
    }
    if (b.closest(".cross")) {
      b.dataset.scopePick="";
      const g=rec.get(b.dataset.pick);
      const n=groupMembers(g).length;
      b.dataset.amount=n;
      const brief=recordBrief(groupMembers(g));
      b.title="跨图层 · "+g.name+" · "+n+" 项"+(brief?" · "+brief:"");
    }
  }
  const bits=[];
  if (o.scope==="item") {
    const source=colourDriver(o);
    if (rec.get(source)?.kind==="bundle" || rec.get(source)?.kind==="region")
      bits.push("颜色来自 "+sourceLink(source));
    else if (source===o.subset && !o.tone)
      bits.push("使用独立的层内组色");
  } else if (!stats.standard || stats.visible.length) {
    bits.push('<button data-peek-scope="'+esc(o.id)+'" class="peekTotal" title="在图中查看范围">'+esc(stats.brief)+'</button>');
    if(o.kind==="dataGroup"){
      const brief=recordBrief(groupMembers(o));
      if(brief)bits.push("<span>"+brief+"</span>");
    }
    if (stats.other.size) {
      const groups=new Map();
      for (const [key,n] of stats.other) {
        const name=driverTitle(key);
        if (!groups.has(name)) groups.set(name,{key,n:0});
        groups.get(name).n+=n;
      }
      const pieces=[...groups.values()].sort((a,b)=>b.n-a.n);
      const names=pieces.slice(0,3).map(({key,n})=>n+" 项"+sourceLink(key));
      if(pieces.length>3) names.push("等 "+pieces.length+" 种");
      bits.push('<span class="scopeExcept">'+names.join("、")+'</span>');
      if ((o.kind==="dataGroup" || o.scope==="subset") && [...stats.other.keys()].some(id=>["subset","item"].includes(rec.get(id)?.scope)))
        bits.push('<button class="link" data-action="syncColor">同步本组颜色</button>');
    }
  }
  function sourceLink(key) {
    const src=rec.get(key), name=esc(driverTitle(key));
    return src && ["bundle","region"].includes(src.kind) ?
      '<button class="link" data-pick="'+esc(key)+'" data-peek-scope="'+esc(key)+'">'+name+' ↗</button>':name;
  }
  info.innerHTML='<div class="scopeDefault">'+bits.join(" ")+'</div><div class="scopeTemp" hidden></div>';
  scopeAlternatives(info,o,origin);
  return info;
}

// The emphasis lives only during hover or focus. No edits, new plot elements,
// changes to the selection or persisted SVG attributes are needed.
let spotOwner=null;
function clearSpot() {
  if (!spotOwner) return;
  spotOwner=null;
  $("#art").classList.remove("spotlight");
  for (const el of $$("#art [data-spot]")) el.removeAttribute("data-spot");
  $("#spotCloud")?.remove();
  const msg=$(".scopeTemp");
  if (msg) {msg.hidden=true;msg.textContent="";}
}
function showSpot(anchor,ids,notice="") {
  clearSpot();
  spotOwner=anchor;
  const msg=$(".scopeTemp");
  if (notice && msg && !anchor.closest(".scopeDefault")) {msg.textContent=notice;msg.hidden=false;}
  if (cleanView || !ids.length) return;
  const set=new Set(ids);
  let hit=false;
  for (const el of $$("#art [data-id]")) if (set.has(el.dataset.id)) {
    el.setAttribute("data-spot","");hit=true;
  }
  const cloud=rec.get("paper").byPoint;
  if (cloud) {
    const points=ids.map(id=>cloud.get(id)).filter(Boolean);
    const batch=points.length && paintPointBuffer(points,"spot");
    if (batch) {
      $("#handles").insertAdjacentHTML("beforeend",'<svg id="spotCloud" width="100%" height="100%" viewBox="0 0 '+paper.width+' '+paper.height+'"><g transform="translate('+paper.left+' '+paper.top+')">'+batch.image+'</g></svg>');
      hit=true;
    }
  }
  if (hit) $("#art").classList.add("spotlight");
}
function watchScopes() {
  const pane=$("#fields");
  const hit=e=>e.target.closest("[data-peek-scope],[data-peek-ids],.scopeChoices button,[data-exceptions]");
  function enter(e) {
    const b=hit(e);
    if (!b || spotOwner===b || e.relatedTarget && b.contains(e.relatedTarget)) return;
    if (scopeChoices.has(b))return showSpot(b,scopeChoices.get(b));
    if (b.dataset.peekIds) return showSpot(b,JSON.parse(b.dataset.peekIds));
    const target=rec.get(b.dataset.peekScope);
    if (!target) return;
    if (target.kind==="region") return showSpot(b,[target.id]);
    const stats=scopeStats(target,rec.get(scopeOrigin));
    const prefix=target.scope==="subset"?"层内同组":target.kind==="dataGroup"?"跨层同组":b.textContent.trim().slice(0,10);
    const rows=stats.standard || target.kind==="bundle" || target.scope==="item" || !stats.follows.length ? stats.visible:stats.follows;
    const info=stats.standard?"":stats.follows.length===0 && stats.visible.length?" · 仅标示范围":
      stats.follows.length!==stats.visible.length?" · 高亮跟随项":"";
    showSpot(b,rows,(b.classList.contains("peekTotal")?"":prefix+" · ")+stats.brief+info);
  }
  function leave(e) {
    const b=hit(e);
    if (spotOwner===b && b && (!e.relatedTarget || !b.contains(e.relatedTarget))) clearSpot();
  }
  for (const event of ["pointerover","focusin"]) pane.addEventListener(event,enter);
  for (const event of ["pointerout","focusout"]) pane.addEventListener(event,leave);
  window.addEventListener("blur",clearSpot);
}

// Never search the document by colour value. Release colour keys only for
// subgroups of this group or its own records. External rules stay in force.
function groupColourPlan(o,members,color,individual) {
  const edits=copy(E), replaced=new Set(), layers=new Map();
  let retained=0, follow=0, modified=0;
  function release(id) {
    if (!id || edits[id]?.color==null) return;
    delete edits[id].color;
    if (!Object.keys(edits[id]).length) delete edits[id];
    replaced.add(id);
  }
  const blocked=m=>m.tone || m.colorHighlight || getMemberships(m.id).some(b=>{
    const p=b.val,role=objectPaintRole(m);
    return p.tint && (role.text?p.paintText:role.line?p.paintLine:p.paintFill);
  });
  edits[o.id]={...edits[o.id],color};
  if (o.kind==="dataGroup") {
    for (const m of members) {
      // Releasing an S.* must never change a different group's colour.
      if (rec.get(m.subset)?.groupId===o.id && !blocked(m)) release(m.subset);
    }
  }
  for (const m of members) {
    if (individual && !blocked(m)) release(m.id);
    if (colourDriver(m,o.id,edits)!==o.id) {retained++;continue;}
    follow++;
    if (String(m.val.color).toLowerCase()!==color.toLowerCase()) modified++;
    const k=m.spec.name;
    layers.set(k,1+(layers.get(k)||0));
  }
  return {edits,follow,retained,modified,layers,replaced};
}
function syncGroupColor(o) {
  if (!dialogReady() || !(o.kind==="dataGroup" || o.scope==="subset")) return;
  const members=groupMembers(o);
  const singles=members.filter(m=>E[m.id]?.color!=null).length;
  const color=safeColor(o.val.color);
  const hidden=members.filter(m=>m.val.hide||m.blocked||m.missing).length;
  popup("同步本组颜色",'<div id="syncGroup"><strong>'+esc(o.name)+'</strong><p>'+
    (o.kind==="dataGroup"?"跨层同组":"仅当前图层中的同组")+" · "+members.length+" 项"+(hidden?"，含 "+hidden+" 项隐藏":"")+
    '</p><label class="row"><span>目标颜色</span><div class="colorfield"><input type="color" value="'+color+'" aria-label="目标颜色"><input type="text" value="'+color+'" class="hex" maxlength="7" aria-label="目标颜色 HEX"></div></label>'+
    (singles?'<label class="row"><span>同时恢复 '+singles+' 项单独改色</span><input type="checkbox" role="switch"></label>':"")+
    '<div class="syncReport" aria-live="polite"></div><small>只恢复本组内的颜色跟随。保留数值映射、选区强调和集合配色。字号、点形、位置和其他同色对象不变。</small>'+
    '<div class="twobtn"><button data-action="close">取消</button><button class="solid" id="syncApply">确认同步</button></div></div>');
  const box=$("#syncGroup"), picker=box.querySelector("[type=color]"), hex=box.querySelector(".hex"),
    send=$("#syncApply"), report=box.querySelector(".syncReport");
  let plan;
  function preview(e) {
    if (e?.target===picker) hex.value=picker.value.toUpperCase();
    if (!/^#[0-9a-f]{6}$/i.test(hex.value)) {
      send.disabled=true;report.textContent="请输入六位十六进制色值。";return;
    }
    picker.value=hex.value;
    plan=groupColourPlan(o,members,hex.value,box.querySelector("[type=checkbox]")?.checked);
    send.disabled=!plan.follow || !plan.modified&&!plan.replaced.size;
    report.innerHTML='<strong>'+plan.follow+' 项跟随，'+plan.modified+' 项变色</strong>'+
      (plan.retained?" · "+plan.retained+" 项保留原设置":"")+
      '<p>'+[...plan.layers].map(([k,n])=>esc(k)+" × "+n).join("　")+'</p>'+
      (plan.replaced.size?"恢复 "+plan.replaced.size+" 处独立色值，后续改组色时一起更新。":
        !plan.follow?"暂无可同步项。可在对应的集合或映射中调整。":"");
  }
  box.addEventListener("input",preview);
  send.onclick=()=>{
    if (send.disabled) return;
    $("#modal").close();
    act(()=>{f.edits=E=plan.edits;});
    notify("已同步 "+plan.follow+" 项，可一次撤销");
  };
  preview();
}
