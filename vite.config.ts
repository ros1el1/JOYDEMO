import { copyFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig, type Plugin } from 'vite'

function pagesFiles(): Plugin {
  return {
    name: 'joliday-pages-files',
    apply: 'build',
    async writeBundle(output) {
      if (!output.dir) return
      const directory = output.dir
      await Promise.all([
        copyFile(resolve(directory, 'index.html'), resolve(directory, '404.html')),
        writeFile(resolve(directory, '.nojekyll'), ''),
      ])
    },
  }
}

export default defineConfig(({ mode }) => ({
  base: mode === 'github-pages' ? '/JOYDEMO/' : '/',
  plugins: [tailwindcss(), ...(mode === 'github-pages' ? [pagesFiles()] : [])],
  server: { host: '0.0.0.0' },
}))
