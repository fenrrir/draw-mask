/**
 * Máquina de estados da entrada no papel, sem DOM: recebe eventos de ponteiro já resumidos e
 * devolve o que fazer (ferramenta, gesto de dois dedos ou arraste do papel). As regras ficam aqui
 * para serem testadas em Node.
 */
export type PointerKind = 'pen' | 'touch' | 'mouse';

export interface Pt {
  x: number;
  y: number;
}

export interface InputEvent {
  type: 'down' | 'move' | 'up' | 'cancel';
  id: number;
  kind: PointerKind;
  /** posição na tela, em px CSS */
  x: number;
  y: number;
  /** tempo em ms */
  t: number;
  /** botão do mouse no `down` (0 = esquerdo, 1 = meio) */
  button: number;
  /** botões pressionados (0 no `move` = Pencil passando por cima, sem encostar) */
  buttons: number;
  /** espaço apertado: o botão esquerdo arrasta o papel em vez de desenhar */
  pan?: boolean;
}

export type Effect =
  | { type: 'tool-begin' }
  | { type: 'tool-move' }
  | { type: 'tool-end'; tap: boolean }
  | { type: 'tool-cancel' }
  | { type: 'gesture-start'; a: Pt; b: Pt }
  | { type: 'gesture-move'; a: Pt; b: Pt }
  | { type: 'gesture-end' }
  | { type: 'pan-start'; p: Pt }
  | { type: 'pan-move'; p: Pt }
  | { type: 'pan-end' };

/** Depois de usar o Pencil, um dedo sozinho não desenha por este tempo (palma apoiada). */
export const PALM_GUARD_MS = 3000;
/** Um traço de dedo mais novo que isto, quando o Pencil encosta, era a palma: é desfeito. */
export const PEN_PREEMPT_MS = 500;
/** Segundo dedo até este tempo depois do primeiro: o traço é cancelado e vira gesto. */
export const SECOND_FINGER_MS = 350;
/** Andou menos que isto (px de tela): foi um toque, não um traço. */
export const TAP_SLOP_PX = 8;
/** Na proteção da palma, o gesto só começa depois de um dedo andar isto (px) ... */
const GESTURE_SLOP_PX = 10;
/** ... ou a distância entre os dedos mudar esta fração. */
const GESTURE_SLOP_SCALE = 0.08;

interface Stroke {
  id: number;
  kind: PointerKind;
  t0: number;
  x0: number;
  y0: number;
  travel: number;
}

interface Gesture {
  ids: [number, number];
  /** já move o papel (fora da proteção da palma, começa engatado) */
  engaged: boolean;
  start: [Pt, Pt];
}

export class InputMachine {
  private stroke: Stroke | null = null;
  private gesture: Gesture | null = null;
  /** depois de um gesto, o dedo que sobra não desenha até todos saírem */
  private linger = false;
  private pan: number | null = null;
  /** dedos na tela que contam (a palma ignorada fica fora) */
  private readonly touches = new Map<number, Pt>();
  /** ponteiros que encostaram mas não fazem nada até sair */
  private readonly ignored = new Set<number>();
  private penSeenAt = Number.NEGATIVE_INFINITY;

  step(ev: InputEvent): Effect[] {
    switch (ev.type) {
      case 'down':
        return ev.kind === 'pen' ? this.penDown(ev) : ev.kind === 'mouse' ? this.mouseDown(ev) : this.touchDown(ev);
      case 'move':
        return this.move(ev);
      default:
        return this.up(ev);
    }
  }

  private penDown(ev: InputEvent): Effect[] {
    this.penSeenAt = ev.t;
    const effects: Effect[] = [];
    if (this.stroke && this.stroke.kind !== 'touch') return this.ignore(ev);
    if (this.stroke) {
      // O Pencil tem prioridade. Traço de dedo recente, ou toque parado (palma apoiada, mesmo
      // antiga), era a palma: desfaz. Traço de dedo antigo e que andou: fica.
      effects.push(this.isPalm(this.stroke, ev.t) ? { type: 'tool-cancel' } : { type: 'tool-end', tap: false });
      this.stroke = null;
    }
    if (this.gesture?.engaged) effects.push({ type: 'gesture-end' });
    this.gesture = null;
    this.linger = false;
    // Os dedos que estão na tela agora são palma.
    for (const id of this.touches.keys()) this.ignored.add(id);
    this.touches.clear();
    this.startStroke(ev);
    effects.push({ type: 'tool-begin' });
    return effects;
  }

  private mouseDown(ev: InputEvent): Effect[] {
    if (this.stroke || this.gesture || this.pan !== null) return this.ignore(ev);
    if (ev.button === 1 || (ev.button === 0 && ev.pan)) {
      this.pan = ev.id;
      return [{ type: 'pan-start', p: { x: ev.x, y: ev.y } }];
    }
    if (ev.button !== 0) return this.ignore(ev);
    this.startStroke(ev);
    return [{ type: 'tool-begin' }];
  }

