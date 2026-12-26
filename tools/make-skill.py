"""Builds downloads/wow-tools-skill.zip, the Claude skill, from skill/ and the site's own files.
Run after changing the engine, data, herb guide or skill/:  python tools/make-skill.py"""
import json, pathlib, re, zipfile
root = pathlib.Path(__file__).resolve().parent.parent
read = lambda p: (root / p).read_text(encoding='utf-8')   # also turns CRLF into LF
md = read('skill/SKILL.md')
desc = re.search(r'^description: (.+)$', md, re.M).group(1)
assert md.startswith('---\nname: wow-tools\n') and len(desc) <= 1024 and not re.search(r'[<>]|: ', desc), 'bad SKILL.md header'

page = read('herbs.html')
data = json.loads(re.search(r'id="guide-data">(.*?)</script>', page, re.S).group(1))
body = page[page.index('function dangersOf('):page.index('/* ---------- shared pieces')]
names = 'DATA ZONES HERBS MAXSKILL MAXLEVEL howMany gives herbsAt fit recommend training areasOf dangersOf difficulty'.split()
logic = ("// Copied from the site's herb guide by tools/make-skill.py\n"
  "const DATA = require('../data/herbs.json');\n"
  "const ZONES = new Map(DATA.zones.map(z => [z.name, z])), HERBS = new Map(DATA.herbs.map(h => [h.name, h]));\n"
  "const MAXSKILL = DATA.meta.professionSkillCap, MAXLEVEL = DATA.meta.levelCap;\n"
  "function arr(v) { return v == null ? [] : Array.isArray(v) ? v : [v]; }\n"
  + body + "module.exports = { " + ', '.join(names) + " };\n")

# .cjs, so the scripts still run inside a project whose package.json says "type": "module"
files = {'SKILL.md': md, 'LICENSE': read('LICENSE'), 'scripts/engine.cjs': read('engine.js'), 'scripts/paths.cjs': read('paths.js'), 'scripts/journey.cjs': read('journey.js'), 'scripts/herb-logic.cjs': logic,
  'data/herbs.json': json.dumps(data, ensure_ascii=False, separators=(',', ':')),
  'CREDITS.md': '# Credits\n\n' + read('README.md').split('## Credits and licence')[1].strip() + '\n\nSource: https://github.com/nerdfreakuser/wow-tools\n'}
for p in ['scripts/route.cjs', 'scripts/herbs.cjs']: files[p] = read('skill/' + p)
for p in sorted((root / 'data').glob('*.json')): files['data/' + p.name] = read(p)
for p in sorted((root / 'ground').glob('*.bin')): files['ground/' + p.name] = p.read_bytes()
out = root / 'downloads/wow-tools-skill.zip'; out.parent.mkdir(exist_ok=True)
with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED, compresslevel=9) as z:
  for name in sorted(files):   # fixed date, so an unchanged skill gives an identical file
    i = zipfile.ZipInfo('wow-tools/' + name, (2026, 1, 1, 0, 0, 0)); i.compress_type = zipfile.ZIP_DEFLATED; i.external_attr = 0o644 << 16
    z.writestr(i, files[name])
print(out.name, out.stat().st_size // 1024, 'KB', len(files), 'files; description', len(desc), 'characters')
