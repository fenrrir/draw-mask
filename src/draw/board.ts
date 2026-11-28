const MAX_UNDO = 10; // cada cópia tem ~4,8 MB (1000 × 1200 × 4)

/**
 * O documento do desenho: o canvas (transparente fora dos traços, porque vira a textura da casca)
 * e o histórico de desfazer. Quem desenha nele são as ferramentas, em `tools/`.
 */
export class DrawingBoard {
  readonly ctx: CanvasRenderingContext2D;
  /** chamado a cada mudança no desenho (para reenviar a textura) */
  onChange: () => void = () => {};

  private undoStack: ImageData[] = [];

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
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  /** Guarda o estado atual antes de uma edição (uma entrada no desfazer). */
  begin(): void {
    this.undoStack.push(this.ctx.getImageData(0, 0, this.width, this.height));
    if (this.undoStack.length > MAX_UNDO) this.undoStack.shift();
  }

  /** Cancela a edição começada com `begin`, sem deixar rastro no desfazer. */
  abort(): void {
    this.undo();
  }

  undo(): void {
    const img = this.undoStack.pop();
    if (!img) return;
    this.ctx.putImageData(img, 0, 0);
    this.onChange();
  }

  clear(): void {
    this.begin();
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
