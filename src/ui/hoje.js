// Aba "Hoje": semana no topo (navegação + progresso), plano do dia, foco, disciplinas e grade da semana.
import { store, planoAtual, hojeInfo, gerarCronograma, disciplinaPorId, indiceSessoes, derivar } from './store.js';
import { esc, barra, confirmar, pedirTexto, toast } from './dom.js';
import { pintar, ao } from './pintar.js';
import { icone } from './icones.js';
import { avatar } from './avatar.js';
import { topoPagina, topoCard, alerta, vazio, anel, trilhaCiclos } from './componentes.js';
import { lerRelogio } from './relogio.js';
import { ABREV_DIAS, NOMES_DIAS, formatarMinutos, chaveSemana, indiceDia, lerDataISO } from '../logic/datas.js';
import { pomodorosEquivalentes } from '../logic/horas.js';
import { minutosNasDatas, ciclosNaData, estudadoNaData } from '../logic/indice.js';
import { minutosPlanejadosSemana, horariosSugeridos } from '../logic/plano.js';
import { calcularSaldo, redistribuirSaldo } from '../logic/redistribuicao.js';
import * as C from './pomodoroControle.js';
import { cotaPorEstudo, formatarQtd } from '../logic/metas.js';

// Dia que está sendo visto no plano (navegação temporária pela semana). null = hoje.
let visto = null; // { semana, idx }
let direcao = ''; // lado de onde o plano entra ao trocar de dia
// Matéria sorteada como "próxima a estudar" para cada dia visto (fica fixa até concluir ou sortear outra).
const sorteadas = new Map(); // data 'YYYY-MM-DD' -> disciplinaId

const maiuscula = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const corDe = (d) => esc(d?.cor || 'var(--acento)');
const somar = (lista) => lista.reduce((s, x) => s + x.minutos, 0);

/** Tudo o que a tela (e os cliques nela) precisa saber sobre o momento atual. */
function contexto() {
  const e = store.estado;
  const { hoje, hojeIdx, semana, datas } = hojeInfo();
  if (visto && (visto.semana !== semana || visto.idx === hojeIdx)) visto = null;
  const vIdx = visto ? visto.idx : hojeIdx;
  const vData = datas[vIdx];
  const plano = planoAtual();
  const indice = indiceSessoes();
  return { e, hoje, hojeIdx, semana, datas, vIdx, vData, plano, indice, itens: plano.dias[vIdx], estudado: estudadoNaData(indice, vData) };
}

function saldoDaSemana({ e, semana, plano, datas, hojeIdx }) {
  const gerado = e.cronograma ? new Date(e.cronograma.geradoEm) : null;
  const desdeIdx = gerado && chaveSemana(gerado) === semana ? indiceDia(gerado) : 0;
  const daSemana = derivar(`semana:${semana}`, (l) => l.filter((s) => s.data >= datas[0] && s.data <= datas[6]));
  return calcularSaldo(plano, daSemana, datas, hojeIdx, desdeIdx);
}

export function renderHoje(raiz) {
  const c = contexto();
  const { e, plano } = c;
  const saldo = saldoDaSemana(c);
  // Avisos de um dia específico aparecem só no plano desse dia; os gerais ficam no topo.
  const avisos = [...(e.cronograma?.avisos || []), ...plano.avisos.filter((a) => a.dia == null)];

  pintar(
    raiz,
    `${saudacao(c)}
    ${avisos.map((a) => alerta(esc(a.mensagem))).join('')}
    ${
      plano.foraDoCronograma.length
        ? alerta(
            `Fora do cronograma atual: ${plano.foraDoCronograma.map((d) => `<strong>${esc(d.nome)}</strong>`).join(', ')}. <button class="link" data-acao="regenerar">Regenerar mantendo a semente</button>`,
          )
        : ''
    }
    ${faixaSemana(c)}
    <div class="painel">
      <div class="painel-principal">
        ${cardPlano(c)}
        ${saldo.size ? cardSaldo(e, saldo) : ''}
      </div>
      <div class="painel-lado">
        ${cardFoco(c)}
        ${cardDisciplinas(c)}
      </div>
    </div>
    ${cardSemana(c)}`,
  );
  direcao = '';
}

