import { copyFile, readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig, loadEnv, type Plugin } from 'vite'

function appShell(): Plugin {
  // The repository root also serves a prebuilt shell for branch-based GitHub Pages.
  return {
    name: 'joliday-app-shell',
    transformIndexHtml: {
      order: 'pre',
      handler: () => readFile(new URL('./src/app.html', import.meta.url), 'utf8'),
    },
  }
}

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

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd())
  return {
    base: mode === 'github-pages' ? env.VITE_PUBLIC_BASE || '/JOYDEMO/' : '/',
    plugins: [appShell(), tailwindcss(), ...(mode === 'github-pages' ? [pagesFiles()] : [])],
    server: { host: '0.0.0.0' },
  }
})
