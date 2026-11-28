import type { DrawingBoard } from '../board';
import type { StyleState, Tool, ToolPoint } from './types';

interface Pt {
  x: number;
  y: number;
}

/** Pincel e borracha: traço liso com pressão do Pencil. A borracha é 1,6× mais larga. */
export class BrushTool implements Tool {
  private last: Pt = { x: 0, y: 0 };
  private lastMid: Pt = { x: 0, y: 0 };
  private lastWidth = 0;
  private active = false;

  constructor(
    private readonly board: DrawingBoard,
    private readonly style: StyleState,
    private readonly mode: 'paint' | 'erase',
  ) {}

  begin(p: ToolPoint): void {
    this.board.begin();
    this.active = true;
    const w = this.widthFor(p);
    this.last = p;
    this.lastMid = p;
    this.lastWidth = w;
    const { ctx } = this.board;
    ctx.save();
    this.applyStyle(w);
    ctx.beginPath();
    ctx.arc(p.x, p.y, w / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    this.board.onChange();
  }

  move(points: ToolPoint[]): void {
    if (!this.active) return;
    for (const p of points) this.segmentTo(p, this.widthFor(p));
    this.board.onChange();
  }

  end(): void {
    if (!this.active) return;
    this.active = false;
    const { ctx } = this.board;
    ctx.save();
    this.applyStyle(this.lastWidth);
    ctx.beginPath();
    ctx.moveTo(this.lastMid.x, this.lastMid.y);
    ctx.lineTo(this.last.x, this.last.y);
    ctx.stroke();
    ctx.restore();
    this.board.onChange();
  }

  cancel(): boolean {
    if (!this.active) return false;
    this.active = false;
    this.board.abort();
    return true;
  }

  private widthFor(p: ToolPoint): number {
    const base = this.mode === 'erase' ? this.style.size * 1.6 : this.style.size;
    if (p.kind === 'pen' && p.pressure > 0) return base * (0.4 + 1.2 * p.pressure);
    return base;
  }

  private applyStyle(lineWidth: number): void {
    const { ctx } = this.board;
    const erase = this.mode === 'erase';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = lineWidth;
    ctx.globalCompositeOperation = erase ? 'destination-out' : 'source-over';
    ctx.strokeStyle = erase ? '#000' : this.style.color;
    ctx.fillStyle = ctx.strokeStyle;
  }

  /** Curva quadrática entre pontos médios: traço liso mesmo com poucos eventos. */
  private segmentTo(p: Pt, w: number): void {
    const mid = { x: (this.last.x + p.x) / 2, y: (this.last.y + p.y) / 2 };
    const { ctx } = this.board;
    ctx.save();
    this.applyStyle((w + this.lastWidth) / 2);
    ctx.beginPath();
    ctx.moveTo(this.lastMid.x, this.lastMid.y);
    ctx.quadraticCurveTo(this.last.x, this.last.y, mid.x, mid.y);
    ctx.stroke();
    ctx.restore();
    this.last = { x: p.x, y: p.y };
    this.lastMid = mid;
    this.lastWidth = w;
  }
}
