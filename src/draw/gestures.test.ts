import { describe, expect, it } from 'vitest';
import { InputMachine, type InputEvent, type PointerKind } from './gestures';

let t = 0;
function ev(
  type: InputEvent['type'],
  id: number,
  kind: PointerKind,
  x = 0,
  y = 0,
  extra: Partial<InputEvent> = {},
): InputEvent {
  return { type, id, kind, x, y, t, button: 0, buttons: type === 'up' ? 0 : 1, ...extra };
}
const types = (effects: { type: string }[]) => effects.map((e) => e.type);

describe('InputMachine: um ponteiro', () => {
  it('um dedo desenha: begin, move, end', () => {
    t = 10_000;
    const m = new InputMachine();
    expect(types(m.step(ev('down', 1, 'touch', 10, 10)))).toEqual(['tool-begin']);
    expect(types(m.step(ev('move', 1, 'touch', 30, 10)))).toEqual(['tool-move']);
    expect(m.step(ev('up', 1, 'touch', 30, 10))).toEqual([{ type: 'tool-end', tap: false }]);
  });

  it('marca como toque um traço que andou menos de 8 px', () => {
    t = 10_000;
    const m = new InputMachine();
    m.step(ev('down', 1, 'mouse', 10, 10));
    m.step(ev('move', 1, 'mouse', 14, 13));
    expect(m.step(ev('up', 1, 'mouse', 14, 13))).toEqual([{ type: 'tool-end', tap: true }]);
  });

  it('só o botão esquerdo do mouse desenha', () => {
    t = 10_000;
    const m = new InputMachine();
    expect(m.step(ev('down', 1, 'mouse', 0, 0, { button: 2 }))).toEqual([]);
    expect(m.step(ev('move', 1, 'mouse', 5, 5))).toEqual([]);
    expect(m.step(ev('up', 1, 'mouse', 5, 5))).toEqual([]);
  });

  it('ignora um segundo ponteiro de desenho enquanto o primeiro desenha', () => {
    t = 10_000;
    const m = new InputMachine();
    m.step(ev('down', 1, 'mouse'));
    expect(m.step(ev('down', 2, 'pen'))).toEqual([]);
  });
});

describe('InputMachine: Pencil e palma', () => {
  it('ignora o dedo nos 3 s depois do Pencil', () => {
    t = 10_000;
    const m = new InputMachine();
    m.step(ev('down', 1, 'pen'));
    m.step(ev('up', 1, 'pen'));
    t += 2_000;
    expect(m.step(ev('down', 2, 'touch'))).toEqual([]);
    expect(m.step(ev('move', 2, 'touch', 50, 0))).toEqual([]);
    expect(m.step(ev('up', 2, 'touch', 50, 0))).toEqual([]);
    t += 1_500;
    expect(types(m.step(ev('down', 3, 'touch')))).toEqual(['tool-begin']);
  });

  it('o Pencil passando por cima (sem encostar) renova a proteção da palma', () => {
    t = 10_000;
    const m = new InputMachine();
    m.step(ev('move', 1, 'pen', 0, 0, { buttons: 0 }));
    t += 1_000;
    expect(m.step(ev('down', 2, 'touch'))).toEqual([]);
  });

  it('dedo encostando com o Pencil na tela é palma', () => {
    t = 10_000;
    const m = new InputMachine();
    m.step(ev('down', 1, 'pen'));
    expect(m.step(ev('down', 2, 'touch'))).toEqual([]);
    expect(m.step(ev('move', 2, 'touch', 9, 9))).toEqual([]);
  });

  it('o Pencil desfaz um traço de dedo recente (a palma chegou antes) e desenha', () => {
    t = 10_000;
    const m = new InputMachine();
    m.step(ev('down', 1, 'touch'));
    t += 200;
    expect(types(m.step(ev('down', 2, 'pen')))).toEqual(['tool-cancel', 'tool-begin']);
    // a palma continua na tela, mas não desenha mais
    expect(m.step(ev('move', 1, 'touch', 40, 40))).toEqual([]);
    expect(types(m.step(ev('move', 2, 'pen', 5, 5)))).toEqual(['tool-move']);
  });

  it('o Pencil mantém um traço de dedo antigo e desenha', () => {
    t = 10_000;
    const m = new InputMachine();
    m.step(ev('down', 1, 'touch'));
    m.step(ev('move', 1, 'touch', 40, 0));
    t += 800;
    expect(m.step(ev('down', 2, 'pen'))).toEqual([
      { type: 'tool-end', tap: false },
      { type: 'tool-begin' },
    ]);
  });
});
