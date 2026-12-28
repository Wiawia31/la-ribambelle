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

// Les iPhone enregistrent en HEIC, que beaucoup de navigateurs ne savent pas lire.
async function estHeic(fichier) {
  const debut = new TextDecoder('latin1').decode(await fichier.slice(4, 12).arrayBuffer());
  return /^ftyp(hei[cxms]|hev[cxms]|mif1|msf1)$/.test(debut);
}
// Le convertisseur est lourd : il n'est chargé que si une photo en a besoin.
async function lire(fichier, url) {
  try {
    const img = await charger(url);
    return { image: img, l: img.naturalWidth, t: img.naturalHeight };
  } catch (e) {
    if (!(await estHeic(fichier))) throw e;
    const { heicTo } = await import('../vendor/heic-to.js');
    const image = await heicTo({ blob: fichier, type: 'bitmap' });
    return { image, l: image.width, t: image.height };
  }
}

// Réduit la photo sur l'appareil avant l'envoi. Le lieu de prise de vue disparaît au passage.
export async function alleger(fichier) {
  const url = URL.createObjectURL(fichier);
  try {
    const { image, l, t } = await lire(fichier, url);
    const k = Math.min(1, COTE_MAX / Math.max(l, t));
    const toile = document.createElement('canvas');
    toile.width = Math.max(1, Math.round(l * k));
    toile.height = Math.max(1, Math.round(t * k));
    const c = toile.getContext('2d');
    c.fillStyle = '#fff';
    c.fillRect(0, 0, toile.width, toile.height);
    c.drawImage(image, 0, 0, toile.width, toile.height);
    image.close?.();
    return await enJpeg(toile, 0.82);
  } finally {
    URL.revokeObjectURL(url);
  }
}
