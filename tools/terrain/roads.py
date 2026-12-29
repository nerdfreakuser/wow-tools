"""Two repairs to ground/<map>.bin, from the full-detail grid. Run twice after pack.py and sewers.py (the second pass joins roads the first one lengthened), then diremaul.py:  roads.py 0 1 100 101 200 201
1. Roads with gaps in them: short stretches that pack.py dropped, bridges it stored as rough ground, and narrow passes that were lost when the grid was halved.
   Where two stretches of road nearly meet and full detail joins them, that way becomes road.
2. A last section with one bit per cell for steep ground, so a path goes round a hillside instead of over it (see STEEP in paths.js)."""
import sys,struct,gzip,json,heapq,numpy as np
from scipy import ndimage as nd
from pack import U,OUT
E8=np.ones((3,3))
def way(ok,cost,a,b):
    '''cheapest way over a small grid, four directions, as cells; None if there is none. a and b: a cell, or a set of them'''
    a,b=[{q} if isinstance(q,tuple) else q for q in(a,b)];h,w=ok.shape;D={q:0 for q in a};P={};Q=[(0,q) for q in a];heapq.heapify(Q)
    while Q:
        f,u=heapq.heappop(Q)
        if u in b:
            l=[u]
            while l[-1] in P:l.append(P[l[-1]])
            return l[::-1]
        if f>D[u]:continue
        for d in((1,0),(-1,0),(0,1),(0,-1)):
            v=(u[0]+d[0],u[1]+d[1])
            if 0<=v[0]<h and 0<=v[1]<w and ok[v]:
                c=cost(u,v)
                if c is not None and f+c<D.get(v,1e9):D[v]=f+c;P[v]=u;heapq.heappush(Q,(f+c,v))
