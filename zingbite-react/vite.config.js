import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [
    react(),
    tailwindcss()
  ],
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
    setupFiles: './src/setupTests.js'
  }
})
