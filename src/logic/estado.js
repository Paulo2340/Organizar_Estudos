// Formato dos dados persistidos, valores padrão e normalização (usada ao carregar e ao importar).
import { timerInicial } from './timer.js';

export const VERSAO = 1;

export const CORES = ['#4f7cff', '#e8590c', '#2f9e44', '#ae3ec9', '#d6336c', '#1098ad', '#f59f00', '#5c7cfa', '#0ca678', '#868e96'];

export function configPadrao() {
  return {
    horasPorDia: [8, 8, 8, 8, 8, 4, 0], // seg..dom
    granularidadeMin: 30,
    minimoMin: 30,
    horarioInicio: '08:00', // início sugerido dos estudos ('' = não mostrar horários)
    pomodoro: { foco: 25, pausaCurta: 5, pausaLonga: 15, ciclosAtePausaLonga: 4, som: true, notificacao: true },
  };
}

export function prefsPadrao() {
  return { nome: '', mostrarProgressoDia: true, mostrarProgressoSemanal: true, abrirEmHoje: true, sugerirProxima: true };
}

export function estadoInicial() {
  return {
    versao: VERSAO,
    disciplinas: [],
    config: configPadrao(),
    cronograma: null, // { semente, geradoEm, dias: id[][7], avisos }
    ajustes: null, // { semana, extras: Object[7] }
    sessoes: [],
    conclusoes: {}, // { 'YYYY-MM-DD': { [disciplinaId]: true|false } } — marcação manual que prevalece sobre o tempo estudado
    timer: timerInicial(),
    tema: 'auto', // 'auto' | 'claro' | 'escuro'
    prefs: prefsPadrao(),
  };
}

export function gerarId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

/** Aceita dados possivelmente incompletos/antigos e devolve um estado válido. Lança erro se não for reconhecível. */
export function normalizarEstado(bruto) {
  if (!bruto || typeof bruto !== 'object' || !Array.isArray(bruto.disciplinas)) {
    throw new Error('Arquivo inválido: não contém a lista de disciplinas.');
  }
  const base = estadoInicial();
  const cfg = { ...base.config, ...(bruto.config || {}) };
  cfg.pomodoro = { ...base.config.pomodoro, ...(bruto.config?.pomodoro || {}) };
  if (!Array.isArray(cfg.horasPorDia) || cfg.horasPorDia.length !== 7) cfg.horasPorDia = base.config.horasPorDia;
  cfg.horasPorDia = cfg.horasPorDia.map((h) => Math.max(0, Number(h) || 0));

  const disciplinas = bruto.disciplinas
    .filter((d) => d && d.id != null && d.nome)
    .map((d) => ({
      id: String(d.id),
      nome: String(d.nome),
      peso: Number(d.peso) > 0 ? Number(d.peso) : 1,
      dias_por_semana: Math.min(7, Math.max(1, Math.round(Number(d.dias_por_semana) || 1))),
      dias_fixos: Array.isArray(d.dias_fixos) ? d.dias_fixos.map(Number).filter((i) => i >= 0 && i <= 6) : [],
      maximoMin: Number(d.maximoMin) > 0 ? Math.round(Number(d.maximoMin)) : 0,
      informacoes: String(d.informacoes ?? ''),
      cor: typeof d.cor === 'string' ? d.cor : null,
      icone: typeof d.icone === 'string' && /^[a-zA-Z]{1,30}$/.test(d.icone) ? d.icone : null,
      imagem:
        typeof d.imagem === 'string' && /^data:image\/(png|jpe?g|webp|gif);base64,/.test(d.imagem) && d.imagem.length <= 300_000
          ? d.imagem
          : null,
      ativa: d.ativa !== false,
      ...normalizarModo(d),
    }));

  const sessoes = (Array.isArray(bruto.sessoes) ? bruto.sessoes : [])
    .filter((s) => s && s.disciplina_id != null && /^\d{4}-\d{2}-\d{2}$/.test(s.data))
    .map((s) => ({
      id: String(s.id ?? gerarId()),
      disciplina_id: String(s.disciplina_id),
      data: s.data,
      inicio: String(s.inicio ?? ''),
      duracao_minutos: Math.max(0, Number(s.duracao_minutos) || 0),
      concluida: Boolean(s.concluida),
    }));

  const cronograma =
    bruto.cronograma && Array.isArray(bruto.cronograma.dias) && bruto.cronograma.dias.length === 7
      ? { ...bruto.cronograma, dias: bruto.cronograma.dias.map((l) => (Array.isArray(l) ? l.map(String) : [])) }
      : null;

  return {
    ...base,
    disciplinas,
    config: cfg,
    cronograma,
    ajustes: bruto.ajustes && Array.isArray(bruto.ajustes.extras) ? bruto.ajustes : null,
    sessoes,
    conclusoes: normalizarConclusoes(bruto.conclusoes),
    timer: bruto.timer && typeof bruto.timer === 'object' ? { ...timerInicial(), ...bruto.timer } : timerInicial(),
    tema: ['auto', 'claro', 'escuro'].includes(bruto.tema) ? bruto.tema : 'auto',
    prefs: normalizarPrefs(bruto.prefs),
  };
}

/** Modo de planejamento da disciplina: 'horas' (padrão, só peso) ou 'topicos' (meta de páginas/tópicos). */
function normalizarModo(d) {
  const m = d.meta;
  const quantidade = Number(m?.quantidade);
  const meses = Number(m?.meses);
  if (d.modo !== 'topicos' || !(quantidade > 0) || !(meses > 0)) return { modo: 'horas', meta: null };
  return {
    modo: 'topicos',
    meta: {
      quantidade,
      meses,
      unidade: m.unidade === 'páginas' ? 'páginas' : 'tópicos',
    },
  };
}

export function normalizarPrefs(p) {
  const base = prefsPadrao();
  if (!p || typeof p !== 'object') return base;
  return {
    nome: String(p.nome ?? '').trim().slice(0, 40),
    mostrarProgressoDia: p.mostrarProgressoDia !== false,
    mostrarProgressoSemanal: p.mostrarProgressoSemanal !== false,
    abrirEmHoje: p.abrirEmHoje !== false,
    sugerirProxima: p.sugerirProxima !== false,
  };
}

function normalizarConclusoes(c) {
  const r = {};
  if (!c || typeof c !== 'object') return r;
  for (const [data, mapa] of Object.entries(c)) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(data) || !mapa || typeof mapa !== 'object') continue;
    r[data] = {};
    for (const [id, v] of Object.entries(mapa)) if (typeof v === 'boolean') r[data][String(id)] = v;
  }
  return r;
}
