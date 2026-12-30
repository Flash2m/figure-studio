// These are read-only checks. Never coerce identifiers, change a denominator
// or transfer an override on the strength of two similar labels.
function reviewCoverage(o,input,buckets,matched) {
  if (mini) return;
  const v=o.effective||o.val, issues=[];
  const missing=input.length-matched.size;
  if (missing) {
    issues.push("本次 "+input.length+" 行中有 "+missing+" 行未"+(v.match==="range"?"进入任何区间":"匹配到结果行")+"。");
    o.unmatched=input.filter(row=>!matched.has(row.id)).map(row=>row.id);
  }
  if (v.match==="key") {
    const keys=new Set(), repeated=new Set();
    let blanks=0;
    for (const row of o.rows) {
      const key=row[v.targetKey];
      if (key==null || key==="") {blanks++; continue;}
      if (keys.has(key)) repeated.add(key);
      keys.add(key);
    }
    const asText=new Set([...keys].map(String));
    let mismatches=0;
    for (const row of input) {
      if ([v.key,v.other].some(k=>k && row[k]!=null && row[k]!=="" &&
          !keys.has(row[k]) && asText.has(String(row[k])))) mismatches++;
    }
    if (mismatches) issues.push(mismatches+" 行存在文字相同、类型不同的值。核对数字和文本，未自动转换。");
    if (blanks) issues.push("结果表有 "+blanks+" 行缺少匹配值。");
    if (repeated.size) issues.push("结果表有 "+repeated.size+" 个重复匹配值，对应行会得到相同读数。");
    if (missing || mismatches || blanks || repeated.size) o.reviewProp="targetKey";
  }
  if (v.match==="range") {
    const excess=buckets.reduce((sum,b)=>sum+b.length,0)-matched.size;
    if (excess) issues.push("区间交叠，同一记录重复计入共 "+excess+" 次。");
    if (missing || excess) o.reviewProp="closure";
  }
  if (o.result.handwritten.length)
    issues.push(o.result.handwritten.length+" 项文字使用手写值或单独绑定，请核对是否跟随汇总。");
  if (issues.length) o.relationIssue=issues.join("");
}
function reviewDataLinks() {
  const page=rec.get("paper");
  const orphans=Object.keys(E).filter(k=>/^M\.[\w-]+\.[\w-]+$/.test(k) &&
    E[k] && Object.keys(E[k]).length && !rec.has(k));
  if (orphans.length) {
    page.orphans=orphans;
    page.relationIssue=orphans.length+" 项单独设置找不到原记录，已保留。请核对图层和记录 ID。";
  }
  const legend=rec.get("legend");
  if (legend?.overrides?.length)
    legend.relationIssue ||= legend.overrides.length+" 项手写图例覆盖了动态计数，保留手写值。";
  page.dataWarnings=[...rec.values()].filter(o=>o.relationIssue && ["rollup","legend","paper"].includes(o.kind));
}
function hasDataIssue() {
  return rec.get("paper")?.dataWarnings?.length||0;
}
function openDataReview() {
  if (f.type!=="layers") return;
  const page=rec.get("paper"),warnings=page.dataWarnings||[];
  const current=warnings.map((o,i)=>{
    const ids=o.orphans||o.unmatched||o.result?.handwritten||o.overrides||[];
    const sample=ids.length?'<details><summary>'+(o.orphans?"未归属的单项设置":o.unmatched?"未匹配的来源记录":"自定义文字")+
      ' · '+ids.length+'</summary><pre>'+esc(ids.join("\n"))+'</pre></details>':"";
    return '<article><strong>'+esc(o.id==="paper"?"记录归属":o.name)+'</strong><p>'+esc(o.relationIssue)+
      '</p>'+sample+(o.kind==="paper"?"":'<button data-review-link="'+i+'">定位设置</button>')+'</article>';
  }).join("");
  popup("核对数据 · "+f.name,'<div id="dataReview"><h3>当前图</h3>'+
    (current||'<p>未发现失去对应记录的单项设置或已配置汇总的匹配问题。</p>')+
    '<small>按图层和记录 ID 判断归属。原 ID 被另一条记录复用时，单项设置仍会沿用。手写标题、分析结论和数据含义需要人工确认。</small>'+
    '<div class="twobtn">'+button("importTable","导入新表")+'</div><h3>与旧版对照</h3><p>选择以前保存的 Figure Studio 图集或工程 JSON。按表名和记录 ID 比较输入，仅在本地读取，不更改当前图。</p>'+
    '<label class="dataFile">选择旧版文件<input type="file" accept=".html,.json" id="oldProject"></label><span id="oldName"></span>'+
    '<div id="oldPicker"></div><div id="dataDiff" aria-live="polite"></div>'+
    '<div class="twobtn">'+button("relations","联动设置")+button("close","返回编辑")+'</div></div>');
  const root=$("#dataReview");
  for (const btn of root.querySelectorAll("[data-review-link]"))
    btn.onclick=()=>revealSetting(relationTarget(warnings[+btn.dataset.reviewLink]));
  installInputDiff(root);
  $("#modal").scrollTop=0;
}

