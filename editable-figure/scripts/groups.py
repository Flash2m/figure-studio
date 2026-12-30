"""Check layer group ancestry and cross-layer selections."""
import re

def check_groups(f,need):
    edits=f.get("edits",{})
    groups=f.get("groups",[])
    for state in ({},edits):
        tree={}
        for item in groups:
            key=item["id"]
            style={**item,**state.get("g."+key,{})}
            tree[key]=style.get("parent","")
            need(isinstance(tree[key],str),f"Invalid parent of {key}")
            for k in ("cascade","inheritVisibility","inheritOpacity","carryHide"):
                need(type(style.get(k,True)) is bool,f"Expected a boolean for {key}.{k}")
        for key in tree:
            seen=set()
            current=key
            while current:
                need(current in tree,f"Missing parent {current}")
                need(current not in seen,f"Group cycle at {current}")
                seen.add(current)
                current=tree[current]

def check_bundles(f,need):
    def ident(s):
        return (isinstance(s,str) and re.fullmatch(r"[a-zA-Z0-9_-]{1,80}",s)
                and s not in ("__proto__","constructor","prototype"))
    edits=f.get("edits",{})
    configured=f.get("bundles",[])
    added=edits.get("addedBundles",[])
    need(isinstance(configured,list) and isinstance(added,list),"Expected a bundle list")
    unique=set()
    known=set()
    live={r["id"] for r in f.get("shapes",[])+edits.get("additions",[])}
    dynamic=set()
    for l in f.get("layers",[]):
        binding=l["encode"].get("bundle")
        if binding is not None:need(ident(binding),"Invalid bundle field")
        rows=f["data"][l["data"]]
        if any(t.get("target",t["source"])==l["data"] for t in f.get("transforms",[])):
            dynamic.add(l["id"])
        if not binding and not configured and not added and not any(k.startswith("B.") for k in edits):
            continue
        if binding:need(any(binding in row for row in rows),f"Missing bundle field {binding}")
        for row in rows:
            live.add("M."+l["id"]+"."+row["id"])
            tag=row.get(binding)
            if tag is None or tag=="":continue
            need(ident(tag),f"Invalid bundle id for {l['id']}/{row['id']}")
            known.add(tag)
    def members(seq):
        need(isinstance(seq,list) and all(isinstance(k,str) for k in seq)
             and len(seq)==len(set(seq)),"Bundle members must be a list of distinct IDs")
        for key in seq:
            parts=key.split(".")
            if len(parts)==3 and parts[0]=="M" and parts[1] in dynamic and ident(parts[2]):
                continue
            need(key in live,f"Unknown bundle member {key}")
    for b in configured+added:
        token=b["id"]
        need(ident(token) and token not in unique,"Invalid or duplicate bundle ID")
        need(isinstance(b.get("name"),str) and b["name"].strip(),"Missing bundle name")
        need(type(b.get("syncHide",False)) is bool,"Use boolean syncHide")
        need(token in known or "members" in b,"Bundle has no field or member references")
        members(b.get("members",[]))
        known.add(token)
        unique.add(token)
    for key,v in edits.items():
        if not key.startswith("B."):continue
        need(key[2:] in known,"Edits for unknown bundle")
        if "members" in v:members(v["members"])
        for k in ("tint","hide","syncHide","paintText","paintValues","paintLine","paintFill"):
            need(type(v.get(k,False)) is bool,"Expected boolean bundle option")
        need(v.get("paintEdge","off") in ("off","mapped","all"),"Invalid bundle edge target")
        if "paintWidth" in v:
            need(type(v["paintWidth"]) in (int,float) and 0<=v["paintWidth"]<=20,"Invalid bundle edge width")
        if "opacity" in v:need(type(v["opacity"]) in (int,float) and 0<=v["opacity"]<=1,"Invalid bundle opacity")

