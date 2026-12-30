function importTemplate(adapter,json) {
  let contents, type, ext;
  const rows=adapter.rows;
  if (json) {
    contents=JSON.stringify(rows,null,2);
    ext=".json";type="application/json";
  } else {
    const fields=[...new Set(rows.flatMap(row=>Object.keys(row)))];
    const cell=v=>{
      const s=typeof v==="object"&&v!=null?JSON.stringify(v):String(v??"");
      if (typeof v==="string" && /^[\s]*[=+\-@]/.test(s))
        throw Error("表中含可能被电子表格当作公式的文本。请下载 JSON 模板以保留原值。");
      return '"'+s.replaceAll('"','""')+'"';
    };
    contents="\ufeff"+[fields.map(cell).join(","),...rows.map(r=>fields.map(k=>cell(r[k])).join(","))].join("\r\n");
    ext=".csv";type="text/csv;charset=utf-8";
  }
  download(adapter.key+"_输入模板"+ext,contents,type);
}
function openImport(dropFile) {
  if (!dialogReady()) return;
  const adapters=tableAdapterList();
  if (!adapters.length) return notify("本图没有可替换的绘图输入。");
  const selectedTable=$("#recordTable")?.value;
  let key=selectedTable?.startsWith("T.")?selectedTable.slice(2):rec.get(selectedTable||selected.at(-1))?.spec?.data;
  const option=(v,t,selected=false)=>`<option value="${esc(v)}"${selected?" selected":""}>${esc(t)}</option>`;
  const table=adapters.find(t=>t.key===key)||adapters[0];
  popup("导入新表 · "+f.name,`<section id="tableImport" class="draft">
    <div class="importSteps">${["选择表格","核对记录与样式","预览并应用"].map((v,i)=>`<span>${i+1}　${v}</span>`).join("")}</div>
    <div id="readTable" class="draftSplit">
      <div>
        <label>替换哪张输入表<select id="replaceTable">${adapters.map(t=>option(t.key,t.name+" · "+t.rows.length+" 行",t===table)).join("")}</select></label>
        <small id="inputScope"></small>
        <div class="draftRow"><span>下载当前表</span><button id="csvTemplate">CSV 模板</button><button id="jsonTemplate">JSON 模板</button></div>
        <div class="filePick"><label>从本机选择表格<input id="inputTableFile" type="file" accept=".csv,.tsv,.txt,.xlsx,.json"></label>
          <small>支持 CSV、TSV、XLSX 和 JSON 行数组。仅在本机读取，首行为列名。</small>
          <label id="sheetPicker" hidden>工作表<select id="inputSheet"></select></label>
        </div>
        <details id="pastePanel"><summary>或从电子表格粘贴</summary>
          <textarea id="tableText" rows="4" placeholder="粘贴表头和数据行，保留 ID 列" aria-label="表格内容"></textarea>
          <button id="readPaste">读取粘贴内容</button></details>
        <label>更新方式<select id="tableUpdate"><option value="replace">整表替换 · 按新表顺序，移除缺少的记录</option>
          <option value="merge">按 ID 更新 · 保留其余记录，新记录追加</option></select></label>
        <label class="checkLine"><input id="keepExtra" type="checkbox">保留未映射的新列</label>
        <small>请用文本保存 ID，尤其是前导零和长编号。文件名与未选工作表不会写入作品。</small>
      </div>
      <div class="draftSide" id="mapFields"></div>
    </div>
    <div id="confirmStyles" hidden></div><div id="confirmData" hidden></div>
    <div class="draftActions"><div id="importError" role="status"></div>
       <button id="importBack" hidden>上一步</button>${button("close","取消")}<button class="primary" id="importNext" disabled>核对记录与样式</button></div>
    </section>`);
  const root=$("#tableImport"), next=$("#importNext"),back=$("#importBack"), error=$("#importError"),
    select=$("#replaceTable"), mapping=$("#mapFields"), sheet=$("#inputSheet"), method=$("#tableUpdate"),
    extra=$("#keepExtra"), paste=$("#tableText"), file=$("#inputTableFile");
  let adapter=table,input,book,version=0,busy=false,kinds,rows,diff,step=0,views,draft,model,source=f.source||"";
  const fail=(e)=>{error.textContent=e?.message||String(e||"");error.className=e?"notice-warn":"";};
  const alive=token=>token===version&&root.isConnected&&$("#modal").open;
  function drawMapping() {
    kinds=inputKinds(adapter);
    const fields=[...kinds.keys()];
    const types={string:"文字",number:"数值",boolean:"布尔",json:"JSON",mixed:"依原行"};
    next.disabled=!input||busy;
    mapping.innerHTML='<b>对应字段</b><small>记录 ID 决定手调样式归属。请核对同名字段的含义、类型和单位。</small>';
    if (input) mapping.insertAdjacentHTML("beforeend",`<p class="calm">读入 ${input.rows.length} 行 · ${input.names.length} 列 ${esc(input.notice||"")}</p>`);
    const controls=fields.map((key,i)=>{
      const m=kinds.get(key);
      const sample=adapter.rows.find(r=>r[key]!=null)?.[key];
      const old=sample==null?"—":typeof sample==="object"?JSON.stringify(sample).slice(0,48):String(sample);
      let col=input?.names.indexOf(key)??-1;
      if (input && col<0) {
        const alike=input.names.filter(k=>k.toLowerCase()===key.toLowerCase());
        if (alike.length===1) col=input.names.indexOf(alike[0]);
      }
      const from=input?`<select aria-label="${esc(key)} 对应列" data-col="${i}">${option(-1,i?"沿用同 ID 原值":"请选择 ID 列",col<0)}${input.names.map((k,j)=>option(j,k,col===j)).join("")}</select>`:"";
      const type=input&&i&&!adapter.fixed?`<select aria-label="${esc(key)} 类型" data-type="${i}">${Object.entries(types).filter(([k])=>k!=="mixed"||m.kind===k).map(([k,t])=>option(k,t,m.kind===k)).join("")}</select>`:`<span>${types[m.kind]}</span>`;
      return `<div class="fieldMap"><div><strong>${esc(i?key:"记录 ID")}</strong><small title="${esc(old)}">${esc(old)}</small></div>${from}${type}</div>`;
    }).join("");
    mapping.insertAdjacentHTML("beforeend",`<div class="mapList${input?"":" noFile"}">${controls}</div><div id="inputPreview"></div>`);
    if (input) {
      const asText=x=>x==null?"":(typeof x==="object"?JSON.stringify(x):String(x)).slice(0,100);
      $("#inputPreview").innerHTML='<details><summary>查看新表前 5 行</summary><div class="sampleTable"><table>'+
        [input.names,...input.rows.slice(0,5)].map(r=>"<tr>"+input.names.map((_,j)=>"<td>"+esc(asText(r[j]))+"</td>").join("")+"</tr>").join("")+"</table></div></details>";
    }
  }
  function target() {
    adapter=adapters.find(t=>t.key===select.value);
    const names=adapter.related.join("、")||"作为计算或辅助输入使用";
    $("#inputScope").textContent=(adapter.fixed?"按原有位置 ID 更新数值，保持原分组、行列和对象数量。":"使用此表的图层　")+names;
    method.value=adapter.fixed?"merge":"replace";
    extra.parentElement.hidden=!!adapter.fixed;
    extra.checked=false;fail(); drawMapping();
  }
  function invalidate() {
    version++; input=null;book=null;busy=false;
    $("#sheetPicker").hidden=true;
    next.disabled=true;fail();drawMapping();
  }
  async function read(resolve,reset=true) {
    if (reset) invalidate();
    const token=++version;
    busy=true;input=null;drawMapping();fail();
    error.textContent="正在读取本地表格…";
    try {
      if (reset) {
        const b=await resolve();
        if (!alive(token)) return;
        book=b;
        sheet.innerHTML=b.sheets.map((n,i)=>option(i,n)).join("");
        $("#sheetPicker").hidden=!b.sheets.length;
      }
      const table=await book.table(+sheet.value);
      if (!alive(token)) return;
      input=table; fail();
    } catch(e) { if (alive(token)) { file.value=""; fail(e); } }
    finally { if (alive(token)) {busy=false;drawMapping();} }
  }
  select.onchange=target;
  file.onchange=()=>{
    const selectedFile=file.files[0];
    if (!selectedFile) return invalidate();
    paste.value="";
    read(()=>localTable(selectedFile));
  };
  paste.oninput=()=>{file.value="";invalidate();};
  sheet.onchange=()=>read(null,false);
  $("#readPaste").onclick=()=>{
    file.value="";
    if (paste.value.length>inputLimit) {invalidate();fail("粘贴内容过大。");return;}
    read(()=>({sheets:[],table:()=>textTable(paste.value)}));
  };
  for (const kind of ["json","csv"]) $("#"+kind+"Template").onclick=()=>{
    try {importTemplate(adapter,kind==="json"); fail();}
    catch(e){fail(e);}
  };
  function advance(n) {
    step=n;
    $$("#tableImport .importSteps span").forEach((el,i)=>el.classList.toggle("active",i===step));
    ["readTable","confirmStyles","confirmData"].forEach((k,i)=>$("#"+k).hidden=i!==step);
    back.hidden=!step;next.disabled=!input;
    next.textContent=["核对记录与样式","预览替换效果","应用到本图"][step];
    fail();$("#modal").scrollTop=0;
  }
  function mapRows() {
    const map=new Map([...kinds].map(([k,v],i)=>[k,{...v,col:+mapping.querySelector("[data-col='"+i+"']").value,
      kind:mapping.querySelector("[data-type='"+i+"']")?.value||v.kind}]));
    rows=mappedRows(adapter,input,map,method.value==="merge",extra.checked);
    diff=importDiff(adapter,rows);
    model=adapter.project(rows);
    renderChoices($("#confirmStyles"),adapter,diff,rows,()=>fail());
    advance(1);
  }
  function preview() {
    const edits=moveOverrides(adapter,diff);
    checkReplacement(model,edits);
    draft=isolatedScene(model,edits,null,true);
    const change=diff.change;
    const modifies=change.added||change.removed||change.changed||change.reordered;
    const warnings=draft.records.get("paper").dataWarnings||[];
    const counts=name=>diff.items.filter(x=>x.choice===name).length;
    const attached=(f.transforms||[]).filter(t=>t.source===adapter.key).map(t=>rec.get("calc."+t.id)?.name||t.op);
    const calculations=[...draft.records.values()].filter(o=>o.result || o.summary || o.population!=null).map(o=>o.name);
    const captions=[...draft.records.values()].filter(o=>o.kind==="text"&&!o.val.hide&&!o.blocked&&!o.liveLabel&&!o.val.bindText&&
      !o.spec && (["title","sub"].includes(o.id)||o.val.text!==o.def.text||o.vector&&/\d/.test(o.val.text||"")));
    const other=adapters.filter(t=>t.key!==adapter.key);
    const staticText=captions.slice(0,24).map(o=>`<li>${esc(o.name)}　${esc(String(o.val.text||"").slice(0,240))}</li>`).join("");
    const checks=(model.tests||[]).map(t=>`<li>${esc(model.labels?.[t.i]??t.i)}　${esc(model.groups?.[t.a]?.name??t.a)} / ${esc(model.groups?.[t.b]?.name??t.b)}　${esc(t.label)}</li>`).join("");
    const crossChecks=other.map(t=>`<li>${esc(t.name)} · ${t.rows.length} 行　${esc(t.related.join("、"))}</li>`).join("");
    $("#confirmData").innerHTML=`<div class="draftSplit">
      <div><div id="importViews"></div><small>${esc(adapter.name)} · ${adapter.rows.length} → ${rows.length} 行　手调保留 ${counts("keep")}　转移 ${counts("move")}　放弃 ${counts("drop")}</small></div>
      <div class="draftSide">
        <b>数值与关联</b>${showReadings(readingChanges(sceneReadings(),draft.readings))}
        ${warnings.map(o=>`<p class="notice-warn">${esc(o.relationIssue)}</p>`).join("")}
        <small>本地重新绘制依赖这张表的对象。${adapter.fixed?"按原有规则更新内置汇总。":""}${attached.length?"本地重算　"+esc(attached.join("、")):""}${calculations.length?"<br>当前图内的读数　"+esc([...new Set(calculations)].slice(0,12).join("、")):""}</small>
        <div class="importCaution"><b>需要人工核对</b>
          <p>仅更新所选表。其他输入表、外部分析、检验标记和手写说明不会按新数据自动重算。请核对单位、筛选范围及同 ID 的实际含义。</p>
          ${checks?`<details open><summary>需另行检验 · ${model.tests.length} 项</summary><ul>${checks}</ul></details>`:""}
          ${staticText?`<details><summary>检查固定文字与数值 · ${captions.length} 项</summary><ul>${staticText}</ul>${captions.length>24?"仅列前 24 项。":""}</details>`:""}
          ${crossChecks?`<details><summary>未换入新数据的表 · ${other.length} 张</summary><ul>${crossChecks}</ul></details>`:""}
        </div>
        <label>图中数据来源说明<textarea id="importSource" rows="2" maxlength="8000">${esc(source)}</textarea></label>
        <small>保存可编辑版会包含当前表的全部记录，包括隐藏项。可用一次撤销还原本次换表。</small>
      </div></div>`;
    views=draftViews($("#importViews"));views.update(draft.svg);
    advance(2);
    const update=()=>{
      source=$("#importSource").value;
      next.disabled=!modifies && source===(f.source||"") && JSON.stringify(edits)===snapshot();
      fail(next.disabled?"新表与当前图一致，没有需要应用的修改。":"");
    };
    $("#importSource").oninput=update;update();
  }
  next.onclick=()=>{
    try {
      fail();
      if (step===0) return mapRows();
      if (step===1) return preview();
      if (step===2 && draft) {
        if (source!==(f.source||"")) model.source=source;
        const {added,removed,changed,reordered}=diff.change;
        if (added||removed||changed||reordered||source!==(f.source||"")) {
          $("#modal").close();
          commitModel(model,draft.edits);
        } else applyDraft(draft);
        notify("已更新本图的 "+adapter.name+"，可用 Ctrl + Z 撤销。");
      }
    } catch(e) {fail(e);}
  };
  back.onclick=()=>{
    if (step===2) {views?.dispose(); $("#confirmData").replaceChildren(); draft=null;}
    advance(step-1);
  };
  target();advance(0);
  if (dropFile) read(()=>localTable(dropFile));
}

