"""our own parchment-style drawing of each land, cut into WebP tiles: maps/<map>/<zoom>/<row>_<col>.webp"""
import re,sys,struct,pickle,json,os,shutil,numpy as np,fetch as F,lands as LD
from PIL import Image,ImageDraw,ImageFilter
from scipy import ndimage as nd
Z=17066.66667;U=Z/4096;SITE=os.path.normpath(os.path.dirname(os.path.abspath(__file__))+'/../..')+'/';OUT=SITE+'maps/'
NM=pickle.load(open('names.pkl','rb'))
def avg(b):
    '''average colour of a texture, from its smallest picture'''
    if not b or b[:4]!=b'BLP2':return None
    enc=b[8];alpha=b[9];off=struct.unpack_from('<16I',b,20);sz=struct.unpack_from('<16I',b,84);k=max(i for i in range(16) if sz[i])
    if enc==2:
        o=off[k]+(8 if alpha>1 else 0);a,c=struct.unpack_from('<2H',b,o);f=lambda v:np.array([(v>>11)*255/31,(v>>5&63)*255/63,(v&31)*255/31]);return (f(a)+f(c))/2
    if enc==1:
        p=np.frombuffer(b,'u1',1024,148).reshape(-1,4);i=np.frombuffer(b,'u1',1,off[k]);return p[i][0,2::-1].astype(float)
    if enc==3:return np.frombuffer(b,'u1',4,off[k])[2::-1].astype(float)
PAL=[('snow|ice|frost',(236,240,244)),('lava|magma|ember',(150,84,58)),('ash|burnt|char|scorch|blackrock',(128,112,100)),('plague|blight|fungus|slime',(160,146,92)),
 ('sand|beach|desert|shore|dune|salt|tanaris|silithus',(232,208,146)),('jungle|fern|leaf|leaves|clover',(120,146,72)),('moss',(134,148,84)),('mudgrass|dirtgrass|grassdirt',(158,152,92)),('grass|weed|flower|crop|field|root|vine',(140,160,82)),
 ('mud|muck|swamp|bog|marsh|wet',(130,122,84)),('rock|cliff|stone|crack|gravel|pebble|cobble|brick|road',(172,154,128)),('barrens|durotar|badland|thousand|desolace|searing',(206,158,104)),
 ('dirt|base|ground|soil|earth',(182,150,102)),('elwynn|westfall|hillsbrad|arathi|mulgore|feralas|ashenvale|teldrassil|stranglethorn',(146,158,86)),('.tileset',(190,168,122))]
# Outland and Northrend: the land's own tint, by texture folder or name (mixed with the colour above)
TINT=[('shadowmoon',(74,84,66)),('expansion01.hellfire|tileset.outland.',(190,92,58)),('netherstorm',(170,128,176)),('zang',(112,150,150)),('blade',(176,128,98)),('bonewaste|bonedust',(226,214,190)),('nagrand',(150,176,82)),('terok',(118,138,96)),('icecrown|icecrownglacier',(196,206,218)),('grizzly',(140,140,82)),('howling|fjord',(150,152,92)),('dragonblight',(226,230,232)),('borean|tundra',(188,172,116)),('sholazar',(112,156,70)),('zuldrak|zul_drak',(180,180,160)),('stormpeaks|storm_peaks',(216,222,230)),('crystalsong',(178,150,190))]
TX={}
def shade(i,m):
    try:v=avg(LD.Saved({'mop':'net_mop','retail':'net_ret'}[LD.src(m)]).get(i))
    except Exception:return None
    if v is None or v.max()<4:return None
    v=v*(1.25+45/(v.mean()+20));v=v.mean()+(v-v.mean())*.72;return tuple(np.clip(v,0,250))   # brighter: these are drawn dark, for the game's own lighting
