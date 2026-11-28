import './styles.css';
import * as THREE from 'three';
import { registerSW } from 'virtual:pwa-register';
import { config, OBJ_URL } from './config';
import { headMetrics, loadCanonical } from './canonical';
import { drawMolde, makeMoldeSpec, templateLoops, type MoldeSpec } from './draw/molde';
import { buildRegionMap } from './draw/regions';
import { DrawingBoard, canvasToBlob } from './draw/board';
import { ToolController } from './draw/tools/controller';
import { InputRouter } from './draw/input';
import { PaperView } from './draw/paperView';
import { Toolbar } from './ui/toolbar';
import { TextBar } from './ui/textBar';
import { startCamera } from './camera';
import { createTracker } from './ar/tracker';
import { MirrorLoop } from './ar/loop';
import { MirrorScene } from './ar/scene';
import { buildShell } from './ar/shell';
import { buildOccluder } from './ar/occluder';
import { deleteDrawing, listDrawings, saveDrawing } from './storage';
import { capturePhoto, sharePhoto } from './photo';

registerSW({ immediate: true });

// Só no dev: câmera falsa e helpers de teste (ver src/dev/testkit.ts).
if (import.meta.env.DEV && new URLSearchParams(location.search).has('fakecam')) {
  (await import('./dev/testkit')).installTestkit();
}

type Mode = 'split' | 'draw' | 'mirror';

function el<T extends HTMLElement = HTMLElement>(id: string): T {
  const node = document.getElementById(id);
  if (!node) throw new Error(`#${id} não encontrado no HTML`);
  return node as T;
}

const ui = {
  app: el('app'),
  tools: el('tools'),
  moldeArea: el('molde-area'),
  btnRotate: el<HTMLButtonElement>('btn-rotate'),
  btnZoomReset: el<HTMLButtonElement>('btn-zoom-reset'),
  paper: el('paper'),
  moldeCanvas: el<HTMLCanvasElement>('molde-canvas'),
  drawCanvas: el<HTMLCanvasElement>('draw-canvas'),
  previewCanvas: el<HTMLCanvasElement>('preview-canvas'),
  mirrorArea: el('mirror-area'),
  stage: el('stage'),
  video: el<HTMLVideoElement>('video'),
  glCanvas: el<HTMLCanvasElement>('gl-canvas'),
  faceHint: el('face-hint'),
  btnDebug: el<HTMLButtonElement>('btn-debug'),
  btnFull: el<HTMLButtonElement>('btn-full'),
  btnPhoto: el<HTMLButtonElement>('btn-photo'),
  gallery: el('gallery'),
  galleryGrid: el('gallery-grid'),
  btnNew: el<HTMLButtonElement>('btn-new'),
  btnGalleryClose: el<HTMLButtonElement>('btn-gallery-close'),
  photo: el('photo'),
  photoImg: el<HTMLImageElement>('photo-img'),
  btnShare: el<HTMLButtonElement>('btn-share'),
  btnPhotoClose: el<HTMLButtonElement>('btn-photo-close'),
  start: el('start'),
  btnStart: el<HTMLButtonElement>('btn-start'),
  startMsg: el('start-msg'),
  toast: el('toast'),
  fps: el('fps'),
};

let toastTimer = 0;
function toast(text: string): void {
  ui.toast.textContent = text;
  ui.toast.classList.remove('hidden');
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => ui.toast.classList.add('hidden'), 1200);
}

/** Encaixa `box` dentro de `area` mantendo a proporção. */
function fit(box: HTMLElement, area: HTMLElement, aspect: number): { w: number; h: number } {
  const aw = Math.max(area.clientWidth - 16, 0);
  const ah = Math.max(area.clientHeight - 16, 0);
  let w = aw;
  let h = w / aspect;
  if (h > ah) {
    h = ah;
    w = h * aspect;
  }
  const size = { w: Math.floor(w), h: Math.floor(h) };
  box.style.width = `${size.w}px`;
  box.style.height = `${size.h}px`;
  return size;
}

async function makeThumb(spec: MoldeSpec): Promise<Blob> {
  const c = document.createElement('canvas');
  c.width = 250;
  c.height = Math.round((250 * spec.H) / spec.W);
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D indisponível.');
  ctx.drawImage(ui.moldeCanvas, 0, 0, c.width, c.height);
  ctx.drawImage(ui.drawCanvas, 0, 0, c.width, c.height);
  return canvasToBlob(c, 'image/png');
}

