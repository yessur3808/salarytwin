import { defineConfig } from 'vite'
import site from './site.json' with { type: 'json' }

export default defineConfig(({ command }) => ({
  base: command === 'build' ? new URL(site.url).pathname : '/',
  build: { copyPublicDir: true },
}))
