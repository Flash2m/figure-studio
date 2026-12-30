"""Relationships between reusable objects, including overrides saved by the editor."""
def check_links(f,need,safe_style):
    specs={s["id"]:s for s in f["layers"]}
    from functools import lru_cache
    @lru_cache(maxsize=None)
    def valid_column(token,key):
        return any(isinstance(r.get(key),(str,int,float)) for r in f["data"][specs[token]["data"]])
    def column(token,key):
        return isinstance(key,str) and bool(key) and valid_column(token,key)
    for layer in specs.values():
        need(isinstance(layer.get("data"),str) and layer["data"] in f["data"] and isinstance(layer.get("encode"),dict),
             "Each layer needs an existing data table and field bindings")
    for edits in ({},f.get("edits",{})):
        parents={}
        for key,l in specs.items():
            cfg=l.get("ownership",{})
            need(isinstance(cfg,dict) and set(cfg)<={"layer","key","match","other","policy"},"Unknown ownership option")
            safe_style(cfg)
            v=edits.get("L."+key,{})
            source=v.get("ownerLayer",cfg.get("layer",""))
            layout=l.get("layout",{})
            parents[key]=[i for i in [layout.get("nodes"),layout.get("toNodes")] if i]
            split=v.get("fragmentBy",l.get("style",{}).get("fragmentBy",""))
            if split:need(column(key,split),f"Unknown fragment key {key}.{split}")
            if l.get("mark")=="path" and not layout:
                style={**l.get("style",{}),**edits.get("K.path",{}),**v}
                for row in f["data"][l["data"]]:
                    item={**style,**edits.get("M."+key+"."+row["id"],{})}
                    if item.get("vertexHide")=="whole" and item.get("vertexLayer"):
                        token=item["vertexLayer"]
                        need(isinstance(token,str) and token in specs,"Choose a path vertex source")
                        if token not in parents[key]: parents[key].append(token)
                    split=item.get("fragmentBy")
                    if split:need(column(key,split),f"Unknown fragment key {key}.{split}")
            if not source:continue
            need(isinstance(source,str) and source in specs,f"Unknown owner layer {source}")
            need(column(source,v.get("ownerKey",cfg.get("key","id"))) and
                 column(key,v.get("ownerMatch",cfg.get("match","id"))),f"Unknown owner identity field in {key}")
            other=v.get("ownerOther",cfg.get("other",""))
            need(not other or column(key,other),f"Unknown second owner field in {key}")
            need(v.get("ownerPolicy",cfg.get("policy","any")) in ("any","all"),"Unknown visibility policy")
            parents[key].append(source)
        seen=set()
        def visit(token,path):
            if token in seen:return
            need(token not in path,"Circular visibility relationship")
            for source in parents.get(token,[]):visit(source,path|{token})
            seen.add(token)
        for token in specs:visit(token,set())

def check_populations(f,need,safe_style,number):
    specs={s["id"]:s for s in f["layers"]}
    tables=f["data"]
    edits=f.get("edits",{})
    regions={r["id"]:r["layer"] for r in f.get("regions",[])+edits.get("addedRegions",[])}
    def population(source,scope,window):
        need(isinstance(source,str) and source in specs and scope in ("all","visible","region"),"Invalid population source or scope")
        need(isinstance(window,str) and (not window or window in regions and specs[regions[window]]["data"]==specs[source]["data"]),
             "Selected population must use a region from the same table")
    stats=f.get("legendStats",{})
    need(isinstance(stats,dict) and set(stats)<={"countLayer","countScope","countFrom","countRegion","countFormat","countReplace","countJoin","countDigits"},
         "Unknown legend count option")
    safe_style(stats)
    for v in (stats,{**stats,**edits.get("legend",{})}):
        need(isinstance(v.get("countFrom",""),str) and (not v.get("countFrom") or v["countFrom"] in tables),"Unknown legend population link")
        if v.get("countLayer"):
            source=v["countLayer"]
            population(source,v.get("countScope","all"),v.get("countRegion",""))
            need(specs[source]["encode"].get("group"),"Choose a grouped layer to count legend rows")
        need(v.get("countFormat","count") in ("count","ratio","percent") and type(v.get("countDigits",1)) is int
             and 0<=v.get("countDigits",1)<=6 and type(v.get("countReplace",False)) is bool and isinstance(v.get("countJoin",""),str),
             "Invalid legend count formatting")
    rules=f.get("aggregates",{})
    need(isinstance(rules,dict) and set(rules)<=set(tables),"Choose an existing summary table")
    safe_style(rules)
    for table in set(rules)|{k[2:] for k in edits if k.startswith("A.")}:
        need(table in tables and isinstance(rules.get(table,{}),dict),"Unknown summary target")
        cfg=rules.get(table,{})
        for v in (cfg,{**cfg,**edits.get("A."+table,{})}):
            need(set(v)<={"enabled","source","scope","scopeFrom","window","match","key","other","targetKey","low","high","closure","op","measure","out","raw","scale","divisor","digits"},
                 "Unknown summary option")
            need(type(v.get("enabled",False)) is bool and v.get("match","key") in ("all","key","range")
                 and v.get("closure","left") in ("left","right") and v.get("scale","linear") in ("linear","sqrt")
                 and type(v.get("digits",-1)) is int and -1<=v.get("digits",-1)<=10
                 and number(v.get("divisor",1)) and 1e-12<=v.get("divisor",1)<=1e12,
                 "Invalid aggregation or output scaling")
            need(v.get("op","count") in ("count","distinct","percent","mean","median","sum","valid","max","min","q1","q3","sd"),"Unknown statistic")
            for key in ("source","scope","window","key","other","targetKey","low","high","measure","out","raw"):
                need(isinstance(v.get(key,""),str),"Expected a field name for "+key)
            ref=v.get("scopeFrom","")
            need(isinstance(ref,str) and (not ref or ref!=table and ref in tables),"Unknown or circular summary population")
            if not v.get("enabled") and not v.get("source"):continue
            source=v.get("source")
            population(source,v.get("scope","all"),v.get("window",""))
            need(table!=specs[source]["data"],"Keep source and result tables distinct")
            need(all(v.get(k) not in ("id","__proto__","constructor","prototype") for k in ("out","raw")),
                 "Result fields cannot replace the record ID")
