"""Validate the data-to-mark contract independently of any chart recipe."""
import math
import re

def field_side(f, layer, value, lo, hi):
    """Only suggest a layout review for an entire column on one side."""
    if not isinstance(value, str) or layer.get("layout") or layer.get("stack"):
        return False
    rows = f.get("data", {}).get(layer["data"])
    if not isinstance(rows, list) or not rows:
        return False
    values = [r.get(value) for r in rows]
    return all(type(n) in (int, float) for n in values) and (max(values) < lo or min(values) > hi)

def placement_warnings(f):
    """Flag possible layout mistakes, without interpreting measurements as decoration."""
    if f["type"] != "layers":
        return
    edits = f.get("edits", {})
    axes = {}
    for key in "xy":
        if f.get(key+"Range") and not f.get("transforms"):
            axes[key] = (f[key+"Range"], f.get("axisStyle", {}).get(key, {}))
    for axis in f.get("axes", []) + edits.get("addedAxes", []):
        if axis.get("range"):
            axes[axis["id"]] = (axis["range"], axis.get("style", {}))

    for layer in f["layers"]:
        override = edits.get("L."+layer["id"], {})
        mark = layer["mark"]
        if (layer.get("space") or mark == "path" or override.get("hide")
                or edits.get("K."+mark, {}).get("hide")):
            continue
        clip = override.get("clip", layer.get("clip", mark != "text"))
        layout = layer.get("layout") or {}
        if layout.get("nodes") and mark in ("text", "point"):
            # A linked label can retain fallback coordinates for unlinking.
            position = {**layer.get("style", {}), **override}
            if position.get("follow", True) and position.get("fromAnchor", "source") != "source":
                continue
        issues = []
        for ch in ("x", "x2", "y", "y2"):
            value = layer["encode"].get(ch)
            key = ch[0]
            if isinstance(value, dict):
                pos = value["frame"]
                offset = override.get("frameOffset"+ch.upper(), value.get("offset", 0))
                along = offset if key == "x" else -offset
                if clip and ((pos == 0 and along < 0) or (pos == 1 and along > 0)):
                    issues.append(f"{ch} 锚点在区外，检查「裁剪至绘图区」")
                continue
            token = override.get(key+"Axis", layer.get(key+"Axis", key))
            if override.get("margin"+key.upper()) or token not in axes:
                continue
            bounds, style = axes[token]
            ident = "axis"+token if token in ("x","y") else "axis."+token
            style = {**style, **edits.get(ident, {})}
            if ((style.get("syncAxis") and style.get("syncRange", True))
                    or style.get("alignMode", "off") != "off" or style.get("compactBy")):
                continue  # only report static numeric ranges
            lo, hi = style.get("min", bounds[0]), style.get("max", bounds[1])
            if not clip and field_side(f, layer, value, lo, hi):
                issues.append(f"{ch} 字段 {value} 整列位于轴 {token} [{lo}, {hi}] 同一侧之外，请核对是否为排版")
            elif type(value) in (int, float) and not lo <= value <= hi:
                hidden = "隐藏" if style.get("hide") else ""
                issues.append(f"{ch}={value} 超出{hidden}轴 {token} [{lo}, {hi}]，改轴长时会随比例移动")
        if issues:
            yield "L." + layer["id"] + "  " + " · ".join(issues)

def check_stops(stops,lo,hi,need,mid=None):
    values=[lo,hi]+([] if mid is None else [mid])
    need(isinstance(stops,list),"Expected color stops array")
    for stop in stops:
        need(isinstance(stop,dict) and set(stop)=={"value","color"} and isinstance(stop["color"],str)
             and re.fullmatch("#[a-fA-F0-9]{6}",stop["color"]), "Invalid color stop")
        values.append(stop["value"])
    need(all(type(n) in (int,float) and math.isfinite(n) for n in values) and len(set(values))==len(values)
         and lo<hi and all(lo<v<hi for v in values[2:]),"Use distinct color stops inside the domain")

