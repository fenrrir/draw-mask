import type { MirrorScene } from './ar/scene';
import { canvasToBlob } from './draw/brush';

/** Compõe vídeo + WebGL, espelhados como a criança vê, e devolve um JPEG. */
export async function capturePhoto(video: HTMLVideoElement, mirror: MirrorScene): Promise<File> {
  const w = video.videoWidth;
  const h = video.videoHeight;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D indisponível.');
  ctx.translate(w, 0);
  ctx.scale(-1, 1);
  ctx.drawImage(video, 0, 0, w, h);
  // Renderiza agora para o buffer do WebGL estar preenchido ao copiar.
  mirror.render();
  ctx.drawImage(mirror.renderer.domElement, 0, 0, w, h);
  const blob = await canvasToBlob(canvas, 'image/jpeg', 0.92);
  return new File([blob], `drawmask-${Date.now()}.jpg`, { type: 'image/jpeg' });
}

/** Compartilhar (no iPad: Compartilhar → Salvar Imagem). Sem suporte, baixa o arquivo. */
export async function sharePhoto(file: File): Promise<void> {
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return;
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      console.warn('[photo] share falhou, baixando', err);
    }
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
