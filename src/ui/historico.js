// Aba "Histórico": painel com estatísticas, gráficos, calendário de consistência, últimas sessões e insights.
import { store, hojeInfo, disciplinaPorId, planoAtual } from './store.js';
import { esc, confirmar, toast, abrirDialogo } from './dom.js';
import { gerarId } from '../logic/estado.js';
import { icone } from './icones.js';
import { avatar } from './avatar.js';
import { baixarArquivo } from '../storage.js';
import { formatarMinutos, lerDataISO, somarDias, dataISO, NOMES_DIAS, ABREV_DIAS, indiceDia } from '../logic/datas.js';
import { sequenciaDeDias, minutosEstudados, minutosPorSemana, sessoesParaCSV, transferirSessao } from '../logic/sessoes.js';
import { maiorSequencia, distribuicaoPorDisciplina, minutosPorDia, minutosPorDiaSemana, planejadoNoPeriodo } from '../logic/estatisticas.js';

let periodo = 30; // dias
let verTodas = false;
let limite = 50;
const SEMANAS_CAL = 20;

export function renderHistorico(raiz) {
  const e = store.estado;
  const { hoje, semana, datas } = hojeInfo();
  const de = dataISO(somarDias(lerDataISO(hoje), -(periodo - 1)));
  const plano = planoAtual();
  const totaisDia = plano.dias.map((l) => l.reduce((s, x) => s + x.minutos, 0));

  const concluidas = e.sessoes.filter((s) => s.concluida);
  const noPeriodo = e.sessoes.filter((s) => s.data >= de && s.data <= hoje);
  const estudadoPeriodo = minutosEstudados(e.sessoes, { de, ate: hoje });
  const planejado = planejadoNoPeriodo(totaisDia, de, hoje);
  const pctMeta = planejado ? Math.round((estudadoPeriodo / planejado) * 100) : 0;

  const ordenadas = [...e.sessoes].sort((a, b) => (b.inicio || b.data).localeCompare(a.inicio || a.data));

  raiz.innerHTML = `
    <div class="hist">
      <header class="cabecalho-pagina">
        <div>
          <h1>Seu histórico</h1>
          <p class="sutil">Acompanhe sua evolução e mantenha a consistência nos estudos.</p>
        </div>
        <div class="hist-acoes">
          <div class="segmentado-pilula" role="group" aria-label="Período">
            ${[7, 30, 90].map((p) => `<button class="${p === periodo ? 'ativo' : ''}" data-periodo="${p}">${p} dias</button>`).join('')}
          </div>
          <button class="btn" data-acao="csv" ${e.sessoes.length ? '' : 'disabled'}>${icone('baixar', { tamanho: 18 })} Exportar</button>
        </div>
      </header>

      <section class="hist-stats">
        ${stat('raio', `${sequenciaDeDias(e.sessoes, hoje)} ${sequenciaDeDias(e.sessoes, hoje) === 1 ? 'dia' : 'dias'}`, 'Sequência atual', 'dias seguidos estudando', '#f59f00')}
        ${stat('relogio', formatarMinutos(minutosEstudados(e.sessoes, { de: hoje, ate: hoje })), 'Hoje', 'tempo estudado', '#4f8dff')}
        ${stat('calendario', formatarMinutos(minutosEstudados(e.sessoes, { de: datas[0], ate: datas[6] })), 'Esta semana', 'tempo estudado', '#2f9e44')}
        ${stat('checkCirculo', String(concluidas.length), 'Pomodoros completos', `${e.sessoes.length - concluidas.length} interrompidos`, '#ae3ec9')}
      </section>

      <div class="hist-grade">
        <section class="card hist-semanas">
          ${tituloCard('grafico', 'Horas por semana', 'Tempo total estudado nas últimas 8 semanas.')}
          ${graficoSemanas(e.sessoes, semana)}
        </section>

        <section class="card">
          ${tituloCard('pizza', 'Distribuição por disciplina', `Últimos ${periodo} dias.`)}
          ${rosca(distribuicaoPorDisciplina(e.sessoes, de, hoje))}
        </section>

        <section class="card">
          ${tituloCard('alvo', 'Meta do período', `Planejado × estudado nos últimos ${periodo} dias.`)}
          <div class="meta-periodo">
            <div class="meta-numeros">
              <div><span>Estudado</span><strong>${formatarMinutos(estudadoPeriodo)}</strong></div>
              <div><span>Planejado</span><strong>${planejado ? formatarMinutos(planejado) : '—'}</strong></div>
            </div>
            <div class="barra-meta"><span style="width:${Math.min(100, pctMeta)}%"></span></div>
            <div class="meta-rodape">
              <strong>${planejado ? `${pctMeta}%` : '—'}</strong>
              ${planejado ? seloMeta(pctMeta) : '<span class="selo-status neutro">Gere o cronograma para ter uma meta</span>'}
            </div>
            <p class="sutil pequeno">${noPeriodo.length} ${noPeriodo.length === 1 ? 'sessão' : 'sessões'} no período.</p>
          </div>
        </section>

        <section class="card hist-calendario">
          <header class="card-topo">
            <div class="card-icone sem-fundo">${icone('calendario', { tamanho: 28 })}</div>
            <div class="card-titulos"><h2>Calendário de consistência</h2><p>Cada quadrado é um dia; quanto mais forte, mais tempo de estudo.</p></div>
            <span class="selo-status ok">${icone('raio', { tamanho: 16 })} Maior sequência: ${maiorSequencia(e.sessoes)} dias</span>
          </header>
          ${calendario(e.sessoes, hoje)}
        </section>

        <section class="card hist-ultimas">
          <header class="card-topo">
            <div class="card-icone sem-fundo">${icone('lista', { tamanho: 28 })}</div>
            <div class="card-titulos"><h2>${verTodas ? 'Todas as sessões' : 'Últimas sessões'}</h2><p>${e.sessoes.length} ${e.sessoes.length === 1 ? 'sessão registrada' : 'sessões registradas'}.</p></div>
            ${e.sessoes.length > 6 ? `<button class="btn pilula-btn" data-acao="todas">${verTodas ? 'Ver menos' : 'Ver todas'}</button>` : ''}
          </header>
          ${tabelaSessoes(ordenadas, hoje)}
        </section>

        <section class="card hist-insights">
          ${tituloCard('lampada', 'Insights', `Com base nos últimos ${periodo} dias.`)}
          ${insights(e.sessoes, de, hoje)}
        </section>
      </div>
    </div>`;

  ligar(raiz, ordenadas, hoje);
}

