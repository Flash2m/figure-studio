// Define a population once by table row ID. "Visible" respects visibility
// switches, not opacity, clipping or occlusion. A region uses its own filter.
const populationOptions=[["all","全表"],["visible","当前可见"],["region","框选命中"]];
function availableWindows(spec) {
  return regionDefs().filter(r=>f.layers.find(l=>l.id===r.layer)?.data===spec.data)
    .map(r=>[r.id,esc(rec.get("R."+r.id)?.name || r.name)]);
}
function populationRows(source,scope,region) {
  const page=rec.get("paper");
  const spec=f.layers.find(l=>l.id===source);
  if (!spec) return null;
  const cache=page.populations ??= new Map(), key=source+"."+scope+"."+(region||"");
  if (!cache.has(key)) {
    const rows=page.baseTables[spec.data];
    if (scope==="region") {
      const r=rec.get("R."+region);
      if (!r || !availableWindows(spec).some(([id])=>id===region)) return null;
      const ids=new Set(r.members);
      cache.set(key,rows.filter(row=>ids.has(row.id)));
    } else cache.set(key,scope==="visible" ?
      rows.filter(row=>!sourceHidden(spec,row,true,page.baseTables)) : rows);
  }
  return cache.get(key);
}
function scopeLabels(scope) {
  return [["scope","范围名称",populationOptions.find(([k])=>k===scope)?.[1]??"—"],
    ["scopeEn","范围名称（英文）",({all:"All",visible:"Visible",region:"Selected"})[scope]??"—"]];
}
// Reading another summary's population is one-way. A dependent never changes
// its saved independent scope, and does not depend on a transformed row value.
function populationReference(o,source,ref) {
  if (!ref) return;
  const other=rec.get("A."+ref);
  if (other && other!==o && other.val.enabled && !other.val.scopeFrom && other.val.source===source && other.result)
    return other.val;
}
function scopeChoice(o,source,ref,key) {
  const peers=[...rec.values()].filter(a=>a.kind==="rollup" && a!==o && a.val.enabled &&
    a.val.source===source && !a.val.scopeFrom && a.result).map(a=>[a.table,esc(a.table)]);
  if (!peers.length && !ref) return "";
  if (ref && !peers.some(([id])=>id===ref)) peers.push([ref,esc(ref)+" · 不可用"]);
  let html=controls(o.id,o.val).choice(key,"口径跟随",[["","单独设置"],...peers]);
  if (ref) {
    const target=rec.get("A."+ref);
    if (target?.result) html+="<small>跟随 "+esc(ref)+" · "+esc(target.info)+"。选单独设置可恢复自己的口径。</small>";
    if (target) html+=button("rollup-open-"+ref,"定位来源设置");
  }
  return html;
}
function populationPanel(id,source,scope,region,scopeKey,regionKey) {
  const spec=f.layers.find(l=>l.id===source);
  if (!spec) return "";
  const options=availableWindows(spec),c=controls(id,{[scopeKey]:scope,[regionKey]:region});
  let html=c.choice(scopeKey,"统计口径",options.length || scope==="region" ? populationOptions : populationOptions.slice(0,2),"all");
  if (scope==="region") html+=c.choice(regionKey,"选区",[["","选择选区…"],...options]);
  return html+"<small>"+(scope==="visible"?"跟随显隐开关。透明度、缩放和裁剪不改变记录数。":
    scope==="region"?"沿用选区的筛选和隐藏项规则，按同表行 ID 匹配。":"包括隐藏记录。")+
    (!options.length?" 在来源表的点层或矩形层画选区后可按框选统计。":"")+"</small>";
}
function groupTotals(spec,rows) {
  const by=new Map();
  for (const row of rows) {
    const k=field(row,spec.encode.group);
    by.set(k,(by.get(k)||0)+1);
  }
  return by;
}
function populationBindings(o) {
  if (o.scope==="layer") return [["visible","当前可见行数",populationRows(o.spec.id,"visible").length]];
  if (o.kind!=="dataGroup") return [];
  const result=[];
  const page=rec.get("paper"), totals=page.groupTotals??=new Map();
  for (const l of f.layers) {
    if (!l.encode.group) continue;
    const rows=page.baseTables[l.data];
    if (!totals.has(l.id)) totals.set(l.id,[groupTotals(l,rows),groupTotals(l,populationRows(l.id,"visible"))]);
    const [all,shown]=totals.get(l.id);
    if (!all.has(o.token)) continue;
    result.push(["all_"+l.id,l.name+" · 全组",all.get(o.token)],["visible_"+l.id,l.name+" · 可见",shown.get(o.token)||0]);
  }
  return result;
}
function countedLegend(entries,v) {
  if (f.type!=="layers" || !v.countLayer) return entries;
  const spec=f.layers.find(l=>l.id===v.countLayer);
  const legend=rec.get("legend");
  const ref=populationReference(legend,v.countLayer,v.countFrom);
  if (v.countFrom && !ref) {
    legend.relationIssue="跟随的汇总未生效，已保留原图例。请检查计数来源或改为单独设置。";
    return entries;
  }
  const scope=ref?.scope??v.countScope??"all";
  const rows=populationRows(v.countLayer,scope,ref?.window??v.countRegion);
  legend.countScope=scope;
  if (!rows || !spec?.encode.group) {
    legend.relationIssue="统计来源不可用。已保留原图例，请重新选择分组图层和范围。";
    return entries;
  }
  const by=groupTotals(spec,rows), original=groupTotals(spec,rec.get("paper").baseTables[spec.data]);
  legend.population=rows.length;
  legend.overrides=[];
  return entries.map(e=>{
    const k=rec.get(e.id)?.token;
    if (!original.has(k)) return e;
    if (E["legend."+e.id]?.text!=null) {
      legend.overrides.push("legend."+e.id);
      return e;
    }
    const n=by.get(k)||0;
    const count=v.countFormat==="ratio" ? n+" / "+original.get(k) :
      v.countFormat==="percent" ? (rows.length ? (100*n/rows.length).toFixed(v.countDigits??1)+"%" : "—") : String(n);
    const base=v.countReplace ? String(e.name).replace(/\s{2,}\d+\s*$/,"") : e.name;
    return {...e,name:base+(v.countJoin??"   ")+count,liveCount:true};
  });
}
function legendCountPanel(o) {
  if (f.type!=="layers") return "";
  const opts=f.layers.filter(l=>l.encode.group).map(l=>[l.id,esc(l.name)]);
  if (!opts.length) return "";
  const v=o.val,c=controls(o.id,v);
  let body=c.choice("countLayer","计数来源",[["","沿用原文字"],...opts]);
  if (v.countLayer) {
    body+=scopeChoice(o,v.countLayer,v.countFrom,"countFrom")+
      (v.countFrom?"":populationPanel(o.id,v.countLayer,v.countScope,v.countRegion,"countScope","countRegion"))+
      c.choice("countFormat","显示数值",[["count","记录数"],["ratio","记录数 / 原组总数"],["percent","占当前范围的百分比"]],"count")+
      (v.countFormat==="percent"?c.num("countDigits","小数位",0,6,1,1,false):"")+
      controls(o.id,{countJoin:v.countJoin??"   "}).str("countJoin","名称与数值间隔")+
      c.bool("countReplace","替换末尾旧计数")+
      "<small>只统计指定图层，每行一次。替换仅适用于组名末尾由两个及以上空格分隔的整数。组名可在分组面板修改。</small>";
    if (o.overrides?.length) body+=button("clearLegendText","恢复 "+o.overrides.length+" 项手写图例的联动");
    if (o.relationIssue) body+='<small class="warning">'+esc(o.relationIssue)+'</small>';
    else body+='<small>本次统计 '+o.population+' 行</small>';
  }
  return section("图例分组计数",body,!!v.countLayer);
}
function populationSetting(o,key,val) {
  if (key==="countLayer") put(o.id,{countLayer:val,countScope:"all",countRegion:"",countFrom:""});
  else if (key==="countScope" && val==="region") {
    const layer=f.layers.find(l=>l.id===o.val.countLayer);
    put(o.id,{countScope:val,countRegion:availableWindows(layer)[0]?.[0]||""});
  } else put(o.id,{[key]:val});
  return true;
}
function detachWindow(key) {
  const legend=rec.get("legend");
  if (legend?.val.countRegion===key) put("legend",{countRegion:"",countScope:"all",
    ...(legend.val.countScope==="region" && !legend.val.countFrom ? {countLayer:""} : {})});
  for (const o of rec.values()) if (o.kind==="rollup" && o.val.window===key)
    put(o.id,{window:"",scope:"all",...(o.val.scope==="region" && !o.val.scopeFrom?{enabled:false}:{})});
}
