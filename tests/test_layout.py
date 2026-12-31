"""Run with FIGURE_STUDIO_BROWSER=msedge (or chromium) for the offline UI test."""
import copy
import os
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory
import unittest
from xml.etree import ElementTree

SKILL = Path(__file__).resolve().parents[1] / "editable-figure"
sys.path.insert(0, str(SKILL / "scripts"))
from build import build, read
from layers import placement_warnings


class FrameLayout(unittest.TestCase):
    def setUp(self):
        self.doc = read(SKILL / "references/frame-layout.json")
        self.figure = self.doc["figures"][0]
        self.layers = {s["id"]: s for s in self.figure["layers"]}

    def test_offsets(self):
        self.assertEqual(list(placement_warnings(self.figure)), [])
        line = self.layers["rule"]
        line["clip"] = True
        self.assertEqual(len(list(placement_warnings(self.figure))), 1)
        self.figure["edits"] = {"L.rule": {"frameOffsetY": 0}}
        self.assertEqual(list(placement_warnings(self.figure)), [])
        for invalid in ({"offset": 5}, {"frame": 0, "offset": False},
                        {"frame": 1, "offset": float("inf")}, {"frame": -1}):
            line["encode"]["y"] = invalid
            with self.assertRaises(ValueError):
                build(self.doc)
        line["encode"]["y"] = 0
        with self.assertRaises(ValueError):
            build(self.doc)  # no saved frame edit on a data channel

    def test_static_ranges(self):
        self.figure["data"]["rows"][0]["time"] = 120  # a measured value
        line = self.layers["rule"]
        line["encode"]["x"] = 20
        self.assertEqual(list(placement_warnings(self.figure)), [])
        self.figure["edits"] = {"L.rule": {"xAxis": "pct"}}
        self.assertEqual(len(list(placement_warnings(self.figure))), 1)
        self.figure["edits"]["axis.pct"] = {"min": 15}
        self.assertEqual(list(placement_warnings(self.figure)), [])

    def legacy(self):
        self.figure["axes"].append(dict(id="guide", name="Layout", side="right",
                                        range=[0, 10, 1], style={"hide": True}))
        self.layers["rule"]["yAxis"] = "guide"
        self.layers["rule"]["encode"]["y"] = 11

    def test_field_margins(self):
        self.layers["site"]["encode"]["x"]="left"
        rows=self.figure["data"]["rows"]
        for row in rows:
            row["left"]=-3
        hints=list(placement_warnings(self.figure))
        self.assertEqual(len(hints),1)
        self.assertIn("left",hints[0])
        rows[1]["left"]=15
        self.assertEqual(list(placement_warnings(self.figure)),[])
        rows[1]["left"]=-2
        self.figure["edits"]={"L.site":{"marginX":{"size":322,"edge":0}}}
        self.assertEqual(list(placement_warnings(self.figure)),[])
        build(self.doc)
        for pin in ({"size":0,"edge":0},{"size":100,"edge":True},{"size":100,"edge":2},{}):
            self.figure["edits"]["L.site"]["marginX"]=pin
            with self.assertRaises(ValueError):
                build(self.doc)

    @unittest.skipUnless(os.getenv("FIGURE_STUDIO_BROWSER"), "optional Playwright UI test")
    def test_margin_workflow(self):
        from playwright.sync_api import sync_playwright
        f=self.figure
        f.pop("yLabels")
        f.pop("bands")
        f.update(frame=dict(x=100,y=140,w=800,h=440),axisStyle={},axes=[],
                 xRange=[0,10,2],yRange=[0,10,2],layers=[])
        f["data"]["header"][0]["above"]=11
        for key,mark,x in [("symbol","point",9.5),("note","text",10.2)]:
            enc=dict(x=x,y="above")
            if mark=="text":
                enc["text"]="time"
            f["layers"].append(dict(id=key,name=key,data="header",mark=mark,
                encode=enc,clip=False,style=dict(avoid=False,leader=False) if mark=="text" else {}))
        with TemporaryDirectory() as folder, sync_playwright() as pw:
            path=Path(folder)/"example.html"
            path.write_text(build(self.doc),encoding="utf8")
            browser=pw.chromium.launch(channel=os.environ["FIGURE_STUDIO_BROWSER"],headless=True)
            page=browser.new_page(offline=True,viewport={"width":1540,"height":940})
            page.set_default_timeout(3500)
            page.goto(path.as_uri())
            find=page.locator
            def gap():
                symbol=find('#art [data-id="L.symbol"] circle').first
                note=find('#art [data-id="L.note"] text').first
                return float(note.get_attribute("x"))-float(symbol.get_attribute("cx"))
            def review():
                find('#fields [data-action="reviewMargins"]').click()
            def resize(w):
                field=find('#fields input[type="number"][data-prop="w"]')
                field.fill(str(w))
                field.press("Enter")
            find('#tree [data-pick="plot"]').click()
            review()
            find('#modal [data-action="close"]').first.click()
            self.assertTrue(find('header [data-action="undo"]').is_disabled())
            review()
            find("#applyMargins").click()
            resize(360)
            self.assertAlmostEqual(gap(),56)
            review()
            find("#toggleMargins").click()
            find("#applyMargins").click()
            self.assertAlmostEqual(gap(),25.2)
            page.keyboard.press("Control+z")
            self.assertAlmostEqual(gap(),56)
            resize(1020)
            self.assertAlmostEqual(gap(),56)
            self.assertGreater(float(find("#art svg").get_attribute("height")),580)
            with page.expect_download() as event:
                find('header [data-action="save"]').click()
            saved=Path(folder)/"saved.html"
            event.value.save_as(saved)
            doc=read(saved)
            self.assertEqual(doc["figures"][0]["data"],f["data"])
            self.assertEqual(list(placement_warnings(doc["figures"][0])),[])
            page.goto(saved.as_uri())
            self.assertAlmostEqual(gap(),56)
            browser.close()

    def test_review_and_rebuild(self):
        clean = copy.deepcopy(self.figure)
        self.legacy()
        self.doc["figures"].insert(0, clean)
        with TemporaryDirectory() as folder:
            old = Path(folder) / "saved.html"
            old.write_text(build(self.doc), encoding="utf-8")
            def run(*args):
                return subprocess.run([sys.executable, "-B", SKILL/"scripts/build.py",
                                       "--input", old, *args], check=True, cwd=folder,
                                      env=dict(os.environ, PYTHONUTF8="1"),
                                      capture_output=True, encoding="utf-8")
            self.assertFalse(run("--check-layout", "--only", "1").stderr)
            self.assertIn("L.rule", run("--check-layout", "--only", "2").stderr)
            self.assertEqual(list(Path(folder).iterdir()), [old])
            new = Path(folder) / "new.html"
            self.assertIn("guide", run("-o", new).stderr)
            self.assertEqual(read(old), self.doc)
            self.assertEqual(read(new), self.doc)

    @unittest.skipUnless(os.getenv("FIGURE_STUDIO_BROWSER"), "optional Playwright UI test")
    def test_offline_editor(self):
        from playwright.sync_api import sync_playwright
        with TemporaryDirectory() as folder, sync_playwright() as pw:
            channel = os.environ["FIGURE_STUDIO_BROWSER"]
            browser = pw.chromium.launch(channel=channel, headless=True)
            page = browser.new_page(offline=True, viewport={"width":1600,"height":960})
            errors = []
            page.on("pageerror", lambda e: errors.append(str(e)))
            source = Path(folder) / "trial.html"
            source.write_text(build(self.doc), encoding="utf-8")
            page.goto(source.as_uri())
            page.set_default_timeout(4000)
            find = page.locator
            def point(locator):
                b = locator.bounding_box()
                return b["x"]+b["width"]/2, b["y"]+b["height"]/2

            def geometry(offset=-13):
                def values(key, tag, *attrs):
                    el = find(f'#art [data-id="{key}"] {tag}').first
                    return [float(el.get_attribute(a)) for a in attrs]
                x, end = values("axisx", "line", "x1", "x2")
                y = values("grid.x", "line", "y1")[0]
                line = values("L.rule", "line", "x1", "x2", "y1")
                for a,b in zip(line, (x+2, end-2, y+offset)):
                    self.assertAlmostEqual(a,b)
                self.assertAlmostEqual(values("L.timeHead","text","x")[0], (x+end)/2)
                self.assertAlmostEqual(values("L.site","text","x")[0], x-20)
                self.assertAlmostEqual(values("L.obs0","circle","cx")[0], x+(end-x)*29/40)
                self.assertEqual(values("L.keyA","circle","cx","cy"), [x-92,y-65])
                self.assertEqual(values("L.keyAText","text","x","y"), [x-92,y-65])
                return line

            def drag(handle, dx, dy):
                x,y = point(find(f'[data-handle="{handle}"]'))
                page.mouse.move(x,y)
                page.mouse.down()
                page.mouse.move(x+dx,y+dy,steps=4)
                page.mouse.up()

            find('#tree [data-pick="plot"]').click()
            initial = geometry()
            for args in (("origin",20,15), ("w",-100,0), ("h",0,70), ("split-x-0",34,0),
                         ("interval-x",18,0), ("both",80,60)):
                before = find("#art svg").inner_html()
                drag(*args)
                self.assertNotEqual(find("#art svg").inner_html(), before)
                geometry()
                page.keyboard.press("Control+z")
                self.assertEqual(geometry(), initial)
            drag("both",60,40)
            page.mouse.click(*point(find('#art [data-id="L.rule"]')))
            find('#fields [data-scope-pick][data-pick="L.rule"]').click()
            find('#fields [data-section="贴边定位"] summary').click()
            field = find('#fields input[data-prop="frameOffsetY"]')
            field.fill("-18")
            field.press("Enter")
            adjusted = geometry(-18)
            def download(action, filename):
                with page.expect_download() as event:
                    find(f'[data-action="{action}"]:visible').first.click()
                path = Path(folder)/filename
                event.value.save_as(path)
                return path
            saved = download("save","edited.html")
            license_text = (SKILL / "LICENSE").read_text(encoding="utf-8")
            self.assertIn(license_text, saved.read_text(encoding="utf-8"))
            result = read(saved)["figures"][0]
            self.assertEqual(result["data"], self.figure["data"])
            self.assertEqual(result["layers"], self.figure["layers"])
            self.assertEqual(result["edits"]["L.rule"]["frameOffsetY"], -18)
            page.goto(saved.as_uri())
            self.assertEqual(geometry(-18), adjusted)
            find('header [data-action="export"]').click()
            svg = ElementTree.parse(download("svg", "trial.svg"))
            self.assertNotIn("MIT License", "".join(svg.getroot().itertext()))
            self.assertTrue(any(float(s.get("y1")) == adjusted[2] and float(s.get("x1")) == adjusted[0]
                                for s in svg.iterfind(".//{*}line")))
            self.legacy()
            legacy = Path(folder)/"legacy.html"
            legacy.write_text(build(self.doc), encoding="utf-8")
            page.goto(legacy.as_uri())
            find('header [data-action="export"]').click()
            find('#modal [data-action="reviewLayout"]').click()
            find('[data-check-type="anchor"] [data-check-go="axis.guide"]').click()
            self.assertTrue(find('[data-action="undo"]').is_disabled())
            self.assertEqual(errors, [])
            browser.close()


if __name__ == "__main__":
    unittest.main()
