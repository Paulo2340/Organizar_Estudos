import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { calcularHorasDia, pomodorosEquivalentes } from '../src/logic/horas.js';

const soma = (aloc) => aloc.reduce((s, a) => s + a.minutos, 0);
const mapa = (aloc) => Object.fromEntries(aloc.map((a) => [a.id, a.minutos]));

describe('calcularHorasDia', () => {
  test('exemplo do enunciado: M=2, F=1, Q=1, 8h → 4h, 2h, 2h', () => {
    const { alocacao, avisos } = calcularHorasDia(
      [{ id: 'M', peso: 2 }, { id: 'F', peso: 1 }, { id: 'Q', peso: 1 }],
      8,
      { granularidadeMin: 30 },
    );
    assert.deepEqual(mapa(alocacao), { M: 240, F: 120, Q: 120 });
    assert.deepEqual(avisos, []);
  });

  test('nenhuma disciplina → alocação vazia', () => {
    assert.deepEqual(calcularHorasDia([], 8).alocacao, []);
  });

  test('dia sem horas disponíveis → todas com 0 min', () => {
    const { alocacao } = calcularHorasDia([{ id: 'a', peso: 1 }, { id: 'b', peso: 2 }], 0, { minimoMin: 30 });
    assert.deepEqual(mapa(alocacao), { a: 0, b: 0 });
  });

  test('pesos decimais', () => {
    const { alocacao } = calcularHorasDia([{ id: 'a', peso: 1.5 }, { id: 'b', peso: 0.5 }], 4, { granularidadeMin: 30 });
    assert.deepEqual(mapa(alocacao), { a: 180, b: 60 });
  });

  test('arredondamento pelo maior resto fecha exatamente em H_d (1:1:1 em 8h)', () => {
    const { alocacao } = calcularHorasDia(
      [{ id: 'a', peso: 1 }, { id: 'b', peso: 1 }, { id: 'c', peso: 1 }],
      8,
      { granularidadeMin: 30 },
    );
    assert.equal(soma(alocacao), 480);
    assert.ok(alocacao.every((a) => a.minutos % 30 === 0));
    assert.deepEqual(alocacao.map((a) => a.minutos).sort((x, y) => x - y), [150, 150, 180]);
  });

  test('maior resto beneficia quem tem o maior resto, não só o maior peso', () => {
    // 5h = 10 blocos; cotas 4.4 / 3.3 / 2.2 → pisos 4,3,2 (9) → 1 bloco para o maior resto (0.4 → a)
    const { alocacao } = calcularHorasDia(
      [{ id: 'a', peso: 4 }, { id: 'b', peso: 3 }, { id: 'c', peso: 2 }],
      5,
      { granularidadeMin: 30 },
    );
    assert.deepEqual(mapa(alocacao), { a: 150, b: 90, c: 60 });
  });

  test('soma sempre fecha em H_d em casos aleatórios (pesos decimais, várias granularidades)', () => {
    let seed = 42;
    const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
    for (let k = 0; k < 500; k++) {
      const n = 1 + Math.floor(rnd() * 7);
      const g = [15, 25, 30, 45, 60][Math.floor(rnd() * 5)];
      const horas = Math.round(rnd() * 24 * 4) / 4; // múltiplos de 15 min
      const ds = Array.from({ length: n }, (_, i) => ({ id: `d${i}`, peso: Math.round((0.1 + rnd() * 5) * 100) / 100 }));
      const minimo = [0, 15, 30, 60][Math.floor(rnd() * 4)];
      const { alocacao } = calcularHorasDia(ds, horas, { granularidadeMin: g, minimoMin: minimo });
      assert.equal(soma(alocacao), Math.round(horas * 60), `caso ${k}: n=${n} g=${g} H=${horas}`);
      assert.ok(alocacao.every((a) => a.minutos >= 0));
    }
  });

  test('H_d não múltiplo da granularidade: sobra vai para o maior peso e a soma fecha', () => {
    const { alocacao } = calcularHorasDia([{ id: 'a', peso: 1 }, { id: 'b', peso: 2 }], 1.75, { granularidadeMin: 30 });
    assert.equal(soma(alocacao), 105);
    assert.deepEqual(mapa(alocacao), { a: 30, b: 75 });
  });

  test('tempo mínimo por disciplina evita blocos minúsculos', () => {
    // sem mínimo: peso 0.2 de 10 → 0 blocos de 30 em 4h
    const semMin = calcularHorasDia([{ id: 'grande', peso: 10 }, { id: 'pequena', peso: 0.2 }], 4, { granularidadeMin: 30 });
    assert.equal(mapa(semMin.alocacao).pequena, 0);
    const comMin = calcularHorasDia([{ id: 'grande', peso: 10 }, { id: 'pequena', peso: 0.2 }], 4, {
      granularidadeMin: 30,
      minimoMin: 30,
    });
    assert.deepEqual(mapa(comMin.alocacao), { grande: 210, pequena: 30 });
  });

  test('mínimo inviável → aviso e segue sem mínimo', () => {
    const { alocacao, avisos } = calcularHorasDia(
      [{ id: 'a', peso: 1 }, { id: 'b', peso: 1 }, { id: 'c', peso: 1 }],
      1,
      { granularidadeMin: 30, minimoMin: 30 },
    );
    assert.equal(soma(alocacao), 60);
    assert.ok(avisos.some((a) => a.tipo === 'minimo-inviavel'));
    assert.ok(avisos.some((a) => a.tipo === 'blocos-insuficientes'));
  });

  test('uma única disciplina recebe o dia inteiro', () => {
    assert.deepEqual(calcularHorasDia([{ id: 'x', peso: 0.3 }], 4).alocacao, [{ id: 'x', minutos: 240 }]);
  });

  test('preserva a ordem de entrada', () => {
    const { alocacao } = calcularHorasDia([{ id: 'z', peso: 1 }, { id: 'a', peso: 3 }], 2);
    assert.deepEqual(alocacao.map((a) => a.id), ['z', 'a']);
  });
});

describe('pomodorosEquivalentes', () => {
  test('2h ≈ 4 pomodoros (25 + 5)', () => {
    assert.equal(pomodorosEquivalentes(120, { foco: 25, pausaCurta: 5 }), 4);
  });
  test('0 min → 0; tempos curtos contam ao menos 1', () => {
    assert.equal(pomodorosEquivalentes(0), 0);
    assert.equal(pomodorosEquivalentes(10), 1);
  });
});
