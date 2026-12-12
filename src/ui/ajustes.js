// Aba "Ajustes": menu lateral de seções; as alterações ficam num rascunho até "Salvar alterações".
import { store, gerarCronograma, hojeInfo } from './store.js';
import { esc, confirmar, toast, tocarAlerta, prepararAudio, notificar, pedirPermissaoNotificacao } from './dom.js';
import { icone } from './icones.js';
import { NOMES_DIAS } from '../logic/datas.js';
import { validarConfig } from '../logic/validacao.js';
import { estadoInicial, configPadrao, prefsPadrao, normalizarPrefs } from '../logic/estado.js';
import { timerInicial } from '../logic/timer.js';
import { baixarArquivo, exportarJSON, importarJSON } from '../storage.js';
import { sessoesParaCSV } from '../logic/sessoes.js';

const SECOES = [
  ['geral', 'Geral', 'engrenagem'],
  ['notificacoes', 'Notificações', 'sino'],
  ['pomodoro', 'Pomodoro', 'timer'],
  ['rotina', 'Rotina e metas', 'alvo'],
  ['aparencia', 'Aparência', 'paleta'],
  ['dados', 'Dados e backup', 'banco'],
  ['sobre', 'Sobre', 'info'],
];
const VERSAO_APP = '1.1.0';

let secao = 'geral';
let rascunho = null; // { config, prefs, tema }

const copiar = (o) => JSON.parse(JSON.stringify(o));
function novoRascunho() {
  const e = store.estado;
  return { config: copiar(e.config), prefs: copiar(e.prefs), tema: e.tema };
}
function sujo() {
  return rascunho && JSON.stringify(rascunho) !== JSON.stringify(novoRascunho());
}

export function renderAjustes(raiz) {
  if (!rascunho || !sujo()) rascunho = novoRascunho();
  const [, titulo, ic] = SECOES.find((s) => s[0] === secao);
  const semRodape = ['dados', 'sobre'].includes(secao);

  raiz.innerHTML = `
    <div class="ajustes">
      <aside class="card ajustes-menu">
        <h2>Ajustes</h2>
        <p class="sutil">Personalize sua experiência de estudos.</p>
        <nav>
          ${SECOES.map(
            ([id, rot, i]) =>
              `<button class="${id === secao ? 'ativo' : ''}" data-secao="${id}">${icone(i, { tamanho: 20 })}<span>${rot}</span>${icone('chevron', { tamanho: 16, classe: 'seta-menu' })}</button>`,
          ).join('')}
        </nav>
        ${ilustracao()}
      </aside>

      <section class="card ajustes-conteudo">
        <header class="ajustes-cabecalho">
          <div class="card-icone">${icone(ic, { tamanho: 24 })}</div>
          <div class="card-titulos"><h2>${titulo}</h2><p>${subtitulo(secao)}</p></div>
          ${
            semRodape
              ? ''
              : `<div class="ajustes-botoes">
                  <button class="btn" data-acao="restaurar">${icone('restaurar', { tamanho: 18 })} Restaurar padrões</button>
                  <button class="btn primario" data-acao="salvar" ${sujo() ? '' : 'disabled'}>${icone('check', { tamanho: 18 })} Salvar alterações</button>
                </div>`
          }
        </header>
        <div id="msgs-ajustes"></div>
        <div class="ajustes-corpo">${corpo(secao)}</div>
      </section>
    </div>`;

  ligar(raiz);
}

function subtitulo(s) {
  return {
    geral: 'Seu perfil, metas exibidas e comportamento ao abrir o app.',
    notificacoes: 'Como você é avisado ao terminar focos e pausas.',
    pomodoro: 'Duração das sessões de foco e das pausas.',
    rotina: 'Horas disponíveis por dia e regras de distribuição do tempo.',
    aparencia: 'Tema de cores do aplicativo.',
    dados: 'Backup, exportação e limpeza dos seus dados.',
    sobre: 'Informações sobre o aplicativo.',
  }[s];
}

