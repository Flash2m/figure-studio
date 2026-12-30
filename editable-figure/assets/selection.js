// A selection is transient. Committed edits and optional saved sets use the
// same stable IDs as ordinary shift-clicks. No query runs during a redraw.
let lastChoice = null;
function filterButton() {
  return '<div class="filter-shortcut">' + button("queryOpen", "按数据选择…", "select") + "</div>";
}
function applySelection(ids) {
  selected = [...new Set(ids)].filter((id) => rec.has(id));
  tab = "props";
  scopeOrigin=selected.length===1?selected[0]:null;
  focusChar = -1;
  activeVertex = 0;
  inspector();
  tree();
  handles();
  if (selected.length) cuePanel();
}
function columnKey(name, k) {
  return k == null ? "f." + name : "v." + k + "." + name;
}
function scalarColumns(items) {
  const cols = new Map();
  const add = (token, title, read, val) => {
    let col = cols.get(token);
    if (!col) {
      col = { title, read, numeric: true, suggestions: new Set() };
      cols.set(token, col);
    }
    if (val != null) {
      if (typeof val !== "number" || !Number.isFinite(val)) col.numeric = false;
      if (col.suggestions.size < 160) col.suggestions.add(String(val));
    }
  };
  for (const item of items) {
    const { row, o } = item;
    add("_name", "对象名称", (r) => r.o.val.text ?? r.o.name, o.val.text ?? o.name);
    add("_layer", "图层", (r) => r.o.spec.name, o.spec.name);
    if (o.groupId) add("_group", "分组名称", (r) => rec.get(r.o.groupId)?.name, rec.get(o.groupId)?.name);
    for (const [k, val] of Object.entries(row)) {
      if (typeof val === "string" || typeof val === "number" || typeof val === "boolean") {
        add(columnKey(k), k, (r) => (Object.hasOwn(r.row, k) ? r.row[k] : undefined), val);
      } else if (Array.isArray(val) && val.length <= 8 && val.every(Number.isFinite)) {
        val.forEach((v, i) => add(columnKey(k, i), k + " [" + (i + 1) + "]", (r) => r.row[k]?.[i], v));
      }
    }
  }
  return cols;
}
function queryDialog(o) {
  const pool = [];
  for (const spec of f.layers) {
    const l = rec.get("L." + spec.id);
    for (const row of l.rows) {
      const item = rec.get("M." + spec.id + "." + row.id);
      if (item) pool.push({ o: item, row });
    }
  }
  const current = selected.filter((id) => rec.get(id)?.scope === "item");
  const picked = new Set(current);
  const fromLayer = o?.spec?.id;
  const initial = current.length > 1 ? "_selected" : fromLayer ? "L." + fromLayer : "_all";
  const saved = lastChoice?.active === active ? lastChoice : null;
  const options = [["_all", "全部数据图层"], ...f.layers.map((l) => ["L." + l.id, l.name])];
  if (current.length > 1) options.unshift(["_selected", "当前选择中的数据项"]);
  const choices = (list, sel) =>
    list
      .map(
        ([value, text]) =>
          `<option value="${esc(value)}" ${sel === value ? "selected" : ""}>${esc(text)}</option>`,
      )
      .join("");
  const old =
    saved && (saved.layer === initial || current.length > 1) && options.some(([k]) => k === saved.layer)
      ? saved
      : null;
  const modes = [
    ["new", "替换选择"],
    ["add", "添加到选择"],
    ["remove", "从选择中移除"],
    ["keep", "与当前选择取交集"],
  ];
  popup(
    "按数据选择",
    `<div id="query">
    <label>查找范围<select id="queryLayer">${choices(options, old?.layer || initial)}</select></label>
    <div class="query-rules"></div>
    <div class="query-options"><label><input id="queryMore" type="checkbox" ${old?.more ? "checked" : ""}> 加一条条件</label>
    <label><input id="queryVisible" type="checkbox" ${old?.visible ? "checked" : ""}> 排除隐藏项</label><button id="queryClear">清空条件</button></div>
    <div class="query-summary" aria-live="polite"></div>
    ${current.length ? '<label>选择方式<select id="queryMode">' + choices(modes, "new") + "</select></label>" : ""}
    <small>只按当前绘图表筛选。不会过滤数据或改变统计结果。可在多选面板把结果另存为集合。</small>
    <div class="twobtn">${button("close", "取消")}<button id="queryApply" class="primary">选择</button></div></div>`,
  );
  const root = $("#query"),
    layer = $("#queryLayer"),
    mode = $("#queryMode"),
    go = $("#queryApply");
  const more = $("#queryMore"),
    visible = $("#queryVisible");
  let items, cols, match, valid, ids;
  const init = () => ({ key: "_name", op: "contains", value: "", hi: "" });
  let rules = old ? copy(old.rules) : [init(), init()],
    join = old?.join || "and";
  function readRules() {
    root.querySelectorAll(".query-rule").forEach((el, i) => {
      const r = rules[i];
      const p = el.querySelector(".query-value"),
        q = el.querySelector(".query-high");
      r.value = p?.value ?? "";
      r.hi = q?.value ?? "";
    });
  }
  function listRules() {
    items = pool.filter(
      (it) =>
        layer.value === "_all" ||
        (layer.value === "_selected" ? picked.has(it.o.id) : it.o.spec.id === layer.value.slice(2)),
    );
    cols = scalarColumns(items);
    const fields = Array.from(cols, ([token, c]) => [token, c.title]);
    const form = rules.slice(0, more.checked ? 2 : 1).map((r, i) => {
      if (!cols.has(r.key)) Object.assign(r, init());
      const col = cols.get(r.key);
      const available = col.numeric
        ? [
            ["between", "区间（含两端）"],
            ["atLeast", "大于等于"],
            ["atMost", "小于等于"],
            ["equals", "等于"],
            ["not", "不等于"],
          ]
        : [
            ["contains", "包含"],
            ["equals", "等于"],
            ["starts", "开头为"],
            ["not", "不等于"],
          ];
      if (!available.some(([k]) => k === r.op)) r.op = available[0][0];
      const type = col.numeric ? 'type="number" step="any"' : 'type="text"';
      const field = `<select class="query-field" aria-label="字段 ${i + 1}">${choices(fields, r.key)}</select>`;
      const op = `<select class="query-op" aria-label="条件 ${i + 1}">${choices(available, r.op)}</select>`;
      const examples = [...col.suggestions].map((v) => `<option value="${esc(v)}"></option>`).join("");
      const range = r.op === "between";
      return `${
        i
          ? '<select id="queryJoin" aria-label="条件组合">' +
            choices(
              [
                ["and", "同时满足"],
                ["or", "满足任意一条"],
              ],
              join,
            ) +
            "</select>"
          : ""
      }
       <div class="query-rule" data-index="${i}"><div>${field}${op}</div><div>
       <input ${type} class="query-value" list="queryItems${i}" aria-label="匹配值 ${i + 1}" placeholder="${range ? "下限可留空" : r.op === "contains" ? "输入关键词，留空选全部" : "输入值"}" value="${esc(r.value)}">
       <datalist id="queryItems${i}">${examples}</datalist>
       ${range ? '<input type="number" step="any" class="query-high" aria-label="上限 ' + (i + 1) + '" placeholder="上限可留空" value="' + esc(r.hi) + '">' : ""}
       </div></div>`;
    });
    root.querySelector(".query-rules").innerHTML = form.join("");
    preview();
  }
  function clause(r) {
    const col = cols.get(r.key);
    if (!col) return () => false;
    const x = r.value.trim(),
      y = r.hi.trim();
    if (col.numeric && r.op === "between") {
      const lower = x === "" ? -Infinity : +x,
        upper = y === "" ? Infinity : +y;
      if (lower > upper || Number.isNaN(lower) || Number.isNaN(upper)) valid = false;
      return (it) => Number.isFinite(col.read(it)) && col.read(it) >= lower && col.read(it) <= upper;
    }
    if (r.op !== "contains" && !x) valid = false;
    return (it) => {
      const val = col.read(it);
      if (val == null) return false;
      if (r.op === "atLeast") return val >= +x;
      if (r.op === "atMost") return val <= +x;
      if (r.op === "contains") return String(val).toLowerCase().includes(x.toLowerCase());
      if (r.op === "starts") return String(val).toLowerCase().startsWith(x.toLowerCase());
      const same = col.numeric ? val === +x : String(val) === x;
      return r.op === "not" ? !same : same;
    };
  }
  function preview() {
    readRules();
    valid = !root.querySelector("input:invalid");
    const filters = rules.slice(0, more.checked ? 2 : 1).map(clause);
    match = valid
      ? items.filter((it) => {
          if (visible.checked && (it.o.val.hide || it.o.blocked || it.o.missing)) return false;
          return join === "and" ? filters.every((test) => test(it)) : filters.some((test) => test(it));
        })
      : [];
    const selectedIds = new Set(match.map((it) => it.o.id));
    const method = mode?.value || "new";
    ids =
      method === "add"
        ? [...new Set([...current, ...selectedIds])]
        : method === "remove"
          ? current.filter((id) => !selectedIds.has(id))
          : method === "keep"
            ? current.filter((id) => selectedIds.has(id))
            : [...selectedIds];
    const names =
      match
        .slice(0, 5)
        .map((it) => it.o.val.text ?? it.o.name)
        .join("、") + (match.length > 5 ? "…" : "");
    root.querySelector(".query-summary").innerHTML = !valid
      ? "请检查条件值和上下限。"
      : "<strong>匹配 " +
        match.length +
        " / " +
        items.length +
        " 项</strong><span>" +
        esc(names || "没有符合条件的对象") +
        "</span>";
    go.textContent = "选择 " + ids.length + " 项";
    go.disabled = !valid || !match.length || !ids.length;
  }
  $("#queryClear").addEventListener("click", () => {
    rules = [init(), init()];
    join = "and";
    more.checked = false;
    visible.checked = false;
    if (mode) mode.value = "new";
    listRules();
  });
  root.addEventListener("change", (e) => {
    const field = e.target;
    if (field === layer) {
      rules = [init(), init()];
      return listRules();
    }
    if (field === more) return listRules();
    if (field.id === "queryJoin") join = field.value;
    const index = field.closest(".query-rule")?.dataset.index;
    if (field.matches(".query-field")) {
      const numeric = cols.get(field.value).numeric;
      rules[index] = { ...init(), key: field.value, op: numeric ? "between" : "equals" };
      const row = items.find((it) => it.o === o);
      if (row && !numeric) rules[index].value = String(cols.get(field.value).read(row) ?? "");
      return listRules();
    }
    if (field.matches(".query-op")) {
      rules[index].op = field.value;
      return listRules();
    }
    preview();
  });
  root.addEventListener("input", (e) => {
    if (e.target.matches("input")) preview();
  });
  go.addEventListener("click", () => {
    preview();
    if (!valid || !match.length || !ids.length) return;
    lastChoice = {
      active,
      layer: layer.value,
      rules: copy(rules),
      join,
      more: more.checked,
      visible: visible.checked,
    };
    $("#modal").close();
    applySelection(ids);
  });
  root.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && e.target.matches(".query-value,.query-high") && !e.isComposing) {
      e.preventDefault();
      go.click();
    }
  });
  listRules();
  root.querySelector(".query-value")?.focus();
}

