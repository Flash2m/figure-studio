"""Package a declarative PlotBeak document into a self-contained editor."""
from pathlib import Path
import argparse,base64,json,math,re,sys
ASSETS=Path(__file__).resolve().parents[1]/"assets"
# One sequence for the offline runtime. No external assets are loaded by the viewer.
RUNTIME = (
    "engine.js", "charts.js", "layers.js", "inspector.js", "layer-controls.js",
    "composition.js", "guide-ticks.js", "layout.js", "node-motion.js", "dimensions.js", "vertices.js", "ownership.js", "containment.js", "frames.js", "axes.js", "axis-sync.js", "pair-fit.js", "groups.js", "painting.js", "strokes.js", "encodings.js", "transforms.js", "regions.js", "brush-links.js", "region-stats.js", "populations.js", "rollups.js", "area-selection.js", "labels.js", "bound-text.js", "spaces.js", "routing.js", "selection.js", "numeric.js", "categories.js", "slots.js", "ports.js", "attachments.js", "finder.js", "relations-view.js", "data-review.js", "avoidance.js", "compare.js", "hit-test.js", "typography.js", "text-box.js", "palette.js", "records.js", "ordering.js", "data-labels.js", "styles.js", "album-style.js", "layout-review.js",
    "point-buffer.js", "impact.js", "table-file.js", "table-model.js", "table-import.js", "arrange.js", "scope-tools.js", "context-controls.js", "panel-size.js", "direct.js", "panel.js", "studio.js",
)
def need(ok,msg):
    if not ok: raise ValueError(msg)
def safe_style(value,field=""):
    """Style values cross SVG attribute boundaries. Text fields are escaped by the renderer."""
    if isinstance(value,dict):
        for key,item in value.items():
            need(key not in ("__proto__","constructor","prototype"),"Reserved key")
            if field=="filter" and key in ("field","value") and isinstance(item,str):continue
            safe_style(item,key)
    elif isinstance(value,list):
        for item in value:safe_style(item,field)
    elif isinstance(value,str) and field not in ("name","text","title","font","statName","statUnit","prefix","suffix","joiner","first","second","countJoin"):
        need(not re.search(r"""[<>"'&]|url\s*\(""",value,re.I),"Unexpected markup in "+field)
    elif isinstance(value,float):need(math.isfinite(value),"Non-finite style value")

def check_controls(edits):
    # Only object controls. Data fields and text supplied by the user may have similar names.
    for key,v in edits.items():
        if not isinstance(v,dict):continue
        for opt in ("ownerFree","expandLabels","avoidNotes","spreadLabels"):
            if opt in v: need(type(v[opt]) is bool,"Expected a boolean "+opt)
        if "motionBasis" in v:
            s=v["motionBasis"]
            need(isinstance(s,list) and len(s)==2 and all(type(a) in (int,float) and math.isfinite(a) and a!=0 for a in s),
                 "Expected nonzero linear displacement scales")
        if "edgeMode" in v:
            need(v["edgeMode"] in ("free","parallel","length","rigid"),"Unknown edge geometry option")
        if "bindText" in v:
            b=v["bindText"]
            need(isinstance(b,dict) and isinstance(b.get("text"),str) and
                 re.search(r"\{\{[\w.-]+\.[\w-]+(?::[0-9])?\}\}", b["text"],re.ASCII),
                 f"Expected a numeric text binding in {key}")
        if "hitMode" in v:
            need(v["hitMode"] in ("auto","wide","exact","through"),"Invalid pointer mode in "+key)
        if "sizeGuard" in v:need(type(v["sizeGuard"]) is bool,"Expected a boolean sizeGuard")
        if "capRadius" in v:need(type(v["capRadius"]) is bool,"Expected a boolean capRadius")
        need(v.get("guardAxis","both") in ("both","width","height","area"),"Invalid dimension guard")
        need(v.get("nodeFit","fixed") in ("fixed","plot","clearance"),"Invalid radius units")
        need(v.get("sizeLink","own") in ("own","relative","shared"),"Invalid size link")
        for field,lo,hi in [("nodeGap",0,80),("innerGap",0,60),("areaWidth",10,1000)]:
            if field in v:need(type(v[field]) in (int,float) and lo<=v[field]<=hi,"Invalid "+field)
        if key=="legend":
            finite=lambda x:type(x) in (int,float) and math.isfinite(x)
            if "itemSpace" in v:
                need(finite(v["itemSpace"]) and v["itemSpace"]>=0,"Legend item spacing must be non-negative")
            if "heldLegend" in v:
                hold=v["heldLegend"]
                need(isinstance(hold,dict) and type(hold.get("vertical")) is bool and
                     hold.get("dock") in ("auto","left","right","top","bottom") and
                     finite(hold.get("gap")) and (hold.get("automaticGap") is None or finite(hold["automaticGap"]))
                     and isinstance(hold.get("rows"),list) and hold["rows"],"Invalid manual legend layout")
                for row in hold["rows"]:
                    need(isinstance(row,dict) and finite(row.get("x")) and finite(row.get("y")) and
                         isinstance(row.get("items"),list) and row["items"] and
                         all(isinstance(it,dict) and isinstance(it.get("id"),str) and finite(it.get("left"))
                             for it in row["items"]),"Invalid manual legend row")
        if key=="scale" or key.startswith("guide."):
            pins=v.get("pinnedTicks",[])
            need(isinstance(pins,list) and all(type(n) in (int,float) and math.isfinite(n) for n in pins),
                 "Colour bar ticks must be finite numbers")
            need(v.get("tickDisplay","auto") in ("auto","all","fixed"),"Unknown colour bar tick mode")
            for attr in ("tickLeaders","tickEnds"):
                need(type(v.get(attr,True)) is bool,"Expected a boolean "+attr)
            gap=v.get("tickClearance",3)
            need(type(gap) in (int,float) and 0<=gap<=24,"Invalid colour bar tick clearance")

