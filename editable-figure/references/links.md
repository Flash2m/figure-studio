# 元素之间的关系

需要组合新图时，先保留测量值，再按可改变的关系建层。以下都用于 [layers](layers.md)。可运行范例见 [recipes.json 第二张](recipes.json)。

## 分组与集合

| 要一起改变的内容 | 声明方法 |
| --- | --- |
| 某个类别的颜色、显隐、不透明度 | groups 中设置 id、name、color。每层 encode.group 指向记录中的组 ID 字段。跨层分组编辑键为 `g.组ID`。 |
| 父类与子类 | 子组的 parent 是上级 ID，禁止循环。上级 cascade 控制是否把显隐和透明度传给下级。下级可分别关闭 inheritVisibility、inheritOpacity，颜色仍独立。 |
| 同一记录在多层中的点、竖线、标签 | 每层把 encode.bundle 绑定到保存相同逻辑 ID 的字段。图内这些记录自动归到 `B.逻辑ID`。没有成员的记录可留空串。不需要每条记录单独建层。 |
| 任意指定的一组图形 | 图级 bundles 可声明已有集合或手工给成员。例 `[{"id":"pair","name":"匹配项","syncHide":true,"members":["M.dot.a","M.tag.a"]}]`。成员键用 M.层ID.行ID 或矢量对象 ID。 |

通过集合可以集中选择、统一颜色、改变透明度或隐藏成员。syncHide 默认关闭，开启后对某个成员做显隐操作也会影响其集合。「仅此项独立显隐」可让它单独控制。手工加入或移出成员时检查多重归属与已经存在的单项覆盖。不透明度按各级相乘。临时筛选见[按数据选择](regions.md)。

