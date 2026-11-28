// Parâmetros ajustáveis pela URL, para calibrar no próprio iPad sem recompilar.
// Ex.: https://<ip-do-mac>:5173/?debug=1&fov=60
const params = new URLSearchParams(location.search);

function num(name: string, fallback: number): number {
  const raw = params.get(name);
  const value = raw === null ? Number.NaN : Number(raw);
  return Number.isFinite(value) ? value : fallback;
}

export const config = {
  /** FOV vertical (graus) da câmera virtual. Ajuste (?fov=) se o wireframe desalinhar. */
  fov: num('fov', 63),
  /** Transpõe a matriz de pose, caso ela venha em ordem linha-maior (?transpose=1). */
  transposePose: params.get('transpose') === '1',
  /** Abre com o modo debug ligado (?debug=1). */
  debug: params.get('debug') === '1',
  /** Afastamento extra do cilindro em cm, para cabelo volumoso (?z=1.5). */
  zOffset: num('z', 0),
  /** Escala do oclusor (rosto + crânio), para rostos menores que o canônico (?occ=0.95). */
  occluderScale: num('occ', 1),
  /** Suavização da posição: frequência mínima de corte em Hz (?mc=) e beta (?beta=). */
  smoothMinCutoff: num('mc', 1),
  smoothBeta: num('beta', 0.05),
  /** Delegate do MediaPipe; ?cpu=1 força CPU. */
  delegate: (params.get('cpu') === '1' ? 'CPU' : 'GPU') as 'CPU' | 'GPU',
};

const BASE = import.meta.env.BASE_URL;
export const MODEL_URL = `${BASE}models/face_landmarker.task`;
/** Usado se o modelo local não existir (antes de rodar "npm run fetch-models"). */
export const REMOTE_MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';
export const OBJ_URL = `${BASE}models/canonical_face_model.obj`;
export const WASM_URL = `${BASE}mediapipe-wasm`;
