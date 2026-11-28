import type { PointerKind } from '../gestures';
import type { ShapeKind } from '../shapes';

export type ToolId = 'brush' | 'eraser' | 'fill' | 'shape' | 'text';

/** Estilo compartilhado pelas ferramentas. */
export interface StyleState {
  color: string;
  /** espessura base em px do canvas de desenho (33 px ≈ 1 cm no rosto) */
  size: number;
  shape: ShapeKind;
  /** forma cheia (true) ou só o contorno */
  shapeFilled: boolean;
}

/** Ponto já convertido para px do canvas de desenho. */
export interface ToolPoint {
  x: number;
  y: number;
  /** pressão do Pencil (0 a 1); 0 quando o aparelho não informa */
  pressure: number;
  kind: PointerKind;
}

/** Uma ferramenta recebe um gesto de cada vez: begin, move…, e então end ou cancel. */
export interface Tool {
  begin(p: ToolPoint): void;
  move(points: ToolPoint[]): void;
  /** `tap`: o ponteiro quase não andou */
  end(tap: boolean): void;
  /** desfaz o que o gesto atual já desenhou; devolve true se apagou algo do desenho */
  cancel(): boolean;
  /** a ferramenta deixa de ser a ativa (`commit`: gravar o que estiver pendente) */
  deactivate?(commit: boolean): void;
  /** a cor ou a espessura mudaram */
  restyle?(): void;
}