def paint(m):
    D=np.load(f'out/{m}.npz');H=D['H'];h,w=H.shape;y0,x0=D['org'];G=D['G'];o=np.load(f'out/{m}.walk.npy');FL=np.load(f'out/{m}.floor.npy',mmap_mode='r')
    has=np.kron(D['HAS'],np.ones((128,128),bool))[:h,:w] if D['HAS'].shape[0]*128==h else H>-9000
    ids=np.unique(G);lut=np.zeros((int(ids.max())+1 if ids.max()<5e7 else 1,3),'f4')
    ok=0
    for i in ids:
        f=NM.get(int(i),'') if i else '';n=f.split('/')[-1];c=next((c for r,c in PAL if re.search(r,n)),None) or next((c for r,c in PAL if re.search(r,f)),None);ok+=c is not None
        k=next((k for r,k in TINT if re.search(r,f)),None) if m in(530,571) else None
        if k is not None:c=tuple(.22*a+.78*b for a,b in zip(c or k,k))
        if m in LD.NEW and m not in(200,201,531,532):   # the true average colour of each ground texture
            v=TX.setdefault(int(i),None) if int(i) in TX else TX.setdefault(int(i),shade(int(i),m))
            if v is not None:c=v
        lut[i]=c if c is not None else (1,2,3)
    print('ground textures with a colour',ok,'of',len(ids))
    hole=np.isin(G,ids[(lut[ids]==(1,2,3)).all(1)])
    if hole.any():
        ij=nd.distance_transform_edt(hole,return_distances=False,return_indices=True);G=G[tuple(ij)]
    col=lut[G];col=np.stack([nd.gaussian_filter(col[...,k],4) for k in range(3)],2)
    lum=col.mean(2,keepdims=True);sat=(col-lum)*1.15;t=np.clip(lum/255,.35,.95);paper=np.array([228,210,170.]);col=paper*(.55+.52*t)+sat*.62
    gy,gx=np.gradient(nd.gaussian_filter(H,1),U);gx*=.62;gy*=.62;L=(gx*.55+gy*.75+.8)/np.sqrt(gx**2+gy**2+1);col*=np.clip(.40+.76*L,.55,1.2)[...,None]
    cliff=np.clip((np.hypot(gx,gy)-.7)/1.1,0,1)[...,None];col=col*(1-cliff*.38)+np.array([92,70,48.])*cliff*.38
    R=np.clip(nd.gaussian_filter(D['R'],.7)*1.7-.2,0,1)[...,None]*.95;col=col*(1-R)+np.array([250,233,190.])*R
    edge=nd.gaussian_filter((D['R']>.4).astype('f4'),1.6);edge=np.clip(edge*(1-R[...,0])*1.7,0,.62)[...,None];col=col*(1-edge)+np.array([96,66,34.])*edge
    im=Image.fromarray(np.clip(col,0,255).astype('u1'));dr=ImageDraw.Draw(im,'RGBA')
    wm,mm=pickle.load(open(f'out/{m}.obj','rb'));n=0;rng=np.random.default_rng(1);X=lambda q:((32-x0)*128*U-(Z-q[2]))/U;Y=lambda q:((32-y0)*128*U-(Z-q[4]))/U
    T=[]
    for q in mm:
        f=NM.get(q[0],'').split('/')[-1]
        if 'tree' in f and not any(k in f for k in('stump','log','house','root','branch','fallen','trunk')):T.append((Y(q),X(q),q[8]/1024,f))
    for y,x,s,f in sorted(T):
        r=min(4.2,max(1.5,2.1*s));c=(58,84,44) if not any(k in f for k in('dead','burnt','bare','ashen')) else (86,68,50);c=tuple(int(v+rng.integers(-9,10)) for v in c)
        dr.ellipse((x-r+1,y-r+1.6,x+r+1,y+r+1.6),fill=(40,28,14,70));dr.ellipse((x-r,y-r,x+r,y+r),fill=c+(205,));dr.ellipse((x-r*.7,y-r*.8,x+r*.1,y),fill=tuple(v+30 for v in c)+(150,))
    col=np.asarray(im).astype('f4')
    if m==533:   # everything under water: bluer with depth
        a=np.clip(.42+np.clip(-H,0,1500)/1500*.5,0,.92)[...,None]*(H<0)[...,None];col=col*(1-a)+(np.array([92,150,160.])*(1-a)+np.array([26,58,84.])*a)*a
    W=D['W'];wet=(W>H+.3)|~has
    if m==2991:
        play=nd.distance_transform_edt(~nd.binary_fill_holes(nd.binary_closing(np.pad(o>0,40),iterations=30))[40:-40,40:-40])<14;has&=play;wet|=~play
    void=None;out=None
    if m in LD.CAVE|LD.VOID:
        p=o>0;q=nd.zoom(p,.25,order=0);q=nd.binary_closing(np.pad(q,30),iterations=20)[30:-30,30:-30];q=nd.binary_dilation(nd.binary_fill_holes(q),iterations=8)
        if m in LD.ROUND:
            a,b,r_=LD.ROUND[m];yy,xx=np.ogrid[:q.shape[0],:q.shape[1]];q=np.hypot((32-y0)*128*U-yy*4*U-a,(32-x0)*128*U-xx*4*U-b)<r_
        out=~(nd.gaussian_filter(nd.zoom(q.astype('f4'),[a/b for a,b in zip(p.shape,q.shape)],order=1),5)>.5);out&=~p
        if m==1669:out|=np.load(f'out/{m}.ho.npy')&~p   # Argus: the squares of filler ground solve.py took out
        has=has&~out
        if m in LD.VOID:void=out;wet|=out
    if m==530:   # Outland hangs in the void
        void=(H<-60)|~has;void|=nd.binary_dilation(void&(nd.gaussian_filter(void.astype('f4'),6)>.5),iterations=3);void&=~(o>0);l_,_=nd.label(~void);s_=np.bincount(l_.ravel());void|=s_[l_]<2500;has&=~void;wet|=void
    dep=np.where(has,np.clip((W-H)/45,0,1),1.)[...,None];import csv
    hot=np.isin(D['LT'],[int(r['ID']) for r in csv.DictReader(open(F.table('liquid',m),encoding='utf-8')) if r['SoundBank']=='2'])&wet&has
    dep=nd.gaussian_filter(dep[...,0],3)[...,None];sea=np.array([143,186,180.])*(1-dep)+np.array([84,136,146.])*dep;sea=np.where(hot[...,None],np.array([206,92,38.]),sea);a=nd.gaussian_filter(wet.astype('f4'),.6)[...,None];col=col*(1-a)+sea*a
    if void is not None:
        f_=nd.distance_transform_edt(void);n_=nd.gaussian_filter(np.random.default_rng(3).normal(size=void.shape),14);n_/=np.abs(n_).max();v_=np.array([72,54,92.])*(1+.45*n_[...,None])*np.clip(1.15-f_/500,.55,1)[...,None];a=nd.gaussian_filter(void.astype('f4'),.8)[...,None];col=col*(1-a)+v_*a
    if out is not None and void is None:   # solid rock around a cavern
        f_=nd.distance_transform_edt(out);n_=nd.gaussian_filter(np.random.default_rng(3).normal(size=out.shape),5);n_/=np.abs(n_).max();v_=np.array([70,56,46.])*(1+.3*n_[...,None])*np.clip(1.1-f_/260,.6,1)[...,None];a=nd.gaussian_filter(out.astype('f4'),.8)[...,None];col=col*(1-a)+v_*a
        wet&=~out;e_=nd.gaussian_filter((out^nd.binary_erosion(out)).astype('f4'),.8)[...,None];col=col*(1-e_*.8)+np.array([34,24,16.])*e_*.8
    solid=nd.binary_opening(~wet,iterations=4);stray=~wet&(nd.distance_transform_edt(~solid)>60);wet|=stray;col[stray]=(84,136,146) if void is None else (58,44,76)
    big=nd.binary_opening(wet,iterations=2);d=nd.distance_transform_edt(wet);shore=nd.gaussian_filter((big^nd.binary_erosion(big)).astype('f4'),.7)[...,None];col=col*(1-shore*.75)+np.array([70,50,30.])*shore*.75
    far=nd.distance_transform_edt(~nd.binary_dilation(~wet,iterations=1));  # old-map ripple lines along the coast
    for k,s in() if void is not None else ((9,.30),(18,.20),(30,.12)):r_=(np.abs(far-k)<.8)&wet;col[r_]=col[r_]*(1-s)+np.array([40,80,90.])*s
    top=FL[...,0].copy()
    for k in range(1,FL.shape[2]):v=FL[...,k];top=np.fmax(top,v)
    bld=np.nan_to_num(top-np.maximum(H,np.where(W>H,W,H)),nan=-99)>1.2;bld=nd.binary_opening(bld,iterations=1)|(bld&(o==4));bld&=True if out is None else ~out;floor=(o==4)&~bld
    be=nd.binary_dilation(bld)&~bld;col[bld]=col[bld]*.25+np.array([172,132,88.])*.75;col[be]=col[be]*.35+np.array([66,42,22.])*.65
    cw=nd.binary_opening(bld&(o>0),iterations=1);col[cw]=col[cw]*.3+np.array([236,208,154.])*.7;we=nd.binary_dilation(cw)&bld&~cw;col[we]=col[we]*.45+np.array([84,54,28.])*.55
    under=floor;ue=nd.binary_dilation(under)&~under&~bld;col[under]=col[under]*.2+np.array([232,205,150.])*.8;col[ue]=col[ue]*.4+np.array([66,42,22.])*.6
    im=Image.fromarray(np.clip(col,0,255).astype('u1'));return im,(32-y0)*128*U,(32-x0)*128*U,(~wet if out is None else ~out)
