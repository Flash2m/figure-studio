# 坐标和布局

与 [layers](layers.md) 一起使用。下面的 JSON 片段合入单张图。完整可运行输入见 [recipes.json](recipes.json)。

## 贴边定位

分别判断 X 和 Y 应跟随什么。数值、阈值、置信区间、单元格边界保留原单位。纸面上不随绘图区移动的页眉、编号可用主副标题或[矢量文字](format.md)。随绘图区移动但与边缘保持固定距离的排版，用 `frame` 和可选的 `offset`。隐藏数值轴仍参与数据映射，轴外数值会按轴长放大或缩小。

| 希望的行为 | 通用图层写法 |
| --- | --- |
| 行名随 Y 排列，右端距左边 20 px | `"encode":{"x":{"frame":0,"offset":-20},"y":"row","text":"name"}`，文字样式用 `"align":"end","avoid":false,"leader":false` |
| 分栏标题居中，基线高出顶边 27 px | `"x":{"frame":0.5},"y":{"frame":1,"offset":-27}`，绑定该栏的 X 轴 |
| 分栏线两端各缩进 2 px，离顶边 13 px | `"encode":{"x":{"frame":0,"offset":2},"x2":{"frame":1,"offset":-2},"y":{"frame":1,"offset":-13}}`，线层用 `"clip":false` |
| 图例符号与文字成对移动 | 优先用内置图例。自定义图例用同一分区的同一参考点加固定偏移排各项。将符号设为节点，文字按 ID 跟随中心，用 dx、dy 留间距。见[双栏示例](frame-layout.json)中的 keyA 和 keyAText。 |

普通直角坐标图层的点、文字、线段、矩形可在 x、x2、y、y2 使用合法的端点。frame 为 0 到 1 的比例，X 从左到右，Y 从下到上。先按实际分区算位置，再加纸面 px，正值一律向右、向下。更改数值范围、反向或轴内留白不会翻转偏移。路径顶点和投影坐标仍用原始数据。跨栏居中时用覆盖整宽的轴配合 frame。检查整层裁剪和纸边，必要时用 `frame.expand`、`expandLabels` 或画布适配。自动扩纸不能保证图例互不重叠。

点图元后选「整层 → 贴边定位」可调整各锚点偏移，单项手调另计。已跟随节点中心的文字从节点或文字自身调整。偏移编辑保存在 `edits["L.层ID"]` 的 frameOffsetX、frameOffsetY、frameOffsetX2、frameOffsetY2。旧写法省略 offset 等于 0。

## 改轴复核

1. 构建 HTML 时会提示可能随轴长漂移的轴外常量和可能被裁剪的外移锚点。检查已有文件可运行 `python -B scripts/build.py --input "旧图.html" --check-layout`，可加 `--only 2`。只读检查按图层报告，不改数据，不阻止出图。静态检查不推断字段值、投影、路径顶点或动态范围。刻意的轴外数据标记保留原绑定。
2. 续改前在原尺寸记下目标锚点与所属分区的相对位置。偏移等于原位置减去分区参考点位置，均按未缩放的纸面坐标计算。比如顶边 y=180，分栏线 y=164，改成 `{"frame":1,"offset":-16}`。排除已有的 dx、dy 和纸张平移，避免重复计算。保留数据、ID 和手调覆盖，另存后对照初始图。
3. 在浏览器选「绘图区」，拖左上角平移，再分别拖右边、底边改变轴长。可先试宽度增加 90 px、高度增加 85 px，再缩窄、拉回。分区图还要拖动分隔点和双箭头。核对固定边距、图例点字间距、分栏标题居中、行名与标记同排、连线端点与数据点重合。区分适合窗口的缩放和实际纸面尺寸。
4. 在「版面检查」复核轴外常量、纸边与裁剪。撤销后检查能否复原，再保存一次非默认尺寸，重开并导出 SVG 对照。数值、记录顺序和统计含义应保持不变。只通过静态检查时不要声称拖动已验证。

## 主轴与附加轴

每个方向用 `xRange`、`yRange` 给 [最小值, 最大值, 步长]，或用 `xLabels`、`yLabels` 给有序分类。主轴 ID 固定为 x、y。默认图层使用主轴，其他图层通过自身的 `xAxis`、`yAxis` 绑定同方向的附加轴。不要把两个不同单位的数值手动压进同一范围。

```json
{
  "xRange":[0,24,6],"yRange":[0,8,2],
  "axisStyle":{"x":{"grid":false},"y":{"grid":true,"gridColor":"#DCE4EF"}},
  "axes":[{"id":"rate","name":"比率","title":"Rate (%)","side":"right",
           "range":[0,100,20],"style":{"color":"#097F77","grid":false}}]
}
```

附加轴给 range 或 labels。side 可取 top、bottom、left、right。同侧多个轴用 offset 分开。改变 `"yAxis":"rate"` 所绑定的量程，只应影响相应层。隐藏轴仍保留其坐标映射。主轴预设放在 axisStyle.x、axisStyle.y，附加轴预设放在自身 style。保存时使用 `edits.axisx`、`edits.axisy` 与 `edits["axis.rate"]`。

