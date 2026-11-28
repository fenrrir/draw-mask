import type { DrawingBoard } from '../board';
import { BrushTool } from './brush';
import { FillTool } from './fill';
import { ShapeTool } from './shape';
import { TextTool, type TextInput } from './text';
import type { StyleState, Tool, ToolId } from './types';

/** Guarda o estilo e a ferramenta ativa; a barra de ferramentas troca, o roteador usa. */
export class ToolController {
  readonly style: StyleState = { color: '#e53935', size: 18, shape: 'circle', shapeFilled: true };
  /** chamado quando a ferramenta ou o estilo mudam (para atualizar a barra) */
  onChange: () => void = () => {};

  private currentId: ToolId = 'brush';
  private readonly tools: Record<ToolId, Tool>;

  /**
   * `preview`: canvas por cima do desenho para a prévia das formas (nunca vai para o rosto).
   * `regions`: mapa de regiões do molde, para o balde. `textInput`: a barra de digitação.
   */
  constructor(board: DrawingBoard, preview: HTMLCanvasElement, regions: Uint8Array, textInput: TextInput) {
    preview.width = board.width;
    preview.height = board.height;
    const previewCtx = preview.getContext('2d');
    if (!previewCtx) throw new Error('Canvas 2D indisponível.');
    this.tools = {
      brush: new BrushTool(board, this.style, 'paint'),
      eraser: new BrushTool(board, this.style, 'erase'),
      fill: new FillTool(board, this.style, regions),
      shape: new ShapeTool(board, previewCtx, this.style),
      text: new TextTool(board, previewCtx, this.style, textInput),
    };
  }

  get current(): ToolId {
    return this.currentId;
  }

  get tool(): Tool {
    return this.tools[this.currentId];
  }

  select(id: ToolId): void {
    if (id === this.currentId) return;
    this.tool.cancel();
    this.tool.deactivate?.(true);
    this.currentId = id;
    this.onChange();
  }

  setStyle(patch: Partial<StyleState>): void {
    Object.assign(this.style, patch);
    this.tool.restyle?.();
    this.onChange();
  }

  /**
   * Interrompe só o gesto em andamento (antes de desfazer); um texto em edição continua.
   * Devolve true se isso já apagou um traço do desenho (aí o desfazer não precisa fazer mais nada).
   */
  interrupt(): boolean {
    return this.tool.cancel();
  }

  /** Grava o que estiver pendente (texto em edição) antes de salvar, abrir a galeria ou fotografar. */
  flush(): void {
    this.tool.deactivate?.(true);
  }

  /** Cancela o gesto em andamento e o que estiver pendente (ao abrir outro desenho). */
  cancel(): void {
    this.tool.cancel();
    this.tool.deactivate?.(false);
  }
}
