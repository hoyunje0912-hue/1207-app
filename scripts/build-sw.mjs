import { createHash } from 'node:crypto'
import { readFile, readdir, writeFile } from 'node:fs/promises'
const web = new URL('../dist/web/', import.meta.url)
const files = await readdir(new URL('assets/', web))
const shell = ['/index.html', '/manifest.webmanifest', '/icon-192.png', '/icon-512.png', '/mascot.webp', ...files.map((file) => `/assets/${file}`)]
const hash = createHash('sha256')
for (const file of shell) hash.update(await readFile(new URL(file.slice(1), web)))

await writeFile(new URL('sw.js', web), `
const cacheName = 'hakkago-${hash.digest('hex').slice(0, 12)}'
const shell = ${JSON.stringify(shell)}
self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(cacheName).then((cache) => cache.addAll(shell)))
})
self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then((keys) =>
    Promise.all(keys.filter((key) => key.startsWith('hakkago-') && key !== cacheName).map((key) => caches.delete(key)))
  ).then(() => self.clients.claim()))
})
self.addEventListener('fetch', (event) => {
  const req = event.request
  const url = new URL(req.url)
  if (req.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return
  if (req.mode === 'navigate') {
    event.respondWith(fetch(req).catch(async () => (await caches.open(cacheName)).match('/index.html')))
  } else if (shell.includes(url.pathname)) {
    event.respondWith(caches.open(cacheName).then((cache) => cache.match(req))
      .then((response) => response || fetch(req)))
  }
})
`)
