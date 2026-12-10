// Aba "Pomodoro": sessão de foco (anel), sessões rápidas, resumo do dia, progresso, configuração e ciclos da semana.
import { store, planoAtual, hojeInfo, disciplinaPorId } from './store.js';
import { esc, barra, toast, pedirPermissaoNotificacao } from './dom.js';
import { icone } from './icones.js';
import { avatar } from './avatar.js';
import { FASES, restante, formatarRelogio, timerInicial, duracaoFase } from '../logic/timer.js';
import { ABREV_DIAS, formatarMinutos } from '../logic/datas.js';
import { minutosEstudados } from '../logic/sessoes.js';
import { minutosPlanejados, minutosPlanejadosSemana } from '../logic/plano.js';
import { pomodorosEquivalentes } from '../logic/horas.js';
import { ciclosPorData } from '../logic/estatisticas.js';
import { validarConfig } from '../logic/validacao.js';
import * as C from './pomodoroControle.js';
import { CIRC_ANEL } from './hoje.js';

const RAIO_GRANDE = 140;
const CIRC_GRANDE = 2 * Math.PI * RAIO_GRANDE;
const RAIO_PROG = 46;
const CIRC_PROG = 2 * Math.PI * RAIO_PROG;

export function renderPomodoro(raiz) {
  const e = store.estado;
  const t = e.timer;
  const pc = e.config.pomodoro;
  const { hoje, hojeIdx, datas } = hojeInfo();
  const plano = planoAtual();
  const idsHoje = plano.dias[hojeIdx].map((x) => x.id);
  const ativas = e.disciplinas.filter((d) => d.ativa);
  const deHoje = ativas.filter((d) => idsHoje.includes(d.id));
  const outras = e.disciplinas.filter((d) => !idsHoje.includes(d.id));

  const selecionadaId = t.disciplinaId && disciplinaPorId(t.disciplinaId) ? t.disciplinaId : deHoje[0]?.id ?? ativas[0]?.id ?? null;
  const sel = selecionadaId ? disciplinaPorId(selecionadaId) : null;
  const travado = t.status !== 'parado' && t.fase === 'foco';

  // números do dia
  const metaCiclos = pomodorosEquivalentes(plano.dias[hojeIdx].reduce((s, x) => s + x.minutos, 0), pc);
  const ciclosHoje = e.sessoes.filter((s) => s.data === hoje && s.concluida).length;
  const focadoHoje = minutosEstudados(e.sessoes, { de: hoje, ate: hoje });
  const pct = metaCiclos ? Math.min(100, Math.round((ciclosHoje / metaCiclos) * 100)) : 0;

  // metas da disciplina selecionada
  const metaDia = sel ? minutosPlanejados(plano, hojeIdx, sel.id) : 0;
  const metaSemana = sel ? minutosPlanejadosSemana(plano, sel.id) : 0;
  const feitoDia = sel ? minutosEstudados(e.sessoes, { disciplinaId: sel.id, de: hoje, ate: hoje }) : 0;
  const feitoSemana = sel ? minutosEstudados(e.sessoes, { disciplinaId: sel.id, de: datas[0], ate: datas[6] }) : 0;

  const opcao = (d) => `<option value="${esc(d.id)}" ${d.id === selecionadaId ? 'selected' : ''}>${esc(d.nome)}${d.ativa ? '' : ' (pausada)'}</option>`;

  raiz.innerHTML = `
    <div class="pomo-layout">
      <div class="pomo-esquerda">
        <section class="card sessao-foco fase-${t.fase} ${t.status}" style="--cor:${esc(sel?.cor || 'var(--acento)')}">
          <header class="card-topo">
            <div class="card-icone sem-fundo">${icone('timer', { tamanho: 30 })}</div>
            <div class="card-titulos"><h2>Sessão de foco</h2><p>Concentre-se na sua disciplina e avance na sua rotina.</p></div>
            <button class="btn pilula-btn" data-acao="modo-foco" title="Esconde o restante da tela (Esc para sair)">${icone('olhoFoco', { tamanho: 18 })} <span>Modo foco</span></button>
          </header>
          ${
            t.dataAlvo && t.status !== 'parado'
              ? `<div class="alerta info-dia">${icone('info', { tamanho: 16 })}<span>Este foco conta para <strong>${esc(new Date(t.dataAlvo + 'T12:00').toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'short' }).replace(/\.$/, ''))}</strong>.</span></div>`
              : ''
          }

          <label class="campo seletor-disc">Disciplina
            <div class="select-com-icone">
              <span id="pomo-avatar">${sel ? avatar(sel, { tamanho: 26 }) : icone('capelo', { tamanho: 22 })}</span>
              <select id="pomo-disc" ${travado ? 'disabled title="Encerre o foco para trocar de disciplina"' : ''}>
                ${!e.disciplinas.length ? '<option value="">Cadastre uma disciplina primeiro</option>' : ''}
                ${deHoje.length ? `<optgroup label="★ Hoje">${deHoje.map(opcao).join('')}</optgroup>` : ''}
                ${outras.length ? `<optgroup label="Outras">${outras.map(opcao).join('')}</optgroup>` : ''}
              </select>
            </div>
          </label>
          ${
            sel
              ? `<div class="metas-disc">
                  <div><span>Hoje</span><strong>${formatarMinutos(feitoDia)} / ${formatarMinutos(metaDia)}</strong>${barra(metaDia ? (feitoDia / metaDia) * 100 : 0, sel.cor)}</div>
                  <div><span>Semana</span><strong>${formatarMinutos(feitoSemana)} / ${formatarMinutos(metaSemana)}</strong>${barra(metaSemana ? (feitoSemana / metaSemana) * 100 : 0, sel.cor)}</div>
                </div>`
              : ''
          }

          <div class="anel-grande">
            <svg viewBox="0 0 320 320" aria-hidden="true">
              <defs>
                <linearGradient id="grad-anel" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stop-color="#7fb2ff" />
                  <stop offset="100%" stop-color="#2f6bf0" />
                </linearGradient>
              </defs>
              <circle class="trilha" cx="160" cy="160" r="${RAIO_GRANDE}" />
              <circle class="progresso" id="pomo-anel" cx="160" cy="160" r="${RAIO_GRANDE}" stroke-dasharray="${CIRC_GRANDE}" stroke-dashoffset="0" />
            </svg>
            <div class="anel-grande-texto">
              <span class="fase-rotulo" id="pomo-fase"></span>
              <strong class="relogio" id="pomo-relogio" aria-live="off">--:--</strong>
              <div class="ciclos" id="pomo-ciclos" title="Pomodoros até a pausa longa"></div>
            </div>
          </div>

          <div class="pomo-controles">${botoes(t)}</div>

          <div class="sessoes-rapidas">
            <span class="divisor-titulo">Sessões rápidas</span>
            <div class="rapidas">
              ${rapida('foco', 'olhoFoco', 'Foco', pc.foco, t)}
              ${rapida('pausaCurta', 'xicara', 'Pausa curta', pc.pausaCurta, t)}
              ${rapida('pausaLonga', 'xicara', 'Pausa longa', pc.pausaLonga, t)}
            </div>
          </div>
        </section>

        <section class="card resumo-hoje">
          <header class="card-topo">
            <div class="card-icone sem-fundo">${icone('grafico', { tamanho: 28 })}</div>
            <div class="card-titulos"><h2>Resumo de hoje</h2><p>Acompanhe o seu progresso de foco no dia.</p></div>
          </header>
          <div class="resumo-itens">
            ${itemResumo('checkCirculo', 'Ciclos concluídos', ciclosHoje)}
            ${itemResumo('timer', 'Tempo focado', formatarMinutos(focadoHoje))}
            ${itemResumo('alvo', 'Meta diária', `${metaCiclos} ${metaCiclos === 1 ? 'ciclo' : 'ciclos'}`)}
            ${itemResumo('capelo', 'Disciplina atual', sel ? esc(sel.nome) : '—')}
          </div>
        </section>
      </div>

      <div class="pomo-direita">
        <section class="card">
          <header class="card-topo">
            <div class="card-icone sem-fundo">${icone('alvo', { tamanho: 28 })}</div>
            <div class="card-titulos"><h2>Progresso</h2><p>Progresso da sua meta diária de foco.</p></div>
          </header>
          <div class="progresso-meta">
            <div class="anel-pct">
              <svg viewBox="0 0 110 110" aria-hidden="true">
                <circle class="trilha" cx="55" cy="55" r="${RAIO_PROG}" />
                <circle class="progresso" cx="55" cy="55" r="${RAIO_PROG}" stroke-dasharray="${CIRC_PROG}" stroke-dashoffset="${CIRC_PROG * (1 - pct / 100)}" />
              </svg>
              <strong>${pct}%</strong>
            </div>
            <div class="progresso-meta-texto">
              <strong>${ciclosHoje} de ${metaCiclos} ${metaCiclos === 1 ? 'ciclo concluído' : 'ciclos concluídos'}</strong>
              ${seloRitmo(pct, metaCiclos, ciclosHoje)}
            </div>
          </div>
        </section>

        <section class="card">
          <header class="card-topo">
            <div class="card-icone sem-fundo">${icone('engrenagem', { tamanho: 28 })}</div>
            <div class="card-titulos"><h2>Configuração do timer</h2><p>Ajuste a duração das suas sessões de foco e pausas.</p></div>
          </header>
          <form id="form-pomo" class="campos-pomo">
            <label class="campo">Foco (min)<input type="number" name="foco" min="1" max="180" value="${pc.foco}" /></label>
            <label class="campo">Pausa curta<input type="number" name="pausaCurta" min="1" max="60" value="${pc.pausaCurta}" /></label>
            <label class="campo">Pausa longa<input type="number" name="pausaLonga" min="1" max="120" value="${pc.pausaLonga}" /></label>
            <label class="campo">Pausa longa a cada<input type="number" name="ciclosAtePausaLonga" min="1" max="12" value="${pc.ciclosAtePausaLonga}" /></label>
            <label class="check"><input type="checkbox" name="som" ${pc.som ? 'checked' : ''} /> Aviso sonoro</label>
            <label class="check"><input type="checkbox" name="notificacao" ${pc.notificacao ? 'checked' : ''} /> Notificação do sistema</label>
            <div class="rodape-form"><span class="sutil pequeno">Alterações valem a partir da próxima fase.</span><button class="btn primario">Salvar</button></div>
          </form>
        </section>

        <section class="card">
          <header class="card-topo">
            <div class="card-icone sem-fundo">${icone('grafico', { tamanho: 28 })}</div>
            <div class="card-titulos"><h2>Ciclos da semana</h2><p>Sessões de foco concluídas por dia.</p></div>
          </header>
          ${graficoCiclos(ciclosPorData(e.sessoes, datas), hojeIdx, e.config.horasPorDia)}
        </section>
      </div>
    </div>`;

  atualizarRelogio();
  ligar(raiz, selecionadaId);
}

