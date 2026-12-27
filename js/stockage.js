import { SUPABASE_URL, SUPABASE_KEY } from './config.js';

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

export async function publications() {
  const tout = [];
  for (let debut = 0; ; debut += 500) {
    const lot = lire(await client.from('publications').select('*')
      .order('date_photos', { ascending: false }).order('cree_le', { ascending: false }).order('id').range(debut, debut + 499));
    tout.push(...lot);
    if (lot.length < 500) break;
  }
  return tout;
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
export async function marquerEnvoyees(ids) {
  for (let i = 0; i < ids.length; i += 100) {
    lire(await client.from('publications').update({ envoye_le: new Date().toISOString() }).in('id', ids.slice(i, i + 100)));
  }
}