- 轴可用 `reverse: true` 整体反向。需要双轴对齐时，在附加数值轴的 style 加 `{"alignMode":"expand","mainAnchor":0,"axisAnchor":0,"followReverse":true}`。主轴值 mainAnchor 和本轴值 axisAnchor 在画布上重合。两者可不同。只有数据含义允许时才对齐。默认 off 为各自独立。expand 只扩展本轴范围，shift 保持变换后的跨度并平移，可能裁掉数据。关闭对齐即恢复输入范围。followReverse 单独控制是否跟随主轴方向。
- 主轴参考值超界、轨道分离、留白冲突或对数轴参考值非正时，面板和底部提示暂未对齐。导出前检查实际显示范围。分类轴不做参考值对齐。
- `axisScale` 取 linear、log 或 symlog。log 要求范围、所有绑定层的数据坐标和相关选区顶点都大于零。不要静默删除零值或加伪计数。普通对数不适用时可保留线性或根据数据含义选择 symlog。对称对数变换为 `sign(x) × log_base(1 + |x| / logConstant)`。可设 logBase、logStep 和对称轴近零区使用的 nearStep。导出前检查底部有无回退提示。
- `majorTicks` 可用 `[0.25,0.5,{"value":1,"text":"基准"},2,4]`，最多 201 个不同的数值。位置按原值计算，在范围外的刻度不显示。用 minorCount、minorGrid、minorLength、minorWidth、minorOpacity 调次刻度和次网格。`grid`、gridColor、gridWidth、gridOpacity、dash 控制主网格。X 轴管纵线，Y 轴管横线。
- 分类轴中心从 0 开始。6 个类别每 2 个一组用 `"breaks":[2,4],"categoryGap":18`。固定单格步长用 fixedPitch、categoryPitch（px），可用 categoryOffset 设首格起始留白。实际间隔会受可用宽度限制。横轴文字默认自动旋转到 90° 为止，拉宽恢复。手调可设 `"autoAngle":false,"angle":-45`。对分组柱的独立间距控制见[专用格式](format.md)。

## 跨区坐标轴同步

同单位的数值轴可同步。跨方向时先在从轴开启「允许横纵轴互联」并用 unit 标注单位。见[多视图联动](linked-views.md)。选从轴，在「跨区坐标轴同步」里选择参照轴。配置时在从轴的 style 写 `"syncAxis":"x"`，也可填 y 或另一条附加轴的 ID。不同单位只需对齐基准时用参考值对齐。示例见 [relations.json](relations.json) 第一张。

- `syncRange` 控制上下限和尺度，`syncTicks` 控制步长、主刻度清单和次刻度数量，`syncDirection` 控制方向。同向轴默认开启这三项。跨方向默认保留各自方向。两端留白 `syncPadding` 默认关闭。区段位置、轴标题、单独修改的刻度标签和网格外观各自保留。
- 在任一端修改共享项，参照轴和已加入的轴一起更新。关闭某项恢复从轴原值。设 `"syncAxis":""` 完全解除。可以让多条轴指向同一参照轴，不能串联或成环。连接期间暂停参考对齐和隐藏位置收拢。
- 同步前检查量纲、对数坐标的正值条件和选区。改变范围只改变视窗，统计分母仍按数据和筛选规则计算。

## 类别顺序和跨类别区间

`categoryOrder` 按从小到大的位置列出全部原始索引。例如 `[2,0,1]` 先放原始第 3 类。反向设置作用于整个排版。用面板拖动、按名称或数值排序，可以只在组内调整、移动整组或解除组距。断点按显示位置解释。原表、选中 ID、绑定关系与单项修改保留。专用热图的组、组内列和行分开调整。分组柱的类别与系列顺序分开调整。

直角坐标下，跨多个分类的普通 rect 可以用 style.coverage 控制语义。

- auto 默认在改变顺序后保留原成员。members 还会在分组留白处断开。断开的各段仍属于同一条记录，点任何一段都能编辑整体。
- ends 只连接起止位置，适合需要连续底纹的场景。重排可能在两端之间加入原先没有的类别。路径与线仍按原数据的端点和顶点连接。
- 这一规则用于类别域内的矩形，不用于带 layout 关系的节点、投影或固定边缘锚点。不要任意打乱时间、基因组位置等连续次序。关联统计选区的分类轴可整体反向，不接受任意重排。

## 隐藏后的收拢

通用图层默认保留原坐标。在需要收拢的轴中选择「按图层收拢」。例如 `"axisStyle":{"x":{"compactBy":"samples","compactLabels":"index","compactEvery":5}}`。主轴的编辑键为 `axisx` 或 `axisy`，附加轴为 `axis.轴ID`。

