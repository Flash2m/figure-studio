// Resolve geometry in drawing units. The encoded measurements and the user's
// suspended styles stay intact when a constraint is switched off and back on.
function radiusLimit(value = 0) {
  return Math.max(200, Math.ceil(Math.max(plot.w, plot.h) / 2), Math.ceil(value * 2));
}
function dimensionGuard(v) {
  return v.sizeGuard ? v.guardAxis || "both" : "";
}
function rectGeometry(v) {
  const g = dimensionGuard(v);
  if (!g) return { ...v, insetX: v.inset, insetY: v.inset };
  const ratio = clamp(v.areaWidth ?? 100, 10, 1000);
  return {
    ...v,
    angle: 0,
    r: 0,
    span: g === "height" ? v.span : g === "area" ? ratio : 100,
    heightSpan: g === "width" ? v.heightSpan : g === "area" ? 10000 / ratio : 100,
    insetX: g === "height" ? v.inset : 0,
    insetY: g === "width" ? v.inset : 0,
  };
}
function rectPanel(c, v, polar, mixed = false) {
  const g = dimensionGuard(v);
  let html = c.bool("sizeGuard", "按坐标锁定尺寸");
  if (mixed) html += "<small>所选对象的保护方式不同。开启后会统一保护宽和高。</small>";
  if (mixed && !g) return html;
  if (g) {
    html += (mixed ? controls("multi", { guardAxis: "" }) : c).choice(
      "guardAxis",
      "保护范围",
      [
        ...(mixed ? [["", "多种保护方式"]] : []),
        ["both", "宽和高"],
        ["height", polar ? "只锁径向高度" : "只锁高度"],
        ["width", polar ? "只锁角宽" : "只锁宽度"],
        ["area", "保持面积"],
      ],
      "both",
    );
    if (mixed) return html;
    html +=
      "<small>" +
      {
        both: "保留原始边界。解锁后恢复宽高比例、间隙、圆角和旋转。",
        height: "高度按数据绘制。宽度与水平间隙仍可调。",
        width: "宽度按数据绘制。高度与垂直间隙仍可调。",
        area: "相对原始面积，宽度增大时高度等比缩短。暂不应用间隙、圆角和旋转。",
      }[g] +
      "</small>";
  }
  if (g === "area")
    return html + c.num("areaWidth", polar ? "等面积角宽 %" : "等面积宽度 %", 10, 1000, 0.1, 100);
  if (!g || g === "height") html += c.num("span", polar ? "相对角宽 %" : "相对宽度 %", 1, 250, 0.5, 100);
  if (!g || g === "width")
    html += c.num("heightSpan", polar ? "径向高度 %" : "相对高度 %", 1, 250, 0.5, 100);
  if (g !== "both")
    html += c.num(
      "inset",
      g === "width" ? "纵向间隙 px" : g === "height" ? "横向间隙 px" : "间隙 px",
      0,
      30,
      0.5,
    );
  if (!g && !polar) html += c.num("r", "圆角", 0, 40, 0.5);
  return html;
}