def check_data_labels(edits):
    seen=set()
    sets=edits.get("dataLabels",[])
    need(isinstance(sets,list),"Use a list of data label layers")
    for s in sets:
        need(isinstance(s,dict) and isinstance(s.get("id"),str) and re.fullmatch("[A-Za-z0-9_-]+",s["id"])
             and s["id"] not in seen,"Expected a unique data label layer ID")
        seen.add(s["id"])
        need(isinstance(s.get("source"),str) and s["source"],"Missing label source")
        targets=s.get("targets")
        need(isinstance(targets,list) and targets and all(isinstance(t,str) and re.fullmatch("[A-Za-z0-9_.-]+",t)
             for t in targets) and len(set(targets))==len(targets),"Invalid label targets")
        for style in (s,{**s,**edits.get("N."+s["id"],{})}):
            need(all(isinstance(style.get(k,""),str) for k in ("first","second","joiner","prefix","suffix","name"))
                 and style.get("first"),"Choose a label field")
            need(type(style.get("digits")) is int and -1<=style["digits"]<=10,"Invalid label precision")
            need(style.get("tagSide") in ("top","bottom","left","right","inside"),"Unknown label position")

def check(d):
    def num(x):return type(x) in (float,int) and math.isfinite(x)
    def vec(v,n=None):return isinstance(v,list) and len(v)>0 and (not n or len(v)==n) and all(num(q) for q in v)
    def names(v):return isinstance(v,list) and len(v)>0 and all(isinstance(q,str) and q for q in v)
    def ids(v):
        keys=[g["id"] for g in v]
        return v and len(keys)==len(set(keys)) and all(re.fullmatch(r"[A-Za-z0-9_-]{1,80}",k) for k in keys)
    need(d["version"]==1 and d["figures"],"Expected a non-empty v1 project")
    for f in d["figures"]:
        k=f["type"]
        edits=f.get("edits",{})
        safe_style(edits)
        check_controls(edits)
        check_data_labels(edits)
        for shape in edits.get("additions",[]):
            need(re.fullmatch("[a-zA-Z0-9_-]+",shape["id"]),"Invalid added object ID")
        need(k in ("bar","line","umap","heat","vector","layers") and f["name"] and f["title"],"Unknown figure or missing title")
        from groups import check_bundles
        if k=="layers":
            from layers import check_layers
            check_layers(f,need,safe_style)
            check_bundles(f,need)
            continue
        check_bundles(f,need)
        if k=="vector":
            safe_style(f["shapes"])
            need(ids(f["shapes"]) and not any(s["id"] in ("title","sub","plot","paper","additions","order","dataLabels","addedBundles","addedRegions","addedAxes","__proto__","constructor","prototype") for s in f["shapes"]),"Use unique, non-reserved shape IDs")
            for s in f["shapes"]:
                need(s["kind"] in ("text","rect","ellipse","line","arrow","path","lipid","helix") and num(s["x"]) and num(s["y"]),"Invalid shape")
                if s["kind"] in ("rect","ellipse","lipid","helix"):need(s.get("w",100)>0 and s.get("h",50)>0,"Positive width and height required")
                if s["kind"]=="path":need(len(s["points"])>1 and all(vec(p,2) for p in s["points"]),"Expected path nodes")
            continue
        gs=f["groups"]
        from axes import category_order
        category_order(edits.get("anno" if k=="heat" else "series",{}),gs,need)
        need(ids(gs) and all(g["name"] and re.fullmatch("#[a-fA-F0-9]{6}",g["color"]) for g in gs),"Check group IDs, names and HEX colors")
        if k=="heat":
            from layers import check_stops
            for key in ("rows","cols"):category_order(edits.get(key,{}),f[key],need)
            scale=edits.get("scale",{})
            check_stops(scale.get("colorStops",[]),scale.get("min",-2.5),scale.get("max",2.5),need,scale.get("mid",0))
            need(names(f["rows"]) and names(f["cols"]) and len(f["values"])==len(f["rows"]) and all(len(row)==len(f["cols"]) and all(v is None or num(v) for v in row) for row in f["values"]),"Invalid matrix")
            need(all(type(g["count"])==int and g["count"]>0 for g in gs) and sum(g["count"] for g in gs)==len(f["cols"]),"Check group counts")
            continue
        from axes import check_axes
        check_axes(f,need,lambda rows,kind:need(not rows,"Named axes require a layer figure"),num,
                   lambda c:isinstance(c,str) and re.fullmatch("#[0-9a-fA-F]{6}",c),safe_style,
                   lambda a,n:vec(a,n) and a[0]<a[1])
        for ax in ("y",) if k=="bar" else ("x","y"):
            r=f[ax+"Range"]
            need(vec(r,3) and r[1]>r[0] and r[2]>0,"Range must be [min,max,step]")
        if k=="bar":
            need(names(f["labels"]),"Missing category labels")
            for t in f.get("tests",[]):
                need(0<=t["i"]<len(f["labels"]) and 0<=t["a"]<t["b"]<len(gs) and t["label"],"Invalid comparison")
        for g in gs:
            vv=g["values"]
            if k=="bar":need(len(vv)==len(f["labels"]) and all(vec(v) for v in vv),"Expected observation lists")
            elif k=="umap":need(vv and all(vec(p,2) for p in vv) and ("anchor" not in g or vec(g["anchor"],2)),"Expected x,y points")
            else:need(vv and all(vec(p,4) and p[2]<=p[1]<=p[3] for p in vv),"Expected x,y,low,high")
    return d
