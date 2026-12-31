// Les défis du mois. La carte s'affiche en haut du mur entre `debut` et `fin` inclus.
// Ensuite, les réponses restent sur le mur, et leur étiquette ouvre toujours le défi.
export const DEFIS = [
  { mois: '2027-01', debut: '2026-12-31', fin: '2027-01-31', nom: 'Défi de janvier', emoji: '👑', titre: 'La galette des Rois', consigne: 'Montrez votre plus belle galette ou couronne.' },
];
export const defiDuMoment = (jour) => DEFIS.find((d) => d.debut <= jour && jour <= d.fin) ?? null;
export const defiDe = (p) => DEFIS.find((d) => d.mois === p.defi) ?? null;
// Une réponse compte dans le mois du défi, même si la photo est plus ancienne.
export const moisDe = (p) => (defiDe(p) ? p.defi : p.date_photos.slice(0, 7));
