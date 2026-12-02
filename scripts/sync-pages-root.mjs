import { cp, readFile } from 'node:fs/promises'

const project = new URL('../', import.meta.url)
const build = new URL('dist/', project)
const entry = await readFile(new URL('index.html', build), 'utf8')
if (!entry.includes('/JOYDEMO/assets/')) {
  throw new Error('Run npm run build:pages before syncing the Pages build.')
}

const files = ['.nojekyll', 'index.html', '404.html', 'assets', 'images', 'icon.png', 'manifest.webmanifest', 'sw.js', 'location-data-notices.txt']
await Promise.all(files.map(file => cp(new URL(file, build), new URL(file, project), { recursive: true })))
