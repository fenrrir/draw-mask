/**
 * Regiões do molde para o balde: pele, olhos, lábios e boca, rasterizadas a partir dos contornos
 * do MediaPipe (não das guias tracejadas). Lógica pura, testada em Node.
 */
export const REGION = { outside: 0, skin: 1, eye: 2, lips: 3, mouth: 4 } as const;

export interface Pt {
  x: number;
  y: number;
}

/** Encadeia arestas {start, end} em laços fechados (cada vértice com duas vizinhas). */
export function edgesToLoops(edges: readonly { start: number; end: number }[]): number[][] {
  const adj = new Map<number, number[]>();
  const link = (a: number, b: number) => {
    const list = adj.get(a);
    if (list) list.push(b);
    else adj.set(a, [b]);
  };
  for (const { start, end } of edges) {
    link(start, end);
    link(end, start);
  }
  const seen = new Set<number>();
  const loops: number[][] = [];
  for (const first of adj.keys()) {
    if (seen.has(first)) continue;
    const loop = [first];
    seen.add(first);
    let prev = -1;
    let cur = first;
    for (;;) {
      const [a, b] = adj.get(cur)!;
      const next = a !== prev ? a : b;
      if (next === undefined || next === first || seen.has(next)) break;
      loop.push(next);
      seen.add(next);
      prev = cur;
      cur = next;
    }
    loops.push(loop);
  }
  return loops;
}

/** Área (sempre positiva) de um polígono. */
export function polygonArea(points: Pt[]): number {
  let s = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    s += a.x * b.y - b.x * a.y;
  }
  return Math.abs(s) / 2;
}

/** Escreve `label` nos pixels cujo centro está dentro do polígono (regra par-ímpar). */
export function rasterizePolygon(out: Uint8Array, w: number, h: number, poly: Pt[], label: number): void {
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of poly) {
    minY = Math.min(minY, p.y);
    maxY = Math.max(maxY, p.y);
  }
  const y0 = Math.max(0, Math.floor(minY));
  const y1 = Math.min(h - 1, Math.ceil(maxY));
  const xs: number[] = [];
  for (let y = y0; y <= y1; y++) {
    const yc = y + 0.5;
    xs.length = 0;
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i];
      const b = poly[(i + 1) % poly.length];
      if (a.y <= yc !== b.y <= yc) xs.push(a.x + ((yc - a.y) * (b.x - a.x)) / (b.y - a.y));
    }
    xs.sort((m, n) => m - n);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const from = Math.max(0, Math.ceil(xs[k] - 0.5));
      const to = Math.min(w, Math.ceil(xs[k + 1] - 0.5));
      out.fill(label, y * w + from, y * w + Math.max(from, to));
    }
  }
}

/** Mapa w×h de regiões; os laços são pintados na ordem dada (os de dentro por último). */
export function buildRegionMap(w: number, h: number, loops: { label: number; points: Pt[] }[]): Uint8Array {
  const map = new Uint8Array(w * h);
  for (const { label, points } of loops) rasterizePolygon(map, w, h, points, label);
  return map;
}
