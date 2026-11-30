import { samples } from './dataset.js';
import { imageSearch, loadImage, textSearch } from './search.js';

const el = id => document.getElementById(id);
// Both groups contain three known products and one label outside the catalog.
const groups = [
  ['bereg-2', 'dolina-0', 'reka-1', 'unknown-label-0'],
  ['kamen-2', 'les-0', 'sklon-1', 'unknown-label-1']
];
const byFile = new Map(samples.map(sample => [
  sample.image.split('/').pop().replace(/^test-/, '').replace(/\.png$/, ''), sample
]));
const assignment = Math.floor(Math.random() * 4);
const session = crypto.randomUUID();
const trials = [];
const answers = [];
let current;
let began;
let searches = 0;
let busy = false;

function shuffle(items) {
  const shuffled = [...items];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
}

el('start').addEventListener('click', async () => {
  el('start').disabled = true;
  el('startup-status').textContent = 'Загружаю снимки заданий…';
  try {
    const modes = assignment % 2 === 0 ? ['photo', 'text'] : ['text', 'photo'];
    const order = assignment < 2 ? [0, 1] : [1, 0];
    const tasks = order.flatMap(index => shuffle(groups[index]).map(key => ({
      key, mode: modes[index], ...byFile.get(key)
    })));
    trials.push(...await Promise.all(tasks.map(async task => ({ ...task, photo: await loadImage(task.image) }))));
    el('intro').hidden = true;
    el('trial').hidden = false;
    present();
  } catch {
    el('startup-status').textContent = 'Не удалось загрузить снимки. Проверьте подключение и повторите.';
    el('start').disabled = false;
  }
});

function present() {
  current = trials[answers.length];
  if (!current) {
    el('trial').hidden = true;
    el('finish').hidden = false;
    el('finish').querySelector('h1').focus();
    const csv = ['session,assignment,trial,case,mode,catalog,choice,correct,elapsed_ms,searches', ...answers.map(row => row.join(','))].join('\r\n');
    el('download').href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    el('download').download = `etiketka-customer-${session}.csv`;
    return;
  }
  searches = 0;
  el('results').replaceChildren();
  el('query').value = '';
  el('absent').disabled = true;
  el('progress').textContent = `Задание ${answers.length + 1} из ${trials.length}`;
  el('mode').textContent = current.mode === 'photo' ? 'Поиск по фото' : 'Поиск по тексту';
  el('photo').src = current.photo.src;
  el('photo-search').hidden = current.mode !== 'photo';
  el('text-search').hidden = current.mode !== 'text';
  el('status').textContent = 'Начните поиск, чтобы увидеть карточки.';
  el('mode').focus();
  began = performance.now();
}

function showResults(products) {
  el('status').textContent = products.length
    ? 'Откройте карточку товара со снимка.'
    : 'Карточек по этому поиску нет.';
  el('absent').disabled = false;
  el('results').replaceChildren(...products.map(product => {
    const button = document.createElement('button');
    const thumbnail = document.createElement('img');
    thumbnail.src = product.image;
    thumbnail.alt = '';
    button.append(thumbnail, product.name);
    button.addEventListener('click', () => finishTrial(product.id));
    return button;
  }));
}

function finishTrial(choice) {
  if (!current || busy) return;
  const correct = current.id ? choice === current.id : choice === 'absent';
  answers.push([session, assignment + 1, answers.length + 1, current.key, current.mode,
    current.id ? 'known' : 'outside', choice, Number(correct), Math.round(performance.now() - began), searches]);
  present();
}

el('photo-search').addEventListener('click', async () => {
  busy = true;
  el('photo-search').disabled = true;
  el('skip').disabled = true;
  el('absent').disabled = true;
  el('results').replaceChildren();
  el('status').textContent = 'Сравниваю снимок с каталогом…';
  try {
    searches++;
    const result = await imageSearch(current.photo);
    showResults(result.accepted ? [result.ranked[0].product] : []);
  } catch {
    el('status').textContent = 'Поиск по фото не открылся. Повторите попытку.';
  } finally {
    busy = false;
    el('photo-search').disabled = false;
    el('skip').disabled = false;
  }
});
el('text-search').addEventListener('submit', event => {
  event.preventDefault();
  const query = el('query').value.trim();
  if (!query) {
    el('status').textContent = 'Введите слово с этикетки.';
    return;
  }
  searches++;
  showResults(textSearch(query));
});
el('absent').addEventListener('click', () => finishTrial('absent'));
el('skip').addEventListener('click', () => finishTrial('skipped'));
