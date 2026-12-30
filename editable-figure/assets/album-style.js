// Reuse appearance across figures by role. Never match row IDs or patch
// raw data, domain limits, bindings, node constraints, angles or positions.
const albumFields=new Set(("color ink stroke alpha opacity fillAlpha dotColor dotEdge errColor "+
  "font size labelColor bold italic spacing halo thick border dash marker dotBorder errWidth "+
  "gridColor gridWidth gridOpacity minorWidth minorOpacity tick leaderColor leaderWidth leaderDash").split(" "));
function albumSource(o) {
  if (!o || selected.length>1 || project.figures.length<2) return;
  let options=[],payload;
  if (o.kind==="group" || o.kind==="dataGroup") {
    options=[["group","同名分组 · "+o.name]];
    payload={values:{color:o.val.color}};
  } else {
    payload=availableSwatch(o);
    if (!payload) return;
    if (o.kind==="axis" || o.kind==="grid") {
      const axis=rec.get(swatchId(o));
      options=[[axis.hor?"x":"y","可见的 "+(axis.hor?"X":"Y")+" 轴"],["axes","所有可见坐标轴"]];
    } else if (["title","sub","axisx.title","axisy.title","legend","paper","series","rows","cols","anno","matrix"].includes(o.id))
      options=[[o.id,o.name]];
    else if (o.kind==="guide") options=[["guide",o.channel==="color"?"连续色标文字":"同类图例文字"]];
    else if (o.scope && o.mark) {
      if (o.spec) options.push(["named","同名"+markDefs[o.mark].name+"图层 · "+o.spec.name]);
      options.push(["layers","全部"+markDefs[o.mark].name+"图层"]);
    } else if (o.kind==="region") options=[["regions","选区边框"]];
    else if (o.kind==="text") options=[["layers","全部文字图层"]];
  }
  const values=Object.entries(payload.values).filter(([k,v])=>albumFields.has(k) && v!=null &&
    !(o.kind==="guide" && k==="thick") && !(o.kind==="series" && k==="color"));
  return values.length && options.length ? {o,options,values,type:payload.type} : null;
}
function albumDestinations(source,mode) {
  const {o,type}=source;
  const matches=[];
  for (const item of rec.values()) {
    if (mode==="x" || mode==="y" || mode==="axes") {
      if (item.kind!=="axis" || item.val.hide || mode!=="axes" && item.key!==mode) continue;
      if (o.kind==="grid" && !rec.has(item.gridId)) continue;
    } else if (mode==="group") {
      if (!["group","dataGroup"].includes(item.kind) || item.name!==o.name) continue;
    } else if (mode==="layers" || mode==="named") {
      if (item.scope!=="layer" || item.mark!==(o.mark||"text")) continue;
      if (mode==="named" && item.spec.name!==o.spec.name) continue;
    } else if (mode==="guide") {
      if (item.kind!=="guide" || item.channel!==o.channel) continue;
    } else if (mode==="regions") {
      if (item.kind!=="region") continue;
    } else if (mode!==item.id || type!==swatchType(item)) continue;
    matches.push(item);
  }
  return matches;
}
function albumPreview(source,mode,keys,index,protect) {
  const model=project.figures[index], before=JSON.stringify(model.edits||{});
  let changes=0,targets=0,exceptions=0,skipped=0;
  const draft=isolatedScene(model,JSON.parse(before),()=>{
    const dest=albumDestinations(source,mode);
    targets=dest.length;
    for (const o of dest) {
      const patch={};
      for (const [k,value] of source.values) {
        if (!keys.has(k)) continue;
        if (!acceptsSwatch(o,k,{}) || o.kind==="axis" && k==="dash" && source.o.kind!=="grid" && !o.val.grid) {
          skipped++;
          continue;
        }
        if (o.val[k]===value) continue;
        if (protect && E[o.id]?.[k]!=null) {exceptions++;continue;}
        patch[k]=value;
      }
      if (Object.keys(patch).length) {
        put(o.id,patch);
        changes++;
      }
    }
  });
  return {index,before,after:JSON.stringify(draft.edits),changes,targets,skipped,exceptions,svg:draft.svg};
}
function openAlbumStyle(o) {
  if (!dialogReady()) return;
  const source=albumSource(o);
  if (!source) return notify("请选择可复用样式的坐标轴、文字或图层");
  const explicit=source.values.filter(([k])=>Object.hasOwn(E[swatchId(o)]||{},k)).map(([k])=>k);
  const first=["size","thick","color","gridColor","font"].find(k=>source.values.some(([v])=>v===k));
  const defaults=new Set(explicit.length?explicit:[first||source.values[0][0]]);
  const boxes=source.values.map(([k,v])=>'<label><input type="checkbox" data-share-field="'+k+'"'+
    (defaults.has(k)?" checked":"")+'>'+esc(swatchNames[k]||k)+' <span>'+esc(swatchValue(k,v))+'</span></label>').join("");
  const options=source.options.map(([k,label])=>'<option value="'+esc(k)+'">'+esc(label)+'</option>').join("");
  const rows=project.figures.map((fig,i)=>i===active?"":'<div class="albumRow"><label><input type="checkbox" data-share-fig="'+i+'">'+
    '<span>'+String(i+1).padStart(2,"0")+' · '+esc(fig.name)+'</span></label><small></small>'+
    '<button data-view-fig="'+i+'" hidden>对照</button></div>').join("");
  popup("应用到其他图",'<div id="albumStyle"><div class="albumPick"><strong>取自 '+esc(o.name)+'</strong>'+
    '<label>应用范围 <select id="shareMode">'+options+'</select></label></div>'+
    '<div class="albumKeys">'+boxes+'</div><label class="albumProtect"><input type="checkbox" checked id="shareProtect">'+
    '保留目标上已单独设置的属性</label><small>只写勾选的外观。始终保留数据、数值映射、单项样式、位置和轴范围。图层设置可能被独立配色覆盖。</small>'+
    '<div class="albumPick"><strong>选择目标图</strong><button id="albumAll">全选</button></div><div class="albumList">'+rows+'</div>'+
    '<div id="albumView" hidden></div><div class="albumEnd"><p id="albumNote" role="status"></p><div class="twobtn">'+
    button("close","取消")+'<button id="albumApply" class="primary" disabled>确认应用</button></div></div></div>');
  const box=$("#albumStyle"), apply=$("#albumApply"), note=$("#albumNote"), view=$("#albumView");
  const checks=$$("#albumStyle [data-share-fig]");
  let plan=new Map(),views=null,version=0;
  function show(item) {
    const model=project.figures[item.index];
    const before=isolatedScene(model,JSON.parse(item.before)).svg;
    view.hidden=false;
    view.dataset.targetName=String(item.index+1).padStart(2,"0")+" · "+model.name;
    if (!views) views=draftViews(view,before);
    views.update(item.svg,before);
    view.scrollIntoView({block:"start"});
  }
  async function prepare() {
    const ticket=++version, mode=$("#shareMode").value, protect=$("#shareProtect").checked;
    const keys=new Set($$("#albumStyle [data-share-field]:checked").map(el=>el.dataset.shareField));
    const selected=checks.filter(c=>c.checked);
    apply.disabled=true;
    view.hidden=true;
    plan.clear();
    $("#albumAll").textContent=selected.length===checks.length?"清空":"全选";
    for (const check of checks) {
      const row=check.closest(".albumRow");
      row.querySelector("small").textContent="";
      row.querySelector("button").hidden=true;
    }
    note.textContent= !keys.size?"请至少勾选一项外观。":!selected.length?"勾选目标图后可对照修改前后。":"正在检查目标图…";
    if (!keys.size || !selected.length) return;
    let skipped=0;
    for (const check of selected) {
      await new Promise(requestAnimationFrame);
      if (ticket!==version || !box.isConnected || !$("#modal").open) return;
      const i=Number(check.dataset.shareFig), row=check.closest(".albumRow"), hint=row.querySelector("small");
      let item;
      try {item=albumPreview(source,mode,keys,i,protect);}
      catch (e) {hint.textContent="跳过 · "+e.message;skipped++;continue;}
      const modify=item.changes && item.before!==item.after;
      hint.textContent=!item.targets?"无匹配对象":
        (modify?item.changes+" 个对象将更新":item.skipped || item.exceptions?"无可写项":"已一致")+
        (item.exceptions?" · 保留 "+item.exceptions+" 处手调":"")+
        (item.skipped?" · 跳过 "+item.skipped+" 处映射或不适用项":"");
      if (!modify) {skipped++;continue;}
      const preview=row.querySelector("button");
      plan.set(i,item);
      preview.hidden=false;preview.onclick=()=>show(item);
    }
    note.textContent="将更新 "+plan.size+" 张图"+(skipped?"，跳过 "+skipped+" 张":"")+"。可从来源图或目标图一次撤销。";
    apply.disabled=!plan.size;
  }
  box.onchange=prepare;
  $("#albumAll").onclick=()=>{
    const yes=checks.some(c=>!c.checked);
    for (const c of checks) c.checked=yes;
    prepare();
  };
  apply.onclick=()=>{
    if (apply.disabled || !plan.size) return;
    $("#modal").close();
    commitAlbum([...plan.values()]);
  };
  prepare();
}

