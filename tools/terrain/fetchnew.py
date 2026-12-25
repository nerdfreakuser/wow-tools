"""fetchnew.py <land>... : download the terrain of the lands read from Blizzard's servers (lands.NEW): tiles, then buildings, walkable models and ground textures. Can be stopped and started again."""
import sys,time,struct,pickle,re,lands as L,fetch as F
NM=pickle.load(open('names.pkl','rb'))
FLOORS=re.compile('bridge|platform|ramp|stair|dock|plank|walkway|elevator|lift|floor|deck|pier|scaffold|path|disc|disk|span')
def bumpy(b):
    lo,hi=1e9,-1e9
    for t,o,n in F.chunks(b):
        if t=='MCNK':
            z=struct.unpack_from('<f',b,o+0x70)[0]
            for u,q,k in F.chunks(b,o+128,o+n):
                if u=='MCVT':h=struct.unpack_from('<145f',b,q);lo=min(lo,min(h)+z);hi=max(hi,max(h)+z)
    return hi-lo>4
for m in map(int,sys.argv[1:]):
    C=L.cdn(m);F.get=C.get;t=time.time();T=F.tiles(m);C.many([f[0] for f in T.values()]);sea=m in(200,201)
    G=[]
    for f in T.values():
        r=C.get(f[0])
        if r and (F.has_land(r) if sea else bumpy(r)):G.append(f)
    C.many([f[k] for f in G for k in(1,3)]);wm=set();mm=set();tx=set()
    for f in G:
        o=C.get(f[1]) or b''
        for u,p,k in F.chunks(o):
            if u=='MODF':wm|={struct.unpack_from('<I',o,p+j*64)[0] for j in range(k//64)}
            if u=='MDDF':mm|={struct.unpack_from('<I',o,p+j*36)[0] for j in range(k//36)}
        o=C.get(f[3]) or b''
        for u,p,k in F.chunks(o):
            if u=='MDID':tx|=set(struct.unpack_from(f'<{k//4}I',o,p))
    mm={i for i in mm if FLOORS.search(NM.get(i,'x').split('/')[-1])};C.many(list(wm|mm|tx));g=set()
    for i in wm:
        b=C.get(i) or b'';ids=();n=0
        for u,p,k in F.chunks(b):
            if u=='MOHD':n=struct.unpack_from('<I',b,p+4)[0]
            if u=='GFID':ids=struct.unpack_from(f'<{k//4}I',b,p)
        g|=set(ids[:n])
    C.many(list(g));print('done',m,'tiles',len(T),'with ground',len(G),'buildings',len(wm),'parts',len(g),'floors',len(mm),'textures',len(tx),round(time.time()-t),'s',flush=True)
