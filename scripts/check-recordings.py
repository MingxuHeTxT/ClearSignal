"""Decode each real recording, verify pairs and write the presentation usage index."""
from pathlib import Path
import json
from subprocess import check_output, run
from hashlib import sha256

root = Path(__file__).resolve().parents[1]
out = root / '项目成果合集'
plan = json.loads((root / 'scripts/media-plan.json').read_text(encoding='utf-8'))
clips = json.loads((out / '演示素材清单.json').read_text(encoding='utf-8'))['clips']
assert [c['id'] for c in clips] == [c['id'] for c in plan]
archive = {sha256(f.read_bytes()).hexdigest() for f in (root/'OLD').rglob('*') if f.suffix in ('.mp4','.gif')}
index = ['# 功能演示索引', '', '每行的动图与视频来自同一段 Chrome 实录。视频为 1920×1080，动图为 960×540。页码为推荐使用位置，正式嵌入清单见[现场指南](01_项目汇报/现场演示指南.md)。', '',
         '| 操作 | 数据来源 | GIF 秒 | MP4 秒 | 汇报页 |', '| --- | --- | ---: | ---: | ---: |']
for c, spec in zip(clips, plan):
    assert all(c[k] == v for k, v in spec.items())
    lengths = []
    for kind, directory in [('gif','02_功能演示GIF'), ('mp4','03_功能演示视频')]:
        f = out / directory / c[kind]
        assert f.stat().st_size == c[kind+'Bytes'] and f.stem == c['name']
        digest = sha256(f.read_bytes()).hexdigest()
        assert digest not in archive, f
        archive.add(digest)
        check = json.loads(check_output(['ffprobe','-v','error','-show_entries','stream=width,height,pix_fmt,codec_name:format=duration','-of','json',str(f)]))
        stream, = check['streams']
        if kind == 'gif':
            assert (stream['width'],stream['height'],stream['codec_name']) == (960,540,'gif')
        else:
            assert (stream['width'],stream['height'],stream['codec_name'],stream['pix_fmt']) == (1920,1080,'h264','yuv420p')
        run(['ffmpeg','-v','error','-xerror','-threads','3','-i',str(f),'-f','null','-'],check=True)
        lengths.append(float(check['format']['duration']))
    assert abs(lengths[0] - lengths[1]) < .3 and min(lengths)>4
    index.append(f"| {c['name']} | {c['scene']} | [{lengths[0]:.1f}](02_功能演示GIF/{c['gif']}) | [{lengths[1]:.1f}](03_功能演示视频/{c['mp4']}) | {c['slide']} |")
    print(c['id'], lengths,flush=True)
(out/'功能演示索引.md').write_text('\n'.join(index)+'\n',encoding='utf-8')
