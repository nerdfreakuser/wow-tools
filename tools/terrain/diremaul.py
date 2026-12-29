"""Dire Maul has halls, a courtyard and a pit at different heights, which a flat grid mixes up. This walks the building floor by floor in the
full-detail grid, from the steps outside to each door, and keeps only the floors those walks use. Run after roads.py:  diremaul.py 1 101 201"""
import sys,struct,gzip,json,heapq,numpy as np
from pack import U,OUT
STEPS=(-4433,1331,126);DOORS={'East':(-3760,935,161),'East, south hall':(-3984,772,161),'West':(-3823,1250,161),'North':(-3520,1090,161)}
inside=lambda x,y:(-4072<x<-3430 or -4280<x<=-4072 and 1080<y<1370 or -4420<x<=-4280 and 1260<y<1400) and 700<y<1400      # the part of the grid this replaces
def fix(m):
    D=np.load(f'out/{m}.npz');y0,x0=D['org'];X0=(32-y0)*128*U;Y0=(32-x0)*128*U;a,b=int((X0+3400)/U),int((X0+4520)/U);c,e=int((Y0-1480)/U),int((Y0-570)/U)
    get=lambda k:np.array(D[k][a:b,c:e]);mm=lambda k:np.array(np.load(f'out/{m}.{k}.npy',mmap_mode='r')[a:b,c:e]);H=get('H').astype(float);bad=get('HO')|(get('W')>H+1.4)|((get('S')>1)&(get('R')<.35));WL=mm('wl')
    Z=np.concatenate([np.where(bad,np.nan,H)[...,None],mm('floor').astype(float)],2);n,w,K=Z.shape;pos=lambda u:(X0-(u[0]+a+.5)*U,Y0-(u[1]+c+.5)*U)
    def wall(i,j,x,y,h):
        v=int(WL[i,min(j,y),0]) if i==x else int(WL[min(i,x),j,1]);return any(v>>(int(np.ceil((h+o)/2))%64)&1 for o in(.5,2.0))
    def near(u):
        i,j,k=u;h=Z[u];r=[]
        for di,dj in((1,0),(-1,0),(0,1),(0,-1)):
            x,y=i+di,j+dj
            if 0<=x<n and 0<=y<w and not wall(i,j,x,y,h):r+=[((x,y,q),abs(Z[x,y,q]-h)) for q in range(K) if abs(Z[x,y,q]-h)<=3.2]
        return r
    def spot(x,y,h,among=None):
        i,j=int((X0-x)/U)-a,int((Y0-y)/U)-c;l=[(p,q,k) for p in range(max(0,i-5),i+6) for q in range(max(0,j-5),j+6) for k in range(K) if Z[p,q,k]==Z[p,q,k] and abs(Z[p,q,k]-h)<5 and (among is None or (p,q,k) in among)]
        return min(l,key=lambda u:np.hypot(u[0]-i,u[1]-j))
    st=spot(*STEPS);adj={};Q=[st];seen={st}
    while Q:
        u=Q.pop();adj[u]=near(u)
        for v,_ in adj[u]:
            if v not in seen:seen.add(v);Q.append(v)
    room={u:0 for u in adj if len({v[:2] for v,_ in adj[u]})<4};F=list(room)       # steps to the nearest wall or edge
    for r in range(1,6):
        G=[]
        for u in F:
            for v,_ in adj[u]:
                if v not in room:room[v]=r;G.append(v)
        F=G
    cost={st:0};P={};Q=[(0,st)]
    while Q:
        f,u=heapq.heappop(Q)
        if f>cost[u]:continue
        for v,dh in adj[u]:
            t=f+1+[2.5,1.2,.5,.2,.1,0][room.get(v,5)]+dh*.4
            if t<cost.get(v,1e9):cost[v]=t;P[v]=u;heapq.heappush(Q,(t,v))
    keep=set();line=set()
    for name,(x,y,h) in DOORS.items():
        u=spot(x,y,h,adj);l=[u]
        while l[-1] in P:l.append(P[l[-1]])
        print(m,name,'door gap',round(np.hypot(pos(u)[0]-x,pos(u)[1]-y)),'yards',round(len(l)*U),'heights',[round(Z[q]) for q in l[::-1][::25]]);line|=set(l);F=set(l)
        for _ in range(3):F|={v for u in F for v,_ in adj[u]}
        keep|={u for u in F if room.get(u,5)>0}
    B=gzip.decompress(open(f'{OUT}{m}.bin','rb').read());k=struct.unpack('<I',B[:4])[0];J=json.loads(B[4:4+k]);W,Hh,C=J['w'],J['h'],J['cell'];q=np.frombuffer(B[4+k:4+k+W*Hh//4],'u1');g=np.zeros(W*Hh,'u1')
    for s in range(4):g[s::4]=q>>(2*s)&3
    g=g.reshape(Hh,W);cell=lambda u:(int((J['x0']-pos(u)[0])/C),int((J['y0']-pos(u)[1])/C));K1={cell(u) for u in keep};K2={cell(u) for u in line}
    for r in range(int((J['x0']+3430)/C),int((J['x0']+4420)/C)+1):
        for s in range(int((J['y0']-1400)/C),int((J['y0']-700)/C)+1):
            if inside(J['x0']-(r+.5)*C,J['y0']-(s+.5)*C):g[r,s]=3 if (r,s) in K2 else 2 if (r,s) in K1 else 0
    for r,s in K2:g[r,s]=3
    f=g.ravel();pk=(f[0::4]|f[1::4]<<2|f[2::4]<<4|f[3::4]<<6).astype('u1');open(f'{OUT}{m}.bin','wb').write(gzip.compress(B[:4+k]+pk.tobytes()+B[4+k+W*Hh//4:],9,mtime=0))
if __name__=='__main__':
    for m in map(int,sys.argv[1:]):fix(m)
