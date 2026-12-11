"""Bundle screenshots from capture-replay.mjs into a single GIF using Pillow."""

import argparse
import json
from pathlib import Path

from PIL import Image


def encode(directory: Path, output: Path) -> None:
    manifest = json.loads((directory / 'frames.json').read_text(encoding='utf-8'))
    width = 1080
    height = round(manifest['height'] * width / manifest['width'])
    frames = []
    for record in manifest['frames']:
        with Image.open(directory / record['file']) as frame:
            frames.append(frame.convert('RGB').resize((width, height), Image.Resampling.LANCZOS))

    samples = frames[::max(1, len(frames) // 5)]
    atlas = Image.new('RGB', (width // 3, (height // 3) * len(samples)))
    for index, sample in enumerate(samples):
        atlas.paste(sample.resize((width // 3, height // 3)), (0, (height // 3) * index))
    palette = atlas.quantize(colors=160)
    indexed = [frame.quantize(palette=palette, dither=Image.Dither.NONE) for frame in frames]
    durations = [manifest['frameMs']] * len(frames)
    durations[-1] += 600
    output.parent.mkdir(parents=True, exist_ok=True)
    indexed[0].save(output, save_all=True, append_images=indexed[1:], duration=durations, loop=0, optimize=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('directory', type=Path)
    parser.add_argument('output', type=Path)
    args = parser.parse_args()
    encode(args.directory, args.output)
