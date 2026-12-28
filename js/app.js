import { h, chaine, jour, aujourdhui } from './dom.js';
import * as stock from './stockage.js';
import { DISPOSITIONS, FORMATS, BORDURES, FONDS, CADRAGES, MAX_PHOTOS, reglages, cadrage, encre, emplacements } from './montage.js';
import { alleger } from './images.js';
import { journal } from './pdf.js';

const racine = document.getElementById('app');
const etat = { moi: null, role: null, page: 'mur', publications: [], adresse: () => '', info: '', brouillon: null, pdf: null };
const prenomConnu = () => localStorage.getItem('ribambelle-prenom') ?? '';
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

function montage(p, adresse) {
  const m = reglages(p.montage);
  const pola = m.disposition === 'polaroids';
  const places = emplacements(p.photos.length, m.disposition);
  return h('div', { class: `montage${pola ? ' polaroids' : ''}`, style: { background: m.fond, padding: `${m.bordure / 2}px` } },
    h('div', { class: 'cadre', style: { aspectRatio: m.format } }, p.photos.map((f, i) => {
      const [x, y, w, ht, r] = places[i];
      return h('div', { style: { left: `${x}%`, top: `${y}%`, width: `${w}%`, height: `${ht}%`, padding: pola ? '0' : `${m.bordure / 2}px`, transform: r ? `rotate(${r}deg)` : '' } },
        h('img', { src: adresse(f), alt: `Photo ${i + 1} de ${p.prenom || 'la publication'}`, decoding: 'async', loading: 'lazy', style: { objectPosition: cadrage(f.pos), borderRadius: pola ? '' : m.bordure ? '6px' : '0' } }));
    })),
    m.titre.trim() && h('p', { class: 'titre-montage', style: { color: encre(m.fond) } }, m.titre));
}
const adresseDe = (f) => etat.adresse(f.chemin);
const peutModifier = (p) => p.auteur === etat.moi || etat.role === 'gestion';

const carte = (p) => h('article', { class: 'carte' },
  p.photos.length > 0 && montage(p, adresseDe),
  h('div', { class: 'legende' },
    p.texte && h('p', { class: 'texte' }, p.texte),
    h('div', { class: 'pied' }, h('p', {}, h('strong', {}, p.prenom), `, ${jour(p.date_photos)}`),
      peutModifier(p) && h('button', { type: 'button', 'aria-label': `Modifier la publication de ${p.prenom} du ${jour(p.date_photos)}`, onclick: () => commencer(p) }, 'Modifier'))));

const nouvelles = () => etat.publications.filter((p) => !p.envoye_le);
const choixPhotos = (nom, classe, action) => h('label', { class: `bouton ${classe}` }, nom,
  h('input', { type: 'file', accept: 'image/*', multiple: true, onchange: (e) => { const f = [...e.target.files]; e.target.value = ''; if (f.length) action(f); } }));

function mur() {
  const neuf = nouvelles(), parti = etat.publications.filter((p) => p.envoye_le);
  return [
    h('section', { class: 'accueil', id: 'accueil' },
      h('div', {}, h('h1', {}, 'Quoi de neuf dans la famille ?'), h('p', {}, 'Mettez vos photos ici, elles partiront dans le prochain journal de Mamie.'),
        etat.info && h('p', { role: 'status', class: 'message' }, etat.info)),
      !etat.brouillon && h('div', { class: 'rang' },
        choixPhotos('Ajouter des photos', 'fort grand', (f) => { commencer(); etat.brouillon.recevoir(f); }),
        h('button', { type: 'button', class: 'grand', onclick: () => commencer() }, 'Écrire un mot'))),
    etat.brouillon?.element,
    neuf.length > 0 && [h('h2', {}, `Dans le prochain journal (${neuf.length})`), h('div', { class: 'mur' }, neuf.map(carte))],
    !etat.publications.length && !etat.brouillon && h('p', {}, 'Le mur est encore vide. À vous de commencer !'),
    parti.length > 0 && [h('div', { class: 'separation' }, chaine(), h('h2', {}, 'Déjà envoyé à Mamie')), h('div', { class: 'mur' }, parti.map(carte))],
    etat.role !== 'gestion' && etat.publications.some((p) => !peutModifier(p)) && !etat.brouillon && aideModifier(),
  ];
}

