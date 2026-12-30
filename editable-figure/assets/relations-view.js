// A read-only view of the relationships already resolved for this render.
// Navigate to the real inspector so editing, undo and reset have a single path.
function relationTarget(o,prop) {
  if (o.kind==="rollup") {
    const owner=f.layers.find(l=>l.data===o.table);
    if (owner) return {id:"L."+owner.id,target:o.id,prop:o.reviewProp||prop||"source"};
  }
  if (o.kind==="pair") return {id:"plot",target:o.id,prop:"pairMode"};
  return {id:o.id,target:o.id,prop,action:o.val.bindText?"bindText":undefined};
}
function relationNotices() {
  if (mini) return;
  reviewDataLinks();
  for (const o of rec.values()) {
    if (o.sync?.warning) o.relationIssue ||= o.sync.warning;
    if (o.kind==="text" && o.val.bindText && readBoundText(o.val.bindText.text).missing)
      o.relationIssue ||= "动态文字有读数不可用。请检查来源、汇总开关或选区。";
    if (o.kind==="axis" && o.val.compactBy && o.val.compactEnabled!==false && !o.compaction)
      o.relationIssue ||= "行列收拢已暂停，请检查依据图层、轴的绑定和间距。";
  }
}
function relationOverview() {
  const links=[], rows=[], layer=k=>rec.get("L."+k)?.name||k;
  function add(o,label,prop,note,available=false) {
    if (!o) return;
    const warning=o.relationIssue;
    const target=relationTarget(o,prop);
    const index=links.push(target)-1;
    rows.push({index,warning,available,label,name:o.name,note});
  }
  const byEdge=new Map();
  const boxes=regionDefs().filter(r=>rectangleRegion(rec.get("R."+r.id))).length;
  for (const o of rec.values()) {
    const v=o.val;
    if (o.kind==="pair") add(o,"坐标比例","pairMode",o.info,v.pairMode==="free");
    if (o.kind==="axis") {
      if (o.sync && (o.sync.master || o.sync.warning))
        add(o,"坐标范围","syncAxis","跟随 "+(rec.get(axisRef(v.syncAxis))?.name||v.syncAxis));
      if (v.compactBy) add(o,"行列收拢","compactBy",[v.compactBy,...(v.compactAlso||[])].map(layer).join(" ∪ ")+
        (o.compaction && v.compactEnabled!==false?" · "+o.compaction.active.length+" / "+o.compaction.values.length+" 个位置":" · 未启用"));
    }
    if (rectangleRegion(o) && boxes>1) {
      const peers=brushPeers(o);
      const refs=brushKeys.filter(k=>brushMembers(o.region.id,k).length>1);
      add(o,"选区边界","brushPeer",peers.length ? peers.map(t=>t.name).join("、")+" · "+
        refs.map(k=>brushDimensions[k][2]).join("、")+" · 命中 "+o.summary.n+" 行":"可共享四条边或只同步部分边界",!peers.length);
    }
    if (o.scope==="layer") {
      const cfg=ownerOptions(o.spec);
      if (cfg.ownerLayer) {
        const status=rec.get("paper").ownerStatus.get(o.spec.id);
        add(o,"单向显隐","ownerLayer","来自 "+layer(cfg.ownerLayer)+(status?
          " · 隐藏 "+status.hidden+" 项，缺少匹配 "+status.missing+" 项":""));
      }
      if (v.vertexLayer) add(o,"跟随顶点","vertexHide",layer(v.vertexLayer)+" · "+
        ({whole:"整条隐藏",break:"断开",skip:"跳过",keep:"保留"}[v.vertexHide]||"断开"));
      if (o.spec.layout?.to) byEdge.set(o.spec.id,{o,n:0});
    }
    if (o.kind==="rollup" && v.source) {
      add(o,"数据汇总","source",layer(v.source)+(v.scopeFrom?" · 跟随 "+v.scopeFrom:"")+" · "+(o.info||"未启用"));
    }
    if (o.kind==="legend" && v.countLayer) add(o,"图例计数","countLayer",layer(v.countLayer)+
      (v.countFrom?" · 跟随 "+v.countFrom:"")+(o.population!=null?" · "+o.population+" 行":"")+
      (o.overrides?.length?" · 手写覆盖 "+o.overrides.length+" 项":""));
    if (o.kind==="text" && v.bindText) add(o,"动态文字","",String(v.text).slice(0,120));
    if (o.scope==="item" && v.edgeMode && v.edgeMode!=="free" && v.follow!==false) {
      const entry=byEdge.get(o.spec.id);
      if (entry) entry.n++;
    }
  }
  for (const {o,n} of byEdge.values()) add(o,"连接约束","edgeMode",
    (motionChoices.find(([k])=>k===o.val.edgeMode)?.[1]||"自由移动")+" · 约束 "+n+" 条连接",!n);
  const count=rows.filter(r=>!r.available).length;
  const warnings=rows.filter(r=>r.warning).length;
  const item=r=>'<button type="button" data-connection="'+r.index+'"><span>'+esc(r.label)+
    '</span><strong>'+esc(r.name)+'</strong><small>'+esc(r.note||"可在此单独设置")+'</small>'+
    (r.warning?'<small class="warning">'+esc(r.warning)+'</small>':"")+'</button>';
  const listed=rows.sort((a,b)=>Number(!!b.warning)-Number(!!a.warning));
  const choices=listed.filter(r=>r.available);
  popup("联动设置",'<div id="connectionList"><p>点击一项可直接定位到属性面板。'+
    (warnings?"有 "+warnings+" 项需要检查。":"")+'</p><h3>当前配置 · '+count+'</h3>'+
    (count?listed.filter(r=>!r.available).map(item).join(""):'<p>还没有配置以下联动。</p>')+
    (choices.length?'<h3>还可以设置</h3>'+choices.map(item).join(""):"")+
    '<p>此处汇集轴、选区、显隐、节点约束、计数和动态文字。整组改色与同一记录的选择请在相应图层中调整。</p>'+
    dataReviewEntry()+'<div class="twobtn">'+button("find","查找更多设置")+button("reviewLayout","版面检查")+'</div></div>');
  $("#connectionList").onclick=e=>{
    const b=e.target.closest("[data-connection]");
    if (b) revealSetting(links[+b.dataset.connection]);
  };
}
