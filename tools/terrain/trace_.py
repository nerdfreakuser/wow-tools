import numpy as np,numba as nb
U=17066.66667/4096
@nb.njit
def trace(H,S,W,BAD,R,HO,FL,WL,seeds,st,goal):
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
    Q=np.empty((h*w*3,3),np.int32);par=np.full(h*w*3,-1,np.int32);a=n=0
    for s in seeds:
        best=(-1,-1,-1);bd=1e9
        for i in range(max(0,s[0]-14),min(h,s[0]+15)):
            for j in range(max(0,s[1]-14),min(w,s[1]+15)):
                for k in range(K+1):
                    z=z_of(i,j,k)
                    if np.isnan(z):continue
                    
                    if k>0:continue
                    d=(i-s[0])**2+(j-s[1])**2
                    if d<bd:bd=d;best=(i,j,k)
        if best[0]>=0 and not seen[best]:seen[best]=True;Q[n]=best;n+=1
    while a<n:
        i,j,k=Q[a];me=a;a+=1
        if (i-goal[0])**2+(j-goal[1])**2<=9:
            m_=0;u=me
            while u>=0:m_+=1;u=par[u]
            P_=np.empty((m_,3),np.int32);u=me;c_=0
            while u>=0:P_[c_]=Q[u];c_+=1;u=par[u]
            return P_
        z=z_of(i,j,k);sw=k==0 and W[i,j]>H[i,j]+1.4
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
                if n<len(Q):seen[x,y,q]=True;Q[n]=(x,y,q);par[n]=me;n+=1
        if hit==0:near[i,j]=2
        elif near[i,j]==0:near[i,j]=1
    return np.empty((0,3),np.int32)
