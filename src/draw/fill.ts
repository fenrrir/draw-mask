/**
 * Balde (como no Paint), sobre pixels RGBA sem DOM. Num ponto vazio, o preenchimento fica dentro da
 * região do molde (pele, olho, lábios, boca, fora). Num ponto já pintado, valem só os traços.
 * No fim, cresce alguns px sobre as bordas suavizadas dos traços, misturando as cores, para não
 * sobrar o halo claro em volta do traço.
 */
export type RGBA = [number, number, number, number];

export interface Pixels {
  data: Uint8ClampedArray;
  width: number;
  height: number;
}

export interface FillResult {
  /** 1 = preencher com a cor; 2 = borda: misturar a cor de baixo sobre a nova */
  mask: Uint8Array;
  bbox: { x0: number; y0: number; x1: number; y1: number };
}

const CORE = 1;
const RING = 2;

export function parseHex(hex: string): RGBA {
  const n = Number.parseInt(hex.slice(1, 7), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 255];
}

export function computeFill(
  px: Pixels,
  regions: Uint8Array | null,
  sx: number,
  sy: number,
  color: RGBA,
  opts = { tol: 40, grow: 2 },
): FillResult | null {
  const { data, width: w, height: h } = px;
  const x0 = Math.floor(sx);
  const y0 = Math.floor(sy);
  if (x0 < 0 || y0 < 0 || x0 >= w || y0 >= h) return null;

  // Cores comparadas pré-multiplicadas: com alfa baixo, o RGB que sobra é ruído.
  const s = y0 * w + x0;
  const sa = data[s * 4 + 3];
  const seed = [(data[s * 4] * sa) / 255, (data[s * 4 + 1] * sa) / 255, (data[s * 4 + 2] * sa) / 255, sa];
  const target = [(color[0] * color[3]) / 255, (color[1] * color[3]) / 255, (color[2] * color[3]) / 255, color[3]];
  const tol = opts.tol;
  if (Math.max(...seed.map((v, k) => Math.abs(v - target[k]))) <= tol) return null;

  const useRegions = regions !== null && sa < 128;
  const label = useRegions ? regions[s] : 0;
  const match = (i: number) => {
    if (useRegions && regions[i] !== label) return false;
    const o = i * 4;
    const a = data[o + 3];
    return (
      Math.abs(a - seed[3]) <= tol &&
      Math.abs((data[o] * a) / 255 - seed[0]) <= tol &&
      Math.abs((data[o + 1] * a) / 255 - seed[1]) <= tol &&
      Math.abs((data[o + 2] * a) / 255 - seed[2]) <= tol
    );
  };

  const mask = new Uint8Array(w * h);
  const bbox = { x0, y0, x1: x0, y1: y0 };
  const stack: number[] = [x0, y0];
  while (stack.length > 0) {
    const y = stack.pop()!;
    const x = stack.pop()!;
    const row = y * w;
    if (mask[row + x] || !match(row + x)) continue;
    let xl = x;
    while (xl > 0 && !mask[row + xl - 1] && match(row + xl - 1)) xl--;
    let xr = x;
    while (xr < w - 1 && !mask[row + xr + 1] && match(row + xr + 1)) xr++;
    mask.fill(CORE, row + xl, row + xr + 1);
    bbox.x0 = Math.min(bbox.x0, xl);
    bbox.x1 = Math.max(bbox.x1, xr);
    bbox.y0 = Math.min(bbox.y0, y);
    bbox.y1 = Math.max(bbox.y1, y);
    for (const ny of [y - 1, y + 1]) {
      if (ny < 0 || ny >= h) continue;
      const nrow = ny * w;
      let inSpan = false;
      for (let k = xl; k <= xr; k++) {
        const ok = !mask[nrow + k] && match(nrow + k);
        if (ok && !inSpan) stack.push(k, ny);
        inSpan = ok;
      }
    }
  }

  growRing(px, regions, useRegions ? label : -1, mask, bbox, opts.grow);
  return { mask, bbox };
}

/** Cresce a máscara `steps` px (vizinhos de 4) sobre pixels com alguma tinta (borda dos traços). */
function growRing(
  px: Pixels,
  regions: Uint8Array | null,
  label: number,
  mask: Uint8Array,
  bbox: FillResult['bbox'],
  steps: number,
): void {
  const { data, width: w, height: h } = px;
  for (let step = 0; step < steps; step++) {
    const add: number[] = [];
    const xa = Math.max(0, bbox.x0 - 1);
    const xb = Math.min(w - 1, bbox.x1 + 1);
    const ya = Math.max(0, bbox.y0 - 1);
    const yb = Math.min(h - 1, bbox.y1 + 1);
    for (let y = ya; y <= yb; y++) {
      for (let x = xa; x <= xb; x++) {
        const i = y * w + x;
        if (mask[i] || data[i * 4 + 3] === 0) continue;
        if (label >= 0 && regions && regions[i] !== label) continue;
        if (
          (x > 0 && mask[i - 1]) ||
          (x < w - 1 && mask[i + 1]) ||
          (y > 0 && mask[i - w]) ||
          (y < h - 1 && mask[i + w])
        ) {
          add.push(i);
        }
      }
    }
    if (add.length === 0) return;
    for (const i of add) {
      mask[i] = RING;
      const x = i % w;
      const y = (i - x) / w;
      bbox.x0 = Math.min(bbox.x0, x);
      bbox.x1 = Math.max(bbox.x1, x);
      bbox.y0 = Math.min(bbox.y0, y);
      bbox.y1 = Math.max(bbox.y1, y);
    }
  }
}

/** Aplica o resultado: miolo com a cor nova; borda com a cor de baixo sobre a nova, opaca. */
export function applyFill(px: Pixels, fill: FillResult, color: RGBA): void {
  const { data, width: w } = px;
  const { mask, bbox } = fill;
  for (let y = bbox.y0; y <= bbox.y1; y++) {
    for (let x = bbox.x0; x <= bbox.x1; x++) {
      const i = y * w + x;
      const m = mask[i];
      if (!m) continue;
      const o = i * 4;
      if (m === CORE) {
        data[o] = color[0];
        data[o + 1] = color[1];
        data[o + 2] = color[2];
        data[o + 3] = color[3];
      } else {
        const as = data[o + 3] / 255;
        data[o] = data[o] * as + color[0] * (1 - as);
        data[o + 1] = data[o + 1] * as + color[1] * (1 - as);
        data[o + 2] = data[o + 2] * as + color[2] * (1 - as);
        data[o + 3] = 255;
      }
    }
  }
}
