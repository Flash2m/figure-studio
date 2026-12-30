// Search the actual inspector offered by this figure. Sliders and number
// inputs share one record. Opening a result never activates a button or
// toggles a setting.
function searchKey(s) {
  return String(s ?? "")
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\s·,。.:：%°()（）/_\-]+/g, "");
}
function settingAliases(id, k, label, sectionName) {
  let words = "";
  if (sectionName.includes("网格线")) {
    words += "背景灰色参考线辅助线格线";
    words += sectionName.includes("横向")
      ? " 背景灰色横线 背景横线 灰色横线 水平线 横网格 水平网格"
      : " 背景灰色竖线 背景竖线 灰色竖线 纵线 竖网格 垂直网格";
    if (k === "grid") words += " 取消 删除 关闭 隐藏 开关";
  }
  const names = {
    groupGap: "组距 分组间距 组间距离",
    ownerLayer:"按字段单向跟随显隐 绑定图层 联动显示 关联隐藏",
    width:"柱宽 组宽",
    axisGap: "柱子到Y轴距离 首柱离轴 Y轴间距 左侧留白 左间距",
    space: "组内间距 柱间距",
    categoryGap: "组间距 组距",
    categoryPitch: "列宽 组宽",
    categoryOffset: "距Y轴 留白 左右偏移",
    compactBy: "隐藏空行 隐藏空列 去掉空白 空位 收拢 压缩 间距 重排 类别 多层并集 两个端点",
    carryHide: "联动显隐 隐藏注释 隐藏背景 同一记录",
    breaks: "分类断点 类别分隔 分组边界",
    autoAngle: "标签自动旋转 横轴文字避让 智能旋转 防重叠",
    angle: "角度 文字转向 倾斜 竖排",
    orient: "文字方向 自动旋转 放射状",
    axisScale: "线性 对数轴 对数刻度 对数坐标 log symlog",
    related: "联动高亮 关联 跨层 选中 同步样本",
    relatedLayer: "联动的目标图层",
    boxMode: "文字挤压 自适应 宽高 拉伸 文字框 缩小",
    boxFit: "文字拉伸 适合矩形",
    size: "字体大小 字号",
    font: "字体 字型 字体族",
    spacing: "字间距 字符间距 字距",
    fitValue: "数值自适应 数值挤压 数字超出 过长时缩小",
    point: "点大小 半径",
    radiusGain: "点半径 大小缩放 点大小 气泡大小 半径缩放",
    radiusHi: "点半径 点大小 气泡大小 半径上限",
    alpha: "透明度",
    thick: "线条粗细",
    endMark: "箭头 终点形状",
    avoid: "避免重叠 自动避让",
    route: "折线 连接线 连线 弯曲",
    leader: "指示线 引导线",
    coverage: "区间拆分 断开 保持成员 分段 跨区段",
    alignMode: "零点对齐 双轴 同步范围 参考点 对齐基准 轴联动",
    followReverse: "同步反向 同步方向 方向联动",
    mainAnchor: "主轴参考值",
    axisAnchor: "副轴对齐值 次轴参考值",
    heightSpan: "相对高度 矩形高度",
    hide: "显示 隐藏 开关",
    pairMode:"保持正圆 圆变椭圆 圆形不变形 比例锁定 横纵等长 等单位 单位等长 固定宽高比 轴对",
    pairRatio:"单位比 横纵比 宽高比",
    fitAlign:"留白 坐标区对齐位置 居中",
    weight:"分栏宽度 面板比例 轨道宽高 副图大小 权重 占比",
    syncCross:"横纵轴同步 互联 单位 同量纲 交叉同步",
    edgeMode:"连线等长 边长 固定长度 连边 保持平行 整体平移 刚体 节点距离 几何约束",
    fragmentBy:"片段 合并分段 整条连接 隐藏断线",
    ownerLayer:"单向跟随 隐藏 跟着消失 端点 主从关系 按字段显隐",
    brushPeer:"同步两个框 共享选区 对照 边界同步 双框 同步范围",
    countLayer:"图例人数 计数 随显隐更新 动态图例 按组计数 数量 统计口径",
    source:"分箱 重算 计数 动态统计 按记录更新汇总 频数 按字段汇总 数据来源",
    scopeFrom:"统一范围 共用筛选 联动口径 同步汇总",
    countFrom:"统一范围 图例同步 联动口径",
    expandLabels:"自动加宽 文字超出 边缘 裁剪 容纳标签",
    lockAspect: "锁比例 等比例 正方形",
    autoFit: "自适应",
    tickValues: "固定刻度 关键刻度 必显 色标",
    hitMode: "穿透 点击 鼠标 热区 选不到 被挡住 误触",
    excludeHidden: "统计口径 显示项 可见项 仅未隐藏 分母",
    rectMatch: "整格 相交 包含 交叠 中心 格心",
    areaLayer:"区域约束 交集 轮廓 排除",areaMode:"文字区域约束",areaRule:"内外 文字定位",areaGap:"文字 边界间距",
    vertexLayer:"顶点路径 逐点联动 断线 锚点", vertexHide:"隐藏断开 跳过 跨过 整条隐藏 跨边界 分段 消失",vertexMove:"跟随移动",vertexRef:"关联顶点 绑定记录",
    statLayer:"关联层 取值图层 统计来源",statField:"汇总 均值 中位数 求和 平均 选区统计",statGroup:"按组 分层 统计",statOp:"均值 加权 中位数 标准差 分位数",
    relatedVia: "配对 一一对应 ID 跨表关联 记录联动",
    relatedRaise: "联动置顶 遮挡 前景",
    raise: "高亮置顶 遮挡 前景",
    paintValues: "覆盖数值色阶 恢复连续颜色",
    tint: "批量改色 保留数值 保护文字",
    syncAxis:"同范围 双轴 主轴 同步 跨面板 联动", syncTicks:"刻度 同步", syncRange:"范围 尺度 同步",
    syncDirection:"反向 同步",syncPadding:"留白 同步",
    sizeGuard: "面积保护 宽高 坐标", guardAxis:"锁宽 锁高 保护范围 保持面积",
    areaWidth:"等面积宽度",nodeFit:"半径 避让 随绘图区等比缩放",nodeGap:"节点间隔",
    sizeLink:"半径 共享比例 共用映射 关联大小",capRadius:"内外圆 包含 约束 半径",
    rotation: "旋转角度",
    fromAnchor: "起点 关联 锚点",
    toAnchor: "终点 关联 锚点",
    mirror: "翻转",
    dash: "实线 虚线 点线 自定线型 间隔",
    leaderDash: "引线虚线 自定线型",
    borderDash: "边界虚线",
  };
  if (id === "plot" || id === "heatSize") {
    if (k === "w") words += " 横轴缩放 X轴长 横向放大 拉宽";
    if (k === "h") words += " 纵轴缩放 Y轴长 纵向放大 拉高";
  }
  const o=rec.get(id);
  if (k==="colorMin" || o?.kind==="scale" && k==="min") words+=" 色标范围 色阶范围 色条范围 渐变范围 色标下限";
  if (k==="colorMax" || o?.kind==="scale" && k==="max") words+=" 色标范围 色阶范围 色条范围 渐变范围 色标上限";
  if (["colorLo","colorHi"].includes(k) || o?.kind==="scale" && ["lo","hi","center"].includes(k))
    words+=" 色阶 渐变 色标 颜色映射 连续色条 色带 配色";
  if (k==="itemSpace" || k==="gap" && o?.kind==="legend") words+=" 图例间距 图例间隔 项目间距 图例留白";
  if (k==="sizePx" && o?.kind==="band") words+=" 子图尺寸 分面宽高 子图"+(o.key==="x"?"宽度":"高度")+" "+o.name;
  if (k==="xGap" || k==="yGap") words+=" 子图间距 分图间距 面板间距 区段间距 "+(k==="xGap"?"横向间距 左右间隔 列间距":"纵向间距 上下间隔 行间距");
  if (o?.kind==="region" && /^vertex\d+_[01]$/.test(k)) words+=" 选区边界 选区范围 调范围 框选范围 统计边界 阈值";
  if (k?.startsWith("share_")) words+=" 共享边界 框选联动 取消共享 仅本框";
  if (k==="color" && ["dataGroup","group"].includes(o?.kind)) words+=" 同组 跨层同组 整组变色 整组改色 组颜色";
  if (k==="color" && o?.scope==="subset") words+=" 层内同组 同组改色";
  if (o?.kind==="bundle" && k==="color") words+=" 集合改色 整组变色";
  if (k==="innerPx") words+=" 中心留白 环内径 内圈大小";
  if (k==="outerPx") words+=" 外圈大小 环外径 整体大小";
  if (o?.kind==="space" && k==="rotation") words+=" 旋转角度 环形角度 极坐标 坐标布局 扇区";
  if(k==="tickValues")words+=" 图例刻度 图例数值 自定义刻度";
  if(k==="snapStepX"||k==="snapStepY")words+=" 网格吸附 拖动吸附 选区步长";
  if(k==="sizeGuard"&&o?.axes?.X.space?.kind==="polar")words+=" 扇区尺寸 扇区角度 半径";
  if(k==="solo")words+=" 单独显隐 单独隐藏 取消联动";
  if(k==="valueSuffix")words+=" 加单位 数值格式";
  if(k==="stackStep")words+=" 点间距 点距 堆叠间距";
  if(k==="rowPitch")words+=" 行间距 行距";
  if(o?.kind==="region"&&["related","highlight"].includes(k))words+=" 取消高亮 取消描边";
  if(k==="turnWithSpace")words+=" 方向跟随 镜像 箭头";
  if(k==="edgeY"||k==="edgeX")words+=" 共用外框 通栏说明 共用标题";
  if (/颜色|配色|填充|描边/.test(label)) words += " 色彩 颜色 调色";
  return searchKey(words + " " + (names[k] || ""));
}
function gatherSettings() {
  const items = [],
    seen = new Set(),
    template = document.createElement("template");
  const now = panelObject()?.id;
  function scan(o, markup) {
    template.innerHTML = markup;
    const q = template.content.querySelectorAll("[data-prop], [data-action]");
    for (const el of q) {
      const { target, prop, action } = el.dataset;
      if (
        action &&
        !/^(?:release-\w+|reviewLayout|loadStyle|saveStyle|chooseStyle|bindText|pinLabel|pinFrom|pinTo|compare|recolor|resetall|editTicks|orderCategories|orderBlocks|categoryCenter|addAxis[XY]|tagMembers|filter|regionDraw.*|regionDownload|queryOpen|queryRegion|regionAdd.*|smaller|larger|fitpaper|uniform|resetaxis|resetAnchors|bundleCreate|channelAdd.*|rampAdd.*)$/.test(
          action,
        )
      )
        continue;
      if (!action && (!prop || target === "char" || target === "multi")) continue;
      const sig = [target, prop, action, action ? o.id : ""].join("|");
      if (seen.has(sig)) continue;
      const name =
        el.closest(".row")?.querySelector("span")?.textContent || el.getAttribute("aria-label") || el.title || (action?.startsWith("release-")?"恢复"+el.textContent:"");
      if (!name) continue;
      const sectionName = el.closest("details")?.querySelector("summary")?.textContent.trim() || "属性";
      const actionWords =
        action?.startsWith("release-")?"恢复映射 恢复跟随 恢复默认 取消手动覆盖":
        action === "bindText" ? "动态数字 自动文字 联动说明 绑定轴范围 绑定选区 标题" :
        action === "reviewLayout"
          ? "裁剪 越界 文字重叠 点重叠 数据点重叠 点间重叠 检查 纸边 导出 版面检查"
          : action === "saveStyle"
            ? "外观预设 导出设置 跨图复用"
            : action === "loadStyle"
              ? "外观预设 导入设置 样式文件"
              : action === "chooseStyle"
                ? "复制样式 粘贴样式 选择粘贴"
                : action === "orderCategories"
                  ? "排序 重排 组内换序 调顺序"
                  : action === "recolor"
                    ? "换色统一颜色批量改色同色替换相同颜色全部同色"
                    : action === "regionDrawBox"
                      ? "矩形选区门控"
                      : action === "regionDrawPoly"
                        ? "多边形选区门控"
                        : action === "queryOpen"
                          ? "条件筛选批量选择 按行 只改这一行 按数据选择"
                          : action === "pinLabel"
                            ? "添加文字标注"
                            : "";
      const alternatives = el.tagName === "SELECT" && el.options.length <= 15 ? el.textContent : "";
      const owner = rec.get(target);
      const origin = owner?.kind === "axis" && o.kind === "grid" ? o : owner || o;
      const context = sectionName.startsWith(origin.name + " · ") ? sectionName :
        [origin.name, sectionName].filter((v, i, a) => v && a.indexOf(v) === i).join(" · ");
      seen.add(sig);
      items.push({
        id: o.id,
        name,
        context,
        prop,
        action,
        target,
        main: searchKey(name),
        extra: searchKey(context + alternatives + actionWords + (prop || "")),
        aliases: settingAliases(target || o.id, prop, name, sectionName),
        here: o.id === now,
        related: o.kind==="space"&&o.id==="P."+rec.get(now)?.spec?.space ||
          o.id===rec.get(now)?.highlightOwner || o.id===rec.get(now)?.groupId || o.id===rec.get(now)?.subset || o.spec && o.spec===rec.get(now)?.spec,
        priority:
          action === "editTicks" ||
          [
            "axisGap",
            "groupGap",
            "categoryGap",
            "grid",
            "axisScale",
            "legend",
            "autoAngle",
            "w",
            "h",
            "lockAspect",
            "rotation",
            "route",
            "leader",
            "colorOn",
            "fromAnchor",
          ].includes(prop),
      });
    }
    template.innerHTML = "";
  }
  const history = activeVertex;
  try {
    const subjects = [
      rec.get(now),
      rec.get(rec.get(now)?.groupId),
      rec.get(rec.get(now)?.subset),
      rec.get("L."+rec.get(now)?.spec?.id),
      ...["plot", "paper", "series", "grid.y", "grid.x", "axisx", "axisy", "legend", "scale"].map((id) =>
        rec.get(id),
      ),
      ...rec.values(),
    ];
    const indexed = new Set();
    for (const o of subjects) {
      if (!o || indexed.has(o.id)) continue;
      if (
        o.id !== now &&
        ((!o.tree && !["paper", "markScope"].includes(o.kind)) ||
          o.scope === "item" ||
          o.scope === "subset" && o.id!==rec.get(now)?.subset ||
          (o.id === "plot" && f.type === "vector") ||
          ((o.kind === "dataGroup" || o.kind === "group" || o.vector) && indexed.size > 32))
      )
        continue;
      indexed.add(o.id);
      let html = properties(o);
      if (o.kind === "matrix" || o.kind === "cell") html += heatDimensions();
      if (o.kind === "bar") html += barLayoutPanel();
      if (o.id === now || o.vector) html += pinPanel(o);
      scan(o, html);
    }
  } finally {
    activeVertex = history;
  }
  const objects = [];
  for (const o of rec.values()) {
    if (o.id === "plot" && f.type === "vector") continue;
    const label = o.kind === "text" ? o.val.text : "";
    const name = String(label && o.name !== label ? o.name + " · " + label : o.name);
    const group = o.spec?.name || rec.get(o.owner)?.name || "";
    const flags = o.val.hide || o.blocked ? " · 已隐藏" : "";
    const context =
      (group && group !== name ? group + " · " : "") +
      (o.scope === "item" ? o.id.split(".").at(-1) : "对象") +
      flags;
    objects.push({
      id: o.id,
      name,
      context,
      object: true,
      main: searchKey(name),
      extra: searchKey(context + o.id),
      aliases: searchKey(flags),
      priority: o.tree && !o.scope,
      here: o.id === now,
    });
  }
  function shortcut(action,name,context,words,id=now||"paper",source="panel") {
    items.push({action,name,context,id,source,main:searchKey(name),extra:searchKey(context),aliases:searchKey(words)});
  }
  if (canImportTable()) shortcut("importTable","导入新表","绘图数据","换表 替换数据 导入数据 CSV XLSX TSV JSON",now,"data");
  if (f.layers) {
    shortcut("reviewData","核对数据","绘图数据","检查数据 对照旧版",now,"data");
    shortcut("relations","联动设置","更多设置","查看关联 图层联动");
  }
  shortcut("arrange","排版建议","画布 · 更多设置","文字重叠 自动排版 避让","paper");
  if ($("#fields [data-action=albumStyle]"))
    shortcut("albumStyle","应用到其他图","更多设置","跨图统一 批量样式 样式复用 统一字号 统一线宽 批量配色",now,"current");
  if ($("#fields [data-action=syncColor]")) {
    shortcut("syncColor","同步本组颜色","当前组","同组 整组变色 同步颜色",""+now,"current");
    items.at(-1).here=true;
  }
  if (currentPanel?.choices.length) {
    shortcut("impact","影响预览","更多设置","查看修改范围 预览修改",now,"current");
    shortcut("panelChoose","自定常用","更多设置","定制设置 常用设置 收藏 常用项",now,"current");
  }
  return { items, objects };
}
function revealSetting(r) {
  $("#modal").close();
  if (r.source==="data") {
    openRecords();
    return markSetting($('#modal [data-action="'+CSS.escape(r.action)+'"]'),true);
  }
  showPropertyDock();
  if (r.source!=="current") {
    if (r.id==="paper") {
      selected=[];
      scopeOrigin=null;
      focusChar=-1;
      tab="page";
      inspector();
      tree();
      handles();
    } else pick(r.id,false,true);
  }
  const pane = $("#fields");
  const node = r.action
    ? pane.querySelector('[data-action="' + CSS.escape(r.action) + '"]')
    : r.prop
      ? pane.querySelector(
          '[data-target="' + CSS.escape(r.target) + '"][data-prop="' + CSS.escape(r.prop) + '"]',
        ) || pane.querySelector('[data-action="' + CSS.escape(r.prop) + '"]')
      : null;
  if (node) markSetting(node,true);
  else cuePanel();
}
function quickGuide() {
  const layers = f.layers || [],
    canGate = layers.some(regionEligible);
  const topics = ["替换本图中的相同颜色", "字号"];
  const tips = ["点图中的对象，右侧会短暂高亮对应设置。点纸张空白处可改背景。更多设置里可以自定常用项或预览修改的影响。",
    "在「导出图片 → 版面检查」里查看排版建议，逐项勾选或微调。锁定对象保持原位。小屏可拖动设置栏顶端的横条。"];
  if (canImportTable()) tips.push("将 CSV、TSV、XLSX 或 JSON 拖入画布，或点底部「绘图数据 → 导入新表」。先下载原表模板，按 ID 核对手调设置。旧数据和样式可一起撤销。");
  if (f.type === "bar") {
    tips.push("选中「柱子与散点」，可分别调整组宽、组内柱距、组间距、首柱与 Y 轴的距离。");
    topics.push("组间距", "首柱离轴");
  }
  if (f.type === "heat") {
    tips.push("到「坐标轴」分别改横纵长度。列名、顶部组名分别判断紧密程度，最窄时保持竖排。可改用手动角度。");
    tips.push(
      "在「矩阵与数值」打开「显示数值」。可以单独点格子或数字改样式。数字过长时，可开启「数值超出时缩小」。",
    );
    topics.push("横轴", "色阶", "显示数值");
  }
  if (f.type === "vector") tips.push("选中形状，拖蓝点改大小。路径的节点可分别拖动，双击节点可删除。");
  if (!["vector", "heat"].includes(f.type)) {
    tips.push("拖绘图区边缘圆点改轴长。按「横向网格线」「纵向网格线」分别调颜色、线宽和显隐。");
    topics.push("网格线");
  }
  if (layers.length) {
    tips.push(
      "单个对象、同组、整层和全图同类可以分开改。用「按数据选择」组合条件批量选取。指定过的单项样式优先，可恢复跟随。",
    );
    topics.push("按数据选择");
    tips.push("右键可在重叠的候选项中搜索行号或字段。选中记录可加选同表其他图层上的对应项。");
  }
  if (canGate) {
    tips.push(
      "在点或矩形图层中选「框选统计」或「多边形统计」。按需排除隐藏项，矩形可按中心、相交或完全包含判定。",
    );
    topics.push("框选统计");
  }
  if (layers.length) {
    tips.push("点标题或图中文字，用「绑定动态数值」插入轴范围、记录数或选区统计。");
    if (layers.some((l)=>l.mark==="rect" && !l.layout?.node))
      tips.push("面积代表数值时，可在矩形图层开启「按坐标锁定尺寸」。挡住下层的对象可将「画布点选」改为穿透。");
    if (knownBundles().length)
      tips.push("集合改色可分别调填充、文字与描边。隐藏分组时可带走同集合注释，在分类或编号轴选「按图层收拢」消除空位。");
  }
  if (f.type==="heat" || [...rec.values()].some((o)=>colorGuide(o) && !o.val.hide))
    tips.push("在「色标刻度」点选或输入需要固定的参考值。色带缩短时可错开文字并用引线指向原位置。");
  if (f.bands) tips.push("从绘图区调整各轨道的比例与间距。同一条轴上的图层会一起移动。");
  if (layers.length && axisDefinitions().some((a) => !a.primary && !a.labels && !f[a.key + "Labels"])) {
    tips.push("附加数值轴可以独立调整。要让零点重合，请在对应附加轴里展开「与主轴对齐」。");
    topics.push("范围联动");
  }
  if (
    f.type === "heat" ||
    f.type === "bar" ||
    (layers.length && axisDefinitions().some((a) => a.labels?.length > 1 && !hasRegionAxis(a.id)))
  )
    tips.push("在分类轴或热图行列调整顺序。可移动单项，也能在各组内排序。");
  if (layers.some((l) => l.mark === "text" && l.style?.boxMode)) {
    tips.push("选择文字图层，调整文字框的适配方式和宽高比例。");
    topics.push("文字框");
  }
  if (regionDefs().length && layers.some((l) => l.encode?.bundle))
    tips.push("不同层使用同一记录编号时，可在选区里开启关联高亮，同时查看其他层中的配对对象。");
  if (f.spaces?.length) {
    tips.push("从左侧选择坐标系。拖中心移动，拖上方圆点旋转，拖右侧方点等比缩放。按住 Shift 每 15° 对齐。");
    topics.push("旋转");
  }
  if (layers.some((l) => l.layout?.node))
    tips.push("拖动布局节点，配套标签和连线随之移动。可在关联对象里改锚点或关闭跟随。");
  if (f.transforms?.length) tips.push("在「属性 → 更多设置」里查看可重算的参数。未经配置的统计结果保留输入值。");
  if (!tips.length) tips.push("点对象改颜色和大小。按 Shift 多选，也可以在左侧切换调节范围。");
  topics.push("导入样式");
  popup(
    "快速上手",
    '<div class="quickGuide">'+(layers.length?button("relations","查看本图联动设置")+dataReviewEntry():"")+'<h3>这张图可以这样试</h3><ul>' +
      tips.map((t) => "<li>" + t + "</li>").join("") +
      "</ul>" +
      '<div class="guideTopics">' +
      topics.map((v) => '<button type="button" data-topic="' + v + '">' + v + "</button>").join("") +
      "</div>" +
      "<h3>选择与微调</h3><p>点图元或图层，右栏会定位并短暂高亮对应设置。双击改文字。需要精调时展开「更多设置」。右键列出重叠对象，按住 Alt 单击可逐个切换。按住 Shift 多选，方向键移动，Shift 加方向键每次移动 10 px。按 <kbd>/</kbd> 搜设置或对象。</p>" +
      "<h3>排版与数据</h3><p>工具栏可以加文字、形状和箭头。需要位置跟随时，在支持的元素上点「添加跟随标注」。按 <kbd>Ctrl + D</kbd> 复制设计对象，<kbd>Esc</kbd> 取消。</p>" +
      "<p>「绘图数据」可以搜索记录。在支持的表中勾选记录，用「按字段标注」添加可跟随的标签。统计参数重算后请复核标注对象。</p>" +
      "<p>点标签改一项，Shift 多选可一起改字距或字体。点「恢复继承的文字样式」可让当前文字重新跟随上级，保留内容和位置。</p>" +
      "<p>在「样式复用」中可复制外观，跨文件时导出和导入样式 JSON。线型旁的小样可以点开，自定线段长度和间隔。</p>" +
      "<h3>对照与保存</h3><p>按 <kbd>P</kbd> 暂藏编辑框。底部「对照」可以和打开时的版本比较。<kbd>Ctrl + Z</kbd> 撤销，<kbd>Ctrl + Shift + Z</kbd> 重做。</p>" +
      "<p>在「画布」或「导出图片」里用「版面检查」查看可能超出纸张、被裁剪或互相重叠的内容。点击名称定位，是否修改由你决定。</p><p><kbd>Ctrl + S</kbd> 下载整套可编辑副本，双击 HTML 继续。可在「导出图片」单独保存本图 HTML、SVG 或 PNG。可编辑文件包含数据，分享时请留意。</p></div>",
  );
  $(".guideTopics").onclick = (e) => {
    if (!e.target.dataset.topic) return;
    const word = e.target.dataset.topic;
    openFinder();
    const input = $("#modal #findInput") || $("#modal input");
    if (input) {
      input.value = word;
      input.dispatchEvent(new Event("input"));
      input.focus();
      input.select();
    }
  };
}
function openFinder(localOnly=false) {
  if (regionDraft || drag) return notify("请先结束绘制或按 Esc 取消");
  if (pendingPin) cancelPin();
  const { items, objects } = gatherSettings();
  popup(
    "查找设置或对象",
    '<div class="findBox"><label>' +
      ic("find") +
      '<input type="search" placeholder="输入设置、图层、文字或记录名称" autocomplete="off" aria-label="查找当前图"/></label>' +
      (panelObject()?'<select aria-label="搜索范围" id="findScope"><option value="all">全图设置与对象</option><option value="here">仅当前对象的设置</option><option value="objects">仅对象与记录</option></select>':"")+
      '<div id="findHints"></div><div id="findCount" role="status"></div><div id="findResults"></div>' +
      "<small>↑ ↓ 选择，Enter 定位，Esc 取消。只查找当前图。</small></div>",
  );
  const input = $("#modal input"),
    out = $("#findResults"),
    count = $("#findCount");
  const scope=$("#findScope");
  if (scope) {
    scope.value=localOnly?"here":"all";
    scope.onchange=()=>filter();
  }
  const score = (entry, words) => {
    let n = entry.here ? 7 : entry.related ? 5 : 0;
    if (entry.priority) n += 3;
    if (!entry.object) n += 2;
    for (const word of words) {
      if (entry.main === word) n += entry.object ? 58 : 45;
      else if (entry.main.startsWith(word)) n += 30;
      else if (entry.main.includes(word)) n += 24;
      else if (entry.aliases.includes(word)) n += 16;
      else if (entry.extra.includes(word)) n += 10;
      else if ((entry.extra + entry.main).includes(word)) n += 6;
      else return -1;
    }
    return n;
  };
  let visible = [],
    cursor = -1,
    limit = 40;
  function show(row) {
    if (!visible.length) return;
    cursor = (row + visible.length) % visible.length;
    const selected = out.children[cursor];
    for (const e of out.children) e.classList.toggle("current", e === selected);
    selected.scrollIntoView({ block: "nearest" });
  }
  const hints = [
    ["组间距", "groupGap", "categoryGap"],
    ["横向网格", "grid"],
    ["旋转", "angle", "rotation"],
    ["对数轴", "axisScale"],
    ["跟随", "fromAnchor", "follow"],
    ["局部比例","pairMode"],["选区边界","brushPeer"],["字体", "font"],
  ];
  $("#findHints").innerHTML = hints
    .filter(([_, ...props]) => items.some((v) => props.includes(v.prop)))
    .slice(0, 5)
    .map(([word]) => '<button type="button">' + word + "</button>")
    .join("");
  function filter(more = false) {
    const words = input.value.trim().split(/\s+/).map(searchKey).filter(Boolean);
    const matches = [];
    if (!more) limit = 40;
    const mode=scope?.value || "all";
    for (const list of mode==="objects"?[objects]:words.length && mode==="all"?[items, objects]:[items]) {
      for (const item of list) {
        if (mode==="here" && !item.here && item.target!==panelObject()?.id) continue;
        if (mode==="all" && !words.length && !item.priority && !item.here) continue;
        const n = score(item, words);
        if (n >= 0) matches.push({ n, item });
      }
    }
    matches.sort((a, b) => b.n - a.n);
    const last = visible.length;
    visible = matches.slice(0, limit).map((q) => q.item);
    count.textContent = words.length || mode!=="all" ? "找到 " + matches.length + " 项" : "当前对象与常用设置";
    out.innerHTML =
      visible
        .map(
          (item, k) =>
            `<button data-result="${k}"><span>${esc(item.name)}</span><small>${esc(item.context)}</small></button>`,
        )
        .join("") + (matches.length > limit ? '<button id="moreMatches">查看更多</button>' : "");
    if (!visible.length) out.innerHTML = "<p>没有找到匹配项。试试较短的关键词，或先点选画布上的对象。</p>";
    if (!more) out.scrollTop = 0;
    show(more ? last : 0);
  }
  $("#findHints").onclick = (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    input.value = b.textContent;
    filter();
    input.focus();
    input.select();
  };
  input.oninput = () => filter();
  input.onkeydown = (e) => {
    if (e.isComposing) return;
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      $("#modal").close();
      return;
    }
    if (e.key === "ArrowDown" || e.key === "ArrowUp" || e.key === "Enter") {
      e.preventDefault();
      if (e.key !== "Enter") show(cursor + (e.key === "ArrowDown" ? 1 : -1));
      else if (visible[cursor]) revealSetting(visible[cursor]);
    }
  };
  out.onclick = (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.id === "moreMatches") {
      limit += 40;
      filter(true);
      input.focus();
      return;
    }
    revealSetting(visible[+b.dataset.result]);
  };
  filter();
  input.focus();
}
