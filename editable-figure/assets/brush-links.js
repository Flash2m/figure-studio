// Each rectangle edge can belong to its own equivalence class. The invariant
// is exact equality in data coordinates, including when editing from a peer.
// A transaction validates the entire proposed set before writing any vertex.
const brushDimensions = {
  xMin:[0,0,"X 下限"],xMax:[1,0,"X 上限"],yMin:[0,1,"Y 下限"],yMax:[1,1,"Y 上限"]
};
const brushKeys = Object.keys(brushDimensions);
const rectangleRegion = o=>o?.kind==="region" && o.val.shape==="rect";
const brushLinks = ()=>E.brushLinks ?? f.brushLinks ?? [];
const brushMembers = (id,key)=>brushLinks().find(g=>g.edges.includes(key) && g.members.includes(id))?.members || [id];
function brushPeers(o) {
  const id=o.region.id;
  return [...new Set(brushKeys.flatMap(k=>brushMembers(id,k)))].filter(t=>t!==id).map(k=>rec.get("R."+k)).filter(Boolean);
}
function brushNote(o) {
  const id=o.region.id, peers=brushPeers(o);
  if (!peers.length) return "";
  return peers.map(t=>{
    const dims=brushKeys.filter(k=>brushMembers(id,k).includes(t.region.id)).map(k=>brushDimensions[k][2]);
    return '<small>'+esc(t.name)+"　"+dims.join("、")+"　"+t.summary.n+" / "+t.summary.total+(t.val.lock?" · 已锁定":"")+"</small>";
  }).join("");
}
function unlinkBrush(ids,edges=brushKeys) {
  const all=brushLinks(), list=[];
  for (const {members,edges:active} of all) {
    const keep=active.filter(k=>!edges.includes(k));
    const rest=members.filter(v=>!ids.includes(v));
    if (keep.length) list.push({members,edges:keep});
    if (rest.length>1 && keep.length!==active.length)
      list.push({members:rest,edges:active.filter(k=>edges.includes(k))});
  }
  if (all.some(g=>g.members.some(k=>ids.includes(k)))) E.brushLinks=list;
}
// Check the entire set. An unlabelled third axis must not bridge conflicting units.
function brushAxisIssue(links=brushLinks(),control="",field="",value) {
  if (!links.length) return "";
  const axes=axisDefinitions(), boxes=regionDefs();
  for (const g of links) for (const key of new Set(g.edges.map(s=>s[0]))) {
    const units=new Set(), types=new Set();
    for (const id of g.members) {
      const box=boxes.find(r=>r.id===id), layer=f.layers.find(l=>l.id===box?.layer);
      if (!layer) return "联动选区已缺少来源图层。";
      const token=control==="L."+layer.id && field===key+"Axis" ? value : axisFor(layer,key);
      const axis=axes.find(a=>a.id===token);
      if (!axis) return "联动选区的坐标轴不可用。";
      const ref=axisRef(token);
      const unit=control===ref && field==="unit" ? value : E[ref]?.unit ?? axis.style?.unit;
      if (unit?.trim()) units.add(unit.trim());
      types.add(JSON.stringify(axis.labels||null));
    }
    if (units.size>1 || types.size>1)
      return "联动边界需要一致的单位或类别。请核对所选坐标轴，或解除对应边界的联动。";
  }
  return "";
}
function brushFailure(message) {
  if (editing) editing.reason=message;
  else if (drag) drag.brushWarning=message;
  else notify(message);
  return false;
}
function brushWrite(changes) {
  for (const [id,pts] of changes) {
    const o=rec.get("R."+id);
    if (!rectangleRegion(o)) return brushFailure("请选择矩形选区。");
    if (o.val.lock && JSON.stringify(o.val.vertices)!==JSON.stringify(pts))
      return brushFailure(o.name+" 已锁定。请先解锁或解除边界联动。");
    if (!properRegion("rect",pts) || !regionFitsAxes(o.axes,pts))
      return brushFailure(o.name+" 的边界无效。请检查另一端或对数轴范围。");
  }
  for (const [id,vertices] of changes) put("R."+id,{vertices});
  return true;
}
function brushDraft(changes,id) {
  if (!changes.has(id))
    changes.set(id,copy(E["R."+id]?.vertices || rec.get("R."+id).val.vertices));
  return changes.get(id);
}
function brushJoin(anchor,targets,edges,once=false) {
  const base=anchor.region.id;
  const ids=[...new Set([base,...targets.map(o=>o.region.id)])];
  if (ids.length<2) return false;
  const changes=new Map(), next=[];
  for (const key of edges) {
    const [i,k]=brushDimensions[key];
    const members=[...new Set(ids.flatMap(id=>brushMembers(id,key)))];
    for (const id of members) {
      const other=rec.get("R."+id);
      if (!rectangleRegion(other))
        return brushFailure("联动边界需要一致的单位或类别。请核对所选坐标轴。");
      brushDraft(changes,id)[i][k]=anchor.val.vertices[i][k];
    }
    next.push({edges:[key],members});
  }
  const issue=brushAxisIssue(next);
  if (issue) return brushFailure(issue);
  if (!brushWrite(changes)) return false;
  if (!once) {
    for (const g of next) unlinkBrush(g.members,g.edges);
    E.brushLinks=[...brushLinks(),...next];
  }
  return true;
}
function writeRegionVertices(o,vertices,moving=false) {
  if (!rectangleRegion(o) || !brushLinks().length) {
    put(o.id,{vertices});
    return true;
  }
  const id=o.region.id,changes=new Map(), current=E[o.id]?.vertices||o.val.vertices;
  for (const key of brushKeys) {
    const [i,k]=brushDimensions[key], members=brushMembers(id,key);
    if (vertices[i][k]===current[i][k]) continue;
    if (moving && members.length>1) {
      // A common edge receives one data delta, even if selected views differ in scale.
      const last=selected.findLast(s=>s.startsWith("R.") && members.includes(s.slice(2)) && movable(s));
      if (last && last!==o.id) continue;
    }
    for (const target of members) brushDraft(changes,target)[i][k]=vertices[i][k];
  }
  return brushWrite(changes);
}
function brushPanel(o,multi=false) {
  if (!rectangleRegion(o)) return "";
  const others=regionDefs().map(r=>rec.get("R."+r.id)).filter(t=>t!==o && rectangleRegion(t));
  if (!others.length) return "";
  const peers=brushPeers(o), targets=multi ? selected.map(k=>rec.get(k)).filter(t=>t!==o && rectangleRegion(t)) : peers;
  let out='<div data-brush-summary="'+o.id+'">'+brushNote(o)+'</div>';
  if (multi) {
    out+='<small>以末选的「'+esc(o.name)+'」为准，按数据坐标同步。各框独立计算，样式不联动。</small>'+
      '<div class="twobtn">'+button("brush-X","同步 X 范围")+button("brush-Y","同步 Y 范围")+"</div>"+
      '<div class="twobtn">'+button("brush-XY","同步全部边界")+button("brush-once","仅复制这一次")+"</div>";
  } else {
    out+=controls(o.id,{}).choice("brushPeer","添加对照框",[
      ["","选择并同步范围…"],...others.map(t=>[t.region.id,esc(t.name)])
    ])+"<small>选择后以当前框为准，共享四条边。可单独解除任一边。仅同步部分边界可用 Shift 多选。请确认数据单位相同。</small>";
  }
  if (targets.length) {
    const choices=Object.fromEntries(brushKeys.map(k=>["share_"+k,multi ? targets.every(t=>brushMembers(o.region.id,k).includes(t.region.id)) : brushMembers(o.region.id,k).length>1]));
    const c=controls(o.id,choices);
    out+=brushKeys.map(k=>c.bool("share_"+k,"共享 "+brushDimensions[k][2])).join("");
  }
  if (peers.length) out+=button("brush-release","当前框解除联动")+
    "<small>关闭某条边的共享后可单独调节。解除保留当前数值。恢复范围、转多边形会解除本框的联动。</small>";
  return section("选区边界联动",out,!!(multi || peers.length),"brush");
}
function brushSetting(o,key,val) {
  if (key==="brushPeer") return !val || brushJoin(o,[rec.get("R."+val)],brushKeys);
  const edge=key.slice(6);
  if (!val) {
    unlinkBrush([o.region.id],[edge]);
    return true;
  }
  const peers=selected.length>1 ? selected.map(k=>rec.get(k)).filter(t=>t!==o && rectangleRegion(t)) : brushPeers(o);
  return brushJoin(o,peers,[edge]);
}
function brushAction(a,o) {
  if (!rectangleRegion(o)) return;
  if (a==="brush-release") return act(()=>unlinkBrush([o.region.id]));
  const peers=selected.map(k=>rec.get(k)).filter(t=>t!==o && rectangleRegion(t));
  const keys=brushKeys.filter(k=>a==="brush-XY" || a==="brush-once" || k[0]===a.at(-1).toLowerCase());
  act(()=>brushJoin(o,peers,keys,a==="brush-once"));
}
