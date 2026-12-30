// UI-only references to current record IDs. Rebuilt on every selection or data change.
const scopeChoices=new WeakMap();
function choiceButton(title,hint,ids) {
  const b=document.createElement("button");
  b.type="button";b.textContent=title;b.title=hint;
  scopeChoices.set(b,ids);
  b.onclick=()=>{clearSpot();applySelection(ids);};
  return b;
}
function scopeAlternatives(info,o,origin) {
  const m=o.scope==="item"?o:origin?.scope==="item"&&origin.subset===o.id?origin:null;
  if(!m)return;
  const {encode}=m.spec, row=m.dataRow;
  const rows=rec.get("L."+m.spec.id).rows;
  const bar=document.createElement("div");bar.className="scopeChoices";
  const unit=typeof encode.bundle==="string"?encode.bundle:encode.bundle?.field;
  const used=new Set(["id",...Object.values(encode).map(v=>typeof v==="string"?v:v?.field)]);
  let peers=[];
  // Prefer declared associations. Never infer identity from rounded coordinates or colours.
  for(const key of [unit,...Object.keys(row).filter(k=>!used.has(k)&&typeof row[k]==="string").slice(0,6)]) {
    if(!key||key===encode.group)continue;
    const value=row[key];
    if(!["string","number"].includes(typeof value)||!String(value).trim()||String(value).length>40)continue;
    const matches=rows.filter(r=>r[key]===value);
    if(matches.length<2||matches.length===rows.length)continue;
    const targets=matches.map(r=>rec.get("M."+m.spec.id+"."+r.id)).filter(Boolean);
    if(m.subset && targets.every(t=>t.subset===m.subset) && targets.length===groupMembers(rec.get(m.subset)).length)continue;
    if(targets.length<2)continue;
    peers=targets.map(t=>t.id);
    const name=(key===unit?"":key+" = ")+value;
    bar.append(choiceButton(name+" · "+peers.length+" "+markDefs[m.mark].name,
      "只选本层 "+key+" = "+value+" 的对象，含隐藏项",peers));
    break;
  }
  const bundle=activeBundle(m.id)||getMemberships(m.id)[0];
  const ids=bundle?.val.members.filter(id=>rec.has(id))||[];
  if(ids.length>1 && (ids.length!==peers.length || !peers.every(id=>getMemberships(id).includes(bundle))))
    bar.append(choiceButton("关联 "+ids.length+" 项",bundle.name+" · 全选关联对象，含隐藏项",ids));
  if(bar.childElementCount)info.prepend(bar);
}
function showExceptions(title,key,ids) {
  clearSpot();
  popup("单独设置的"+title,'<div class="exceptionsList"></div>');
  const list=$("#modal .exceptionsList"),input=document.createElement("input"),rows=document.createElement("div");
  input.type="search";input.placeholder="按名称或 ID 查找";input.setAttribute("aria-label",input.placeholder);
  if(ids.length>8)list.append(input);
  list.append(rows);
  function show(){
    const needle=input.value.trim().toLowerCase();
    const found=ids.map(id=>rec.get(id)).filter(m=>m&&(m.name+" "+m.id).toLowerCase().includes(needle));
    rows.replaceChildren();
    for(const m of found.slice(0,100)){
      const b=document.createElement("button");
      b.textContent=m.name+" · "+E[m.id][key]+" ↗";b.title=m.id;
      b.onclick=()=>revealSetting({id:m.id,prop:key,target:m.id});
      rows.append(b);
    }
    if(!found.length||found.length>100)rows.append(!found.length?"没有匹配对象":"仅显示前 100 项，可搜索名称或 ID。");
  }
  input.oninput=show;show();
}
function attachExceptions(box,o) {
  if(!o?.scope||o.scope==="item")return;
  const overrides=styleDescendants(o);
  if(!overrides.length)return;
  const fields=[...box.querySelectorAll(".row [data-prop]")];
  for(const [key,title] of Object.entries(scopeOverrides(o))){
    const set=overrides.filter(id=>E[id]?.[key]!=null);
    if(!set.length)continue;
    const channel=Object.keys(channels).find(k=>channels[k].prop===key);
    const seen=new Set();
    for(const el of fields){
      const {target,prop}=el.dataset;
      if(seen.has(target)||!(prop===key&&target===o.id||channel&&channelQuickKeys(channel).includes(prop)))continue;
      seen.add(target);
      const src=rec.get(target);
      const ids=target===o.id?set:set.filter(v=>rec.get(v).spec===src?.spec&&v!==target);
      if(!ids.length)continue;
      const mapped=key==="point"&&src?.spec?.encode.radius&&src.val.radiusOn&&
        ids.every(v=>rec.get(v).scope==="item")&&src.rows?.every(r=>Number.isFinite(r[src.spec.encode.radius.field]));
      const note=document.createElement("div");note.className="mappedField exceptions";
      const caption=mapped?title+" · "+(src.rows.length-ids.length)+" 项跟随，"+ids.length+" 项保留":title+" · "+ids.length+" 处单独设置";
      const inspect=choiceButton(caption,"定位单独设置的对象",ids);
      inspect.dataset.exceptions=key;
      inspect.onclick=()=>showExceptions(title,key,ids);
      const reset=document.createElement("button");reset.type="button";
      reset.textContent="恢复"+title;reset.title="只清除这 "+ids.length+" 处"+title+"的手调值，可撤销";
      reset.onclick=()=>{clearSpot();act(()=>{for(const id of ids)if(E[id])delete E[id][key];});};
      note.append(inspect,reset);
      (el.closest(".impactInline")||el.closest(".row")).after(note);
    }
  }
}
function controlLink(id,label,key="") {
  return '<button data-context-go="'+esc(id)+'" data-context-prop="'+esc(key)+'">'+esc(label)+' ↗</button>';
}
function originHints(o,bits) {
  if(o.kind==="space"&&(o.val.rotation||o.val.mirror)){
    const notes=[...rec.values()].filter(m=>m.scope==="item"&&outsideNote(m.spec)&&
      !m.val.turnWithSpace&&!m.blocked&&!m.val.hide&&/[→↘↓↙←↖↑↗]/.test(m.val.text));
    const distance=m=>Math.abs(m.y-o.space.origin[1]);
    notes.sort((a,b)=>distance(a)-distance(b));
    if(notes.length){
      const nearby=notes.filter(m=>distance(m)<distance(notes[0])+50).slice(0,3);
      bits.push("检查独立箭头 "+nearby.map(m=>'<button data-context-go="'+esc(m.id)+'" data-context-prop="turnWithSpace" data-peek-ids="'+
        esc(JSON.stringify([m.id]))+'" title="'+esc(m.spec.name)+'">'+esc(m.val.text)+' ↗</button>').join(" "));
    }
  }
  if(o.scope==="item"&&outsideNote(o.spec)&&o.val.boxMode!=="area"&&(o.val.edgeY||o.val.edgeX||o.val.turnWithSpace||
    /[→↘↓↙←↖↑↗]/.test(o.val.text)||o.noteAnchor?.[1]<plot.y||o.noteAnchor?.[1]>plot.y+plot.h)){
    bits.push('<button data-direct-section="noteFollow">说明跟随 ↗</button>');
  }
  if(o.scope==="item"||o.scope==="layer"){
    const source=rec.get("L."+o.spec.id);
    if(source?.stack)bits.push(controlLink(source.id,"行与点间距",pitchRatio(source)?"rowPitch":"stackStep"));
  }
  if(o.axes?.X.space?.kind==="polar"&&o.mark==="rect")
    bits.push(controlLink(o.id,o.val.sizeGuard?"扇区尺寸已保护":"扇区尺寸","sizeGuard"));
  if(o.kind==="dataGroup"||o.scope==="subset"||o.scope==="layer"){
    const sources=new Set(groupMembers(o).map(m=>m.spec.id));
    const manual=Object.keys(E).filter(id=>{
      if(E[id]?.text==null)return false;
      const m=rec.get(id),sum=rec.get("A."+m?.spec?.data);
      return m?.rawValue!=null&&sum?.result&&sources.has(sum.val.source);
    });
    if(manual.length)bits.push(controlLink(manual[0],manual.length+" 项汇总已手写，查看数值","text"));
  }
  if(o.scope==="item"){
    const region=rec.get(o.highlightOwner);
    if(region){
      const key=o.highlightRelated?"related":"highlight";
      const label=region.val[key]==="stroke"&&["rect","point"].includes(o.mark)?"描边":"高亮";
      bits.push(controlLink(region.id,label+"来自「"+region.name+"」",key));
    }
    if(o.mark==="text"&&o.parentNode&&o.refs?.length===1){
      const node=rec.get(o.refs[0]);
      if(node)bits.push(controlLink(node.id,"移动整个节点")+"　当前只编辑文字");
    }else if(o.node){
      const names=[...rec.values()].filter(x=>x.mark==="text"&&x.refs?.length===1&&x.refs[0]===o.id);
      if(names.length===1)bits.push(controlLink(names[0].id,"只改文字","text"));
    }
  }
  if(o.kind==="guide"&&o.channel==="color"&&rec.has(o.owner))
    bits.push(controlLink(o.owner,"颜色来自「"+rec.get(o.owner).name+"」","colorMin"));
  if(o.owner&&rec.get(o.owner)?.kind==="guide")
    bits.push(controlLink(o.owner,"图例刻度","tickValues"));
  if(o.kind==="guide"&&o.channel&&o.channel!=="color")
    bits.push('<button data-direct-section="guideTickSettings">自定图例刻度 ↗</button>');
}
function connectVisibility(box,o){
  if(o.scope!=="item")return;
  const n=activeBundle(o.id)?.val.members.length;
  const row=box.querySelector('[data-prop="hide"]')?.closest(".row");
  if(row&&n>1)(row.closest(".impactInline")||row).insertAdjacentHTML("afterend",'<small class="mappedField">将联动 '+n+' 项'+controlLink(o.id,"单独显隐","solo")+'</small>');
}
function recordBrief(members){
  const grouped=new Map();
  for(const m of members){
    const unit=m.spec?.encode.bundle;
    const id=unit&&field(m.dataRow,unit.field||unit);
    if(id==null||id==="")continue;
    grouped.set(id,1+(grouped.get(id)||0));
  }
  const counts=[...grouped.values()].filter(n=>n>1);
  if(!counts.length)return "";
  const single=members.length-counts.reduce((a,b)=>a+b,0);
  return counts.length+" 条关联记录"+(single?" + "+single+" 个独立对象":"");
}