// All typed controls in this panel share an undo step per gesture. Additional
// controls are offered only where every selected object can use them.
function multiPanel(o) {
  const all = selected.map((s) => rec.get(s)).filter(Boolean);
  const marks = all.every((r) => r.scope === "item");
  const same = marks && all.every((r) => r.mark === o.mark);
  const text = all.some((r) => r.kind === "text" && !fitsToBox(r.val));
  const data = all.some((r) => r.scope === "item");
  const multi = {
    id: "multi",
    val: { ...o.val, color: o.val.color || ink, opacity: o.val.opacity ?? 1, size: all.find(r=>r.kind==="text")?.val.size ?? o.val.size ?? 16 },
  };
  const a = controls(multi.id, multi.val);
  const allowsColor = all.some((r) => "color" in r.val);
  const tools = bundleMultiPanel();
  const canLabel =
    all.every((t) => t.spec?.mark !== "text" && (t.pin || t.box || t.kind === "point")) &&
    all.every((t) => t.spec?.id === o.spec?.id && t.kind === o.kind);
  const props =
    (canLabel ? button("tagSelected", "按字段批量标注") : "") +
    (allowsColor ? multiPaintPanel(all, a) : "") +
    a.opacity() +
    (text ? a.size("文字字号") : "");
  let more = "";
  if (same) {
    const mark = o.mark;
    if (mark === "point")
      more +=
        a.num("point", "统一半径", 0, radiusLimit(all.reduce((m,x)=>Math.max(m,x.val.point),0)), 0.1, 3) +
        a.marker() +
        a.color("stroke", "点描边") +
        a.thick() +
        a.angle();
    if (mark === "rule") more += a.thick() + a.dash() + a.num("cap", "端帽长度", 0, 55, 0.5);
    if (mark === "rect") {
      const polar = all.every((r) => r.axes?.X.space?.kind === "polar");
      const guards = new Set(all.map((r) => dimensionGuard(r.val)));
      more += rectPanel(a,multi.val,polar,guards.size>1);
      if (!all.some((r)=>r.val.sizeGuard) && !polar) more += a.angle();
      more += a.bool("noFill", "无填充") + a.color("stroke", "描边") + a.thick();
    }
    if (mark === "path") {
      more += a.thick() + a.dash();
      if (all.every((r) => r.val.closed)) more += a.bool("noFill", "无填充") + a.color("stroke", "描边");
      if (all.every((r) => r.node || (!r.spec.space && r.spec.encode.x != null)))
        more += a.num("span", "相对宽度 %", 1, 250, 0.5, 100);
    }
    if (mark === "text") more += a.bool("avoid", "自动避让") + a.bool("leader", "移动时引线");
  }
  if (!same && all.every(r=>r.kind==="point")) {
    more+=a.num("point","统一半径",0,radiusLimit(all.reduce((v,r)=>Math.max(v,r.val.point),0)),.1,3)+
      a.marker()+a.color("stroke","点描边")+a.num("border","描边宽度",0,24,.1,1);
  } else if (!same && all.every(r=>["bar","cell","error"].includes(r.kind))) more+=a.thick();
  if (all.every((r) => r.kind === "text")) {
    more +=
      typeControls(a) +
      (all.every(r => stretchesText(r.val)) ? "" : a.choice(
        "align",
        "对齐",
        [
          ["start", "左对齐"],
          ["middle", "居中"],
          ["end", "右对齐"],
        ],
        "middle",
      )) +
      a.angle() +
      button("inheritMultiText", "恢复所选文字的默认样式");
  }
  const boxes =
    all.length > 10 ? button("individualHandles", individualHandles ? "合并选择框" : "逐项显示选择框") : "";
  const align =
    movementTargets().length >= 2
      ? '<div class="twobtn">' +
        button("alignx", "水平居中") +
        button("aligny", "垂直居中") +
        button("distributex", "水平等距") +
        button("distributey", "垂直等距") +
        "</div>"
      : "";
  const visibility = marks
    ? '<div class="twobtn">' + button("multiHide", "隐藏所选") + button("multiShow", "显示所选") + "</div>"
    : "";
  const hidden = all.filter((r) => r.val.hide || r.blocked || r.missing).length;
  const note = marks
    ? "<small>只改所选对象。手调半径、字号等会覆盖对应映射。显隐沿用关联集合的设置，父层隐藏时需先恢复父层。</small>"
    : "";
  let out = section(
    "已选 " + all.length + " 个对象" + (hidden ? " · 隐藏 " + hidden : ""),
    (data ? filterButton() : "") + tools + props + more + visibility + boxes + align + note,
    true,
    "multi",
  );
  if (same) {
    if (o.mark === "rule" || (o.mark === "path" && all.every((r) => !r.val.closed)))
      out += endpointPanel(multi);
    if (o.mark === "rule") out += vectorPanel(multi);
    if (o.mark === "text") out += boxPanel(multi, all) + directionPanel(multi);
  } else if (all.every(r => r.kind === "text" && (r.vector || r.scope))) out += boxPanel(multi, all);
  if (marks) {
    const overrides = Object.entries(overrideNames)
      .map(([key, title]) => {
        const count = all.filter((r) => E[r.id]?.[key] != null).length;
        return count ? button("multiRelease-" + key, title + " · " + count) : "";
      })
      .join("");
    if (overrides)
      out += section(
        "恢复所选的跟随样式",
        '<div class="kindList">' +
          overrides +
          "</div><small>只清除点击的属性。位置、文字和其他属性不变。</small>",
        true,
        "multiRelease",
      );
  }
  const allWindows = all.every(rectangleRegion);
  return (allWindows ? brushPanel(o,true) : "") + out + '<div class="last-selection">' +
    (allWindows ? "下方共用边界会同步，其余只编辑 " : "以下只编辑末项 · ") + esc(o.name) + "</div>";
}
function multiAction(a) {
  return act(() => {
    for (const id of selected) {
      const o = rec.get(id);
      if (o?.scope !== "item") continue;
      if (a === "multiHide" || a === "multiShow") toggleVisibility(id, a === "multiHide");
      if (a.startsWith("multiRelease-") && E[id]) delete E[id][a.slice("multiRelease-".length)];
    }
  });
}

