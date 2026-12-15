// Bolão Mega Sena (Bolão 💰) — service worker
// Ao publicar uma versão nova, troque o número abaixo (v1 → v2 ...).
const VERSAO = 'bolao-dinheiro-v15';
const ARQUIVOS = ['./', './index.html', './manifest.json', './icon-192.png', './icon-512.png', './apple-touch-icon.png', './favicon-32.png'];

self.addEventListener('install', e => {
  // Cada arquivo é guardado separado: se um falhar (rede ruim), o resto instala mesmo assim
  e.waitUntil(caches.open(VERSAO).then(c => Promise.all(ARQUIVOS.map(u => c.add(u).catch(() => {})))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSAO && k !== 'bolao-dinheiro-share').map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  // Comprovante compartilhado pelo WhatsApp (Compartilhar → Bolão 💰)
  if (req.method === 'POST' && new URL(req.url).pathname.endsWith('/share')) {
    e.respondWith((async () => {
      try {
        const fd = await req.formData();
        const f = fd.get('file');
        if (f && f.size) {
          const c = await caches.open('bolao-dinheiro-share');
          await c.put('./compartilhado', new Response(f, { headers: { 'content-type': f.type || 'application/octet-stream', 'x-nome': encodeURIComponent(f.name || '') } }));
        }
      } catch (x) {}
      return Response.redirect('./?share=1', 303);
    })());
    return;
  }
  if (req.method !== 'GET') return;
  // Página: tenta a internet primeiro (pega atualizações), sem internet usa a cópia salva
  if (req.mode === 'navigate') {
    // Só a página principal é guardada como index.html
    const principal = /\/(index\.html)?$/.test(new URL(req.url).pathname);
    e.respondWith(fetch(req).then(r => { const c = r.clone(); caches.open(VERSAO).then(x => x.put(principal ? './index.html' : req, c)); return r; })
      .catch(() => principal ? caches.match('./index.html') : caches.match(req)));
    return;
  }
  // Demais arquivos (ícones, fontes): usa a cópia salva e atualiza em segundo plano
  e.respondWith(caches.match(req).then(salvo => {
    const rede = fetch(req).then(r => { if (r && (r.ok || r.type === 'opaque')) { const c = r.clone(); caches.open(VERSAO).then(x => x.put(req, c)); } return r; }).catch(() => salvo);
    return salvo || rede;
  }));
});
