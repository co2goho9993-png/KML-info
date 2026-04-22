import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    host: '0.0.0.0',
    proxy: {
      '/yandex-tiles': {
        target: 'https://core-renderer-tiles.maps.yandex.net',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/yandex-tiles/, '')
      }
    }
  },
  preview: {
    host: '0.0.0.0',
  },
})
