"""Validate editable selections in data space. A layout offset is never a filter."""
from math import isfinite


def valid_polygon(points):
    """Reject zero-length edges and self crossings, including non-adjacent touches."""
    def turn(a, b, c):
        return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])

    def contains(a, b, c):
        return all(min(a[i], b[i]) <= c[i] <= max(a[i], b[i]) for i in (0, 1))

    def intersects(a, b, c, d):
        ac, ad, ca, cb = turn(a, b, c), turn(a, b, d), turn(c, d, a), turn(c, d, b)
        return ((ac == 0 and contains(a, b, c)) or (ad == 0 and contains(a, b, d))
                or (ca == 0 and contains(c, d, a)) or (cb == 0 and contains(c, d, b))
                or (((ac > 0 and ad < 0) or (ac < 0 and ad > 0)) and
                    ((ca > 0 and cb < 0) or (ca < 0 and cb > 0))))

    n = len(points)
    if len(set(map(tuple, points))) != n:
        return False
    # Use the first vertex as origin to avoid cancellation on large-offset axes.
    area = sum(turn(points[0], points[i], points[i+1]) for i in range(1, n-1))
    if not isfinite(area) or not area:
        return False
    for i in range(n):
        a, b, c = points[i-1], points[i], points[(i+1) % n]
        if turn(a, b, c) == 0 and not contains(a, c, b):
            return False
        for j in range(i+2, n):
            if i == 0 and j == n-1:
                continue
            if intersects(b, c, points[j], points[(j+1) % n]):
                return False
    return True


