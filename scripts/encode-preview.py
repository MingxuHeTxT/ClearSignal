"""Encode ClearSignal browser captures as looping GIFs with Pillow."""

import argparse
import json
from pathlib import Path

from PIL import Image, ImageSequence


def encode(directory: Path, output: Path, width: int = 1080) -> dict:
    manifest = json.loads((directory / 'frames.json').read_text(encoding='utf-8'))
    height = round(manifest['height'] * width / manifest['width'])
    frames = []
    for record in manifest['frames']:
        with Image.open(directory / record['file']) as frame:
            frames.append(frame.convert('RGB').resize((width, height), Image.Resampling.LANCZOS))

    samples = frames[::max(1, len(frames) // 12)]
    atlas = Image.new('RGB', (width // 3, (height // 3) * len(samples)))
    for index, sample in enumerate(samples):
        atlas.paste(sample.resize((width // 3, height // 3)), (0, (height // 3) * index))
    palette = atlas.quantize(colors=160)
    indexed = [frame.quantize(palette=palette, dither=Image.Dither.NONE) for frame in frames]
    durations = [record['durationMs'] if 'durationMs' in record else manifest['frameMs']
                 for record in manifest['frames']]
    if 'durationMs' not in manifest['frames'][-1]:
        durations[-1] += 600
    output.parent.mkdir(parents=True, exist_ok=True)
    indexed[0].save(output, save_all=True, append_images=indexed[1:], duration=durations, loop=0, optimize=True)
    return manifest


def encode_batch(directory: Path, output: Path, width: int) -> None:
    captures = sorted(directory.glob('*/frames.json'))
    if not captures:
        raise ValueError(f'未找到录制帧：{directory}')
    clips = []
    for path in captures:
        capture = path.parent
        gif = output / f'{capture.name}.gif'
        source = encode(capture, gif, width)
        with Image.open(gif) as image:
            duration = sum(frame.info['duration'] for frame in ImageSequence.Iterator(image))
            if duration != source['durationMs'] or image.n_frames < 2 or image.info.get('loop') != 0:
                raise ValueError(f'GIF 验证失败：{gif}')
            clip = {
                'file': gif.name,
                'width': image.width,
                'height': image.height,
                'durationMs': duration,
                'frames': image.n_frames,
                'bytes': gif.stat().st_size,
                'sourceWidth': source['width'],
                'sourceHeight': source['height'],
            }
            if capture.name == 'signal-pulse':
                clip['pulseTransitionFrames'] = sum(
                    frame['signal']['exiting'] and frame['signal']['entering'] < 1 for frame in source['frames'])
            print(f'{gif.name} · {image.n_frames} 帧 · {duration / 1000:.2f} 秒 · {gif.stat().st_size:,} B')
            clips.append(clip)
    (output / 'manifest.json').write_text(json.dumps({'clips': clips}, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('directory', type=Path)
    parser.add_argument('output', type=Path)
    parser.add_argument('--width', type=int, default=1080)
    parser.add_argument('--batch', action='store_true', help='encode and verify a directory of final browser captures')
    args = parser.parse_args()
    if args.batch:
        encode_batch(args.directory, args.output, args.width)
    else:
        encode(args.directory, args.output, args.width)
