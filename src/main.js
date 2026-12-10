// Ponto de entrada: navegação por abas (hash) e laço do timer.
import { store } from './ui/store.js';
import { renderHoje } from './ui/hoje.js';
import { renderDisciplinas } from './ui/disciplinas.js';
import { renderPomodoro, atualizarRelogio } from './ui/pomodoro.js';
import { renderHistorico } from './ui/historico.js';
import { renderAjustes, aplicarTema } from './ui/ajustes.js';
import { configurarControle, tick } from './ui/pomodoroControle.js';

import { icone } from './ui/icones.js';
import { renderCronogramas } from './ui/cronogramas.js';
import { cronogramaAtivo } from './storage.js';

const ABAS = {
  hoje: renderHoje,
  disciplinas: renderDisciplinas,
  pomodoro: renderPomodoro,
  historico: renderHistorico,
  ajustes: renderAjustes,
  cronogramas: (raiz) => renderCronogramas(raiz, { aoEscolher: () => (location.hash = '#hoje') }),
};
const MENU = [
  ['hoje', 'Hoje', 'calendario'],
  ['disciplinas', 'Disciplinas', 'camadas'],
  ['pomodoro', 'Pomodoro', 'timer'],
  ['historico', 'Histórico', 'grafico'],
  ['ajustes', 'Ajustes', 'engrenagem'],
  ['cronogramas', 'Cronogramas', 'pasta'],
];
document.getElementById('abas').innerHTML = MENU.map(
  ([id, rotulo, ic], i) => `<a href="#${id}" data-aba="${id}" title="${rotulo} (Ctrl+${i + 1})">${icone(ic, { tamanho: 18 })}<span>${rotulo}</span></a>`,
).join('');

// No app desktop (Electron) o topo da página faz o papel de barra de título.
if (window.desktop) document.documentElement.classList.add('desktop');

// Atalhos Ctrl+1…6 para trocar de aba.
document.addEventListener('keydown', (ev) => {
  if ((ev.ctrlKey || ev.metaKey) && ev.key === ',') {
    ev.preventDefault();
    location.hash = '#ajustes';
  } else if ((ev.ctrlKey || ev.metaKey) && !ev.altKey && /^[1-6]$/.test(ev.key)) {
    ev.preventDefault();
    location.hash = `#${MENU[Number(ev.key) - 1][0]}`;
  }
});

const CHAVE_ABA = 'rotina-estudos:ultima-aba';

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

function renderizar() {
  if (!store.estado) return;
  mostrarNomeCronograma();
  const aba = abaAtual();
  document.querySelectorAll('#abas a').forEach((a) => {
    if (a.dataset.aba === aba) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
  const raiz = document.getElementById('conteudo');
  const rolagem = window.scrollY;
  ABAS[aba](raiz);
  window.scrollTo(0, rolagem);
  atualizarRelogio();
}

// Ao entrar: pede para escolher o cronograma antes de abrir o app.
let iniciado = false;
document.documentElement.classList.add('escolhendo');
renderCronogramas(document.getElementById('conteudo'), { inicial: true, aoEscolher: iniciar });

function iniciar() {
  document.documentElement.classList.remove('escolhendo');
  if (iniciado) return;
  iniciado = true;
  if (!location.hash && store.estado.prefs?.abrirEmHoje === false) {
    try {
      const ult = localStorage.getItem(CHAVE_ABA);
      if (ult && ult !== 'hoje' && ult !== 'cronogramas') location.hash = '#' + ult;
    } catch {}
  } else if (location.hash === '#cronogramas') location.hash = '#hoje';
  let abaAnterior = abaAtual();
  window.addEventListener('hashchange', () => {
    renderizar();
    if (abaAtual() !== abaAnterior) window.scrollTo(0, 0);
    abaAnterior = abaAtual();
    try { localStorage.setItem(CHAVE_ABA, abaAnterior); } catch {}
  });
  store.ouvir(aplicarTema);
  store.ouvir(renderizar);
  configurarControle({ obterAba: abaAtual, atualizarRelogio });

  aplicarTema();
  tick(); // recupera fases que terminaram enquanto o app estava fechado
  renderizar();

  // O timer é calculado pelo horário de início; o intervalo só atualiza a tela e detecta o fim das fases.
  setInterval(tick, 250);
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && tick());

  // Virada do dia com o app aberto: re-renderiza para mostrar o novo "hoje".
  let diaAtual = new Date().toDateString();
  setInterval(() => {
    if (new Date().toDateString() !== diaAtual) {
      diaAtual = new Date().toDateString();
      if (!['disciplinas', 'ajustes'].includes(abaAtual())) renderizar();
    }
  }, 60_000);
}
