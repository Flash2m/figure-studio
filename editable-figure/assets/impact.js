// A draft gets a separate model, override object and scene registry. Keep
// committed DOM, history, figure selection and opening baseline untouched.
function isolatedScene(model, edits, mutate, collect = false) {
  const keep = { f, E, rec, paper, plot, mini, focusChar, selected, editing,
    activeVertex, activePathVertex, pendingPin, paintSelection, lastChoice };
  try {
    f = {...model, edits};
    E = edits;
    selected = selected.slice();
    editing = {reason:""};
    if (mutate) {
      scene(active,false,true);
      selected.forEach(loadPoint);
      if (mutate() === false) throw Error(editing.reason || "这项设置与当前范围或联动约束冲突，请调整后再试。");
    }
    const svg = scene(active,false,true);
    const issue = f.type === "layers" && brushLinks().length && brushAxisIssue();
    if (issue && (mutate || collect)) throw Error(issue);
    return {svg, edits:E, records:rec, page:paper, frame:plot,
      readings:collect ? sceneReadings() : null};
  } finally {
    ({ f, E, rec, paper, plot, mini, focusChar, selected, editing,
       activeVertex, activePathVertex, pendingPin, paintSelection, lastChoice } = keep);
  }
}
function applyDraft(draft) {
  $("#modal").close();
  act(() => { f.edits = E = draft.edits; });
}
function dialogReady() {
  if (regionDraft || drag) { notify("请先完成绘制，或按 Esc 取消"); return false; }
  if (editing) finishEdit();
  return true;
}
// Render previews as inert SVG images. Discard URLs on every change and
// close. They must never share IDs, hit targets or CSS with the working SVG.
function draftViews(root, current = $("#art svg").outerHTML, columns = true) {
  const modal = $("#modal");
  const urls = new Map();
  root.classList.add("draftViews");
  root.innerHTML = '<div class="viewTools"><button data-view-mode="old">当前</button><button data-view-mode="both">并排</button><button data-view-mode="new">修改后</button></div>'+
    '<div class="comparisons"><figure><figcaption>当前</figcaption><img alt="当前图"></figure><figure><figcaption>修改后</figcaption><img alt="待应用的预览"></figure></div>';
  const display = (key) => {
    root.dataset.view = key;
    for (const b of root.querySelectorAll("[data-view-mode]"))
      b.setAttribute("aria-pressed", b.dataset.viewMode === key);
  };
  root.querySelector(".viewTools").onclick = (e) => {
    const key=e.target.dataset.viewMode;
    if (key) display(key);
  };
  display(columns && innerWidth>720 ? "both" : "new");
  const replace = (i, svg) => {
    if (urls.has(i)) URL.revokeObjectURL(urls.get(i));
    const url = URL.createObjectURL(new Blob([svg], {type:"image/svg+xml;charset=utf-8"}));
    root.querySelectorAll("img")[i].src = url;
    urls.set(i,url);
  };
  const dispose=()=> {
    urls.forEach(url=>URL.revokeObjectURL(url)); urls.clear();
    modal.removeEventListener("close",dispose);
  };
  modal.addEventListener("close",dispose);
  replace(0,current);
  return {update(svg,before,rect){
    const crop=value=>rect ? value.replace(/viewBox="[^"]+" width="[^"]+" height="[^"]+"/,
      'viewBox="'+rect.join(" ")+'" width="'+rect[2]+'" height="'+rect[3]+'"') : value;
    if (before) replace(0,crop(before));
    replace(1,crop(svg));
  }, dispose};
}
function sceneReadings() {
  const out = new Map();
  for (const o of rec.values()) {
    if (o.scope==="item") continue;
    for (const [key,title,value] of bindingFields(o)) {
      if (key==="scopeEn" || key.startsWith("all_") || key.startsWith("visible_")) continue;
      const name=o.kind==="region" ? o.val.name||o.name : o.name;
      out.set(o.id+"|"+key,{id:o.id, name, title, value, key, kind:o.kind});
    }
  }
  return out;
}
function readingChanges(before, after) {
  const changes=[];
  for (const [k,m] of after) {
    const old=before.get(k);
    if (old && old.value!==m.value)
      changes.push({...m, old:old.value});
  }
  const priority = o => ["slots","visible"].includes(o.key) ? 0 :
    ["region","rollup","legend"].includes(o.kind) ? 1 : 2;
  return changes.sort((a,b)=>priority(a)-priority(b));
}
function showReadings(changes) {
  const fmt=v=>v==null?"—":typeof v==="number"?String(+v.toPrecision(8)):esc(v);
  const rows=changes.map(m=>{
    const delta=typeof m.value==="number" && typeof m.old==="number" ? m.value-m.old : null;
    return `<div class="reading" data-reading="${esc(m.id)}" data-metric="${esc(m.key)}"><span>${esc(m.name)}<small>${esc(m.title)}</small></span><b>${fmt(m.old)} → ${fmt(m.value)}</b>${delta==null?"":`<em>${delta>0?"+":""}${fmt(delta)}</em>`}</div>`;
  });
  if (!changes.length) return '<p class="calm">已跟踪的数值与统计范围未变</p>';
  return '<div class="readings">'+rows.slice(0,5).join("")+
    (rows.length>5?'<details><summary>还有 '+(rows.length-5)+' 项变化</summary>'+rows.slice(5).join("")+'</details>':"")+'</div>';
}
// Match objects by stable ID, not drawing order. Include resolved geometry,
// text and inherited opacity. Parent wrappers are not duplicate marks.
function visualItems(svg, records) {
  const out=new Map();
  // Lazy marks need readable names even when the user has never picked them.
  function title(id,o) {
    if (o) return objectTitle(o);
    const point=id.match(/^(g\.[\w-]+)\.p(\d+)$/);
    return point ? (records.get(point[1])?.name||point[1])+" · 点 "+(+point[2]+1) : id;
  }
  for (const el of svg.querySelectorAll("[data-id]")) {
    const id=el.dataset.id, o=records.get(id);
    if (!o && !/^g\.[\w-]+\.p\d+$/.test(id) || o?.scope==="layer" || o?.kind==="plot") continue;
    if (el.querySelector("[data-id],[data-cloud]")) continue;
    const alpha=o?.effectiveAlpha ?? 1;
    out.set(id,{name:title(id,o), id, value:el.outerHTML, alpha, text:el.textContent.trim()});
  }
  for (const [id,p] of records.get("paper")?.byPoint || []) {
    out.set(id,{name:title(id,records.get(id)),id,value:[p.x,p.y,p.r,p.angle,p.color,p.marker,p.stroke,p.width].join(" "),alpha:p.alpha,text:""});
  }
  return out;
}
function visualDelta(before,svg,records) {
  const temp=document.createElement("template");
  temp.innerHTML=svg;
  const after=visualItems(temp.content,records);
  const result=[];
  for (const [id,item] of before) {
    const now=after.get(id);
    if (!now) result.push({item,mode:"移出"});
    else if (item.value!==now.value || item.alpha!==now.alpha) {
      const changed=now.text!==item.text;
      result.push({item,mode:changed?"文字":"外观 / 位置", to:changed?now.text:undefined});
    }
  }
  for (const [id,item] of after) if (!before.has(id)) result.push({item,mode:"出现"});
  return result;
}
function showVisualDelta(root,rows) {
  if (!rows.length) {root.innerHTML='<small>未检测到独立图元变化，请查看上方对照。</small>';return;}
  const modes=["移出","出现","文字","外观 / 位置"].map(v=>[v,rows.filter(x=>x.mode===v).length]).filter(x=>x[1]);
  root.innerHTML=`<details class="affected"><summary>${modes.map(([k,n])=>k+" "+n).join("　")} · 逐项查看</summary>
    <div class="draftRow"><select aria-label="变化类型"><option value="">所有变化</option>${modes.map(([k,n])=>`<option>${k}</option>`).join("")}</select>
    <input type="search" placeholder="名称、文字或 ID" aria-label="查找受影响对象"></div><div class="changedList"></div><button data-more>显示更多</button></details>`;
  const q=root.querySelector("input"), mode=root.querySelector("select"), more=root.querySelector("button");
  function show(limit=35) {
    const word=q.value.trim().toLowerCase();
    const items=rows.filter(({item,mode:k,to})=>(!mode.value||mode.value===k) &&
      (!word||[item.id,item.name,item.text,to].join(" ").toLowerCase().includes(word)));
    root.querySelector(".changedList").innerHTML=items.slice(0,limit).map(({item,mode,to})=>
      `<div><b>${mode}</b> ${esc(item.name)} <code>${esc(item.id)}</code>${to!=null?`<div>${esc(item.text)} → ${esc(to)}</div>`:""}</div>`).join("") || "无匹配对象";
    more.hidden=limit>=items.length;
    more.onclick=()=>show(limit+50);
  }
  q.oninput=mode.onchange=()=>show();
  show();
}