function botoes(t) {
  const b = (acao, ic, rotulo, classe = '', desab = false) =>
    `<button class="btn ${classe}" data-pomo="${acao}" ${desab ? 'disabled' : ''}>${icone(ic, { tamanho: 18 })} ${rotulo}</button>`;
  const emPausa = t.fase !== 'foco' && t.status !== 'parado';
  let primario;
  if (t.status === 'parado') primario = b('iniciar', 'play', 'Iniciar foco', 'primario grande');
  else if (t.status === 'pausado') primario = b('retomar', 'play', 'Retomar', 'primario grande');
  else if (emPausa) primario = b('pular', 'pular', 'Pular pausa', 'primario grande');
  else primario = b('iniciar', 'play', 'Focando…', 'primario grande', true);
  return [
    primario,
    b('pausar', 'pausa', 'Pausar', 'grande', t.status !== 'rodando'),
    b('encerrar', 'parar', 'Encerrar', 'grande', t.status === 'parado'),
  ].join('');
}

function rapida(fase, ic, rotulo, minutos, t) {
  const ativa = t.status !== 'parado' ? t.fase === fase : fase === 'foco';
  return `<button class="rapida ${ativa ? 'ativa' : ''}" data-rapida="${fase}">${icone(ic, { tamanho: 22 })}<span>${rotulo}<strong>${minutos} min</strong></span></button>`;
}

