// Função 1 — Distribuição das disciplinas nos dias da semana.
import { criarRng, embaralhar } from './rng.js';
import { NOMES_DIAS } from './datas.js';

const PESO_CARGA = 1; // importância do equilíbrio de carga em relação ao espalhamento
const RUIDO = 0.3; // aleatoriedade para desempatar combinações quase equivalentes

/** Índices dos dias com horas > 0 (dias de folga ficam de fora). */
export function diasDisponiveis(config) {
  return config.horasPorDia.map((h, i) => (Number(h) > 0 ? i : -1)).filter((i) => i >= 0);
}

/** Todas as combinações de `k` elementos de `lista`. */
export function combinacoes(lista, k) {
  const out = [];
  const atual = [];
  (function rec(inicio) {
    if (atual.length === k) {
      out.push([...atual]);
      return;
    }
    for (let i = inicio; i <= lista.length - (k - atual.length); i++) {
      atual.push(lista[i]);
      rec(i + 1);
      atual.pop();
    }
  })(0);
  return out;
}

/**
 * Quão mal espalhados estão os dias (0 = intervalos perfeitamente iguais).
 * Considera a semana circular (domingo → segunda também é "seguido").
 */
export function custoEspalhamento(dias) {
  const k = dias.length;
  if (k <= 1) return 0;
  const s = [...dias].sort((a, b) => a - b);
  const ideal = 7 / k;
  let custo = 0;
  for (let i = 0; i < k; i++) {
    const intervalo = i < k - 1 ? s[i + 1] - s[i] : s[0] + 7 - s[k - 1];
    custo += (intervalo - ideal) ** 2;
  }
  return custo / (ideal * ideal);
}

/**
 * Desequilíbrio de carga entre os dias disponíveis.
 * Compara a soma dos pesos de cada dia por hora disponível (com horas iguais,
 * equivale a comparar diretamente a soma dos pesos).
 */
export function custoCarga(carga, horasPorDia, disponiveis) {
  const totalPeso = disponiveis.reduce((s, i) => s + carga[i], 0);
  const totalHoras = disponiveis.reduce((s, i) => s + Number(horasPorDia[i]), 0);
  if (totalPeso === 0 || totalHoras === 0) return 0;
  const media = totalPeso / totalHoras;
  let custo = 0;
  for (const i of disponiveis) {
    const dens = carga[i] / Number(horasPorDia[i]);
    custo += ((dens - media) / media) ** 2;
  }
  return custo;
}

function melhorarLocalmente(planos, dias, carga, config, disponiveis, rng) {
  const peso = (d) => Number(d.peso) || 0;
  const diasDaDisc = (id) => dias.flatMap((l, i) => (l.includes(id) ? [i] : []));
  for (let passada = 0; passada < 30; passada++) {
    let melhorou = false;
    for (const p of embaralhar(planos, rng)) {
      const atuais = diasDaDisc(p.d.id);
      const custoAtual = custoEspalhamento(atuais) + PESO_CARGA * custoCarga(carga, config.horasPorDia, disponiveis);
      let melhor = null;
      for (const de of atuais) {
        if (p.fixos.includes(de)) continue;
        for (const para of disponiveis) {
          if (atuais.includes(para)) continue;
          const nova = carga.slice();
          nova[de] -= peso(p.d);
          nova[para] += peso(p.d);
          const novosDias = atuais.map((x) => (x === de ? para : x));
          const custo = custoEspalhamento(novosDias) + PESO_CARGA * custoCarga(nova, config.horasPorDia, disponiveis);
          if (custo < custoAtual - 1e-6 && (!melhor || custo < melhor.custo)) melhor = { de, para, custo };
        }
      }
      if (melhor) {
        dias[melhor.de].splice(dias[melhor.de].indexOf(p.d.id), 1);
        dias[melhor.para].push(p.d.id);
        carga[melhor.de] -= peso(p.d);
        carga[melhor.para] += peso(p.d);
        melhorou = true;
      }
    }
    if (!melhorou) break;
  }
}

/**
 * Distribui as disciplinas ativas pelos dias da semana.
 *
 * @param {Array} disciplinas  [{ id, nome, peso, dias_por_semana, dias_fixos, ativa }]
 * @param {Object} config      { horasPorDia: number[7] }
 * @param {number} semente     semente do gerador aleatório (reprodutibilidade)
 * @returns {{ semente: number, dias: Array<Array<id>>, avisos: Array<{tipo, mensagem, disciplinaId?}> }}
 */
