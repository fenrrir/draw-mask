import type { DrawingBoard } from '../board';
import { layoutText, type TextLayout } from '../text';
import type { StyleState, Tool, ToolPoint } from './types';

/** Campo de digitação (a barra no alto da tela); fica fora do papel, no `ui/`. */
export interface TextInput {
  open(onInput: (text: string) => void, onDone: (commit: boolean) => void): void;
  close(): void;
}

const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

function drawText(ctx: CanvasRenderingContext2D, layout: TextLayout, color: string): void {
  ctx.save();
  ctx.font = `bold ${layout.fontPx}px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  for (const line of layout.lines) ctx.fillText(line.text, line.x, line.y);
  ctx.restore();
}

/**
 * Texto: a criança toca no papel, digita na barra do alto e vê o texto na prévia. Arrastar no papel
 * move o texto; ✅ grava no desenho (um desfazer), ✖️ descarta.
 */
export class TextTool implements Tool {
  private editing: { at: { x: number; y: number }; text: string } | null = null;
  private drag: { from: ToolPoint; at: { x: number; y: number } } | null = null;
  private tapAt: ToolPoint | null = null;

  constructor(
    private readonly board: DrawingBoard,
    private readonly preview: CanvasRenderingContext2D,
    private readonly style: StyleState,
    private readonly input: TextInput,
  ) {}

  begin(p: ToolPoint): void {
    if (this.editing) this.drag = { from: p, at: { ...this.editing.at } };
    else this.tapAt = p;
  }

  move(points: ToolPoint[]): void {
    const last = points[points.length - 1];
    if (!this.drag || !this.editing || !last) return;
    this.editing.at = { x: this.drag.at.x + last.x - this.drag.from.x, y: this.drag.at.y + last.y - this.drag.from.y };
    this.render();
  }

  /** Abre a barra no `pointerup`: o iOS só mostra o teclado se o foco vier de um gesto do usuário. */
  end(): void {
    if (this.drag) {
      this.drag = null;
      return;
    }
    const p = this.tapAt;
    this.tapAt = null;
    if (!p) return;
    this.editing = { at: { x: p.x, y: p.y }, text: '' };
    this.input.open(
      (text) => {
        if (!this.editing) return;
        this.editing.text = text;
        this.render();
      },
      (commit) => this.finish(commit),
    );
    this.render();
  }

  /** Um gesto de dois dedos cancela o arraste em andamento; o texto continua em edição. */
  cancel(): boolean {
    if (this.drag && this.editing) this.editing.at = this.drag.at;
    this.drag = null;
    this.tapAt = null;
    this.render();
    return false;
  }

  /** Ao trocar de ferramenta, grava o que já foi digitado; ao abrir outro desenho, descarta. */
  deactivate(commit: boolean): void {
    if (this.editing) this.finish(commit);
  }

  restyle(): void {
    this.render();
  }

  private finish(commit: boolean): void {
    const editing = this.editing;
    this.editing = null;
    this.drag = null;
    this.input.close();
    this.clearPreview();
    if (!commit || !editing) return;
    const layout = this.layout(editing);
    if (!layout) return;
    this.board.begin();
    drawText(this.board.ctx, layout, this.style.color);
    this.board.onChange();
  }

  private layout(e: { at: { x: number; y: number }; text: string }): TextLayout | null {
    const ctx = this.preview;
    return layoutText(e.text, {
      size: this.style.size,
      at: e.at,
      measure: (line, fontPx) => {
        ctx.font = `bold ${fontPx}px ${FONT}`;
        return ctx.measureText(line).width;
      },
    });
  }

  /** Prévia: o texto e uma moldura tracejada (ou só um cursor, enquanto está vazio). */
  private render(): void {
    this.clearPreview();
    const e = this.editing;
    if (!e) return;
    const ctx = this.preview;
    const layout = this.layout(e);
    ctx.save();
    ctx.strokeStyle = 'rgba(30, 30, 30, 0.6)';
    ctx.lineWidth = 3;
    ctx.setLineDash([12, 10]);
    if (layout) {
      drawText(ctx, layout, this.style.color);
      const { x0, y0, x1, y1 } = layout.bbox;
      ctx.strokeRect(x0 - 12, y0 - 8, x1 - x0 + 24, y1 - y0 + 16);
    } else {
      const h = layoutText('|', { size: this.style.size, at: e.at, measure: () => 0 })!.lineHeight;
      ctx.beginPath();
      ctx.moveTo(e.at.x, e.at.y - h / 2);
      ctx.lineTo(e.at.x, e.at.y + h / 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  private clearPreview(): void {
    const c = this.preview.canvas;
    this.preview.clearRect(0, 0, c.width, c.height);
  }
}
