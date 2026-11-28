import {
  MAX_SCALE,
  clampView,
  cssMatrix,
  fitScale,
  fitView,
  gestureAngle,
  gestureUpdate,
  keepInView,
  screenToCanvas,
  snapRotation,
  zoomAt,
  type DocSize,
  type Pt,
  type ViewState,
  type Viewport,
} from './view';

const ANIM_MS = 160;
/** O giro com dois dedos só começa depois deste ângulo, para a pinça não girar sem querer. */
const ROTATE_UNLOCK = (15 * Math.PI) / 180;

/**
 * Aplica a vista (`view.ts`) ao `.paper` como `transform` CSS e converte toques para px do canvas.
 * A animação é feita em JS, não com transição CSS: assim o mapeamento do toque sempre bate com o
 * que está na tela.
 */
export class PaperView {
  /** chamado quando a vista muda (para mostrar ou esconder os botões de zoom) */
  onChange: () => void = () => {};
  /** girar com dois dedos (só no modo tela cheia) */
  allowRotate = false;

  private view: ViewState = { scale: 1, rotation: 0, cx: 0, cy: 0 };
  private vp: Viewport = { width: 0, height: 0 };
  private areaLeft = 0;
  private areaTop = 0;
  private anim: { from: ViewState; to: ViewState; t0: number; raf: number } | null = null;
  private gesture: { start: { view: ViewState; p1: Pt; p2: Pt }; rotating: boolean } | null = null;
  private pan: { view: ViewState; p: Pt } | null = null;

  constructor(
    private readonly paper: HTMLElement,
    private readonly area: HTMLElement,
    readonly doc: DocSize,
  ) {
    paper.style.width = `${doc.W}px`;
    paper.style.height = `${doc.H}px`;
  }

  get state(): ViewState {
    return this.view;
  }

  get viewport(): Viewport {
    return this.vp;
  }

  /** O papel está com zoom (maior que o encaixe)? */
  get zoomed(): boolean {
    return this.view.scale > fitScale(this.doc, this.vp, this.view.rotation) * 1.01;
  }

  /** A área mudou de tamanho: mantém zoom e giro, reposicionando o centro na mesma proporção. */
  setViewport(width: number, height: number): void {
    const r = this.area.getBoundingClientRect();
    this.areaLeft = r.left;
    this.areaTop = r.top;
    if (width <= 0 || height <= 0) return;
    const old = this.vp;
    this.vp = { width, height };
    this.finishAnimation();
    if (old.width <= 0 || old.height <= 0) {
      this.set(fitView(this.doc, this.vp, 0));
      return;
    }
    const ratio = this.view.scale / fitScale(this.doc, old, this.view.rotation);
    const scale = ratio * fitScale(this.doc, this.vp, this.view.rotation);
    const cx = (this.view.cx / old.width) * width;
    const cy = (this.view.cy / old.height) * height;
    this.set(clampView({ ...this.view, scale, cx, cy }, this.doc, this.vp));
  }

  /** Ponto da tela (clientX/clientY) para px do canvas de desenho. */
  screenToCanvas(clientX: number, clientY: number): { x: number; y: number } {
    return screenToCanvas(this.view, this.doc, clientX - this.areaLeft, clientY - this.areaTop);
  }

  /** Ponto da tela para px da área (onde a vista é calculada). */
  toArea(clientX: number, clientY: number): { x: number; y: number } {
    return { x: clientX - this.areaLeft, y: clientY - this.areaTop };
  }

  set(view: ViewState, animate = false): void {
    if (!animate) {
      this.finishAnimation();
      this.view = view;
      this.apply();
      return;
    }
    this.finishAnimation();
    const anim = { from: this.view, to: view, t0: performance.now(), raf: 0 };
    const step = (now: number) => {
      const k = Math.min(1, (now - anim.t0) / ANIM_MS);
      const e = 1 - (1 - k) ** 3;
      const lerp = (a: number, b: number) => a + (b - a) * e;
      this.view = {
        scale: lerp(anim.from.scale, anim.to.scale),
        rotation: lerp(anim.from.rotation, anim.to.rotation),
        cx: lerp(anim.from.cx, anim.to.cx),
        cy: lerp(anim.from.cy, anim.to.cy),
      };
      this.apply();
      if (k < 1) anim.raf = requestAnimationFrame(step);
      else this.anim = null;
    };
    this.anim = anim;
    anim.raf = requestAnimationFrame(step);
  }

