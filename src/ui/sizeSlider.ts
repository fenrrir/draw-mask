import { sizeFromT, tFromSize } from './sizeScale';

/**
 * Controle de espessura em forma de cunha (fino à esquerda, grosso à direita), grande para o dedo.
 * Feito à mão: o pegador do `<input type="range">` é pequeno demais no iPad.
 * `preview` mostra a bolinha no tamanho que o traço terá na tela, com o zoom atual.
 */
export function sizeSlider(opts: {
  size: number;
  color: string;
  /** px da tela por px do canvas (zoom atual do papel) */
  screenScale: number;
  onInput(size: number): void;
}): HTMLElement {
  const box = document.createElement('div');
  box.className = 'size-slider';

  const preview = document.createElement('div');
  preview.className = 'size-preview';
  const dot = document.createElement('span');
  dot.className = 'size-dot';
  dot.style.background = opts.color;
  preview.append(dot);

  const track = document.createElement('div');
  track.className = 'size-track';
  track.setAttribute('role', 'slider');
  track.setAttribute('aria-label', 'Espessura');
  const wedge = document.createElement('div');
  wedge.className = 'size-wedge';
  const thumb = document.createElement('div');
  thumb.className = 'size-thumb';
  track.append(wedge, thumb);
  box.append(preview, track);

  const show = (size: number) => {
    thumb.style.left = `${tFromSize(size) * 100}%`;
    const d = Math.max(4, Math.min(96, size * opts.screenScale));
    dot.style.width = `${d}px`;
    dot.style.height = `${d}px`;
  };
  show(opts.size);

  const setFrom = (clientX: number) => {
    const r = track.getBoundingClientRect();
    const size = Math.round(sizeFromT((clientX - r.left) / r.width));
    show(size);
    opts.onInput(size);
  };
  track.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    track.setPointerCapture(e.pointerId);
    setFrom(e.clientX);
  });
  track.addEventListener('pointermove', (e) => {
    if (track.hasPointerCapture(e.pointerId)) setFrom(e.clientX);
  });
  return box;
}
