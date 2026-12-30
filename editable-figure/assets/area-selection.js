// Rectangular data marks have two opposite corners. All membership tests are
// performed in the original coordinates, independent of gap, stroke and zoom.
function regionFields(spec) {
  return (spec.mark === "rect" ? ["x", "y", "x2", "y2"] : ["x", "y"]).map((k) => spec.encode[k]);
}
function segmentInBox(a, b, low, high, closed) {
  // Clip the segment in parameter space to both slabs. For an open box a
  // parallel edge on its boundary and a single tangency both miss.
  let start=0, end=1;
  for (let k=0;k<2;k++) {
    const delta=b[k]-a[k];
    if (delta===0) {
      if (closed ? (a[k]<low[k] || a[k]>high[k]) : (a[k]<=low[k] || a[k]>=high[k])) return false;
      continue;
    }
    const ta=(low[k]-a[k])/delta, tb=(high[k]-a[k])/delta;
    start=Math.max(start, Math.min(ta,tb));
    end=Math.min(end, Math.max(ta,tb));
    if (closed ? start>end : start>=end) return false;
  }
  return true;
}
function markPredicate(v, spec) {
  const inside = regionPredicate(v);
  if (spec.mark !== "rect") return inside;
  const edge = v.includeEdge, contain = v.rectMatch === "contain";
  const [x0,y0,x1,y1] = regionBounds(v.vertices);
  return (x,y,u,w) => {
    const cx=x/2+u/2, cy=y/2+w/2;
    if (v.rectMatch === "center") return inside(cx,cy);
    const [a,b] = boxCorners([x,y],[u,w]);
    if (v.shape === "rect") {
      if (contain) return inside(...a) && inside(...b);
      return edge ? a[0]<=x1 && a[1]<=y1 && b[0]>=x0 && b[1]>=y0
        : a[0]<x1 && a[1]<y1 && b[0]>x0 && b[1]>y0;
    }
    if (a[0]>x1 || a[1]>y1 || b[0]<x0 || b[1]<y0) return false;
    const corners=rectangleVertices([a,b]);
    if (contain && !corners.every((p)=>inside(...p))) return false;
    if (!contain && (inside(cx,cy) || corners.some((p)=>inside(...p)))) return true;
    // Corner checks alone fail for a concave notch that cuts into a cell.
    const crosses=v.vertices.some((p,i,arr)=>segmentInBox(p,arr[(i+1)%arr.length],a,b,contain ? !edge : edge));
    return contain ? !crosses : crosses;
  };
}
// "Shown" refers only to visibility switches. Opacity, clipping and a
// foreground overlap never silently change the population of a selection.
function sourceHidden(spec, row, checkSlots=true, tables=null) {
  const key = "M." + spec.id + "." + row.id;
  const group = spec.encode.group ? field(row,spec.encode.group) : null;
  const g = group == null ? null : rec.get("g." + group);
  const projected=spec.space && (rec.get(spaceRef(spec))?.val.hide ?? E[spaceRef(spec)]?.hide ?? f.spaces?.find(s=>s.id===spec.space)?.style?.hide);
  const hidden = !!(projected || E["K." + spec.mark]?.hide || (E["L."+spec.id]?.hide ?? spec.style?.hide) ||
    E[key]?.hide || g?.val.hide || g?.blocked || (g && E["S."+spec.id+"."+group]?.hide) ||
    bundleEffects(key, checkSlots).hiddenBy);
  // Selections can aggregate a different layer before node geometry is built.
  // A dependent mark hidden by its parent must match what the viewer sees.
  const layout=spec.layout;
  if (hidden || !layout?.nodes || !tables) return hidden;
  const style={...spec.style,...E["K."+spec.mark],...E["L."+spec.id],
    ...(g && E["S."+spec.id+"."+group]),...E[key]};
  if (style.followHide===false) return false;
  for (const side of layout.to ? ["from","to"] : ["from"]) {
    const base=side==="to" && layout.toNodes || layout.nodes;
    const ref=style[side+"Ref"] || base+"."+row[layout[side]];
    const [name,id]=ref.split(".");
    const paper=rec.get("paper");
    paper.visibilityIndex ??= new Map();
    if (!paper.visibilityIndex.has(name)) {
      const layer=f.layers.find(q=>q.id===name && q.layout?.node);
      const lookup=new Map((tables[layer?.data] || []).map(r=>[r.id,r]));
      paper.visibilityIndex.set(name,{layer,lookup});
    }
    const {layer,lookup}=paper.visibilityIndex.get(name);
    const source=lookup.get(id);
    if (!source || !layer || sourceHidden(layer,source,checkSlots)) return true;
  }
  return false;
}
function regionVisibility(o) {
  const v=o.val;
  const noun=o.rectSource ? "矩形" : "点";
  const scope=v.excludeHidden ? "仅统计未隐藏的"+noun+"。" : "统计"+(v.filter ? "符合条件的" : "全层有效")+noun+"，含隐藏项。";
  const diff=o.excludedCount ? "已排除 "+o.excludedCount+" 个隐藏项。" :
    o.hiddenIds.length ? "命中记录中有 "+o.hiddenIds.length+" 个已隐藏，未隐藏 "+(o.members.length-o.hiddenIds.length)+" 个。" : "";
  return scope+diff+"缩放和裁剪不改变分母。";
}

