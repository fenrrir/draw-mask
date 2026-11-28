/** Espessura em px do canvas de desenho (33 px ≈ 1 cm no rosto): de 1 mm a 2,4 cm. */
export const MIN_SIZE = 3;
export const MAX_SIZE = 80;

const clamp01 = (t: number) => Math.min(1, Math.max(0, t));

/** Posição no controle (0 a 1) → espessura, em escala logarítmica (mais precisão no fino). */
export function sizeFromT(t: number): number {
  return MIN_SIZE * (MAX_SIZE / MIN_SIZE) ** clamp01(t);
}

export function tFromSize(size: number): number {
  return clamp01(Math.log(size / MIN_SIZE) / Math.log(MAX_SIZE / MIN_SIZE));
}
