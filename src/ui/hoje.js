// Aba principal (Hoje): painel com plano do dia, progresso semanal, disciplinas, Pomodoro e grade da semana.
import { store, planoAtual, hojeInfo, gerarCronograma, disciplinaPorId } from './store.js';
import { esc, barra, confirmar, pedirTexto, toast } from './dom.js';
import { icone } from './icones.js';
import { avatar } from './avatar.js';
import { ABREV_DIAS, NOMES_DIAS, formatarMinutos, chaveSemana, indiceDia } from '../logic/datas.js';
import { pomodorosEquivalentes } from '../logic/horas.js';
import { minutosEstudados, minutosPorDisciplinaNaData } from '../logic/sessoes.js';
import { minutosPlanejadosSemana, horariosSugeridos } from '../logic/plano.js';
import { calcularSaldo, redistribuirSaldo } from '../logic/redistribuicao.js';
import * as C from './pomodoroControle.js';
import { cotaPorEstudo, formatarQtd } from '../logic/metas.js';

const RAIO_ANEL = 54;
const maiuscula = (s) => s.charAt(0).toUpperCase() + s.slice(1);
export const CIRC_ANEL = 2 * Math.PI * RAIO_ANEL;

// Dia que está sendo visto no "Plano do dia" (navegação temporária pela semana). null = hoje.
let visto = null; // { semana, idx }
// Matéria sorteada como "próxima a estudar" para cada dia visto (fica fixa até concluir ou sortear outra).
const sorteadas = new Map(); // data 'YYYY-MM-DD' -> disciplinaId

export function renderHoje(raiz) {
  const e = store.estado;
  const { hoje, hojeIdx, semana, datas } = hojeInfo();
  const plano = planoAtual();
  if (visto && (visto.semana !== semana || visto.idx === hojeIdx)) visto = null;
  const vIdx = visto ? visto.idx : hojeIdx;
  const vData = datas[vIdx];
  const estudadoHoje = minutosPorDisciplinaNaData(e.sessoes, vData);
  const pc = e.config.pomodoro;

  const gerado = e.cronograma ? new Date(e.cronograma.geradoEm) : null;
  const desdeIdx = gerado && chaveSemana(gerado) === semana ? indiceDia(gerado) : 0;
  const saldo = calcularSaldo(plano, e.sessoes, datas, hojeIdx, desdeIdx);
  // Avisos de um dia específico aparecem só no card do plano desse dia; os gerais ficam no topo.
  const avisos = [...(e.cronograma?.avisos || []), ...plano.avisos.filter((a) => a.dia == null)];
  const avisosDia = plano.avisos.filter((a) => a.dia != null);

  raiz.innerHTML = `
    ${saudacao(e, hojeIdx)}
    ${avisos.map((a) => `<div class="alerta">${icone('alerta', { tamanho: 16 })}<span>${esc(a.mensagem)}</span></div>`).join('')}
    ${
      plano.foraDoCronograma.length
        ? `<div class="alerta">${icone('alerta', { tamanho: 16 })}<span>Fora do cronograma atual: ${plano.foraDoCronograma
            .map((d) => `<strong>${esc(d.nome)}</strong>`)
            .join(', ')}. <button class="link" data-acao="regenerar">Regenerar mantendo a semente</button></span></div>`
        : ''
    }
    <div class="painel">
      ${cardPlanoHoje(e, plano.dias[vIdx], estudadoHoje, pc, vIdx, vData, hojeIdx, avisosDia)}
      ${cardCadastro()}
      ${e.prefs?.mostrarProgressoSemanal !== false ? cardSemanal(e, plano, datas, hojeIdx) : ''}
      ${cardDisciplinas(e, plano, datas)}
      ${cardPomodoro(e, plano.dias[vIdx], vData, pc, estudadoHoje)}
    </div>
    ${saldo.size ? cardSaldo(saldo) : ''}
    ${cardRotinaSemana(plano, hojeIdx, e, vIdx)}
  `;

  ligarEventos(raiz, { e, plano, saldo, hojeIdx, semana, vIdx, vData, hoje });
}

