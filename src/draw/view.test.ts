import { describe, expect, it } from 'vitest';
import {
  MARGIN,
  MAX_SCALE,
  clampView,
  cssMatrix,
  fitScale,
  fitView,
  gestureUpdate,
  keepInView,
  screenToCanvas,
  snapRotation,
  toScreen,
  zoomAt,
  type ViewState,
} from './view';

const doc = { W: 1000, H: 1200 };
const vp = { width: 900, height: 700 };
const deg = (d: number) => (d * Math.PI) / 180;

describe('view: ida e volta', () => {
  for (const angle of [0, 90, 180, 270, 37]) {
    it(`screenToCanvas desfaz toScreen a ${angle}°`, () => {
      const view: ViewState = { scale: 1.7, rotation: deg(angle), cx: 412, cy: 233 };
      const p = toScreen(view, doc, 123, 987);
      const back = screenToCanvas(view, doc, p.x, p.y);
      expect(back.x).toBeCloseTo(123, 6);
      expect(back.y).toBeCloseTo(987, 6);
    });
  }

  it('a matriz CSS leva os cantos do papel aos mesmos pontos de toScreen', () => {
    const view: ViewState = { scale: 0.6, rotation: deg(90), cx: 450, cy: 350 };
    const [a, b, c, d, e, f] = cssMatrix(view, doc)
      .slice('matrix('.length, -1)
      .split(',')
      .map(Number);
    for (const [x, y] of [
      [0, 0],
      [1000, 0],
      [0, 1200],
    ]) {
      const p = toScreen(view, doc, x, y);
      expect(a * x + c * y + e).toBeCloseTo(p.x, 6);
      expect(b * x + d * y + f).toBeCloseTo(p.y, 6);
    }
  });

  it('girar 90° põe o topo do papel à direita (sentido horário)', () => {
    const view: ViewState = { scale: 1, rotation: deg(90), cx: 0, cy: 0 };
    const top = toScreen(view, doc, 500, 0);
    expect(top.x).toBeCloseTo(600, 6);
    expect(top.y).toBeCloseTo(0, 6);
  });
});

describe('view: encaixe', () => {
  it('em pé, o papel cabe pela altura; deitado (90°), pela largura trocada', () => {
    expect(fitScale(doc, vp, 0)).toBeCloseTo(Math.min((900 - 2 * MARGIN) / 1000, (700 - 2 * MARGIN) / 1200));
    expect(fitScale(doc, vp, deg(90))).toBeCloseTo(Math.min((900 - 2 * MARGIN) / 1200, (700 - 2 * MARGIN) / 1000));
  });

  it('fitView centraliza o papel', () => {
    const v = fitView(doc, vp, 0);
    expect(v.cx).toBe(450);
    expect(v.cy).toBe(350);
  });

  it('snapRotation encaixa no múltiplo de 90° mais próximo', () => {
    expect(snapRotation(deg(80))).toBeCloseTo(deg(90));
    expect(snapRotation(deg(-10))).toBeCloseTo(0);
    expect(snapRotation(deg(190))).toBeCloseTo(deg(180));
  });
});

describe('view: zoom e gestos', () => {
  it('zoomAt mantém o ponto do canvas embaixo do cursor', () => {
    const v0 = fitView(doc, vp, 0);
    const before = screenToCanvas(v0, doc, 300, 200);
    const v1 = zoomAt(v0, 2, 300, 200, { min: v0.scale, max: MAX_SCALE });
    const after = screenToCanvas(v1, doc, 300, 200);
    expect(v1.scale).toBeCloseTo(v0.scale * 2);
    expect(after.x).toBeCloseTo(before.x, 6);
    expect(after.y).toBeCloseTo(before.y, 6);
  });

  it('zoomAt respeita o máximo', () => {
    const v0 = fitView(doc, vp, 0);
    expect(zoomAt(v0, 100, 0, 0, { min: v0.scale, max: MAX_SCALE }).scale).toBe(MAX_SCALE);
  });

  it('com giro, os pontos do canvas ficam embaixo de cada dedo', () => {
    const v0: ViewState = { scale: 0.8, rotation: deg(10), cx: 400, cy: 300 };
    const p1 = { x: 300, y: 300 };
    const p2 = { x: 500, y: 320 };
    const a = screenToCanvas(v0, doc, p1.x, p1.y);
    const b = screenToCanvas(v0, doc, p2.x, p2.y);
    const q1 = { x: 280, y: 250 };
    const q2 = { x: 560, y: 420 };
    const v1 = gestureUpdate({ view: v0, p1, p2 }, q1, q2, true);
    const a1 = toScreen(v1, doc, a.x, a.y);
    const b1 = toScreen(v1, doc, b.x, b.y);
    expect(a1.x).toBeCloseTo(q1.x, 6);
    expect(a1.y).toBeCloseTo(q1.y, 6);
    expect(b1.x).toBeCloseTo(q2.x, 6);
    expect(b1.y).toBeCloseTo(q2.y, 6);
  });

  it('sem giro liberado, o gesto não muda a rotação', () => {
    const v0: ViewState = { scale: 0.8, rotation: 0, cx: 400, cy: 300 };
    const v1 = gestureUpdate({ view: v0, p1: { x: 0, y: 0 }, p2: { x: 100, y: 0 } }, { x: 0, y: 0 }, { x: 0, y: 100 }, false);
    expect(v1.rotation).toBe(0);
  });
});

describe('view: limites ao soltar', () => {
  it('zoom abaixo de 1,1× volta ao encaixe, centralizado', () => {
    const fit = fitView(doc, vp, 0);
    const v = clampView({ ...fit, scale: fit.scale * 1.05, cx: 100, cy: 90 }, doc, vp);
    expect(v.scale).toBeCloseTo(fit.scale);
    expect(v.cx).toBeCloseTo(450);
    expect(v.cy).toBeCloseTo(350);
  });

  it('com zoom, o papel não sai da tela: as bordas ficam além da margem', () => {
    const fit = fitView(doc, vp, 0);
    const scale = fit.scale * 3;
    const v = clampView({ ...fit, scale, cx: -5000, cy: 5000 }, doc, vp);
    expect(v.cx - (scale * 1000) / 2).toBeCloseTo(vp.width - MARGIN - scale * 1000);
    expect(v.cy - (scale * 1200) / 2).toBeCloseTo(MARGIN);
  });

  it('encaixa a rotação e limita a escala ao máximo', () => {
    const v = clampView({ scale: 10, rotation: deg(84), cx: 450, cy: 350 }, doc, vp);
    expect(v.rotation).toBeCloseTo(deg(90));
    expect(v.scale).toBe(MAX_SCALE);
  });
});

describe('view: manter na tela sem encaixar', () => {
  it('keepInView limita o centro mas não mexe na escala nem no giro', () => {
    const fit = fitView(doc, vp, 0);
    const v = keepInView({ ...fit, scale: fit.scale * 1.05, rotation: deg(3), cx: -900, cy: 350 }, doc, vp);
    expect(v.scale).toBeCloseTo(fit.scale * 1.05);
    expect(v.rotation).toBeCloseTo(deg(3));
    expect(v.cx).toBeGreaterThan(0);
  });
});
