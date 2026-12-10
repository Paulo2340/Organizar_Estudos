// Persistência no navegador (localStorage) + backup em arquivo.
import { estadoInicial, normalizarEstado } from './logic/estado.js';

const CHAVE = 'rotina-estudos:v1'; // chave do primeiro cronograma (compatível com versões antigas)
const CHAVE_INDICE = 'rotina-estudos:cronogramas';
const PRINCIPAL = 'principal';

let ativo = PRINCIPAL;
const chaveDe = (id) => (id === PRINCIPAL ? CHAVE : `${CHAVE}:${id}`);

/** Lista de cronogramas: { lista: [{ id, nome }], ultimo }. */
export function lerIndice() {
  let idx = null;
  try {
    idx = JSON.parse(localStorage.getItem(CHAVE_INDICE) || 'null');
  } catch {}
  if (!idx || !Array.isArray(idx.lista) || !idx.lista.length) {
    idx = { lista: [{ id: PRINCIPAL, nome: 'Meu cronograma' }], ultimo: PRINCIPAL };
  }
  return idx;
}

function gravarIndice(idx) {
  try {
    localStorage.setItem(CHAVE_INDICE, JSON.stringify(idx));
  } catch (e) {
    console.error('Falha ao salvar lista de cronogramas', e);
  }
}

export function cronogramaAtivo() {
  return lerIndice().lista.find((c) => c.id === ativo) || null;
}

export function usarCronograma(id) {
  const idx = lerIndice();
  if (!idx.lista.some((c) => c.id === id)) throw new Error('Cronograma não encontrado.');
  ativo = id;
  gravarIndice({ ...idx, ultimo: id });
}

export function criarCronograma(nome) {
  const idx = lerIndice();
  const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  idx.lista.push({ id, nome: nome.trim().slice(0, 60) || 'Novo cronograma' });
  gravarIndice(idx);
  return id;
}

export function renomearCronograma(id, nome) {
  const idx = lerIndice();
  const c = idx.lista.find((x) => x.id === id);
  if (c && nome.trim()) c.nome = nome.trim().slice(0, 60);
  gravarIndice(idx);
}

export function excluirCronograma(id) {
  const idx = lerIndice();
  if (idx.lista.length <= 1) return;
  idx.lista = idx.lista.filter((c) => c.id !== id);
  if (idx.ultimo === id) idx.ultimo = idx.lista[0].id;
  gravarIndice(idx);
  try {
    localStorage.removeItem(chaveDe(id));
  } catch {}
}

export function carregar() {
  try {
    const bruto = localStorage.getItem(chaveDe(ativo));
    return bruto ? normalizarEstado(JSON.parse(bruto)) : estadoInicial();
  } catch (e) {
    console.error('Falha ao carregar dados; começando do zero.', e);
    return estadoInicial();
  }
}

export function salvar(estado) {
  try {
    localStorage.setItem(chaveDe(ativo), JSON.stringify(estado));
    return true;
  } catch (e) {
    console.error('Falha ao salvar', e);
    return false;
  }
}

export function baixarArquivo(nome, conteudo, tipo) {
  const blob = new Blob([conteudo], { type: tipo });
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement('a'), { href: url, download: nome });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportarJSON(estado) {
  return JSON.stringify({ ...estado, exportadoEm: new Date().toISOString() }, null, 2);
}

/** Lança erro com mensagem amigável se o arquivo não for válido. */
export function importarJSON(texto) {
  let obj;
  try {
    obj = JSON.parse(texto);
  } catch {
    throw new Error('O arquivo não é um JSON válido.');
  }
  return normalizarEstado(obj);
}
