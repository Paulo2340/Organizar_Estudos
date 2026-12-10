import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { timerInicial, iniciarFoco, pausar, retomar, avancar, encerrar, pularPausa, restante } from '../src/logic/timer.js';
import { sequenciaDeDias, minutosEstudados, minutosPorSemana } from '../src/logic/sessoes.js';
import { calcularSaldo, redistribuirSaldo } from '../src/logic/redistribuicao.js';
import { validarDisciplina } from '../src/logic/validacao.js';
import { normalizarEstado } from '../src/logic/estado.js';

const CFG = { foco: 25, pausaCurta: 5, pausaLonga: 15, ciclosAtePausaLonga: 2 };
const MIN = 60_000;
const T0 = new Date(2026, 10, 2, 9, 0).getTime(); // segunda 09:00

describe('timer Pomodoro', () => {
  test('calcula pelo horário de início, não por ticks', () => {
    const t = iniciarFoco(timerInicial(), CFG, 'm', T0);
    assert.equal(restante(t, T0 + 10 * MIN), 15 * MIN);
  });

  test('pausar/retomar desconta o tempo pausado', () => {
    let t = iniciarFoco(timerInicial(), CFG, 'm', T0);
    t = pausar(t, T0 + 10 * MIN);
    assert.equal(restante(t, T0 + 60 * MIN), 15 * MIN);
    t = retomar(t, T0 + 60 * MIN);
    assert.equal(restante(t, T0 + 65 * MIN), 10 * MIN);
  });

  test('ao fim do foco registra sessão concluída e inicia pausa no instante certo', () => {
    const t = iniciarFoco(timerInicial(), CFG, 'm', T0);
    const { timer, eventos } = avancar(t, CFG, T0 + 27 * MIN); // aba "dormiu" 2 min a mais
    const sessao = eventos.find((e) => e.tipo === 'sessao').sessao;
    assert.equal(sessao.duracao_minutos, 25);
    assert.equal(sessao.concluida, true);
    assert.equal(sessao.disciplina_id, 'm');
    assert.equal(timer.fase, 'pausaCurta');
    assert.equal(restante(timer, T0 + 27 * MIN), 3 * MIN);
  });

  test('processa várias fases perdidas de uma vez e usa pausa longa no ciclo certo', () => {
    let t = iniciarFoco(timerInicial(), CFG, 'm', T0);
    let r = avancar(t, CFG, T0 + 31 * MIN); // foco + pausa curta terminaram
    assert.equal(r.timer.status, 'parado');
    assert.deepEqual(r.eventos.map((e) => e.tipo), ['sessao', 'fimFoco', 'fimPausa']);
    t = iniciarFoco(r.timer, CFG, 'm', T0 + 40 * MIN);
    r = avancar(t, CFG, T0 + 66 * MIN);
    assert.equal(r.timer.fase, 'pausaLonga'); // 2º ciclo
  });

  test('encerrar no meio do foco registra sessão interrompida com tempo efetivo', () => {
    let t = iniciarFoco(timerInicial(), CFG, 'm', T0);
    t = pausar(t, T0 + 5 * MIN);
    t = retomar(t, T0 + 20 * MIN);
    const { timer, eventos } = encerrar(t, T0 + 25 * MIN);
    assert.equal(eventos[0].sessao.duracao_minutos, 10);
    assert.equal(eventos[0].sessao.concluida, false);
    assert.equal(timer.status, 'parado');
  });

  test('pular pausa inicia o próximo foco', () => {
    const t = avancar(iniciarFoco(timerInicial(), CFG, 'm', T0), CFG, T0 + 26 * MIN).timer;
    const p = pularPausa(t, CFG, T0 + 26 * MIN);
    assert.equal(p.fase, 'foco');
    assert.equal(p.status, 'rodando');
  });
});

describe('sessões e estatísticas', () => {
  const s = (data, min, id = 'm') => ({ disciplina_id: id, data, duracao_minutos: min });
  test('minutosEstudados filtra por disciplina e período', () => {
    const ss = [s('2026-11-02', 25), s('2026-11-03', 25), s('2026-11-03', 10, 'f'), s('2026-11-09', 25)];
    assert.equal(minutosEstudados(ss, { disciplinaId: 'm', de: '2026-11-02', ate: '2026-11-08' }), 50);
  });
  test('sequência de dias não quebra se hoje ainda não estudou', () => {
    const ss = [s('2026-11-04', 25), s('2026-11-05', 25), s('2026-11-06', 25)];
    assert.equal(sequenciaDeDias(ss, '2026-11-07'), 3);
    assert.equal(sequenciaDeDias(ss, '2026-11-06'), 3);
    assert.equal(sequenciaDeDias(ss, '2026-11-08'), 0);
  });
  test('minutosPorSemana agrupa pela segunda-feira', () => {
    const r = minutosPorSemana([s('2026-11-08', 30), s('2026-11-09', 20)]);
    assert.deepEqual(r, { '2026-11-02': { m: 30 }, '2026-11-09': { m: 20 } });
  });
});

