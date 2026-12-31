import { h, dessin, chaine, jour, aujourdhui, nomDuMois } from './dom.js?v=7';
import * as stock from './stockage.js?v=7';
import { DISPOSITIONS, FORMATS, BORDURES, FONDS, MAX_PHOTOS, reglages, cadrage, agrandi, encre, emplacements, surPapier, decoupe, accroches, PINCE } from './montage.js?v=7';
import { alleger } from './images.js?v=7';
import { journal } from './pdf.js?v=7';
import { sauvegarder } from './sauvegarde.js?v=7';
import { cadrer } from './cadreur.js?v=7';
import { echanges } from './echanges.js?v=7';

const racine = document.getElementById('app');
const etat = { moi: null, role: null, page: 'mur', publications: [], adresse: () => '', info: '', brouillon: null, mois: '', pdf: null };
const prenomConnu = () => localStorage.getItem('ribambelle-prenom') ?? '';
const retenirPrenom = (nom) => localStorage.setItem('ribambelle-prenom', nom);
const montrer = (...e) => racine.replaceChildren(...e);

function expliquer(e) {
  console.error(e);
  if (e?.message === 'refuse' || e?.code === '42501') return "Cette action n'est pas autorisée depuis cet appareil.";
  if (e?.message === 'photo') return "Une photo n'a pas pu être chargée. Réessayez dans un instant.";
  return 'La connexion a échoué. Vérifiez internet, puis réessayez.';
}

/* Entrée */

const SOUCIS = {
  refuse: "Ce n'est pas le bon mot. Vérifiez et réessayez.",
  attendre: "Trop d'essais. Réessayez dans une heure.",
  court: 'Choisissez deux mots différents : au moins 8 caractères pour la famille et 10 pour la gestion.',
  deja: 'Le site est déjà installé. Rechargez la page.',
};

function porte({ intro, champs, bouton, valider }) {
  const message = h('p', { class: 'message', role: 'status' });
  const saisies = champs.map(([id, nom]) => h('input', { id, type: 'text', required: true, maxLength: 60, autocomplete: 'off', autocapitalize: 'none', spellcheck: false, 'aria-label': nom }));
  const envoi = h('button', { class: 'fort grand', type: 'submit' }, bouton);
  document.body.className = 'sombre';
  montrer(h('main', { class: 'porte' }, h('form', {
    onsubmit: async (e) => {
      e.preventDefault();
      envoi.disabled = true;
      message.textContent = '';
      try {
        const r = await valider(...saisies.map((s) => s.value));
        if (r === 'famille' || r === 'gestion') { etat.role = r; await ouvrir(); return; }
        message.textContent = SOUCIS[r] ?? SOUCIS.refuse;
      } catch (err) { message.textContent = expliquer(err); }
      envoi.disabled = false;
    },
  }, chaine(), h('h1', {}, 'La Ribambelle'), h('p', {}, intro),
  champs.map(([id, nom], i) => h('div', { class: 'pile' }, h('label', { htmlFor: id }, nom), saisies[i])),
  envoi, message)));
}
const porteFamille = () => porte({
  intro: 'Les photos de la famille, réservées à la famille.',
  champs: [['mot', 'Le mot de la famille']], bouton: 'Entrer', valider: stock.entrer,
});
const premiereFois = () => porte({
  intro: "Première ouverture : choisissez deux mots de passe. Celui de la famille est à partager avec le lien. Celui de gestion est pour vous seul, gardez-le précieusement.",
  champs: [['mot-famille', 'Mot de la famille (8 caractères ou plus)'], ['mot-gestion', 'Mot de gestion (10 caractères ou plus)']],
  bouton: 'Installer', valider: stock.installer,
});

/* Mur */

// Une photo cadrée : le même calcul que dans le PDF, avec le point gardé comme centre du zoom.
const vuePhoto = (f, src, alt, rayon = '') => h('span', { class: 'photo', style: { borderRadius: rayon } },
  h('img', { src, alt, decoding: 'async', loading: 'lazy', style: { objectPosition: cadrage(f.pos), transformOrigin: cadrage(f.pos), transform: agrandi(f.zoom) > 1 ? `scale(${agrandi(f.zoom)})` : '' } }));

