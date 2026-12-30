// One-way, key-based visibility. Never write into a parent's hide flag or
// into a child's own choice. Keys keep their types (1 and "1" are different).
function linkColumns(rows) {
  const fields=new Set();
  for (const row of rows || []) for (const key of Object.keys(row)) {
    const x=row[key];
    if (key && (typeof x==="string" || Number.isFinite(x)) && !/[<>"'&]|url\s*\(/i.test(key)) fields.add(key);
  }
  return [...fields].map(k=>[k,esc(k)]);
}
function ownerOptions(spec) {
  const cfg=spec.ownership||{};
  return {ownerLayer:cfg.layer||"",ownerKey:cfg.key||"id",ownerMatch:cfg.match||"id",
    ownerOther:cfg.other||"",ownerPolicy:cfg.policy||"any",...E["L."+spec.id]};
}
function ownerCycle(target,source,seen=new Set()) {
  if (!source || seen.has(source)) return false;
  if (source===target) return true;
  seen.add(source);
  const l=f.layers.find(l=>l.id===source);
  return !!l && [ownerOptions(l).ownerLayer,l.layout?.nodes,l.layout?.toNodes,...fragmentParents(l.id)].some(k=>ownerCycle(target,k,seen));
}
function propagateVisibility(tables,checkSlots) {
  const page=rec.get("paper"), causes=page.ownerCauses=new Map(), done=new Set();
  page.ownerStatus=new Map();
  function visit(spec) {
    if (!spec || done.has(spec.id)) return;
    done.add(spec.id);
    const cfg=ownerOptions(spec);
    const source=f.layers.find(l=>l.id===cfg.ownerLayer);
    for (const token of [spec.layout?.nodes,spec.layout?.toNodes,...fragmentParents(spec.id)]) if (token) visit(f.layers.find(l=>l.id===token));
    inheritFragments(spec,tables,checkSlots,causes);
    if (!source || ownerCycle(spec.id,source.id)) return;
    visit(source);
    const index=new Map();
    for (const row of tables[source.data]) {
      const k=row[cfg.ownerKey];
      if (k==null || k==="") continue;
      // Duplicate IDs in a matching column represent a set of possible owners.
      if (index.get(k)!==true) index.set(k,!sourceHidden(source,row,checkSlots,tables));
    }
    const status={matched:0,missing:0,hidden:0};
    for (const r of tables[spec.data]) {
      const id="M."+spec.id+"."+r.id;
      if (E[id]?.ownerFree) continue;
      const states=[cfg.ownerMatch,cfg.ownerOther].filter(Boolean).map(k=>index.get(r[k]));
      if (states.some(s=>s==null)) status.missing++;
      else status.matched++;
      // A stale/missing foreign key is never sufficient to erase a record.
      const hide=cfg.ownerPolicy==="all" ? states.every(s=>s===false) : states.some(s=>s===false);
      if (hide) {
        causes.set(id,"L."+source.id);
        status.hidden++;
      }
    }
    page.ownerStatus.set(spec.id,status);
  }
  for (const l of f.layers) visit(l);
}
function ownerPanel(o) {
  if (!o.spec || !["layer","item"].includes(o.scope)) return "";
  const page=rec.get("paper"), status=page.ownerStatus?.get(o.spec.id), cause=page.ownerCauses?.get(o.id);
  const layer=rec.get("L."+o.spec.id), v=ownerOptions(o.spec);
  if (o.scope==="item") {
    if (!cause && !v.ownerLayer && !o.val.ownerFree && o.val.vertexHide!=="whole") return "";
    return section("跟随显示或隐藏", (cause ? "<small>已随来源隐藏。可独立显示或前往来源层。</small>"+layerPick(cause,"查看来源") : "")+
      controls(o.id,o.val).bool("ownerFree","此项不跟随隐藏"));
  }
  const sources=f.layers.filter(l=>!ownerCycle(o.spec.id,l.id));
  if (!sources.length) return "";
  const c=controls(o.id,v);
  let body=c.choice("ownerLayer","跟随图层",[["","独立显隐"],...sources.map(l=>[l.id,esc(l.name)])]);
  if (v.ownerLayer && status) {
    const keys=linkColumns(layer.rows);
    body+=c.choice("ownerKey","来源标识",linkColumns(rec.get("L."+v.ownerLayer).rows))+
      c.choice("ownerMatch","本层字段",keys)+c.choice("ownerOther","第二个字段",[["","不使用"],...keys]);
    if (v.ownerOther) body+=c.choice("ownerPolicy","隐藏条件",[["any","任一端隐藏"],["all","两端均隐藏"]]);
    body+="<small>完全匹配 "+status.matched+" 行，随来源隐藏 "+status.hidden+" 行。"+(status.missing?"有 "+status.missing+" 行存在未匹配字段。":"")+"</small>";
  }
  return section("跟随其他对象显示或隐藏",body+
    "<small>按字段值精确匹配。来源同值时，全部隐藏才视为隐藏。未匹配项保留。隐藏本层对象不反向改动来源。双向集合另行生效。</small>",!!status);
}
