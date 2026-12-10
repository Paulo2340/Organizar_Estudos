import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  distribuirDisciplinas,
  custoEspalhamento,
  diasDisponiveis,
  combinacoes,
} from '../src/logic/cronograma.js';

const disc = (id, peso, dias, extra = {}) => ({
  id,
  nome: id.toUpperCase(),
  peso,
  dias_por_semana: dias,
  dias_fixos: [],
  ativa: true,
  ...extra,
});

const SEG_SEX = { horasPorDia: [8, 8, 8, 8, 8, 0, 0] };
const PADRAO = { horasPorDia: [8, 8, 8, 8, 8, 4, 0] };

function diasDe(resultado, id) {
  return resultado.dias.flatMap((lista, i) => (lista.includes(id) ? [i] : []));
}

describe('distribuirDisciplinas', () => {
  test('nenhuma disciplina → semana vazia, sem avisos', () => {
    const r = distribuirDisciplinas([], PADRAO, 1);
    assert.deepEqual(r.dias, [[], [], [], [], [], [], []]);
    assert.deepEqual(r.avisos, []);
  });

  test('cada disciplina aparece em exatamente dias_por_semana dias distintos', () => {
    const ds = [disc('m', 2, 3), disc('f', 1, 2), disc('q', 1, 4), disc('b', 1.5, 1), disc('h', 0.5, 5)];
    for (let semente = 0; semente < 50; semente++) {
      const r = distribuirDisciplinas(ds, PADRAO, semente);
      for (const d of ds) {
        const dias = diasDe(r, d.id);
        assert.equal(dias.length, d.dias_por_semana, `${d.id} semente ${semente}`);
        assert.equal(new Set(dias).size, dias.length);
      }
    }
  });

  test('dias de folga nunca recebem disciplinas', () => {
    const ds = [disc('a', 1, 5), disc('b', 2, 3), disc('c', 1, 6)];
    for (let semente = 0; semente < 30; semente++) {
      const r = distribuirDisciplinas(ds, PADRAO, semente);
      assert.deepEqual(r.dias[6], [], 'domingo (0h) deve ficar vazio');
    }
  });

  test('dias fixos são respeitados', () => {
    const ds = [disc('a', 1, 3, { dias_fixos: [1] }), disc('b', 1, 2, { dias_fixos: [0, 4] })];
    for (let semente = 0; semente < 30; semente++) {
      const r = distribuirDisciplinas(ds, PADRAO, semente);
      assert.ok(diasDe(r, 'a').includes(1));
      assert.deepEqual(diasDe(r, 'b'), [0, 4]);
      assert.equal(diasDe(r, 'a').length, 3);
    }
  });

  test('mais dias pedidos do que disponíveis → aviso e aloca em todos os disponíveis', () => {
    const r = distribuirDisciplinas([disc('a', 1, 6)], SEG_SEX, 7);
    assert.equal(r.avisos.length, 1);
    assert.equal(r.avisos[0].tipo, 'dias-insuficientes');
    assert.match(r.avisos[0].mensagem, /pede 6 dias.*5 dia/);
    assert.deepEqual(diasDe(r, 'a'), [0, 1, 2, 3, 4]);
  });

  test('dia fixo em dia de folga → aviso e o dia é ignorado', () => {
    const r = distribuirDisciplinas([disc('a', 1, 2, { dias_fixos: [6] })], PADRAO, 3);
    assert.ok(r.avisos.some((a) => a.tipo === 'fixo-em-folga'));
    const dias = diasDe(r, 'a');
    assert.equal(dias.length, 2);
    assert.ok(!dias.includes(6));
  });

  test('todos os dias de folga → aviso e nada alocado', () => {
    const r = distribuirDisciplinas([disc('a', 1, 2)], { horasPorDia: [0, 0, 0, 0, 0, 0, 0] }, 1);
    assert.equal(r.avisos[0].tipo, 'sem-dias');
    assert.deepEqual(r.dias.flat(), []);
  });

  test('disciplinas pausadas são ignoradas', () => {
    const r = distribuirDisciplinas([disc('a', 1, 3), disc('b', 1, 3, { ativa: false })], PADRAO, 1);
    assert.equal(diasDe(r, 'b').length, 0);
    assert.equal(diasDe(r, 'a').length, 3);
  });

  test('mesma semente → mesmo cronograma (reprodutível); ordem de entrada não importa', () => {
    const ds = [disc('m', 2, 3), disc('f', 1, 2), disc('q', 1, 4), disc('p', 1.5, 2)];
    const a = distribuirDisciplinas(ds, PADRAO, 12345);
    const b = distribuirDisciplinas([...ds].reverse(), PADRAO, 12345);
    assert.deepEqual(
      a.dias.map((l) => [...l].sort()),
      b.dias.map((l) => [...l].sort()),
    );
    assert.equal(a.semente, 12345);
  });

  test('sementes diferentes produzem semanas diferentes (aleatoriedade)', () => {
    const ds = [disc('m', 1, 2), disc('f', 1, 2), disc('q', 1, 2), disc('p', 1, 2)];
    const vistos = new Set();
    for (let s = 0; s < 40; s++) vistos.add(JSON.stringify(distribuirDisciplinas(ds, PADRAO, s).dias));
    assert.ok(vistos.size > 5, `apenas ${vistos.size} variações`);
  });

  test('espalha os dias: 3 dias em seg–sex nunca ficam seg/ter/qua seguidos', () => {
    for (let s = 0; s < 50; s++) {
      const dias = diasDe(distribuirDisciplinas([disc('a', 1, 3)], SEG_SEX, s), 'a');
      const consecutivos = dias.filter((d, i) => i > 0 && d - dias[i - 1] === 1).length;
      assert.ok(consecutivos <= 1, `semente ${s}: ${dias}`);
      assert.ok(!(dias[1] - dias[0] === 1 && dias[2] - dias[1] === 1), `três seguidos: ${dias}`);
    }
  });

  test('equilibra a carga: 5 disciplinas de 1 dia em 5 dias → uma por dia', () => {
    const ds = ['a', 'b', 'c', 'd', 'e'].map((id) => disc(id, 1, 1));
    for (let s = 0; s < 30; s++) {
      const r = distribuirDisciplinas(ds, SEG_SEX, s);
      assert.deepEqual(r.dias.slice(0, 5).map((l) => l.length), [1, 1, 1, 1, 1]);
    }
  });

  test('equilibra a soma dos pesos entre os dias', () => {
    const ds = [disc('a', 3, 2), disc('b', 2, 2), disc('c', 1, 3), disc('d', 1, 3), disc('e', 2, 2)];
    for (let s = 0; s < 30; s++) {
      const r = distribuirDisciplinas(ds, SEG_SEX, s);
      const carga = r.dias.slice(0, 5).map((l) => l.reduce((t, id) => t + ds.find((d) => d.id === id).peso, 0));
      const diff = Math.max(...carga) - Math.min(...carga);
      assert.ok(diff <= 4, `semente ${s}: cargas ${carga}`);
    }
  });
});

describe('auxiliares', () => {
  test('diasDisponiveis ignora dias com 0h', () => {
    assert.deepEqual(diasDisponiveis(PADRAO), [0, 1, 2, 3, 4, 5]);
  });
  test('combinacoes', () => {
    assert.equal(combinacoes([0, 1, 2, 3, 4], 3).length, 10);
    assert.deepEqual(combinacoes([1, 2], 0), [[]]);
  });
  test('seg/qua/sex é melhor espalhado que seg/ter/qua', () => {
    assert.ok(custoEspalhamento([0, 2, 4]) < custoEspalhamento([0, 1, 2]));
    assert.equal(custoEspalhamento([3]), 0);
  });
});
