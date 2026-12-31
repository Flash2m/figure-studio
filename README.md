# <img src="editable-figure/assets/plotbeak.svg" width="34" alt=""> PlotBeak · 啄图

[English](README.en.md) · [MIT 许可证](LICENSE) · [给 AI 的安装说明](INSTALL.md) · [下载与更新](https://github.com/Flash2m/plotbeak/releases/latest) · [编辑手册](editable-figure/references/editing.md)

**AI 出图，你来点睛。** PlotBeak 把科研图表、绘图数据和离线编辑器装进一份 HTML。双击打开，直接点选坐标轴、图例、数据点或文字，改完另存一份，下一次还能接着调。

[**下载五图示例**](https://github.com/Flash2m/plotbeak/releases/latest/download/figure-studio-demo.html) · [**下载离线图鉴**](https://github.com/Flash2m/plotbeak/releases/latest/download/figure-studio-gallery.zip) · [**只下载技能**](https://github.com/Flash2m/plotbeak/releases/latest/download/editable-figure.zip)

<!-- plotbeak-release -->
> **[v0.3.2](https://github.com/Flash2m/plotbeak/releases/tag/v0.3.2) · 本版更新**　仓库已迁至 Flash2m/plotbeak，软件采用 MIT 许可证。技能包、图鉴和新生成的可编辑 HTML 均附带许可声明。
<!-- /plotbeak-release -->

![PlotBeak 实际编辑界面。左侧是图集和图层，中间是 6,400 个模拟点，右侧可直接调整坐标轴。](docs/images/studio.png)

## 让 AI 帮你安装

把下面这段发给能访问本机文件和终端的 AI。

```text
请从 https://github.com/Flash2m/plotbeak 安装 PlotBeak。
阅读 README.md 和 INSTALL.md，识别你当前运行的工具，使用对应的用户级安装方式。
只安装 editable-figure，不覆盖已有修改。如果已安装相同版本，直接复用。
用安装后的 scripts/build.py 生成一份新的五图演示 HTML，告诉我保存位置、技能目录和调用方法。
如果无法访问仓库或本机文件，请说明缺少什么权限，不要索要密码或令牌。
```

装好后，新开会话试试这条绘图请求。

> 用 editable-figure 把我的表格画成分组柱状图。横轴是时间，颜色区分组别，保留每个观测点，显示均值和样本标准差。不要添加显著性标记。给我可继续编辑的 HTML。

## 先试用，再决定是否安装

- **只想打开看看**　下载[五图示例](https://github.com/Flash2m/plotbeak/releases/latest/download/figure-studio-demo.html)，双击打开。点选第三张图上的分组标签，换个颜色，按 Ctrl+S 下载副本，重新打开看效果。编辑已生成的 HTML 不需要 Python 或 AI。
- **想看更多图种**　完整解压[离线图鉴](https://github.com/Flash2m/plotbeak/releases/latest/download/figure-studio-gallery.zip)，从 `开始试用.html` 进入。包含 81 份模拟配置，其中 35 份另有手动调整后的版本。
- **想直接用自己的数据**　安装技能，或使用下面的[命令行构建](#命令行构建)。生成新图需要 Python 3.10 或更高版本，仅用标准库。

## 按工具安装

如果你之前克隆过旧仓库，可在该副本中运行 `git remote set-url origin https://github.com/Flash2m/plotbeak.git` 更新地址。

在终端获取源码，或用 GitHub 页面的 **Code → Download ZIP** 下载并解压，进入含 `install.py` 的目录。

```sh
git clone https://github.com/Flash2m/plotbeak.git
cd plotbeak
```

**只运行与你的工具对应的那一行。** 下表按当前用户安装。macOS 和 Linux 可把 `python` 换成 `python3`，Windows 也可以使用 `py -3`。工具名称链接至各自的技能说明。

| 工具 / Harness | 安装命令 | 用户技能目录 | 项目技能目录 |
| --- | --- | --- | --- |
| [Codex](https://developers.openai.com/codex/skills/) | `python install.py codex` | `~/.agents/skills/` | `.agents/skills/` |
| [Claude Code](https://code.claude.com/docs/en/skills) | `python install.py claude-code` | `~/.claude/skills/` | `.claude/skills/` |
| [Cursor](https://cursor.com/docs/context/skills) | `python install.py cursor` | `~/.cursor/skills/` | `.cursor/skills/` |
| [GitHub Copilot](https://docs.github.com/en/copilot/concepts/customizations/agent-skills) | `python install.py copilot` | `~/.copilot/skills/` | `.github/skills/` |
| [Gemini CLI](https://geminicli.com/docs/cli/skills/) | `python install.py gemini` | `~/.gemini/skills/` | `.gemini/skills/` |
| [OpenCode](https://opencode.ai/docs/skills/) | `python install.py opencode` | `~/.config/opencode/skills/` | `.opencode/skills/` |
| [Antigravity](https://antigravity.google/docs/skills/) | `python install.py antigravity` | `~/.gemini/config/skills/` | `.agents/skills/` |
| [OpenClaw](https://docs.openclaw.ai/tools/skills) | `python install.py openclaw` | `~/.openclaw/skills/` | `skills/` |
| [Pi](https://github.com/earendil-works/pi/blob/main/packages/coding-agent/docs/skills.md) | `python install.py pi` | `~/.agents/skills/` | `.agents/skills/` |

`~` 表示你的用户主目录。脚本将完整的 `editable-figure/` 放入所选目录。使用多个兼容 `.agents/skills/` 的工具时，可以只运行一次 `python install.py shared`。已有 Codex 专用副本时会先检查该副本，避免重复添加。远程开发请在运行 AI 的环境中安装。

**例如，用 Codex 安装并立即试画**，或用 `--project` 只为某个现有项目安装。下面两条命令各自独立。

```sh
python install.py codex --demo my-first-figure.html
python install.py claude-code --project "../my-research"
```

用 `--dry-run` 可以先查看目标。遇到不同版本，脚本会停止并保留原文件。[更新、卸载和故障排查](INSTALL.md#maintenance)

<details>
<summary><strong>其他安装方式</strong>　手动复制、npx skills、Gemini CLI</summary>

### 手动复制

下载并解压 [editable-figure.zip](https://github.com/Flash2m/plotbeak/releases/latest/download/editable-figure.zip)。把整个 `editable-figure` 文件夹复制到表中所选目录。以 Claude Code 为例，最终应当看到 `~/.claude/skills/editable-figure/SKILL.md`，旁边有 `assets/`、`scripts/`、`references/` 和 `agents/`。

### 已有 Node.js 和 npx

在源码根目录运行 [Skills CLI](https://github.com/vercel-labs/skills) 命令。第一条只列出技能，第二条以 Claude Code 用户级安装为例。请先确认没有需要保留的同名副本。

```sh
npx skills add ./editable-figure --list
npx skills add ./editable-figure --skill editable-figure -a claude-code -g
```

### 已有 Gemini CLI

可使用 [Gemini CLI 的子目录安装](https://geminicli.com/docs/cli/skills/)直接指定仓库中的技能。

```sh
gemini skills install https://github.com/Flash2m/plotbeak.git --path editable-figure --scope user
```

</details>

## 命令行构建

可以跳过技能安装，从源码根目录直接运行。先试一份[只有两组数据的 JSON](examples/response.json)，再试可拖动选区的[组合图](editable-figure/references/recipes.json)。

```sh
python -B editable-figure/scripts/build.py --input examples/response.json -o response.html
python -B editable-figure/scripts/build.py --input editable-figure/references/recipes.json -o layers.html
python -B editable-figure/scripts/build.py --demo -o five-figures.html
```

打开 `response.html` 后，第一天对照组有 4 个点，均值为 4。双击标题改字，选中柱子调颜色，再点「保存可编辑版」。下面的命令会从另存的 `saved.html` 提取工程，再生成一份可编辑的修订版。

```sh
python -B editable-figure/scripts/build.py --input saved.html --extract -o edited.json
python -B editable-figure/scripts/build.py --input edited.json -o revision.html
```

输出默认使用新文件名。`--only 2` 只取图集的第二张图。保留最新的 HTML 或项目 JSON，交付成图可用「导出图片」选择 SVG 或 PNG。

### 调整轴长时保持间距

用[双栏模拟图](editable-figure/references/frame-layout.json)试调。点「绘图区」后拖右边和底边的控制点。数据点跟随刻度，两条分栏线始终在各自绘图区上方 13 px。点击分栏线，选「整层 → 贴边定位」可改这个间距。

```sh
python -B editable-figure/scripts/build.py --input editable-figure/references/frame-layout.json -o panels.html
python -B editable-figure/scripts/build.py --input saved.html --check-layout
```

构建和只读检查会提示轴外常量、整列位于数值轴同一侧之外的字段，以及可能的裁剪。**旧 HTML 自带原编辑器**，按[更新说明](INSTALL.md#maintenance)安装新版后，用 `python -B editable-figure/scripts/build.py --input saved.html -o updated.html` 另存新版。

在原尺寸打开「坐标轴 → 绘图区 → [轴外排版](editable-figure/references/coordinates.md#轴外排版)」。例如，把站点名固定到左边，分栏标题和线固定到上边。按图层核对两个方向，取消勾选实际读数，点「应用定位」。可以撤销，也可以取消勾选恢复随轴缩放。下图演示用数值轴定位的旧版双栏图。

![在轴外排版窗口按图层和方向设置固定间距](docs/images/axis-margins.png)

常规坐标图默认允许扩纸，标题、刻度和图例也计入所需空间。固定纸张和显式关闭扩纸的设置保留。色标可以避开右侧说明，多栏标题过挤时可在整层开启「同行标题横向避让」。固定尺寸、极窄图和密集刻度仍需在导出前检查。

![双栏模拟图的分栏线与整层贴边定位设置](docs/images/frame-layout.png)

## 示例画廊

下列均为离线图鉴中的模拟示例。点击可查看导出的矢量图。

| 分布与单点 | 环状连线 | 聚类热图 |
| :---: | :---: | :---: |
| [![小提琴图](docs/images/violin.svg)](docs/images/violin.svg) | [![环状连线图](docs/images/circos.svg)](docs/images/circos.svg) | [![聚类热图](docs/images/expression.svg)](docs/images/expression.svg) |
| **区间估计** | **矢量示意图** | **节点与连边** |
| [![森林图](docs/images/forest.svg)](docs/images/forest.svg) | [![信号转导示意图](docs/images/flow.svg)](docs/images/flow.svg) | [![网络图](docs/images/network.svg)](docs/images/network.svg) |

## 继续使用

| 你想做什么 | 从这里开始 |
| --- | --- |
| 让 AI 生成图集、续改已有工程 | [技能入口](editable-figure/SKILL.md) · [数据格式](editable-figure/references/format.md) |
| 调整单个元素、一组对象或跨图复用样式 | [交互编辑和换表](editable-figure/references/editing.md) |
| 组合新的图种或多面板图 | [通用图层](editable-figure/references/layers.md) · [坐标与布局](editable-figure/references/coordinates.md) |
| 让颜色、标注和统计随数据变化 | [映射与计算](editable-figure/references/composition.md) · [多视图联动](editable-figure/references/linked-views.md) |

**分享前检查数据。** 可编辑 HTML 内嵌绘图记录，隐藏元素仍可能保留原值。交给外部 AI 前请先确认数据可共享。模拟图只展示画法，外部分析、手写统计量和显著性标记需要单独复核。任意截图或 PDF 无法还原为原始工程。

## 许可证

PlotBeak 采用 [MIT 许可证](LICENSE)，允许商业使用、修改和再分发。分发软件副本或其实质性部分时，请保留版权和许可声明。技能包、图鉴和新生成的可编辑 HTML 均已包含声明。

你的数据和原创图表无需随软件采用 MIT 许可证。导出的 SVG 和 PNG 不添加水印。论文中欢迎注明使用了 PlotBeak，引用自愿。
