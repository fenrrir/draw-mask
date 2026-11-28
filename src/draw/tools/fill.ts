import type { DrawingBoard } from '../board';
import { applyFill, computeFill, parseHex } from '../fill';
import type { StyleState, Tool, ToolPoint } from './types';

/** Balde: pinta a área tocada (ver `fill.ts`). Uma pintura é uma entrada no desfazer. */
export class FillTool implements Tool {
  private at: ToolPoint | null = null;

  constructor(
    private readonly board: DrawingBoard,
    private readonly style: StyleState,
    /** regiões do molde (pele, olhos, lábios, boca) para pintar um ponto vazio */
    private readonly regions: Uint8Array,
  ) {}

  begin(p: ToolPoint): void {
    this.at = p;
  }

  move(): void {}

  /** Pinta no ponto onde o dedo encostou, mesmo que ele tenha escorregado um pouco. */
  end(): void {
    const p = this.at;
    this.at = null;
    if (!p) return;
    const { ctx, width, height } = this.board;
    const img = ctx.getImageData(0, 0, width, height);
    const color = parseHex(this.style.color);
    const t0 = performance.now();
    const result = computeFill(img, this.regions, p.x, p.y, color);
    if (!result) return;
    this.board.begin();
    applyFill(img, result, color);
    const { x0, y0, x1, y1 } = result.bbox;
    ctx.putImageData(img, 0, 0, x0, y0, x1 - x0 + 1, y1 - y0 + 1);
    console.info(`[balde] ${(performance.now() - t0).toFixed(0)} ms`);
    this.board.onChange();
  }

  cancel(): boolean {
    this.at = null;
    return false;
  }
}
