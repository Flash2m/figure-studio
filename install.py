"""Install the bundled PlotBeak skill locally, without downloading anything."""

import argparse
import os
from pathlib import Path
import shutil
import subprocess
import sys


NAME = "editable-figure"
SOURCE = Path(__file__).resolve().parent / NAME
SHARED = ".agents/skills"
# Each pair contains the user and workspace skills directories, respectively.
LOCATIONS = {
    "codex": (SHARED, SHARED),
    "claude-code": (".claude/skills", ".claude/skills"),
    "cursor": (".cursor/skills", ".cursor/skills"),
    "copilot": (".copilot/skills", ".github/skills"),
    "gemini": (".gemini/skills", ".gemini/skills"),
    "opencode": (".config/opencode/skills", ".opencode/skills"),
    "antigravity": (".gemini/config/skills", SHARED),
    "openclaw": (".openclaw/skills", "skills"),
    "pi": (SHARED, SHARED),
    "shared": (SHARED, SHARED),
}


def destination(agent, project):
    user_dir, project_dir = LOCATIONS[agent]
    if project is not None:
        root = project.expanduser().resolve(strict=True)
        if not root.is_dir():
            raise ValueError(f"Expected a project directory: {root}")
        return root / project_dir / NAME
    target = Path.home() / user_dir / NAME
    if agent == "codex":
        # Avoid adding a second copy over an existing Codex-specific install.
        codex = Path(os.getenv("CODEX_HOME") or Path.home() / ".codex").expanduser()
        existing = codex / "skills" / NAME
        if os.path.lexists(existing) and not os.path.lexists(target):
            return existing
    return target


def skill_files():
    files = [Path("SKILL.md"), Path("LICENSE")]
    for folder, extensions in (
        ("agents", {".yaml"}),
        ("assets", {".js", ".css", ".html", ".svg"}),
        ("references", {".json", ".md"}),
        ("scripts", {".py"}),
    ):
        for path in sorted((SOURCE / folder).iterdir()):
            if not path.name.startswith(".") and path.suffix in extensions:
                files.append(path.relative_to(SOURCE))
    for required in ("scripts/build.py", "assets/shell.html", "assets/plotbeak.svg", "references/format.md"):
        if Path(required) not in files:
            raise ValueError(f"Incomplete checkout, missing {required}")
    for rel in files:
        path = SOURCE / rel
        if not path.is_file() or path.is_symlink() or not path.resolve().is_relative_to(SOURCE):
            raise ValueError(f"Missing or unsafe source file: {path}")
    return files


def install(target, dry_run):
    files = skill_files()
    if target.resolve().is_relative_to(SOURCE):
        raise ValueError("Choose a destination outside the source skill.")
    if os.path.lexists(target):
        if target.is_symlink() or any(
            not (target / rel).is_file()
            or not (target / rel).resolve().is_relative_to(target.resolve())
            or (target / rel).read_text(encoding="utf-8") != (SOURCE / rel).read_text(encoding="utf-8")
            for rel in files
        ):
            raise ValueError(f"Existing installation differs. Move it outside the skills "
                             f"directory before updating. Nothing overwritten: {target}")
        print(f"Already installed: {target}")
        return
    if dry_run:
        print(f"Would install: {target}")
        return
    target.mkdir(parents=True, exist_ok=False)
    for rel in files:
        dest = target / rel
        dest.parent.mkdir(exist_ok=True)
        with (SOURCE / rel).open("rb") as src, dest.open("xb") as dst:
            shutil.copyfileobj(src, dst)
    print(f"Installed: {target}", flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("agent", choices=LOCATIONS)
    parser.add_argument("--project", type=Path, metavar="DIR",
                        help="Install in an existing workspace instead of your home directory.")
    parser.add_argument("--dry-run", action="store_true", help="Check paths without writing files.")
    parser.add_argument("--demo", type=Path, metavar="FILE.html",
                        help="Build five synthetic examples with the installed skill.")
    args = parser.parse_args()
    if sys.version_info < (3, 10):
        parser.error("Python 3.10 or later is required.")
    target = destination(args.agent, args.project)
    if args.demo:
        demo = args.demo.expanduser().absolute()
        if demo.suffix.lower() != ".html" or os.path.lexists(demo):
            parser.error("Choose a new .html filename for --demo.")
        if any(demo.resolve().is_relative_to(p.resolve()) for p in (target, SOURCE)):
            parser.error("Save the demo outside the skill directory.")
    install(target, args.dry_run)
    if args.dry_run:
        return
    if args.demo:
        subprocess.run([sys.executable, "-B", target / "scripts/build.py",
                        "--demo", "-o", demo], check=True)
    print(f"Open a new session and ask your agent to use {NAME}.")


if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError, subprocess.CalledProcessError) as exc:
        sys.exit(f"PlotBeak: {exc}")
