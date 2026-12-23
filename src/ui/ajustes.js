// Aba "Ajustes": menu lateral de seções; as alterações ficam num rascunho até "Salvar alterações".
import { store, gerarCronograma, hojeInfo } from './store.js';
import { esc, confirmar, toast, tocarAlerta, prepararAudio, notificar, pedirPermissaoNotificacao } from './dom.js';
import { pintar, ao } from './pintar.js';
import { icone } from './icones.js';
import { topoPagina, alerta } from './componentes.js';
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
const VERSAO_APP = '2.0.0'; // igual à do package.json

let secao = 'geral';
let rascunho = null; // { config, prefs, tema }
let origem = null; // estado de onde o rascunho saiu (trocar de cronograma ou importar descarta o rascunho)
let mensagens = '';

const copiar = (o) => JSON.parse(JSON.stringify(o));
function novoRascunho() {
  const e = store.estado;
  return { config: copiar(e.config), prefs: copiar(e.prefs), tema: e.tema };
}
function sujo() {
  return rascunho && JSON.stringify(rascunho) !== JSON.stringify(novoRascunho());
}

export function renderAjustes(raiz) {
  if (origem !== store.estado || !sujo()) rascunho = novoRascunho();
  origem = store.estado;
  const [, titulo] = SECOES.find((s) => s[0] === secao);
  const semRodape = ['dados', 'sobre'].includes(secao);

  pintar(
    raiz,
    `${topoPagina('Ajustes', 'Deixe o app do seu jeito.')}
    <div class="ajustes">
      <nav class="ajustes-menu" aria-label="Seções dos ajustes">
        ${SECOES.map(([id, rot, ic]) => `<button class="${id === secao ? 'ativo' : ''}" data-secao="${id}" ${id === secao ? 'aria-current="true"' : ''}>${icone(ic, { tamanho: 20 })}<span>${rot}</span></button>`).join('')}
      </nav>
      <section class="card" data-chave="secao-${secao}">
        <header class="topo-card">
          <div><h2>${titulo}</h2><p>${subtitulo(secao)}</p></div>
          ${
            semRodape
              ? ''
              : `<div class="acoes-linha">
                  <button class="btn" data-acao="restaurar">Restaurar padrões</button>
                  <button class="btn primario" data-acao="salvar" ${sujo() ? '' : 'disabled'}>Salvar alterações</button>
                </div>`
          }
        </header>
        <div aria-live="polite">${mensagens}</div>
        ${corpo(secao)}
      </section>
    </div>`,
  );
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
  return `<div class="ajuste">
    <div class="ajuste-titulo"><h3>${icone(ic, { tamanho: 20 })} ${titulo}</h3>${desc ? `<p>${desc}</p>` : ''}</div>
    <div>${conteudo}</div>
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
          interruptor('prefs.mostrarProgressoDia', p.mostrarProgressoDia, 'Mostrar progresso do dia', 'Porcentagem no plano de hoje.') +
            interruptor('prefs.mostrarProgressoSemanal', p.mostrarProgressoSemanal, 'Mostrar progresso semanal', 'Horas estudadas em cada dia, no topo da aba Hoje.') +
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
          `Permissão de notificação: <span class="selo ${perm === 'granted' ? 'ok' : perm === 'denied' ? 'perigo' : ''}">${textoPerm}</span>`,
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
          `Use 0 para folga: nenhuma disciplina é alocada nesse dia. Total: <strong id="total-semana">${total}h</strong> por semana.`,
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
         <p class="sutil pequeno">Atalhos: Ctrl+1 a Ctrl+6 trocam de aba, Ctrl+vírgula abre os Ajustes e Esc sai do modo foco.</p>`,
      );
  }
  return '';
}

// ---------- eventos ----------
function definir(caminho, valor) {
  const partes = caminho.split('.');
  let alvo = rascunho;
  for (const p of partes.slice(0, -1)) alvo = alvo[p];
  alvo[partes.at(-1)] = valor;
}

