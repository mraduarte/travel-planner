/// <reference types="vitest/config" />
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';

/** Lê PORT de apps/api/.env para o proxy apontar sempre para a mesma porta da API. */
function apiPort(): string {
  if (process.env.API_PORT) return process.env.API_PORT;
  try {
    const env = readFileSync(new URL('../api/.env', import.meta.url), 'utf8');
    const match = env.match(/^PORT=(\d+)/m);
    if (match) return match[1]!;
  } catch {
    // sem .env: usa a porta padrão da API
  }
  return '4310';
}

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { tsconfigPaths: true },
  build: {
    // Só o pedaço "maplibre" (motor do mapa, ~1,1 MB, ~300 kB com gzip) passa de 500 kB, e ele
    // só é baixado quando a aba Mapa é aberta. O resto fica abaixo de 350 kB.
    chunkSizeWarningLimit: 1150,
    rolldownOptions: {
      output: {
        // Bibliotecas em pedaços próprios: mudam pouco e ficam em cache entre deploys.
        codeSplitting: {
          groups: [
            {
              name: 'react',
              test: /node_modules[\\/].*(react-dom|react-router|scheduler|[\\/]react[\\/])/,
            },
            { name: 'forms', test: /node_modules[\\/].*(zod|react-hook-form|@hookform)/ },
            {
              name: 'ui',
              test: /node_modules[\\/].*(@radix-ui|@floating-ui|sonner|cmdk|tailwind-merge|lucide-react)/,
            },
            { name: 'data', test: /node_modules[\\/].*@tanstack/ },
            { name: 'maplibre', test: /node_modules[\\/]maplibre-gl/ },
          ],
        },
      },
    },
  },
  server: {
    port: 5173,
    // Mesmo domínio para o cookie de sessão: o front encaminha /api para a API.
    // A porta vem de apps/api/.env (PORT) ou do padrão da API (4310).
    proxy: {
      '/api': { target: `http://localhost:${apiPort()}`, changeOrigin: false },
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
    css: false,
  },
});
