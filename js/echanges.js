import { h } from './dom.js?v=10';
import * as stock from './stockage.js?v=10';

export const EMOJIS = [['❤️', "J'adore"], ['😂', 'Ça me fait rire'], ['😍', 'Magnifique'], ['👏', 'Bravo'], ['👍', "J'aime"], ['🎉', 'Félicitations'], ['😮', 'Surprenant'], ['😢', 'Triste']];
const VISIBLES = 3;
const noms = (liste) => (liste.length > 3 ? `${liste.slice(0, 2).join(', ')} et ${liste.length - 2} autres` : liste.join(', '));

// Réactions et commentaires d'une publication. Le bloc se redessine seul, sans toucher au reste du mur.
export function echanges(p, { moi, gestion, prenom, retenir, expliquer }) {
  const bloc = h('div', { class: 'echanges' });
  let ouvert = '', enAttente = null, tout = false, aSupprimer = null, occupe = false, info = '';

  async function agir(action) {
    if (occupe) return;
    occupe = true; info = '';
    bloc.querySelectorAll('button').forEach((b) => { b.disabled = true; });
    try { await action(); ouvert = ''; enAttente = null; } catch (e) { info = expliquer(e); }
    occupe = false;
    dessiner();
  }
  function reagir(emoji, nom = prenom()) {
    if (p.reactions.some((r) => r.auteur === moi && r.emoji === emoji)) {
      return agir(async () => { await stock.retirerReaction(p.id, moi); p.reactions = p.reactions.filter((r) => r.auteur !== moi); });
    }
    if (!nom) { enAttente = emoji; ouvert = 'prenom'; return dessiner('.saisie-prenom'); }
    return agir(async () => {
      const r = await stock.reagir(p.id, nom, emoji);
      retenir(nom);
      p.reactions = [...p.reactions.filter((x) => x.auteur !== moi), r];
    });
  }
  const champPrenom = () => h('input', { class: 'saisie-prenom', type: 'text', required: true, maxLength: 40, autocomplete: 'given-name', placeholder: 'Votre prénom', 'aria-label': 'Votre prénom', value: prenom() });
  const basculer = (nom, cible) => () => { ouvert = ouvert === nom ? '' : nom; info = ''; dessiner(ouvert && cible); };

  function formulaire() {
    const nom = champPrenom();
    if (ouvert === 'prenom') {
      return h('form', { class: 'pile', onsubmit: (e) => { e.preventDefault(); if (nom.value.trim()) reagir(enAttente, nom.value.trim()); } },
        h('p', {}, `Qui réagit avec ${enAttente} ?`), nom, h('button', { type: 'submit' }, 'Valider'));
    }
    const texte = h('textarea', { class: 'saisie-texte', rows: 2, required: true, maxLength: 500, placeholder: 'Votre commentaire', 'aria-label': 'Votre commentaire' });
    const souci = h('p', { role: 'status' });
    // En cas d'échec, le texte écrit reste dans le formulaire.
    const envoyer = h('button', { type: 'submit' }, 'Envoyer');
    return h('form', { class: 'pile', onsubmit: async (e) => {
      e.preventDefault();
      const t = texte.value.trim(), n = nom.value.trim();
      if (!t || !n || occupe) return;
      occupe = true; envoyer.disabled = true; souci.textContent = '';
      try {
        const c = await stock.commenter(p.id, n, t);
        retenir(n);
        p.commentaires = [...p.commentaires, c];
        occupe = false; ouvert = ''; info = '';
        dessiner();
      } catch (err) { occupe = false; envoyer.disabled = false; souci.textContent = expliquer(err); }
    } }, texte, nom, envoyer, souci);
  }

  function dessiner(cible) {
    const groupes = EMOJIS.map(([e]) => [e, p.reactions.filter((r) => r.emoji === e)]).filter(([, l]) => l.length);
    const montres = tout ? p.commentaires : p.commentaires.slice(-VISIBLES);
    bloc.replaceChildren(...[
      groupes.length > 0 && h('div', { class: 'reactions' }, groupes.map(([e, l]) => h('button', { type: 'button', 'aria-pressed': l.some((r) => r.auteur === moi), onclick: () => reagir(e) }, `${e} ${noms(l.map((r) => r.prenom))}`))),
      montres.length < p.commentaires.length && h('button', { type: 'button', class: 'lien', onclick: () => { tout = true; dessiner(); } }, `Voir les ${p.commentaires.length} commentaires`),
      montres.length > 0 && h('ul', { class: 'commentaires' }, montres.map((c) => h('li', {},
        h('p', {}, h('strong', {}, c.prenom), ` ${c.texte}`),
        (c.auteur === moi || gestion) && h('button', { type: 'button', class: 'lien', 'aria-label': `Supprimer le commentaire de ${c.prenom}`, onclick: () => {
          if (aSupprimer !== c.id) { aSupprimer = c.id; return dessiner(); }
          return agir(async () => { await stock.supprimerCommentaire(c.id); p.commentaires = p.commentaires.filter((x) => x.id !== c.id); });
        } }, aSupprimer === c.id ? 'Oui, supprimer' : 'Supprimer')))),
      h('div', { class: 'actions' },
        h('button', { type: 'button', 'aria-expanded': ouvert === 'emojis', onclick: basculer('emojis', '.emojis button') }, '😊 Réagir'),
        h('button', { type: 'button', 'aria-expanded': ouvert === 'commentaire', onclick: basculer('commentaire', '.saisie-texte') }, '💬 Commenter')),
      ouvert === 'emojis' && h('div', { class: 'emojis', role: 'group', 'aria-label': 'Choisir une réaction' }, EMOJIS.map(([e, n]) => h('button', { type: 'button', 'aria-label': n, title: n, onclick: () => reagir(e) }, e))),
      (ouvert === 'prenom' || ouvert === 'commentaire') && formulaire(),
      info && h('p', { role: 'status' }, info),
    ].filter(Boolean));
    if (cible) bloc.querySelector(cible)?.focus();
  }
  dessiner();
  return bloc;
}
