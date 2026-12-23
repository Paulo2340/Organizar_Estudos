// Aba "Histórico": painel com estatísticas, gráficos, calendário de consistência, últimas sessões e insights.
import { store, hojeInfo, disciplinaPorId, planoAtual, derivar, indiceSessoes } from './store.js';
import { esc, confirmar, toast, abrirDialogo } from './dom.js';
import { pintar, ao } from './pintar.js';
import { gerarId } from '../logic/estado.js';
import { icone } from './icones.js';
import { avatar } from './avatar.js';
import { topoPagina, topoCard, numeros, vazio } from './componentes.js';
import { baixarArquivo } from '../storage.js';
import { formatarMinutos, lerDataISO, somarDias, dataISO, NOMES_DIAS, ABREV_DIAS, indiceDia } from '../logic/datas.js';
import { sequenciaDeDias, minutosPorSemana, sessoesParaCSV, transferirSessao } from '../logic/sessoes.js';
import { maiorSequencia, distribuicaoPorDisciplina, minutosPorDia, minutosPorDiaSemana, planejadoNoPeriodo } from '../logic/estatisticas.js';
import { minutosNasDatas } from '../logic/indice.js';

let periodo = 30; // dias
let verTodas = false;
let limite = 50;
const SEMANAS_CAL = 20;

const maisRecentes = () =>
  derivar('ordenadas', (l) => [...l].sort((a, b) => (b.inicio || b.data).localeCompare(a.inicio || a.data)));
const dias = (n) => `${n} ${n === 1 ? 'dia' : 'dias'}`;

export function renderHistorico(raiz) {
  const { sessoes } = store.estado;
  const { hoje, semana, datas } = hojeInfo();
  const de = dataISO(somarDias(lerDataISO(hoje), -(periodo - 1)));
  const chave = `${de}|${hoje}`;
  const totaisDia = planoAtual().dias.map((l) => l.reduce((s, x) => s + x.minutos, 0));
  const indice = indiceSessoes();

  const noPeriodo = derivar(`periodo:${chave}`, (l) => l.filter((s) => s.data >= de && s.data <= hoje));
  const dist = derivar(`dist:${chave}`, () => distribuicaoPorDisciplina(noPeriodo, de, hoje));
  const estudado = dist.reduce((s, x) => s + x.minutos, 0);
  const planejado = planejadoNoPeriodo(totaisDia, de, hoje);
  const pctMeta = planejado ? Math.round((estudado / planejado) * 100) : 0;
  const concluidas = derivar('concluidas', (l) => l.filter((s) => s.concluida).length);
  const recorde = derivar('recorde', maiorSequencia);

  pintar(
    raiz,
    `${topoPagina(
      'Histórico',
      'Sua evolução e a constância nos estudos.',
      `<div class="segmentos" role="group" aria-label="Período">
        ${[7, 30, 90].map((p) => `<button class="${p === periodo ? 'ativo' : ''}" data-periodo="${p}" aria-pressed="${p === periodo}">${p} dias</button>`).join('')}
      </div>
      <button class="btn" data-acao="csv" ${sessoes.length ? '' : 'disabled'}>${icone('baixar', { tamanho: 18 })} Exportar CSV</button>`,
    )}
    ${numeros([
      [dias(derivar(`sequencia:${hoje}`, (l) => sequenciaDeDias(l, hoje))), 'Sequência atual', `Recorde: ${dias(recorde)}`],
      [formatarMinutos(minutosNasDatas(indice, [hoje])), 'Estudados hoje'],
      [formatarMinutos(minutosNasDatas(indice, datas)), 'Estudados nesta semana'],
      [concluidas, 'Pomodoros completos', `${sessoes.length - concluidas} interrompidos`],
    ])}

    <div class="hist-grade">
      <div class="hist-coluna">
        <section class="card">
          ${topoCard('Meta do período', `Últimos ${periodo} dias`, `<strong class="pct">${planejado ? `${pctMeta}%` : '—'}</strong>`)}
          <div class="barra larga"><span style="--p:${Math.min(100, pctMeta)}%"></span></div>
          <p class="meta-texto">${
            planejado
              ? `<b>${formatarMinutos(estudado)}</b> estudados de <b>${formatarMinutos(planejado)}</b> planejados. ${textoMeta(pctMeta)}`
              : `<b>${formatarMinutos(estudado)}</b> estudados. Gere o cronograma para ter uma meta.`
          }</p>
          <p class="sutil">${noPeriodo.length} ${noPeriodo.length === 1 ? 'sessão' : 'sessões'} no período.</p>
          ${insights(dist, noPeriodo, de, hoje)}
        </section>
        <section class="card">
          ${topoCard('Calendário', 'Quanto mais forte a cor, mais tempo de estudo no dia')}
          ${calendario(hoje)}
        </section>
      </div>
      <div class="hist-coluna">
        <section class="card">
          ${topoCard('Por disciplina', `Últimos ${periodo} dias`)}
          ${rosca(dist)}
        </section>
        <section class="card">
          ${topoCard('Horas por semana', 'Últimas 8 semanas')}
          ${graficoSemanas(semana)}
        </section>
      </div>
      <section class="card total">
        ${topoCard(
          verTodas ? 'Todas as sessões' : 'Últimas sessões',
          `${sessoes.length} ${sessoes.length === 1 ? 'registrada' : 'registradas'}`,
          sessoes.length > 6 ? `<button class="btn" data-acao="todas">${verTodas ? 'Ver menos' : 'Ver todas'}</button>` : '',
        )}
        ${tabelaSessoes(hoje)}
      </section>
    </div>`,
  );
}

