import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cotaPorEstudo, estudosPorMes, formatarQtd, textoCota } from '../src/logic/metas.js';
import { validarDisciplina } from '../src/logic/validacao.js';
import { normalizarEstado } from '../src/logic/estado.js';

const mat = { nome: 'Matemática', dias_por_semana: 5, modo: 'topicos', meta: { quantidade: 500, meses: 5, unidade: 'páginas' } };

test('exemplo: 500 páginas, 5x/semana, 5 meses ≈ 4,67 por estudo', () => {
  const c = cotaPorEstudo(mat);
  assert.ok(Math.abs(c.estudosMes - (30 / 7) * 5) < 1e-9);
  assert.ok(Math.abs(c.estudosTotal - (30 / 7) * 25) < 1e-9);
  assert.ok(Math.abs(c.porEstudo - 4.6667) < 1e-3);
  assert.equal(formatarQtd(c.porEstudo), '4,67');
  assert.equal(textoCota(mat), '4,67 páginas por estudo');
});

test('modo por horas (ou dados incompletos) não tem cota', () => {
  assert.equal(cotaPorEstudo({ ...mat, modo: 'horas' }), null);
  assert.equal(cotaPorEstudo({ ...mat, meta: { quantidade: 0, meses: 5 } }), null);
  assert.equal(cotaPorEstudo({ ...mat, dias_por_semana: 0 }), null);
  assert.equal(estudosPorMes(7), 30);
});

test('validação do modo por tópicos', () => {
  const base = { nome: 'Mat', peso: '1', dias_por_semana: 5, dias_fixos: [] };
  const ok = validarDisciplina({ ...base, modo: 'topicos', quantidade: '500', meses: '5', unidade: 'páginas' });
  assert.ok(ok.ok);
  assert.deepEqual(ok.valor.meta, { quantidade: 500, meses: 5, unidade: 'páginas' });
  assert.equal(ok.valor.modo, 'topicos');

  const ruim = validarDisciplina({ ...base, modo: 'topicos', quantidade: '', meses: '0' });
  assert.ok(!ruim.ok);
  assert.ok(ruim.erros.quantidade && ruim.erros.meses);

  const horas = validarDisciplina({ ...base, modo: 'horas', quantidade: '500', meses: '5' });
  assert.ok(horas.ok);
  assert.equal(horas.valor.modo, 'horas');
  assert.equal(horas.valor.meta, null);
});

test('normalização: disciplinas antigas viram modo por horas', () => {
  const e = normalizarEstado({ disciplinas: [{ id: 'a', nome: 'X' }, { id: 'b', nome: 'Y', ...mat }] });
  assert.equal(e.disciplinas[0].modo, 'horas');
  assert.equal(e.disciplinas[0].meta, null);
  assert.equal(e.disciplinas[1].modo, 'topicos');
  assert.deepEqual(e.disciplinas[1].meta, { quantidade: 500, meses: 5, unidade: 'páginas' });
});

test('plano: só as disciplinas por horas dividem o tempo do dia', async () => {
  const { montarPlano } = await import('../src/logic/plano.js');
  const disciplinas = [
    { id: 'h1', nome: 'A', peso: 1, ativa: true },
    { id: 't1', nome: 'Mat', peso: 3, ativa: true, ...mat },
    { id: 'h2', nome: 'B', peso: 1, ativa: true },
  ];
  const config = { horasPorDia: [4, 0, 0, 0, 0, 0, 0], granularidadeMin: 30, minimoMin: 0 };
  const cronograma = { dias: [['h1', 't1', 'h2'], [], [], [], [], [], []] };
  const { dias } = montarPlano({ disciplinas, config, cronograma, ajustes: null, semana: 'x' });
  assert.deepEqual(dias[0].map((x) => [x.id, x.minutos, x.topicos]), [
    ['h1', 120, false],
    ['h2', 120, false],
    ['t1', 0, true],
  ]);
});
