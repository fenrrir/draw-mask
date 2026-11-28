// Copia os arquivos WASM do MediaPipe para public/, para o app não depender de CDN.
import { cpSync, existsSync, mkdirSync } from 'node:fs';

const src = 'node_modules/@mediapipe/tasks-vision/wasm';
const dst = 'public/mediapipe-wasm';
const files = ['vision_wasm_internal.js', 'vision_wasm_internal.wasm'];

if (!existsSync(src)) {
  console.warn(`[copy-wasm] ${src} não encontrado; rode npm install primeiro.`);
  process.exit(0);
}
mkdirSync(dst, { recursive: true });
for (const f of files) cpSync(`${src}/${f}`, `${dst}/${f}`);
console.log(`[copy-wasm] ${files.length} arquivos copiados para ${dst}`);
