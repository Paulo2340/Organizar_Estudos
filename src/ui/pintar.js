// Atualização de tela: em vez de recriar tudo a cada mudança, compara o HTML novo com o que já
// está na página e altera só as diferenças. Preserva foco, rolagem e deixa as transições acontecerem.
//
// Atributos especiais no HTML:
//   data-chave="x"  identifica o elemento entre uma pintura e outra (listas, blocos que trocam de conteúdo)
//   data-fixo       depois de criado, o conteúdo não é mais tocado enquanto a chave for a mesma (formulários)

const molde = document.createElement('template');
const ultimoHtml = new WeakMap();

export function pintar(raiz, html) {
  if (ultimoHtml.get(raiz) === html) return;
  ultimoHtml.set(raiz, html);
  if (!raiz.firstChild) {
    raiz.innerHTML = html;
    return;
  }
  molde.innerHTML = html;
  casarFilhos(raiz, molde.content);
  molde.innerHTML = '';
}

/** Escuta `evento` em `raiz` uma única vez e chama `fn(elemento, evento)` para quem casar com `seletor`. */
export function ao(raiz, evento, seletor, fn) {
  raiz.addEventListener(evento, (ev) => {
    const el = ev.target.closest?.(seletor);
    if (el && raiz.contains(el) && !el.disabled) fn(el, ev);
  });
}

/** Executa `fn` com uma transição visual entre o antes e o depois (quando o sistema permite). */
export function comTransicao(fn) {
  const reduzido = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!document.startViewTransition || reduzido || document.hidden) return fn();
  document.startViewTransition(fn);
}

const chaveDe = (no) => (no.nodeType === 1 ? no.dataset?.chave || no.id || null : null);

function compativel(a, b) {
  if (a.nodeType !== b.nodeType || a.nodeName !== b.nodeName) return false;
  if (a.nodeType !== 1) return true;
  return !chaveDe(a) && a.classList[0] === b.classList[0];
}

function casarFilhos(pai, novoPai) {
  let porChave = null;
  for (let f = pai.firstElementChild; f; f = f.nextElementSibling) {
    const k = chaveDe(f);
    if (k) (porChave ??= new Map()).set(k, f);
  }
  let atual = pai.firstChild; // tudo antes de `atual` já está pronto
  for (let novo = novoPai.firstChild, prox; novo; novo = prox) {
    prox = novo.nextSibling;
    const k = chaveDe(novo);
    let alvo = null;
    if (k) {
      alvo = porChave?.get(k) ?? null;
      if (alvo && alvo.nodeName !== novo.nodeName) alvo = null;
      if (alvo) porChave.delete(k);
    } else {
      alvo = atual;
      while (alvo && !compativel(alvo, novo)) alvo = alvo.nextSibling;
    }
    if (!alvo) {
      pai.insertBefore(novo, atual);
      continue;
    }
    if (alvo === atual) atual = atual.nextSibling;
    else pai.insertBefore(alvo, atual);
    casar(alvo, novo);
  }
  while (atual) {
    const seguinte = atual.nextSibling;
    atual.remove();
    atual = seguinte;
  }
}

function casar(el, novo) {
  if (el.nodeType !== 1) {
    if (el.nodeValue !== novo.nodeValue) el.nodeValue = novo.nodeValue;
    return;
  }
  if (el.hasAttribute('data-fixo') && novo.hasAttribute('data-fixo')) return;

  for (const { name, value } of novo.attributes) if (el.getAttribute(name) !== value) el.setAttribute(name, value);
  if (el.attributes.length !== novo.attributes.length) {
    for (const { name } of [...el.attributes]) {
      if (name === 'open' && el.nodeName === 'DETAILS') continue; // quem abre e fecha é o usuário
      if (!novo.hasAttribute(name)) el.removeAttribute(name);
    }
  }
  casarFilhos(el, novo);

  // O que o usuário digitou/marcou fica em propriedades, não em atributos.
  if (el.nodeName === 'INPUT') {
    if (el.checked !== novo.checked) el.checked = novo.checked;
    if (el.type !== 'file' && el.value !== novo.value) el.value = novo.value;
  } else if ((el.nodeName === 'SELECT' || el.nodeName === 'TEXTAREA') && el.value !== novo.value) el.value = novo.value;
}
