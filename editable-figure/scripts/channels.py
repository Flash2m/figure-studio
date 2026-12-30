"""Shared mark capabilities. Configuration and UI overrides use the same validation."""
LIMITS={"radius":(0,None),"thick":(0,None),"opacity":(0,1),"size":(.01,None),
        "length":(0,None),"angle":(None,None)}
MARKS={"color":None,"radius":{"point"},"thick":{"point","rect","path","rule"},"opacity":None,
       "size":{"text"},"length":{"rule"},"angle":{"text","rule","rect","point"}}

def check_channels(f,layer,rows,need,number,color,valid_range,check_stops):
    mapping=layer["encode"]
    key,mark=layer["id"],layer["mark"]
    edits=f.get("edits",{}).get("L."+key,{})
    custom=edits.get("channels",{})
    need(isinstance(custom,dict) and not set(custom)-MARKS.keys(),f"Unknown custom encoding in {key}")
    need(set(mapping)<={"x","y","x2","y2","weights","weights2","points","vertexIds","group","text","name","bundle",*MARKS},
         f"Unknown channel in {key}")
    for ch,cap in MARKS.items():
        if ch not in mapping and ch not in custom:continue
        need(cap is None or mark in cap,f"Cannot map {ch} on {mark}")
        specs=[(mapping[ch],{})] if ch in mapping else []
        specs.append((custom.get(ch,mapping.get(ch)),edits))
        for s,e in specs:
            need(isinstance(s,dict) and valid_range(s.get("domain"),2), f"Invalid {ch} domain in {key}")
            span=s.get("range")
            field=s.get("field")
            need(isinstance(field,str) and field and all(number(r.get(field)) for r in rows),
                 f"Missing numeric {ch} field {field} in {key}")
            need(isinstance(span,list) and len(span)==2,"Expected two encoding endpoints")
            need(isinstance(s.get("title",""),str),"Expected a text guide title")
            need(type(s.get("enabled",True)) is bool and type(s.get("guide",True)) is bool,
                 f"Invalid enabled or guide setting in {key}")
            def option(suffix,name,default):
                return e.get(ch+suffix,s.get(name,default))
            domain=[e.get(ch+"Min",s["domain"][0]),e.get(ch+"Max",s["domain"][1])]
            output=[e.get(ch+"Lo",span[0]),e.get(ch+"Hi",span[1])]
            need(valid_range(domain,2),f"Invalid edited domain for {key}.{ch}")
            need(type(option("On","enabled",True)) is bool,"Expected a toggle")
            if ch=="color":
                need(all(map(color,output)),"Expected two colors")
                check_stops(e.get("colorStops",s.get("stops",[])),*domain,need)
                need(not {"gain","mode","reverse"} & set(s),"Use color stops or swap the endpoint colors")
            else:
                low,high=LIMITS[ch]
                need(valid_range(output,2) and (low is None or output[0]>=low) and
                     (high is None or output[1]<=high),f"Invalid range for {key}.{ch}")
                mode=option("Mode","mode","area" if ch=="radius" else "linear")
                gain=option("Gain","gain",100)
                need(mode in ("linear","sqrt","log") or (mode=="area" and ch=="radius"),
                     f"Invalid mode for {ch}")
                need(mode!="log" or domain[0]>0,"Log scale requires a positive domain")
                need(number(gain) and 0<gain<=500,f"Expected a positive gain up to 500% in {key}")
                need(type(option("Reverse","reverse",False)) is bool,"Expected a boolean reverse")

