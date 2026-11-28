/**
 * Geometria das formas, em px do canvas. A forma nasce do centro (onde o dedo encostou) e cresce
 * até o dedo. Fica em pé no papel (e portanto no rosto), mesmo com o papel girado na tela.
 */
export type ShapeKind = 'square' | 'rect' | 'circle' | 'ellipse' | 'triangle' | 'star' | 'heart' | 'line';

export const SHAPES: ShapeKind[] = ['circle', 'ellipse', 'square', 'rect', 'triangle', 'star', 'heart', 'line'];

export interface Pt {
  x: number;
  y: number;
}

export type ShapeGeom =
  | { kind: 'line'; a: Pt; b: Pt }
  | { kind: 'rect'; cx: number; cy: number; w: number; h: number }
  | { kind: 'ellipse'; cx: number; cy: number; rx: number; ry: number }
  | { kind: 'poly'; points: Pt[] }
  | { kind: 'heart'; cx: number; cy: number; r: number };

/** Só os métodos de caminho do Canvas 2D (para testar sem DOM). */
export type ShapePath = Pick<
  CanvasRenderingContext2D,
  'beginPath' | 'moveTo' | 'lineTo' | 'bezierCurveTo' | 'ellipse' | 'closePath'
>;

/** Menor que isto (px), o arraste não vira forma. */
const MIN_RADIUS = 3;
const STAR_INNER = 0.45;

/**
 * `anchor`: onde o dedo encostou (centro). `p`: onde o dedo está. `tap`: encostou e soltou sem
 * arrastar, então carimba um tamanho padrão proporcional à espessura.
 */
export function shapeGeometry(
  kind: ShapeKind,
  anchor: Pt,
  p: Pt,
  opts: { tap: boolean; size: number },
): ShapeGeom | null {
  const { x: cx, y: cy } = anchor;
  if (kind === 'line') {
    if (opts.tap || Math.hypot(p.x - cx, p.y - cy) < MIN_RADIUS) return null;
    return { kind: 'line', a: { x: cx, y: cy }, b: { x: p.x, y: p.y } };
  }

  const stamp = Math.max(40, 4 * opts.size);
  const dx = opts.tap ? stamp : Math.abs(p.x - cx);
  const dy = opts.tap ? stamp : Math.abs(p.y - cy);
  const r = opts.tap ? stamp : Math.hypot(p.x - cx, p.y - cy);
  if (r < MIN_RADIUS) return null;

  switch (kind) {
    case 'rect':
      return { kind: 'rect', cx, cy, w: 2 * dx, h: 2 * dy };
    case 'square': {
      const half = Math.max(dx, dy);
      return { kind: 'rect', cx, cy, w: 2 * half, h: 2 * half };
    }
    case 'circle':
      return { kind: 'ellipse', cx, cy, rx: r, ry: r };
    case 'ellipse':
      return { kind: 'ellipse', cx, cy, rx: dx, ry: dy };
    case 'triangle':
      return { kind: 'poly', points: regular(cx, cy, [r, r, r]) };
    case 'star':
      return { kind: 'poly', points: regular(cx, cy, Array.from({ length: 10 }, (_, i) => (i % 2 ? r * STAR_INNER : r))) };
    case 'heart':
      return { kind: 'heart', cx, cy, r };
  }
}

/** Polígono com vértices igualmente espaçados, o primeiro em cima, nos raios dados. */
function regular(cx: number, cy: number, radii: number[]): Pt[] {
  return radii.map((r, i) => {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / radii.length;
    return { x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) };
  });
}

/** Monta o caminho da forma no contexto (sem pintar). Só a linha fica aberta. */
export function traceShape(ctx: ShapePath, g: ShapeGeom): void {
  ctx.beginPath();
  switch (g.kind) {
    case 'line':
      ctx.moveTo(g.a.x, g.a.y);
      ctx.lineTo(g.b.x, g.b.y);
      return;
    case 'rect': {
      const x0 = g.cx - g.w / 2;
      const y0 = g.cy - g.h / 2;
      ctx.moveTo(x0, y0);
      ctx.lineTo(x0 + g.w, y0);
      ctx.lineTo(x0 + g.w, y0 + g.h);
      ctx.lineTo(x0, y0 + g.h);
      break;
    }
    case 'ellipse':
      ctx.ellipse(g.cx, g.cy, Math.max(g.rx, 0.5), Math.max(g.ry, 0.5), 0, 0, Math.PI * 2);
      break;
    case 'poly':
      g.points.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      break;
    case 'heart': {
      const { cx, cy, r } = g;
      ctx.moveTo(cx, cy - r * 0.35);
      ctx.bezierCurveTo(cx, cy - r * 0.95, cx - r, cy - r * 0.95, cx - r, cy - r * 0.25);
      ctx.bezierCurveTo(cx - r, cy + r * 0.35, cx - r * 0.2, cy + r * 0.6, cx, cy + r);
      ctx.bezierCurveTo(cx + r * 0.2, cy + r * 0.6, cx + r, cy + r * 0.35, cx + r, cy - r * 0.25);
      ctx.bezierCurveTo(cx + r, cy - r * 0.95, cx, cy - r * 0.95, cx, cy - r * 0.35);
      break;
    }
  }
  ctx.closePath();
}