// Un appareil ne modifie que ses propres publications. Le mot de gestion lève cette limite.
function aideModifier() {
  const message = h('p', { class: 'message', role: 'status' });
  const champ = h('input', { id: 'gestion', type: 'text', required: true, maxLength: 60, autocomplete: 'off', autocapitalize: 'none', spellcheck: false });
  return h('details', { class: 'aide' }, h('summary', {}, 'Je ne peux pas modifier une publication'), h('form', { class: 'reglages', onsubmit: async (e) => {
    e.preventDefault();
    try {
      const r = await stock.entrer(champ.value);
      if (r !== 'gestion') { message.textContent = r === 'attendre' ? SOUCIS.attendre : "Ce n'est pas le mot de gestion."; return; }
      etat.role = r;
      finir('Vous pouvez maintenant tout modifier depuis cet appareil.');
    } catch (err) { message.textContent = expliquer(err); }
  } }, h('p', {}, "Une publication se modifie depuis l'appareil qui l'a mise sur le mur. Si vous avez le mot de gestion, entrez-le ici pour tout modifier depuis cet appareil."),
  h('label', { htmlFor: 'gestion' }, 'Mot de gestion'), champ, h('button', { type: 'submit' }, 'Valider'), message));
}

/* Publier ou modifier */

function commencer(p = null) {
  etat.brouillon?.fermer();
  etat.info = '';
  etat.brouillon = atelier(p);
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

function atelier(p) {
  const m = reglages(p?.montage);
  let photos = (p?.photos ?? []).map((f) => ({ chemin: f.chemin, pos: cadrage(f.pos) }));
  const temporaires = new Set();
  let occupe = false, sur = false;
  const vue = (f) => f.apercu ?? etat.adresse(f.chemin);

  const message = h('p', { class: 'message', role: 'status' });
  const apercu = h('div'), options = h('div', { class: 'pile', style: { gap: '24px' } });
  const mot = h('textarea', { id: 'texte', rows: 3, maxLength: 400, value: p?.texte ?? '' });
  const prenom = h('input', { id: 'prenom', type: 'text', maxLength: 40, autocomplete: 'given-name', value: p?.prenom ?? prenomConnu() });
  const date = h('input', { id: 'date', type: 'date', value: p?.date_photos ?? aujourdhui() });
  const encore = h('input', { type: 'checkbox' });
  const enregistrer = h('button', { type: 'button', class: 'fort', onclick: sauver }, p ? 'Enregistrer' : 'Mettre sur le mur');
  const annuler = h('button', { type: 'button', onclick: () => finir('') }, 'Annuler');
  const effacer = p && h('button', { type: 'button', onclick: retirer }, 'Supprimer');

  const bloquer = (oui, texte = '') => { occupe = oui; [enregistrer, annuler, effacer].forEach((b) => b && (b.disabled = oui)); message.textContent = texte; };
  const choix = (nom, liste, cle) => h('div', { class: 'pile', role: 'group', 'aria-label': nom }, h('span', { class: 'etiquette' }, nom), h('div', { class: 'rang' },
    liste.map(([v, n]) => cle === 'fond'
      ? h('button', { type: 'button', class: 'pastille', 'aria-label': n, 'aria-pressed': m.fond === v, style: { background: v }, onclick: () => regler(cle, v) })
      : h('button', { type: 'button', 'aria-pressed': m[cle] === v, onclick: () => regler(cle, v) }, n))));
  const titre = h('input', { id: 'titre', type: 'text', maxLength: 60, value: m.titre, oninput: (e) => { m.titre = e.target.value; voir(); } });
  const details = h('details', {}, h('summary', {}, 'Personnaliser le montage'));
  const dispositions = h('div', { class: 'pile', role: 'group', 'aria-label': 'Disposition' });
  const ordre = h('div', { class: 'pile' }), styles = h('div', { class: 'pile', style: { gap: '20px' } });
  details.append(h('div', { class: 'pile', style: { gap: '20px', paddingTop: '20px' } }, ordre, styles, h('div', { class: 'pile' }, h('label', { htmlFor: 'titre' }, 'Titre sur le montage (facultatif)'), titre)));
  options.append(dispositions, details);

  function regler(cle, v) { m[cle] = v; tracer(); }
  function voir() {
    apercu.replaceChildren(photos.length ? montage({ photos, montage: m, prenom: prenom.value }, vue) : h('div', { class: 'vide' }, 'Votre montage apparaîtra ici.'));
  }
  function tracer() {
    voir();
    options.hidden = !photos.length;
    dispositions.replaceChildren(h('span', { class: 'etiquette' }, 'Disposition'), h('div', { class: 'dispositions' }, DISPOSITIONS.map(([v, n]) =>
      h('button', { type: 'button', 'aria-pressed': m.disposition === v, onclick: () => regler('disposition', v) },
        h('span', { class: 'schema', 'aria-hidden': 'true' }, emplacements(Math.max(photos.length, 3), v).map(([x, y, w, ht, r]) =>
          h('i', { style: { left: `${x}%`, top: `${y}%`, width: `${w}%`, height: `${ht}%`, transform: `rotate(${r}deg)` } }))), n))));
    ordre.replaceChildren(h('span', { class: 'etiquette' }, 'Ordre et cadrage'), ...photos.map((f, i) => h('div', { class: 'photo-choisie' },
      h('img', { src: vue(f), alt: `Photo ${i + 1}` }),
      h('select', { 'aria-label': `Partie de la photo ${i + 1} à garder`, onchange: (e) => { f.pos = e.target.value; voir(); } }, CADRAGES.map(([v, n]) => h('option', { value: v, selected: f.pos === v }, n))),
      h('button', { type: 'button', 'aria-label': `Avancer la photo ${i + 1}`, disabled: i === 0, onclick: () => { [photos[i - 1], photos[i]] = [photos[i], photos[i - 1]]; tracer(); } }, '↑'),
      h('button', { type: 'button', 'aria-label': `Retirer la photo ${i + 1}`, onclick: () => { photos.splice(i, 1); tracer(); } }, '×'))));
    styles.replaceChildren(choix('Format', FORMATS, 'format'), choix('Bordures', BORDURES, 'bordure'), choix('Couleur du fond', FONDS, 'fond'));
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
        photos.push({ blob, apercu: url, pos: '50% 50%' });
        tracer();
      } catch { souci = `« ${f.name} » n'a pas pu être lue. Essayez avec une photo JPEG ou PNG.`; }
    }
    bloquer(false, souci);
  }

  async function sauver() {
    const texte = mot.value.trim(), nom = prenom.value.trim();
    if (!photos.length && !texte) return void (message.textContent = 'Ajoutez une photo ou écrivez un petit mot.');
    if (!nom) { message.textContent = 'Indiquez votre prénom pour que Mamie sache qui écrit.'; prenom.focus(); return; }
    if (!date.value) { message.textContent = 'Indiquez la date des photos.'; date.focus(); return; }
    bloquer(true, 'Enregistrement…');
    const nouveaux = [];
    try {
      for (const [i, f] of photos.entries()) {
        if (f.chemin) continue;
        message.textContent = `Envoi de la photo ${i + 1} sur ${photos.length}…`;
        f.chemin = await stock.envoyerPhoto(etat.moi, f.blob);
        nouveaux.push(f);
      }
      const ligne = { prenom: nom, texte, date_photos: date.value, montage: m, photos: photos.map(({ chemin, pos }) => ({ chemin, pos })) };
      if (p && encore.checked) ligne.envoye_le = null;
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
    if (!p) localStorage.setItem('ribambelle-prenom', nom);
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
    h('div', {}, h('h2', {}, p ? 'Modifier la publication' : 'Votre publication'),
      h('div', { class: 'pile', style: { justifyItems: 'start' } }, choixPhotos('Choisir mes photos', '', recevoir), h('span', {}, `${MAX_PHOTOS} photos au maximum.`)), options),
    h('div', { class: 'apercu' }, apercu,
      h('div', { class: 'pile' }, h('label', { htmlFor: 'texte' }, 'Un petit mot pour Mamie'), mot),
      h('div', { class: 'rang', style: { alignItems: 'start' } },
        h('div', { class: 'pile', style: { flex: '1 1 150px' } }, h('label', { htmlFor: 'prenom' }, 'Votre prénom'), prenom),
        h('div', { class: 'pile', style: { flex: '1 1 150px' } }, h('label', { htmlFor: 'date' }, 'Date des photos'), date)),
      p?.envoye_le && h('label', { class: 'coche' }, encore, 'Déjà envoyée à Mamie. La remettre dans le prochain journal.'),
      message, h('div', { class: 'rang' }, enregistrer, annuler, effacer)));
  return { element, recevoir, occupe: () => occupe, fermer: () => temporaires.forEach((u) => URL.revokeObjectURL(u)) };
}

