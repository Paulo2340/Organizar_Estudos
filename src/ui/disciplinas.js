// Aba "Disciplinas": resumo, busca/ordenação, grade ou lista de cartões e painel de cadastro/edição.
import { store, gerarCronograma, disciplinaPorId, planoAtual } from './store.js';
import { pintar, ao, comTransicao } from './pintar.js';
import { topoPagina, numeros, vazio, alerta } from './componentes.js';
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
let versaoForm = 0; // muda quando o formulário deve ser recriado do zero

function lerModo() {
  try {
    return localStorage.getItem(CHAVE_MODO) === 'lista' ? 'lista' : 'grade';
  } catch {
    return 'grade';
  }
}

export function renderDisciplinas(raiz) {
  const e = store.estado;
  if (editandoId && !disciplinaPorId(editandoId)) editandoId = null;
  const plano = planoAtual();
  const cargaTotal = plano.dias.flat().reduce((s, x) => s + x.minutos, 0);
  const ativas = e.disciplinas.filter((d) => d.ativa).length;
  const pausadas = e.disciplinas.length - ativas;
  const diasAtivos = diasDisponiveis(e.config).length;

  pintar(
    raiz,
    `${topoPagina('Disciplinas', 'O que você estuda, com que peso e em quantos dias.', `<button class="btn primario" data-acao="nova">${icone('mais', { tamanho: 18 })} Nova disciplina</button>`)}
    <div class="layout-disciplinas">
      <div>
        ${numeros([
          [ativas, ativas === 1 ? 'Disciplina ativa' : 'Disciplinas ativas', pausadas ? `${pausadas} ${pausadas === 1 ? 'pausada' : 'pausadas'}` : ''],
          [formatarMinutos(cargaTotal), 'Planejadas na semana'],
          [diasAtivos, diasAtivos === 1 ? 'Dia de estudo' : 'Dias de estudo', '<a href="#ajustes">Ajustar horas</a>'],
        ])}
        <div class="ferramentas">
          <label class="campo-busca">${icone('lupa', { tamanho: 18 })}
            <input type="search" id="busca-disc" placeholder="Buscar disciplina" value="${esc(busca)}" aria-label="Buscar disciplina" />
          </label>
          <select id="ordem-disc" aria-label="Ordenar por">
            ${[
              ['cadastro', 'Ordem de cadastro'],
              ['nome', 'Ordenar por nome'],
              ['peso', 'Ordenar por peso'],
              ['carga', 'Ordenar por carga semanal'],
              ['dias', 'Ordenar por dias na semana'],
            ]
              .map(([v, r]) => `<option value="${v}" ${v === ordem ? 'selected' : ''}>${r}</option>`)
              .join('')}
          </select>
          <div class="segmentos" role="group" aria-label="Modo de exibição">
            <button class="${modo === 'grade' ? 'ativo' : ''}" data-modo="grade" aria-pressed="${modo === 'grade'}">${icone('grade', { tamanho: 18 })} Grade</button>
            <button class="${modo === 'lista' ? 'ativo' : ''}" data-modo="lista" aria-pressed="${modo === 'lista'}">${icone('lista', { tamanho: 18 })} Lista</button>
          </div>
        </div>
        ${lista(e, plano)}
      </div>
      ${painelFormulario(e, editandoId ? disciplinaPorId(editandoId) : null)}
    </div>`,
  );
  const form = raiz.querySelector('#form-disc');
  if (form !== formPronto) {
    formPronto = form;
    const v = disciplinaPorId(editandoId);
    rotulo = { icone: v?.icone || null, imagem: v?.imagem || null };
    atualizarModo(raiz);
  }
}
let formPronto = null; // formulário que está na tela (para reconhecer quando foi recriado)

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

function lista(e, plano) {
  if (!e.disciplinas.length) return vazio('capelo', 'Nenhuma disciplina ainda. Preencha o formulário para cadastrar a primeira.');
  const visiveis = disciplinasFiltradas(plano);
  if (!visiveis.length) return vazio('lupa', `Nenhuma disciplina encontrada para “${esc(busca)}”.`);
  return `<div class="discs ${modo}">${visiveis.map((d) => cartao(d, plano)).join('')}</div>`;
}

/** Os sete dias, com os do cronograma acesos. */
function diasDaDisciplina(d, plano) {
  const naSemana = plano.dias.map((dia) => dia.some((x) => x.id === d.id));
  if (!d.ativa) return '<span class="selo">Pausada</span>';
  if (!naSemana.includes(true)) return '<span class="selo">Fora do cronograma</span>';
  return `<div class="dias-mini" role="img" aria-label="${NOMES_DIAS.filter((_, i) => naSemana[i]).join(', ')}">${naSemana
    .map((tem, i) => {
      const fixo = tem && d.dias_fixos.includes(i);
      return `<span class="${tem ? 'tem' : ''} ${fixo ? 'fixo' : ''}" title="${NOMES_DIAS[i]}${fixo ? ' (dia fixo)' : ''}">${ABREV_DIAS[i]}</span>`;
    })
    .join('')}</div>`;
}