// ---------- blocos reutilizáveis ----------
function bloco(ic, titulo, desc, conteudo) {
  return `<div class="bloco-ajuste">
    <div class="bloco-cabecalho">${icone(ic, { tamanho: 22 })}<div><h3>${titulo}</h3>${desc ? `<p>${desc}</p>` : ''}</div></div>
    <div class="bloco-corpo">${conteudo}</div>
  </div>`;
}
function interruptor(campo, valor, titulo, desc) {
  return `<label class="linha-interruptor">
    <div><strong>${titulo}</strong>${desc ? `<span>${desc}</span>` : ''}</div>
    <input type="checkbox" class="interruptor" data-campo="${campo}" ${valor ? 'checked' : ''} />
  </label>`;
}
function numero(campo, valor, rotulo, { min = 0, max = 999, step = 1, sufixo = '' } = {}) {
  return `<label class="campo">${rotulo}
    <div class="entrada-sufixo"><input type="number" data-campo="${campo}" min="${min}" max="${max}" step="${step}" value="${valor}" />${sufixo ? `<span>${sufixo}</span>` : ''}</div>
  </label>`;
}
function selecao(campo, valor, rotulo, opcoes) {
  return `<label class="campo">${rotulo}
    <select data-campo="${campo}" data-tipo="numero">${opcoes.map(([v, r]) => `<option value="${v}" ${v === valor ? 'selected' : ''}>${r}</option>`).join('')}</select>
  </label>`;
}

