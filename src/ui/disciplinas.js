// Aba "Disciplinas": resumo, busca/ordenação, grade ou lista de cartões e painel de cadastro/edição.
import { store, gerarCronograma, disciplinaPorId, planoAtual } from './store.js';
import { esc, textoComLinks, confirmar, pedirTexto, toast } from './dom.js';
import { icone, ICONES_DISCIPLINA } from './icones.js';
import { avatar, prepararImagem } from './avatar.js';
import { validarDisciplina } from '../logic/validacao.js';
import { CORES, gerarId } from '../logic/estado.js';
import { ABREV_DIAS, NOMES_DIAS, formatarMinutos } from '../logic/datas.js';
import { minutosPlanejadosSemana } from '../logic/plano.js';
import { diasDisponiveis } from '../logic/cronograma.js';
import * as C from './pomodoroControle.js';
import { UNIDADES, cotaPorEstudo, formatarQtd, textoCota } from '../logic/metas.js';

const CHAVE_MODO = 'rotina-estudos:modo-disciplinas';
let editandoId = null; // null = nova disciplina
let busca = '';
let ordem = 'cadastro';
let modo = lerModo();
let rotulo = { icone: null, imagem: null }; // ícone/imagem escolhidos no formulário (ainda não salvos)

function lerModo() {
  try {
    return localStorage.getItem(CHAVE_MODO) === 'lista' ? 'lista' : 'grade';
  } catch {
    return 'grade';
  }
}

export function renderDisciplinas(raiz) {
  const e = store.estado;
  const editando = editandoId ? disciplinaPorId(editandoId) : null;
  if (editandoId && !editando) editandoId = null;
  const plano = planoAtual();
  const cargaTotal = plano.dias.flat().reduce((s, x) => s + x.minutos, 0);
  const ativas = e.disciplinas.filter((d) => d.ativa).length;
  const diasAtivos = diasDisponiveis(e.config).length;

  raiz.innerHTML = `
    <section class="cabecalho-pagina">
      <div class="saudacao-icone">${icone('camadas', { tamanho: 30 })}</div>
      <div class="titulos">
        <h1>Minhas disciplinas</h1>
        <p>Organize suas matérias e planeje seus estudos.</p>
      </div>
      <button class="btn primario grande" data-acao="nova">${icone('mais', { tamanho: 20 })} Nova disciplina</button>
    </section>

    <div class="layout-disciplinas">
      <div class="coluna-principal">
        <section class="estatisticas-disc">
          ${estatistica('camadas', 'Total de disciplinas', e.disciplinas.length, e.disciplinas.length - ativas ? `${ativas} ativas · ${e.disciplinas.length - ativas} pausadas` : '')}
          ${estatistica('calendario', 'Carga semanal planejada', formatarMinutos(cargaTotal), '')}
          ${estatistica('raio', 'Dias ativos', `${diasAtivos} ${diasAtivos === 1 ? 'dia' : 'dias'}`, `<a href="#ajustes">ajustar horas</a>`)}
        </section>

        <h2 class="titulo-secao">Disciplinas cadastradas</h2>
        <div class="barra-ferramentas">
          <label class="campo-busca">${icone('lupa', { tamanho: 18 })}
            <input type="search" id="busca-disc" placeholder="Buscar disciplina" value="${esc(busca)}" aria-label="Buscar disciplina" />
          </label>
          <label class="campo-select">
            <select id="ordem-disc" aria-label="Ordenar por">
              ${[
                ['cadastro', 'Ordenar por: cadastro'],
                ['nome', 'Ordenar por: nome'],
                ['peso', 'Ordenar por: peso'],
                ['carga', 'Ordenar por: carga semanal'],
                ['dias', 'Ordenar por: dias/semana'],
              ]
                .map(([v, r]) => `<option value="${v}" ${v === ordem ? 'selected' : ''}>${r}</option>`)
                .join('')}
            </select>
          </label>
          <div class="alternador" role="group" aria-label="Modo de exibição">
            <button class="${modo === 'grade' ? 'ativo' : ''}" data-modo="grade" aria-pressed="${modo === 'grade'}">${icone('grade', { tamanho: 18 })} Grade</button>
            <button class="${modo === 'lista' ? 'ativo' : ''}" data-modo="lista" aria-pressed="${modo === 'lista'}">${icone('lista', { tamanho: 18 })} Lista</button>
          </div>
        </div>
        <div id="lista-disc"></div>
      </div>

      ${painelFormulario(e, editando)}
    </div>`;

  renderLista(raiz, plano);
  ligarEventos(raiz, plano);
}

