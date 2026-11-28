/**
 * Só no `npm run dev`, com `?fakecam=1`: troca a câmera por um canvas animado e expõe helpers em
 * `window.__dm` para testar o desenho num navegador sem câmera (como o painel do app Claude).
 */
interface DragOptions {
  kind?: 'mouse' | 'pen' | 'touch';
  id?: number;
  /** pontos em px da tela, em vez de px do canvas de desenho */
  screen?: boolean;
  button?: number;
}

type Pt = [number, number];

function fakeCamera(): void {
  const c = document.createElement('canvas');
  c.width = 1280;
  c.height = 720;
  const g = c.getContext('2d');
  window.setInterval(() => {
    if (!g) return;
    const t = performance.now() / 1000;
    g.fillStyle = `hsl(${(t * 20) % 360},40%,45%)`;
    g.fillRect(0, 0, c.width, c.height);
  }, 33);
  navigator.mediaDevices.getUserMedia = async () => c.captureStream(30);
}

function drawCanvas(): HTMLCanvasElement {
  return document.getElementById('draw-canvas') as HTMLCanvasElement;
}

function pixels(): ImageData {
  const cv = drawCanvas();
  return cv.getContext('2d')!.getImageData(0, 0, cv.width, cv.height);
}

/** Converte px do canvas de desenho para px da tela, pela matriz do papel (vale com giro). */
function canvasToScreen([x, y]: Pt): Pt {
  const paper = document.getElementById('paper')!;
  const p = new DOMMatrix(getComputedStyle(paper).transform).transformPoint({ x, y });
  const a = document.getElementById('molde-area')!.getBoundingClientRect();
  return [a.left + p.x, a.top + p.y];
}

function pointer(type: string, [x, y]: Pt, o: Required<DragOptions>, buttons: number): void {
  document.getElementById('molde-area')!.dispatchEvent(
    new PointerEvent(type, {
      bubbles: true,
      cancelable: true,
      pointerId: o.id,
      pointerType: o.kind,
      clientX: x,
      clientY: y,
      button: type === 'pointermove' ? -1 : o.button,
      buttons,
      pressure: buttons ? 0.5 : 0,
      isPrimary: true,
    }),
  );
}

export function installTestkit(): void {
  fakeCamera();
  const dm = {
    /** quantos pixels do desenho têm alguma tinta */
    ink(): number {
      const d = pixels().data;
      let n = 0;
      for (let i = 3; i < d.length; i += 4) if (d[i] > 0) n++;
      return n;
    },
    /** RGBA de um pixel do desenho */
    px(x: number, y: number): number[] {
      return Array.from(drawCanvas().getContext('2d')!.getImageData(x, y, 1, 1).data);
    },
    canvasToScreen,
    /** arraste com Pointer Events sintéticos */
    drag(points: Pt[], opts: DragOptions = {}): void {
      const o: Required<DragOptions> = { kind: 'mouse', id: 1, screen: false, button: 0, ...opts };
      const pts = o.screen ? points : points.map(canvasToScreen);
      pointer('pointerdown', pts[0], o, 1);
      for (const p of pts.slice(1)) pointer('pointermove', p, o, 1);
      pointer('pointerup', pts[pts.length - 1], o, 0);
    },
    /** um evento só, para montar gestos com vários dedos */
    pointer(type: 'pointerdown' | 'pointermove' | 'pointerup', p: Pt, opts: DragOptions = {}): void {
      const o: Required<DragOptions> = { kind: 'touch', id: 1, screen: true, button: 0, ...opts };
      pointer(type, o.screen ? p : canvasToScreen(p), o, type === 'pointerup' ? 0 : 1);
    },
  };
  (window as unknown as { __dm: typeof dm }).__dm = dm;
}
