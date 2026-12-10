// Utilitários de interface: escape de HTML, diálogos, toasts, som e notificações.

export function esc(v) {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Escapa o texto e transforma URLs em links clicáveis. */
export function textoComLinks(v) {
  return esc(v).replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" target="_blank" rel="noopener noreferrer">$1</a>');
}

export function barra(pct, cor) {
  const p = Math.max(0, Math.min(100, pct));
  return `<div class="barra" role="progressbar" aria-valuenow="${Math.round(pct)}" aria-valuemin="0" aria-valuemax="100"><span style="width:${p}%;${cor ? `background:${esc(cor)}` : ''}"></span></div>`;
}

const dialogo = () => document.getElementById('dialogo');

export function abrirDialogo(html, aoMontar) {
  return new Promise((resolve) => {
    const d = dialogo();
    d.innerHTML = html;
    let resolvido = false;
    // Resolve na hora (não espera o evento 'close', que pode atrasar com a aba em segundo plano).
    const fechar = (valor) => {
      if (resolvido) return;
      resolvido = true;
      if (d.open) d.close();
      resolve(valor);
    };
    d.onclose = () => fechar(undefined); // Esc ou fechamento externo
    aoMontar(d, fechar);
    d.showModal();
  });
}

export function confirmar(mensagem, { titulo = 'Confirmar', ok = 'Confirmar', cancelar = 'Cancelar', perigo = false } = {}) {
  return abrirDialogo(
    `<form method="dialog" class="dlg">
      <h3>${esc(titulo)}</h3>
      <p>${esc(mensagem)}</p>
      <div class="acoes">
        <button value="nao" class="btn">${esc(cancelar)}</button>
        <button value="sim" class="btn ${perigo ? 'perigo' : 'primario'}" autofocus>${esc(ok)}</button>
      </div>
    </form>`,
    (d, fechar) => {
      d.querySelector('form').addEventListener('submit', (ev) => {
        ev.preventDefault();
        fechar(ev.submitter?.value === 'sim');
      });
    },
  ).then((v) => v === true);
}

/** Pede um texto (multilinha). Resolve com o texto ou null se cancelado. */
export function pedirTexto(titulo, valorInicial = '', { ajuda = '', ok = 'Salvar' } = {}) {
  return abrirDialogo(
    `<form method="dialog" class="dlg">
      <h3>${esc(titulo)}</h3>
      ${ajuda ? `<p class="sutil">${esc(ajuda)}</p>` : ''}
      <textarea name="texto" rows="6">${esc(valorInicial)}</textarea>
      <div class="acoes">
        <button value="nao" class="btn">Agora não</button>
        <button value="sim" class="btn primario">${esc(ok)}</button>
      </div>
    </form>`,
    (d, fechar) => {
      const ta = d.querySelector('textarea');
      setTimeout(() => {
        ta.focus();
        ta.setSelectionRange(ta.value.length, ta.value.length);
      });
      d.querySelector('form').addEventListener('submit', (ev) => {
        ev.preventDefault();
        fechar(ev.submitter?.value === 'sim' ? ta.value : null);
      });
    },
  ).then((v) => (typeof v === 'string' ? v : null));
}

/** Pede um texto curto (uma linha). Resolve com o texto ou null se cancelado. */
export function pedirLinha(titulo, valorInicial = '', { ok = 'Salvar', placeholder = '' } = {}) {
  return abrirDialogo(
    `<form method="dialog" class="dlg">
      <h3>${esc(titulo)}</h3>
      <input name="texto" maxlength="60" value="${esc(valorInicial)}" placeholder="${esc(placeholder)}" required />
      <div class="acoes">
        <button value="nao" class="btn" formnovalidate>Cancelar</button>
        <button value="sim" class="btn primario">${esc(ok)}</button>
      </div>
    </form>`,
    (d, fechar) => {
      const inp = d.querySelector('input');
      setTimeout(() => inp.select());
      d.querySelector('form').addEventListener('submit', (ev) => {
        ev.preventDefault();
        fechar(ev.submitter?.value !== 'nao' && inp.value.trim() ? inp.value.trim() : null);
      });
    },
  ).then((v) => (typeof v === 'string' ? v : null));
}

export function toast(msg, tipo = 'info') {
  const el = document.createElement('div');
  el.className = `toast ${tipo}`;
  el.textContent = msg;
  document.getElementById('toasts').append(el);
  setTimeout(() => el.classList.add('saindo'), 3200);
  setTimeout(() => el.remove(), 3700);
}

let audioCtx = null;
/** Precisa ser chamado uma vez dentro de um clique para o navegador liberar o áudio. */
export function prepararAudio() {
  try {
    audioCtx ??= new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') audioCtx.resume();
  } catch {
    /* sem áudio */
  }
}

export function tocarAlerta() {
  if (!audioCtx) return;
  const t0 = audioCtx.currentTime;
  [0, 0.25, 0.5].forEach((dt, i) => {
    const osc = audioCtx.createOscillator();
    const ganho = audioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.value = i === 2 ? 1046 : 784;
    ganho.gain.setValueAtTime(0.0001, t0 + dt);
    ganho.gain.exponentialRampToValueAtTime(0.25, t0 + dt + 0.02);
    ganho.gain.exponentialRampToValueAtTime(0.0001, t0 + dt + 0.22);
    osc.connect(ganho).connect(audioCtx.destination);
    osc.start(t0 + dt);
    osc.stop(t0 + dt + 0.25);
  });
}

export async function pedirPermissaoNotificacao() {
  if (!('Notification' in window)) return 'indisponivel';
  if (Notification.permission === 'default') return Notification.requestPermission();
  return Notification.permission;
}

export function notificar(titulo, corpo) {
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  try {
    new Notification(titulo, { body: corpo, tag: 'pomodoro' });
  } catch {
    /* alguns navegadores exigem service worker */
  }
}