function montage(p, adresse) {
  const m = reglages(p.montage);
  const pola = surPapier(m.disposition);
  const places = emplacements(p.photos.length, m.disposition, m.format);
  const fil = accroches(p.photos.length, m), vueFil = fil && { class: 'fil', viewBox: `0 0 100 ${fil.haut}` };
  return h('div', { class: `montage${pola ? ' polaroids' : ''}`, style: { background: m.fond, padding: `${m.bordure / 2}px` } },
    h('div', { class: 'cadre', style: { aspectRatio: m.format } },
      fil && dessin(vueFil, fil.fils.map((d) => ['path', { d, fill: 'none', stroke: encre(m.fond), 'stroke-width': 0.6 }])), p.photos.map((f, i) => {
      const [x, y, w, ht, r, forme] = places[i];
      return h('div', { style: { left: `${x}%`, top: `${y}%`, width: `${w}%`, height: `${ht}%`, padding: pola || forme?.coupe ? '0' : `${m.bordure / 2}px`, transform: r ? `rotate(${r}deg)` : '', transformOrigin: forme?.attache ? '50% 0' : '', clipPath: forme?.coupe ? decoupe(forme.coupe, m.bordure / 2) : '' } },
        vuePhoto(f, adresse(f), `Photo ${i + 1} de ${p.prenom || 'la publication'}`, pola ? '' : m.bordure && !forme?.coupe ? '6px' : '0'));
    }), fil && dessin(vueFil, fil.pinces.map(([x, y, r]) => ['path', { d: PINCE, transform: `translate(${x} ${y}) rotate(${r})`, fill: '#D9A05B', stroke: '#8A5A2B', 'stroke-width': 0.3 }]))),
    m.titre.trim() && h('p', { class: 'titre-montage', style: { color: encre(m.fond) } }, m.titre));
}
const adresseDe = (f) => etat.adresse(f.chemin);
const peutModifier = (p) => p.auteur === etat.moi || etat.role === 'gestion';

const carte = (p) => h('article', { class: 'carte' },
  p.photos.length > 0 && montage(p, adresseDe),
  h('div', { class: 'legende' },
    p.texte && h('p', { class: 'texte' }, p.texte),
    h('div', { class: 'pied' }, h('p', {}, h('strong', {}, p.prenom), `, ${jour(p.date_photos)}`),
      peutModifier(p) && h('button', { type: 'button', 'aria-label': `Modifier la publication de ${p.prenom} du ${jour(p.date_photos)}`, onclick: () => commencer(p) }, 'Modifier')),
    echanges(p, { moi: etat.moi, gestion: etat.role === 'gestion', prenom: prenomConnu, retenir: retenirPrenom, expliquer })));

const choixPhotos = (nom, classe, action) => h('label', { class: `bouton ${classe}` }, nom,
  h('input', { type: 'file', accept: 'image/*,.heic,.heif', multiple: true, onchange: (e) => { const f = [...e.target.files]; e.target.value = ''; if (f.length) action(f); } }));

// Les cartes se rangent de gauche à droite, pour que les plus récentes restent toutes en haut.
const nombreDeColonnes = () => Math.min(3, Math.max(1, Math.floor((Math.min(innerWidth, 1180) - 24) / 324)));
let ranger = () => {};
function colonnes(publications) {
  const cartes = publications.map(carte);
  const el = h('div', { class: 'mur' });
  let n = 0;
  ranger = () => {
    if (n === nombreDeColonnes()) return;
    n = nombreDeColonnes();
    el.replaceChildren(...Array.from({ length: n }, (_, k) => h('div', {}, cartes.filter((_, i) => i % n === k))));
  };
  ranger();
  return el;
}
addEventListener('resize', () => ranger());

function mur() {
  return [
    h('section', { class: 'accueil', id: 'accueil' },
      h('div', {}, h('h1', {}, 'Le mur familial'), h('p', {}, 'Partagez vos photos et vos nouvelles avec toute la famille.'),
        etat.info && h('p', { role: 'status', class: 'message' }, etat.info)),
      !etat.brouillon && h('div', { class: 'rang' },
        choixPhotos('Ajouter des photos', 'fort grand', (f) => { commencer(); etat.brouillon.recevoir(f); }),
        h('button', { type: 'button', class: 'grand', onclick: () => commencer(null, true) }, 'Écrire un mot'))),
    etat.brouillon?.element,
    etat.publications.length > 0 && colonnes(etat.publications),
    !etat.publications.length && !etat.brouillon && h('p', {}, 'Le mur est encore vide. À vous de commencer !'),
    !etat.brouillon && accesAdmin(),
  ];
}

