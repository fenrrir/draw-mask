let openOne: { el: HTMLElement; close(): void } | null = null;

/**
 * Abre um painel flutuante ao lado de `anchor`. Fecha ao tocar fora; esse toque não chega ao papel
 * (não desenha) nem a outro botão. Só um popover fica aberto por vez.
 */
export function openPopover(anchor: HTMLElement, content: HTMLElement, onClose?: () => void): () => void {
  closePopover();
  const el = document.createElement('div');
  el.className = 'popover';
  el.append(content);
  document.body.append(el);
  place(el, anchor);

  const outside = (e: PointerEvent) => {
    if (el.contains(e.target as Node)) return;
    e.stopPropagation();
    e.preventDefault();
    close();
    swallowNextClick();
  };
  const close = () => {
    if (openOne?.el !== el) return;
    openOne = null;
    el.remove();
    document.removeEventListener('pointerdown', outside, true);
    onClose?.();
  };
  document.addEventListener('pointerdown', outside, true);
  openOne = { el, close };
  return close;
}

export function closePopover(): void {
  openOne?.close();
}

/** O clique que segue o toque que fechou o popover também não pode acionar o botão de baixo. */
function swallowNextClick(): void {
  const swallow = (e: MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();
    done();
  };
  const done = () => {
    document.removeEventListener('click', swallow, true);
    window.clearTimeout(timer);
  };
  document.addEventListener('click', swallow, true);
  // Se o toque virou arraste, não haverá clique: para de esperar.
  const timer = window.setTimeout(done, 600);
}

/** Põe o painel ao lado do botão, do lado que tiver mais espaço, sem sair da janela. */
function place(el: HTMLElement, anchor: HTMLElement): void {
  const a = anchor.getBoundingClientRect();
  const p = el.getBoundingClientRect();
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const gap = 10;
  let left: number;
  let top: number;
  const bar = anchor.parentElement;
  const vertical = bar !== null && getComputedStyle(bar).flexDirection.startsWith('column');
  if (vertical) {
    // barra vertical: abre ao lado, onde houver espaço
    left = vw - a.right >= p.width + gap ? a.right + gap : a.left - gap - p.width;
    top = a.top + a.height / 2 - p.height / 2;
  } else {
    // barra horizontal: abre em cima ou embaixo
    left = a.left + a.width / 2 - p.width / 2;
    top = a.top >= p.height + gap ? a.top - gap - p.height : a.bottom + gap;
  }
  el.style.left = `${Math.round(Math.min(Math.max(left, 8), vw - p.width - 8))}px`;
  el.style.top = `${Math.round(Math.min(Math.max(top, 8), vh - p.height - 8))}px`;
}
