// Índice das sessões por data: uma única passada responde a todas as somas das telas,
// em vez de percorrer a lista inteira para cada dia e cada disciplina.

/** @returns Map data -> { total, ciclos, porDisciplina: Map id -> minutos } */
export function indexarSessoes(sessoes) {
  const indice = new Map();
  for (const s of sessoes) {
    let dia = indice.get(s.data);
    if (!dia) indice.set(s.data, (dia = { total: 0, ciclos: 0, porDisciplina: new Map() }));
    const min = Number(s.duracao_minutos) || 0;
    dia.total += min;
    if (s.concluida) dia.ciclos++;
    dia.porDisciplina.set(s.disciplina_id, (dia.porDisciplina.get(s.disciplina_id) || 0) + min);
  }
  return indice;
}

/** Minutos estudados nas `datas` (lista de datas ISO), opcionalmente de uma só disciplina. */
export function minutosNasDatas(indice, datas, disciplinaId) {
  let total = 0;
  for (const data of datas) {
    const dia = indice.get(data);
    if (!dia) continue;
    total += disciplinaId === undefined ? dia.total : dia.porDisciplina.get(disciplinaId) || 0;
  }
  return total;
}

export const ciclosNaData = (indice, data) => indice.get(data)?.ciclos || 0;
export const estudadoNaData = (indice, data) => indice.get(data)?.porDisciplina || new Map();
