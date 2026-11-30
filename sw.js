/* Service worker do Rastreador.
 * VERSÃO: mude (ou rode `node testes/bump-sw.js`) sempre que alterar qualquer arquivo do site. É isso que faz o app instalado
 * baixar a versão nova: o navegador compara o sw.js byte a byte; se mudou, instala o novo cache e avisa "Nova versão disponível".
 */
const VERSION = 'v1.8.0-7870a22e6e';
const SHELL_CACHE = 'rastreador-shell-' + VERSION;
const DATA_CACHE = 'rastreador-dados';            // dados ao vivo (sobrevivem a trocas de versão)
const SHELL = ['./', 'index.html', 'config.js', 'manifest.webmanifest', 'css/style.css', 'js/calc.js', 'js/app.js', 'js/pwa.js', 'js/ia.js', 'js/contas.js', 'js/subir.js', 'js/gerenciar.js', 'js/resumo.js', 'js/criativos.js', 'js/auto.js', 'vendor/chart.umd.js',
  'data/demo.json', 'data/demo-ia.json', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png', 'icons/favicon-32.png'];
const scopeUrl = self.registration.scope;

self.addEventListener('install', e => {
  e.waitUntil(caches.open(SHELL_CACHE).then(c => Promise.all(SHELL.map(u => fetch(new Request(u, { cache: 'reload' })).then(r => { if (!r.ok) throw new Error(u + ' ' + r.status); return c.put(u, r); })))));
  // não chama skipWaiting sozinho: o app pergunta ao usuário (mensagem SKIP_WAITING)
});
self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    const nomes = await caches.keys();
    await Promise.all(nomes.filter(n => n.startsWith('rastreador-shell-') && n !== SHELL_CACHE).map(n => caches.delete(n)));
    await self.clients.claim();
  })());
});
self.addEventListener('message', e => { if (e.data === 'SKIP_WAITING') self.skipWaiting(); if (e.data === 'VERSION' && e.source) e.source.postMessage({ version: VERSION }); });

const ehDadosAoVivo = u => /(^|\.)script\.google(usercontent)?\.com$/.test(u.hostname) && u.searchParams.get('action') === 'dashboard';
async function redePrimeiro(req, cacheName, chave, validar) {
  try {
    const r = await fetch(req);
    if (r && r.ok) {
      let guardar = true;
      if (validar) { try { guardar = await validar(r.clone()); } catch (e) { guardar = false; } }
      if (guardar) (await caches.open(cacheName)).put(chave, r.clone());
    }
    return r;
  } catch (err) {
    const c = await (await caches.open(cacheName)).match(chave);
    if (c) {                                       // offline: devolve o último dado salvo, marcado para o app avisar o usuário
      if (/json/.test(c.headers.get('Content-Type') || '') && chave.url.includes('__dados-ao-vivo__')) { const j = await c.json(); j.__offline = true; return new Response(JSON.stringify(j), { status: 200, headers: { 'Content-Type': 'application/json' } }); }
      return c;
    }
    throw err;
  }
}
self.addEventListener('fetch', e => {
  const req = e.request; if (req.method !== 'GET') return;
  const u = new URL(req.url);
  if (ehDadosAoVivo(u)) {                         // dados ao vivo: rede primeiro; offline mostra o último salvo (a chave nunca vai para o cache)
    e.respondWith(redePrimeiro(req, DATA_CACHE, new Request(scopeUrl + '__dados-ao-vivo__'), async r => (await r.json()).ok === true));
    return;
  }
  if (u.origin !== self.location.origin) return;
  const rel = u.pathname.slice(new URL(scopeUrl).pathname.length);
  if (req.mode === 'navigate') {                   // abre o app na hora, mesmo sem internet
    e.respondWith(caches.open(SHELL_CACHE).then(c => c.match('index.html')).then(r => r || fetch(req)));
    return;
  }
  if (rel === 'config.js' || rel === 'data/demo.json') {   // podem mudar sem trocar de versão: rede primeiro
    e.respondWith(redePrimeiro(req, SHELL_CACHE, req.url.split('?')[0]).catch(() => caches.match(req.url.split('?')[0])));
    return;
  }
  e.respondWith(caches.open(SHELL_CACHE).then(c => c.match(req, { ignoreSearch: true })).then(r => r || fetch(req)));
});

// ---------- notificações push ----------
self.addEventListener('push', e => {
  let d = {}; try { d = e.data ? e.data.json() : {}; } catch (err) { d = { body: e.data ? e.data.text() : '' }; }
  const titulo = d.title || 'Rastreador';
  e.waitUntil(self.registration.showNotification(titulo, {   // no iOS, toda push precisa mostrar uma notificação
    body: d.body || '', icon: scopeUrl + 'icons/icon-192.png', badge: scopeUrl + 'icons/icon-192.png', tag: d.tag || undefined,
    renotify: !!d.tag, data: { url: d.url || './' }, timestamp: Date.now()
  }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const alvo = new URL((e.notification.data && e.notification.data.url) || './', scopeUrl).href;
  e.waitUntil((async () => {
    const lista = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of lista) { if (c.url.startsWith(scopeUrl) && 'focus' in c) { try { await c.navigate(alvo); } catch (err) { /* ok */ } return c.focus(); } }
    return self.clients.openWindow(alvo);
  })());
});