// ---------- cabeçalho ----------
function saudacao(e, hojeIdx) {
  const h = new Date().getHours();
  const [texto, ic] = h < 5 ? ['Boa noite!', 'lua'] : h < 12 ? ['Bom dia!', 'sol'] : h < 18 ? ['Boa tarde!', 'entardecer'] : ['Boa noite!', 'lua'];
  const nome = e.prefs?.nome;
  const comNome = (t) => (nome ? t.replace('!', ', ' + esc(nome) + '!') : t);
  const data = new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
  const horas = e.config.horasPorDia[hojeIdx];
  return `
    <section class="saudacao">
      <div class="saudacao-icone">${icone(ic, { tamanho: 30 })}</div>
      <div>
        <h1>${comNome(texto)} <span class="brilho">${icone('brilho', { tamanho: 26 })}</span></h1>
        <p>${esc(maiuscula(data))} · ${horas > 0 ? `${formatarMinutos(horas * 60)} disponíveis para estudar hoje` : 'hoje é dia de folga 🌴'}</p>
      </div>
    </section>`;
}

function cabecalhoCard(ic, titulo, subtitulo, direita = '') {
  return `
    <header class="card-topo">
      <div class="card-icone">${icone(ic, { tamanho: 22 })}</div>
      <div class="card-titulos"><h2>${titulo}</h2>${subtitulo ? `<p>${subtitulo}</p>` : ''}</div>
      ${direita}
    </header>`;
}

// ---------- plano de hoje ----------
function rotuloDia(vIdx, hojeIdx) {
  const dif = vIdx - hojeIdx;
  return dif === 0 ? 'hoje' : dif === -1 ? 'ontem' : dif === 1 ? 'amanhã' : NOMES_DIAS[vIdx].toLowerCase();
}

