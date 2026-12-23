// Escolha de cronograma: cada cronograma tem disciplinas, ajustes, sessões e timer próprios.
import { store } from './store.js';
import { esc, confirmar, pedirLinha, toast } from './dom.js';
import { pintar, ao } from './pintar.js';
import { icone } from './icones.js';
import { topoPagina } from './componentes.js';
import { lerIndice, cronogramaAtivo, criarCronograma, renomearCronograma, excluirCronograma } from '../storage.js';

function resumo(id) {
  try {
    const chave = id === 'principal' ? 'rotina-estudos:v1' : `rotina-estudos:v1:${id}`;
    const e = JSON.parse(localStorage.getItem(chave) || 'null');
    if (!e) return 'Vazio';
    const n = (e.disciplinas || []).length;
    const m = (e.sessoes || []).length;
    return `${n} ${n === 1 ? 'disciplina' : 'disciplinas'}, ${m} ${m === 1 ? 'sessão' : 'sessões'}`;
  } catch {
    return '';
  }
}

/** Desenha a lista de cronogramas. `inicial` = tela de entrada, sem cronograma aberto ainda. */
export function renderCronogramas(raiz, { inicial = false } = {}) {
  const { lista } = lerIndice();
  const atual = inicial ? null : cronogramaAtivo()?.id;
  pintar(
    raiz,
    `<div class="cronos">
      ${inicial ? '<img class="cronos-logo" src="build/icon.png" alt="" width="56" height="56" />' : ''}
      ${topoPagina(
        inicial ? 'Qual cronograma você quer abrir?' : 'Cronogramas',
        'Cada um tem suas próprias disciplinas, rotina, histórico e ajustes.',
        `<button class="btn ${inicial ? '' : 'primario'}" data-acao="novo">${icone('mais', { tamanho: 18 })} Novo cronograma</button>`,
      )}
      <ul>
        ${lista
          .map((c) => {
            const id = esc(c.id);
            return `<li class="card ${c.id === atual ? 'atual' : ''}" data-chave="crono-${id}">
              <button class="cronos-abrir" data-abrir="${id}">
                <span><strong>${esc(c.nome)}</strong><small>${esc(resumo(c.id))}</small></span>
                ${c.id === atual ? '<span class="selo ok">Aberto</span>' : icone('seta', { tamanho: 20 })}
              </button>
              <button class="btn-icone" data-renomear="${id}" title="Renomear" aria-label="Renomear ${esc(c.nome)}">${icone('lapis', { tamanho: 18 })}</button>
              ${lista.length > 1 ? `<button class="btn-icone perigo" data-excluir="${id}" title="Excluir" aria-label="Excluir ${esc(c.nome)}">${icone('lixeira', { tamanho: 18 })}</button>` : ''}
            </li>`;
          })
          .join('')}
      </ul>
    </div>`,
  );
}

/** @param {(id: string) => void} aoEscolher chamado depois de abrir o cronograma escolhido */
export function ligarCronogramas(raiz, { aoEscolher, inicial = false } = {}) {
  const redesenhar = () => renderCronogramas(raiz, { inicial });
  const abrir = (id) => {
    store.abrirCronograma(id);
    aoEscolher?.(id);
  };
  const achar = (id) => lerIndice().lista.find((x) => x.id === id);

  ao(raiz, 'click', '[data-acao="novo"]', async () => {
    const nome = await pedirLinha('Novo cronograma', '', { ok: 'Criar', placeholder: 'Ex.: Vestibular, Faculdade…' });
    if (nome) abrir(criarCronograma(nome));
  });
  ao(raiz, 'click', '[data-abrir]', (b) => abrir(b.dataset.abrir));
  ao(raiz, 'click', '[data-renomear]', async (b) => {
    const c = achar(b.dataset.renomear);
    const nome = await pedirLinha('Renomear cronograma', c.nome);
    if (!nome) return;
    renomearCronograma(c.id, nome);
    document.dispatchEvent(new Event('cronograma-renomeado'));
    redesenhar();
  });
  ao(raiz, 'click', '[data-excluir]', async (b) => {
    const c = achar(b.dataset.excluir);
    const ok = await confirmar(`Excluir "${c.nome}" e todos os dados dele (disciplinas, sessões, ajustes)? Isso não pode ser desfeito.`, {
      titulo: 'Excluir cronograma',
      ok: 'Excluir',
      perigo: true,
    });
    if (!ok) return;
    const eraAtual = !inicial && c.id === cronogramaAtivo()?.id;
    excluirCronograma(c.id);
    toast('Cronograma excluído.');
    if (eraAtual) abrir(lerIndice().lista[0].id);
    else redesenhar();
  });
}