- 选能代表行或列的来源层。多个端点层分开时，可设 `compactBy` 指向第一层，`compactAlso` 列出同一轴上的其他层 ID。只要任一来源仍有可见记录，该位置就会保留。全部来源记录都隐藏时才收拢，共用该轴的点、边界、线、文字和刻度一起调整。显式类别和具名刻度中原本缺测的位置保留。`compactTies` 默认同步隐藏已收起位置的同集合对象，固定在边缘的注释也能跟随。`compactEnabled` 可暂时关闭收拢并保留来源。
- 适合类别、等距编号，以及用完整文字主刻度指定的离散位置。具名刻度按最小间隔收拢，保留额外留白。连续测量值不要收拢。投影、非线性轴及已对齐的附加轴不启用该功能。
- 数值位置默认保留原编号 source。选择 index 后按保留顺序重新编号，步长用 compactEvery。选区仍按原坐标计算，是否排除隐藏项由选区单独决定。

## 轨道与比例

```json
{
  "frame":{"x":100,"y":130,"w":640,"h":365,"yGap":12,"expand":true},
  "bands":{"y":[{"id":"below","name":"下轨","weight":1},{"id":"main","name":"主轨","weight":3}]},
  "axisStyle":{"y":{"band":"main"}},
  "axes":[{"id":"track","side":"left","name":"下轨数值","range":[0,1,0.5],"style":{"band":"below"}}]
}
```

X 轨从左到右，Y 轨从下到上，扣除间隔后按正权重分配。band 指轴自身占用的轨道，across 指轴线与网格在垂直方向上对应的另一条轨道。示例里下轨层使用 `"yAxis":"track"`，主轨和下轨共用 x。默认 clip 按绑定的轨道裁剪数据。

- 点分区所在的轴，直接用 px 设置子图宽高。默认保持同方向其他分区的大小，改变总长度。开启「改宽时固定总宽」或「改高时固定总高」后，其他分区按原比例分配剩余空间。可在 frame 或 edits.plot 中用 `xFixedTotal`、`yFixedTotal` 分别指定。拖分隔点只改变相邻两区的分配，双箭头改该方向所有分区间距。尺寸保存为原有总长和区段权重，兼容后续换序。局部比例有约束时，实际轴长可能小于分配的宽高。
- `frame.lockAspect` 锁定绘图区。`aspectMode: ratio` 保持宽高比，可设 aspectRatio 为宽除以高。`aspectMode: units` 让两条主线性数值轴上一单位的像素长度相等，考虑轨道权重、间隔和轴内留白。双轴或混合单位先检查是否需要等单位。
- 对单独一对轴声明 `aspectPairs` 可在分区内留白，保持单位比或宽高比，详见[多视图联动](linked-views.md)。区段权重用正数，可按 `#object=band.x.left&prop=weight` 定位。
- 设 expand 允许扩纸。通用图层默认还会容纳可见且未裁剪的外部文字。`expandLabels: false` 可单独关闭。给左侧长标签和顶部标题预留空间。用[版面检查和纸张](format.md#版面检查和纸张)定位裁剪或按可见范围适配边距。固定纸张尺寸时暂停扩纸。工具栏缩放只改预览。

## 坐标系

在图内定义 spaces 数组，为相应图层设置 `"space":"ring"`。投影用线性数值轴，xAxis、yAxis 如有需要写在坐标系上。普通轴若无须显示，在 axisStyle 中把 hide 设为 true、grid 设为 false。投影图层用真实坐标，不能混用 frame 比例锚点。跨出绘图区的对象需评估 clip。

| kind | 输入和用途 |
| --- | --- |
| plane | `{"id":"field","name":"区域","kind":"plane","center":[50,50]}`。点、线、路径用原始二维坐标，可独立旋转、水平镜像、移动或等比缩放。center 默认是轴范围中心。 |
| polar | `{"id":"ring","name":"周期","kind":"polar","period":24,"radius":1}`。x 是周期位置，y 是非负半径。矩形用 x、x2 和 y、y2 画扇区。path 的每个点是 [周期位置, 半径]，弧线需要预先采样。默认中心 [0,0]，角度从正 X 轴起，正 Y 轴向上。radius 控制参考圆，不能代替坐标轴范围。 |
| ternary | `{"id":"mix","name":"组成","kind":"ternary","titles":["A","B","C"]}`。点或文字用 `"weights":["a","b","c"]` 或存放三元数组的字段名。线段另用 weights2，路径的 points 由三元数组组成。各分量非负且总和大于 0，按行归一化。不支持 rect。 |

默认三角顶点为 [0,0]、[100,0]、[50,86.60254]，可用 corners 指定三个不共线的点。画等边图或圆时检查单位比例。坐标系 style 可设 rotation（度）、mirror、zoom（百分比）、dx、dy、lock、autoFit。极坐标与三元坐标可调 grid、divisions、ticks、size、border，三元图可用 order（如 `"201"`）、percent、titleSize、flipTicks。编辑键是 `P.坐标系ID`。做多平面连接时用[节点关联](links.md)。

点使用坐标系的图元后，可从「坐标布局」进入整体旋转、缩放和平移。极坐标在两条底轴均为线性数值轴且存在正内径的矩形扇区时提供环径控制。环外径按起始方向量取，修改时整体等比缩放。环内径仅改变孔径和各轨的径向布局，保持外缘和轨道顺序。底轴单位比例不等时形状可能为椭圆。内外径的比值保存为 `edits["P.坐标系ID"].ringHole`，范围 0 到 0.99。点「恢复内径」回到输入的径向比例。
