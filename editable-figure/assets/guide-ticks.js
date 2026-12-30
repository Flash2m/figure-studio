// Pinned values concern labels only. They do not change breakpoints or
// the numeric domain. An off-scale pin stays dormant until it is in range.
const colorGuide = (o) => o?.kind === "scale" || (o?.kind === "guide" && o.channel === "color");
const numericKeyGuide=o=>o?.kind==="guide"&&o.channel!=="color"&&!!channels[o.channel];
function symbolValues(v,lo,hi) {
  const defaults=[hi,lo+(hi-lo)*0.5,lo].map((value,key)=>({value,key}));
  const pins=tickPins(v);
  if(!pins.length)return defaults;
  const values=new Set(pins.filter(x=>x>=lo&&x<=hi));
  if(v.tickEnds!==false){values.add(lo);values.add(hi);}
  // Key manual label edits by the represented value, even after a domain change.
  return [...values].sort((a,b)=>b-a).map(value=>({value,key:"v"+String(value).replace(".","d").replace("+","p")}));
}
function symbolTickFields(o){
  const v=o.val, pins=tickPins(v), style=rec.get(o.owner).val;
  const lo=style[o.channel+"Min"],hi=style[o.channel+"Max"];
  const c=controls(o.id,{...v,tickValues:pins.join(", "),tickEnds:v.tickEnds!==false});
  return section("图例刻度",c.str("tickValues","固定数值")+
    '<small>用逗号分隔，清空恢复自动。仅显示 '+round(lo)+' 至 '+round(hi)+' 范围内的值，按从大到小等距排列。</small>'+
    c.bool("tickEnds","保留两端刻度")+
    (pins.some(n=>n<lo||n>hi)?'<small class="notice-warn">超出范围的数值已保留，暂不显示。</small>':"")+
    button("clearGuideTicks","恢复自动刻度"),true,"guideTickSettings");
}
function guidePoints(o) {
  const owner = o.kind === "scale" ? o : rec.get(o.owner);
  return rampPoints(owner.val, o.kind === "scale");
}
function tickPins(v) {
  return Array.isArray(v.pinnedTicks) ? [...new Set(v.pinnedTicks.filter(Number.isFinite))] : [];
}
function choosePins(id, source) {
  const parts = source.trim().split(/[，,、\s;；]+/).filter(Boolean);
  if (parts.some((s) => !/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(s) || !Number.isFinite(+s))) {
    if (editing) editing.reason = "请输入数值，用逗号或空格分隔";
    return false;
  }
  put(id, { pinnedTicks: [...new Set(parts.map(Number))].sort((a, b) => a - b) });
  return true;
}
function guideTickFields(o) {
  const v = o.val, points = guidePoints(o), pins = tickPins(v);
  const c = controls(o.id, { ...v, tickValues: pins.join(", ") });
  const candidates = [...new Set([...points.map((p) => p.value), ...pins])].sort((a,b) => a-b);
  const outside = pins.filter((n) => n < points[0].value || n > points.at(-1).value);
  const list = candidates.map((value) => {
    const active = pins.includes(value);
    return `<button type="button" aria-pressed="${active}" class="${active ? 'active' : ''}" data-action="keepTick-${value}" title="${active ? '取消' : ''}固定刻度 ${value}">${active ? "✓ " : ""}${value}</button>`;
  }).join("");
  return section(
    "色标刻度",
    c.choice("tickDisplay", "显示方式", [
      ["auto", "自动避让，保留固定值"], ["fixed", "仅固定值和所选端点"], ["all", "全部节点与固定值"],
    ], "auto") +
    c.str("tickValues", "固定数值") +
    '<div class="kindList guidePins">' + list + '</div>' +
    '<small>点数值固定或取消。也可输入任意刻度，用逗号分隔。只影响读数，不改变配色。</small>' +
    (outside.length ? '<small class="notice-warn">范围外暂不显示 ' + esc(outside.join("、")) + '</small>' : '') +
    c.bool("tickEnds", "保留两端刻度", true) +
    c.num("tickClearance", "文字留白 px", 0, 24, 0.5, 3) +
    c.bool("tickLeaders", "错开时显示引线", true) +
    (o.tickExtra > 0.1 ? '<small>为避免重叠，文字向下延伸 ' + round(o.tickExtra) + ' px。可加长色带。</small>' : '') +
    button("clearGuideTicks", "恢复自动刻度"),
    true, "guideTickSettings",
  );
}
function toggleGuideTick(o, action) {
  if (!colorGuide(o)&&!numericKeyGuide(o)) return;
  act(() => {
    if (action === "clearGuideTicks") {
      if (E[o.id]) for (const k of ["tickDisplay","pinnedTicks","tickEnds","tickClearance","tickLeaders"]) delete E[o.id][k];
      return;
    }
    const value = Number(action.slice("keepTick-".length));
    if (!Number.isFinite(value)) return;
    const pins = new Set(tickPins(o.val));
    if (!pins.delete(value)) pins.add(value);
    put(o.id, { pinnedTicks: [...pins].sort((a, b) => a - b) });
  });
}
// Keep automatic compact labels for old charts. An explicit decimal count
// must preserve trailing zeroes on every numeric guide.
function guideNumber(value, digits) {
  return digits >= 0 ? value.toFixed(digits) : String(+value.toFixed(2));
}
function colorTicks(id, stops, length, v) {
  const legacy = id === "scale";
  const lo = stops[0].value, hi = stops.at(-1).value;
  const pins = new Set(tickPins(v).filter((x) => x >=lo && x <=hi));
  const candidates = stops.map((p) => ({ key:p.key, value:p.value }));
  if (stops.length === 2) candidates.push({value: (lo + hi)/2, key: 1});
  for (const value of pins) {
    if (!candidates.some((p) => p.value === value))
      candidates.push({ key: "p" + String(value).replace(".", "_").replace("+", ""), value });
  }
  const gap = Math.max(0, v.tickClearance ?? 3);
  const forced = [], optional = [];
  for (const p of candidates) {
    const endpoint = p.value === hi || p.value === lo;
    const pin = pins.has(p.value);
    if (endpoint && v.tickEnds === false && !pin) continue;
    const tick = E[id + (legacy ? ".t" : ".") + p.key];
    p.actual = ((hi - p.value) / (hi - lo)) * length;
    p.extent = (tick?.size ?? v.size) / 2;
    p.pin = pin;
    p.text = pin || legacy ? String(p.value) : guideNumber(p.value, v.digits);
    if (pin || endpoint || v.tickDisplay === "all") forced.push(p);
    else if (v.tickDisplay !== "fixed") optional.push(p);
  }
  // An optional label may be dropped. Endpoints and pins always get space,
  // regardless of their order or the current paper zoom.
  const separation = (a,b) => a.extent + gap + b.extent;
  for (const p of optional.reverse()) {
    if (forced.every((q) => Math.abs(p.actual - q.actual) + 1e-7 >= separation(p,q))) forced.push(p);
  }
  const ticks = forced.sort((a,b) => b.value - a.value);
  let minimum = 0;
  ticks.forEach((t,i) => {
    if (i) minimum += separation(ticks[i-1],t);
    t.pos = i ? Math.max(t.actual,ticks[i-1].pos + separation(ticks[i-1], t)) : t.actual;
  });
  const extra = Math.max(0, minimum - length);
  rec.get(id).tickExtra = extra;
  for (let i=ticks.length-1; i>=0; i--) {
    const next=ticks[i+1], t=ticks[i];
    t.pos=Math.min(t.pos, next ? next.pos - separation(t,next) : length + extra);
  }
  return ticks;
}
function tickLeader(tick, x, y, gap, style) {
  if (style.tickLeaders === false || Math.abs(tick.actual-tick.pos) < .25) return "";
  const right = Math.max(1, gap - 2);
  return line(x, y+tick.actual, x+right, y+tick.pos, style.color, .85);
}

