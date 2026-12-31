import { emplacements, reglages, cadrage, agrandi, encre, surPapier, coins, accroches, PINCE } from './montage.js?v=10';
import { charger, enJpeg } from './images.js?v=10';
import { jour } from './dom.js?v=10';

// Une page A4 à 150 points par pouce, dessinée puis rangée dans le PDF.
const L = 1240, H = 1754, MARGE = 84, LARGE = L - 2 * MARGE;
const police = (graisse, taille, famille = 'Texte') => `${graisse} ${taille}px ${famille}, system-ui, sans-serif`;

function lignes(c, texte, largeur) {
  const sortie = [];
  for (const paragraphe of texte.split('\n')) {
    let ligne = '';
    for (const mot of paragraphe.split(/\s+/)) {
      const essai = ligne ? `${ligne} ${mot}` : mot;
      if (c.measureText(essai).width <= largeur) { ligne = essai; continue; }
      if (ligne) sortie.push(ligne);
      ligne = '';
      for (const lettre of mot) { // un mot plus long que la page
        if (c.measureText(ligne + lettre).width > largeur) { sortie.push(ligne); ligne = ''; }
        ligne += lettre;
      }
    }
    sortie.push(ligne);
  }
  return sortie;
}

function photo(c, img, x, y, w, h, reglage, rayon) {
  const [px, py] = cadrage(reglage.pos).split(' ').map((v) => parseFloat(v) / 100);
  const k = Math.max(w / img.naturalWidth, h / img.naturalHeight) * agrandi(reglage.zoom);
  const lw = w / k, lh = h / k;
  c.save();
  c.beginPath();
  c.roundRect(x, y, w, h, rayon);
  c.clip();
  c.drawImage(img, (img.naturalWidth - lw) * px, (img.naturalHeight - lh) * py, lw, lh, x, y, w, h);
  c.restore();
}

const BLANC = 56; // entre deux publications d'une même page
const LISIBLE = 330; // hauteur minimale d'un montage quand on partage la page

// Trois présentations : seule sur la page, à deux avec le texte dessous, à deux avec le texte à côté.
const TAILLES = {
  seule: [[46, 9], [38, Infinity]],
  dessous: [[46, 3], [38, 6], [32, Infinity]],
  cote: [[38, 9], [32, 14], [29, Infinity]],
};

// Prépare une publication : tailles du texte, et place occupée en dehors du montage.
function composer(c, p, presentation) {
  const m = reglages(p.montage), avecPhotos = p.photos.length > 0, cote = presentation === 'cote';
  const zone = cote ? 560 : LARGE; // largeur réservée au montage
  const colonne = cote ? LARGE - zone - 40 : LARGE; // largeur du texte
  let taille, texte;
  for (const [t, max] of TAILLES[presentation]) {
    taille = t;
    c.font = police(400, taille);
    texte = p.texte ? lignes(c, p.texte, colonne) : [];
    if (texte.length <= max) break;
  }
  const grandTitre = cote ? 38 : 48;
  c.font = police(700, grandTitre, 'Titres');
  const titre = avecPhotos && m.titre.trim() ? lignes(c, m.titre.trim(), zone - 40) : [];
  const hTitre = titre.length ? titre.length * grandTitre * 1.2 + 30 : 0;
  const [a, b] = m.format.split(' / ').map(Number);
  const autour = avecPhotos ? 2 * m.bordure + hTitre : 0;
  const hTexte = texte.length * taille * 1.35 + (texte.length ? 16 : 0) + 50;
  const reste = cote ? autour : autour + (avecPhotos ? 36 : 0) + hTexte;
  const minimum = avecPhotos ? Math.min(LISIBLE, (zone * b) / a) : 0;
  return {
    p, m, avecPhotos, cote, zone, taille, texte, grandTitre, titre, hTitre, a, b, reste,
    ideal: Math.max(cote ? hTexte : 0, reste + (avecPhotos ? (zone * b) / a : 0)),
    minimal: Math.max(cote ? hTexte : 0, reste + minimum),
  };
}

