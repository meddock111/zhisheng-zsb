const CACHE = 'zhisheng-mobile-v2.0.0-r42'
const CORE = [
  './',
  './index.html',
  './styles.css',
  './app.js',
  './manifest.webmanifest',
  './data/question-bank.json',
  './data/study-tips.json',
  './data/question-tip-map.json',
  './data/study-tip-chapters.json',
  './data/bilibili-courses.json',
  './data/english-vocabulary.json',
'./data/ai-paper-blueprints.json',
'./data/real-exam-sources.json',
'./data/transcribed-real-papers.json',
  './vendor/katex.min.js',
  './vendor/katex.min.css',
  './vendor/jspdf.umd.min.js',
  './vendor/html-to-image.js',
  './vendor/pdf.min.js',
  './vendor/pdf.worker.min.js',
  './vendor/fflate.js',
  './icons/icon-512.png'
]

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(CORE)).then(() => self.skipWaiting())
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((key) => key.startsWith('zhisheng-mobile-') && key !== CACHE).map((key) => caches.delete(key)))).then(() => self.clients.claim())
  )
})

self.addEventListener('fetch', (event) => {
  const request = event.request
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return
  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached
      return fetch(request).then((response) => {
        if (response && response.ok) {
          const copy = response.clone()
          caches.open(CACHE).then((cache) => cache.put(request, copy)).catch(() => undefined)
        }
        return response
      }).catch(() => caches.match('./index.html'))
    })
  )
})
