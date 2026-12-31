import { h } from './dom.js?v=10';

const DECORS = {
  hiver: ['❄️', '⛄'], printemps: ['🌸', '🐣'], ete: ['☀️', '🐚'], automne: ['🍂', '🍄'], halloween: ['🦇', '🎃'],
};
export function saison(jour) {
  const [, m, j] = jour.split('-').map(Number);
  if (m === 10 && j >= 24) return 'halloween';
  return ['hiver', 'printemps', 'ete', 'automne'][Math.floor((m % 12) / 3)];
}
// Position (en %), hauteur et taille (en px) de chaque motif, au-dessus du titre.
const PLACES = [[1, 2, 20], [18, 12, 14], [35, 0, 18], [54, 11, 14], [70, 1, 20], [87, 8, 14]];
export function decor(jour) {
  const [motif, vedette] = DECORS[saison(jour)];
  return h('div', { class: 'decor', 'aria-hidden': 'true' },
    PLACES.map(([x, y, t]) => h('span', { style: { left: `${x}%`, top: `${y}px`, fontSize: `${t}px` } }, motif)), h('span', { class: 'vedette' }, vedette));
}
