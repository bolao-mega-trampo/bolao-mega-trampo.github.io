// Bolão Mega Sena (Bolão 💰) — service worker
// Ao publicar uma versão nova, troque o número abaixo (v1 → v2 ...).
const VERSAO = 'bolao-dinheiro-v16';
const FONTES = 'bolao-dinheiro-fontes'; // fontes do Google: não são apagadas a cada versão
const ARQUIVOS = ['./', './index.html', './manifest.json', './icon-192.png', './icon-512.png', './apple-touch-icon.png', './favicon-32.png'];

self.addEventListener('install', e => {
  // Cada arquivo é guardado separado: se um falhar (rede ruim), o resto instala mesmo assim
  e.waitUntil(caches.open(VERSAO).then(c => Promise.all(ARQUIVOS.map(u => c.add(u).catch(() => {})))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSAO && k !== 'bolao-dinheiro-share' && k !== FONTES).map(k => caches.delete(k)))).then(() => self.clients.claim()));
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
    // Página: tenta a internet por até 3 s; se demorar (sinal fraco), abre a cópia salva
    // e a versão nova baixada fica guardada para a próxima abertura
    const principal = /\/(index\.html)?$/.test(new URL(req.url).pathname);
    const chave = principal ? './index.html' : req;
    const rede = fetch(req).then(r => { if (r && r.ok) { const c = r.clone(); caches.open(VERSAO).then(x => x.put(chave, c)); } return r; });
    e.waitUntil(rede.catch(() => {}));
    e.respondWith(new Promise(ok => {
      let feito = false;
      const usarCopia = () => caches.match(chave).then(c => { if (c && !feito) { feito = true; ok(c); } return c; });
      const t = setTimeout(usarCopia, 3000);
      rede.then(r => { if (!feito) { feito = true; clearTimeout(t); ok(r); } })
          .catch(() => { clearTimeout(t); usarCopia().then(c => { if (!c && !feito) { feito = true; ok(Response.error()); } }); });
    }));
    return;
  }
  // Fontes do Google: cópia guardada num cache próprio, que sobrevive às atualizações
  if (/fonts\.(googleapis|gstatic)\.com$/.test(new URL(req.url).hostname)) {
    e.respondWith(caches.open(FONTES).then(c => c.match(req).then(salvo => salvo || fetch(req).then(r => { if (r && (r.ok || r.type === 'opaque')) c.put(req, r.clone()); return r; }))));
    return;
  }
  // Demais arquivos (ícones, fontes): usa a cópia salva e atualiza em segundo plano
  e.respondWith(caches.match(req).then(salvo => {
    const rede = fetch(req).then(r => { if (r && (r.ok || r.type === 'opaque')) { const c = r.clone(); caches.open(VERSAO).then(x => x.put(req, c)); } return r; }).catch(() => salvo);
    return salvo || rede;
  }));
});