export function ligarAjustes(raiz) {
  const redesenhar = () => renderAjustes(raiz);

  ao(raiz, 'click', '[data-secao]', (b) => {
    secao = b.dataset.secao;
    mensagens = '';
    redesenhar();
  });

  ao(raiz, 'input', '[data-campo]', (el) => {
    let v;
    if (el.type === 'checkbox') v = el.checked;
    else if (el.type === 'number' || el.dataset.tipo === 'numero') v = Number(String(el.value).replace(',', '.')) || 0;
    else v = el.value;
    definir(el.dataset.campo, v);
    if (el.dataset.campo === 'tema') aplicarTema(rascunho.tema); // pré-visualiza
    // Só o que depende do rascunho muda; os campos não são redesenhados enquanto se digita.
    const total = raiz.querySelector('#total-semana');
    if (total) total.textContent = `${rascunho.config.horasPorDia.reduce((a, b) => a + Number(b), 0)}h`;
    const salvar = raiz.querySelector('[data-acao="salvar"]');
    if (salvar) salvar.disabled = !sujo();
  });

  ao(raiz, 'change', '#importar', async (campo) => {
    const arquivo = campo.files[0];
    campo.value = '';
    if (!arquivo) return;
    try {
      const novo = importarJSON(await arquivo.text());
      const ok = await confirmar(
        `Importar ${novo.disciplinas.length} disciplina(s) e ${novo.sessoes.length} sessão(ões)? Os dados atuais serão substituídos.`,
        { titulo: 'Importar dados', ok: 'Importar', perigo: true },
      );
      if (!ok) return;
      store.substituir(novo);
      toast('Dados importados.', 'sucesso');
    } catch (err) {
      toast(err.message, 'erro');
    }
  });

  const acoes = {
    salvar: () => salvar(raiz),
    restaurar: () => {
      restaurarPadroes();
      mensagens = '';
      redesenhar();
      toast('Padrões restaurados nesta seção. Clique em “Salvar alterações” para aplicar.');
    },
    'testar-som': () => {
      prepararAudio();
      tocarAlerta();
    },
    'testar-notif': async () => {
      const p = await pedirPermissaoNotificacao();
      if (p === 'granted') notificar('Rotina de Estudos', 'As notificações estão funcionando. 🍅');
      else toast(p === 'denied' ? 'As notificações estão bloqueadas.' : 'Notificações indisponíveis.', 'erro');
      redesenhar();
    },
    exportar: () => baixarArquivo(`rotina-estudos-${hojeInfo().hoje}.json`, exportarJSON(store.estado), 'application/json'),
    csv: () => {
      const e = store.estado;
      const nomes = new Map(e.disciplinas.map((d) => [d.id, d.nome]));
      const ord = [...e.sessoes].sort((a, b) => (b.inicio || b.data).localeCompare(a.inicio || a.data));
      baixarArquivo(`sessoes-${hojeInfo().hoje}.csv`, '\ufeff' + sessoesParaCSV(ord, nomes), 'text/csv;charset=utf-8');
    },
    pasta: () => window.desktop.abrirPastaDados(),
    zerar: async () => {
      const ok = await confirmar('Apagar TODAS as disciplinas, sessões e configurações? Isso não pode ser desfeito (exporte um backup antes).', {
        titulo: 'Apagar tudo',
        ok: 'Apagar tudo',
        perigo: true,
      });
      if (!ok) return;
      store.substituir(estadoInicial());
      toast('Dados apagados.');
    },
  };
  ao(raiz, 'click', '[data-acao]', (b) => acoes[b.dataset.acao]?.());
}

function restaurarPadroes() {
  const cp = configPadrao();
  const { config } = rascunho;
  if (secao === 'geral') rascunho.prefs = prefsPadrao();
  else if (secao === 'notificacoes') Object.assign(config.pomodoro, { som: cp.pomodoro.som, notificacao: cp.pomodoro.notificacao });
  else if (secao === 'pomodoro') {
    const { som, notificacao } = config.pomodoro;
    config.pomodoro = { ...cp.pomodoro, som, notificacao };
  } else if (secao === 'rotina') {
    const { horasPorDia, granularidadeMin, minimoMin, horarioInicio } = cp;
    Object.assign(config, { horasPorDia, granularidadeMin, minimoMin, horarioInicio });
  } else if (secao === 'aparencia') {
    rascunho.tema = 'auto';
    aplicarTema('auto');
  }
}

async function salvar(raiz) {
  const e = store.estado;
  const nova = rascunho.config;
  const v = validarConfig(nova);
  mensagens = [...v.erros.map((m) => alerta(esc(m), { ic: 'alertaCirculo', classe: 'erro' })), ...v.avisos.map((m) => alerta(esc(m)))].join('');
  if (!v.ok) return renderAjustes(raiz);
  const folgasMudaram = e.config.horasPorDia.some((h, i) => h > 0 !== nova.horasPorDia[i] > 0);
  const pediuNotificacao = nova.pomodoro.notificacao && !e.config.pomodoro.notificacao;
  const pomodoroMudou = JSON.stringify(e.config.pomodoro) !== JSON.stringify(nova.pomodoro);
  const { prefs, tema } = rascunho;
  rascunho = null; // o rascunho virou o estado salvo
  store.atualizar((s) => {
    s.config = copiar(nova);
    s.prefs = normalizarPrefs(prefs);
    s.tema = tema;
    if (pomodoroMudou && s.timer.status === 'parado') s.timer = { ...timerInicial(s.timer.disciplinaId), ciclos: s.timer.ciclos };
  });
  if (pediuNotificacao) pedirPermissaoNotificacao();
  toast('Alterações salvas.', 'sucesso');
  if (folgasMudaram && store.estado.cronograma) {
    const ok = await confirmar('Os dias de folga mudaram. Regenerar o cronograma da semana?', { ok: 'Regenerar', cancelar: 'Depois' });
    if (ok) gerarCronograma(store.estado.cronograma.semente);
  }
}

let temaAplicado = null;
export function aplicarTema(t = store.estado?.tema ?? 'auto') {
  if (t === temaAplicado) return;
  temaAplicado = t;
  if (t === 'auto') document.documentElement.removeAttribute('data-tema');
  else document.documentElement.setAttribute('data-tema', t);
  // App desktop: botões nativos da janela acompanham o tema.
  if (window.desktop) {
    const css = getComputedStyle(document.documentElement); // a faixa do topo usa a cor do fundo
    window.desktop.definirBarra(css.getPropertyValue('--fundo').trim(), css.getPropertyValue('--texto').trim());
  }
}
window.matchMedia?.('(prefers-color-scheme: dark)').addEventListener('change', () => {
  const t = temaAplicado;
  temaAplicado = null; // o tema automático mudou de cara: reaplica na barra da janela
  if (t) aplicarTema(t);
});
// Ao sair dos Ajustes sem salvar, desfaz a pré-visualização do tema.
window.addEventListener('hashchange', () => {
  if (location.hash === '#ajustes') return;
  mensagens = '';
  aplicarTema();
});
