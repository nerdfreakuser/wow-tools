"""Every land with a real map: ground/<id>.bin and maps/<id>/. The id is the game's map number, except where one map number needs several drawings:
100, 101  Eastern Kingdoms and Kalimdor as Cataclysm left them (Mists)     200, 201  the same two in Retail
531 Quel'Thalas, 532 Azuremyst Isles (corners of Outland's map, 530)       533  Vashj'ir's sea floor (corner of map 0)
src: where the terrain is read from. forever = the installed game, wrath = net.py, mop and retail = cdn.py (Blizzard's download servers)."""
import csv,json,os
SITE=os.path.normpath(os.path.dirname(os.path.abspath(__file__))+'/../..')+'/'
OLD={0:(775971,'forever'),1:(782779,'forever'),2991:(7198644,'forever'),530:(828395,'wrath'),571:(822688,'wrath'),100:(775971,'mop'),101:(782779,'mop')}
# tile rows and columns, for corners of a bigger map
PART={530:lambda y,x:18<y<47 and x<34,531:lambda y,x:5<y<21 and x>38 and (y<20 or x<46),532:lambda y,x:30<y<45 and x>46,533:lambda y,x:36<y<48 and 14<x<28}
NEW={531:(828395,'mop',530),532:(828395,'mop',530),533:(775971,'mop',0),870:(805681,'mop',870),646:(816934,'mop',646),732:(815182,'mop',732),200:(775971,'retail',0),201:(782779,'retail',1)}
for i,w in {1116:842315,1464:1107657,1220:957721,1669:1516755,1642:1436413,1643:1433921,1718:1574136,2222:2852007,2374:3546386,2444:3694921,2454:3846618,2548:4540375,2552:4540695,2601:4914790,2706:5498355,2127:2366712,2738:5665807,2694:5413167,2771:5803806,2735:5660542,2736:5660543,2916:6712263,3047:7576513,3075:7735346}.items():NEW[i]=(w,'retail',i)
wdt=lambda i:(OLD.get(i) or NEW[i])[0]
src=lambda i:(OLD.get(i) or NEW[i])[1]
def game(i):return NEW[i][2] if i in NEW else i-100 if i in(100,101) else i   # the game's map number
table=lambda n,i:n+{'forever':'','wrath':'_wrath','mop':'_mop','retail':'_ret'}[src(i)]+'.csv'
data=lambda i:json.load(open(SITE+'data/'+src(i)+'.json',encoding='utf-8'))
def keep(i):
    '''which tiles belong to this land'''
    if i in PART:return PART[i]
    if i not in NEW or i in(200,201):return lambda y,x:True
    d=data(i);B=[z[2:6] for z in d['zones'] if z[1]==game(i)]+[(p[3]-300,p[4]-300,p[3]+300,p[4]+300) for p in d['pts'] if p[2]==game(i)]
    S=set()
    for x0,y0,x1,y1 in B:
        for r in range(int(32-(x1+100)/533.333),int(32-(x0-100)/533.333)+1):
            for c in range(int(32-(y1+100)/533.333),int(32-(y0-100)/533.333)+1):S.add((r,c))
    return lambda y,x:(y,x) in S
_C={}
def cdn(i):
    s=src(i)
    if s not in _C:
        import cdn as D
        b,c,v=D.product({'mop':'wow_classic','retail':'wow'}[s]);_C[s]=D.Cdn(b,c,{'mop':'net_mop','retail':'net_ret'}[s])
    return _C[s]
class Saved:
    '''files already downloaded'''
    def __init__(s,d):s.d=d
    def get(s,i):
        p=f'{s.d}/{i}'
        return open(p,'rb').read() or None if i and os.path.exists(p) else None
# lands that don't lie in a sea: what surrounds them is drawn as rock, or as the void. Their roofs are left off.
CAVE={646,2454,2601,2694,2706,2916};VOID={1669,2222,2738,3047,3075,2771,2374}
ROUND={646:(1050,550,1720),2706:(5,330,740)}   # draw exactly this circle of the cavern: centre x, y, radius
def roof(m,name,T,over):
    '''is this building a cavern's ceiling or outer shell? T: its triangles, over: their median height above the ground'''
    if m not in CAVE|VOID or not len(T):return False
    import numpy as np
    e=T.reshape(-1,3);d=e.max(0)-e.min(0);a,b=min(d[0],d[1]),max(d[0],d[1])
    if 'shell' in name or b>1700 and 'city' not in name:return True
    if a<150:return False
    n=np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0])[:,2];return bool(np.maximum(n,0).sum()<=.15*np.abs(n).sum() or m in CAVE and over>100 and b>450)
