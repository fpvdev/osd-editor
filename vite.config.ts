import path from 'node:path'

import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

import { pageFiles } from './scripts/page-files.ts'

export default defineConfig({
  base: '/osd-editor/',
  plugins: [react(), tailwindcss(), pageFiles()],
  resolve: {
    alias: { '@': path.resolve(import.meta.dirname, 'src') },
  },
})
