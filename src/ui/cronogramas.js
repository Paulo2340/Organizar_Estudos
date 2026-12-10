// Escolha de cronograma: cada cronograma tem disciplinas, ajustes, sessões e timer próprios.
import { store } from './store.js';
import { esc, confirmar, pedirLinha, toast } from './dom.js';
import { icone } from './icones.js';
import { lerIndice, cronogramaAtivo, criarCronograma, renomearCronograma, excluirCronograma } from '../storage.js';

function resumo(id) {
  try {
    const chave = id === 'principal' ? 'rotina-estudos:v1' : `rotina-estudos:v1:${id}`;
    const e = JSON.parse(localStorage.getItem(chave) || 'null');
    if (!e) return 'Vazio';
    const n = (e.disciplinas || []).length;
    return `${n} disciplina${n === 1 ? '' : 's'} · ${(e.sessoes || []).length} sessões`;
  } catch {
    return '';
  }
}

/**
 * Desenha a lista de cronogramas em `raiz`.
 * @param {(id: string) => void} aoEscolher chamado depois de abrir o cronograma escolhido
 * @param {boolean} inicial tela de entrada (sem cronograma aberto ainda)
 */
export function renderCronogramas(raiz, { aoEscolher, inicial = false } = {}) {
  const { lista } = lerIndice();
  const atual = inicial ? null : cronogramaAtivo()?.id;
  raiz.innerHTML = `
    <div class="cronos">
      <header class="cabecalho-pagina">
        <div>
          <h1>${inicial ? 'Qual cronograma você quer abrir?' : 'Seus cronogramas'}</h1>
          <p class="sutil">Cada cronograma tem suas próprias disciplinas, rotina, histórico e ajustes.</p>
        </div>
        <button class="btn primario" data-acao="novo">${icone('mais', { tamanho: 16 })} Novo cronograma</button>
      </header>
      <ul class="cronos-lista">
        ${lista
          .map(
            (c) => `
          <li class="card cronos-item ${c.id === atual ? 'atual' : ''}">
            <button class="cronos-abrir" data-abrir="${esc(c.id)}">
              ${icone('calendario', { tamanho: 22 })}
              <span><strong>${esc(c.nome)}</strong><small class="sutil">${esc(resumo(c.id))}${c.id === atual ? ' · aberto' : ''}</small></span>
            </button>
            <button class="btn-icone" data-renomear="${esc(c.id)}" title="Renomear">${icone('lapis', { tamanho: 16 })}</button>
            ${lista.length > 1 ? `<button class="btn-icone" data-excluir="${esc(c.id)}" title="Excluir">${icone('lixeira', { tamanho: 16 })}</button>` : ''}
          </li>`,
          )
          .join('')}
      </ul>
    </div>`;

  const redesenhar = () => renderCronogramas(raiz, { aoEscolher, inicial });
  const abrir = (id) => {
    store.abrirCronograma(id);
    aoEscolher?.(id);
  };

  raiz.querySelector('[data-acao="novo"]').addEventListener('click', async () => {
    const nome = await pedirLinha('Novo cronograma', '', { ok: 'Criar', placeholder: 'Ex.: Vestibular, Faculdade…' });
    if (nome) abrir(criarCronograma(nome));
  });
  raiz.querySelectorAll('[data-abrir]').forEach((b) => b.addEventListener('click', () => abrir(b.dataset.abrir)));
  raiz.querySelectorAll('[data-renomear]').forEach((b) =>
    b.addEventListener('click', async () => {
      const c = lista.find((x) => x.id === b.dataset.renomear);
      const nome = await pedirLinha('Renomear cronograma', c.nome);
      if (nome) {
        renomearCronograma(c.id, nome);
        document.dispatchEvent(new Event('cronograma-renomeado'));
        redesenhar();
      }
    }),
  );
  raiz.querySelectorAll('[data-excluir]').forEach((b) =>
    b.addEventListener('click', async () => {
      const c = lista.find((x) => x.id === b.dataset.excluir);
      const ok = await confirmar(`Excluir "${c.nome}" e todos os dados dele (disciplinas, sessões, ajustes)? Isso não pode ser desfeito.`, {
        titulo: 'Excluir cronograma',
        ok: 'Excluir',
        perigo: true,
      });
      if (!ok) return;
      const eraAtual = c.id === atual;
      excluirCronograma(c.id);
      toast('Cronograma excluído.');
      if (eraAtual) abrir(lerIndice().lista[0].id);
      else redesenhar();
    }),
  );
}
