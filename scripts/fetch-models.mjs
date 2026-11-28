// Baixa os dois arquivos do MediaPipe usados pelo app para public/models/.
// Uso: npm run fetch-models   (ou: npm run fetch-models -- --force)
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';

const force = process.argv.includes('--force');
const files = [
  {
    out: 'public/models/face_landmarker.task',
    urls: [
      'https://huggingface.co/litert-community/MediaPipe-FaceLandmarker/resolve/main/face_landmarker.task',
      'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task',
    ],
  },
  {
    out: 'public/models/canonical_face_model.obj',
    urls: [
      'https://raw.githubusercontent.com/google-ai-edge/mediapipe/master/mediapipe/modules/face_geometry/data/canonical_face_model.obj',
    ],
  },
];

mkdirSync('public/models', { recursive: true });
for (const { out, urls } of files) {
  if (existsSync(out) && !force) {
    console.log(`[fetch-models] ${out} já existe (use --force para baixar de novo)`);
    continue;
  }
  let ok = false;
  for (const url of urls) {
    try {
      const res = await fetch(url, { redirect: 'follow' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const buf = Buffer.from(await res.arrayBuffer());
      writeFileSync(out, buf);
      console.log(`[fetch-models] ${out} (${(buf.length / 1024).toFixed(0)} KB) de ${url}`);
      ok = true;
      break;
    } catch (err) {
      console.warn(`[fetch-models] falhou ${url}: ${err.message}`);
    }
  }
  if (!ok) process.exitCode = 1;
}
