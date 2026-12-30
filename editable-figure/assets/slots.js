// Optional removal of unused *positions*, not filtering of the source table.
// A slot is occupied when any member of any nominated layer is still shown.
// Derived visibility never feeds back into the occupancy calculation.
function slotInputs(spec, rows, axis, domain) {
  const key = axis.key, enc = spec.encode;
  if (spec.space || spec.layout || spec.mark === "path" || axisFor(spec,key) !== axis.token ||
      typeof enc[key] !== "string" || enc[key+"2"]?.frame != null || !rows?.length) return null;
  const positions = new Map();
  let width = 0;
  for (const row of rows) {
    const a = field(row,enc[key]), b = enc[key+"2"] == null ? a : field(row,enc[key+"2"]);
    if (!Number.isFinite(a) || !Number.isFinite(b) || (spec.mark==="rule" && a!==b)) return null;
    const mid = +(a/2 + b/2).toPrecision(14);
    if (axis.cat && (!Number.isInteger(mid) || mid<0 || mid>=axis.categories.length)) return null;
    if (!positions.has(mid)) positions.set(mid,[]);
    positions.get(mid).push(row);
    width = Math.max(width,Math.abs(a-b));
  }
  if (domain) {
    const keys = new Set(domain.values);
    if (width > domain.pitch*1.000001 || [...positions.keys()].some(k=>!keys.has(k))) return null;
    return {spec,positions,values:domain.values,pitch:domain.pitch,labelled:domain.labelled};
  }
  // An axis may explicitly name discrete positions with extra space between
  // blocks. Never infer such positions from an irregular numeric series.
  const major=axis.val.majorTicks;
  const named=!axis.cat && major?.length>1 && major.every((t)=>typeof t?.text==="string" && t.text.trim()) ?
    major.map((t)=>+t.value.toPrecision(14)).sort((a,b)=>a-b) : [];
  const namedSet=new Set(named);
  const labelled=named.length>0 && [...positions.keys()].every((n)=>namedSet.has(n));
  const values = axis.cat ? axis.categories.map((_,i)=>i) :
    labelled ? named : [...positions.keys()].sort((a,b)=>a-b);
  const pitch = labelled ? Math.min(...named.slice(1).map((n,i)=>n-named[i])) : values[1]-values[0];
  if (values.length < 2 || !Number.isFinite(pitch) || !(pitch>0) || width > pitch*1.000001 ||
      (!labelled && values.some((n,i)=>Math.abs((n-values[0])/pitch-i)>1e-6))) return null;
  return { spec, positions, values, pitch, labelled };
}
function slotIssue(axis) {
  if (axis.sync?.master || axis.sync?.children.length) return "解除跨区同步后可收拢位置。";
  if (f.layers.some((l)=>l.space && axisFor(l,axis.key)===axis.token)) return "投影坐标保留原始间距。";
  if (!axis.cat && axis.val.axisScale !== "linear") return "切回线性轴可按等距位置收拢。";
  if (axis.val.alignMode && axis.val.alignMode !== "off") return "关闭数值对齐后可按等距位置收拢。";
  return "";
}
function collectSlots(axis, tables) {
  const v = axis.val;
  if (f.type!=="layers" || !v.compactBy || !tables || slotIssue(axis)) return null;
  const source = f.layers.find(l=>l.id===v.compactBy);
  const input = source && slotInputs(source,tables[source.data],axis);
  if (!input) return null;
  const { values, pitch } = input, sources=new Map([[source.id,input]]);
  for (const id of v.compactAlso || []) {
    if (sources.has(id)) continue;
    const layer=f.layers.find(l=>l.id===id);
    const next=layer && slotInputs(layer,tables[layer.data],axis,input);
    if (!next) {
      axis.relationIssue="收拢的附加来源不再匹配此轴，已保留全部位置。请移除或重新绑定来源。";
      return null;
    }
    sources.set(id,next);
  }
  const active = [], removed = [];
  for (const n of values) {
    // Keep original holes. Hide only if at least one record used this slot
    // before filtering and every source has released it.
    let occupied=false, present=false;
    for (const {spec,positions} of sources.values()) {
      const rows=positions.get(n);
      if (!rows?.length) continue;
      present=true;
      if (rows.some(row=>!sourceHidden(spec,row,false,tables))) {occupied=true; break;}
    }
    (v.compactEnabled!==false && present && !occupied ? removed : active).push(n);
  }
  const starts = removed.map((n)=>n-pitch/2);
  const ends = removed.map((n)=>n+pitch/2);
  const seams = starts.map((n,i)=>n-i*pitch);
  function upper(list,value) {
    let i=0,j=list.length;
    while(i<j) {
      const k=(i+j)>>>1;
      if (list[k]<=value) i=k+1;
      else j=k;
    }
    return i;
  }
  function gone(n) {
    const k=upper(starts,n)-1;
    return k>=0 && n>starts[k]+pitch*1e-9 && n<ends[k]-pitch*1e-9;
  }
  function forward(n) {
    const k=upper(starts,n);
    return !k ? n : n<ends[k-1] ? seams[k-1] : n-k*pitch;
  }
  const inverse = (t) => t+pitch*upper(seams,t);
  const folded = {sources,values,active,removed,pitch,labelled: input.labelled,gone,forward,inverse,breaks:[...starts,...ends]};
  if (!removed.length) return folded;

  const hidden=rec.get("paper").collapsedMarks ??= new Set();
  const tied=new Set(), kept=new Set();
  for (const spec of f.layers) {
    if (spec.space || axisFor(spec,axis.key)!==axis.token) continue;
    const start=spec.encode[axis.key], end=spec.encode[axis.key+"2"];
    if (start==null || start?.frame!=null || end?.frame!=null) continue;
    for (const row of tables[spec.data]) {
      const a=field(row,start), b=end==null ? a : field(row,end);
      if (!Number.isFinite(a) || !Number.isFinite(b)) continue;
      const drop = a===b ? gone(a) : Math.abs(forward(a)-forward(b)) < pitch*1e-8;
      const key="M."+spec.id+"."+row.id;
      if (drop) hidden.add(key);
      if (v.compactTies!==false && sources.has(spec.id)) {
        for (const bundle of getMemberships(key)) (drop ? tied : kept).add(bundle);
      }
    }
  }
  for (const bundle of tied) {
    if (kept.has(bundle)) continue;
    for (const key of bundle.val.members) if (!E[key]?.solo) hidden.add(key);
  }
  return folded;
}
// Category order, gaps and tick identities remain attached to the input IDs.
function slotProjection(axis, order, band, v) {
  const layout=axis.compaction;
  if (!layout?.removed.length || !layout.active.length) return null;
  const kept = new Set(layout.active), slots=[], compact=[], seams=[];
  for (const i of order) {
    if (kept.has(i)) {
      slots[i]=compact.length;
      compact.push(i);
    } else seams[i]=compact.length-.5;
  }
  const cuts = [...new Set((v.breaks || []).map((n)=>order.slice(0,n).filter((i)=>kept.has(i)).length))]
    .filter((n)=>n>0 && n<compact.length);
  const scale = discreteAxis({...v,breaks:cuts},band,compact.length);
  scale.slots=slots;
  scale.sourceCount=order.length;
  const pos=(value,bias)=>{
    const i=Math.floor(value+.5+(bias<0?-1e-9:0));
    if (i<0) return scale.pos(value,bias);
    if (i>=order.length) return scale.pos(value-order.length+compact.length,bias);
    return scale.pos(slots[i]==null ? seams[i] : slots[i]+value-i,bias);
  };
  return {scale,pos,invert:(px)=>projectedSlot(scale.invert(px),compact)};
}
function foldedTicks(ticks,axis,v) {
  const slots=axis.compaction;
  if (!slots) return ticks;
  if (!slots.active.length) return [];
  if (!axis.cat && v.compactEnabled!==false && v.compactLabels==="index") {
    const step=Math.max(1, Math.round(v.compactEvery ?? v.step/slots.pitch));
    return slots.active.flatMap((n,i)=>{
      if (n<v.min || n>v.max || (i!==0 && i!==slots.active.length-1 && (i+1)%step!==0)) return [];
      return [[n,formatTick(i+1,v),"ordinal"+n]];
    });
  }
  return ticks.filter(([n])=>!slots.gone(n));
}
function slotLinks(list) {
  if (!list.length) return "";
  const axes=[...rec.values()].filter((a)=>a.kind==="axis" && !slotIssue(a) &&
    list.some((o)=>slotInputs(o.spec,rec.get("L."+o.spec.id)?.rows,a)));
  if (!axes.length) return "";
  return '<div class="kindList">'+axes.map((a)=>button("showSlots-"+a.id, esc(a.name)+" · 收拢空位"+
    (a.compaction ? "（显示 "+a.compaction.active.length+" / "+a.compaction.values.length+"）":""))).join("")+"</div>";
}
function slotPanel(axis) {
  if (f.type!=="layers") return "";
  const reason=slotIssue(axis);
  const options=[["","保留全部位置"]];
  if (!reason) for (const l of f.layers) {
    const input=slotInputs(l,rec.get("L."+l.id)?.rows,axis);
    if (input) options.push([l.id,esc(l.name)+" · "+input.positions.size+" 位"]);
  }
  const v=axis.val, state=axis.compaction;
  if (!v.compactBy && options.length<2) return "";
  if (v.compactBy && !options.some(([id])=>id===v.compactBy)) options.push([v.compactBy,"暂不可用 · "+esc(v.compactBy)]);
  const c=controls(axis.id,v);
  let body=c.choice("compactBy","按图层收拢",options,"");
  if (v.compactBy) {
    const base=f.layers.find(l=>l.id===v.compactBy);
    const input=base && slotInputs(base,rec.get("L."+base.id)?.rows,axis);
    let items="";
    const also=new Set(v.compactAlso || []);
    for (const l of f.layers) {
      if (l===base) continue;
      const ok=input && slotInputs(l,rec.get("L."+l.id)?.rows,axis,input);
      if (!ok && !also.has(l.id)) continue;
      const key="includeSlot_"+l.id;
      items+=controls(axis.id,{[key]:also.has(l.id)}).bool(key,esc(l.name)+(ok?"":" · 已失配"));
    }
    if (items) body+="<small>同时检查以下图层。任一来源有可见记录，就保留这个位置。</small>"+items;
  }
  if (state) {
    body+=c.bool("compactEnabled","收拢隐藏位置",true)+'<small class="slotStatus">显示 '+state.active.length+" / "+state.values.length+
      " 个位置，收起 "+state.removed.length+" 个。</small>"+
      c.bool("compactTies","收起同集合的对象",true);
    if (state.labelled) body+="<small>以具名刻度为位置，按最小间隔收拢，保留组间留白。</small>";
    if (!axis.cat) {
      body+=c.choice("compactLabels","刻度编号",[
        ["source","保留原始坐标"],["index","按显示顺序重新编号"],
      ],"source");
      if (v.compactLabels==="index")
        body+=c.num("compactEvery","编号步长",1,10000,1,Math.max(1,Math.round(v.step/state.pitch)),false);
    }
  } else if (v.compactBy) body+='<small class="notice-warn">'+(axis.relationIssue||reason||"来源层已改绑或不再等距，已恢复原始坐标。")+'</small>';
  return section("隐藏后收拢空位",body+
    "<small>所选层在某个位置的记录全部隐藏时，所有共用该轴的图层一起收拢。还原显隐可找回原位。只用于类别、具名刻度或等距编号。连续测量值请保留原位置。</small>",
    true,"slotLayout");
}