async function boot(): Promise<void> {
  ui.btnStart.disabled = true;
  ui.startMsg.textContent = 'Carregando…';

  // 1. Modelo canônico → molde e desenho (funcionam mesmo sem câmera).
  const model = await loadCanonical(OBJ_URL);
  const metrics = headMetrics(model, config.zOffset);
  const spec = makeMoldeSpec(metrics);
  drawMolde(ui.moldeCanvas, spec, model, metrics);
  const board = new DrawingBoard(ui.drawCanvas, spec.W, spec.H);
  const regions = buildRegionMap(spec.W, spec.H, templateLoops(model, spec));
  const tools = new ToolController(board, ui.previewCanvas, regions, new TextBar());
  const paperView = new PaperView(ui.paper, ui.moldeArea, { W: spec.W, H: spec.H });
  new InputRouter(ui.moldeArea, {
    screenToCanvas: (clientX, clientY) => paperView.screenToCanvas(clientX, clientY),
    beforeDown: () => paperView.finishAnimation(),
    tool: () => tools.tool,
    view: paperView,
  });
  // ↻ só em tela cheia (CSS); 🔍 só quando há zoom.
  ui.btnRotate.addEventListener('click', () => paperView.rotate90());
  ui.btnZoomReset.addEventListener('click', () => paperView.resetZoom());
  paperView.onChange = () => ui.btnZoomReset.classList.toggle('hidden', !paperView.zoomed);

  // 2. Câmera e rastreador em paralelo.
  const [, tracker] = await Promise.all([startCamera(ui.video), createTracker()]);

  // 3. Espelho: casca com o canvas de desenho como textura + oclusor, dentro do grupo head.
  const mirror = new MirrorScene(ui.glCanvas);
  const texture = new THREE.CanvasTexture(ui.drawCanvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const shell = buildShell(model, spec, metrics, texture);
  const occluder = buildOccluder(model, metrics, config.occluderScale);
  mirror.head.add(occluder.group, shell);

  const loop = new MirrorLoop({
    video: ui.video,
    tracker,
    mirror,
    shell,
    texture,
    faceHint: ui.faceHint,
    fps: ui.fps,
  });
  board.onChange = () => loop.markDirty();

  // 4. Salvar e galeria.
  let currentId: string | null = null;
  let createdAt = 0;
  let thumbUrls: string[] = [];

  const save = async () => {
    tools.flush();
    const now = Date.now();
    if (currentId === null) {
      currentId = crypto.randomUUID();
      createdAt = now;
    }
    const [png, thumb] = await Promise.all([board.toBlob(), makeThumb(spec)]);
    await saveDrawing({ id: currentId, png, thumb, molde: spec, createdAt, updatedAt: now });
    toast('✅');
  };

  const closeGallery = () => {
    ui.gallery.classList.add('hidden');
    thumbUrls.forEach((u) => URL.revokeObjectURL(u));
    thumbUrls = [];
    ui.galleryGrid.replaceChildren();
  };

  const openGallery = async () => {
    tools.flush();
    const items = await listDrawings();
    ui.galleryGrid.replaceChildren();
    for (const d of items) {
      const card = document.createElement('div');
      card.className = 'thumb';
      const img = document.createElement('img');
      const url = URL.createObjectURL(d.thumb);
      thumbUrls.push(url);
      img.src = url;
      img.alt = '';
      img.addEventListener('click', async () => {
        tools.cancel();
        await board.load(d.png);
        currentId = d.id;
        createdAt = d.createdAt;
        closeGallery();
      });
      // Apagar pede dois toques, para não sumir com um desenho sem querer.
      const del = document.createElement('button');
      del.className = 'del';
      del.textContent = '🗑️';
      del.setAttribute('aria-label', 'Apagar desenho');
      del.addEventListener('click', async (ev) => {
        ev.stopPropagation();
        if (del.dataset.armed !== '1') {
          del.dataset.armed = '1';
          del.textContent = '❗';
          window.setTimeout(() => {
            del.dataset.armed = '';
            del.textContent = '🗑️';
          }, 2000);
          return;
        }
        await deleteDrawing(d.id);
        if (currentId === d.id) currentId = null;
        card.remove();
      });
      card.append(img, del);
      ui.galleryGrid.append(card);
    }
    ui.gallery.classList.remove('hidden');
  };

  ui.btnGalleryClose.addEventListener('click', closeGallery);
  ui.btnNew.addEventListener('click', () => {
    tools.cancel();
    board.reset();
    currentId = null;
    closeGallery();
  });
  // Modos da tela: dividido, desenho em tela cheia (espelho pausado) e espelho em tela cheia.
  let mode: Mode = 'split';
  const setMode = (next: Mode) => {
    mode = next;
    ui.app.classList.toggle('full-draw', mode === 'draw');
    ui.app.classList.toggle('full-mirror', mode === 'mirror');
    ui.btnFull.classList.toggle('selected', mode === 'mirror');
    toolbar.setDrawMode(mode === 'draw');
    layout();
    // O giro do papel é só do modo tela cheia.
    paperView.allowRotate = mode === 'draw';
    if (mode !== 'draw') paperView.resetAll();
    if (mode === 'draw' || document.hidden) loop.stop();
    else loop.start();
  };
  const toolbar = new Toolbar(ui.tools, tools, {
    undo: () => {
      if (!tools.interrupt()) board.undo();
    },
    clear: () => board.clear(),
    save: () => void save(),
    gallery: () => void openGallery(),
    toggleDrawMode: () => setMode(mode === 'draw' ? 'split' : 'draw'),
  });
  toolbar.screenScale = () => paperView.state.scale;
  // Teclado (Mac): + e − dão zoom, 0 mostra o papel inteiro, r gira (tela cheia), ⌘Z desfaz.
  window.addEventListener('keydown', (e) => {
    if ((e.target as Element | null)?.closest?.('input, textarea')) return;
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      if (!tools.interrupt()) board.undo();
    } else if (e.metaKey || e.ctrlKey || e.altKey) {
      return;
    } else if (e.key === '+' || e.key === '=') {
      paperView.zoomBy(1.25);
    } else if (e.key === '-') {
      paperView.zoomBy(0.8);
    } else if (e.key === '0') {
      paperView.resetZoom();
    } else if (e.key === 'r' && mode === 'draw') {
      paperView.rotate90();
    }
  });
  // Em segundo plano, nada de câmera nem render.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) loop.stop();
    else if (mode !== 'draw') loop.start();
  });

  // 5. Layout: molde e palco do espelho mantêm a proporção do canvas e do vídeo.
  const layout = () => {
    paperView.setViewport(ui.moldeArea.clientWidth, ui.moldeArea.clientHeight);
    const v = ui.video;
    const aspect = v.videoWidth > 0 && v.videoHeight > 0 ? v.videoWidth / v.videoHeight : 4 / 3;
    const { w, h } = fit(ui.stage, ui.mirrorArea, aspect);
    mirror.resize(w, h);
  };
  layout();
  window.addEventListener('resize', layout);
  ui.video.addEventListener('resize', layout);
  new ResizeObserver(layout).observe(ui.app);

  // 6. Botões do espelho.
  let debug = false;
  const setDebug = (on: boolean) => {
    debug = on;
    loop.debug = on;
    occluder.setDebug(on);
    ui.fps.classList.toggle('hidden', !on);
    ui.btnDebug.classList.toggle('selected', on);
  };
  setDebug(config.debug);
  loop.start();
  ui.btnDebug.addEventListener('click', () => setDebug(!debug));
  ui.btnFull.addEventListener('click', () => setMode(mode === 'mirror' ? 'split' : 'mirror'));

  let photoFile: File | null = null;
  let photoUrl = '';
  ui.btnPhoto.addEventListener('click', async () => {
    tools.flush();
    photoFile = await capturePhoto(ui.video, mirror);
    if (photoUrl) URL.revokeObjectURL(photoUrl);
    photoUrl = URL.createObjectURL(photoFile);
    ui.photoImg.src = photoUrl;
    ui.photo.classList.remove('hidden');
  });
  // O Compartilhar sai de um toque novo, para o Safari aceitar.
  ui.btnShare.addEventListener('click', () => {
    if (photoFile) void sharePhoto(photoFile);
  });
  ui.btnPhotoClose.addEventListener('click', () => ui.photo.classList.add('hidden'));

  ui.start.classList.add('hidden');
}

function describeError(err: unknown): string {
  if (err instanceof DOMException) {
    if (err.name === 'NotAllowedError') {
      return 'A câmera foi bloqueada. Permita a câmera para este site nos ajustes do Safari e toque em 🔄.';
    }
    if (err.name === 'NotFoundError') return 'Nenhuma câmera encontrada.';
  }
  return err instanceof Error ? err.message : String(err);
}

// Impede o zoom por pinça do Safari no app inteiro.
for (const type of ['gesturestart', 'gesturechange', 'gestureend']) {
  document.addEventListener(type, (e) => e.preventDefault(), { passive: false });
}

let failed = false;
ui.btnStart.addEventListener('click', () => {
  if (failed) {
    location.reload();
    return;
  }
  boot().catch((err: unknown) => {
    console.error(err);
    failed = true;
    ui.btnStart.disabled = false;
    ui.btnStart.textContent = '🔄';
    ui.startMsg.textContent = describeError(err);
  });
});