function cardPlanoHoje(e, itens, estudadoHoje, pc, vIdx, vData, hojeIdx, avisosDia = []) {
  const doDia = avisosDia.filter((a) => a.dia === vIdx);
  const diasComAviso = new Set(avisosDia.map((a) => a.dia));
  const itensHora = itens.filter((x) => !x.topicos);
  const itensTopico = itens.filter((x) => x.topicos);
  const planejado = itensHora.reduce((s, x) => s + x.minutos, 0);
  const estudado = itensHora.reduce((s, x) => s + Math.min(x.minutos, estudadoHoje.get(x.id) || 0), 0);
  // Progresso pelo tempo das disciplinas por hora; se o dia só tiver disciplinas por tópicos, pelas marcadas.
  const topicosFeitos = itensTopico.filter((x) => e.conclusoes?.[vData]?.[x.id] === true).length;
  const pct = planejado
    ? Math.round((estudado / planejado) * 100)
    : itensTopico.length
      ? Math.round((topicosFeitos / itensTopico.length) * 100)
      : 0;
  const horarios = horariosSugeridos(itensHora, e.config.horarioInicio);
  const rot = rotuloDia(vIdx, hojeIdx);
  const ehHoje = vIdx === hojeIdx;
  const dataCurta = new Date(vData + 'T12:00').toLocaleDateString('pt-BR', { weekday: 'short', day: 'numeric', month: 'short' }).replace(/\./g, '');

  let corpo;
  if (!e.disciplinas.length) {
    corpo = `<div class="vazio-card">${icone('livro', { tamanho: 34 })}<p>Cadastre suas disciplinas para montar o plano do dia.</p><a class="btn primario" href="#disciplinas">${icone('mais', { tamanho: 18 })} Adicionar disciplina</a></div>`;
  } else if (!e.cronograma) {
    corpo = `<div class="vazio-card">${icone('dado', { tamanho: 34 })}<p>Ainda não há cronograma para a semana.</p><button class="btn primario" data-acao="nova-semana">${icone('dado', { tamanho: 18 })} Gerar semana</button></div>`;
  } else if (!itens.length) {
    corpo = `<div class="vazio-card">${icone('lua', { tamanho: 34 })}<p>${e.config.horasPorDia[vIdx] > 0 ? `Nenhuma disciplina planejada para ${rot}.` : 'Dia de folga — descanse!'}</p></div>`;
  } else {
    const linha = (item, horario) =>
      itemPlano(disciplinaPorId(item.id), item, estudadoHoje.get(item.id) || 0, horario, pc, e.conclusoes?.[vData]?.[item.id]);
    const divisor = (texto, ic) =>
      `<li class="divisor-plano" role="separator" aria-label="${texto}">${icone(ic, { tamanho: 14 })}<span>${texto}</span></li>`;
    const ambos = itensHora.length && itensTopico.length;
    corpo = `<ul class="itens-plano">
      ${ambos ? divisor(`Por horas · ${formatarMinutos(planejado)}`, 'relogio') : ''}
      ${itensHora.map((item, i) => linha(item, horarios[i])).join('')}
      ${itensTopico.length ? divisor('Por páginas/tópicos · fora das horas do dia', 'livro') : ''}
      ${itensTopico.map((item) => linha(item, null)).join('')}
    </ul>`;
  }

  return `
    <section class="card area-plano">
      <nav class="nav-dia" aria-label="Escolher dia da semana">
        <button class="btn-icone" data-dia="${vIdx - 1}" ${vIdx === 0 ? 'disabled' : ''} title="Dia anterior" aria-label="Dia anterior"><span class="seta-esq">${icone('chevron', { tamanho: 16 })}</span></button>
        <div class="nav-dia-dias">${ABREV_DIAS.map(
          (n, i) => `<button class="${i === vIdx ? 'ativo' : ''} ${i === hojeIdx ? 'eh-hoje' : ''} ${diasComAviso.has(i) ? 'com-aviso' : ''}" data-dia="${i}" title="${NOMES_DIAS[i]}${i === hojeIdx ? ' (hoje)' : ''}${diasComAviso.has(i) ? ' · tem avisos' : ''}">${n}</button>`,
        ).join('')}</div>
        <button class="btn-icone" data-dia="${vIdx + 1}" ${vIdx === 6 ? 'disabled' : ''} title="Próximo dia" aria-label="Próximo dia"><span class="seta-dir">${icone('chevron', { tamanho: 16 })}</span></button>
      </nav>
      ${
        ehHoje
          ? ''
          : `<div class="alerta info-dia">${icone('info', { tamanho: 16 })}<span>Você está vendo a rotina de <strong>${esc(rot)}</strong>. O tempo estudado aqui (▶) conta para esse dia.</span><button class="btn pequeno" data-dia="${hojeIdx}">Voltar para hoje</button></div>`
      }
      ${cabecalhoCard(
        'prancheta',
        ehHoje ? 'Plano de hoje' : `Plano de ${esc(rot)}`,
        `Sua rotina de estudos para ${esc(rot)} (${esc(maiuscula(dataCurta))}).`,
        itens.length && e.prefs?.mostrarProgressoDia !== false
          ? `<div class="progresso-dia"><div><span>Progresso do dia</span><strong>${pct}%</strong></div>${barra(pct)}</div>`
          : '',
      )}
      ${
        doDia.length
          ? `<div class="avisos-dia" role="note">${icone('alerta', { tamanho: 16 })}<ul>${doDia
              .map((a) => `<li>${esc(a.texto || a.mensagem)}</li>`)
              .join('')}</ul></div>`
          : ''
      }
      ${e.prefs?.sugerirProxima !== false && e.cronograma ? cardProxima(e, itens, estudadoHoje, vData) : ''}
      ${corpo}
      <footer class="card-rodape">
        <a class="btn" href="#disciplinas">${icone('mais', { tamanho: 18 })} Adicionar disciplina</a>
        <a class="link-seta" href="#semana" data-acao="ver-semana">${icone('lista', { tamanho: 18 })} Ver semana completa ${icone('seta', { tamanho: 18 })}</a>
      </footer>
    </section>`;
}

// ---------- próxima matéria (sorteio) ----------
/** Matérias do dia ainda não concluídas (pela marcação manual ou pelo tempo estudado). */
function pendentesDoDia(e, itens, estudadoHoje, vData) {
  return itens.filter((x) => {
    const manual = e.conclusoes?.[vData]?.[x.id];
    if (typeof manual === 'boolean') return !manual;
    return x.topicos || (estudadoHoje.get(x.id) || 0) < x.minutos;
  });
}

/** Sorteia uma pendente, evitando repetir a atual quando houver outra opção. */
function sortearProxima(pendentes, atual = null) {
  const opcoes = pendentes.length > 1 ? pendentes.filter((x) => x.id !== atual) : pendentes;
  return opcoes.length ? opcoes[Math.floor(Math.random() * opcoes.length)].id : null;
}

