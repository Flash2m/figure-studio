// Constraints operate on node centres, independent of the ports, stroke
// routing, marker sizes and original data. Capture one basis per gesture.
const motionChoices=[
  ["free","自由移动"],["length","保持各边长度"],
  ["parallel","保持各边方向"],["rigid","保持长度和方向"]
];
function motionScale(axes) {
  const values=[axes.X,axes.Y].map(a=>{
    if (a.space || a.discrete || a.fold?.removed.length || a.v.axisScale!=="linear") return 0;
    return (a.pos(a.v.max)-a.pos(a.v.min))/(a.v.max-a.v.min);
  });
  return values.every(k=>Number.isFinite(k) && k!==0) ? values : null;
}
function nodeOffset(v,axes) {
  const delta=[v.dx||0,v.dy||0], s=v.motionBasis && motionScale(axes);
  return s ? delta.map((x,i)=>x*s[i]/v.motionBasis[i]) : delta;
}
function indexMotion() {
  const nodes=rec.get("paper").nodes;
  if (!nodes.size) return;
  const index=rec.get("paper").motion=new Map();
  for (const o of rec.values()) {
    if (o.scope!=="item" || !o.spec?.layout?.to || !o.refs || o.refs.length!==2) continue;
    const mode=o.val.edgeMode;
    if (!mode || mode==="free" || o.val.follow===false) continue;
    const [a,b]=o.refs;
    if (a===b) continue;
    const edge={a,b,mode};
    for (const id of o.refs) {
      if (!index.has(id)) index.set(id,[]);
      index.get(id).push(edge);
      const node=rec.get(id), basis=node?.val.motionBasis;
      if (!basis) continue;
      const s=motionScale(node.axes);
      if (!s || Math.abs(Math.abs(s[0]/basis[0]/(s[1]/basis[1]))-1)>1e-6)
        rec.get("L."+o.spec.id).relationIssue ||= "坐标比例已改变。节点移动保护以当前版面为准，请检查长度和方向或锁定局部单位比。";
    }
  }
}
function motionPanel(o) {
  const l=o.spec?.layout;
  if (!l || (!l.node && !l.to)) return "";
  let html="", active=false;
  const choices=l.node ? f.layers.filter(q=>q.layout?.to && (q.layout.nodes===o.spec.id || q.layout.toNodes===o.spec.id))
    .map(q=>rec.get("L."+q.id)) : [o];
  if (!choices.length) return "";
  for (const edge of choices) {
    const v=edge.val, owner=edge.scope==="layer";
    if (l.node) html+='<small>约束整层 · '+esc(edge.name)+'</small>';
    const c=controls(edge.id,v);
    html+=c.choice("edgeMode","移动节点时",motionChoices,"free");
    if (v.edgeMode && v.edgeMode!=="free") {
      active=true;
      if (v.follow===false) html+='<small class="warning">需开启跟随节点位置。</small>';
      if (edge.relationIssue) html+='<small class="warning">'+esc(edge.relationIssue)+'</small>';
    }
    if (!owner && E[edge.id]?.edgeMode!=null)
      html+=button("inheritMotion","恢复上级约束");
    if (owner) {
      const n=[...rec.values()].filter(t=>t.spec===edge.spec && t.scope!=="layer" && E[t.id]?.edgeMode!=null).length;
      if (n) html+=button("clearMotion-"+edge.id,"清除 "+n+" 项局部覆盖");
    }
  }
  if (o.node) {
    const n=rec.get("paper").motion?.get(o.id)?.length || 0;
    if (n) html+="<small>当前节点有 "+n+" 条受保护的连边，包括隐藏边。</small>";
  }
  return section("连边几何约束",html+
    "<small>保护移动前的节点中心距或方向。等长和平行关系可一并保留。锁定节点固定在原位。端口偏移、弯曲和线长样式仍可单独编辑。等比例缩放线性轴时，受约束的位移会同比缩放。</small>",active);
}
function motionAction(a,o) {
  return act(()=>{
    if (a==="inheritMotion") {
      if (E[o.id]) delete E[o.id].edgeMode;
      return;
    }
    const edge=rec.get(a.slice("clearMotion-".length));
    for (const t of rec.values())
      if (t.spec===edge.spec && t.scope!=="layer" && E[t.id]) delete E[t.id].edgeMode;
  });
}
function motionStart(ids) {
  const index=rec.get("paper")?.motion;
  const moving=ids.filter(id=>rec.get(id)?.node);
  if (!moving.length) return null;
  const at=new Map(), edges=new Set(), todo=new Set(moving);
  for (const id of todo) {
    const o=rec.get(id);
    const {origin,offset}=o.box;
    at.set(id,{id,origin,offset,base:plus(origin,offset),lock:o.val.lock,axes:o.axes,linked:index?.has(id)});
    for (const edge of index?.get(id)||[]) {
      edges.add(edge);
      todo.add(edge.a);
      todo.add(edge.b);
    }
  }
  const links=[...edges].map(({a,b,mode})=>{
    const p=at.get(a), q=at.get(b), [x,y]=minus(q.base,p.base);
    const len=Math.hypot(x,y);
    return {p,q,x,y,len,mode:len>1e-9 ? mode : "rigid"};
  });
  return {moving,at,links};
}
// Project one distance or direction condition, distributing corrections
// only over free nodes. A pinned coordinate is never approximated.
function projectEdge(e,apply) {
  const {p,q,x,y,len,mode}=e;
  const u=q.x-p.x, v=q.y-p.y;
  let a=x,b=y;
  if (mode==="length") {
    const n=Math.hypot(u,v);
    if (n>1e-12) {a=u*len/n; b=v*len/n;}
  } else if (mode==="parallel") {
    const w=Math.max(1e-5,(u*x+v*y)/(len*len));
    a*=w; b*=w;
  }
  const dx=u-a,dy=v-b;
  if (apply) {
    const n=p.fixed || q.fixed ? 1 : .5;
    if (!p.fixed) {p.x+=dx*n; p.y+=dy*n;}
    if (!q.fixed) {q.x-=dx*n; q.y-=dy*n;}
  }
  return Math.max(Math.abs(dx),Math.abs(dy));
}
function motionSolve(state,targets) {
  const {at,links}=state;
  for (const p of at.values()) {
    const dest=targets.get(p.id);
    if (dest && p.lock) return false;
    p.fixed=!!dest || p.lock;
    [p.x,p.y]=dest ? plus(p.origin,dest) : p.base;
  }
  if (!links.length) return true;
  // Rigid components move by a single translation, regardless of their size.
  if (links.every(e=>e.mode==="rigid")) {
    const adj=new Map();
    for (const {p,q} of links) {
      if (!adj.has(p)) adj.set(p,[]);
      if (!adj.has(q)) adj.set(q,[]);
      adj.get(p).push(q); adj.get(q).push(p);
    }
    const visited=new Set();
    for (const p of adj.keys()) {
      if (visited.has(p)) continue;
      let delta;
      const nodes=new Set([p]);
      for (const a of nodes) {
        visited.add(a);
        for (const b of adj.get(a)) nodes.add(b);
        if (!a.fixed) continue;
        const d=minus([a.x,a.y],a.base);
        if (delta && Math.hypot(...minus(d,delta))>1e-7) return false;
        delta=d;
      }
      if (delta) for (const a of nodes) [a.x,a.y]=plus(a.base,delta);
    }
    return true;
  }
  const iterations=clamp(Math.ceil(180000/links.length),36,950);
  for (let i=0;i<iterations;i++) {
    let error=0;
    for (const e of links) error=Math.max(error,projectEdge(e,true));
    if (error<1e-7) break;
  }
  if (links.every(e=>projectEdge(e,false)<1e-5)) return true;
  // Moving the entire connected portion is always an exact solution if
  // no fixed anchor or other target disagrees. Do not commit a strained graph.
  const moves=new Map();
  for (const [id,xy] of targets) moves.set(at.get(id),minus(xy,at.get(id).offset));
  for (const p of at.values()) if (p.lock) moves.set(p,[0,0]);
  let more=true;
  while (more) {
    more=false;
    for (const {p,q} of links) {
      if (moves.has(p) && moves.has(q)) {
        if (Math.hypot(...minus(moves.get(p),moves.get(q)))>1e-7) return false;
      } else if (moves.has(p) || moves.has(q)) {
        moves.set(moves.has(p)?q:p,moves.get(p)||moves.get(q)); more=true;
      }
    }
  }
  for (const [node,d] of moves) [node.x,node.y]=plus(node.base,d);
  state.translated=true;
  return true;
}
function commitMotion(state,targets) {
  if (!state) return true;
  state.translated=false;
  if (!motionSolve(state,targets)) {
    const reason="锁定位置或选中目标与连边约束冲突，已保留上次有效位置。可先解锁或放开部分连边。";
    if (editing) editing.reason=reason;
    else if (drag) drag.motionWarning=reason;
    else notify(reason);
    return false;
  }
  if (state.translated) {
    const hint="局部移动无法稳定保持约束，已整体平移相连的节点。";
    if (drag) drag.motionWarning=hint; else notify(hint);
  }
  for (const p of state.at.values()) {
    if (p.lock) continue;
    const [dx,dy]=minus([p.x,p.y],p.origin);
    const moved=Math.abs(dx-p.offset[0])+Math.abs(dy-p.offset[1])>1e-9;
    if (!moved && !targets.has(p.id) && !state.changed?.has(p.id)) continue;
    (state.changed??=new Set()).add(p.id);
    put(p.id,{dx,dy});
    const s=p.linked && motionScale(p.axes);
    if (s) put(p.id,{motionBasis:s});
    else delete E[p.id].motionBasis;
  }
  return true;
}
function motionInput(o,key,value) {
  const state=editing ? (editing.motion ??= motionStart([o.id])) : motionStart([o.id]);
  const xy=[...state.at.get(o.id).offset];
  xy[key==="dx"?0:1]=value;
  return commitMotion(state,new Map([[o.id,xy]]));
}
