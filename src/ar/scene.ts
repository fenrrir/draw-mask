import * as THREE from 'three';
import { config } from '../config';

/**
 * Cena do espelho: câmera perspectiva na origem olhando para -Z, como a câmera virtual do
 * MediaPipe. O grupo `head` recebe a matriz de pose; casca e oclusor ficam dentro dele.
 */
export class MirrorScene {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  readonly head = new THREE.Group();

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.camera = new THREE.PerspectiveCamera(config.fov, 16 / 9, 1, 10000);
    this.head.matrixAutoUpdate = false;
    this.scene.add(this.head);
  }

  resize(width: number, height: number): void {
    if (width <= 0 || height <= 0) return;
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  setPose(matrix: THREE.Matrix4): void {
    this.head.matrix.copy(matrix);
    this.head.matrixWorldNeedsUpdate = true;
  }

  render(): void {
    this.renderer.render(this.scene, this.camera);
  }
}
