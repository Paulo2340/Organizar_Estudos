// Meta por quantidade (páginas/tópicos): em vez de pensar só em horas, a disciplina tem um total
// a cumprir em N meses. A cota de cada estudo é:
//   estudos no mês  = 30/7 · dias_por_semana
//   estudos no total = 30/7 · dias_por_semana · meses
//   por estudo       = quantidade / estudos no total
// Ex.: 500 páginas, 5x/semana, 5 meses → 500 / (30/7 · 5 · 5) ≈ 4,67 por estudo.

export const UNIDADES = ['páginas', 'tópicos'];

export function estudosPorMes(diasPorSemana) {
  return (30 / 7) * (Number(diasPorSemana) || 0);
}

export function estudosNoTotal(diasPorSemana, meses) {
  return estudosPorMes(diasPorSemana) * (Number(meses) || 0);
}

/**
 * @returns {{ porEstudo, estudosMes, estudosTotal, quantidade, unidade, meses } | null}
 *   null se a disciplina não usa o modo por tópicos ou se os dados não permitem o cálculo.
 */
export function cotaPorEstudo(d) {
  if (!d || d.modo !== 'topicos' || !d.meta) return null;
  const { quantidade, meses, unidade } = d.meta;
  const total = estudosNoTotal(d.dias_por_semana, meses);
  if (!(Number(quantidade) > 0) || !(total > 0)) return null;
  return {
    porEstudo: Number(quantidade) / total,
    estudosMes: estudosPorMes(d.dias_por_semana),
    estudosTotal: total,
    quantidade: Number(quantidade),
    unidade: unidade || 'tópicos',
    meses: Number(meses),
  };
}

/** Número em pt-BR com até 2 casas decimais (4.666… → "4,67"; 5 → "5"). */
export function formatarQtd(n) {
  return Number(n).toLocaleString('pt-BR', { maximumFractionDigits: 2 });
}

/** "4,67 páginas por estudo" */
export function textoCota(d) {
  const c = cotaPorEstudo(d);
  return c ? `${formatarQtd(c.porEstudo)} ${c.unidade} por estudo` : '';
}