// ---------- cabeçalho ----------
function saudacao({ e, hojeIdx }) {
  const h = new Date().getHours();
  const texto = h < 5 || h >= 18 ? 'Boa noite' : h < 12 ? 'Bom dia' : 'Boa tarde';
  const nome = e.prefs?.nome;
  const data = new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
  const horas = e.config.horasPorDia[hojeIdx];
  return topoPagina(
    `${texto}${nome ? `, ${esc(nome)}` : ''}`,
    `${esc(maiuscula(data))}. ${horas > 0 ? `Você tem ${formatarMinutos(horas * 60)} para estudar.` : 'Hoje é dia de folga.'}`,
  );
}

// ---------- semana (navegação + progresso) ----------
function faixaSemana({ e, plano, datas, indice, hojeIdx, vIdx }) {
  const progresso = e.prefs?.mostrarProgressoSemanal !== false;
  const comAviso = new Set(plano.avisos.filter((a) => a.dia != null).map((a) => a.dia));
  return `<nav class="faixa-semana" aria-label="Escolher dia da semana">${datas
    .map((data, i) => {
      const feito = minutosNasDatas(indice, [data]);
      const previsto = somar(plano.dias[i]);
      const folga = e.config.horasPorDia[i] <= 0;
      const classes = ['dia', i === vIdx ? 'ativo' : '', i === hojeIdx ? 'eh-hoje' : '', folga ? 'folga' : ''].join(' ');
      const dica = `${NOMES_DIAS[i]}${i === hojeIdx ? ' (hoje)' : ''}: ${formatarMinutos(feito)} estudados de ${formatarMinutos(previsto)} planejados${comAviso.has(i) ? '. Tem avisos' : ''}`;
      return `<button class="${classes}" data-dia="${i}" title="${dica}" aria-label="${dica}" ${i === vIdx ? 'aria-current="date"' : ''}>
        <span class="dia-nome">${ABREV_DIAS[i]} <b>${lerDataISO(data).getDate()}</b>${comAviso.has(i) ? '<i class="dia-aviso"></i>' : ''}</span>
        ${
          progresso
            ? `<span class="dia-tempo">${folga && !feito ? 'folga' : `<b>${formatarMinutos(feito)}</b> de ${formatarMinutos(previsto)}`}</span>
               ${barra(previsto ? (feito / previsto) * 100 : feito ? 100 : 0)}`
            : ''
        }
      </button>`;
    })
    .join('')}</nav>`;
}

// ---------- plano do dia ----------
function rotuloDia(vIdx, hojeIdx) {
  const dif = vIdx - hojeIdx;
  return dif === 0 ? 'hoje' : dif === -1 ? 'ontem' : dif === 1 ? 'amanhã' : NOMES_DIAS[vIdx].toLowerCase();
}

/** Marcação manual prevalece sobre o tempo estudado. */
function situacao(e, vData, item, estudado) {
  const manual = e.conclusoes?.[vData]?.[item.id];
  const porTempo = item.minutos > 0 && estudado >= item.minutos;
  return { porTempo, feito: typeof manual === 'boolean' ? manual : porTempo };
}

