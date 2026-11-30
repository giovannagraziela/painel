/* PWA: service worker, aviso de atualização, dica de instalação (iPhone) e notificações push. */
(function () {
  'use strict';
  const $ = s => document.querySelector(s);
  const LS = { get: k => { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} } };
  const ua = navigator.userAgent || '';
  const isIOS = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const standalone = !!(navigator.standalone || (window.matchMedia && matchMedia('(display-mode: standalone)').matches));
  if (standalone) document.documentElement.classList.add('standalone');

  // ---------- service worker + atualização ----------
  let reg = null;
  function toast(msg, btn, fn) { $('#toastMsg').textContent = msg; const b = $('#toastBtn'); b.textContent = btn; b.onclick = fn; $('#toast').hidden = false; }
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    let recarregando = false;
    const recarregarUmaVez = () => {          // novo SW assumiu: recarrega uma vez (trava evita loop)
      if (recarregando) return;
      try {
        const agora = Date.now(), ultimo = Number(sessionStorage.getItem('rhm_sw_reload') || 0);
        if (agora - ultimo < 8000) return;
        sessionStorage.setItem('rhm_sw_reload', String(agora));
      } catch (e) {}
      recarregando = true;
      location.reload();
    };
    if (navigator.serviceWorker.controller) navigator.serviceWorker.addEventListener('controllerchange', recarregarUmaVez);
    const pularFila = w => { if (w) try { w.postMessage('SKIP_WAITING'); } catch (e) {} };
    const registrar = async () => {
      try {
        reg = await navigator.serviceWorker.register('sw.js', { scope: './', updateViaCache: 'none' });
        if (reg.waiting && navigator.serviceWorker.controller) pularFila(reg.waiting);
        reg.addEventListener('updatefound', () => {
          const w = reg.installing; if (!w) return;
          w.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) pularFila(w); });
        });
        const checar = () => { if (reg) reg.update().catch(() => {}); };
        checar();                                                        // na abertura do app
        document.addEventListener('visibilitychange', () => { if (!document.hidden) checar(); });  // iOS PWA ao voltar
        window.addEventListener('pageshow', checar);
        navigator.serviceWorker.addEventListener('message', e => { if (e.data && e.data.version) { const v = $('#appVersion'); if (v) v.textContent = e.data.version; } });
        const sw = (await navigator.serviceWorker.ready).active; if (sw) sw.postMessage('VERSION');
        refreshPush();
      } catch (e) { console.warn('Service worker não registrado:', e); }
    };
    if (document.readyState === 'complete') registrar();
    else window.addEventListener('load', registrar);
  }

  // ---------- dica de instalação no iPhone ----------
  if (isIOS && !standalone && !LS.get('rhm_ios_hint_off')) $('#iosHint').hidden = false;
  $('#iosHintX').addEventListener('click', () => { $('#iosHint').hidden = true; LS.set('rhm_ios_hint_off', '1'); });

  // ---------- notificações push ----------
  const R = () => window.RHM || {};
  const b64uToBytes = s => { const p = (s + '='.repeat((4 - s.length % 4) % 4)).replace(/-/g, '+').replace(/_/g, '/'); const bin = atob(p); return Uint8Array.from(bin, c => c.charCodeAt(0)); };
  const suportado = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  const nomeAparelho = () => (isIOS ? 'iPhone/iPad' : /Android/.test(ua) ? 'Android' : 'Computador') + (standalone ? ' (app)' : ' (navegador)');

  /** Fala com o Apps Script: POST (texto simples, sem preflight); se falhar, tenta GET. */
  async function servidor(action, extra) {
    const ep = R().endpoint && R().endpoint(), key = R().key && R().key();
    if (!ep || !key) throw new Error('conectar');
    const corpo = Object.assign({ action, key }, extra || {});
    try {
      const r = await fetch(ep, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(corpo), redirect: 'follow' });
      return await r.json();
    } catch (e) {
      const q = new URLSearchParams({ action, key }); if (extra && extra.sub) q.set('sub', JSON.stringify(extra.sub)); if (extra && extra.endpoint) q.set('endpoint', extra.endpoint); if (extra && extra.dispositivo) q.set('dispositivo', extra.dispositivo);
      const r2 = await fetch(ep + (ep.includes('?') ? '&' : '?') + q.toString(), { redirect: 'follow', cache: 'no-store' });
      return await r2.json();
    }
  }
  function setPush(estado, cls, ajuda, botoes) {
    const st = $('#pushState'); st.textContent = estado; st.className = 'badge ' + cls; $('#pushHelp').textContent = ajuda;
    $('#btnPush').hidden = !botoes.includes('on'); $('#btnPushTest').hidden = !botoes.includes('test'); $('#btnPushOff').hidden = !botoes.includes('off');
  }
  async function refreshPush() {
    if (!$('#pushBox')) return;
    const d = R().data && R().data(); const push = d && d.push;
    if (!suportado()) return setPush('Indisponível', 'gray', isIOS ? 'Este recurso precisa do iOS/iPadOS 16.4 ou mais novo e do app instalado na Tela de Início (Safari → Compartilhar → Adicionar à Tela de Início).' : 'Este navegador não suporta notificações push.', []);
    if (isIOS && !standalone) return setPush('Instale o app', 'warn', 'No iPhone, as notificações só funcionam depois de instalar: Safari → Compartilhar → Adicionar à Tela de Início. Abra o app pelo ícone novo e volte aqui.', []);
    if (!(R().endpoint && R().endpoint() && R().key && R().key())) return setPush('Conecte a planilha', 'warn', 'Primeiro cole acima a URL do App da Web e a DASHBOARD_KEY e toque em Conectar.', []);
    if (!push || !push.configurado) return setPush('Falta configurar', 'warn', 'O envio de notificações ainda não foi configurado na planilha (relay do Cloudflare + chaves). Veja o passo “Notificações no iPhone” do guia. O Telegram continua funcionando.', []);
    let sub = null; try { const r = await navigator.serviceWorker.ready; sub = await r.pushManager.getSubscription(); } catch (e) {}
    if (Notification.permission === 'denied') return setPush('Bloqueadas', 'bad', 'As notificações estão bloqueadas. No iPhone: Ajustes → Notificações → Rastreador → Permitir notificações.', []);
    if (sub && Notification.permission === 'granted') return setPush('Ativas ✓', 'ok', 'Este aparelho recebe aviso a cada venda aprovada e a cada estorno. (' + (push.assinaturas || 1) + ' aparelho(s) cadastrado(s))', ['test', 'off']);
    setPush('Desativadas', 'gray', 'Toque em “Ativar notificações” e, na janelinha do iPhone, em Permitir.', ['on']);
  }
  document.addEventListener('rhm:data', refreshPush);
  document.addEventListener('rhm:dialog', refreshPush);

  $('#btnPush').addEventListener('click', async () => {
    const push = R().data && R().data() && R().data().push; const pubCfg = (window.DASHBOARD_CONFIG || {}).vapidPublicKey;
    const pub = pubCfg || (push && push.vapid_public);
    const btn = $('#btnPush'); btn.disabled = true;
    try {
      const perm = await Notification.requestPermission();      // precisa ser a primeira coisa após o toque (regra do iOS)
      if (perm !== 'granted') { await refreshPush(); return; }
      const r = await navigator.serviceWorker.ready;
      let sub = await r.pushManager.getSubscription();
      if (!sub) sub = await r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64uToBytes(pub) });
      const res = await servidor('push_subscribe', { sub: sub.toJSON(), dispositivo: nomeAparelho() });
      if (!res.ok) throw new Error(res.erro || 'falha');
      $('#pushHelp').textContent = 'Pronto! Toque em “Enviar teste” para ver chegar.';
      await refreshPush();
    } catch (e) { setPush('Erro', 'bad', 'Não consegui ativar: ' + (e.message === 'invalid' ? 'chave VAPID inválida' : e.message) + '. Confira a configuração do relay no guia.', ['on']); }
    btn.disabled = false;
  });
  $('#btnPushTest').addEventListener('click', async () => {
    const b = $('#btnPushTest'); b.disabled = true; $('#pushHelp').textContent = 'Enviando teste…';
    try { const r = await servidor('push_test'); $('#pushHelp').textContent = r.enviados > 0 ? 'Teste enviado! Deve aparecer em instantes.' : 'Não chegou: ' + (r.erro || 'nenhum aparelho aceitou') + '. Confira o relay (PUSH_RELAY_URL / PUSH_RELAY_SECRET).'; }
    catch (e) { $('#pushHelp').textContent = 'Falha ao pedir o teste: ' + e.message; }
    b.disabled = false;
  });
  $('#btnPushOff').addEventListener('click', async () => {
    try { const r = await navigator.serviceWorker.ready; const sub = await r.pushManager.getSubscription(); if (sub) { try { await servidor('push_unsubscribe', { endpoint: sub.endpoint }); } catch (e) {} await sub.unsubscribe(); } } catch (e) {}
    await refreshPush();
  });
})();