// Mixed values are not a default copied from the last click. Absolute edits
// keep the ordinary input path. A signed step starts from each object's own
// displayed setting and commits the entire selection as a single transaction.
const multiSteps={
  size:["字号",2], point:["半径",1], thick:["线宽",.5], border:["描边宽度",.5],
  opacity:["不透明度",.1], angle:["角度",5], stroke:["描边"],color:["颜色"],marker:["点形"],dash:["线型"]
};
function multiTargets(key) {
  const all=selected.map(id=>rec.get(id)).filter(Boolean);
  if (key==="size") return all.filter(o=>o.kind==="text" && !fitsToBox(o.val));
  if (key==="opacity") return all;
  return all.filter(o=>key in o.val || key==="angle");
}
function multiValue(o,key) {
  if (key==="opacity") return (o.kind==="group"?o.val.alpha:o.val.opacity)??1;
  return o.val[key]??(key==="dash"?"":key==="angle"?0:null);
}
function decorateMulti(box) {
  for (const row of box.querySelectorAll(".row")) {
    const el=row.querySelector('[data-target="multi"]');
    const key=el?.dataset.prop;
    if (!Object.hasOwn(multiSteps,key)) continue;
    const [title,step]=multiSteps[key];
    const targets=multiTargets(key);
    if (!targets.length) continue;
    const vals=new Set(targets.map(o=>multiValue(o,key)));
    const num=row.querySelector("input[type=number]");
    const paint=key==="color" && box.querySelector(".paintReadout");
    const mixed=paint?paint.dataset.varies==="true":vals.size>1;
    let text=mixed?"多种值":"";
    if (mixed) {
      row.classList.add("mixed");
      const entry=num||row.querySelector(".hex");
      if (entry) {
        entry.value="";
        entry.placeholder="多种值";
        entry.title="输入数值将统一设置";
      }
      if (el.tagName==="SELECT") {
        const opt=new Option("多种值","__mixed__",true,true);
        opt.disabled=true;
        el.prepend(opt);el.value=opt.value;
      }
      if (num) {
        let lo=Infinity,hi=-Infinity;
        for (const v of vals) {lo=Math.min(lo,v);hi=Math.max(hi,v);}
        text+=" "+round(lo)+"–"+round(hi);
      }
    }
    if (!step || !num) continue;
    if (targets.length<selected.length) text+=(text?" · ":"")+"仅 "+targets.length+" 项";
    const mapped=targets.filter(o=>mappedField(o,key)).length;
    if (mapped) text+=(text?" · ":"")+mapped+" 项将覆盖映射";
    if (!mixed && !mapped && !["size","point","thick","border"].includes(key)) continue;
    const relative=document.createElement("div");
    relative.className="relativeEdit";
    relative.dataset.relative=key;
    const adjective=mixed?"统一设置或分别增减":"分别增减";
    relative.innerHTML='<span title="'+adjective+'">'+(text||"分别增减")+'</span>'+
      '<div><button data-delta="-1" aria-label="各减'+title+'" title="每项减去右侧数值">−</button>'+
      '<input type="number" aria-label="'+title+'增减量" min="0" step="any" inputmode="decimal" value="'+step+'">'+
      '<button data-delta="1" aria-label="各加'+title+'" title="每项加上左侧数值">+</button></div>';
    row.after(relative);
  }
}
function nudgeSelection(b) {
  const wrap=b.closest("[data-relative]"),key=wrap.dataset.relative;
  const step=+wrap.querySelector("input").value;
  if (!(step>0 && Number.isFinite(step))) return notify("增减量需要大于 0");
  const row=wrap.previousElementSibling, num=row.querySelector('input[type="number"]');
  const changes=multiTargets(key).map(o=>[o,+(multiValue(o,key)+step*Number(b.dataset.delta)).toFixed(8)]);
  const bad=changes.find(([o,v])=>v<+num.min || v>+num.max || !Number.isFinite(v));
  if (bad) return notify("「"+bad[0].name+"」超出 "+num.min+"–"+num.max+"，未修改。请减小增减量。");
  act(()=>{
    for (const [o,v] of changes) {
      if (key==="opacity" && o.kind==="group") put(o.id,{alpha:v});
      else setProp(o.id,key,v);
    }
  });
  const next=$('.relativeEdit[data-relative="'+key+'"] input');
  if (next) next.value=step;
}