function estatistica(ic, rotuloTxt, valor, extra) {
  return `
    <div class="card stat-disc">
      <div class="card-icone">${icone(ic, { tamanho: 24 })}</div>
      <div><span>${rotuloTxt}</span><strong>${valor}</strong>${extra ? `<small>${extra}</small>` : ''}</div>
    </div>`;
}

// ---------- lista / grade ----------
function disciplinasFiltradas(plano) {
  const e = store.estado;
  const termo = busca.trim().toLowerCase();
  const lista = e.disciplinas.filter(
    (d) => !termo || d.nome.toLowerCase().includes(termo) || (d.informacoes || '').toLowerCase().includes(termo),
  );
  const carga = (d) => minutosPlanejadosSemana(plano, d.id);
  const cmp = {
    cadastro: () => 0,
    nome: (a, b) => a.nome.localeCompare(b.nome, 'pt-BR'),
    peso: (a, b) => b.peso - a.peso,
    carga: (a, b) => carga(b) - carga(a),
    dias: (a, b) => b.dias_por_semana - a.dias_por_semana,
  }[ordem];
  return [...lista].sort(cmp);
}

function renderLista(raiz, plano = planoAtual()) {
  const e = store.estado;
  const alvo = raiz.querySelector('#lista-disc');
  const lista = disciplinasFiltradas(plano);
  if (!e.disciplinas.length) {
    alvo.innerHTML = `<div class="card vazio-card">${icone('capelo', { tamanho: 36 })}<p>Nenhuma disciplina ainda. Use o painel ao lado para cadastrar a primeira.</p></div>`;
    return;
  }
  if (!lista.length) {
    alvo.innerHTML = `<div class="card vazio-card">${icone('lupa', { tamanho: 32 })}<p>Nenhuma disciplina encontrada para “${esc(busca)}”.</p></div>`;
    return;
  }
  alvo.className = modo === 'grade' ? 'grade-disc' : 'lista-disc-linhas';
  alvo.innerHTML = lista.map((d) => (modo === 'grade' ? cartao(d, plano) : linha(d, plano))).join('');
}

function diasNoCronograma(d, plano) {
  return plano.dias.flatMap((dia, i) => (dia.some((x) => x.id === d.id) ? [i] : []));
}

function chipsDias(d, plano) {
  const dias = diasNoCronograma(d, plano);
  if (!d.ativa) return '<span class="chip-dia apagado">Pausada</span>';
  if (!dias.length) return '<span class="chip-dia apagado">Fora do cronograma</span>';
  return dias
    .map((i) => `<span class="chip-dia ${d.dias_fixos.includes(i) ? 'fixo' : ''}" title="${NOMES_DIAS[i]}${d.dias_fixos.includes(i) ? ' (dia fixo)' : ''}">${ABREV_DIAS[i]}</span>`)
    .join('');
}

function menuMais(d) {
  return `
    <details class="menu-mais">
      <summary class="btn-icone" aria-label="Mais ações de ${esc(d.nome)}">${icone('reticencias', { tamanho: 18 })}</summary>
      <div class="menu-mais-lista">
        ${d.ativa ? `<button data-estudar="${esc(d.id)}">${icone('play', { tamanho: 16 })} Estudar agora</button>` : ''}
        <button data-info="${esc(d.id)}">${icone('lapis', { tamanho: 16 })} Editar informações</button>
        <button data-alternar="${esc(d.id)}">${icone(d.ativa ? 'pausa' : 'play', { tamanho: 16 })} ${d.ativa ? 'Pausar' : 'Reativar'}</button>
      </div>
    </details>`;
}