/* Journal */

function pageJournal() {
  const neuf = nouvelles(), n = neuf.length;
  const message = h('p', { class: 'message', role: 'status' }, etat.info);
  const actions = h('div', { class: 'rang' });
  const preparer = h('button', { type: 'button', class: 'fort', onclick: async () => {
    preparer.disabled = true;
    try {
      await rafraichir();
      const liste = nouvelles();
      const { blob, pages } = await journal(liste, etat.adresse, (i, t) => { message.textContent = `Préparation de la publication ${i} sur ${t}…`; });
      const fichier = new File([blob], `journal-de-mamie-${aujourdhui()}.pdf`, { type: 'application/pdf' });
      if (etat.pdf) URL.revokeObjectURL(etat.pdf.url);
      etat.pdf = { fichier, url: URL.createObjectURL(blob), ids: liste.map((p) => p.id) };
      etat.info = `Le PDF est prêt (${pages} ${pages > 1 ? 'pages' : 'page'}).`;
      dessiner();
    } catch (e) { message.textContent = expliquer(e); preparer.disabled = false; }
  } }, 'Préparer le PDF');

  if (etat.pdf) {
    const { fichier, url, ids } = etat.pdf;
    const partage = navigator.canShare?.({ files: [fichier] });
    let sur = false;
    actions.append(...[
      partage && h('button', { type: 'button', class: 'fort', onclick: () => navigator.share({ files: [fichier] }).catch((e) => { if (e.name !== 'AbortError') message.textContent = 'Le partage a échoué. Téléchargez le PDF à la place.'; }) }, 'Partager sur WhatsApp'),
      h('a', { class: `bouton${partage ? '' : ' fort'}`, href: url, download: fichier.name }, 'Télécharger le PDF'),
      etat.role === 'gestion' && h('button', { type: 'button', onclick: async (e) => {
        const b = e.currentTarget;
        if (!sur) { sur = true; b.textContent = "Oui, c'est envoyé"; message.textContent = 'Ces publications passeront dans « Déjà envoyé à Mamie ».'; return; }
        b.disabled = true;
        try {
          await stock.marquerEnvoyees(ids);
          URL.revokeObjectURL(url);
          etat.pdf = null;
          etat.info = "C'est noté. Le prochain journal repart de zéro.";
          await rafraichir();
          dessiner();
        } catch (err) { message.textContent = expliquer(err); b.disabled = false; }
      } }, "C'est envoyé, on repart à zéro"),
    ].filter(Boolean));
  } else if (n) actions.append(preparer);

  return h('section', { class: 'journal' },
    h('div', {}, h('h1', {}, 'Le journal de Mamie'),
      h('p', {}, n ? `${n} ${n > 1 ? 'publications attendent' : 'publication attend'} depuis le dernier envoi.` : 'Tout est parti. Le prochain journal se remplira avec les nouvelles photos.'),
      actions, message, etat.role === 'gestion' && reglagesFamille()),
    h('div', { class: 'feuilles' }, [...neuf].reverse().map((p) => h('article', { class: 'feuille' }, p.photos.length > 0 && montage(p, adresseDe),
      p.texte && h('p', { class: 'texte' }, p.texte), h('h2', {}, `${p.prenom}, ${jour(p.date_photos)}`)))));
}