const radiusSettings = ["Min", "Max", "Lo", "Hi", "Mode", "Reverse", "Gain"].map((k) => "radius" + k);
function radiusParent(o) {
  return o?.spec?.layout?.nodes && rec.get("L." + o.spec.layout.nodes);
}
// Share the transfer function, not the data field. A single change of gain
// must scale both layers once, including on saved projects with equal gains.
function linkRadiusScales(plans) {
  for (const p of plans) {
    if (p.spec.mark !== "point" || !p.spec.layout?.nodes) continue;
    const o = rec.get(p.lid),
      parent = radiusParent(o);
    if (parent?.mark !== "point") continue;
    const v = o.val;
    const canShare = parent.val.radiusOn && v.radiusOn && parent.spec.encode.radius && p.spec.encode.radius;
    if (!v.sizeLink) {
      const master = plans.find((plan) => plan.lid === parent.id);
      const matched =
        canShare &&
        p.spec.style?.followSize === true &&
        !radiusSettings.some((k) => Object.hasOwn(p.overrides, k)) &&
        radiusSettings.every((k) => master.source[k] === p.source[k]);
      v.sizeLink = p.source.sizeLink = matched ? "shared" : "own";
    }
    if (v.sizeLink === "shared" && v.follow && v.followSize && canShare) {
      o.sizeMaster = parent.id;
      for (const k of radiusSettings) v[k] = parent.val[k];
    }
  }
}
function pointLinkPanel(o, c) {
  if (o.mark !== "point" || !o.spec?.layout?.nodes) return "";
  const parent = radiusParent(o),
    v = o.val;
  let out = "";
  if (o.scope === "layer" && parent?.mark === "point") {
    const opts = [
      ["own", "独立大小"],
      ["relative", "随节点等比缩放"],
    ];
    if ((parent.val.radiusOn && v.radiusOn) || v.sizeLink === "shared")
      opts.push(["shared", "共用半径映射"]);
    out += c.choice("sizeLink", "关联半径", opts, "own");
    if (v.sizeLink === "shared")
      out +=
        "<small>" +
        (o.sizeMaster
          ? "两层共用范围、插值与缩放，各自读取自己的数值。节点单独改大小时，关联点按比例跟随。"
          : "需要两层都启用半径映射，并开启位置和缩放跟随。当前各自绘制。") +
        "</small>";
    if (v.sizeLink === "relative")
      out += "<small>按节点相对原大小的倍数缩放。只调一层即可，另一层的缩放会叠加。</small>";
  }
  if (parent?.mark === "point" || parent?.mark === "rect") {
    out += c.bool("capRadius", "限制在节点内");
    if (v.capRadius)
      out +=
        c.num("innerGap", "边缘留白 px", 0, 60, 0.1) +
        "<small>根据中心到边界的距离限制可见半径。此约束可能改变面积比，数量图优先用共用映射。</small>";
  }
  return out;
}
function resolvedRadius(v, link, at, id) {
  if (link.box) return link.box.w / 2;
  const parent = link.parentNode;
  if (!parent) return v.point;
  let r = v.point;
  if (v.follow && v.followSize && !Object.hasOwn(E[id] || {}, "point")) {
    if (v.sizeLink === "shared" && link.sharedSize && parent.channelRadius > 0)
      r *= parent.w / (2 * parent.channelRadius);
    else if (v.sizeLink === "relative") r *= Math.min(...parent.scale);
  }
  if (!["point", "rect"].includes(parent.kind)) return r;
  // A shared radius scale is evidence of nested sizes. Edge decorations and
  // arbitrary connected points are not assumed to belong inside the node.
  if (!v.capRadius && !link.sharedSize && !v.innerGap) return r;
  const d = minus(plus(at, [v.dx || 0, v.dy || 0]), plus(parent.origin, parent.offset));
  const [x, y] = turnVector(...d, -parent.angle);
  // Use the distance to each boundary, including slanted marker edges.
  // A conservative outer circle accounts for the child's orientation.
  const poly = nodeOutline(parent, {}, parent.w / 2, parent.h / 2, parent.origin);
  let limit = parent.w / 2 - Math.hypot(x, y);
  if (poly) {
    limit = Infinity;
    for (let i = 0; i < poly.length; i++) {
      const [a, b] = poly[i],
        [u, v] = minus(poly[(i + 1) % poly.length], poly[i]);
      limit = Math.min(limit, (u * (y - b) - v * (x - a)) / (Math.hypot(u, v) || 1));
    }
    if (parent.kind === "rect" && parent.corner > 0) {
      const k = Math.min(parent.corner, parent.w / 2, parent.h / 2);
      const a = Math.abs(x) - parent.w / 2 + k,
        b = Math.abs(y) - parent.h / 2 + k;
      if (a > 0 && b > 0) limit = k - Math.hypot(a, b);
    }
  }
  const max=Math.max(0,(limit - (v.innerGap || 0))/markerExtent(v.marker));
  const item=rec.get(id);
  if (item) {
    item.radiusCap=max;
    item.radiusClipped=!!v.capRadius && r>max+.005;
    item.radiusOutside=!v.capRadius && r*markerExtent(v.marker)>limit+.005;
  }
  return v.capRadius?clamp(r,0,max):r;
}
function markerExtent(mark) {
  return { square: Math.SQRT2, diamond: 1.3, triangle: Math.hypot(1.15, 0.85) }[mark] || 1;
}
function radiusReadout(o) {
  if (!Number.isFinite(o?.visibleRadius)) return "";
  const text = "显示半径 " + round(o.visibleRadius) + " px"+
    (o.radiusOutside?" · 超出关联节点":o.radiusClipped?" · 已限制在节点内":"");
  return (
    text +
    (Math.abs(o.visibleRadius - o.val.point) > 0.005 ? " · 设为 " + round(o.val.point) + " px" : "")
  );
}
function nodeFitPanel(o, c) {
  if (o.mark !== "point" || o.scope !== "layer") return "";
  const mode = o.val.nodeFit || "fixed";
  return (
    c.choice(
      "nodeFit",
      "半径随布局",
      [
        ["fixed", "固定像素"],
        ["plot", "随绘图区等比缩放"],
        ["clearance", "整体缩小以避让"],
      ],
      "fixed",
    ) +
    (mode === "clearance" ? c.num("nodeGap", "最小间隔 px", 0, 80, 0.5, 2) : "") +
    '<small id="nodeFitNote">' +
    esc(o.fitNote) +
    "</small>" +
    "<small>等比模式取绘图区宽高变化中较小的倍数。避让按可见节点外接圆统一缩小，不移动圆心。</small>"
  );
}
function pointFit(plan, batch) {
  const v = plan.lv,
    mode = v.nodeFit || "fixed",
    r = rec.get(plan.lid);
  const orig = baseFrame();
  let factor = mode === "plot" ? Math.min(plot.w / orig.w, plot.h / orig.h) : 1;
  let blocked = 0,
    collisions = 0;
  const gap = mode === "clearance" ? (v.nodeGap ?? 2) : 0;
  const visible = batch
    .filter(
      (n) =>
        !n.hidden &&
        n.appearance.alpha > 0 &&
        (E[n.id]?.opacity ?? n.appearance.style.opacity) > 0 &&
        n.w > 0,
    )
    .map((n) => {
      const [x, y] = plus(n.origin, n.offset);
      return { x, y, r: (n.w / 2) * markerExtent(n.marker) };
    })
    .sort((a, b) => a.x - b.x);
  // Bounding the inner walk keeps large sparse layers practical.
  const maxR = visible.reduce((m, a) => Math.max(m, a.r), 0);
  for (let i = 0; i < visible.length; i++) {
    const a = visible[i];
    for (let j = i + 1; j < visible.length; j++) {
      const b = visible[j];
      if (b.x - a.x > (a.r + maxR) * factor + gap) break;
      const room = Math.hypot(b.x - a.x, b.y - a.y) - gap;
      if (room <= 0) {
        blocked++;
        continue;
      }
      if (room >= (a.r + b.r) * factor - 1e-6) continue;
      if (mode === "clearance") factor = room / (a.r + b.r);
      else collisions++;
    }
  }
  const { X, Y } = plan.axes;
  const outside = X.space
    ? 0
    : visible.filter(
        ({ x, y, r }) =>
          x - r * factor < X.band.lo - 1e-6 ||
          x + r * factor > X.band.hi + 1e-6 ||
          y - r * factor < Y.band.lo - 1e-6 ||
          y + r * factor > Y.band.hi + 1e-6,
      ).length;
  r.radiusFit = factor;
  r.fitNote =
    "实际比例 " +
    round(100 * factor) +
    "%" +
    (outside ? " · " + outside + " 个外接圆越过绘图区边界" : "") +
    (collisions ? " · " + collisions + " 对外接圆相交" : "") +
    (blocked ? " · " + blocked + " 对中心太近，请移动节点或减小间隔" : "");
  return factor;
}