function cardProxima(e, itens, estudadoHoje, vData) {
  const pendentes = pendentesDoDia(e, itens, estudadoHoje, vData);
  if (!pendentes.length) {
    sorteadas.delete(vData);
    return itens.length
      ? `<div class="proxima-materia concluida">${icone('checkCirculo', { tamanho: 20 })}<span>Todas as matérias do dia concluídas. Bom trabalho!</span></div>`
      : '';
  }
  let id = sorteadas.get(vData);
  if (!pendentes.some((x) => x.id === id)) {
    id = sortearProxima(pendentes);
    sorteadas.set(vData, id);
  }
  const d = disciplinaPorId(id);
  if (!d) return '';
  return `
    <div class="proxima-materia" style="--cor:${esc(d.cor || 'var(--acento)')}">
      ${avatar(d, { tamanho: 36 })}
      <div class="proxima-texto">
        <small>${icone('dado', { tamanho: 14 })} Próxima matéria a estudar</small>
        <strong>${esc(d.nome)}</strong>
      </div>
      <div class="proxima-acoes">
        <button class="btn primario pequeno" data-estudar="${esc(d.id)}" title="Começar um foco nesta matéria">${icone('play', { tamanho: 14 })} Seguir</button>
        <button class="btn pequeno" data-acao="sortear-proxima" ${pendentes.length > 1 ? '' : 'disabled'} title="${pendentes.length > 1 ? 'Sortear outra matéria pendente' : 'Só resta esta matéria pendente'}">${icone('trocar', { tamanho: 14 })} Sortear outra</button>
      </div>
    </div>`;
}

function itemPlano(d, item, estudado, horario, pc, manual) {
  const pct = item.minutos ? Math.min(100, Math.round((estudado / item.minutos) * 100)) : 0;
  const feitoPorTempo = item.minutos > 0 && estudado >= item.minutos;
  const feito = typeof manual === 'boolean' ? manual : feitoPorTempo;
  const primeiraLinha = (d.informacoes || '').split('\n').find((l) => l.trim());
  const cota = cotaPorEstudo(d);
  const subtitulo = primeiraLinha || (item.topicos ? 'Marque quando concluir' : `≈ ${pomodorosEquivalentes(item.minutos, pc)} pomodoros`);
  const hora = item.topicos
    ? `${icone('livro', { tamanho: 18 })}
        <div>${cota ? `${formatarQtd(cota.porEstudo)} ${esc(cota.unidade)}` : '—'}<small>por estudo</small></div>`
    : `${icone('relogio', { tamanho: 18 })}
        <div>${horario ? `${horario.inicio} – ${horario.fim}` : formatarMinutos(item.minutos)}<small>${horario ? `(${formatarMinutos(item.minutos)})` : 'planejado'}${item.extra ? ` · +${formatarMinutos(item.extra)} saldo` : ''}</small></div>`;
  const prog = item.topicos
    ? `<div class="item-prog-topo"><small>${estudado ? `${formatarMinutos(estudado)} estudados` : 'Sem tempo fixo'}</small><span>${feito ? '100%' : '0%'}</span></div>
        ${barra(feito ? 100 : 0, d.cor)}`
    : `<div class="item-prog-topo"><small>${formatarMinutos(estudado)}</small><span>${pct}%</span></div>
        ${barra(pct, d.cor)}`;
  return `
    <li class="item-plano ${feito ? 'feito' : ''}" style="--cor:${esc(d.cor || 'var(--acento)')}">
      <button type="button" class="caixa" data-concluir="${esc(d.id)}" data-feito="${feito ? '1' : '0'}" data-auto="${feitoPorTempo ? '1' : '0'}" title="${feito ? 'Concluída — clique para desfazer' : 'Pendente — clique para marcar como concluída'}" aria-pressed="${feito}" aria-label="${feito ? 'Desfazer conclusão de' : 'Concluir'} ${esc(d.nome)}">${feito ? icone('check', { tamanho: 16 }) : ''}</button>
      ${avatar(d, { tamanho: 44, classe: 'tile' })}
      <div class="item-texto">
        <strong>${esc(d.nome)}</strong>
        <small title="${esc(subtitulo)}">${esc(subtitulo)}</small>
      </div>
      <div class="item-hora">
        ${hora}
      </div>
      <div class="item-prog">
        ${prog}
      </div>
      <div class="item-acoes">
        <button class="btn-icone primario" data-estudar="${esc(d.id)}" title="Estudar agora (Pomodoro)" aria-label="Estudar ${esc(d.nome)}">${icone('play', { tamanho: 16 })}</button>
        <button class="btn-icone" data-info="${esc(d.id)}" title="Editar informações" aria-label="Editar informações de ${esc(d.nome)}">${icone('lapis', { tamanho: 16 })}</button>
      </div>
    </li>`;
}

