import { defineConfig } from 'vite';
import basicSsl from '@vitejs/plugin-basic-ssl';
import { VitePWA } from 'vite-plugin-pwa';

// No Mac, http://localhost já é contexto seguro e a câmera funciona.
// Para o iPad acessar pela rede de casa, a câmera exige HTTPS: "npm run dev:ipad" liga o
// certificado autoassinado (HTTPS=1) e expõe o servidor na rede (--host).
const https = process.env.HTTPS === '1';

export default defineConfig({
  plugins: [
    ...(https ? [basicSsl()] : []),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icons/*.png'],
      manifest: {
        name: 'DrawMask',
        short_name: 'DrawMask',
        description: 'Desenhe no molde e veja o desenho no seu rosto.',
        lang: 'pt-BR',
        display: 'fullscreen',
        orientation: 'any',
        background_color: '#fff8ef',
        theme_color: '#fff8ef',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Modelo, WASM e OBJ entram no cache para o app funcionar offline.
        globPatterns: ['**/*.{js,css,html,png,svg,wasm,task,obj}'],
        maximumFileSizeToCacheInBytes: 32 * 1024 * 1024,
      },
    }),
  ],
  build: { target: 'es2022', chunkSizeWarningLimit: 1000 },
});