function cartao(d, plano) {
  const carga = minutosPlanejadosSemana(plano, d.id);
  return `
    <article class="card cartao-disc ${d.ativa ? '' : 'pausada'} ${d.id === editandoId ? 'editando' : ''}" style="--cor:${esc(d.cor || 'var(--acento)')}">
      <div class="cartao-topo">
        ${avatar(d, { tamanho: 62 })}
        <div class="cartao-titulos">
          <h3>${esc(d.nome)}</h3>
          <p>Peso ${esc(String(d.peso).replace('.', ','))} <span class="sep">•</span> ${d.dias_por_semana}x/semana${d.maximoMin ? ` <span class="sep">•</span> máx. ${formatarMinutos(d.maximoMin)}/dia` : ''}</p>
          ${cotaPorEstudo(d) ? `<p class="cota-disc">${icone('livro', { tamanho: 14 })} ${esc(textoCota(d))} <span class="sutil">(${formatarQtd(d.meta.quantidade)} em ${formatarQtd(d.meta.meses)} ${d.meta.meses === 1 ? 'mês' : 'meses'})</span></p>` : ''}
          <div class="chips-dias">${chipsDias(d, plano)}</div>
        </div>
        ${menuMais(d)}
      </div>
      ${d.informacoes ? `<div class="info cartao-info">${textoComLinks(d.informacoes)}</div>` : ''}
      <footer class="cartao-rodape">
        <span class="carga">${icone('calendario', { tamanho: 18 })} ${d.modo === 'topicos' ? 'Fora das horas do dia' : carga ? `${formatarMinutos(carga)} planejadas` : 'Sem horas planejadas'}</span>
        <div class="acoes-linha">
          <button class="btn pequeno" data-editar="${esc(d.id)}">${icone('lapis', { tamanho: 16 })} Editar</button>
          <button class="btn pequeno perigo-contorno" data-remover="${esc(d.id)}">${icone('lixeira', { tamanho: 16 })} Excluir</button>
        </div>
      </footer>
    </article>`;
}

function linha(d, plano) {
  const carga = minutosPlanejadosSemana(plano, d.id);
  return `
    <article class="card linha-disc ${d.ativa ? '' : 'pausada'} ${d.id === editandoId ? 'editando' : ''}" style="--cor:${esc(d.cor || 'var(--acento)')}">
      ${avatar(d, { tamanho: 42 })}
      <div class="linha-nome"><strong>${esc(d.nome)}</strong><small>Peso ${esc(String(d.peso).replace('.', ','))} • ${d.dias_por_semana}x/semana${d.maximoMin ? ` • máx. ${formatarMinutos(d.maximoMin)}/dia` : ''}${cotaPorEstudo(d) ? ` • ${esc(textoCota(d))}` : ''}</small></div>
      <div class="chips-dias">${chipsDias(d, plano)}</div>
      <span class="carga">${icone('calendario', { tamanho: 16 })} ${formatarMinutos(carga)}</span>
      <div class="acoes-linha">
        <button class="btn-icone" data-editar="${esc(d.id)}" title="Editar" aria-label="Editar ${esc(d.nome)}">${icone('lapis', { tamanho: 16 })}</button>
        <button class="btn-icone perigo" data-remover="${esc(d.id)}" title="Excluir" aria-label="Excluir ${esc(d.nome)}">${icone('lixeira', { tamanho: 16 })}</button>
        ${menuMais(d)}
      </div>
    </article>`;
}

