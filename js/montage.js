// Dispositions des montages, partagées par le mur et le PDF.
// Chaque emplacement est [x, y, largeur, hauteur, rotation, forme], en pourcentage du cadre.
// Forme, facultative : { coupe } pour une photo taillée en biais, { attache } pour une photo pendue par le haut.
export const DISPOSITIONS = [
  ['mosaique', 'Mosaïque'], ['haut', 'Grande en haut'], ['gauche', 'Grande à gauche'], ['centre', 'Grande au centre'],
  ['bandes', 'En bandes'], ['colonnes', 'En colonnes'], ['zigzag', 'Zigzag'], ['polaroids', 'Polaroids'],
  ['diagonales', 'Diagonales'], ['fil', 'Fil à linge'],
];
export const FORMATS = [['4 / 3', 'Paysage'], ['1 / 1', 'Carré'], ['3 / 4', 'Portrait']];
export const BORDURES = [[0, 'Aucune'], [6, 'Fines'], [18, 'Larges']];
export const FONDS = [
  ['#FFFFFF', 'Blanc'], ['#FBF3E1', 'Crème'], ['#E3D2B8', 'Sable'], ['#D5D8DB', 'Gris clair'], ['#5B6168', 'Gris foncé'], ['#1C1C1E', 'Noir'],
  ['#FBE79A', 'Jaune pâle'], ['#F2C230', 'Jaune'], ['#F28A2E', 'Orange'], ['#F6B79B', 'Pêche'], ['#D9593D', 'Terre cuite'], ['#7A4A2E', 'Chocolat'],
  ['#F3C3CE', 'Rose'], ['#E8588A', 'Rose vif'], ['#C8283C', 'Rouge'], ['#7B1E3A', 'Bordeaux'], ['#D6C6EE', 'Lilas'], ['#7A4FB0', 'Violet'],
  ['#BFE3EA', 'Bleu ciel'], ['#3E8EDE', 'Bleu'], ['#27395E', 'Bleu nuit'], ['#1C8C8C', 'Turquoise'], ['#CDE6C2', 'Vert tendre'], ['#6FA84A', 'Vert pomme'], ['#1F4D3A', 'Vert sapin'],
];
export const ZOOM_MAX = 4;
export const MAX_PHOTOS = 6;

const parmi = (liste, valeur) => (liste.some(([v]) => v === valeur) ? valeur : liste[0][0]);

// Ne garde que des réglages connus, quoi que contienne la base.
export function reglages(m = {}) {
  return {
    disposition: parmi(DISPOSITIONS, m.disposition),
    format: parmi(FORMATS, m.format),
    bordure: BORDURES.some(([v]) => v === m.bordure) ? m.bordure : 6,
    fond: /^#[0-9a-f]{6}$/i.test(m.fond) ? m.fond.toUpperCase() : FONDS[0][0],
    titre: String(m.titre ?? '').slice(0, 60),
  };
}
// Point de la photo à garder, en pourcentages, et agrandissement choisis à la main.
export function cadrage(pos) {
  const m = /^(\d{1,3}(?:\.\d+)?)% (\d{1,3}(?:\.\d+)?)%$/.exec(pos ?? '');
  return m ? `${Math.min(100, +m[1])}% ${Math.min(100, +m[2])}%` : '50% 50%';
}
export const agrandi = (zoom) => Math.min(ZOOM_MAX, Math.max(1, Number(zoom) || 1));
// Le titre s'écrit en blanc ou en vert sombre, selon ce qui se lit le mieux sur le fond.
const clarte = (couleur) => [1, 3, 5].map((i) => parseInt(couleur.slice(i, i + 2), 16) / 255)
  .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
  .reduce((somme, v, i) => somme + v * [0.2126, 0.7152, 0.0722][i], 0);
export const encre = (fond) => {
  const l = clarte(fond) + 0.05;
  return 1.05 / l >= l / (clarte('#17352A') + 0.05) ? '#FFFFFF' : '#17352A';
};

export const surPapier = (disposition) => ['polaroids', 'fil'].includes(disposition); // photos à bord blanc

