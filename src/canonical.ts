import * as THREE from 'three';

/** Pontos do MediaPipe usados como referência. O índice do vértice no OBJ é o número do ponto. */
export const LM = {
  foreheadTop: 10,
  chin: 152,
  faceSideA: 234,
  faceSideB: 454,
  eyeOuterA: 33,
  eyeOuterB: 263,
  noseTip: 1,
} as const;

/** Modelo canônico do MediaPipe: 468 vértices em centímetros, +Y para cima, +Z para a frente. */
export class CanonicalModel {
  constructor(
    readonly positions: Float32Array,
    readonly indices: Uint32Array,
  ) {}

  get vertexCount(): number {
    return this.positions.length / 3;
  }

  point(i: number, out = new THREE.Vector3()): THREE.Vector3 {
    return out.fromArray(this.positions, i * 3);
  }

  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    g.setIndex(new THREE.BufferAttribute(this.indices, 1));
    g.computeVertexNormals();
    return g;
  }
}

export async function loadCanonical(url: string): Promise<CanonicalModel> {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Não encontrei ${url} (HTTP ${res.status}). Rode "npm run fetch-models".`);
  }
  return parseObj(await res.text());
}

/** Parser mínimo de OBJ: só "v" e "f". Mantém a ordem dos vértices (= pontos do MediaPipe). */
export function parseObj(text: string): CanonicalModel {
  const pos: number[] = [];
  const idx: number[] = [];
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (line.startsWith('v ')) {
      const parts = line.split(/\s+/);
      pos.push(Number(parts[1]), Number(parts[2]), Number(parts[3]));
    } else if (line.startsWith('f ')) {
      const verts = line
        .split(/\s+/)
        .slice(1)
        .map((token) => Number(token.split('/')[0]) - 1);
      for (let i = 1; i + 1 < verts.length; i++) idx.push(verts[0], verts[i], verts[i + 1]);
    }
  }
  if (pos.length / 3 < 468) throw new Error(`OBJ com ${pos.length / 3} vértices; esperava 468.`);
  return new CanonicalModel(new Float32Array(pos), new Uint32Array(idx));
}

/** Medidas da cabeça derivadas do modelo canônico, todas em cm. */
export interface HeadMetrics {
  /** centro horizontal do rosto */
  cx: number;
  /** metade da largura do rosto (pontos 234 a 454) */
  halfWidth: number;
  /** raio do cilindro da casca (rosto + cabelo + ajuste) */
  R: number;
  /** z do eixo do cilindro */
  za: number;
  yForehead: number;
  zForehead: number;
  yChin: number;
  yEyes: number;
}

export function headMetrics(model: CanonicalModel, zOffset = 0): HeadMetrics {
  const a = model.point(LM.faceSideA);
  const b = model.point(LM.faceSideB);
  const top = model.point(LM.foreheadTop);
  const chin = model.point(LM.chin);
  const eyeA = model.point(LM.eyeOuterA);
  const eyeB = model.point(LM.eyeOuterB);
  const halfWidth = a.distanceTo(b) / 2;
  const R = halfWidth + 1 + zOffset;
  // Frente do cilindro 0,5 cm à frente do topo da testa (mais o ajuste de cabelo).
  const zFront = top.z + 0.5 + zOffset;
  return {
    cx: (a.x + b.x) / 2,
    halfWidth,
    R,
    za: zFront - R,
    yForehead: top.y,
    zForehead: top.z,
    yChin: chin.y,
    yEyes: (eyeA.y + eyeB.y) / 2,
  };
}
