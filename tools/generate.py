"""Build the fictional catalog and deterministic test images. Requires Pillow."""
import json
import random
from pathlib import Path
from PIL import Image, ImageDraw, ImageEnhance, ImageFont

root = Path(__file__).resolve().parents[1]
assets = root / 'assets'
assets.mkdir(exist_ok=True)
specs = [
    ('bereg', 'Северный берег', 'Сухое белое · 2023', '#164D48', '#D1E3BD'),
    ('sklon', 'Тихий склон', 'Сухое красное · 2022', '#863B2E', '#F3CE9A'),
    ('dolina', 'Утренняя долина', 'Сухое розовое · 2024', '#C26171', '#FFE6CC'),
    ('kamen', 'Белый камень', 'Сухое белое · 2024', '#B29D72', '#EEF1DF'),
    ('reka', 'Глубокая река', 'Сухое красное · 2021', '#24436F', '#CDDDFA'),
    ('les', 'На краю леса', 'Сухое красное · 2023', '#657137', '#E5D995'),
]
font = ImageFont.load_default(size=20)
catalog = []
samples = []
for index, (key, name, detail, ink, paper) in enumerate(specs):
    image = Image.new('RGB', (200, 200), paper)
    draw = ImageDraw.Draw(image)
    draw.rectangle((12, 12, 187, 187), outline=ink, width=3)
    for band in range(3):
        y = 45 + band * 26
        if (index + band) % 2:
            draw.ellipse((34 + index * 9, y, 154, y + 37), fill=ink)
        else:
            draw.polygon([(35, y + 20), (90 + index * 8, y), (165, y + 30)], fill=ink)
    draw.text((100, 155), key.upper(), font=font, fill=ink, anchor='mm')
    image.save(assets / f'{key}.png')
    catalog.append(dict(id=key, name=name, detail=detail, image=f'assets/{key}.png', terms=key))
    for variant in range(4):
        rng = random.Random(index * 100 + variant)
        changed = ImageEnhance.Brightness(image).enhance(rng.uniform(.76, 1.1))
        changed = changed.rotate(rng.choice([-1, 1]) * rng.uniform(4, 15), resample=Image.Resampling.BICUBIC, fillcolor=paper)
        changed = changed.crop((rng.randrange(0, 13), rng.randrange(0, 13), rng.randrange(185, 201), rng.randrange(185, 201)))
        if variant == 3:
            draw = ImageDraw.Draw(changed)
            draw.rectangle((0, 0, 30, changed.height), fill='#e6e1d8')
        path = f'assets/test-{key}-{variant}.png'
        changed.save(root / path)
        samples.append(dict(id=key, image=path, query=[name, name.split()[0], key, ''][variant]))
for index, color in enumerate(('#222222', '#DDDDDD', '#955ED8', '#FFC124')):
    path = f'assets/unknown-{index}.png'
    Image.new('RGB', (180, 200), color).save(root / path)
    samples.append(dict(id=None, image=path, query='товар вне каталога', kind='solid'))

for index, (_, _, _, ink, paper) in enumerate(specs):
    image = Image.new('RGB', (200, 200), paper)
    draw = ImageDraw.Draw(image)
    draw.rectangle((12, 12, 187, 187), outline=ink, width=3)
    draw.polygon([(100, 29), (162, 91), (100, 153), (38, 91)], fill=ink)
    draw.text((100, 171), 'RESERVE', font=font, fill=ink, anchor='mm')
    path = f'assets/unknown-label-{index}.png'
    image.save(root / path)
    samples.append(dict(id=None, image=path, query='reserve', kind='similar-label'))

(root / 'dataset.js').write_text(
    'export const catalog = ' + json.dumps(catalog, ensure_ascii=False, indent=2) + ';\n'
    'export const samples = ' + json.dumps(samples, ensure_ascii=False, indent=2) + ';\n',
    encoding='utf-8',
)