// ---------- formulário ----------
function painelFormulario(e, editando) {
  const corSugerida = CORES[e.disciplinas.length % CORES.length];
  const v = editando || { nome: '', peso: 1, dias_por_semana: 3, dias_fixos: [], informacoes: '', cor: corSugerida, ativa: true };
  rotulo = { icone: v.icone || null, imagem: v.imagem || null };
  const corAtual = v.cor || corSugerida;
  const corEhPadrao = CORES.includes(corAtual);
  const previa = { ...v, cor: corAtual, icone: rotulo.icone, imagem: rotulo.imagem };
  const modoDisc = v.modo === 'topicos' ? 'topicos' : 'horas';
  const meta = v.meta || {};

  return `
    <aside class="card painel-form" id="painel-form" aria-label="${editando ? 'Editar disciplina' : 'Nova disciplina'}">
      <header class="painel-form-topo">
        <h2>${editando ? 'Editar disciplina' : 'Nova disciplina'}</h2>
        <button class="btn-icone sem-borda" data-acao="fechar-form" title="${editando ? 'Cancelar edição' : 'Limpar formulário'}" aria-label="Fechar">${icone('fechar', { tamanho: 20 })}</button>
      </header>
      <form id="form-disc" novalidate>
        <label class="campo">Nome
          <input name="nome" value="${esc(v.nome)}" maxlength="80" placeholder="Ex.: Matemática" autocomplete="off" />
          <small class="erro" data-erro="nome"></small>
        </label>
        <div class="campos-2">
          <label class="campo">Peso
            <input name="peso" value="${esc(String(v.peso).replace('.', ','))}" inputmode="decimal" list="pesos-sugeridos" placeholder="1, 1,5, 2…" />
            <datalist id="pesos-sugeridos">${[0.5, 1, 1.5, 2, 3, 4, 5].map((p) => `<option value="${String(p).replace('.', ',')}">`).join('')}</datalist>
            <small class="erro" data-erro="peso"></small>
          </label>
          <label class="campo">Dias por semana
            <select name="dias_por_semana">${[1, 2, 3, 4, 5, 6, 7]
              .map((n) => `<option ${n === v.dias_por_semana ? 'selected' : ''}>${n}</option>`)
              .join('')}</select>
            <small class="erro" data-erro="dias_por_semana"></small>
          </label>
        </div>
        <fieldset class="campo">
          <legend>Método de planejamento</legend>
          <div class="chips">
            <label class="chip"><input type="radio" name="modo" value="horas" ${modoDisc === 'horas' ? 'checked' : ''} /><span>Por horas (peso)</span></label>
            <label class="chip"><input type="radio" name="modo" value="topicos" ${modoDisc === 'topicos' ? 'checked' : ''} /><span>Por páginas/tópicos</span></label>
          </div>
          <small class="sutil">Por horas: recebe parte das horas do dia conforme o peso. Por páginas/tópicos: fica fora da divisão das horas e mostra quanto cumprir em cada estudo (o peso só ajuda a equilibrar os dias).</small>
        </fieldset>
        <div id="campos-topicos" class="campos-topicos" ${modoDisc === 'topicos' ? '' : 'hidden'}>
          <div class="campos-2">
            <label class="campo">Quantidade total
              <input name="quantidade" value="${esc(meta.quantidade != null ? String(meta.quantidade).replace('.', ',') : '')}" inputmode="decimal" placeholder="Ex.: 500" />
              <small class="erro" data-erro="quantidade"></small>
            </label>
            <label class="campo">Unidade
              <select name="unidade">${UNIDADES.map((u) => `<option ${u === (meta.unidade || 'páginas') ? 'selected' : ''}>${u}</option>`).join('')}</select>
            </label>
          </div>
          <label class="campo">Meses para terminar
            <input name="meses" value="${esc(meta.meses != null ? String(meta.meses).replace('.', ',') : '')}" inputmode="decimal" placeholder="Ex.: 5" />
            <small class="erro" data-erro="meses"></small>
          </label>
          <div class="alerta info-cota" id="previa-cota" aria-live="polite"></div>
        </div>

        <label class="campo">Tempo máximo por dia
          <select name="maximoMin">${opcoesMaximo(v.maximoMin || 0)}</select>
          <small class="sutil">O que passar do limite vai para as outras disciplinas do dia.</small>
          <small class="erro" data-erro="maximoMin"></small>
        </label>

        <fieldset class="campo">
          <legend>Cor</legend>
          <div class="cores">
            ${CORES.slice(0, 8)
              .map(
                (c) => `<label class="cor" title="${c}"><input type="radio" name="cor" value="${c}" ${c === corAtual ? 'checked' : ''} /><span style="background:${c}"></span></label>`,
              )
              .join('')}
            <label class="cor personalizada" title="Outra cor">
              <input type="radio" name="cor" value="${esc(corEhPadrao ? '#888888' : corAtual)}" ${corEhPadrao ? '' : 'checked'} id="cor-outra-radio" />
              <span style="background:conic-gradient(red, yellow, lime, cyan, blue, magenta, red)"></span>
              <input type="color" id="cor-outra" value="${esc(corEhPadrao ? '#888888' : corAtual)}" aria-label="Escolher outra cor" />
            </label>
          </div>
          <small class="erro" data-erro="cor"></small>
        </fieldset>

        <fieldset class="campo">
          <legend>Ícone ou imagem do rótulo</legend>
          <div class="rotulo-escolha">
            <div id="previa-rotulo">${avatar(previa, { tamanho: 62 })}</div>
            <div class="rotulo-botoes">
              <label class="btn pequeno">${icone('imagem', { tamanho: 16 })} Enviar imagem
                <input type="file" accept="image/*" id="arquivo-rotulo" hidden />
              </label>
              <button type="button" class="btn pequeno" data-acao="remover-imagem" ${rotulo.imagem ? '' : 'hidden'}>${icone('fechar', { tamanho: 16 })} Remover imagem</button>
              <small class="sutil">A imagem é recortada em quadrado e reduzida.</small>
            </div>
          </div>
          <div class="icones-escolha" role="radiogroup" aria-label="Ícone">
            ${ICONES_DISCIPLINA.map(
              (n) => `<label title="${n}"><input type="radio" name="icone" value="${n}" ${(rotulo.icone || 'livro') === n ? 'checked' : ''} /><span>${icone(n, { tamanho: 20 })}</span></label>`,
            ).join('')}
          </div>
          <small class="erro" data-erro="imagem"></small>
        </fieldset>

        <fieldset class="campo">
          <legend>Dias fixos <span class="sutil">(opcional — ex.: dia da aula)</span></legend>
          <div class="chips">
            ${ABREV_DIAS.map(
              (n, i) => `<label class="chip ${e.config.horasPorDia[i] <= 0 ? 'folga' : ''}" title="${NOMES_DIAS[i]}${e.config.horasPorDia[i] <= 0 ? ' (folga)' : ''}">
                <input type="checkbox" name="dias_fixos" value="${i}" ${v.dias_fixos.includes(i) ? 'checked' : ''} /><span>${n}</span></label>`,
            ).join('')}
          </div>
          <small class="erro" data-erro="dias_fixos"></small>
        </fieldset>

        <details class="sanfona" ${v.informacoes ? 'open' : ''}>
          <summary>Informações adicionais ${icone('chevron', { tamanho: 18 })}</summary>
          <textarea name="informacoes" rows="4" placeholder="Livro, página atual, capítulo, links…">${esc(v.informacoes)}</textarea>
        </details>

        ${editando ? `<label class="check"><input type="checkbox" name="ativa" ${v.ativa ? 'checked' : ''} /> Disciplina ativa (desmarque para pausar)</label>` : ''}

        <div class="avisos-form" id="avisos-form"></div>
        <div class="acoes">
          <button type="button" class="btn grande" data-acao="fechar-form">Cancelar</button>
          <button class="btn primario grande">${editando ? 'Salvar alterações' : 'Salvar disciplina'}</button>
        </div>
      </form>
    </aside>`;
}

