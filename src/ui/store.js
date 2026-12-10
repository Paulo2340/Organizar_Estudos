// Estado da aplicação na interface: carrega, salva e avisa quem precisa re-renderizar.
import { carregar, salvar, usarCronograma } from '../storage.js';
import { montarPlano } from '../logic/plano.js';
import { distribuirDisciplinas } from '../logic/cronograma.js';
import { novaSemente } from '../logic/rng.js';
import { chaveSemana, datasDaSemana, dataISO, indiceDia } from '../logic/datas.js';

let estado = null; // carregado ao escolher um cronograma
const ouvintes = new Set();

export const store = {
  get estado() {
    return estado;
  },
  /** Aplica `fn` ao estado, salva e (por padrão) re-renderiza. */
  atualizar(fn, { renderizar = true } = {}) {
    fn(estado);
    salvar(estado);
    if (renderizar) ouvintes.forEach((f) => f());
  },
  substituir(novo) {
    estado = novo;
    salvar(estado);
    ouvintes.forEach((f) => f());
  },
  /** Troca o cronograma ativo e recarrega o estado dele. */
  abrirCronograma(id) {
    usarCronograma(id);
    estado = carregar();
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

export function planoAtual() {
  const { semana } = hojeInfo();
  return montarPlano({ ...estado, semana });
}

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
