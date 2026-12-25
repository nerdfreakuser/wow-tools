"""Files for lands the installed game lacks: the local install first, then net/ (cache), then wago.tools' file API, one request at a time."""
import os,time,urllib.request,urllib.error
V='3.80.2.71312';D='net';OWN=True;local=None;gap=.35;last=0;stat=dict(web=0,bytes=0,wait=0)
def use(m):
    """100 and 101 are the Eastern Kingdoms and Kalimdor as Cataclysm left them, from Mists. Same file numbers, other contents: never mixed with the rest."""
    global V,D,OWN
    if m in(100,101):V='5.5.4.71317';D='net_mop';OWN=False
    else:V='3.80.2.71312';D='net';OWN=True
    os.makedirs(D,exist_ok=True)
def path(i):return f'{D}/{i}'
def get(i,web=True,own=True):
    global gap,last,local
    if not i:return None
    p=path(i)
    if os.path.exists(p):return open(p,'rb').read() or None
    if own and OWN:
        if local is None:
            import casc,io,contextlib
            with contextlib.redirect_stdout(io.StringIO()):local=casc.Casc()
        b=local.get(i)
        if b:return b
    if not web:return None
    for t in range(12):
        time.sleep(max(0,last+gap-time.time()));last=time.time()
        try:
            b=urllib.request.urlopen(urllib.request.Request(f'https://wago.tools/api/casc/{i}?version={V}',headers={'User-Agent':'Mozilla/5.0 (terrain reader)'}),timeout=60).read();break
        except urllib.error.HTTPError as e:
            if e.code in(404,410):b=b'';break
            w=int(e.headers.get('Retry-After') or 5)+1 if e.code==429 else 5*(t+1);stat['wait']+=w
            if e.code==429:gap=min(5,gap*1.3)
            time.sleep(w)
        except Exception:time.sleep(5*(t+1))
    else:raise RuntimeError(f'gave up on {i}')
    open(p+'.t','wb').write(b);os.replace(p+'.t',p);stat['web']+=1;stat['bytes']+=len(b);return b or None
