// Extra — Redistribuição: repassa o que não foi cumprido nos dias anteriores para os próximos dias.
import { minutosEstudados } from './sessoes.js';

/**
 * Saldo devedor por disciplina na semana até ontem.
 *   saldo_i = planejado_base(dias < hoje) − estudado(dias < hoje) − extras já agendados (dias ≥ hoje)
 * Usar o plano *base* e descontar os extras futuros evita contar a mesma dívida duas vezes.
 *
 * @param plano       resultado de montarPlano (com base/extra por item)
 * @param sessoes     lista de sessões
 * @param datasSemana 7 datas ISO (seg..dom)
 * @param hojeIdx     índice do dia de hoje (0..6)
 * @param desdeIdx    primeiro dia considerado (ex.: o cronograma foi gerado no meio da semana)
 * @returns Map disciplina_id -> minutos devidos (> 0)
 */
export function calcularSaldo(plano, sessoes, datasSemana, hojeIdx, desdeIdx = 0) {
  const planejado = new Map();
  const extraFuturo = new Map();
  plano.dias.forEach((dia, i) => {
    for (const item of dia) {
      if (i < desdeIdx) continue;
      if (i < hojeIdx) planejado.set(item.id, (planejado.get(item.id) || 0) + item.base);
      else extraFuturo.set(item.id, (extraFuturo.get(item.id) || 0) + item.extra);
    }
  });
  const saldo = new Map();
  if (hojeIdx <= desdeIdx) return saldo;
  const ontem = datasSemana[hojeIdx - 1];
  for (const [id, plan] of planejado) {
    const estudado = minutosEstudados(sessoes, { disciplinaId: id, de: datasSemana[desdeIdx], ate: ontem });
    const s = plan - estudado - (extraFuturo.get(id) || 0);
    if (s > 0.5) saldo.set(id, s);
  }
  return saldo;
}

/**
 * Distribui o saldo de cada disciplina, em blocos da granularidade, pelos próximos dias
 * (a partir de hoje) em que a disciplina já está planejada.
 *
 * @returns {{ extras: Array<Object>, naoDistribuidas: Array<id> }}
 *   extras[dia][id] = minutos adicionais (somados aos extras existentes, se houver).
 */
export function redistribuirSaldo(saldo, plano, hojeIdx, granularidadeMin, extrasAtuais = null) {
  const g = granularidadeMin > 0 ? granularidadeMin : 30;
  const extras = Array.from({ length: 7 }, (_, i) => ({ ...(extrasAtuais?.[i] || {}) }));
  const naoDistribuidas = [];
  for (const [id, minutos] of saldo) {
    const futuros = [];
    for (let i = hojeIdx; i < 7; i++) if (plano.dias[i].some((x) => x.id === id && x.base > 0)) futuros.push(i);
    const blocos = Math.max(1, Math.round(minutos / g));
    if (futuros.length === 0) {
      naoDistribuidas.push(id);
      continue;
    }
    for (let b = 0; b < blocos; b++) {
      const dia = futuros[b % futuros.length];
      extras[dia][id] = (extras[dia][id] || 0) + g;
    }
  }
  return { extras, naoDistribuidas };
}