function cardPlano(c) {
  const { e, plano, itens, estudado, vIdx, vData, hojeIdx } = c;
  const doDia = plano.avisos.filter((a) => a.dia === vIdx);
  const itensHora = itens.filter((x) => !x.topicos);
  const itensTopico = itens.filter((x) => x.topicos);
  const planejado = somar(itensHora);
  const cumprido = itensHora.reduce((s, x) => s + Math.min(x.minutos, estudado.get(x.id) || 0), 0);
  // Progresso pelo tempo das disciplinas por hora; se o dia só tiver disciplinas por tópicos, pelas marcadas.
  const topicosFeitos = itensTopico.filter((x) => e.conclusoes?.[vData]?.[x.id] === true).length;
  const pct = planejado
    ? Math.round((cumprido / planejado) * 100)
    : itensTopico.length
      ? Math.round((topicosFeitos / itensTopico.length) * 100)
      : 0;
  const horarios = horariosSugeridos(itensHora, e.config.horarioInicio);
  const rot = rotuloDia(vIdx, hojeIdx);
  const ehHoje = vIdx === hojeIdx;

  let corpo;
  if (!e.disciplinas.length) {
    corpo = vazio('livro', 'Cadastre suas disciplinas para montar o plano do dia.', `<a class="btn primario" href="#disciplinas">${icone('mais', { tamanho: 18 })} Adicionar disciplina</a>`);
  } else if (!e.cronograma) {
    corpo = vazio('dado', 'A semana ainda não tem cronograma.', `<button class="btn primario" data-acao="nova-semana">${icone('dado', { tamanho: 18 })} Gerar semana</button>`);
  } else if (!itens.length) {
    corpo = vazio('lua', e.config.horasPorDia[vIdx] > 0 ? `Nenhuma disciplina planejada para ${rot}.` : 'Dia de folga. Descanse!');
  } else {
    const linhas = (lista, comHorario) =>
      `<ul class="itens-plano">${lista.map((item, i) => itemPlano(c, item, comHorario ? horarios[i] : null)).join('')}</ul>`;
    corpo = `
      ${itensHora.length ? faixaDia(c, itensHora, horarios) : ''}
      ${e.prefs?.sugerirProxima !== false ? cardProxima(c) : ''}
      ${itensHora.length ? linhas(itensHora, true) : ''}
      ${itensTopico.length ? `${itensHora.length ? '<h3 class="divisor">Por páginas ou tópicos, fora das horas do dia</h3>' : ''}${linhas(itensTopico, false)}` : ''}`;
  }

  return `
    <section class="card plano">
      ${topoCard(
        ehHoje ? 'Plano de hoje' : `Plano de ${esc(rot)}`,
        planejado ? `${formatarMinutos(cumprido)} cumpridos de ${formatarMinutos(planejado)}` : '',
        itens.length && e.prefs?.mostrarProgressoDia !== false ? `<strong class="pct" aria-label="Progresso do dia">${pct}%</strong>` : '',
      )}
      ${
        ehHoje
          ? ''
          : alerta(`Você está vendo a rotina de <strong>${esc(rot)}</strong>. O que estudar por aqui conta para esse dia.`, {
              ic: 'info',
              classe: 'info',
              acao: `<button class="btn pequeno" data-dia="${hojeIdx}">Voltar para hoje</button>`,
            })
      }
      ${doDia.map((a) => alerta(esc(a.texto || a.mensagem))).join('')}
      <div class="plano-corpo ${direcao}" data-chave="plano-${vData}">${corpo}</div>
      <footer class="rodape-card">
        <a class="btn" href="#disciplinas">${icone('mais', { tamanho: 18 })} Adicionar disciplina</a>
        <a class="link" href="#semana" data-acao="ver-semana">Ver semana completa</a>
      </footer>
    </section>`;
}

/** O dia desenhado em escala: cada bloco tem a largura do tempo planejado e se preenche com o estudado. */
function faixaDia({ e, estudado, vIdx, hojeIdx }, itens, horarios) {
  const total = somar(itens);
  if (!total) return '';
  let agora = '';
  if (vIdx === hojeIdx && horarios[0]) {
    const [h, m] = e.config.horarioInicio.split(':').map(Number);
    const d = new Date();
    const pos = (d.getHours() * 60 + d.getMinutes() - h * 60 - m) / total;
    if (pos >= 0 && pos <= 1) agora = `<i class="agora" style="left:${(pos * 100).toFixed(1)}%" title="Agora"></i>`;
  }
  return `<div class="faixa-dia" aria-hidden="true">
    <div class="blocos">
      ${itens
        .map((x, i) => {
          const d = disciplinaPorId(x.id);
          const p = Math.min(100, Math.round(((estudado.get(x.id) || 0) / x.minutos) * 100));
          return `<div class="bloco ${i ? '' : 'primeiro'} ${i === itens.length - 1 ? 'ultimo' : ''}" data-chave="bloco-${esc(x.id)}" style="--cor:${corDe(d)};flex-grow:${x.minutos}" title="${esc(d.nome)}: ${formatarMinutos(x.minutos)}">
            <span class="cheio" style="--p:${p}%"></span>
            <b>${esc(d.nome)}</b><small>${horarios[i] ? horarios[i].inicio : formatarMinutos(x.minutos)}</small>
          </div>`;
        })
        .join('')}
      ${agora}
    </div>
    ${horarios.length && horarios.at(-1) ? `<span class="fim">até ${horarios.at(-1).fim}</span>` : ''}
  </div>`;
}

