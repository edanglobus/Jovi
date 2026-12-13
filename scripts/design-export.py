# Builds design/ from Figma exports. Usage: python3 scripts/design-export.py <exports-dir> [design-dir]
# <exports-dir> holds app.xml, web.xml, comp.xml (get_metadata of each page), sec-<node>.png
# (each section at scale 2) and comp-1x.png (Components page at scale 1). See .claude/skills/design-sync.

import json,re,os,xml.etree.ElementTree as ET
from PIL import Image
Image.MAX_IMAGE_PIXELS=None
import sys
SRC=sys.argv[1] if len(sys.argv)>1 else '.'
REPO=os.path.abspath(sys.argv[2] if len(sys.argv)>2 else 'design')
os.chdir(SRC)
FILE='Zn91RbDfi7swH1Nbhb93Hk'
def link(nid): return f"https://www.figma.com/design/{FILE}/Jovi?node-id={nid.replace(':','-')}"
def slug(s):
    s=s.lower().replace('&','and').replace('+',' ')
    s=re.sub(r'\(v1\)|\(owner\)|\(v0 setup\)','',s)
    return re.sub(r'[^a-z0-9]+','-',s).strip('-')
FEATURES={ # section number -> spec features
 '01':'F1','02':'F2, F3, F17','03':'F4, F6','04':'F7, F2','05':'F5','06':'F11','07':'F9 (Ask Jovi is V1)',
 '08':'F10','09':'F15, F17, F18','10':'F12','11':'F14 (V1)','12':'F18, spec 8.5 Trade Packs',
 'W1':'F7, F9','W2':'F11','W3':'F1, F10','W4':'F5','W5':'F9, F12','W6':'F8','W7':'F18, spec 8.6','W8':'F12 import (V1)','W9':'later version','W10':'F14 (V1)'}
APPROVED=re.compile(r'\s*·\s*approved (\d{4}-\d{2}-\d{2})$')
OLD={}
OLDAT=None; EXPORTED=False
if os.path.exists(f"{REPO}/manifest.json"):
    _m=json.load(open(f"{REPO}/manifest.json")); OLDAT=_m.get('exportedAt')
    OLD={g['sectionNodeId']:g for g in _m.get('groups',[])}
def texts(node): return [t.attrib['name'] for t in node.iter('text')]
manifest={'figmaFile':f'https://www.figma.com/design/{FILE}','exportedAt':__import__('datetime').date.today().isoformat(),'scale':2,'groups':[]}
for kind,xmlf in [('app','app.xml'),('web','web.xml')]:
    x=open(xmlf).read(); root=ET.fromstring(x[x.find('<'):x.rfind('>')+1])
    for sec in root:
        if sec.tag!='section': continue
        sname=sec.attrib['name'].strip()
        if 'Start here' in sname: continue
        m=APPROVED.search(sname)
        if not m:  # only sections the product owner approved in Figma are synced
            if sec.attrib['id'] in OLD:
                o=OLD[sec.attrib['id']]
                if 'approved' in o:  # was approved, marker removed: being edited
                    manifest['groups'].append({**o,'stale':True})
                    print(f"STALE, kept last sync (not approved now): {sname}")
                else:  # synced before the approval rule: still usable
                    manifest['groups'].append(o)
                    print(f"legacy, kept last sync (no marker yet): {sname}")
            else:
                print(f"skip (not approved): {sname}")
            continue
        try: __import__('datetime').date.fromisoformat(m.group(1))
        except ValueError:  # typo in the Figma marker: never write a bad date
            print(f"WARNING: bad approval date {m.group(1)}, kept last sync: {sname}")
            if sec.attrib['id'] in OLD: manifest['groups'].append(OLD[sec.attrib['id']])
            continue
        sname=APPROVED.sub('',sname); num=sname.split(' · ')[0].strip()
        title=sname.split(' · ',1)[1]
        folder=f"{kind}/{num.lower()}-{slug(title)}"
        png=f"sec-{sec.attrib['id'].replace(':','_')}.png"
        if not os.path.exists(png):  # unchanged approved section: no new export, keep last sync
            if sec.attrib['id'] in OLD:
                if OLD[sec.attrib['id']].get('title')!=title:
                    print(f"WARNING: renamed in Figma ({OLD[sec.attrib['id']].get('title')} -> {title}) but no {png}; kept last sync, download it: {sname}")
                    manifest['groups'].append(OLD[sec.attrib['id']]); continue
                prev=OLD[sec.attrib['id']].get('approved')
                if prev!=m.group(1) or OLD[sec.attrib['id']].get('stale'):  # new approval or edited: needs a fresh export
                    print(f"WARNING: approved {m.group(1)} (last sync: {prev or 'no date'}) but no {png}; kept last sync, download it: {sname}")
                    manifest['groups'].append(OLD[sec.attrib['id']]); continue
                manifest['groups'].append(OLD[sec.attrib['id']])
                print(f"unchanged (no {png}), kept last sync: {sname}")
            else:
                print(f"WARNING: approved but no {png} and never synced, download it: {sname}")
            continue
        if sec.attrib['id'] in OLD and OLD[sec.attrib['id']]['folder']!=folder:
            print(f"WARNING: renamed, now in design/{folder}; delete design/{OLD[sec.attrib['id']]['folder']} by hand")
        im=Image.open(png); EXPORTED=True
        kids=list(sec)
        intro=[c.attrib['name'] for c in kids if c.tag=='text']
        labels={}
        for c in kids:
            if c.tag=='frame' and c.attrib['name'].startswith('Label '):
                t=texts(c); labels[c.attrib['name'][6:]]=t
        screens=[]
        os.makedirs(f"{REPO}/{folder}",exist_ok=True)
        for c in kids:
            a=c.attrib
            if c.tag!='frame' or a['name'].startswith('Label '): continue
            code,stitle=[p.strip() for p in a['name'].split('·',1)]
            fx,fy,fw,fh=[float(a[k]) for k in ('x','y','width','height')]
            box=tuple(int(round(v)) for v in ((fx+40)*2,(fy+40)*2,(fx+40+fw)*2,(fy+40+fh)*2))
            fn=f"{code}-{slug(stitle)}.png"
            im.crop(box).save(f"{REPO}/{folder}/{fn}",optimize=True)
            lt=labels.get(code,[])
            desc=[t for t in lt if t not in (code,)][1:] if lt else []
            screens.append({'id':code,'title':stitle,'nodeId':a['id'],'figma':link(a['id']),'image':f"{folder}/{fn}",
                            'size':[int(fw),int(fh)],'notes':' '.join(desc)})
        g={'kind':kind,'id':num,'title':title,'approved':m.group(1),'folder':folder,'features':FEATURES.get(num,''),
           'sectionNodeId':sec.attrib['id'],'figma':link(sec.attrib['id']),'summary':intro[1] if len(intro)>1 else '','screens':screens}
        manifest['groups'].append(g)
        md=[f"# {num} {title}\n",f"Spec: {g['features']} in `agent-os/product/reference/product-spec.md`.  ",
            f"Figma section: {g['figma']}  ",f"Approved: {g['approved']}\n",g['summary']+"\n" if g['summary'] else '',
            "| Screen | What it shows | Size | Figma |","| --- | --- | --- | --- |"]
        for s in screens:
            md.append(f"| [{s['id']} {s['title']}]({os.path.basename(s['image'])}) | {s['notes'].replace('|','/')} | {s['size'][0]}x{s['size'][1]} | [node {s['nodeId']}]({s['figma']}) |")
        md.append("\nImages are 2x exports of the frames. For exact values (spacing, tokens, text) read the\nnode with the Figma MCP (`get_design_context`) before building.\n")
        open(f"{REPO}/{folder}/README.md",'w').write('\n'.join(l for l in md if l is not None))