// Measure positions in drawing units. Keep the source values and the initial layout intact.
function stackLayout(spec,rows,axes,v) {
  const e=spec.encode;
  if(spec.mark!=="point"||!e.bundle||spec.layout||spec.space||axes.Y.discrete||!e.x||!e.y)return;
  const groups=new Map();
  for(const row of rows){
    const unit=field(row,e.bundle.field||e.bundle),x=field(row,e.x),y=field(row,e.y);
    if(unit==null||!Number.isFinite(x)||!Number.isFinite(y))continue;
    const key=JSON.stringify([unit,x]);
    if(!groups.has(key))groups.set(key,[]);
    groups.get(key).push(row);
  }
  const positions=new Map();
  let stacks=0;
  for(const rows of groups.values()){
    if(rows.length<2)continue;
    const ys=[...new Set(rows.map(r=>field(r,e.y)))].sort((a,b)=>a-b);
    if(ys.length<2)continue;
    stacks++;
    if(!v.stackStep)continue;
    const anchor=axes.Y.pos(ys[0]),step=Math.sign(axes.Y.pos(ys[1])-anchor)*v.stackStep;
    const mapped=new Map(ys.map((y,i)=>[y,anchor+i*step]));
    for(const r of rows)positions.set(r.id,mapped.get(field(r,e.y)));
  }
  if(stacks)return {positions,stacks};
}
function pitchRatio(o) {
  if(!o?.stack||o.spec.yAxis&&o.spec.yAxis!=="y")return;
  const axis=o.axes.Y,t=axis.v.majorTicks;
  if(axis.v.axisScale!=="linear"||!t?.length||t.length<2||Math.abs(axis.band.hi-axis.band.lo-plot.h)>.1)return;
  const ys=t.map(p=>p.value).sort((a,b)=>a-b), step=ys[1]-ys[0];
  if(step>0&&ys.every((y,i)=>Math.abs(y-ys[0]-i*step)<1e-6))return step/(axis.v.max-axis.v.min);
}
function stackPanel(o){
  if(!o.stack)return "";
  const ratio=pitchRatio(o);
  const c=controls(o.id,{stackStep:o.val.stackStep||0,rowPitch:round(plot.h*ratio)});
  return section("行与点间距",(ratio?c.num("rowPitch","行间距 px",round(minimumHeight()*ratio),round(1800*ratio),0.1)+
    "<small>按等距刻度调整整个绘图区高度，其他图层同步。</small>":"")+
    c.num("stackStep","堆叠点距 px",0,100,0.1)+"<small>本层按关联记录和相同 X 分堆，从最低 Y 起等距排列。0 恢复数据位置。只改排版，不改数据与选区判断。</small>",true,"stackSettings");
}