function itemResumo(ic, rotulo, valor) {
  return `<div class="item-resumo">${icone(ic, { tamanho: 24 })}<div><span>${rotulo}</span><strong>${valor}</strong></div></div>`;
}

function seloRitmo(pct, meta, feitos) {
  if (!meta) return '<span class="selo-status neutro">Sem estudo planejado hoje</span>';
  if (pct >= 100) return `<span class="selo-status ok">${icone('checkCirculo', { tamanho: 16 })} Meta do dia cumprida!</span>`;
  if (pct >= 50) return `<span class="selo-status ok">${icone('checkCirculo', { tamanho: 16 })} Bom ritmo hoje.</span>`;
  if (feitos > 0) return `<span class="selo-status aviso">${icone('tendencia', { tamanho: 16 })} Continue, você está no caminho.</span>`;
  return `<span class="selo-status neutro">${icone('play', { tamanho: 14 })} Comece seu primeiro ciclo.</span>`;
}

function graficoCiclos(ciclos, hojeIdx, horasPorDia) {
  const max = Math.max(1, ...ciclos);
  return `
    <div class="grafico-ciclos">
      ${ciclos
        .map((n, i) => {
          if (horasPorDia[i] <= 0 && n === 0) return `<div class="col-ciclo folga"><div class="barra-ciclo"><em>folga</em></div><small>${ABREV_DIAS[i]}</small></div>`;
          return `<div class="col-ciclo ${i === hojeIdx ? 'hoje' : ''}">
            <div class="barra-ciclo"><span style="height:${(n / max) * 100}%"><em>${n ? `${n} ${n === 1 ? 'ciclo' : 'ciclos'}` : ''}</em></span></div>
            <small>${ABREV_DIAS[i]}</small>
          </div>`;
        })
        .join('')}
    </div>`;
}