// Une sauvegarde sur l'ordinateur, car une suppression sur le mur est définitive.
let lienSauvegarde = '';
function blocSauvegarde() {
  const message = h('p', { class: 'message', role: 'status' });
  const bouton = h('button', { type: 'button', class: 'fort', onclick: async () => {
    bouton.disabled = true;
    message.textContent = 'Préparation…';
    try {
      await rafraichir();
      const { blob, photos, manquantes } = await sauvegarder(etat.publications, etat.adresse, aujourdhui(), (i, t) => { message.textContent = `Photo ${i} sur ${t}…`; });
      if (lienSauvegarde) URL.revokeObjectURL(lienSauvegarde);
      lienSauvegarde = URL.createObjectURL(blob);
      const nom = `la-ribambelle-${aujourdhui()}.zip`;
      h('a', { href: lienSauvegarde, download: nom }).click();
      const poids = (blob.size / 1e6).toLocaleString('fr-FR', { maximumFractionDigits: 1 });
      message.replaceChildren(manquantes ? `Attention, ${manquantes} ${manquantes > 1 ? 'photos manquent' : 'photo manque'} dans la sauvegarde. Réessayez plus tard. ` : `Sauvegarde prête : ${photos} ${photos > 1 ? 'photos' : 'photo'}, ${poids} Mo. `,
        h('a', { href: lienSauvegarde, download: nom }, 'Télécharger à nouveau'));
    } catch (e) { message.textContent = expliquer(e); }
    bouton.disabled = false;
  } }, 'Tout sauvegarder');
  return h('div', { class: 'pile sauvegarde' }, h('p', {}, 'Téléchargez toutes les photos et tous les textes du mur dans un fichier zip, à garder sur votre ordinateur.'), bouton, message);
}

// Un appareil ne modifie que ses propres publications. Le mot de gestion lève cette limite.
function accesAdmin() {
  if (etat.role === 'gestion') {
    return h('details', { class: 'admin' }, h('summary', {}, 'Accès admin'),
      h('div', { class: 'reglages' }, h('p', {}, "Cet appareil a l'accès admin : vous pouvez modifier et supprimer toutes les publications."), blocSauvegarde(), reglagesFamille()));
  }
  const message = h('p', { class: 'message', role: 'status' });
  const champ = h('input', { id: 'gestion', type: 'text', required: true, maxLength: 60, autocomplete: 'off', autocapitalize: 'none', spellcheck: false });
  return h('details', { class: 'admin' }, h('summary', {}, 'Accès admin'), h('form', { class: 'reglages', onsubmit: async (e) => {
    e.preventDefault();
    try {
      const r = await stock.entrer(champ.value);
      if (r !== 'gestion') { message.textContent = r === 'attendre' ? SOUCIS.attendre : "Ce n'est pas le mot de gestion."; return; }
      etat.role = r;
      finir('Vous pouvez maintenant tout modifier depuis cet appareil.');
    } catch (err) { message.textContent = expliquer(err); }
  } }, h('p', {}, 'Entrez le mot de gestion pour modifier toutes les publications depuis cet appareil.'),
  h('label', { htmlFor: 'gestion' }, 'Mot de gestion'), champ, h('button', { type: 'submit' }, 'Valider'), message));
}

/* Publier ou modifier */

function commencer(p = null, mot = false) {
  etat.brouillon?.fermer();
  etat.info = '';
  etat.brouillon = atelier(p, p ? !p.photos.length : mot);
  dessiner();
  etat.brouillon.element.scrollIntoView({ block: 'start' });
}
function finir(info) {
  etat.brouillon?.fermer();
  etat.brouillon = null;
  etat.info = info;
  dessiner();
  document.getElementById('accueil')?.scrollIntoView({ block: 'start' });
}

