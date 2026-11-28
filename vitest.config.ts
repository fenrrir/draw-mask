import { defineConfig } from 'vitest/config';

// Config separada da do Vite: os testes rodam em Node, sem PWA nem certificado.
export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
