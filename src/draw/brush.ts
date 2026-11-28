export interface BrushState {
  color: string;
  /** espessura base em px do canvas de desenho */
  size: number;
  eraser: boolean;
}

interface Pt {
  x: number;
  y: number;
}

const MAX_UNDO = 10; // cada cópia tem ~4,8 MB (1000 × 1200 × 4)
const PALM_GUARD_MS = 3000; // depois de usar o lápis, ignora dedo no canvas por 3 s

/**
 * Canvas de desenho: Pointer Events com dedo ou Apple Pencil, pressão, borracha e desfazer.
 * É transparente fora dos traços, porque vira a textura da casca.
 */
export class DrawingBoard {
  readonly ctx: CanvasRenderingContext2D;
  state: BrushState = { color: '#e53935', size: 18, eraser: false };
  /** chamado a cada mudança no desenho (para reenviar a textura) */
  onChange: () => void = () => {};

  private undoStack: ImageData[] = [];
  private activePointer: number | null = null;
  private last: Pt = { x: 0, y: 0 };
  private lastMid: Pt = { x: 0, y: 0 };
  private lastWidth = 0;
  private penSeenAt = Number.NEGATIVE_INFINITY;

  constructor(
    readonly canvas: HTMLCanvasElement,
    readonly width: number,
    readonly height: number,
  ) {
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new Error('Canvas 2D indisponível.');
    this.ctx = ctx;
    canvas.addEventListener('pointerdown', (e) => this.down(e));
    canvas.addEventListener('pointermove', (e) => this.move(e));
    canvas.addEventListener('pointerup', (e) => this.up(e));
    canvas.addEventListener('pointercancel', (e) => this.up(e));
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  private toCanvas(e: PointerEvent): Pt {
    const r = this.canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - r.left) * this.width) / r.width,
      y: ((e.clientY - r.top) * this.height) / r.height,
    };
  }

  private widthFor(e: PointerEvent): number {
    const base = this.state.eraser ? this.state.size * 1.6 : this.state.size;
    if (e.pointerType === 'pen' && e.pressure > 0) return base * (0.4 + 1.2 * e.pressure);
    return base;
  }

  private applyStyle(lineWidth: number): void {
    const { ctx } = this;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = lineWidth;
    ctx.globalCompositeOperation = this.state.eraser ? 'destination-out' : 'source-over';
    ctx.strokeStyle = this.state.eraser ? '#000' : this.state.color;
    ctx.fillStyle = ctx.strokeStyle;
  }

  private down(e: PointerEvent): void {
    const now = performance.now();
    if (e.pointerType === 'pen') this.penSeenAt = now;
    else if (e.pointerType === 'touch' && now - this.penSeenAt < PALM_GUARD_MS) return;
    if (this.activePointer !== null) return;

    e.preventDefault();
    this.canvas.setPointerCapture(e.pointerId);
    this.pushUndo();
    this.activePointer = e.pointerId;

    const p = this.toCanvas(e);
    const w = this.widthFor(e);
    this.last = p;
    this.lastMid = p;
    this.lastWidth = w;
    const { ctx } = this;
    ctx.save();
    this.applyStyle(w);
    ctx.beginPath();
    ctx.arc(p.x, p.y, w / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    this.onChange();
  }

  private move(e: PointerEvent): void {
    if (e.pointerId !== this.activePointer) return;
    if (e.pointerType === 'pen') this.penSeenAt = performance.now();
    const coalesced = typeof e.getCoalescedEvents === 'function' ? e.getCoalescedEvents() : [];
    const events = coalesced.length > 0 ? coalesced : [e];
    for (const ev of events) this.segmentTo(this.toCanvas(ev), this.widthFor(ev));
    this.onChange();
  }

  private up(e: PointerEvent): void {
    if (e.pointerId !== this.activePointer) return;
    const { ctx } = this;
    ctx.save();
    this.applyStyle(this.lastWidth);
    ctx.beginPath();
    ctx.moveTo(this.lastMid.x, this.lastMid.y);
    ctx.lineTo(this.last.x, this.last.y);
    ctx.stroke();
    ctx.restore();
    this.activePointer = null;
    if (e.pointerType === 'pen') this.penSeenAt = performance.now();
    this.onChange();
  }

  /** Curva quadrática entre pontos médios: traço liso mesmo com poucos eventos. */
  private segmentTo(p: Pt, w: number): void {
    const mid = { x: (this.last.x + p.x) / 2, y: (this.last.y + p.y) / 2 };
    const { ctx } = this;
    ctx.save();
    this.applyStyle((w + this.lastWidth) / 2);
    ctx.beginPath();
    ctx.moveTo(this.lastMid.x, this.lastMid.y);
    ctx.quadraticCurveTo(this.last.x, this.last.y, mid.x, mid.y);
    ctx.stroke();
    ctx.restore();
    this.last = p;
    this.lastMid = mid;
    this.lastWidth = w;
  }

  private pushUndo(): void {
    this.undoStack.push(this.ctx.getImageData(0, 0, this.width, this.height));
    if (this.undoStack.length > MAX_UNDO) this.undoStack.shift();
  }

  undo(): void {
    const img = this.undoStack.pop();
    if (!img) return;
    this.ctx.putImageData(img, 0, 0);
    this.onChange();
  }

  clear(): void {
    this.pushUndo();
    this.ctx.clearRect(0, 0, this.width, this.height);
    this.onChange();
  }

  /** Começa um desenho novo, sem histórico. */
  reset(): void {
    this.undoStack = [];
    this.ctx.clearRect(0, 0, this.width, this.height);
    this.onChange();
  }

  async load(png: Blob): Promise<void> {
    const bitmap = await createImageBitmap(png);
    this.undoStack = [];
    this.ctx.clearRect(0, 0, this.width, this.height);
    this.ctx.drawImage(bitmap, 0, 0, this.width, this.height);
    bitmap.close();
    this.onChange();
  }

  toBlob(): Promise<Blob> {
    return canvasToBlob(this.canvas, 'image/png');
  }
}

export function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('toBlob falhou'))), type, quality),
  );
}