function corpo(s) {
  const { config: c, prefs: p, tema } = rascunho;
  const pc = c.pomodoro;
  switch (s) {
    case 'geral':
      return [
        bloco(
          'usuario',
          'Perfil',
          'Usado na saudação da aba Hoje.',
          `<label class="campo">Seu nome<input type="text" data-campo="prefs.nome" maxlength="40" placeholder="Como quer ser chamado(a)?" value="${esc(p.nome)}" /></label>`,
        ),
        bloco(
          'alvo',
          'Metas na aba Hoje',
          'Escolha quais indicadores de progresso aparecem no painel.',
          interruptor('prefs.mostrarProgressoDia', p.mostrarProgressoDia, 'Mostrar progresso do dia', 'Porcentagem no card “Plano de hoje”.') +
            interruptor('prefs.mostrarProgressoSemanal', p.mostrarProgressoSemanal, 'Mostrar progresso semanal', 'Card com as horas estudadas na semana.') +
            interruptor('prefs.sugerirProxima', p.sugerirProxima, 'Sugerir a próxima matéria', 'Sorteia uma matéria pendente do dia para você não estudar sempre na mesma ordem.'),
        ),
        bloco(
          'calendario',
          'Inicialização',
          '',
          interruptor('prefs.abrirEmHoje', p.abrirEmHoje, 'Abrir o app na aba Hoje', 'Se desligado, o app reabre na última aba usada.'),
        ),
      ].join('');
    case 'notificacoes': {
      const perm = 'Notification' in window ? Notification.permission : 'indisponivel';
      const textoPerm = { granted: 'Permitidas', denied: 'Bloqueadas', default: 'Ainda não solicitadas', indisponivel: 'Indisponíveis' }[perm];
      return [
        bloco(
          'sino',
          'Avisos do Pomodoro',
          'Disparados quando um foco ou uma pausa termina.',
          interruptor('config.pomodoro.som', pc.som, 'Aviso sonoro', 'Toca um alerta curto.') +
            interruptor('config.pomodoro.notificacao', pc.notificacao, 'Notificação do sistema', 'Aparece mesmo com o app minimizado.'),
        ),
        bloco(
          'info',
          'Testar',
          `Permissão de notificação: <span class="selo-status ${perm === 'granted' ? 'ok' : perm === 'denied' ? 'perigo' : 'neutro'}">${textoPerm}</span>`,
          `<div class="acoes-linha">
            <button class="btn" data-acao="testar-som">${icone('play', { tamanho: 16 })} Testar som</button>
            <button class="btn" data-acao="testar-notif">${icone('sino', { tamanho: 16 })} Testar notificação</button>
          </div>`,
        ),
      ].join('');
    }
    case 'pomodoro':
      return bloco(
        'timer',
        'Durações',
        'As alterações valem a partir da próxima fase.',
        `<div class="grade-campos">
          ${numero('config.pomodoro.foco', pc.foco, 'Foco', { min: 1, max: 180, sufixo: 'min' })}
          ${numero('config.pomodoro.pausaCurta', pc.pausaCurta, 'Pausa curta', { min: 1, max: 60, sufixo: 'min' })}
          ${numero('config.pomodoro.pausaLonga', pc.pausaLonga, 'Pausa longa', { min: 1, max: 120, sufixo: 'min' })}
          ${numero('config.pomodoro.ciclosAtePausaLonga', pc.ciclosAtePausaLonga, 'Pausa longa a cada', { min: 1, max: 12, sufixo: 'ciclos' })}
        </div>`,
      );
    case 'rotina': {
      const total = c.horasPorDia.reduce((a, b) => a + Number(b), 0);
      return [
        bloco(
          'calendario',
          'Horas disponíveis por dia',
          `Use 0 para folga — nenhuma disciplina é alocada nesse dia. Total: <strong id="total-semana">${total}h</strong> por semana.`,
          `<div class="dias-horas">${NOMES_DIAS.map((n, i) => numero(`config.horasPorDia.${i}`, c.horasPorDia[i], n, { min: 0, max: 24, step: 0.25, sufixo: 'h' })).join('')}</div>`,
        ),
        bloco(
          'alvo',
          'Distribuição do tempo',
          '',
          `<div class="grade-campos">
            ${selecao('config.granularidadeMin', c.granularidadeMin, 'Granularidade (bloco mínimo)', [15, 20, 25, 30, 45, 60].map((g) => [g, `${g} min`]))}
            ${selecao('config.minimoMin', c.minimoMin, 'Mínimo por disciplina no dia', [0, 15, 30, 45, 60, 90].map((m) => [m, m ? `${m} min` : 'Sem mínimo']))}
            <label class="campo">Horário de início dos estudos
              <input type="time" data-campo="config.horarioInicio" value="${esc(c.horarioInicio || '')}" />
              <small class="sutil">Sugere horários no plano de hoje. Vazio = não mostrar.</small>
            </label>
          </div>`,
        ),
      ].join('');
    }
    case 'aparencia':
      return bloco(
        'paleta',
        'Tema',
        'O modo automático acompanha o tema do sistema.',
        `<div class="opcoes-tema">
          ${[
            ['auto', 'Automático', 'brilho'],
            ['claro', 'Claro', 'sol'],
            ['escuro', 'Escuro', 'lua'],
          ]
            .map(
              ([v, r, i]) => `<label class="opcao-tema tema-${v}">
                <input type="radio" name="tema" data-campo="tema" value="${v}" ${tema === v ? 'checked' : ''} />
                <span class="previa"><span></span><span></span><span></span></span>
                <span class="rotulo">${icone(i, { tamanho: 18 })} ${r}</span>
              </label>`,
            )
            .join('')}
        </div>`,
      );
    case 'dados': {
      const e = store.estado;
      return [
        bloco(
          'baixar',
          'Backup',
          `Seus dados: ${e.disciplinas.length} disciplina(s) e ${e.sessoes.length} sessão(ões). Exporte para guardar uma cópia ou levar para outro computador.`,
          `<div class="acoes-linha">
            <button class="btn" data-acao="exportar">${icone('baixar', { tamanho: 16 })} Exportar JSON</button>
            <label class="btn">${icone('enviar', { tamanho: 16 })} Importar JSON<input type="file" accept=".json,application/json" id="importar" hidden /></label>
            <button class="btn" data-acao="csv" ${e.sessoes.length ? '' : 'disabled'}>${icone('lista', { tamanho: 16 })} Sessões em CSV</button>
            ${window.desktop ? `<button class="btn" data-acao="pasta">${icone('pasta', { tamanho: 16 })} Abrir pasta de dados</button>` : ''}
          </div>`,
        ),
        bloco(
          'alertaCirculo',
          'Zona de perigo',
          'Apaga todas as disciplinas, sessões e configurações. Não pode ser desfeito.',
          `<button class="btn perigo" data-acao="zerar">${icone('lixeira', { tamanho: 16 })} Apagar todos os dados</button>`,
        ),
      ].join('');
    }
    case 'sobre':
      return bloco(
        'capelo',
        'Rotina de Estudos',
        `Versão ${VERSAO_APP}`,
        `<p>Organizador semanal de estudos: distribui as disciplinas pela semana conforme os pesos, calcula as horas de cada dia e acompanha seu tempo com Pomodoro.</p>
         <p class="sutil">${window.desktop ? 'Os dados ficam na pasta do aplicativo no seu computador (use “Abrir pasta de dados” em Dados e backup).' : 'Os dados ficam salvos neste navegador.'} Nada é enviado para a internet.</p>
         <p class="sutil pequeno">Atalhos: Ctrl+1…5 trocam de aba · Ctrl+, abre os Ajustes · Esc sai do modo foco.</p>`,
      );
  }
  return '';
}