function stat(ic, valor, rotulo, sub, cor) {
  return `<div class="card hist-stat" style="--cor:${cor}">
    <div class="hist-stat-icone">${icone(ic, { tamanho: 24 })}</div>
    <div><span class="rotulo">${rotulo}</span><strong>${valor}</strong><small>${sub}</small></div>
  </div>`;
}

function tituloCard(ic, titulo, sub) {
  return `<header class="card-topo">
    <div class="card-icone sem-fundo">${icone(ic, { tamanho: 28 })}</div>
    <div class="card-titulos"><h2>${titulo}</h2><p>${sub}</p></div>
  </header>`;
}

function graficoSemanas(sessoes, semana) {
  const porSemana = minutosPorSemana(sessoes);
  const semanas = Array.from({ length: 8 }, (_, i) => dataISO(somarDias(lerDataISO(semana), -7 * i))).reverse();
  const totais = semanas.map((s) => Object.values(porSemana[s] || {}).reduce((a, b) => a + b, 0));
  const max = Math.max(...totais);
  const escala = Math.max(60, max);
  return `<div class="grafico-barras">
    ${semanas
      .map((s, i) => {
        const t = totais[i];
        const fmt = lerDataISO(s).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
        return `<div class="col-barra ${t && t === max ? 'max' : ''} ${s === semana ? 'atual' : ''}" title="Semana de ${fmt}: ${formatarMinutos(t)}">
          <div class="trilho"><span style="height:${(t / escala) * 100}%"><em>${t ? formatarMinutos(t) : ''}</em></span></div>
          <small>${s === semana ? 'Esta' : fmt}</small>
        </div>`;
      })
      .join('')}
  </div>`;
}

