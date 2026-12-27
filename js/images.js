const COTE_MAX = 1600;

export function charger(src) {
  return new Promise((ok, non) => {
    const img = new Image();
    img.onload = () => ok(img);
    img.onerror = () => non(new Error('image'));
    img.src = src;
  });
}
export const enJpeg = (toile, qualite) => new Promise((ok, non) => toile.toBlob((b) => (b ? ok(b) : non(new Error('image'))), 'image/jpeg', qualite));

// Réduit la photo sur l'appareil avant l'envoi. Le lieu de prise de vue disparaît au passage.
export async function alleger(fichier) {
  const url = URL.createObjectURL(fichier);
  try {
    const img = await charger(url);
    const k = Math.min(1, COTE_MAX / Math.max(img.naturalWidth, img.naturalHeight));
    const toile = document.createElement('canvas');
    toile.width = Math.max(1, Math.round(img.naturalWidth * k));
    toile.height = Math.max(1, Math.round(img.naturalHeight * k));
    const c = toile.getContext('2d');
    c.fillStyle = '#fff';
    c.fillRect(0, 0, toile.width, toile.height);
    c.drawImage(img, 0, 0, toile.width, toile.height);
    return await enJpeg(toile, 0.82);
  } finally {
    URL.revokeObjectURL(url);
  }
}
