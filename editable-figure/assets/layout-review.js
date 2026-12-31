// Advisory, read-only checks of the rendered page. In particular a cropped
// observation may be intentional. Never alter an axis or the user's edits.
function inspectPageLayout(fitting = false, checkMarkers = false, sample = null, checkPairs = false) {
  const svg = sample?.svg || $("#art svg"),
    content = svg?.querySelector("#content"), sheet = sample?.page || paper, records = sample?.records || rec;
  if (!svg || !content) return { groups: [], limited: true };
  const area = svg.getBoundingClientRect();
  const sx = area.width / sheet.width,
    sy = area.height / sheet.height;
  if (!sx || !sy || !svg.getScreenCTM()) return { groups: [], limited: true };
  const toPaper = svg.getScreenCTM().inverse();
  const page = { left: 0, right: sheet.width, top: 0, bottom: sheet.height };
  const extent = { left: Infinity, right: -Infinity, top: Infinity, bottom: -Infinity };
  const clips = new Map(),
    groups = new Map(),
    labels = [], markers = [];
  let limited = false;
  const owner = (id) => {
    const o = records.get(id);
    if (o?.spec && o.scope === "item") return "L." + o.spec.id;
    if (o?.owner && records.has(o.owner)) return o.owner;
    if (!o && /^g\.[\w-]+\.p\d+$/.test(id)) return id.split(".").slice(0, 2).join(".");
    return id;
  };
  function add(type, id, side, delta, other) {
    const target = owner(id),
      second = other ? owner(other) : "";
    const key = JSON.stringify([type, target, side, second]);
    if (!groups.has(key)) groups.set(key, { type, target, side, second, delta: 0, items: new Map() });
    const g = groups.get(key);
    g.delta = Math.max(g.delta, delta);
    if(type==="pointPair")(g.pairs??=[]).push([id,other]);
    if (!g.items.has(id)) g.items.set(id, other);
  }
  function bbox(el) {
    const b = el.getBoundingClientRect();
    return {
      left: (b.left - area.left) / sx,
      top: (b.top - area.top) / sy,
      right: (b.right - area.left) / sx,
      bottom: (b.bottom - area.top) / sy,
    };
  }
  // A rectangular SVG clip uses its owner's local coordinates. Project into
  // the same frame as the artwork, including extra margins and chart offsets.
  function frame(el) {
    const holder = el.closest("[clip-path]");
    if (!holder) return null;
    if (!clips.has(holder)) {
      const id = holder.getAttribute("clip-path").match(/^url\(#(.+)\)$/)?.[1];
      const r = id && svg.querySelector("#" + CSS.escape(id) + " > rect");
      let clip = null;
      if (r) {
        const m = toPaper.multiply(holder.getScreenCTM());
        const x = +r.getAttribute("x"),
          y = +r.getAttribute("y");
        const p = new DOMPoint(x, y).matrixTransform(m),
          q = new DOMPoint(x + +r.getAttribute("width"), y + +r.getAttribute("height")).matrixTransform(m);
        clip = {
          left: Math.min(p.x, q.x),
          right: Math.max(p.x, q.x),
          top: Math.min(p.y, q.y),
          bottom: Math.max(p.y, q.y),
        };
      }
      if (!r && fitting && id) {
        const path = svg.querySelector("#" + CSS.escape(id) + " > path");
        if (path) {
          const b = path.getBBox(),
            m = toPaper.multiply(holder.getScreenCTM());
          const p = new DOMPoint(b.x, b.y).matrixTransform(m),
            q = new DOMPoint(b.x + b.width, b.y + b.height).matrixTransform(m);
          clip = { left: p.x, right: q.x, top: p.y, bottom: q.y };
        }
      }
      clips.set(holder, clip);
    }
    return clips.get(holder);
  }
  // Use the text's oriented ink box. The normal getBoundingClientRect includes
  // a font's line spacing, and falsely reports intersecting diagonal ticks.
  function textBox(el, id) {
    const frame = el.parentElement.previousElementSibling;
    const fitted = frame?.hasAttribute("data-fit-hit");
    if (fitted) el = frame;
    const b = el.getBBox();
    if (!b.width || !b.height) return null;
    let x = b.x,
      y = b.y,
      w = b.width,
      h = b.height;
    const o = records.get(id);
    const style = o?.val;
    if (!fitted && style?.size && el.hasAttribute("y")) {
      const m = labelMetrics(el.textContent, style);
      if (m.up + m.down > 0 && m.up + m.down <= b.height * 1.35) {
        y = +el.getAttribute("y") - m.up;
        h = m.up + m.down;
      }
    } else if (!fitted) {
      y += h * 0.12;
      h *= 0.76;
    }
    const m = toPaper.multiply(el.getScreenCTM());
    const points = [
      [x, y],
      [x + w, y],
      [x + w, y + h],
      [x, y + h],
    ].map(([u, v]) => {
      const p = new DOMPoint(u, v).matrixTransform(m);
      return [p.x, p.y];
    });
    const { center, width, height } = boundsOf(points);
    return {
      id,
      points,
      angle: (Math.atan2(m.b, m.a) * 180) / Math.PI,
      left: center[0] - width / 2,
      right: center[0] + width / 2,
      top: center[1] - height / 2,
      bottom: center[1] + height / 2,
    };
  }
  function breach(which, id, b, edge, pad) {
    const dist = {
      left: edge.left - b.left,
      right: b.right - edge.right,
      top: edge.top - b.top,
      bottom: b.bottom - edge.bottom,
    };
    for (const [side, n] of Object.entries(dist)) if (n > pad) add(which, id, side, n);
  }
  function painted(el) {
    if (el.closest('defs,clipPath,[opacity="0"],[display="none"],[visibility="hidden"]')) return false;
    const fill = el.getAttribute("fill"),
      stroke = el.getAttribute("stroke");
    if (fill === "transparent" || stroke === "transparent") return false;
    const solid = el.localName !== "line" && fill !== "none" && el.getAttribute("fill-opacity") !== "0";
    const edged =
      stroke &&
      stroke !== "none" &&
      el.getAttribute("stroke-width") !== "0" &&
      el.getAttribute("stroke-opacity") !== "0";
    return solid || edged;
  }
  for (const el of content.querySelectorAll("circle,ellipse,rect,polygon,polyline,path,line,text")) {
    if (!painted(el)) continue;
    const id = el.closest("[data-id]")?.dataset.id;
    if (!id && !fitting) continue;
    const text = el.localName === "text";
    if (text && !el.textContent.trim()) continue;
    const b = text ? textBox(el, id) : bbox(el);
    if (!b || ![b.left, b.top, b.right, b.bottom].every(Number.isFinite)) continue;
    if (
      (el.localName === "rect" || el.localName === "ellipse" || el.localName === "circle") &&
      (b.left === b.right || b.top === b.bottom)
    )
      continue;
    const clip = frame(el);
    const o = records.get(id);
    let visible = b;
    if (fitting && el.hasAttribute("stroke") && el.getAttribute("stroke") !== "none") {
      const m = toPaper.multiply(el.getScreenCTM()),
        r = +(el.getAttribute("stroke-width") ?? 1) / 2;
      const px = r * Math.hypot(m.a, m.c),
        py = r * Math.hypot(m.b, m.d);
      visible = { left: b.left - px, right: b.right + px, top: b.top - py, bottom: b.bottom + py };
    }
    if (clip) {
      // A marker centred on a limit is acceptable. Count a data point only
      // when its centre actually crosses the rectangular cropping boundary.
      const point =
        o?.mark === "point" ||
        o?.kind === "point" ||
        el.localName === "circle" ||
        /^g\.[\w-]+\.p\d+$/.test(id);
      if (!fitting && point) {
        const cx = (b.left + b.right) / 2,
          cy = (b.top + b.bottom) / 2;
        breach("clip", id, { left: cx, right: cx, top: cy, bottom: cy }, clip, 0.05);
      } else if (!fitting) breach("clip", id, b, clip, 0.75);
      visible = {
        left: Math.max(clip.left, visible.left),
        top: Math.max(clip.top, visible.top),
        right: Math.min(clip.right, visible.right),
        bottom: Math.min(clip.bottom, visible.bottom),
      };
      if (visible.left > visible.right || visible.top > visible.bottom) continue;
    }
    if (fitting) {
      extent.left = Math.min(extent.left, visible.left);
      extent.right = Math.max(extent.right, visible.right);
      extent.top = Math.min(extent.top, visible.top);
      extent.bottom = Math.max(extent.bottom, visible.bottom);
      continue;
    }
    if ((checkMarkers||checkPairs) && !text && (o?.mark==="point" || o?.kind==="point" || /^g\.[\w-]+\.p\d+$/.test(id))) {
      const x=(b.left+b.right)/2, y=(b.top+b.bottom)/2;
      if (x>=visible.left && x<=visible.right && y>=visible.top && y<=visible.bottom &&
          x>=0 && x<=page.right && y>=0 && y<=page.bottom) markers.push({x,y,id,r:Math.min(b.right-b.left,b.bottom-b.top)/2});
    }
    breach("paper", id, visible, page, 1);
    if (text && b.left < page.right && b.right > 0 && b.bottom > 0 && b.top < page.bottom)
      labels.push({...b,clip, text:el.textContent});
  }
  // Buffered points have the same centers and clipping as ordinary SVG
  // marks. Include all of them even though the live page has one paint node.
  if (records.get("paper")?.clouds?.size) for (const el of content.querySelectorAll("image[data-cloud]")) {
    const stream=records.get("paper").clouds.get(el.dataset.cloud),clip=frame(el);
    if (!stream) continue;
    for (const p of stream.points) {
      if (!p.alpha || !p.r) continue;
      const x=p.x+sheet.left,y=p.y+sheet.top,r=p.r+p.width/2;
      if (clip&&(x<clip.left-.05||x>clip.right+.05||y<clip.top-.05||y>clip.bottom+.05)) {
        if (!fitting) breach("clip",p.id,{left:x,right:x,top:y,bottom:y},clip,.05);
        if (x+r<clip.left||x-r>clip.right||y+r<clip.top||y-r>clip.bottom) continue;
      }
      const b={left:Math.max(clip?.left??-Infinity,x-r),right:Math.min(clip?.right??Infinity,x+r),
        top:Math.max(clip?.top??-Infinity,y-r),bottom:Math.min(clip?.bottom??Infinity,y+r)};
      if (fitting) {
        extent.left=Math.min(extent.left,b.left);extent.right=Math.max(extent.right,b.right);
        extent.top=Math.min(extent.top,b.top);extent.bottom=Math.max(extent.bottom,b.bottom);
      } else {
        breach("paper",p.id,b,page,1);
        if ((checkMarkers||checkPairs)&&x>=0&&x<=page.right&&y>=0&&y<=page.bottom&&x>=b.left&&x<=b.right&&y>=b.top&&y<=b.bottom)
          markers.push({id:p.id,x,y,r:p.r});
      }
    }
  }
  if (fitting) return { extent };
  if (sample?.geometry) return {labels,markers,page};
  // Sweep left-to-right. In an intentionally dense stack, bound the work
  // and tell the user that only part of the overlap search was performed.
  labels.sort((a, b) => a.left - b.left);
  let tests = 0;
  pairs: for (let i = 0; i < labels.length; i++) {
    const a = labels[i];
    for (let j = i + 1; j < labels.length; j++) {
      const b = labels[j];
      if (b.left >= a.right - 0.5) break;
      if (++tests > 200000) {
        limited = true;
        break pairs;
      }
      if (a.id === b.id || a.top >= b.bottom - 0.5 || a.bottom <= b.top + 0.5) continue;
      if (labelsTouch(a, b)) {
        add("overlap", a.id, "", 0, b.id);
        break;
      }
    }
  }
  // Explicit opt-in: network labels and tagged points often overlap by design.
  // This uses rotated text rectangles and the mark centre, not its bounding box.
  if(checkPairs&&markers.length){
    // Sweep in paper coordinates so that zoom does not change the result.
    const points=[...new Map(markers.map(p=>[p.id,p])).values()].sort((a,b)=>a.x-b.x);
    const maxR=points.reduce((r,p)=>Math.max(p.r,r),0);
    let checks=0,hits=0;
    pairs:for(let i=0;i<points.length;i++){
      const a=points[i];
      for(let j=i+1;j<points.length;j++){
        const b=points[j];
        if(b.x-a.x>a.r+maxR)break;
        if(++checks>300000||hits>=5000){limited=true;break pairs;}
        const overlap=a.r+b.r-Math.hypot(a.x-b.x,a.y-b.y);
        if(overlap<=0.5)continue;
        const flip=owner(a.id)>owner(b.id);
        add("pointPair",flip?b.id:a.id,"",overlap,flip?a.id:b.id);
        hits++;
      }
    }
  }
  if (checkMarkers&&markers.length) {
    markers.sort((a,b)=>a.x-b.x);
    let first=0, checks=0;
    touch: for (const a of labels) {
      while (first<markers.length && markers[first].x<a.left) first++;
      const [[x,y],b,,d]=a.points;
      for (let j=first;j<markers.length && markers[j].x<=a.right;j++) {
        if (++checks>300000) {limited=true;break touch;}
        const p=markers[j];
        if (p.y<a.top || p.y>a.bottom || p.id===a.id) continue;
        const inside=([u,v])=>{
          const t=(p.x-x)*(u-x)+(p.y-y)*(v-y);
          return t>=0 && t<=(u-x)**2+(v-y)**2;
        };
        if (inside(b) && inside(d)) add("marker",a.id,"",0,p.id);
      }
    }
  }
  for (const o of records.values()) {
    // Inspect the resolved axis, including a changed range or layer binding.
    // Entire field beyond one edge is a hint, never an automatic conversion.
    if (o.scope === "layer" && !o.val.hide && !o.val.clip && o.rows.length &&
        !records.get("K."+o.mark)?.val.hide) {
      for (const ch of positionChannels(o)) {
        const n = o.spec.encode[ch], axis = o.axes[ch[0].toUpperCase()];
        if (!o.val["margin"+ch[0].toUpperCase()] && outsideSide(o,ch,axis,n)!=null)
          add("anchor",o.id,ch,0);
      }
    }
    if (!o.blocked && !o.val.hide && !o.missing) {
      if (o.radiusOutside) add("outsideNode",o.id,"",0,o.refs?.[0]);
      if (o.independentColor && o.scope==="item" && !o.tone && !o.colorHighlight) {
        const g=records.get(o.groupId);
        if (g?.manualColor && o.subset && String(o.val.color).toLowerCase()!==String(g.val.color).toLowerCase())
          add("groupColour",o.id,"",0,o.groupId);
      }
    }
    if (o.areaIssue) add("constraint",o.id,"",0);
    if (o.relationIssue) add("relation",o.id,"",0);
  }
  const rank = { anchor:2, outsideNode:2, groupColour:2, paper: 0, clip: 1, constraint: 2, relation: 2, overlap: 3, marker: 4,pointPair:5 };
  return {
    groups: [...groups.values()].sort((a, b) => rank[a.type] - rank[b.type] || b.items.size - a.items.size),
    limited,
  };
}

function readLayoutReview(checkMarkers=false,checkPairs=false) {
  try {
    return inspectPageLayout(false,checkMarkers,null,checkPairs);
  } catch (err) {
    // A viewer without full SVG measurement should still be able to export.
    console.warn("Figure Studio layout check", err);
    return { groups: [], error: true };
  }
}
function exportCheckLine() {
  const { groups, limited, error } = readLayoutReview();
  const summary = error
    ? "暂时无法测量"
    : groups.length
      ? groups.length + " 组建议复核"
      : limited
        ? "仅完成部分检查"
        : "未发现明显问题";
  return `<button type="button" class="checkLine" data-action="reviewLayout" data-result="${error ? "error" : groups.length ? "notice" : limited ? "limited" : "ok"}"><strong>版面检查</strong><span>${summary}</span>${ic("down")}</button>`+
    (groups.some(g=>g.type==="overlap"||g.type==="marker")?button("arrange","查看排版建议","arrange"):"");
}
function markersAvailable(){
  return [...rec.values()].some(o=>o.mark==="point"||o.kind==="point")||!!rec.get("paper").clouds?.size;
}
function showLayoutReview(checkMarkers=false,checkPairs=false) {
  const { groups, limited, error } = readLayoutReview(checkMarkers,checkPairs);
  const sideName = { top: "上", bottom: "下", left: "左", right: "右" };
  const typeName = { anchor:"轴外定位", pointPair:"数据点可能重叠", outsideNode:"标记超出关联节点", groupColour:"独立颜色与组色不同", marker:"文字可能遮住数据点", constraint: "文字区域约束", relation: "联动与比例", clip: "绘图区裁剪", paper: "超出纸张", overlap: "文字可能重叠" };
  const shortName = (id) => {
    const o = rec.get(id);
    const text = o?.kind === "text" && o.val?.text;
    const v = String(text || o?.name || id);
    return v.length > 52 ? v.slice(0, 50) + "…" : v;
  };
  const go = (id, label, prop = "", action = "") =>
    `<button type="button" data-check-go="${esc(id)}" data-check-prop="${esc(prop)}" data-check-action="${esc(action)}" title="${esc(label)}">${esc(label)}</button>`;
  function target(g) {
    if (g.type==="anchor") {
      const id=rec.get(g.target).axes[g.side[0].toUpperCase()].id;
      return go(id, "查看"+rec.get(id).name);
    }
    if (g.type==="outsideNode") return go([...g.items.keys()][0],"查看半径","point");
    if (g.type==="groupColour") return go(g.second,"检查组色","color");
    if (g.type === "paper") return go("paper", "查看画布适配", "", "fitpaper");
    if (g.type==="pointPair" || g.type === "marker" || g.type === "overlap" || g.type === "constraint" || g.type === "relation") return "";
    const spec = rec.get(g.target)?.spec;
    if (spec?.space) return go(spaceRef(spec), "查看坐标布局");
    const key = ["top", "bottom"].includes(g.side) ? "y" : "x";
    const id = axisRef(spec ? axisFor(spec, key) : key),
      axis = rec.get(id);
    if (!axis) return "";
    const low = ["left", "bottom"].includes(g.side) !== !!axis.val.reverse;
    const prop = axis.cat ? "" : low ? "min" : "max";
    return go(id, axis.name + (prop ? (low ? " · 下限" : " · 上限") : " · 范围"), prop);
  }
  function positionHint(g) {
    if (g.type !== "clip") return "";
    const row = rec.get(g.target);
    if (!row?.axes || row.spec?.space) return "";
    const key = ["left", "right"].includes(g.side) ? "x" : "y";
    const axis = rec.get(axisRef(axisFor(row.spec, key)));
    const scale = row.axes[key.toUpperCase()];
    if (!axis || axis.cat || !scale?.band || !scale.invert) return "";
    const value = scale.invert(
      ["left", "top"].includes(g.side) ? scale.band.lo - g.delta : scale.band.hi + g.delta,
    );
    if (!Number.isFinite(value)) return "";
    return " · 最远位置约 " + Number(value.toPrecision(4));
  }
  function render(g) {
    const samples = g.pairs||[...g.items];
    const count = samples.length;
    let desc = shortName(g.target);
    if (g.type==="anchor") desc+=" · "+g.side.toUpperCase()+" = "+rec.get(g.target).spec.encode[g.side]+
      " 位于轴范围外。若是排版，可在绘图区固定间距。真实读数请保留轴坐标。";
    else if (g.type==="outsideNode") desc+=" · 可开启边界限制，或保留当前尺寸";
    else if (g.type==="groupColour") desc+=" · "+shortName(g.second)+" 中有 "+count+" 项使用不同颜色";
    else if (g.type === "relation") {
      if (g.target==="paper") desc="记录归属";
      desc += " · " + rec.get(samples[0][0]).relationIssue;
    }
    else if (g.type === "constraint") desc += " · " + rec.get(samples[0][0]).areaIssue;
    else if (g.type === "overlap" || g.type==="marker"||g.type==="pointPair") {
      if (g.target !== g.second) desc += " 与 " + shortName(g.second);
      if(g.pairs)desc+=" · "+count+" 对";
    } else
      desc +=
        " · " + sideName[g.side] + "侧超出约 " + Math.round(g.delta * 10) / 10 + " px" + positionHint(g);
    const row = (k) => {
      const [a, b] = samples[k];
      return (
        `<div class="checkTarget">${go(a, g.type==="relation" && a==="paper" ? "核对数据" : shortName(a))}${b ? "<span>与</span>" + go(b, shortName(b)) : ""}</div>` +
        (count > 1
          ? `<div class="checkStep"><button aria-label="上一个对象" data-check-step="-1" ${k ? "" : "disabled"}>‹</button><span>${k + 1} / ${count}</span><button aria-label="下一个对象" data-check-step="1" ${k + 1 < count ? "" : "disabled"}>›</button></div>`
          : "")
      );
    };
    const block = document.createElement("article");
    block.dataset.checkType = g.type;
    block.dataset.checkSide = g.side;
    block.dataset.checkCount = count;
    block.innerHTML = `<div class="checkTitle"><strong>${typeName[g.type]}</strong><span>${esc(desc)}</span>${target(g)}</div><div class="checkChoice">${row(0)}</div>`;
    let pos = 0;
    block.onclick = (e) => {
      const step = e.target.closest("[data-check-step]");
      if (step) {
        pos = clamp(pos + +step.dataset.checkStep, 0, count - 1);
        block.querySelector(".checkChoice").innerHTML = row(pos);
        const next =
          block.querySelector('[data-check-step="' + step.dataset.checkStep + '"]:enabled') ||
          block.querySelector("[data-check-step]:enabled");
        next?.focus({ preventScroll: true });
        return;
      }
      const link = e.target.closest("[data-check-go]");
      if (!link) return;
      const { checkGo: id, checkProp: prop, checkAction: action } = link.dataset;
      if (g.type==="relation" && id==="paper") return openDataReview();
      loadPoint(id);
      if (!rec.has(id)) return notify("请从图层面板定位该对象");
      revealSetting(g.type==="relation" ? relationTarget(rec.get(id),prop) : { id, prop, target: id, action });
    };
    return block;
  }
  const summary = error
    ? "当前浏览器无法测量图形，请用预览核对。"
    : groups.length
      ? "点对象名定位，或直接查看对应的坐标轴和画布设置。"
      : limited
        ? "已检查部分内容。"
        : "未发现明显越界、裁剪或文字重叠。";
  popup(
    "版面检查",
    `<section id="layoutReview">
    <p role="status">${summary}</p>
    ${groups.some(g=>g.type==="anchor") ? button("reviewMargins","轴外排版") : ""}
    ${["vector","heat"].includes(f.type)?"":'<label class="checkMarkers"><input type="checkbox" id="checkMarkers" '+(checkMarkers?"checked":"")+'>同时检查文字是否遮住数据点</label>'}
    ${markersAvailable()?'<label class="checkMarkers"><input type="checkbox" id="checkPairs" '+(checkPairs?"checked":"")+'>检查数据点之间的重叠</label>':""}
    ${checkPairs?'<small>根据点心与半径估算，忽略描边和 0.5 px 内的相交。异形点按近似圆计算。仅提示，不移动点。</small>':""}
    ${checkMarkers?'<small>按旋转后的文字框和点中心估算。每段文字列举一处相关点。刻意放在点内的编号也可能被列出。</small>':""}
    ${hasDataIssue()?dataReviewEntry():""}<div class="checkList"></div>
    <small>${limited ? "对象密集，仅核对了部分重叠。" : ""}画面按纸边、矩形绘图区和文字边界估算。${f.type==='layers'?'另核对已声明的联动与数据引用。':''}散点以中心为准。位置为图形边缘或点心对应的轴读数。可保留有意的裁剪和叠放。</small>
    <div class="checkActions">${button("arrange","排版建议")}${button("close", "返回编辑")}${button("export", "导出选项", "export")}</div>
  </section>`,
  );
  const toggle=$("#layoutReview #checkMarkers");
  const pairs=$("#layoutReview #checkPairs");
  if(toggle)toggle.onchange=()=>showLayoutReview(toggle.checked,checkPairs);
  if(pairs)pairs.onchange=()=>showLayoutReview(checkMarkers,pairs.checked);
  const list = $("#layoutReview .checkList");
  groups.forEach((g) => list.appendChild(render(g)));
  $("#modal").scrollTop = 0;
}

// Exclude everything beyond a crop from paper adaptation. A fit changes only
// page offsets and dimensions. It does not reset any chart layout or domains.
function pageFittingControls(v) {
  const { bool, num } = controls("paper", v);
  const pad = v.fitMargin ?? 30;
  const entry = (key, label) => num(key, label + " px", 0, 1000, 1, pad, false);
  const pads = v.splitMargins
    ? entry("fitLeft", "左边距") +
      entry("fitRight", "右边距") +
      entry("fitTop", "上边距") +
      entry("fitBottom", "下边距")
    : entry("fitMargin", "四周边距");
  return section(
    "画布适配",
    button("reviewLayout", "版面检查") +
      bool("splitMargins", "分别设四边") +
      pads +
      button("fitpaper", "让纸张包住全部内容", "fit") +
      "<small>点击后按当前可见内容和边距适配，保留图形尺寸。会固定纸张大小，可在「纸张」中取消。</small>",
  );
}
function fitVisiblePage() {
  const { extent: b } = inspectPageLayout(true);
  if (!b || !Object.values(b).every(Number.isFinite))
    return notify("没有可测量的内容，请先显示要保留的图形。");
  const pad = (side) =>
    clamp((paper.splitMargins ? paper["fit" + side] : null) ?? paper.fitMargin ?? 30, 0, 1000);
  // Round outwards once. This also absorbs SVG matrix rounding at the pixel boundary.
  const l = Math.floor(round(b.left - paper.left) - pad("Left"));
  const r = Math.ceil(round(b.right - paper.left) + pad("Right"));
  const t = Math.floor(round(b.top - paper.top) - pad("Top"));
  const h = Math.ceil(round(b.bottom - paper.top) + pad("Bottom"));
  return act(() =>
    put("paper", {
      width: Math.max(200, r - l),
      height: Math.max(180, h - t),
      left: -l,
      top: -t,
      fixedSize: true,
    }),
  );
}
