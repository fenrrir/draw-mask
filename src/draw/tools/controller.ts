import type { DrawingBoard } from '../board';
import { BrushTool } from './brush';
import type { StyleState, Tool, ToolId } from './types';

/** Guarda o estilo e a ferramenta ativa; a barra de ferramentas troca, o roteador usa. */
export class ToolController {
  readonly style: StyleState = { color: '#e53935', size: 18 };
  /** chamado quando a ferramenta ou o estilo mudam (para atualizar a barra) */
  onChange: () => void = () => {};

  private currentId: ToolId = 'brush';
  private readonly tools: Record<ToolId, Tool>;

  constructor(board: DrawingBoard) {
    this.tools = {
      brush: new BrushTool(board, this.style, 'paint'),
      eraser: new BrushTool(board, this.style, 'erase'),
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
    this.currentId = id;
    this.onChange();
  }

  setStyle(patch: Partial<StyleState>): void {
    Object.assign(this.style, patch);
    this.onChange();
  }

  /** Cancela o gesto em andamento (ao abrir outro desenho, por exemplo). */
  cancel(): void {
    this.tool.cancel();
  }
}
