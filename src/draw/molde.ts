import { FaceLandmarker } from '@mediapipe/tasks-vision';
import type { CanonicalModel, HeadMetrics } from '../canonical';
import { LM } from '../canonical';
import { REGION, edgesToLoops, polygonArea, type Pt } from './regions';

/**
 * O molde é a vista frontal do modelo canônico, espelhada (a criança se vê num espelho).
 *   x = -(px - u0) / k      y = -(py - v0) / k      (cm canônicos)
 */
export interface MoldeSpec {
  version: number;
  /** tamanho do canvas de desenho, em px */
  W: number;
  H: number;
  /** px por cm canônico */
  k: number;
  /** pixel da origem canônica */
  u0: number;
  v0: number;
}

export function makeMoldeSpec(metrics: HeadMetrics): MoldeSpec {
  const W = 1000;
  const H = 1200;
  const k = W / 30; // o canvas cobre 30 × 36 cm
  // Rosto centrado na horizontal; queixo a 7% da borda de baixo.
  const u0 = W / 2 + k * metrics.cx;
  const v0 = H * 0.93 + k * metrics.yChin;
  return { version: 1, W, H, k, u0, v0 };
}

export function toCanvas(s: MoldeSpec, x: number, y: number): { px: number; py: number } {
  return { px: s.u0 - s.k * x, py: s.v0 - s.k * y };
}

export function toCanonical(s: MoldeSpec, px: number, py: number): { x: number; y: number } {
  return { x: (s.u0 - px) / s.k, y: (s.v0 - py) / s.k };
}

const GUIDE_COLOR = '#9cc3e6';
const NOSE_BRIDGE = [168, 6, 197, 195, 5, 4, LM.noseTip];

/** Desenha o molde (só guias) no canvas de baixo. Nunca entra na textura. */
export function drawMolde(
  canvas: HTMLCanvasElement,
  spec: MoldeSpec,
  model: CanonicalModel,
  metrics: HeadMetrics,
): void {
  canvas.width = spec.W;
  canvas.height = spec.H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.fillStyle = '#fffdf8';
  ctx.fillRect(0, 0, spec.W, spec.H);
  ctx.strokeStyle = GUIDE_COLOR;
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.setLineDash([10, 12]);

  const at = (i: number) => {
    const p = model.point(i);
    return toCanvas(spec, p.x, p.y);
  };

  const groups = [
    FaceLandmarker.FACE_LANDMARKS_FACE_OVAL,
    FaceLandmarker.FACE_LANDMARKS_LEFT_EYE,
    FaceLandmarker.FACE_LANDMARKS_RIGHT_EYE,
    FaceLandmarker.FACE_LANDMARKS_LEFT_EYEBROW,
    FaceLandmarker.FACE_LANDMARKS_RIGHT_EYEBROW,
    FaceLandmarker.FACE_LANDMARKS_LIPS,
  ];
  ctx.beginPath();
  for (const group of groups) {
    for (const { start, end } of group) {
      if (start >= model.vertexCount || end >= model.vertexCount) continue;
      const a = at(start);
      const b = at(end);
      ctx.moveTo(a.px, a.py);
      ctx.lineTo(b.px, b.py);
    }
  }
  // Nariz: linha do meio até a ponta.
  NOSE_BRIDGE.forEach((i, n) => {
    const p = at(i);
    if (n === 0) ctx.moveTo(p.px, p.py);
    else ctx.lineTo(p.px, p.py);
  });
  ctx.stroke();

  // Cabeça: meia elipse acima dos olhos, ~4 cm acima do topo da testa.
  const center = toCanvas(spec, metrics.cx, metrics.yEyes);
  const rx = (metrics.halfWidth + 0.8) * spec.k;
  const ry = (metrics.yForehead - metrics.yEyes + 4) * spec.k;
  ctx.beginPath();
  ctx.ellipse(center.px, center.py, rx, ry, 0, Math.PI, 2 * Math.PI);
  ctx.stroke();
}

/**
 * Contornos do molde para o balde, em px do canvas e na ordem de pintura: pele (oval do rosto),
 * olhos, lábios (laço de fora da boca) e boca (laço de dentro).
 */
export function templateLoops(model: CanonicalModel, spec: MoldeSpec): { label: number; points: Pt[] }[] {
  const toPts = (loop: number[]) =>
    loop.map((i) => {
      const p = model.point(i);
      const { px, py } = toCanvas(spec, p.x, p.y);
      return { x: px, y: py };
    });
  const oval = edgesToLoops(FaceLandmarker.FACE_LANDMARKS_FACE_OVAL).map(toPts);
  const eyes = [
    ...edgesToLoops(FaceLandmarker.FACE_LANDMARKS_LEFT_EYE),
    ...edgesToLoops(FaceLandmarker.FACE_LANDMARKS_RIGHT_EYE),
  ].map(toPts);
  // A boca tem dois laços: o maior é o de fora (lábios), o menor é a abertura.
  const lips = edgesToLoops(FaceLandmarker.FACE_LANDMARKS_LIPS)
    .map(toPts)
    .sort((a, b) => polygonArea(b) - polygonArea(a));
  return [
    ...oval.map((points) => ({ label: REGION.skin, points })),
    ...eyes.map((points) => ({ label: REGION.eye, points })),
    { label: REGION.lips, points: lips[0] },
    { label: REGION.mouth, points: lips[1] },
  ];
}
