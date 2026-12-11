import { createSlider } from './slider.js';
import { startBeerAnimation } from './beer-animation.js';

const months = 'Январь Февраль Март Апрель Май Июнь Июль Август Сентябрь Октябрь Ноябрь Декабрь'.split(' ');
const shortMonths = 'Янв Фев Мар Апр Май Июн Июл Авг Сен Окт Ноя Дек'.split(' ');
const number = new Intl.NumberFormat('ru', { maximumFractionDigits: 2 });
const display = value => value == null ? '—' : typeof value === 'number' ? number.format(value) : value;
const dateFormat = new Intl.DateTimeFormat('ru', { day: 'numeric', month: 'long', timeZone: 'UTC' });
const select = selector => document.querySelector(selector);

// Данные из книги попадают в текстовые узлы, включая названия с символами HTML.
function el(tag, css, value) {
  const node = document.createElement(tag);
  if (css) node.className = css;
  if (value !== undefined) node.textContent = display(value);
  return node;
}
function metrics(list, entries) {
  for (const [label, value] of entries) {
    const pair = el('div', 'stat');
    pair.append(el('dt', '', label), el('dd', '', value));
    list.append(pair);
  }
  return list;
}
function gameList(games) {
  const list = el('details', 'games');
  list.append(el('summary', '', `Список игр (${games.length})`));
  for (const game of games) {
    const card = el('article', 'game');
    const head = el('div', 'game-head');
    const stamp = el('time', '', `${dateFormat.format(new Date(game.date))} · ${game.time}`);
    stamp.dateTime = `${game.date}T${game.time}`;
    head.append(stamp, el('strong', 'place', `${game.place}-е место`));
    card.append(head, el('h4', '', game.theme), el('p', '', `${game.organization} · ${game.venue}`),
      el('p', '', `Состав: ${game.players.join(', ')}`));
    list.append(card);
  }
  return list;
}
function timeline(games, stats) {
  const links = select('#month-links');
  const container = select('#months');
  for (const month of stats.byMonth) {
    const name = months[month.month - 1];
    const section = el('section', 'month');
    section.id = `month-${month.month}`;
    const link = el('a', '', shortMonths[month.month - 1]);
    link.href = '#' + section.id;
    link.setAttribute('aria-label', name);
    links.append(link);
    const heading = el('h3', '', name);
    heading.append(el('span', '', stats.year));
    section.append(heading);
    const group = games.filter(g => Number(g.date.slice(5, 7)) === month.month);
    if (group.length) {
      const layout = el('div', 'month-layout');
      const slider = createSlider(group, name);
      if (slider) layout.append(slider);
      const info = el('div');
      info.append(metrics(el('dl', 'metrics'), [['Игр', month.games], ['Среднее место', month.avgPlace],
        ['Лучшее место', month.bestPlace], ['Игроков', month.players]]), gameList(group));
      layout.append(info);
      section.append(layout);
    } else section.append(el('p', 'empty', 'В этом месяце не играли'));
    container.append(section);
  }
  function mark(id) {
    for (const link of links.children) {
      if (link.hash === '#' + id) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    }
  }
  mark('month-1');
  const observer = new IntersectionObserver(entries => {
    const visible = entries.find(entry => entry.isIntersecting);
    if (visible) mark(visible.target.id);
  }, { rootMargin: '-5% 0px -70% 0px' });
  for (const section of container.children) observer.observe(section);
}
function table(title, headings, rows, wide = false) {
  const panel = el('section', wide ? 'panel wide' : 'panel');
  const scroll = el('div', 'table-scroll');
  const grid = el('table');
  grid.setAttribute('aria-label', title);
  const head = grid.createTHead().insertRow();
  for (const label of headings) {
    const cell = el('th', '', label);
    cell.scope = 'col';
    head.append(cell);
  }
  const body = grid.createTBody();
  for (const values of rows) {
    const row = body.insertRow();
    for (const value of values) row.insertCell().textContent = display(value);
  }
  scroll.append(grid);
  panel.append(el('h3', '', title), scroll);
  return panel;
}
function placeChart(places) {
  const counts = [0, 0, 0, 0, 0];
  for (const [place, count] of Object.entries(places)) {
    counts[place <= 3 ? place - 1 : place <= 5 ? 3 : 4] += count;
  }
  const panel = el('section', 'panel wide');
  panel.append(el('h3', '', 'Распределение мест'));
  const labels = ['1-е', '2-е', '3-е', '4–5-е', '6-е и ниже'];
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('class', 'chart');
  svg.setAttribute('viewBox', '0 0 500 168');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', labels.map((l, i) => `${l}: ${counts[i]}`).join(', '));
  function shape(tag, attrs, value) {
    const node = document.createElementNS(ns, tag);
    for (const [key, val] of Object.entries(attrs)) node.setAttribute(key, val);
    if (value !== undefined) node.textContent = value;
    svg.append(node);
  }
  const max = Math.max(1, ...counts);
  labels.forEach((label, i) => {
    const y = 6 + i * 32;
    shape('text', { x: 0, y: y + 14, fill: '#f7f0df' }, label);
    shape('rect', { x: 100, y, width: 340, height: 17, rx: 4, fill: '#4d463a' });
    shape('rect', { x: 100, y, width: 340 * counts[i] / max, height: 17, rx: 4, fill: '#efb750' });
    shape('text', { x: 456, y: y + 14, fill: '#f7f0df' }, counts[i]);
  });
  panel.append(svg);
  return panel;
}
function render(games, players, stats) {
  for (const year of document.querySelectorAll('.year')) year.textContent = stats.year;
  document.title = `ПоДДержите мое пиво · Сезон ${stats.year}`;
  const podium = games.filter(g => g.place <= 3).length;
  metrics(select('#headline'), [['Игр за сезон', stats.totalGames], ['Игроков в команде', stats.totalPlayers],
    ['Призовых мест', podium], ['Фотографий с игр', games.reduce((sum, g) => sum + g.photos.length, 0)]]);
  timeline(games, stats);
  // Сравниваем суммы и количество игр, чтобы округление не скрывало разницу средних.
  const active = stats.byMonth.filter(m => m.games).map(m => ({
    ...m, sum: games.filter(g => Number(g.date.slice(5, 7)) === m.month).reduce((s, g) => s + g.place, 0)
  }));
  const best = active.filter(m => active.every(n => m.sum * n.games <= n.sum * m.games));
  const placeMax = Math.max(0, ...Object.values(stats.byPlace));
  const frequent = Object.entries(stats.byPlace).filter(([, count]) => count === placeMax).map(([p]) => p + '-е');
  select('#totals').append(metrics(el('dl', 'year-metrics'), [
    ['Игр за год', stats.totalGames], ['Уникальных игроков', stats.totalPlayers],
    ['Лучший месяц по среднему месту', best.map(m => months[m.month - 1]).join(', ') || null],
    ['Самое частое место', frequent.join(', ') || null], ['Попаданий в топ-5', games.filter(g => g.place <= 5).length]
  ]));
  select('#tables').append(placeChart(stats.byPlace),
    table('Игроки', ['Игрок', 'Игры', 'Среднее место', 'Лучшее место', 'Частая организация'],
      players.map(p => [p.name, p.games, p.avgPlace, p.bestPlace, p.topOrganization]), true),
    table('Организации', ['Название', 'Игры', 'Среднее место'], stats.byOrganization.map(o => [o.name, o.games, o.avgPlace])),
    table('Локации', ['Место проведения', 'Игры'], stats.byVenue.map(v => [v.name, v.games])));
}
async function load(name) {
  const path = `data/${name}.json`;
  try {
    const response = await fetch(path);
    if (!response.ok) throw new Error(String(response.status));
    return await response.json();
  } catch {
    throw new Error(`Не удалось загрузить ${path}. Проверьте соединение и наличие файла на сервере.`);
  }
}
async function init() {
  const status = select('#status');
  try {
    const data = await Promise.all(['games', 'players', 'stats'].map(load));
    render(...data);
    select('#report').hidden = false;
    status.hidden = true;
  } catch (error) {
    status.textContent = error.message;
    const retry = el('button', '', 'Попробовать снова');
    retry.addEventListener('click', () => location.reload());
    status.append(retry);
  }
}
startBeerAnimation();
init();
