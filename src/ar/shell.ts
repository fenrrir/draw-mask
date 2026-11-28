import * as THREE from 'three';
import type { CanonicalModel, HeadMetrics } from '../canonical';
import type { MoldeSpec } from '../draw/molde';
import { toCanonical, toCanvas } from '../draw/molde';

const NX = 96; // células na horizontal (~3 mm cada)
const NY = 115; // células na vertical
const SKIN_GAP = 0.2; // cm entre a pele e a casca
const MAX_Z_JUMP = 2; // cm; triângulos com salto maior (borda rosto/cilindro) são descartados

/**
 * Casca: malha em grade que cobre a área do molde, presa ao espaço canônico.
 * O z de cada vértice vem da primeira superfície que um raio frontal encontra:
 *   1. o rosto canônico (+2 mm);  2. um cilindro vertical em volta da cabeça;  3. um plano no eixo do cilindro.
 * A UV de cada vértice é a posição dele no molde, então o canvas de desenho é a textura.
 */
export function buildShell(
  model: CanonicalModel,
  spec: MoldeSpec,
  metrics: HeadMetrics,
  texture: THREE.Texture,
): THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> {
  const cols = NX + 1;
  const rows = NY + 1;
  const faceZ = rasterizeFaceHeight(model, spec, cols, rows);

  const positions = new Float32Array(cols * rows * 3);
  const uvs = new Float32Array(cols * rows * 2);
  const { R, za, cx } = metrics;

  for (let iy = 0; iy < rows; iy++) {
    for (let ix = 0; ix < cols; ix++) {
      const i = iy * cols + ix;
      const px = (ix / NX) * spec.W;
      const py = (iy / NY) * spec.H;
      const { x, y } = toCanonical(spec, px, py);
      let z: number;
      if (faceZ[i] > Number.NEGATIVE_INFINITY) {
        z = faceZ[i] + SKIN_GAP;
      } else if (Math.abs(x - cx) < R) {
        z = za + Math.sqrt(R * R - (x - cx) * (x - cx));
      } else {
        z = za;
      }
      positions.set([x, y, z], i * 3);
      uvs.set([px / spec.W, 1 - py / spec.H], i * 2);
    }
  }

  const index: number[] = [];
  const zAt = (i: number) => positions[i * 3 + 2];
  const pushTri = (a: number, b: number, c: number) => {
    const za_ = zAt(a);
    const zb = zAt(b);
    const zc = zAt(c);
    if (Math.max(za_, zb, zc) - Math.min(za_, zb, zc) <= MAX_Z_JUMP) index.push(a, b, c);
  };
  for (let iy = 0; iy < NY; iy++) {
    for (let ix = 0; ix < NX; ix++) {
      const a = iy * cols + ix;
      const b = a + 1;
      const c = a + cols;
      const d = c + 1;
      pushTri(a, b, c);
      pushTri(b, d, c);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geometry.setIndex(index);

  const material = new THREE.MeshBasicMaterial({
    map: texture,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.renderOrder = 1;
  mesh.frustumCulled = false;
  return mesh;
}

/**
 * Altura (z) do rosto canônico em cada ponto da grade, por rasterização dos triângulos
 * no espaço do molde. Fica -Infinity onde o rosto não cobre.
 */
function rasterizeFaceHeight(
  model: CanonicalModel,
  spec: MoldeSpec,
  cols: number,
  rows: number,
): Float32Array {
  const heights = new Float32Array(cols * rows).fill(Number.NEGATIVE_INFINITY);
  const gx = new Float32Array(model.vertexCount);
  const gy = new Float32Array(model.vertexCount);
  const gz = new Float32Array(model.vertexCount);
  const p = new THREE.Vector3();
  for (let v = 0; v < model.vertexCount; v++) {
    model.point(v, p);
    const { px, py } = toCanvas(spec, p.x, p.y);
    gx[v] = (px / spec.W) * (cols - 1);
    gy[v] = (py / spec.H) * (rows - 1);
    gz[v] = p.z;
  }

  const idx = model.indices;
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t];
    const b = idx[t + 1];
    const c = idx[t + 2];
    const x0 = gx[a], y0 = gy[a], x1 = gx[b], y1 = gy[b], x2 = gx[c], y2 = gy[c];
    const det = (y1 - y2) * (x0 - x2) + (x2 - x1) * (y0 - y2);
    if (Math.abs(det) < 1e-9) continue;
    const minX = Math.max(0, Math.ceil(Math.min(x0, x1, x2)));
    const maxX = Math.min(cols - 1, Math.floor(Math.max(x0, x1, x2)));
    const minY = Math.max(0, Math.ceil(Math.min(y0, y1, y2)));
    const maxY = Math.min(rows - 1, Math.floor(Math.max(y0, y1, y2)));
    for (let iy = minY; iy <= maxY; iy++) {
      for (let ix = minX; ix <= maxX; ix++) {
        const w0 = ((y1 - y2) * (ix - x2) + (x2 - x1) * (iy - y2)) / det;
        const w1 = ((y2 - y0) * (ix - x2) + (x0 - x2) * (iy - y2)) / det;
        const w2 = 1 - w0 - w1;
        if (w0 < -1e-6 || w1 < -1e-6 || w2 < -1e-6) continue;
        const z = w0 * gz[a] + w1 * gz[b] + w2 * gz[c];
        const i = iy * cols + ix;
        if (z > heights[i]) heights[i] = z;
      }
    }
  }
  return heights;
}
