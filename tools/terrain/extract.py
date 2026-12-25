"""Tiles -> out/<map>.npz : ground height, slope, water, road, texture and area on a 4.17-yard grid, plus object placements."""
import sys,struct,pickle,re,csv,time,numpy as np,multiprocessing as mp,fetch as F,lands as L
C=None;SMALL=False
NM=pickle.load(open('names.pkl','rb'))
ROAD=re.compile(r'road|cobble|brick|path|pav|street|flagstone|trail')
isroad=lambda i:bool(ROAD.search(NM.get(i,'').split('/')[-1]))
def init(m):
    global C,SMALL
    C=F.source(m);w=C.get(L.wdt(m));SMALL=not next(struct.unpack_from('<I',w,p)[0] for t,p,n in F.chunks(w) if t=='MPHD')&0x84
def alpha(b,p,flags):
    if flags&0x200:
        o=np.zeros(4096,'u1');n=0
        while n<4096:
            c=b[p];p+=1;k=c&127
            if c&128:o[n:n+k]=b[p];p+=1
            else:o[n:n+k]=np.frombuffer(b,'u1',k,p)[:4096-n];p+=k
            n+=k
        return o.reshape(64,64)/255.
    if SMALL:   # 4 bits a pixel, in lands made before Wrath
        q=np.frombuffer(b,'u1',2048,p);return np.stack([q&15,q>>4],1).reshape(64,64)/15.
    return np.frombuffer(b,'u1',4096,p).reshape(64,64)/255.
