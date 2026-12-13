# Builds design/ from Figma exports. Usage: python3 scripts/design-export.py <exports-dir> [design-dir]
# <exports-dir> holds app.xml, web.xml, comp.xml (get_metadata of pages 02, 03, 01), sec/<node>.png
# (each mobile and web section at scale 2, node id with "_"), comp/<node>.png (each design system
# section at scale 1) and optional workflow-map.png (page 07 at scale 1). See .claude/skills/design-sync.

import datetime, json, os, re, shutil, sys
import xml.etree.ElementTree as ET
from PIL import Image

Image.MAX_IMAGE_PIXELS = None
SRC = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else '.')
REPO = os.path.abspath(sys.argv[2] if len(sys.argv) > 2 else 'design')
FILE = 'Zn91RbDfi7swH1Nbhb93Hk'
PAD = 40  # Figma pads every section export by 40 px at 1x
APPROVED = re.compile(r'\s*·\s*approved (\d{4}-\d{2}-\d{2})$')
# Web screens are kept at 1x (1440 wide is enough to read); phone screens stay 2x
SCALE_OUT = {'mobile': 2, 'web': 1}
PAGES = [('mobile', 'app.xml', '02 Mobile – Technician'), ('web', 'web.xml', '03 Web – Owner & Dispatcher')]


def link(nid):
    return f'https://www.figma.com/design/{FILE}/Jovi?node-id={nid.replace(":", "-")}'


def slug(s):
    s = s.lower().replace('&', 'and').replace('+', ' ').replace('·', ' ')
    return re.sub(r'[^a-z0-9]+', '-', s).strip('-')


def root_of(path):
    x = open(os.path.join(SRC, path), encoding='utf-8').read()
    return ET.fromstring(x[x.find('<canvas'):x.rfind('>') + 1])


def texts(node):
    return [t.attrib['name'] for t in node.iter('text')]


def save(im, path):
    # Flat UI art: 256 colours without dithering keeps text sharp and files ~3x smaller
    im.convert('RGB').quantize(colors=256, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).save(
        path, optimize=True)


def screen_parts(name):
    parts = [p.strip() for p in name.split('/')]
    if len(parts) >= 4:  # "<Platform> / <Flow> / <Screen> / <State>"; end-customer pages keep their prefix
        flow = parts[1] if parts[0] in ('Mobile', 'Web') else f'{parts[0]} · {parts[1]}'
        return flow, parts[2], ' / '.join(parts[3:])
    return '', name, ''


def notes_for(sec):
    """Frame name -> (title, note) from 'NEW tag · <name>' frames and '<flow> notes /' frames."""
    out = {}
    for c in sec:
        n = c.attrib.get('name', '')
        if n.startswith('NEW tag · '):
            t = [x for x in texts(c) if x != 'NEW']
            out[n[len('NEW tag · '):]] = (t[0] if t else '', ' '.join(t[1:]), True)
        elif ' notes / ' in n:
            t = texts(c)
            t = t[1:] if t and re.fullmatch(r'[\dWw.]+', t[0]) else t
            out[n.replace(' notes / ', ' / ')] = (t[0] if t else '', ' '.join(t[1:]), False)
    return out


old = {}
if os.path.exists(f'{REPO}/manifest.json'):
    m = json.load(open(f'{REPO}/manifest.json', encoding='utf-8'))
    if m.get('version') == 2:
        old = {g['sectionNodeId']: g for g in m.get('groups', [])}

manifest = {'version': 2, 'figmaFile': f'https://www.figma.com/design/{FILE}',
            'exportedAt': datetime.date.today().isoformat(), 'groups': [], 'components': []}
seen = set()
for platform, xmlf, page in PAGES:
    root = root_of(xmlf)
    for sec in root:
        if sec.tag != 'section' or float(sec.attrib['height']) <= 300:
            continue
        sid, raw = sec.attrib['id'], sec.attrib['name'].strip()
        m = APPROVED.search(raw)
        title = APPROVED.sub('', raw)
        png = os.path.join(SRC, 'sec', sid.replace(':', '_') + '.png')
        if not m or not os.path.exists(png):
            if sid in old:  # keep the last synced version; mark it if its approval was removed
                g = old[sid]
                g['stale'] = not m
                manifest['groups'].append(g)
                seen.add(g['folder'])
                print(('STALE ' if not m else 'KEPT  ') + title)
            else:
                print('SKIP  ' + title + (' (not approved)' if not m else ' (no export)'))
            continue
        folder = f'{platform}/{slug(title)}'
        seen.add(folder)
        out = os.path.join(REPO, folder)
        shutil.rmtree(out, ignore_errors=True)
        os.makedirs(out)
        sheet = Image.open(png)
        k = sheet.width / (float(sec.attrib['width']) + 2 * PAD)
        if abs(sheet.height / (float(sec.attrib['height']) + 2 * PAD) - k) > 0.01:
            sys.exit(f'{title}: export size does not match the metadata. Fetch both again')
        notes = notes_for(sec)
        screens, used = [], set()
        for c in sec:
            n = c.attrib.get('name', '')
            w, h = float(c.attrib['width']), float(c.attrib['height'])
            if c.tag not in ('frame', 'instance') or w < 300 or h < 300 or n.startswith('NEW tag') or ' notes / ' in n:
                continue
            x, y = float(c.attrib['x']) + PAD, float(c.attrib['y']) + PAD
            im = sheet.crop(tuple(round(v * k) for v in (x, y, x + w, y + h)))
            s = SCALE_OUT[platform]
            if round(k) != s:
                im = im.resize((round(w * s), round(h * s)), Image.LANCZOS)
            flow, scr, state = screen_parts(n)
            base = slug(f'{flow} {scr} {state}') or slug(c.attrib['id'])
            if base in used:
                base += '-' + slug(c.attrib['id'])
            used.add(base)
            save(im, os.path.join(out, base + '.png'))
            t, note, new = notes.get(n, ('', '', False))
            screens.append({'id': c.attrib['id'], 'name': n, 'flow': flow, 'screen': scr, 'state': state,
                            'new': new or title.startswith('NEW'), 'title': t, 'notes': note,
                            'image': f'{folder}/{base}.png', 'figma': link(c.attrib['id'])})
        intro = [x for x in texts(sec)[:2]]
        g = {'platform': platform, 'page': page, 'section': title, 'sectionNodeId': sid, 'folder': folder,
             'approved': m.group(1), 'intro': intro[1] if len(intro) > 1 else '', 'stale': False,
             'figma': link(sid), 'screens': screens}
        manifest['groups'].append(g)
        with open(os.path.join(out, 'README.md'), 'w', encoding='utf-8') as f:
            f.write(f'# {title}\n\n{g["intro"]}\n\n{platform.capitalize()} · approved {m.group(1)} · '
                    f'[Figma section]({g["figma"]})\n\n| Screen | Image | Notes | Figma |\n| --- | --- | --- | --- |\n')
            for s in screens:
                label = ' / '.join(p for p in (s['flow'], s['screen'], s['state']) if p)
                tag = '**NEW** ' if s['new'] else ''
                note = (s['title'] + ': ' if s['title'] else '') + s['notes']
                f.write(f'| {tag}{label} | [png]({os.path.basename(s["image"])}) | {note.replace("|", "/")} | '
                        f'[`{s["id"]}`]({s["figma"]}) |\n')
        print(f'OK    {title}: {len(screens)} screens')

