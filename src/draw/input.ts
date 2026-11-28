import { InputMachine, type Effect, type InputEvent, type PointerKind } from './gestures';
import type { ToolPoint } from './tools/types';

export interface InputTarget {
  /** converte um ponto da tela (clientX/clientY) para px do canvas de desenho */
  screenToCanvas(clientX: number, clientY: number): { x: number; y: number };
  /** chamado antes de um toque começar (para terminar a animação da vista) */
  beforeDown?(): void;
  /** ferramenta que recebe o gesto atual */
  tool(): { begin(p: ToolPoint): void; move(ps: ToolPoint[]): void; end(tap: boolean): void; cancel(): void };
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

  constructor(
    private readonly area: HTMLElement,
    private readonly target: InputTarget,
  ) {
    area.addEventListener('pointerdown', (e) => this.handle(e, 'down'));
    area.addEventListener('pointermove', (e) => this.handle(e, 'move'));
    area.addEventListener('pointerup', (e) => this.handle(e, 'up'));
    area.addEventListener('pointercancel', (e) => this.handle(e, 'cancel'));
    area.addEventListener('contextmenu', (e) => e.preventDefault());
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
    const effects = this.machine.step({
      type,
      id: e.pointerId,
      kind,
      x: e.clientX,
      y: e.clientY,
      t: e.timeStamp,
      button: e.button,
      buttons: e.buttons,
    });
    for (const effect of effects) this.apply(effect, e, kind);
  }

  private apply(effect: Effect, e: PointerEvent, kind: PointerKind): void {
    const tool = this.target.tool();
    switch (effect.type) {
      case 'tool-begin':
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
    }
  }

  private point(e: PointerEvent, kind: PointerKind): ToolPoint {
    const { x, y } = this.target.screenToCanvas(e.clientX, e.clientY);
    return { x, y, pressure: e.pressure, kind };
  }
}