  private touchDown(ev: InputEvent): Effect[] {
    if ((this.stroke && this.stroke.kind !== 'touch') || this.pan !== null || this.gesture) {
      return this.ignore(ev);
    }
    const p = { x: ev.x, y: ev.y };

    if (this.stroke) {
      // Segundo dedo durante um traço de dedo.
      if (ev.t - this.stroke.t0 >= SECOND_FINGER_MS) return this.ignore(ev);
      const first = this.stroke.id;
      this.stroke = null;
      this.touches.set(ev.id, p);
      return [{ type: 'tool-cancel' }, this.startGesture(first, ev.id, true)!];
    }

    this.touches.set(ev.id, p);
    if (this.touches.size > 2) return this.ignore(ev);

    if (this.touches.size === 2) {
      const [a, b] = [...this.touches.keys()];
      // Retomando depois de um gesto: começa engatado. Na proteção da palma: espera mexer.
      const engaged = this.linger;
      this.linger = false;
      const start = this.startGesture(a, b, engaged);
      return start ? [start] : [];
    }

    if (this.linger || ev.t - this.penSeenAt < PALM_GUARD_MS) return [];
    this.startStroke(ev);
    return [{ type: 'tool-begin' }];
  }

  private move(ev: InputEvent): Effect[] {
    if (ev.kind === 'pen') this.penSeenAt = ev.t;
    if (this.ignored.has(ev.id)) return [];
    if (this.touches.has(ev.id)) this.touches.set(ev.id, { x: ev.x, y: ev.y });

    if (this.stroke?.id === ev.id) {
      const s = this.stroke;
      s.travel = Math.max(s.travel, Math.hypot(ev.x - s.x0, ev.y - s.y0));
      return [{ type: 'tool-move' }];
    }

    const g = this.gesture;
    if (g?.ids.includes(ev.id)) {
      const [a, b] = this.gesturePoints(g);
      if (g.engaged) return [{ type: 'gesture-move', a, b }];
      if (!this.pastSlop(g, a, b)) return [];
      g.engaged = true;
      return [{ type: 'gesture-start', a, b }];
    }

    if (this.pan === ev.id) return [{ type: 'pan-move', p: { x: ev.x, y: ev.y } }];
    return [];
  }

  private up(ev: InputEvent): Effect[] {
    if (ev.kind === 'pen') this.penSeenAt = ev.t;
    if (this.ignored.delete(ev.id)) return [];
    this.touches.delete(ev.id);

    if (this.stroke?.id === ev.id) {
      const stroke = this.stroke;
      this.stroke = null;
      if (ev.type === 'cancel') {
        // O sistema tirou o toque (palma descartada, gesto do iPadOS): desfaz o que parece palma;
        // um traço longo fica, mas nunca vira toque (não dispara balde, carimbo nem texto).
        return [this.isPalm(stroke, ev.t) ? { type: 'tool-cancel' } : { type: 'tool-end', tap: false }];
      }
      return [{ type: 'tool-end', tap: this.isTap(stroke) }];
    }
    if (this.pan === ev.id) {
      this.pan = null;
      return [{ type: 'pan-end' }];
    }
    if (this.gesture?.ids.includes(ev.id)) {
      const engaged = this.gesture.engaged;
      this.gesture = null;
      this.linger = this.touches.size > 0;
      return engaged ? [{ type: 'gesture-end' }] : [];
    }
    if (this.touches.size === 0) this.linger = false;
    return [];
  }

  /** Cria o gesto; devolve o efeito de início se ele já começa engatado. */
  private startGesture(a: number, b: number, engaged: boolean): Effect | null {
    const pa = this.touches.get(a)!;
    const pb = this.touches.get(b)!;
    this.gesture = { ids: [a, b], engaged, start: [pa, pb] };
    return engaged ? { type: 'gesture-start', a: pa, b: pb } : null;
  }

  private gesturePoints(g: Gesture): [Pt, Pt] {
    return [this.touches.get(g.ids[0])!, this.touches.get(g.ids[1])!];
  }

  private pastSlop(g: Gesture, a: Pt, b: Pt): boolean {
    const [a0, b0] = g.start;
    const moved = Math.max(Math.hypot(a.x - a0.x, a.y - a0.y), Math.hypot(b.x - b0.x, b.y - b0.y));
    const d0 = Math.hypot(b0.x - a0.x, b0.y - a0.y);
    const d1 = Math.hypot(b.x - a.x, b.y - a.y);
    return moved > GESTURE_SLOP_PX || Math.abs(d1 / Math.max(d0, 1) - 1) > GESTURE_SLOP_SCALE;
  }

  private startStroke(ev: InputEvent): void {
    this.stroke = { id: ev.id, kind: ev.kind, t0: ev.t, x0: ev.x, y0: ev.y, travel: 0 };
  }

  private ignore(ev: InputEvent): Effect[] {
    this.touches.delete(ev.id);
    this.ignored.add(ev.id);
    return [];
  }

  private isTap(s: Stroke): boolean {
    return s.travel < TAP_SLOP_PX;
  }

  /** Parece palma: toque parado, ou traço de dedo mais novo que PEN_PREEMPT_MS. */
  private isPalm(s: Stroke, t: number): boolean {
    return this.isTap(s) || (s.kind === 'touch' && t - s.t0 < PEN_PREEMPT_MS);
  }
}
