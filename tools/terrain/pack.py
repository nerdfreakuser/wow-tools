"""walk grid -> ground/<map>.bin for the site: 8.3-yard cells, area names and named crossings."""
import sys,struct,pickle,csv,gzip,json,re,numpy as np
Z=17066.66667;U=Z/4096;import os;SITE=os.path.normpath(os.path.dirname(os.path.abspath(__file__))+'/../..')+'/';OD=os.environ.get('OD','out');OUT=SITE+'ground/' if OD=='out' else OD+'/'
import fetch as F,lands as LD
AR={}
NM=pickle.load(open('names.pkl','rb'))
WALL=3
def grid(m):
    o=np.load(f'{OD}/{m}.walk.npy')
    from scipy import ndimage as nd
    for v,k in ((3,40),(4,60)):
        l,n=nd.label(o==v,np.ones((3,3)));z=np.bincount(l.ravel());o[(o==v)&(z[l]<k)]=2
    tun=(o==4).reshape(h//2,2,w//2,2).any((1,3)) if (h:=o.shape[0]) and (w:=o.shape[1]) else 0
    o[o==4]=3
    h,w=o.shape;q=o.reshape(h//2,2,w//2,2).transpose(0,2,1,3).reshape(h//2,w//2,4)
    Zf=np.load(f'{OD}/{m}.z.npy')
    nr=(np.load(f'{OD}/{m}.near.npy')==1).reshape(h//2,2,w//2,2).sum((1,3))
    n=(q>0).sum(2);road=(q==3).sum(2);sw=(q==1).sum(2)
    g=np.where((nr>=WALL)&~tun,0,np.where((n>=2)|(road>=1),np.where(road>=1,3,np.where(sw*2>n,1,2)),0)).astype('u1')
    # a height per packed cell; neighbours that differ too much have a cliff (or a bridge deck) between them, so one of them closes
    q=Zf.reshape(h//2,2,w//2,2).transpose(0,2,1,3).reshape(h//2,w//2,4)
    import warnings;warnings.simplefilter('ignore');zc=np.nanmedian(q,2);zc=np.where(g>0,zc,np.nan)
    TOL=2*4.1667*1.05+2.2
    for _ in range(3):
        bad=np.zeros(g.shape,int)
        for ax,sh in((0,1),(0,-1),(1,1),(1,-1)):bad+=np.abs(np.roll(zc,sh,ax)-zc)>TOL
        if not bad.any():break
        kill=np.zeros(g.shape,bool)
        for ax,sh in((0,1),(0,-1),(1,1),(1,-1)):
            v=np.abs(np.roll(zc,sh,ax)-zc)>TOL;gn=np.roll(g,sh,ax);bn=np.roll(bad,sh,ax);kill|=v&((g<gn)|((g==gn)&(bad>=bn)))
        g[kill]=0;zc[kill]=np.nan
    if os.path.exists(f'out/carve_{m}.json'):
        n=0
        for P in json.load(open(f'out/carve_{m}.json')):
            for i,j in P:
                if not g[i//2,j//2]:g[i//2,j//2]=2;n+=1
        print('carved',n)
    g=pieces(o,g,Zf);land=pieces(np.where(o==1,0,o),np.where(g==1,0,g),Zf);return np.where(land>0,land,g)
def pieces(o,g,Zf):
    '''stitch every separate piece of land (the Shadowlands are islands), not only the biggest'''
    from scipy import ndimage as nd
    l,n=nd.label(o>0);z=np.bincount(l.ravel());z[0]=0;big=z.argmax();g=stitch(o,g,Zf);sl=nd.find_objects(l)
    for k in np.where(z>=4000)[0]:
        if k==big:continue
        a,b=[slice(q.start//2*2,(q.stop+1)//2*2) for q in sl[k-1]];c=(slice(a.start//2,a.stop//2),slice(b.start//2,b.stop//2))
        me=l[a,b]==k;mine=me.reshape(me.shape[0]//2,2,-1,2).any((1,3));r=stitch(np.where(me,o[a,b],0),np.where(mine,g[c],0),Zf[a,b]);g[c]=np.where(mine,r,g[c])
    return g
def stitch(o,g,Zf):
    '''shrinking the grid closes some narrow passes and doorways: reopen the ones that are open at full detail'''
    from scipy import ndimage as nd
    import numba as nb
    global FLOOD
    if 'FLOOD' not in globals():
        @nb.njit
        def FLOOD(o,start,Zf):
            h,w=o.shape;prev=np.full(h*w,-2,np.int32);Q=np.empty(h*w,np.int32);n=a=0
            for i in range(h):
                for j in range(w):
                    if start[i>>1,j>>1] and o[i,j]:prev[i*w+j]=-1;Q[n]=i*w+j;n+=1
            while a<n:
                u=Q[a];a+=1;i=u//w;j=u%w
                for di,dj in ((1,0),(-1,0),(0,1),(0,-1)):
                    x=i+di;y=j+dj
                    if 0<=x<h and 0<=y<w and o[x,y] and prev[x*w+y]==-2 and abs(Zf[x,y]-Zf[i,j])<5.9:prev[x*w+y]=u;Q[n]=x*w+y;n+=1
            return prev
    w=o.shape[1];tot=0
    for rnd in range(6):
        l,n=nd.label(g>0);z=np.bincount(l.ravel());z[0]=0;main=l==z.argmax();prev=FLOOD(o,main,Zf)
        ids=[k for k in np.where(z>=60)[0] if k!=z.argmax()]
        reach=prev.reshape(o.shape)>-2;R=reach.reshape(o.shape[0]//2,2,w//2,2).any((1,3));did=0;sl=nd.find_objects(l)
        # only the last closed stretch before each cut-off area
        for k in ids:
            s=sl[k-1];q=np.argwhere((l[s]==k)&R[s])
            if not len(q):continue
            best=None
            for r,c in q[::max(1,len(q)//400)]:
                r+=s[0].start;c+=s[1].start
                u=next((x for x in((r*2+a)*w+c*2+b for a in(0,1) for b in(0,1)) if prev[x]>-2),-1);t=[];y=u
                while y>=0:
                    a,b=y//w//2,y%w//2
                    if not g[a,b]:t.append((a,b))
                    y=prev[y]
                if best is None or len(t)<len(best):best=t
            if best is not None and len(best)<400:
                for a,b in best:g[a,b]=max(2,o[a*2:a*2+2,b*2:b*2+2].max())if o[a*2:a*2+2,b*2:b*2+2].max()!=1 else 1
                did+=1;tot+=len(set(best))
                if z[k]>5000 or len(best)>60:print('reopened: area of',z[k],'cells, by',len(set(best)),'cells')
        if not did:break
    if tot:print('stitched cells',tot)
    return g
# passages known to be open in the game that the models leave a small gap in: map, one side, other side
JOIN=[(1,(2010,-760),(1480,-600)),(1,(-4650,-1834),(-4701,-1849)),(1,(-5386,-2480),(-5376,-2545)),(1,(-1270,170),(-1325,205)),(1,(-1050,-190),(-1060,-240))] # what crosses Undercity's sewers: sewers.py
# Howling Fjord's lifts: foot, top
LIFTS=JOIN[1:5]+[(571,(1694,-5819),(1681,-5823)),(571,(406,-6185),(423,-6181)),(571,(948,-6077),(960,-6065)),(571,(390,-3944),(402,-3956)),(571,(-127,-4677),(-27,-4627))]
JOIN+=LIFTS[4:]
# the Mists continents: Timbermaw Hold's Moonglade door, the gate from Tanaris to Uldum, Dun Algaz, the way out of New Tinkertown
JOIN+=[(100,(-4420,-2662),(-4320,-2662)),(100,(-5321,-45),(-5321,-80)),(101,(-8929,-1965),(-8929,-1905)),(101,(7400,-2196),(7340,-2196))]
# Retail: the great stairs of Dazar'alor, the Central Encampment's ramp in the Emerald Dream
JOIN+=[(200,(-4420,-2662),(-4320,-2662)),(200,(-5321,-45),(-5321,-80)),(201,(-8929,-1965),(-8929,-1905)),(201,(7400,-2196),(7340,-2196))]
JOIN+=[(1642,(-1000,829),(-970,829)),(2548,(-1454,7590),(-1454,7618)),(2444,(2354,2571),(2338,2554))]
def join(m,g):
    import heapq
    y0,x0=np.load(f'out/{m}.npz')['org']
    for mm,a,b in JOIN:
        if mm!=m:continue
        c=lambda p:(int(((32-y0)*128*U-p[0])/U/2),int(((32-x0)*128*U-p[1])/U/2));A,B=c(a),c(b);D={A:0};P={};H=[(0,A)]
        while H:
            d,u=heapq.heappop(H)
            if u==B:break
            if d>D[u]:continue
            for i,j in((1,0),(-1,0),(0,1),(0,-1)):
                v=(u[0]+i,u[1]+j)
                if abs(v[0]-A[0])>120 or abs(v[1]-A[1])>120:continue
                e=d+(1 if g[v] else 40)
                if e<D.get(v,1e9):D[v]=e;P[v]=u;heapq.heappush(H,(e,v))
        n=0;u=B
        while u!=A:
            if not g[u]:g[u]=2;n+=1
            u=P[u]
        print('joined',a,b,'by filling',n,'cells of',D[B]-39*n)
    return g
def main(m):
    global AR;AR={int(r['ID']):r for r in csv.DictReader(open(F.table('area',m),encoding='utf-8'))}
    import os;os.makedirs(OUT,exist_ok=True)
    D=np.load(f'out/{m}.npz');y0,x0=D['org'];g=join(m,grid(m));A=D['A']
    from scipy import ndimage as nd
    g[(g==1)&(nd.distance_transform_edt(g<2)>45)]=0
    l,n=nd.label(g>0);z=np.bincount(l.ravel());g[z[l]<60]=0
    r=np.where(g.any(1))[0];c=np.where(g.any(0))[0];r0,r1=r[0]//4*4,(r[-1]//4+1)*4;c0,c1=c[0]//4*4,(c[-1]//4+1)*4
    g=g[r0:r1,c0:c1];A=A[r0//4:r1//4,c0//4:c1//4];X=(32-y0)*128*U-r0*2*U;Y=(32-x0)*128*U-c0*2*U
    ids=[i for i in np.unique(A) if i in AR];ix={i:k+1 for k,i in enumerate(ids)};areas=[]
    for i in ids:
        a=AR[i];p=a
        while int(p['ParentAreaID']) in AR and p['ParentAreaID']!='0':p=AR[int(p['ParentAreaID'])]
        areas.append([a['AreaName_lang'],p['AreaName_lang'],int(a['ExplorationLevel'])])
    lut=np.zeros(max(int(A.max()),max(ids))+1,'<u2')
    for i,k in ix.items():lut[i]=k
    sp=[]
    for q in pickle.load(open(f'out/{m}.obj','rb'))[0]:
        f=NM.get(q[0],'').split('/')[-1]
        if not re.search('bridge|span|tunnel',f):continue
        x,y=Z-q[4],Z-q[2];sz=max(q[11]-q[8],q[13]-q[10]);k='tunnel' if 'tunnel' in f else 'bridge'
        sp.append(['the Thandol Span' if 'thandol' in f else 'the tunnel' if k=='tunnel' else 'the bridge',k,round(x),round(y),round(sz)])
    for mm,a,b in LIFTS:
        if mm==m:sp.append(['the lift','lift',(a[0]+b[0])//2,(a[1]+b[1])//2,30])
    h,w=g.shape;f=g.ravel();pk=(f[0::4]|f[1::4]<<2|f[2::4]<<4|f[3::4]<<6).astype('u1')
    j=json.dumps(dict(m=LD.game(m),x0=round(float(X),2),y0=round(float(Y),2),cell=2*U,w=w,h=h,areas=areas,spans=sp),ensure_ascii=False,separators=(',',':')).encode()
    b=gzip.compress(struct.pack('<I',len(j))+j+pk.tobytes()+lut[A].tobytes(),9,mtime=0);open(f'{OUT}{m}.bin','wb').write(b)
    print(m,'grid',g.shape,'cells',np.bincount(f,minlength=4),'areas',len(areas),'spans',len(sp),'KB',len(b)//1024)
if __name__=='__main__':
    for m in map(int,sys.argv[1:]):main(m)
