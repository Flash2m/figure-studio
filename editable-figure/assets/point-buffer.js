// Batch only interactive paint. Keep exact positions, per-point IDs, z order,
// event targeting and table rows. Export always expands the original vector
// marks. A small raster is never the persisted artwork.
const batchThreshold=8000;
let preciseDisplay=false;
function hasManyPoints(fig) {
  if (fig.layers) return fig.layers.some(l=>l.mark==="point" && fig.data[l.data]?.length>=batchThreshold);
  return fig.type==="umap" && fig.groups?.reduce((n,g)=>n+(g.values?.length||0),0)>=batchThreshold;
}
function pointBuffer(n) {
  const page=rec.get("paper");
  if (!page.batch || n<batchThreshold) return null;
  const points=[],raised=[];
  return {
    add(id,x,y,r,v,alpha,angle=0,onTop=false) {
      (onTop?raised:points).push({id,x,y,r,color:v.color,marker:v.marker,stroke:v.stroke||"none",
        width:v.thick??v.border??0,alpha,angle});
    },
    paint() {
      for (const p of raised) points.push(p);
      if (!points.length) return "";
      const layers=page.clouds??=new Map(),token=String(layers.size);
      const stream=paintPointBuffer(points,token);
      if (stream) {
        layers.set(token,stream);
        if (!mini) {
          page.byPoint??=new Map();
          for (const p of points) page.byPoint.set(p.id,p);
        }
        return stream.image;
      }
      return vectorPoints(points,true);
    }
  };
}
function vectorPoints(points, ids=false) {
  let out="";
  for (const p of points) {
    const item=marker(p.x,p.y,p.r,p.color,p.marker,p.stroke,p.width);
    const attr=(ids?' data-id="'+esc(p.id)+'"':"")+(p.alpha===1?"":' opacity="'+p.alpha+'"')+
      (p.angle?' transform="rotate('+p.angle+' '+p.x+' '+p.y+')"':"");
    out+=attr?"<g"+attr+">"+item+"</g>":item;
  }
  return out;
}
function paintPointBuffer(points,token) {
  let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
  for (const p of points) {
    const pad=(p.r+p.width)*1.6+1;
    x0=Math.min(x0,p.x-pad);x1=Math.max(x1,p.x+pad);
    y0=Math.min(y0,p.y-pad);y1=Math.max(y1,p.y+pad);
  }
  const w=x1-x0,h=y1-y0;
  const scale=Math.min(mini ? .38 : Math.max(2,Math.min(5,devicePixelRatio*(fit?1:zoom))),4096/w,4096/h,Math.sqrt(8000000/(w*h)));
  if (!Number.isFinite(scale)||scale<.12||!(w>0&&h>0)) return null;
  const canvas=document.createElement("canvas");
  canvas.width=Math.ceil(w*scale);canvas.height=Math.ceil(h*scale);
  const ctx=canvas.getContext("2d");
  if (!ctx) return null;
  const a=canvas.width/w,d=canvas.height/h;
  ctx.setTransform(a,0,0,d,-x0*a,-y0*d);
  ctx.lineJoin="round";
  for (const p of points) {
    const {x,y,r,width,stroke,alpha,marker}=p;
    if (!alpha||r<=0) continue;
    const turn=p.angle && marker!=="circle";
    if (turn) {
      ctx.save();ctx.translate(x,y);ctx.rotate(p.angle*Math.PI/180);ctx.translate(-x,-y);
    }
    ctx.globalAlpha=clamp(alpha,0,1);
    ctx.beginPath();
    if (marker==="square") ctx.rect(x-r,y-r,r*2,r*2);
    else if (marker==="diamond") {
      ctx.moveTo(x,y-r*1.3);ctx.lineTo(x+r,y);ctx.lineTo(x,y+r*1.3);ctx.lineTo(x-r,y);ctx.closePath();
    } else if (marker==="triangle") {
      ctx.moveTo(x,y-r*1.25);ctx.lineTo(x+r*1.15,y+r*.85);ctx.lineTo(x-r*1.15,y+r*.85);ctx.closePath();
    } else ctx.arc(x,y,r,0,2*Math.PI);
    if (p.color!=="none") {ctx.fillStyle=p.color;ctx.fill();}
    if (width>0&&stroke!=="none") {ctx.lineWidth=width;ctx.strokeStyle=stroke;ctx.stroke();}
    if (turn) ctx.restore();
  }
  const url=canvas.toDataURL("image/png");
  canvas.width=canvas.height=1;
  if (!url.startsWith("data:image/png")) return null;
  let index;
  return {points,image:`<image data-cloud="${token}" x="${x0}" y="${y0}" width="${w}" height="${h}" preserveAspectRatio="none" href="${url}"/>`,
    hits(x,y) {
      if (!index) index=pointBuckets(points);
      return index(x,y);
    }};
}
function pointBuckets(points) {
  const buckets=new Map(), wide=[];
  for (let i=0;i<points.length;i++){
    const p=points[i];
    if ((p.r+p.width)*1.6>20) {wide.push(i);continue;}
    const key=Math.floor(p.x/20)+"/"+Math.floor(p.y/20);
    if (!buckets.has(key)) buckets.set(key,[]);
    buckets.get(key).push(i);
  }
  return (x,y)=>{
    const matches=[];
    function test(list){
      for (const i of list||[]) {
        const p=points[i], pad=p.width*.5;
        let u=x-p.x,v=y-p.y;
        if (Math.abs(u)>(p.r+pad)*1.6 || Math.abs(v)>(p.r+pad)*1.6) continue;
        if (p.angle) [u,v]=turnVector(u,v,-p.angle);
        const r=p.r+pad;
        const inside=p.marker==="square"?Math.max(Math.abs(u),Math.abs(v))<=r:
          p.marker==="diamond"?Math.abs(u)+Math.abs(v)/1.3<=r:
          p.marker==="triangle"?v<=.85*r && Math.abs(u)*2.1/1.15<=v+r*1.25:
          u*u+v*v<=r*r;
        if (inside&&p.r>0) matches.push(i);
      }
    }
    test(wide);
    const cx=Math.floor(x/20),cy=Math.floor(y/20);
    for (let i=-1;i<=1;i++) for(let j=-1;j<=1;j++) test(buckets.get((cx+i)+"/"+(cy+j)));
    return matches.sort((a,b)=>b-a).map(i=>points[i].id);
  };
}
function cloudIds(el,e) {
  const layer=rec.get("paper").clouds?.get(el.dataset.cloud);
  if (!layer) return [];
  const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(el.getScreenCTM().inverse());
  return layer.hits(p.x,p.y);
}
function cloudBox(p) {
  const r=p.r;
  let w=2*r,h=2*r,delta=0;
  if (p.marker==="diamond") h*=1.3;
  if (p.marker==="triangle") {h*=1.05;w*=1.15;delta=-.2*r;}
  const [u,v]=turnVector(0,delta,p.angle||0);
  const [c,s]=turnVector(1,0,p.angle||0);
  if (p.marker!=="circle") [w,h]=[w*Math.abs(c)+h*Math.abs(s),h*Math.abs(c)+w*Math.abs(s)];
  return {x:paper.left+p.x+u-w/2,y:paper.top+p.y+v-h/2,w,h};
}
function expandBuffers(svg,clouds) {
  if (!clouds?.size) return new XMLSerializer().serializeToString(svg);
  for(const el of svg.querySelectorAll("image[data-cloud]"))
    el.replaceWith(document.createComment("points-"+el.dataset.cloud));
  return new XMLSerializer().serializeToString(svg).replace(/<!--points-(\d+)-->/g,(_,id)=>vectorPoints(clouds.get(id).points));
}
