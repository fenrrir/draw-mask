/**
 * Máquina de estados da entrada no papel, sem DOM: recebe eventos de ponteiro já resumidos e
 * devolve o que fazer (ferramenta ou gesto). As regras ficam aqui para serem testadas em Node.
 */
export type PointerKind = 'pen' | 'touch' | 'mouse';

export interface InputEvent {
  type: 'down' | 'move' | 'up' | 'cancel';
  id: number;
  kind: PointerKind;
  /** posição na tela, em px CSS */
  x: number;
  y: number;
  /** tempo em ms */
  t: number;
  /** botão do mouse no `down` (0 = esquerdo) */
  button: number;
  /** botões pressionados (0 no `move` = Pencil passando por cima, sem encostar) */
  buttons: number;
}

export type Effect =
  | { type: 'tool-begin' }
  | { type: 'tool-move' }
  | { type: 'tool-end'; tap: boolean }
  | { type: 'tool-cancel' };

/** Depois de usar o Pencil, um dedo sozinho não desenha por este tempo (palma apoiada). */
export const PALM_GUARD_MS = 3000;
/** Um traço de dedo mais novo que isto, quando o Pencil encosta, era a palma: é desfeito. */
export const PEN_PREEMPT_MS = 500;
/** Andou menos que isto (px de tela): foi um toque, não um traço. */
export const TAP_SLOP_PX = 8;

interface Stroke {
  id: number;
  kind: PointerKind;
  t0: number;
  x0: number;
  y0: number;
  travel: number;
}

export class InputMachine {
  private stroke: Stroke | null = null;
  /** ponteiros que encostaram mas não fazem nada até sair (palma, botão do mouse errado) */
  private readonly ignored = new Set<number>();
  private penSeenAt = Number.NEGATIVE_INFINITY;

  step(ev: InputEvent): Effect[] {
    switch (ev.type) {
      case 'down':
        return this.down(ev);
      case 'move':
        return this.move(ev);
      default:
        return this.up(ev);
    }
  }

  private down(ev: InputEvent): Effect[] {
    if (ev.kind === 'pen') {
      this.penSeenAt = ev.t;
      const effects: Effect[] = [];
      if (this.stroke?.kind === 'touch') {
        // O Pencil tem prioridade. Traço de dedo recente era a palma: desfaz. Antigo: fica.
        effects.push(
          ev.t - this.stroke.t0 < PEN_PREEMPT_MS
            ? { type: 'tool-cancel' }
            : { type: 'tool-end', tap: this.isTap(this.stroke) },
        );
        this.ignored.add(this.stroke.id);
        this.stroke = null;
      }
      if (this.stroke) return this.ignore(ev);
      this.startStroke(ev);
      effects.push({ type: 'tool-begin' });
      return effects;
    }

    if (this.stroke) return this.ignore(ev);
    if (ev.kind === 'mouse' && ev.button !== 0) return this.ignore(ev);
    if (ev.kind === 'touch' && ev.t - this.penSeenAt < PALM_GUARD_MS) return this.ignore(ev);
    this.startStroke(ev);
    return [{ type: 'tool-begin' }];
  }

  private move(ev: InputEvent): Effect[] {
    if (ev.kind === 'pen') this.penSeenAt = ev.t;
    if (this.stroke?.id !== ev.id) return [];
    const s = this.stroke;
    s.travel = Math.max(s.travel, Math.hypot(ev.x - s.x0, ev.y - s.y0));
    return [{ type: 'tool-move' }];
  }

  private up(ev: InputEvent): Effect[] {
    if (ev.kind === 'pen') this.penSeenAt = ev.t;
    if (this.ignored.delete(ev.id)) return [];
    if (this.stroke?.id !== ev.id) return [];
    const tap = this.isTap(this.stroke);
    this.stroke = null;
    return [{ type: 'tool-end', tap }];
  }

  private startStroke(ev: InputEvent): void {
    this.stroke = { id: ev.id, kind: ev.kind, t0: ev.t, x0: ev.x, y0: ev.y, travel: 0 };
  }

  private ignore(ev: InputEvent): Effect[] {
    this.ignored.add(ev.id);
    return [];
  }

  private isTap(s: Stroke): boolean {
    return s.travel < TAP_SLOP_PX;
  }
}