function ligar(raiz, selecionadaId) {
  raiz.querySelector('#pomo-disc')?.addEventListener('change', (ev) => C.selecionarDisciplina(ev.target.value));
  const acoes = {
    iniciar: () => C.iniciarFoco(raiz.querySelector('#pomo-disc')?.value || selecionadaId),
    pausar: C.pausar,
    retomar: C.retomar,
    pular: C.pularPausa,
    encerrar: () => C.encerrar(),
  };
  raiz.querySelectorAll('[data-pomo]').forEach((b) => b.addEventListener('click', () => acoes[b.dataset.pomo]()));
  raiz.querySelectorAll('[data-rapida]').forEach((b) =>
    b.addEventListener('click', () => {
      const fase = b.dataset.rapida;
      if (fase === 'foco') C.iniciarFoco(raiz.querySelector('#pomo-disc')?.value || selecionadaId);
      else C.iniciarPausaRapida(fase);
    }),
  );
  raiz.querySelector('[data-acao="modo-foco"]').addEventListener('click', () => alternarModoFoco());

  raiz.querySelector('#form-pomo').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const fd = new FormData(ev.target);
    const novo = {
      foco: Number(fd.get('foco')),
      pausaCurta: Number(fd.get('pausaCurta')),
      pausaLonga: Number(fd.get('pausaLonga')),
      ciclosAtePausaLonga: Number(fd.get('ciclosAtePausaLonga')),
      som: fd.get('som') === 'on',
      notificacao: fd.get('notificacao') === 'on',
    };
    if (!salvarConfigPomodoro(novo)) return;
    if (novo.notificacao) {
      const p = await pedirPermissaoNotificacao();
      if (p === 'denied') toast('As notificações estão bloqueadas no navegador.', 'erro');
    }
  });
}

