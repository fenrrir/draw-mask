/**
 * Vista do papel na tela: escala, giro e posição. Só muda como o papel aparece; os pixels do
 * desenho (a textura do rosto) não mudam. Tudo aqui é matemática pura, testada em Node.
 *
 * Um ponto (x, y) do canvas vai para a tela em  c + s·R(θ)·((x, y) − (W/2, H/2)),
 * onde c = (cx, cy) é o centro do papel na área e R(θ) gira no sentido horário (y para baixo).
 */
export interface ViewState {
  /** px CSS por px do canvas */
  scale: number;
  /** giro em radianos, sentido horário */
  rotation: number;
  /** centro do papel, em px da área */
  cx: number;
  cy: number;
}

export interface DocSize {
  W: number;
  H: number;
}

export interface Viewport {
  width: number;
  height: number;
}

export interface Pt {
  x: number;
  y: number;
}

/** Folga em volta do papel quando ele está inteiro na tela. */
export const MARGIN = 16;
/** Zoom máximo: 3 px CSS por px do canvas (6 px de tela num iPad). */
export const MAX_SCALE = 3;
/** Abaixo disso (em relação ao encaixe), o zoom volta para o papel inteiro ao soltar. */
const SNAP_TO_FIT = 1.1;
const QUARTER = Math.PI / 2;

export function toScreen(v: ViewState, doc: DocSize, x: number, y: number): Pt {
  const cos = Math.cos(v.rotation);
  const sin = Math.sin(v.rotation);
  const dx = x - doc.W / 2;
  const dy = y - doc.H / 2;
  return { x: v.cx + v.scale * (cos * dx - sin * dy), y: v.cy + v.scale * (sin * dx + cos * dy) };
}

export function screenToCanvas(v: ViewState, doc: DocSize, px: number, py: number): Pt {
  const cos = Math.cos(v.rotation);
  const sin = Math.sin(v.rotation);
  const dx = (px - v.cx) / v.scale;
  const dy = (py - v.cy) / v.scale;
  // R(−θ)
  return { x: doc.W / 2 + cos * dx + sin * dy, y: doc.H / 2 - sin * dx + cos * dy };
}

/** `transform` CSS para um elemento W×H com `transform-origin: 0 0` no canto da área. */
export function cssMatrix(v: ViewState, doc: DocSize): string {
  const a = v.scale * Math.cos(v.rotation);
  const b = v.scale * Math.sin(v.rotation);
  const origin = toScreen(v, doc, 0, 0);
  return `matrix(${a},${b},${-b},${a},${origin.x},${origin.y})`;
}

/** Quantos quartos de volta (0 a 3) a rotação tem, arredondando. */
function quarterTurns(rotation: number): number {
  return ((Math.round(rotation / QUARTER) % 4) + 4) % 4;
}

/** Tamanho do papel na tela (caixa alinhada aos eixos) para uma rotação encaixada. */
function extent(doc: DocSize, rotation: number): { w: number; h: number } {
  return quarterTurns(rotation) % 2 === 1 ? { w: doc.H, h: doc.W } : { w: doc.W, h: doc.H };
}

/** Escala que mostra o papel inteiro, com margem, na rotação dada. */
export function fitScale(doc: DocSize, vp: Viewport, rotation: number): number {
  const { w, h } = extent(doc, rotation);
  return Math.max(0.01, Math.min((vp.width - 2 * MARGIN) / w, (vp.height - 2 * MARGIN) / h));
}

export function fitView(doc: DocSize, vp: Viewport, rotation: number): ViewState {
  return { scale: fitScale(doc, vp, rotation), rotation, cx: vp.width / 2, cy: vp.height / 2 };
}

export function snapRotation(rotation: number): number {
  return Math.round(rotation / QUARTER) * QUARTER;
}

/** Zoom de `factor` em volta do ponto p (px da área): o que está sob p continua sob p. */
export function zoomAt(
  v: ViewState,
  factor: number,
  px: number,
  py: number,
  limits: { min: number; max: number },
): ViewState {
  const scale = Math.min(limits.max, Math.max(limits.min, v.scale * factor));
  const k = scale / v.scale;
  return { ...v, scale, cx: px + k * (v.cx - px), cy: py + k * (v.cy - py) };
}

/**
 * Gesto de dois dedos: dos pontos iniciais (p1, p2) aos atuais (q1, q2). Escala e posição seguem
 * os dedos; o giro só quando `rotate` (o chamador libera depois de um ângulo mínimo).
 */
export function gestureUpdate(
  start: { view: ViewState; p1: Pt; p2: Pt },
  q1: Pt,
  q2: Pt,
  rotate: boolean,
): ViewState {
  const { view: v0, p1, p2 } = start;
  const ds = Math.hypot(q2.x - q1.x, q2.y - q1.y) / Math.max(1e-6, Math.hypot(p2.x - p1.x, p2.y - p1.y));
  const dθ = rotate ? gestureAngle(p1, p2, q1, q2) : 0;
  const pm = { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 };
  const qm = { x: (q1.x + q2.x) / 2, y: (q1.y + q2.y) / 2 };
  const cos = Math.cos(dθ);
  const sin = Math.sin(dθ);
  const ox = v0.cx - pm.x;
  const oy = v0.cy - pm.y;
  return {
    scale: v0.scale * ds,
    rotation: v0.rotation + dθ,
    cx: qm.x + ds * (cos * ox - sin * oy),
    cy: qm.y + ds * (sin * ox + cos * oy),
  };
}

/** Ângulo que a reta entre os dedos girou, em radianos (−π a π). */
export function gestureAngle(p1: Pt, p2: Pt, q1: Pt, q2: Pt): number {
  const a = Math.atan2(q2.y - q1.y, q2.x - q1.x) - Math.atan2(p2.y - p1.y, p2.x - p1.x);
  return Math.atan2(Math.sin(a), Math.cos(a));
}

/**
 * Ao soltar: encaixa a rotação em 90°, limita a escala entre o encaixe e o máximo (perto do encaixe,
 * volta a ele) e não deixa o papel sair da tela. Num eixo em que o papel cabe, ele fica centrado;
 * num eixo em que não cabe, ele cobre a área até a margem.
 */
export function clampView(v: ViewState, doc: DocSize, vp: Viewport): ViewState {
  const rotation = snapRotation(v.rotation);
  const fit = fitScale(doc, vp, rotation);
  if (v.scale < fit * SNAP_TO_FIT) return fitView(doc, vp, rotation);
  return keepInView({ ...v, rotation, scale: Math.min(MAX_SCALE, v.scale) }, doc, vp);
}

/** Só não deixa o papel sair da tela; escala e giro ficam como estão (roda do mouse). */
export function keepInView(v: ViewState, doc: DocSize, vp: Viewport): ViewState {
  const { w, h } = extent(doc, v.rotation);
  return {
    ...v,
    cx: clampAxis(v.cx, v.scale * w, vp.width),
    cy: clampAxis(v.cy, v.scale * h, vp.height),
  };
}

function clampAxis(c: number, size: number, room: number): number {
  if (size <= room - 2 * MARGIN) return room / 2;
  return Math.min(MARGIN + size / 2, Math.max(room - MARGIN - size / 2, c));
}