def check_layers(f, need, safe_style):
    def number(x):
        return type(x) in (float, int) and math.isfinite(x)

    def identifier(key):
        return (isinstance(key, str) and re.fullmatch(r"[a-zA-Z0-9_-]{1,80}", key)
                and key not in {"__proto__", "prototype", "constructor"})

    def unique(seq, label):
        keys = set()
        for item in seq:
            need(isinstance(item,dict) and "id" in item,f"Missing {label} ID at row {len(keys)+1}")
            key = item["id"]
            need(identifier(key) and key not in keys, f"Invalid or duplicate {label} ID {key}")
            keys.add(key)
        return keys

    def color(s):
        return isinstance(s, str) and re.fullmatch("#[0-9a-fA-F]{6}", s)

    def single(v):
        return number(v) or isinstance(v, str)

    def valid_range(v, length):
        return isinstance(v, list) and len(v) == length and all(map(number, v)) and v[1] > v[0]

    for key in "xy":
        labels = f.get(key+"Labels")
        if labels is not None:
            need(isinstance(labels,list) and labels and all(isinstance(t,str) for t in labels),
                 f"Use a nonempty {key}Labels list")
        else:
            bounds = f.get(key+"Range")
            need(valid_range(bounds,3) and bounds[2] > 0, f"Expected {key}Range [min,max,step]")
    frame = f.get("frame", {})
    frame_keys={"x","y","w","h","lockAspect","aspectMode","aspectRatio","expand","expandLabels","xGap","yGap","xFixedTotal","yFixedTotal"}
    need(isinstance(frame,dict) and set(frame)<=frame_keys,"Unknown frame option")
    for source in (frame,f.get("edits",{}).get("plot",{})):
        for k in frame_keys & source.keys():
            v=source[k]
            if k in ("lockAspect","expand","expandLabels","xFixedTotal","yFixedTotal"):
                need(type(v) is bool,f"Expected boolean frame.{k}")
            elif k in ("xGap","yGap"):
                need(number(v) and v>=0, "Invalid band gap")
            elif k=="aspectRatio":
                need(number(v) and 40/1800<=v<=45,"Invalid frame aspect ratio")
            elif k=="aspectMode":
                need(v in ("ratio","units"),"Unknown aspect mode")
                need(v!="units" or not (f.get("xLabels") or f.get("yLabels")),
                     "Unit aspect requires numeric X and Y axes")
            else:
                need(number(v) and (v>=40-1e-8 or k in ("x","y")),"Invalid frame")
    groups = unique(f.get("groups",[]), "group")
    from groups import check_groups
    check_groups(f,need)
    for g in f.get("groups",[]):
        need(g.get("name") and color(g.get("color")), "Group needs a name and #rrggbb color")
    need(f.get("legend","top") in ("top","right","none"), "Invalid legend position")
    tables = f["data"]
    need(isinstance(tables,dict) and tables, "Expected data tables")
    for name,rows in tables.items():
        need(identifier(name) and isinstance(rows,list) and rows, f"Invalid or empty table {name}")
        unique(rows, name)
    need(isinstance(f["layers"],list) and f["layers"],"Missing layers")
    unique(f["layers"], "layer")
    from relationships import check_links,check_populations
    check_links(f,need,safe_style)
    from axes import check_axes
    check_axes(f,need,unique,number,color,safe_style,valid_range)
    from spaces import check_spaces, check_weight, triple
    spaces=check_spaces(f,need,unique,number,color,safe_style)
    from regions import check_regions
    check_regions(f, need, unique, number, color, safe_style)
    check_populations(f,need,safe_style,number)
    transforms=f.get("transforms",[])
    unique(transforms,"transform")
    outputs=set()
    for t in transforms:
        op=t["op"]
        src=t["source"]
        target=t.get("target",src)
        data=tables[src]
        params=t["params"]
        def numeric(rows,field):
            return identifier(field) and all(number(r.get(field)) for r in rows)
        need(numeric(data,t["field"]),f"Invalid {op} input")
        names=[target]+[t[k] for k in ("guides","boundary","curve") if k in t]
        need(len(set(names))==len(names) and all(k in tables and k not in outputs for k in names),"Invalid or overlapping transform outputs")
        outputs.update(names)
        if op in ("histogram","density","summary"):
            need(src!=target,"Use a separate output table")
        else:
            need(src==target,"This operation derives a view of its source")
        if op in ("histogram","density"):
            need(valid_range(t["domain"],2),"Expected numeric domain")
        if op in ("density","summary"):
            key=t["group"]
            need(all(isinstance(r.get(key),str) for r in data) and
                 {r[key] for r in data}=={r[key] for r in tables[target]},"Missing group in summary or observations")
        if op=="histogram":
            need(len(tables[t["curve"]])==1 and len(tables[target])==params["bins"],"Unexpected bin or density template size")
            for layer in f["layers"]:
                if layer["data"]==target:
                    need(layer["encode"].keys()<=set(("x","x2","y","y2","name")) and all(
                        not isinstance(v,str) or v in ("id","x","end","y") for v in layer["encode"].values()),
                        "Dynamic bin fields are id, x, end, y")
        elif op=="density":
            need(number(t["width"]) and t["width"]>0 and numeric(tables[target],t["position"]) and identifier(t["points"]),"Invalid density geometry")
        elif op=="summary":
            need(all(numeric(tables[target],t[key]) for key in ("lower","upper","center")),"Invalid summary template")
        elif op=="interval":
            need(t["axis"] in ("x","y") and numeric(data,t["error"]) and all(r[t["error"]]>=0 for r in data)
                and all(identifier(t[k]) for k in ("low","high","label")),"Expected nonnegative standard errors and interval fields")
        elif op=="threshold":
            need(t["axis"] in ("x","y") and len(tables[t["guides"]])==2 and len(t["classes"])==3
                 and set(t["classes"])<=groups and identifier(t["group"]),"Invalid classification or guides")
            if "probability" in t:
                need(numeric(data,t["probability"]) and all(0<=r[t["probability"]]<=1 for r in data),"Expected probabilities")
            else:need("boundary" not in t,"Probability boundary needs a probability field")
        else:
            need(False,"Unknown statistical operator")
        def bounds(v):
            if op in ("histogram","density"):
                return number(v["bandwidth"]) and .001<=v["bandwidth"]<=10000 and type(v["samples"]) is int and 20<=v["samples"]<=500 and (
                    op=="density" or type(v["bins"]) is int and 1<=v["bins"]<=200)
            if op=="summary":
                return number(v["lower"]) and number(v["upper"]) and 0<=v["lower"]<v["upper"]<=100 and v["center"] in ("mean","median")
            if op=="interval":
                return type(v["digits"]) is int and 0<=v["digits"]<=6 and number(v["factor"]) and 0<=v["factor"]<=100
            return number(v["cutoff"]) and 0<=v["cutoff"]<=1e9 and ("probability" not in t or number(v["limit"]) and 1e-12<=v["limit"]<=1)
        need(bounds(params) and bounds({**params,**f.get("edits",{}).get("calc."+t["id"],{})}),f"Invalid {op} parameters")
    nodes={l["id"]:{r["id"] for r in tables[l["data"]]} for l in f["layers"] if l.get("layout",{}).get("node")}
    area_keys={"areaRules","areaMode","areaGap","areaFollow","areaAvoid","areaIgnoreHidden"}
    def check_area(v):
        if not area_keys.intersection(v) and not {"areaLayer","areaTarget","areaBase"}.intersection(v):return
        need(v.get("areaMode","fit") in ("fit","center","off"),"Unknown text constraint mode")
        need(number(v.get("areaGap",2)) and 0<=v.get("areaGap",2)<=80,"Invalid text boundary gap")
        need(all(type(v.get(k,True)) is bool for k in ("areaFollow","areaAvoid","areaIgnoreHidden")),"Text constraint switches must be boolean")
        need(isinstance(v.get("areaRules",{}),dict),"Expected a map of boundary IDs")
        if "areaLayer" in v:need(isinstance(v["areaLayer"],str) and v["areaLayer"] in nodes,"Unknown boundary layer")
        if "areaBase" in v:need(isinstance(v["areaBase"],list) and len(v["areaBase"])==2 and all(map(number,v["areaBase"])),"Invalid text constraint offset")
        rules=dict(v.get("areaRules",{}))
        if "areaTarget" in v:
            need(isinstance(v["areaTarget"],str),"Expected a boundary ID")
            rules[v["areaTarget"]]="in"
        for name,side in rules.items():
            need(isinstance(name,str),"Expected a boundary ID")
            layer,_,rid=name.partition(".")
            need(side in ("in","out") and rid in nodes.get(layer,()),"Unknown boundary or constraint")
    for target,v in f.get("edits",{}).items():
        if isinstance(v,dict) and target.startswith(("L.","M.","S.","K.")):check_area(v)
    vertex_sources={l["id"]:{r["id"] for r in tables.get(l["data"],[])}
                    for l in f["layers"] if l["mark"]=="point" or l["mark"]=="rect" and l["id"] in nodes}
    def check_vertex_edit(v, allowed, paths):
        if not any(k in v for k in ("vertexLayer","vertexHide","vertexLinks","vertexMove","fragmentBy")):return
        need(allowed,"Vertex linking needs a path without another layout")
        source=v.get("vertexLayer","")
        need(isinstance(source,str) and (not source or source in vertex_sources),"Unknown vertex layer")
        need(type(v.get("vertexMove",True)) is bool and v.get("vertexHide","break") in ("break","skip","keep","whole"),"Invalid vertex options")
        need(isinstance(v.get("fragmentBy",""),str),"Use a field name for fragmentBy")
        if "vertexLinks" in v:
            b=v["vertexLinks"]
            need(isinstance(b,dict) and isinstance(b.get("source"),str) and isinstance(b.get("rows"),dict),"Invalid vertex references")
            src=b["source"]
            need(src in vertex_sources or (not src and not b["rows"]),"Missing vertex layer")
            for rid,ids in b["rows"].items():
                need(isinstance(paths.get(rid),list) and isinstance(ids,list) and len(ids)==len(paths[rid]) and
                     all(isinstance(i,str) and (not i or i in vertex_sources[src]) for i in ids),"Invalid vertex record")
    common = {"hitMode","color","opacity","stroke","thick","dash","noFill"}
    fields = {
        "point":{"point","marker","angle"},
        "rule":{"cap"},
        "rect":{"r","inset","span","angle","heightSpan"},
        "path":{"closed","span"},
        "text":{"size","bold","italic","font","align","angle","spacing","halo","avoid","avoidPoints","avoidLines","avoidRange","avoidPadding","leader","dx","dy","orient","centerX","centerY","upright","centerLine","radialGap","leaderGap","leaderWidth","leaderColor","leaderDash","leaderMin",
                "boxMode","boxFit","boxWidth","boxHeight","boxScaleX","boxScaleY","boxPad","boxAlignY"},
    }
    for layer in f["layers"]:
        key,mark = layer["id"],layer["mark"]
        need(mark in fields and layer.get("data") in tables and layer.get("name"), f"Invalid mark or data in {key}")
        layout=layer.get("layout")
        if layout is not None:
            if key in nodes:
                need(layout=={"node":True} and mark in ("point","rect","path"),"Expected a point, rectangle or path node")
            else:
                need(set(layout)<=set(("nodes","from","to","shape","toNodes")) and layout.get("nodes") in nodes and "from" in layout,
                     f"Missing node layer or source binding in {key}")
                need("to" not in layout or mark in ("path","rule"),"Two endpoints require a path or rule")
                need("toNodes" not in layout or ("to" in layout and layout["toNodes"] in nodes and "shape" not in layout),"Invalid destination layer")
                need("shape" not in layout or layout["shape"]=="ribbon" and mark=="path" and "to" in layout,"Invalid paired edge")
                for row in tables[layer["data"]]:
                    need(all(row.get(layout[k]) in nodes[layout.get("toNodes",layout["nodes"]) if k=="to" else layout["nodes"]] for k in ("from","to") if k in layout),
                         f"Unknown node in {key}/{row['id']}")
        style = layer.get("style",{})
        safe_style(style)
        extras=set()
        space=spaces.get(layer.get("space"))
        allowed = mark=="path" and not layout
        if allowed:extras.update({"vertexLayer","vertexHide","vertexMove","fragmentBy"})
        check_vertex_edit(style,allowed,{})
        if "vertexIds" in layer["encode"]:
            need(allowed and style.get("vertexLayer") in vertex_sources,"vertexIds requires vertexLayer")
        if allowed:
            enc=layer["encode"].get("points")
            paths={r["id"]:r.get(enc) if isinstance(enc,str) else enc for r in tables[layer["data"]]}
            es=f.get("edits",{})
            check_vertex_edit(es.get("L."+key,{}),True,paths)
            for rid,path in paths.items():
                check_vertex_edit(es.get("M."+key+"."+rid,{}),True,{rid:path})
        if mark=="rect":extras.update({"sizeGuard","guardAxis","areaWidth"})
        if mark=="rect" and not layout and not space:extras.add("coverage")
        if mark=="text":
            extras.update(area_keys)
            check_area(style)
        if mark in ("rule","path","text"):
            extras.update({"route","routeAt","routeOffset","corner"})
        if mark in ("rule","path"):
            extras.update({"startMark","endMark","head","headUnits","headWidth","startScale","endScale","customTip","tipColor"})
        if mark=="rule":
            extras.update({"angle","length","lengthUnits","angleMode","pivot"})
        if layout:
            if layout.get("node"):
                extras.update({"angle","dx","dy","lock"})
                if mark!="point":extras.add("heightSpan")
                else:extras.update({"nodeFit","nodeGap"})
            else:
                if mark=="point":extras.update({"sizeLink","capRadius","innerGap"})
                extras.update({"follow","followHide","followSize","followTurn","keepGap","fromX","fromY"})
                if layout.get("shape")!="ribbon":
                    for side in ("from","to"):
                        if side in layout:
                            extras.update(side+x for x in ("Anchor","U","V","Gap"))
                    for data_row in tables[layer["data"]]:
                        edited=f.get("edits",{}).get(f"M.{key}.{data_row['id']}",{})
                        for side in ("from","to"):
                            ref=edited.get(side+"Ref")
                            if ref:
                                group_id,_,object_id=ref.partition(".")
                                need(side in layout and object_id in nodes.get(group_id,()),"Unknown node override")
                if "to" in layout:
                    extras.update({"toX","toY","edgeMode"})
                    if mark=="path":extras.update({"bendX","bendY","smooth"})
        need(not (style.keys() - (common | fields[mark] | extras)), f"Unsupported style in {key}")
        for k,v in style.items():
            if k in area_keys or k in ("vertexLayer","vertexMove","vertexHide","fragmentBy"):continue
            if k=="edgeMode":
                need(v in ("free","parallel","length","rigid"),"Invalid geometry constraint")
            elif k=="guardAxis":
                need(v in ("width","height","area","both"),"Unknown rectangle size protection")
            elif k in ("nodeGap","innerGap"):
                need(number(v) and 0<=v<=(80 if k=="nodeGap" else 60),"Invalid radius gap")
            elif k=="areaWidth":
                need(number(v) and 10<=v<=1000,"Invalid area width")
            elif k=="nodeFit":
                need(v in ("fixed","plot","clearance"),"Unknown node radius units")
            elif k=="sizeLink":
                need(v in ("own","relative","shared"),"Unknown size link")
            elif k=="hitMode":
                need(v in ("auto","wide","exact","through"),"Unknown pointer mode")
            elif k=="coverage":
                need(v in ("auto","members","ends"),"Unknown interval coverage rule")
            elif k in ("startMark","endMark"):
                need(v in ("none","triangle","open","diamond","bar","dot"),"Invalid line-end marker")
            elif k in ("fromAnchor","toAnchor"):
                need(v in ("center","source","relative") or (v=="edge" and "to" in layout),"Invalid attachment mode")
            elif k=="headUnits":
                need(v in ("stroke","px"),"Invalid marker unit")
            elif k=="lengthUnits":
                need(v in ("percent","px"),"Invalid vector length unit")
            elif k=="angleMode":
                need(v in ("relative","fixed"),"Invalid vector angle mode")
            elif k=="pivot":
                need(v in ("start","center","end"),"Invalid pivot")
            elif k=="route":
                need(v in ("original","straight","elbowX","elbowY","stepX","stepY","curveX","curveY","arc"),"Invalid route")
            elif k=="boxMode":
                need(v in ("off","fixed","area","node"),"Unknown text box mode")
                if v=="area":
                    need(not space and {"x2","y2"}<=set(layer["encode"]),"Text area needs x2 and y2 on Cartesian axes")
                if v=="node":need(layout and "nodes" in layout,"Text box needs a node binding")
            elif k=="boxFit":
                need(v in ("shrink","contain","stretch"),"Unknown text box size rule")
            elif k=="boxAlignY":
                need(v in ("top","middle","bottom"),"Unknown text box alignment")
            elif k in ("boxWidth","boxHeight","boxScaleX","boxScaleY"):
                need(number(v) and v>0,"Text box sizes must be positive")
            elif k=="orient":
                need(v in ("fixed","autoX","radial","tangent","along"),"Invalid text orientation")
            elif k in ("color","stroke","tipColor","leaderColor"):
                need(color(v), f"Expected #rrggbb for {k} in {key}")
            elif k in ("font","dash","align","marker","leaderDash"):
                need(isinstance(v,str), f"Expected string for {k}")
            elif k in ("noFill","closed","bold","italic","avoid","avoidPoints","avoidLines","leader","upright","centerLine","lock","follow","followHide","followSize","followTurn","keepGap","customTip","sizeGuard","capRadius"):
                need(isinstance(v,bool), f"Expected boolean for {k}")
            else:
                need(number(v) and (v >= 0 or k in ("angle","dx","dy","spacing","radialGap","centerX","centerY","routeAt","routeOffset","fromX","fromY","toX","toY","bendX","bendY","fromU","fromV","toU","toV","fromGap","toGap")), f"Invalid {k}")
        need(0 <= style.get("smooth",0) <= 100, "Smooth must be 0 to 100")
        need(0 <= style.get("opacity",1) <= 1, "Opacity must be 0 to 1")
        mapping = layer["encode"]
        edits = f.get("edits",{}).get("L."+key,{})
        for direction in ("X", "Y"):
            prop = "margin"+direction
            if prop in edits:
                pin = edits[prop]
                need(isinstance(pin, dict) and set(pin) == {"size", "edge"}
                     and number(pin["size"]) and pin["size"] > 0
                     and number(pin["edge"]) and (pin["edge"] in (0,1) or mark=="text" and pin["edge"]==-1)
                     and not layer.get("space")
                     and (mark=="path" or any(ch in mapping and not isinstance(mapping[ch],dict)
                             for ch in (direction.lower(),direction.lower()+"2"))),
                     f"Invalid layout margin on {key}.{prop}")
        for ch in ("x","x2","y","y2"):
            binding = mapping.get(ch)
            if isinstance(binding,dict):
                need(set(binding)<={"frame","offset"} and number(binding.get("frame"))
                     and 0<=binding["frame"]<=1 and number(binding.get("offset",0)),
                     f"Expected frame in [0,1] and optional finite pixel offset at {key}.{ch}")
            prop = "frameOffset"+ch.upper()
            if prop in edits:
                need(isinstance(binding,dict) and number(edits[prop]),
                     f"Expected a finite offset on an existing frame anchor at {key}.{ch}")
        from channels import check_channels
        check_channels(f,layer,tables[layer["data"]],need,number,color,valid_range,check_stops)
        for row in tables[layer["data"]]:
            def read(k):
                v = mapping.get(k)
                return row.get(v) if isinstance(v,str) else v
            at = key + "/" + row["id"]
            if "group" in mapping:
                need(read("group") in groups, f"Unknown group in {at}")
            for k in ("x","x2","y","y2"):
                if k in mapping:
                    binding = mapping[k]
                    if not isinstance(binding,dict):
                        need(number(read(k)), f"Missing or nonnumeric {k} at {at}")
            if space=="ternary" and mark!="path":
                for k in ("weights","weights2"):
                    if k in mapping:
                        need(check_weight(row,mapping[k],number),f"Expected three nonnegative weights with positive total at {at}")
                if mark=="text":need(single(read("text")),f"Missing text at {at}")
                continue
            if space=="polar":
                for k in ("y","y2"):
                    if k in mapping:need(read(k)>=0,f"Negative radius at {at}")
            if mark=="path":
                pts = read("points")
                if layout and layout.get("shape")=="ribbon":
                    need(len(pts)>=4 and len(pts)%2==0,"A ribbon needs two paired edges")
                need(isinstance(pts,list) and len(pts)>=2 and all(
                    triple(p,number) if space=="ternary" else
                    isinstance(p,list) and len(p)==2 and all(map(number,p)) and (space!="polar" or p[1]>=0)
                    for p in pts), f"Invalid path in {at}")
                if "vertexIds" in mapping:
                    ids=read("vertexIds")
                    need(isinstance(ids,list) and len(ids)==len(pts) and
                         all(isinstance(i,str) and (not i or i in vertex_sources[style["vertexLayer"]]) for i in ids), f"Invalid vertex IDs at {at}")
            elif mark=="rule":
                need("x" in mapping or "y" in mapping, f"Rule needs a position in {at}")
                for k in "xy":
                    need(k+"2" not in mapping or k in mapping,f"{k}2 without {k} in {at}")
            else:
                need("x" in mapping and "y" in mapping, f"Expected coordinates in {at}")
                if mark=="text":
                    need(single(read("text")),f"Missing text at {at}")
                if mark=="rect":
                    need("x2" in mapping and "y2" in mapping,f"Expected rectangle corners at {at}")
