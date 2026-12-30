"""Validate the coordinate bank before embedding it in an offline editor."""

def category_order(style,labels,need):
    if "categoryOrder" not in style:
        return
    order=style["categoryOrder"]
    need(labels and isinstance(order,list) and all(type(i) is int for i in order)
         and sorted(order)==list(range(len(labels))), "Category order must include every source index exactly once")

def check_axes(f,need,unique,number,color,safe_style,valid_range):
    edits=f.get("edits",{})
    bands=f.get("bands",{})
    need(isinstance(bands,dict) and set(bands)<=set("xy"), "Expected x/y bands")
    names={k:set() for k in "xy"}
    for key,rows in bands.items():
        need(isinstance(rows,list) and len(rows)>0,"Use a nonempty band list")
        names[key]=unique(rows,f"{key} band")
        for b in rows:
            need(isinstance(b.get("name"),str) and b["name"].strip(),"Band needs a name")
            e=edits.get("band."+key+"."+b["id"],{})
            for w in (b.get("weight"),e.get("weight",b.get("weight"))):
                need(number(w) and w>0,"Band weights must be positive")
        order=edits.get("plot",{}).get(key+"Order")
        if order is not None:
            need(isinstance(order,list) and len(order)==len(names[key]) and set(order)==names[key],
                 "Band order must list each band once")

    common={"reverse","color","thick","tick","direction","gap","size","angle","grid","gridColor","gridWidth",
            "gridOpacity","dash","digits","side","labels","placement","offset","titleGap","band","across",
            "prefix","suffix","numberFormat","autoFit","hide","startPad","endPad","labelColor","autoAngle",
            "font","bold","italic","spacing","halo","fitTitle","wideTitle","min","max","step",
            "syncAxis","syncRange","syncTicks","syncDirection","syncPadding","syncCross","unit","fitAlign",
            "alignMode","mainAnchor","axisAnchor","followReverse","axisScale","logBase","logStep","logConstant","nearStep","majorTicks","minorCount",
            "minorGrid","minorOpacity","minorWidth","minorLength",
            "compactBy","compactAlso","compactEnabled","compactTies","compactLabels","compactEvery",
            "breaks","categoryGap","fixedPitch","categoryPitch","categoryOffset","categoryOrder"}
    def style_params(key,style):
        need(isinstance(style,dict),"Expected axis style")
        safe_style(style)
        for name,v in style.items():
            if name=="categoryOrder":continue
            if name=="syncAxis":
                need(isinstance(v,str),"Use an axis ID for syncAxis")
            elif name=="unit":
                need(isinstance(v,str),"Axis unit must be a string")
            elif name=="fitAlign":
                need(number(v) and 0<=v<=100,"Use 0–100% for fitAlign")
            elif name in ("syncRange","syncTicks","syncDirection","syncPadding","syncCross"):
                need(type(v) is bool,"Use boolean axis sync options")
            elif name=="compactAlso":
                need(isinstance(v,list) and all(isinstance(i,str) and any(l["id"]==i for l in f.get("layers",[])) for i in v)
                     and len(set(v))==len(v),"Use a list of distinct source layer IDs for compactAlso")
            elif name=="compactBy":
                need(isinstance(v,str) and (not v or any(l["id"]==v for l in f.get("layers",[]))),
                     "Unknown source layer for compactBy")
            elif name in ("compactEnabled","compactTies"):
                need(type(v) is bool,"Expected a boolean "+name)
            elif name=="compactLabels":
                need(v in ("source","index"),"Invalid numbering of visible positions")
            elif name=="compactEvery":
                need(type(v) is int and 1<=v<=10000,"Use an integer interval between 1 and 10000")
            elif name=="breaks":
                need(isinstance(v,list) and all(type(x) is int and x>0 for x in v)
                     and len(set(v))==len(v),"Category breaks should be distinct positive integers")
            elif name=="fixedPitch":
                need(type(v) is bool,"Use a boolean fixedPitch")
            elif name=="categoryOffset":
                need(v is None or (number(v) and v>=0),"Expected a nonnegative category offset")
            elif name=="alignMode":
                need(v in ("off","expand","shift"),"Unknown axis alignment mode")
            elif name=="axisScale":
                need(v in ("linear","log","symlog"),"Unknown axis scale")
            elif name=="majorTicks":
                if v is None:continue
                need(isinstance(v,list) and 0<len(v)<=201,"Expected up to 201 tick values")
                known=set()
                for item in v:
                    value=item
                    if isinstance(item,dict):
                        need(set(item)<={"value","text"} and isinstance(item.get("text",""),str),"Use {value, text} for a custom tick")
                        value=item.get("value")
                    need(number(value) and value not in known,"Invalid or repeated tick value")
                    known.add(value)
            elif name in ("followReverse","reverse","minorGrid","autoFit","autoAngle","grid","side","hide","labels","bold","italic","fitTitle","wideTitle"):
                need(type(v) is bool,f"Expected boolean axis option {name}")
            elif name in ("color","gridColor","labelColor"):
                need(color(v),f"Expected color for {name}")
            elif name in ("font","prefix","suffix","dash"):
                need(isinstance(v,str),f"Expected text for {name}")
            elif name=="placement":
                need(v in (("bottom","top") if key=="x" else ("left","right")),"Invalid axis placement")
            elif name in ("band","across"):
                other="y" if key=="x" else "x"
                need(isinstance(v,str) and (not v or v in names[key if name=="band" else other]),
                     f"Unknown axis band {v}")
            elif name=="numberFormat":
                need(v in ("decimal","scientific","percent"),"Invalid label format")
            elif name in common:
                need(number(v),f"Non-numeric axis option {name}")
                if name=="halo":need(v>=0,"Negative text outline")
                if name=="categoryGap":need(v>=0,"Category gap cannot be negative")
                if name=="categoryPitch":need(v>0,"Category pitch must be positive")
                if name in ("step","size"):need(v>0,"Axis step and size must be positive")
                if name=="logBase":need(1.01<=v<=100,"Choose a logarithm base between 1.01 and 100")
                if name=="logStep":need(type(v) is int and 1<=v<=50,"Expected a positive exponent step")
                if name=="nearStep":need(1e-12<=v<=1e12,"Invalid near-zero tick step")
                if name=="logConstant":need(1e-12<=v<=1e12,"Invalid symmetric log constant")
                if name=="minorCount":need(type(v) is int and 0<=v<=12,"Invalid number of minor ticks")
                if name=="minorOpacity":need(0<=v<=1,"Expected minor opacity in [0,1]")
                if name in ("minorLength","minorWidth"):need(v>=0,"Negative minor tick dimension")
                if name in ("startPad","endPad"):need(0<=v<100,"Invalid axis padding")
                if name in ("tick","thick","gridWidth"):need(v>=0,"Unexpected negative axis width")
                if name=="digits":need(type(v) is int and -1<=v<=9,"Invalid digits")
                if name=="gridOpacity":need(0<=v<=1,"Invalid grid opacity")
        need(style.get("startPad",0)+style.get("endPad",0)<100,"Axis padding leaves no data space")
    reordered=set()
    def validate(key,style,identifier,bounds,labels=None):
        need(isinstance(style,dict),f"Expected style for {identifier}")
        need(not (set(style)-common),f"Unknown style keys for {identifier} {sorted(set(style)-common)}")
        for s in (style,{**style,**edits.get(identifier,{})}):
            style_params(key,s)
            category_order(s,labels,need)
            if s.get("alignMode","off")!="off" or s.get("followReverse"):
                need(bounds and identifier.startswith("axis.") and not f.get(key+"Labels"),
                     "Alignment needs numeric main and secondary axes")
            if s.get("breaks"):
                need(labels and max(s["breaks"])<len(labels),"Breaks must leave at least one remaining category")
            if not bounds:
                need(s.get("axisScale","linear")=="linear" and not s.get("majorTicks"),"A category axis already has fixed tick positions")
            if bounds:
                if s.get("axisScale")=="log":
                    need(s.get("min",bounds[0])>0,"Log scale needs a positive minimum")
                need(s.get("min",bounds[0])<s.get("max",bounds[1]),f"Invalid range for {identifier}")
        order=edits.get(identifier,{}).get("categoryOrder",style.get("categoryOrder"))
        if order and order!=list(range(len(order))):
            reordered.add(identifier)
    opts=f.get("axisStyle",{})
    need(isinstance(opts,dict) and set(opts)<=set("xy"),"Use axisStyle.x or axisStyle.y")
    axes={k:k for k in "xy"}
    for key in "xy":
        validate(key,opts.get(key,{}),"axis"+key,f.get(key+"Range"),f.get("labels") if key=="x" and f.get("type")=="bar" else f.get(key+"Labels"))
    configured=f.get("axes",[])
    added=edits.get("addedAxes",[])
    need(isinstance(configured,list) and isinstance(added,list),"Use an array of named axes")
    unique(configured+added,"axis")
    for item in configured+added:
        identity=item["id"]
        need(identity not in axes,"Reserve x and y for the primary axes")
        side=item.get("side")
        need(side in ("top","right","left","bottom"),f"Missing axis side in {identity}")
        key="x" if side in ("top","bottom") else "y"
        axes[identity]=key
        need(isinstance(item.get("name"),str) and item["name"] and isinstance(item.get("title",""),str),
             "Set an axis name and a text title")
        labels=item.get("labels")
        bounds=item.get("range")
        if labels is None:
            need(valid_range(bounds,3) and bounds[2]>0,f"Invalid range of axis {identity}")
        else:
            need(bounds is None and isinstance(labels,list) and labels and all(isinstance(v,str) for v in labels),
                 "Provide labels or range, not both")
        validate(key,item.get("style",{}),"axis."+identity,bounds,labels)
    sources={key:opts.get(key,{}) for key in "xy" if f.get(key+"Range")}
    sources.update({a["id"]:a.get("style",{}) for a in configured+added if a.get("range")})
    for active in (False, True):
        linked={}
        for token in axes:
            key="axis"+token if token in ("x","y") else "axis."+token
            style={**sources.get(token,{}),**(edits.get(key,{}) if active else {})}
            owner=style.get("syncAxis","")
            if not owner: continue
            need(f.get("type")=="layers" and token in sources and owner in sources
                 and (axes[token]==axes[owner] or style.get("syncCross")) and owner!=token,
                 "Axis sync needs independent numeric axes and syncCross for opposite directions")
            source_key="axis"+owner if owner in ("x","y") else "axis."+owner
            other={**sources[owner],**(edits.get(source_key,{}) if active else {})}
            units={u.strip() for u in (style.get("unit",""),other.get("unit","")) if u.strip()}
            need(len(units)<=1, "Axis units must agree before linking")
            linked[token]=owner
        need(not set(linked).intersection(linked.values()),"Axis sync requires independent sources, not chains")
    def pair(x,y,mode,ratio):
        need(isinstance(x,str) and isinstance(y,str) and x in sources and y in sources
             and axes[x]=="x" and axes[y]=="y","Expected a numeric X and Y axis for the aspect pair")
        need(mode in ("free","units","ratio","box") and number(ratio) and 1e-6<=ratio<=1e6,
             "Invalid local aspect mode or ratio")
    rules=f.get("aspectPairs",[])
    need(isinstance(rules,list),"Use an array for aspectPairs")
    configured_pairs=set()
    for p in rules:
        need(isinstance(p,dict) and set(p)<={"x","y","mode","ratio"},"Unknown aspect pair option")
        x,y=p.get("x"),p.get("y")
        pair(x,y,p.get("mode","units"),p.get("ratio",1))
        need((x,y) not in configured_pairs,"Declare an aspect pair only once")
        configured_pairs.add((x,y))
    for key,setting in edits.items():
        if key.startswith("pair."):
            ids=key.split(".")
            need(len(ids)==3 and isinstance(setting,dict),"Invalid local aspect edit")
            pair(*ids[1:],setting.get("pairMode","free"),setting.get("pairRatio",1))
    region_layers={r.get("layer") for r in f.get("regions",[])+edits.get("addedRegions",[]) if isinstance(r,dict)}
    for layer in f.get("layers",[]):
        for key in "xy":
            if layer["id"] in region_layers:
                axis=edits.get("L."+layer["id"],{}).get(key+"Axis",layer.get(key+"Axis",key))
                need(("axis"+axis if axis in ("x","y") else "axis."+axis) not in reordered,
                     "Use original category order for axes with continuous regions")
            for source in (layer,edits.get("L."+layer["id"],{})):
                k=key+"Axis"
                if k in source:
                    need(axes.get(source[k])==key,
                         f"Unknown or mismatched {k} {source[k]} for layer {layer['id']}")

