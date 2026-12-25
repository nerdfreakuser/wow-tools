import csv,pickle,re
use,wm,m2,_=pickle.load(open('use.pkl','rb'));names={}
for r in csv.reader(open('files.csv',encoding='utf-8',errors='ignore'),delimiter=';'):
    if len(r)>1 and r[0].isdigit(): names[int(r[0])]=r[1].lower()
names={k:names.get(k,'') for d in(use,wm,m2) for k in d};pickle.dump((use,wm,m2,names),open('use.pkl','wb'))
print(len(use),'textures, unnamed',sum(not names[k] for k in use),'| wmo unnamed',sum(not names[k] for k in wm),'| m2 unnamed',sum(not names[k] for k in m2))
s=lambda k:re.sub(r'^tileset/(expansion\d+/)?|(_s)?\.blp$','',names[k])
R='road|cobble|brick|path|pav|street|tile$|flagstone|trail'
print('ROADY',[(s(k),v) for k,v in use.most_common() if re.search(R,names[k].split('/')[-1])])
print('DIRT',[(s(k),v) for k,v in use.most_common() if re.search('dirt',names[k]) and not re.search(R,names[k].split('/')[-1])][:70])
print('unnamed',[(k,v) for k,v in use.most_common() if not names[k]][:30])
print('bridges',[names[k].split('/')[-1] for k in wm if re.search('bridge|span|tunnel|dock|pass|gate',names[k])])
