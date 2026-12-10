// Validação de disciplinas e configuração (sem dependência de interface).
import { diasDisponiveis } from './cronograma.js';
import { NOMES_DIAS } from './datas.js';

/**
 * @param dados       campos do formulário
 * @param existentes  disciplinas já cadastradas
 * @param config      configuração da semana (para avisos de viabilidade)
 * @returns {{ ok: boolean, erros: Object<campo, mensagem>, avisos: string[], valor: Object }}
 */
export function validarDisciplina(dados, existentes = [], config = null) {
  const erros = {};
  const avisos = [];

  const nome = String(dados.nome ?? '').trim();
  if (!nome) erros.nome = 'Informe o nome da disciplina.';
  else if (nome.length > 80) erros.nome = 'Use no máximo 80 caracteres.';
  else if (existentes.some((d) => d.id !== dados.id && d.nome.trim().toLowerCase() === nome.toLowerCase()))
    erros.nome = `Já existe uma disciplina chamada "${nome}".`;

  const pesoTexto = String(dados.peso ?? '').replace(',', '.').trim();
  const peso = Number(pesoTexto);
  if (pesoTexto === '' || !Number.isFinite(peso)) erros.peso = 'O peso deve ser um número (ex.: 1, 1.5, 2).';
  else if (peso <= 0) erros.peso = 'O peso deve ser maior que zero.';
  else if (peso > 100) erros.peso = 'Use um peso de no máximo 100.';

  const dias = Number(dados.dias_por_semana);
  if (!Number.isInteger(dias) || dias < 1 || dias > 7) erros.dias_por_semana = 'Escolha de 1 a 7 dias por semana.';

  const fixos = [...new Set((dados.dias_fixos || []).map(Number))].sort((a, b) => a - b);
  if (fixos.some((i) => !Number.isInteger(i) || i < 0 || i > 6)) erros.dias_fixos = 'Dia fixo inválido.';
  else if (!erros.dias_por_semana && fixos.length > dias)
    erros.dias_fixos = `Marque no máximo ${dias} dia(s) fixo(s) — igual aos dias por semana.`;

  // Tempo máximo por dia, em minutos (vazio/0 = sem limite).
  const maxTexto = String(dados.maximoMin ?? '').trim();
  const maximoMin = maxTexto === '' ? 0 : Number(maxTexto);
  if (!Number.isFinite(maximoMin) || maximoMin < 0) erros.maximoMin = 'Informe o tempo máximo em minutos (ou deixe vazio).';
  else if (maximoMin > 0 && maximoMin < 5) erros.maximoMin = 'Use pelo menos 5 minutos.';
  else if (maximoMin > 1440) erros.maximoMin = 'O máximo por dia é 24h.';
  if (config && !erros.maximoMin && maximoMin > 0 && config.minimoMin > maximoMin)
    avisos.push(`O tempo máximo (${maximoMin} min) é menor que o mínimo por disciplina (${config.minimoMin} min): vale o máximo.`);

  const cor = String(dados.cor ?? '').trim();
  if (cor && !/^#[0-9a-fA-F]{6}$/.test(cor)) erros.cor = 'Cor inválida (use o formato #RRGGBB).';

  const imagem = typeof dados.imagem === 'string' && dados.imagem ? dados.imagem : null;
  if (imagem && (!/^data:image\/(png|jpe?g|webp|gif);base64,/.test(imagem) || imagem.length > 300_000))
    erros.imagem = 'Imagem inválida ou grande demais.';
  const icone = typeof dados.icone === 'string' && /^[a-zA-Z]{1,30}$/.test(dados.icone) ? dados.icone : null;

  // Modo de planejamento: 'horas' (só peso) ou 'topicos' (meta de páginas/tópicos em N meses).
  const modo = dados.modo === 'topicos' ? 'topicos' : 'horas';
  let meta = null;
  if (modo === 'topicos') {
    const qTexto = String(dados.quantidade ?? '').replace(',', '.').trim();
    const quantidade = Number(qTexto);
    if (qTexto === '' || !Number.isFinite(quantidade) || quantidade <= 0)
      erros.quantidade = 'Informe a quantidade de páginas/tópicos (maior que zero).';
    else if (quantidade > 100000) erros.quantidade = 'Use no máximo 100.000.';
    const mTexto = String(dados.meses ?? '').replace(',', '.').trim();
    const meses = Number(mTexto);
    if (mTexto === '' || !Number.isFinite(meses) || meses <= 0) erros.meses = 'Informe em quantos meses quer terminar.';
    else if (meses > 120) erros.meses = 'Use no máximo 120 meses.';
    const unidade = dados.unidade === 'páginas' ? 'páginas' : 'tópicos';
    if (!erros.quantidade && !erros.meses) meta = { quantidade, meses, unidade };
  }

  if (config && !erros.dias_por_semana) {
    const disp = diasDisponiveis(config);
    if (dias > disp.length)
      avisos.push(`Só há ${disp.length} dia(s) com horas disponíveis; a disciplina ficará em ${disp.length}.`);
    const emFolga = fixos.filter((i) => !disp.includes(i));
    if (emFolga.length) avisos.push(`${emFolga.map((i) => NOMES_DIAS[i]).join(', ')} é folga: esse dia fixo será ignorado.`);
  }

  return {
    ok: Object.keys(erros).length === 0,
    erros,
    avisos,
    valor: {
      nome,
      peso,
      dias_por_semana: dias,
      dias_fixos: fixos,
      maximoMin: Number.isFinite(maximoMin) && maximoMin > 0 ? Math.round(maximoMin) : 0,
      informacoes: String(dados.informacoes ?? ''),
      cor: cor || null,
      icone,
      imagem,
      ativa: dados.ativa !== false,
      modo: meta ? 'topicos' : 'horas',
      meta,
    },
  };
}

export function validarConfig(config) {
  const erros = [];
  const avisos = [];
  const g = Number(config.granularidadeMin);
  if (!Number.isInteger(g) || g < 5 || g > 120) erros.push('A granularidade deve ser um inteiro entre 5 e 120 minutos.');
  config.horasPorDia.forEach((h, i) => {
    const v = Number(h);
    if (!Number.isFinite(v) || v < 0 || v > 24) erros.push(`${NOMES_DIAS[i]}: horas devem estar entre 0 e 24.`);
    else if (g > 0 && Math.round(v * 60) % g !== 0)
      avisos.push(`${NOMES_DIAS[i]}: ${v}h não é múltiplo de ${g} min; a sobra vai para a disciplina de maior peso.`);
  });
  if (config.horarioInicio && !/^([01]\d|2[0-3]):[0-5]\d$/.test(config.horarioInicio))
    erros.push('Horário de início inválido (use HH:MM).');
  const m = Number(config.minimoMin);
  if (!Number.isFinite(m) || m < 0 || m > 240) erros.push('O mínimo por disciplina deve estar entre 0 e 240 min.');
  const p = config.pomodoro;
  for (const [campo, rotulo, max] of [
    ['foco', 'Foco', 180],
    ['pausaCurta', 'Pausa curta', 60],
    ['pausaLonga', 'Pausa longa', 120],
    ['ciclosAtePausaLonga', 'Pomodoros até a pausa longa', 12],
  ]) {
    const v = Number(p[campo]);
    if (!Number.isInteger(v) || v < 1 || v > max) erros.push(`${rotulo}: use um inteiro de 1 a ${max}.`);
  }
  return { ok: erros.length === 0, erros, avisos };
}