function atualizarPrevia(raiz) {
  const form = raiz.querySelector('#form-disc');
  const cor = form.querySelector('input[name="cor"]:checked')?.value;
  const nome = form.querySelector('[name="nome"]').value;
  raiz.querySelector('#previa-rotulo').innerHTML = avatar({ nome, cor, icone: rotulo.icone, imagem: rotulo.imagem }, { tamanho: 62 });
  raiz.querySelector('[data-acao="remover-imagem"]').hidden = !rotulo.imagem;
}

/** Mostra/esconde os campos do modo por tópicos e recalcula a cota por estudo enquanto o usuário digita. */
function atualizarModo(raiz) {
  const form = raiz.querySelector('#form-disc');
  const topicos = form.querySelector('input[name="modo"]:checked')?.value === 'topicos';
  raiz.querySelector('#campos-topicos').hidden = !topicos;
  const alvo = raiz.querySelector('#previa-cota');
  if (!topicos) return;
  const num = (n) => Number(String(form.querySelector(`[name="${n}"]`).value).replace(',', '.'));
  const dias = Number(form.querySelector('[name="dias_por_semana"]').value);
  const c = cotaPorEstudo({
    modo: 'topicos',
    dias_por_semana: dias,
    meta: { quantidade: num('quantidade'), meses: num('meses'), unidade: form.querySelector('[name="unidade"]').value },
  });
  alvo.hidden = !c;
  if (c) {
    alvo.innerHTML = `${icone('livro', { tamanho: 16 })}<span><strong>${formatarQtd(c.porEstudo)} ${esc(c.unidade)} por estudo</strong> ·
      ${dias}x/semana ≈ ${formatarQtd(c.estudosMes)} estudos/mês · ${formatarQtd(c.estudosTotal)} no total</span>`;
  }
}

