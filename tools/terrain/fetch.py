import sys,struct,os,time,urllib.request,concurrent.futures as cf,lands as L
V='1.60.1.71619';WDT={m:w for m,(w,_) in L.OLD.items()}
WEB={530,571,100,101}   # lands the Forever install doesn't have: read through net.py
table=L.table
def source(m):
    if m in L.NEW:return L.Saved({'mop':'net_mop','retail':'net_ret'}[L.src(m)])
    if m in WEB:
        import net;net.use(m);return type('Net',(),{'get':staticmethod(lambda i:net.get(i,web=False))})
    import casc,io,contextlib
    with contextlib.redirect_stdout(io.StringIO()):return casc.Casc()
def get(fid,ver=V):
    p=f'raw/{fid}'
    if os.path.exists(p): return open(p,'rb').read()
    for t in range(5):
        try:
            b=urllib.request.urlopen(urllib.request.Request(f'https://wago.tools/api/casc/{fid}?version={ver}',headers={'User-Agent':'Mozilla/5.0 (terrain reader)'}),timeout=60).read()
            open(p+'.t','wb').write(b);os.replace(p+'.t',p);return b
        except Exception as e:
            err=e;time.sleep(2*(t+1)**2)
    print('FAIL',fid,err,flush=True);return None
def chunks(b,o=0,e=None):
    e=len(b) if e is None else e
    while o+8<=e:
        n=struct.unpack_from('<I',b,o+4)[0];yield b[o:o+4][::-1].decode('latin1'),o+8,n;o+=8+n
def tiles(m):
    b=get(L.wdt(m));d={};ours=L.keep(m)
    for t,o,n in chunks(b):
        if t=='MAID':
            for i in range(4096):
                f=struct.unpack_from('<8I',b,o+i*32)
                if f[0] and ours(i>>6,i&63): d[(i>>6,i&63)]=f
    return d
def has_land(b):
    # any vertex above sea level
    for t,o,n in chunks(b):
        if t=='MCNK':
            base=struct.unpack_from('<f',b,o+0x70)[0]
            for u,q,k in chunks(b,o+128,o+n):
                if u=='MCVT' and max(struct.unpack_from('<145f',b,q))+base>-2: return True
    return False
def one(f):
    r=get(f[0])
    if r is None: return 0
    if not has_land(r): return 0
    get(f[1]);get(f[3]);return 1
if __name__=='__main__':
    os.makedirs('raw',exist_ok=True)
    for m in map(int,sys.argv[1:]):
        T=tiles(m);t=time.time();n=0
        with cf.ThreadPoolExecutor(3) as ex:
            for i,r in enumerate(ex.map(one,T.values())):
                n+=r
                if i%100==99: print(m,i+1,'/',len(T),'land',n,int(time.time()-t),'s',flush=True)
        print('done',m,len(T),'tiles',n,'with land',int(time.time()-t),'s',flush=True)