def check_regions(f, need, unique, number, color, safe_style):
    edits = f.get("edits", {})
    original, added = f.get("regions", []), edits.get("addedRegions", [])
    need(isinstance(original, list) and isinstance(added, list), "Use a list of regions")
    regions = original + added
    if not regions:
        need(not f.get("brushLinks") and not edits.get("brushLinks"),"Shared edges require rectangles")
        return
    unique(regions, "region")
    layers = {layer["id"]:layer for layer in f["layers"]}

    def geometry(v, where):
        points = v.get("vertices")
        shape = v.get("shape")
        need(shape in ("rect","polygon") and isinstance(points, list) and
             all(isinstance(p, list) and len(p) == 2 and all(map(number, p)) for p in points),
             f"Invalid region vertices in {where}")
        if shape == "rect":
            need(len(points) == 2 and all(points[0][i] < points[1][i] for i in (0,1)),
                 f"Use opposite corners [xmin,ymin],[xmax,ymax] in {where}")
        else:
            need(len(points) >= 3 and valid_polygon(points), f"Use a simple polygon in {where}")

    def appearance(v, where):
        need(v.get("display", "both") in ("percent","count","fraction","both") and
             v.get("highlight","stroke") in ("none","stroke","fill","both") and
             v.get("related","none") in ("none","stroke","fill","both") and
             v.get("labelSide","top") in ("top","right","bottom","left","inside"),
             f"Unknown region display or highlight in {where}")
        need(v.get("rectMatch","center") in ("center","intersect","contain"),f"Unknown rectangle predicate in {where}")
        need(type(v.get("digits",1)) is int and 0 <= v.get("digits",1) <= 6, f"Invalid precision in {where}")
        need(v.get("relatedVia","bundle") in ("bundle","encoded","row","id"),f"Unknown link rule in {where}")
        stat_target=v.get("statLayer","")
        need(isinstance(stat_target,str) and (not stat_target or stat_target in layers and stat_target!=region["layer"]),
             f"Invalid summary layer in {where}")
        if v.get("statField") or stat_target or v.get("statGroup"):
            stat_rows=f["data"][layers[stat_target or region["layer"]]["data"]]
            for name in ("statField","statWeight","statGroup","statGroup2"):
                field=v.get(name,"")
                need(isinstance(field,str) and (not field or any(field in r for r in stat_rows)),f"Unknown {name} in {where}")
                if field and name in ("statField","statWeight"):
                    need(any(number(r.get(field)) for r in stat_rows),f"Expected numeric {field} values in {where}")
        need(not v.get("statGroup2") or v.get("statGroup") and v["statGroup2"]!=v["statGroup"],"Use two distinct summary groups")
        need(v.get("statOp","mean") in ("mean","median","sum","min","max","sd","q1","q3","weighted","valid"),"Invalid selection summary")
        need(v.get("statDisplay","panel") in ("panel","only","append"),"Invalid summary display")
        need(type(v.get("statDigits",2)) is int and 0<=v.get("statDigits",2)<=9,"Invalid summary precision")
        need(all(isinstance(v.get(k,""),str) for k in ("statFocus","statName","statUnit")),"Invalid summary caption")
        target=v.get("relatedLayer","")
        need(isinstance(target,str) and (not target or target in layers and target!=region["layer"]),
             f"Expected another data layer for linked highlights in {where}")
        need(v.get("hitMode","wide") in ("auto","wide","exact","through"),f"Unknown pointer mode in {where}")
        for k in ("highlightScale","relatedScale"):
            if k in v:need(number(v[k]) and 10<=v[k]<=500,f"Invalid point scale in {where}")
        for k in ("color","insideColor","relatedColor","highlightEdge","relatedEdge"):
            if k in v:
                need(color(v[k]),f"Expected #rrggbb for {k} in {where}")
        for k in ("thick","gap","fillAlpha","opacity","highlightWidth","relatedWidth"):
            if k in v:
                need(number(v[k]) and (k=="gap" or v[k]>=0) and
                     (k not in ("opacity","fillAlpha") or v[k]<=1),f"Invalid {k} in {where}")
        for k in ("includeEdge","lock","hide","showLabel","excludeHidden","raise","relatedRaise"):
            if k in v:
                need(type(v[k]) is bool,f"Expected boolean {k} in {where}")
        for k in ("prefix","suffix","name"):
            if k in v:
                need(isinstance(v[k],str),f"Expected text for {k} in {where}")

    for region in regions:
        key = region["id"]
        need(isinstance(region.get("name"),str) and region["name"].strip(),f"Region {key} needs a name")
        layer = layers.get(region.get("layer"))
        need(layer and layer["mark"] in ("point","rect") and not layer.get("layout") and not layer.get("space"),
             f"Region {key} needs Cartesian point or rectangle data without layout offsets")
        rect = layer["mark"] == "rect"
        fields = [layer["encode"].get(k) for k in (("x","y","x2","y2") if rect else ("x","y"))]
        need(any(isinstance(k,str) for k in fields) and all(isinstance(k,str) or (rect and number(k)) for k in fields),
             f"Region {key} needs point fields or rectangle corners in data units")
        override = edits.get("R."+key,{})
        for match in (region.get("filter"),override.get("filter")):
            if match is not None:
                need(isinstance(match,dict) and set(match)=={"field","value"} and
                     isinstance(match["field"],str) and
                     (number(match["value"]) or isinstance(match["value"],(str,bool))) and
                     all(match["field"] in r for r in f["data"][layer["data"]]),
                     f"Invalid source filter in {key}")
        style = region.get("style",{})
        safe_style(style)
        need(not set(style).intersection({"vertices","shape","dx","dy","layer","filter"}),
             f"Use data coordinates for selection geometry in {key}")
        need(not set(override).intersection({"dx","dy","layer"}),
             f"Selection {key} cannot use drawing offsets")
        for v in (region, {**region,**override}):
            geometry(v,key)
        for v in (style, {**style,**override}):
            appearance(v,key)

    # Each edge belongs to at most one group; stored data values are authoritative.
    for active,links in ((False,f.get("brushLinks",[])),(True,edits.get("brushLinks",f.get("brushLinks",[])))):
        defs={r["id"]:{**r,**(edits.get("R."+r["id"],{}) if active else {})} for r in (regions if active else original)}
        need(isinstance(links,list),"Use an array of shared region edges")
        seen=set()
        dims={"xMin":(0,0),"xMax":(1,0),"yMin":(0,1),"yMax":(1,1)}
        axes={d:(f.get(d+"Labels"),f.get("axisStyle",{}).get(d,{})) for d in "xy"}
        axes.update({a["id"]:(a.get("labels"),a.get("style",{})) for a in f.get("axes",[])+edits.get("addedAxes",[])})
        for link in links:
            need(isinstance(link,dict) and set(link)=={"members","edges"},"Expected members and edges in brushLinks")
            members=link["members"]
            need(isinstance(members,list) and len(members)>=2 and
                 all(isinstance(k,str) and k in defs and defs[k]["shape"]=="rect" for k in members),
                 "Link two or more rectangles by ID")
            need(isinstance(link["edges"],list) and link["edges"],"Choose one or more shared edges")
            for edge in link["edges"]:
                need(isinstance(edge,str) and edge in dims,"Unknown rectangle edge")
                i,k=dims[edge]
                units=set()
                dimensions=[]
                for member in members:
                    layer=layers[defs[member]["layer"]]
                    edit=edits.get("L."+layer["id"],{}) if active else {}
                    key="xy"[k]
                    axis=edit.get(key+"Axis",layer.get(key+"Axis",key))
                    need(isinstance(axis,str) and axis in axes,"Unknown axis on shared rectangle")
                    labels,style=axes[axis]
                    dimensions.append(labels)
                    ref="axis"+axis if axis in ("x","y") else "axis."+axis
                    prop=edits.get(ref,{}) if active else {}
                    unit=prop.get("unit",style.get("unit","")).strip()
                    if unit: units.add(unit)
                    need(len(units)<=1 and labels==dimensions[0],"Shared edges require matching units and categories")
                    need((member,edge) not in seen,"Duplicate shared edge")
                    seen.add((member,edge))
                    need(defs[member]["vertices"][i][k]==defs[members[0]]["vertices"][i][k],
                         f"Shared edge {edge} must have a common data coordinate")