# Folders from earlier syncs that no group uses any more (old layout, deleted sections)
for platform in ('mobile', 'web', 'app'):
    base = os.path.join(REPO, platform)
    if os.path.isdir(base):
        for d in os.listdir(base):
            if f'{platform}/{d}' not in seen:
                shutil.rmtree(os.path.join(base, d))
        if not os.listdir(base):
            os.rmdir(base)

# Design system: one picture per section, exported every sync
comp_root = root_of('comp.xml')
cdir = os.path.join(REPO, 'components')
shutil.rmtree(cdir, ignore_errors=True)
os.makedirs(cdir)
secs = sorted((s for s in comp_root if s.tag == 'section'), key=lambda s: float(s.attrib['y']))
for i, sec in enumerate(secs):
    png = os.path.join(SRC, 'comp', sec.attrib['id'].replace(':', '_') + '.png')
    if not os.path.exists(png):
        print('SKIP  component section ' + sec.attrib['name'])
        continue
    name = f'{i:02d}-{slug(sec.attrib["name"].replace("Components · ", ""))}.png'
    save(Image.open(png), os.path.join(cdir, name))
    comps = sorted({c.attrib['name'] for c in sec.iter() if c.tag in ('component', 'component-set', 'symbol')})
    manifest['components'].append({'section': sec.attrib['name'], 'sectionNodeId': sec.attrib['id'],
                                   'image': f'components/{name}', 'figma': link(sec.attrib['id']),
                                   'components': comps})
with open(os.path.join(cdir, 'README.md'), 'w', encoding='utf-8') as f:
    f.write('# Components · Jovi design system\n\nFigma page "01 Design System", one picture per section '
            '(1x). Code names in `@jovi/ui` match these names exactly. Tokens: `../tokens.md`.\n\n'
            '| Section | Image | Components | Figma |\n| --- | --- | --- | --- |\n')
    for c in manifest['components']:
        names = ', '.join(c['components'][:24]) + (' …' if len(c['components']) > 24 else '')
        f.write(f'| {c["section"]} | [png]({os.path.basename(c["image"])}) | {names} | '
                f'[`{c["sectionNodeId"]}`]({c["figma"]}) |\n')

wm = os.path.join(SRC, 'workflow-map.png')
if os.path.exists(wm):
    os.makedirs(os.path.join(REPO, 'workflow'), exist_ok=True)
    save(Image.open(wm), os.path.join(REPO, 'workflow', 'workflow-map.png'))

with open(os.path.join(REPO, 'manifest.json'), 'w', encoding='utf-8') as f:
    json.dump(manifest, f, indent=1, ensure_ascii=False)
    f.write('\n')
# One index for all screens: platform -> flow -> screen -> states (main sections before "States ·")
with open(os.path.join(REPO, 'INDEX.md'), 'w', encoding='utf-8') as f:
    f.write('# Screen index\n\nEvery synced screen by platform, flow and screen. Each state links to its picture. '
            '**NEW** = added in the workflow gap review (2026-12-13). Generated by `scripts/design-export.py`.\n')
    for platform in ('mobile', 'web'):
        f.write(f'\n## {platform.capitalize()}\n')
        flows = {}
        for g in manifest['groups']:
            if g['platform'] != platform:
                continue
            for sc in g['screens']:
                flows.setdefault(sc['flow'] or g['section'], {}).setdefault(sc['screen'], []).append(sc)
        for flow in sorted(flows):
            f.write(f'\n### {flow}\n\n')
            for scr in sorted(flows[flow]):
                items = flows[flow][scr]
                new = ' **NEW**' if any(i['new'] for i in items) else ''
                links = ', '.join(f'[{i["state"] or "default"}]({i["image"]})' for i in items)
                f.write(f'- {scr}{new}: {links}\n')
n = sum(len(g['screens']) for g in manifest['groups'])
print(f'{len(manifest["groups"])} groups, {n} screens, {len(manifest["components"])} component sections')