function ilustracao() {
  return `<svg class="ilustracao" viewBox="0 0 220 130" aria-hidden="true">
    <ellipse cx="110" cy="118" rx="95" ry="8" fill="var(--trilha)" />
    <rect x="30" y="92" width="100" height="18" rx="3" fill="#2f6bf0" />
    <rect x="30" y="92" width="100" height="4" fill="#7fb2ff" opacity=".6" />
    <rect x="38" y="74" width="88" height="18" rx="3" fill="#e8590c" />
    <rect x="38" y="74" width="88" height="4" fill="#ffb37a" opacity=".6" />
    <rect x="34" y="56" width="92" height="18" rx="3" fill="#2f9e44" />
    <rect x="34" y="56" width="92" height="4" fill="#8ce99a" opacity=".6" />
    <rect x="112" y="56" width="5" height="54" fill="#fff" opacity=".18" />
    <path d="M150 70h36v30a14 14 0 0 1-14 14h-8a14 14 0 0 1-14-14V70Z" fill="var(--superficie-2)" stroke="var(--sutil)" stroke-width="2" />
    <path d="M186 78h5a8 8 0 0 1 0 16h-5" fill="none" stroke="var(--sutil)" stroke-width="2" />
    <path d="M160 60c0-6 5-6 5-12M172 60c0-6 5-6 5-12" fill="none" stroke="var(--acento-2)" stroke-width="2" stroke-linecap="round" opacity=".7" />
    <path d="M70 40l6-14 6 14 14 6-14 6-6 14-6-14-14-6Z" fill="#f59f00" opacity=".85" transform="scale(.6) translate(150 -10)" />
  </svg>`;
}

// ---------- eventos ----------
function definir(caminho, valor) {
  const partes = caminho.split('.');
  let alvo = rascunho;
  for (const p of partes.slice(0, -1)) alvo = alvo[p];
  alvo[partes.at(-1)] = valor;
}

function ligar(raiz) {
  raiz.querySelectorAll('[data-secao]').forEach((b) =>
    b.addEventListener('click', () => {
      secao = b.dataset.secao;
      renderAjustes(raiz);
    }),
  );

  const botaoSalvar = raiz.querySelector('[data-acao="salvar"]');
  raiz.querySelectorAll('[data-campo]').forEach((el) => {
    const evento = el.type === 'checkbox' || el.type === 'radio' || el.tagName === 'SELECT' ? 'change' : 'input';
    el.addEventListener(evento, () => {
      let v;
      if (el.type === 'checkbox') v = el.checked;
      else if (el.type === 'number' || el.dataset.tipo === 'numero') v = Number(String(el.value).replace(',', '.')) || 0;
      else v = el.value;
      definir(el.dataset.campo, v);
      if (el.dataset.campo === 'tema') aplicarTema(rascunho.tema); // pré-visualiza
      const total = raiz.querySelector('#total-semana');
      if (total) total.textContent = `${rascunho.config.horasPorDia.reduce((a, b) => a + Number(b), 0)}h`;
      if (botaoSalvar) botaoSalvar.disabled = !sujo();
    });
  });

  botaoSalvar?.addEventListener('click', () => salvar(raiz));

  raiz.querySelector('[data-acao="restaurar"]')?.addEventListener('click', () => {
    const cp = configPadrao();
    if (secao === 'geral') rascunho.prefs = prefsPadrao();
    else if (secao === 'notificacoes') Object.assign(rascunho.config.pomodoro, { som: cp.pomodoro.som, notificacao: cp.pomodoro.notificacao });
    else if (secao === 'pomodoro') {
      const { som, notificacao } = rascunho.config.pomodoro;
      rascunho.config.pomodoro = { ...cp.pomodoro, som, notificacao };
    } else if (secao === 'rotina') Object.assign(rascunho.config, { horasPorDia: cp.horasPorDia, granularidadeMin: cp.granularidadeMin, minimoMin: cp.minimoMin, horarioInicio: cp.horarioInicio });
    else if (secao === 'aparencia') {
      rascunho.tema = 'auto';
      aplicarTema('auto');
    }
    renderAjustes(raiz);
    toast('Padrões restaurados nesta seção. Clique em “Salvar alterações” para aplicar.');
  });

  raiz.querySelector('[data-acao="testar-som"]')?.addEventListener('click', () => {
    prepararAudio();
    tocarAlerta();
  });
  raiz.querySelector('[data-acao="testar-notif"]')?.addEventListener('click', async () => {
    const p = await pedirPermissaoNotificacao();
    if (p === 'granted') notificar('Rotina de Estudos', 'As notificações estão funcionando. 🍅');
    else toast(p === 'denied' ? 'As notificações estão bloqueadas.' : 'Notificações indisponíveis.', 'erro');
    renderAjustes(raiz);
  });

  raiz.querySelector('[data-acao="exportar"]')?.addEventListener('click', () => {
    baixarArquivo(`rotina-estudos-${hojeInfo().hoje}.json`, exportarJSON(store.estado), 'application/json');
  });
  raiz.querySelector('[data-acao="csv"]')?.addEventListener('click', () => {
    const e = store.estado;
    const nomes = new Map(e.disciplinas.map((d) => [d.id, d.nome]));
    const ord = [...e.sessoes].sort((a, b) => (b.inicio || b.data).localeCompare(a.inicio || a.data));
    baixarArquivo(`sessoes-${hojeInfo().hoje}.csv`, '﻿' + sessoesParaCSV(ord, nomes), 'text/csv;charset=utf-8');
  });
  raiz.querySelector('#importar')?.addEventListener('change', async (ev) => {
    const arquivo = ev.target.files[0];
    ev.target.value = '';
    if (!arquivo) return;
    try {
      const novo = importarJSON(await arquivo.text());
      const ok = await confirmar(
        `Importar ${novo.disciplinas.length} disciplina(s) e ${novo.sessoes.length} sessão(ões)? Os dados atuais serão substituídos.`,
        { ok: 'Importar', perigo: true },
      );
      if (!ok) return;
      rascunho = null;
      store.substituir(novo);
      aplicarTema();
      toast('Dados importados.', 'sucesso');
    } catch (err) {
      toast(err.message, 'erro');
    }
  });
  raiz.querySelector('[data-acao="pasta"]')?.addEventListener('click', () => window.desktop.abrirPastaDados());
  raiz.querySelector('[data-acao="zerar"]')?.addEventListener('click', async () => {
    const ok = await confirmar('Apagar TODAS as disciplinas, sessões e configurações? Isso não pode ser desfeito (exporte um backup antes).', {
      titulo: 'Apagar tudo',
      ok: 'Apagar tudo',
      perigo: true,
    });
    if (!ok) return;
    rascunho = null;
    store.substituir(estadoInicial());
    aplicarTema();
    toast('Dados apagados.');
  });
}

