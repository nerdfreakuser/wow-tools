import sys,json,numpy as np,os
from trace_ import trace,U
m=int(sys.argv[1]);OD=os.environ.get('OD','out');D=np.load(f'out/{m}.npz');y0,x0=D['org'];R=lambda n:np.load(f'{OD}/{m}.{n}.npy',mmap_mode='r');FL=np.load(f'out/{m}.floor.npy',mmap_mode='r');WL,HO,BAD=R('wl'),R('ho'),R('bad');H,S,W,RD=[D[k] for k in'HSWR'];out=[]
for a,b,n in json.load(open('out/long.json')).get(str(m),[]):
    c=lambda p:(int(((32-y0)*128*U-p[0])/U),int(((32-x0)*128*U-p[1])/U));A,B=c(a),c(b);best=None
    pad=130;i0=max(0,min(A[0],B[0])-pad);i1=max(A[0],B[0])+pad;j0=max(0,min(A[1],B[1])-pad);j1=max(A[1],B[1])+pad;s=np.s_[i0:i1,j0:j1];ty=lambda v:np.ascontiguousarray(v[s]).astype('f8')
    P=trace(ty(H),ty(S),ty(W),np.ascontiguousarray(BAD[s]),ty(RD),np.ascontiguousarray(HO[s]),np.ascontiguousarray(FL[s]),np.ascontiguousarray(WL[s]),np.array([[A[0]-i0,A[1]-j0]],'i8'),1.0,(B[0]-i0,B[1]-j0))
    L=len(P)*U*.88;d=np.hypot(a[0]-b[0],a[1]-b[1]);sw=sum(1 for i,j,k in P if k==0 and W[i+i0,j+j0]>H[i+i0,j+j0]+1.4) if len(P) else 0
    print(n,'| straight',round(d),'traced',round(L),'swim cells',sw);
    if len(P) and L<d*2.6+300 and sw<60:out.append([[int(i+i0),int(j+j0)] for i,j,k in P])
json.dump(out,open(f'out/carve_{m}.json','w'))
