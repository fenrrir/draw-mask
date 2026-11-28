import { SHAPES, shapeGeometry, type ShapeKind } from '../draw/shapes';
import type { ToolController } from '../draw/tools/controller';
import { paintShape } from '../draw/tools/shape';
import type { ToolId } from '../draw/tools/types';
import { closePopover, openPopover } from './popover';
import { sizeSlider } from './sizeSlider';

/** 8 cores fortes + branco (para desenhar sobre cabelo escuro). */
const SHAPE_NAMES: Record<ShapeKind, string> = {
  circle: 'Círculo',
  ellipse: 'Elipse',
  square: 'Quadrado',
  rect: 'Retângulo',
  triangle: 'Triângulo',
  star: 'Estrela',
  heart: 'Coração',
  line: 'Linha',
};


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
  /** px da tela por px do canvas, para a prévia da espessura mostrar o tamanho real */
  screenScale: () => number = () => 1;
  private readonly colorInput: HTMLInputElement;
  private readonly colorDot: HTMLSpanElement;
  /** o ícone da forma só é redesenhado quando muda (cada um é um canvas novo) */
  private shapeIconKey = '';
  private readonly toolButtons = new Map<ToolId, HTMLButtonElement>();
  private readonly sizeButton: HTMLButtonElement;
  private readonly shapeButton: HTMLButtonElement;
  private readonly sizeDot: HTMLSpanElement;
  private readonly drawModeButton: HTMLButtonElement;

  constructor(
    toolsBar: HTMLElement,
    private readonly tools: ToolController,
    actions: ToolbarActions,
  ) {
    // Cor: o seletor do sistema (no iPad, o do iOS). A bolinha é desenhada pelo app; o input fica
    // invisível por cima dela e recebe o toque (o iOS só abre o seletor com toque no próprio input,
    // e a aparência nativa dele sai oval). Nada de display:none nem click() por código.
    const colorPick = document.createElement('label');
    colorPick.className = 'color-pick';
    this.colorDot = document.createElement('span');
    this.colorDot.className = 'color-dot';
    this.colorInput = document.createElement('input');
    this.colorInput.type = 'color';
    this.colorInput.setAttribute('aria-label', 'Cor');
    this.colorInput.value = tools.style.color;
    const fromInput = () => this.pickColor(this.colorInput.value);
    this.colorInput.addEventListener('input', fromInput);
    this.colorInput.addEventListener('change', fromInput);
    colorPick.append(this.colorDot, this.colorInput);

    const toolDefs: [ToolId, string, string][] = [
      ['brush', '✏️', 'Pincel'],
      ['eraser', '🧽', 'Borracha'],
      ['fill', '🪣', 'Balde'],
    ];
    for (const [id, label, aria] of toolDefs) {
      const b = toolButton(label, aria);
      b.addEventListener('click', () => tools.select(id));
      this.toolButtons.set(id, b);
      toolsBar.append(b);
    }

    // Formas: o botão mostra a forma atual; tocar escolhe a ferramenta e abre as opções.
    this.shapeButton = toolButton('', 'Formas');
    this.shapeButton.addEventListener('click', () => {
      tools.select('shape');
      this.openShapes();
    });
    this.toolButtons.set('shape', this.shapeButton);
    toolsBar.append(this.shapeButton);

    const text = toolButton('🔤', 'Texto');
    text.addEventListener('click', () => tools.select('text'));
    this.toolButtons.set('text', text);
    toolsBar.append(text);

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
    toolsBar.append(colorPick, this.sizeButton, undo, clear, save, gallery, this.drawModeButton);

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

  private openShapes(): void {
    const box = document.createElement('div');
    box.className = 'shape-options';
    const render = () => {
      box.replaceChildren();
      for (const kind of SHAPES) {
        const b = toolButton('', SHAPE_NAMES[kind]);
        b.append(this.shapeIcon(kind, this.tools.style.shapeFilled));
        b.classList.toggle('selected', kind === this.tools.style.shape);
        b.addEventListener('click', () => {
          this.tools.setStyle({ shape: kind });
          closePopover();
        });
        box.append(b);
      }
      const fillRow = document.createElement('div');
      fillRow.className = 'shape-fill';
      for (const filled of [true, false]) {
        const b = toolButton('', filled ? 'Forma cheia' : 'Só o contorno');
        b.append(this.shapeIcon('circle', filled));
        b.classList.toggle('selected', filled === this.tools.style.shapeFilled);
        b.addEventListener('click', () => {
          this.tools.setStyle({ shapeFilled: filled });
          render();
        });
        fillRow.append(b);
      }
      box.append(fillRow);
    };
    render();
    openPopover(this.shapeButton, box);
  }

  /** Ícone da forma, desenhado com a mesma geometria e na cor atual. */
  private shapeIcon(kind: ShapeKind, filled: boolean): HTMLCanvasElement {
    const px = 2; // nitidez em telas retina
    const c = document.createElement('canvas');
    c.width = 36 * px;
    c.height = 36 * px;
    const ctx = c.getContext('2d');
    if (!ctx) return c;
    ctx.scale(px, px);
    const center = { x: 18, y: 18 };
    const corner = kind === 'line' ? { x: 4, y: 32 } : kind === 'ellipse' || kind === 'rect' ? { x: 32, y: 26 } : { x: 18, y: 4 };
    const from = kind === 'line' ? { x: 32, y: 4 } : center;
    const g = shapeGeometry(kind, from, corner, { tap: false, size: 4 });
    if (!g) return c;
    paintShape(ctx, g, { ...this.tools.style, shape: kind, shapeFilled: filled, size: 4 });
    // contorno leve para a cor branca aparecer no botão branco
    if (filled && kind !== 'line') paintShape(ctx, g, { ...this.tools.style, color: 'rgba(0,0,0,0.25)', shapeFilled: false, size: 1 });
    return c;
  }

  private openSizes(): void {
    const eraser = this.tools.current === 'eraser';
    const slider = sizeSlider({
      size: this.tools.style.size,
      color: eraser ? '#bbb' : this.tools.style.color,
      // a borracha apaga 1,6× mais largo que o pincel
      screenScale: this.screenScale() * (eraser ? 1.6 : 1),
      onInput: (size) => this.tools.setStyle({ size }),
    });
    openPopover(this.sizeButton, slider);
  }

  private refresh(): void {
    const { color, size, shape, shapeFilled } = this.tools.style;
    this.colorDot.style.background = color;
    for (const [id, b] of this.toolButtons) b.classList.toggle('selected', id === this.tools.current);
    const iconKey = `${shape}|${shapeFilled}|${color}`;
    if (iconKey !== this.shapeIconKey) {
      this.shapeIconKey = iconKey;
      this.shapeButton.replaceChildren(this.shapeIcon(shape, shapeFilled));
    }
    // Bolinha com a cor e o tamanho atuais (limitada ao botão).
    const d = Math.max(6, Math.min(40, size * 0.8));
    this.sizeDot.style.width = `${d}px`;
    this.sizeDot.style.height = `${d}px`;
    this.sizeDot.style.background = this.tools.current === 'eraser' ? '#bbb' : color;
  }
}
