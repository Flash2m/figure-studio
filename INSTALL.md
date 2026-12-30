# Figure Studio · Agent installation guide

[中文安装表](README.md#按工具安装) · [English quick start](README.en.md) · [Skill entry point](editable-figure/SKILL.md)

本页供有本机文件和终端权限的 AI 使用。仅在用户要求安装时执行。默认按当前用户安装，指定项目时使用 `--project`。只需复制技能目录，保留已有修改和用户作品。

## Scope

Use this procedure when the user requests an installation. For a trial, use [the offline demo](https://github.com/Flash2m/figure-studio/releases/latest/download/figure-studio-demo.html) or build directly from the checkout. Reading this document alone does not authorize installation, credentials, publishing, or changes to an existing project.

- Repository — `https://github.com/Flash2m/figure-studio.git`
- Skill — `editable-figure/`, with `SKILL.md` at its root
- Runtime — Python 3.10+ standard library to build, a modern browser with JavaScript to edit
- Placement — in the environment where the agent runs. A cloud checkout cannot install into the user's desktop.

## 1. Obtain a working copy

Use the user's existing clone if available. Otherwise clone into a new directory. When the user supplies a specific release, check out that version. Do not embed credentials in the URL. If the repository is private and access fails, request access through the user's normal GitHub sign-in or use a local source archive they provide.

```sh
git clone --depth 1 https://github.com/Flash2m/figure-studio.git
cd figure-studio
python --version
```

Use `python3` on macOS/Linux or `py -3` on Windows if appropriate. Inspect [install.py](install.py) and the [skill](editable-figure/SKILL.md). The local installer reads the bundled files and does not fetch packages. The standalone skill ZIP contains only `editable-figure/`. If using that ZIP, copy the entire folder to the [appropriate skills directory](README.md#按工具安装) after checking for an existing copy.

## 2. Select one destination

Identify the **host application** from the active session. A model name alone does not tell you which application will load the skill. If ambiguous, ask the user which one they use. Pick a single value from the table. For an unlisted host, use `shared` only if its documentation supports `.agents/skills`, otherwise use the build script directly.

| Host | Argument for `install.py` |
| --- | --- |
| OpenAI Codex | `codex` |
| Claude Code | `claude-code` |
| Cursor | `cursor` |
| GitHub Copilot | `copilot` |
| Gemini CLI | `gemini` |
| OpenCode | `opencode` |
| Antigravity | `antigravity` |
| OpenClaw | `openclaw` |
| Pi | `pi` |
| Shared Agent Skills directory | `shared` |

The example below is for Codex. Substitute the selected argument. Choose a new demo filename outside the skill directory. For a workspace-only installation, add `--project "/absolute/path/to/existing-workspace"` to **both** commands. Run them from the checkout. Use the actual OpenClaw workspace for an OpenClaw project.

```sh
python install.py codex --dry-run
python install.py codex --demo figure-studio-demo.html
```

By default `codex` uses `~/.agents/skills/`. If the target does not exist and there is already an `editable-figure` under `$CODEX_HOME/skills/` (default `~/.codex/skills/`), the installer checks that copy first. If the target differs, stop and preserve it. Never replace an existing installation just to make verification pass.

## 3. Confirm the result

1. Read the actual path reported by the installer. Check for `SKILL.md`, `assets/shell.html`, `scripts/build.py`, `references/format.md` and `agents/openai.yaml`. The installation must not have a second nested `editable-figure/`.
2. If the user wants a demo or an installation check, use the installed builder. The `--demo` option above already does this. For manual installs, run the following with the installed directory as the working directory and choose a new output path.

   ```sh
   python -B scripts/build.py --demo -o ../figure-studio-demo.html
   ```

3. Verify five synthetic figures in the demo. Open it offline if possible. For a non-browser check, run `python -B scripts/build.py --input ../figure-studio-demo.html --extract -o ../check.json` from the installed directory, adjusting paths as needed. Inspect `figures` and the `synthetic` flags.
4. Check the host's skill list if accessible. If the current session has cached discovery, start a fresh session or tell the user to do so. In Codex, try `$editable-figure`. In Claude Code, try `/editable-figure`. In other hosts, ask to use `editable-figure` by name.
5. Report the selected host, scope, installed path, demo path and what was actually verified. A successful build establishes that Python and the editor assets work. Report host discovery separately.

## Maintenance

**更新**　先运行 `--dry-run` 并查看实际安装位置。若与旧版不同，先把旧的 `editable-figure/` 移到技能搜索目录之外备份，确认要保留的本地改动，再从新版源码重新安装。已经另存的 HTML 自带原来的编辑器。需要用新版本时，用最新保存的 HTML 作为 `--input`，输出到新文件。

**卸载**　只移出安装时报告的 `editable-figure/`，重开会话。共享目录中的副本可能被多个工具使用。保留自己的 HTML、JSON 和原始数据。

**Update or remove** — Move the exact installed folder outside all skill search paths and keep it as a backup. For updates, run the new installer and reconcile local edits. For removal, reopen the host. A shared installation can serve several applications. Previously saved HTML files keep their embedded editor.

| Symptom | Next step |
| --- | --- |
| Repository appears missing | Check the account used by Git in the agent's environment and its access to this repository. |
| Skill missing after install | Check workspace trust, the active profile, duplicate copies and the exact folder depth. Start a new session. |
| Output already exists | Choose another filename. Saved projects stay untouched. |
| No terminal or filesystem access | Give the user the [download choices](README.en.md) and manual copy path. Do not claim a local install. |

## Development checks

From a complete checkout, run `python -B -m unittest discover -s tests -v`. The tests use isolated user and project directories, run the installed builders, check the demo round trip and protect existing files. They do not launch every host application.
