import { SUPABASE_URL, SUPABASE_KEY } from './config.js?v=10';

export const branche = Boolean(SUPABASE_URL && SUPABASE_KEY);
const client = branche ? window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { storageKey: 'ribambelle', detectSessionInUrl: false } }) : null;
const adresses = new Map(); // chemin -> { url, fin }

const lire = ({ data, error }) => { if (error) throw error; return data; };

// Chaque appareil reçoit une identité anonyme, sans adresse mail ni compte.
export async function identite() {
  const { session } = lire(await client.auth.getSession());
  if (session) {
    const { data, error } = await client.auth.getUser();
    if (data?.user) return data.user.id;
    if (error && error.status !== 401 && error.status !== 403) throw error;
    await client.auth.signOut({ scope: 'local' });
  }
  return lire(await client.auth.signInAnonymously()).user.id;
}

export const estInstalle = async () => lire(await client.rpc('est_installe'));
export const monRole = async () => lire(await client.rpc('mon_role'));
export const entrer = async (mot) => lire(await client.rpc('entrer', { mot }));
export const installer = async (famille, gestion) => lire(await client.rpc('installer', { mot_famille: famille, mot_gestion: gestion }));
export const changerMot = async (nouveau) => lire(await client.rpc('changer_mot', { nouveau }));

async function toutLire(table, ...tris) {
  const tout = [];
  for (let debut = 0; ; debut += 500) {
    let demande = client.from(table).select('*');
    for (const [colonne, croissant] of tris) demande = demande.order(colonne, { ascending: croissant });
    const lot = lire(await demande.range(debut, debut + 499));
    tout.push(...lot);
    if (lot.length < 500) return tout;
  }
}
// La dernière publiée en premier, avec ses réactions et ses commentaires.
export async function publications() {
  const [liste, reactions, commentaires] = await Promise.all([
    toutLire('publications', ['cree_le', false], ['id', true]),
    toutLire('reactions', ['cree_le', true], ['publication_id', true], ['auteur', true]),
    toutLire('commentaires', ['cree_le', true], ['id', true]),
  ]);
  const parId = new Map(liste.map((p) => [p.id, Object.assign(p, { reactions: [], commentaires: [] })]));
  for (const r of reactions) parId.get(r.publication_id)?.reactions.push(r);
  for (const c of commentaires) parId.get(c.publication_id)?.commentaires.push(c);
  return liste;
}

// Les photos sont privées : leurs adresses ne sont valables que quelques heures.
export async function adressesPhotos(chemins) {
  const bientot = Date.now() + 30 * 60e3;
  const manquants = [...new Set(chemins)].filter((c) => !(adresses.get(c)?.fin > bientot));
  for (let i = 0; i < manquants.length; i += 200) {
    const lot = lire(await client.storage.from('photos').createSignedUrls(manquants.slice(i, i + 200), 6 * 3600));
    for (const a of lot) if (a.signedUrl) adresses.set(a.path, { url: a.signedUrl, fin: Date.now() + 6 * 3600e3 });
  }
  return (chemin) => adresses.get(chemin)?.url ?? '';
}

export async function envoyerPhoto(moi, blob) {
  const chemin = `${moi}/${crypto.randomUUID()}.jpg`;
  lire(await client.storage.from('photos').upload(chemin, blob, { contentType: 'image/jpeg', cacheControl: '31536000' }));
  return chemin;
}
export async function retirerPhotos(chemins) {
  if (chemins.length) lire(await client.storage.from('photos').remove(chemins));
}

// Une règle d'accès qui bloque ne renvoie aucune ligne : on le signale comme une erreur.
const uneLigne = (lignes) => { if (!lignes?.length) throw new Error('refuse'); return lignes[0]; };
export const ajouter = async (p) => uneLigne(lire(await client.from('publications').insert(p).select()));
export const modifier = async (id, p) => uneLigne(lire(await client.from('publications').update(p).eq('id', id).select()));
export const supprimer = async (id) => uneLigne(lire(await client.from('publications').delete().eq('id', id).select()));

export const reagir = async (publication_id, prenom, emoji) => uneLigne(lire(await client.from('reactions').upsert({ publication_id, prenom, emoji }, { onConflict: 'publication_id,auteur' }).select()));
export const retirerReaction = async (id, moi) => uneLigne(lire(await client.from('reactions').delete().eq('publication_id', id).eq('auteur', moi).select()));
export const commenter = async (publication_id, prenom, texte) => uneLigne(lire(await client.from('commentaires').insert({ publication_id, prenom, texte }).select()));
export const supprimerCommentaire = async (id) => uneLigne(lire(await client.from('commentaires').delete().eq('id', id).select()));
