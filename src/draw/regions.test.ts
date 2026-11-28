import { describe, expect, it } from 'vitest';
import { FaceLandmarker } from '@mediapipe/tasks-vision';
import { headMetrics, LM, parseObj } from '../canonical';
import { makeMoldeSpec, templateLoops, toCanvas } from './molde';
import { REGION, buildRegionMap, edgesToLoops, rasterizePolygon } from './regions';

describe('edgesToLoops', () => {
  it('encadeia as arestas de um quadrado num laço só', () => {
    const loops = edgesToLoops([
      { start: 0, end: 1 },
      { start: 2, end: 3 },
      { start: 1, end: 2 },
      { start: 3, end: 0 },
    ]);
    expect(loops).toHaveLength(1);
    expect([...loops[0]].sort()).toEqual([0, 1, 2, 3]);
  });

  it('os contornos do MediaPipe são laços fechados: oval 1×36, olho 1×16, boca 2×20', () => {
    const sizes = (edges: { start: number; end: number }[]) => edgesToLoops(edges).map((l) => l.length);
    expect(sizes(FaceLandmarker.FACE_LANDMARKS_FACE_OVAL)).toEqual([36]);
    expect(sizes(FaceLandmarker.FACE_LANDMARKS_LEFT_EYE)).toEqual([16]);
    expect(sizes(FaceLandmarker.FACE_LANDMARKS_LIPS)).toEqual([20, 20]);
  });
});

describe('rasterizePolygon', () => {
  it('pinta os pixels cujo centro está dentro do quadrado', () => {
    const out = new Uint8Array(30 * 30);
    rasterizePolygon(out, 30, 30, [
      { x: 10, y: 10 },
      { x: 20, y: 10 },
      { x: 20, y: 20 },
      { x: 10, y: 20 },
    ], 7);
    expect(out.filter((v) => v === 7).length).toBe(100);
    expect(out[15 * 30 + 15]).toBe(7);
    expect(out[5 * 30 + 5]).toBe(0);
  });
});

// O OBJ é baixado pelo fetch-models e não fica no git: sem ele, estes testes são pulados.
const objFiles = import.meta.glob('/public/models/canonical_face_model.obj', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;
const obj = Object.values(objFiles)[0];

describe.skipIf(!obj)('mapa de regiões no modelo real', () => {
  const model = parseObj(obj ?? '');
  const spec = makeMoldeSpec(headMetrics(model));
  const map = buildRegionMap(spec.W, spec.H, templateLoops(model, spec));
  const at = (p: { px: number; py: number }) => map[Math.round(p.py) * spec.W + Math.round(p.px)];
  const pt = (i: number) => {
    const v = model.point(i);
    return toCanvas(spec, v.x, v.y);
  };
  const mid = (a: { px: number; py: number }, b: { px: number; py: number }) => ({
    px: (a.px + b.px) / 2,
    py: (a.py + b.py) / 2,
  });

  it('a ponta do nariz é pele e o canto do papel é fora', () => {
    expect(at(pt(LM.noseTip))).toBe(REGION.skin);
    expect(map[5 * spec.W + 5]).toBe(REGION.outside);
  });

  it('o meio do olho é olho', () => {
    // 159 e 145: pálpebra de cima e de baixo do mesmo olho
    expect(at(mid(pt(159), pt(145)))).toBe(REGION.eye);
  });

  it('entre os lábios de fora e de dentro é lábio; no meio da boca é boca', () => {
    // 0: lábio de cima (fora); 13: lábio de cima (dentro); 14: lábio de baixo (dentro)
    expect(at(mid(pt(0), pt(13)))).toBe(REGION.lips);
    expect(at(mid(pt(13), pt(14)))).toBe(REGION.mouth);
  });
});
