// Aba "Pomodoro": sessão de foco (mostrador), fases rápidas, progresso do dia, ciclos da semana e durações.
import { store, planoAtual, hojeInfo, disciplinaPorId, indiceSessoes } from './store.js';
import { esc, barra, toast, pedirPermissaoNotificacao } from './dom.js';
import { pintar, ao } from './pintar.js';
import { icone } from './icones.js';
import { avatar } from './avatar.js';
import { topoCard, alerta, anel, trilhaCiclos } from './componentes.js';
import { lerRelogio } from './relogio.js';
import { timerInicial } from '../logic/timer.js';
import { ABREV_DIAS, formatarMinutos } from '../logic/datas.js';
import { minutosNasDatas, ciclosNaData } from '../logic/indice.js';
import { minutosPlanejados, minutosPlanejadosSemana } from '../logic/plano.js';
import { pomodorosEquivalentes } from '../logic/horas.js';
import { validarConfig } from '../logic/validacao.js';
import * as C from './pomodoroControle.js';

const ciclos = (n) => `${n} ${n === 1 ? 'ciclo' : 'ciclos'}`;

/** Disciplina escolhida: a do timer ou, na falta dela, a primeira de hoje. */
function selecionada(e, idsHoje) {
  const id = e.timer.disciplinaId;
  if (id && disciplinaPorId(id)) return id;
  const ativas = e.disciplinas.filter((d) => d.ativa);
  return (ativas.find((d) => idsHoje.includes(d.id)) ?? ativas[0])?.id ?? null;
}

