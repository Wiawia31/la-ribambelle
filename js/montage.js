// Dispositions des montages, partagées par le mur et le PDF.
// Chaque emplacement est [x, y, largeur, hauteur, rotation], en pourcentage.
export const DISPOSITIONS = [
  ['mosaique', 'Mosaïque'], ['haut', 'Grande en haut'], ['gauche', 'Grande à gauche'], ['centre', 'Grande au centre'],
  ['bandes', 'En bandes'], ['colonnes', 'En colonnes'], ['zigzag', 'Zigzag'], ['polaroids', 'Polaroids'],
];
export const FORMATS = [['4 / 3', 'Paysage'], ['1 / 1', 'Carré'], ['3 / 4', 'Portrait']];
export const BORDURES = [[0, 'Aucune'], [6, 'Fines'], [18, 'Larges']];
export const FONDS = [['#FFFFFF', 'Blanc'], ['#F2C230', 'Jaune'], ['#F3C3CE', 'Rose'], ['#BFE3EA', 'Bleu ciel'], ['#27395E', 'Bleu nuit'], ['#1F4D3A', 'Vert sapin']];
export const ZOOM_MAX = 4;
export const MAX_PHOTOS = 6;

const parmi = (liste, valeur) => (liste.some(([v]) => v === valeur) ? valeur : liste[0][0]);

// Ne garde que des réglages connus, quoi que contienne la base.
export function reglages(m = {}) {
  return {
    disposition: parmi(DISPOSITIONS, m.disposition),
    format: parmi(FORMATS, m.format),
    bordure: BORDURES.some(([v]) => v === m.bordure) ? m.bordure : 6,
    fond: parmi(FONDS, m.fond),
    titre: String(m.titre ?? '').slice(0, 60),
  };
}
// Point de la photo à garder, en pourcentages, et agrandissement choisis à la main.
export function cadrage(pos) {
  const m = /^(\d{1,3}(?:\.\d+)?)% (\d{1,3}(?:\.\d+)?)%$/.exec(pos ?? '');
  return m ? `${Math.min(100, +m[1])}% ${Math.min(100, +m[2])}%` : '50% 50%';
}
export const agrandi = (zoom) => Math.min(ZOOM_MAX, Math.max(1, Number(zoom) || 1));
export const encre = (fond) => (['#1F4D3A', '#27395E'].includes(fond) ? '#FFFFFF' : '#17352A');

export function emplacements(n, disposition) {
  const rangee = (k, x, y, w, h) => Array.from({ length: k }, (_, i) => [x + (i * w) / k, y, w / k, h, 0]);
  const colonne = (k, x, y, w, h) => Array.from({ length: k }, (_, i) => [x, y + (i * h) / k, w, h / k, 0]);
  if (n < 1) return [];
  if (disposition === 'polaroids') {
    return {
      1: [[14, 6, 72, 88, -3]],
      2: [[3, 8, 50, 68, -5], [47, 24, 50, 68, 4]],
      3: [[2, 4, 46, 56, -5], [52, 6, 46, 56, 4], [27, 42, 46, 56, -2]],
      4: [[3, 3, 45, 48, -4], [52, 4, 45, 48, 3], [3, 49, 45, 48, 3], [52, 48, 45, 48, -4]],
      5: [[1, 4, 36, 46, -5], [32, 2, 36, 46, 3], [63, 5, 36, 46, -3], [14, 51, 36, 46, 4], [50, 51, 36, 46, -4]],
      6: [[1, 4, 35, 46, -4], [33, 2, 35, 46, 3], [64, 4, 35, 46, -3], [1, 51, 35, 46, 3], [33, 52, 35, 46, -3], [64, 50, 35, 46, 4]],
    }[n];
  }
  if (n === 1) return [[0, 0, 100, 100, 0]];
  switch (disposition) {
    case 'haut': return [[0, 0, 100, 65, 0], ...rangee(n - 1, 0, 65, 100, 35)];
    case 'gauche': return [[0, 0, 65, 100, 0], ...colonne(n - 1, 65, 0, 35, 100)];
    case 'bandes': return colonne(n, 0, 0, 100, 100);
    case 'colonnes': return rangee(n, 0, 0, 100, 100);
    case 'zigzag': {
      const lignes = Math.ceil(n / 2);
      const h = 100 / lignes;
      return Array.from({ length: lignes }, (_, i) => {
        if (i * 2 + 1 >= n) return [[0, i * h, 100, h, 0]];
        const w = i % 2 ? 38 : 62;
        return [[0, i * h, w, h, 0], [w, i * h, 100 - w, h, 0]];
      }).flat();
    }
    case 'centre': {
      if (n === 2) return [[0, 0, 70, 100, 0], [70, 0, 30, 100, 0]];
      const g = Math.floor((n - 1) / 2);
      return [[25, 0, 50, 100, 0], ...colonne(g, 0, 0, 25, 100), ...colonne(n - 1 - g, 75, 0, 25, 100)];
    }
    default: return {
      2: rangee(2, 0, 0, 100, 100),
      3: [[0, 0, 50, 100, 0], ...colonne(2, 50, 0, 50, 100)],
      4: [...rangee(2, 0, 0, 100, 50), ...rangee(2, 0, 50, 100, 50)],
      5: [...rangee(2, 0, 0, 100, 50), ...rangee(3, 0, 50, 100, 50)],
      6: [...rangee(3, 0, 0, 100, 50), ...rangee(3, 0, 50, 100, 50)],
    }[n];
  }
}
