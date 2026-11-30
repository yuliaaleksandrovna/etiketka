const el = id => document.getElementById(id);
const trials = [];
const answers = [];
let current;
let began;
let expanded;
let mode;

function present() {
  current = trials[answers.length];
  if (!current) {
    el('trial').hidden = true;
    showSummary();
    el('download').href = csvUrl();
    el('finish').hidden = false;
    el('finish').querySelector('h1').focus();
    return;
  }
  expanded = false;
  el('progress').textContent = `Задание ${answers.length + 1} из ${trials.length}`;
  el('target').textContent = `Найдите товар № ${current.target}`;
  el('cards').replaceChildren();
  el('status').textContent = '';
  showCards(0, current.visible);
  el('more').hidden = current.visible === 5;
  el('absent').hidden = current.visible !== 5;
  el('target').focus();
  began = performance.now();
}

function showCards(from, to) {
  current.candidates.slice(from, to).forEach(code => {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'card';
    card.textContent = `Товар № ${code}`;
    card.addEventListener('click', () => answer(code));
    el('cards').append(card);
  });
}

function answer(code) {
  const elapsed = Math.round(performance.now() - began);
  const rank = current.candidates.indexOf(current.target) + 1;
  const correct = code === current.target || (code === '' && rank === 0);
  answers.push({
    sequence: mode,
    trial: answers.length + 1,
    case_id: current.id,
    visible_initial: current.visible,
    target_rank: rank,
    target: current.target,
    choice: code || 'absent',
    expanded: Number(expanded),
    correct: Number(correct),
    elapsed_ms: elapsed
  });
  present();
}

el('start').addEventListener('click', () => {
  mode = Math.random() < .5 ? 'A' : 'B';
  const ordered = window.pilotPairs.map((pair, index) => ({pair, index, order: Math.random()}))
    .sort((a, b) => a.order - b.order);
  const first = [];
  const second = [];
  for (const {pair, index} of ordered) {
    const flip = mode === 'B';
    first.push({...pair[Number(flip)], id: `${index + 1}-${flip ? 2 : 1}`, visible: 3});
    second.push({...pair[Number(!flip)], id: `${index + 1}-${flip ? 1 : 2}`, visible: 5});
  }
  trials.push(...(mode === 'A' ? [...first, ...second] : [...second, ...first]));
  el('intro').hidden = true;
  el('trial').hidden = false;
  present();
});

el('more').addEventListener('click', () => {
  expanded = true;
  showCards(3, 5);
  el('more').hidden = true;
  el('absent').hidden = false;
  el('cards').children[3].focus();
  el('status').textContent = 'Показаны все пять карточек.';
});

el('absent').addEventListener('click', () => answer(''));

function showSummary() {
  const seconds = new Intl.NumberFormat('ru', { maximumFractionDigits: 2 });
  const modes = new Map([[3, 'Три с раскрытием'], [5, 'Пять сразу']]);
  for (const [visible, label] of modes) {
    const results = answers.filter(result => result.visible_initial === visible);
    const times = results.filter(result => result.correct).map(result => result.elapsed_ms).sort((a, b) => a - b);
    const middle = Math.floor(times.length / 2);
    const median = times.length % 2 ? times[middle] : (times[middle - 1] + times[middle]) / 2;
    const expanded = results.filter(result => result.expanded).length;
    const row = el('metrics').insertRow();
    const heading = document.createElement('th');
    heading.scope = 'row';
    heading.textContent = label;
    row.append(heading);
    for (const value of [
      `${times.length} из ${results.length}`,
      times.length ? `${seconds.format(median / 1000)} с` : '—',
      visible === 3 ? `${expanded} из ${results.length}` : '—'
    ]) row.insertCell().textContent = value;
  }
}

function csvUrl() {
  const fields = Object.keys(answers[0]);
  const csv = [fields.join(','), ...answers.map(row => fields.map(field => row[field]).join(','))].join('\r\n');
  return 'data:text/csv;charset=utf-8,' + encodeURIComponent(csv);
}
