import { h, dessin, chaine, jour, aujourdhui, nomDuMois } from './dom.js?v=10';
import * as stock from './stockage.js?v=10';
import { DISPOSITIONS, FORMATS, BORDURES, FONDS, MAX_PHOTOS, reglages, cadrage, agrandi, encre, emplacements, surPapier, decoupe, accroches, PINCE } from './montage.js?v=10';
import { alleger } from './images.js?v=10';
import { journal } from './pdf.js?v=10';
import { DEFIS, defiDuMoment, defiDe, moisDe } from './defis.js?v=10';
import { decor } from './saison.js?v=10';
import { sauvegarder } from './sauvegarde.js?v=10';
import { cadrer } from './cadreur.js?v=10';
import { echanges } from './echanges.js?v=10';

const racine = document.getElementById('app');
const etat = { moi: null, role: null, page: 'mur', publications: [], adresse: () => '', info: '', brouillon: null, mois: '', defi: null, pdf: null };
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

/* Défi du mois */

const reponses = (d) => etat.publications.filter((p) => p.defi === d.mois);
function ouvrirDefi(d) {
  etat.brouillon?.fermer();
  Object.assign(etat, { page: 'defi', defi: d, info: '', brouillon: null });
  dessiner();
  scrollTo(0, 0);
}
const participer = (d) => choixPhotos('Participer', 'fort', (f) => { commencer(null, false, d); etat.brouillon.recevoir(f); });

function carteDefi(d) {
  const liste = reponses(d), avecPhoto = liste.filter((p) => p.photos.length), n = liste.length;
  const compte = n ? `${n} ${n > 1 ? 'réponses' : 'réponse'}` : 'Aucune réponse';
  return h('section', { class: 'defi', 'aria-label': d.nom, onclick: (e) => { if (!e.target.closest('button, label')) ouvrirDefi(d); } },
    h('div', { class: 'defi-tete' }, h('span', { class: 'defi-emoji', 'aria-hidden': 'true' }, d.emoji),
      h('div', {}, h('p', { class: 'defi-nom' }, d.nom), h('h2', {}, d.titre), h('p', {}, d.consigne))),
    avecPhoto.length > 0 && h('div', { class: 'defi-photos' }, avecPhoto.slice(0, 4).map((p) => h('figure', {}, vuePhoto(p.photos[0], adresseDe(p.photos[0]), `Réponse de ${p.prenom}`, '10px'), h('figcaption', {}, p.prenom)))),
    h('div', { class: 'rang' }, participer(d),
      h('button', { type: 'button', class: 'defi-lien', 'aria-label': `Ouvrir le défi, ${compte.toLowerCase()}`, onclick: () => ouvrirDefi(d) }, `${compte} ›`)));
}

function anciensDefis() {
  const passes = DEFIS.filter((d) => d.fin < aujourdhui() && reponses(d).length).reverse();
  return passes.length > 0 && h('details', { class: 'anciens' }, h('summary', {}, 'Anciens défis'),
    h('div', { class: 'rang' }, passes.map((d) => h('button', { type: 'button', onclick: () => ouvrirDefi(d) }, `${d.emoji} ${d.titre} (${nomDuMois(d.mois).toLowerCase()})`))));
}

function pageDefi() {
  const d = etat.defi, liste = reponses(d);
  return [
    h('section', { class: 'accueil', id: 'accueil' },
      h('div', {}, h('div', {}, h('button', { type: 'button', onclick: () => { if (etat.brouillon?.occupe()) return; etat.brouillon?.fermer(); Object.assign(etat, { page: 'mur', info: '', brouillon: null }); dessiner(); scrollTo(0, 0); } }, '← Retour au mur')),
        h('p', { class: 'defi-nom' }, d.nom), h('h1', {}, `${d.emoji} ${d.titre}`), h('p', {}, d.consigne),
        etat.info && h('p', { role: 'status', class: 'message' }, etat.info)),
      !etat.brouillon && d === defiDuMoment(aujourdhui()) && h('div', { class: 'rang' }, participer(d))),
    etat.brouillon?.element,
    liste.length > 0 ? colonnes(liste) : !etat.brouillon && h('p', {}, "Personne n'a encore participé. À vous de commencer !"),
  ];
}