export function renderPomodoro(raiz) {
  const e = store.estado;
  const t = e.timer;
  const pc = e.config.pomodoro;
  const { hoje, hojeIdx, datas } = hojeInfo();
  const plano = planoAtual();
  const indice = indiceSessoes();
  const idsHoje = plano.dias[hojeIdx].map((x) => x.id);
  const deHoje = e.disciplinas.filter((d) => d.ativa && idsHoje.includes(d.id));
  const outras = e.disciplinas.filter((d) => !idsHoje.includes(d.id));
  const selId = selecionada(e, idsHoje);
  const sel = selId ? disciplinaPorId(selId) : null;
  const travado = t.status !== 'parado' && t.fase === 'foco';

  const metaCiclos = pomodorosEquivalentes(plano.dias[hojeIdx].reduce((s, x) => s + x.minutos, 0), pc);
  const ciclosHoje = ciclosNaData(indice, hoje);
  const pct = metaCiclos ? Math.min(100, Math.round((ciclosHoje / metaCiclos) * 100)) : 0;
  const { texto, fracao, rotulo } = lerRelogio();

  const opcao = (d) => `<option value="${esc(d.id)}" ${d.id === selId ? 'selected' : ''}>${esc(d.nome)}${d.ativa ? '' : ' (pausada)'}</option>`;
  const metaDisc = (nome, feito, meta) =>
    `<div><span>${nome}</span><strong>${formatarMinutos(feito)} de ${formatarMinutos(meta)}</strong>${barra(meta ? (feito / meta) * 100 : 0, sel.cor)}</div>`;

  pintar(
    raiz,
    `<div class="pomo">
      <section class="card palco fase-${t.fase} ${t.status}" style="--cor:${esc(sel?.cor || 'var(--acento)')}">
        <div class="palco-topo">
          <label class="escolha-disc">
            <span>${sel ? avatar(sel, { tamanho: 34 }) : icone('capelo', { tamanho: 24 })}</span>
            <select id="pomo-disc" aria-label="Disciplina" ${travado ? 'disabled title="Encerre o foco para trocar de disciplina"' : ''}>
              ${!e.disciplinas.length ? '<option value="">Cadastre uma disciplina primeiro</option>' : ''}
              ${deHoje.length ? `<optgroup label="Hoje">${deHoje.map(opcao).join('')}</optgroup>` : ''}
              ${outras.length ? `<optgroup label="Outras">${outras.map(opcao).join('')}</optgroup>` : ''}
            </select>
          </label>
          <button class="btn" data-acao="modo-foco" title="Esconde o restante da tela (Esc para sair)">${icone('olhoFoco', { tamanho: 18 })} <span>${emModoFoco() ? 'Sair do modo foco' : 'Modo foco'}</span></button>
        </div>
        ${
          t.dataAlvo && t.status !== 'parado'
            ? alerta(
                `Este foco conta para <strong>${esc(new Date(t.dataAlvo + 'T12:00').toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'short' }).replace(/\.$/, ''))}</strong>.`,
                { ic: 'info', classe: 'info' },
              )
            : ''
        }
        <div class="mostrador grande">${anel({ id: 'pomo-anel', fracao, espessura: 3.5 })}
          <div>
            <strong id="pomo-relogio" aria-live="off">${texto}</strong>
            <span id="pomo-fase">${rotulo}</span>
            <div class="rodada" title="Pomodoros até a pausa longa">${rodada(t, pc)}</div>
          </div>
        </div>
        <div class="pomo-controles">${botoes(t)}</div>
        <div class="rapidas" role="group" aria-label="Fases">
          ${rapida('foco', 'Foco', pc.foco, t)}
          ${rapida('pausaCurta', 'Pausa curta', pc.pausaCurta, t)}
          ${rapida('pausaLonga', 'Pausa longa', pc.pausaLonga, t)}
        </div>
        ${
          sel
            ? `<div class="metas-disc">
                ${metaDisc('Hoje', minutosNasDatas(indice, [hoje], sel.id), minutosPlanejados(plano, hojeIdx, sel.id))}
                ${metaDisc('Na semana', minutosNasDatas(indice, datas, sel.id), minutosPlanejadosSemana(plano, sel.id))}
              </div>`
            : ''
        }
      </section>

      <div class="pomo-lado">
        <section class="card">
          ${topoCard('Meta de hoje', `${ciclosHoje} de ${ciclos(metaCiclos)}, ${formatarMinutos(minutosNasDatas(indice, [hoje]))} de foco`, `<strong class="pct">${pct}%</strong>`)}
          ${trilhaCiclos(ciclosHoje, metaCiclos)}
          <p class="ritmo">${ritmo(pct, metaCiclos, ciclosHoje)}</p>
        </section>

        <section class="card">
          ${topoCard('Ciclos da semana', 'Focos concluídos por dia')}
          ${graficoCiclos(datas.map((d) => ciclosNaData(indice, d)), hojeIdx, e.config.horasPorDia)}
        </section>

        <section class="card">
          ${topoCard('Durações', 'Valem a partir da próxima fase')}
          <form id="form-pomo" class="campos-2" data-chave="cfg-${Object.values(pc).join('-')}" data-fixo>
            <label class="campo">Foco (min)<input type="number" name="foco" min="1" max="180" value="${pc.foco}" /></label>
            <label class="campo">Pausa curta (min)<input type="number" name="pausaCurta" min="1" max="60" value="${pc.pausaCurta}" /></label>
            <label class="campo">Pausa longa (min)<input type="number" name="pausaLonga" min="1" max="120" value="${pc.pausaLonga}" /></label>
            <label class="campo">Pausa longa a cada<input type="number" name="ciclosAtePausaLonga" min="1" max="12" value="${pc.ciclosAtePausaLonga}" /></label>
            <label class="check"><input type="checkbox" name="som" ${pc.som ? 'checked' : ''} /> Aviso sonoro</label>
            <label class="check"><input type="checkbox" name="notificacao" ${pc.notificacao ? 'checked' : ''} /> Notificação</label>
            <button class="btn">Salvar durações</button>
          </form>
        </section>
      </div>
    </div>`,
  );
}

function rodada(t, pc) {
  const n = Math.max(1, pc.ciclosAtePausaLonga);
  const feitos = t.ciclos % n;
  return Array.from({ length: n }, (_, i) => `<i class="${i < feitos ? 'feito' : ''}"></i>`).join('');
}

function botoes(t) {
  const b = (acao, ic, rotulo, classe = '') => `<button class="btn grande ${classe}" data-pomo="${acao}">${icone(ic, { tamanho: 18 })} ${rotulo}</button>`;
  if (t.status === 'parado') return b('iniciar', 'play', 'Iniciar foco', 'primario');
  const encerrar = b('encerrar', 'parar', 'Encerrar');
  if (t.status === 'pausado') return b('retomar', 'play', 'Retomar', 'primario') + encerrar;
  if (t.fase !== 'foco') return b('pular', 'pular', 'Pular pausa', 'primario') + b('pausar', 'pausa', 'Pausar') + encerrar;
  return b('pausar', 'pausa', 'Pausar', 'primario') + encerrar;
}

