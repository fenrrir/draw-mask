import { describe, expect, it, vi } from 'vitest';
import { cameraErrorMessage, openCameraStream, type CameraDevices } from './camera';

const NO_CAMERA = 'Nenhuma câmera encontrada. Conecte uma câmera e toque em 🔄.';

function err(name: string, message = ''): Error {
  return Object.assign(new Error(message), { name });
}

function devices(videoInputs: number, getUserMedia: CameraDevices['getUserMedia']): CameraDevices {
  const list = Array.from({ length: videoInputs }, () => ({ kind: 'videoinput' }) as MediaDeviceInfo);
  return { getUserMedia, enumerateDevices: async () => list };
}

const stream = {} as MediaStream;

describe('openCameraStream', () => {
  it('pede a câmera frontal em 1280×720 como preferência', async () => {
    const gum = vi.fn(async () => stream);
    await expect(openCameraStream(devices(1, gum))).resolves.toBe(stream);
    expect(gum).toHaveBeenCalledWith({
      audio: false,
      video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } },
    });
  });

  it('sem câmera conectada, o "Invalid constraint" do Safari vira NotFoundError', async () => {
    const gum = vi.fn(async () => {
      throw err('OverconstrainedError', 'Invalid constraint');
    });
    await expect(openCameraStream(devices(0, gum))).rejects.toMatchObject({ name: 'NotFoundError' });
    expect(gum).toHaveBeenCalledTimes(1);
  });

  it('com câmera, tenta de novo sem preferências', async () => {
    const gum = vi.fn(async (c?: MediaStreamConstraints) => {
      if (c?.video !== true) throw err('OverconstrainedError', 'Invalid constraint');
      return stream;
    });
    await expect(openCameraStream(devices(1, gum))).resolves.toBe(stream);
    expect(gum).toHaveBeenLastCalledWith({ audio: false, video: true });
  });

  it('câmera bloqueada não tenta de novo', async () => {
    const gum = vi.fn(async () => {
      throw err('NotAllowedError');
    });
    await expect(openCameraStream(devices(1, gum))).rejects.toMatchObject({ name: 'NotAllowedError' });
    expect(gum).toHaveBeenCalledTimes(1);
  });
});

describe('cameraErrorMessage', () => {
  it('sem câmera: pede para conectar e tocar em 🔄', () => {
    expect(cameraErrorMessage(err('NotFoundError'))).toBe(NO_CAMERA);
    expect(cameraErrorMessage(err('OverconstrainedError', 'Invalid constraint'))).toBe(NO_CAMERA);
  });

  it('câmera bloqueada: explica como permitir', () => {
    expect(cameraErrorMessage(err('NotAllowedError'))).toContain('bloqueada');
  });

  it('câmera ocupada por outro app: pede para fechar o outro app', () => {
    expect(cameraErrorMessage(err('NotReadableError', 'Could not start video source'))).toContain('outro app');
  });

  it('outros erros mostram a mensagem deles', () => {
    expect(cameraErrorMessage(new Error('Sem acesso à câmera.'))).toBe('Sem acesso à câmera.');
    expect(cameraErrorMessage('falhou')).toBe('falhou');
  });
});
