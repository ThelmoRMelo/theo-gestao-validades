export const CAPA_MAX_BYTES = 300000;
export async function prepararCapa(file: File): Promise<Blob> {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) throw new Error('Selecione uma imagem JPG, PNG ou WebP.');
  if (file.size > 20 * 1024 * 1024) throw new Error('Selecione uma imagem de até 20 MB.');
  const image = await createImageBitmap(file);
  const scale = Math.min(1, 1200 / Math.max(image.width, image.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(image.width * scale)); canvas.height = Math.max(1, Math.round(image.height * scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) { image.close(); throw new Error('Não foi possível preparar o banner.'); }
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, canvas.width, canvas.height); ctx.drawImage(image, 0, 0, canvas.width, canvas.height); image.close();
  for (const quality of [0.82, 0.72, 0.62, 0.5, 0.4, 0.3]) {
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', quality));
    if (blob && blob.size <= CAPA_MAX_BYTES) return blob;
  }
  throw new Error('Não foi possível reduzir o banner para 300 KB. Escolha uma imagem mais simples.');
}
export async function capaBase64(blob: Blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = ''; for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}
export function linkCapa(base: string, id: string, token: string, version = '') {
  const url = new URL(`${base}/functions/v1/atendimento-preview`);
  url.searchParams.set('id', id); if (version) url.searchParams.set('v', version);
  url.hash = token;
  return url.toString();
}