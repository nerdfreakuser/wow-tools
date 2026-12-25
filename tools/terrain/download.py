"""download.py <map>... : lands the installed game doesn't have, through net.py. Tiles first, then the buildings standing on them.
Slow on purpose (one request at a time). Can be stopped and started again."""
import sys,time,struct,pickle,re,net,fetch as F
F.get=lambda i,ver=None:net.get(i,own=False)
_,_,_,NM=pickle.load(open('use.pkl','rb'))
FLOORS=re.compile('bridge|platform|ramp|stair|dock|plank|walkway|elevator|lift|floor|deck|pier|scaffold|path|disc|disk|span')
for m in map(int,sys.argv[1:]):
    net.use(m);T=F.tiles(m);t=time.time();n=0;wm=set();mm=set()
    for i,f in enumerate(T.values()):
        r=F.get(f[0])
        if r and (m==530 or F.has_land(r)):
            o=F.get(f[1]) or b'';F.get(f[3]);n+=1
            for u,p,k in F.chunks(o):
                if u=='MODF':wm|={struct.unpack_from('<I',o,p+j*64)[0] for j in range(k//64)}
                if u=='MDDF':mm|={struct.unpack_from('<I',o,p+j*36)[0] for j in range(k//36)}
        if i%50==49:print(m,i+1,'/',len(T),'land',n,int(time.time()-t),'s',net.stat,round(net.gap,2),flush=True)
    mm={i for i in mm if FLOORS.search(NM.get(i,'x').split('/')[-1])};print(m,'buildings',len(wm),'models with floors',len(mm),flush=True)
    for i in mm:net.get(i)
    g=0
    for j,i in enumerate(wm):
        b=net.get(i)
        for u,p,k in F.chunks(b or b''):
            if u=='GFID':
                for q in set(struct.unpack_from(f'<{k//4}I',b,p)[:struct.unpack_from('<I',b,[p2 for a,p2,_ in F.chunks(b) if a=='MOHD'][0]+4)[0]]):net.get(q);g+=1
        if j%50==49:print(m,'buildings',j+1,'/',len(wm),'parts',g,int(time.time()-t),'s',net.stat,round(net.gap,2),flush=True)
    print('done',m,int(time.time()-t),'s',net.stat,flush=True)
