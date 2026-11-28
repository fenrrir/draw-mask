import * as THREE from 'three';

/**
 * 1€ filter (Casiez, Roussel e Vogel, CHI 2012): passa-baixa com corte que sobe com a velocidade.
 * Ajuste: comece com beta = 0 e minCutoff = 1 Hz; tremendo parado → baixe minCutoff;
 * atrasando em movimento rápido → suba beta.
 */
export class OneEuroFilter {
  private prev: number | null = null;
  private dPrev = 0;
  private tPrev = 0;

  constructor(
    public minCutoff = 1,
    public beta = 0,
    public dCutoff = 1,
  ) {}

  static alpha(cutoff: number, dt: number): number {
    const tau = 1 / (2 * Math.PI * cutoff);
    return 1 / (1 + tau / dt);
  }

  reset(): void {
    this.prev = null;
  }

  filter(x: number, t: number): number {
    if (this.prev === null) {
      this.prev = x;
      this.dPrev = 0;
      this.tPrev = t;
      return x;
    }
    const dt = Math.max(t - this.tPrev, 1e-3);
    this.tPrev = t;
    const dx = (x - this.prev) / dt;
    const aD = OneEuroFilter.alpha(this.dCutoff, dt);
    const dHat = aD * dx + (1 - aD) * this.dPrev;
    const a = OneEuroFilter.alpha(this.minCutoff + this.beta * Math.abs(dHat), dt);
    const xHat = a * x + (1 - a) * this.prev;
    this.prev = xHat;
    this.dPrev = dHat;
    return xHat;
  }
}

/**
 * Suaviza a matriz de pose: One Euro na posição e na escala, slerp com fator adaptativo
 * (mesma ideia do One Euro, usando a velocidade angular) na rotação.
 */
export class PoseSmoother {
  private readonly pos: OneEuroFilter[];
  private readonly scl: OneEuroFilter[];
  private q: THREE.Quaternion | null = null;
  private angSpeed = 0;
  private tPrev = 0;

  private readonly m = new THREE.Matrix4();
  private readonly p = new THREE.Vector3();
  private readonly qNew = new THREE.Quaternion();
  private readonly s = new THREE.Vector3();

  constructor(
    minCutoff = 1,
    beta = 0.05,
    private readonly rotMinCutoff = 1.5,
    private readonly rotBeta = 0.8,
  ) {
    this.pos = [0, 1, 2].map(() => new OneEuroFilter(minCutoff, beta));
    this.scl = [0, 1, 2].map(() => new OneEuroFilter(minCutoff, 0));
  }

  reset(): void {
    this.pos.forEach((f) => f.reset());
    this.scl.forEach((f) => f.reset());
    this.q = null;
    this.angSpeed = 0;
  }

  /** `data`: matriz 4×4 do MediaPipe (coluna-maior). `t` em segundos. */
  update(data: ArrayLike<number>, t: number, out: THREE.Matrix4, transpose = false): THREE.Matrix4 {
    this.m.fromArray(Array.from(data));
    if (transpose) this.m.transpose();
    this.m.decompose(this.p, this.qNew, this.s);

    this.p.set(
      this.pos[0].filter(this.p.x, t),
      this.pos[1].filter(this.p.y, t),
      this.pos[2].filter(this.p.z, t),
    );
    this.s.set(
      this.scl[0].filter(this.s.x, t),
      this.scl[1].filter(this.s.y, t),
      this.scl[2].filter(this.s.z, t),
    );

    if (this.q === null) {
      this.q = this.qNew.clone();
      this.tPrev = t;
    } else {
      const dt = Math.max(t - this.tPrev, 1e-3);
      this.tPrev = t;
      const speed = this.q.angleTo(this.qNew) / dt;
      const aD = OneEuroFilter.alpha(1, dt);
      this.angSpeed = aD * speed + (1 - aD) * this.angSpeed;
      const a = OneEuroFilter.alpha(this.rotMinCutoff + this.rotBeta * this.angSpeed, dt);
      this.q.slerp(this.qNew, a);
    }

    return out.compose(this.p, this.q, this.s);
  }
}
