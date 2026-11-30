import { catalog, samples } from './dataset.js';
import { imageSearch, loadImage, textSearch } from './search.js';

const byId = id => document.getElementById(id);
const preview = byId('preview');
const status = byId('status');
let request = 0;
let previousFile;

function card(product) {
  const item = document.createElement('article');
  const image = document.createElement('img');
  image.src = product.image;
  image.alt = '';
  const name = document.createElement('h3');
  name.textContent = product.name;
  const detail = document.createElement('p');
  detail.textContent = product.detail;
  item.append(image, name, detail);
  return item;
}

byId('catalog').replaceChildren(...catalog.map(card));

async function recognize(url) {
  const current = ++request;
  status.textContent = 'Сравниваю с каталогом…';
  byId('results').replaceChildren();
  preview.hidden = true;
  byId('placeholder').hidden = false;
  try {
    const image = await loadImage(url);
    const result = await imageSearch(image);
    if (current !== request) return;
    preview.src = url;
    preview.hidden = false;
    byId('placeholder').hidden = true;
    if (!result.accepted) {
      status.textContent = 'Уверенного совпадения нет. Попробуйте сфотографировать этикетку ближе или найти товар по названию.';
      return;
    }
    status.textContent = 'Самое близкое совпадение в каталоге';
    byId('results').append(card(result.ranked[0].product));
  } catch {
    if (current === request) status.textContent = 'Изображение не открылось. Попробуйте JPEG, PNG или WebP.';
  }
}

for (const [label, sample] of [
  ['Снимок этикетки', samples[0]],
  ['Поворот и обрезка', samples[10]],
  ['Похожая этикетка вне каталога', samples.find(sample => sample.kind === 'similar-label')]
]) {
  const button = document.createElement('button');
  button.textContent = label;
  button.addEventListener('click', () => recognize(sample.image));
  byId('examples').append(button);
}

function searchPickedFile(event) {
  const file = event.target.files[0];
  if (!file) return;
  if (previousFile) URL.revokeObjectURL(previousFile);
  previousFile = URL.createObjectURL(file);
  recognize(previousFile);
  event.target.value = '';
}
byId('file').addEventListener('change', searchPickedFile);
byId('camera').addEventListener('change', searchPickedFile);

byId('text-form').addEventListener('submit', event => {
  event.preventDefault();
  request++;
  preview.hidden = true;
  preview.removeAttribute('src');
  byId('placeholder').hidden = false;
  if (previousFile) {
    URL.revokeObjectURL(previousFile);
    previousFile = undefined;
  }
  const query = byId('term').value.trim();
  const products = textSearch(query);
  status.textContent = products.length ? `Найдено карточек: ${products.length}` :
    query ? 'Совпадений по названию нет.' : 'Введите название или его часть.';
  byId('results').replaceChildren(...products.map(card));
});