function rosca(dist) {
  if (!dist.length) return '<p class="sutil vazio-card">Nenhum estudo registrado neste período.</p>';
  const R = 60;
  const C = 2 * Math.PI * R;
  const top = dist.slice(0, 6);
  const resto = dist.slice(6).reduce((s, x) => s + x.fracao, 0);
  const fatias = [...top.map((x) => ({ ...x, d: disciplinaPorId(x.id) })), ...(resto > 0 ? [{ id: '_', fracao: resto, outros: true }] : [])];
  let acum = 0;
  const total = dist.reduce((s, x) => s + x.minutos, 0);
  const arcos = fatias
    .map((f) => {
      const cor = f.outros ? 'var(--sutil)' : f.d?.cor || 'var(--sutil)';
      const len = f.fracao * C;
      const arco = `<circle cx="80" cy="80" r="${R}" stroke="${esc(cor)}" stroke-dasharray="${Math.max(0, len - 1.5)} ${C}" stroke-dashoffset="${-acum}" />`;
      acum += len;
      return arco;
    })
    .join('');
  return `<div class="rosca">
    <div class="rosca-svg">
      <svg viewBox="0 0 160 160" aria-hidden="true"><g transform="rotate(-90 80 80)">${arcos}</g></svg>
      <div class="rosca-centro"><strong>${formatarMinutos(total)}</strong><span>total</span></div>
    </div>
    <ul class="legenda">
      ${fatias
        .map(
          (f) =>
            `<li><span class="ponto" style="background:${esc(f.outros ? 'var(--sutil)' : f.d?.cor || 'var(--sutil)')}"></span><span class="nome">${esc(f.outros ? 'Outras' : f.d?.nome ?? '(removida)')}</span><strong>${Math.round(f.fracao * 100)}%</strong></li>`,
        )
        .join('')}
    </ul>
  </div>`;
}

function seloMeta(p) {
  if (p >= 100) return `<span class="selo-status ok">${icone('checkCirculo', { tamanho: 16 })} Meta alcançada!</span>`;
  if (p >= 70) return `<span class="selo-status ok">${icone('tendencia', { tamanho: 16 })} Quase lá</span>`;
  if (p >= 40) return `<span class="selo-status aviso">${icone('tendencia', { tamanho: 16 })} Em progresso</span>`;
  return `<span class="selo-status perigo">${icone('alertaCirculo', { tamanho: 16 })} Abaixo do planejado</span>`;
}

function calendario(sessoes, hoje) {
  const hj = lerDataISO(hoje);
  const inicio = somarDias(hj, -indiceDia(hj) - 7 * (SEMANAS_CAL - 1)); // segunda-feira
  const porDia = minutosPorDia(sessoes, dataISO(inicio), hoje);
  const nivel = (m) => (m <= 0 ? 0 : m < 30 ? 1 : m < 90 ? 2 : m < 180 ? 3 : 4);
  const colunas = [];
  let mesAnterior = -1;
  const meses = [];
  for (let w = 0; w < SEMANAS_CAL; w++) {
    const seg = somarDias(inicio, 7 * w);
    const mes = seg.getMonth();
    meses.push(mes !== mesAnterior ? seg.toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '') : '');
    mesAnterior = mes;
    const cel = [];
    for (let d = 0; d < 7; d++) {
      const iso = dataISO(somarDias(seg, d));
      if (iso > hoje) {
        cel.push('<span class="cel futuro"></span>');
        continue;
      }
      const m = porDia.get(iso) || 0;
      const rot = `${lerDataISO(iso).toLocaleDateString('pt-BR')}: ${m ? formatarMinutos(m) : 'sem estudo'}`;
      cel.push(`<span class="cel n${nivel(m)} ${iso === hoje ? 'hoje' : ''}" title="${rot}"></span>`);
    }
    colunas.push(`<div class="cal-col">${cel.join('')}</div>`);
  }
  return `<div class="calendario-wrap">
    <div class="cal-meses">${meses.map((m) => `<span>${m}</span>`).join('')}</div>
    <div class="cal-corpo">
      <div class="cal-dias">${ABREV_DIAS.map((d, i) => `<span>${i % 2 === 0 ? d : ''}</span>`).join('')}</div>
      <div class="cal-grade">${colunas.join('')}</div>
    </div>
    <div class="cal-legenda"><span>Menos</span>${[0, 1, 2, 3, 4].map((n) => `<span class="cel n${n}"></span>`).join('')}<span>Mais</span></div>
  </div>`;
}

