const MIME_BY_EXTENSION = {
  pdf: 'application/pdf',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  bmp: 'image/bmp',
};

const PREVIEWABLE_MIMES = new Set(Object.values(MIME_BY_EXTENSION));

function mimeFromName(name = '') {
  const extension = String(name).split('.').pop()?.toLowerCase();
  return MIME_BY_EXTENSION[extension] || '';
}

async function sniffMime(blob) {
  const bytes = new Uint8Array(await blob.slice(0, 12).arrayBuffer());
  const starts = (...signature) => signature.every((byte, index) => bytes[index] === byte);
  if (starts(0x25, 0x50, 0x44, 0x46, 0x2d)) return 'application/pdf';
  if (starts(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return 'image/png';
  if (starts(0xff, 0xd8, 0xff)) return 'image/jpeg';
  if (starts(0x47, 0x49, 0x46, 0x38)) return 'image/gif';
  if (starts(0x42, 0x4d)) return 'image/bmp';
  if (starts(0x52, 0x49, 0x46, 0x46) && String.fromCharCode(...bytes.slice(8, 12)) === 'WEBP') return 'image/webp';
  return '';
}

export function isDocumentPreviewable({ nom = '', typeMime = '' } = {}) {
  const declared = String(typeMime).split(';')[0].trim().toLowerCase();
  return Boolean(mimeFromName(nom) || PREVIEWABLE_MIMES.has(declared));
}

export async function createDocumentPreview(blob, { nom = '', typeMime = '' } = {}) {
  const source = blob instanceof Blob ? blob : new Blob([blob]);
  const detectedMime = await sniffMime(source);
  const extensionMime = mimeFromName(nom);
  const declaredMime = String(typeMime).split(';')[0].trim().toLowerCase();
  const mime = detectedMime || extensionMime || (PREVIEWABLE_MIMES.has(declaredMime) ? declaredMime : '');
  if (!mime) throw new Error('Format non pris en charge pour l’aperçu.');
  const previewBlob = new Blob([source], { type: mime });
  return { url: URL.createObjectURL(previewBlob), type: mime };
}