function mur() {
  // Les réponses au défi restent dans le défi : le mur ne montre que les autres publications.
  const defi = defiDuMoment(aujourdhui()), liste = etat.publications.filter((p) => !defiDe(p));
  return [
    h('section', { class: 'accueil', id: 'accueil' },
      h('div', { class: 'decore' }, decor(aujourdhui()), h('h1', {}, 'Le mur familial'), h('p', {}, 'Partagez vos photos et vos nouvelles avec toute la famille.'),
        etat.info && h('p', { role: 'status', class: 'message' }, etat.info)),
      !etat.brouillon && h('div', { class: 'rang' },
        choixPhotos('Ajouter des photos', 'fort grand', (f) => { commencer(); etat.brouillon.recevoir(f); }),
        h('button', { type: 'button', class: 'grand', onclick: () => commencer(null, true) }, 'Écrire un mot'))),
    etat.brouillon?.element,
    !etat.brouillon && defi && carteDefi(defi),
    liste.length > 0 && colonnes(liste),
    !liste.length && !etat.brouillon && h('p', {}, 'Le mur est encore vide. À vous de commencer !'),
    !etat.brouillon && anciensDefis(),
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

function commencer(p = null, mot = false, defi = null) {
  etat.brouillon?.fermer();
  etat.info = '';
  etat.brouillon = atelier(p, p ? !p.photos.length : mot, defi);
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
function atelier(p, sansPhoto, defiChoisi) {
  const m = reglages(p?.montage);
  let photos = (p?.photos ?? []).map((f) => ({ chemin: f.chemin, pos: cadrage(f.pos), zoom: agrandi(f.zoom) }));
  const temporaires = new Set();
  let occupe = false, sur = false;
  const vue = (f) => f.apercu ?? etat.adresse(f.chemin);

  const message = h('p', { class: 'message', role: 'status' });
  const apercu = h('div', { class: 'a-cadrer', onclick: (e) => { const i = [...apercu.querySelectorAll('.cadre > div')].indexOf(e.target.closest('.cadre > div')); if (i >= 0) recadrer(i); } });
  const mot = h('textarea', { id: 'texte', rows: sansPhoto ? 4 : 2, maxLength: 400, value: p?.texte ?? '' });
  const prenom = h('input', { id: 'prenom', type: 'text', maxLength: 40, autocomplete: 'given-name', value: p?.prenom ?? prenomConnu() });
  const date = h('input', { id: 'date', type: 'date', value: p?.date_photos ?? aujourdhui() });
  // Une réponse au défi garde son défi, même quand il est terminé.
  const defi = defiChoisi ?? (p && defiDe(p)) ?? (sansPhoto ? null : defiDuMoment(aujourdhui()));
  const participe = defi && h('input', { type: 'checkbox', checked: Boolean(defiChoisi || (p && defiDe(p))) });
  const enregistrer = h('button', { type: 'button', class: 'fort', onclick: sauver }, p ? 'Enregistrer' : 'Mettre sur le mur');
  const annuler = h('button', { type: 'button', onclick: () => finir('') }, 'Annuler');
  const effacer = p && h('button', { type: 'button', onclick: retirer }, 'Supprimer');

  const bloquer = (oui, texte = '') => { occupe = oui; [enregistrer, annuler, effacer].forEach((b) => b && (b.disabled = oui)); message.textContent = texte; };

  // Réglages du montage : trois onglets, et des choix sur une ligne qui défile.
  let onglet = 'forme', style = 'fond', choisie = 0;
  const surprise = h('button', { type: 'button', class: 'surprise', onclick: surprendre }, '🎲 Surprends-moi');
  const onglets = h('div', { class: 'onglets', role: 'group', 'aria-label': 'Réglages du montage' });
  const panneau = h('div', { class: 'panneau' });
  const outils = h('div', { class: 'pile outils' }, onglets, panneau);
  const ligne = (nom, ...contenu) => h('div', { class: 'ligne', role: 'group', 'aria-label': nom }, ...contenu);
  const choix = (nom, liste, cle) => ligne(nom, liste.map(([v, n]) => h('button', { type: 'button', 'aria-pressed': m[cle] === v, onclick: () => regler(cle, v) }, n)));

  const formes = () => ligne('Disposition', DISPOSITIONS.map(([v, n]) =>
    h('button', { type: 'button', class: 'forme', 'aria-pressed': m.disposition === v, onclick: () => regler('disposition', v) },
      h('span', { class: 'schema', 'aria-hidden': 'true' }, emplacements(Math.max(photos.length, 3), v).map(([x, y, w, ht, r, forme]) =>
        h('i', { style: { left: `${x}%`, top: `${y}%`, width: `${w}%`, height: `${ht}%`, transform: `rotate(${r}deg)`, clipPath: forme?.coupe ? decoupe(forme.coupe, 1) : '', padding: forme?.coupe ? '0' : '' } })),
      v === 'fil' && dessin({ class: 'fil', viewBox: '0 0 100 75', preserveAspectRatio: 'none' }, accroches(Math.max(photos.length, 3), reglages({ disposition: 'fil' })).fils.map((d) => ['path', { d, fill: 'none', stroke: 'currentColor', 'stroke-width': 2 }]))), n)));

  function couleurs() {
    const libre = !FONDS.some(([v]) => v === m.fond);
    return ligne('Couleur du fond',
      h('input', { type: 'color', class: libre ? 'choisie' : '', 'aria-label': 'Choisir une autre couleur', title: 'Choisir une autre couleur', value: m.fond,
        oninput: (e) => { m.fond = e.target.value.toUpperCase(); voir(); }, onchange: (e) => regler('fond', e.target.value.toUpperCase()) }),
      FONDS.map(([v, n]) => h('button', { type: 'button', class: 'pastille', 'aria-label': n, title: n, 'aria-pressed': m.fond === v, style: { background: v }, onclick: () => regler('fond', v) })));
  }
  const STYLES = {
    fond: ['Couleur', couleurs],
    bordure: ['Bordures', () => choix('Bordures', BORDURES, 'bordure')],
    format: ['Format', () => choix('Format', FORMATS, 'format')],
    titre: ['Titre', () => h('input', { id: 'titre', type: 'text', maxLength: 60, 'aria-label': 'Titre sur le montage', placeholder: 'Titre sur le montage', value: m.titre, oninput: (e) => { m.titre = e.target.value; voir(); } })],
  };
  const reglagesDeStyle = () => [
    ligne('Style', Object.entries(STYLES).map(([id, [n]]) => h('button', { type: 'button', class: 'sous-onglet', 'aria-pressed': style === id, onclick: () => { style = id; tracer(); } }, n))),
    STYLES[style][1](),
  ];

  function deplacer(sens) {
    const vers = choisie + sens;
    [photos[choisie], photos[vers]] = [photos[vers], photos[choisie]];
    choisie = vers;
    tracer();
  }
  const reglagesDesPhotos = () => [
    ligne('Vos photos', photos.map((f, i) => h('button', { type: 'button', class: 'vignette', 'aria-label': `Photo ${i + 1}`, 'aria-pressed': i === choisie, onclick: () => { choisie = i; tracer(); } }, vuePhoto(f, vue(f), ''))),
      photos.length < MAX_PHOTOS && choixPhotos('+ Ajouter', '', recevoir)),
    h('div', { class: 'gestes' },
      h('button', { type: 'button', onclick: () => recadrer(choisie) }, 'Cadrer'),
      h('button', { type: 'button', 'aria-label': `Avancer la photo ${choisie + 1}`, disabled: choisie === 0, onclick: () => deplacer(-1) }, '←'),
      h('button', { type: 'button', 'aria-label': `Reculer la photo ${choisie + 1}`, disabled: choisie === photos.length - 1, onclick: () => deplacer(1) }, '→'),
      h('button', { type: 'button', 'aria-label': `Retirer la photo ${choisie + 1}`, onclick: () => { photos.splice(choisie, 1); tracer(); } }, 'Retirer')),
  ];

  async function recadrer(i) {
    if (occupe) return;
    const f = photos[i], place = apercu.querySelectorAll('.photo')[i];
    const choisi = await cadrer({ src: vue(f), ratio: place.clientWidth / place.clientHeight, pos: f.pos, zoom: f.zoom, nom: `Photo ${i + 1}`, coupe: emplacements(photos.length, m.disposition, m.format)[i][5]?.coupe });
    if (choisi) { Object.assign(f, choisi); tracer(); }
  }
  function regler(cle, v) { m[cle] = v; tracer(); }

  // Tire au sort un montage qui convient au nombre de photos, toujours différent du précédent.
  function surprendre() {
    if (occupe || !photos.length) return;
    const n = photos.length, tirer = (liste) => liste[Math.floor(Math.random() * liste.length)], valeurs = (liste) => liste.map(([v]) => v);
    const img = apercu.querySelector('.photo img'), rapport = img.naturalWidth / (img.naturalHeight || 1) || 1;
    // Seule, une photo garde un format proche du sien pour être peu coupée.
    const format = n === 1 ? (rapport > 1.15 ? '4 / 3' : rapport < 0.87 ? '3 / 4' : '1 / 1') : tirer(valeurs(FORMATS));
    const possibles = (n === 1 ? ['mosaique', 'polaroids', 'fil'] : valeurs(DISPOSITIONS))
      .filter((d) => d !== m.disposition && !(d === 'bandes' && n > 3 && format !== '3 / 4') && !(d === 'colonnes' && n > 2 && format === '3 / 4'));
    Object.assign(m, { format, disposition: tirer(possibles), fond: tirer(valeurs(FONDS).filter((f) => f !== m.fond)), bordure: tirer([6, 18, 18]) });
    tracer();
    panneau.querySelector('[aria-pressed=true]:not(.sous-onglet)')?.scrollIntoView({ block: 'nearest', inline: 'center' });
  }

  function voir() {
    const [a, b] = m.format.split(' / ').map(Number);
    apercu.style.maxWidth = photos.length ? `max(230px, ${(48 * a) / b}vh)` : '';
    apercu.replaceChildren(photos.length ? montage({ photos, montage: m, prenom: prenom.value }, vue)
      : h('div', { class: 'vide' }, h('p', {}, 'Votre montage apparaîtra ici.'), choixPhotos('Choisir mes photos', '', recevoir)));
  }
  function tracer() {
    if (sansPhoto) return;
    choisie = Math.max(0, Math.min(choisie, photos.length - 1));
    voir();
    surprise.hidden = outils.hidden = !photos.length;
    if (!photos.length) return;
    // La ligne est redessinée : on garde sa position et le bouton sélectionné au clavier.
    const cles = [onglet, style].join(), lignes = () => [...panneau.querySelectorAll('.ligne')], boutons = () => [...outils.querySelectorAll('button, input')];
    const defile = panneau.dataset.cles === cles || panneau.dataset.cles?.startsWith(`${onglet},`) ? lignes().map((l) => l.scrollLeft) : [];
    const actif = boutons().indexOf(document.activeElement);
    onglets.replaceChildren(...[['forme', 'Forme'], ['style', 'Style'], ['photos', 'Photos']].map(([id, n]) => h('button', { type: 'button', 'aria-pressed': onglet === id, onclick: () => { onglet = id; tracer(); } }, n)));
    panneau.replaceChildren(...[{ forme: formes, style: reglagesDeStyle, photos: reglagesDesPhotos }[onglet]()].flat());
    panneau.dataset.cles = cles;
    lignes().forEach((l, i) => { l.scrollLeft = defile[i] ?? 0; });
    if (actif >= 0) boutons()[actif]?.focus({ preventScroll: true });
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
      if (participe) ligne.defi = participe.checked ? defi.mois : null;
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
    finir(participe?.checked ? "C'est dans le défi !" : p ? 'Modification enregistrée.' : "C'est sur le mur !");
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
    h('h2', {}, p ? 'Modifier la publication' : sansPhoto ? 'Écrire un mot' : 'Votre publication'),
    !sansPhoto && h('div', { class: 'apercu' }, apercu, surprise),
    h('div', { class: 'champs' }, !sansPhoto && outils,
      h('div', { class: 'pile' }, h('label', { htmlFor: 'texte' }, sansPhoto ? 'Votre mot' : 'Un petit mot (facultatif)'), mot),
      h('div', { class: 'deux' },
        h('div', { class: 'pile' }, h('label', { htmlFor: 'prenom' }, 'Votre prénom'), prenom),
        h('div', { class: 'pile' }, h('label', { htmlFor: 'date' }, sansPhoto ? 'Date' : 'Date des photos'), date)),
      participe && h('label', { class: 'coche' }, participe, `${defi.emoji} ${defi.nom} : ${defi.titre}`),
      message, h('div', { class: 'rang' }, enregistrer, annuler, effacer)));
  return { element, recevoir, occupe: () => occupe, fermer: () => temporaires.forEach((u) => URL.revokeObjectURL(u)) };
}

/* Exporter */

const oublierPdf = () => { if (etat.pdf) URL.revokeObjectURL(etat.pdf.url); etat.pdf = null; };
const duMois = () => etat.publications.filter((p) => moisDe(p) === etat.mois)
  .sort((x, y) => y.date_photos.localeCompare(x.date_photos) || y.cree_le.localeCompare(x.cree_le));

// Les réponses au défi sont regroupées à la fin, sous leur propre titre.
function parties() {
  const liste = duMois(), d = liste.map(defiDe).find(Boolean);
  return [
    { titre: 'Le mur familial', sousTitre: nomDuMois(etat.mois), publications: liste.filter((p) => !defiDe(p)) },
    d && { titre: d.nom, sousTitre: d.titre, publications: liste.filter(defiDe) },
  ].filter((x) => x?.publications.length);
}

function pageExporter() {
  const mois = [...new Set(etat.publications.map(moisDe))].sort().reverse();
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
      const { blob, pages } = await journal(parties(), etat.adresse, (i, t) => { message.textContent = `Préparation de la publication ${i} sur ${t}…`; });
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
    h('div', { class: 'feuilles' }, parties().map((x) => [
      x.titre !== 'Le mur familial' && h('h2', {}, `${x.titre} : ${x.sousTitre}`),
      [...x.publications].reverse().map((p) => h('article', { class: 'feuille' }, p.photos.length > 0 && montage(p, adresseDe),
        p.texte && h('p', { class: 'texte' }, p.texte), h('h2', {}, `${p.prenom}, ${jour(p.date_photos)}`)))])));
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
  const onglet = (id, nom) => h('button', { type: 'button', 'aria-pressed': etat.page === id || (id === 'mur' && etat.page === 'defi'), onclick: () => {
    if (etat.brouillon?.occupe()) return;
    etat.brouillon?.fermer();
    oublierPdf();
    Object.assign(etat, { page: id, info: '', brouillon: null });
    dessiner();
  } }, nom);
  montrer(h('div', { class: 'page' },
    h('header', { class: 'haut' }, h('div', {}, chaine(), h('p', { class: 'nom' }, 'La Ribambelle')), h('nav', { 'aria-label': 'Pages' }, onglet('mur', 'Le mur'), onglet('exporter', 'Exporter'))),
    h('main', {}, etat.page === 'exporter' ? pageExporter() : (etat.page === 'defi' ? pageDefi() : mur()).filter(Boolean))));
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
