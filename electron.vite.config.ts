import { resolve } from 'node:path'
import { defineConfig, externalizeDepsPlugin } from 'electron-vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  main: { plugins: [externalizeDepsPlugin()], build: { rollupOptions: { input: { index: resolve('src/main/index.ts') } } } },
  preload: { plugins: [externalizeDepsPlugin()], build: { rollupOptions: { input: { index: resolve('src/preload/index.ts'), 'worker-guard': resolve('src/preload/worker-guard.ts') }, output: { format: 'cjs', entryFileNames: '[name].cjs' } } } },
  renderer: { resolve: { alias: { '@': resolve('src/renderer/src') } }, plugins: [react()] }
})
