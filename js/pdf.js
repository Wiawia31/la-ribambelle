import { emplacements, reglages, cadrage, encre } from './montage.js';
import { charger, enJpeg } from './images.js';
import { jour } from './dom.js';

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

function photo(c, img, x, y, w, h, pos, rayon) {
  const [px, py] = cadrage(pos).split(' ').map((v) => parseFloat(v) / 100);
  const k = Math.max(w / img.naturalWidth, h / img.naturalHeight);
  const lw = w / k, lh = h / k;
  c.save();
  c.beginPath();
  c.roundRect(x, y, w, h, rayon);
  c.clip();
  c.drawImage(img, (img.naturalWidth - lw) * px, (img.naturalHeight - lh) * py, lw, lh, x, y, w, h);
  c.restore();
}

async function page(p, adresse, entete) {
  const toile = document.createElement('canvas');
  toile.width = L; toile.height = H;
  const c = toile.getContext('2d');
  c.fillStyle = '#fff'; c.fillRect(0, 0, L, H);
  c.textBaseline = 'top';
  let y = MARGE;
  if (entete) {
    c.fillStyle = '#17352A';
    c.font = police(800, 88, 'Titres'); c.fillText('Pour Mamie', MARGE, y);
    c.font = police(400, 38); c.fillText(entete, MARGE, y + 108);
    y += 200;
  }
  const m = reglages(p.montage);
  let taille = 46;
  c.font = police(400, taille);
  let texte = p.texte ? lignes(c, p.texte, LARGE) : [];
  if (texte.length > 9) { taille = 38; c.font = police(400, taille); texte = lignes(c, p.texte, LARGE); }
  const bas = Math.min(texte.length * taille * 1.35 + 24, 800) + 60;

  if (p.photos.length) {
    const titre = m.titre.trim();
    c.font = police(700, 48, 'Titres');
    const lt = titre ? lignes(c, titre, LARGE - 40) : [];
    const ht = lt.length * 58 + (lt.length ? 30 : 0);
    const [a, b] = m.format.split(' / ').map(Number);
    const bord = m.bordure; // 6 ou 18 à l'écran, doublé sur le papier
    const w = Math.min(LARGE, ((H - MARGE - y - bas - ht - 50 - 2 * bord) * a) / b);
    const hImg = (w * b) / a;
    const x = (L - w) / 2;
    c.fillStyle = m.fond;
    c.beginPath(); c.roundRect(x - (w < LARGE ? bord : 0), y, w + (w < LARGE ? 2 * bord : 0), hImg + 2 * bord + ht, 18); c.fill();
    c.save(); c.clip();
    const images = await Promise.all(p.photos.map(async (f) => {
      const r = await fetch(adresse(f.chemin));
      if (!r.ok) throw new Error('photo');
      const url = URL.createObjectURL(await r.blob());
      try { return await charger(url); } finally { URL.revokeObjectURL(url); }
    }));
    emplacements(images.length, m.disposition).forEach(([ex, ey, ew, eh, rot], i) => {
      const w0 = (ew * w) / 100, h0 = (eh * hImg) / 100;
      c.save();
      c.translate(x + (ex * w) / 100 + w0 / 2, y + bord + (ey * hImg) / 100 + h0 / 2);
      c.rotate((rot * Math.PI) / 180);
      if (m.disposition === 'polaroids') {
        c.save();
        c.shadowColor = 'rgba(23,53,42,.3)'; c.shadowBlur = 22; c.shadowOffsetY = 6;
        c.fillStyle = '#fff'; c.fillRect(-w0 / 2, -h0 / 2, w0, h0);
        c.restore();
        photo(c, images[i], -w0 / 2 + 18, -h0 / 2 + 18, w0 - 36, h0 - 36, p.photos[i].pos, 4);
      } else {
        photo(c, images[i], -w0 / 2 + bord, -h0 / 2 + bord, w0 - 2 * bord, h0 - 2 * bord, p.photos[i].pos, bord ? 12 : 0);
      }
      c.restore();
    });
    c.restore();
    c.fillStyle = encre(m.fond);
    c.font = police(700, 48, 'Titres');
    c.textAlign = 'center';
    lt.forEach((l, i) => c.fillText(l, L / 2, y + hImg + 2 * bord + 10 + i * 58));
    c.textAlign = 'left';
    y += hImg + 2 * bord + ht + 36;
  }
  c.fillStyle = '#17352A';
  c.font = police(400, taille);
  for (const l of texte) { c.fillText(l, MARGE, y); y += taille * 1.35; }
  c.font = police(700, 38, 'Titres');
  c.fillText(`${p.prenom}, ${jour(p.date_photos)}`, MARGE, y + (texte.length ? 16 : 0));
  return new Uint8Array(await (await enJpeg(toile, 0.86)).arrayBuffer());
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

// Du plus ancien au plus récent, une publication par page.
export async function journal(publications, adresse, avancer) {
  await Promise.all([document.fonts.load('800 88px Titres'), document.fonts.load('400 46px Texte')]);
  const liste = [...publications].reverse();
  const debut = jour(liste[0].date_photos), fin = jour(liste.at(-1).date_photos, true);
  const entete = debut === fin || liste[0].date_photos === liste.at(-1).date_photos ? `Les nouvelles du ${fin}` : `Les nouvelles du ${debut} au ${fin}`;
  const images = [];
  for (const [i, p] of liste.entries()) {
    avancer(i + 1, liste.length);
    images.push(await page(p, adresse, i === 0 ? entete : ''));
  }
  return assembler(images);
}
