// Replacement is a transaction on an input table, never on a computed view.
// Layer rows carry durable IDs. Older positional series expose their existing
// record projection and a value writer, with fixed membership and topology.
function canImportTable() {
  return !!f.data || !!(f.values || f.groups?.some(g=>g.values));
}
function tableAdapterList() {
  if (f.data) {
    const outputs=new Set((f.transforms||[]).flatMap(t=>[t.target,t.guides,t.boundary,t.curve].filter(k=>k && k!==t.source)));
    return Object.keys(f.data).filter(k=>!outputs.has(k)).map(key=>{
      const layers=f.layers.filter(l=>l.data===key);
      return {key,rows:f.data[key],name:key, layers,
        related:layers.map(l=>l.name),
        project:rows=>({...currentModels[active],data:{...f.data,[key]:rows}})};
    });
  }
  return recordTables().filter(t=>t.input).map(t=>{
    const rows=t.data.map(r=>({id:r.id,...r.value}));
    return {key:t.key,name:t.name,rows, fixed:true, related:[t.name],
      columns:t.input.columns, nullable:t.input.nullable,
      project(values) {
        const model={...currentModels[active]};
        if (model.values) model.values=copy(model.values);
        if (model.groups) model.groups=copy(model.groups);
        const groups=new Map(model.groups?.map(g=>[g.id,g]));
        for (const r of values) t.input.write(model,r,groups);
        return model;
      }};
  });
}
const tableID=v=>typeof v==="string" && /^[A-Za-z0-9_-]{1,80}$/.test(v) && !["prototype","__proto__","constructor"].includes(v);
function inputKinds(adapter) {
  const keys=new Map();
  keys.set("id",{kind:"string"});
  if (adapter.fixed) for (const k of adapter.columns) keys.set(k,{kind:"number",nullable:adapter.nullable});
  else for (const row of adapter.rows) for (const [k,v] of Object.entries(row)) {
    const meta=keys.get(k)||{};
    if (v==null) meta.nullable=true;
    else {
      const kind=typeof v==="object"?"json":typeof v;
      meta.kind=meta.kind && meta.kind!==kind?"mixed":kind;
    }
    keys.set(k,meta);
  }
  for (const m of keys.values()) m.kind??="string";
  return keys;
}
function tableCell(raw,schema,original) {
  let {kind,nullable}=schema;
  if (raw==null||raw==="") {
    if (nullable && raw!=="") return null;
    if (nullable && !(kind==="string"&&original==="")) return null;
    if (raw!==null && kind==="string") return "";
    throw Error(kind==="number"?"需要数值，空白不能当作零。":"需要填写内容。");
  }
  if (kind==="mixed") {
    if (original==null && typeof raw==="string") throw Error("同列有不同数据类型，请在映射时指定类型。");
    kind=typeof (original??raw)==="object"?"json":typeof (original??raw);
  }
  if (kind==="number") {
    const v=typeof raw==="string"?raw.trim():raw;
    if (!["string","number"].includes(typeof v) || !/^[+-]?(?:\d+\.?\d*|\.\d+)(?:[Ee][+-]?\d+)?$/.test(String(v)) || !Number.isFinite(Number(v)))
      throw Error("需要有限数值。");
    return Number(v);
  }
  if (kind==="boolean") {
    if (!/^(true|false|1|0)$/i.test(String(raw))) throw Error("请填 true、false、1 或 0。");
    return /^(true|1)$/i.test(String(raw));
  }
  if (kind==="json") {
    const v=typeof raw==="string"?JSON.parse(raw):raw;
    if (!v||typeof v!=="object") throw Error("需要 JSON 数组或对象。");
    return v;
  }
  if (typeof raw==="object") throw Error("文字列不接受嵌套结构。");
  return String(raw);
}
function mappedRows(adapter, input, mapping, merge, keepExtra) {
  const old=new Map(adapter.rows.map(r=>[r.id,r])), incoming=new Map(), idIndex=mapping.get("id").col;
  if (idIndex<0) throw Error("请选择一列作为记录 ID。");
  const used=new Set([...mapping.values()].map(v=>v.col));
  const extras=keepExtra ? input.names.map((k,i)=>[k,i]).filter(([k,i])=>!used.has(i)&&!mapping.has(k)) : [];
  for (const [key,col] of extras) {
    if (!/^[\p{L}_][\p{L}\p{N} _.-]{0,79}$/u.test(key)) throw Error("附加列「"+key+"」含特殊符号。请重命名或取消保留附加列。");
    const vals=input.rows.map(r=>r[col]).filter(x=>x!=null&&x!=="");
    const numeric=vals.length>0&&vals.every(v=>typeof v==="number"||typeof v==="string"&&(!/^-?\d+$/.test(v)||Number.isSafeInteger(+v))&&/^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?$/.test(v));
    mapping.set(key,{col,kind:numeric?"number":"string",nullable:true});
  }
  for (const [n,arr] of input.rows.entries()) {
    const raw=arr[idIndex], id=raw==null?"":String(raw).trim();
    if (!id || (!adapter.fixed && !tableID(id)))
      throw Error("第 "+(n+1)+" 条的 ID 无效。请使用 1 到 80 位英文字母、数字、下划线或短横线。");
    if (incoming.has(id)) throw Error("第 "+(n+1)+" 条出现重复 ID「"+id+"」。请先区分记录。");
    const prev=old.get(id);
    if (adapter.fixed&&!prev) throw Error("固定位置的输入中没有 ID「"+id+"」。请使用本图模板的原 ID。");
    const row=prev?{...prev}:{id};
    for (const [key,meta] of mapping) {
      if (key==="id") continue;
      if (meta.col<0) {
        if (!prev) throw Error("新增记录 "+id+" 没有可沿用的「"+key+"」，请指定对应列。");
        continue;
      }
      const raw=arr[meta.col];
      if ((raw===undefined || raw==="") && prev && !Object.hasOwn(prev,key)) continue;
      try { row[key]=tableCell(raw,meta,prev?.[key]); }
      catch(err){throw Error("记录 "+id+" · "+key+"　"+err.message);}
    }
    incoming.set(id,row);
  }
  if (!incoming.size) throw Error("至少需要一条输入记录。");
  if (adapter.fixed&&!merge&&incoming.size!==old.size) throw Error("固定位置的输入需要保留全部 ID。只改部分记录时请选择按 ID 更新。");
  if (!merge&&!adapter.fixed) return [...incoming.values()];
  for (const [k,row] of incoming) old.set(k,row);
  return [...old.values()];
}
function importDiff(adapter,rows) {
  const key=adapter.key;
  const [change]=compareInputTables({data:{[key]:adapter.rows}},{data:{[key]:rows}},adapter.layers||[]);
  const changed=new Set(change.changes.map(r=>r.id));
  change.reordered=adapter.rows.length===rows.length && !change.added && !change.removed && rows.some((r,i)=>r.id!==adapter.rows[i].id);
  const available=new Set(rows.map(r=>r.id)), old=new Set(adapter.rows.map(r=>r.id));
  const layers=new Map(adapter.layers?.map(l=>[l.id,l]));
  const items=new Map();
  function add(obj,property,tag) {
    const [,layer,id]=adapter.fixed?[null,"",obj]:obj.split(".");
    if (adapter.fixed?!old.has(id):!obj.startsWith("M.")||!layers.has(layer)) return;
    if (!items.has(obj)) items.set(obj,{obj,layer,id,name:layers.get(layer)?.name||adapter.name,
      styles:[],tags:[],missing:!available.has(id),changed:changed.has(id),
      choice:!available.has(id) || changed.has(id) || !old.has(id) ? "pending":"keep", dest:id});
    const item=items.get(obj);
    if (property) item.styles.push(property);
    if (tag) item.tags.push(tag);
  }
  for (const [key,val] of Object.entries(E)) if (val && Object.keys(val).length) add(key,key);
  for (const tags of E.dataLabels||[]) for (const obj of tags.targets) {
    const key="N."+tags.id+"."+obj;
    add(obj,E[key]?key:null,tags.id);
  }
  return {change,available,items:[...items.values()].sort((a,b)=>Number(b.changed)-Number(a.changed))};
}
// Remove all old keys first so swapping two identities cannot overwrite one
// of them. Moving an override never rewires a configured node, path or bundle.
function moveOverrides(adapter,diff) {
  const edits=copy(E), active=new Set(), moves=new Map();
  for (const item of diff.items) {
    if (item.choice==="pending") throw Error("请先确认记录 "+item.id+" 的手调设置。");
    const target=item.choice==="drop"?"":item.choice==="keep"?item.id:item.dest.trim();
    if (item.choice!=="drop" && !diff.available.has(target)) throw Error("请为 "+item.id+" 指定存在于新表的目标 ID。");
    const obj=target?(adapter.fixed?target:"M."+item.layer+"."+target):"";
    if (obj && active.has(obj)) throw Error("多个设置将写入 "+obj+"。请分开目标，或放弃其中一条。");
    if (obj) active.add(obj);
    moves.set(item.obj,obj);
    if (obj!==item.obj) for (const key of item.styles) delete edits[key];
  }
  for (const item of diff.items) {
    const obj=moves.get(item.obj);
    if (!obj || obj===item.obj) continue;
    for (const key of item.styles) {
      const dest=key.slice(0,-item.obj.length)+obj;
      edits[dest]=copy(E[key]);
    }
  }
  if (edits.dataLabels) edits.dataLabels=edits.dataLabels.filter(tag=>{
    tag.targets=tag.targets.map(k=>moves.get(k)??k).filter(Boolean);
    if (!tag.targets.length) delete edits["N."+tag.id];
    return !!tag.targets.length;
  });
  return edits;
}

