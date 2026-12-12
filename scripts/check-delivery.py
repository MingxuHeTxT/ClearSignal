"""Check relative links, archival safety boundaries and portable Office media."""
from pathlib import Path
from urllib.parse import unquote
from xml.etree import ElementTree as ET
from zipfile import ZipFile
import json
import re
import posixpath

base = Path(__file__).resolve().parents[1]
out = base / '项目成果合集'
errors = []
count = 0
for file in [*base.glob('*.md'), *(base/'docs').glob('*.md'), *(base/'deliverables').glob('*.md'), *(base/'OLD').glob('*.md'), *out.rglob('*.md')]:
    source = file.read_text(encoding='utf-8')
    for url in re.findall(r'(?:\]\(|(?:href|src)=")([^\)"]+)', source):
        if '://' in url:
            continue
        name, _, anchor = unquote(url).partition('#')
        target = (file.parent / name).resolve() if name else file
        count += 1
        if not target.exists() or not target.is_relative_to(base):
            errors.append((file.name,url))
        elif anchor and target.suffix == '.md':
            headings = re.findall(r'^#+ (.+)$',target.read_text(encoding='utf-8'),re.M)
            if anchor not in [re.sub(r'[^\w -]', '', title.lower()).replace(' ','-') for title in headings]:
                errors.append((file.name,url))
        if (file.is_relative_to(out) or file == base / 'README.md') and 'OLD' in target.parts and target.name != 'README.md':
            errors.append((file.name,'stale artifact',url))
print('Relative references',count,'errors',errors)
assert not errors
clips = json.loads((out/'演示素材清单.json').read_text(encoding='utf-8'))['clips']
ppt = next(out.rglob('*.pptx'))
with ZipFile(ppt) as z:
    assert not z.testzip()
    size = ET.fromstring(z.read('ppt/presentation.xml')).find('{*}sldSz')
    assert int(size.get('cx'))*9 == int(size.get('cy'))*16
    slides = [s for s in z.namelist() if re.fullmatch('ppt/slides/slide[0-9]+.xml',s)]
    assert len(slides)==16
    movies = {5:1,8:8,9:11,10:12,12:20}
    animations = {6:18,7:5,11:15}
    for page, clip in {**movies,**animations}.items():
        rels = ET.fromstring(z.read(f'ppt/slides/_rels/slide{page}.xml.rels'))
        relpaths = {posixpath.normpath(posixpath.join('ppt/slides',r.get('Target'))).lstrip('/') for r in rels}
        kind, folder = ('mp4','03_功能演示视频') if page in movies else ('gif','02_功能演示GIF')
        expected = out/folder/clips[clip-1][kind]
        target, = [n for n in relpaths if n.endswith('.'+kind)]
        assert z.read(target) == expected.read_bytes(), (page,target)
        if page in movies:
            assert b'ppaction://media' in z.read(f'ppt/slides/slide{page}.xml')
    assert not any(b'TargetMode="External"' in z.read(n) for n in z.namelist() if n.endswith('.rels'))
    titles = json.JSONDecoder().raw_decode((base/'deliverables/build-briefing.mjs').read_text(encoding='utf-8').split('const titles = ',1)[1])[0]
    for i,title in enumerate(titles,1):
        slide = ET.fromstring(z.read(f'ppt/slides/slide{i}.xml'))
        assert title.replace('\n','') in ''.join(slide.itertext()).replace('\n',''), i
with ZipFile(next(out.rglob('*.docx'))) as z:
    assert not z.testzip()
    text = ''.join(ET.fromstring(z.read('word/document.xml')).itertext())
    for title in titles:
        assert title.replace('\n',' · ') in text
    links = [unquote(r.get('Target')) for r in ET.fromstring(z.read('word/_rels/document.xml.rels')) if r.get('TargetMode')=='External']
    assert len(links)==8 and all((ppt.parent/link).is_file() for link in links)
print('16 title pairs, 5 video links, 3 GIFs, 8 Word fallback links OK')

for old in (base / 'OLD').rglob('*.docx'):
    with ZipFile(old) as z:
        for r in ET.fromstring(z.read('word/_rels/document.xml.rels')):
            if r.get('TargetMode') == 'External':
                assert (old.parent / unquote(r.get('Target'))).is_file()
print('Archive speaker links OK')