function dataRelativa(s, hoje) {
  const hora = s.inicio ? new Date(s.inicio).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '';
  const ontem = dataISO(somarDias(lerDataISO(hoje), -1));
  const dia = s.data === hoje ? 'Hoje' : s.data === ontem ? 'Ontem' : lerDataISO(s.data).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
  return hora ? `${dia}, ${hora}` : dia;
}

function tabelaSessoes(ordenadas, hoje) {
  if (!ordenadas.length) return '<p class="sutil vazio-card">Nenhuma sessão registrada ainda. Use a aba Pomodoro para estudar.</p>';
  const lista = verTodas ? ordenadas.slice(0, limite) : ordenadas.slice(0, 6);
  return `<div class="tabela-rolagem"><table class="tabela-sessoes">
    <thead><tr><th>Disciplina</th><th>Data</th><th>Duração</th><th>Status</th><th></th></tr></thead>
    <tbody>${lista
      .map((s) => {
        const d = disciplinaPorId(s.disciplina_id);
        return `<tr>
          <td><div class="disc-cel">${d ? avatar(d, { tamanho: 30 }) : '<span class="avatar-vazio"></span>'}<span>${esc(d?.nome ?? '(removida)')}</span></div></td>
          <td>${dataRelativa(s, hoje)}</td>
          <td>${formatarMinutos(s.duracao_minutos)}</td>
          <td><span class="selo-status ${s.concluida ? 'ok' : 'aviso'}">${s.concluida ? 'Concluída' : 'Interrompida'}</span></td>
          <td class="acoes-sessao"><button class="btn-icone" data-transferir="${esc(s.id)}" title="Transferir tempo para outra disciplina" aria-label="Transferir tempo para outra disciplina">${icone('trocar', { tamanho: 16 })}</button>
            <button class="btn-icone" data-apagar="${esc(s.id)}" title="Apagar sessão" aria-label="Apagar sessão">${icone('lixeira', { tamanho: 16 })}</button></td>
        </tr>`;
      })
      .join('')}</tbody>
  </table></div>
  ${verTodas && ordenadas.length > limite ? `<button class="btn" data-acao="mais">Mostrar mais (${ordenadas.length - limite})</button>` : ''}`;
}

function insights(sessoes, de, ate) {
  const porDia = minutosPorDiaSemana(sessoes, de, ate);
  const dist = distribuicaoPorDisciplina(sessoes, de, ate);
  if (!dist.length) return '<p class="sutil vazio-card">Estude algumas sessões para ver seus padrões aqui.</p>';
  const melhores = porDia
    .map((m, i) => ({ m, i }))
    .filter((x) => x.m > 0)
    .sort((a, b) => b.m - a.m)
    .slice(0, 2);
  const top = dist[0];
  const dTop = disciplinaPorId(top.id);
  const media = Math.round(dist.reduce((s, x) => s + x.minutos, 0) / Math.max(1, new Set(sessoes.filter((s) => s.data >= de && s.data <= ate).map((s) => s.data)).size));
  return `<div class="insights">
    <div class="insight">${icone('calendario', { tamanho: 22 })}<div><span>Seus melhores dias</span><strong>${melhores.map((x) => NOMES_DIAS[x.i]).join(' e ')}</strong></div></div>
    <div class="insight">${dTop ? avatar(dTop, { tamanho: 30 }) : icone('capelo', { tamanho: 22 })}<div><span>Disciplina mais estudada</span><strong>${esc(dTop?.nome ?? '(removida)')} · ${formatarMinutos(top.minutos)}</strong></div></div>
    <div class="insight">${icone('relogio', { tamanho: 22 })}<div><span>Média por dia estudado</span><strong>${formatarMinutos(media)}</strong></div></div>
  </div>`;
}

