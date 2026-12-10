// Função 2 — Cálculo das horas por disciplina em cada dia.
//   h_i = p_i / Σ p_j · H_d, arredondado à granularidade pelo método do maior resto.

const EPS = 1e-9;

/**
 * @param {Array<{id, peso}>} disciplinas  disciplinas do dia
 * @param {number} horasDisponiveis        H_d (em horas, aceita decimais)
 * @param {{granularidadeMin?: number, minimoMin?: number}} opcoes
 * @returns {{ alocacao: Array<{id, minutos}>, avisos: Array<{tipo, mensagem}> }}
 *   A soma de `minutos` é H_d·60 (menos, se todas atingirem o tempo máximo `maximoMin`).
 */
export function calcularHorasDia(disciplinas, horasDisponiveis, opcoes = {}) {
  const g = Number(opcoes.granularidadeMin) > 0 ? Number(opcoes.granularidadeMin) : 30;
  const minimoMin = Number(opcoes.minimoMin) > 0 ? Number(opcoes.minimoMin) : 0;
  const avisos = [];
  const n = disciplinas.length;

  if (n === 0) return { alocacao: [], avisos };

  const totalMin = Math.round((Number(horasDisponiveis) || 0) * 60);
  if (totalMin <= 0) {
    return { alocacao: disciplinas.map((d) => ({ id: d.id, minutos: 0 })), avisos };
  }

  // Pesos inválidos viram pesos iguais, para nunca dividir por zero.
  const pesos = disciplinas.map((d) => (Number(d.peso) > 0 ? Number(d.peso) : 1));

  const U = Math.floor(totalMin / g); // blocos inteiros de granularidade
  const sobraMin = totalMin - U * g; // minutos que não formam um bloco (H_d não múltiplo de g)

  if (U < n) {
    avisos.push({
      tipo: 'blocos-insuficientes',
      mensagem: `Há ${n} disciplinas, mas só ${U} bloco(s) de ${g} min: alguma ficará sem tempo neste dia.`,
    });
  }

  let minU = minimoMin ? Math.ceil(minimoMin / g) : 0;
  if (minU > 0 && minU * n > U) {
    avisos.push({
      tipo: 'minimo-inviavel',
      mensagem: `Não cabe o mínimo de ${minimoMin} min para as ${n} disciplinas do dia; mínimo ignorado.`,
    });
    minU = 0;
  }

  const unidades = new Array(n).fill(0);

  // Tempo mínimo: fixa no mínimo quem ficaria abaixo dele e redistribui o resto.
  const fixados = new Set();
  if (minU > 0) {
    for (;;) {
      const livres = pesos.map((_, i) => i).filter((i) => !fixados.has(i));
      const Ul = U - fixados.size * minU;
      const P = livres.reduce((s, i) => s + pesos[i], 0);
      let mudou = false;
      for (const i of livres) {
        if ((pesos[i] * Ul) / P < minU - EPS) {
          fixados.add(i);
          mudou = true;
        }
      }
      if (!mudou) break;
    }
    for (const i of fixados) unidades[i] = minU;
  }

  // Maior resto entre as disciplinas não fixadas.
  const livres = pesos.map((_, i) => i).filter((i) => !fixados.has(i));
  const Ul = U - fixados.size * minU;
  const P = livres.reduce((s, i) => s + pesos[i], 0);
  const cotas = livres.map((i) => {
    const q = (pesos[i] * Ul) / P;
    const piso = Math.floor(q + EPS);
    unidades[i] = piso;
    return { i, resto: q - piso };
  });
  let faltam = Ul - cotas.reduce((s, c) => s + unidades[c.i], 0);
  cotas.sort(
    (a, b) => (Math.abs(b.resto - a.resto) > EPS ? b.resto - a.resto : 0) || pesos[b.i] - pesos[a.i] || a.i - b.i,
  );
  for (let k = 0; faltam > 0; k++, faltam--) unidades[cotas[k % cotas.length].i]++;

  const minutos = unidades.map((u) => u * g);

  // Minutos fora da granularidade vão para a disciplina de maior peso, fechando a soma em H_d.
  if (sobraMin > 0) {
    let iMax = 0;
    for (let i = 1; i < n; i++) if (pesos[i] > pesos[iMax]) iMax = i;
    minutos[iMax] += sobraMin;
  }

  aplicarMaximos(disciplinas, pesos, minutos, g, avisos);

  return { alocacao: disciplinas.map((d, i) => ({ id: d.id, minutos: minutos[i] })), avisos };
}

/**
 * Tempo máximo por disciplina no dia (`maximoMin`, opcional). O que passar do teto vai, em blocos de
 * granularidade, para quem ainda tem folga (sempre a de menor minutos/peso). Se todas estiverem no
 * teto, a sobra fica livre e a soma do dia passa a ser menor que H_d (com aviso).
 */
function aplicarMaximos(disciplinas, pesos, minutos, g, avisos) {
  const teto = disciplinas.map((d) => (Number(d.maximoMin) > 0 ? Number(d.maximoMin) : Infinity));
  let excesso = 0;
  minutos.forEach((m, i) => {
    if (m > teto[i]) {
      excesso += m - teto[i];
      minutos[i] = teto[i];
    }
  });
  while (excesso > 0) {
    let melhor = -1;
    for (let i = 0; i < minutos.length; i++) {
      if (teto[i] - minutos[i] <= 0) continue;
      if (melhor < 0 || minutos[i] / pesos[i] < minutos[melhor] / pesos[melhor] - EPS) melhor = i;
    }
    if (melhor < 0) break;
    const parte = Math.min(g, excesso, teto[melhor] - minutos[melhor]);
    minutos[melhor] += parte;
    excesso -= parte;
  }
  if (excesso > 0) {
    avisos.push({
      tipo: 'maximo-atingido',
      mensagem: `Todas as disciplinas do dia atingiram o tempo máximo: sobram ${excesso} min livres.`,
    });
  }
}

/** Quantidade aproximada de pomodoros (foco + pausa curta) que cabem em `minutos`. */
export function pomodorosEquivalentes(minutos, pomodoro = { foco: 25, pausaCurta: 5 }) {
  if (minutos <= 0) return 0;
  const ciclo = Number(pomodoro.foco) + Number(pomodoro.pausaCurta || 0);
  return Math.max(1, Math.round(minutos / ciclo));
}