// ---------- próxima matéria (sorteio) ----------
const pendentesDoDia = ({ e, itens, estudado, vData }) => itens.filter((x) => !situacao(e, vData, x, estudado.get(x.id) || 0).feito);

/** Sorteia uma pendente, evitando repetir a atual quando houver outra opção. */
function sortearProxima(pendentes, atual = null) {
  const opcoes = pendentes.length > 1 ? pendentes.filter((x) => x.id !== atual) : pendentes;
  return opcoes.length ? opcoes[Math.floor(Math.random() * opcoes.length)].id : null;
}

function cardProxima(c) {
  const { vData } = c;
  const pendentes = pendentesDoDia(c);
  if (!pendentes.length) {
    sorteadas.delete(vData);
    return `<div class="proxima concluida" data-chave="proxima-fim">${icone('checkCirculo', { tamanho: 22 })}<strong>Todas as matérias do dia concluídas. Bom trabalho!</strong></div>`;
  }
  let id = sorteadas.get(vData);
  if (!pendentes.some((x) => x.id === id)) {
    id = sortearProxima(pendentes);
    sorteadas.set(vData, id);
  }
  const d = disciplinaPorId(id);
  const unica = pendentes.length < 2;
  return `
    <div class="proxima" data-chave="proxima-${esc(id)}" style="--cor:${corDe(d)}">
      ${avatar(d, { tamanho: 40 })}
      <div class="proxima-texto"><small>Próxima matéria</small><strong>${esc(d.nome)}</strong></div>
      <button class="btn" data-acao="sortear-proxima" ${unica ? 'disabled' : ''} title="${unica ? 'Só resta esta matéria pendente' : 'Sortear outra matéria pendente'}">${icone('dado', { tamanho: 18 })} Sortear outra</button>
      <button class="btn primario" data-estudar="${esc(d.id)}" title="Começar um foco nesta matéria">${icone('play', { tamanho: 16 })} Estudar</button>
    </div>`;
}

function itemPlano({ e, vData, estudado: mapa }, item, horario) {
  const d = disciplinaPorId(item.id);
  const estudado = mapa.get(item.id) || 0;
  const { porTempo, feito } = situacao(e, vData, item, estudado);
  const pct = item.topicos ? (feito ? 100 : 0) : item.minutos ? Math.min(100, Math.round((estudado / item.minutos) * 100)) : 0;
  const cota = cotaPorEstudo(d);
  const anotacao = (d.informacoes || '').split('\n').find((l) => l.trim());
  const subtitulo = anotacao || (item.topicos ? 'Marque quando concluir' : `Cerca de ${pomodorosEquivalentes(item.minutos, e.config.pomodoro)} pomodoros`);
  const quando = item.topicos
    ? `<strong>${cota ? `${formatarQtd(cota.porEstudo)} ${esc(cota.unidade)}` : '—'}</strong><small>por estudo</small>`
    : `<strong>${horario ? `${horario.inicio} – ${horario.fim}` : formatarMinutos(item.minutos)}</strong><small>${horario ? formatarMinutos(item.minutos) : 'planejado'}${item.extra ? `, +${formatarMinutos(item.extra)} de saldo` : ''}</small>`;
  const progresso = item.topicos ? (estudado ? `${formatarMinutos(estudado)} estudados` : 'Sem tempo fixo') : formatarMinutos(estudado);
  const nome = esc(d.nome);
  return `
    <li class="item-plano ${feito ? 'feito' : ''}" data-chave="item-${esc(d.id)}" style="--cor:${corDe(d)}">
      <button type="button" class="caixa" data-concluir="${esc(d.id)}" data-feito="${feito ? 1 : 0}" data-auto="${porTempo ? 1 : 0}" aria-pressed="${feito}" title="${feito ? 'Concluída. Clique para desfazer' : 'Marcar como concluída'}" aria-label="${feito ? 'Desfazer conclusão de' : 'Concluir'} ${nome}">${icone('check', { tamanho: 16 })}</button>
      ${avatar(d, { tamanho: 42 })}
      <div class="item-texto"><strong>${nome}</strong><small title="${esc(subtitulo)}">${esc(subtitulo)}</small></div>
      <div class="item-quando">${quando}</div>
      <div class="item-prog"><div><small>${progresso}</small><b>${pct}%</b></div>${barra(pct, d.cor)}</div>
      <div class="item-acoes">
        <button class="btn-icone" data-info="${esc(d.id)}" title="Editar informações" aria-label="Editar informações de ${nome}">${icone('lapis', { tamanho: 18 })}</button>
        <button class="btn-icone destaque" data-estudar="${esc(d.id)}" title="Estudar agora (Pomodoro)" aria-label="Estudar ${nome}">${icone('play', { tamanho: 16 })}</button>
      </div>
    </li>`;
}