// Deux publications sur une page si les deux restent lisibles. Renvoie leur présentation et leur hauteur.
function partager(c, un, deux, place) {
  const total = place - BLANC;
  const choix = (p) => (p.photos.length && p.texte ? ['dessous', 'cote'] : ['dessous']).map((t) => composer(c, p, t));
  const surface = (x, h) => (x.avecPhotos ? (Math.min(x.zone, ((h - x.reste) * x.a) / x.b) ** 2 * x.b) / x.a : Infinity);
  let mieux = null, score = 0;
  for (const x of choix(un)) for (const y of choix(deux)) {
    if (x.minimal + y.minimal > total) continue;
    // Moitié chacune, sauf si l'une a besoin de moins ou de plus.
    const h1 = Math.max(x.minimal, Math.min(x.ideal, total - y.minimal, Math.max(total / 2, total - y.ideal)));
    const h2 = Math.min(y.ideal, total - h1);
    // On garde ce qui montre les plus grandes photos, avec une préférence pour le texte dessous.
    const s = Math.min(surface(x, h1), surface(y, h2)) * (x.cote || y.cote ? 0.8 : 1);
    if (!mieux || s > score) { mieux = [[x, h1], [y, h2]]; score = s; }
  }
  return mieux;
}

async function dessinerUne(c, bloc, haut, hauteur, adresse) {
  const { p, m, zone, taille, texte, grandTitre, titre, hTitre, a, b } = bloc;
  const milieu = MARGE + zone / 2;
  let y = haut;
  if (bloc.avecPhotos) {
    const bord = m.bordure; // 6 ou 18 à l'écran, doublé sur le papier
    const w = Math.min(zone, (Math.max(300, hauteur - bloc.reste) * a) / b);
    const hImg = (w * b) / a;
    const x = milieu - w / 2;
    c.fillStyle = m.fond;
    const large = Math.min(zone, Math.max(w + 2 * bord, titre.length ? 640 : 0));
    c.beginPath(); c.roundRect(milieu - large / 2, y, large, hImg + 2 * bord + hTitre, 18); c.fill();
    c.save(); c.clip();
    const images = await Promise.all(p.photos.map(async (f) => {
      const r = await fetch(adresse(f.chemin));
      if (!r.ok) throw new Error('photo');
      const url = URL.createObjectURL(await r.blob());
      try { return await charger(url); } finally { URL.revokeObjectURL(url); }
    }));
    // Fil et pinces sont dessinés dans un repère large de 100, comme à l'écran.
    const accroche = accroches(images.length, m);
    const dansLeRepere = (faire) => { c.save(); c.translate(x, y + bord); c.scale(w / 100, w / 100); faire(); c.restore(); };
    if (accroche) dansLeRepere(() => { c.strokeStyle = encre(m.fond); c.lineWidth = 0.6; accroche.fils.forEach((d) => c.stroke(new Path2D(d))); });
    emplacements(images.length, m.disposition, m.format).forEach(([ex, ey, ew, eh, rot, forme], i) => {
      const w0 = (ew * w) / 100, h0 = (eh * hImg) / 100;
      c.save();
      const pivot = forme?.attache ? 0 : h0 / 2; // une photo pendue tourne autour de sa pince
      c.translate(x + (ex * w) / 100 + w0 / 2, y + bord + (ey * hImg) / 100 + pivot);
      c.rotate((rot * Math.PI) / 180);
      c.translate(0, h0 / 2 - pivot);
      if (forme?.coupe) {
        c.beginPath();
        coins(forme.coupe).forEach(([cx, cy, sx, sy]) => c.lineTo(-w0 / 2 + (cx * w0) / 100 + sx * bord, -h0 / 2 + (cy * h0) / 100 + sy * bord));
        c.closePath(); c.clip();
        photo(c, images[i], -w0 / 2, -h0 / 2, w0, h0, p.photos[i], 0);
      } else if (surPapier(m.disposition)) {
        c.save();
        c.shadowColor = 'rgba(23,53,42,.3)'; c.shadowBlur = 22; c.shadowOffsetY = 6;
        c.fillStyle = '#fff'; c.fillRect(-w0 / 2, -h0 / 2, w0, h0);
        c.restore();
        photo(c, images[i], -w0 / 2 + 18, -h0 / 2 + 18, w0 - 36, h0 - 36, p.photos[i], 4);
      } else {
        photo(c, images[i], -w0 / 2 + bord, -h0 / 2 + bord, w0 - 2 * bord, h0 - 2 * bord, p.photos[i], bord ? 12 : 0);
      }
      c.restore();
    });
    if (accroche) dansLeRepere(() => accroche.pinces.forEach(([px, py, r]) => {
      c.save();
      c.translate(px, py); c.rotate((r * Math.PI) / 180);
      c.fillStyle = '#D9A05B'; c.strokeStyle = '#8A5A2B'; c.lineWidth = 0.3;
      c.fill(new Path2D(PINCE)); c.stroke(new Path2D(PINCE));
      c.restore();
    }));
    c.restore();
    c.fillStyle = encre(m.fond);
    c.font = police(700, grandTitre, 'Titres');
    c.textAlign = 'center';
    titre.forEach((l, i) => c.fillText(l, milieu, y + hImg + 2 * bord + 10 + i * grandTitre * 1.2));
    c.textAlign = 'left';
    y = bloc.cote ? haut : y + hImg + 2 * bord + hTitre + 36;
  }
  const gauche = bloc.cote ? MARGE + zone + 40 : MARGE;
  c.fillStyle = '#17352A';
  c.font = police(400, taille);
  for (const l of texte) { c.fillText(l, gauche, y); y += taille * 1.35; }
  c.font = police(700, 38, 'Titres');
  c.fillText(`${p.prenom}, ${jour(p.date_photos)}`, gauche, y + (texte.length ? 16 : 0));
}

