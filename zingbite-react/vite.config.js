import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

import path from 'path'
import process from 'node:process'
import { fileURLToPath } from 'url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

const gatewayUrl = process.env.VITE_GATEWAY_URL || 'http://localhost:8090'
const wsGatewayUrl = gatewayUrl.replace(/^http/, 'ws')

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
        target: gatewayUrl,
        changeOrigin: true,
        ws: true
      },
      '/zingbite/ws': {
        target: wsGatewayUrl,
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