/** Valida e salva a configuração do Pomodoro (usado aqui e em Ajustes). */
export function salvarConfigPomodoro(novo) {
  const e = store.estado;
  const v = validarConfig({ ...e.config, pomodoro: novo });
  if (!v.ok) {
    toast(v.erros.join(' '), 'erro');
    return false;
  }
  store.atualizar((s) => {
    s.config.pomodoro = novo;
    if (s.timer.status === 'parado') s.timer = { ...timerInicial(s.timer.disciplinaId), ciclos: s.timer.ciclos };
  });
  toast('Timer atualizado.', 'sucesso');
  return true;
}

// ---------- modo foco ----------
export function alternarModoFoco(forcar) {
  const html = document.documentElement;
  const ligar = forcar ?? !html.classList.contains('modo-foco');
  html.classList.toggle('modo-foco', ligar);
  const b = document.querySelector('[data-acao="modo-foco"] span');
  if (b) b.textContent = ligar ? 'Sair do modo foco' : 'Modo foco';
}
document.addEventListener('keydown', (ev) => {
  if (ev.key === 'Escape' && document.documentElement.classList.contains('modo-foco') && !document.getElementById('dialogo').open) {
    alternarModoFoco(false);
  }
});
window.addEventListener('hashchange', () => alternarModoFoco(false));

/** Atualiza só os números do relógio (chamado várias vezes por segundo). */
export function atualizarRelogio() {
  const e = store.estado;
  const t = e.timer;
  const pc = e.config.pomodoro;
  const agora = Date.now();
  const total = t.status === 'parado' ? duracaoFase('foco', pc) : t.duracaoMs;
  const resta = t.status === 'parado' ? total : restante(t, agora);
  const frac = total ? (total - resta) / total : 0;
  const texto = formatarRelogio(resta);
  const nome = disciplinaPorId(t.disciplinaId)?.nome;
  const rotuloFase = t.status === 'parado' ? 'Pronto para focar' : `${FASES[t.fase]}${t.status === 'pausado' ? ' · pausado' : ''}`;

  const rel = document.getElementById('pomo-relogio');
  if (rel) {
    rel.textContent = texto;
    document.getElementById('pomo-fase').textContent = rotuloFase;
    document.getElementById('pomo-anel').setAttribute('stroke-dashoffset', String(CIRC_GRANDE * frac));
    const n = Math.max(1, pc.ciclosAtePausaLonga);
    const feitos = t.ciclos % n;
    document.getElementById('pomo-ciclos').innerHTML = Array.from({ length: n }, (_, i) => `<span class="${i < feitos ? 'feito' : ''}"></span>`).join('');
  }

  // Widget do Pomodoro na aba Hoje.
  const hpTempo = document.getElementById('hp-tempo');
  if (hpTempo) {
    hpTempo.textContent = texto;
    document.getElementById('hp-fase').textContent = t.status === 'parado' ? 'Foco' : rotuloFase;
    document.getElementById('hp-anel').setAttribute('stroke-dashoffset', String(CIRC_ANEL * frac));
  }

  const mini = document.getElementById('mini-timer');
  if (t.status === 'parado') {
    mini.hidden = true;
    document.title = 'Rotina de Estudos';
  } else {
    mini.hidden = false;
    mini.className = `mini-timer fase-${t.fase}`;
    mini.textContent = `${t.fase === 'foco' ? '🍅' : '☕'} ${texto}${t.status === 'pausado' ? ' ⏸' : ''}${nome ? ` · ${nome}` : ''}`;
    document.title = `${texto} ${t.fase === 'foco' ? '🍅' : '☕'} ${nome ?? ''}`;
  }
}
