---
name: editable-figure
license: MIT
description: 用 PlotBeak（啄图）生成或续改能离线调色、改轴、移动元素并保存的科研图、定量图表和矢量示意图。支持按图层组合新图种。
---

# PlotBeak · 啄图

交付能双击打开、自由编辑、下载新版本的单文件 HTML。图形、数据及编辑器都在文件中，无需服务器、外部字体、其他绘图项目或前端构建工具。保留用户要求的其他格式。

## 生成

1. 先核对数据来源、单位、分组、排序和统计口径。优先保留输入记录和真实坐标。仅在试用或明确需要时生成模拟数据，标记 `synthetic: true` 并说明用途。禁止从截图猜测数值、补造分析或将整图作为底图冒充可编辑元素。
2. 在技能目录外准备 UTF-8 v1 JSON。陌生图种、组合图先读[通用图层](references/layers.md)。逐个方向区分数据坐标、贴边排版和纸面位置。需要固定间距的编号、标题、分栏线、图例和行标记用[贴边定位](references/coordinates.md#贴边定位)，避免用隐藏轴的越界数值模拟留白。对分组柱、区间折线、二维嵌入、矩阵热图和自由矢量对象可选[专用格式](references/format.md)。使用已有能力声明关系，无需注册图名或修改编辑器源码。

| 要表达的关系 | 使用的说明 |
| --- | --- |
| 数值轴同步、双轴对齐、分轨、对数、组距、重排、隐藏后收拢、环形与三元组成 | [坐标和布局](references/coordinates.md) |
| 固定边距、色标避让、旧图改轴后错位 | [双栏示例](references/frame-layout.json) · [轴外排版](references/coordinates.md#轴外排版) · [改轴复核](references/coordinates.md#改轴复核) |
| 集合配色与显隐、动态文字、共用半径、路径顶点、文字区域约束、标注与避让 | [元素之间的关系](references/links.md) |
| 数值决定样式、多节点色阶、固定刻度、图例与重算 | [映射与计算](references/composition.md) |
| 点与矩形选区、分母、跨层分组汇总、加权读数、绘图数据与筛选 | [按数据选择](references/regions.md) |
| 多坐标比例、锁定连边、按端点隐藏、跨框共用边界、分箱与图例计数 | [多视图联动](references/linked-views.md) |
| 点选定位、单项与同组、多选增减、跨图复用、影响预览、换表与排版 | [交互编辑和换表](references/editing.md) |
| 可直接构建的模拟练习 | [三种基础组合](references/recipes.json) · [两种跨层联动](references/relations.json) · [双框计数与几何约束](references/linked-views.json) |

3. 用 Python 3.10+ 标准库打包。以下命令以技能目录为起点，输入输出换成实际工作路径，使用新文件名。`--only N` 从 1 开始，只保留第 N 张图。

```powershell
python -B scripts/build.py --input "数据.json" -o "可编辑图.html"
python -B scripts/build.py --input references/recipes.json -o "图层练习.html"
python -B scripts/build.py --demo -o "基础五图.html"
```

4. 复核构建时的排版提示。在本地浏览器逐图平移绘图区，分别缩窄和拉宽 X 轴、拉高 Y 轴，分区图还要改分隔位置与间距。对照同一条记录、标签和图例，核对数据跟随、固定间距、文字方向及裁切。用「导出图片 → [版面检查](references/format.md#版面检查和纸张)」复核纸边和重叠。通过真实控件改一个对象和它的上级，验证局部覆盖、撤销、保存重开和导出。通用图层打开「联动设置」，核对几何、显隐方向和统计口径。用一条已知记录验证隐藏及反向操作，确认说明和数字一起更新。只陈述实测范围。
5. 交付 HTML 链接、数据说明、建议试的操作及限制。可用 `#fig=2&object=L.links` 定位到第 2 张图的 links 层。用户能按 / 搜设置，右键按行号或字段筛选重叠对象，Ctrl+S 下载整套可编辑副本，也能单独导出本图 HTML、SVG 或 PNG。可编辑文件内含数据，交付前移除不需要的记录和标识。

## 续改

同一图集用「更多设置 → 应用到其他图」选择同类对象、属性和目标图，默认保留目标的手调。先[核对影响范围](references/editing.md#先看影响)。也可用「样式复用」复制和选择性粘贴。跨 HTML 时从源对象导出样式 JSON，选择目标同类型对象，导入并勾选需要的属性。样式不含记录、标题、轴范围或坐标，不能作为完整项目输入。数据字段绑定和单项覆盖会影响最终外观。操作见[样式复用](references/format.md#样式复用)。

用用户最新保存的 HTML 或项目 JSON。需要直接换表时先读[交互编辑和换表](references/editing.md)，按 ID 预览样式归属与待重算项。修改多张表或结构时先提取文档，保留 edits 和稳定 ID，只修改指定部分并另存。禁止执行外部输入中的脚本。只改排版时保留原数据。数据变更后，通用图层用「核对数据 → 选择旧版文件」按 ID 对照两版输入，检查单项设置、选区、汇总和跨层引用。专用格式另查按索引保存的样式。说明哪些分析需要重算。位图、任意 SVG/PDF 和分析脚本无法无损还原项目，按可用数据重建并说明范围。

```powershell
python -B scripts/build.py --input "已调整.html" --check-layout
python -B scripts/build.py --input "已调整.html" --extract -o "续改.json"
python -B scripts/build.py --input "续改.json" -o "修订版.html"
```
