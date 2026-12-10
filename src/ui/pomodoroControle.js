// Liga a máquina de estados do timer (logic/timer.js) à interface: ações, laço e eventos.
import * as T from '../logic/timer.js';
import { gerarId } from '../logic/estado.js';
import { store, disciplinaPorId } from './store.js';
import { confirmar, pedirTexto, prepararAudio, tocarAlerta, notificar, pedirPermissaoNotificacao, toast } from './dom.js';

const cfg = () => store.estado.config.pomodoro;
let abaAtual = () => 'hoje';
let aoAtualizarRelogio = () => {};

export function configurarControle({ obterAba, atualizarRelogio }) {
  abaAtual = obterAba;
  aoAtualizarRelogio = atualizarRelogio;
}

function aplicar(timer, eventos, { origemUsuario = false } = {}) {
  const sessoes = eventos.filter((e) => e.tipo === 'sessao').map((e) => ({ id: gerarId(), ...e.sessao }));
  // Não re-renderiza abas com formulário para não apagar o que está sendo digitado.
  const renderizar = origemUsuario || ['hoje', 'pomodoro', 'historico'].includes(abaAtual());
  store.atualizar(
    (e) => {
      e.timer = timer;
      e.sessoes.push(...sessoes);
    },
    { renderizar },
  );

  for (const ev of eventos) {
    if (ev.tipo === 'fimFoco') {
      alertar('Foco concluído! 🍅', `Hora da ${ev.proxima === 'pausaLonga' ? 'pausa longa' : 'pausa curta'}.`);
    } else if (ev.tipo === 'fimPausa') {
      alertar('Pausa encerrada', 'Pronto para o próximo foco?');
    }
  }
  // Ao fim de uma sessão, oferece atualizar as informações da disciplina.
  const ultima = sessoes.at(-1);
  if (ultima) oferecerAtualizarInformacoes(ultima.disciplina_id, ultima.duracao_minutos, ultima.concluida);
}

function alertar(titulo, corpo) {
  if (cfg().som) tocarAlerta();
  if (cfg().notificacao) notificar(titulo, corpo);
  toast(`${titulo} ${corpo}`, 'sucesso');
}

async function oferecerAtualizarInformacoes(id, minutos, concluida) {
  const d = disciplinaPorId(id);
  if (!d || document.getElementById('dialogo').open) return;
  const novo = await pedirTexto(`Atualizar informações — ${d.nome}`, d.informacoes, {
    ajuda: `${concluida ? 'Sessão concluída' : 'Sessão encerrada'} (${minutos} min). Quer anotar onde parou (página, capítulo…)?`,
  });
  if (novo !== null && novo !== d.informacoes) {
    store.atualizar((e) => {
      const alvo = e.disciplinas.find((x) => x.id === id);
      if (alvo) alvo.informacoes = novo;
    });
    toast('Informações atualizadas.');
  }
}

/** Chamado periodicamente e ao voltar para a aba: processa fases que terminaram. */
export function tick() {
  const t = store.estado.timer;
  if (t.status === 'rodando') {
    const { timer, eventos } = T.avancar(t, cfg(), Date.now());
    if (eventos.length) aplicar(timer, eventos);
  }
  aoAtualizarRelogio();
}

export function emAndamento() {
  return store.estado.timer.status !== 'parado';
}

export async function iniciarFoco(disciplinaId, { dataAlvo = null } = {}) {
  if (!disciplinaId || !disciplinaPorId(disciplinaId)) {
    toast('Escolha uma disciplina para estudar.', 'erro');
    return false;
  }
  prepararAudio();
  if (cfg().notificacao) pedirPermissaoNotificacao();
  const t = store.estado.timer;
  if (emAndamento() && t.disciplinaId !== disciplinaId) {
    const atual = disciplinaPorId(t.disciplinaId)?.nome ?? 'outra disciplina';
    const ok = await confirmar(`O timer está em andamento em "${atual}". Encerrar (salvando o tempo) e começar a nova?`, {
      ok: 'Encerrar e começar',
    });
    if (!ok) return false;
    encerrar({ perguntarInfo: false });
  } else if (emAndamento() && t.fase === 'foco' && (t.dataAlvo || null) === dataAlvo) {
    return true; // já está estudando essa disciplina
  } else if (emAndamento()) {
    encerrar({ perguntarInfo: false });
  }
  const base = store.estado.timer;
  aplicar(T.iniciarFoco(base, cfg(), disciplinaId, Date.now(), dataAlvo), [], { origemUsuario: true });
  return true;
}

export function pausar() {
  aplicar(T.pausar(store.estado.timer, Date.now()), [], { origemUsuario: true });
}

export function retomar() {
  prepararAudio();
  aplicar(T.retomar(store.estado.timer, Date.now()), [], { origemUsuario: true });
}

/** Sessões rápidas: inicia uma pausa curta/longa agora (encerrando um foco em andamento, que fica salvo). */
export async function iniciarPausaRapida(fase) {
  prepararAudio();
  const t = store.estado.timer;
  if (t.status !== 'parado' && t.fase === 'foco') {
    const ok = await confirmar('Encerrar o foco atual (o tempo estudado é salvo) e começar a pausa?', { ok: 'Começar pausa' });
    if (!ok) return;
    encerrar({ perguntarInfo: false });
  }
  aplicar(T.iniciarPausa(store.estado.timer, cfg(), fase, Date.now()), [], { origemUsuario: true });
}

export function pularPausa() {
  aplicar(T.pularPausa(store.estado.timer, cfg(), Date.now()), [], { origemUsuario: true });
}

export function encerrar({ perguntarInfo = true } = {}) {
  const agora = Date.now();
  const avancado = T.avancar(store.estado.timer, cfg(), agora);
  const fim = T.encerrar(avancado.timer, agora);
  const eventos = [...avancado.eventos, ...fim.eventos];
  if (!perguntarInfo) {
    const sessoes = eventos.filter((e) => e.tipo === 'sessao').map((e) => ({ id: gerarId(), ...e.sessao }));
    store.atualizar((e) => {
      e.timer = fim.timer;
      e.sessoes.push(...sessoes);
    });
    return;
  }
  aplicar(fim.timer, eventos.filter((e) => e.tipo === 'sessao'), { origemUsuario: true });
}

export function selecionarDisciplina(id) {
  if (emAndamento()) return;
  store.atualizar((e) => {
    e.timer = { ...e.timer, disciplinaId: id };
  });
}
