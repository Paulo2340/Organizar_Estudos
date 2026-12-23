// Peças de HTML repetidas nas telas.
import { icone } from './icones.js';

export function topoPagina(titulo, texto, acoes = '') {
  return `<header class="topo-pagina">
    <div><h1>${titulo}</h1>${texto ? `<p>${texto}</p>` : ''}</div>
    ${acoes ? `<div class="acoes-linha">${acoes}</div>` : ''}
  </header>`;
}

export function topoCard(titulo, texto = '', direita = '') {
  return `<header class="topo-card">
    <div><h2>${titulo}</h2>${texto ? `<p>${texto}</p>` : ''}</div>
    ${direita}
  </header>`;
}

export function alerta(html, { ic = 'alerta', classe = '', acao = '' } = {}) {
  return `<div class="alerta ${classe}">${icone(ic, { tamanho: 18 })}<span>${html}</span>${acao}</div>`;
}

export function vazio(ic, html, acao = '') {
  return `<div class="vazio">${icone(ic, { tamanho: 32 })}<p>${html}</p>${acao}</div>`;
}

/** Números de resumo em linha: [[valor, rótulo, detalhe?], …] */
export function numeros(itens) {
  return `<dl class="numeros">${itens
    .map(([valor, rotulo, detalhe]) => `<div><dt>${rotulo}</dt><dd>${valor}</dd>${detalhe ? `<small>${detalhe}</small>` : ''}</div>`)
    .join('')}</dl>`;
}

/** Anel do timer. `fracao` = parte já decorrida (0 a 1). */
export function anel({ id, fracao = 0, espessura = 6 }) {
  const r = 50 - espessura / 2;
  const circulo = (extra) => `<circle cx="50" cy="50" r="${r}" stroke-width="${espessura}" ${extra} />`;
  return `<svg class="anel" viewBox="0 0 100 100" aria-hidden="true">
    ${circulo('class="trilha"')}
    ${circulo(`class="progresso" id="${id}" pathLength="100" stroke-dasharray="100" stroke-dashoffset="${deslocamento(fracao)}"`)}
  </svg>`;
}
export const deslocamento = (fracao) => (Math.min(1, Math.max(0, fracao)) * 100).toFixed(2);

/** Um bloquinho por ciclo da meta diária; os concluídos ficam preenchidos. */
export function trilhaCiclos(feitos, meta) {
  const total = Math.max(meta, feitos);
  if (!total) return '';
  return `<div class="trilha-ciclos" role="img" aria-label="${feitos} de ${meta} ciclos concluídos">${Array.from(
    { length: total },
    (_, i) => `<span class="${i < feitos ? 'feito' : ''}"></span>`,
  ).join('')}</div>`;
}