def tile(a):
    (ty,tx),f=a;r=C.get(f[0]) or b'';o=C.get(f[1]) or b'';t=C.get(f[3]) or b''
    H=np.zeros((128,128),'f4');S=np.zeros((128,128),'f4');W=np.full((128,128),-9999,'f4');LT=np.zeros((128,128),'u2')
    R=np.zeros((128,128),'f4');G=np.zeros((128,128),'i4');A=np.zeros((16,16),'i4');HO=np.zeros((128,128),'?')
    mh=None
    for u,p,n in F.chunks(r):
        if u=='MH2O':mh=p
        if u!='MCNK':continue
        fl,ix,iy=struct.unpack_from('<3I',r,p);A[iy,ix]=struct.unpack_from('<I',r,p+0x34)[0];base=struct.unpack_from('<f',r,p+0x70)[0]
        s=np.s_[iy*8:iy*8+8,ix*8:ix*8+8]
        if fl&0x10000:HO[s]=np.unpackbits(np.frombuffer(r,'u1',8,p+0x14),bitorder='little').reshape(8,8)
        else:HO[s]=np.kron(np.unpackbits(np.frombuffer(r,'u1',2,p+0x3c),bitorder='little').reshape(4,4),np.ones((2,2)))
        for v,q,c in F.chunks(r,p+128,p+n):
            if v=='MCVT':
                h=np.frombuffer(r,'<f4',145,q)+base;ou=np.stack([h[i*17:i*17+9] for i in range(9)]);inn=np.stack([h[i*17+9:i*17+17] for i in range(8)])
                H[s]=inn;co=np.stack([ou[:-1,:-1],ou[:-1,1:],ou[1:,:-1],ou[1:,1:]])
                gx=(co[1]+co[3]-co[0]-co[2])/2;gy=(co[2]+co[3]-co[0]-co[1])/2;S[s]=np.hypot(gx,gy)/4.1667
    if mh:
        for i in range(256):
            oi,nl,_=struct.unpack_from('<3I',r,mh+i*12);iy,ix=divmod(i,16)
            for j in range(nl):
                lt,lv,lo,hi,x0,y0,w,h,ob,ov=struct.unpack_from('<2H2f4B2I',r,mh+oi+j*24)
                ex=np.ones((h,w),'?') if not ob else np.unpackbits(np.frombuffer(r,'u1',(w*h+7)//8,mh+ob),bitorder='little')[:w*h].reshape(h,w).astype('?')
                lev=np.full((h,w),hi,'f4')
                if ov and hi-lo>.1:
                    z=np.frombuffer(r,'<f4',(w+1)*(h+1),mh+ov).reshape(h+1,w+1)
                    if np.isfinite(z).all() and z.min()>=lo-2 and z.max()<=hi+2:lev=(z[:-1,:-1]+z[1:,1:])/2
                s=np.s_[iy*8+y0:iy*8+y0+h,ix*8+x0:ix*8+x0+w];m=ex&(lev>W[s]);W[s]=np.where(m,lev,W[s]);LT[s]=np.where(m,lt,LT[s])
    ids=[];k=0
    for u,p,n in F.chunks(t):
        if u=='MDID':ids=struct.unpack_from(f'<{n//4}I',t,p)
        elif u=='MCNK':
            iy,ix=divmod(k,16);k+=1;ly=[];mc=None
            for a_,q,c in F.chunks(t,p,p+n):
                if a_=='MCLY':ly=[struct.unpack_from('<4I',t,q+i*16) for i in range(c//16)]
                if a_=='MCAL':mc=q
            if not ly:continue
            w=[None]+[alpha(t,mc+l[2],l[1]) for l in ly[1:]];w[0]=np.clip(1-sum(w[1:],np.zeros((64,64))),0,1)
            w=np.stack([x.reshape(8,8,8,8).mean((1,3)) for x in w]);w/=np.maximum(w.sum(0),1e-6)
            s=np.s_[iy*8:iy*8+8,ix*8:ix*8+8];tid=np.array([ids[l[0]] for l in ly])
            R[s]=sum((w[i] for i in range(len(ly)) if isroad(tid[i])),np.zeros((8,8)));G[s]=tid[w.argmax(0)]
    wm=[];mm=[]
    for u,p,n in F.chunks(o):
        if u=='MODF':wm+=[struct.unpack_from('<2I12f4H',o,p+i*64) for i in range(n//64)]
        if u=='MDDF':mm+=[struct.unpack_from('<2I6f2H',o,p+i*36) for i in range(n//36)]
    return ty,tx,H,S,W,LT,R,G,A,HO,wm,mm
if __name__=='__main__':
    for m in map(int,sys.argv[1:]):
        init(m);F.get=C.get;P=mp.Pool(4,init,(m,));LQ={int(r['ID']):(r.get('SoundBank'),r.get('Name','')) for r in csv.DictReader(open(F.table('liquid',m),encoding='utf-8'))}
        t0=time.time();T=F.tiles(m);ys=[k[0] for k in T];xs=[k[1] for k in T];y0,x0=min(ys),min(xs);ny,nx=max(ys)-y0+1,max(xs)-x0+1
        sh=(ny*128,nx*128);D=dict(H=np.full(sh,-500,'f4'),S=np.zeros(sh,'f4'),W=np.full(sh,-9999,'f4'),LT=np.zeros(sh,'u2'),R=np.zeros(sh,'f4'),G=np.zeros(sh,'i4'),HO=np.zeros(sh,'?'));A=np.zeros((ny*16,nx*16),'i4');HAS=np.zeros((ny,nx),'?');wm={};mm={}
        for ty,tx,H,S,W,LT,R,G,a,HO,w,d in P.imap_unordered(tile,list(T.items()),4):
            i,j=ty-y0,tx-x0;s=np.s_[i*128:i*128+128,j*128:j*128+128];HAS[i,j]=1
            for k,v in dict(H=H,S=S,W=W,LT=LT,R=R,G=G,HO=HO).items():D[k][s]=v
            A[i*16:i*16+16,j*16:j*16+16]=a
            for q in w:wm[q[1]]=q
            for q in d:mm[q[1]]=q
        if m==533:D['W'][:]=-9999;D['HO'][:]=False   # the sea floor of Vashj'ir, without its sea
        np.savez(f'out/{m}.npz',A=A,HAS=HAS,org=np.array([y0,x0]),**D);pickle.dump((list(wm.values()),list(mm.values())),open(f'out/{m}.obj','wb'))
        lt=np.bincount(D['LT'][D['W']>-9000]);print(m,'grid',sh,'org',y0,x0,'wmo',len(wm),'m2',len(mm),'road cells',int((D['R']>.4).sum()),'liquids',[(i,LQ.get(i),int(c)) for i,c in enumerate(lt) if c],round(time.time()-t0),'s',flush=True)
