// Mostradores do timer (Pomodoro, card de foco em Hoje, barra lateral e título da janela).
// Roda várias vezes por segundo, então só escreve na página o que de fato mudou.
import { store, disciplinaPorId } from './store.js';
import { FASES, restante, formatarRelogio, duracaoFase } from '../logic/timer.js';
import { deslocamento } from './componentes.js';

export function lerRelogio() {
  const { timer: t, config } = store.estado;
  const parado = t.status === 'parado';
  const total = parado ? duracaoFase('foco', config.pomodoro) : t.duracaoMs;
  const resta = parado ? total : restante(t, Date.now());
  return {
    texto: formatarRelogio(resta),
    fracao: total ? (total - resta) / total : 0,
    rotulo: parado ? 'Pronto para focar' : `${FASES[t.fase]}${t.status === 'pausado' ? ' (pausado)' : ''}`,
  };
}

const porId = (id) => document.getElementById(id);
function escrever(el, texto) {
  if (el && el.textContent !== texto) el.textContent = texto;
}
function girar(el, fracao) {
  const v = deslocamento(fracao);
  if (el && el.getAttribute('stroke-dashoffset') !== v) el.setAttribute('stroke-dashoffset', v);
}

export function atualizarRelogio() {
  if (!store.estado) return;
  const t = store.estado.timer;
  const parado = t.status === 'parado';
  const mini = porId('mini-timer');
  if (mini.hidden !== parado) mini.hidden = parado;
  if (parado) {
    if (document.title !== 'Rotina de Estudos') document.title = 'Rotina de Estudos';
    return; // com o timer parado, a própria tela já foi pintada com o tempo certo
  }

  const { texto, fracao, rotulo } = lerRelogio();
  const nome = disciplinaPorId(t.disciplinaId)?.nome ?? '';
  const titulo = `${texto} ${t.fase === 'foco' ? '🍅' : '☕'} ${nome}`;
  if (document.title !== titulo) document.title = titulo;
  if (document.hidden) return;

  for (const p of ['pomo', 'hp']) {
    escrever(porId(`${p}-relogio`), texto);
    escrever(porId(`${p}-fase`), rotulo);
    girar(porId(`${p}-anel`), fracao);
  }
  const classe = `mini-timer fase-${t.fase}`;
  if (mini.className !== classe) mini.className = classe;
  escrever(porId('mini-tempo'), texto);
  escrever(porId('mini-nome'), t.fase === 'foco' ? nome || rotulo : rotulo);
  girar(porId('mini-anel'), fracao);
}