// ---------- cadastro ----------
function cardCadastro() {
  return `
    <section class="card area-cta cta">
      <div class="card-icone grande">${icone('capelo', { tamanho: 30 })}</div>
      <div class="card-titulos">
        <h2>Cadastre suas disciplinas</h2>
        <p>Organize suas matérias, defina pesos e monte sua rotina.</p>
      </div>
      <a class="btn primario" href="#disciplinas">${icone('mais', { tamanho: 18 })} Adicionar disciplina</a>
    </section>`;
}

// ---------- progresso semanal ----------
function cardSemanal(e, plano, datas, hojeIdx) {
  const estudados = datas.map((d) => minutosEstudados(e.sessoes, { de: d, ate: d }));
  const planejados = plano.dias.map((dia) => dia.reduce((s, x) => s + x.minutos, 0));
  const totalE = estudados.reduce((a, b) => a + b, 0);
  const totalP = planejados.reduce((a, b) => a + b, 0);
  const maxH = Math.max(1, Math.ceil(Math.max(...estudados, ...planejados) / 60));
  const passo = maxH <= 5 ? 1 : maxH <= 10 ? 2 : Math.ceil(maxH / 5);
  const topo = Math.ceil(maxH / passo) * passo;
  const marcas = [];
  for (let h = topo; h >= 0; h -= passo) marcas.push(h);

  return `
    <section class="card area-semanal">
      ${cabecalhoCard(
        'grafico',
        'Progresso semanal',
        'Horas estudadas por dia (a faixa clara é o planejado).',
        `<div class="pilula">Total: <strong>${formatarMinutos(totalE)}</strong> <span class="sutil">/ ${formatarMinutos(totalP)}</span></div>`,
      )}
      <div class="grafico">
        <div class="eixo-y">${marcas.map((h) => `<span>${h} h</span>`).join('')}</div>
        <div class="area-barras">
          <div class="linhas-grade">${marcas.map(() => '<span></span>').join('')}</div>
          ${datas
            .map((_, i) => {
              const folga = e.config.horasPorDia[i] <= 0;
              const hP = (planejados[i] / 60 / topo) * 100;
              const hE = (estudados[i] / 60 / topo) * 100;
              return `
              <div class="col ${i === hojeIdx ? 'hoje' : ''}" title="${NOMES_DIAS[i]}: ${formatarMinutos(estudados[i])} estudados de ${formatarMinutos(planejados[i])} planejados">
                <div class="barras">
                  <span class="planejado" style="height:${hP}%"></span>
                  <span class="estudado" style="height:${hE}%">
                    <em>${estudados[i] ? formatarMinutos(estudados[i]) : folga ? '–' : ''}</em>
                  </span>
                </div>
                <small>${ABREV_DIAS[i]}</small>
              </div>`;
            })
            .join('')}
        </div>
      </div>
    </section>`;
}

