# 通用图层

每份工程使用 UTF-8 JSON，version 为 1，figures 中可混用各类图。图名任意。每个 layers 图先声明一对主轴。不同单位和轨道用具名轴，环形、三元和多平面组合见[坐标和布局](coordinates.md)。先把用户要求的统计量、布局坐标和路径算好，保留原始值和计算口径，在 data 放记录，在 layers 按从下到上的顺序组合图元。调整轴范围时由编辑器映射所有坐标。避免把数据坐标预先换成屏幕像素。

需要一对轴单独锁定比例、共用筛选范围、保护连边、按记录控制显隐，或按可见项更新汇总时，查[多视图联动](linked-views.md)。

## 最小可运行示例

```json
{
  "version":1, "name":"试调", "figures":[{
    "type":"layers","name":"区间与点","title":"Measurements","subtitle":"Synthetic observations",
    "source":"仅供试调的模拟数据","synthetic":true,
    "xLabels":["North","South","West"],"yRange":[0,10,2],"yTitle":"Value",
    "groups":[{"id":"a","name":"First","color":"#3165ce"},{"id":"b","name":"Second","color":"#1e9c83"}],
    "data":{"samples":[
      {"id":"s1","idx":0,"value":6,"low":4,"high":7,"series":"a","label":"A"},
      {"id":"s2","idx":1,"value":3,"low":1,"high":5,"series":"b","label":"B"},
      {"id":"s3","idx":2,"value":7,"low":6,"high":8,"series":"a","label":"C"}
    ]},
    "layers":[
      {"id":"interval","name":"区间","mark":"rule","data":"samples","encode":{"x":"idx","y":"low","y2":"high","group":"series"},"style":{"cap":13,"thick":2}},
      {"id":"estimate","name":"中心点","mark":"point","data":"samples","encode":{"x":"idx","y":"value","group":"series","name":"label"},"style":{"point":7}}
    ]
  }]
}
```

## 坐标和标识

- 图的 name、title 必填，可选 subtitle、source、synthetic、xTitle、yTitle、edits。每个轴给 xRange 或 yRange 为 [最小值, 最大值, 步长]，也可给 xLabels 或 yLabels 为有序字符串列表，中心坐标从 0 起，允许小数用于抖动。Y 轴向上递增。分类从上向下排可用 `"edits":{"axisy":{"reverse":true}}`。画布默认 900 × 580。用 frame 指定绘图区的 x、y、w、h，单位 px。长行名应加大左边距。另加图例、色带时给右侧留出空间。
- data 的键为表名，每张表是非空记录数组，记录必须有稳定 id。表名、行 id、层 id 和组 id 只用英文字母、数字、连字符、下划线，最长 80 个字符。各自在同一容器内唯一。展示名可自由使用中文。可用多个图层引用同一张表。缺失值先按原分析处理并说明，不能填成零。需要筛选或预计算某些标注时可独立建表。
- 每层包含 id、name、mark、data（表名）、encode 和可选 style、clip。encode 的数值为常量，字符串为字段名。指定 name 字段可让图层列表显示易读的单项名称。指定 group 字段后，每条记录应引用 groups 中存在的 id，跨层共享颜色和显示状态。可选 legend 为 top、right 或 none。不要给每个点建一层。不同角色如原始观测、汇总点、连线、置信区间和注释各建一层。
- 原始数据保存在 data，编辑只写入 edits。初始样式优先写在 style。自动布局可用 edits 设初值。「恢复到打开时」只还原当前图到本次加载文件的状态。单个对象的「恢复」会清除该对象的覆盖，可能连同初始排版一起清除。特别需要保留的坐标使用数据字段。数据点与线段不能随意拖到其他数值，位置随轴重算。标签和图例可拖动、锁定。文字可逐字调整。需要移动的节点、关联标记、文字方向和线端见[元素之间的关系](links.md)。需要以真实坐标重新计数时配置[选区](regions.md)。

## 图元与样式

坐标 x、x2、y、y2 也可以固定在绘图区的相对位置。`{"frame":0}` 对应左边或下边，`{"frame":1}` 对应右边或上边。改轴范围、反向或设置轴内留白时相对位置不变。比如用 `"encode":{"x":{"frame":1},"y":"row","text":"label"}` 和 `"style":{"align":"start","dx":16,"avoid":false}` 在每行右侧加文字。底纹可让 x、x2 分别绑定绘图区两端。

