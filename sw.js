/* Service worker: deixa o app abrir sem internet. Os dados ficam no cache do próprio Firebase. */
const VERSAO = 'gastos-v6';
const ARQUIVOS = ['./', 'index.html', 'app.css', 'app.js', 'motion.css', 'motion.js', 'estilos.css', 'manifest.webmanifest',
  'favicon.png', 'apple-touch-icon.png', 'icone-192.png', 'icone-512.png', 'privacidade.html'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(VERSAO).then((c) => c.addAll(ARQUIVOS.map((a) => new Request(a, { cache: 'reload' })))).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSAO).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request; if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // Firebase (login e banco) nunca passa pelo cache daqui
  if (url.hostname.endsWith('googleapis.com') && !url.hostname.startsWith('fonts.')) return;
  const ehDaqui = url.origin === location.origin;
  const ehBiblioteca = url.hostname === 'www.gstatic.com' || url.hostname === 'fonts.gstatic.com' || url.hostname === 'fonts.googleapis.com';
  if (!ehDaqui && !ehBiblioteca) return;
  if (ehDaqui) {
    // Rede primeiro (pega atualização), cache se estiver sem internet
    e.respondWith(fetch(req.mode === 'navigate' ? req : new Request(req, { cache: 'no-cache' })).then((r) => { if (r.ok) { const c = r.clone(); caches.open(VERSAO).then((ca) => ca.put(req, c)); } return r; })
      .catch(() => caches.match(req).then((r) => r || caches.match('index.html'))));
  } else {
    // Bibliotecas com versão fixa no endereço: cache primeiro
    e.respondWith(caches.match(req).then((r) => r || fetch(req).then((res) => { if (res.ok || res.type === 'opaque') { const c = res.clone(); caches.open(VERSAO).then((ca) => ca.put(req, c)); } return res; })));
  }
});
