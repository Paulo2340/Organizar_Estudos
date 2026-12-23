// Estado da aplicação na interface: carrega, salva e avisa quem precisa re-renderizar.
import { carregar, salvar, usarCronograma } from '../storage.js';
import { montarPlano } from '../logic/plano.js';
import { distribuirDisciplinas } from '../logic/cronograma.js';
import { novaSemente } from '../logic/rng.js';
import { chaveSemana, datasDaSemana, dataISO, indiceDia } from '../logic/datas.js';
import { indexarSessoes } from '../logic/indice.js';

let estado = null; // carregado ao escolher um cronograma
const ouvintes = new Set();
let versao = 0; // muda a cada alteração; invalida o plano em cache

export const store = {
  get estado() {
    return estado;
  },
  /** Aplica `fn` ao estado, salva e (por padrão) re-renderiza. */
  atualizar(fn, { renderizar = true } = {}) {
    fn(estado);
    versao++;
    salvar(estado);
    if (renderizar) ouvintes.forEach((f) => f());
  },
  substituir(novo) {
    estado = novo;
    versao++;
    salvar(estado);
    ouvintes.forEach((f) => f());
  },
  /** Troca o cronograma ativo e recarrega o estado dele. */
  abrirCronograma(id) {
    usarCronograma(id);
    estado = carregar();
    versao++;
    ouvintes.forEach((f) => f());
  },
  ouvir(f) {
    ouvintes.add(f);
  },
};

/** Contexto de "agora": data de hoje, índice do dia, semana corrente. */
export function hojeInfo(agora = new Date()) {
  const semana = chaveSemana(agora);
  return { hoje: dataISO(agora), hojeIdx: indiceDia(agora), semana, datas: datasDaSemana(semana) };
}

let planoEmCache = { chave: null, plano: null };
export function planoAtual() {
  const { semana } = hojeInfo();
  const chave = `${versao}|${semana}`;
  if (planoEmCache.chave !== chave) planoEmCache = { chave, plano: montarPlano({ ...estado, semana }) };
  return planoEmCache.plano;
}

/**
 * Guarda um cálculo feito sobre as sessões e só refaz quando a lista mudar.
 * Vale porque as sessões nunca são editadas no lugar: ou entra uma nova, ou a lista é trocada.
 */
const derivados = { lista: null, tamanho: -1, valores: new Map() };
export function derivar(chave, calcular) {
  const lista = estado.sessoes;
  if (lista !== derivados.lista || lista.length !== derivados.tamanho) {
    derivados.lista = lista;
    derivados.tamanho = lista.length;
    derivados.valores.clear();
  }
  if (!derivados.valores.has(chave)) derivados.valores.set(chave, calcular(lista));
  return derivados.valores.get(chave);
}
export const indiceSessoes = () => derivar('indice', indexarSessoes);

/** Gera o cronograma. Sem `semente`, sorteia uma nova ("Gerar nova semana"). */
export function gerarCronograma(semente = novaSemente()) {
  store.atualizar((e) => {
    const r = distribuirDisciplinas(e.disciplinas, e.config, semente);
    e.cronograma = { ...r, geradoEm: new Date().toISOString() };
    e.ajustes = null;
  });
}

export function disciplinaPorId(id) {
  return estado.disciplinas.find((d) => d.id === id);
}
