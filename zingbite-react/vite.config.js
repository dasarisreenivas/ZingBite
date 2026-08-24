import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

import path from 'path'
import { fileURLToPath } from 'url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

export default defineConfig({
  plugins: [
    react(),
    tailwindcss()
  ],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src')
    }
  },
  envDir: '..',
  base: '/zingbite/',
  server: {
    proxy: {
      '/zingbite/api': {
        target: 'http://localhost:8090',
        changeOrigin: true,
        ws: true
      },
      '/zingbite/ws': {
        target: 'ws://localhost:8090',
        ws: true
      }
    }
  },
  build: {
    rollupOptions: {
      output: {
        entryFileNames: 'assets/[name].js',
        chunkFileNames: 'assets/[name].js',
        assetFileNames: 'assets/[name].[ext]'
      }
    }
  },
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: './src/setupTests.js',
    maxWorkers: 2,
    minWorkers: 1,
    testTimeout: 15000,
    fileParallelism: false
  }
})

