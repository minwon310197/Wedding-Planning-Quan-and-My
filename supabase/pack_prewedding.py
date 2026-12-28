"""Pack a round of local Vietnamese review reports for private Storage. Requires Pillow."""
import argparse
import base64
import html
import io
import json
import re
from pathlib import Path

from PIL import Image

def encode(data):
    return 'data:image/jpeg;base64,' + base64.b64encode(data).decode('ascii')

def thumbnail(pair):
    images = [Image.open(io.BytesIO(base64.b64decode(url.split(',')[1]))) for url in pair]
    for im in images:
        im.thumbnail((240, 360), Image.Resampling.LANCZOS)
    canvas = Image.new('RGB', (sum(i.width for i in images)+2, max(i.height for i in images)), '#ffffff')
    canvas.paste(images[0])
    canvas.paste(images[1], (images[0].width+2, 0))
    stream = io.BytesIO()
    canvas.save(stream, 'JPEG', quality=82, optimize=True)
    return encode(stream.getvalue())

def pack(path, output, category):
    if not re.fullmatch('[A-Za-z0-9_-]+', path.stem):
        raise ValueError(path.name)
    source = path.read_text(encoding='utf-8')
    title, = re.findall('<h1>(.*?)</h1>', source)
    color, face, bg, ask = re.findall('<p>(.*?)</p>', source)
    zoom1, zoom2, full1, full2 = re.findall('src="(data:image/jpeg;base64,[^"]+)"', source)
    detail = dict(full=[full1, full2], zoom=[zoom1, zoom2])
    for url in (zoom1, zoom2, full1, full2):
        Image.open(io.BytesIO(base64.b64decode(url.split(',')[1], validate=True))).verify()
    values = [float(v.replace(',', '.')) for v in re.findall(r'<td>([0-9,]+)%?</td>', source)]
    sizes = re.findall(r'([0-9]+ × [0-9]+) px', source)
    if len(values)!=6 or len(sizes)!=2:
        raise ValueError(path.name)
    (output / (path.stem+'.json')).write_text(json.dumps(detail), encoding='utf-8')
    fields = dict(title=title, color=color, face=face, bg=bg, ask=ask)
    return dict(code=path.stem, thumb=thumbnail(detail['full']), category=category,
                metrics=[values[::2], values[1::2]], sizes=sizes,
                **{k:html.unescape(v) for k,v in fields.items()})

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('reports', type=Path)
    parser.add_argument('round', type=int)
    parser.add_argument('--categories', type=Path, help='Optional JSON mapping photo codes to issue labels')
    args = parser.parse_args()
    root = Path(__file__).resolve().parents[1] / '.private' / 'prewedding'
    index = root / 'manifest.json'
    manifest = json.loads(index.read_text(encoding='utf-8')) if index.exists() else {'rounds':[]}
    files = sorted(args.reports.glob('*.html'))
    if not files or args.round<1 or any(r['id']==args.round for r in manifest['rounds']):
        parser.error('Missing reports or duplicate/invalid round')
    categories = json.loads(args.categories.read_text(encoding='utf-8-sig')) if args.categories else {}
    dest = root / str(args.round)
    dest.mkdir(parents=True, exist_ok=False)
    photos = [pack(p, dest, categories.get(p.stem, 'Tổng hợp')) for p in files]
    manifest['rounds'].insert(0, dict(id=args.round, title=f'Đợt {args.round}', photos=photos))
    index.write_text(json.dumps(manifest, ensure_ascii=False), encoding='utf-8')
    print(len(photos), 'reports ready. Upload round folder first and private manifest last.')

if __name__=='__main__':
    main()
