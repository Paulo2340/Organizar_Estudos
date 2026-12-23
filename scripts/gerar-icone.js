// Gera build/icon.png (512×512) sem dependências: um livro aberto + um "pomodoro".
// Uso: node scripts/gerar-icone.js
import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';

const N = 512;
const SS = 4; // supersampling para bordas suaves

const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];

function roundedRect(x, y, x0, y0, x1, y1, r) {
  const cx = Math.max(x0 + r, Math.min(x, x1 - r));
  const cy = Math.max(y0 + r, Math.min(y, y1 - r));
  return (x - cx) ** 2 + (y - cy) ** 2 <= r * r && x >= x0 && x <= x1 && y >= y0 && y <= y1;
}

// Página do livro: trapézio levemente inclinado.
function pagina(x, y, esquerda) {
  const topo = 175, base = 365;
  if (y < topo || y > base) return false;
  const t = (y - topo) / (base - topo);
  if (esquerda) return x >= 110 + 0 * t && x <= 250 && y >= topo + (250 - x) * -0.0 && y <= base - (x - 110) * 0.12 + 0 * t;
  return x >= 262 && x <= 402 && y <= base - (402 - x) * 0.12;
}

function corEm(x, y) {
  // fundo: quadrado arredondado com degradê
  if (!roundedRect(x, y, 16, 16, 496, 496, 110)) return null;
  const g = (x + y) / (2 * N);
  const a = hex('#2f7d5a'), b = hex('#173f30');
  let cor = a.map((v, i) => v + (b[i] - v) * g);

  // sombra do livro
  if (roundedRect(x, y, 104, 360, 408, 382, 10)) cor = cor.map((v) => v * 0.78);

  const esq = pagina(x, y, true), dir = pagina(x, y, false);
  if (esq || dir) {
    cor = hex('#ffffff');
    // linhas de texto
    const linha = (y - 205) % 30;
    const xi = esq ? [130, 232] : [282, 384];
    if (y > 200 && y < 335 && linha >= 0 && linha < 7 && x > xi[0] && x < xi[1]) cor = hex('#bcd3c6');
  }
  // lombada
  if (x >= 250 && x <= 262 && y >= 180 && y <= 370) cor = hex('#dfeae3');

  // pomodoro (tomate) no canto
  const tx = 372, ty = 150, tr = 64;
  if ((x - tx) ** 2 + ((y - ty) * 1.08) ** 2 <= tr * tr) {
    cor = hex('#ff6b57');
    if ((x - (tx - 22)) ** 2 + (y - (ty - 20)) ** 2 <= 14 ** 2) cor = hex('#ff8a7f'); // brilho
  }
  // folhas
  const folha = (fx, fy, rx, ry) => ((x - fx) / rx) ** 2 + ((y - fy) / ry) ** 2 <= 1;
  if (folha(tx - 16, ty - 60, 20, 9) || folha(tx + 16, ty - 60, 20, 9) || folha(tx, ty - 66, 7, 14)) cor = hex('#f3d36b');
  return cor;
}

const linhas = Buffer.alloc(N * (N * 4 + 1));
for (let y = 0; y < N; y++) {
  linhas[y * (N * 4 + 1)] = 0; // filtro "None"
  for (let x = 0; x < N; x++) {
    let r = 0, g = 0, b = 0, a = 0;
    for (let sy = 0; sy < SS; sy++) {
      for (let sx = 0; sx < SS; sx++) {
        const c = corEm(x + (sx + 0.5) / SS, y + (sy + 0.5) / SS);
        if (c) {
          r += c[0]; g += c[1]; b += c[2]; a += 1;
        }
      }
    }
    const o = y * (N * 4 + 1) + 1 + x * 4;
    if (a) {
      linhas[o] = Math.round(r / a);
      linhas[o + 1] = Math.round(g / a);
      linhas[o + 2] = Math.round(b / a);
    }
    linhas[o + 3] = Math.round((a / (SS * SS)) * 255);
  }
}

const tabelaCrc = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buf) => {
  let c = 0xffffffff;
  for (const byte of buf) c = tabelaCrc[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const bloco = (tipo, dados) => {
  const tam = Buffer.alloc(4);
  tam.writeUInt32BE(dados.length);
  const td = Buffer.concat([Buffer.from(tipo, 'ascii'), dados]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([tam, td, crc]);
};

const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(N, 0);
ihdr.writeUInt32BE(N, 4);
ihdr[8] = 8; // bits
ihdr[9] = 6; // RGBA
const png = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  bloco('IHDR', ihdr),
  bloco('IDAT', deflateSync(linhas, { level: 9 })),
  bloco('IEND', Buffer.alloc(0)),
]);

mkdirSync(new URL('../build/', import.meta.url), { recursive: true });
writeFileSync(new URL('../build/icon.png', import.meta.url), png);
console.log('build/icon.png gerado (512×512).');
