/**
 * Layout do texto escrito no papel, sem DOM (a medida da largura vem de fora). O bloco fica centrado
 * no ponto tocado, uma linha embaixo da outra, em pé no papel (e no rosto).
 */
export const MIN_FONT_PX = 24; // ~0,7 cm no rosto
const LINE_HEIGHT = 1.2;

export interface Pt {
  x: number;
  y: number;
}

export interface TextLayout {
  fontPx: number;
  lineHeight: number;
  /** cada linha centrada em (x, y), com `textAlign: center` e `textBaseline: middle` */
  lines: { text: string; x: number; y: number }[];
  bbox: { x0: number; y0: number; x1: number; y1: number };
}

/** Tamanho da letra a partir da espessura do pincel. */
export function fontPxFor(size: number): number {
  return Math.max(MIN_FONT_PX, Math.round(3 * size));
}

export function layoutText(
  text: string,
  opts: { size: number; at: Pt; measure: (line: string, fontPx: number) => number },
): TextLayout | null {
  if (text.trim() === '') return null;
  const fontPx = fontPxFor(opts.size);
  const lineHeight = Math.round(fontPx * LINE_HEIGHT);
  const rows = text.split('\n');
  const height = rows.length * lineHeight;
  const top = opts.at.y - height / 2;
  const width = Math.max(...rows.map((r) => opts.measure(r, fontPx)));
  return {
    fontPx,
    lineHeight,
    lines: rows.map((r, i) => ({ text: r, x: opts.at.x, y: top + (i + 0.5) * lineHeight })),
    bbox: { x0: opts.at.x - width / 2, y0: top, x1: opts.at.x + width / 2, y1: top + height },
  };
}
