// Rótulo visual da disciplina: imagem enviada pelo usuário ou ícone na cor da disciplina.
import { esc } from './dom.js';
import { icone } from './icones.js';

export function avatar(d, { tamanho = 48, classe = '' } = {}) {
  const cor = esc(d.cor || 'var(--acento)');
  const estilo = `--cor:${cor};width:${tamanho}px;height:${tamanho}px`;
  if (d.imagem) {
    return `<span class="avatar com-imagem ${classe}" style="${estilo}"><img src="${esc(d.imagem)}" alt="" /></span>`;
  }
  return `<span class="avatar ${classe}" style="${estilo}">${icone(d.icone || 'livro', { tamanho: Math.round(tamanho * 0.5) })}</span>`;
}

/** Lê um arquivo de imagem, recorta no centro (quadrado) e reduz para 128×128 (data URL leve). */
export async function prepararImagem(arquivo, lado = 128) {
  if (!arquivo.type.startsWith('image/')) throw new Error('Escolha um arquivo de imagem (PNG, JPG, WEBP…).');
  if (arquivo.size > 15 * 1024 * 1024) throw new Error('Imagem muito grande (máx. 15 MB).');
  const bmp = await createImageBitmap(arquivo);
  const s = Math.min(bmp.width, bmp.height);
  const canvas = Object.assign(document.createElement('canvas'), { width: lado, height: lado });
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bmp, (bmp.width - s) / 2, (bmp.height - s) / 2, s, s, 0, 0, lado, lado);
  bmp.close?.();
  return canvas.toDataURL('image/webp', 0.85);
}