// ---------- disciplinas ----------
function cardDisciplinas(e, plano, datas) {
  const ativas = e.disciplinas.filter((d) => d.ativa);
  return `
    <section class="card area-discs">
      ${cabecalhoCard(
        'camadas',
        'Disciplinas',
        'Estudado / planejado na semana.',
      )}
      ${
        ativas.length
          ? `<ul class="lista-mini">${ativas
              .map((d) => {
                const est = minutosEstudados(e.sessoes, { disciplinaId: d.id, de: datas[0], ate: datas[6] });
                const pla = minutosPlanejadosSemana(plano, d.id);
                return `<li style="--cor:${esc(d.cor || 'var(--acento)')}">
                  ${avatar(d, { tamanho: 26 })}<span class="nome">${esc(d.nome)}</span>
                  <span class="pilula pequena">${
                    d.modo === 'topicos'
                      ? `${formatarMinutos(est)}${cotaPorEstudo(d) ? ` · ${formatarQtd(cotaPorEstudo(d).porEstudo)} ${esc(cotaPorEstudo(d).unidade)}/estudo` : ''}`
                      : `${formatarMinutos(est)} / ${formatarMinutos(pla)}`
                  }</span>
                </li>`;
              })
              .join('')}</ul>`
          : '<p class="sutil">Nenhuma disciplina ativa.</p>'
      }
      <footer class="card-rodape"><a class="link-seta pequeno" href="#disciplinas">Ver todas (${e.disciplinas.length}) ${icone('seta', { tamanho: 16 })}</a></footer>
    </section>`;
}

// ---------- pomodoro ----------
/** Disciplina sugerida para o próximo foco: a do timer, ou a primeira de hoje ainda não concluída. */
function disciplinaSugerida(e, itensHoje, estudadoHoje) {
  if (e.timer.disciplinaId && disciplinaPorId(e.timer.disciplinaId)) return e.timer.disciplinaId;
  const pendente = itensHoje.find((x) => (estudadoHoje.get(x.id) || 0) < x.minutos);
  return pendente?.id ?? itensHoje[0]?.id ?? e.disciplinas.find((d) => d.ativa)?.id ?? null;
}

function cardPomodoro(e, itensHoje, hoje, pc, estudadoHoje) {
  const t = e.timer;
  const meta = pomodorosEquivalentes(itensHoje.reduce((s, x) => s + x.minutos, 0), pc);
  const feitos = e.sessoes.filter((s) => s.data === hoje && s.concluida).length;
  const pct = meta ? Math.min(100, Math.round((feitos / meta) * 100)) : 0;
  const idSug = disciplinaSugerida(e, itensHoje, estudadoHoje);
  const nome = idSug ? disciplinaPorId(idSug)?.nome : null;
  const parado = t.status === 'parado';
  const emPausa = t.fase !== 'foco' && !parado;

  const primario = parado
    ? `<button class="btn primario" data-hp="iniciar" ${idSug ? '' : 'disabled'}>${icone('play', { tamanho: 16 })} Iniciar</button>`
    : t.status === 'pausado'
      ? `<button class="btn primario" data-hp="retomar">${icone('play', { tamanho: 16 })} Retomar</button>`
      : emPausa
        ? `<button class="btn primario" data-hp="pular">${icone('pular', { tamanho: 16 })} Pular pausa</button>`
        : `<button class="btn primario" disabled>${icone('play', { tamanho: 16 })} Focando</button>`;

  return `
    <section class="card area-pomo pomo-mini fase-${t.fase} ${parado ? 'parado' : ''}">
      ${cabecalhoCard('timer', 'Pomodoro / Foco', nome ? `Próximo foco: <strong>${esc(nome)}</strong>` : 'Mantenha o foco e estude com ciclos.')}
      <div class="pomo-corpo">
        <div class="anel-pomo">
          <svg viewBox="0 0 128 128" aria-hidden="true">
            <circle class="trilha" cx="64" cy="64" r="${RAIO_ANEL}" />
            <circle class="progresso" id="hp-anel" cx="64" cy="64" r="${RAIO_ANEL}" stroke-dasharray="${CIRC_ANEL}" stroke-dashoffset="0" />
          </svg>
          <div class="anel-texto"><strong id="hp-tempo">--:--</strong><span id="hp-fase">Foco</span></div>
        </div>
        <dl class="pomo-stats">
          <div><dt>${icone('alvo', { tamanho: 18 })} Meta diária</dt><dd>${meta} ciclos</dd></div>
          <div><dt>${icone('checkCirculo', { tamanho: 18 })} Concluídos</dt><dd>${feitos} ciclos</dd></div>
          <div class="com-barra"><dt>${icone('grafico', { tamanho: 18 })} Progresso</dt><dd>${pct}%</dd>${barra(pct)}</div>
        </dl>
      </div>
      <div class="pomo-botoes">
        ${primario}
        <button class="btn" data-hp="pausar" ${t.status === 'rodando' ? '' : 'disabled'}>${icone('pausa', { tamanho: 16 })} Pausar</button>
        <button class="btn" data-hp="encerrar" ${parado ? 'disabled' : ''}>${icone('parar', { tamanho: 16 })} Encerrar</button>
      </div>
    </section>`;
}