const arrowDirections="→↘↓↙←↖↑↗";
function outsideNote(spec){
  return spec?.mark==="text"&&!spec.layout&&!spec.space;
}
function noteAnchor(p,v){
  const x={left:plot.x,center:plot.x+plot.w/2,right:plot.x+plot.w},
    y={top:plot.y,center:plot.y+plot.h/2,bottom:plot.y+plot.h};
  return [Object.hasOwn(x,v.edgeX)?x[v.edgeX]+(v.edgeGapX||0):p[0],
    Object.hasOwn(y,v.edgeY)?y[v.edgeY]+(v.edgeGapY||0):p[1]];
}
function notePanel(o){
  if(o.scope!=="item"||!outsideNote(o.spec)||o.val.boxMode==="area")return "";
  const v=o.val,c=controls(o.id,{edgeX:"",edgeY:"",edgeGapX:0,edgeGapY:0,turnWithSpace:"",...v});
  const choices=(f.spaces||[]).map(p=>[p.id,p.name||p.id]);
  return section("说明跟随", (choices.length?c.choice("turnWithSpace","方向跟随",[["","独立"],...choices])+
    "<small>箭头随方向旋转和镜像，位置保持独立。没有箭头时整行跟随旋转。</small>":"")+
    c.choice("edgeX","水平锚点",[["","原始位置"],["left","共用左边"],["center","共用水平中心"],["right","共用右边"]])+
    (v.edgeX?c.num("edgeGapX","水平距离 px",-4000,4000,0.5):"")+
    c.choice("edgeY","垂直锚点",[["","原始位置"],["top","共用顶边"],["center","共用垂直中心"],["bottom","共用底边"]])+
    (v.edgeY?c.num("edgeGapY","垂直距离 px",-4000,4000,0.5):"")+
    "<small>绑定时保留当前位置，随后跟随整个绘图区。距离向右、向下为正。</small>",true,"noteFollow");
}
function followNoteDirection(v,dir){
  const turn=v.turnWithSpace&&rec.get("P."+v.turnWithSpace)?.val;
  if(!turn)return;
  const steps=Math.round(turn.rotation/45);
  if(!/[→↘↓↙←↖↑↗]/.test(v.text)){
    dir.angle=normalAngle(dir.angle+turn.rotation);
    return;
  }
  // Swap equivalent arrows for the nearest eighth turn so type remains readable.
  dir.angle=normalAngle(dir.angle+turn.rotation-steps*45);
  return String(v.text).replace(/[→↘↓↙←↖↑↗]/g,c=>{
    const i=arrowDirections.indexOf(c);
    return arrowDirections[((turn.mirror?4-i:i)+steps+16)%8];
  });
}
function polarReadout(plan,row,info){
  const e=plan.spec.encode,s=plan.axes.X.space;
  const [a,r]=spaceDatum(row,e,false),[b,r2]=spaceDatum(row,e,true);
  const angle=t=>round(t*360/s.val.period)+"°";
  const sector=plan.spec.mark==="rect";
  info.push((sector?"扇区 ":"角度 ")+angle(a)+(sector?" → "+angle(b):""),
    "半径 "+round(r)+(sector?" → "+round(r2):""));
  const used=new Set(["id",...Object.values(e).map(k=>k?.field??k)]);
  for(const [k,value] of Object.entries(row).filter(([key,v])=>!used.has(key)&&Number.isFinite(v)).slice(0,4)){
    const pct=/^(share|fraction|proportion|ratio)$/i.test(k)&&value>=0&&value<=1;
    info.push(k+" "+(pct?round(value*100)+"%":String(+value.toPrecision(6))));
  }
}