// `sansPhoto` : un simple mot, sans choix de photos ni montage.
function atelier(p, sansPhoto) {
  const m = reglages(p?.montage);
  let photos = (p?.photos ?? []).map((f) => ({ chemin: f.chemin, pos: cadrage(f.pos), zoom: agrandi(f.zoom) }));
  const temporaires = new Set();
  let occupe = false, sur = false;
  const vue = (f) => f.apercu ?? etat.adresse(f.chemin);

  const message = h('p', { class: 'message', role: 'status' });
  const apercu = h('div', { class: 'a-cadrer', hidden: sansPhoto, onclick: (e) => { const i = [...apercu.querySelectorAll('.cadre > div')].indexOf(e.target.closest('.cadre > div')); if (i >= 0) recadrer(i); } }), options = h('div', { class: 'pile', style: { gap: '24px' } });
  const mot = h('textarea', { id: 'texte', rows: 3, maxLength: 400, value: p?.texte ?? '' });
  const prenom = h('input', { id: 'prenom', type: 'text', maxLength: 40, autocomplete: 'given-name', value: p?.prenom ?? prenomConnu() });
  const date = h('input', { id: 'date', type: 'date', value: p?.date_photos ?? aujourdhui() });
  const enregistrer = h('button', { type: 'button', class: 'fort', onclick: sauver }, p ? 'Enregistrer' : 'Mettre sur le mur');
  const annuler = h('button', { type: 'button', onclick: () => finir('') }, 'Annuler');
  const effacer = p && h('button', { type: 'button', onclick: retirer }, 'Supprimer');

  const bloquer = (oui, texte = '') => { occupe = oui; [enregistrer, annuler, effacer].forEach((b) => b && (b.disabled = oui)); message.textContent = texte; };
  const choix = (nom, liste, cle) => h('div', { class: 'pile', role: 'group', 'aria-label': nom }, h('span', { class: 'etiquette' }, nom), h('div', { class: 'rang' },
    liste.map(([v, n]) => cle === 'fond'
      ? h('button', { type: 'button', class: 'pastille', 'aria-label': n, 'aria-pressed': m.fond === v, style: { background: v }, onclick: () => regler(cle, v) })
      : h('button', { type: 'button', 'aria-pressed': m[cle] === v, onclick: () => regler(cle, v) }, n))));
  const autreCouleur = () => {
    const libre = !FONDS.some(([v]) => v === m.fond);
    return h('label', { class: 'autre-couleur' }, h('input', { type: 'color', class: libre ? 'choisie' : '', value: m.fond,
      oninput: (e) => { m.fond = e.target.value.toUpperCase(); voir(); }, onchange: (e) => regler('fond', e.target.value.toUpperCase()) }), 'Choisir une autre couleur');
  };
  const titre = h('input', { id: 'titre', type: 'text', maxLength: 60, value: m.titre, oninput: (e) => { m.titre = e.target.value; voir(); } });
  const details = h('details', {}, h('summary', {}, 'Personnaliser le montage'));
  const dispositions = h('div', { class: 'pile', role: 'group', 'aria-label': 'Disposition' });
  const ordre = h('div', { class: 'pile' }), styles = h('div', { class: 'pile', style: { gap: '20px' } });
  details.append(h('div', { class: 'pile', style: { gap: '20px', paddingTop: '20px' } }, styles, h('div', { class: 'pile' }, h('label', { htmlFor: 'titre' }, 'Titre sur le montage (facultatif)'), titre)));
  options.append(ordre, dispositions, details);

  async function recadrer(i) {
    if (occupe) return;
    const f = photos[i], place = apercu.querySelectorAll('.photo')[i];
    const choisi = await cadrer({ src: vue(f), ratio: place.clientWidth / place.clientHeight, pos: f.pos, zoom: f.zoom, nom: `Photo ${i + 1}`, coupe: emplacements(photos.length, m.disposition, m.format)[i][5]?.coupe });
    if (choisi) { Object.assign(f, choisi); tracer(); }
  }
  function regler(cle, v) { m[cle] = v; tracer(); }
  function voir() {
    apercu.replaceChildren(photos.length ? montage({ photos, montage: m, prenom: prenom.value }, vue) : h('div', { class: 'vide' }, 'Votre montage apparaîtra ici.'));
  }
  function tracer() {
    voir();
    options.hidden = !photos.length;
    dispositions.replaceChildren(h('span', { class: 'etiquette' }, 'Disposition'), h('div', { class: 'dispositions' }, DISPOSITIONS.map(([v, n]) =>
      h('button', { type: 'button', 'aria-pressed': m.disposition === v, onclick: () => regler('disposition', v) },
        h('span', { class: 'schema', 'aria-hidden': 'true' }, emplacements(Math.max(photos.length, 3), v).map(([x, y, w, ht, r, forme]) =>
          h('i', { style: { left: `${x}%`, top: `${y}%`, width: `${w}%`, height: `${ht}%`, transform: `rotate(${r}deg)`, clipPath: forme?.coupe ? decoupe(forme.coupe, 1) : '', padding: forme?.coupe ? '0' : '' } })),
        v === 'fil' && dessin({ class: 'fil', viewBox: '0 0 100 75', preserveAspectRatio: 'none' }, accroches(Math.max(photos.length, 3), reglages({ disposition: 'fil' })).fils.map((d) => ['path', { d, fill: 'none', stroke: 'currentColor', 'stroke-width': 2 }]))), n))));
    ordre.replaceChildren(h('span', { class: 'etiquette' }, 'Vos photos'), ...photos.map((f, i) => h('div', { class: 'photo-choisie' },
      vuePhoto(f, vue(f), `Photo ${i + 1}`),
      h('button', { type: 'button', class: 'cadrer', 'aria-label': `Cadrer la photo ${i + 1}`, onclick: () => recadrer(i) }, 'Cadrer'),
      h('button', { type: 'button', 'aria-label': `Avancer la photo ${i + 1}`, disabled: i === 0, onclick: () => { [photos[i - 1], photos[i]] = [photos[i], photos[i - 1]]; tracer(); } }, '↑'),
      h('button', { type: 'button', 'aria-label': `Retirer la photo ${i + 1}`, onclick: () => { photos.splice(i, 1); tracer(); } }, '×'))));
    styles.replaceChildren(choix('Format', FORMATS, 'format'), choix('Bordures', BORDURES, 'bordure'), choix('Couleur du fond', FONDS, 'fond'), autreCouleur());
  }

  async function recevoir(fichiers) {
    if (occupe) return;
    bloquer(true, 'Préparation des photos…');
    let souci = '';
    for (const f of fichiers) {
      if (photos.length >= MAX_PHOTOS) { souci = `Un montage contient ${MAX_PHOTOS} photos au maximum.`; break; }
      try {
        const blob = await alleger(f);
        const url = URL.createObjectURL(blob);
        temporaires.add(url);
        photos.push({ blob, apercu: url, pos: '50% 50%', zoom: 1 });
        tracer();
      } catch { souci = `« ${f.name} » n'a pas pu être lue. Essayez avec une photo JPEG, PNG ou HEIC.`; }
    }
    bloquer(false, souci);
  }

  async function sauver() {
    const texte = mot.value.trim(), nom = prenom.value.trim();
    if (!photos.length && !texte) return void (message.textContent = sansPhoto ? 'Écrivez un petit mot.' : 'Ajoutez une photo ou écrivez un petit mot.');
    if (!nom) { message.textContent = 'Indiquez votre prénom pour que la famille sache qui écrit.'; prenom.focus(); return; }
    if (!date.value) { message.textContent = 'Indiquez la date.'; date.focus(); return; }
    bloquer(true, 'Enregistrement…');
    const nouveaux = [];
    try {
      for (const [i, f] of photos.entries()) {
        if (f.chemin) continue;
        message.textContent = `Envoi de la photo ${i + 1} sur ${photos.length}…`;
        f.chemin = await stock.envoyerPhoto(etat.moi, f.blob);
        nouveaux.push(f);
      }
      const ligne = { prenom: nom, texte, date_photos: date.value, montage: m, photos: photos.map(({ chemin, pos, zoom }) => ({ chemin, pos, zoom })) };
      await (p ? stock.modifier(p.id, ligne) : stock.ajouter(ligne));
      const gardes = new Set(ligne.photos.map((f) => f.chemin));
      await stock.retirerPhotos((p?.photos ?? []).map((f) => f.chemin).filter((c) => !gardes.has(c))).catch(console.error);
    } catch (e) {
      // La publication n'existe pas : on ne laisse pas de photos orphelines.
      await stock.retirerPhotos(nouveaux.map((f) => f.chemin)).catch(() => {});
      nouveaux.forEach((f) => delete f.chemin);
      bloquer(false, expliquer(e));
      return;
    }
    if (!p) retenirPrenom(nom);
    await rafraichir().catch(console.error);
    finir(p ? 'Modification enregistrée.' : "C'est sur le mur !");
  }

  async function retirer() {
    if (!sur) { sur = true; effacer.textContent = 'Oui, supprimer'; message.textContent = 'Supprimer cette publication pour toute la famille ?'; return; }
    bloquer(true, 'Suppression…');
    try {
      await stock.supprimer(p.id);
      await stock.retirerPhotos(p.photos.map((f) => f.chemin)).catch(console.error);
      await rafraichir().catch(console.error);
      finir('Publication supprimée.');
    } catch (e) { bloquer(false, expliquer(e)); }
  }

  tracer();
  const element = h('section', { class: 'atelier sombre', 'aria-label': 'Publication' },
    h('div', {}, h('h2', {}, p ? 'Modifier la publication' : sansPhoto ? 'Écrire un mot' : 'Votre publication'),
      !sansPhoto && h('div', { class: 'pile', style: { justifyItems: 'start' } }, choixPhotos('Choisir mes photos', '', recevoir), h('span', {}, `${MAX_PHOTOS} photos au maximum.`)), options),
    h('div', { class: 'apercu' }, apercu,
      h('div', { class: 'pile' }, h('label', { htmlFor: 'texte' }, sansPhoto ? 'Votre mot' : 'Un petit mot (facultatif)'), mot),
      h('div', { class: 'rang', style: { alignItems: 'start' } },
        h('div', { class: 'pile', style: { flex: '1 1 150px' } }, h('label', { htmlFor: 'prenom' }, 'Votre prénom'), prenom),
        h('div', { class: 'pile', style: { flex: '1 1 150px' } }, h('label', { htmlFor: 'date' }, sansPhoto ? 'Date' : 'Date des photos'), date)),
      message, h('div', { class: 'rang' }, enregistrer, annuler, effacer)));
  return { element, recevoir, occupe: () => occupe, fermer: () => temporaires.forEach((u) => URL.revokeObjectURL(u)) };
}

