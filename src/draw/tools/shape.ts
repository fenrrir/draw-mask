import type { DrawingBoard } from '../board';
import { shapeGeometry, traceShape, type ShapeGeom } from '../shapes';
import type { StyleState, Tool, ToolPoint } from './types';

/** Pinta a forma (cheia ou só o contorno, com a espessura atual) num contexto. */
export function paintShape(ctx: CanvasRenderingContext2D, g: ShapeGeom, style: StyleState): void {
  ctx.save();
  traceShape(ctx, g);
  if (style.shapeFilled && g.kind !== 'line') {
    ctx.fillStyle = style.color;
    ctx.fill();
  } else {
    ctx.strokeStyle = style.color;
    ctx.lineWidth = style.size;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Formas: o dedo marca o centro e arrasta até o tamanho. Enquanto arrasta, a forma aparece no
 * canvas de prévia (que nunca vai para o rosto); ao soltar, vai para o desenho.
 */
export class ShapeTool implements Tool {
  private anchor: ToolPoint | null = null;
  private last: ToolPoint | null = null;

  constructor(
    private readonly board: DrawingBoard,
    private readonly preview: CanvasRenderingContext2D,
    private readonly style: StyleState,
  ) {}

  begin(p: ToolPoint): void {
    this.anchor = p;
    this.last = p;
  }

  move(points: ToolPoint[]): void {
    if (!this.anchor || points.length === 0) return;
    this.last = points[points.length - 1];
    this.clearPreview();
    const g = shapeGeometry(this.style.shape, this.anchor, this.last, { tap: false, size: this.style.size });
    if (g) paintShape(this.preview, g, this.style);
  }

  end(tap: boolean): void {
    const { anchor, last } = this;
    this.cancel();
    if (!anchor || !last) return;
    const g = shapeGeometry(this.style.shape, anchor, last, { tap, size: this.style.size });
    if (!g) return;
    this.board.begin();
    paintShape(this.board.ctx, g, this.style);
    this.board.onChange();
  }

  cancel(): boolean {
    this.anchor = null;
    this.last = null;
    this.clearPreview();
    return false;
  }

  private clearPreview(): void {
    const c = this.preview.canvas;
    this.preview.clearRect(0, 0, c.width, c.height);
  }
}
