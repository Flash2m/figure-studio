# 映射、图例、色阶与统计参数

适用于 [通用图层](layers.md)。用已有 marks、字段和参数描述图形。编辑器依据能力提供控件，不要在运行脚本里判断图名。无关联、无计算声明的旧输入仍按原有记录绘制。

## 图例与连续色阶

按全表、当前可见项或框选命中更新每组数量时，使用[多视图联动](linked-views.md)中的 `legendStats`。需要更新绘图表中已有的分箱、柱长和对应数字时，使用 `aggregates`。

- 分类图例通过图的 legend 设 top、right 或 none。编辑项 `edits.legend` 支持 autoFit、dock（auto、top、bottom、right）、vertical、itemSpace、gap、rowGap、columns、size、marker、dx 和 dy。默认按实际文字测量，自动间距随轴长调整，columns 为 0 表示不限定列数。上方不足时移到横轴标签和标题下方。「项目净距」即相邻项目内容之间的留白（itemSpace，单位 px）。自动换行时也能拖蓝色箭头改变留白。横排且每行只有一项时，用行间留白 rowGap 控制纵向距离。关闭自动排版时保留各行的当前位置，手动改 gap 后指定相邻符号的起点间距。名称长度不同，起点等距时可能重叠。成员或顺序变化后重新检查排布。
- 连续色阶在 encode.color 内声明。例如下方把 −1 映射到浅蓝，0 映射到白色。数值定义域和两个端点保留原格式。stops 为可选的内部节点，值需互异且严格在定义域内。图中标记与 SVG 色带共用同一分段插值。单项覆盖的填色仍优先。
- 在数据图层的颜色映射中增删节点、输入数值和颜色、反转配色或恢复。更改记录在 `edits["L.<层ID>"].colorStops`。数值图例单独设置长度、小数位、位置和越界扩展。专用热图在「色阶」面板保留 min、mid、max 及三色，额外节点保存在 edits.scale.colorStops，不能与 mid 重合。
- 色标参考值可直接在「色标刻度」中点选或输入。例 `"edits":{"guide.tiles.color":{"pinnedTicks":[0,1,1.5],"tickEnds":true,"tickDisplay":"auto","tickLeaders":true,"tickClearance":3}}`。tiles 换成层 ID，专用热图使用 `edits.scale`。fixed 仅显示固定值与选定端点，all 显示所有节点和固定值。范围外的值保留待用。过密可错开文字并绘制引线，不移动色带上的数值位置。检查较短色带是否需要增加下方留白。

```json
{"field":"score","domain":[-3,3],"range":["#234985","#be4134"],
 "stops":[{"value":-1,"color":"#a5cce1"},{"value":0,"color":"#ffffff"}]}
```

## 数值映射

把数值字段映射到样式，避免给每行生成一条绝对样式覆盖。这样既能保留数值差异，又能调节整层。以下是线段的 encode 片段。

```json
{"x":"a","y":"b","x2":"c","y2":"d",
 "thick":{"field":"count","domain":[1,100],"range":[1,6],"mode":"sqrt","title":"Count"},
 "opacity":{"field":"score","domain":[0,1],"range":[0.25,1],"guide":false}}
```

| encode | 可用图元 |
| --- | --- |
| color、opacity | 所有图元 |
| radius | point 的半径，默认按圆面积插值 |
| thick | point、rule、rect、path 的描边或线宽 |
| angle | point、rule、rect、text 的角度 |
| length | rule 的长度，单位由 style.lengthUnits 决定 |
| size | text 的字号 |

- field 指向每行均为有限数值的字段。domain 与数值 range 各用两个严格递增的端点，超出范围取端点值。颜色 range 给两个 HEX 颜色。opacity 的范围为 0–1。数字默认线性插值，mode 还可用 sqrt、log（正定义域）或 area（仅半径）。可设 reverse 反转数值方向、gain 改整体百分比，保持各行差异。颜色使用色阶和反转配色。enabled 为 false 暂停映射，guide 为 false 隐藏图例。
- 在整层中可绑定、更换或移除映射，覆盖写入 `edits["L.层ID"].channels` 及相应控制字段。单点样式仍优先，可按属性恢复下级跟随。图例以当前映射生成，不自动解释单项例外。双重编码应在图注说明单位。
- 节点、箭头、引线、父组与集合见[元素之间的关系](links.md)。需要在点层里圈出成员并重算比例，见[按数据选择](regions.md)。

## 声明计算

图的 transforms 为数组。每项使用唯一 id，source 指向原始数据表，field 指向数值字段，params 声明初始参数。先准备初始结果表及编码，保持其 ID、字段、分组与默认口径一致。每次重算独立读取原始行，输出到内存视图。不同计算项不要共用输出表。不要传入脚本或把缺失值当零。

以下是可分别取用的配置，表名按当前输入替换。

```json
[
  {"id":"stats","op":"summary","source":"observations","target":"summary","group":"g","field":"y",
   "lower":"low","center":"center","upper":"high","params":{"lower":25,"upper":75,"center":"median"}},
  {"id":"kernel","op":"density","source":"observations","target":"shapes","group":"g","field":"y",
   "domain":[0,12],"position":"x","points":"points","width":0.41,"params":{"bandwidth":0.46,"samples":160}},
  {"id":"dist","op":"histogram","source":"scores","target":"bins","curve":"smooth","field":"score",
   "domain":[0,110],"params":{"bins":22,"bandwidth":4,"samples":110}},
  {"id":"bounds","op":"interval","source":"estimates","field":"estimate","error":"se","axis":"x",
   "low":"lo","high":"hi","label":"value","params":{"factor":1.96,"digits":2}},
  {"id":"filter","op":"threshold","source":"features","field":"lfc","axis":"x","group":"group",
   "classes":["down","other","up"],"guides":"thresholds","probability":"q","boundary":"cut",
   "params":{"cutoff":1,"limit":0.05}}
]
```

| 算子 | 输入与联动 |
| --- | --- |
| summary | 观测与输出模板共用字符串分组字段。按排序后 (n−1)p 线性插值计算分位数。中心可选 mean 或 median。输出字段名建议使用中性名称。 |
| density | 按组估计高斯核密度，按峰值归一到半宽 width，在 position 两侧生成闭合轮廓。每组一个模板行。samples 为网格分段数，带宽单位与数值字段相同。 |
| histogram | 等宽分箱，包括最后右端点，域外值不计。输出表默认每箱一行，字段 id、x、end、y。curve 指向单行表的 pts 路径。高斯核密度按区间内总数与组距缩放。改变箱数后单项样式按分箱数隔离。 |
| interval | 从估计值和非负标准误计算估计值 ± factor × SE，端点与标签按 digits 取位。只在给定口径成立时标注置信水平。 |
| threshold | 绝对值 ≥ cutoff，可加已有概率字段 ≤ limit。classes 顺序为负侧、未通过、正侧。guides 为两行，按负正顺序更新 axis 字段。若指定 boundary，在另一轴输出 −log₁₀(limit)，对应轴须使用同种变换。无概率条件时同时省略 probability、boundary、limit。 |

在「属性」空白选择状态或相关整层调整统计参数。副标题可写 `P{stats.lower}–P{stats.upper}` 等引用，手动改写的文字优先。调参后核对手填文字、轴限、阈值线、区间口径和图例。参数覆盖保存在 `edits["calc.<ID>"]`。从「绘图数据」分别下载原始输入、当前参数与绘图结果。保存 HTML 后重开仍使用原始输入和参数重建。未声明的分析、检验、拟合、聚类与任意布局求解由外部完成。