// ---------- eventos ----------
function ligarEventos(raiz, plano) {
  const form = raiz.querySelector('#form-disc');
  const rerender = () => renderDisciplinas(raiz);
  const focarForm = () => {
    raiz.querySelector('#painel-form').scrollIntoView({ behavior: 'smooth', block: 'start' });
    form.querySelector('[name="nome"]').focus({ preventScroll: true });
  };

  raiz.querySelector('[data-acao="nova"]').addEventListener('click', () => {
    editandoId = null;
    rerender();
    focarForm();
  });
  raiz.querySelectorAll('[data-acao="fechar-form"]').forEach((b) =>
    b.addEventListener('click', () => {
      editandoId = null;
      rerender();
    }),
  );

  // busca / ordem / modo: só a lista é redesenhada (o foco na busca é mantido)
  raiz.querySelector('#busca-disc').addEventListener('input', (ev) => {
    busca = ev.target.value;
    renderLista(raiz, plano);
    ligarEventosLista(raiz);
  });
  raiz.querySelector('#ordem-disc').addEventListener('change', (ev) => {
    ordem = ev.target.value;
    renderLista(raiz, plano);
    ligarEventosLista(raiz);
  });
  raiz.querySelectorAll('[data-modo]').forEach((b) =>
    b.addEventListener('click', () => {
      modo = b.dataset.modo;
      try {
        localStorage.setItem(CHAVE_MODO, modo);
      } catch {
        /* preferência é opcional */
      }
      rerender();
    }),
  );

  // formulário
  form.addEventListener('submit', (ev) => {
    ev.preventDefault();
    salvarFormulario(form);
  });
  form.querySelector('[name="nome"]').addEventListener('input', () => atualizarPrevia(raiz));
  form.querySelectorAll('[name="modo"], [name="quantidade"], [name="meses"], [name="unidade"], [name="dias_por_semana"]').forEach((el) =>
    el.addEventListener(el.tagName === 'SELECT' || el.type === 'radio' ? 'change' : 'input', () => atualizarModo(raiz)),
  );
  atualizarModo(raiz);
  form.querySelectorAll('input[name="cor"]').forEach((r) => r.addEventListener('change', () => atualizarPrevia(raiz)));
  const corOutra = form.querySelector('#cor-outra');
  corOutra.addEventListener('input', () => {
    const radio = form.querySelector('#cor-outra-radio');
    radio.value = corOutra.value;
    radio.checked = true;
    atualizarPrevia(raiz);
  });
  form.querySelectorAll('input[name="icone"]').forEach((r) =>
    r.addEventListener('change', () => {
      rotulo.icone = r.value;
      rotulo.imagem = null; // escolher um ícone substitui a imagem
      atualizarPrevia(raiz);
    }),
  );
  form.querySelector('#arquivo-rotulo').addEventListener('change', async (ev) => {
    const arquivo = ev.target.files[0];
    ev.target.value = '';
    if (!arquivo) return;
    try {
      rotulo.imagem = await prepararImagem(arquivo);
      atualizarPrevia(raiz);
    } catch (err) {
      toast(err.message || 'Não foi possível ler a imagem.', 'erro');
    }
  });
  form.querySelector('[data-acao="remover-imagem"]').addEventListener('click', () => {
    rotulo.imagem = null;
    atualizarPrevia(raiz);
  });

  ligarEventosLista(raiz);
}

function ligarEventosLista(raiz) {
  const lista = raiz.querySelector('#lista-disc');
  lista.querySelectorAll('[data-editar]').forEach((b) =>
    b.addEventListener('click', () => {
      editandoId = b.dataset.editar;
      renderDisciplinas(raiz);
      raiz.querySelector('#painel-form').scrollIntoView({ behavior: 'smooth', block: 'start' });
      raiz.querySelector('#form-disc [name="nome"]').focus({ preventScroll: true });
    }),
  );
  lista.querySelectorAll('[data-alternar]').forEach((b) =>
    b.addEventListener('click', async () => {
      const id = b.dataset.alternar;
      store.atualizar((s) => {
        const d = s.disciplinas.find((x) => x.id === id);
        d.ativa = !d.ativa;
      });
      await perguntarRegenerar();
    }),
  );
  lista.querySelectorAll('[data-remover]').forEach((b) =>
    b.addEventListener('click', async () => {
      const d = disciplinaPorId(b.dataset.remover);
      const ok = await confirmar(`Excluir "${d.nome}"? O histórico de sessões dela é mantido.`, {
        titulo: 'Excluir disciplina',
        ok: 'Excluir',
        perigo: true,
      });
      if (!ok) return;
      if (editandoId === d.id) editandoId = null;
      store.atualizar((s) => (s.disciplinas = s.disciplinas.filter((x) => x.id !== d.id)));
      toast(`"${d.nome}" excluída.`);
      await perguntarRegenerar();
    }),
  );
  lista.querySelectorAll('[data-info]').forEach((b) =>
    b.addEventListener('click', async () => {
      const d = disciplinaPorId(b.dataset.info);
      const novo = await pedirTexto(`Informações — ${d.nome}`, d.informacoes, { ajuda: 'Livro, página atual, capítulo, links…' });
      if (novo !== null) store.atualizar((s) => (s.disciplinas.find((x) => x.id === d.id).informacoes = novo));
    }),
  );
  lista.querySelectorAll('[data-estudar]').forEach((b) =>
    b.addEventListener('click', async () => {
      if (await C.iniciarFoco(b.dataset.estudar)) location.hash = '#pomodoro';
    }),
  );
  // fecha outros menus "…" ao abrir um
  lista.querySelectorAll('.menu-mais').forEach((m) =>
    m.addEventListener('toggle', () => {
      if (m.open) lista.querySelectorAll('.menu-mais[open]').forEach((o) => o !== m && (o.open = false));
    }),
  );
}