SEA=lambda m:(58,44,76) if m==530 or m in LD.VOID else (52,41,33) if m in LD.CAVE else (84,136,146)
def tiles(m):
    im,X,Y,land=paint(m);l,_=nd.label(nd.binary_dilation(land,iterations=3));sz=np.bincount(l.ravel());land=land&(sz[l]>9000);r=np.where(land.any(1))[0];c=np.where(land.any(0))[0];p=90
    r0,r1,c0,c1=max(0,r[0]-p),min(land.shape[0],r[-1]+p),max(0,c[0]-p),min(land.shape[1],c[-1]+p);im=im.crop((c0,r0,c1,r1));X-=r0*U;Y-=c0*U;im.save(f'out/map{m}.png');shutil.rmtree(f'{OUT}{m}',ignore_errors=True);S=512;tot=0;n=0
    for z in(2,1,0):
        q=im if z==2 else im.resize((max(1,im.width>>(2-z)),max(1,im.height>>(2-z))),Image.LANCZOS)
        if z<2:q=q.filter(ImageFilter.UnsharpMask(1,60,2))
        for a in range(0,q.height,S):
            for b in range(0,q.width,S):
                t=Image.new('RGB',(S,S),SEA(m));t.paste(q.crop((b,a,min(b+S,q.width),min(a+S,q.height))),(0,0))
                if np.asarray(t).std((0,1)).max()<2.5:continue
                f=f'{OUT}{m}/{z}';os.makedirs(f,exist_ok=True);f+=f'/{a//S}_{b//S}.webp';t.save(f,quality=62,method=5);tot+=os.path.getsize(f);n+=1
    i={'x':round(float(X),1),'y':round(float(Y),1),'w':im.width,'h':im.height,'u':round(U,5)};json.dump(i,open(f'out/{m}.idx.json','w'));print(m,i,n,'tiles',tot//1024,'KB')
def index():
    '''maps/index.json : size and tile list of every land'''
    p=OUT+'index.json';I=json.load(open(p)) if os.path.exists(p) else {}
    for m in sorted(d for d in os.listdir(OUT) if d.isdigit()):
        if os.path.exists(f'out/{m}.idx.json'):I[m]=json.load(open(f'out/{m}.idx.json'))|({'bg':'#%02x%02x%02x'%SEA(int(m))} if SEA(int(m))!=(84,136,146) else {})|{'t':{z:sorted(f[:-5] for f in os.listdir(f'{OUT}{m}/{z}')) for z in sorted(os.listdir(OUT+m))}}
    json.dump(I,open(p,'w',newline='\n'),separators=(',',':'));print('index',list(I))
if __name__=='__main__':index() if sys.argv[1]=='index' else tiles(int(sys.argv[1]))