async function salvar(raiz) {
  const e = store.estado;
  const nova = rascunho.config;
  const v = validarConfig(nova);
  const msgs = raiz.querySelector('#msgs-ajustes');
  msgs.innerHTML = [
    ...v.erros.map((m) => `<div class="alerta erro">${icone('alertaCirculo', { tamanho: 16 })}<span>${esc(m)}</span></div>`),
    ...v.avisos.map((m) => `<div class="alerta">${icone('alerta', { tamanho: 16 })}<span>${esc(m)}</span></div>`),
  ].join('');
  if (!v.ok) return;
  const folgasMudaram = e.config.horasPorDia.some((h, i) => h > 0 !== nova.horasPorDia[i] > 0);
  const pomodoroMudou = JSON.stringify(e.config.pomodoro) !== JSON.stringify(nova.pomodoro);
  const { prefs, tema } = rascunho;
  store.atualizar((s) => {
    s.config = copiar(nova);
    s.prefs = normalizarPrefs(prefs);
    s.tema = tema;
    if (pomodoroMudou && s.timer.status === 'parado') s.timer = { ...timerInicial(s.timer.disciplinaId), ciclos: s.timer.ciclos };
  });
  rascunho = null;
  aplicarTema();
  if (nova.pomodoro.notificacao && !e.config.pomodoro.notificacao) pedirPermissaoNotificacao();
  toast('Alterações salvas.', 'sucesso');
  if (folgasMudaram && store.estado.cronograma) {
    const ok = await confirmar('Os dias de folga mudaram. Regenerar o cronograma da semana?', { ok: 'Regenerar', cancelar: 'Depois' });
    if (ok) gerarCronograma(store.estado.cronograma.semente);
  }
}

export function aplicarTema(t = store.estado?.tema ?? 'auto') {
  if (t === 'auto') document.documentElement.removeAttribute('data-tema');
  else document.documentElement.setAttribute('data-tema', t);
  // App desktop: botões nativos da janela acompanham o tema.
  if (window.desktop) {
    const css = getComputedStyle(document.documentElement);
    window.desktop.definirBarra(css.getPropertyValue('--fundo').trim(), css.getPropertyValue('--texto').trim());
  }
}
window.matchMedia?.('(prefers-color-scheme: dark)').addEventListener('change', () => aplicarTema(rascunho?.tema));
// Ao sair dos Ajustes sem salvar, desfaz a pré-visualização do tema.
window.addEventListener('hashchange', () => {
  if (location.hash !== '#ajustes') aplicarTema();
});
