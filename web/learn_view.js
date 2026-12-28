// Learn: the lessons of the instrument chosen at the top, as cards. Each one opens full screen in the page that has it
// (Harmony or Study), with a way back to here. The list is in places.js.
import { CARDS, LESSONS, cardGrid } from './places.js?v=1.14.0';

// The small drawings of the cards, 200 × 84.
const line = (y, x0 = 0, x1 = 200, c = '#7d6a6d') => `<path d="M${x0} ${y}H${x1}" stroke="${c}"/>`;
const PIC = {
  reg: () => [0, 1, 2, 3].map(i => line(14 + i * 18)).join('') + '<rect x="78" y="5" width="62" height="72" rx="6" fill="#ffcf3f22" stroke="#ffcf3f99"/>'
    + [[88, 14], [130, 14], [88, 32], [116, 32], [88, 50], [116, 50], [88, 68], [130, 68]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="6.5" fill="#ffcf3f"/>`).join(''),
  reg6: () => [0, 1, 2, 3, 4, 5].map(i => line(9 + i * 13)).join('') + '<rect x="78" y="2" width="62" height="79" rx="6" fill="#ffcf3f22" stroke="#ffcf3f99"/>'
    + [[88, 9], [130, 9], [88, 22], [130, 22], [88, 35], [116, 35], [88, 48], [116, 48], [88, 61], [116, 61], [88, 74], [130, 74]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="5.2" fill="#ffcf3f"/>`).join(''),
  cor: () => [['#3fe08a', 'safe'], ['#b18cff', 'colour'], ['#ff9a3c', 'tension']].map(([c, t], i) => `<rect x="30" y="${6 + i * 26}" width="${140 - i * 28}" height="18" rx="9" fill="${c}"/><text x="40" y="${19.5 + i * 26}" font-size="12" font-weight="700" fill="#130a0c">${t}</text>`).join(''),
  fra: () => [0, 1, 2, 3, 4].map(i => line(18 + i * 11, 10, 190)).join('') + [[40, 51], [72, 40], [104, 46], [136, 29], [168, 40]].map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="6.5" ry="5" fill="currentColor"/><path d="M${x + 6} ${y}V${y - 27}" stroke="currentColor" stroke-width="2"/>`).join(''),
  tre: () => [18, 34, 50, 66].map((h, i) => `<rect x="${34 + i * 36}" y="${76 - h}" width="26" height="${h}" rx="5" fill="${i < 2 ? '#e0293f' : '#4a262c'}"/>`).join(''),
  pre: () => `${line(42, 20, 180)}<rect x="82" y="20" width="36" height="44" rx="6" fill="#3fe08a22"/><path d="M100 12V72" stroke="#3fe08a" stroke-width="3"/>`
    + [[92, '#3fe08a'], [105, '#3fe08a'], [64, '#4ec3ff'], [142, '#ff9a3c'], [110, '#3fe08a']].map(([x, c]) => `<circle cx="${x}" cy="42" r="6" fill="${c}"/>`).join(''),
  ouv: () => [10, 22, 38, 60, 44, 66, 30, 48, 18, 28, 10].map((h, i) => `<rect x="${26 + i * 14}" y="${42 - h / 2}" width="7" height="${h}" rx="3.5" fill="#b18cff"/>`).join(''),
  cir: () => Array.from({ length: 12 }, (_, i) => { const a = (i * 30 - 105) * Math.PI / 180, b = a + Math.PI / 6 - 0.05, p = (r, t) => `${(100 + r * Math.cos(t)).toFixed(1)} ${(42 + r * Math.sin(t)).toFixed(1)}`;
    return `<path d="M${p(22, a)}L${p(38, a)}A38 38 0 0 1 ${p(38, b)}L${p(22, b)}A22 22 0 0 0 ${p(22, a)}" fill="${{ 11: '#3fe08a', 0: '#ffcf3f', 1: '#ff5a5f' }[i] || '#5a3a40'}"/>`; }).join(''),
  tec: () => Array.from({ length: 10 }, (_, i) => `<rect x="${20 + i * 16}" y="10" width="14.5" height="64" rx="2" fill="${[0, 2, 4].includes(i) ? '#ffcf3f' : '#e9e6e0'}"/>`).join('') + [0, 1, 3, 4, 5, 7, 8].map(i => `<rect x="${31 + i * 16}" y="10" width="9" height="38" rx="2" fill="#15171c"/>`).join(''),
  bat: () => [['#ffcf3f', [0, 1, 2, 3, 4, 5, 6, 7]], ['#4ec3ff', [2, 6]], ['#ff5a5f', [0, 4]]].map(([c, a], y) => line(16 + y * 26, 16, 184, '#6a5a5d') + a.map(x => `<circle cx="${26 + x * 21}" cy="${16 + y * 26}" r="7" fill="${c}"/>`).join('')).join(''),
};
const pic = k => (PIC[k] ? `<svg viewBox="0 0 200 84" aria-hidden="true">${PIC[k]()}</svg>` : '');

export class LearnView {
  constructor(root) { this.root = root; this.inst = ''; }
  render(inst) {
    if (inst === this.inst) return;
    this.inst = inst;
    const list = CARDS[inst] || CARDS.guitar, g = cardGrid(list.length);
    this.root.className = `cards c${g.cols}`;
    this.root.innerHTML = list.map(([id, text, name, p], i) => {
      const in_ = `<b>${name || LESSONS[id].name}</b><p>${text}</p>${pic(p || (inst === 'guitar' && id === 'regions' ? 'reg6' : LESSONS[id].pic))}`;
      return id ? `<a class="lcard${i ? '' : ' first'}${!i && g.wide ? ' wide' : ''}" href="#learn/${id}">${in_}</a>` : `<div class="lcard new">${in_}<i>Not made yet</i></div>`;
    }).join('');
  }
}