function textoMeta(p) {
  if (p >= 100) return 'Meta alcançada!';
  if (p >= 70) return 'Quase lá.';
  if (p >= 40) return 'Em progresso.';
  return 'Abaixo do planejado.';
}

function graficoSemanas(semana) {
  const porSemana = derivar('semanas', minutosPorSemana);
  const semanas = Array.from({ length: 8 }, (_, i) => dataISO(somarDias(lerDataISO(semana), -7 * (7 - i))));
  const totais = semanas.map((s) => Object.values(porSemana[s] || {}).reduce((a, b) => a + b, 0));
  const escala = Math.max(60, ...totais);
  return `<div class="grafico alto">${semanas
    .map((s, i) => {
      const t = totais[i];
      const fmt = lerDataISO(s).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
      return `<div class="col ${s === semana ? 'destaque' : ''}" title="Semana de ${fmt}: ${formatarMinutos(t)}">
        <div><span style="height:${((t / escala) * 100).toFixed(1)}%"><em>${t ? formatarMinutos(t) : ''}</em></span></div>
        <small>${s === semana ? 'Esta' : fmt}</small>
      </div>`;
    })
    .join('')}</div>`;
}

function rosca(dist) {
  if (!dist.length) return vazio('pizza', 'Nenhum estudo registrado neste período.');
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

function calendario(hoje) {
  const hj = lerDataISO(hoje);
  const inicio = somarDias(hj, -indiceDia(hj) - 7 * (SEMANAS_CAL - 1)); // segunda-feira
  const porDia = derivar(`calendario:${hoje}`, (l) => minutosPorDia(l, dataISO(inicio), hoje));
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

function tabelaSessoes(hoje) {
  const ordenadas = maisRecentes();
  if (!ordenadas.length) return vazio('timer', 'Nenhuma sessão registrada ainda.', '<a class="btn primario" href="#pomodoro">Começar um foco</a>');
  return `<div class="rolagem"><table>
    <thead><tr><th>Disciplina</th><th>Data</th><th>Duração</th><th>Situação</th><th></th></tr></thead>
    <tbody>${ordenadas
      .slice(0, verTodas ? limite : 6)
      .map((s) => {
        const d = disciplinaPorId(s.disciplina_id);
        const id = esc(s.id);
        return `<tr data-chave="sessao-${id}">
          <td><div class="disc-cel">${d ? avatar(d, { tamanho: 28 }) : ''}<span>${esc(d?.nome ?? '(removida)')}</span></div></td>
          <td>${dataRelativa(s, hoje)}</td>
          <td>${formatarMinutos(s.duracao_minutos)}</td>
          <td><span class="selo ${s.concluida ? 'ok' : ''}">${s.concluida ? 'Concluída' : 'Interrompida'}</span></td>
          <td class="acoes-sessao"><button class="btn-icone" data-transferir="${id}" title="Transferir tempo para outra disciplina" aria-label="Transferir tempo para outra disciplina">${icone('trocar', { tamanho: 16 })}</button>
            <button class="btn-icone perigo" data-apagar="${id}" title="Apagar sessão" aria-label="Apagar sessão">${icone('lixeira', { tamanho: 16 })}</button></td>
        </tr>`;
      })
      .join('')}</tbody>
  </table></div>
  ${verTodas && ordenadas.length > limite ? `<button class="btn" data-acao="mais">Mostrar mais (${ordenadas.length - limite})</button>` : ''}`;
}

function insights(dist, noPeriodo, de, ate) {
  if (!dist.length) return '';
  const melhores = minutosPorDiaSemana(noPeriodo, de, ate)
    .map((m, i) => ({ m, i }))
    .filter((x) => x.m > 0)
    .sort((a, b) => b.m - a.m)
    .slice(0, 2);
  const top = dist[0];
  const media = dist.reduce((s, x) => s + x.minutos, 0) / Math.max(1, new Set(noPeriodo.map((s) => s.data)).size);
  return `<dl class="insights">
    <div><dt>Seus melhores dias</dt><dd>${melhores.map((x) => NOMES_DIAS[x.i]).join(' e ')}</dd></div>
    <div><dt>Disciplina mais estudada</dt><dd>${esc(disciplinaPorId(top.id)?.nome ?? '(removida)')}, ${formatarMinutos(top.minutos)}</dd></div>
    <div><dt>Média por dia estudado</dt><dd>${formatarMinutos(media)}</dd></div>
  </dl>`;
}

export function ligarHistorico(raiz) {
  const redesenhar = () => renderHistorico(raiz);
  ao(raiz, 'click', '[data-periodo]', (b) => {
    periodo = Number(b.dataset.periodo);
    redesenhar();
  });
  const acoes = {
    csv: () => {
      const nomes = new Map(store.estado.disciplinas.map((d) => [d.id, d.nome]));
      baixarArquivo(`sessoes-${hojeInfo().hoje}.csv`, '\ufeff' + sessoesParaCSV(maisRecentes(), nomes), 'text/csv;charset=utf-8');
    },
    todas: () => {
      verTodas = !verTodas;
      redesenhar();
    },
    mais: () => {
      limite += 50;
      redesenhar();
    },
  };
  ao(raiz, 'click', '[data-acao]', (b) => acoes[b.dataset.acao]?.());
  ao(raiz, 'click', '[data-transferir]', (b) => transferir(b.dataset.transferir));
  ao(raiz, 'click', '[data-apagar]', async (b) => {
    const id = b.dataset.apagar;
    if (!(await confirmar('Apagar esta sessão do histórico?', { titulo: 'Apagar sessão', ok: 'Apagar', perigo: true }))) return;
    store.atualizar((s) => (s.sessoes = s.sessoes.filter((x) => x.id !== id)));
    toast('Sessão apagada.');
  });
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
