/* Service worker do Rastreador.
 * VERSÃO: mude (ou rode `node testes/bump-sw.js`) sempre que alterar qualquer arquivo do site. É isso que faz o app instalado
 * baixar a versão nova: o navegador compara o sw.js byte a byte; se mudou, instala o novo cache e o app recarrega 1 vez.
 * Estratégia (v1.9): a "casca" do app (HTML/JS/CSS) abre DIRETO do cache (instantâneo) e é conferida na rede por trás.
 * Se a página do servidor for de outra versão, pede a atualização do service worker (que troca tudo de uma vez, sem misturar versões).
 * Os dados do painel passam direto para a rede (o próprio app mostra os últimos dados salvos enquanto espera).
 */
const VERSION = 'v1.13.0-3b9f061549';
const SHELL_CACHE = 'rastreador-shell-' + VERSION;
const DATA_CACHE = 'rastreador-dados';            // dados ao vivo (sobrevivem a trocas de versão)
const SHELL = ['./', 'index.html', 'config.js', 'manifest.webmanifest', 'css/style.css', 'js/moeda.js', 'js/calc.js', 'js/app.js', 'js/pwa.js', 'js/ia.js', 'js/contas.js', 'js/subir.js', 'js/gerenciar.js', 'js/resumo.js', 'js/criativos.js', 'js/auto.js', 'js/pedidos.js', 'js/paises.js', 'js/quebras.js', 'js/criativo-ia.js', 'js/globo.js', 'data/mundo.json', 'vendor/chart.umd.js',
  'data/demo.json', 'data/demo-ia.json', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png', 'icons/favicon-32.png'];
const scopeUrl = self.registration.scope;

self.addEventListener('install', e => {
  e.waitUntil(caches.open(SHELL_CACHE).then(c => Promise.all(SHELL.map(u => fetch(new Request(u, { cache: 'reload' })).then(r => { if (!r.ok) throw new Error(u + ' ' + r.status); return c.put(u, r); })))));
  self.skipWaiting();                             // assume na hora, sem esperar o toque em "Atualizar"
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
function chaveShell(req, rel) {
  if (req.mode === 'navigate' || rel === '' || rel === 'index.html') return 'index.html';
  return (typeof req === 'string' ? req : req.url).split('?')[0];
}
function ehAtualizavel(req, rel) {
  if (req.mode === 'navigate') return true;
  if (rel === 'index.html' || rel === '' || rel === 'sw.js' || rel === 'config.js' || rel === 'data/demo.json') return true;
  return rel.endsWith('.js') || rel.endsWith('.css');
}
async function cacheMatch(cacheName, chave) {
  const c = await caches.open(cacheName);
  const tentativas = [chave];
  if (typeof chave === 'string') tentativas.push(chave.split('/').pop());
  else if (chave && chave.url) { try { tentativas.push(new URL(chave.url).pathname.replace(/^.*\//, '')); } catch (e) {} }
  for (const k of tentativas) { const r = await c.match(k, { ignoreSearch: true }); if (r) return r; }
  return null;
}
async function redePrimeiro(req, cacheName, chave, validar) {
  try {
    const r = await fetch(new Request(req.url, { method: 'GET', cache: 'no-store', redirect: 'follow' }));
    if (r && r.ok) {
      let guardar = true;
      if (validar) { try { guardar = await validar(r.clone()); } catch (e) { guardar = false; } }
      if (guardar) (await caches.open(cacheName)).put(chave, r.clone());
      return r;
    }
    const c = await cacheMatch(cacheName, chave);
    if (c) return marcarOffline(c, chave);
    return r;
  } catch (err) {
    const c = await cacheMatch(cacheName, chave);
    if (c) return marcarOffline(c, chave);
    throw err;
  }
}
async function marcarOffline(c, chave) {
  const url = (chave && chave.url) || String(chave || '');
  if (/json/.test(c.headers.get('Content-Type') || '') && url.includes('__dados-ao-vivo__')) {
    const j = await c.json(); j.__offline = true;
    return new Response(JSON.stringify(j), { status: 200, headers: { 'Content-Type': 'application/json' } });
  }
  return c;
}
let pediuUpdate = false;
/** confere a casca na rede, por trás. Só guarda se for da MESMA versão; se for outra, pede o sw.js novo. */
async function revalidar(req, chave, ehHtml) {
  try {
    const r = await fetch(new Request(req.url, { method: 'GET', cache: 'no-store', redirect: 'follow' }));
    if (!r || !r.ok) return;
    if (ehHtml) {
      const txt = await r.clone().text();
      if (txt.indexOf('?v=' + VERSION) < 0) { if (!pediuUpdate) { pediuUpdate = true; try { await self.registration.update(); } catch (e) {} } return; }
    }
    await (await caches.open(SHELL_CACHE)).put(chave, r);
  } catch (e) { /* offline: fica com o cache */ }
}
async function cachePrimeiro(e, req, rel) {
  const chave = chaveShell(req, rel), ehHtml = chave === 'index.html';
  const v = new URL(req.url).searchParams.get('v');
  if (v && v !== VERSION) return redePrimeiro(req, SHELL_CACHE, chave, null);   // arquivo de outra versão: nunca mistura com o cache
  const c = await cacheMatch(SHELL_CACHE, chave);
  if (c) { e.waitUntil(revalidar(req, chave, ehHtml)); return c; }
  return redePrimeiro(req, SHELL_CACHE, chave, null);
}
self.addEventListener('fetch', e => {
  const req = e.request; if (req.method !== 'GET') return;
  const u = new URL(req.url);
  if (ehDadosAoVivo(u)) {                         // dados ao vivo: rede; offline devolve o último salvo (a chave nunca vai para o cache)
    e.respondWith(redePrimeiro(req, DATA_CACHE, new Request(scopeUrl + '__dados-ao-vivo__'), async r => (await r.json()).ok === true));
    return;
  }
  if (u.origin !== self.location.origin) return;
  const rel = u.pathname.slice(new URL(scopeUrl).pathname.length);
  if (rel === 'sw.js') return;
  if (ehAtualizavel(req, rel)) {
    e.respondWith(cachePrimeiro(e, req, rel).catch(async () => (await cacheMatch(SHELL_CACHE, chaveShell(req, rel))) || Response.error()));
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
