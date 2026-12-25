import fetch as F,casc,struct,csv,collections,pickle,re
C=casc.Casc();F.get=C.get
use=collections.Counter();wm=collections.Counter();m2=collections.Counter();fl=set()
for m in F.WDT:
    for t,o,n in F.chunks(C.get(F.WDT[m])):
        if t=='MPHD':print(m,'mphd',hex(struct.unpack_from('<I',C.get(F.WDT[m]),o)[0]))
    for f in F.tiles(m).values():
        t=C.get(f[3]);ids=[]
        for u,p,n in F.chunks(t):
            if u=='MDID': ids=struct.unpack_from(f'<{n//4}I',t,p)
            elif u=='MCNK':
                for a,q,c in F.chunks(t,p,p+n):
                    if a=='MCLY':
                        for i in range(c//16): use[ids[struct.unpack_from('<I',t,q+i*16)[0]]]+=1
        o=C.get(f[1])
        for u,p,n in F.chunks(o):
            if u=='MODF':
                for i in range(n//64): wm[struct.unpack_from('<I',o,p+i*64)[0]]+=1
            if u=='MDDF':
                for i in range(n//36): m2[struct.unpack_from('<I',o,p+i*36)[0]]+=1
names={}
for r in csv.reader(open('files.csv',encoding='utf-8',errors='ignore')):
    if r and r[0].isdigit(): names[int(r[0])]=r[1] if len(r)>1 else ''
pickle.dump((use,wm,m2,{k:names.get(k,'') for d in(use,wm,m2) for k in d}),open('use.pkl','wb'))
print(len(use),'textures, unnamed',sum(not names.get(k) for k in use),'| wmo',len(wm),sum(wm.values()),'unnamed',sum(not names.get(k) for k in wm),'| m2',len(m2),sum(m2.values()),'unnamed',sum(not names.get(k) for k in m2))
print('ROADY',[(re.sub(r'^tileset/|_s?\.blp$|\.blp$','',names[k]),v) for k,v in use.most_common() if re.search('road|cobble|brick|path|pav|street|tile[^s]|stone',names.get(k,''))])
print('unnamed',[(k,v) for k,v in use.most_common() if not names.get(k)][:40])
print('bridges',[names[k].split('/')[-1] for k in wm if re.search('bridge|span|tunnel|dock|pass|gate',names.get(k,''))])