async function salvarFormulario(form) {
  const e = store.estado;
  const fd = new FormData(form);
  const atual = editandoId ? disciplinaPorId(editandoId) : null;
  const dados = {
    id: editandoId,
    nome: fd.get('nome'),
    peso: fd.get('peso'),
    dias_por_semana: Number(fd.get('dias_por_semana')),
    maximoMin: fd.get('maximoMin'),
    dias_fixos: fd.getAll('dias_fixos').map(Number),
    informacoes: fd.get('informacoes'),
    cor: fd.get('cor'),
    icone: rotulo.icone,
    imagem: rotulo.imagem,
    ativa: atual ? fd.get('ativa') === 'on' : true,
    modo: fd.get('modo'),
    quantidade: fd.get('quantidade'),
    meses: fd.get('meses'),
    unidade: fd.get('unidade'),
  };
  const r = validarDisciplina(dados, e.disciplinas, e.config);

  form.querySelectorAll('[data-erro]').forEach((el) => (el.textContent = r.erros[el.dataset.erro] || ''));
  form.querySelectorAll('input, select').forEach((el) => el.classList.toggle('invalido', Boolean(r.erros[el.name])));
  form.querySelector('#avisos-form').innerHTML = r.avisos
    .map((a) => `<div class="alerta">${icone('alerta', { tamanho: 16 })}<span>${esc(a)}</span></div>`)
    .join('');
  if (!r.ok) {
    form.querySelector('.invalido')?.focus();
    return;
  }

  const estruturalMudou =
    !atual ||
    atual.peso !== r.valor.peso ||
    atual.dias_por_semana !== r.valor.dias_por_semana ||
    atual.dias_fixos.join() !== r.valor.dias_fixos.join() ||
    atual.ativa !== r.valor.ativa;

  editandoId = null;
  store.atualizar((s) => {
    if (atual) Object.assign(s.disciplinas.find((x) => x.id === atual.id), r.valor);
    else s.disciplinas.push({ id: gerarId(), ...r.valor });
  });
  toast(atual ? 'Disciplina atualizada.' : `"${r.valor.nome}" adicionada.`, 'sucesso');
  if (estruturalMudou) await perguntarRegenerar();
}

async function perguntarRegenerar() {
  const e = store.estado;
  if (!e.cronograma) {
    if (e.disciplinas.some((d) => d.ativa)) {
      const ok = await confirmar('Gerar o cronograma da semana agora?', { ok: 'Gerar' });
      if (ok) gerarCronograma();
    }
    return;
  }
  const ok = await confirmar('As disciplinas mudaram. Regenerar o cronograma da semana com as alterações?', {
    titulo: 'Regenerar cronograma?',
    ok: 'Regenerar',
    cancelar: 'Manter o atual',
  });
  if (ok) {
    gerarCronograma(e.cronograma.semente); // mantém a semente; "Gerar nova semana" é que sorteia outra
    toast('Cronograma regenerado.', 'sucesso');
  }
}

function opcoesMaximo(atual) {
  const base = [0, 30, 45, 60, 90, 120, 150, 180, 240, 300, 360];
  if (atual && !base.includes(atual)) base.push(atual);
  return base
    .sort((a, b) => a - b)
    .map((m) => `<option value="${m}" ${m === atual ? 'selected' : ''}>${m ? formatarMinutos(m) : 'Sem limite'}</option>`)
    .join('');
}
