// Estatísticas do histórico (funções puras).
import { dataISO, lerDataISO, somarDias, indiceDia } from './datas.js';

const min = (s) => Number(s.duracao_minutos) || 0;

/** Datas ISO de `de` até `ate` (inclusive). */
export function intervaloDatas(de, ate) {
  const out = [];
  for (let d = lerDataISO(de); dataISO(d) <= ate; d = somarDias(d, 1)) out.push(dataISO(d));
  return out;
}

/** Map data -> minutos estudados. */
export function minutosPorDia(sessoes, de, ate) {
  const m = new Map();
  for (const s of sessoes) {
    if ((de && s.data < de) || (ate && s.data > ate)) continue;
    m.set(s.data, (m.get(s.data) || 0) + min(s));
  }
  return m;
}

/** Maior sequência de dias seguidos com estudo em todo o histórico. */
export function maiorSequencia(sessoes) {
  const dias = [...new Set(sessoes.filter((s) => min(s) > 0).map((s) => s.data))].sort();
  let melhor = 0;
  let atual = 0;
  let anterior = null;
  for (const d of dias) {
    atual = anterior && dataISO(somarDias(lerDataISO(anterior), 1)) === d ? atual + 1 : 1;
    melhor = Math.max(melhor, atual);
    anterior = d;
  }
  return melhor;
}

/** Distribuição do tempo por disciplina no período: [{ id, minutos, fracao }] em ordem decrescente. */
export function distribuicaoPorDisciplina(sessoes, de, ate) {
  const m = new Map();
  for (const s of sessoes) {
    if ((de && s.data < de) || (ate && s.data > ate)) continue;
    m.set(s.disciplina_id, (m.get(s.disciplina_id) || 0) + min(s));
  }
  const total = [...m.values()].reduce((a, b) => a + b, 0);
  return [...m]
    .filter(([, v]) => v > 0)
    .map(([id, minutos]) => ({ id, minutos, fracao: total ? minutos / total : 0 }))
    .sort((a, b) => b.minutos - a.minutos);
}

/** Pomodoros concluídos por data. */
export function ciclosPorData(sessoes, datas) {
  return datas.map((d) => sessoes.filter((s) => s.data === d && s.concluida).length);
}

/** Minutos por dia da semana (0 = segunda) no período. */
export function minutosPorDiaSemana(sessoes, de, ate) {
  const r = new Array(7).fill(0);
  for (const s of sessoes) {
    if ((de && s.data < de) || (ate && s.data > ate)) continue;
    r[indiceDia(lerDataISO(s.data))] += min(s);
  }
  return r;
}

/**
 * Tempo planejado no período, usando o cronograma atual: soma, para cada data, o total planejado
 * para aquele dia da semana. `totaisPorDia` = minutos planejados de seg..dom.
 */
export function planejadoNoPeriodo(totaisPorDia, de, ate) {
  return intervaloDatas(de, ate).reduce((s, d) => s + (totaisPorDia[indiceDia(lerDataISO(d))] || 0), 0);
}
