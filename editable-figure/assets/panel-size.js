// A local panel is a band shared by all axes and layers using its ID.
// Pixel edits are inverted into the existing weights. No extra geometry
// is saved, so reordering or changing the total continues to work.
function bandPlan(key) {
  const parts=bandDefs(key), count=parts.length, hor=key==="x";
  if (count<2) return;
  const dim=hor?"w":"h", length=plot[dim], {gap,wanted,cap}=bandGapInfo(key,count);
  const available=length-gap*(count-1);
  const sizes=parts.map(b=>axisBand(key,b.id).size);
  const fixed=!!plot[key+"FixedTotal"];
  return {parts,count,key,hor,dim,length,gap,wanted,cap,available,sizes,fixed};
}
function panelLimits(p,i) {
  const rest=p.available-p.sizes[i];
  const min=p.fixed ? .01 : Math.max(.01,40-(p.length-p.sizes[i]),p.gap*(p.count-1)/9-rest);
  const max=p.fixed?p.available-.01:1800-(p.length-p.sizes[i]);
  return {min:Math.ceil(min*100)/100,max:Math.floor(max*100)/100};
}
function panelName(p,i) {
  const {hor,parts,count}=p;
  return count===2 ? (hor?["左图宽度","右图宽度"]:["下图高度","上图高度"])[i] :
    (hor?"第 "+(i+1)+" 列宽度":"第 "+(count-i)+" 行高度");
}
function panelPixelField(p,i) {
  const {min,max}=panelLimits(p,i), b=p.parts[i];
  if (min>=max) return "";
  return '<div class="localSize" title="'+esc(b.name)+'">'+
    controls("band."+p.key+"."+b.id,{sizePx:p.sizes[i]}).num("sizePx",panelName(p,i)+" px",min,max,.01,p.sizes[i],false)+'</div>';
}
function panelSpacingFields(p) {
  const {key,hor}=p, prop=key+"Gap";
  return controls("plot",{[prop]:p.gap}).num(prop,hor?"子图横间距 px":"子图纵间距 px",0,round(p.cap),.1)+
    '<small data-band-gap="'+key+'"></small>'+
    controls("plot",plot).bool(key+"FixedTotal",hor?"改宽时固定总宽":"改高时固定总高");
}
function localAxisPlan(o) {
  if (f.type!=="layers" || o?.kind!=="axis") return;
  const p=bandPlan(o.key);
  if (!p) return;
  const i=p.parts.findIndex(b=>b.id===o.val.band);
  return i<0?null:{p,i};
}
function localAxisControls(o) {
  const info=localAxisPlan(o);
  if (!info) return "";
  const {p,i}=info;
  return panelPixelField(p,i)+panelSpacingFields(p);
}
function localBandHints(o) {
  const local=localAxisPlan(o);
  if ((!local && o.kind!=="plot") || f.type!=="layers") return "";
  const list=local?[local.p]:["x","y"].map(bandPlan).filter(Boolean);
  if (!list.length) return "";
  return '<small class="localHint">'+(local?esc(local.p.parts[local.i].name)+" · ":"")+
    "改子图尺寸时"+(list.every(p=>p.fixed)?"分配现有空间":list.every(p=>!p.fixed)?"保持同向其他子图大小":"按各方向开关分配空间")+
    "。拖分隔点调整相邻比例，拖双箭头改间距。"+(plot.lockAspect?"总尺寸受纵横比约束。":"")+
    '<span id="localFit"></span></small>';
}
function syncPanelLengths() {
  if (!f.bands) return;
  const plans=new Map(), warnings=new Set();
  for (const el of $$('#fields [data-prop="sizePx"]')) {
    const m=rec.get(el.dataset.target);
    if (!m) continue;
    if (!plans.has(m.key)) plans.set(m.key,bandPlan(m.key));
    const p=plans.get(m.key),i=p.parts.findIndex(b=>b.id===m.band.id);
    const {min,max}=panelLimits(p,i);
    el.min=min;el.max=max;
    if (el!==document.activeElement) el.value=round(p.sizes[i]);
    for (const t of rec.get("plot").tracks?.values()||[]) {
      if (t.orientation===p.key && t.v.band===m.band.id && t.band.size<p.sizes[i]-.01)
        warnings.add(m.name+" 分配 "+round(p.sizes[i])+" px，比例约束后轴长 "+round(t.band.size)+" px");
    }
  }
  const target=$("#localFit");
  if (target) target.textContent=[...warnings].join("。");
  for (const el of $$('#fields [data-prop="weight"]')) {
    const m=rec.get(el.dataset.target);
    if (m?.kind==="band" && el!==document.activeElement) {
      el.max=Math.max(+el.max,m.val.weight*2);
      el.min=Math.min(+el.min,m.val.weight);
      el.value=m.val.weight;
    }
  }
}
function writePanelSizes(p,sizes) {
  const next=sizes.map((n,j)=>p.parts[j].weight*(n/p.sizes[j]));
  const normalized=next.some(n=>!Number.isFinite(n) || n<=0);
  for (let j=0;j<sizes.length;j++) if (normalized || p.sizes[j]!==sizes[j] || E["band."+p.key+"."+p.parts[j].id]?.weight!=null)
    put("band."+p.key+"."+p.parts[j].id,{weight:normalized?sizes[j]:next[j]});
}
function setPanelPixels(o,amount) {
  const p=editing?.partition || bandPlan(o.key);
  if (!p) return false;
  if (editing) editing.partition=p;
  const i=p.parts.findIndex(b=>b.id===o.band.id);
  const {min,max}=panelLimits(p,i);
  if (amount<min || amount>max || !Number.isFinite(amount)) return false;
  const sizes=p.sizes.slice();
  const free=p.available-sizes[i];
  if (p.fixed && free>0) for (let j=0;j<p.count;j++) if (i!==j) sizes[j]*=(p.available-amount)/free;
  sizes[i]=amount;
  const full=p.fixed?p.length:p.length+amount-p.sizes[i];
  let frame=p.fixed?{}:{[p.dim]:full};
  if (plot.lockAspect && !plot.aspectWarning) {
    const basis=editing?.frameBasis || {ratio:plot.unitRule?.ratio || plot.w/plot.h,gaps:plot.unitRule?.gaps};
    if (editing) editing.frameBasis=basis;
    let ratio=basis.ratio;
    if (basis.gaps) {
      const axis=effectiveAxis(p.key);
      const primary=p.parts.findIndex(b=>b.id===axis.band);
      if (primary>=0) {
        const factor=(sizes[primary]/(full-p.gap*(p.count-1)))/(p.sizes[primary]/p.available);
        ratio*=p.hor?1/factor:factor;
      }
    }
    frame=fitAspect(p.dim,full,ratio,basis.gaps);
    if (!frame || Math.abs(frame[p.dim]-full)>.01) {
      if (editing) editing.reason="此尺寸超出纵横比允许范围。可先调整总长或取消比例锁定。";
      return false;
    }
  }
  writePanelSizes(p,sizes);
  if (!p.fixed && p.wanted>p.cap) frame[p.key+"Gap"]=p.gap;
  if (Object.keys(frame).length) put("plot",frame);
  return true;
}

