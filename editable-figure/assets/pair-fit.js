// Fit lengths inside the assigned tracks, never by changing limits or the data.
// Ratios sharing a scale form one component. Solve it once, including cycles.
const pairId = (x,y) => "pair."+x+"."+y;
function fitAxisPairs() {
  const axes = rec.get("plot").syncAxes;
  const pairs = new Map(), tracks = new Map(), graph = new Map();
  Object.assign(rec.get("plot"), {pairs, tracks});
  for (const [key,a] of axes) {
    const v = effectiveAxis(key);
    const band = axisBand(a.ax.key,v.band);
    tracks.set(key,{key,v,orientation:a.ax.key,band,available:band,
      span:(v.max-v.min)/(1-((v.startPad||0)+(v.endPad||0))/100),
      unitReady:v.axisScale==="linear" &&
        (a.master || a.children.length || ((!v.alignMode || v.alignMode==="off") && !(v.compactBy && v.compactEnabled!==false))),
      partners:[]});
  }
  function include(x,y,layer=false) {
    const id = pairId(x,y);
    const a = tracks.get(x), b = tracks.get(y);
    if (a?.orientation!=="x" || b?.orientation!=="y") return;
    if (!pairs.has(id)) {
      const rule = (f.aspectPairs||[]).find(r=>r.x===x && r.y===y);
      const name = axes.get(x).ax.name+" × "+axes.get(y).ax.name;
      register(id,name,"pair",{pairMode:rule ? (rule.mode||"units") : "free",pairRatio:rule?.ratio??1},
        {tree:false,x,y,layerCount:0});
      pairs.set(id,rec.get(id));
    }
    if (layer) pairs.get(id).layerCount++;
  }
  for (const l of f.layers) include(axisFor(l,"x"),axisFor(l,"y"),true);
  for (const {x,y} of f.aspectPairs||[]) include(x,y);
  for (const key of Object.keys(E)) if (key.startsWith("pair.")) {
    const [,x,y] = key.split(".");
    include(x,y);
  }
  function connect(a,b,k,rule) {
    if (!graph.has(a.key)) graph.set(a.key,[]);
    graph.get(a.key).push({next:b.key,k,rule});
    a.partners.push(b);
  }
  for (const o of pairs.values()) {
    const a=tracks.get(o.x), b=tracks.get(o.y), v=o.val;
    if (v.pairMode==="free" || !o.layerCount) continue;
    if (v.pairMode!=="box" && (!a.unitReady || !b.unitReady)) {
      o.relationIssue="单位比例已暂停。请使用线性轴并关闭参考值对齐与数值收拢，或选择框宽高比。";
      continue;
    }
    const ratio = v.pairMode==="box" ? v.pairRatio :
      a.span/b.span * (v.pairMode==="units" ? 1 : v.pairRatio);
    if (!(ratio>0) || !Number.isFinite(ratio)) {
      o.relationIssue="无法保持该比例，请检查轴长、留白与范围。";
      continue;
    }
    connect(a,b,1/ratio,o);
    connect(b,a,ratio,o);
  }
  const done = new Set();
  for (const key of graph.keys()) {
    if (done.has(key)) continue;
    const scale=new Map([[key,1]]), rules=new Set();
    let conflict=false, available=Infinity;
    for (const [a,w] of scale) {
      done.add(a);
      available=Math.min(available,tracks.get(a).available.size/w);
      for (const {next,k,rule} of graph.get(a)) {
        rules.add(rule);
        const n=w*k;
        if (!scale.has(next)) scale.set(next,n);
        else if (Math.abs(n/scale.get(next)-1)>1e-8) conflict=true;
      }
    }
    if (conflict || !Number.isFinite(available) ||
        [...scale.values()].some(w=>!(w*available>1e-7))) {
      for (const o of rules) o.relationIssue=conflict ?
        "共用轴的比例要求冲突。请放开其中一对或为图层另选轴。" :
        "比例或区段过小，无法可靠绘制。请放宽区段或调整比例。";
      continue;
    }
    for (const [token,w] of scale) {
      const t=tracks.get(token), hor=t.orientation==="x";
      const size=Math.min(t.available.size,available*w);
      const lo=t.available.lo+(t.available.size-size)*(t.v.fitAlign??50)/100;
      const hi=lo+size;
      t.band={lo,hi,size,at:p=>hor ? lo+size*p : hi-size*p};
      t.fitted=true;
    }
  }
  for (const o of pairs.values()) {
    const a=tracks.get(o.x), b=tracks.get(o.y);
    const unitRatio=(a.band.size/a.span)/(b.band.size/b.span);
    o.info=round(a.band.size)+" × "+round(b.band.size)+" px"+
      (a.unitReady && b.unitReady ? "　单位比 "+Number(unitRatio.toPrecision(5))+" ∶ 1" : "")+
      "　"+o.layerCount+" 层";
    if (o.x==="x" && o.y==="y" && plot.lockAspect && plot.aspectMode==="units" &&
        (!a.unitReady || !b.unitReady || Math.abs(unitRatio-1)>1e-6))
      o.relationIssue ||= "当前轴对无法同时满足主绘图区的单位等长。请调整局部比例或取消主图约束。";
  }
}
function fittedBands(token,key,v) {
  const hor=key==="x";
  const t=rec.get("plot").tracks?.get(token);
  const band=t?.band || axisBand(key,v.band);
  // Coordinate edges and grid lines follow only their own crossing track.
  const partners=t?.partners.filter(p=>p.fitted && (p.v.band||"")===(v.across||""))||[];
  const other=partners[0]?.band;
  const same=other && partners.every(p=>Math.abs(p.band.lo-other.lo)<1e-7 && Math.abs(p.band.hi-other.hi)<1e-7);
  return {band,cross:same ? other : axisBand(hor?"y":"x",v.across)};
}
function pairPanel(axis) {
  const pairs=rec.get("plot").pairs;
  if (!pairs?.size) return "";
  const direct=axis?.kind==="pair";
  const list=[...pairs.values()].filter(p=>!axis || (direct ? p===axis : p.x===axis.token || p.y===axis.token));
  if (!list.length) return "";
  const blocks=list.map(o=>{
    const c=controls(o.id,o.val), mode=o.val.pairMode;
    let field=c.choice("pairMode","局部比例",[["free","自由拉伸"],["units","X、Y 单位等长"],["ratio","自定单位比"],["box","固定框宽高比"]]);
    if (mode==="ratio" || mode==="box")
      field+=c.num("pairRatio",mode==="box"?"宽 ÷ 高":"X 单位 ÷ Y 单位",1e-6,1e6,"any",1,false);
    if (mode!=="free") {
      for (const key of [o.x,o.y]) {
        const t=rec.get(axisRef(key));
        field+=controls(t.id,t.val).num("fitAlign",t.hor?"靠左 → 右 %":"靠上 → 下 %",0,100,0.1,50);
      }
      field+="<small>在区段内留白，范围和数据不变。用同一轴的图层共用长度与对齐。</small>";
    }
    return '<div class="pairFit"><strong>'+esc(o.name)+'</strong><small data-pair-note="'+o.id+'"></small>'+
      field+(!o.layerCount?"<small>当前没有图层使用这对轴。</small>":"")+
      button("restorePair-"+o.id,"恢复此轴对比例")+"</div>";
  });
  return section("局部坐标比例",blocks.join(""),direct || list.some(o=>o.val.pairMode!=="free" || o.relationIssue));
}
function pairNotes() {
  for (const el of $$("[data-pair-note]")) {
    const o=rec.get(el.dataset.pairNote);
    if (!o) continue;
    el.textContent=o.info+(o.relationIssue ? "。"+o.relationIssue : "");
    el.classList.toggle("warning",!!o.relationIssue);
  }
}
