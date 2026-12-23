// Ponto de entrada: navegação por abas (hash) e laço do timer.
import { store } from './ui/store.js';
import { renderHoje, ligarHoje } from './ui/hoje.js';
import { renderDisciplinas, ligarDisciplinas } from './ui/disciplinas.js';
import { renderPomodoro, ligarPomodoro } from './ui/pomodoro.js';
import { renderHistorico, ligarHistorico } from './ui/historico.js';
import { renderAjustes, ligarAjustes, aplicarTema } from './ui/ajustes.js';
import { renderCronogramas, ligarCronogramas } from './ui/cronogramas.js';
import { configurarControle, tick } from './ui/pomodoroControle.js';
import { atualizarRelogio } from './ui/relogio.js';
import { anel } from './ui/componentes.js';
import { icone } from './ui/icones.js';
import { cronogramaAtivo } from './storage.js';

// Cada aba: `render` desenha (quantas vezes for preciso) e `ligar` registra os eventos (uma vez).
const ABAS = {
  hoje: { rotulo: 'Hoje', ic: 'calendario', render: renderHoje, ligar: ligarHoje },
  disciplinas: { rotulo: 'Disciplinas', ic: 'camadas', render: renderDisciplinas, ligar: ligarDisciplinas },
  pomodoro: { rotulo: 'Pomodoro', ic: 'timer', render: renderPomodoro, ligar: ligarPomodoro },
  historico: { rotulo: 'Histórico', ic: 'grafico', render: renderHistorico, ligar: ligarHistorico },
  ajustes: { rotulo: 'Ajustes', ic: 'engrenagem', render: renderAjustes, ligar: ligarAjustes },
  cronogramas: {
    rotulo: 'Cronogramas',
    ic: 'pasta',
    render: renderCronogramas,
    ligar: (raiz) => ligarCronogramas(raiz, { aoEscolher: () => (location.hash = '#hoje') }),
  },
};
const IDS = Object.keys(ABAS);
const CHAVE_ABA = 'rotina-estudos:ultima-aba';
const conteudo = document.getElementById('conteudo');
const menu = document.getElementById('abas');

menu.innerHTML = IDS.map(
  (id, i) => `<a href="#${id}" data-aba="${id}" title="${ABAS[id].rotulo} (Ctrl+${i + 1})">${icone(ABAS[id].ic, { tamanho: 20 })}<span>${ABAS[id].rotulo}</span></a>`,
).join('');
document.getElementById('mini-desenho').innerHTML = anel({ id: 'mini-anel', espessura: 12 });

// No app desktop (Electron) o topo da página faz o papel de barra de título.
if (window.desktop) document.documentElement.classList.add('desktop');

// Ctrl+1…6 trocam de aba; Ctrl+, abre os Ajustes.
document.addEventListener('keydown', (ev) => {
  if (!(ev.ctrlKey || ev.metaKey) || ev.altKey) return;
  const aba = ev.key === ',' ? 'ajustes' : /^[1-6]$/.test(ev.key) ? IDS[Number(ev.key) - 1] : null;
  if (!aba) return;
  ev.preventDefault();
  if (iniciado) location.hash = `#${aba}`;
});

function abaAtual() {
  const h = location.hash.slice(1);
  return ABAS[h] ? h : 'hoje';
}

function mostrarNomeCronograma() {
  const el = document.getElementById('nome-cronograma');
  const c = cronogramaAtivo();
  el.textContent = c ? c.nome : '';
  el.hidden = !c;
}
document.addEventListener('cronograma-renomeado', mostrarNomeCronograma);

// ---------- telas ----------
let montada = null; // aba que está na página
let vista = null; // elemento dela

function renderizar() {
  if (!store.estado) return;
  const aba = abaAtual();
  if (aba === montada) return ABAS[aba].render(vista);

  vista = document.createElement('div');
  vista.className = 'vista';
  ABAS[aba].render(vista);
  ABAS[aba].ligar(vista);
  conteudo.replaceChildren(vista);
  montada = aba;
  window.scrollTo(0, 0);
  mostrarNomeCronograma();
  menu.style.setProperty('--aba', IDS.indexOf(aba));
  for (const a of menu.children) {
    if (a.dataset.aba === aba) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  }
}

// Ao entrar: pede para escolher o cronograma antes de abrir o app.
let iniciado = false;
document.documentElement.classList.add('escolhendo');
const entrada = document.createElement('div');
entrada.className = 'vista entrada';
renderCronogramas(entrada, { inicial: true });
ligarCronogramas(entrada, { inicial: true, aoEscolher: iniciar });
conteudo.replaceChildren(entrada);

function iniciar() {
  if (iniciado) return;
  iniciado = true;
  document.documentElement.classList.remove('escolhendo');
  if (!location.hash && store.estado.prefs?.abrirEmHoje === false) {
    try {
      const ult = localStorage.getItem(CHAVE_ABA);
      if (ult && ult !== 'hoje' && ult !== 'cronogramas') location.hash = '#' + ult;
    } catch {}
  } else if (location.hash === '#cronogramas') location.hash = '#hoje';

  window.addEventListener('hashchange', () => {
    renderizar();
    try {
      localStorage.setItem(CHAVE_ABA, abaAtual());
    } catch {}
  });
  store.ouvir(aplicarTema);
  store.ouvir(renderizar);
  store.ouvir(atualizarRelogio);
  configurarControle({ obterAba: abaAtual, atualizarRelogio });

  aplicarTema();
  tick(); // recupera fases que terminaram enquanto o app estava fechado
  renderizar();

  // O timer é calculado pelo horário de início; o intervalo só atualiza a tela e detecta o fim das fases.
  setInterval(tick, 250);
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && tick());

  // A cada minuto: anda o marcador "agora" em Hoje e, na virada do dia, atualiza as outras telas.
  let diaAtual = new Date().toDateString();
  setInterval(() => {
    const virou = new Date().toDateString() !== diaAtual;
    diaAtual = new Date().toDateString();
    const aba = abaAtual();
    if (aba === 'hoje' || (virou && !['disciplinas', 'ajustes'].includes(aba))) renderizar();
  }, 60_000);
}