function reglagesFamille() {
  const message = h('p', { class: 'message', role: 'status' });
  const champ = h('input', { id: 'nouveau', type: 'text', required: true, minLength: 8, maxLength: 60, autocomplete: 'off', autocapitalize: 'none' });
  return h('details', {}, h('summary', {}, 'Changer le mot de la famille'), h('form', { class: 'reglages', onsubmit: async (e) => {
    e.preventDefault();
    try {
      const r = await stock.changerMot(champ.value);
      message.textContent = r === 'ok' ? "C'est changé. Donnez le nouveau mot à la famille." : 'Choisissez un autre mot, avec au moins 8 caractères.';
      if (r === 'ok') champ.value = '';
    } catch (err) { message.textContent = expliquer(err); }
  } }, h('p', {}, 'Tous les autres appareils devront entrer le nouveau mot.'), h('label', { htmlFor: 'nouveau' }, 'Nouveau mot'), champ, h('button', { type: 'submit' }, 'Changer'), message));
}

/* Démarrage */

function dessiner() {
  document.body.className = '';
  const onglet = (id, nom) => h('button', { type: 'button', 'aria-pressed': etat.page === id, onclick: () => {
    if (etat.brouillon?.occupe()) return;
    etat.brouillon?.fermer();
    Object.assign(etat, { page: id, info: '', brouillon: null });
    dessiner();
  } }, nom);
  montrer(h('div', { class: 'page' },
    h('header', { class: 'haut' }, h('div', {}, chaine(), h('p', { class: 'nom' }, 'La Ribambelle')), h('nav', { 'aria-label': 'Pages' }, onglet('mur', 'Le mur'), onglet('journal', 'Le journal de Mamie'))),
    h('main', {}, etat.page === 'mur' ? mur().flat(Infinity).filter(Boolean) : pageJournal())));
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

// Au retour sur la page, on reprend les nouveautés, sauf si une publication est en cours.
document.addEventListener('visibilitychange', async () => {
  if (document.visibilityState !== 'visible' || !etat.role || etat.brouillon || etat.pdf || document.activeElement?.matches('input')) return;
  try { await rafraichir(); if (!etat.brouillon && !etat.pdf) dessiner(); } catch (e) { console.error(e); }
});
demarrer();