/* Exporter */

const oublierPdf = () => { if (etat.pdf) URL.revokeObjectURL(etat.pdf.url); etat.pdf = null; };
const duMois = () => etat.publications.filter((p) => p.date_photos.startsWith(etat.mois))
  .sort((x, y) => y.date_photos.localeCompare(x.date_photos) || y.cree_le.localeCompare(x.cree_le));

function pageExporter() {
  const mois = [...new Set(etat.publications.map((p) => p.date_photos.slice(0, 7)))].sort().reverse();
  if (!mois.includes(etat.mois)) { etat.mois = mois[0] ?? ''; oublierPdf(); }
  const message = h('p', { class: 'message', role: 'status' }, etat.info);
  if (!mois.length) return h('section', { class: 'export' }, h('div', {}, h('h1', {}, 'Exporter'), h('p', {}, 'Le mur est encore vide. Il n’y a rien à exporter pour le moment.')));

  const liste = duMois(), n = liste.length;
  const choix = h('select', { id: 'mois', onchange: () => { etat.mois = choix.value; etat.info = ''; oublierPdf(); dessiner(); document.getElementById('mois').focus(); } },
    mois.map((m) => h('option', { value: m, selected: m === etat.mois }, nomDuMois(m))));
  const preparer = h('button', { type: 'button', class: 'fort', onclick: async () => {
    preparer.disabled = choix.disabled = true;
    try {
      await rafraichir();
      const { blob, pages } = await journal(duMois(), nomDuMois(etat.mois), etat.adresse, (i, t) => { message.textContent = `Préparation de la publication ${i} sur ${t}…`; });
      etat.pdf = { fichier: new File([blob], `mur-familial-${etat.mois}.pdf`, { type: 'application/pdf' }), url: URL.createObjectURL(blob) };
      etat.info = `Le PDF est prêt (${pages} ${pages > 1 ? 'pages' : 'page'}).`;
      if (etat.page === 'exporter') dessiner();
    } catch (e) { message.textContent = expliquer(e); preparer.disabled = choix.disabled = false; }
  } }, 'Préparer le PDF');

  const actions = h('div', { class: 'rang' });
  if (etat.pdf) {
    const { fichier, url } = etat.pdf;
    const partage = navigator.canShare?.({ files: [fichier] });
    if (partage) actions.append(h('button', { type: 'button', class: 'fort', onclick: () => navigator.share({ files: [fichier] }).catch((e) => { if (e.name !== 'AbortError') message.textContent = 'Le partage a échoué. Téléchargez le PDF à la place.'; }) }, 'Partager sur WhatsApp'));
    actions.append(h('a', { class: `bouton${partage ? '' : ' fort'}`, href: url, download: fichier.name }, 'Télécharger le PDF'));
  } else actions.append(preparer);

  return h('section', { class: 'export' },
    h('div', {}, h('h1', {}, 'Exporter'), h('p', {}, 'Choisissez un mois pour obtenir toutes ses publications en PDF.'),
      h('div', { class: 'pile choix-mois' }, h('label', { htmlFor: 'mois' }, 'Mois'), choix),
      h('p', {}, `${n} ${n > 1 ? 'publications' : 'publication'} ce mois-là.`), actions, message),
    h('div', { class: 'feuilles' }, [...liste].reverse().map((p) => h('article', { class: 'feuille' }, p.photos.length > 0 && montage(p, adresseDe),
      p.texte && h('p', { class: 'texte' }, p.texte), h('h2', {}, `${p.prenom}, ${jour(p.date_photos)}`)))));
}

