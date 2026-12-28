// Crée un élément. Les textes passent toujours par des nœuds texte, jamais par du HTML.
export function h(balise, props = {}, ...enfants) {
  const el = document.createElement(balise);
  for (const [cle, val] of Object.entries(props ?? {})) {
    if (val == null) continue;
    if (cle.startsWith('on')) el.addEventListener(cle.slice(2).toLowerCase(), val);
    else if (cle === 'style') Object.assign(el.style, val);
    else if (cle === 'class') el.className = val;
    else if (cle in el && !cle.startsWith('aria')) el[cle] = val;
    else el.setAttribute(cle, val);
  }
  el.append(...enfants.flat(Infinity).filter((e) => e != null && e !== false));
  return el;
}

// Crée un dessin SVG à partir d'une liste de [balise, attributs].
export function dessin(props, formes) {
  const poser = (balise, attributs) => {
    const el = document.createElementNS('http://www.w3.org/2000/svg', balise);
    for (const [cle, val] of Object.entries(attributs)) el.setAttribute(cle, val);
    return el;
  };
  const svg = poser('svg', { 'aria-hidden': 'true', ...props });
  svg.append(...formes.map(([balise, attributs]) => poser(balise, attributs)));
  return svg;
}

export function chaine() {
  const el = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  for (const [k, v] of Object.entries({ class: 'chaine', width: 148, height: 28, viewBox: '0 0 148 28', 'aria-hidden': 'true' })) el.setAttribute(k, v);
  ['#1F4D3A', '#E0A800', '#C8456B', '#1F4D3A', '#E0A800'].forEach((c, i) => {
    const r = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    for (const [k, v] of Object.entries({ x: 4 + i * 26, y: 5, width: 36, height: 18, rx: 9, fill: 'none', stroke: c, 'stroke-width': 6 })) r.setAttribute(k, v);
    el.append(r);
  });
  return el;
}

const local = (iso) => { const [a, m, j] = iso.split('-').map(Number); return new Date(a, m - 1, j); };
export function jour(iso, annee = false) {
  const d = local(iso);
  const o = { day: 'numeric', month: 'long' };
  if (annee || d.getFullYear() !== new Date().getFullYear()) o.year = 'numeric';
  return d.toLocaleDateString('fr-FR', o).replace(/^1 /, '1er ');
}
export function aujourdhui() {
  const t = new Date();
  return [t.getFullYear(), String(t.getMonth() + 1).padStart(2, '0'), String(t.getDate()).padStart(2, '0')].join('-');
}
const majuscule = (t) => t[0].toUpperCase() + t.slice(1);
export const nomDuMois = (mois) => majuscule(local(`${mois}-01`).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' }));