def fix(m):
    D=np.load(f'out/{m}.npz');y0,x0=D['org'];X0=(32-y0)*128*U;Y0=(32-x0)*128*U;o=np.load(f'out/{m}.walk.npy');Z=np.load(f'out/{m}.z.npy')
    b=gzip.decompress(open(f'{OUT}{m}.bin','rb').read());n=struct.unpack('<I',b[:4])[0];J=json.loads(b[4:4+n]);w,h,C=J['w'],J['h'],J['cell'];e=4+n+w*h//4;ar=b[e:e+(w//4)*(h//4)*2]
    q=np.frombuffer(b[4+n:e],'u1');g=np.zeros(w*h,'u1')
    for k in range(4):g[k::4]=q>>(2*k)&3
    g=g.reshape(h,w);k0,k1=round((X0-J['x0'])/U),round((Y0-J['y0'])/U);o=o[k0:k0+2*h,k1:k1+2*w];Z=Z[k0:k0+2*h,k1:k1+2*w];assert o.shape==(2*h,2*w),(o.shape,h,w)
    # short stretches of road that pack.py left out as specks, if they lie within 100 yards of a real road
    l,k=nd.label(o==3,E8);sz=np.bincount(l.ravel());sz[0]=0;near=nd.distance_transform_edt(g!=3)<=12;raw=((sz[l]>=12)&(o==3)).reshape(h,2,w,2).sum((1,3))>=1;add=(g==2)&raw&near;g[add]=3
    # where to look: every named crossing, and every pair of roads whose ends come within 100 yards
    at=[(int((J['x0']-s[2])/C),int((J['y0']-s[3])/C),int(s[4]/C/2)+8) for s in J['spans']]
    L,N=nd.label(g==3,E8);size=np.bincount(L.ravel());sl=nd.find_objects(L)
    for i in range(1,N+1):
        if size[i]<8:continue
        a,c=sl[i-1];r0,c0=max(0,a.start-12),max(0,c.start-12);W=L[r0:a.stop+12,c0:c.stop+12];d,ix=nd.distance_transform_edt(W!=i,return_indices=True)
        for j in np.unique(W):
            if j<=i or size[j]<8:continue
            t=np.where(W==j,d,1e9);k=np.unravel_index(t.argmin(),t.shape)
            if t[k]<=12:p=ix[:,k[0],k[1]];at.append((r0+(k[0]+p[0])//2,c0+(k[1]+p[1])//2,16))
    done=[]
    for r,c,R in at:
        R=min(R,40);a,z,c0,c1=max(0,r-R),min(h,r+R),max(0,c-R),min(w,c+R);G=g[a:z,c0:c1];l,k=nd.label(G==3,E8);sz=np.bincount(l.ravel());ids=[i for i in range(1,k+1) if sz[i]>=4]
        O=o[2*a:2*z,2*c0:2*c1];H=Z[2*a:2*z,2*c0:2*c1]
        for x in range(len(ids)):
            for y in range(x+1,len(ids)):
                d,ix=nd.distance_transform_edt(l!=ids[x],return_indices=True);t=np.where(l==ids[y],d,1e9);B=tuple(int(v) for v in np.unravel_index(t.argmin(),t.shape));A=tuple(int(ix[i][B]) for i in(0,1));gap=t[B]
                if gap>20 or gap<1.5:continue
                f=lambda p:next(((2*p[0]+i,2*p[1]+j) for i in(0,1) for j in(0,1) if O[2*p[0]+i,2*p[1]+j]>1),None);fa,fb=f(A),f(B)
                new=fa and fb and way(O>1,lambda u,v:(1 if O[v]>2 else 1.4) if abs(H[u]-H[v])<(7.5 if O[u]>3 or O[v]>3 else 5.9) else None,fa,fb)
                if new and len(new)/2<=gap*1.8+4:cells={(p[0]//2,p[1]//2) for p in new}
                else:                                      # the small grid already has a way, over a bridge with an uneven end
                    old=way(G>1,lambda u,v:1,A,B)
                    if not old or len(old)>gap*1.5+3:continue
                    cells=set(old)
                n_=sum(G[p]!=3 for p in cells)
                for p in cells:G[p]=3
                if n_:done.append((round(J['x0']-(a+B[0])*C),round(J['y0']-(c0+B[1])*C),round(gap*C),n_))
    # a named bridge: from one side to the other, by full detail and by the small grid. Where the small grid has to go a long way round, open the bridge
    for sp in J['spans']:
        r,c,D_=int((J['x0']-sp[2])/C),int((J['y0']-sp[3])/C),sp[4]/C/2;R=int(D_)+12
        if r<R or c<R or r+R>=h or c+R>=w or R>45:continue
        a,c0=r-R,c-R;G=g[a:a+2*R,c0:c0+2*R];O=o[2*a:2*a+4*R,2*c0:2*c0+4*R];H=Z[2*a:2*a+4*R,2*c0:2*c0+4*R]
        def bank(i,j):
            l=[(np.hypot(p-i,q-j),(p,q)) for p in range(max(0,int(i)-4),min(2*R,int(i)+5)) for q in range(max(0,int(j)-4),min(2*R,int(j)+5)) if G[p,q]>1 and (O[2*p:2*p+2,2*q:2*q+2]>1).any()];return min(l)[1] if l else None
        for k in range(8):
            t=k*np.pi/8;L_=D_+3;A,B=bank(R+np.cos(t)*L_,R+np.sin(t)*L_),bank(R-np.cos(t)*L_,R-np.sin(t)*L_)
            if not A or not B:continue
            f=lambda p:{(2*p[0]+x,2*p[1]+y) for x in(0,1) for y in(0,1) if O[2*p[0]+x,2*p[1]+y]>1};new=way(O>1,lambda u,v:(1 if O[v]>2 else 1.4) if abs(H[u]-H[v])<5.9 else None,f(A),f(B))
            if not new or len(new)/2>(abs(A[0]-B[0])+abs(A[1]-B[1]))*1.4+4:continue
            old=way(G>1,lambda u,v:1,A,B)
            if old and len(old)<=len(new)/2*1.5+4:continue
            cells={(p[0]//2,p[1]//2) for p in new};n_=sum(G[p]<2 for p in cells)
            for p in cells:G[p]=3
            if n_:done.append((sp[0],round(J['x0']-(r+.5)*C),round(J['y0']-(c+.5)*C),n_))
    f=g.ravel();pk=(f[0::4]|f[1::4]<<2|f[2::4]<<4|f[3::4]<<6).astype('u1').tobytes()
    if J.get('steep'):   # already measured: keep it
        z=gzip.compress(b[:4+n]+pk+b[e:],9,mtime=0);open(f'{OUT}{m}.bin','wb').write(z);print(m,'joined',len(done),'road cells put back',int(add.sum()));[print('   ',*q) for q in done];return
    S,HG=[D[q][k0:k0+2*h,k1:k1+2*w] for q in 'SH'];bl=lambda a:a.reshape(h,2,w,2).sum((1,3));ground=(o==2)&(np.abs(Z-HG)<1.5);hard=bl(ground&(S>.75));shut=bl(o==0);st=(g==2)&((hard>=2)|(hard>=1)&(hard+shut>=3))
    J['steep']=1;j=json.dumps(J,ensure_ascii=False,separators=(',',':')).encode();j+=b' '*(-len(j)%4)
    z=struct.pack('<I',len(j))+j+pk+ar+np.packbits(st.ravel(),bitorder='little').tobytes();z=gzip.compress(z,9,mtime=0);open(f'{OUT}{m}.bin','wb').write(z)
    print(m,'joined',len(done),'road cells put back',int(add.sum()),'steep',round(100*st.sum()/max(1,(g==2).sum()),1),'% of open ground; KB',len(z)//1024);[print('   ',*q) for q in done]
if __name__=='__main__':
    for m in map(int,sys.argv[1:]):fix(m)
