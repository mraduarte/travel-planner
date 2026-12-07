/// <reference types="vitest/config" />
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { tsconfigPaths: true },
  build: {
    // O pedaço "react" (react-dom + react-router) passa um pouco de 500 kB sozinho; o código do app fica bem abaixo.
    chunkSizeWarningLimit: 560,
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
          ],
        },
      },
    },
  },
  server: {
    port: 5173,
    // Mesmo domínio para o cookie de sessão: o front encaminha /api para a API.
    // Se mudar PORT em apps/api/.env, rode o front com API_PORT igual.
    proxy: {
      '/api': { target: `http://localhost:${process.env.API_PORT ?? 3333}`, changeOrigin: false },
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
    css: false,
  },
});
