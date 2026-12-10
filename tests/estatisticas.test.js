import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  maiorSequencia,
  distribuicaoPorDisciplina,
  ciclosPorData,
  minutosPorDiaSemana,
  planejadoNoPeriodo,
  intervaloDatas,
} from '../src/logic/estatisticas.js';
import { iniciarPausa, timerInicial, avancar, restante } from '../src/logic/timer.js';

const s = (data, m, id = 'a', concluida = true) => ({ disciplina_id: id, data, duracao_minutos: m, concluida });

describe('estatísticas', () => {
  test('maior sequência considera dias consecutivos (inclusive virada de mês)', () => {
    const ss = [s('2026-10-30', 10), s('2026-10-31', 10), s('2026-11-01', 5), s('2026-11-03', 5)];
    assert.equal(maiorSequencia(ss), 3);
    assert.equal(maiorSequencia([]), 0);
  });
  test('distribuição por disciplina soma 1 e respeita o período', () => {
    const d = distribuicaoPorDisciplina([s('2026-11-02', 30, 'a'), s('2026-11-02', 90, 'b'), s('2026-10-01', 500, 'c')], '2026-11-01', '2026-11-30');
    assert.deepEqual(d.map((x) => x.id), ['b', 'a']);
    assert.equal(d[0].fracao, 0.75);
  });
  test('ciclos por data contam só pomodoros concluídos', () => {
    assert.deepEqual(ciclosPorData([s('2026-11-02', 25), s('2026-11-02', 10, 'a', false)], ['2026-11-02', '2026-11-03']), [1, 0]);
  });
  test('minutos por dia da semana (segunda = 0)', () => {
    const r = minutosPorDiaSemana([s('2026-11-02', 30), s('2026-11-08', 20)]);
    assert.equal(r[0], 30);
    assert.equal(r[6], 20);
  });
  test('planejado no período usa o total de cada dia da semana', () => {
    // 2026-11-02 é segunda; 9 dias = 2 segundas + 1 de cada outro dia
    assert.equal(intervaloDatas('2026-11-02', '2026-11-10').length, 9);
    assert.equal(planejadoNoPeriodo([60, 0, 0, 0, 0, 0, 0], '2026-11-02', '2026-11-10'), 120);
  });
});

describe('sessões rápidas (pausa direta)', () => {
  test('inicia pausa longa e ao fim volta a foco parado', () => {
    const cfg = { foco: 25, pausaCurta: 5, pausaLonga: 15, ciclosAtePausaLonga: 4 };
    const t = iniciarPausa(timerInicial('a'), cfg, 'pausaLonga', 0);
    assert.equal(restante(t, 60_000), 14 * 60_000);
    const r = avancar(t, cfg, 16 * 60_000);
    assert.equal(r.timer.fase, 'foco');
    assert.equal(r.timer.status, 'parado');
    assert.deepEqual(r.eventos.map((e) => e.tipo), ['fimPausa']);
  });
});

import { calcularHorasDia } from '../src/logic/horas.js';
describe('tempo máximo por disciplina', () => {
  const soma = (r) => r.alocacao.reduce((s, x) => s + x.minutos, 0);
  test('excesso vai para as outras disciplinas', () => {
    const r = calcularHorasDia([{ id: 'a', peso: 3, maximoMin: 60 }, { id: 'b', peso: 1 }], 4, { granularidadeMin: 30 });
    assert.deepEqual(r.alocacao, [{ id: 'a', minutos: 60 }, { id: 'b', minutos: 180 }]);
    assert.equal(soma(r), 240);
  });
  test('todas no teto: sobra fica livre com aviso', () => {
    const r = calcularHorasDia([{ id: 'a', peso: 1, maximoMin: 60 }, { id: 'b', peso: 1, maximoMin: 90 }], 4, { granularidadeMin: 30 });
    assert.equal(soma(r), 150);
    assert.ok(r.avisos.some((a) => a.tipo === 'maximo-atingido'));
  });
  test('sem máximo, nada muda', () => {
    const r = calcularHorasDia([{ id: 'a', peso: 2 }, { id: 'b', peso: 1 }], 3, { granularidadeMin: 30 });
    assert.deepEqual(r.alocacao.map((x) => x.minutos), [120, 60]);
  });
});
