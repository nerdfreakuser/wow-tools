"""Read-only access to files in a local WoW install, by file data ID."""
import struct,zlib,glob,os,mmap,pickle,numpy as np
W=os.environ.get('WOW','C:/Program Files (x86)/World of Warcraft/')
class Casc:
    def __init__(s,w=W):
        s.w=w;l=open(w+'.build.info').read().splitlines();h=[c.split('!')[0] for c in l[0].split('|')]
        r=dict(zip(h,l[1].split('|')));s.version=r['Version'];k=r['Build Key']
        cfg={a.strip():b.split() for a,_,b in (x.partition('=') for x in open(f'{w}Data/config/{k[:2]}/{k[2:4]}/{k}'))if b}
        s.idx={}
        for b in range(16):
            f=max(glob.glob(f'{w}Data/data/{b:02x}*.idx'))
            d=open(f,'rb').read();hs=struct.unpack_from('<I',d)[0];o=(8+hs+15)&~15;n=struct.unpack_from('<I',d,o)[0];o+=8
            for i in range(o,o+n,18):
                v=int.from_bytes(d[i+9:i+14],'big');s.idx.setdefault(d[i:i+9],(v>>30,v&0x3fffffff,struct.unpack_from('<I',d,i+14)[0]))
        s.fh={}
        e=s.ekey(bytes.fromhex(cfg['encoding'][1]));cs,ek,cp,ep,cc,ec,_,es=struct.unpack_from('>BBHHIIBI',e,3)
        o=22+es+cc*32;s.enc={}
        for p in range(cc):
            q=o+p*cp*1024;end=q+cp*1024
            while q<end and e[q]:
                n=e[q];s.enc[e[q+6:q+22]]=e[q+22:q+38];q+=22+16*n
        r=s.ekey(s.enc[bytes.fromhex(cfg['root'][0])]);s.root={}
        assert r[:4]==b'TSFM',r[:4]
        hd,ver=struct.unpack_from('<II',r,4);o=hd if hd<100 else 12;print('root ver',ver,'hdr',hd,struct.unpack_from('<2I',r,12))
        while o<len(r):
            if ver>=2 and hd<100: n,loc,u1,u2,u3=struct.unpack_from('<4IB',r,o);cf=u1|u2|(u3<<17);o+=17
            else: n,cf,loc=struct.unpack_from('<3I',r,o);o+=12
            ids=np.cumsum(np.frombuffer(r,'<i4',n,o).astype('i8')+1)-1;o+=4*n
            if loc&2:
                for i,f in enumerate(ids.tolist()): s.root.setdefault(f,r[o+i*16:o+i*16+16])
            o+=16*n
            if not cf&0x10000000:o+=8*n
    def ekey(s,k):
        a,o,n=s.idx[k[:9]]
        if a not in s.fh: s.fh[a]=open(f'{s.w}Data/data/data.{a:03d}','rb')
        s.fh[a].seek(o+30);return blte(s.fh[a].read(n-30))
    def get(s,fid):
        c=s.root.get(fid);e=c and s.enc.get(c)
        if not e or e[:9] not in s.idx:return None
        return s.ekey(e)
def blte(b):
    assert b[:4]==b'BLTE';h=struct.unpack_from('>I',b,4)[0]
    if not h:return blk(b[8:])
    n=int.from_bytes(b[9:12],'big');o=h;r=[]
    for i in range(n):
        c=struct.unpack_from('>I',b,12+i*24)[0];r.append(blk(b[o:o+c]));o+=c
    return b''.join(r)
def blk(b):
    if b[:1]==b'N':return b[1:]
    if b[:1]==b'Z':return zlib.decompress(b[1:])
    if b[:1]==b'F':return blte(b[1:])
    raise ValueError('block '+repr(b[:1]))
