import './styles.css';
import * as THREE from 'three';
import { registerSW } from 'virtual:pwa-register';
import { config, OBJ_URL } from './config';
import { headMetrics, loadCanonical } from './canonical';
import { drawMolde, makeMoldeSpec, type MoldeSpec } from './draw/molde';
import { DrawingBoard, canvasToBlob } from './draw/board';
import { ToolController } from './draw/tools/controller';
import { InputRouter } from './draw/input';
import { startCamera } from './camera';
import { createTracker } from './ar/tracker';
import { PoseSmoother } from './ar/smoothing';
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

function el<T extends HTMLElement = HTMLElement>(id: string): T {
  const node = document.getElementById(id);
  if (!node) throw new Error(`#${id} não encontrado no HTML`);
  return node as T;
}

const ui = {
  app: el('app'),
  colors: el('colors'),
  tools: el('tools'),
  moldeArea: el('molde-area'),
  paper: el('paper'),
  moldeCanvas: el<HTMLCanvasElement>('molde-canvas'),
  drawCanvas: el<HTMLCanvasElement>('draw-canvas'),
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

/** 8 cores fortes + branco (para desenhar sobre cabelo escuro). */
const COLORS = ['#e53935', '#fb8c00', '#fdd835', '#43a047', '#1e88e5', '#8e24aa', '#ec407a', '#212121', '#ffffff'];
/** Espessuras em px do canvas de desenho (33 px ≈ 1 cm no rosto). */
const SIZES = [8, 18, 36];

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

function toolButton(label: string, aria: string): HTMLButtonElement {
  const b = document.createElement('button');
  b.className = 'tool';
  b.textContent = label;
  b.setAttribute('aria-label', aria);
  return b;
}

function buildToolbars(
  board: DrawingBoard,
  tools: ToolController,
  actions: { save(): void; gallery(): void },
): void {
  const swatches: HTMLButtonElement[] = [];
  const sizeButtons: HTMLButtonElement[] = [];
  const eraser = toolButton('🧽', 'Borracha');

  const refresh = () => {
    for (const b of swatches) {
      const erasing = tools.current === 'eraser';
      b.classList.toggle('selected', !erasing && b.dataset.color === tools.style.color);
    }
    for (const b of sizeButtons) b.classList.toggle('selected', Number(b.dataset.size) === tools.style.size);
    eraser.classList.toggle('selected', tools.current === 'eraser');
  };

  for (const color of COLORS) {
    const b = document.createElement('button');
    b.className = 'swatch';
    b.style.background = color;
    b.dataset.color = color;
    b.setAttribute('aria-label', `Cor ${color}`);
    b.addEventListener('click', () => {
      tools.setStyle({ color });
      tools.select('brush');
    });
    swatches.push(b);
    ui.colors.append(b);
  }

  SIZES.forEach((size, i) => {
    const b = toolButton('', `Tamanho ${i + 1}`);
    const dot = document.createElement('span');
    dot.className = 'size-dot';
    const d = 8 + i * 8;
    dot.style.width = `${d}px`;
    dot.style.height = `${d}px`;
    b.append(dot);
    b.dataset.size = String(size);
    b.addEventListener('click', () => {
      tools.setStyle({ size });
    });
    sizeButtons.push(b);
    ui.tools.append(b);
  });

  eraser.addEventListener('click', () => {
    tools.select(tools.current === 'eraser' ? 'brush' : 'eraser');
  });
  const undo = toolButton('↩️', 'Desfazer');
  undo.addEventListener('click', () => board.undo());
  const clear = toolButton('🗑️', 'Apagar tudo');
  clear.addEventListener('click', () => board.clear());
  const save = toolButton('💾', 'Salvar');
  save.addEventListener('click', () => actions.save());
  const gallery = toolButton('🖼️', 'Galeria');
  gallery.addEventListener('click', () => actions.gallery());
  ui.tools.append(eraser, undo, clear, save, gallery);
  tools.onChange = refresh;
  refresh();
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
  const tools = new ToolController(board);
  new InputRouter(ui.moldeArea, {
    screenToCanvas(clientX, clientY) {
      const r = ui.drawCanvas.getBoundingClientRect();
      return { x: ((clientX - r.left) * spec.W) / r.width, y: ((clientY - r.top) * spec.H) / r.height };
    },
    tool: () => tools.tool,
  });

  // 2. Câmera e rastreador em paralelo.
  const [, tracker] = await Promise.all([startCamera(ui.video), createTracker()]);

  // 3. Espelho: casca com o canvas de desenho como textura + oclusor, dentro do grupo head.
  const mirror = new MirrorScene(ui.glCanvas);
  const texture = new THREE.CanvasTexture(ui.drawCanvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const shell = buildShell(model, spec, metrics, texture);
  const occluder = buildOccluder(model, metrics, config.occluderScale);
  mirror.head.add(occluder.group, shell);

  let dirty = true;
  board.onChange = () => {
    dirty = true;
  };

  // 4. Salvar e galeria.
  let currentId: string | null = null;
  let createdAt = 0;
  let thumbUrls: string[] = [];

  const save = async () => {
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
  buildToolbars(board, tools, { save: () => void save(), gallery: () => void openGallery() });

  // 5. Layout: molde e palco do espelho mantêm a proporção do canvas e do vídeo.
  const layout = () => {
    fit(ui.paper, ui.moldeArea, spec.W / spec.H);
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
    occluder.setDebug(on);
    ui.fps.classList.toggle('hidden', !on);
    ui.btnDebug.classList.toggle('selected', on);
  };
  setDebug(config.debug);
  ui.btnDebug.addEventListener('click', () => setDebug(!debug));
  ui.btnFull.addEventListener('click', () => {
    ui.app.classList.toggle('full-mirror');
    layout();
  });

  let photoFile: File | null = null;
  let photoUrl = '';
  ui.btnPhoto.addEventListener('click', async () => {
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

  // 7. Laço: detecta a cada frame novo do vídeo, suaviza a pose e desenha.
  const smoother = new PoseSmoother(config.smoothMinCutoff, config.smoothBeta);
  const pose = new THREE.Matrix4();
  let lastVideoTime = -1;
  let lastSeen = Number.NEGATIVE_INFINITY;
  let lastUpload = 0;
  let fade = 0;
  let frames = 0;
  let fpsT0 = performance.now();
  let detectMs = 0;

  const frame = (now: number) => {
    requestAnimationFrame(frame);
    const v = ui.video;
    if (v.readyState >= 2 && v.currentTime !== lastVideoTime) {
      lastVideoTime = v.currentTime;
      const t0 = performance.now();
      const result = tracker.detectForVideo(v, now);
      detectMs = performance.now() - t0;
      const m = result.facialTransformationMatrixes?.[0];
      if (m) {
        // Rosto voltou depois de sumir: recomeça o filtro na pose nova, sem "deslizar".
        if (now - lastSeen > 500) smoother.reset();
        smoother.update(m.data, now / 1000, pose, config.transposePose);
        mirror.setPose(pose);
        lastSeen = now;
      }
    }

    const visible = now - lastSeen < 150;
    fade += ((visible ? 1 : 0) - fade) * 0.25;
    shell.material.opacity = fade;
    mirror.head.visible = fade > 0.02;
    ui.faceHint.classList.toggle('hidden', now - lastSeen < 1000);

    // Reenvia a textura no máximo ~20 vezes por segundo.
    if (dirty && now - lastUpload > 50) {
      texture.needsUpdate = true;
      dirty = false;
      lastUpload = now;
    }

    mirror.render();

    frames++;
    if (debug && now - fpsT0 > 500) {
      const fps = (frames * 1000) / (now - fpsT0);
      ui.fps.textContent = `${fps.toFixed(0)} fps\ndetect ${detectMs.toFixed(1)} ms`;
      frames = 0;
      fpsT0 = now;
    }
  };
  requestAnimationFrame(frame);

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
document.addEventListener('gesturestart', (e) => e.preventDefault());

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