// All grips live on the edit overlay. They are never serialized into output.
function sizeGrip(x,y,id,title,hor,label="") {
  return '<button tabindex="-1" class="sizeGrip '+(hor?"horizontal":"vertical")+(label?" gapGrip":"")+
    '" data-handle="'+id+'" aria-label="'+title+'" title="'+title+'" style="left:'+x*zoom+'px;top:'+y*zoom+'px">'+label+'</button>';
}
function partitionHandles(o) {
  if (!f.bands || selected.length!==1) return "";
  let out="";
  const x0=plot.x+paper.left,y0=plot.y+paper.top;
  const bounds=$("#sheet").getBoundingClientRect();
  const avoid=$$('#art [data-id^="axis"] text').map(e=>e.getBoundingClientRect());
  function clearLine(at,t) {
    const fallback=at(t);
    for (let step=0;step<=14;step++) {
      const pos=t+Math.ceil(step/2)*.035*(step%2?1:-1);
      if (pos<.045 || pos>.955) continue;
      const pt=at(pos),x=bounds.left+pt[0]*zoom,y=bounds.top+pt[1]*zoom;
      if (avoid.some(b=>x>b.left-14 && x<b.right+14 && y>b.top-14 && y<b.bottom+14)) continue;
      avoid.push({left:x-12,right:x+12,top:y-12,bottom:y+12});
      return pt;
    }
    return fallback;
  }
  for (const key of o.kind==="axis"?[o.key]:["x","y"]) {
    const p=bandPlan(key);
    if (!p) continue;
    const pos=p.parts.findIndex(b=>b.id===o.val.band);
    let first=true;
    for (let i=0;i<p.count-1;i++) {
      if (pos>=0 && pos!==i && pos!==i+1) continue;
      const b=axisBand(key,p.parts[i].id);
      const center=p.hor?b.hi+paper.left+p.gap/2:b.lo+paper.top-p.gap/2;
      const at=t=>p.hor?[center,y0+plot.h*t]:[x0+plot.w*t,center];
      out+=sizeGrip(...clearLine(at,p.hor ? .39 : .61),"split-"+key+"-"+i,"调整相邻子图比例",p.hor);
      if (first) out+=sizeGrip(...clearLine(at,p.hor ? .18 : .82),"interval-"+key,"调整全部子图"+(p.hor?"横间距":"纵间距"),p.hor,p.hor?"↔":"↕");
      first=false;
    }
  }
  return out;
}
function dragPartition(d,dx,dy) {
  const [type,key,n]=d.handle.split("-");
  const p=d.partition??=bandPlan(key);
  if (!p) return;
  const delta=p.hor?dx:-dy;
  if (type==="interval") {
    put("plot",{[key+"Gap"]:clamp(round(p.gap+delta),0,p.cap)});
    return;
  }
  const sizes=p.sizes.slice(),i=+n;
  const threshold=Math.min(1,(sizes[i]+sizes[i+1])*.02);
  const shift=clamp(delta,threshold-sizes[i],sizes[i+1]-threshold);
  sizes[i]+=shift;sizes[i+1]-=shift;
  writePanelSizes(p,sizes);
}

