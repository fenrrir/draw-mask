import {
  clampView,
  cssMatrix,
  fitScale,
  fitView,
  screenToCanvas,
  snapRotation,
  type DocSize,
  type ViewState,
  type Viewport,
} from './view';

const ANIM_MS = 160;

/**
 * Aplica a vista (`view.ts`) ao `.paper` como `transform` CSS e converte toques para px do canvas.
 * A animação é feita em JS, não com transição CSS: assim o mapeamento do toque sempre bate com o
 * que está na tela.
 */
export class PaperView {
  /** chamado quando a vista muda (para mostrar ou esconder os botões de zoom) */
  onChange: () => void = () => {};

  private view: ViewState = { scale: 1, rotation: 0, cx: 0, cy: 0 };
  private vp: Viewport = { width: 0, height: 0 };
  private areaLeft = 0;
  private areaTop = 0;
  private anim: { from: ViewState; to: ViewState; t0: number; raf: number } | null = null;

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