describe('redistribuição de saldo', () => {
  const semana = ['2026-11-02', '2026-11-03', '2026-11-04', '2026-11-05', '2026-11-06', '2026-11-07', '2026-11-08'];
  const item = (id, base, extra = 0) => ({ id, base, extra, minutos: base + extra });
  const plano = {
    dias: [[item('m', 120)], [item('f', 60)], [item('m', 120)], [], [item('m', 120)], [], []],
  };
  test('saldo = planejado − estudado nos dias anteriores', () => {
    const saldo = calcularSaldo(plano, [{ disciplina_id: 'm', data: '2026-11-02', duracao_minutos: 60 }], semana, 2);
    assert.deepEqual([...saldo], [['m', 60], ['f', 60]]);
  });
  test('repassa para os próximos dias da disciplina e não conta duas vezes', () => {
    const saldo = new Map([['m', 60]]);
    const { extras, naoDistribuidas } = redistribuirSaldo(saldo, plano, 2, 30);
    assert.deepEqual(extras[2], { m: 30 });
    assert.deepEqual(extras[4], { m: 30 });
    assert.deepEqual(naoDistribuidas, []);
    const planoAjustado = { dias: plano.dias.map((d, i) => d.map((x) => item(x.id, x.base, extras[i][x.id] || 0))) };
    const novoSaldo = calcularSaldo(planoAjustado, [{ disciplina_id: 'm', data: '2026-11-02', duracao_minutos: 60 }, { disciplina_id: 'f', data: '2026-11-03', duracao_minutos: 60 }], semana, 2);
    assert.equal(novoSaldo.size, 0);
  });
  test('dias antes da geração do cronograma não contam (desdeIdx)', () => {
    assert.equal(calcularSaldo(plano, [], semana, 2, 2).size, 0);
    assert.deepEqual([...calcularSaldo(plano, [], semana, 2, 1)], [['f', 60]]);
  });
  test('disciplina sem dias futuros não é redistribuída', () => {
    const { naoDistribuidas } = redistribuirSaldo(new Map([['f', 60]]), plano, 2, 30);
    assert.deepEqual(naoDistribuidas, ['f']);
  });
});

describe('horários sugeridos', () => {
  test('encadeia os blocos a partir do horário de início', async () => {
    const { horariosSugeridos } = await import('../src/logic/plano.js');
    assert.deepEqual(horariosSugeridos([{ minutos: 60 }, { minutos: 90 }], '19:00'), [
      { inicio: '19:00', fim: '20:00' },
      { inicio: '20:00', fim: '21:30' },
    ]);
    assert.deepEqual(horariosSugeridos([{ minutos: 60 }], ''), [null]);
  });
});

describe('validação e importação', () => {
  test('rejeita nome duplicado, peso ≤ 0 e fixos > dias', () => {
    const r = validarDisciplina(
      { nome: ' matemática ', peso: '0', dias_por_semana: 1, dias_fixos: [0, 2] },
      [{ id: 'x', nome: 'Matemática' }],
    );
    assert.equal(r.ok, false);
    assert.ok(r.erros.nome && r.erros.peso && r.erros.dias_fixos);
  });
  test('ícone e imagem: aceita data URL de imagem, rejeita outros conteúdos', () => {
    const ok = validarDisciplina({ nome: 'A', peso: 1, dias_por_semana: 1, icone: 'pilula', imagem: 'data:image/webp;base64,AAAA' }, []);
    assert.equal(ok.ok, true);
    assert.equal(ok.valor.icone, 'pilula');
    const ruim = validarDisciplina({ nome: 'A', peso: 1, dias_por_semana: 1, imagem: 'javascript:alert(1)' }, []);
    assert.ok(ruim.erros.imagem);
    const e = normalizarEstado({ disciplinas: [{ id: 1, nome: 'A', imagem: 'https://x/y.png', icone: '<b>' }] });
    assert.equal(e.disciplinas[0].imagem, null);
    assert.equal(e.disciplinas[0].icone, null);
  });
  test('aceita peso decimal com vírgula', () => {
    const r = validarDisciplina({ nome: 'Física', peso: '1,5', dias_por_semana: 2 }, []);
    assert.equal(r.ok, true);
    assert.equal(r.valor.peso, 1.5);
  });
  test('normalizarEstado rejeita arquivo sem disciplinas e completa campos faltantes', () => {
    assert.throws(() => normalizarEstado({ foo: 1 }));
    const e = normalizarEstado({ disciplinas: [{ id: 1, nome: 'A', peso: 2, dias_por_semana: 3 }] });
    assert.equal(e.disciplinas[0].id, '1');
    assert.equal(e.config.granularidadeMin, 30);
  });
});

import { transferirSessao } from '../src/logic/sessoes.js';

describe('transferirSessao', () => {
  const base = [{ id: 's1', disciplina_id: 'b', data: '2026-11-25', inicio: '2026-11-25T10:00:00.000Z', duracao_minutos: 90, concluida: true }];

  test('transfere a sessão inteira', () => {
    const r = transferirSessao(base, 's1', 'a', 90, 'x');
    assert.equal(r.length, 1);
    assert.equal(r[0].disciplina_id, 'a');
    assert.equal(r[0].duracao_minutos, 90);
    assert.equal(base[0].disciplina_id, 'b'); // não altera a original
  });

  test('transfere parte e divide a sessão', () => {
    const r = transferirSessao(base, 's1', 'a', 60, 'x');
    assert.equal(r.length, 2);
    assert.equal(minutosEstudados(r, { disciplinaId: 'b' }), 30);
    assert.equal(minutosEstudados(r, { disciplinaId: 'a' }), 60);
    assert.equal(r[1].id, 'x');
    assert.equal(r[1].data, '2026-11-25');
  });

  test('rejeita destino igual ou minutos inválidos', () => {
    assert.throws(() => transferirSessao(base, 's1', 'b', 30, 'x'));
    assert.throws(() => transferirSessao(base, 's1', 'a', 0, 'x'));
  });
});
