// A binding produces text only. Tokens can only read named numbers and scope labels
// from the current scene. No expressions, script evaluation or DOM reads.
function canBindText(o) {
  return o?.kind === "text" && !o.liveLabel &&
    (o.id === "title" || o.id === "sub" || o.vector || o.scope === "item");
}
function bindingFields(o) {
  if (!o) return [];
  if (o.id === "plot") return [["width","绘图区宽度", plot.w], ["height","绘图区高度", plot.h]];
  if (o.kind === "axis") {
    const v = o.axisView || o.val;
    const list = o.cat ? [["count","类别数",o.categories.length]] :
      [["min","最小值",v.min],["max","最大值",v.max],["span","跨度（上限减下限）",v.max-v.min],
       ["step","设置的刻度步长",v.step]];
    if (o.compaction) list.push(["slots","显示位置数",o.compaction.active.length],["allSlots","原始位置数",o.compaction.values.length]);
    return list;
  }
  if (o.kind === "region" && o.summary) {
    const [x,y,u,v] = regionBounds(o.val.vertices), {n,total} = o.summary;
    return [["count","命中数",n],["total","分母",total],["pct","百分比数值",total ? 100*n/total : null],
      ["xmin","X 下限",x],["xmax","X 上限",u],["ymin","Y 下限",y],["ymax","Y 上限",v], ...statBindings(o)];
  }
  if (o.kind==="dataGroup") return populationBindings(o);
  if (o.kind==="legend" && o.population!=null) return [...scopeLabels(o.countScope),["count","图例来源行数",o.population]];
  if (o.kind==="rollup" && o.result) return [...scopeLabels(o.result.scope),["count","来源行数",o.result.n],["matched","已匹配行数",o.result.matched],["bins","分组或区间数",o.result.bins]];
  if (o.scope === "layer") {
    const entries = [["count","数据行数",o.rows.length],...populationBindings(o)];
    if (o.val.colorOn) entries.push(["min","色阶下限",o.val.colorMin],["max","色阶上限",o.val.colorMax]);
    return entries;
  }
  if (o.kind === "scale") return [["min","色阶下限",o.val.min],["mid","色阶中点",o.val.mid],["max","色阶上限",o.val.max]];
  return [];
}
function readBoundText(template) {
  let count=0, missing=false;
  const text=String(template).replace(/\{\{([\w.-]+)\.([\w-]+)(?::([0-9]))?\}\}/g, (_,id,key,digits) => {
    count++;
    const entry = bindingFields(rec.get(id)).find(([k])=>k===key);
    if (!entry) missing=true;
    const value=entry?.[2];
    if (typeof value==="string") return value;
    if (!Number.isFinite(value)) return "—";
    return digits == null ? String(+value.toPrecision(12)) : value.toFixed(+digits);
  });
  return { text, missing, valid: count>0 && !missing && !/\{\{|\}\}/.test(text) };
}
function bindTextValue(id, v) {
  const expr = E[id]?.bindText?.text;
  if (typeof expr === "string") v.text=readBoundText(expr).text;
  return v;
}
function bindingButton(o) {
  if (!canBindText(o)) return "";
  const expr=E[o.id]?.bindText?.text;
  return expr == null ? button("bindText", "绑定动态数值…") :
    '<div class="twobtn">'+button("bindText","编辑动态文字…")+button("detachText","转为当前文字")+"</div>";
}
function bindingDialog(o) {
  if (!canBindText(o)) return;
  const sources=[...rec.values()].filter((a)=>a.kind==="axis" || a.kind==="region" || a.scope==="layer" ||
    a.id==="plot" || a.kind==="scale" || a.kind==="dataGroup" || a.kind==="rollup" || (a.kind==="legend" && (o.vector || o.id==="title" || o.id==="sub"))).filter((a)=>bindingFields(a).length);
  const opts=sources.map((a)=>'<option value="'+esc(a.id)+'">'+esc(a.name)+" · "+esc(a.id)+"</option>").join("");
  const digits=Array.from({length:10},(_,i)=>'<option value="'+i+'">'+i+' 位</option>').join("");
  popup("绑定动态数值 · "+o.name,`<div id="bindEditor">
    <label>文字模板<textarea id="bindPattern" rows="3" aria-label="文字模板"></textarea></label>
    <small>选中要替换的数字，再选择来源与读数。可以重复插入多个值，单位和说明文字可直接编辑。</small>
    <label>数值来源<select id="bindSource">${opts}</select></label>
    <div class="bindOptions"><label>读数<select id="bindMeasure"></select></label>
    <label>小数位<select id="bindDigits"><option value="">自动</option>${digits}</select></label>
    <button id="bindInsert" type="button">插入数值</button></div>
    <p>实时预览</p><output id="bindPreview" aria-live="polite"></output>
    <small id="bindHint"></small>
    <div class="twobtn"><button type="button" data-action="close">取消</button>
      <button id="bindApply" class="primary" type="button">应用绑定</button></div></div>`);
  const edit=$("#bindPattern"), source=$("#bindSource"), measure=$("#bindMeasure"),
    hint=$("#bindHint"), apply=$("#bindApply");
  edit.value=E[o.id]?.bindText?.text ?? o.val.text;
  const current=edit.value.match(/\{\{([\w.-]+)\.([\w-]+)(?::([0-9]))?\}\}/);
  if (current && sources.some((a)=>a.id===current[1])) source.value=current[1];
  function kind() {
    $("#bindDigits").disabled=typeof bindingFields(rec.get(source.value)).find(([k])=>k===measure.value)?.[2]==="string";
  }
  measure.onchange=kind;
  function fields() {
    measure.innerHTML=bindingFields(rec.get(source.value)).map(([key,label,num])=>
      '<option value="'+esc(key)+'">'+esc(label)+' · '+(Number.isFinite(num)?+num.toPrecision(9):typeof num==="string"?esc(num):"—")+'</option>').join("");
    kind();
  }
  function preview() {
    const r=readBoundText(edit.value);
    $("#bindPreview").textContent=r.text || "—";
    hint.textContent=r.valid ? "更改范围或选区后自动更新。转为当前文字可保留当时的读数。"
      : r.missing ? "来源或字段不可用，请重新插入。" : "请插入至少一个有效数值。";
    apply.disabled=!r.valid;
  }
  source.onchange=fields;
  edit.oninput=preview;
  $("#bindInsert").onclick=()=>{
    const d=$("#bindDigits").disabled?"":$("#bindDigits").value;
    const token="{{"+source.value+"."+measure.value+(d ? ":"+d : "")+"}}";
    edit.setRangeText(token,edit.selectionStart,edit.selectionEnd,"end");
    edit.focus();
    preview();
  };
  apply.onclick=()=>{
    if (!readBoundText(edit.value).valid) return;
    $("#modal").close();
    act(()=>put(o.id,{ bindText:{text:edit.value} }));
  };
  fields();
  if (current && source.value===current[1]) {
    measure.value=current[2];
    $("#bindDigits").value=current[3] ?? "";
  }
  kind();
  preview();
  edit.focus();
}
function detachBinding(o) {
  if (!canBindText(o) || !E[o.id]?.bindText) return;
  act(()=>{
    put(o.id,{text:o.val.text});
    delete E[o.id].bindText;
  });
}

