/** O que o app usa de `navigator.mediaDevices` (injetável nos testes). */
export type CameraDevices = Pick<MediaDevices, 'getUserMedia' | 'enumerateDevices'>;

const PREFERRED: MediaStreamConstraints = {
  audio: false,
  video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } },
};

const NO_CAMERA = 'Nenhuma câmera encontrada. Conecte uma câmera e toque em 🔄.';

function errorName(err: unknown): string {
  return typeof err === 'object' && err !== null && 'name' in err ? String(err.name) : '';
}

/**
 * Pede a câmera frontal em 1280×720 (só como preferência). Sem câmera conectada, o Safari não dá
 * NotFoundError: dá OverconstrainedError ("Invalid constraint"). Nesse caso, se não há nenhuma
 * câmera, vira NotFoundError; se há, tenta de novo sem preferência nenhuma.
 */
export async function openCameraStream(media: CameraDevices): Promise<MediaStream> {
  try {
    return await media.getUserMedia(PREFERRED);
  } catch (err) {
    if (errorName(err) !== 'OverconstrainedError') throw err;
    const inputs = await media.enumerateDevices().then(
      (list) => list.filter((d) => d.kind === 'videoinput').length,
      () => null,
    );
    if (inputs === 0) throw new DOMException(NO_CAMERA, 'NotFoundError');
    return media.getUserMedia({ audio: false, video: true });
  }
}

/** Mensagem para a tela do ▶️ quando a câmera não liga. */
export function cameraErrorMessage(err: unknown): string {
  switch (errorName(err)) {
    case 'NotFoundError':
    case 'OverconstrainedError':
      return NO_CAMERA;
    case 'NotAllowedError':
      return 'A câmera foi bloqueada. Permita a câmera para este site nos ajustes do Safari e toque em 🔄.';
    case 'NotReadableError':
      return 'A câmera está sendo usada por outro app. Feche o outro app e toque em 🔄.';
  }
  return err instanceof Error ? err.message : String(err);
}

/** Liga a câmera frontal e espera o vídeo ter tamanho. */
export async function startCamera(video: HTMLVideoElement): Promise<MediaStream> {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error('Sem acesso à câmera. Abra o app por HTTPS (ou localhost) no Safari.');
  }
  const stream = await openCameraStream(navigator.mediaDevices);
  video.muted = true;
  video.playsInline = true;
  video.srcObject = stream;
  await video.play();
  if (!video.videoWidth) {
    await new Promise<void>((resolve) =>
      video.addEventListener('loadedmetadata', () => resolve(), { once: true }),
    );
  }
  return stream;
}