function reglagesFamille() {
  const message = h('p', { class: 'message', role: 'status' });
  const champ = h('input', { id: 'nouveau', type: 'text', required: true, minLength: 8, maxLength: 60, autocomplete: 'off', autocapitalize: 'none' });
  return h('form', { class: 'pile', onsubmit: async (e) => {
    e.preventDefault();
    try {
      const r = await stock.changerMot(champ.value);
      message.textContent = r === 'ok' ? "C'est changé. Donnez le nouveau mot à la famille." : 'Choisissez un autre mot, avec au moins 8 caractères.';
      if (r === 'ok') champ.value = '';
    } catch (err) { message.textContent = expliquer(err); }
  } }, h('label', { htmlFor: 'nouveau' }, 'Changer le mot de la famille'), h('p', {}, 'Tous les autres appareils devront entrer le nouveau mot.'), champ, h('button', { type: 'submit' }, 'Changer'), message);
}

/* Démarrage */

function dessiner() {
  document.body.className = '';
  const onglet = (id, nom) => h('button', { type: 'button', 'aria-pressed': etat.page === id, onclick: () => {
    if (etat.brouillon?.occupe()) return;
    etat.brouillon?.fermer();
    oublierPdf();
    Object.assign(etat, { page: id, info: '', brouillon: null });
    dessiner();
  } }, nom);
  montrer(h('div', { class: 'page' },
    h('header', { class: 'haut' }, h('div', {}, chaine(), h('p', { class: 'nom' }, 'La Ribambelle')), h('nav', { 'aria-label': 'Pages' }, onglet('mur', 'Le mur'), onglet('exporter', 'Exporter'))),
    h('main', {}, etat.page === 'mur' ? mur().flat(Infinity).filter(Boolean) : pageExporter())));
}
async function rafraichir() {
  const liste = await stock.publications();
  etat.adresse = await stock.adressesPhotos(liste.flatMap((p) => p.photos.map((f) => f.chemin)));
  etat.publications = liste;
}
async function ouvrir() { await rafraichir(); dessiner(); }

async function demarrer() {
  if (!stock.branche) return montrer(h('p', { class: 'patience' }, "Le site est en cours d'installation. Revenez bientôt !"));
  try {
    etat.moi = await stock.identite();
    etat.role = await stock.monRole();
    if (etat.role) await ouvrir();
    else if (await stock.estInstalle()) porteFamille();
    else premiereFois();
  } catch (e) {
    montrer(h('div', { class: 'patience' }, h('p', {}, expliquer(e)), h('p', {}, h('button', { type: 'button', onclick: () => location.reload() }, 'Réessayer'))));
  }
}

// Au retour sur la page, on reprend les nouveautés, sauf si quelqu'un est en train d'écrire.
const saisieEnCours = () => document.activeElement?.matches('input, textarea, select') || [...document.querySelectorAll('.echanges textarea')].some((t) => t.value.trim());
document.addEventListener('visibilitychange', async () => {
  if (document.visibilityState !== 'visible' || !etat.role || etat.brouillon || etat.pdf || document.querySelector('.admin[open]') || saisieEnCours()) return;
  try { await rafraichir(); if (!etat.brouillon && !etat.pdf && !saisieEnCours()) dessiner(); } catch (e) { console.error(e); }
});
demarrer();