// A shared entry is a barrier on the histories of the source and all changed
// figures. Never roll back a later local change or an imported table silently.
function cutHistory(stacks,index,n) {
  const pending=stacks[index].splice(0,n);
  for (let j=0;j<pending.length;j++) {
    const item=pending[j];
    if (!item?.album) continue;
    for (const i of item.participants) {
      const pos=stacks[i].indexOf(item);
      if (pos>=0) pending.push(...stacks[i].splice(0,pos+1));
    }
  }
}
function addUndo(index,entry) {
  const u=undoStacks[index];
  cutHistory(redoStacks,index,redoStacks[index].length);
  u.push(entry);
  if (u.length>100) cutHistory(undoStacks,index,1);
}
function installAlbum(entry,after) {
  for (const {index,before,after:next} of entry.album) {
    const text=after?next:before;
    const edits=JSON.parse(text);
    project.figures[index].edits=edits;
    if (index===active) E=edits;
    if (text===savedState[index] && currentModels[index]===savedModels[index]) changedFigures.delete(index);
    else changedFigures.add(index);
  }
  detectChanges();
  for (const {index} of entry.album) {
    const thumb=$('#gallery [data-fig="'+index+'"] .thumbArt');
    if (thumb && index!==active) thumb.innerHTML=thumbnail(index);
  }
  render();
  notify((after?"已应用到 ":"已撤销 ")+entry.album.length+" 张图的样式");
}
function commitAlbum(plan) {
  const album=plan.map(({index,before,after})=>({index,before,after}));
  const entry={album,participants:[active,...album.map(t=>t.index)]};
  for (const index of entry.participants) addUndo(index,entry);
  installAlbum(entry,true);
}
function undoAlbum(entry,redo) {
  const from=redo?redoStacks:undoStacks,to=redo?undoStacks:redoStacks;
  const conflict=entry.participants.find(i=>from[i].at(-1)!==entry);
  if (conflict!==undefined) {
    const op=redo?"重做":"撤销";
    popup("跨图样式 · "+op,'<p>这次修改涉及多张图。请先在「'+esc(project.figures[conflict].name)+'」'+
      (redo?"重做前面的步骤":"撤销后续修改")+'，再一起'+op+'。</p><div class="twobtn">'+button("close","取消")+
      '<button class="primary" id="albumConflict">前往第 '+(conflict+1)+' 张图</button></div>');
    $("#albumConflict").onclick=()=>{$("#modal").close();switchFigure(conflict);};
    return;
  }
  for (const i of entry.participants) {from[i].pop();to[i].push(entry);}
  installAlbum(entry,redo);
}
