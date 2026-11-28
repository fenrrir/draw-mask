import { describe, expect, it } from 'vitest';
import { MIN_FONT_PX, fontPxFor, layoutText } from './text';

// largura falsa: cada caractere ocupa metade do tamanho da letra
const measure = (s: string, fontPx: number) => s.length * fontPx * 0.5;

describe('tamanho da letra', () => {
  it('é 3 × a espessura, com mínimo de 24 px', () => {
    expect(MIN_FONT_PX).toBe(24);
    expect(fontPxFor(18)).toBe(54);
    expect(fontPxFor(3)).toBe(24);
  });
});

describe('layoutText', () => {
  it('centra uma linha no ponto tocado', () => {
    const l = layoutText('OLÁ', { size: 18, at: { x: 500, y: 300 }, measure });
    expect(l?.fontPx).toBe(54);
    expect(l?.lines).toEqual([{ text: 'OLÁ', x: 500, y: 300 }]);
    expect(l?.bbox.x0).toBeCloseTo(500 - (3 * 27) / 2);
    expect(l?.bbox.x1).toBeCloseTo(500 + (3 * 27) / 2);
  });

  it('várias linhas ficam centradas em altura, uma embaixo da outra', () => {
    const l = layoutText('A\nBB', { size: 10, at: { x: 100, y: 100 }, measure });
    if (!l) throw new Error('esperava layout');
    expect(l.lines).toHaveLength(2);
    expect(l.lines[1].y - l.lines[0].y).toBe(l.lineHeight);
    expect((l.lines[0].y + l.lines[1].y) / 2).toBeCloseTo(100);
    // a caixa usa a linha mais larga
    expect(l.bbox.x1 - l.bbox.x0).toBeCloseTo(measure('BB', l.fontPx));
  });

  it('texto vazio ou só com espaços não desenha nada', () => {
    expect(layoutText('', { size: 18, at: { x: 0, y: 0 }, measure })).toBeNull();
    expect(layoutText('  \n ', { size: 18, at: { x: 0, y: 0 }, measure })).toBeNull();
  });
});
