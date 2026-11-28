import * as THREE from 'three';
import type { FaceLandmarker } from '@mediapipe/tasks-vision';
import { config } from '../config';
import { PoseSmoother } from './smoothing';
import type { MirrorScene } from './scene';

export interface MirrorLoopDeps {
  video: HTMLVideoElement;
  tracker: FaceLandmarker;
  mirror: MirrorScene;
  shell: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  texture: THREE.Texture;
  faceHint: HTMLElement;
  fps: HTMLElement;
}

/**
 * Laço do espelho: detecta o rosto a cada frame novo do vídeo, suaviza a pose, reenvia a textura
 * do desenho quando ela muda e desenha. Pode parar (modo desenho em tela cheia, app em segundo
 * plano) sem desligar a câmera: pedir a câmera de novo num PWA instalado no iOS não é confiável.
 */
export class MirrorLoop {
  debug = false;

  private running = false;
  private raf = 0;
  private readonly smoother = new PoseSmoother(config.smoothMinCutoff, config.smoothBeta);
  private readonly pose = new THREE.Matrix4();
  private lastVideoTime = -1;
  private lastSeen = Number.NEGATIVE_INFINITY;
  private lastUpload = 0;
  private dirty = true;
  private fade = 0;
  private frames = 0;
  private fpsT0 = performance.now();
  private detectMs = 0;

  constructor(private readonly d: MirrorLoopDeps) {}

  get isRunning(): boolean {
    return this.running;
  }

  /** O desenho mudou: reenviar a textura no próximo frame (no máximo a cada 50 ms). */
  markDirty(): void {
    this.dirty = true;
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    // Recomeça do zero: sem pose antiga, desenho apagado até o rosto aparecer, textura nova.
    this.smoother.reset();
    this.lastSeen = Number.NEGATIVE_INFINITY;
    this.lastVideoTime = -1;
    this.fade = 0;
    this.d.shell.material.opacity = 0;
    this.dirty = true;
    this.frames = 0;
    this.fpsT0 = performance.now();
    void this.d.video.play().catch(() => {});
    this.raf = requestAnimationFrame(this.frame);
  }

  stop(): void {
    if (!this.running) return;
    this.running = false;
    cancelAnimationFrame(this.raf);
    this.d.video.pause();
  }

  private readonly frame = (now: number): void => {
    if (!this.running) return;
    this.raf = requestAnimationFrame(this.frame);
    const { video, tracker, mirror, shell, texture } = this.d;

    if (video.readyState >= 2 && video.currentTime !== this.lastVideoTime) {
      this.lastVideoTime = video.currentTime;
      const t0 = performance.now();
      const result = tracker.detectForVideo(video, now);
      this.detectMs = performance.now() - t0;
      const m = result.facialTransformationMatrixes?.[0];
      if (m) {
        // Rosto voltou depois de sumir: recomeça o filtro na pose nova, sem "deslizar".
        if (now - this.lastSeen > 500) this.smoother.reset();
        this.smoother.update(m.data, now / 1000, this.pose, config.transposePose);
        mirror.setPose(this.pose);
        this.lastSeen = now;
      }
    }

    const visible = now - this.lastSeen < 150;
    this.fade += ((visible ? 1 : 0) - this.fade) * 0.25;
    shell.material.opacity = this.fade;
    mirror.head.visible = this.fade > 0.02;
    this.d.faceHint.classList.toggle('hidden', now - this.lastSeen < 1000);

    // Reenvia a textura no máximo ~20 vezes por segundo.
    if (this.dirty && now - this.lastUpload > 50) {
      texture.needsUpdate = true;
      this.dirty = false;
      this.lastUpload = now;
    }

    mirror.render();

    this.frames++;
    if (this.debug && now - this.fpsT0 > 500) {
      const fps = (this.frames * 1000) / (now - this.fpsT0);
      this.d.fps.textContent = `${fps.toFixed(0)} fps\ndetect ${this.detectMs.toFixed(1)} ms`;
      this.frames = 0;
      this.fpsT0 = now;
    }
  };
}
