// Junta cronograma (Função 1) + horas (Função 2) + ajustes de redistribuição num plano semanal.
import { calcularHorasDia } from './horas.js';
import { NOMES_DIAS } from './datas.js';

/**
 * @returns {{
 *   dias: Array<Array<{id, base, extra, minutos}>>,  // 7 dias
 *   avisos: Array<{tipo, mensagem, dia?}>,
 *   foraDoCronograma: Array<disciplina>               // ativas que não estão no cronograma
 * }}
 */
export function montarPlano({ disciplinas, config, cronograma, ajustes, semana }) {
  const porId = new Map(disciplinas.map((d) => [d.id, d]));
  const extras = ajustes && ajustes.semana === semana ? ajustes.extras : null;
  const dias = [];
  const avisos = [];

  for (let i = 0; i < 7; i++) {
    const ids = (cronograma?.dias?.[i] || []).filter((id) => porId.has(id) && porId.get(id).ativa !== false);
    const horas = Number(config.horasPorDia[i]) || 0;
    if (horas <= 0) {
      if (ids.length) {
        avisos.push({
          tipo: 'disciplina-em-folga',
          dia: i,
          mensagem: `${NOMES_DIAS[i]} virou dia de folga, mas o cronograma tem disciplinas nele. Gere uma nova semana.`,
        });
      }
      dias.push([]);
      continue;
    }
    // Só as disciplinas por horas dividem o tempo do dia; as por páginas/tópicos vêm depois, sem minutos.
    const porHora = ids.filter((id) => porId.get(id).modo !== 'topicos');
    const porTopico = ids.filter((id) => porId.get(id).modo === 'topicos');
    const { alocacao, avisos: av } = calcularHorasDia(
      porHora.map((id) => porId.get(id)),
      horas,
      { granularidadeMin: config.granularidadeMin, minimoMin: config.minimoMin },
    );
    av.forEach((a) => avisos.push({ ...a, dia: i, texto: a.mensagem, mensagem: `${NOMES_DIAS[i]}: ${a.mensagem}` }));
    dias.push([
      ...alocacao.map((a) => {
        const extra = Number(extras?.[i]?.[a.id]) || 0;
        return { id: a.id, base: a.minutos, extra, minutos: a.minutos + extra, topicos: false };
      }),
      ...porTopico.map((id) => ({ id, base: 0, extra: 0, minutos: 0, topicos: true })),
    ]);
  }

  const noCronograma = new Set((cronograma?.dias || []).flat());
  const foraDoCronograma = disciplinas.filter((d) => d.ativa !== false && !noCronograma.has(d.id));
  return { dias, avisos, foraDoCronograma };
}

/**
 * Horários sugeridos, em sequência, a partir de `inicio` ('HH:MM').
 * @returns Array<{ inicio: 'HH:MM', fim: 'HH:MM' } | null> (null se `inicio` vazio)
 */
export function horariosSugeridos(itens, inicio) {
  if (!inicio) return itens.map(() => null);
  const [h, m] = inicio.split(':').map(Number);
  let t = h * 60 + m;
  const fmt = (min) => `${String(Math.floor(min / 60) % 24).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
  return itens.map((x) => {
    const r = { inicio: fmt(t), fim: fmt(t + x.minutos) };
    t += x.minutos;
    return r;
  });
}

export function minutosPlanejados(plano, dia, id) {
  return plano.dias[dia].find((x) => x.id === id)?.minutos || 0;
}

export function minutosPlanejadosSemana(plano, id) {
  return plano.dias.reduce((s, dia) => s + (dia.find((x) => x.id === id)?.minutos || 0), 0);
}