// ---------- foco ----------
/** Disciplina sugerida para o próximo foco: a do timer, ou a primeira do dia ainda não concluída. */
function disciplinaSugerida({ e, itens, estudado }) {
  if (e.timer.disciplinaId && disciplinaPorId(e.timer.disciplinaId)) return e.timer.disciplinaId;
  const pendente = itens.find((x) => (estudado.get(x.id) || 0) < x.minutos);
  return pendente?.id ?? itens[0]?.id ?? e.disciplinas.find((d) => d.ativa)?.id ?? null;
}

function cardFoco(c) {
  const { e, itens, indice, vData } = c;
  const t = e.timer;
  const meta = pomodorosEquivalentes(somar(itens), e.config.pomodoro);
  const feitos = ciclosNaData(indice, vData);
  const idSug = disciplinaSugerida(c);
  const nome = idSug ? disciplinaPorId(idSug)?.nome : null;
  const parado = t.status === 'parado';
  const emPausa = t.fase !== 'foco' && !parado;
  const { texto, fracao, rotulo } = lerRelogio();
  const b = (acao, ic, txt, classe = '', off = false) =>
    `<button class="btn ${classe}" data-hp="${acao}" ${off ? 'disabled' : ''}>${icone(ic, { tamanho: 16 })} ${txt}</button>`;

  return `
    <section class="card foco fase-${t.fase} ${t.status}">
      ${topoCard('Foco', nome ? esc(nome) : 'Escolha uma disciplina para começar.')}
      <div class="foco-corpo">
        <div class="mostrador">${anel({ id: 'hp-anel', fracao, espessura: 7 })}
          <div><strong id="hp-relogio">${texto}</strong><span id="hp-fase">${rotulo}</span></div>
        </div>
        <div class="foco-meta"><strong>${feitos} de ${meta}</strong><span>ciclos ${vData === c.hoje ? 'hoje' : 'no dia'}</span></div>
      </div>
      ${trilhaCiclos(feitos, meta)}
      <div class="foco-botoes">
        ${
          parado
            ? b('iniciar', 'play', 'Iniciar foco', 'primario', !idSug)
            : `${
                t.status === 'pausado'
                  ? b('retomar', 'play', 'Retomar', 'primario')
                  : emPausa
                    ? b('pular', 'pular', 'Pular pausa', 'primario')
                    : b('pausar', 'pausa', 'Pausar', 'primario')
              }${emPausa && t.status === 'rodando' ? b('pausar', 'pausa', 'Pausar') : ''}${b('encerrar', 'parar', 'Encerrar')}`
        }
      </div>
    </section>`;
}