// PDF minimal : une image JPEG par page.
function assembler(images) {
  const enc = new TextEncoder();
  const morceaux = [], reperes = [];
  let taille = 0;
  const ecrire = (m) => { const o = typeof m === 'string' ? enc.encode(m) : m; morceaux.push(o); taille += o.length; };
  const objet = (n, ...contenu) => { reperes[n] = taille; ecrire(`${n} 0 obj\n`); contenu.forEach(ecrire); ecrire('\nendobj\n'); };
  ecrire('%PDF-1.4\n');
  ecrire(new Uint8Array([37, 226, 227, 207, 211, 10]));
  objet(1, '<< /Type /Catalog /Pages 2 0 R >>');
  objet(2, `<< /Type /Pages /Count ${images.length} /Kids [${images.map((_, i) => `${3 + i * 3} 0 R`).join(' ')}] >>`);
  images.forEach((jpeg, i) => {
    const n = 3 + i * 3, dessin = 'q 595.28 0 0 841.89 0 0 cm /P Do Q';
    objet(n, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /XObject << /P ${n + 2} 0 R >> >> /Contents ${n + 1} 0 R >>`);
    objet(n + 1, `<< /Length ${dessin.length} >>\nstream\n${dessin}\nendstream`);
    objet(n + 2, `<< /Type /XObject /Subtype /Image /Width ${L} /Height ${H} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`, jpeg, '\nendstream');
  });
  const debut = taille;
  ecrire(`xref\n0 ${reperes.length}\n0000000000 65535 f \n`);
  for (let n = 1; n < reperes.length; n++) ecrire(`${String(reperes[n]).padStart(10, '0')} 00000 n \n`);
  ecrire(`trailer\n<< /Size ${reperes.length} /Root 1 0 R >>\nstartxref\n${debut}\n%%EOF\n`);
  return new Blob(morceaux, { type: 'application/pdf' });
}

// Du plus ancien au plus récent d'après la date des photos, deux publications par page quand elles restent lisibles.
// Chaque partie, avec son titre, commence sur une nouvelle page.
export async function journal(parties, adresse, avancer) {
  await Promise.all([document.fonts.load('800 88px Titres'), document.fonts.load('400 46px Texte')]);
  const images = [], total = parties.reduce((n, p) => n + p.publications.length, 0);
  let faites = 0;
  for (const { titre, sousTitre, publications } of parties) {
    const liste = [...publications].sort((x, y) => x.date_photos.localeCompare(y.date_photos) || x.cree_le.localeCompare(y.cree_le));
    for (let i = 0; i < liste.length;) {
      avancer(faites + i + 1, total);
      const toile = document.createElement('canvas');
      toile.width = L; toile.height = H;
      const c = toile.getContext('2d');
      c.fillStyle = '#fff'; c.fillRect(0, 0, L, H);
      c.textBaseline = 'top';
      let y = MARGE;
      if (i === 0) {
        c.fillStyle = '#17352A';
        c.font = police(800, 88, 'Titres'); c.fillText(titre, MARGE, y);
        c.font = police(400, 38); c.fillText(sousTitre, MARGE, y + 108);
        y += 200;
      }
      const place = H - MARGE - y;
      const paire = i + 1 < liste.length && partager(c, liste[i], liste[i + 1], place);
      if (paire) {
        const [[un, h1], [deux, h2]] = paire;
        await dessinerUne(c, un, y, h1, adresse);
        y += h1 + BLANC / 2;
        c.fillStyle = '#D5DFD3'; c.fillRect(MARGE, y - 1, LARGE, 2);
        await dessinerUne(c, deux, y + BLANC / 2, h2, adresse);
        i += 2;
      } else {
        await dessinerUne(c, composer(c, liste[i], 'seule'), y, place, adresse);
        i += 1;
      }
      images.push(new Uint8Array(await (await enJpeg(toile, 0.86)).arrayBuffer()));
    }
    faites += liste.length;
  }
  return { blob: assembler(images), pages: images.length };
}