// ---------- saldo e grade ----------
function cardSaldo(saldo) {
  const e = store.estado;
  const lista = [...saldo].map(([id, m]) => `<strong>${esc(disciplinaPorId(id)?.nome)}</strong> (${formatarMinutos(m)})`).join(', ');
  return `
    <section class="card saldo">
      ${cabecalhoCard('alerta', 'Saldo pendente da semana', `Não cumprido nos dias anteriores: ${lista}.`)}
      <div class="acoes-linha">
        <button class="btn primario" data-acao="redistribuir">Repassar para os próximos dias</button>
        ${e.ajustes ? '<button class="btn" data-acao="desfazer-ajustes">Desfazer repasses</button>' : ''}
      </div>
    </section>`;
}

function cardRotinaSemana(plano, hojeIdx, e, vIdx) {
  const ids = [];
  plano.dias.forEach((dia) => dia.forEach((x) => !ids.includes(x.id) && ids.push(x.id)));
  const ordem = e.disciplinas.filter((d) => ids.includes(d.id));
  const classe = (i) => [i === hojeIdx ? 'hoje' : '', i === vIdx && i !== hojeIdx ? 'visto' : '', e.config.horasPorDia[i] <= 0 ? 'folga' : ''].join(' ');
  const ordemHora = ordem.filter((d) => d.modo !== 'topicos');
  const ordemTopico = ordem.filter((d) => d.modo === 'topicos');
  const divisorGrade = (texto) => `<tr class="divisor-grade"><th colspan="9">${esc(texto)}</th></tr>`;
  const linhaGrade = (d) => {
    const cota = cotaPorEstudo(d);
    const nDias = plano.dias.filter((dia) => dia.some((y) => y.id === d.id)).length;
    const celula = (x) =>
      x.topicos
        ? cota
          ? `${formatarQtd(cota.porEstudo)} ${esc(cota.unidade.slice(0, 3))}.`
          : '✓'
        : `${formatarMinutos(x.minutos)}${x.extra ? '<sup>+</sup>' : ''}`;
    const total = d.modo === 'topicos'
      ? cota
        ? `${formatarQtd(cota.porEstudo * nDias)} ${esc(cota.unidade.slice(0, 3))}.`
        : `${nDias}x`
      : formatarMinutos(minutosPlanejadosSemana(plano, d.id));
    return `<tr>
      <th><span class="ponto" style="background:${esc(d.cor || 'var(--acento)')}"></span>${esc(d.nome)}</th>
      ${plano.dias
        .map((dia, i) => {
          const x = dia.find((y) => y.id === d.id);
          return `<td class="${classe(i)}">${x ? `<span class="celula" style="--cor:${esc(d.cor || 'var(--acento)')}">${celula(x)}</span>` : '<span class="sutil">—</span>'}</td>`;
        })
        .join('')}
      <td><strong>${total}</strong></td>
    </tr>`;
  };
  const tabela = !ordem.length
    ? '<p class="sutil">Sem disciplinas no cronograma.</p>'
    : `<div class="tabela-rolagem">
      <table class="grade">
        <thead><tr><th>Disciplina</th>${ABREV_DIAS.map(
          (n, i) => `<th class="${classe(i)} clicavel" data-dia="${i}" title="Ver o plano de ${NOMES_DIAS[i]}">${n}<small>${e.config.horasPorDia[i] > 0 ? formatarMinutos(e.config.horasPorDia[i] * 60) : 'folga'}</small></th>`,
        ).join('')}<th>Semana</th></tr></thead>
        <tbody>
          ${ordemHora.length && ordemTopico.length ? divisorGrade('Por horas') : ''}
          ${ordemHora.map(linhaGrade).join('')}
          ${ordemTopico.length ? divisorGrade('Por páginas/tópicos (fora das horas do dia)') : ''}
          ${ordemTopico.map(linhaGrade).join('')}
        </tbody>
      </table>
    </div>`;
  return `
    <section class="card" id="semana">
      ${cabecalhoCard(
        'calendario',
        'Rotina da semana',
        e.cronograma ? `Horas planejadas por dia · semente <code>${e.cronograma.semente}</code>` : 'Horas planejadas por dia',
        `<button class="btn primario" data-acao="nova-semana">${icone('dado', { tamanho: 18 })} Gerar nova semana</button>`,
      )}
      ${tabela}
    </section>`;
}

