// Re-encodes a user-chosen cover image. Only real PNG or JPEG files are accepted (checked by
// file signature, not by name), re-drawn on a canvas (which strips metadata) and stored as a
// small JPEG data URL with a generated name, so it can live in the free Firestore database.

export const MAX_COVER_BYTES = 5 * 1024 * 1024;
const MAX_WIDTH = 1200;
const MAX_CHARS = 380000;

const fail = (m) => Object.assign(new Error(m), { userMessage: m });

export async function processCoverImage(file) {
  if (!file) throw fail('Choose an image first.');
  if (file.size > MAX_COVER_BYTES) throw fail('The image must be smaller than 5 MB.');
  const h = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const png = h[0] === 0x89 && h[1] === 0x50 && h[2] === 0x4e && h[3] === 0x47;
  const jpg = h[0] === 0xff && h[1] === 0xd8 && h[2] === 0xff;
  if (!png && !jpg) throw fail('Only PNG and JPEG images are allowed.');

  let bitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw fail('That image could not be read. Try another file.');
  }
  const scale = Math.min(1, MAX_WIDTH / bitmap.width);
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close?.();

  let quality = 0.86;
  let dataUrl = canvas.toDataURL('image/jpeg', quality);
  while (dataUrl.length > MAX_CHARS && quality > 0.4) {
    quality -= 0.1;
    dataUrl = canvas.toDataURL('image/jpeg', quality);
  }
  if (dataUrl.length > MAX_CHARS) throw fail('That image is too detailed to store. Try a smaller one.');
  const id = Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => b.toString(16).padStart(2, '0')).join('');
  return { dataUrl, name: `cover-${id}.jpg` };
}
