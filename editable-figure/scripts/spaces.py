"""Validate coordinate spaces without tying layer geometry to a chart type."""
import math

def check_spaces(f, need, unique, number, color, safe_style):
    spaces=f.get("spaces",[])
    edits=f.get("edits",{})
    need(isinstance(spaces,list),"Use an array of spaces")
    ids=unique(spaces,"space")
    numeric={k:k for k in "xy" if not f.get(k+"Labels")}
    for axis in f.get("axes",[])+edits.get("addedAxes",[]):
        if not axis.get("labels"):
            numeric[axis["id"]]="x" if axis["side"] in ("top","bottom") else "y"

    def pair(p):
        return isinstance(p,list) and len(p)==2 and all(map(number,p))
    for space in spaces:
        key=space["id"]
        kind=space.get("kind")
        need(isinstance(space.get("name"),str) and space["name"] and
             kind in ("plane","polar","ternary"),f"Unknown space kind or missing name in {key}")
        need(set(space)<={"id","kind","name","xAxis","yAxis","center","titles","corners","radius","period","style"},
             f"Unknown coordinate space option in {key}")
        need("center" not in space or pair(space["center"]),f"Expected [x,y] center for {key}")
        if "titles" in space:
            ts=space["titles"]
            need(kind=="ternary" and isinstance(ts,list) and len(ts)==3 and all(isinstance(t,str) for t in ts),
                 f"Expected three ternary titles for {key}")
        if "corners" in space:
            pts=space["corners"]
            need(kind=="ternary" and isinstance(pts,list) and len(pts)==3 and all(map(pair,pts)),
                 f"Expected three vertex positions for {key}")
            (a,b),(c,d),(e,g)=pts
            need(abs((a-c)*(g-d)-(b-d)*(e-c))>1e-12,"Triangle vertices must not be collinear")
        st=space.get("style",{})
        safe_style(st)
        need(isinstance(st,dict),f"Invalid coordinate space style in {key}")
        for config in (space,st,edits.get("P."+key,{})):
            for k in "xy":
                choice=config.get(k+"Axis",space.get(k+"Axis",k))
                need(numeric.get(choice)==k,f"Space {key} requires a numeric {k} axis")
            for k,val in config.items():
                if k in ("period","radius"):
                    need(kind=="polar" and number(val) and 1e-8<=val<=1e9,f"Invalid polar {k}")
                    continue
                if config is space:continue
                if k in ("grid","mirror","border","autoFit","hide","lock","ticks","showAngles","showTitles",
                         "titleBold","bold","italic","along","first","second","third","percent","flipTicks"):
                    need(type(val) is bool,f"Expected boolean {k} for {key}")
                elif k in ("xAxis","yAxis","dash","borderDash","font"):
                    need(isinstance(val,str),f"Expected string {k} for {key}")
                elif k in ("gridColor","borderColor","tickColor","titleColor"):
                    need(color(val),f"Invalid {k} for {key}")
                elif k=="ringHole":
                    need(kind=="polar" and number(val) and 0<=val<=.99,f"Invalid annular inner ratio in {key}")
                elif k=="order":
                    need(isinstance(val,str) and sorted(val)==list("012"),f"Invalid vertex order in {key}")
                elif k in ("divisions","spokes","digits"):
                    lo,hi={"divisions":(2,40),"spokes":(2,72),"digits":(-1,6)}[k]
                    need(type(val) is int and lo<=val<=hi,f"Invalid {k} in {key}")
                else:
                    need(k in ("gridWidth","borderWidth","gridOpacity","tickGap","size","titleSize","titleGap",
                         "zoom","rotation","dx","dy","tickAngle","halo","spacing") and number(val),f"Invalid {k} in {key}")
                    if k in ("size","titleSize"):need(val>0,f"Non-positive size {key}")
                    if k in ("gridWidth","borderWidth","halo"):need(val>=0,f"Negative width {key}")
                    if k=="zoom":need(1<=val<=400,"Space zoom must be between 1 and 400")
                    if k=="gridOpacity":need(0<=val<=1,"Expected grid opacity between 0 and 1")
    kinds={s["id"]:s["kind"] for s in spaces}
    for layer in f["layers"]:
        key=layer["id"]
        if "space" not in layer:
            need(not ({"weights","weights2"} & layer["encode"].keys()),f"Weights need a ternary space in {key}")
            continue
        need(layer["space"] in ids,f"Unknown space in {key}")
        kind=kinds[layer["space"]]
        for source in (layer,edits.get("L."+key,{})):
            need("xAxis" not in source and "yAxis" not in source,f"Bind axes to space instead of layer {key}")
        enc=layer["encode"]
        if kind=="ternary":
            need(layer["mark"]!="rect" and not ({"x","y","x2","y2"} & enc.keys()),
                 f"Use weights or paths with triples for ternary layer {key}")
            if layer["mark"]!="path":
                need("weights" in enc and (layer["mark"]!="rule" or "weights2" in enc),f"Missing weights in {key}")
        else:
            need("weights" not in enc and "weights2" not in enc,f"Weights need a ternary space in {key}")
            if layer["mark"]!="path":
                need("x" in enc and "y" in enc and not any(isinstance(enc.get(k),dict) for k in ("x","y","x2","y2")),
                     f"Space {key} needs numeric positions, not frame anchors")
            if layer["mark"]=="rect" and kind=="polar":
                need("layout" not in layer,"Use a path to attach a node in a polar space")
    return kinds

def triple(v,number):
    return isinstance(v,list) and len(v)==3 and all(number(w) and w>=0 for w in v) and 0<sum(v)<math.inf

def check_weight(row,binding,number):
    def val(k):
        return row.get(k) if isinstance(k,str) else k
    weights=list(map(val,binding)) if isinstance(binding,list) else val(binding)
    return triple(weights,number)