function impactOptions(id, eye) {
  const obj=rec.get(id), options=new Map();
  const target=id||"plot";
  function add(el) {
    const {target:t,prop:key}=el.dataset;
    if (!t || !key || el.disabled || el.type==="range" || el.classList.contains("hex") ||
        ["char"].includes(t) || (eye && t!==id)) return;
    const row=el.closest(".row");
    const text=row?.querySelector("span")?.textContent || el.getAttribute("aria-label") || key;
    const label=t==="multi"?"已选 "+selected.length+" 项":rec.get(t)?.name||"";
    const field=el.cloneNode(true);
    field.value=el.value;
    if (el.type==="checkbox") field.checked=el.checked;
    for (const name of field.getAttributeNames()) if (name.startsWith("data-")) field.removeAttribute(name);
    field.id="proposedValue";
    field.setAttribute("aria-label","试调 · "+text);
    options.set(t+"|"+key,{target:t,key,label,text,field});
  }
  const treeEye=$('[data-hide="'+CSS.escape(target)+'"]');
  if (obj && (treeEye||canBundle(obj)||obj.scope==="subset")) {
    const el=document.createElement("input");
    el.type="checkbox"; el.dataset.target=target; el.dataset.prop="hide";
    el.checked=!!(obj.val.hide||obj.blocked||activeBundle(target)?.val.hide);
    el.setAttribute("aria-label","隐藏");
    add(el);
  }
  if (!eye) for (const el of $$("#fields [data-prop]")) add(el);
  if (obj && ("opacity" in obj.val||"alpha" in obj.val) && !options.has(target+"|opacity") && !options.has(target+"|alpha")) {
    const el=document.createElement("input");
    el.type="number"; el.min=0; el.max=1; el.step=.05;
    el.dataset.target=target; el.dataset.prop="opacity" in obj.val?"opacity":"alpha";
    el.value=obj.val[el.dataset.prop]??1;
    el.setAttribute("aria-label","只调不透明度");
    add(el);
  }
  const list=[...options.values()];
  const rank=({target:t,key})=>(t==="multi"?-10:t===target?0:10)+(key==="hide"?-2:key==="opacity"?-1:0);
  return list.sort((a,b)=>rank(a)-rank(b));
}
function previewImpact(id=panelObject()?.id, eye=false, prop="") {
  if (!dialogReady()) return;
  const source=rec.get(id), options=impactOptions(id,eye);
  if (!options.length) return notify("请先点选画布对象或图层，再预览要调的设置。");
  const before=sceneReadings(), visual=visualItems($("#art svg"),rec);
  popup("影响预览 · "+(source?.name||f.name),
    `<section id="impact" class="draft">
      <div class="draftSplit">
        <div><div id="impactViews"></div>
          <small>只调不透明度可保留原统计口径。隐藏可能改变可见记录、自动收紧的位置和联动读数。手写说明、外部计算结果需另行核对。</small></div>
        <div class="draftSide">
          <label>试调设置<select id="impactProp">${options.map((v,i)=>`<option value="${i}" data-key="${esc(v.target+"|"+v.key)}">${esc([v.label,v.text].filter(Boolean).join(" · "))}</option>`).join("")}</select></label>
          <div id="impactEdit"></div><div id="impactScope"></div>
          <div role="status" id="impactResult"></div><div id="impactObjects"></div>
        </div>
      </div>
      <div class="draftActions"><small>只在本图生效，可一步撤销</small>${button("close","取消")}<button class="primary" id="applyImpact" disabled>应用修改</button></div>
    </section>`);
  const views=draftViews($("#impactViews")), choose=$("#impactProp"), apply=$("#applyImpact"),
    result=$("#impactResult"), detail=$("#impactObjects"), scope=$("#impactScope");
  let choice, field, draft, timer;
  const refresh=()=>{
    clearTimeout(timer);
    if (!apply.isConnected || !$("#modal").open) return;
    const {target,key}=choice;
    apply.disabled=true; draft=null;
    detail.innerHTML="";
    try {
      let val=field.type==="checkbox"?field.checked:field.value;
      if (field.type==="number") {
        if (val===""||field.validity.badInput||field.validity.rangeOverflow||field.validity.rangeUnderflow)
          throw Error("请输入 "+field.min+" 到 "+field.max+" 之间的数值。");
        val=field.step==="1"?Math.round(+val):+val;
      }
      if (key==="direction") val=+val;
      const scopeId=scope.querySelector("select")?.value;
      const candidate=isolatedScene(currentModels[active],copy(E),()=>{
        if (key==="hide" && scopeId==="solo") { put(target,{solo:true,hide:val}); return true; }
        if (key==="hide" && scopeId) { put(scopeId,{hide:val}); return true; }
        if (key==="hide" && target!=="multi") return toggleVisibility(target,val);
        return setProp(target,key,val);
      },true);
      const readings=readingChanges(before,candidate.readings);
      const changes=visualDelta(visual,candidate.svg,candidate.records);
      views.update(candidate.svg);
      result.innerHTML=showReadings(readings);
      const labels=changes.filter(c=>c.mode==="文字" && /[0-9]/.test(c.to+c.item.text));
      if (labels.length) result.insertAdjacentHTML("beforeend",'<details class="numericChanges"><summary>含数字的文字变化 · '+labels.length+'</summary>'+
        labels.slice(0,50).map(({item,to})=>`<div>${esc(item.text)} → <strong>${esc(to)}</strong></div>`).join("")+
        (labels.length>50?"其余变化可在下方逐项查找。":"")+"</details>");
      if (key==="hide" && !val && (candidate.records.get(scopeId||target)?.blocked ||
          candidate.records.get(scopeId||target)?.missing))
        result.insertAdjacentHTML("afterbegin",'<p class="notice-warn">该对象仍受上级隐藏或关联条件限制，请检查上级。</p>');
      showVisualDelta(detail,changes);
      draft=candidate;
      apply.disabled=JSON.stringify(candidate.edits)===snapshot();
    } catch(err) {
      result.innerHTML='<p class="notice-warn">'+esc(err.message)+'</p>';
      views.update($("#art svg").outerHTML);
    }
  };
  function load(){
    choice=options[+choose.value]; const {key,target}=choice;
    const o=rec.get(target), box=$("#impactEdit");
    box.innerHTML=`<label><span>${esc(choice.text)}</span></label>`;
    field=choice.field.cloneNode(true);
    field.value=choice.field.value;
    if (field.type==="checkbox") field.checked=!choice.field.checked;
    else if (["opacity","alpha"].includes(key) && field.type==="number") field.value=+field.value===0?1:0;
    box.firstChild.append(field);
    scope.innerHTML="";
    if (key==="hide" && o) {
      let choices=[];
      const bundle=activeBundle(target);
      if (bundle) choices=[["","跟随集合 · "+bundle.name],["solo","仅此项，改为独立显隐"]];
      else if (o.kind==="dataGroup") {
        choices=[["","整个分组，沿用联动规则"],...[...rec.values()].filter(r=>r.scope==="subset" && r.groupId===target)
          .map(r=>[r.id,"仅 "+r.spec.name+" 中的本组"])];
      }
      if (choices.length>1) {
        scope.innerHTML='<label>作用范围<select id="impactReach">'+choices.map(([k,name])=>
          `<option value="${esc(k)}">${esc(name)}</option>`).join("")+'</select></label>';
        scope.firstChild.firstElementChild.onchange=refresh;
      }
    }
    field.oninput=()=>{clearTimeout(timer);apply.disabled=true;timer=setTimeout(refresh,160);};
    field.onchange=refresh;
    refresh();
  }
  apply.onclick=()=>{ if (draft&&!apply.disabled) applyDraft(draft); };
  choose.value=String(Math.max(0,options.findIndex(v=>v.target===id && v.key===prop)));
  choose.onchange=load;
  load();
}
function attachImpactButtons(pane) {
  for (const el of pane.querySelectorAll('[data-prop="hide"],[data-prop="compactEnabled"],[data-prop="scope"],[data-prop="countScope"]')) {
    const row=el.closest(".row");
    if (!row||!rec.has(el.dataset.target)) continue;
    const bar=document.createElement("div");
    bar.className="impactInline";
    row.before(bar); bar.append(row);
    bar.insertAdjacentHTML("beforeend",`<button data-impact="${esc(el.dataset.target)}" data-preview-key="${esc(el.dataset.prop)}" title="修改前查看影响范围" aria-label="修改前查看影响范围">${ic("impact")}</button>`);
  }
}
