export async function prepareProductImage(file: File): Promise<string> {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    throw new Error('Escolha uma imagem JPG, PNG ou WebP.');
  }
  if (file.size > 10_000_000) throw new Error('A imagem deve ter até 10 MB.');

  const bitmap = await createImageBitmap(file);
  try {
    const scale = Math.min(1, 960 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Não foi possível processar a imagem.');
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    for (const quality of [0.82, 0.68, 0.52]) {
      const result = canvas.toDataURL('image/webp', quality);
      if (result.startsWith('data:image/webp;') && result.length <= 450_000) return result;
    }
    throw new Error('A imagem ficou muito grande. Escolha outra foto ou recorte-a.');
  } finally {
    bitmap.close();
  }
}
