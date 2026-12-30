"""Deterministic synthetic examples for an offline editor. No user data."""
import math, random, statistics, itertools
from statistics import mean, stdev

def permutation(a,b):
    merged=a+b
    observed=abs(mean(a)-mean(b))
    n=len(a)
    hits=sum(abs((2*sum(x)-sum(merged))/n)>=observed-1e-9 for x in itertools.combinations(merged,n))
    return hits/math.comb(2*n,n)

def demos():
    rng=random.Random(406)
    names=["Vehicle","Low dose","High dose"]
    col=["#536dd6","#21a994","#ef865d"]
    groups=[dict(id=k,name=n,color=c) for k,n,c in zip(["vehicle","low","high"],names,col)]
    def fig(kind,name,title,note,**kwargs):
        return dict(type=kind,name=name,title=title,subtitle=note,synthetic=True,**kwargs)
    bars=[]
    for g,vals in zip(groups,[[39,47,55],[49,64,73],[60,78,94]]):
        bars.append(dict(**g,values=[[round(rng.gauss(v,4.6),1) for _ in range(7)] for v in vals]))
    tests=[]
    for i in range(3):
        p=permutation(bars[0]["values"][i],bars[2]["values"][i])
        tests.append(dict(i=i,a=0,b=2,label="***" if p<.001 else "**" if p<.01 else "*" if p<.05 else "ns",p=p))
    bar=fig("bar","分组柱状图","Cell proliferation","Mean ± SD   ·   7 observations per group",
            xTitle="Time after treatment",yTitle="Relative proliferation (%)",labels=["24 h","48 h","72 h"],
            groups=bars,tests=tests,source="模拟观测。每组 7 个点，柱高为均值，误差线为样本标准差。各时间点对第一与第三组做双侧精确置换检验，未校正多重比较。* P < 0.05，** P < 0.01，*** P < 0.001。",yRange=[0,120,20])
    lines=[]
    for g,ys in zip(groups,[[5,15,24,28,31,30,26,22,21],[6,24,42,54,61,59,55,47,46],[5,32,55,76,85,89,84,78,75]]):
        pts=[]
        for j,v in enumerate(ys):
            z=[rng.gauss(v,4 if j==0 else 9) for _ in range(12)]
            m=mean(z); w=2.200985*stdev(z)/math.sqrt(len(z))
            pts.append([j*3,round(m,2),round(m-w,2),round(m+w,2)])
        lines.append(dict(**g,values=pts))
    line=fig("line","多组折线图","Response kinetics","Mean and 95% confidence interval   ·   12 observations per time point",
             groups=lines,xTitle="Time (h)",yTitle="Response (a.u.)",xRange=[0,24,3],yRange=[0,100,20],
             source="模拟各时间点 12 次独立观测。带状区域为均值的逐点 95% t 置信区间，df = 11。存储均值、上下限，显示精度为两位小数。")
    clouds=[]
    for j,(name,c,x,y,a,b,theta,bend,n) in enumerate([
        ("T cells","#536dd6",-5,3,2.0,1.25,-.68, .35,1550),
        ("B cells","#e78151",1.2,4.9,1.65,1,.14,-.29,1050),
        ("NK cells","#8c60c8",-6.4,-1.3,1.36,.88,.72,.42,780),
        ("Monocytes","#119f8d",3.7,-1.3,2.2,1.34,.88,-.28,1690),
        ("DCs","#cf5984",-1.4,-4.25,1.65,.94,-.34,.35,800),
        ("Platelets","#c79d25",7.2,4.75,.94,.79,-.65,.4,530)]):
        pts=[]
        while len(pts)<n:
            u,v=rng.gauss(0,.96),rng.gauss(0,1)
            if u*u+v*v>4.9: continue
            du=a*u; dv=b*(v*.78+bend*(u*u-.72)+.25*math.sin(u*3+j))
            pts.append([round(x+du*math.cos(theta)-dv*math.sin(theta),3),round(y+du*math.sin(theta)+dv*math.cos(theta),3)])
        clouds.append(dict(id="c"+str(j),name=name,color=c,values=pts,anchor=[x,y]))
    umap=fig("umap","UMAP 散点图","Immune cell landscape","6,400 points   ·   Synthetic embedding",
        groups=clouds,xTitle="UMAP 1",yTitle="UMAP 2",xRange=[-11,11,5],yRange=[-8,9,4],
        source="6,400 个合成二维坐标，模拟 UMAP 版式，仅供调图。未执行降维或细胞鉴定。")
    rows="CD3D IL7R LTB NKG7 GNLY GZMB CD79A MS4A1 CD74 LYZ S100A8 FCN1 HLA-DRA FCER1A CST3".split()
    values=[]
    for r in range(len(rows)):
        z=[rng.gauss(2.5 if r//3==k//3 else -.2,.84) for k in range(15)]
        values.append([round((q-mean(z))/stdev(z),2) for q in z])
    heat=fig("heat","表达热图","Marker expression","Row-standardized expression   ·   15 markers × 15 samples",
        rows=rows,cols=["S%02d"%(i+1) for i in range(15)],values=values,groups=[dict(id=g["id"],name=g["name"],color=g["color"],count=3) for g in [clouds[i] for i in [0,2,1,3,4]]],
        source="合成矩阵。每行用样本标准差做 Z 标准化，保留两位小数。颜色图例默认在 ±2.5 截断，原数值保留。")
    # Each drawing element is independent, with editable local coordinates.
    shapes=[]
    def shape(kind,name,x,y,c,**kw):
        shapes.append(dict(id="v"+str(len(shapes)),kind=kind,name=name,x=x,y=y,color=c,**kw))
    def label(name,x,y,c="#273653",size=18):
        shape("text",name,x,y,c,text=name,size=size)
    def arrow(name,x,y,x2,y2,c="#53617d"):
        shape("arrow",name,x,y,c,w=x2-x,h=y2-y,thick=2.4)
    def pill(name,x,y,w,h,c,edge):
        shape("rect",name,x,y,c,w=w,h=h,r=h/2,stroke=edge,thick=1.6)
    # Horizontal workflow. An exploded, editable cell illustration.
    for i,(x,n) in enumerate([(167,"Stimulation"),(443,"Signaling"),(711,"Transcription")]):
        pill("Stage "+str(i+1),x-84,468,168,38,["#e8edff","#dff6f0","#fcebe4"][i],"none")
        label(n,x,493,["#3957b3","#087e6d","#b54e2a"][i],17)
    for i in range(12):
        x=62+i*19
        shape("lipid","Phospholipid "+str(i+1),x,290,"#74a1d5",w=15,h=44,stroke="#95b5d9",thick=2.6)
    for i in [-1,1]:
        shape("path","Receptor",166+i*4,222,"#566fd5",points=[[0,26],[24*i,0],[40*i,17],[19*i,39],[19*i,134],[0,134]],stroke="#3b53b7",thick=1.8,closed=True)
    shape("path","Ligand",166,183,"#f4a363",points=[[-32,-7],[-12,-22],[12,-22],[32,-7],[0,26]],stroke="#dc7b3d",thick=2,closed=True)
    label("Ligand",166,141);label("Receptor",166,399)
    arrow("Binding",166,212,166,236)
    arrow("Signal",213,254,345,229)
    for i,(x,y,n) in enumerate([(404,216,"Kinase"),(481,358,"Effector")]):
        shape("ellipse",n+" body",x-54,y-37,"#c5ede6",w=108,h=74,stroke="#139787",thick=2.3)
        label(n,x,y+6,"#096b62",17)
        shape("ellipse","Phosphate",x+22,y-49,"#fad779",w=29,h=29,stroke="#dba82d",thick=1.6)
        label("P",x+36.5,y-29,"#754e0f",15)
    arrow("Activation",426,261,456,312)
    arrow("Translocation",543,341,613,308)
    shape("ellipse","Nuclear membrane",620,184,"#fdf1eb",w=208,h=215,stroke="#dd8766",thick=2.4)
    shape("ellipse","Nuclear envelope",627,191,"none",w=194,h=201,stroke="#efb499",thick=1.4)
    label("Nucleus",724,164)
    shape("helix","DNA",651,285,"#d66a46",w=146,h=44,stroke="#586fcc",thick=3)
    pill("Transcription factor",684,233,80,36,"#f5b598","#e59a7b")
    label("TF",724,257,"#743321",16)
    label("DNA",724,360,"#96533f",16)
    vector=fig("vector","矢量机制示意图","Signal transduction","From ligand binding to gene regulation",
        shapes=shapes,source="原创分层矢量示意图。通用概念示例，不表示特定实验结果。可移动、缩放、改色、调整箭头及多边形节点。")
    return {"version":1,"name":"Figure Studio  ·  示例图集","figures":[bar,line,umap,heat,vector]}

if __name__=="__main__":
    import json
    print(json.dumps(demos(),ensure_ascii=False))
