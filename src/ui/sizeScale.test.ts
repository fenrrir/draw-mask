import { describe, expect, it } from 'vitest';
import { MAX_SIZE, MIN_SIZE, sizeFromT, tFromSize } from './sizeScale';

describe('escala da espessura', () => {
  it('vai de 3 px (1 mm no rosto) a 80 px (2,4 cm)', () => {
    expect(MIN_SIZE).toBe(3);
    expect(MAX_SIZE).toBe(80);
    expect(sizeFromT(0)).toBeCloseTo(3);
    expect(sizeFromT(1)).toBeCloseTo(80);
  });

  it('é logarítmica: o meio do controle é a média geométrica', () => {
    expect(sizeFromT(0.5)).toBeCloseTo(Math.sqrt(3 * 80));
  });

  it('tFromSize desfaz sizeFromT', () => {
    expect(tFromSize(sizeFromT(0.37))).toBeCloseTo(0.37);
  });

  it('fora do controle, fica nos limites', () => {
    expect(sizeFromT(-0.5)).toBeCloseTo(3);
    expect(sizeFromT(1.7)).toBeCloseTo(80);
    expect(tFromSize(1)).toBe(0);
    expect(tFromSize(500)).toBe(1);
  });
});
