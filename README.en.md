# Figure Studio

[简体中文](README.md) · [Installation for AI agents](INSTALL.md) · [Downloads](https://github.com/Flash2m/figure-studio/releases/latest)

**Build a scientific figure with your AI assistant, then refine it in the browser.** A single HTML file contains the figure, its plotting data and an offline editor. Select an axis, point or label to edit it. Save a new editable copy or export SVG and PNG. The editor interface and detailed reference guides are in Chinese.

[Try five figures](https://github.com/Flash2m/figure-studio/releases/latest/download/figure-studio-demo.html) · [Get the full gallery](https://github.com/Flash2m/figure-studio/releases/latest/download/figure-studio-gallery.zip) · [Download the skill](https://github.com/Flash2m/figure-studio/releases/latest/download/editable-figure.zip)

<!-- figure-studio-release -->
> **[v0.3.0](https://github.com/Flash2m/figure-studio/releases/tag/v0.3.0) · What's new**　Keep headings, footnotes, legend markers and side panels aligned as axes resize. Automatic page growth makes room for headings, tick labels and numeric guides.
<!-- /figure-studio-release -->

![The offline editor showing 6,400 synthetic points, figure thumbnails, layers and axis controls](docs/images/studio.png)

## Ask your agent to install it

Copy this into an agent with access to your terminal, files and the repository.

```text
Install Figure Studio from https://github.com/Flash2m/figure-studio.
Read README.md and INSTALL.md. Identify your host and use its user-level installation.
Install only editable-figure. Reuse a matching copy and preserve local changes.
Build a new five-figure demo with the installed skill. Report the paths and how to invoke it.
```

Then ask the agent to use `editable-figure` to turn a data table into an editable HTML figure. Specify your groups, units and the meaning of any error bars.

## Install from source

Building requires Python 3.10+ and its standard library. To use an existing HTML file, download it and open it locally in a modern browser. For the complete gallery, extract the ZIP and open `开始试用.html`. It contains 81 synthetic examples with 35 additional edited variants.

```sh
git clone https://github.com/Flash2m/figure-studio.git
cd figure-studio
python install.py codex --demo first-figure.html
```

Replace `codex` with the argument for your host. Use `python3` or `py -3` if needed. Only install once for a shared directory. Use `--dry-run` to preview the destination or `--project "../my-project"` for an existing workspace. The installer preserves existing files.

| Host | Command | User skills directory |
| --- | --- | --- |
| Codex | `python install.py codex` | `~/.agents/skills/` |
| Claude Code | `python install.py claude-code` | `~/.claude/skills/` |
| Cursor | `python install.py cursor` | `~/.cursor/skills/` |
| GitHub Copilot | `python install.py copilot` | `~/.copilot/skills/` |
| Gemini CLI | `python install.py gemini` | `~/.gemini/skills/` |
| OpenCode | `python install.py opencode` | `~/.config/opencode/skills/` |
| Antigravity | `python install.py antigravity` | `~/.gemini/config/skills/` |
| OpenClaw | `python install.py openclaw` | `~/.openclaw/skills/` |
| Pi | `python install.py pi` | `~/.agents/skills/` |

For a manual install, extract [the skill ZIP](https://github.com/Flash2m/figure-studio/releases/latest/download/editable-figure.zip) and copy the entire `editable-figure/` folder into the directory above. Verify that `editable-figure/SKILL.md` exists. Start a new session and ask for `editable-figure`. See [workspace paths and official references](README.md#按工具安装) and [updates and removal](INSTALL.md#maintenance).

## Build without installing

Start with [a two-group dataset](examples/response.json) or [layered examples](editable-figure/references/recipes.json). The first control group has four observations with a mean of 4. Double-click the title, edit it and choose **保存可编辑版** to download your edited project. Use **导出图片** to export a static figure.

```sh
python -B editable-figure/scripts/build.py --input examples/response.json -o response.html
python -B editable-figure/scripts/build.py --input editable-figure/references/recipes.json -o layers.html
```

To keep editing programmatically, use your most recent saved copy as the input. Choose fresh output filenames.

```sh
python -B editable-figure/scripts/build.py --input saved.html --extract -o edited.json
python -B editable-figure/scripts/build.py --input edited.json -o revision.html
```

## Keep spacing when axes change

Try the [two-panel example](editable-figure/references/frame-layout.json). Select **绘图区** and drag the right and bottom handles. Points follow the scales while each header rule stays 13 px above its panel. Select a rule and choose **整层 → 贴边定位** to edit its offsets.

```sh
python -B editable-figure/scripts/build.py --input editable-figure/references/frame-layout.json -o panels.html
python -B editable-figure/scripts/build.py --input saved.html --check-layout
```

The builder and the read-only check flag out-of-range constants, entire columns beyond one end of a numeric axis, and possible clipping. **Older HTML files keep their original editor.** [Update the skill](INSTALL.md#maintenance), then run `python -B editable-figure/scripts/build.py --input saved.html -o updated.html` to rebuild a copy.

At the original size, open **坐标轴 → 绘图区 → [轴外排版](editable-figure/references/coordinates.md#轴外排版)**. For example, keep site names aligned to the left edge and panel titles and rules aligned to the top. Review both directions per layer, deselect actual measurements and click **应用定位**. Undo the change or clear a selection to restore proportional scaling. The screenshot shows an older two-panel layout using numeric coordinates.

![Choosing fixed margins by layer and direction](docs/images/axis-margins.png)

Standard plots now allow automatic page growth by default, accounting for headings, ticks and guides. Fixed pages and explicit opt-outs are respected. Color bars can make room for notes on the right. For crowded panel titles, enable **同行标题横向避让** on their text layer. Review fixed pages, very narrow panels and dense ticks before exporting.

![The two-panel example with layer offsets for a header rule](docs/images/frame-layout.png)

## Example gallery

| Distributions | Circular links | Clustered heatmap |
| :---: | :---: | :---: |
| ![Violin plot](docs/images/violin.svg) | ![Circular plot](docs/images/circos.svg) | ![Heatmap](docs/images/expression.svg) |

The examples use simulated data. External analyses and handwritten statistics need independent verification. An editable HTML file can retain hidden data. Check what it contains before sharing. Screenshots, arbitrary SVGs and PDFs cannot restore the original project.
