// Utilitários de datas. Índices de dia: 0 = segunda ... 6 = domingo.

export const NOMES_DIAS = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo'];
export const ABREV_DIAS = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];

const pad = (n) => String(n).padStart(2, '0');

/** Índice do dia da semana começando na segunda (0..6). */
export function indiceDia(data) {
  return (data.getDay() + 6) % 7;
}

/** 'YYYY-MM-DD' no fuso local. */
export function dataISO(data) {
  return `${data.getFullYear()}-${pad(data.getMonth() + 1)}-${pad(data.getDate())}`;
}

export function lerDataISO(texto) {
  const [y, m, d] = texto.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function somarDias(data, n) {
  const r = new Date(data.getFullYear(), data.getMonth(), data.getDate());
  r.setDate(r.getDate() + n);
  return r;
}

/** Segunda-feira (00:00 local) da semana que contém `data`. */
export function inicioDaSemana(data) {
  return somarDias(data, -indiceDia(data));
}

/** Chave da semana: data ISO da segunda-feira. */
export function chaveSemana(data) {
  return dataISO(inicioDaSemana(data));
}

/** As 7 datas ISO (seg..dom) da semana que começa em `chave`. */
export function datasDaSemana(chave) {
  const ini = lerDataISO(chave);
  return Array.from({ length: 7 }, (_, i) => dataISO(somarDias(ini, i)));
}

export function formatarMinutos(min) {
  const total = Math.round(min);
  if (total <= 0) return '0min';
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h === 0) return `${m}min`;
  return m === 0 ? `${h}h` : `${h}h${pad(m)}`;
}
