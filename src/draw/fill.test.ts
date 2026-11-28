import { describe, expect, it } from 'vitest';
import { applyFill, computeFill, parseHex, type Pixels } from './fill';

const RED: [number, number, number, number] = [255, 0, 0, 255];

function blank(w: number, h: number): Pixels {
  return { data: new Uint8ClampedArray(w * h * 4), width: w, height: h };
}
function set(p: Pixels, x: number, y: number, rgba: number[]): void {
  p.data.set(rgba, (y * p.width + x) * 4);
}
function get(p: Pixels, x: number, y: number): number[] {
  const i = (y * p.width + x) * 4;
  return Array.from(p.data.subarray(i, i + 4));
}
/** contorno quadrado preto e opaco de (x0,y0) a (x1,y1) */
function box(p: Pixels, x0: number, y0: number, x1: number, y1: number): void {
  for (let x = x0; x <= x1; x++) {
    set(p, x, y0, [0, 0, 0, 255]);
    set(p, x, y1, [0, 0, 0, 255]);
  }
  for (let y = y0; y <= y1; y++) {
    set(p, x0, y, [0, 0, 0, 255]);
    set(p, x1, y, [0, 0, 0, 255]);
  }
}
function fill(p: Pixels, x: number, y: number, regions: Uint8Array | null = null, rgba = RED) {
  const r = computeFill(p, regions, x, y, rgba);
  if (r) applyFill(p, r, rgba);
  return r;
}

describe('parseHex', () => {
  it('lê #rrggbb como RGBA opaco', () => {
    expect(parseHex('#1e88e5')).toEqual([30, 136, 229, 255]);
  });
});

describe('balde', () => {
  it('pinta dentro de um traço fechado e para nele', () => {
    const p = blank(20, 20);
    box(p, 5, 5, 14, 14);
    fill(p, 9, 9);
    expect(get(p, 9, 9)).toEqual(RED);
    expect(get(p, 6, 6)).toEqual(RED);
    expect(get(p, 2, 2)).toEqual([0, 0, 0, 0]);
    expect(get(p, 5, 9)).toEqual([0, 0, 0, 255]);
  });

  it('num ponto vazio, respeita as regiões do molde', () => {
    const p = blank(20, 10);
    const regions = new Uint8Array(20 * 10);
    for (let y = 0; y < 10; y++) for (let x = 0; x < 10; x++) regions[y * 20 + x] = 1;
    fill(p, 3, 3, regions);
    expect(get(p, 9, 5)).toEqual(RED);
    expect(get(p, 10, 5)).toEqual([0, 0, 0, 0]);
  });

  it('num ponto já pintado, as regiões não contam (como no Paint)', () => {
    const p = blank(20, 10);
    for (let y = 0; y < 10; y++) for (let x = 0; x < 20; x++) set(p, x, y, [0, 0, 255, 255]);
    const regions = new Uint8Array(20 * 10);
    for (let y = 0; y < 10; y++) for (let x = 0; x < 10; x++) regions[y * 20 + x] = 1;
    fill(p, 3, 3, regions);
    expect(get(p, 15, 5)).toEqual(RED);
  });

  it('a tolerância inclui cores parecidas e para nas diferentes', () => {
    const p = blank(10, 1);
    for (let x = 0; x < 10; x++) set(p, x, 0, [0, 0, 200, 255]);
    set(p, 4, 0, [0, 20, 210, 255]); // parecida
    set(p, 7, 0, [0, 200, 0, 255]); // diferente
    fill(p, 0, 0);
    expect(get(p, 4, 0)).toEqual(RED);
    expect(get(p, 6, 0)).toEqual(RED);
    expect(get(p, 8, 0)).toEqual([0, 0, 200, 255]);
  });

  it('pintar com a mesma cor não faz nada', () => {
    const p = blank(5, 5);
    for (let y = 0; y < 5; y++) for (let x = 0; x < 5; x++) set(p, x, y, RED);
    expect(computeFill(p, null, 2, 2, RED)).toBeNull();
  });

  it('mistura a borda suavizada do traço com a cor nova, sem halo', () => {
    const p = blank(10, 1);
    set(p, 6, 0, [0, 0, 0, 128]); // borda meio transparente
    set(p, 7, 0, [0, 0, 0, 255]); // traço
    fill(p, 0, 0);
    const edge = get(p, 6, 0);
    expect(edge[3]).toBe(255);
    expect(edge[0]).toBeGreaterThan(100);
    expect(edge[0]).toBeLessThan(160);
    expect(get(p, 7, 0)).toEqual([0, 0, 0, 255]);
    expect(get(p, 9, 0)).toEqual([0, 0, 0, 0]);
  });

  it('devolve a caixa do que mudou', () => {
    const p = blank(20, 20);
    box(p, 5, 5, 14, 14);
    const r = fill(p, 9, 9);
    expect(r?.bbox).toEqual({ x0: 5, y0: 5, x1: 14, y1: 14 });
  });

  it('pinta o papel inteiro (1000 × 1200) rápido', () => {
    const p = blank(1000, 1200);
    const t0 = performance.now();
    fill(p, 500, 600);
    const ms = performance.now() - t0;
    console.log(`[fill] 1000×1200 em ${ms.toFixed(0)} ms`);
    expect(get(p, 999, 1199)).toEqual(RED);
    expect(ms).toBeLessThan(500);
  });
});
