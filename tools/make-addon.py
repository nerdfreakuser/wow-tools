"""Builds downloads/WoWRoutePlanner.zip, the in-game addon, from addon/.  python tools/make-addon.py"""
import pathlib, re, zipfile
root = pathlib.Path(__file__).resolve().parent.parent; src = root / 'addon'; toc = (src / 'WoWRoutePlanner/WoWRoutePlanner.toc').read_text(encoding='utf-8')
version = re.search(r'^## Version: (\S+)', toc, re.M).group(1)
assert f'RP.version = "{version}"' in (src / 'WoWRoutePlanner/Core/Init.lua').read_text(encoding='utf-8'), 'versions differ'
for line in toc.splitlines():
  if line and line[0] != '#': assert (src / 'WoWRoutePlanner' / line.replace('\\', '/')).exists(), line
out = root / 'downloads/WoWRoutePlanner.zip'; out.parent.mkdir(exist_ok=True)
with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED, compresslevel=9) as z:
  for p in sorted(q for q in src.rglob('*') if q.is_file()):  # fixed date, so an unchanged addon gives an identical file
    i = zipfile.ZipInfo(p.relative_to(src).as_posix(), (2026, 1, 1, 0, 0, 0)); i.compress_type = zipfile.ZIP_DEFLATED; i.external_attr = 0o644 << 16
    b = p.read_bytes(); z.writestr(i, b if p.suffix == '.tga' else b.replace(b'\r\n', b'\n'))
print(out.name, version, out.stat().st_size // 1024, 'KB')
