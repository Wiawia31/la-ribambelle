import { jour } from './dom.js?v=10';

const TABLE = Uint32Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c; });
const crc32 = (octets) => { let c = -1; for (const o of octets) c = TABLE[(c ^ o) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };

// Archive ZIP sans compression : les photos JPEG sont déjà compressées.
function creerZip() {
  const enc = new TextEncoder(), morceaux = [], index = [];
  let position = 0;
  const entete = (taille, champs) => {
    const v = new DataView(new ArrayBuffer(taille));
    for (const [ou, octets, valeur] of champs) octets === 4 ? v.setUint32(ou, valeur, true) : v.setUint16(ou, valeur, true);
    return v.buffer;
  };
  return {
    ajouter(chemin, octets, date) {
      const nom = enc.encode(chemin), crc = crc32(octets);
      const [a, m, j] = date.split('-').map(Number);
      const dos = ((Math.max(a, 1980) - 1980) << 9) | (m << 5) | j;
      // Version 2.0, noms en UTF-8, aucune compression, midi.
      const commun = (d) => [[d, 2, 20], [d + 2, 2, 0x0800], [d + 4, 2, 0], [d + 6, 2, 12 << 11], [d + 8, 2, dos], [d + 10, 4, crc], [d + 14, 4, octets.length], [d + 18, 4, octets.length], [d + 22, 2, nom.length]];
      index.push(entete(46, [[0, 4, 0x02014b50], [4, 2, 20], ...commun(6), [42, 4, position]]), nom);
      morceaux.push(entete(30, [[0, 4, 0x04034b50], ...commun(4)]), nom, new Blob([octets]));
      position += 30 + nom.length + octets.length;
    },
    terminer() {
      const taille = index.reduce((s, x) => s + x.byteLength, 0), n = index.length / 2;
      return new Blob([...morceaux, ...index, entete(22, [[0, 4, 0x06054b50], [8, 2, n], [10, 2, n], [12, 4, taille], [16, 4, position]])], { type: 'application/zip' });
    },
  };
}

async function telecharger(url) {
  for (let essai = 0; ; essai++) {
    try {
      const r = await fetch(url);
      if (!r.ok) throw new Error('photo');
      return new Uint8Array(await r.arrayBuffer());
    } catch (e) { if (essai === 2) throw e; }
  }
}

// Windows refuse certains caractères dans les noms de fichiers.
const nomSur = (texte) => texte.replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').replace(/[. ]+$/, '').trim() || 'Famille';

// Toutes les photos rangées par mois, un fichier de textes à lire, et les données complètes du site.
export async function sauvegarder(publications, adresse, aujourdhui, avancer) {
  const liste = [...publications].sort((x, y) => x.date_photos.localeCompare(y.date_photos) || x.cree_le.localeCompare(y.cree_le));
  const zip = creerZip(), compteurs = new Map(), manquantes = [];
  const total = liste.reduce((s, p) => s + p.photos.length, 0);
  let faites = 0;
  const textes = [`LE MUR FAMILIAL\nSauvegarde du ${jour(aujourdhui, true)}\n${liste.length} publications, ${total} photos`];
  const donnees = [];
  for (const p of liste) {
    const base = `${p.date_photos} ${nomSur(p.prenom)}`;
    const noms = p.photos.map(() => {
      const n = (compteurs.get(base.toLowerCase()) ?? 0) + 1;
      compteurs.set(base.toLowerCase(), n);
      return `${p.date_photos.slice(0, 7)}/${base} ${String(n).padStart(2, '0')}.jpg`;
    });
    await Promise.all(p.photos.map(async (f, i) => {
      try { zip.ajouter(noms[i], await telecharger(adresse(f.chemin)), p.date_photos); } catch { manquantes.push(noms[i]); }
      avancer(++faites, total);
    }));
    textes.push([
      `${p.prenom}, ${jour(p.date_photos, true)}`,
      p.montage?.titre?.trim() && p.photos.length && `Titre : ${p.montage.titre.trim()}`,
      p.defi && `Réponse au défi du mois ${p.defi}`,
      p.texte,
      noms.length && `Photos : ${noms.join(', ')}`,
      p.reactions.length && `Réactions : ${p.reactions.map((r) => `${r.emoji} ${r.prenom}`).join(', ')}`,
      ...p.commentaires.map((c) => `Commentaire de ${c.prenom} : ${c.texte}`),
    ].filter(Boolean).join('\n'));
    donnees.push({ ...p, photos: p.photos.map((f, i) => ({ ...f, fichier: noms[i] })) });
  }
  if (manquantes.length) textes.splice(1, 0, `ATTENTION, photos absentes de cette sauvegarde :\n${manquantes.join('\n')}`);
  const enc = new TextEncoder();
  zip.ajouter('textes.txt', enc.encode(`\ufeff${textes.join('\n\n----------\n\n')}\n`.replace(/\r?\n/g, '\r\n')), aujourdhui);
  zip.ajouter('donnees.json', enc.encode(JSON.stringify(donnees, null, 2)), aujourdhui);
  return { blob: zip.terminer(), photos: total - manquantes.length, manquantes: manquantes.length };
}
