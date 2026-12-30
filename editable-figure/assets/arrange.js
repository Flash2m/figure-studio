// Propose translations in paper coordinates. Reuse the audit's rotated glyph
// boxes, then measure the proposed SVG again in its own, offscreen document
// fragment. Proposals are never written to E until the user accepts them.
function arrangementGeometry(draft, markers) {
  if (!draft) return inspectPageLayout(false,markers,{geometry:true});
  const container=document.createElement("div");
  container.style.cssText="position:fixed;left:-100000px;top:0;pointer-events:none;opacity:0";
  const shadow=container.attachShadow({mode:"closed"});
  shadow.innerHTML=draft.svg;
  document.body.append(container);
  try {
    return inspectPageLayout(false,markers,{geometry:true,svg:shadow.querySelector("svg"),records:draft.records,page:draft.page});
  } finally {container.remove();}
}
function labelLocation(b,x,y) {
  return {...b,left:b.left+x, right:b.right+x, top:b.top+y, bottom:b.bottom+y,
    points:b.points.map(([u,v])=>[u+x,v+y])};
}
function paddedLabel(b,pad) {
  if (!pad) return b;
  const [u,v]=turnVector(1,0,b.angle);
  const points=b.points.map(([x,y],i)=>{
    const sx=i===0||i===3?-pad:pad, sy=i<=1?-pad:pad;
    return [x+u*sx-v*sy,y+v*sx+u*sy];
  });
  const d=pad*(Math.abs(u)+Math.abs(v));
  return {...b,points,left:b.left-d,right:b.right+d,top:b.top-d,bottom:b.bottom+d};
}
function pointInLabel(b,p) {
  if (p.x<b.left||p.x>b.right||p.y<b.top||p.y>b.bottom) return false;
  const [[x,y],q,,r]=b.points;
  return [q,r].every(([u,v])=>{
    const t=(p.x-x)*(u-x)+(p.y-y)*(v-y);
    return t>=0&&t<=(u-x)**2+(v-y)**2;
  });
}
// Obstacles are indexed in small cells. A whole stack can be temporarily
// excluded while looking for a translation that preserves its reading order.
function placementIndex(geometry) {
  const cells=new Map(), large=new Set(), page=geometry.page;
  function visit(box,fn) {
    const x=Math.floor(box.left/48),y=Math.floor(box.top/48),r=Math.floor(box.right/48),b=Math.floor(box.bottom/48);
    if (!Number.isSafeInteger(x)||!Number.isSafeInteger(y)||!Number.isSafeInteger(r)||!Number.isSafeInteger(b)||
        (r-x+1)*(b-y+1)>800) return false;
    for(let i=x;i<=r;i++) for(let j=y;j<=b;j++) fn(i+"/"+j);
    return true;
  }
  function add(b) {
    if (!visit(b,k=>{ if (!cells.has(k)) cells.set(k,new Set()); cells.get(k).add(b); })) large.add(b);
  }
  function remove(b) {
    if (!visit(b,k=>cells.get(k)?.delete(b))) large.delete(b);
  }
  function conflict(box,pad=0,skip=null) {
    const a=paddedLabel(box,pad);
    const boundary=a.clip||page;
    if (a.left<Math.max(page.left,boundary.left)-.5 || a.top<Math.max(page.top,boundary.top)-.5 ||
        a.right>Math.min(page.right,boundary.right)+.5 || a.bottom>Math.min(page.bottom,boundary.bottom)+.5)
      return {id:"",reason:"超出边界"};
    const test=b=>b.id!==a.id && !skip?.has(b.id) &&
      (b.marker?pointInLabel(a,b):labelsTouch(a,b));
    let found;
    for(const b of large) if(test(b)) {found=b;break;}
    function query(list) {
      if (found||!list) return;
      for (const b of list) if(test(b)){found=b;break;}
    }
    if (!found && !visit(a,k=>query(cells.get(k)))) for (const list of cells.values()) query(list);
    return found?{id:found.id,reason:found.marker?"遮住点心":"文字相碰",box:found}:null;
  }
  for (const b of geometry.labels) add(b);
  for (const p of geometry.markers) add({...p,marker:true,left:p.x,right:p.x,top:p.y,bottom:p.y});
  return {add,remove,conflict};
}
function labelIssues(geometry) {
  const seen=new Set(), items=[], index=placementIndex(geometry);
  for (const b of geometry.labels) {
    const hit=index.conflict(b,0);
    if (!hit) continue;
    const key=[b.id,hit.id].sort().join("|");
    if (!seen.has(key)) {seen.add(key);items.push({id:b.id,other:hit.id,reason:hit.reason,text:b.text});}
  }
  return items;
}
function arrangeCandidates(geometry,config) {
  const index=placementIndex(geometry), candidates=[], pinned=new Set(), manual=new Set(), duplicate=new Set(), known=new Set();
  const chosen=new Set(selected);
  for (const b of geometry.labels) {
    if (known.has(b.id)) duplicate.add(b.id);
    known.add(b.id);
  }
  for (const box of geometry.labels) {
    const {id}=box,o=rec.get(id);
    if (o?.kind!=="text"||!o.move||duplicate.has(id)||!box.text.trim()) continue;
    const owner=o.spec?"L."+o.spec.id:o.owner;
    if (config.scope==="selected" && ![id,owner,o.groupId,o.tagTarget].some(k=>chosen.has(k))) continue;
    if (config.scope==="layer" && !chosen.has(owner) && !selected.some(k=>owner && (rec.get(k)?.spec?"L."+rec.get(k).spec.id:rec.get(k)?.owner)===owner)) continue;
    if (o.val.lock || rec.get(owner)?.val.lock || o.boxFitInfo && o.val.boxMode!=="fixed" ||
        o.val.areaRules && o.val.areaMode!=="off" && Object.keys(o.val.areaRules).length) {pinned.add(id); continue;}
    if (!config.manual && (E[id]?.dx!=null||E[id]?.dy!=null)) {manual.add(id); continue;}
    // Axis ticks and legend labels share a guide; displacing one can change
    // what the axis means. Keep them as obstacles and offer a manual route.
    if (!(o.mark==="text"||o.tagTarget||o.vector||o.kind==="text"&&o.liveLabel||
          chosen.has(id)||config.headings && (id==="title"||id==="sub"||id.endsWith(".title")))) continue;
    if (o.valueBox && o.liveLabel && !chosen.has(id)) continue;
    candidates.push({id,owner,box,o});
  }
  const moves=[], done=new Set(), gap=config.gap, limit=config.limit;
  function accept(item,x,y) {
    const {id,box,o}=item;
    done.add(id);
    if (Math.abs(x)<.01&&Math.abs(y)<.01) return;
    index.remove(box);index.add(labelLocation(box,x,y));
    const dx=round((o.val.dx??0)+x),dy=round((o.val.dy??0)+y);
    const changes={dx,dy};
    if (config.leaders && o.leaderInfo && Math.hypot(dx,dy)>=12) {
      changes.leader=true;changes.leaderMin=Math.min(10,o.val.leaderMin??10);
    }
    moves.push({id,box,x:round(x),y:round(y),changes,name:o.name,active:true});
  }
  // Gather aligned neighbors per layer. Fit their vertical run first, so
  // moving one caption cannot exchange its position with the next value.
  if (config.stack && config.axis!=="x") {
    const columns=new Map();
    for (const it of candidates) {
      if (!it.owner||Math.abs(it.box.angle)>1) continue;
      const anchor=it.o.val.align==="start"?it.box.left:it.o.val.align==="end"?it.box.right:(it.box.left+it.box.right)/2;
      const key=it.owner+"|"+Math.round(anchor/6);
      if (!columns.has(key)) columns.set(key,[]);
      columns.get(key).push(it);
    }
    function stack(items) {
      if (items.length<2 || !items.some(t=>index.conflict(t.box,gap))) return;
      const exclude=new Set(items.map(t=>t.id));
      let bottom=-Infinity;
      const offsets=items.map(t=>{
        const delta=Math.max(0,bottom+gap+.15-t.box.top);
        bottom=t.box.bottom+delta; return delta;
      });
      if (!offsets.some(d=>d>.01) || offsets.at(-1)>limit*2) return;
      const start=-avg(offsets);
      for (let j=0;j<=4*limit;j++) {
        const base=start+Math.ceil(j/2)*(j%2?1:-1);
        if (Math.abs(base)>limit || Math.abs(offsets.at(-1)+base)>limit) continue;
        if (items.some((it,i)=>index.conflict(labelLocation(it.box,0,offsets[i]+base),gap,exclude))) continue;
        items.forEach((it,i)=>accept(it,0,offsets[i]+base));
        return;
      }
    }
    for (const col of columns.values()) {
      col.sort((a,b)=>a.box.top-b.box.top);
      let run=[];
      for (const it of col) {
        if (run.length && it.box.top-run.at(-1).box.bottom>Math.max(gap*2+8,24)) {stack(run);run=[];}
        run.push(it);
      }
      stack(run);
    }
  }
  // Prefer a short adjustment. Evaluate the exact neighboring edges as well
  // as a radial search for rotated and irregular neighborhoods.
  const attempts=[];
  function offset(x,y) {
    if (Math.hypot(x,y)>limit+.0001 || (config.axis==="x"&&Math.abs(y)>.01) ||
        (config.axis==="y"&&Math.abs(x)>.01)) return;
    attempts.push([round(x),round(y),Math.hypot(x,y)+(x&&y?1:0)]);
  }
  const step=Math.max(1,limit/42);
  for(let i=1;i<=Math.ceil(limit/step);i++) {
    const r=Math.min(limit,i*step);
    for (const [u,v] of [[0,1],[0,-1],[1,0],[-1,0],[.707,.707],[-.707,.707],[.707,-.707],[-.707,-.707]])
      offset(u*r,v*r);
  }
  attempts.sort((a,b)=>a[2]-b[2]);
  let limited=false,work=0;
  for (const item of candidates) {
    if (done.has(item.id)) continue;
    const b=item.box, problem=index.conflict(b,gap);
    if (!problem) continue;
    if (moves.length>=600||work>300000) {limited=true;break;}
    const edge=problem.box, extra=[];
    if (edge && !edge.marker) {
      for (const [x,y] of [[0,edge.bottom-b.top+gap+.1],[0,edge.top-b.bottom-gap-.1],
        [edge.right-b.left+gap+.1,0],[edge.left-b.right-gap-.1,0]]) {
        if (Math.hypot(x,y)<=limit && (config.axis!=="x"||!y) && (config.axis!=="y"||!x)) extra.push([x,y,Math.hypot(x,y)]);
      }
    }
    for (const [x,y] of (extra.length?attempts.concat(extra).sort((a,b)=>a[2]-b[2]):attempts)) {
      work++;
      if (!index.conflict(labelLocation(b,x,y),gap)) {accept(item,x,y);break;}
    }
  }
  return {moves,manual:manual.size,pinned:pinned.size,limited};
}

