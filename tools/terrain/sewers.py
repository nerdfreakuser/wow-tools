"""Undercity lies under the ruins, and its sewers run under the Silverpine road, and a flat grid can't hold both. Run after pack.py 0 100 200:
the land above gets its ground back the tunnel closes, and the city keeps only its own floor.
tools/fix-places.js joins the two levels by the sewers and the lifts. under() is also in engine.js."""
import sys,struct,gzip,json,numpy as np
from pack import U,OUT
under=lambda x,y:1380<x<1765 and -60<y<435 or 1765<=x<1800 and 20<y<110
def fix(m):
    D=np.load(f'out/{m}.npz');y0,x0=D['org'];X0=(32-y0)*128*U;Y0=(32-x0)*128*U;H,R=D['H'],D['R'];Z=np.load(f'out/{m}.z.npy',mmap_mode='r');F=np.load(f'out/{m}.floor.npy',mmap_mode='r')
    b=gzip.decompress(open(f'{OUT}{m}.bin','rb').read());n=struct.unpack('<I',b[:4])[0];J=json.loads(b[4:4+n]);w,h,C=J['w'],J['h'],J['cell']
    q=np.frombuffer(b[4+n:4+n+w*h//4],'u1');g=np.zeros(w*h,'u1')
    for k in range(4):g[k::4]=q>>(2*k)&3
    g=g.reshape(h,w);k0,k1=round((X0-J['x0'])/U),round((Y0-J['y0'])/U);opened=closed=0
    for r in range(int((J['x0']-1755)/C),int((J['x0']-1575)/C)+1):
        for c in range(int((J['y0']-765)/C),int((J['y0']-400)/C)+1):
            x,y=J['x0']-(r+.5)*C,J['y0']-(c+.5)*C;s=np.s_[2*r+k0:2*r+k0+2,2*c+k1:2*c+k1+2];t=float(H[s].mean());a=Z[s];a=a[np.isfinite(a)];f=float(a.min()) if a.size else None
            was=g[r,c]
            if 1633<x<1742 and 500<y<656:g[r,c]=3 if R[s].max()>.5 else 2          # the slope and the road over the tunnel
            elif was and f is not None and t-f>8 and f>-50:g[r,c]=0                 # the tunnel itself; the city lies deeper, at -60
            opened+=was==0 and g[r,c]>0;closed+=was>0 and g[r,c]==0
    for r in range(int((J['x0']-1860)/C),int((J['x0']-1330)/C)+1):
        for c in range(int((J['y0']-470)/C),int((J['y0']+110)/C)+1):
            x,y=J['x0']-(r+.5)*C,J['y0']-(c+.5)*C;s=np.s_[2*r+k0:2*r+k0+2,2*c+k1:2*c+k1+2];a=Z[s];a=a[np.isfinite(a)];f=float(a.min()) if a.size else None;was=g[r,c]
            if under(x,y):
                if was and (f is None or f>-40):l=F[s];g[r,c]=3 if ((l>-72)&(l<-45)).any(2).sum()>2 else 0 # ground above a street: the street
            elif any(under(x+i*C,y+j*C) for i in(-1,0,1) for j in(-1,0,1)) or was and f is not None and f<-20:g[r,c]=0
            opened+=was==0 and g[r,c]>0;closed+=was>0 and g[r,c]==0
    f=g.ravel();pk=(f[0::4]|f[1::4]<<2|f[2::4]<<4|f[3::4]<<6).astype('u1')
    open(f'{OUT}{m}.bin','wb').write(gzip.compress(b[:4+n]+pk.tobytes()+b[4+n+w*h//4:],9,mtime=0));print(m,'opened',opened,'closed',closed)
for m in (0,100,200):fix(m)
