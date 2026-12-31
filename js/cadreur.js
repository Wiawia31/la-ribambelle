import { h } from './dom.js?v=10';
import { cadrage, agrandi, decoupe, ZOOM_MAX } from './montage.js?v=10';

// Ouvre la photo dans un cadre aux proportions de sa place. On la déplace au doigt et on l'agrandit.
// Rend { pos, zoom }, ou null si on annule.
export function cadrer({ src, ratio, pos, zoom, nom, coupe }) {
  return new Promise((rendre) => {
    let z = agrandi(zoom);
    let [px, py] = cadrage(pos).split(' ').map((v) => parseFloat(v) / 100);
    const borner = (v, a, b) => Math.min(b, Math.max(a, v));
    const img = h('img', { src, alt: nom, draggable: false });
    const cadre = h('div', { class: 'cadreur', tabIndex: 0, role: 'group', 'aria-label': `${nom} : faites-la glisser pour la cadrer, ou utilisez les flèches du clavier`,
      style: { aspectRatio: String(ratio), width: `min(100%, 520px, ${(52 * ratio).toFixed(1)}vh)`, clipPath: coupe ? decoupe(coupe, 0) : '' } }, img);
    const curseur = h('input', { id: 'zoom', type: 'range', min: 1, max: ZOOM_MAX, step: 0.01, value: z, oninput: () => zoomer(+curseur.value) });
    const bouton = (texte, signe, delta) => h('button', { type: 'button', 'aria-label': texte, onclick: () => zoomer(z + delta) }, signe);

    // Taille de la photo une fois agrandie, pour un cadre de l × t.
    const mesures = () => {
      const l = cadre.clientWidth, t = cadre.clientHeight;
      const k = Math.max(l / (img.naturalWidth || 1), t / (img.naturalHeight || 1)) * z;
      return { l, t, lp: (img.naturalWidth || 1) * k, tp: (img.naturalHeight || 1) * k };
    };
    function poser() {
      const { l, t, lp, tp } = mesures();
      Object.assign(img.style, { width: `${lp}px`, height: `${tp}px`, transform: `translate(${-(lp - l) * px}px, ${-(tp - t) * py}px)` });
      curseur.value = z;
    }
    function glisser(dx, dy) {
      const { l, t, lp, tp } = mesures();
      if (lp - l > 0.5) px = borner(px - dx / (lp - l), 0, 1);
      if (tp - t > 0.5) py = borner(py - dy / (tp - t), 0, 1);
      poser();
    }
    function zoomer(nouveau) {
      const a = mesures();
      const cx = ((a.lp - a.l) * px + a.l / 2) / a.lp, cy = ((a.tp - a.t) * py + a.t / 2) / a.tp;
      z = borner(nouveau, 1, ZOOM_MAX);
      const b = mesures();
      // Le milieu du cadre reste au même endroit de la photo.
      if (b.lp - b.l > 0.5) px = borner((cx * b.lp - b.l / 2) / (b.lp - b.l), 0, 1);
      if (b.tp - b.t > 0.5) py = borner((cy * b.tp - b.t / 2) / (b.tp - b.t), 0, 1);
      poser();
    }

    const doigts = new Map();
    const etat = () => {
      const p = [...doigts.values()];
      return { x: p.reduce((s, d) => s + d.x, 0) / p.length, y: p.reduce((s, d) => s + d.y, 0) / p.length, ecart: p.length > 1 ? Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) : 0 };
    };
    const lever = (e) => doigts.delete(e.pointerId);
    for (const [quand, faire] of Object.entries({
      pointerdown: (e) => { cadre.setPointerCapture(e.pointerId); doigts.set(e.pointerId, { x: e.clientX, y: e.clientY }); },
      pointermove: (e) => {
        if (!doigts.has(e.pointerId)) return;
        const avant = etat();
        doigts.set(e.pointerId, { x: e.clientX, y: e.clientY });
        const apres = etat();
        if (avant.ecart > 10 && apres.ecart > 10) zoomer((z * apres.ecart) / avant.ecart);
        glisser(apres.x - avant.x, apres.y - avant.y);
      },
      pointerup: lever, pointercancel: lever,
      keydown: (e) => {
        const pas = { ArrowLeft: [12, 0], ArrowRight: [-12, 0], ArrowUp: [0, 12], ArrowDown: [0, -12] }[e.key];
        if (pas) { e.preventDefault(); glisser(...pas); }
      },
    })) cadre.addEventListener(quand, faire);
    cadre.addEventListener('wheel', (e) => { e.preventDefault(); zoomer(z * Math.exp(-e.deltaY / 400)); }, { passive: false });
    img.addEventListener('load', poser);

    let resultat = null;
    const fenetre = h('dialog', { class: 'fenetre sombre', 'aria-label': `Cadrer : ${nom}` },
      h('h2', {}, 'Cadrer la photo'), h('p', {}, 'Faites glisser la photo, et écartez deux doigts pour zoomer.'), cadre,
      h('div', { class: 'pile' }, h('label', { htmlFor: 'zoom' }, 'Zoom'), h('div', { class: 'zoom' }, bouton('Réduire', '−', -0.2), curseur, bouton('Agrandir', '+', 0.2))),
      h('div', { class: 'rang' },
        h('button', { type: 'button', class: 'fort', onclick: () => { resultat = { pos: `${(px * 100).toFixed(1)}% ${(py * 100).toFixed(1)}%`, zoom: +z.toFixed(2) }; fenetre.close(); } }, 'Valider'),
        h('button', { type: 'button', onclick: () => fenetre.close() }, 'Annuler')));
    addEventListener('resize', poser);
    fenetre.addEventListener('close', () => { removeEventListener('resize', poser); fenetre.remove(); rendre(resultat); });
    document.body.append(fenetre);
    fenetre.showModal();
    poser();
  });
}