// Validate data-driven invariants before rendering the draft. In particular,
// a missing foreign key is different from a zero or an optional label.
function checkReplacement(model,edits) {
  if (!model.layers) return;
  const {data,layers}=model, num=Number.isFinite;
  const need=(ok,msg)=>{if(!ok) throw Error(msg);};
  const groupKeys=new Set(model.groups?.map(g=>g.id));
  const known=new Set(), sources=new Map(layers.map(l=>[l.id,l]));
  const index=new Map();
  function exists(layer,key) {
    if (!sources.has(layer)) return false;
    const table=sources.get(layer).data;
    if (!index.has(table)) index.set(table,new Set(data[table].map(r=>r.id)));
    return index.get(table).has(key);
  }
  const column=(layer,key)=>data[sources.get(layer).data].some(r=>typeof r[key]==="string"||num(r[key]));
  const triple=pts=>Array.isArray(pts)&&pts.length===3&&pts.every(v=>num(v)&&v>=0)&&num(pts[0]+pts[1]+pts[2])&&pts.some(x=>x>0);
  function validateVertices(links,len,ref,at) {
    need(Array.isArray(links) && links.length===len && links.every(id=>id===""||exists(ref,id)),at+" 的顶点数量或来源 ID 不匹配，请同步更新顶点关系。");
  }
  for (const l of layers) {
    const lv=edits["L."+l.id]||{}, enc=l.encode, loc=l.layout;
    const owner=l.ownership, parent=lv.ownerLayer??owner?.layer;
    if (parent) for (const [layer,key] of [[parent,lv.ownerKey??owner?.key??"id"],[l.id,lv.ownerMatch??owner?.match??"id"],[l.id,lv.ownerOther??owner?.other]])
      if (key) need(column(layer,key),l.name+" 找不到关联列 "+key);
    const space=model.spaces?.find(s=>s.id===l.space)?.kind;
    const measures=[...Object.values(enc),...Object.values(lv.channels||{})].filter(c=>c?.field).map(c=>c.field);
    const coords=["x","y","x2","y2"].filter(k=>typeof enc[k]==="string");
    const paths=new Map();
    for (const row of data[l.data]) {
      const at=l.name+" / "+row.id+"　";
      const value=k=>typeof k==="string"?row[k]:k;
      const v=edits["M."+l.id+"."+row.id];
      for (const key of measures) need(num(row[key]),at+"映射列 "+key+" 需要数值。");
      for (const key of coords) {
        const n=row[enc[key]];
        need(num(n),at+"坐标 "+enc[key]+" 需要数值。");
        if (key[0]==="y" && space==="polar") need(n>=0,at+"半径须为非负数。");
      }
      if ("text" in enc) need(["number","string"].includes(typeof value(enc.text)),at+"缺少文字。");
      if (enc.group) need(groupKeys.has(value(enc.group)),at+"分组 ID 不存在，请使用图中已有的组 ID。");
      if (enc.bundle && value(enc.bundle)!=null && value(enc.bundle)!=="") {
        const token=value(enc.bundle);
        need(tableID(token),at+"跨层集合 ID 不合法。"); known.add(token);
      }
      for (const side of ["from","to"]) {
        if (loc?.[side]) {
          const ref=side==="to"?loc.toNodes||loc.nodes:loc.nodes,key=value(loc[side]);
          need(exists(ref,key),at+"关联端点 "+ref+"."+key+" 不存在，请保留原 ID 或先修复关联。");
        }
        if (v?.[side+"Ref"]) {
          const [layer,key]=v[side+"Ref"].split(".");
          need(exists(layer,key),at+"手调端点 "+layer+"."+key+" 不存在。");
        }
      }
      for (const key of ["weights","weights2"]) if (enc[key]) {
        const b=enc[key];
        need(triple(Array.isArray(b)?b.map(value):value(b)),at+"需要 3 个非负权重且总和大于零。");
      }
      if (l.mark==="path") {
        const p=value(enc.points);
        need(Array.isArray(p)&&p.length>=2&&p.every(pt=>space==="ternary"?triple(pt):
          Array.isArray(pt)&&pt.length===2&&pt.every(num)&&(space!=="polar"||pt[1]>=0)),at+"路径坐标不完整或格式不正确。");
        paths.set(row.id,p.length);
        if (loc?.shape==="ribbon") need(p.length>=4&&p.length%2===0,at+"成对的两条边需要相同点数。");
        if (enc.vertexIds) validateVertices(value(enc.vertexIds),p.length,l.style?.vertexLayer,at);
        const k=v?.fragmentBy??lv.fragmentBy??l.style?.fragmentBy;
        if (k) need(column(l.id,k),at+"缺少分段字段 "+k);
      }
    }
    if (lv.vertexLinks) for (const [rid,links] of Object.entries(lv.vertexLinks.rows))
      validateVertices(links,paths.get(rid),lv.vertexLinks.source,l.name+" / "+rid);
  }
  function checkMembers(members) {
    for (const k of members||[]) if (k.startsWith("M.")) {
      const [,layer,id]=k.split(".");
      const dynamic=model.transforms?.some(t=>(t.target||t.source)===sources.get(layer)?.data);
      need(dynamic||exists(layer,id),"集合仍引用 "+k+"。请保留该记录或先调整集合。");
    }
  }
  for (const b of [...(model.bundles||[]),...(edits.addedBundles||[])]) {
    need(known.has(b.id)||Array.isArray(b.members),"集合 "+b.name+" 需要原有的绑定字段值。");
    checkMembers(b.members); known.add(b.id);
  }
  for (const [id,e] of Object.entries(edits)) {
    if (id.startsWith("B.")) {
      need(known.has(id.slice(2)),"请先解除已不存在的集合 "+id+" 的设置。");
      checkMembers(e.members);
    }
    for (const k of ["pinFrom","pinTo"]) {
      const ref=e?.[k];
      if (typeof ref==="string" && ref.startsWith("M.")) {
        const [,layer,row]=ref.split(".");
        need(exists(layer,row),"标注 "+id+" 仍连接 "+ref+"，请先解除连接或保留该记录。");
      }
    }
  }
  for (const t of model.transforms||[]) {
    const rows=data[t.source];
    need(rows.every(r=>num(r[t.field])),t.source+" 的计算输入 "+t.field+" 必须是数值。");
    if (t.op==="interval") need(rows.every(r=>num(r[t.error])&&r[t.error]>=0),"误差需要非负数值。");
    if (t.probability) need(rows.every(r=>num(r[t.probability])&&r[t.probability]>=0&&r[t.probability]<=1),"概率必须在 0 到 1 之间。");
    if (["density","summary"].includes(t.op)) {
      const a=new Set(rows.map(r=>r[t.group])), b=new Set(data[t.target].map(r=>r[t.group]));
      need(a.size===b.size && [...a].every(k=>b.has(k)),"输入与统计模板的分组不一致。");
    }
  }
}