function ligar(raiz, ordenadas, hoje) {
  const e = store.estado;
  raiz.querySelectorAll('[data-periodo]').forEach((b) =>
    b.addEventListener('click', () => {
      periodo = Number(b.dataset.periodo);
      renderHistorico(raiz);
    }),
  );
  raiz.querySelector('[data-acao="csv"]')?.addEventListener('click', () => {
    const nomes = new Map(e.disciplinas.map((d) => [d.id, d.nome]));
    baixarArquivo(`sessoes-${hoje}.csv`, '﻿' + sessoesParaCSV(ordenadas, nomes), 'text/csv;charset=utf-8');
  });
  raiz.querySelector('[data-acao="todas"]')?.addEventListener('click', () => {
    verTodas = !verTodas;
    renderHistorico(raiz);
  });
  raiz.querySelector('[data-acao="mais"]')?.addEventListener('click', () => {
    limite += 50;
    renderHistorico(raiz);
  });
  raiz.querySelectorAll('[data-transferir]').forEach((b) =>
    b.addEventListener('click', () => transferir(b.dataset.transferir)),
  );
  raiz.querySelectorAll('[data-apagar]').forEach((b) =>
    b.addEventListener('click', async () => {
      if (!(await confirmar('Apagar esta sessão do histórico?', { ok: 'Apagar', perigo: true }))) return;
      store.atualizar((s) => (s.sessoes = s.sessoes.filter((x) => x.id !== b.dataset.apagar)));
      toast('Sessão apagada.');
    }),
  );
}

/** Janela para passar o tempo de uma sessão (inteiro ou parte) para outra disciplina. */
async function transferir(sessaoId) {
  const e = store.estado;
  const sessao = e.sessoes.find((x) => x.id === sessaoId);
  if (!sessao) return;
  const origem = disciplinaPorId(sessao.disciplina_id);
  const destinos = e.disciplinas.filter((d) => d.id !== sessao.disciplina_id);
  if (!destinos.length) {
    toast('Cadastre outra disciplina para poder transferir o tempo.', 'erro');
    return;
  }
  const total = Number(sessao.duracao_minutos) || 0;
  const r = await abrirDialogo(
    `<form method="dialog" class="dlg dlg-transferir">
      <h3>Transferir tempo estudado</h3>
      <p class="sutil">Sessão de <strong>${formatarMinutos(total)}</strong> registrada em <strong>${esc(origem?.nome ?? '(removida)')}</strong>.</p>
      <label>Passar para
        <select name="destino" required>
          ${destinos.map((d) => `<option value="${esc(d.id)}">${esc(d.nome)}${d.ativa === false ? ' (inativa)' : ''}</option>`).join('')}
        </select>
      </label>
      <label>Minutos a transferir
        <input name="minutos" type="number" min="0.1" max="${total}" step="0.1" value="${total}" required />
      </label>
      <p class="sutil pequeno">Deixe o valor total para mover a sessão inteira. Com menos, a sessão é dividida entre as duas disciplinas.</p>
      <div class="acoes">
        <button value="nao" class="btn" formnovalidate>Cancelar</button>
        <button value="sim" class="btn primario">Transferir</button>
      </div>
    </form>`,
    (d, fechar) => {
      const form = d.querySelector('form');
      form.addEventListener('submit', (ev) => {
        ev.preventDefault();
        if (ev.submitter?.value !== 'sim') return fechar(null);
        if (!form.reportValidity()) return;
        fechar({ destino: form.destino.value, minutos: Number(form.minutos.value) });
      });
    },
  );
  if (!r) return;
  try {
    const novas = transferirSessao(e.sessoes, sessaoId, r.destino, Math.min(r.minutos, total), gerarId());
    store.atualizar((s) => (s.sessoes = novas));
    toast(`${formatarMinutos(Math.min(r.minutos, total))} transferidos para ${disciplinaPorId(r.destino)?.nome ?? 'a disciplina'}.`);
  } catch (err) {
    toast(err.message, 'erro');
  }
}