function rapida(fase, rotulo, minutos, t) {
  const ativa = t.status !== 'parado' ? t.fase === fase : fase === 'foco';
  return `<button class="${ativa ? 'ativo' : ''}" data-rapida="${fase}" aria-pressed="${ativa}">${rotulo} <b>${minutos} min</b></button>`;
}

function ritmo(pct, meta, feitos) {
  if (!meta) return 'Sem estudo planejado para hoje.';
  if (pct >= 100) return 'Meta do dia cumprida!';
  const faltam = `${meta - feitos === 1 ? 'Falta' : 'Faltam'} ${ciclos(meta - feitos)}.`;
  if (pct >= 50) return `Bom ritmo. ${faltam}`;
  return feitos ? `Continue. ${faltam}` : 'Comece seu primeiro ciclo.';
}

function graficoCiclos(lista, hojeIdx, horasPorDia) {
  const max = Math.max(1, ...lista);
  return `<div class="grafico">${lista
    .map((n, i) => {
      const folga = horasPorDia[i] <= 0 && !n;
      return `<div class="col ${i === hojeIdx ? 'destaque' : ''}" title="${folga ? 'Folga' : ciclos(n)}">
        <div><span style="height:${(n / max) * 100}%"><em>${folga ? 'folga' : n || ''}</em></span></div><small>${ABREV_DIAS[i]}</small>
      </div>`;
    })
    .join('')}</div>`;
}

export function ligarPomodoro(raiz) {
  const iniciar = () => {
    const { hojeIdx } = hojeInfo();
    C.iniciarFoco(raiz.querySelector('#pomo-disc')?.value || selecionada(store.estado, planoAtual().dias[hojeIdx].map((x) => x.id)));
  };
  const acoes = { iniciar, pausar: C.pausar, retomar: C.retomar, pular: C.pularPausa, encerrar: () => C.encerrar() };
  ao(raiz, 'change', '#pomo-disc', (s) => C.selecionarDisciplina(s.value));
  ao(raiz, 'click', '[data-pomo]', (b) => acoes[b.dataset.pomo]());
  ao(raiz, 'click', '[data-rapida]', (b) => (b.dataset.rapida === 'foco' ? iniciar() : C.iniciarPausaRapida(b.dataset.rapida)));
  ao(raiz, 'click', '[data-acao="modo-foco"]', () => alternarModoFoco());
  ao(raiz, 'submit', '#form-pomo', async (form, ev) => {
    ev.preventDefault();
    const fd = new FormData(form);
    const novo = {
      foco: Number(fd.get('foco')),
      pausaCurta: Number(fd.get('pausaCurta')),
      pausaLonga: Number(fd.get('pausaLonga')),
      ciclosAtePausaLonga: Number(fd.get('ciclosAtePausaLonga')),
      som: fd.get('som') === 'on',
      notificacao: fd.get('notificacao') === 'on',
    };
    if (!salvarConfigPomodoro(novo)) return;
    if (novo.notificacao && (await pedirPermissaoNotificacao()) === 'denied') toast('As notificações estão bloqueadas no navegador.', 'erro');
  });
}

function salvarConfigPomodoro(novo) {
  const v = validarConfig({ ...store.estado.config, pomodoro: novo });
  if (!v.ok) {
    toast(v.erros.join(' '), 'erro');
    return false;
  }
  store.atualizar((s) => {
    s.config.pomodoro = novo;
    if (s.timer.status === 'parado') s.timer = { ...timerInicial(s.timer.disciplinaId), ciclos: s.timer.ciclos };
  });
  toast('Durações salvas.', 'sucesso');
  return true;
}

// ---------- modo foco ----------
const emModoFoco = () => document.documentElement.classList.contains('modo-foco');

function alternarModoFoco(ligar = !emModoFoco()) {
  if (ligar === emModoFoco()) return;
  document.documentElement.classList.toggle('modo-foco', ligar);
  const b = document.querySelector('[data-acao="modo-foco"] span');
  if (b) b.textContent = ligar ? 'Sair do modo foco' : 'Modo foco';
}
document.addEventListener('keydown', (ev) => {
  if (ev.key === 'Escape' && !document.getElementById('dialogo').open) alternarModoFoco(false);
});
window.addEventListener('hashchange', () => alternarModoFoco(false));