// Read only the JSON payload, including when the input is an offline editor.
// Keep the previous project outside the active document and its save history.
function parseComparisonInput(raw) {
  const text=raw.trim();
  const match=text.startsWith("<") && text.match(/<script id="project" type="application\/json">([\s\S]*?)<\/script>/);
  let d;
  try { d=JSON.parse(match?match[1]:text); } catch {}
  if (d?.version!==1 || !Array.isArray(d.figures))
    throw Error("请选择 Figure Studio 保存的可编辑 HTML 或工程 JSON。");
  const choices=d.figures.filter(fig=>fig?.type==="layers" && fig.data && typeof fig.data==="object" && !Array.isArray(fig.data));
  if (!choices.length) throw Error("文件中没有按表和记录 ID 组织的通用图层。");
  return choices;
}
function compareInputTables(previous,next=f,layers=f.layers) {
  const first=previous.data,second=next.data;
  const edited=new Map();
  const lookup=new Map(layers.map(l=>[l.id,l.data]));
  for (const [key,entry] of Object.entries(E)) {
    if (!key.startsWith("M.") || !entry || !Object.keys(entry).length) continue;
    const [,layer,row]=key.split("."),table=lookup.get(layer);
    if (!edited.has(table)) edited.set(table,new Set());
    edited.get(table).add(row);
  }
  function byId(rows) {
    const map=new Map();
    if (!Array.isArray(rows)) throw Error("旧版数据表格式无法识别。");
    for (const row of rows) {
      if (typeof row?.id!=="string" || !row.id || map.has(row.id))
        throw Error("存在缺失或重复的记录 ID，无法可靠对照。");
      map.set(row.id,row);
    }
    return map;
  }
  const tables=new Set([...Object.keys(second),...Object.keys(first)]);
  return [...tables].map(key=>{
    const hasOld=Object.hasOwn(first,key),hasNew=Object.hasOwn(second,key);
    const a=byId(hasOld?first[key]:[]),b=byId(hasNew?second[key]:[]);
    const changes=[];
    let kept=0,changed=0,added=0,removed=0,overrides=0;
    function record(mode,id,fields=[]) {
      const manual=!!edited.get(key)?.has(id);
      if (manual) overrides++;
      changes.push({mode,id,fields,manual,old:a.get(id),now:b.get(id)});
    }
    for (const [id,row] of b) {
      if (!a.has(id)) {added++;record("新增",id);continue;}
      const old=a.get(id);
      const diff=[...new Set([...Object.keys(old),...Object.keys(row)])]
        .filter(k=>!Object.hasOwn(row,k) || !Object.hasOwn(old,k) ||
          (row[k]!==old[k] && JSON.stringify(row[k])!==JSON.stringify(old[k])));
      if (!diff.length) {kept++;continue;}
      changed++;
      record("同 ID 变化",id,diff);
    }
    for (const id of a.keys()) if (!b.has(id)) {removed++;record("缺少",id);}
    return {key,hasOld,hasNew,kept,changed,added,removed,overrides,changes};
  });
}
function showInputDiff(diff,root) {
  const total=k=>diff.reduce((s,row)=>s+row[k],0);
  const badged=total("overrides");
  root.innerHTML='<p class="diffSummary">新增 '+total("added")+'　缺少 '+total("removed")+
    '　同 ID 内容变化 '+total("changed")+'　未变 '+total("kept")+'</p>'+
    (badged?'<p class="warning">其中 '+badged+' 条有变化的记录带单项设置，请确认 ID 仍代表同一对象。</p>':'')+
    '<small>行序、版式、统计参数和计算结果不参与比较。展开表名可查记录，点字段名可对照新旧值。ID 变更会显示为缺少和新增各一条。</small>';
  for (const d of diff) {
    if (!d.changes.length && d.hasOld && d.hasNew) continue;
    const box=document.createElement("details");
    const info=!d.hasOld?"新表":!d.hasNew?"缺少整表":"变动";
    box.innerHTML='<summary>'+esc(d.key)+' · '+info+' '+d.changes.length+' 条'+
      (d.overrides?" · 带单项设置 "+d.overrides+" 条":"")+'</summary>'+
      '<input type="search" placeholder="查记录 ID、字段或单项设置" aria-label="在变动记录中查找">'+
      '<div class="diffRows"></div><div class="diffPaging"><button>上一页</button><span></span><button>下一页</button></div>';
    const [prev,next]=box.querySelectorAll('button'),search=box.querySelector('input');
    let start=0, rows=d.changes;
    const cap=30;
    function value(row,key) {
      if (!Object.hasOwn(row,key)) return "〔无该字段〕";
      const text=JSON.stringify(row[key]);
      return esc(text.length>320?text.slice(0,320)+"…（仅预览）":text);
    }
    function changedFields(r) {
      if (!r.fields.length) return "";
      return '<details class="changes"><summary>'+esc(r.fields.join("、"))+'</summary>'+
        r.fields.map(k=>'<section><strong>'+esc(k)+'</strong><code>旧　'+value(r.old,k)+
          '</code><code>现　'+value(r.now,k)+'</code></section>').join("")+'</details>';
    }
    function draw() {
      box.querySelector('.diffRows').innerHTML=rows.slice(start,start+cap).map(r=>
        '<div><b>'+r.mode+'</b><code>'+esc(r.id)+'</code><div>'+(r.manual?'<em>单项设置</em> ':"")+changedFields(r)+'</div></div>').join("");
      prev.disabled=!start;
      next.disabled=start+cap>=rows.length;
      box.querySelector(".diffPaging span").textContent=rows.length?(start+1)+"–"+Math.min(start+cap,rows.length)+" / "+rows.length:"没有匹配记录";
      box.querySelector('.diffRows').scrollTop=0;
    }
    search.oninput=()=>{
      const q=search.value.trim().toLowerCase();
      rows=d.changes.filter(r=>(r.id+" "+r.mode+" "+r.fields+(r.manual?" 单项设置":"")).toLowerCase().includes(q));
      start=0;draw();
    };
    prev.onclick=()=>{start-=cap;draw();};
    next.onclick=()=>{start+=cap;draw();};
    draw();
    root.append(box);
  }
}
function installInputDiff(root) {
  const picker=root.querySelector("#oldPicker"),diff=root.querySelector("#dataDiff");
  let request=0;
  root.querySelector("#oldProject").onchange=async e=>{
    const file=e.target.files?.[0];
    if (!file) return;
    const token=++request;
    e.target.value="";
    root.querySelector("#oldName").textContent=file.name;
    picker.replaceChildren();
    diff.textContent="正在读取…";
    try {
      const raw=await file.text();
      if (request!==token || !root.isConnected || !$("#modal").open) return;
      const choices=parseComparisonInput(raw);
      picker.innerHTML='<label>旧版图形 <select aria-label="选择旧版图形"><option value="">请确认要对照的图形</option>'+
        choices.map((old,i)=>'<option value="'+i+'">'+(i+1)+" · "+esc(old.name)+'</option>').join("")+'</select></label>';
      const select=picker.querySelector("select"),same=choices.filter(g=>g.name===f.name);
      if (same.length===1) select.value=String(choices.indexOf(same[0]));
      select.onchange=()=>{
        if (!select.value) {diff.textContent="请选择旧版中对应的图形。";return;}
        try {showInputDiff(compareInputTables(choices[+select.value]),diff);}
        catch (err) {diff.textContent=err.message;}
      };
      select.onchange();
    } catch (err) {if (token===request) diff.textContent=err.message;}
  };
}

function dataReviewEntry() {
  const n=hasDataIssue();
  return '<button type="button" data-action="reviewData" class="reviewDataEntry'+(n?' warn':'')+'">'+
    (n?"核对数据 · "+n+" 处建议复核":"核对数据 · 对照旧版")+'</button>';
}