// ---------- disciplinas ----------
function cardDisciplinas({ e, plano, datas, indice }) {
  const ativas = e.disciplinas.filter((d) => d.ativa);
  return `
    <section class="card">
      ${topoCard('Disciplinas', 'Estudado e planejado na semana')}
      ${
        ativas.length
          ? `<ul class="lista-mini">${ativas
              .map((d) => {
                const est = minutosNasDatas(indice, datas, d.id);
                const pla = minutosPlanejadosSemana(plano, d.id);
                const cota = cotaPorEstudo(d);
                const nDias = plano.dias.filter((dia) => dia.some((x) => x.id === d.id)).length;
                const valor =
                  d.modo === 'topicos'
                    ? `${formatarMinutos(est)}${cota ? `, ${formatarQtd(cota.porEstudo * nDias)} ${esc(cota.unidade)}` : `, ${nDias}x`}`
                    : `<b>${formatarMinutos(est)}</b> de ${formatarMinutos(pla)}`;
                return `<li data-chave="mini-${esc(d.id)}">
                  ${avatar(d, { tamanho: 30 })}
                  <div><span class="nome">${esc(d.nome)}</span><small>${valor}</small>${d.modo === 'topicos' ? '' : barra(pla ? (est / pla) * 100 : 0, d.cor)}</div>
                </li>`;
              })
              .join('')}</ul>`
          : '<p class="sutil">Nenhuma disciplina ativa.</p>'
      }
      <footer class="rodape-card"><a class="link" href="#disciplinas">Ver todas (${e.disciplinas.length})</a></footer>
    </section>`;
}

// ---------- saldo ----------
function cardSaldo(e, saldo) {
  const lista = [...saldo].map(([id, m]) => `<strong>${esc(disciplinaPorId(id)?.nome)}</strong> (${formatarMinutos(m)})`).join(', ');
  return `
    <section class="card saldo" data-chave="saldo">
      ${topoCard(
        'Ficou para trás nesta semana',
        lista,
        `<div class="acoes-linha">
          ${e.ajustes ? '<button class="btn" data-acao="desfazer-ajustes">Desfazer repasses</button>' : ''}
          <button class="btn primario" data-acao="redistribuir">Repassar para os próximos dias</button>
        </div>`,
      )}
    </section>`;
}

// ---------- grade da semana ----------
function cardSemana({ e, plano, hojeIdx, vIdx, datas, indice }) {
  const previsto = plano.dias.reduce((s, dia) => s + somar(dia), 0);
  const feito = minutosNasDatas(indice, datas);
  const bloco = (x) => {
    const d = disciplinaPorId(x.id);
    const cota = x.topicos ? cotaPorEstudo(d) : null;
    const valor = x.topicos ? (cota ? `${formatarQtd(cota.porEstudo)} ${esc(cota.unidade)}` : '') : formatarMinutos(x.minutos);
    const extra = x.extra ? ` +${formatarMinutos(x.extra)}` : '';
    return `<li class="${x.topicos ? 'topicos' : x.minutos >= 90 ? 'alto' : ''}" style="--cor:${corDe(d)};--min:${x.minutos}" title="${esc(d.nome)}: ${valor}${extra ? ` (${extra.trim()} de saldo)` : ''}">
      <b>${esc(d.nome)}</b><small>${valor}${extra ? `<sup>${extra}</sup>` : ''}</small></li>`;
  };
  return `
    <section class="card" id="semana">
      ${topoCard(
        'Rotina da semana',
        `${e.prefs?.mostrarProgressoSemanal !== false ? `${formatarMinutos(feito)} estudados de ${formatarMinutos(previsto)}` : `${formatarMinutos(previsto)} planejadas`}${e.cronograma ? `. Semente ${esc(e.cronograma.semente)}` : ''}`,
        `<button class="btn" data-acao="nova-semana">${icone('dado', { tamanho: 18 })} Gerar nova semana</button>`,
      )}
      ${
        plano.dias.some((d) => d.length)
          ? `<div class="grade-semana">${plano.dias
              .map(
                (dia, i) => `<div class="coluna ${i === hojeIdx ? 'hoje' : ''} ${i === vIdx ? 'visto' : ''}">
                  <button data-dia="${i}" title="Ver o plano de ${NOMES_DIAS[i]}"><b>${ABREV_DIAS[i]}</b><span>${e.config.horasPorDia[i] > 0 ? formatarMinutos(e.config.horasPorDia[i] * 60) : 'folga'}</span></button>
                  <ul>${dia.map(bloco).join('')}</ul>
                </div>`,
              )
              .join('')}</div>`
          : '<p class="sutil">Sem disciplinas no cronograma.</p>'
      }
    </section>`;
}

