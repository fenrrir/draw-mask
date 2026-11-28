import type { ToolController } from '../draw/tools/controller';
import type { ToolId } from '../draw/tools/types';
import { closePopover, openPopover } from './popover';

/** 8 cores fortes + branco (para desenhar sobre cabelo escuro). */
const COLORS = ['#e53935', '#fb8c00', '#fdd835', '#43a047', '#1e88e5', '#8e24aa', '#ec407a', '#212121', '#ffffff'];
/** Espessuras em px do canvas de desenho (33 px ≈ 1 cm no rosto). */
const SIZES = [8, 18, 36];

export interface ToolbarActions {
  undo(): void;
  clear(): void;
  save(): void;
  gallery(): void;
  toggleDrawMode(): void;
}

export function toolButton(label: string, aria: string): HTMLButtonElement {
  const b = document.createElement('button');
  b.className = 'tool';
  b.textContent = label;
  b.setAttribute('aria-label', aria);
  return b;
}

/**
 * Barras do molde: cores numa, ferramentas e ações na outra. A posição das barras (em cima, ao lado)
 * fica no CSS, conforme o modo e a orientação.
 */
export class Toolbar {
  private readonly swatches: HTMLButtonElement[] = [];
  private readonly toolButtons = new Map<ToolId, HTMLButtonElement>();
  private readonly sizeButton: HTMLButtonElement;
  private readonly sizeDot: HTMLSpanElement;
  private readonly drawModeButton: HTMLButtonElement;

  constructor(
    colorsBar: HTMLElement,
    toolsBar: HTMLElement,
    private readonly tools: ToolController,
    actions: ToolbarActions,
  ) {
    for (const color of COLORS) {
      const b = document.createElement('button');
      b.className = 'swatch';
      b.style.background = color;
      b.dataset.color = color;
      b.setAttribute('aria-label', `Cor ${color}`);
      b.addEventListener('click', () => this.pickColor(color));
      this.swatches.push(b);
      colorsBar.append(b);
    }

    const toolDefs: [ToolId, string, string][] = [
      ['brush', '✏️', 'Pincel'],
      ['eraser', '🧽', 'Borracha'],
    ];
    for (const [id, label, aria] of toolDefs) {
      const b = toolButton(label, aria);
      b.addEventListener('click', () => tools.select(id));
      this.toolButtons.set(id, b);
      toolsBar.append(b);
    }

    this.sizeButton = toolButton('', 'Espessura');
    this.sizeDot = document.createElement('span');
    this.sizeDot.className = 'size-dot';
    this.sizeButton.append(this.sizeDot);
    this.sizeButton.addEventListener('click', () => this.openSizes());

    const undo = toolButton('↩️', 'Desfazer');
    undo.addEventListener('click', () => actions.undo());
    const clear = toolButton('🗑️', 'Apagar tudo');
    clear.addEventListener('click', () => actions.clear());
    const save = toolButton('💾', 'Salvar');
    save.addEventListener('click', () => actions.save());
    const gallery = toolButton('🖼️', 'Galeria');
    gallery.addEventListener('click', () => actions.gallery());
    this.drawModeButton = toolButton('⛶', 'Desenho em tela cheia');
    this.drawModeButton.addEventListener('click', () => actions.toggleDrawMode());
    toolsBar.append(this.sizeButton, undo, clear, save, gallery, this.drawModeButton);

    tools.onChange = () => this.refresh();
    this.refresh();
  }

  /** Em tela cheia o botão vira 🪞, para voltar ao espelho. */
  setDrawMode(on: boolean): void {
    this.drawModeButton.textContent = on ? '🪞' : '⛶';
    this.drawModeButton.setAttribute('aria-label', on ? 'Voltar ao espelho' : 'Desenho em tela cheia');
  }

  private pickColor(color: string): void {
    this.tools.setStyle({ color });
    if (this.tools.current === 'eraser') this.tools.select('brush');
  }

  private openSizes(): void {
    const box = document.createElement('div');
    box.className = 'size-options';
    SIZES.forEach((size, i) => {
      const b = toolButton('', `Tamanho ${i + 1}`);
      const dot = document.createElement('span');
      dot.className = 'size-dot';
      const d = 8 + i * 8;
      dot.style.width = `${d}px`;
      dot.style.height = `${d}px`;
      b.append(dot);
      b.classList.toggle('selected', size === this.tools.style.size);
      b.addEventListener('click', () => {
        this.tools.setStyle({ size });
        closePopover();
      });
      box.append(b);
    });
    openPopover(this.sizeButton, box);
  }

  private refresh(): void {
    const { color, size } = this.tools.style;
    for (const b of this.swatches) b.classList.toggle('selected', b.dataset.color === color);
    for (const [id, b] of this.toolButtons) b.classList.toggle('selected', id === this.tools.current);
    // Bolinha com a cor e o tamanho atuais (limitada ao botão).
    const d = Math.max(6, Math.min(40, size * 0.8));
    this.sizeDot.style.width = `${d}px`;
    this.sizeDot.style.height = `${d}px`;
    this.sizeDot.style.background = this.tools.current === 'eraser' ? '#bbb' : color;
  }
}