  /** Um toque durante a animação pula direto para o fim, para o traço sair onde o dedo está. */
  finishAnimation(): void {
    if (!this.anim) return;
    cancelAnimationFrame(this.anim.raf);
    this.view = this.anim.to;
    this.anim = null;
    this.apply();
  }

  // Gesto de dois dedos (pontos em px da tela). Livre durante o gesto; encaixa ao soltar.
  gestureStart(a: Pt, b: Pt): void {
    this.finishAnimation();
    this.gesture = { start: { view: this.view, p1: this.toArea(a.x, a.y), p2: this.toArea(b.x, b.y) }, rotating: false };
  }

  gestureMove(a: Pt, b: Pt): void {
    const g = this.gesture;
    if (!g) return;
    const q1 = this.toArea(a.x, a.y);
    const q2 = this.toArea(b.x, b.y);
    if (this.allowRotate && !g.rotating && Math.abs(gestureAngle(g.start.p1, g.start.p2, q1, q2)) > ROTATE_UNLOCK) {
      // Libera o giro contando o ângulo todo desde o início: um giro de 45° dos dedos já
      // encaixa em 90° ao soltar. O papel dá um pulinho de 15°, que serve de aviso.
      g.rotating = true;
    }
    const next = gestureUpdate(g.start, q1, q2, g.rotating);
    const fit = fitScale(this.doc, this.vp, next.rotation);
    this.set({ ...next, scale: Math.min(MAX_SCALE * 1.5, Math.max(fit * 0.5, next.scale)) });
  }

  gestureEnd(): void {
    const start = this.gesture?.start.view;
    this.gesture = null;
    const rotation = snapRotation(this.view.rotation);
    // Girou sem pinçar (escala perto do encaixe de antes): mostra o papel inteiro na nova posição.
    if (
      start &&
      rotation !== snapRotation(start.rotation) &&
      this.view.scale < fitScale(this.doc, this.vp, start.rotation) * 1.1
    ) {
      this.set(fitView(this.doc, this.vp, rotation), true);
      return;
    }
    this.set(clampView(this.view, this.doc, this.vp), true);
  }

  // Arrastar o papel com o mouse (botão do meio ou espaço).
  panStart(p: Pt): void {
    this.finishAnimation();
    this.pan = { view: this.view, p: this.toArea(p.x, p.y) };
  }

  panMove(p: Pt): void {
    if (!this.pan) return;
    const q = this.toArea(p.x, p.y);
    const v = this.pan.view;
    this.set({ ...v, cx: v.cx + q.x - this.pan.p.x, cy: v.cy + q.y - this.pan.p.y });
  }

  panEnd(): void {
    this.pan = null;
    this.set(clampView(this.view, this.doc, this.vp), true);
  }

  /** Zoom em volta de um ponto da tela (roda do mouse, pinça do trackpad), sem encaixar. */
  zoomAround(factor: number, clientX: number, clientY: number): void {
    this.finishAnimation();
    const p = this.toArea(clientX, clientY);
    const min = fitScale(this.doc, this.vp, this.view.rotation);
    this.set(keepInView(zoomAt(this.view, factor, p.x, p.y, { min, max: MAX_SCALE }), this.doc, this.vp));
  }

  /** Zoom em volta do centro da área (teclas + e −). */
  zoomBy(factor: number): void {
    const r = this.area.getBoundingClientRect();
    this.zoomAround(factor, r.left + r.width / 2, r.top + r.height / 2);
  }

  /** Arrasta o papel (roda do mouse sem modificador). */
  scrollBy(dx: number, dy: number): void {
    this.finishAnimation();
    this.set(keepInView({ ...this.view, cx: this.view.cx - dx, cy: this.view.cy - dy }, this.doc, this.vp));
  }

  /** Gira o papel 90° no sentido horário e mostra ele inteiro. */
  rotate90(): void {
    const target = snapRotation(this.view.rotation) + Math.PI / 2;
    this.set(fitView(this.doc, this.vp, target), true);
  }

  /** Volta ao papel inteiro, mantendo o giro. */
  resetZoom(): void {
    this.set(fitView(this.doc, this.vp, snapRotation(this.view.rotation)), true);
  }

  /** Volta ao papel inteiro e em pé (ao sair do modo tela cheia). */
  resetAll(): void {
    this.set(fitView(this.doc, this.vp, 0));
  }

  private apply(): void {
    this.paper.style.transform = cssMatrix(this.view, this.doc);
    this.onChange();
  }
}
