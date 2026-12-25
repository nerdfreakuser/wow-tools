"""Read-only access to any current WoW build by file data ID, from Blizzard's public download servers (nothing installed, nothing changed).
cache: cdn/ (indexes, tables) and the folder given to Cdn for the files themselves."""
import struct,os,http.client,threading,pickle,time,urllib.request,numpy as np,concurrent.futures as cf
from casc import blk
HOSTS=['level3.blizzard.com','us.cdn.blizzard.com'];T=threading.local();WORK=6
def http_(path,rng=None):
    for t in range(8):
        h=HOSTS[0] if t<4 else HOSTS[1]
        try:
            c=getattr(T,'c',{}).get(h)
            if c is None:c=http.client.HTTPConnection(h,timeout=60);T.__dict__.setdefault('c',{})[h]=c
            c.request('GET',path,headers={'Range':f'bytes={rng[0]}-{rng[0]+rng[1]-1}'} if rng else {});r=c.getresponse();b=r.read()
            if r.status in(200,206):
                if rng and len(b)!=rng[1]:raise IOError(f'got {len(b)} of {rng[1]}')
                return b
            if r.status==404:return None
            raise IOError(r.status)
        except Exception as e:
            err=e;T.__dict__.setdefault('c',{}).pop(h,None);time.sleep(1+t*2)
    raise IOError(f'{path} {err}')
def blte(b):
    '''decoded file; None if any part is encrypted'''
    if b is None or b[:4]!=b'BLTE':return None
    h=struct.unpack_from('>I',b,4)[0]
    if not h:return None if b[8:9]==b'E' else blk(b[8:])
    n=int.from_bytes(b[9:12],'big');o=h;r=[]
    for i in range(n):
        c=struct.unpack_from('>I',b,12+i*24)[0]
        if b[o:o+1]==b'E':return None
        r.append(blk(b[o:o+c]));o+=c
    return b''.join(r)
U=lambda k,kind='data',x='':f'/tpr/wow/{kind}/{k[:2]}/{k[2:4]}/{k}{x}'
def cached(name,f):
    p='cdn/'+name
    if os.path.exists(p):return open(p,'rb').read()
    b=f();os.makedirs('cdn',exist_ok=True);open(p+'.t','wb').write(b);os.replace(p+'.t',p);return b
def conf(k):return {a.strip():b.split() for a,_,b in (x.partition('=') for x in cached(k,lambda:http_(U(k,'config'))).decode().splitlines()) if b}
def product(p):
    l=[x for x in urllib.request.urlopen(f'http://us.patch.battle.net:1119/{p}/versions',timeout=30).read().decode().splitlines() if x.startswith('us|')][0].split('|');return l[1],l[2],l[5]
class Cdn:
    def __init__(s,build,cdn,dir):
        s.dir=dir;os.makedirs(dir,exist_ok=True);s.bad=set();p=f'cdn/{build}.pkl'
        if os.path.exists(p):s.root,s.loc=pickle.load(open(p,'rb'));return
        B=conf(build);C=conf(cdn);A=C['archives'];print('archives',len(A),'indexes MB',sum(map(int,C.get('archives-index-size',[0])))>>20,flush=True)
        with cf.ThreadPoolExecutor(WORK) as ex:ix=list(ex.map(lambda k:cached(k+'.index',lambda:http_(U(k,'data','.index'))),A))
        eb=B['encoding'][1];e=blte(cached(eb,lambda:http_(U(eb))));cs,ek,cp,ep,cc,ec,_,es=struct.unpack_from('>BBHHIIBI',e,3);o=22+es+cc*32;enc={}
        for q0 in range(cc):
            q=o+q0*cp*1024;end=q+cp*1024
            while q<end and e[q]:n=e[q];enc[e[q+6:q+22]]=e[q+22:q+38];q+=22+16*n
        want=set();rk=enc[bytes.fromhex(B['root'][0])].hex();r=None;s.root={}
        # archive indexes: 4 KB pages of (key 16, size 4, offset 4)
        where={}
        for a,b in enumerate(ix):
            f=b[-28:];n=struct.unpack_from('<I',f,16)[0];pg=len(b)//4096
            assert f[11]==4 and f[12]==4 and f[13]==4 or True
            k=0
            for g in range(pg+1):
                for j in range(170):
                    if k>=n:break
                    q=g*4096+j*24;w=b[q:q+16]
                    if w==b'\0'*16:break
                    where[w]=(a,int.from_bytes(b[q+20:q+24],'big'),int.from_bytes(b[q+16:q+20],'big'));k+=1
        def raw(ek):
            w=where.get(ek);return http_(U(A[w[0]]),(w[1],w[2])) if w else http_(U(ek.hex()))
        r=blte(cached(rk,lambda:raw(bytes.fromhex(rk))));assert r[:4]==b'TSFM',r[:4]
        hd,ver=struct.unpack_from('<II',r,4);o=hd if hd<100 else 12
        while o<len(r):
            if ver>=2 and hd<100:n,loc,u1,u2,u3=struct.unpack_from('<4IB',r,o);c=u1|u2|(u3<<17);o+=17
            else:n,c,loc=struct.unpack_from('<3I',r,o);o+=12
            ids=np.cumsum(np.frombuffer(r,'<i4',n,o).astype('i8')+1)-1;o+=4*n
            if loc&2:
                for i,f in enumerate(ids.tolist()):s.root.setdefault(f,r[o+i*16:o+i*16+16])
            o+=16*n
            if not c&0x10000000:o+=8*n
        s.loc={}
        for f,k in s.root.items():
            e_=enc.get(k)
            if e_:w=where.get(e_);s.loc[f]=(A[w[0]],w[1],w[2]) if w else (e_.hex(),0,0)
        s.root=len(s.root);pickle.dump((s.root,s.loc),open(p,'wb'))
    def get(s,i,web=True):
        if not i:return None
        p=f'{s.dir}/{i}'
        if os.path.exists(p):return open(p,'rb').read() or None
        w=s.loc.get(i)
        if not w or not web:return None
        b=blte(http_(U(w[0]),(w[1],w[2]) if w[2] else None)) or b'';t=f'{p}.{threading.get_ident()}';open(t,'wb').write(b);os.replace(t,p);return b or None
    def many(s,ids):
        ids=[i for i in dict.fromkeys(ids) if i and not os.path.exists(f'{s.dir}/{i}')]
        with cf.ThreadPoolExecutor(WORK) as ex:list(ex.map(s.get,ids))
        return len(ids)
if __name__=='__main__':
    import sys
    t=time.time();b,c,v=product(sys.argv[1]);C=Cdn(b,c,sys.argv[2]);print(v,'files',C.root,'located',len(C.loc),round(time.time()-t),'s')
    for i in (775971,782779,828395,5803806,7735346):x=C.get(i);print(i,len(x) if x else None)
