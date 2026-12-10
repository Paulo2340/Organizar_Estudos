// Máquina de estados do Pomodoro. Tudo é calculado a partir de timestamps (ms),
// nunca por contagem de ticks — o tempo fica correto mesmo com a aba em segundo plano
// ou o navegador fechado.
import { dataISO } from './datas.js';

export const FASES = { foco: 'Foco', pausaCurta: 'Pausa curta', pausaLonga: 'Pausa longa' };
const MIN_SESSAO_INTERROMPIDA_MS = 30_000; // interrupções com menos de 30 s não são registradas

export function timerInicial(disciplinaId = null) {
  return {
    fase: 'foco', // 'foco' | 'pausaCurta' | 'pausaLonga'
    status: 'parado', // 'parado' | 'rodando' | 'pausado'
    disciplinaId,
    duracaoMs: 0,
    acumuladoMs: 0, // tempo corrido antes do segmento atual (por causa de pausas)
    inicioSegmento: null, // timestamp do último iniciar/retomar
    inicioSessao: null, // timestamp do início do foco atual
    ciclos: 0, // focos concluídos nesta rodada
    dataAlvo: null, // 'YYYY-MM-DD' quando o estudo conta para outro dia (ex.: recuperar o de ontem)
  };
}

export function duracaoFase(fase, cfg) {
  const min = fase === 'foco' ? cfg.foco : fase === 'pausaCurta' ? cfg.pausaCurta : cfg.pausaLonga;
  return Number(min) * 60_000;
}

export function decorrido(t, agora) {
  return t.acumuladoMs + (t.status === 'rodando' ? agora - t.inicioSegmento : 0);
}

export function restante(t, agora) {
  return Math.max(0, t.duracaoMs - decorrido(t, agora));
}

function criarSessao(t, ms, concluida) {
  const inicio = new Date(t.inicioSessao);
  return {
    disciplina_id: t.disciplinaId,
    data: t.dataAlvo || dataISO(inicio),
    inicio: inicio.toISOString(),
    duracao_minutos: Math.round((ms / 60_000) * 10) / 10,
    concluida,
  };
}

export function iniciarFoco(t, cfg, disciplinaId, agora, dataAlvo = null) {
  return {
    ...t,
    dataAlvo,
    fase: 'foco',
    status: 'rodando',
    disciplinaId,
    duracaoMs: duracaoFase('foco', cfg),
    acumuladoMs: 0,
    inicioSegmento: agora,
    inicioSessao: agora,
  };
}

export function pausar(t, agora) {
  if (t.status !== 'rodando') return t;
  return { ...t, status: 'pausado', acumuladoMs: decorrido(t, agora), inicioSegmento: null };
}

export function retomar(t, agora) {
  if (t.status !== 'pausado') return t;
  return { ...t, status: 'rodando', inicioSegmento: agora };
}

/**
 * Avança o timer até `agora`, processando quantas fases tenham terminado.
 * @returns {{ timer, eventos: Array<{tipo:'sessao', sessao}|{tipo:'fimFoco', proxima}|{tipo:'fimPausa'}> }}
 */
export function avancar(t, cfg, agora) {
  const eventos = [];
  let cur = t;
  while (cur.status === 'rodando' && decorrido(cur, agora) >= cur.duracaoMs) {
    const fim = cur.inicioSegmento + (cur.duracaoMs - cur.acumuladoMs);
    if (cur.fase === 'foco') {
      eventos.push({ tipo: 'sessao', sessao: criarSessao(cur, cur.duracaoMs, true) });
      const ciclos = cur.ciclos + 1;
      const proxima = ciclos % Math.max(1, Number(cfg.ciclosAtePausaLonga)) === 0 ? 'pausaLonga' : 'pausaCurta';
      eventos.push({ tipo: 'fimFoco', proxima });
      cur = {
        ...cur,
        fase: proxima,
        ciclos,
        duracaoMs: duracaoFase(proxima, cfg),
        acumuladoMs: 0,
        inicioSegmento: fim, // a pausa começa quando o foco terminou, não "agora"
        inicioSessao: null,
      };
    } else {
      eventos.push({ tipo: 'fimPausa' });
      cur = { ...cur, fase: 'foco', status: 'parado', duracaoMs: duracaoFase('foco', cfg), acumuladoMs: 0, inicioSegmento: null };
    }
  }
  return { timer: cur, eventos };
}

/** Inicia diretamente uma pausa (sessões rápidas). Não registra sessão. */
export function iniciarPausa(t, cfg, fase, agora) {
  if (fase !== 'pausaCurta' && fase !== 'pausaLonga') return t;
  return {
    ...t,
    fase,
    status: 'rodando',
    duracaoMs: duracaoFase(fase, cfg),
    acumuladoMs: 0,
    inicioSegmento: agora,
    inicioSessao: null,
  };
}

/** Pula a pausa atual e já inicia o próximo foco. */
export function pularPausa(t, cfg, agora) {
  if (t.fase === 'foco') return t;
  return iniciarFoco({ ...t }, cfg, t.disciplinaId, agora);
}

/**
 * Encerra a rodada. Se estava em foco, registra a sessão como interrompida com o tempo efetivo.
 * @returns {{ timer, eventos }}
 */
export function encerrar(t, agora) {
  const eventos = [];
  if (t.fase === 'foco' && t.status !== 'parado') {
    const ms = Math.min(decorrido(t, agora), t.duracaoMs);
    if (ms >= MIN_SESSAO_INTERROMPIDA_MS) eventos.push({ tipo: 'sessao', sessao: criarSessao(t, ms, false) });
  }
  return { timer: timerInicial(t.disciplinaId), eventos };
}

export function formatarRelogio(ms) {
  const s = Math.ceil(ms / 1000);
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}
