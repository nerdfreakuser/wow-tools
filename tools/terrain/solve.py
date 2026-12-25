"""out/<map>.npz + building shapes -> out/<map>.walk.npy : 0 blocked, 1 swim, 2 open ground, 3 road or floor (4.17-yard grid).
Flood-fills from known towns, so a cell only counts if you can really get to it on foot."""
import os,sys,struct,pickle,time,json,numpy as np,fetch as F,lands as LD,numba as nb
Z=17066.66667;U=Z/4096   # one cell
def mat(rx,ry,rz):
    a,b,c=np.radians([rx,ry+180,rz]);ca,sa,cb,sb,cc,sc=np.cos(a),np.sin(a),np.cos(b),np.sin(b),np.cos(c),np.sin(c)
    return np.array([[cb,-sb,0],[sb,cb,0],[0,0,1]])@np.array([[ca,0,sa],[0,1,0],[-sa,0,ca]])@np.array([[1,0,0],[0,cc,-sc],[0,sc,cc]])
def wmo(C,fid):
    b=C.get(fid);out=[]
    if not b:return None
    ng=0;ids=[]
    for t,p,n in F.chunks(b):
        if t=='MOHD':ng=struct.unpack_from('<I',b,p+4)[0]
        if t=='GFID':ids=struct.unpack_from(f'<{n//4}I',b,p)
    for g in ids[:ng]:
        b=C.get(g) if g else None
        if not b:continue
        for t,p,n in F.chunks(b):
            if t!='MOGP':continue
            V=I=None;fl=None
            for u,q,c in F.chunks(b,p+68,p+n):
                if u=='MOVT':V=np.frombuffer(b,'<f4',c//4,q).reshape(-1,3)
                elif u=='MOVI':I=np.frombuffer(b,'<u2',c//2,q).reshape(-1,3).astype('i4')
                elif u=='MOVX':I=np.frombuffer(b,'<u4',c//4,q).reshape(-1,3).astype('i4')
                elif u=='MOPY':fl=np.frombuffer(b,'u1',c,q)[::2].astype('i4')
                elif u=='MPY2':fl=np.frombuffer(b,'<u2',c//2,q)[::2].astype('i4')
            if V is None or I is None:continue
            if fl is not None and len(fl)==len(I):I=I[((fl&8)>0)|(((fl&32)>0)&((fl&4)==0))]
            out.append(V[I])
    return np.concatenate(out).astype('f8') if out else None
def m2(C,fid):
    b=C.get(fid)
    if not b:return None
    o=8 if b[:4]==b'MD21' else 0
    if b[o:o+4]!=b'MD20':return None
    x=struct.unpack_from('<6f',b,o+0xBC);n,oi,nv,ov=struct.unpack_from('<4I',b,o+0xD8)
    if not n or max(x[3]-x[0],x[4]-x[1])<9:return None
    V=np.frombuffer(b,'<f4',nv*3,o+ov).reshape(-1,3);T=V[np.frombuffer(b,'<u2',n,o+oi).reshape(-1,3)].astype('f8')
    N=np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0]);N/=np.maximum(np.linalg.norm(N,axis=1),1e-9)[:,None]
    T=T[np.abs(N[:,2])>.65]
    return T if len(T) else None
@nb.njit(cache=False)
def raster(T,FL,WL,H,x0,y0,walls):
    h,w=H.shape;K=FL.shape[2]
    for t in range(T.shape[0]):
        a,b,c=T[t,0],T[t,1],T[t,2]
        ux,uy,uz=b[0]-a[0],b[1]-a[1],b[2]-a[2];vx,vy,vz=c[0]-a[0],c[1]-a[1],c[2]-a[2]
        nx,ny,nz=uy*vz-uz*vy,uz*vx-ux*vz,ux*vy-uy*vx;L=(nx*nx+ny*ny+nz*nz)**.5
        if L<1e-6:continue
        nz=nz/L
        if nz>.6 or (not walls and nz<-.6):
            r=[(x0-a[0])/U,(x0-b[0])/U,(x0-c[0])/U];q=[(y0-a[1])/U,(y0-b[1])/U,(y0-c[1])/U]
            d=(r[1]-r[0])*(q[2]-q[0])-(r[2]-r[0])*(q[1]-q[0])
            if abs(d)<1e-9:continue
            for i in range(max(0,int(np.floor(min(r)))),min(h-1,int(max(r)))+1):
                for j in range(max(0,int(np.floor(min(q)))),min(w-1,int(max(q)))+1):
                    s=((i+.5-r[0])*(q[2]-q[0])-(r[2]-r[0])*(j+.5-q[0]))/d;e=((r[1]-r[0])*(j+.5-q[0])-(i+.5-r[0])*(q[1]-q[0]))/d
                    if s<-.02 or e<-.02 or s+e>1.02:continue
                    z=a[2]+s*uz+e*vz
                    for k in range(K):
                        if np.isnan(FL[i,j,k]):FL[i,j,k]=z;break
                        if abs(FL[i,j,k]-z)<1.6:
                            if z>FL[i,j,k]:FL[i,j,k]=z
                            break
        elif walls and abs(nz)<.5:
            lo=min(a[2],b[2],c[2]);hi=max(a[2],b[2],c[2])
            for zb in range(int(np.floor(lo/2)),int(np.floor(hi/2))+1):
                zc=zb*2+1.
                if zc<lo or zc>hi:continue
                n=0;px0=py0=px1=py1=0.
                for e in range(3):
                    p=T[t,e];q_=T[t,(e+1)%3]
                    if (p[2]<=zc)!=(q_[2]<=zc):
                        f=(zc-p[2])/(q_[2]-p[2]);gx=(x0-p[0]-f*(q_[0]-p[0]))/U-.5;gy=(y0-p[1]-f*(q_[1]-p[1]))/U-.5
                        if n==0:px0,py0=gx,gy
                        else:px1,py1=gx,gy
                        n+=1
                if n<2:continue
                bit=np.uint64(1)<<np.uint64(zb%64)
                for i in range(int(np.ceil(min(px0,px1))),int(np.floor(max(px0,px1)))+1):   # crosses the line of centres of row i
                    if px0==px1:break
                    j=int(np.floor(py0+(i-px0)/(px1-px0)*(py1-py0)))
                    if 0<=i<h and 0<=j<w:WL[i,j,0]|=bit
                for j in range(int(np.ceil(min(py0,py1))),int(np.floor(max(py0,py1)))+1):
                    if py0==py1:break
                    i=int(np.floor(px0+(j-py0)/(py1-py0)*(px1-px0)))
                    if 0<=i<h and 0<=j<w:WL[i,j,1]|=bit
@nb.njit(cache=False)
def flood(H,S,W,BAD,R,HO,FL,WL,seeds,st,inside):
    h,w=H.shape;K=FL.shape[2];seen=np.zeros((h,w,K+1),nb.b1);out=np.zeros((h,w),np.uint8);near=np.zeros((h,w),np.uint8);zl=np.full((h,w),np.float32(np.nan));zh=np.full((h,w),np.float32(np.nan));wt=np.zeros((h,w),np.bool_);kh=np.zeros((h,w),np.uint8)
    def z_of(i,j,k):
        # height a character stands at on this layer, or nan
        if k==0:
            if HO[i,j]:return np.nan
            g=H[i,j]
            if W[i,j]>g+1.4:return np.nan if BAD[i,j] else W[i,j]-1.2
            if S[i,j]>st and R[i,j]<.35:return np.nan
            if BAD[i,j] and W[i,j]>g:return np.nan
        else:
            g=FL[i,j,k-1]
            if np.isnan(g) or g<W[i,j]-1.4:return np.nan
        return g
    def wall(i,j,x,y,z):
        m=WL[i,min(j,y),0] if i==x else WL[min(i,x),j,1]
        return (m>>np.uint64(int(np.ceil((z+.5)/2))%64))&np.uint64(1)
    Q=np.empty((h*w*2,3),np.int32);a=n=0
    for s in seeds:
        best=(-1,-1,-1);bd=1e9
        for i in range(max(0,s[0]-14),min(h,s[0]+15)):
            for j in range(max(0,s[1]-14),min(w,s[1]+15)):
                for k in range(K+1):
                    z=z_of(i,j,k)
                    if np.isnan(z):continue
                    
                    if k>0 and not inside:continue
                    d=(i-s[0])**2+(j-s[1])**2+(400 if k else 0)
                    if d<bd:bd=d;best=(i,j,k)
        if best[0]>=0 and not seen[best]:seen[best]=True;Q[n]=best;n+=1
    while a<n:
        i,j,k=Q[a];a+=1;z=z_of(i,j,k);sw=k==0 and W[i,j]>H[i,j]+1.4
        c=1 if sw else (3 if k==0 and R[i,j]>.35 else (4 if k>0 and np.isnan(z_of(i,j,0)) else 2))
        if c>out[i,j]:out[i,j]=c
        if np.isnan(zl[i,j]) or z<zl[i,j]:zl[i,j]=z;wt[i,j]=sw
        if np.isnan(zh[i,j]) or z>zh[i,j]:zh[i,j]=z;kh[i,j]=k
        hit=0
        for di,dj in ((1,0),(-1,0),(0,1),(0,-1)):
            x,y=i+di,j+dj
            if x<0 or y<0 or x>=h or y>=w:continue
            if wall(i,j,x,y,z):hit+=1;continue
            for q in range(K+1):
                if seen[x,y,q]:continue
                v=z_of(x,y,q)
                if np.isnan(v) or abs(v-z)>(U*st if (k==0 and q==0 and not sw and R[i,j]<.35) else U*1.2+.8):continue
                if n<len(Q):seen[x,y,q]=True;Q[n]=(x,y,q);n+=1
        if hit==0:near[i,j]=2
        elif near[i,j]==0:near[i,j]=1
    return out,near,zl,zh,wt,kh
def objects(C,m):
    wm,mm=pickle.load(open(f'out/{m}.obj','rb'));cache={}
    for L,fn,sc_i in ((wm,wmo,None),(mm,m2,None)):
        for q in L:
            f=q[0]
            if f not in cache:
                try:cache[f]=fn(C,f)
                except Exception as e:cache[f]=None;print('skip',f,repr(e)[:80])
            T=cache[f]
            if T is None:continue
            s=(q[17]/1024 if q[14]&4 else 1) if fn is wmo else q[8]/1024
            yield fn is wmo,q,(T.reshape(-1,3)*s@mat(q[5],q[6],q[7]).T+[Z-q[4],Z-q[2],q[3]]).reshape(-1,3,3)
def lava(m):
    import csv
    return {int(r['ID']) for r in csv.DictReader(open(F.table('liquid',m),encoding='utf-8')) if r['SoundBank'] in('2','3')}
if __name__=='__main__':
    import os;ST=float(os.environ.get('ST','1.0'));OD=os.environ.get('OD','out');os.makedirs(OD,exist_ok=True)
    import casc;m=int(sys.argv[1]);t=time.time();C=F.source(m);D=np.load(f'out/{m}.npz');H=D['H'].astype('f8');y0,x0=D['org'];X0=(32-y0)*128*U;Y0=(32-x0)*128*U
    from scipy import ndimage as nd
    FL=np.full(H.shape+(8,),np.nan,'f4');WL=np.zeros(H.shape+(2,),'u8');n=0;HO=D['HO'].copy()
    if m==530:HO|=H<-400   # the void under Outland
    if m==1669:   # Argus: whole squares of dead flat filler ground, with the real land standing on them
        c=H.reshape(H.shape[0]//8,8,-1,8);f=np.ptp(c,axis=(1,3))<.05;HO|=np.kron(nd.binary_opening(f,np.ones((3,3))),np.ones((8,8),bool))
    if m==533:H[:]=0;D={k:D[k] for k in D};D['S'][:]=0   # people swim over Vashj'ir's ridges
    L=list(objects(C,m))
    if m in LD.CAVE|LD.VOID:
        NM=pickle.load(open('names.pkl','rb'))
        def over(T):c=T.mean(1);return float(np.median(c[:,2]-H[np.clip(((X0-c[:,0])/U).astype(int),0,H.shape[0]-1),np.clip(((Y0-c[:,1])/U).astype(int),0,H.shape[1]-1)])) if len(T) else 0
        k=len(L);L=[o for o in L if not('nocollision' in NM.get(o[1][0],'') or m==1669 and 'collisionwall' in NM.get(o[1][0],'') or o[0] and LD.roof(m,NM.get(o[1][0],'').split('/')[-1],o[2],over(o[2])))];print('roofs left off',k-len(L))
    L.sort(key=lambda o:-len(o[2])*o[0])
    for w,q,T in L:
        raster(T,FL,WL,H,X0,Y0,w);n+=1
        if w and max(q[11]-q[8],q[13]-q[10])>560 and len(T)>45000 and (m%100,q[0])!=(1,323174):   # a city: the ground beneath it is only a filler (not in Cataclysm's Orgrimmar)
            i0,i1=[int(np.clip((X0-v)/U,0,H.shape[0])) for v in(T[...,0].max(),T[...,0].min())];j0,j1=[int(np.clip((Y0-v)/U,0,H.shape[1])) for v in(T[...,1].max(),T[...,1].min())]
            f=np.pad(~np.isnan(FL[i0:i1,j0:j1,0]),16);f=nd.binary_fill_holes(nd.binary_closing(f,np.ones((3,3)),iterations=8))[16:-16,16:-16];
            h=H[i0:i1,j0:j1];has=~np.isnan(FL[i0:i1,j0:j1,0]);step=np.zeros_like(f)
            for a in range(-3,4):
                for b in range(-3,4):
                    step|=(np.abs(np.roll(FL[i0:i1,j0:j1],(a,b),(0,1))-h[...,None])<3.5).any(2)
            f&=~step;HO[i0:i1,j0:j1]|=f;print('city',q[0],round(Z-q[4]),round(Z-q[2]),int(f.sum()))
    print('objects',n,'floor cells',int((~np.isnan(FL[...,0])).sum()),round(time.time()-t),'s',flush=True)
    d=LD.data(m);P=[(int((X0-p[3])/U),int((Y0-p[4])/U)) for p in d['pts'] if p[2]==LD.game(m) and p[1] in ('wftdl' if m in LD.NEW else 'wftd') and ' - ' not in p[0]]
    if m==1669:P+=[(int((X0-x)/U),int((Y0-y)/U)) for x,y in((-2923,9579),(-2700,9000),(-3100,9250),(-2600,9400))]   # Antoran Wastes has no stop on solid ground
    P=[p for p in P if 0<=p[0]<H.shape[0] and 0<=p[1]<H.shape[1]];A=P
    P=np.array([p for p in P if 0<=p[0]<H.shape[0] and 0<=p[1]<H.shape[1] and np.isnan(FL[max(0,p[0]-6):p[0]+7,max(0,p[1]-6):p[1]+7]).mean()>.985],'i8').reshape(-1,2)
    inside=len(P)<max(1,len(A)*.3)   # a land that is mostly buildings or cave floors: start from those too
    if inside:P=np.array(A,'i8')
    print('starting points',len(P),'inside' if inside else '')
    BAD=np.isin(D['LT'],list(lava(m)))
    o,near,zl,zh,wt,kh=flood(H,D['S'].astype('f8'),D['W'].astype('f8'),BAD,D['R'].astype('f8'),HO,FL,WL,P,ST,inside)
    if m in LD.NEW and not inside:   # stops among buildings whose whole zone was never reached: start there too
        X=[p for p in A if not (o[max(0,p[0]-15):p[0]+16,max(0,p[1]-15):p[1]+16]>0).any() and np.isnan(FL[max(0,p[0]-6):p[0]+7,max(0,p[1]-6):p[1]+7]).mean()>.8]
        if X:print('also starting from',len(X));o,near,zl,zh,wt,kh=flood(H,D['S'].astype('f8'),D['W'].astype('f8'),BAD,D['R'].astype('f8'),HO,FL,WL,np.vstack([P,np.array(X,'i8')]),ST,inside)
    if m in LD.NEW and (o>0).sum()<20000 and not inside:
        print('only',int((o>0).sum()),'cells: starting inside instead');o,near,zl,zh,wt,kh=flood(H,D['S'].astype('f8'),D['W'].astype('f8'),BAD,D['R'].astype('f8'),HO,FL,WL,np.array(A,'i8'),ST,True)
    np.save(f'{OD}/{m}.walk.npy',o);(OD=='out') and np.save(f'out/{m}.floor.npy',FL);np.save(f'{OD}/{m}.near.npy',near);city=HO&~D['HO'];zz=np.where(wt|((zh-zl>5)&(kh==0)&nd.binary_dilation(D['R']>.35,iterations=2))|((zh-zl>12)&(kh>0)&~nd.binary_dilation(city,iterations=4)),zh,zl);o[(wt)&(zh-zl>3)&(o==1)]=2;np.save(f'{OD}/{m}.z.npy',zz);np.save(f'{OD}/{m}.wl.npy',WL);np.save(f'{OD}/{m}.ho.npy',HO);np.save(f'{OD}/{m}.bad.npy',BAD);print('cells',np.bincount(o.ravel(),minlength=5),round(time.time()-t),'s')
    from PIL import Image
    c=np.array([[40,30,25],[70,130,170],[225,205,150],[200,60,30],[120,60,160]],'u1')[o];Image.fromarray(c[::4,::4]).save(f'out/w{m}.png')