export function distribuirDisciplinas(disciplinas, config, semente) {
  const rng = criarRng(semente);
  const dias = Array.from({ length: 7 }, () => []);
  const avisos = [];
  const ativas = disciplinas.filter((d) => d.ativa !== false);
  const disponiveis = diasDisponiveis(config);

  if (ativas.length === 0) return { semente, dias, avisos };
  if (disponiveis.length === 0) {
    avisos.push({
      tipo: 'sem-dias',
      mensagem: 'Nenhum dia da semana tem horas disponíveis: não há onde alocar as disciplinas.',
    });
    return { semente, dias, avisos };
  }

  // Ordem determinística de entrada (independe da ordem do array recebido).
  const ordenadas = [...ativas].sort((a, b) => String(a.id).localeCompare(String(b.id)));

  const planos = ordenadas.map((d) => {
    const fixos = [...new Set((d.dias_fixos || []).map(Number))];
    const fixosValidos = fixos.filter((i) => disponiveis.includes(i)).sort((a, b) => a - b);
    const fixosEmFolga = fixos.filter((i) => !disponiveis.includes(i));
    if (fixosEmFolga.length) {
      avisos.push({
        tipo: 'fixo-em-folga',
        disciplinaId: d.id,
        mensagem: `"${d.nome}": ${fixosEmFolga.map((i) => NOMES_DIAS[i]).join(', ')} é dia de folga — dia fixo ignorado.`,
      });
    }
    let alvo = Math.round(Number(d.dias_por_semana) || 1);
    if (alvo > disponiveis.length) {
      avisos.push({
        tipo: 'dias-insuficientes',
        disciplinaId: d.id,
        mensagem: `"${d.nome}" pede ${alvo} dias, mas só há ${disponiveis.length} dia(s) disponível(is). Alocada em ${disponiveis.length}.`,
      });
      alvo = disponiveis.length;
    }
    if (fixosValidos.length > alvo) {
      avisos.push({
        tipo: 'fixos-demais',
        disciplinaId: d.id,
        mensagem: `"${d.nome}" tem ${fixosValidos.length} dias fixos, mais que os ${alvo} dias por semana. Mantidos todos os dias fixos.`,
      });
      alvo = fixosValidos.length;
    }
    return { d, fixos: fixosValidos, alvo };
  });

  const carga = new Array(7).fill(0);
  const peso = (d) => Number(d.peso) || 0;

  // 1) Dias fixos primeiro.
  for (const p of planos) {
    for (const i of p.fixos) {
      dias[i].push(p.d.id);
      carga[i] += peso(p.d);
    }
  }

  // 2) Restante: disciplinas com mais dias livres a escolher e mais pesadas primeiro;
  //    empates resolvidos aleatoriamente (embaralhar + sort estável).
  const ordem = embaralhar(planos, rng).sort(
    (a, b) => b.alvo - b.fixos.length - (a.alvo - a.fixos.length) || peso(b.d) - peso(a.d),
  );

  for (const p of ordem) {
    const faltam = p.alvo - p.fixos.length;
    if (faltam <= 0) continue;
    const candidatos = disponiveis.filter((i) => !p.fixos.includes(i));
    let melhor = null;
    let melhorCusto = Infinity;
    for (const combo of combinacoes(candidatos, faltam)) {
      const nova = carga.slice();
      for (const i of combo) nova[i] += peso(p.d);
      const custo =
        custoEspalhamento([...p.fixos, ...combo]) +
        PESO_CARGA * custoCarga(nova, config.horasPorDia, disponiveis) +
        rng() * RUIDO;
      if (custo < melhorCusto) {
        melhorCusto = custo;
        melhor = combo;
      }
    }
    for (const i of melhor) {
      dias[i].push(p.d.id);
      carga[i] += peso(p.d);
    }
  }

  // 3) Refinamento local: o guloso pode "se encurralar"; tenta mover um dia não fixo de
  //    cada disciplina para outro dia sempre que isso reduzir o custo total.
  melhorarLocalmente(ordem, dias, carga, config, disponiveis, rng);

  // Dentro de cada dia, manter a ordem do cadastro.
  const posicao = new Map(disciplinas.map((d, i) => [d.id, i]));
  for (const lista of dias) lista.sort((a, b) => posicao.get(a) - posicao.get(b));

  return { semente, dias, avisos };
}
