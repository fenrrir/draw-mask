import { describe, expect, it } from 'vitest';
import { toCanonical, toCanvas, type MoldeSpec } from './molde';

const spec: MoldeSpec = { version: 1, W: 1000, H: 1200, k: 1000 / 30, u0: 500, v0: 802.55 };

describe('molde', () => {
  it('converte canônico → molde → canônico sem perder a posição', () => {
    const { px, py } = toCanvas(spec, 3.2, -4.1);
    const back = toCanonical(spec, px, py);
    expect(back.x).toBeCloseTo(3.2, 9);
    expect(back.y).toBeCloseTo(-4.1, 9);
  });

  it('espelha o x: o lado direito do rosto (x < 0) fica à direita do papel', () => {
    expect(toCanvas(spec, -2, 0).px).toBeGreaterThan(spec.u0);
  });
});