// ---------- eventos ----------
function ligarEventos(raiz, { e, plano, saldo, hojeIdx, semana, vIdx, vData, hoje }) {
  raiz.querySelectorAll('[data-dia]').forEach((b) =>
    b.addEventListener('click', () => {
      const i = Number(b.dataset.dia);
      if (i < 0 || i > 6) return;
      visto = i === hojeIdx ? null : { semana, idx: i };
      renderHoje(raiz);
      raiz.querySelector('.area-plano')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }),
  );
  const dataAlvo = vData !== hoje ? vData : null;
  raiz.querySelectorAll('[data-acao="nova-semana"]').forEach((b) =>
    b.addEventListener('click', async () => {
      if (!e.disciplinas.some((d) => d.ativa)) return toast('Cadastre ao menos uma disciplina ativa.', 'erro');
      if (e.cronograma && !(await confirmar('Sortear uma nova distribuição para a semana? A atual será substituída.', { ok: 'Gerar' }))) return;
      gerarCronograma();
      toast('Nova semana gerada!', 'sucesso');
    }),
  );
  raiz.querySelector('[data-acao="ver-semana"]')?.addEventListener('click', (ev) => {
    ev.preventDefault();
    raiz.querySelector('#semana')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
  raiz.querySelector('[data-acao="regenerar"]')?.addEventListener('click', () => {
    gerarCronograma(e.cronograma?.semente);
    toast('Cronograma regenerado.');
  });
  raiz.querySelectorAll('[data-estudar]').forEach((b) =>
    b.addEventListener('click', async () => {
      if (await C.iniciarFoco(b.dataset.estudar, { dataAlvo })) {
        if (dataAlvo) toast(`O tempo deste foco vai contar para ${rotuloDia(vIdx, hojeIdx)}.`);
        location.hash = '#pomodoro';
      }
    }),
  );
  raiz.querySelector('[data-acao="sortear-proxima"]')?.addEventListener('click', () => {
    const pendentes = pendentesDoDia(e, plano.dias[vIdx], minutosPorDisciplinaNaData(e.sessoes, vData), vData);
    sorteadas.set(vData, sortearProxima(pendentes, sorteadas.get(vData)));
    renderHoje(raiz);
  });
  raiz.querySelectorAll('[data-concluir]').forEach((b) =>
    b.addEventListener('click', () => {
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
    }),
  );
  raiz.querySelectorAll('[data-info]').forEach((b) =>
    b.addEventListener('click', async () => {
      const d = disciplinaPorId(b.dataset.info);
      const novo = await pedirTexto(`Informações — ${d.nome}`, d.informacoes, { ajuda: 'Livro, página atual, capítulo, links…' });
      if (novo !== null) store.atualizar((s) => (s.disciplinas.find((x) => x.id === d.id).informacoes = novo));
    }),
  );

  const acoesPomo = {
    iniciar: () => {
      const id = disciplinaSugerida(e, plano.dias[vIdx], minutosPorDisciplinaNaData(e.sessoes, vData));
      C.iniciarFoco(id, { dataAlvo });
    },
    retomar: C.retomar,
    pausar: C.pausar,
    pular: C.pularPausa,
    encerrar: () => C.encerrar(),
  };
  raiz.querySelectorAll('[data-hp]').forEach((b) => b.addEventListener('click', () => acoesPomo[b.dataset.hp]()));

  raiz.querySelector('[data-acao="redistribuir"]')?.addEventListener('click', () => {
    const { extras, naoDistribuidas } = redistribuirSaldo(
      saldo,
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
  });
  raiz.querySelector('[data-acao="desfazer-ajustes"]')?.addEventListener('click', () => {
    store.atualizar((s) => (s.ajustes = null));
  });
}