// One decision per affected graphic identity, including its attached labels.
// A destination can be entered even when a table has too many rows for a list.
function renderChoices(root,adapter,diff,rows,clearError) {
  const {change,items}=diff, newRows=new Map(rows.map(r=>[r.id,r]));
  root.innerHTML=`<div class="draftSplit">
    <div class="draftSide"><b>${esc(adapter.name)} · ${adapter.rows.length} → ${rows.length} 行</b>
      <div id="dataDiff"></div>
      ${change.reordered?'<small class="notice-warn">新表的行顺序有变化，将按新顺序绘制。单项设置仍按 ID 归属。</small>':""}
      <small>单项设置含位置、显隐、样式及附加数据标注。迁移会改变这些设置的归属。节点、连线和跨层集合仍按各自的字段关联。整组和整层设置保留。</small>
    </div>
    <div class="draftSide"><b>逐项确认手调设置 · ${items.length}</b>
      ${items.length?`<p>同 ID 内容变化时请核对身份。失去原 ID 的设置需指定新归属或放弃。不同图层可分别处理。</p>
        <div class="draftRow"><button id="keepMatching">保留全部同 ID</button><button id="dropMissing">放弃缺失项</button><button id="dropAll">放弃全部单项</button></div>
        <div class="draftRow"><input type="search" aria-label="查找手调项" placeholder="搜索 ID 或图层" id="styleFilter"><select id="decisionFilter" aria-label="筛选手调状态">
          <option value="all">全部</option><option value="changed">有变化</option><option value="pending">待确认</option><option value="missing">缺失</option></select></div>
        <small id="decisionsLeft" role="status"></small>
        <div id="styleDecisions"></div><div class="draftRow"><button id="choicesPrev">上一页</button><span id="choicesPage"></span><button id="choicesNext">下一页</button></div>
        <datalist id="moveIds">${rows.length>1000?"":rows.map(r=>`<option value="${esc(r.id)}">${esc(r.name??r.text??"")}</option>`).join("")}</datalist>`:
        '<p class="calm">此表没有单独调整过的对象。分组与图层设置将沿用。</p>'}
    </div></div>`;
  showInputDiff([change],root.querySelector("#dataDiff"));
  if (!items.length) return;
  const box=$("#styleDecisions"), search=$("#styleFilter"), filter=$("#decisionFilter");
  const changes=new Map(change.changes.map(c=>[c.id,c]));
  const pageSize=20;
  let page=0;
  function stats(){
    $("#decisionsLeft").textContent="待确认 "+items.filter(x=>x.choice==="pending").length+
      "　保留 "+items.filter(x=>x.choice==="keep").length+"　转移 "+items.filter(x=>x.choice==="move").length+
      "　放弃 "+items.filter(x=>x.choice==="drop").length;
  }
  function show(){
    const word=search.value.trim().toLowerCase();
    const shown=items.filter(x=>(filter.value==="all"||x[filter.value]||x.choice===filter.value)&&
      [x.name,x.id,x.layer].join(" ").toLowerCase().includes(word));
    const total=Math.ceil(shown.length/pageSize);
    page=clamp(page,0,Math.max(0,total-1));
    $("#choicesPage").textContent=shown.length?"第 "+(page+1)+" / "+total+" 页":"没有匹配项";
    $("#choicesPrev").disabled=!page;
    $("#choicesNext").disabled=page>=total-1;
    box.replaceChildren();stats();
    for (const item of shown.slice(page*pageSize,(page+1)*pageSize)) {
      const row=document.createElement("article"), change=changes.get(item.id);
      row.dataset.styleId=item.obj;
      const status=item.missing?"旧 ID 缺失":change?"核对同 ID 归属":"同 ID 未变";
      const fields=item.styles.flatMap(k=>Object.keys(E[k]||{}));
      row.innerHTML=`<div class="draftRow"><strong>${esc(item.name)} · ${esc(item.id)}</strong><span>${status}</span></div>
       <small>${esc([...new Set(fields)].join("、"))}${item.tags.length?" · "+item.tags.length+" 组标注":""}</small>
       <div class="draftRow"><select aria-label="${esc(item.obj)} 的设置"><option value="pending">待确认</option>
         ${item.missing?"":'<option value="keep">保留在同 ID</option>'}<option value="move">转移到…</option><option value="drop">放弃此项</option></select>
         <input type="text" aria-label="新归属 ID" list="moveIds" placeholder="新归属 ID" value="${esc(item.dest)}"></div><small class="moveNote"></small>`;
      const select=row.querySelector("select"), dest=row.querySelector("input");
      select.value=item.choice;
      function update() {
        item.choice=select.value;item.dest=dest.value;
        dest.hidden=item.choice!=="move";
        const r=newRows.get(item.dest.trim()), desc=r?.name??r?.text??r?.id;
        row.querySelector(".moveNote").textContent=!dest.hidden?(r?"目标　"+desc:"新表中没有这个 ID"):"";
        row.classList.toggle("pending",item.choice==="pending");
        stats();
      }
      select.onchange=dest.oninput=()=>{clearError();update();};
      update();box.append(row);
    }
  }
  search.oninput=filter.onchange=()=>{page=0;show();};
  $("#choicesPrev").onclick=()=>{page--;show();};
  $("#choicesNext").onclick=()=>{page++;show();};
  for (const [id,fn] of [["keepMatching",x=>!x.missing?"keep":x.choice],["dropMissing",x=>x.missing?"drop":x.choice],["dropAll",()=>"drop"]])
    $("#"+id).onclick=()=>{for (const x of items) x.choice=fn(x);clearError();show();};
  show();
}

function setupFileDrop(){
  const stage=$("#viewport");
  document.addEventListener("dragover",e=>{
    if (!e.dataTransfer?.types.includes("Files")) return;
    e.preventDefault();
    const allowed=canImportTable()&&!$("#modal").open&&stage.contains(e.target);
    stage.classList.toggle("dragTable",allowed);e.dataTransfer.dropEffect=allowed?"copy":"none";
  });
  document.addEventListener("dragleave",e=>{
    if (!stage.contains(e.relatedTarget)) stage.classList.remove("dragTable");
  });
  document.addEventListener("drop",e=>{
    stage.classList.remove("dragTable");
    if (!e.dataTransfer?.files?.length) return;
    if (e.target.matches('input[type="file"]')) return;
    e.preventDefault();
    if ($("#modal").open||!stage.contains(e.target)) return;
    if (e.dataTransfer.files.length!==1) return notify("请每次导入一张表。");
    const file=e.dataTransfer.files[0];
    if (!/\.(csv|tsv|txt|xlsx|json)$/i.test(file.name)) return notify("支持 CSV、TSV、XLSX 或 JSON 数据表。");
    openImport(file);
  });
}