// ---------- eventos ----------
export function ligarHoje(raiz) {
  const redesenhar = () => renderHoje(raiz);

  ao(raiz, 'click', '[data-dia]', (b) => {
    const { hojeIdx, vIdx, semana } = contexto();
    const i = Number(b.dataset.dia);
    if (i !== vIdx) {
      direcao = i > vIdx ? 'da-direita' : 'da-esquerda';
      visto = i === hojeIdx ? null : { semana, idx: i };
      redesenhar();
    }
    raiz.querySelector('.plano')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  });

  ao(raiz, 'click', '[data-estudar]', async (b) => {
    const { vData, hoje, vIdx, hojeIdx } = contexto();
    const dataAlvo = vData !== hoje ? vData : null;
    if (await C.iniciarFoco(b.dataset.estudar, { dataAlvo })) {
      if (dataAlvo) toast(`O tempo deste foco vai contar para ${rotuloDia(vIdx, hojeIdx)}.`);
      location.hash = '#pomodoro';
    }
  });

  ao(raiz, 'click', '[data-concluir]', (b) => {
    const { vData } = contexto();
    const id = b.dataset.concluir;
    const novo = b.dataset.feito !== '1';
    const igualAoAuto = novo === (b.dataset.auto === '1');
    store.atualizar((s) => {
      s.conclusoes = s.conclusoes || {};
      const dia = (s.conclusoes[vData] = s.conclusoes[vData] || {});
      if (igualAoAuto) delete dia[id];
      else dia[id] = novo;
      if (!Object.keys(dia).length) delete s.conclusoes[vData];
    });
    toast(novo ? 'Atividade marcada como concluída.' : 'Conclusão desfeita.', novo ? 'sucesso' : undefined);
  });

  ao(raiz, 'click', '[data-info]', async (b) => {
    const d = disciplinaPorId(b.dataset.info);
    const novo = await pedirTexto(`Informações de ${d.nome}`, d.informacoes, { ajuda: 'Livro, página atual, capítulo, links…' });
    if (novo !== null) store.atualizar((s) => (s.disciplinas.find((x) => x.id === d.id).informacoes = novo));
  });

  const focos = {
    iniciar: () => {
      const c = contexto();
      C.iniciarFoco(disciplinaSugerida(c), { dataAlvo: c.vData !== c.hoje ? c.vData : null });
    },
    retomar: C.retomar,
    pausar: C.pausar,
    pular: C.pularPausa,
    encerrar: () => C.encerrar(),
  };
  ao(raiz, 'click', '[data-hp]', (b) => focos[b.dataset.hp]());

  const acoes = {
    'nova-semana': async () => {
      const { e } = contexto();
      if (!e.disciplinas.some((d) => d.ativa)) return toast('Cadastre ao menos uma disciplina ativa.', 'erro');
      if (e.cronograma && !(await confirmar('Sortear uma nova distribuição para a semana? A atual será substituída.', { titulo: 'Gerar nova semana', ok: 'Gerar' }))) return;
      gerarCronograma();
      toast('Nova semana gerada!', 'sucesso');
    },
    'ver-semana': (ev) => {
      ev.preventDefault();
      raiz.querySelector('#semana')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    },
    regenerar: () => {
      gerarCronograma(store.estado.cronograma?.semente);
      toast('Cronograma regenerado.');
    },
    'sortear-proxima': () => {
      const c = contexto();
      sorteadas.set(c.vData, sortearProxima(pendentesDoDia(c), sorteadas.get(c.vData)));
      redesenhar();
    },
    redistribuir: () => {
      const c = contexto();
      const { e, plano, hojeIdx, semana } = c;
      const { extras, naoDistribuidas } = redistribuirSaldo(
        saldoDaSemana(c),
        plano,
        hojeIdx,
        e.config.granularidadeMin,
        e.ajustes?.semana === semana ? e.ajustes.extras : null,
      );
      store.atualizar((s) => (s.ajustes = { semana, extras }));
      toast(
        naoDistribuidas.length
          ? `Saldo repassado. Sem dias restantes para: ${naoDistribuidas.map((id) => disciplinaPorId(id)?.nome).join(', ')}.`
          : 'Saldo repassado para os próximos dias.',
        'sucesso',
      );
    },
    'desfazer-ajustes': () => store.atualizar((s) => (s.ajustes = null)),
  };
  ao(raiz, 'click', '[data-acao]', (b, ev) => acoes[b.dataset.acao]?.(ev));
}