seen={g['sectionNodeId'] for g in manifest['groups']}
for sid,g in OLD.items():
    if sid not in seen: print(f"WARNING: section {g['id']} {g['title']} ({sid}) is gone from Figma; delete design/{g['folder']} by hand")
# components: crop sections from 1x page
x=open('comp.xml').read(); root=ET.fromstring(x[x.find('<'):x.rfind('>')+1])
page=Image.open('comp-1x.png'); comps=[]
os.makedirs(f"{REPO}/components",exist_ok=True)
for sec in root:
    a=sec.attrib
    if sec.tag!='section' or a['name'].startswith('Archive'): continue
    num,title=[p.strip() for p in a['name'].split('·',1)]
    sx,sy,sw,sh=[float(a[k]) for k in ('x','y','width','height')]
    fn=f"{num}-{slug(title)}.png"
    page.crop((int(sx),int(sy),int(sx+sw),int(sy+sh))).save(f"{REPO}/components/{fn}",optimize=True)
    names=set()
    def walk(n):
        for c in n:
            if c.tag=='symbol':
                names.add(n.attrib['name'] if '=' in c.attrib['name'] else c.attrib['name'])
            else: walk(c)
    walk(sec)
    icons=sorted(n for n in names if n.startswith('Icon/'))
    names=sorted(n for n in names if not n.startswith('Icon/'))+([f"{len(icons)} icons (Icon/*)"] if icons else [])
    comps.append({'id':num,'title':title,'nodeId':a['id'],'figma':link(a['id']),'image':f"components/{fn}",'components':names})
if OLDAT and not EXPORTED:
    manifest['exportedAt']=OLDAT  # no section exported this run: keep the last sync date
manifest['components']=comps
json.dump(manifest,open(f"{REPO}/manifest.json",'w'),indent=2)
md=["# Components (design system)\n","Source page: “Components · Jovi design system”. Images are 1x overviews; read the node",
    "with the Figma MCP for exact values. Code names in `packages/ui` match these names.\n",
    "| Section | Components | Figma |","| --- | --- | --- |"]
for c in comps:
    md.append(f"| [{c['id']} {c['title']}]({os.path.basename(c['image'])}) | {', '.join(c['components'][:30]) or '-'} | [node {c['nodeId']}]({c['figma']}) |")
open(f"{REPO}/components/README.md",'w').write('\n'.join(md)+'\n')
print(len(manifest['groups']), sum(len(g['screens']) for g in manifest['groups']), len(comps))
