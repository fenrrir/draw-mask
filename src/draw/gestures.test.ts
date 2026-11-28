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

describe('InputMachine: dois dedos', () => {
  it('segundo dedo logo depois do primeiro cancela o traço e vira gesto', () => {
    t = 10_000;
    const m = new InputMachine();
    m.step(ev('down', 1, 'touch', 100, 100));
    t += 120;
    expect(m.step(ev('down', 2, 'touch', 200, 100))).toEqual([
      { type: 'tool-cancel' },
      { type: 'gesture-start', a: { x: 100, y: 100 }, b: { x: 200, y: 100 } },
    ]);
    expect(m.step(ev('move', 2, 'touch', 250, 100))).toEqual([
      { type: 'gesture-move', a: { x: 100, y: 100 }, b: { x: 250, y: 100 } },
    ]);
  });

  it('segundo dedo depois da janela é ignorado e o traço continua', () => {
    t = 10_000;
    const m = new InputMachine();
    m.step(ev('down', 1, 'touch', 100, 100));
    t += 600;
    expect(m.step(ev('down', 2, 'touch', 200, 100))).toEqual([]);
    expect(types(m.step(ev('move', 1, 'touch', 120, 100)))).toEqual(['tool-move']);
    expect(m.step(ev('move', 2, 'touch', 260, 100))).toEqual([]);
  });

  it('o dedo que sobra depois do gesto não desenha até todos saírem', () => {
    t = 10_000;
    const m = new InputMachine();
    m.step(ev('down', 1, 'touch', 100, 100));
    m.step(ev('down', 2, 'touch', 200, 100));
    expect(m.step(ev('up', 2, 'touch', 200, 100))).toEqual([{ type: 'gesture-end' }]);
    expect(m.step(ev('move', 1, 'touch', 150, 150))).toEqual([]);
    expect(m.step(ev('up', 1, 'touch', 150, 150))).toEqual([]);
    expect(types(m.step(ev('down', 3, 'touch', 10, 10)))).toEqual(['tool-begin']);
  });

  it('o dedo que sobra e um novo dedo retomam o gesto', () => {
    t = 10_000;
    const m = new InputMachine();
    m.step(ev('down', 1, 'touch', 100, 100));
    m.step(ev('down', 2, 'touch', 200, 100));
    m.step(ev('up', 2, 'touch', 200, 100));
    expect(m.step(ev('down', 3, 'touch', 300, 300))).toEqual([
      { type: 'gesture-start', a: { x: 100, y: 100 }, b: { x: 300, y: 300 } },
    ]);
  });

  it('terceiro dedo é ignorado', () => {
    t = 10_000;
    const m = new InputMachine();
    m.step(ev('down', 1, 'touch', 100, 100));
    m.step(ev('down', 2, 'touch', 200, 100));
    expect(m.step(ev('down', 3, 'touch', 300, 100))).toEqual([]);
    expect(m.step(ev('move', 3, 'touch', 330, 100))).toEqual([]);
  });

  it('na proteção da palma, dois dedos só viram gesto depois de mexer 10 px', () => {
    t = 10_000;
    const m = new InputMachine();
    m.step(ev('down', 9, 'pen'));
    m.step(ev('up', 9, 'pen'));
    t += 500;
    expect(m.step(ev('down', 1, 'touch', 100, 100))).toEqual([]);
    expect(m.step(ev('down', 2, 'touch', 200, 100))).toEqual([]);
    expect(m.step(ev('move', 2, 'touch', 204, 100))).toEqual([]);
    expect(m.step(ev('move', 2, 'touch', 230, 100))).toEqual([
      { type: 'gesture-start', a: { x: 100, y: 100 }, b: { x: 230, y: 100 } },
    ]);
  });

  it('o Pencil encerra o gesto e desenha', () => {
    t = 10_000;
    const m = new InputMachine();
    m.step(ev('down', 1, 'touch', 100, 100));
    m.step(ev('down', 2, 'touch', 200, 100));
    expect(types(m.step(ev('down', 3, 'pen', 50, 50)))).toEqual(['gesture-end', 'tool-begin']);
    expect(m.step(ev('move', 1, 'touch', 120, 100))).toEqual([]);
  });
});

describe('InputMachine: arrastar o papel com o mouse', () => {
  it('botão do meio arrasta', () => {
    t = 10_000;
    const m = new InputMachine();
    expect(m.step(ev('down', 1, 'mouse', 10, 10, { button: 1 }))).toEqual([
      { type: 'pan-start', p: { x: 10, y: 10 } },
    ]);
    expect(m.step(ev('move', 1, 'mouse', 30, 15))).toEqual([{ type: 'pan-move', p: { x: 30, y: 15 } }]);
    expect(m.step(ev('up', 1, 'mouse', 30, 15))).toEqual([{ type: 'pan-end' }]);
  });

  it('espaço + botão esquerdo arrasta em vez de desenhar', () => {
    t = 10_000;
    const m = new InputMachine();
    expect(types(m.step(ev('down', 1, 'mouse', 10, 10, { pan: true })))).toEqual(['pan-start']);
  });
});

describe('InputMachine: toque cancelado pelo sistema (pointercancel)', () => {
  it('um traço de dedo recente cancelado é desfeito (palma que o iPad descartou)', () => {
    t = 10_000;
    const m = new InputMachine();
    m.step(ev('down', 1, 'touch', 100, 100));
    m.step(ev('move', 1, 'touch', 140, 100));
    t += 100;
    expect(m.step(ev('cancel', 1, 'touch', 140, 100))).toEqual([{ type: 'tool-cancel' }]);
  });

  it('um toque parado cancelado é desfeito, mesmo antigo (não vira balde, forma nem texto)', () => {
    t = 10_000;
    const m = new InputMachine();
    m.step(ev('down', 1, 'touch', 100, 100));
    t += 2_000;
    expect(m.step(ev('cancel', 1, 'touch', 100, 100))).toEqual([{ type: 'tool-cancel' }]);
  });

  it('um traço de dedo longo e antigo cancelado fica (sem virar toque)', () => {
    t = 10_000;
    const m = new InputMachine();
    m.step(ev('down', 1, 'touch', 100, 100));
    m.step(ev('move', 1, 'touch', 300, 100));
    t += 2_000;
    expect(m.step(ev('cancel', 1, 'touch', 300, 100))).toEqual([{ type: 'tool-end', tap: false }]);
  });
});

describe('InputMachine: palma apoiada antes do Pencil', () => {
  it('o Pencil desfaz um toque parado, mesmo com mais de 500 ms (palma apoiada)', () => {
    t = 10_000;
    const m = new InputMachine();
    m.step(ev('down', 1, 'touch', 100, 100));
    m.step(ev('move', 1, 'touch', 102, 101));
    t += 1_500;
    expect(types(m.step(ev('down', 2, 'pen', 300, 300)))).toEqual(['tool-cancel', 'tool-begin']);
  });
});