def read(path):
    data=Path(path).read_text(encoding="utf-8-sig")
    if data.lstrip().startswith("<"):
        doc=re.search(r'<script id="project" type="application/json">(.*?)</script>',data,re.S)
        need(doc,"这个 HTML 不含可编辑工程。请选择用「保存可编辑版」下载的图集或单图。")
        data=doc[1]
    return check(json.loads(data))
def build(doc):
    check(doc)
    def load(name):return (ASSETS/name).read_text(encoding="utf-8")
    data=json.dumps(doc,ensure_ascii=False,allow_nan=False,separators=(",",":")).replace("<",r"\u003c")
    icon="data:image/svg+xml;base64,"+base64.b64encode(load("plotbeak.svg").encode()).decode("ascii")
    license_text=(ASSETS.parent/"LICENSE").read_text(encoding="utf-8").strip()
    return (load("shell.html").replace("<!--PLOTBEAK_LICENSE-->",f"<!-- PlotBeak\n{license_text}\n-->")
            .replace("/*STYLE*/",load("studio.css"))
            .replace("/*CODE*/","\n".join(load(file) for file in RUNTIME))
            .replace("__PLOTBEAK_ICON__",icon).replace("<!--DOCUMENT-->",data,1))
def main():
    ap=argparse.ArgumentParser(description=__doc__)
    src=ap.add_mutually_exclusive_group(required=True)
    src.add_argument("--demo",action="store_true")
    src.add_argument("--input",type=Path)
    dest=ap.add_mutually_exclusive_group(required=True)
    dest.add_argument("-o","--output",type=Path)
    dest.add_argument("--check-layout",action="store_true",help="Report possible frame binding issues without writing a file")
    ap.add_argument("--only",type=int,help="1-based figure number")
    ap.add_argument("--extract",action="store_true",help="Write project JSON")
    ap.add_argument("--force",action="store_true")
    a=ap.parse_args()
    if a.demo:
        from demo import demos
        d=demos()
    else:d=read(a.input)
    if a.only is not None:
        need(1<=a.only<=len(d["figures"]),"Unknown figure")
        d["figures"]=[d["figures"][a.only-1]]
        d["active"]=0
        d["name"]=d["figures"][0]["name"]
    if a.check_layout and (a.extract or a.force):
        ap.error("--check-layout is read-only. Omit --extract and --force.")
    if not a.extract:
        from layers import placement_warnings
        notes = [f"图 {i} · {f['name']} · {issue}"
                 for i, f in enumerate(d["figures"], a.only or 1) for issue in placement_warnings(f)]
        if notes:
            print("排版提示（仅供复核，不修改工程）", *notes,
                  "区外排版可用 frame + offset，或在「绘图区 → 轴外排版」按方向固定。真实数据请保留轴坐标。",
                  sep="\n", file=sys.stderr)
        if a.check_layout:
            print(f"通用图层静态检查 · {len(notes)} 层需复核。未检查实际重叠和动态轴范围。")
            return
    out=a.output
    need(out.suffix.lower()==(".json" if a.extract else ".html"),"Use .json for extract, .html for editor")
    payload=json.dumps(check(d),ensure_ascii=False,allow_nan=False,indent=2) if a.extract else build(d)
    out.parent.mkdir(exist_ok=True,parents=True)
    with out.open("w" if a.force else "x",encoding="utf-8") as fp:fp.write(payload)
    print(out.resolve())
if __name__=="__main__":
    try:
        main()
    except FileExistsError as exc:
        sys.exit(f"文件已存在，未覆盖。请换一个输出名。{exc.filename}")
    except json.JSONDecodeError as exc:
        sys.exit(f"请检查 JSON 第 {exc.lineno} 行第 {exc.colno} 列。{exc.msg}")
    except (OSError,ValueError,KeyError,TypeError,IndexError,AttributeError) as exc:
        sys.exit(f"无法生成文件，请检查工程数据和路径。{exc}")