/** Mesmo HTML para grade e lista: quem muda o arranjo é o CSS (.discs.grade / .discs.lista). */
function cartao(d, plano) {
  const carga = minutosPlanejadosSemana(plano, d.id);
  const id = esc(d.id);
  const nome = esc(d.nome);
  const cota = cotaPorEstudo(d);
  const detalhes = [`Peso ${esc(String(d.peso).replace('.', ','))}`, `${d.dias_por_semana}x por semana`, d.maximoMin ? `até ${formatarMinutos(d.maximoMin)} por dia` : ''];
  return `
    <article class="card disc ${d.ativa ? '' : 'pausada'} ${d.id === editandoId ? 'editando' : ''}" data-chave="disc-${id}" style="--cor:${esc(d.cor || 'var(--acento)')};view-transition-name:disc-${String(d.id).replace(/\W/g, '_')}">
      ${avatar(d, { tamanho: 48 })}
      <div class="disc-nome">
        <h3>${nome}</h3>
        <p>${detalhes.filter(Boolean).join(', ')}</p>
        ${cota ? `<p title="${formatarQtd(d.meta.quantidade)} em ${formatarQtd(d.meta.meses)} ${d.meta.meses === 1 ? 'mês' : 'meses'}">${esc(textoCota(d))}</p>` : ''}
      </div>
      ${diasDaDisciplina(d, plano)}
      ${d.informacoes ? `<div class="disc-info">${textoComLinks(d.informacoes)}</div>` : ''}
      <span class="disc-carga">${d.modo === 'topicos' ? 'Fora das horas do dia' : carga ? `<b>${formatarMinutos(carga)}</b> na semana` : 'Sem horas planejadas'}</span>
      <div class="disc-acoes">
        <button class="btn-icone" data-editar="${id}" title="Editar" aria-label="Editar ${nome}">${icone('lapis', { tamanho: 18 })}</button>
        <button class="btn-icone perigo" data-remover="${id}" title="Excluir" aria-label="Excluir ${nome}">${icone('lixeira', { tamanho: 18 })}</button>
        <details class="menu">
          <summary class="btn-icone" title="Mais ações" aria-label="Mais ações de ${nome}">${icone('reticencias', { tamanho: 18 })}</summary>
          <div>
            ${d.ativa ? `<button data-estudar="${id}">${icone('play', { tamanho: 16 })} Estudar agora</button>` : ''}
            <button data-info="${id}">${icone('lapis', { tamanho: 16 })} Editar informações</button>
            <button data-alternar="${id}">${icone(d.ativa ? 'pausa' : 'play', { tamanho: 16 })} ${d.ativa ? 'Pausar' : 'Reativar'}</button>
          </div>
        </details>
      </div>
    </article>`;
}

// ---------- formulário ----------
function painelFormulario(e, editando) {
  const corSugerida = CORES[e.disciplinas.length % CORES.length];
  const v = editando || { nome: '', peso: 1, dias_por_semana: 3, dias_fixos: [], informacoes: '', cor: corSugerida, ativa: true };
  const icAtual = v.icone || 'livro';
  const corAtual = v.cor || corSugerida;
  const corEhPadrao = CORES.includes(corAtual);
  const previa = { ...v, cor: corAtual };
  const modoDisc = v.modo === 'topicos' ? 'topicos' : 'horas';
  const meta = v.meta || {};

  return `
    <aside class="card painel-form" data-chave="form-${esc(editandoId ?? 'nova')}-${versaoForm}" data-fixo aria-label="${editando ? 'Editar disciplina' : 'Nova disciplina'}">
      <header class="topo-card">
        <h2>${editando ? 'Editar disciplina' : 'Nova disciplina'}</h2>
        <button class="btn-icone" data-acao="fechar-form" title="${editando ? 'Cancelar edição' : 'Limpar formulário'}" aria-label="Fechar">${icone('fechar', { tamanho: 20 })}</button>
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
          <div class="alerta info" id="previa-cota" aria-live="polite"></div>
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
            <div id="previa-rotulo">${avatar(previa, { tamanho: 56 })}</div>
            <div class="rotulo-botoes">
              <label class="btn pequeno">${icone('imagem', { tamanho: 16 })} Enviar imagem
                <input type="file" accept="image/*" id="arquivo-rotulo" hidden />
              </label>
              <button type="button" class="btn pequeno" data-acao="remover-imagem" ${v.imagem ? '' : 'hidden'}>${icone('fechar', { tamanho: 16 })} Remover imagem</button>
              <small class="sutil">A imagem é recortada em quadrado e reduzida.</small>
            </div>
          </div>
          <div class="icones-escolha" role="radiogroup" aria-label="Ícone">
            ${ICONES_DISCIPLINA.map(
              (n) => `<label title="${n}"><input type="radio" name="icone" value="${n}" ${icAtual === n ? 'checked' : ''} /><span>${icone(n, { tamanho: 20 })}</span></label>`,
            ).join('')}
          </div>
          <small class="erro" data-erro="imagem"></small>
        </fieldset>

        <fieldset class="campo">
          <legend>Dias fixos <span class="sutil">(opcional, como o dia da aula)</span></legend>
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

        <div id="avisos-form"></div>
        <div class="acoes">
          <button type="button" class="btn" data-acao="fechar-form">Cancelar</button>
          <button class="btn primario">${editando ? 'Salvar alterações' : 'Salvar disciplina'}</button>
        </div>
      </form>
    </aside>`;
}

