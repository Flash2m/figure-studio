"""Exercise the public command line against isolated home and workspace directories."""

import json
import os
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory
import unittest


ROOT = Path(__file__).resolve().parents[1]
SKILL = "editable-figure"
TARGETS = {
    "codex": (".agents", ".agents"),
    "claude-code": (".claude", ".claude"),
    "cursor": (".cursor", ".cursor"),
    "copilot": (".copilot", ".github"),
    "gemini": (".gemini", ".gemini"),
    "opencode": (".config/opencode", ".opencode"),
    "antigravity": (".gemini/config", ".agents"),
    "openclaw": (".openclaw", "."),
    "pi": (".agents", ".agents"),
    "shared": (".agents", ".agents"),
}


class Installation(unittest.TestCase):
    def setUp(self):
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.work = Path(temp.name) / "figure 试用"
        self.work.mkdir()
        self.home = self.work / "user"
        self.home.mkdir()

    def command(self, *args, fails=False):
        env = dict(os.environ, HOME=str(self.home), USERPROFILE=str(self.home),
                   CODEX_HOME=str(self.home / ".codex"), PYTHONUTF8="1")
        result = subprocess.run([sys.executable, "-B", *args], cwd=self.work,
                                capture_output=True, encoding="utf-8", env=env)
        self.assertEqual(result.returncode != 0, fails, result.stdout + result.stderr)
        return result.stdout

    def test_user_and_project_paths(self):
        for name, (personal, local) in TARGETS.items():
            with self.subTest(agent=name):
                project = self.work / name
                project.mkdir()
                self.command(ROOT / "install.py", name)
                self.command(ROOT / "install.py", name, "--project", project)
                for parent, output in ((self.home / personal, "personal.html"),
                                       (project / local, "workspace.html")):
                    target = parent / "skills" / SKILL
                    self.assertTrue((target / "SKILL.md").is_file())
                    self.assertFalse((target / "install.py").exists())
                    self.command(target / "scripts/build.py", "--input",
                                 target / "references/recipes.json", "-o", project / output)

    def test_preview_repeat_and_preserve(self):
        cli = (ROOT / "install.py", "codex")
        self.command(*cli, "--dry-run")
        self.assertEqual(list(self.home.iterdir()), [])
        self.command(*cli, "--demo", "demo.html")
        self.command(*cli)
        build = self.home / ".agents/skills" / SKILL / "scripts/build.py"
        html = (self.work / "demo.html").read_text(encoding="utf-8")
        license_text = (ROOT / "LICENSE").read_text(encoding="utf-8")
        self.assertEqual((build.parents[1] / "LICENSE").read_text(encoding="utf-8"), license_text)
        self.assertIn(license_text, html)
        self.assertIn("<title>PlotBeak", html)
        self.assertIn("data:image/svg+xml;base64,", html)
        self.assertNotIn("__PLOTBEAK_ICON__", html)
        self.command(build, "--input", "demo.html", "--extract", "-o", "album.json")
        album = json.loads((self.work / "album.json").read_text(encoding="utf-8"))
        self.assertEqual(len(album["figures"]), 5)
        self.assertTrue(all(f["synthetic"] for f in album["figures"]))
        self.command(build, "--input", ROOT / "examples/response.json", "-o", "response.html")
        existing = self.work / "user.html"
        existing.write_text("keep", encoding="utf-8")
        self.command(*cli, "--demo", existing, fails=True)
        self.assertEqual(existing.read_text(encoding="utf-8"), "keep")
        doc = build.parents[1] / "SKILL.md"
        doc.write_text("local copy", encoding="utf-8")
        self.command(*cli, fails=True)
        self.assertEqual(doc.read_text(encoding="utf-8"), "local copy")

    def test_existing_codex_location(self):
        old = self.home / ".codex/skills" / SKILL
        old.mkdir(parents=True)
        self.command(ROOT / "install.py", "codex", fails=True)
        self.assertFalse((self.home / ".agents").exists())
        self.assertEqual(list(old.iterdir()), [])


if __name__ == "__main__":
    unittest.main()
