import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { indexarSessoes, minutosNasDatas, ciclosNaData, estudadoNaData } from '../src/logic/indice.js';
import { minutosEstudados, minutosPorDisciplinaNaData } from '../src/logic/sessoes.js';
import { ciclosPorData } from '../src/logic/estatisticas.js';

const datas = ['2026-03-02', '2026-03-03', '2026-03-04'];
const sessoes = Array.from({ length: 60 }, (_, i) => ({
  id: String(i),
  disciplina_id: 'abc'[i % 3],
  data: [...datas, '2026-02-20'][(i * 7) % 4],
  duracao_minutos: (i * 13) % 50,
  concluida: i % 4 !== 0,
}));

describe('índice de sessões', () => {
  const indice = indexarSessoes(sessoes);

  test('dá os mesmos totais que as somas diretas', () => {
    assert.equal(minutosNasDatas(indice, datas), minutosEstudados(sessoes, { de: datas[0], ate: datas[2] }));
    for (const id of 'abc') {
      assert.equal(minutosNasDatas(indice, datas, id), minutosEstudados(sessoes, { disciplinaId: id, de: datas[0], ate: datas[2] }));
    }
  });

  test('ciclos e minutos por disciplina na data', () => {
    assert.deepEqual(datas.map((d) => ciclosNaData(indice, d)), ciclosPorData(sessoes, datas));
    assert.deepEqual(estudadoNaData(indice, datas[1]), minutosPorDisciplinaNaData(sessoes, datas[1]));
  });

  test('datas sem estudo valem zero', () => {
    assert.equal(minutosNasDatas(indice, ['2020-01-01']), 0);
    assert.equal(ciclosNaData(indice, '2020-01-01'), 0);
    assert.equal(estudadoNaData(indice, '2020-01-01').size, 0);
  });
});
