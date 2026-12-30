# 按数据选择

先问清操作需要影响什么。编辑一批对象的样式，用「按数据选择」。固定一批需要一起显隐的成员，用[集合](links.md)。移动一个范围并实时显示范围内的记录数或比例，使用 regions。

矩形选区可以共享一条或多条边。若要让图例和其他表的分箱或计数跟随选区，见[多视图联动](linked-views.md)。

## 选区

图级 `regions` 是数组。每个选区有唯一 id 和 name，layer 指向一个 point 或 rect 层。点的 x、y 直接对应数值字段，矩形的 x、y、x2、y2 使用数值字段或常数，至少一项来自字段。选区随源层的轴，用原始数据单位提供顶点。带 layout 或 space 的层不作为选区来源。可运行范例见 [recipes.json 第一张](recipes.json)。

```json
{
  "regions":[
    {"id":"focus","name":"样本 A","layer":"observed","shape":"polygon",
     "vertices":[[1,2],[4,2],[5,4],[3,5],[1,4]],
     "filter":{"field":"sample","value":"A"},
     "style":{"display":"both","digits":1,"includeEdge":true,
              "highlight":"fill","insideColor":"#07786E","color":"#11665F","prefix":"A  "}}
  ]
}
```

- rect 需要两个有序对角点 `[[xmin,ymin],[xmax,ymax]]`。polygon 需要至少 3 个不同顶点，按边界顺序填写，不重复首点，不允许相交或零面积。
- 不分样本时省略 filter。指定时，该字段应存在于所有源记录，值按类型精确匹配。分母为来源层中符合条件且坐标有效的行数。默认包括已隐藏项，`excludeHidden: true` 时只统计未隐藏的记录。裁剪、遮挡和透明度不改变分母。缺失值先在输入阶段按原口径处理。零分母显示破折号代替百分比。
- display 可选 count、fraction、percent、both。digits 为 0–6，prefix、suffix 可补充名称，labelSide 可取 top、right、bottom、left、inside。includeEdge 默认包含边界。highlight 可选 none、stroke、fill、both。高亮色用 insideColor。同时设置填充和描边时，轮廓用 highlightEdge，宽度用 highlightWidth。多个区域独立计数，交叠点按最后一个可见高亮处理，单项颜色覆盖仍然优先。
- 矩形的 `rectMatch` 支持 center（格心落入）、intersect（相交）、contain（完全包含）。默认按中心，includeEdge 控制是否计入边界。始终按源矩形判定，忽略内缩、旋转、描边和屏幕缩放。
- 在支持的点或矩形层中选择「框选统计」或「多边形统计」，多边形逐点添加后双击或按 Enter 完成，Esc 取消。拖动边线平移，拖动顶点改形。单独移动数值只改变位置。锁定可防止误拖。数据坐标下的直边在非线性轴上可能显示为曲线。
- 两个图层使用 `encode.bundle` 指向相同记录 ID 后，可用 `"style":{"related":"stroke","relatedLayer":"other","relatedColor":"#783767","relatedWidth":2}` 联动另一层。related 取 none、fill、stroke、both。使用 both 时可指定 relatedEdge。relatedLayer 是目标层 ID，空串表示全部关联层。`relatedVia` 决定配对依据。同表一一对应选 row，按双方 encode.bundle 原字段值选 encoded，按所有直接集合选 bundle。跨表 ID 确认指向相同记录后才选 id。同一对象可以属于多个手工集合，只按集合字段匹配时不受这些成员调整的影响。已声明联动且未指定配对方式的旧项目沿用 bundle。高亮只随直接关联变化，不改变选区分母。开启联动时下载结果中 ids 是来源 ID，relatedObjects 是关联图元 ID，两者数量不一定相同。
- `raise` 与 `relatedRaise` 默认在各自层内置顶。`highlightScale` 与 `relatedScale` 分别设置普通点的高亮半径百分比，范围 10–500。映射到数值的半径、线宽保持不变。定量填充建议选 stroke。
- 选区导出的 JSON 中，shownCount 为命中且未隐藏的记录数，hiddenIds 为命中但隐藏的记录，excludedCount 为分母排除的隐藏数，relatedHidden 为联动对象中隐藏的 ID。还可选中命中项批量改外观。从「绘图数据」下载选区统计与成员 ID。保存后附加选区在 edits.addedRegions，改动在 `R.选区ID`，文字位置和样式在其 `.label` 下。原始表不变。

## 选区数值汇总

选中选区，在「选区数值汇总」选择数值字段。默认读选区所在层。跨层时选择 `statLayer`，按「跨层联动」的关联依据查找该层记录，按记录 ID 去重。取值层与高亮层可以不同。排除隐藏记录时同时检查来源和取值层。分母候选很多时先按字段缩小候选范围，选择具体值后才改变筛选。

- 样式示例为 `"statLayer":"dots","statField":"readout","statGroup":"batch","statOp":"weighted","statWeight":"weight","statDigits":2`。完整输入见 [relations.json](relations.json)。可加 `statGroup2` 做二级分组，两个字段须不同。
- 支持 mean、sum、median、min、max、sd（样本标准差）、q1、q3（线性插值分位数）、valid、weighted。按有限数值统计，保留零值。加权只取权重为正的有效记录。无有效值时数值显示破折号，导出为 null。权重和、有效数与选区分母含义不同。
- `statDisplay` 的 panel 仅面板和导出，append 追加到计数，only 只显示汇总。可用 statFocus 指定分组，用 statName 和 statUnit 自定文字和单位。下载选区 JSON 查看 statistics 的记录 ID、字段、分组、权重和与计算值。
- 在文字的「绑定动态数值」插入读数，如 `{{R.window.median:3}}`、`{{R.window.weighted:2}}`、`{{R.window.weightSum:0}}` 或 `{{R.window.value:2}}`。分组键由字段名和类型化取值生成，在面板插入或从导出读取 token。分组读数和 value 跟随当前汇总方式。换字段、单位或汇总方式后检查副标题和单位，缺失的绑定需重新选择。

## 绘图数据与条件选择

底部「绘图数据」按表查看原始记录、绘制结果与可用的选区统计。可搜索、排序、翻页、勾选、定位图元和下载勾选记录。列表只读。更换现有输入时点[导入新表](editing.md#更换已声明的输入表)，按稳定 ID 核对样式和派生结果。支持的表还可[按字段标注](links.md#文字框与数据标注)。

在整图、图层或当前选择内，按名称、分组、字段、数值范围等组合条件。条件命中的是图元，一条原始记录可以在多层中各对应一个图元。修改时先看匹配数量和作用范围。选区内图元批量改色后再移动边界，已经写下的单项颜色不会自动转移。需要高亮动态跟随时直接用选区样式。

筛选得到的选择是临时的，保存的是实际样式和已建集合。不要将临时选择当成数据过滤、自动分类或重新拟合。统计量和原始数据的关系另见[映射与计算](composition.md)。
