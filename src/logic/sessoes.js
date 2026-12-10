// Registro de tempo estudado (sessões de Pomodoro) e estatísticas.
import { chaveSemana, dataISO, lerDataISO, somarDias } from './datas.js';

/**
 * Sessão: { id, disciplina_id, data: 'YYYY-MM-DD', inicio: ISO, duracao_minutos, concluida }
 */

/** Minutos estudados, com filtros opcionais por disciplina e intervalo de datas (inclusivo). */
export function minutosEstudados(sessoes, { disciplinaId, de, ate } = {}) {
  let total = 0;
  for (const s of sessoes) {
    if (disciplinaId !== undefined && s.disciplina_id !== disciplinaId) continue;
    if (de && s.data < de) continue;
    if (ate && s.data > ate) continue;
    total += Number(s.duracao_minutos) || 0;
  }
  return total;
}

/** Map disciplina_id -> minutos para uma data. */
export function minutosPorDisciplinaNaData(sessoes, data) {
  const m = new Map();
  for (const s of sessoes) {
    if (s.data !== data) continue;
    m.set(s.disciplina_id, (m.get(s.disciplina_id) || 0) + (Number(s.duracao_minutos) || 0));
  }
  return m;
}

/**
 * Sequência de dias seguidos com estudo, terminando hoje
 * (ou ontem, se hoje ainda não houve estudo — a sequência não "quebra" antes do fim do dia).
 */
export function sequenciaDeDias(sessoes, hoje) {
  const dias = new Set(sessoes.filter((s) => Number(s.duracao_minutos) > 0).map((s) => s.data));
  let cursor = lerDataISO(hoje);
  if (!dias.has(hoje)) cursor = somarDias(cursor, -1);
  let n = 0;
  while (dias.has(dataISO(cursor))) {
    n++;
    cursor = somarDias(cursor, -1);
  }
  return n;
}

/** { [chaveSemana]: { [disciplina_id]: minutos } } */
export function minutosPorSemana(sessoes) {
  const r = {};
  for (const s of sessoes) {
    const semana = chaveSemana(lerDataISO(s.data));
    r[semana] ??= {};
    r[semana][s.disciplina_id] = (r[semana][s.disciplina_id] || 0) + (Number(s.duracao_minutos) || 0);
  }
  return r;
}

export function sessoesParaCSV(sessoes, nomePorId = new Map()) {
  const esc = (v) => {
    const t = String(v ?? '');
    return /[",;\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
  };
  const linhas = [['data', 'inicio', 'disciplina_id', 'disciplina', 'duracao_minutos', 'concluida'].join(',')];
  for (const s of sessoes) {
    linhas.push(
      [s.data, s.inicio, s.disciplina_id, nomePorId.get(s.disciplina_id) || '', s.duracao_minutos, s.concluida ? 'sim' : 'nao']
        .map(esc)
        .join(','),
    );
  }
  return linhas.join('\n');
}

/**
 * Transfere minutos de uma sessão para outra disciplina (para quando o timer ficou na disciplina errada).
 * - minutos >= duração da sessão: a sessão inteira muda de disciplina.
 * - minutos menores: a sessão é dividida; a parte transferida vira uma nova sessão
 *   (mesma data, início e status) na disciplina de destino.
 * Retorna uma nova lista de sessões (não altera a original).
 */
export function transferirSessao(sessoes, sessaoId, destinoId, minutos, novoId) {
  const i = sessoes.findIndex((s) => s.id === sessaoId);
  if (i < 0) throw new Error('Sessão não encontrada.');
  const orig = sessoes[i];
  if (!destinoId || destinoId === orig.disciplina_id) throw new Error('Escolha outra disciplina de destino.');
  const total = Number(orig.duracao_minutos) || 0;
  const qtd = Math.round(Number(minutos) * 10) / 10;
  if (!(qtd > 0)) throw new Error('Informe quantos minutos transferir.');

  const copia = [...sessoes];
  if (qtd >= total) {
    copia[i] = { ...orig, disciplina_id: destinoId };
    return copia;
  }
  copia[i] = { ...orig, duracao_minutos: Math.round((total - qtd) * 10) / 10 };
  copia.splice(i + 1, 0, { ...orig, id: novoId, disciplina_id: destinoId, duracao_minutos: qtd });
  return copia;
}