function openArrangement() {
  if (!dialogReady()) return;
  const wasChecking=!!$("#checkMarkers")?.checked;
  const scoped=selected.some(id=>rec.get(id)?.kind==="text" || rec.get(id)?.scope==="layer" || rec.get(id)?.kind==="dataLabels");
  popup("排版建议 · "+f.name,`<section id="arrangement" class="draft">
   <div class="draftSplit"><div>
     <div id="arrangeViews"></div>
     <div class="draftRow" id="zoomChoices"><button id="zoomLayout">查看整图</button><button id="zoomChanges">放大修改处</button><span id="zoomSubject"></span></div>
     <div id="arrangeReport" aria-live="polite"></div>
   </div><div class="draftSide">
     <div class="draftRow"><select id="arrangeScope" aria-label="排版范围"><option value="all">全图文字</option>${selected.length?'<option value="selected">所选对象及其文字</option>':""}${selected.some(k=>rec.get(k)?.spec)?'<option value="layer">所选文字所在图层</option>':""}</select>
     <select id="arrangeAxis" aria-label="移动方向"><option value="auto">自由移动</option><option value="y">只上下移动</option><option value="x">只左右移动</option></select></div>
     <div class="draftRow"><label>最小间距 <input type="number" id="arrangeGap" min="0" max="60" step="0.5" value="3"></label>
     <label>最大位移 <input type="number" id="arrangeMax" min="1" max="400" step="1" value="65"></label> px</div>
     <details><summary>避让、引线与保护设置</summary>
       <label><input type="checkbox" id="arrangeStack" checked>同列说明按原顺序排开</label>
       <label><input type="checkbox" id="arrangeMarkers" ${wasChecking?"checked":""}>同时避开点中心，含刻意重叠的标记</label>
       <label><input type="checkbox" id="arrangeLeaders">移动较远时显示可用的引线</label>
       <label><input type="checkbox" id="arrangeManual">允许调整手动设过位置的文字</label>
       <label><input type="checkbox" id="arrangeHeads">包含主副标题及轴标题</label>
     </details>
     <small id="arrangeProtected"></small>
     <div class="draftRow"><b id="arrangeCount"></b><span class="spacer"></span><button id="acceptMoves">全选</button><button id="rejectMoves">清空</button></div>
     <div id="moveList"></div>
   </div></div>
   <div class="draftActions"><small>保留数据、锚点、字号和角度。锁定或受边界约束的文字不动。</small>
     ${button("close","取消")}<button id="applyArrangement" class="primary" disabled>应用所选</button></div></section>`);
  const root=$("#arrangement"), side=root.querySelector(".draftSide"), list=$("#moveList"), buttonApply=$("#applyArrangement"),
    report=$("#arrangeReport"), zoomSubject=$("#zoomSubject"), scope=$("#arrangeScope");
  const current=$("#art svg").outerHTML;
  const views=draftViews($("#arrangeViews"),current);
  if (scoped) scope.value="selected";
  let geometry,config,proposal,draft,after,initial=[],focus="changes",timer;
  function number(id) {
    const el=$("#"+id);
    if (!el.value || !Number.isFinite(+el.value) || +el.value<+el.min || +el.value>+el.max) throw Error("请填写 "+el.min+" 到 "+el.max+" 之间的距离。");
    return +el.value;
  }
  function crop() {
    if (!draft || !after) return;
    const keys=new Set(proposal.moves.filter(m=>focus==="changes"?m.active:m.id===focus).map(m=>m.id));
    if (focus && focus!=="changes") keys.add(focus);
    const boxes=keys.size?[...geometry.labels,...after.labels].filter(b=>keys.has(b.id)):[];
    let rect=null;
    if (boxes.length) {
      const x=Math.min(...boxes.map(b=>b.left))-36, y=Math.min(...boxes.map(b=>b.top))-38;
      const w=Math.max(...boxes.map(b=>b.right))-x+36,h=Math.max(...boxes.map(b=>b.bottom))-y+38;
      rect=[x,y,w,h];
    }
    zoomSubject.textContent=!rect?"整图":focus==="changes"?"所选调整":rec.get(focus)?.name||focus;
    views.update(draft.svg,current,rect);
  }
  function message(err) {
    buttonApply.disabled=true;
    report.innerHTML='<p class="notice-warn">'+esc(err.message)+'</p>';
  }
  function evaluate() {
    if (!root.isConnected || !$("#modal").open || !proposal) return;
    try {
      for (const el of list.querySelectorAll("[data-delta]")) {
        if (proposal.moves[+el.dataset.index].active && (!el.value || el.validity.badInput || el.validity.rangeUnderflow || el.validity.rangeOverflow))
          throw Error("请填入有效位移，或取消勾选该建议。");
      }
      const moves=proposal.moves.filter(m=>m.active),edits=copy(E);
      for (const m of moves) edits[m.id]={...edits[m.id],...m.changes};
      draft=isolatedScene(currentModels[active],edits);
      after=arrangementGeometry(draft,config.markers);
      const rest=labelIssues(after);
      const oldPairs=new Set(initial.map(k=>[k.id,k.other].sort().join("|")));
      const introduced=rest.filter(k=>!oldPairs.has([k.id,k.other].sort().join("|")));
      const counts=new Map();
      for (const {id} of geometry.labels) counts.set(id,(counts.get(id)||0)+1);
      for (const {id} of after.labels) counts.set(id,(counts.get(id)||0)-1);
      const coverage=[...counts.values()].every(n=>n===0);
      report.innerHTML=`<div id="arrangeStats">文字冲突与越界估计 <b>${initial.length} → ${rest.length}</b>　所选位移 <b>${moves.length}</b></div>`+
        (introduced.length?'<div class="notice-warn">当前选择还产生了 '+introduced.length+' 处新提示，请核对或更改选择。</div>':"")+
        (!coverage?'<div class="notice-warn">检测到可见文字数量变化，请减少位移或取消部分建议。</div>':"")+
        (rest.length?'<details><summary>查看剩余提示 · '+rest.length+'</summary><div class="layoutRemaining">'+
          rest.slice(0,80).map(k=>`<button data-locate-layout="${esc(k.id)}">${esc(k.reason+" · "+k.text+(k.other?" / "+(rec.get(k.other)?.name||k.other):""))}</button>`).join("")+
          '</div><small>按纸边、矩形裁切区及文字框估算，每段文字最多列一处。刻度过密时可增大轴长。</small></details>':
          '<small>当前检查未发现文字冲突或越界。请目视核对文字与数据、图形轮廓的相对位置。</small>');
      $("#arrangeCount").textContent="调整 "+moves.length+" / "+proposal.moves.length+" 项";
      buttonApply.disabled=!moves.length||!coverage;
      buttonApply.textContent=moves.length?"应用所选 "+moves.length+" 项":"应用所选";
      crop();
    } catch(e) {message(e);}
  }
  function compute() {
    if (!root.isConnected||!$("#modal").open) return;
    buttonApply.disabled=true;
    try {
      config={scope:scope.value,axis:$("#arrangeAxis").value,gap:number("arrangeGap"),limit:number("arrangeMax"),
        stack:$("#arrangeStack").checked, markers:$("#arrangeMarkers").checked,manual:$("#arrangeManual").checked,
        leaders:$("#arrangeLeaders").checked, headings:$("#arrangeHeads").checked};
      geometry=arrangementGeometry(null,config.markers);
      if (!geometry.labels) throw Error("无法测量当前画布，请先展开画布。");
      initial=labelIssues(geometry); proposal=arrangeCandidates(geometry,config);
      focus="changes";
      $("#arrangeProtected").textContent=`保留 ${proposal.pinned} 项锁定或受约束的位置、${proposal.manual} 项手调位置。${proposal.limited?"文字较多，已先处理部分。":""}`;
      list.innerHTML=proposal.moves.map((m,i)=>
        `<div class="moveEntry" data-move-id="${esc(m.id)}"><label><input type="checkbox" data-accept="${i}" checked><span>${esc(m.box.text)}<small>${esc(m.name)}</small></span></label><button data-locate-layout="${esc(m.id)}">定位</button>
       <div class="offsets">${["x","y"].map(k=>`<label>Δ${k.toUpperCase()} <input type="number" data-delta="${k}" data-index="${i}" aria-label="${esc(m.id)} ${k} 位移" step="0.5" min="-2000" max="2000" value="${m[k]}"></label>`).join("")} px</div></div>`).join("")||
        '<p class="calm">在当前范围和位移限制内没有可用建议。可扩大范围、改变方向或手动调整。</p>';
      evaluate();
    } catch(e) {message(e);}
  }
  function request(delay=0) {
    clearTimeout(timer);buttonApply.disabled=true;
    proposal=draft=null;
    list.replaceChildren();
    $("#arrangeCount").textContent="";
    timer=setTimeout(compute,delay);
  }
  side.oninput=e=>{
    if (e.target.dataset.accept!=null) return;
    if (e.target.dataset.delta) {
      clearTimeout(timer);buttonApply.disabled=true;
      const el=e.target, m=proposal.moves[+el.dataset.index], k=el.dataset.delta;
      if (!el.value || el.validity.badInput||el.validity.rangeUnderflow||el.validity.rangeOverflow) return message(Error("请填入有效位移。"));
      m[k]=+el.value;
      m.changes["d"+k]=round((rec.get(m.id).val["d"+k]||0)+m[k]);
      timer=setTimeout(evaluate,160);return;
    }
    request(e.target.type==="number"?180:0);
  };
  list.onchange=e=>{
    if (e.target.dataset.accept==null) return;
    proposal.moves[+e.target.dataset.accept].active=e.target.checked;
    evaluate();
  };
  for (const [id,value] of [["acceptMoves",true],["rejectMoves",false]]) $("#"+id).onclick=()=>{
    if (!proposal) return;
    for (const item of proposal.moves) item.active=value;
    for (const c of list.querySelectorAll("[data-accept]")) c.checked=value;
    evaluate();
  };
  root.onclick=e=>{
    const b=e.target.closest("button");
    if (!b) return;
    if (b.id==="zoomLayout" || b.id==="zoomChanges" || b.dataset.locateLayout) {
      focus=b.dataset.locateLayout || (b.id==="zoomChanges"?"changes":"");
      crop();
    }
  };
  buttonApply.onclick=()=>{if (draft&&!buttonApply.disabled) applyDraft(draft);};
  compute();
}
