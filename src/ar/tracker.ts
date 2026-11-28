import { FaceLandmarker, FilesetResolver } from '@mediapipe/tasks-vision';
import { config, MODEL_URL, REMOTE_MODEL_URL, WASM_URL } from '../config';

/** Usa o modelo local; se ele não existir (o dev server devolve HTML), usa o remoto. */
async function resolveModelUrl(): Promise<string> {
  try {
    const res = await fetch(MODEL_URL, { method: 'HEAD' });
    const type = res.headers.get('content-type') ?? '';
    if (res.ok && !type.includes('text/html')) return MODEL_URL;
  } catch {
    // sem resposta local: cai para o remoto
  }
  console.warn('[tracker] modelo local ausente; usando', REMOTE_MODEL_URL);
  return REMOTE_MODEL_URL;
}

/** Cria o FaceLandmarker em modo VIDEO, com a matriz de pose. Cai para CPU se a GPU falhar. */
export async function createTracker(): Promise<FaceLandmarker> {
  const [fileset, modelUrl] = await Promise.all([
    FilesetResolver.forVisionTasks(WASM_URL),
    resolveModelUrl(),
  ]);
  const create = (delegate: 'CPU' | 'GPU') =>
    FaceLandmarker.createFromOptions(fileset, {
      baseOptions: { modelAssetPath: modelUrl, delegate },
      runningMode: 'VIDEO',
      numFaces: 1,
      outputFaceBlendshapes: false,
      outputFacialTransformationMatrixes: true,
    });
  try {
    return await create(config.delegate);
  } catch (err) {
    if (config.delegate === 'CPU') throw err;
    console.warn('[tracker] GPU falhou, usando CPU', err);
    return create('CPU');
  }
}