// Des rangées de photos séparées par des coupes en biais, dans un sens puis dans l'autre.
// `coupe` : bords gauche et droit de la photo, en haut puis en bas, en pourcentage de sa propre boîte.
function diagonales(n) {
  const rangees = n <= 3 ? [n] : n === 4 ? [2, 2] : n === 5 ? [2, 3] : [3, 3];
  return rangees.flatMap((k, r) => {
    const biais = (rangees.length > 1 ? 5 : k === 2 ? 10 : 7) * (r % 2 ? -1 : 1);
    const bord = (i) => (i === 0 ? [0, 0] : i === k ? [100, 100] : [(i * 100) / k + biais, (i * 100) / k - biais]);
    return Array.from({ length: k }, (_, i) => {
      const [gh, gb] = bord(i), [dh, db] = bord(i + 1);
      const x = Math.min(gh, gb), w = Math.max(dh, db) - x, h = 100 / rangees.length;
      return [x, r * h, w, h, 0, { coupe: [gh, dh, db, gb].map((v) => ((v - x) / w) * 100) }];
    });
  });
}
// Les quatre coins d'une coupe : pourcentage en x et en y, puis sens du retrait qui laisse voir le fond.
export const coins = (coupe) => coupe.map((x, i) => [x, i < 2 ? 0 : 100, i === 0 || i === 3 ? 1 : -1, i < 2 ? 1 : -1]);
export const decoupe = (coupe, retrait) => `polygon(${coins(coupe).map(([x, y, sx, sy]) => `calc(${x}% + ${sx * retrait}px) calc(${y}% + ${sy * retrait}px)`).join(', ')})`;

// Un ou plusieurs fils courbés, avec des photos accrochées. Mesures pour un cadre large de 100.
function filALinge(n, format) {
  const [a, b] = format.split(' / ').map(Number);
  const haut = (100 * b) / a;
  const lignes = (a > b ? { 1: [1], 2: [2], 3: [3], 4: [2, 2], 5: [2, 3], 6: [3, 3] }
    : a === b ? { 1: [1], 2: [2], 3: [1, 2], 4: [2, 2], 5: [2, 3], 6: [3, 3] }
      : { 1: [1], 2: [1, 1], 3: [1, 2], 4: [2, 2], 5: [1, 2, 2], 6: [2, 2, 2] })[n];
  const bande = haut / lignes.length, creux = Math.min(4, bande * 0.06), marge = 4;
  const hMax = bande - marge - creux - 4;
  const fils = [], pinces = [], places = [];
  lignes.forEach((k, l) => {
    const pas = 96 / k;
    const w = Math.min(pas * 0.86, hMax * 1.35), h = Math.min(hMax, w * 1.3);
    const y0 = bande * l + marge + (hMax - h) * 0.4;
    fils.push(`M0 ${y0} Q50 ${y0 + 2 * creux} 100 ${y0}`);
    for (let i = 0; i < k; i++) {
      const cx = 2 + pas * (i + 0.5), t = cx / 100, y = y0 + creux * 4 * t * (1 - t);
      const angle = [-2.5, 2, -1.5, 3, -2, 2.5][places.length];
      places.push([cx - w / 2, (y / haut) * 100, w, (h / haut) * 100, angle, { attache: true }]);
      pinces.push([cx, y, angle]);
    }
  });
  return { places, fils, pinces, haut };
}
export const PINCE = 'M-1.1 -3 h2.2 v6 h-2.2 z';
// Le fil passe derrière les photos, les pinces devant.
export const accroches = (n, m) => (m.disposition === 'fil' && n ? filALinge(n, m.format) : null);

export function emplacements(n, disposition, format = '4 / 3') {
  const rangee = (k, x, y, w, h) => Array.from({ length: k }, (_, i) => [x + (i * w) / k, y, w / k, h, 0]);
  const colonne = (k, x, y, w, h) => Array.from({ length: k }, (_, i) => [x, y + (i * h) / k, w, h / k, 0]);
  if (n < 1) return [];
  if (disposition === 'fil') return filALinge(n, format).places;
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
    case 'diagonales': return diagonales(n);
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