- 组属性里的 `carryHide` 可在隐藏分组时带走同一集合的成员，含底色和边缘注释。要连同空白一起收拢，单独设置[坐标轴](coordinates.md#隐藏后的收拢)。
- 新开启「统一成员颜色」时，混合填充与文字的集合保护文字，数值色阶用描边强调。可单独开启或取消填充、线条、文字，或显式覆盖数值色。示例 `"edits":{"B.g1":{"tint":true,"color":"#A22D5E","paintFill":true,"paintLine":true,"paintText":false,"paintValues":false,"paintEdge":"mapped","paintWidth":1.6}}`。paintEdge 取 off、mapped 或 all。兼容旧图时，未写 paintValues 的旧 tint 按原统一改色规则读取。多选的改色范围只作用于下一次改色，留下可恢复的单项覆盖。更换配色后核对实际色值数和原始色阶，多个数值可能因为舍入或截断而同色。

## 动态文字

选择主副标题、文字层的单个对象或自由文字，点「绑定动态数值」。选中原文字中的数字后插入读数，可重复插入。切换到「转为当前文字」可冻结结果。自动数值标签使用原本的数据联动。

- 例 `"edits":{"sub":{"bindText":{"text":"Window {{axis.tail.min}}–{{axis.tail.max}}% ({{axis.tail.span}}%)"}}}`。没有自定义轴时使用 axisx 或 axisy。还支持 step、类别轴 count、已指定收拢来源的 slots 与 allSlots。
- 选区支持 `{{R.focus.count}} / {{R.focus.total}} ({{R.focus.pct:2}}%)`，以及 xmin、xmax、ymin、ymax。`:2` 表示保留两位小数。`{{L.points.count}}` 是该层行数。绘图区支持 plot.width 和 plot.height，色阶支持 L.层ID.min 与 max 或热图 scale.min、mid、max。引用不可用时显示破折号，不执行表达式。
- [读数与统计口径](linked-views.md)支持图层可见行数、每组数量、分箱总数和中文或英文范围名称。右键在候选列表中按字段筛选，选中后用「同表同行」跨层加选。
- 指定窗口、数量或占比时同时核对说明文字。例如窗口不再贴近轴末端时，改用上下限来描述区间，避免文字暗示固定终点。

## 让图形跟随节点

只有表示排版位置的 point、rect、path 才设 `"layout":{"node":true}`。测量点通常由数据和坐标轴定位。关联层的 layout 与 encode 同级，原始几何仍在 data 中。

```json
[
  {"id":"sites","name":"位置","mark":"point","data":"places","layout":{"node":true},"clip":false,
   "encode":{"x":"x","y":"y","name":"title"}},
  {"id":"links","name":"连接","mark":"rule","data":"edges","clip":false,
   "layout":{"nodes":"sites","from":"src","to":"dst"},
   "encode":{"x":"ax","y":"ay","x2":"bx","y2":"by"},
   "style":{"fromAnchor":"edge","toAnchor":"edge","toGap":2,"endMark":"triangle","headUnits":"px","head":10}},
  {"id":"names","name":"标签","mark":"text","data":"places","clip":false,
   "layout":{"nodes":"sites","from":"id"},"encode":{"x":"x","y":"y","text":"title"},
   "style":{"fromAnchor":"center","dy":-12,"avoid":false}}
]
```

- 例如 places 中两行 ID 为 a 和 b。edges 的一行包含 `"src":"a","dst":"b"`，另用 ax、ay、bx、by 给初始坐标。from、to 均指关联层记录中的字段名。终点来自另一个节点层时，在 layout 中另设 toNodes 为目标层 ID。只提供 from 时，整个元素跟随同一节点。两个端点用于 rule 和 path。
- 选 style.fromAnchor、toAnchor。source 以初始几何为依据。center 固定在中心。relative 把 fromU、fromV 或 toU、toV 视作节点局部包围框的百分比，左上角为 [0,0]，中心为 [50,50]。edge 适用于双端连接，沿连线方向与外形相交。fromGap、toGap 可给线端留白。相对锚点适合在同一框的同一侧分开两条边。跨图层连接推荐显式指定锚点。
- 一般路径按采样序号插值。双边带状路径使用 `"layout":{"nodes":"blocks","from":"src","to":"dst","shape":"ribbon"}`，style.closed 为 true。两边必须按去程、反向回程拼接，等长且各至少两个点。使用同一节点层。宽度变化后端点随两侧的节点局部位置变化。
- 节点可改 dx、dy、角度、宽高比例或半径。小节点选中后拖中心可连续移动。尺寸手柄在外侧，拖蓝色手柄旋转。移动只改绘图位置，不改变源表中的值。关联层和单项可控制 follow、followHide、followSize、followTurn、keepGap。双端路径可设 smooth、bendX、bendY。标签保留独立偏移。若节点与标记需要一起隐藏，验证关联显隐或用集合。跟随关系不重新运行聚类、图布局或统计检验。
- 编辑器中也能为可用目标「添加跟随标注」，或给手绘文字、线段、箭头指定跟随对象。脱离跟随时检查落点与可见性。需要跨层联动的初始图优先声明上述 layout。

双端连接可设 `style.edgeMode` 限制节点移动时的长度和方向。不同标记也可以用 `ownership` 单向跟随显隐。见[多视图联动](linked-views.md)。

## 共用半径与避让

- 在点层设 `"layout":{"node":true}`，用 `style.nodeFit` 选单位。`fixed` 固定像素，`plot` 按绘图区宽高变化中较小的比例缩放，`clearance` 按可见节点的外接圆统一缩小，`nodeGap` 控制目标净距。不会移动圆心。圆心重叠或间距比中心距离大时，需移动节点或减小间隔。边界提醒针对直角坐标绘图区。
- 关联点层用 `"layout":{"nodes":"outer","from":"id"}`，指定 `"style":{"follow":true,"followSize":true,"sizeLink":"shared"}`。两层分别映射各自的 radius 字段，共用外层的范围、插值和缩放。面积表示数量时选择 area 模式，并让半径平方与数值成正比。核对几个实际面积比，特别是大点、小点和零值。内层单项的手动半径优先，恢复单项后再跟随。
- `own` 保持独立，`relative` 叠加父节点相对初始尺寸的倍率。原配置明确声明 followSize 且两套初始映射一致、内层没有半径参数覆盖时，自动共用。新项目建议写明 sizeLink。共用模式要求两层启用半径映射。`capRadius` 和 `innerGap` 可让标记限制在父点或矩形内，可能改变面积比。位置不在父节点内时半径可缩到零。

## 逐顶点联动

适合一条完整路径跟随多条记录。路径本身不再配置 layout。用 `"style":{"vertexLayer":"dots","vertexHide":"break","vertexMove":true}` 与 `"encode":{"points":"path","vertexIds":"ids"}`，每行 ids 数组和 path 等长，依次填写目标记录 ID，空串表示不关联。可引用点或矩形节点的中心。

也能在面板选来源图层。自动配对只接受原始坐标唯一且完全相同的点，歧义和空缺留给单条路径的「选择顶点」「关联记录」。手动改动记入 edits。更新输入后核对顶点顺序和 ID，必要时重新配对。联动时按顶点连线，暂停仅经过首尾的走线。`break` 在隐藏处断开，闭合轮廓断开后取消填充。`skip` 跨过隐藏点。`keep` 保留该点的原坐标。`whole` 配合 `fragmentBy` 隐藏同一连接的全部片段，反向隐藏片段不影响端点。关闭 vertexMove 可只联动显隐。

## 文字区域约束

适用于点节点、矩形节点和已闭合的路径节点。先选普通 text 层，在「文字区域约束」选择轮廓层，按当前位置绑定。每个标签按中心分别记住对该层各可见轮廓的内外关系。可逐条修改、重新绑定或解除。配置时如 `"M.labels.both":{"areaRules":{"contours.a":"in","contours.b":"in","contours.c":"out"}}` 写入 edits。键为节点图层 ID 和行 ID，用点号连接。

`areaMode` 选 fit 检查旋转后的文字框，center 只检查中心，off 暂停。`areaGap` 设置边界间距。`areaFollow` 控制是否跟随内部轮廓，`areaAvoid` 控制是否避让先绘制的文字，`areaIgnoreHidden` 控制是否忽略隐藏轮廓。优先保留字号和原始字段。有限搜索找不到空间时查看底栏和「版面检查」，调整轮廓、间距或文字。轮廓变化只影响排版，集合成员或数量变化需要更新原数据。

## 线端、路径与文字

- rule 和开放 path 的 startMark、endMark 取 none、triangle、open、diamond、bar 或 dot。head 是长度，headUnits 为 px 或 stroke（线宽的倍数）。可调 headWidth、startScale、endScale、customTip 和 tipColor。rule 还可设 length、lengthUnits（percent 或 px）、angle、angleMode（relative 或 fixed）、pivot（start、center 或 end）。若线端表示精确数值，不应为了排版改写向量长度或方向。
- 线段、开放路径和文字引线的 route 可设 original、straight、elbowX、elbowY、stepX、stepY、curveX、curveY 或 arc，辅以 routeAt、routeOffset 和 corner。原始数据折线保留 original，避免抹去中间观测。关系连线才按需要重新布线。
- text 的 orient 可取 fixed、autoX、radial、tangent 或 along。autoX 用相邻位置决定文字角度，radial 和 tangent 用坐标系中心或 centerX、centerY，along 用起点和终点方向。可设 radialGap、upright、centerLine。单项手动旋转后可改回自动方向。
- 线条 dash、标签引线 leaderDash 和投影边框 borderDash 使用实线空串或 SVG 段长与间隔，例如 `"8 3.5 1 3.5"`。点线型下拉框旁的小样可自定。用画布像素输入非负数，至少一项大于零。
- 标签层可开 avoid、avoidPoints、avoidLines，设 avoidPadding 和 avoidRange，并用 leader、leaderMin、leaderGap、leaderColor、leaderWidth、leaderDash 调引线。优先保留手调或锁定的位置。自动避让在有限范围内寻找空隙，遇到高密度或超长文字仍须实看。

## 文字框与数据标注

- text 的 boxMode 默认 off。fixed 以当前坐标为中心，使用 boxWidth、boxHeight 指定像素尺寸。area 需要直角坐标下的 x、x2、y、y2，以数据矩形为框。node 使用所绑定节点的宽高与旋转，适合随框缩放的文字。
- boxFit 可选 shrink（只缩小）、contain（等比适配）、stretch（独立拉伸宽高）。boxScaleX 和 boxScaleY 用百分比，boxPad 为内边距，boxAlignY 为 top、middle 或 bottom。普通标签优先保留字形比例。用字形高度编码比例时可用 `{"boxMode":"area","boxFit":"stretch","boxScaleX":90,"boxScaleY":98}`。SVG 导出保留文字。
- 初始文本图层直接让 encode.text 指向内容字段。后续可在「绘图数据」搜索、勾选并「按字段标注」。支持主字段和可选附加字段、分隔文字、小数位、相对位置、引线和避让。可回到标注层增减记录；手动修改的单条文字可单独恢复跟随。
- 保存后 edits.dataLabels 保存目标 ID 和字段。父样式键为 `N.标注层ID`，单项追加 `.目标对象ID`。重算会更新还存在的记录，失去目标的标签不显示。变更分箱或切换来源后须复查标注成员。筛选形成的勾选集合不会自动吸收新记录。
