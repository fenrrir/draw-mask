import { describe, expect, it } from 'vitest';
import { SHAPES, shapeGeometry, traceShape, type ShapePath } from './shapes';

const c = { x: 500, y: 500 };
const opts = { tap: false, size: 18 };

describe('shapeGeometry: do centro para fora', () => {
  it('retângulo usa |dx| e |dy| como meias medidas', () => {
    expect(shapeGeometry('rect', c, { x: 560, y: 470 }, opts)).toEqual({ kind: 'rect', cx: 500, cy: 500, w: 120, h: 60 });
  });

  it('quadrado tem lados iguais, com o dedo na borda', () => {
    expect(shapeGeometry('square', c, { x: 560, y: 470 }, opts)).toEqual({ kind: 'rect', cx: 500, cy: 500, w: 120, h: 120 });
  });

  it('círculo tem o raio até o dedo; elipse usa |dx| e |dy|', () => {
    expect(shapeGeometry('circle', c, { x: 530, y: 540 }, opts)).toEqual({ kind: 'ellipse', cx: 500, cy: 500, rx: 50, ry: 50 });
    expect(shapeGeometry('ellipse', c, { x: 530, y: 540 }, opts)).toEqual({ kind: 'ellipse', cx: 500, cy: 500, rx: 30, ry: 40 });
  });

  it('estrela tem 10 vértices, com as pontas no raio do dedo e a de cima em pé', () => {
    const g = shapeGeometry('star', c, { x: 500, y: 400 }, opts);
    if (g?.kind !== 'poly') throw new Error('esperava um polígono');
    expect(g.points).toHaveLength(10);
    expect(g.points[0].x).toBeCloseTo(500);
    expect(g.points[0].y).toBeCloseTo(400);
    const outer = g.points.filter((_, i) => i % 2 === 0).map((p) => Math.hypot(p.x - 500, p.y - 500));
    for (const r of outer) expect(r).toBeCloseTo(100);
  });

  it('triângulo tem a ponta para cima', () => {
    const g = shapeGeometry('triangle', c, { x: 600, y: 500 }, opts);
    if (g?.kind !== 'poly') throw new Error('esperava um polígono');
    expect(g.points).toHaveLength(3);
    expect(g.points[0].y).toBeCloseTo(400);
  });

  it('linha vai do primeiro ponto ao dedo', () => {
    expect(shapeGeometry('line', c, { x: 700, y: 650 }, opts)).toEqual({
      kind: 'line',
      a: { x: 500, y: 500 },
      b: { x: 700, y: 650 },
    });
  });

  it('um toque sem arrastar carimba um tamanho padrão (a linha não)', () => {
    const tap = { tap: true, size: 18 };
    expect(shapeGeometry('circle', c, c, tap)).toEqual({ kind: 'ellipse', cx: 500, cy: 500, rx: 72, ry: 72 });
    expect(shapeGeometry('rect', c, c, tap)).toEqual({ kind: 'rect', cx: 500, cy: 500, w: 144, h: 144 });
    expect(shapeGeometry('line', c, c, tap)).toBeNull();
  });

  it('arraste quase nulo sem ser toque não desenha nada', () => {
    expect(shapeGeometry('circle', c, { x: 501, y: 500 }, opts)).toBeNull();
  });

  it('todas as formas da lista geram geometria', () => {
    for (const kind of SHAPES) expect(shapeGeometry(kind, c, { x: 580, y: 430 }, opts)).not.toBeNull();
  });
});

describe('traceShape', () => {
  it('fecha o caminho das formas cheias e não fecha a linha', () => {
    const calls: string[] = [];
    const ctx = new Proxy({} as ShapePath, {
      get: (_, name) => () => calls.push(String(name)),
    });
    traceShape(ctx, { kind: 'poly', points: [c, { x: 600, y: 500 }, { x: 550, y: 600 }] });
    expect(calls).toEqual(['beginPath', 'moveTo', 'lineTo', 'lineTo', 'closePath']);
    calls.length = 0;
    traceShape(ctx, { kind: 'line', a: c, b: { x: 600, y: 600 } });
    expect(calls).toEqual(['beginPath', 'moveTo', 'lineTo']);
  });
});
