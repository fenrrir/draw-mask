import { InputMachine, type Effect, type InputEvent, type PointerKind, type Pt } from './gestures';
import type { ToolPoint } from './tools/types';

export interface InputTarget {
  /** converte um ponto da tela (clientX/clientY) para px do canvas de desenho */
  screenToCanvas(clientX: number, clientY: number): { x: number; y: number };
  /** chamado antes de um toque começar (para terminar a animação da vista) */
  beforeDown?(): void;
  /** ferramenta que recebe o gesto atual */
  tool(): { begin(p: ToolPoint): void; move(ps: ToolPoint[]): void; end(tap: boolean): void; cancel(): boolean };
  /** vista do papel: gestos de dois dedos, arraste, roda (pontos em px da tela) */
  view: {
    gestureStart(a: Pt, b: Pt): void;
    gestureMove(a: Pt, b: Pt): void;
    gestureEnd(): void;
    panStart(p: Pt): void;
    panMove(p: Pt): void;
    panEnd(): void;
    zoomAround(factor: number, clientX: number, clientY: number): void;
    scrollBy(dx: number, dy: number): void;
  };
}

/** Evento de gesto do Safari (pinça do trackpad no Mac); não está nos tipos do DOM. */
interface SafariGestureEvent extends UIEvent {
  scale: number;
  clientX: number;
  clientY: number;
}

function isTyping(e: KeyboardEvent): boolean {
  return (e.target as Element | null)?.closest?.('input, textarea') != null;
}

function kindOf(e: PointerEvent): PointerKind {
  return e.pointerType === 'pen' || e.pointerType === 'touch' ? e.pointerType : 'mouse';
}

/**
 * Liga os Pointer Events da área do molde à máquina de estados (`gestures.ts`) e executa os efeitos
 * na ferramenta ativa. Toques em botões e campos dentro da área não chegam às ferramentas.
 */
export class InputRouter {
  private readonly machine = new InputMachine();
  /** dedos na tela agora: com dedos, os eventos de gesto do Safari são ignorados (o iPad os manda também) */
  private touchCount = 0;
  private spaceHeld = false;
  private safariGestureScale = 0;

  constructor(
    private readonly area: HTMLElement,
    private readonly target: InputTarget,
  ) {
    area.addEventListener('pointerdown', (e) => this.handle(e, 'down'));
    area.addEventListener('pointermove', (e) => this.handle(e, 'move'));
    area.addEventListener('pointerup', (e) => this.handle(e, 'up'));
    area.addEventListener('pointercancel', (e) => this.handle(e, 'cancel'));
    area.addEventListener('contextmenu', (e) => e.preventDefault());
    area.addEventListener('wheel', (e) => this.wheel(e), { passive: false });
    area.addEventListener('gesturestart', (e) => {
      e.preventDefault();
      this.safariGestureScale = 1;
    });
    area.addEventListener('gesturechange', (e) => this.safariGesture(e as SafariGestureEvent));
    area.addEventListener('gestureend', (e) => {
      e.preventDefault();
      this.safariGestureScale = 0;
    });
    // Espaço apertado: o mouse arrasta o papel.
    window.addEventListener('keydown', (e) => {
      if (e.code === 'Space' && !isTyping(e)) this.spaceHeld = true;
    });
    window.addEventListener('keyup', (e) => {
      if (e.code === 'Space') this.spaceHeld = false;
    });
    window.addEventListener('blur', () => {
      this.spaceHeld = false;
    });
  }

  /** Mac: ctrl/⌘ + roda (e a pinça do trackpad no Chrome) dá zoom; a roda sozinha arrasta. */
  private wheel(e: WheelEvent): void {
    e.preventDefault();
    if (this.safariGestureScale) return;
    const unit = e.deltaMode === 1 ? 16 : 1;
    if (e.ctrlKey || e.metaKey) {
      this.target.view.zoomAround(Math.exp(-e.deltaY * unit * 0.01), e.clientX, e.clientY);
    } else {
      this.target.view.scrollBy(e.deltaX * unit, e.deltaY * unit);
    }
  }

  /** Safari no Mac: pinça do trackpad (no iPad, os dedos já são tratados pelos Pointer Events). */
  private safariGesture(e: SafariGestureEvent): void {
    e.preventDefault();
    if (this.touchCount > 0 || !this.safariGestureScale) return;
    this.target.view.zoomAround(e.scale / this.safariGestureScale, e.clientX, e.clientY);
    this.safariGestureScale = e.scale;
  }

  private handle(e: PointerEvent, type: InputEvent['type']): void {
    if (type === 'down') {
      if ((e.target as Element).closest('button, input, textarea, .popover')) return;
      e.preventDefault();
      this.target.beforeDown?.();
      try {
        this.area.setPointerCapture(e.pointerId);
      } catch {
        // ponteiro que já saiu (ou sintético, nos testes): segue sem captura
      }
    }
    const kind = kindOf(e);
    if (kind === 'touch') {
      if (type === 'down') this.touchCount++;
      else if (type !== 'move') this.touchCount = Math.max(0, this.touchCount - 1);
    }
    const effects = this.machine.step({
      type,
      id: e.pointerId,
      kind,
      x: e.clientX,
      y: e.clientY,
      t: e.timeStamp,
      button: e.button,
      buttons: e.buttons,
      pan: this.spaceHeld,
    });
    for (const effect of effects) this.apply(effect, e, kind);
  }

  private apply(effect: Effect, e: PointerEvent, kind: PointerKind): void {
    const tool = this.target.tool();
    switch (effect.type) {
      case 'tool-begin':
        // O Pencil pode chegar no meio de um gesto, cujo fim acabou de começar uma animação:
        // o traço começa na posição final da vista.
        this.target.beforeDown?.();
        tool.begin(this.point(e, kind));
        break;
      case 'tool-move': {
        const coalesced = typeof e.getCoalescedEvents === 'function' ? e.getCoalescedEvents() : [];
        const events = coalesced.length > 0 ? coalesced : [e];
        tool.move(events.map((ev) => this.point(ev, kind)));
        break;
      }
      case 'tool-end':
        tool.end(effect.tap);
        break;
      case 'tool-cancel':
        tool.cancel();
        break;
      case 'gesture-start':
        this.target.view.gestureStart(effect.a, effect.b);
        break;
      case 'gesture-move':
        this.target.view.gestureMove(effect.a, effect.b);
        break;
      case 'gesture-end':
        this.target.view.gestureEnd();
        break;
      case 'pan-start':
        this.target.view.panStart(effect.p);
        break;
      case 'pan-move':
        this.target.view.panMove(effect.p);
        break;
      case 'pan-end':
        this.target.view.panEnd();
        break;
    }
  }

  private point(e: PointerEvent, kind: PointerKind): ToolPoint {
    const { x, y } = this.target.screenToCanvas(e.clientX, e.clientY);
    return { x, y, pressure: e.pressure, kind };
  }
}
