import { catalog, samples } from './dataset.js';
import { imageSearch, loadImage, textSearch } from './search.js';

try {
  const names = new Map(catalog.map(row => [row.id, row.name]));
  const name = id => names.get(id) ?? 'Вне каталога';
  let imageHits = 0;
  let textHits = 0;
  let rejected = 0;
  const outsideCatalog = {
    solid: { total: 0, rejected: 0 },
    'similar-label': { total: 0, rejected: 0 }
  };
  const positive = samples.filter(sample => sample.id !== null).length;
  for (const sample of samples) {
    const result = await imageSearch(await loadImage(sample.image));
    const visual = result.accepted ? result.ranked[0].product.id : null;
    const textual = textSearch(sample.query)[0]?.id ?? null;
    if (sample.id) {
      imageHits += Number(visual === sample.id);
      textHits += Number(textual === sample.id);
      rejected += Number(visual === null);
    } else {
      const group = outsideCatalog[sample.kind];
      group.total++;
      group.rejected += Number(visual === null);
    }
    const row = document.createElement('tr');
    const image = document.createElement('img');
    image.src = sample.image;
    image.alt = '';
    row.insertCell().append(image);
    const expected = sample.id ? name(sample.id) :
      sample.kind === 'solid' ? 'Однотонный кадр' : 'Похожая этикетка вне каталога';
    const visualLabel = visual ? name(visual) : 'Отклонено';
    for (const label of [expected, !sample.id && visual ? `Ложное совпадение: ${visualLabel}` : visualLabel,
      sample.query || '—', textual ? name(textual) : 'Нет результата']) {
      row.insertCell().textContent = label;
    }
    document.getElementById('rows').append(row);
  }
  const rejectionCount = ({ rejected, total }) => `${rejected}/${total}`;
  document.getElementById('summary').textContent =
    `Первое совпадение: фото ${imageHits}/${positive}, текст ${textHits}/${positive}. ` +
    `Отказы на известных товарах: ${rejected}/${positive}. ` +
    `Отклонено однотонных кадров: ${rejectionCount(outsideCatalog.solid)}. ` +
    `Отклонено похожих этикеток вне каталога: ${rejectionCount(outsideCatalog['similar-label'])}.`;
} catch {
  document.getElementById('summary').textContent = 'Не удалось загрузить тестовые изображения.';
}