固定位置以图层所在轨道为参照。用 `{"frame":1,"offset":-18}` 把 Y 放在轨道顶部上方 18 px。贴边图元、图例点字联动和旧版迁移见[贴边定位与改轴复核](coordinates.md#贴边定位)。投影图层使用本身的坐标。

所有图元可设 color（#RRGGBB）、opacity（0–1），线宽 thick 和各个尺寸均为画布 px。数据层默认按绘图区裁剪，文字默认不裁剪，可用 clip 切换。

| mark | encode 除可选的 name、group 外 | style |
|---|---|---|
| point | x、y | point 为半径，marker 支持 circle、square、diamond、triangle，stroke、thick 为描边 |
| rule | x、y、x2、y2，省略终点坐标则沿用起点对应坐标。仅给 x 或 y 绘制贯穿绘图区的竖线或横线 | thick、dash 如 "8 5"、cap 为端帽长度 |
| rect | x、x2、y、y2 为对角的两点 | r 为圆角，inset 为缩进总量。span 和 heightSpan 是宽高百分比。还有 stroke、thick、noFill 和[跨类别区间 coverage](coordinates.md#类别顺序和跨类别区间) |
| path | points 指向 [[x,y],…] 数组。可选 x 指定水平缩放中心 | closed 闭合填充，stroke 为闭合轮廓色，开放路径用 color，另有 thick、dash、span、noFill |
| text | x、y、text 为标签坐标和内容字段 | size、bold、italic、align（start、middle、end）、angle、spacing、halo、dx、dy、avoid、leader。可用 [boxMode](links.md#文字框与数据标注) |

矩形的尺寸编码数据时，使用 `style.sizeGuard: true`。只用高度表达数值时，建议同时设 `"guardAxis":"height"`，这样仍可微调柱宽。选中矩形、同组、整层或多选后都能改「保护范围」。

| guardAxis | 锁定内容 | 可调整的尺寸 |
| --- | --- | --- |
| both（默认） | 宽和高 | 通过坐标轴改变比例 |
| height | 高度 | span、横向 inset |
| width | 宽度 | heightSpan、纵向 inset |
| area | 映射后的原始面积 | areaWidth 为宽度百分比，范围 10–1000，高度取反比 |

锁定期间暂停圆角、旋转及受保护方向的间隙。解锁恢复之前的外观设置。按坐标锁定时，轴比例变化仍会影响绘制尺寸。极坐标扇区以角宽和径向高度对应，保持面积时限制跨圆心和超过整圈的变化。保持面积会改变两条边的读数，不能用于仍需靠高度读值的柱。点和路径的联动见[元素之间的关系](links.md#共用半径与避让)。

`hitMode` 控制画布左键点选。默认 auto 在透明扩展区下面优先选可见图形。细线可设 exact 只选实际笔画，wide 保留扩大命中范围，through 让左键穿透。右键、Alt 单击与图层列表仍能选到被穿透的对象。支持整类、整层、组内及单项覆盖，也可用于自由矢量对象和选区。

## 数值映射与图例

例 `"encode":{"x":"time","y":"effect","color":{"field":"score","domain":[0,1],"range":["#e8ecfa","#433498"],"title":"Score"},"radius":{"field":"count","domain":[0,100],"range":[3,16],"title":"Count"}}`。颜色线性插值，点大小按圆面积插值，仅 point 可用 radius。超出定义域取端点值。颜色和半径映射可同时使用，各自生成可拖动的图例。整层可调映射上下限和两端样式，或单独关闭。避免同时用分类图例和连续色带表达同一颜色。

还可映射线宽、不透明度、角度、长度和字号。需要分段色阶、详调图例、改变数据映射或按参数重算时，详见[映射与计算](composition.md)。

## 续改与验收

点单项后切换到同组、整层或全部同类，同组指此层内的组。跨层分组可从分组配色或图例进入。同类、图层、跨层分组改色、层内分组、数值映射、集合统一颜色、选区高亮和单项按先后影响外观。单项覆盖优先。分组和集合还可联动显隐与不透明度。图层面板可重排层、切换裁剪、按名称找回隐藏单项。独立数据图层之间可复制同类样式，不复制坐标或统计值。大小或颜色被单项覆盖时要复核图例。

续改时保留键 K.图元、L.层、g.组、S.层.组、M.层.行 和 guide.层.通道。不要重用旧 id 表示其他记录。数据变化时重算派生数据及图例范围。新图先验证轴范围、反向或轴长联动，再验证局部覆盖和恢复，最后检查保存重开与矢量导出。仅声明了 transforms 的输入会按参数重算。其他统计方法或布局求解应在外部先计算结果或初始几何，再把可调部分绑定为图层和关系。交付时说明可编辑边界。

分享单文件中的具体入口时可附加 `#fig=2&object=axisx&prop=compactBy`。fig 从 1 开始。object 是稳定对象 ID，prop 只滚动定位到该属性或按钮，不执行操作。未识别的属性回到对象属性面板。

[三份练习](recipes.json)都可直接打包。第一张改变右轴、拖动选区，第二张移动节点后验证名称和连接，第三张旋转周期环并调节文字方向。
