const el = id => document.getElementById(id);
const form = el('qwen-form');
const status = el('status');
const submit = el('submit');
const more = el('more');
const results = el('results');

async function connect() {
  try {
    const response = await fetch('/api/qwen/health');
    const health = response.ok ? await response.json() : null;
    if (health?.available) {
      status.textContent = 'Qwen подключён. Выберите фото.';
      submit.disabled = false;
      return;
    }
  } catch {
    // The static demo can open this page without a model server.
  }
  status.textContent = 'Сервис Qwen недоступен. Для этого режима нужен локальный запуск с адресом сервиса модели.';
}

function card(product) {
  const item = document.createElement('article');
  const title = document.createElement('h3');
  title.textContent = product.name || product.slug;
  const details = document.createElement('p');
  details.textContent = [product.winery, product.region, product.grape].filter(Boolean).join(' · ');
  item.append(title, details);
  return item;
}

form.addEventListener('submit', async event => {
  event.preventDefault();
  const file = el('qwen-file').files[0];
  if (!file || file.size > 9 * 1024 * 1024 || !['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
    status.textContent = 'Выберите JPEG, PNG или WebP размером до 9 МБ.';
    return;
  }
  submit.disabled = true;
  more.hidden = true;
  results.replaceChildren();
  status.textContent = 'Ищу этикетку в каталоге…';
  try {
    const response = await fetch('/api/qwen/search', { method: 'POST', body: new FormData(form) });
    const result = await response.json();
    if (!response.ok) throw Error(result.error);
    if (result.no_wine) {
      status.textContent = 'Уверенного совпадения нет. Попробуйте снять этикетку ближе.';
      return;
    }
    if (!result.card?.slug) throw Error('Qwen не вернул карточку товара.');
    const candidates = [result.card, ...result.alternatives.filter(product => product?.slug)].slice(0, 5);
    results.append(...candidates.slice(0, 3).map(card));
    status.textContent = 'Наиболее похожие карточки по версии Qwen.';
    if (candidates.length > 3) {
      more.textContent = candidates.length === 4 ? 'Показать ещё одну' : 'Показать ещё две';
      more.hidden = false;
      more.onclick = () => {
        results.append(...candidates.slice(3).map(card));
        more.hidden = true;
      };
    }
  } catch (error) {
    status.textContent = error.message || 'Не удалось получить результаты Qwen.';
  } finally {
    submit.disabled = false;
  }
});

connect();