// Identify an actual annulus from the radial bounds of shared interval
// layers. Do not make a hole in a zero-based polar scale, or move the origin.
// Inside the annulus every track keeps its relative order and radial fraction.
function annulus(def,v,tables) {
  let inner=Infinity,outer=0;
  for (const layer of f.layers||[]) {
    if (layer.space!==def.id || layer.mark!=="rect" || layer.encode.y2==null) continue;
    for (const row of tables[layer.data]||[]) {
      const r=field(row,layer.encode.y), s=field(row,layer.encode.y2);
      if (!Number.isFinite(r) || !Number.isFinite(s)) continue;
      inner=Math.min(inner,r,s);
      outer=Math.max(outer,r,s);
    }
  }
  if (!(inner>0 && outer>inner)) return;
  const ratio=v.ringHole==null?inner/outer:clamp(v.ringHole,0,.99);
  const target=outer*ratio;
  const radius=r=>{
    if (v.ringHole==null || r>=outer || r<0) return r;
    if (r<=inner) return r*target/inner;
    return target+(outer-target)*(r-inner)/(outer-inner);
  };
  return {inner,outer,ratio,radius};
}
function ringGeometry(s) {
  if (!s?.ring) return;
  const outer=s.point([0,s.ring.outer]);
  const measure=2*Math.hypot(...minus(outer,s.origin));
  if (!(measure>0) || !Number.isFinite(measure)) return;
  const ray=turnVector(...minus(outer,s.origin),180);
  const diameter=measure, hole=s.ring.ratio*measure;
  const unit=ray.map(n=>2*n/measure);
  const outside=plus(s.origin,ray);
  const inside=plus(s.origin,unit.map(n=>n*hole/2));
  return {diameter,hole,unit,outside,inside,base:measure*100/s.val.zoom};
}
function ringControls(o) {
  const r=ringGeometry(o.space);
  if (!r) return "";
  const c=controls(o.id,{outerPx:r.diameter,innerPx:r.hole});
  return c.num("outerPx","环外径 px",round(r.base*.01),round(4*r.base),.01,0,false)+
    c.num("innerPx","环内径 px",0,round(r.diameter*.99),.01,0,false)+
    '<small class="ringHint">按起始方向的轨道边界计算。外径等比缩放，内径只调中心留白。'+
    '<button data-action="resetRing">恢复内径</button></small>';
}
function ringSize(o,key,n,basis=ringGeometry(o.space)) {
  if (!basis || !Number.isFinite(n)) return false;
  if (key==="outerPx") put(o.id,{zoom:clamp(n/basis.base*100,1,400)});
  else put(o.id,{ringHole:clamp(n/basis.diameter,0,.99)});
  return true;
}
function ringHandles(s) {
  const r=ringGeometry(s);
  if (!r) return "";
  const at=p=>plus(p,[paper.left,paper.top]);
  const fix=(point,offset)=>plus(at(point),[-r.unit[1]*offset/zoom,r.unit[0]*offset/zoom]);
  const inner=fix(r.inside,r.hole*zoom<36 ? 18:0);
  const outer=fix(r.outside,(r.diameter-r.hole)*zoom<36 ? -18:0);
  return dot(...inner,"spaceInner","拖动改变环内径，保持外径")+
    dot(...outer,"spaceOuter","拖动改变环外径，等比缩放");
}
function legendHandle(o) {
  const handle=o.spacing?.grip;
  if (!handle || o.val.lock) return "";
  const [x,y]=plus(handle,[paper.left+(o.val.dx||0),paper.top+(o.val.dy||0)]);
  return sizeGrip(x,y,"legendGap","拖动调整图例间距",!o.spacing.stacked,o.spacing.stacked?"↕":"↔");
}
function dragLegendGap(d,dx,dy) {
  const v=d.orig;
  const delta=d.legendStacked?dy:dx;
  const base=d.legendGap;
  if (v.autoFit) put("legend",{[d.legendStacked&&!v.vertical?"rowGap":"itemSpace"]:round(clamp(base+delta,0,Math.max(250,base)))});
  else put("legend",{gap:round(clamp(v.gap+delta,0,Math.max(350,v.gap)))});
}
