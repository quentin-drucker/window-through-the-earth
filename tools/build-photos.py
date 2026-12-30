"""Turns the Poly Haven originals into the small files the page loads.
Usage: python tools/build-photos.py <folder with *.hdr> <folder with 2k texture jpgs>
Panoramas keep their highlights: each value c is stored as (c / (1 + c)) ** (1 / 2.2), which the shader undoes."""
import json, sys, urllib.request
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path
import numpy as np
from PIL import Image

OUT = Path(__file__).parent.parent / 'public/photos'


def read_hdr(path):
    raw = path.read_bytes()
    head, rest = raw.split(b'\n\n', 1)
    size, data = rest.split(b'\n', 1)
    h, w = int(size.split()[1]), int(size.split()[3])
    d, p, out = np.frombuffer(data, np.uint8), 0, np.empty((h, 4, w), np.uint8)
    for y in range(h):
        assert d[p] == 2 and d[p + 1] == 2, 'only run-length encoded files'
        p += 4
        for c in range(4):
            x, row = 0, out[y, c]
            while x < w:
                n = int(d[p])
                if n > 128:
                    row[x:x + n - 128] = d[p + 1]; x += n - 128; p += 2
                else:
                    row[x:x + n] = d[p + 1:p + 1 + n]; x += n; p += n + 1
    rgb = out[:, :3].transpose(0, 2, 1).astype(np.float32)
    return rgb * np.ldexp(1.0, out[:, 3].astype(int) - 136)[..., None].astype(np.float32)


def panorama(path):
    c = read_hdr(path); h, w, _ = c.shape
    lum = c @ np.array([.2126, .7152, .0722], np.float32)
    band = lum[int(h * .2):int(h * .75)]
    c *= .34 / np.exp(np.log(band + 1e-4).mean())  # same middle brightness for all; the shader sets day or night
    enc = lambda a: Image.fromarray((np.clip(a / (1 + a), 0, 1) ** (1 / 2.2) * 255 + .5).astype(np.uint8))
    enc(c).save(OUT / f'{path.stem}.webp', quality=80, method=5)
    enc(c.reshape(h // 4, 4, w // 4, 4, 3).mean((1, 3))).save(OUT / f'{path.stem}-small.webp', quality=78, method=5)
    weight = np.sin((np.arange(h) + .5) / h * np.pi)[:, None, None]
    mean = lambda a, k: [round(float(v), 3) for v in np.minimum((a * k).sum((0, 1)) / (k.sum() * a.shape[1]), 8)]
    info = json.load(urllib.request.urlopen(urllib.request.Request(f'https://api.polyhaven.com/info/{path.stem}', headers={'User-Agent': 'asset-lookup'})))
    return path.stem, {'sky': mean(c[:h // 2], weight[:h // 2]), 'ground': mean(c[h // 2:], weight[h // 2:]), 'at': info.get('coords'), 'by': list(info['authors'])}


def texture(folder, name):
    load = lambda k, m: np.asarray(Image.open(folder / f'{name}_{k}.jpg').convert(m).resize((1024, 1024), Image.LANCZOS), np.float32)
    Image.fromarray(load('d', 'RGB').astype(np.uint8)).save(OUT / f'{name}.webp', quality=84, method=5)
    n, h = load('n', 'RGB'), load('h', 'L')
    lo, hi = np.percentile(h, (1, 99))
    n[..., 2] = np.clip((h - lo) / (hi - lo), 0, 1) * 255  # the normal's z is rebuilt in the shader; height takes its place
    Image.fromarray(n.astype(np.uint8)).save(OUT / f'{name}-relief.webp', quality=88, method=5)


if __name__ == '__main__':
    photos, textures = map(Path, sys.argv[1:3]); OUT.mkdir(parents=True, exist_ok=True)
    with ProcessPoolExecutor(6) as pool:
        for n in sorted({p.stem.rsplit('_', 1)[0] for p in textures.glob('*_d.jpg')}): pool.submit(texture, textures, n)
        meta = dict(pool.map(panorama, sorted(photos.glob('*.hdr'))))
    (Path(__file__).parent.parent / 'src/photos.json').write_text(json.dumps(meta, indent=1) + '\n')
    print(json.dumps(meta))
