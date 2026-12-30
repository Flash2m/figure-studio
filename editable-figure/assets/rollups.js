// Display-only summaries. Evaluate against immutable pre-summary tables.
// No name matching and no implicit replacement of a supplied statistic.
const rollupDefaults={
  enabled:false,source:"",scope:"all",scopeFrom:"",window:"",match:"key",key:"id",other:"",
  targetKey:"id",low:"",high:"",closure:"left",op:"count",measure:"",
  out:"",raw:"",scale:"linear",divisor:1,digits:-1
};
const rollupOps=[["count","记录数"],["distinct","去重计数"],["percent","占来源范围 %"],
  ...Object.entries(statLabels).filter(([k])=>k!=="weighted")];
function rollupColumns(table,rows) {
  const layers=f.layers.filter(l=>l.data===table);
  const blocked=new Set(["id"]), plotted=new Set(), coords=new Set();
  for (const l of layers) {
    const e=l.encode;
    for (const k of [e.name,e.group,e.bundle,e.vertexIds,l.layout?.from,l.layout?.to]) blocked.add(k);
    for (const key of ["x","y","x2","y2","text"]) if (typeof e[key]==="string") {
      plotted.add(e[key]);
      if (key!=="text") coords.add(e[key]);
    }
    for (const x of Object.values(e)) if (x?.field) plotted.add(x.field);
  }
  const scalar=linkColumns(rows);
  const allowed=scalar.filter(([k])=>!blocked.has(k) && rows.every(r=>k in r && (typeof r[k]==="string" || Number.isFinite(r[k]))));
  return {output:allowed.filter(([k])=>plotted.has(k)),also:allowed,scalar,coords};
}
function summaryText(spec,row,enc) {
  const key=enc.text,value=field(row,key),o=spec?.data && rec.get("A."+spec.data);
  if (o?.result && [o.val.out,o.val.raw].includes(key) && Number.isFinite(value))
    return o.val.digits<0 ? String(+value.toPrecision(10)) : value.toFixed(o.val.digits);
  return String(value);
}
function rollupBucket(v,rows,items) {
  if (v.match==="all") return items.map(()=>rows);
  if (v.match==="key") {
    const index=new Map();
    for (const r of rows) for (const k of new Set([r[v.key],v.other?r[v.other]:null])) {
      if (k==null || k==="") continue;
      if (!index.has(k)) index.set(k,[]);
      index.get(k).push(r);
    }
    return items.map(r=>index.get(r[v.targetKey])||[]);
  }
  const by=rows.filter(r=>Number.isFinite(r[v.key])).sort((a,b)=>a[v.key]-b[v.key]);
  function locate(bound,after) {
    let a=0,b=by.length;
    while (a<b) {
      const mid=(a+b)>>>1, n=by[mid][v.key];
      if (n<bound || (after && n===bound)) a=mid+1;
      else b=mid;
    }
    return a;
  }
  return items.map(r=>by.slice(locate(r[v.low],v.closure==="right"),locate(r[v.high],v.closure==="right")));
}
function rollupMetric(rows,v,total) {
  if (v.op==="count") return rows.length;
  if (v.op==="percent") return total ? 100*rows.length/total : null;
  if (v.op==="distinct") return new Set(rows.map(r=>r[v.measure]).filter(x=>x!=null && x!=="")).size;
  return summarizeRows(rows,{statOp:v.op,statField:v.measure}).value;
}
function rollupReason(o) {
  const {rows,table}=o,v=o.effective||o.val;
  if (v.scopeFrom && !o.effective) return "跟随的汇总未生效。请确认来源相同且未串联，或改为单独设置。";
  const source=f.layers.find(l=>l.id===v.source), input=rec.get("paper").baseTables[source?.data];
  if (!source || !input?.length || source.data===table) return "请选择另一张表中的来源图层。";
  if (regionDefs().some(r=>f.layers.find(l=>l.id===r.layer)?.data===table))
    return "结果表正用于统计选区，请另选一张结果表，避免循环计算。";
  if (v.scope==="region" && !availableWindows(source).some(([id])=>id===v.window)) return "请在来源表中选择有效选区。";
  const has=(rows,k)=>k && rows.some(r=>Object.hasOwn(r,k));
  if (v.match!=="all" && !has(input,v.key)) return "请选择来源字段。";
  if (v.match==="key" && ((!has(rows,v.targetKey)) || (v.other && !has(input,v.other)))) return "请核对两个表中的匹配字段。";
  if (v.match==="range" && (!input.some(r=>Number.isFinite(r[v.key])) ||
    !rows.every(r=>Number.isFinite(r[v.low]) && Number.isFinite(r[v.high]) && r[v.low]<r[v.high])))
    return "分箱需要数值字段，且每行下限必须小于上限。";
  if (!["count","percent"].includes(v.op) && (v.op==="distinct" ? !has(input,v.measure) : !input.some(r=>Number.isFinite(r[v.measure]))))
    return "请选择适用于该统计量的来源字段。";
  const cols=o.fields??=rollupColumns(table,rows);
  if (!cols.output.some(([k])=>k===v.out)) return "请选择由图层使用的输出字段。";
  if (v.raw && (v.raw===v.out || !cols.also.some(([k])=>k===v.raw))) return "原值字段应与绘图输出不同。";
  if (v.match==="range" && [v.low,v.high].some(k=>k===v.out || k===v.raw)) return "不要用输出覆盖分箱边界。";
  if (v.match==="key" && (v.targetKey===v.out || v.targetKey===v.raw)) return "请把统计结果写入匹配字段以外的列。";
  for (const layer of f.layers) {
    if (layer.data!==table) continue;
    for (const k of ["x","x2","y","y2"]) {
      if (![v.out,v.raw].includes(layer.encode[k])) continue;
      const axis=rec.get(axisRef(axisFor(layer,k[0])));
      if (axis?.cat || axis?.compaction?.removed.length)
        return "输出会覆盖分类或已收拢的位置。请选择数值轴或文字字段。";
    }
  }
  return "";
}
function applyRollups(tables) {
  const result={...tables};
  const seen=new Set(), pending=[];
  for (const l of f.layers) {
    const table=l.data;
    if (seen.has(table)) continue;
    seen.add(table);
    const id="A."+table,rows=tables[table];
    register(id,"数据汇总 · "+table,"rollup",{...rollupDefaults,...f.aggregates?.[table]},
      {tree:false,table,rows});
    pending.push(rec.get(id));
  }
  pending.sort((a,b)=>Number(!!a.val.scopeFrom)-Number(!!b.val.scopeFrom));
  for (const o of pending) {
    const {table,rows}=o;
    const ref=populationReference(o,o.val.source,o.val.scopeFrom);
    if (ref) o.effective={...o.val,scope:ref.scope,window:ref.window};
    const v=o.effective||o.val;
    if (!v.enabled) continue;
    const reason=rollupReason(o);
    if (reason) {o.relationIssue="汇总暂停，保留原值。"+reason; continue;}
    const input=populationRows(v.source,v.scope,v.window);
    if (!input) continue;
    const buckets=rollupBucket(v,input,rows), matched=new Set(), values=[];
    let error="";
    const layers=f.layers.filter(l=>l.data===table);
    for (let i=0;i<rows.length;i++) {
      for (const r of buckets[i]) matched.add(r.id);
      const value=rollupMetric(buckets[i],v,input.length);
      let y=value==null ? null : value/v.divisor;
      if (v.scale==="sqrt" && y!=null) y=Math.sqrt(y);
      const row={...rows[i],[v.out]:y??"—"};
      if (v.raw) row[v.raw]=value??"—";
      if (y!=null && !Number.isFinite(y)) error="缩放或开方结果无效。";
      for (const layer of layers) for (const a of ["x","y","x2","y2"]) {
        const key=layer.encode[a];
        if (key!==v.out && key!==v.raw) continue;
        const axis=rec.get(axisRef(axisFor(layer,a[0])));
        const radial=layer.space && f.spaces?.find(s=>s.id===layer.space)?.kind==="polar" && a[0]==="y";
        if (!Number.isFinite(row[key]) || (radial && row[key]<0) || (axis?.val.axisScale==="log" && row[key]<=0))
          error="结果含空值或不适用于当前坐标。可改为输出到文字、调整计算方式或恢复线性轴。";
      }
      values.push(row);
    }
    if (error) {o.relationIssue="汇总暂停，保留原值。"+error; continue;}
    result[table]=values;
    const handwritten=layers.filter(l=>l.mark==="text" && [v.out,v.raw].includes(l.encode.text))
      .flatMap(l=>rows.map(r=>"M."+l.id+"."+r.id)).filter(id=>E[id]?.text!=null || E[id]?.bindText);
    o.result={scope:v.scope,n:input.length,matched:matched.size,bins:values.length,handwritten};
    reviewCoverage(o,input,buckets,matched);
    o.info=populationOptions.find(([k])=>k===v.scope)?.[1]+" · 来源 "+input.length+
      " 行，匹配 "+matched.size+" 行，输出 "+values.length+" 行";
  }
  return result;
}
function layerRollup(layer) {
  const o=rec.get("A."+layer.spec.data);
  if (!o || !f.layers.some(l=>l.data!==o.table)) return "";
  return rollupPanel(o);
}
function rollupPanel(o) {
  const {val:v,id,table,rows}=o, c=controls(id,v);
  const options=f.layers.filter(l=>l.data!==table);
  const select=[["","选择来源…"],...options.map(l=>[l.id,esc(l.name)+" · "+esc(l.data)])];
  let body=c.choice("source","来源图层",select);
  const spec=options.find(l=>l.id===v.source);
  if (spec) {
    const inputs=rec.get("paper").baseTables[spec.data], keys=linkColumns(inputs);
    const cols=o.fields??=rollupColumns(table,rows);
    const numbers=cols.scalar.filter(([k])=>rows.every(r=>Number.isFinite(r[k])));
    const vals=keys.filter(([k])=>inputs.some(r=>Number.isFinite(r[k])));
    const choose=(key,name,opts)=>c.choice(key,name,[["","请选择…"],...opts]);
    body+=scopeChoice(o,spec.id,v.scopeFrom,"scopeFrom")+
      (v.scopeFrom?"":populationPanel(id,spec.id,v.scope,v.window,"scope","window"))+
      c.choice("match","如何分组",[["key","字段匹配"],["range","按区间分箱"],["all","所有行合计"]]);
    if (v.match==="key") body+=choose("key","来源字段",keys)+
      c.choice("other","第二个来源字段",[["","不使用"],...keys.filter(([k])=>k!==v.key)])+
      choose("targetKey","本表匹配字段",cols.scalar)+
      "<small>任一来源字段与本表值相同即计入。同一行在同一项下只计一次。</small>";
    if (v.match==="range") body+=choose("key","分箱数值",vals)+choose("low","本表下限",numbers)+
      choose("high","本表上限",numbers)+c.choice("closure","边界规则",[["left","含左端，不含右端"],["right","含右端，不含左端"]]);
    body+=c.choice("op","统计量",rollupOps);
    if (!["count","percent"].includes(v.op)) body+=choose("measure","统计字段",v.op==="distinct"?keys:vals);
    body+=choose("out","本表绘图字段",cols.output)+
      c.choice("scale","输出形式",[["linear","数值 ÷ 除数"],["sqrt","√（数值 ÷ 除数）"]])+
      c.num("divisor","除数",1e-12,1e12,"any",1,false)+
      c.choice("raw","另存未缩放值",[["","不使用"],...cols.also.filter(([k])=>k!==v.out)]);
    if (f.layers.some(l=>l.data===table && l.mark==="text" && [v.out,v.raw].includes(l.encode.text)))
      body+=c.num("digits","文字小数位",-1,10,1,-1,false)+"<small>−1 为自动。只调整文字精度，绘图和下载的数值不取整。</small>";
    const handwritten=o.result?.handwritten||[];
    if (handwritten.length)
      body+='<small class="warning">有 '+handwritten.length+" 项使用手写文字或自定绑定。请核对内容。</small>"+
        layerPick(handwritten[0],"查看第一项覆盖");
    const reason=rollupReason(o);
    body+=(reason && !v.enabled ? '<small>'+esc(reason)+'</small>' : c.bool("enabled","启用动态汇总"))+
      (o.info?'<small>'+esc(o.info)+'</small>':"")+
      (o.relationIssue?'<small class="warning">'+esc(o.relationIssue)+'</small>':"")+
      "<small>共用结果表 "+esc(table)+" 的图层一起更新。保留原始输入与手写文字。分箱沿用已有区间，不补造缺失分组。可在绘图数据中对照计算表和原始表。</small>"+
      button("rollup-reset-"+id,"恢复原始配置");
  } else body+="<small>可按另一张表的字段、区间或选区重新计算。默认保留输入数值。</small>";
  return section("按数据更新汇总",body,!!v.source,"rollup-"+id);
}
function rollupSetting(o,key,value) {
  const patch={[key]:value};
  if (key==="source" && value!==o.val.source) Object.assign(patch,{scope:"all",window:"",scopeFrom:"",key:"id",other:"",measure:"",enabled:false});
  if (key==="match") Object.assign(patch,{enabled:false});
  if (key==="scope" && value==="region") patch.window=availableWindows(f.layers.find(l=>l.id===o.val.source))[0]?.[0]||"";
  if (key==="out" && value===o.val.raw) patch.raw="";
  if (key==="key" && value===o.val.other) patch.other="";
  put(o.id,patch);
  return true;
}
function rollupAction(a) {
  if (a.startsWith("rollup-open-")) {
    const table=a.slice("rollup-open-".length), spec=f.layers.find(l=>l.data===table);
    if (spec) revealSetting({id:"L."+spec.id,target:"A."+table,prop:"scope"});
    return;
  }
  if (a.startsWith("rollup-reset-")) return act(()=>{delete E[a.slice("rollup-reset-".length)];});
}