function atualizarPrevia(raiz) {
  const form = raiz.querySelector('#form-disc');
  const cor = form.querySelector('input[name="cor"]:checked')?.value;
  const nome = form.querySelector('[name="nome"]').value;
  raiz.querySelector('#previa-rotulo').innerHTML = avatar({ nome, cor, icone: rotulo.icone, imagem: rotulo.imagem }, { tamanho: 56 });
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
export function ligarDisciplinas(raiz) {
  const redesenhar = () => renderDisciplinas(raiz);
  /** Troca o que está no formulário (null = nova disciplina), descartando o que foi digitado. */
  const abrirForm = (id, { focar = true } = {}) => {
    editandoId = id;
    versaoForm++;
    redesenhar();
    if (!focar) return;
    raiz.querySelector('.painel-form').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    raiz.querySelector('#form-disc [name="nome"]').focus({ preventScroll: true });
  };
  // Se a disciplina aberta no formulário mudou por fora dele, recarrega os campos.
  const recarregarForm = (id) => {
    if (id === editandoId) versaoForm++;
  };

  ao(raiz, 'click', '[data-acao="nova"]', () => abrirForm(null));
  ao(raiz, 'click', '[data-acao="fechar-form"]', () => abrirForm(null, { focar: false }));

  ao(raiz, 'input', '#busca-disc', (campo) => {
    busca = campo.value;
    redesenhar();
  });
  ao(raiz, 'change', '#ordem-disc', (campo) => {
    ordem = campo.value;
    comTransicao(redesenhar);
  });
  ao(raiz, 'click', '[data-modo]', (b) => {
    modo = b.dataset.modo;
    try {
      localStorage.setItem(CHAVE_MODO, modo);
    } catch {
      /* preferência é opcional */
    }
    comTransicao(redesenhar);
  });

  // ---- lista ----
  ao(raiz, 'click', '[data-editar]', (b) => abrirForm(b.dataset.editar));
  ao(raiz, 'click', '[data-alternar]', async (b) => {
    const id = b.dataset.alternar;
    recarregarForm(id);
    store.atualizar((s) => {
      const d = s.disciplinas.find((x) => x.id === id);
      d.ativa = !d.ativa;
    });
    await perguntarRegenerar();
  });
  ao(raiz, 'click', '[data-remover]', async (b) => {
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
  });
  ao(raiz, 'click', '[data-info]', async (b) => {
    const d = disciplinaPorId(b.dataset.info);
    const novo = await pedirTexto(`Informações de ${d.nome}`, d.informacoes, { ajuda: 'Livro, página atual, capítulo, links…' });
    if (novo === null) return;
    recarregarForm(d.id);
    store.atualizar((s) => (s.disciplinas.find((x) => x.id === d.id).informacoes = novo));
  });
  ao(raiz, 'click', '[data-estudar]', async (b) => {
    if (await C.iniciarFoco(b.dataset.estudar)) location.hash = '#pomodoro';
  });
  // Menus "…": um aberto por vez, e qualquer clique fora do botão fecha.
  raiz.addEventListener('click', (ev) => {
    const meu = ev.target.closest('.menu summary')?.parentElement;
    raiz.querySelectorAll('.menu[open]').forEach((m) => m !== meu && (m.open = false));
  });

  // ---- formulário ----
  ao(raiz, 'submit', '#form-disc', (form, ev) => {
    ev.preventDefault();
    salvarFormulario(form);
  });
  ao(raiz, 'input', '#form-disc', (form, ev) => {
    const el = ev.target;
    if (el.id === 'cor-outra') {
      const radio = form.querySelector('#cor-outra-radio');
      radio.value = el.value;
      radio.checked = true;
      atualizarPrevia(raiz);
    } else if (el.name === 'cor') atualizarPrevia(raiz);
    else if (el.name === 'icone') {
      rotulo = { icone: el.value, imagem: null }; // escolher um ícone substitui a imagem
      atualizarPrevia(raiz);
    } else if (['modo', 'quantidade', 'meses', 'unidade', 'dias_por_semana'].includes(el.name)) atualizarModo(raiz);
  });
  ao(raiz, 'change', '#arquivo-rotulo', async (campo) => {
    const arquivo = campo.files[0];
    campo.value = '';
    if (!arquivo) return;
    try {
      rotulo.imagem = await prepararImagem(arquivo);
      atualizarPrevia(raiz);
    } catch (err) {
      toast(err.message || 'Não foi possível ler a imagem.', 'erro');
    }
  });
  ao(raiz, 'click', '[data-acao="remover-imagem"]', () => {
    rotulo.imagem = null;
    atualizarPrevia(raiz);
  });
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
    .map((a) => alerta(esc(a)))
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
  versaoForm++;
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
