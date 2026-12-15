/* Painel Rastreador — site estático. Modo demo (data/demo.json) ou ao vivo (Apps Script doGet). */
(function () {
  'use strict';
  const C = window.Calc, CFG = window.DASHBOARD_CONFIG || {};
  const $ = s => document.querySelector(s);
  const LS = { get: k => { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} }, del: k => { try { localStorage.removeItem(k); } catch (e) {} } };
  const K_END = 'rhm_endpoint', K_KEY = 'rhm_key', K_UI = 'rhm_ui';

  // ---------- formatação ----------
  const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
  const n0 = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 });
  const n2 = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const MO = window.MOEDA;
  const money = v => v == null ? '—' : (MO ? MO.fmt(v) : brl.format(v).replace(/\u00a0/g, ' '));   // R$, US$ ou € (seletor de moeda)
  const moneyC = v => { // compacto p/ eixos
    if (MO) return MO.fmtCurto(v);
    const a = Math.abs(v); return a >= 1000 ? 'R$ ' + n2.format(v / 1000).replace(',00', '') + ' mil' : 'R$ ' + n0.format(v);
  };
  const num = v => v == null ? '—' : n0.format(v);
  const ratio = v => v == null ? '—' : n2.format(v) + 'x';
  const pct = v => v == null ? '—' : n2.format(v) + '%';
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const dm = s => s.slice(8, 10) + '/' + s.slice(5, 7);
  const dmy = s => s.slice(8, 10) + '/' + s.slice(5, 7) + '/' + s.slice(0, 4);
  const DOW = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
  const cls = v => v > 0 ? 'pos' : v < 0 ? 'neg' : 'zero';

  // ---------- estado ----------
  const ui = Object.assign({ preset: '7d', ini: '', fim: '', camp: '', adset: '' }, (() => { try { return JSON.parse(LS.get(K_UI)); } catch (e) { return {}; } })());
  const S = { data: null, mode: 'demo', error: '', sort: {}, charts: [], route: 'visao', vendasFiltro: 'todas', vendasLimit: 40, metAberto: false };
  const saveUi = () => LS.set(K_UI, JSON.stringify(ui));

  const ICON = {
    visao: '<svg viewBox="0 0 24 24"><rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/></svg>',
    campanhas: '<svg viewBox="0 0 24 24"><path d="M3 11v3a1 1 0 0 0 1 1h2l5 4V6L6 10H4a1 1 0 0 0-1 1z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 6a9 9 0 0 1 0 12"/></svg>',
    conjuntos: '<svg viewBox="0 0 24 24"><circle cx="9" cy="8" r="3.5"/><circle cx="17" cy="9.5" r="2.5"/><path d="M2.5 20c.5-3.5 3-5.5 6.5-5.5s6 2 6.5 5.5M16 14.5c3 0 5 1.6 5.5 4.5"/></svg>',
    anuncios: '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M3 15l5-4.5 4 3.5 3-2.5 6 5"/><circle cx="9" cy="9" r="1.2"/></svg>',
    vendas: '<svg viewBox="0 0 24 24"><path d="M3 4h2l2.2 11h10.6L20 7H6.2"/><circle cx="9" cy="19.5" r="1.4"/><circle cx="17" cy="19.5" r="1.4"/></svg>',
    horarios: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/></svg>',
    ajustes: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3.2"/><path d="M12 2.8v2.6M12 18.6v2.6M2.8 12h2.6M18.6 12h2.6M5.5 5.5l1.8 1.8M16.7 16.7l1.8 1.8M5.5 18.5l1.8-1.8M16.7 7.3l1.8-1.8"/></svg>',
    ia: '<svg viewBox="0 0 24 24"><path d="M12 3l1.9 4.9L19 10l-5.1 2.1L12 17l-1.9-4.9L5 10l5.1-2.1z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/></svg>',
    subir: '<svg viewBox="0 0 24 24"><path d="M12 15V4"/><path d="M7.5 8.5L12 4l4.5 4.5"/><path d="M4 14v4.5A1.5 1.5 0 0 0 5.5 20h13a1.5 1.5 0 0 0 1.5-1.5V14"/></svg>',
    criativos: '<svg viewBox="0 0 24 24"><path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3"/></svg>',
    automacao: '<svg viewBox="0 0 24 24"><rect x="4" y="7" width="16" height="12" rx="3"/><path d="M12 3v4M9 12h.01M15 12h.01M9 16h6"/></svg>',
    atencao: '<svg viewBox="0 0 24 24"><path d="M12 3.6L2.6 20.2h18.8L12 3.6z"/><path d="M12 10v5.2"/><path d="M12 17.4v.6"/></svg>',
    pedidos: '<svg viewBox="0 0 24 24"><path d="M7 3.5h10a1.5 1.5 0 0 1 1.5 1.5v15l-3-1.4-3 1.4-3-1.4-3 1.4V5A1.5 1.5 0 0 1 7 3.5z"/><path d="M8.5 8h7M8.5 12h7M8.5 16h4"/></svg>',
    quebras: '<svg viewBox="0 0 24 24"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/><path d="M14.5 6.5l5 5M19.5 6.5l-5 5"/></svg>',
    paises: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.6 2.6 3.9 5.6 3.9 9s-1.3 6.4-3.9 9c-2.6-2.6-3.9-5.6-3.9-9S9.4 5.6 12 3z"/></svg>'
  };
  const ROUTES = [['visao', 'Visão geral', 'Visão'], ['atencao', 'Atenção', 'Atenção'], ['quebras', 'Onde gasta e não vende', 'Sem venda'], ['campanhas', 'Campanhas', 'Campanhas'], ['conjuntos', 'Conjuntos', 'Conjuntos'], ['anuncios', 'Anúncios', 'Anúncios'], ['vendas', 'Vendas', 'Vendas'], ['pedidos', 'Pedidos', 'Pedidos'], ['paises', 'Países', 'Países'], ['horarios', 'Horários e dias', 'Horários'], ['ia', 'Análise IA', 'IA'], ['criativos', 'Ranking de criativos', 'Criativos', true], ['automacao', 'Automação e alertas', 'Automação', true], ['subir', 'Subir campanhas', 'Subir', true], ['ajustes', 'Contas Meta e pixels', 'Contas', true]];   // último com true = só no menu lateral (no celular abre pela engrenagem)

  // ---------- dados ----------
  function endpoint() { return LS.get(K_END) || CFG.endpoint || ''; }
  function isLive() { return !!(endpoint() && LS.get(K_KEY)); }
  async function loadDemo() { const r = await fetch('data/demo.json', { cache: 'no-store' }); if (!r.ok) throw new Error('Não achei data/demo.json'); return r.json(); }
  async function loadLive(ep, key, guardar) {
    const u = ep + (ep.includes('?') ? '&' : '?') + 'action=dashboard&days=90&key=' + encodeURIComponent(key);
    const t0 = Date.now();
    let r; try { r = await fetch(u, { cache: 'no-store', redirect: 'follow' }); } catch (e) { throw new Error('rede'); }
    let txt = '', j; try { txt = await r.text(); j = JSON.parse(txt); } catch (e) { throw new Error('resposta'); }
    if (!j.ok) throw new Error(j.erro === 'chave' ? 'chave' : 'resposta');
    S.redeMs = Date.now() - t0;
    if (guardar && !j.__offline) salvarPainel(ep + '|' + key, txt);
    return C.decodificar(j);
  }
  // ---------- última resposta salva no aparelho (o app abre com ela na hora e atualiza por trás) ----------
  const K_PAINEL = 'rhm_painel_salvo';
  const hashTxt = t => { let h = 0; for (let i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) >>> 0; return h.toString(36); };
  function idb(modo, fn) {
    return new Promise((ok, falha) => {
      if (!window.indexedDB) return falha(new Error('sem idb'));
      const rq = indexedDB.open('rastreador', 1);
      rq.onupgradeneeded = () => { try { rq.result.createObjectStore('kv'); } catch (e) {} };
      rq.onerror = () => falha(rq.error);
      rq.onsuccess = () => { try { const tx = rq.result.transaction('kv', modo), st = tx.objectStore('kv'), q = fn(st); tx.oncomplete = () => ok(q && q.result); tx.onerror = () => falha(tx.error); } catch (e) { falha(e); } };
    });
  }
  function salvarPainel(ep, txt) {
    const reg = JSON.stringify({ ep: hashTxt(ep), em: Date.now(), txt });
    try { localStorage.setItem(K_PAINEL, reg); try { idb('readwrite', st => st.delete(K_PAINEL)).catch(() => {}); } catch (e) {} return; } catch (e) { /* cheio: vai para o IndexedDB */ }
    try { localStorage.removeItem(K_PAINEL); } catch (e) {}
    idb('readwrite', st => st.put(reg, K_PAINEL)).catch(() => {});
  }
  async function lerPainel(ep) {
    let reg = null;
    try { reg = localStorage.getItem(K_PAINEL); } catch (e) {}
    if (!reg) { try { reg = await idb('readonly', st => st.get(K_PAINEL)); } catch (e) { reg = null; } }
    if (!reg) return null;
    try { const o = JSON.parse(reg); if (o.ep !== hashTxt(ep) || !o.txt) return null; const j = JSON.parse(o.txt); if (!j || !j.ok) return null; j.__salvoEm = o.em; return C.decodificar(j); } catch (e) { return null; }
  }
  /** Abertura do app: mostra na hora o último painel salvo (com status/orçamento), antes da rede responder. */
  async function abrirDoSalvo() {
    if (!isLive() || S.data) return false;
    const j = await lerPainel(endpoint() + '|' + LS.get(K_KEY));
    if (!j || S.data) return false;
    S.data = MO ? MO.aplicar(j) : j; S.mode = 'live'; S.error = ''; S.doSalvo = true;
    ucNormaliza(S.data);
    chrome(); render(true);
    document.dispatchEvent(new Event('rhm:data'));
    return true;
  }
  function erroTexto(m) {
    return m === 'chave' ? 'Chave incorreta (confira a DASHBOARD_KEY nas Propriedades do script).'
      : m === 'rede' ? 'Não consegui falar com o App da Web. Confira a URL e se a implantação está como “Qualquer pessoa”.'
      : m === 'resposta' ? 'O endereço respondeu algo inesperado. Confira se é a URL que termina em /exec e se você implantou a versão nova do script.'
      : m === 'ocupado' ? 'Já tem uma atualização em andamento. Tente de novo em alguns instantes.'
      : m === 'acao' ? 'O seu script ainda é a versão antiga. Cole o novo Code.gs no Apps Script e publique uma Nova versão da implantação.'
      : m;
  }
  function parseAgenda(s) {
    const m = String(s || '').match(/^(\d{4})-(\d\d)-(\d\d)[ T](\d\d):(\d\d)/);
    return m ? new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) : null;
  }
  function haTempo(s) {
    const d = parseAgenda(s); if (!d) return '';
    const min = Math.max(0, Math.round((Date.now() - d.getTime()) / 60000));
    if (min < 1) return 'agora';
    if (min === 1) return 'há 1 min';
    if (min < 60) return 'há ' + min + ' min';
    const h = Math.floor(min / 60);
    if (h === 1) return 'há 1 hora';
    if (h < 24) return 'há ' + h + ' horas';
    return 'em ' + dmy(s.slice(0, 10)) + ' às ' + s.slice(11, 16);
  }
  async function postAcao(action, extra) {
    const ep = endpoint();
    let r; try { r = await fetch(ep, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(Object.assign({ action, key: LS.get(K_KEY) }, extra || {})), redirect: 'follow' }); }
    catch (e) { throw new Error('rede'); }
    let j; try { j = await r.json(); } catch (e) { throw new Error('resposta'); }
    return j;
  }
  async function atualizarAgora() {
    if (S._syncing) return;
    const b = $('#btnRefresh');
    if (!isLive()) { carregar(true); return; }
    S._syncing = true; b.classList.add('spin');
    const foot = $('#foot'); if (foot) foot.textContent = 'Atualizando…';
    try {
      const j = await postAcao('sincronizar_agora');
      if (!j.ok) throw new Error(j.mensagem || erroTexto(j.erro || 'resposta'));
      if (j.gasto_atualizado_em && S.data) S.data.gasto_atualizado_em = j.gasto_atualizado_em;
      await carregar(true);
      if (j.aviso) { S.avisoRede = j.aviso; chrome(); }       // Meta limitando: aviso discreto, sem erro vermelho
    } catch (e) {
      if (S.data && S.mode === 'live') S.avisoRede = 'Não consegui atualizar agora: ' + erroTexto(e.message).replace(/\.$/, '');   // continua com os dados que já estão na tela
      else S.error = erroTexto(e.message);
      b.classList.remove('spin');
      chrome(); render(true);
    }
    S._syncing = false; b.classList.remove('spin');
  }
  async function carregar(silencioso) {
    if (S._carregando) return;
    S._carregando = true;
    const b = $('#btnRefresh'); b.classList.add('spin');
    if (S.data) chrome();                                    // "atualizando…" enquanto busca (os dados salvos continuam na tela)
    try {
      if (isLive()) { const j = await loadLive(endpoint(), LS.get(K_KEY), true); S.data = MO ? MO.aplicar(j) : j; S.mode = 'live'; S.error = ''; S.doSalvo = false; S.avisoRede = ''; }
      else { S.data = await loadDemo(); S.mode = 'demo'; S.error = ''; S.doSalvo = false; }
    } catch (e) {
      if (e.message === 'chave') { S.data = null; S.doSalvo = false; try { localStorage.removeItem(K_PAINEL); } catch (e2) {} idb('readwrite', st => st.delete(K_PAINEL)).catch(() => {}); }
      if (isLive() && S.data && S.mode === 'live') S.avisoRede = erroTexto(e.message);   // sem rede: fica com os dados salvos (aviso discreto)
      else {
        S.error = erroTexto(e.message);
        if (!S.data) { try { S.data = await loadDemo(); S.mode = 'demo'; } catch (e2) {} }
      }
    }
    b.classList.remove('spin');
    S._carregando = false;
    S._carregouEm = Date.now();
    ucNormaliza(S.data);
    if (S.data && ui.camp && ui.camp !== 'none' && !C.campaigns(S.data).some(c => c.id === ui.camp)) { ui.camp = ''; ui.adset = ''; }
    chrome(); render(silencioso);
    document.dispatchEvent(new Event('rhm:data'));
  }
  // ao voltar para o app (iPhone PWA ou aba do computador): relê os dados na hora, com trava pra não disparar 2 vezes
  let _voltandoEm = 0;
  function aoVoltarAoApp() {
    if (document.hidden) return;
    if (!isLive() || S._carregando || S._syncing) return;
    const agora = Date.now();
    if (agora - (S._carregouEm || 0) < 3000 || agora - _voltandoEm < 3000) return;
    _voltandoEm = agora;
    carregar(true);
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) aoVoltarAoApp(); });
  window.addEventListener('pageshow', aoVoltarAoApp);

  // ---------- filtros ----------
  function hoje() { return S.data ? S.data.hoje : new Date().toISOString().slice(0, 10); }
  function rng() { return C.range(ui.preset, hoje(), { ini: ui.ini, fim: ui.fim }); }
  function flt(r, extra) { return C.filter(S.data, Object.assign({ ini: r.ini, fim: r.fim, camp: ui.camp, adset: ui.adset }, extra || {})); }

  function chrome() {
    const demo = S.mode === 'demo';
    const badge = demo ? '<i></i>DADOS DE EXEMPLO' : '<i></i>AO VIVO';
    ['#modeBadge', '#modeBadgeSide'].forEach(s => { const e = $(s); e.className = 'mode ' + (demo ? 'demo' : 'live'); e.innerHTML = badge; });
    $('#demoBanner').hidden = !demo;
    $('#demoBanner').textContent = '⚠ DADOS DE EXEMPLO — não são vendas reais. É só para você ver como o painel vai ficar quando conectar à sua planilha.';
    let foot = '';
    if (S.data) {
      foot = (demo ? 'Demonstração · ' : '') + (S.data.__offline ? '📴 Sem internet — mostrando os últimos dados salvos · ' : '');
      foot += 'Atualizado em ' + S.data.gerado_em.replace(/^(\d{4})-(\d\d)-(\d\d) /, '$3/$2/$1 às ') + ' (' + (S.data.tz || 'America/Sao_Paulo') + ')';
      const ha = !demo && S.data.gasto_atualizado_em ? haTempo(S.data.gasto_atualizado_em) : '';
      if (ha) foot += ' · Gasto atualizado ' + ha;
      if (!demo && MO && MO.cod() !== 'BRL') foot += ' · Valores em ' + MO.simb() + ' (' + MO.rotulo() + ')';
    }
    $('#foot').textContent = foot;
    // aviso no topo: dados salvos no aparelho enquanto atualiza / sem conexão
    let sv = $('#salvoInfo');
    if (!sv) { sv = document.createElement('div'); sv.id = 'salvoInfo'; sv.className = 'salvo-info'; const f = $('#filters'); if (f && f.parentNode) f.parentNode.insertBefore(sv, f.nextSibling); }
    const salvoMin = S.data && S.data.__salvoEm ? Math.max(0, Math.round((Date.now() - S.data.__salvoEm) / 60000)) : null;
    const txtSalvo = S.doSalvo && S._carregando ? '⏳ Mostrando os dados de ' + (salvoMin == null ? 'antes' : salvoMin < 1 ? 'agora há pouco' : 'há ' + salvoMin + ' min') + ' · atualizando…'
      : S.avisoRede ? (/^(O |Não |Já )/.test(S.avisoRede) ? 'ℹ️ ' + S.avisoRede : '📴 Não consegui atualizar agora (' + S.avisoRede.replace(/\.$/, '') + '). Mostrando os últimos dados salvos.') : '';
    sv.textContent = txtSalvo; sv.hidden = !txtSalvo;
    const ms = $('#moedaSeg');
    if (ms) { ms.hidden = demo && !(MO && MO.taxa() > 0); ms.querySelectorAll('button').forEach(b => { b.classList.toggle('on', b.dataset.moeda === (MO ? MO.cod() : 'BRL')); b.disabled = b.dataset.moeda !== 'BRL' && !(MO && MO.taxaDe(b.dataset.moeda) > 0); b.title = b.dataset.moeda !== 'BRL' ? (MO ? MO.rotulo(b.dataset.moeda) : '') : 'Reais'; }); }
    document.querySelectorAll('#presetSeg button').forEach(b => b.classList.toggle('on', b.dataset.p === ui.preset));
    $('#customBox').hidden = ui.preset !== 'custom';
    const r = rng(); $('#dIni').value = ui.ini || r.ini; $('#dFim').value = ui.fim || r.fim;
    $('#rangeLabel').textContent = r.ini === r.fim ? dmy(r.ini) : dmy(r.ini) + ' → ' + dmy(r.fim);
    const sel = $('#campSel'); const cs = S.data ? C.campaigns(S.data) : [];
    sel.innerHTML = '<option value="">Todas as campanhas</option>' + cs.map(c => `<option value="${esc(c.id)}">${esc(c.nome)}</option>`).join('') + '<option value="none">(sem origem)</option>';
    sel.value = ui.camp;
    // chips (drill-down)
    const chips = []; const nm = id => (cs.find(c => c.id === id) || {}).nome || id;
    if (ui.camp) chips.push(['camp', 'Campanha: ' + (ui.camp === 'none' ? 'sem origem' : nm(ui.camp))]);
    if (ui.adset && S.data) { const g = S.data.gasto.concat(S.data.vendas).find(x => x.adset_id === ui.adset); chips.push(['adset', 'Conjunto: ' + (g ? g.conjunto : ui.adset)]); }
    $('#chips').innerHTML = chips.map(c => `<span class="chip">${esc(c[1])}<button data-x="${c[0]}" title="Remover filtro">✕</button></span>`).join('');
    const vmNav = (() => { const x = maRes(); return x ? x.alertas.filter(a => a.severidade === 'vermelho').length : 0; })();
    const pdNav = (S.data && S.data.pedidos_resumo && S.data.pedidos_resumo.nao_pagos) || 0;
    const linkNav = (r, rotulo) => {
      const n = r[0] === 'atencao' ? vmNav : r[0] === 'pedidos' ? pdNav : 0;
      const badge = n ? '<sup class="tab-badge">' + (n > 99 ? '99+' : n) + '</sup>' : '';
      return '<a href="#/' + r[0] + '" class="' + (S.route === r[0] ? 'on' : '') + '"><span class="tab-ic">' + ICON[r[0]] + badge + '</span><span>' + rotulo + '</span></a>';
    };
    $('#nav').innerHTML = ROUTES.map(r => linkNav(r, r[1])).join('');
    $('#tabbar').innerHTML = ROUTES.filter(r => !r[3]).map(r => linkNav(r, r[2])).join('');
    $('#pageTitle').textContent = (ROUTES.find(r => r[0] === S.route) || ROUTES[0])[1];
    $('#filters').hidden = $('#chips').hidden = S.route === 'ia' || S.route === 'ajustes' || S.route === 'subir' || S.route === 'automacao' || S.route === 'pedidos';        // pedidos tem período próprio (e dados do comprador)
  }

  // ---------- componentes ----------
  function delta(cur, prev, opt) {
    opt = opt || {};
    if (prev == null || cur == null || prev === 0) return '<span class="muted">sem período anterior</span>';
    const d = (cur - prev) / Math.abs(prev) * 100; const up = d > 0.05, down = d < -0.05;
    const good = opt.inv ? down : up, bad = opt.inv ? up : down;
    const c = opt.neutral || (!up && !down) ? 'flat' : good ? 'up' : bad ? 'down' : 'flat';
    return `<span class="pill ${c}">${up ? '▲' : down ? '▼' : '•'} ${n2.format(Math.abs(d))}%</span><span>vs período anterior</span>`;
  }
  function kpi(label, color, val, d, extra) { return `<div class="card kpi ${extra || ''}"><div class="lbl"><i style="background:${color}"></i>${label}</div><div class="val">${val}</div><div class="delta">${d}</div></div>`; }
  function setCharts() { S.charts.forEach(c => c.destroy()); S.charts = []; }
  function chart(id, cfg) {
    const el = document.getElementById(id); if (!el) return;
    S.charts.push(new Chart(el, cfg));
  }
  function chartDefaults() {
    Chart.defaults.color = '#8b96b3'; Chart.defaults.font.family = 'Inter, ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif'; Chart.defaults.font.size = 12;
    Chart.defaults.borderColor = '#1f2840'; Chart.defaults.animation = { duration: 450 }; Chart.defaults.transitions.resize = { animation: { duration: 0 } };
  }
  const tip = { backgroundColor: '#0b1020', borderColor: '#2a3554', borderWidth: 1, padding: 10, titleColor: '#e8ecf6', bodyColor: '#c9d1e8', cornerRadius: 10, boxPadding: 4 };

  function statusDe(level, id) {
    const it = window.GER && window.GER.item && window.GER.item(level, id);
    return String((it && (it.efetivo || it.status)) || '').toUpperCase();
  }
  function ehPausado(stt) { return /PAUSED/.test(String(stt || '')); }
  function ehAtivo(stt) { const s = String(stt || '').toUpperCase(); return !s || s === 'ACTIVE' || s === 'PENDING_REVIEW'; }
  function soAtivasOn() { return LS.get('rhm_so_ativas') === '1'; }
  function nmLargura(level) {
    const n = Number(LS.get('rhm_nm_w_' + level) || 0);
    return (n >= 120 && n <= 560) ? n : 0;
  }
  function sortRows(key, rows, def, defDir) {
    const st = S.sort[key] || { col: def, dir: defDir || -1 };
    const porStatus = (key === 'campanha' || key === 'conjunto' || key === 'anuncio') && st.col === 'nome';
    const f = typeof st.col === 'function' ? st.col : r => r[st.col];
    const sorted = rows.slice().sort((a, b) => {
      if (a.__last !== b.__last) return a.__last ? 1 : -1;
      if (porStatus) {
        const pa = ehPausado(statusDe(key, a.id)) ? 1 : 0, pb = ehPausado(statusDe(key, b.id)) ? 1 : 0;
        if (pa !== pb) return (pa - pb) * (st.dir || 1);          // dir 1: ativas primeiro; dir -1: pausadas primeiro
        return String(a.nome || '').localeCompare(String(b.nome || ''));
      }
      const x = f(a), y = f(b);
      if (x == null && y == null) return 0; if (x == null) return 1; if (y == null) return -1;
      return (typeof x === 'string' ? x.localeCompare(y) : x - y) * st.dir;
    });
    return { rows: sorted, st };
  }
  function thead(key, cols, st) {
    const puxa = (key === 'campanha' || key === 'conjunto' || key === 'anuncio');
    return '<tr>' + cols.map(c => {
      const pux = (puxa && c.k === 'nome') ? '<i class="col-pux" data-pux="' + key + '" title="Arraste para alargar a coluna"></i>' : '';
      return `<th data-sk="${key}" data-c="${c.k}"${c.dica ? ' title="' + esc(c.dica) + '"' : ''} class="${st.col === c.k ? 'sorted' : ''} ${c.cls || ''} ${c.k === 'nome' && puxa ? 'nm' : ''}">${c.t}<span class="ar">${st.col === c.k ? (st.dir < 0 ? '▼' : '▲') : ''}</span>${pux}</th>`;
    }).join('') + '</tr>';
  }

  // ---------- status dos cliques (topo da Visão geral) ----------
  function ucNormaliza(d) {   // só no modo exemplo: converte "há X min" fixo em horário real
    (d && d.ultimas_acoes || []).forEach(a => { if (a.demo_min != null) a.em = new Date(Date.now() - a.demo_min * 60000).toISOString(); });
    const u = d && d.ultimo_clique; if (!u) return;
    if (u.demo_min != null) u.ultimo_em = new Date(Date.now() - u.demo_min * 60000).toISOString();
    (u.por_pagina || []).forEach(p => { if (p.demo_min != null) p.ultimo_em = new Date(Date.now() - p.demo_min * 60000).toISOString(); });
  }
  const minDesde = iso => iso ? Math.max(0, Math.floor((Date.now() - Date.parse(iso)) / 60000)) : null;
  const durac = m => m < 1 ? 'menos de 1 min' : m >= 120 ? Math.floor(m / 60) + ' h' + (m % 60 ? ' ' + (m % 60) + ' min' : '') : m + ' min';
  function quandoSp(iso) {    // "hoje às 11:56" no fuso da planilha (America/Sao_Paulo)
    const tz = (S.data && S.data.tz) || 'America/Sao_Paulo', d = new Date(iso);
    const fmt = (dt, o) => new Intl.DateTimeFormat('pt-BR', Object.assign({ timeZone: tz }, o)).format(dt);
    const dia = fmt(d, { day: '2-digit', month: '2-digit', year: 'numeric' }), h = fmt(d, { hour: '2-digit', minute: '2-digit' });
    const dd = { day: '2-digit', month: '2-digit', year: 'numeric' };
    if (dia === fmt(new Date(), dd)) return 'hoje às ' + h;
    if (dia === fmt(new Date(Date.now() - 864e5), dd)) return 'ontem às ' + h;
    return dia.slice(0, 5) + ' às ' + h;
  }
  function ucHtml() {
    const u = S.data && S.data.ultimo_clique; if (!u) return '<div id="ucBox"></div>';
    const m = minDesde(u.ultimo_em), lim = u.limite_min > 0 ? u.limite_min : 60;
    const nivel = m == null ? 'none' : m < lim / 2 ? 'ok' : m < lim ? 'warn' : 'bad';
    const titulo = m == null ? 'Nenhum clique registrado ainda' : 'Último clique há ' + durac(m);
    const notas = [];
    if (nivel === 'warn' || nivel === 'bad') {
      if (u.no_horario === false) notas.push('fora do horário do alerta (' + u.hora_ini + 'h–' + u.hora_fim + 'h)');
      if (u.gasto_hoje != null && !(u.gasto_hoje > 0)) notas.push('sem gasto hoje');
    }
    if (u.alerta_aberto) notas.push('🔔 alerta enviado');
    const tz = (S.data && S.data.tz) || 'America/Sao_Paulo';
    const sub = m == null ? 'Confira se o script está colado na página e se o link do anúncio abre a página.' : quandoSp(u.ultimo_em) + ' (' + tz + ')' + (u.ultimo_pagina ? ' · ' + esc(u.ultimo_pagina) : '');
    const mais = u.parcial ? '+' : '';
    const pgs = (u.por_pagina || []).map(p => `<div class="uc-pg"><span class="nm">${esc(p.pagina)}</span><span><b>${num(p.hoje)}</b> hoje · ${num(p.ultima_hora)} na última hora · há ${durac(minDesde(p.ultimo_em))}</span></div>`).join('');
    const alerta = u.ligado === false ? 'Alerta de cliques parados: desligado.' : 'Alerta: avisa após ' + durac(lim) + ' sem clique' + (u.hora_ini != null ? ', entre ' + u.hora_ini + 'h e ' + u.hora_fim + 'h' : '') + '.';
    return `<div id="ucBox" class="card uc ${nivel}"><div class="uc-top"><i class="uc-dot"></i><div class="uc-main"><b class="uc-t">${titulo}</b><small>${sub}</small></div>
      <div class="uc-n"><div><b>${num(u.na_ultima_hora)}</b><small>última hora</small></div><div><b>${num(u.hoje)}${mais}</b><small>hoje</small></div></div></div>
      ${notas.length ? `<div class="uc-note">${esc(notas.join(' · '))}</div>` : ''}
      ${pgs ? `<div class="uc-pgs">${pgs}</div>` : ''}
      <div class="uc-foot">${esc(alerta)} <a href="#/ajustes">Ajustar</a>${u.testes_hoje ? ' · ' + num(u.testes_hoje) + ' clique(s) de teste ignorados' : ''}</div></div>`;
  }
  setInterval(() => { const el = document.getElementById('ucBox'); if (el && S.route === 'visao' && S.data) el.outerHTML = ucHtml(); }, 30000);

  // ---------- páginas ----------

  function maRes() {
    if (!S.data || !C.atencao) return null;
    return C.atencao(S.data, rng(), S.data.atencao, { camp: ui.camp, adset: ui.adset, iaRegras: S.data.ia_regras });
  }
  function maLista(res) {
    return res.alertas.map(a => {
      const vs = a.valor_fmt + ' vs ' + esc(a.ref_label) + ' ' + a.ref_fmt;
      return `<button type="button" class="ma-item ${a.severidade}" data-ma data-nivel="${esc(a.nivel)}" data-camp="${esc(a.campanha_id || '')}" data-adset="${esc(a.conjunto_id || '')}">
        <i class="ma-dot"></i><div class="ma-body"><b>${esc(a.nivel_label)}: ${esc(a.alvo_nome)} — ${esc(a.titulo)}</b><small class="ma-met">${esc(a.metrica)}: ${vs}</small><small class="ma-dica">${esc(a.dica)}</small></div>
        <span class="ma-go">→</span></button>`;
    }).join('');
  }
  function maFaixa() {
    const res = maRes(); if (!res) return '';
    const n = res.alertas.length, vm = res.alertas.filter(a => a.severidade === 'vermelho').length, am = n - vm;
    if (!n && !res.analisadas) return '';
    if (!n) return `<a href="#/atencao" class="ma-faixa ok"><span class="ma-faixa-ico" aria-hidden="true">✓</span><span>Tudo certo neste período</span><span class="ma-go">›</span></a>`;
    const bits = [];
    if (vm) bits.push('<span class="ma-n vm">🔴 ' + vm + '</span>');
    if (am) bits.push('<span class="ma-n am">🟡 ' + am + '</span>');
    const frase = n === 1 ? 'campanha merece atenção' : 'campanhas merecem atenção';
    return `<a href="#/atencao" class="ma-faixa ${vm ? 'has-red' : 'has-yellow'}">${bits.join('<span class="ma-sep"> · </span>')} <span class="ma-faixa-txt">${frase}</span><span class="ma-go">›</span></a>`;
  }
  function pAtencao() {
    const res = maRes();
    if (!res) return `<div class="card ma"><p class="ma-empty">Não foi possível calcular os alertas neste período.</p></div>`;
    const n = res.alertas.length, vm = res.alertas.filter(a => a.severidade === 'vermelho').length;
    const ref = (res.cpa_alvo_origem || 'a média da conta') + (res.cpa_alvo != null ? ': ' + C.atencaoBrl(res.cpa_alvo) : '');
    const foot = `<div class="ma-foot">Comparado com ${esc(res.cpa_alvo_origem || 'a média da conta')} neste período. Campanhas com gasto abaixo de ${C.atencaoBrl(res.cfg.gasto_min)} ficam de fora. <a href="#/ajustes">Ajustar limites</a></div>`;
    if (!n && !res.analisadas) return `<div class="card ma"><div class="ma-head"><b>Merece atenção</b></div><p class="ma-empty">Nenhuma campanha gastou o suficiente neste período para ser analisada (mínimo ${C.atencaoBrl(res.cfg.gasto_min)}).</p>${foot}</div>`;
    if (!n) return `<div class="card ma ok"><div class="ma-head"><b>Merece atenção</b><span class="badge ok">tudo certo</span></div>
      <p class="ma-empty">Nenhuma campanha merece atenção neste período. As que gastaram pelo menos ${C.atencaoBrl(res.cfg.gasto_min)} estão dentro das referências (${esc(ref)}).</p>${foot}</div>`;
    return `<div class="card ma ${vm ? 'has-red' : 'has-yellow'}"><div class="ma-head"><b>Merece atenção</b><span class="badge ${vm ? 'bad' : 'warn'}">${n} alerta${n > 1 ? 's' : ''}${vm ? ' · ' + vm + ' vermelho' + (vm > 1 ? 's' : '') : ''}</span></div>
      <div class="ma-list">${maLista(res)}</div>${foot}</div>`;
  }

  function pVisao() {
    const r = rng(), p = C.previous(r);
    const f = flt(r), t = C.totals(f), tp = C.totals(flt(p));
    const h = hoje(), th = C.totals(flt({ ini: h, fim: h })), ty = C.totals(flt({ ini: C.addDays(h, -1), fim: C.addDays(h, -1) }));
    const lucroCls = t.lucro >= 0 ? 'pos' : 'neg';
    const hojeHtml = `<div class="card"><h3>Hoje <span class="sub">${dmy(h)}</span></h3><div class="today">
      <div class="t"><span>Gasto</span><b>${money(th.gasto)}</b><small>ontem ${money(ty.gasto)}</small></div>
      <div class="t"><span>Receita</span><b>${money(th.comissao)}</b><small>ontem ${money(ty.comissao)}</small></div>
      <div class="t"><span>Lucro</span><b class="${cls(th.lucro)}">${money(th.lucro)}</b><small>ontem ${money(ty.lucro)}</small></div>
      <div class="t"><span>Vendas</span><b>${num(th.vendas)}</b><small>ontem ${num(ty.vendas)} · ROAS ${ratio(th.roas)}</small></div></div></div>`;
    const kpis = `<div class="grid kpis">
      ${kpi('Lucro', t.lucro >= 0 ? '#2ee6a0' : '#ff5d73', money(t.lucro), delta(t.lucro, tp.lucro), 'big ' + lucroCls)}
      ${kpi('Receita líquida', '#7c83ff', money(t.comissao), delta(t.comissao, tp.comissao))}
      ${kpi('Gasto em anúncios', '#ff5d73', money(t.gasto), delta(t.gasto, tp.gasto, { neutral: 1 }))}
      ${kpi('ROAS', '#5b9bff', ratio(t.roas), delta(t.roas, tp.roas))}</div>
      <div class="grid mini">
        <div class="m"><span>Vendas</span><b>${num(t.vendas)}</b></div>
        <div class="m"><span>CPA</span><b>${money(t.cpa)}</b></div>
        <div class="m"><span>ROI</span><b class="${cls(t.roi)}">${pct(t.roi)}</b></div>
        <div class="m"><span>CTR (link)</span><b>${pct(t.ctr)}</b></div>
        <div class="m"><span>Estornos</span><b class="${t.estornos ? 'neg' : ''}">${num(t.estornos)}</b></div>
        <div class="m"><span>Vendas sem origem</span><b class="${t.semOrigem ? '' : ''}">${num(t.semOrigem)}</b></div></div>`;
    // top 3 anúncios
    const ads = C.byLevel(f, 'anuncio').filter(a => a.id !== '(sem origem)' && a.gasto > 0).sort((a, b) => b.lucro - a.lucro).slice(0, 3);
    const top = ads.length ? ads.map((a, i) => `<div class="ad"><div class="rk">${i + 1}</div><div class="nm"><b>${esc(a.nome)}</b><small>ROAS ${ratio(a.roas)} · ${num(a.vendas)} vendas</small><small>${esc(a.conj)}</small></div><div class="nu"><b class="${cls(a.lucro)}">${money(a.lucro)}</b><small>lucro</small></div></div>`).join('') : '<div class="empty">Sem anúncios com gasto neste período.</div>';
    // últimas vendas
    const last = f.vendas.slice().sort((a, b) => b.aprovada_em.localeCompare(a.aprovada_em)).slice(0, 6);
    const lastHtml = last.length ? last.map(v => `<div class="sm-row"><div class="nm"><b>${esc(v.produto)}</b><small>${dm(v.dia)} ${v.aprovada_em.slice(11)} · ${esc(v.anuncio || 'sem origem')}</small></div><div class="vl ${v.valida < 0 ? 'neg' : 'pos'}">${v.valida < 0 ? '−' : '+'}${money(v.comissao)}</div></div>`).join('') : '<div class="empty">Sem vendas.</div>';
    const extra = window.RESUMO ? window.RESUMO.html() : '';             // meta do dia + comparar períodos (js/resumo.js)
    const uaHtml = ultimasAcoesHtml(f);
    return ucHtml() + hojeHtml + extra + kpis + maFaixa() + `<div class="grid two"><div class="card"><h3>Receita × Gasto por dia <span class="sub">linha = lucro</span></h3><div class="chart-wrap"><canvas id="chDia"></canvas></div></div>
      <div class="card"><h3>Top 3 anúncios <span class="sub">por lucro</span></h3><div class="top3">${top}</div></div></div>
      <div class="grid two eq">${uaHtml}
      <div class="card"><h3>Últimas vendas <span class="sub"><a href="#/vendas" style="color:var(--acc);text-decoration:none">ver todas →</a></span></h3><div class="sales-mini">${lastHtml}</div></div></div>
      <div class="card"><h3>Lucro por campanha</h3><div class="chart-wrap sm"><canvas id="chCamp"></canvas></div></div>`;
  }
  // v1.12: "Últimas ações" — último clique no anúncio / no checkout, com o gasto do anúncio no período, posicionamento, aparelho e estado
  const UA_IC = { clique: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 4.5v9.2l-1.9-1.9a1.6 1.6 0 0 0-2.3 2.3l4.6 4.9A3.5 3.5 0 0 0 12 20h3.5a3.5 3.5 0 0 0 3.5-3.5V12a1.5 1.5 0 0 0-3 0v-.5a1.5 1.5 0 0 0-3 0V11a1.5 1.5 0 0 0-3 0V4.5a1.5 1.5 0 0 0-3 0z"/></svg>',
    checkout: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 4h2l2.2 11h10.6L20 7H6.2"/><circle cx="9" cy="19.5" r="1.4"/><circle cx="17" cy="19.5" r="1.4"/></svg>' };
  function ultimasAcoesHtml(f) {
    const lista = ((S.data && S.data.ultimas_acoes) || []).slice().sort((a, b) => String(b.em).localeCompare(String(a.em))).slice(0, 6);
    const gastoAd = {}, nomeAd = {};
    C.byLevel(f, 'anuncio').forEach(a => { gastoAd[a.id] = a.gasto; });
    (S.data.gasto || []).forEach(g => { if (g.ad_id && g.anuncio) nomeAd[g.ad_id] = g.anuncio; });
    const rows = lista.map(a => {
      const nome = a.nome || nomeAd[a.ad] || (a.ad ? 'anúncio …' + String(a.ad).slice(-6) : 'sem anúncio (acesso direto)');
      const titulo = (a.t === 'checkout' ? 'Último clique no checkout - ' : 'Último clique no anúncio - ') + nome;
      const linha = [C.posicaoNome ? C.posicaoNome(a.term) : a.term, a.disp, a.uf].filter(Boolean).join(' · ');
      const g = a.ad && gastoAd[a.ad] != null ? money(gastoAd[a.ad]) : '—';
      return `<div class="ad ua-row ${a.t === 'checkout' ? 'ck' : ''}"><div class="rk ua-ic">${UA_IC[a.t === 'checkout' ? 'checkout' : 'clique']}</div>
        <div class="nm"><b title="${esc(titulo)}">${esc(titulo)}</b><small class="ua-hora">${esc(a.em && !isNaN(Date.parse(a.em)) ? quandoSp(a.em) : '')}</small><small class="ua-det">${esc(linha || 'sem posicionamento/aparelho (script antigo na página)')}</small></div>
        <div class="nu"><b title="Gasto deste anúncio no período">${g}</b></div></div>`;
    }).join('');
    return `<div class="card ua-card"><h3>Últimas ações <span class="sub">por horário</span></h3><div class="top3">${rows || '<div class="empty">Nenhum clique registrado ainda. Com o script v1.12 na página aparecem os cliques no anúncio e no checkout, com posicionamento, aparelho e estado.</div>'}</div></div>`;
  }
  function chVisao() {
    const r = rng(), f = flt(r);
    let days = C.byDay(f, r.ini, r.fim);
    while (days.length > 1 && !days[0].gasto && !days[0].comissao && !days[0].vendas) days.shift();
    chart('chDia', { data: { labels: days.map(d => dm(d.dia)), datasets: [
      { type: 'line', label: 'Lucro', data: days.map(d => d.lucro), borderColor: '#ffffff', backgroundColor: '#ffffff', borderWidth: 2, tension: .35, pointRadius: days.length > 20 ? 0 : 3, pointBackgroundColor: days.map(d => d.lucro >= 0 ? '#2ee6a0' : '#ff5d73'), pointBorderColor: '#0b0e17', order: 0 },
      { type: 'bar', label: 'Receita', data: days.map(d => d.comissao), backgroundColor: '#7c83ff', borderRadius: 5, order: 1 },
      { type: 'bar', label: 'Gasto', data: days.map(d => d.gasto), backgroundColor: 'rgba(255,93,115,.75)', borderRadius: 5, order: 1 }] },
      options: { responsive: true, maintainAspectRatio: false, interaction: { mode: 'index', intersect: false }, plugins: { legend: { position: 'top', align: 'end', labels: { usePointStyle: true, boxWidth: 8, boxHeight: 8 } }, tooltip: Object.assign({}, tip, { callbacks: { label: c => ' ' + c.dataset.label + ': ' + money(c.parsed.y) } }) },
        scales: { x: { grid: { display: false }, ticks: { maxTicksLimit: 10 } }, y: { ticks: { callback: v => moneyC(v) }, grid: { color: '#1a2238' } } } } });
    const camps = C.byLevel(f, 'campanha').filter(c => c.id !== '(sem origem)').sort((a, b) => b.lucro - a.lucro);
    chart('chCamp', { type: 'bar', data: { labels: camps.map(c => c.nome.length > 34 ? c.nome.slice(0, 33) + '…' : c.nome), datasets: [{ label: 'Lucro', data: camps.map(c => c.lucro), backgroundColor: camps.map(c => c.lucro >= 0 ? '#2ee6a0' : '#ff5d73'), borderRadius: 6, barThickness: 22 }] },
      options: { indexAxis: 'y', responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false }, tooltip: Object.assign({}, tip, { callbacks: { label: c => ' Lucro: ' + money(c.parsed.x) } }) }, scales: { x: { ticks: { callback: v => moneyC(v) }, grid: { color: '#1a2238' } }, y: { grid: { display: false } } } } });
  }

  const K_MET = 'rhm_metricas';
  const METRICAS = [
    { k: 'gasto', t: 'Gasto', fmt: 'money', dash: true },
    { k: 'vendas', t: 'Vendas', fmt: 'num' },
    { k: 'comissao', t: 'Receita', fmt: 'money' },
    { k: 'lucro', t: 'Lucro', fmt: 'money', cls: x => cls(x.lucro) },
    { k: 'roas', t: 'ROAS', fmt: 'ratio', cls: x => x.roas == null ? 'zero' : x.roas >= 1 ? 'pos' : 'neg' },
    { k: 'roi', t: 'ROI', fmt: 'pct', cls: x => cls(x.roi) },
    { k: 'cpa', t: 'CPA', fmt: 'money', dash: true },
    { k: 'cpc', t: 'CPC', fmt: 'money', dash: true },
    { k: 'cpm', t: 'CPM', fmt: 'money', dash: true },
    { k: 'ctr', t: 'CTR', fmt: 'pct' },
    { k: 'cliques', t: 'Cliques', fmt: 'num' },
    { k: 'imp', t: 'Impressões', fmt: 'num' },
    { k: 'ck', t: 'Checkouts', fmt: 'num' },
    { k: 'taxa_checkout', t: 'Página → checkout', fmt: 'pct' },
    { k: 'freq', t: 'Frequência', fmt: 'n2' },
    { k: 'alc', t: 'Alcance', fmt: 'num' },
    { k: 'lp', t: 'Views da página', fmt: 'num' },
    { k: 'taxa_lp', t: 'Clique → página', fmt: 'pct' },
    { k: 'taxa_compra', t: 'Checkout → venda', fmt: 'pct' },
    { k: 'conv', t: 'Clique → venda', fmt: 'pct' },
    { k: 'fat', t: 'Faturamento', fmt: 'money' },
    { k: 'estornos', t: 'Estornos', fmt: 'num', cls: x => x.estornos ? 'neg' : 'zero' },
    { k: 'gancho', t: 'Gancho', fmt: 'pctv', cls: x => vidCls('g', x.gancho), dica: 'Gancho = visualizações de 3 s ÷ impressões (só vídeo)' },
    { k: 'retencao', t: 'Retenção', fmt: 'pctv', cls: x => vidCls('r', x.retencao), dica: 'Retenção = ThruPlays ÷ visualizações de 3 s (só vídeo)' }
  ];
  const METRICAS_PADRAO = ['gasto', 'vendas', 'comissao', 'lucro', 'roas', 'cpa', 'roi', 'ctr', 'gancho', 'retencao', 'estornos'];
  // v1.12: faixas de cor de Gancho e Retenção (ajustáveis no painel Métricas)
  const K_FX = 'rhm_video_faixas', FX_PADRAO = { g_vm: 20, g_vd: 30, r_vm: 25, r_vd: 40 };
  function fxLer() { let o = {}; try { o = JSON.parse(LS.get(K_FX) || '{}'); } catch (e) { o = {}; } const out = {}; Object.keys(FX_PADRAO).forEach(k => { const v = Number(o[k]); out[k] = isFinite(v) && v >= 0 && v <= 100 ? v : FX_PADRAO[k]; }); if (out.g_vd < out.g_vm) out.g_vd = out.g_vm; if (out.r_vd < out.r_vm) out.r_vd = out.r_vm; return out; }
  function vidCls(tipo, v) { if (v == null) return ''; const f = fxLer(), vm = f[tipo + '_vm'], vd = f[tipo + '_vd']; return v < vm ? 'vf-ruim' : v > vd ? 'vf-bom' : 'vf-medio'; }
  const MET_ALL = METRICAS.map(m => m.k);
  const metBy = k => METRICAS.filter(m => m.k === k)[0];
  function metSan(cfg) {
    const ordem = [];
    (cfg && cfg.ordem || []).forEach(k => { if (MET_ALL.indexOf(k) >= 0 && ordem.indexOf(k) < 0) ordem.push(k); });
    MET_ALL.forEach(k => { if (ordem.indexOf(k) < 0) ordem.push(k); });
    let vis = (cfg && cfg.vis || []).filter(k => ordem.indexOf(k) >= 0);
    if (!vis.length) vis = METRICAS_PADRAO.slice();
    return { vis: vis, ordem: ordem };
  }
  function metLer() {
    let raw; try { raw = JSON.parse(LS.get(K_MET) || '{}'); } catch (e) { raw = {}; }
    if (raw && !raw.v12 && (raw.vis || raw.aba)) {                          // v1.12: mostra Gancho e Retenção uma vez para quem já tinha escolhido as métricas
      const add = c => { if (c && Array.isArray(c.vis)) ['gancho', 'retencao'].forEach(k => { if (c.vis.indexOf(k) < 0) c.vis.push(k); }); };
      add(raw); Object.keys(raw.aba || {}).forEach(k => add(raw.aba[k])); raw.v12 = 1; LS.set(K_MET, JSON.stringify(raw));
    }
    return raw || {};
  }
  function metCfg(level) {
    const raw = metLer();
    if (raw.aba && raw.aba[level] && raw.aba[level].vis) return metSan(raw.aba[level]);
    return metSan(raw);
  }
  function metEhAba(level) { const raw = metLer(); return !!(raw.aba && raw.aba[level] && raw.aba[level].vis); }
  function metSalvar(level, cfg, soNestaAba) {
    const raw = metLer(), next = metSan(cfg);
    if (soNestaAba) { raw.aba = raw.aba || {}; raw.aba[level] = next; }
    else {
      raw.vis = next.vis; raw.ordem = next.ordem;
      if (raw.aba) { delete raw.aba[level]; if (!Object.keys(raw.aba).length) delete raw.aba; }
    }
    LS.set(K_MET, JSON.stringify(raw));
  }
  function metFmt(m, x, so) {
    if (so && m.dash) return '—';
    const v = x[m.k];
    if (m.fmt === 'money') return money(v);
    if (m.fmt === 'ratio') return ratio(v);
    if (m.fmt === 'pct') return pct(v);
    if (m.fmt === 'pctv') return v == null ? '' : pct(v);              // vazio quando não é vídeo
    if (m.fmt === 'n2') return v == null ? '—' : n2.format(v);
    return num(v);
  }
  function metPainel(level, cfg) {
    const soAba = metEhAba(level);
    const rot = { campanha: 'Campanhas', conjunto: 'Conjuntos', anuncio: 'Anúncios' }[level] || 'esta aba';
    const itens = cfg.ordem.map((k, i) => {
      const m = metBy(k); if (!m) return '';
      const on = cfg.vis.indexOf(k) >= 0;
      return `<div class="met-item" data-k="${m.k}">
        <label class="met-lab" data-met="vis" data-k="${m.k}"><input type="checkbox" ${on ? 'checked' : ''}>${esc(m.t)}</label>
        <span class="met-move">
          <button type="button" data-met="up" data-k="${m.k}" data-lv="${level}" ${i === 0 ? 'disabled' : ''} title="Subir" aria-label="Subir ${esc(m.t)}">▲</button>
          <button type="button" data-met="down" data-k="${m.k}" data-lv="${level}" ${i === cfg.ordem.length - 1 ? 'disabled' : ''} title="Descer" aria-label="Descer ${esc(m.t)}">▼</button>
        </span></div>`;
    }).join('');
    return `<div class="met-panel" id="metPanel" role="dialog" aria-label="Escolher métricas">
      <div class="met-head"><b>Métricas da tabela</b><button type="button" class="met-x" data-met="fechar" aria-label="Fechar">✕</button></div>
      <p class="met-hint">Marque o que aparece e use as setas para reordenar. Vale para Campanhas, Conjuntos e Anúncios, salvo se marcar “só nesta aba”.</p>
      <div class="met-list">${itens}</div>
      <label class="met-aba" data-met="aba" data-lv="${level}"><input type="checkbox" ${soAba ? 'checked' : ''}>Só nesta aba (${esc(rot)})</label>
      ${(() => { const f = fxLer(), inp = (k, v) => `<input type="number" inputmode="decimal" min="0" max="100" step="1" data-fx="${k}" value="${v}" aria-label="${k}">`;
        return `<div class="met-fx"><b>Cores de Gancho e Retenção</b>
          <p class="met-hint">Gancho = views de 3 s ÷ impressões · Retenção = ThruPlays ÷ views de 3 s. Vazio = anúncio sem vídeo.</p>
          <div class="met-fx-l"><span>Gancho</span><span class="vf-ruim">vermelho abaixo de</span>${inp('g_vm', f.g_vm)}%<span class="vf-bom">verde acima de</span>${inp('g_vd', f.g_vd)}%</div>
          <div class="met-fx-l"><span>Retenção</span><span class="vf-ruim">vermelho abaixo de</span>${inp('r_vm', f.r_vm)}%<span class="vf-bom">verde acima de</span>${inp('r_vd', f.r_vd)}%</div>
          <small class="muted">Entre os dois: amarelo. Padrão: Gancho 20–30%, Retenção 25–40%.</small></div>`; })()}
      <button type="button" class="btn ghost met-reset" data-met="padrao" data-lv="${level}">Restaurar padrão</button>
    </div>`;
  }
  function tabela(level, title, hint) {
    const r = rng(), f = flt(r); let rows = C.byLevel(f, level);
    rows.forEach(x => { if (x.id === '(sem origem)') x.__last = true; });
    const nTodos = rows.filter(x => x.id !== '(sem origem)').length;
    const soAt = soAtivasOn();
    if (soAt) rows = rows.filter(x => x.id === '(sem origem)' || ehAtivo(statusDe(level, x.id)));
    const nVis = rows.filter(x => x.id !== '(sem origem)').length;
    const tot = (C.sumRows ? C.sumRows(rows) : C.totals(f));
    const cfg = metCfg(level);
    const metCols = cfg.ordem.map(metBy).filter(m => m && cfg.vis.indexOf(m.k) >= 0);
    const cols = [{ k: 'nome', t: { campanha: 'Campanha', conjunto: 'Conjunto', anuncio: 'Anúncio' }[level] }].concat(metCols.map(m => ({ k: m.k, t: m.t, dica: m.dica })));
    const { rows: srt, st } = sortRows(level, rows, 'lucro');
    const sub = x => level === 'campanha' ? `ID ${esc(x.id)}` : level === 'conjunto' ? esc(x.camp) : esc(x.conj) + ' · ' + esc(x.camp);
    const tds = (x, so) => metCols.map(m => `<td class="${m.cls ? m.cls(x) : ''}">${metFmt(m, x, so)}</td>`).join('');
    const contaDe = {}; if (level === 'anuncio') (S.data.gasto || []).forEach(g => { if (g.ad_id && g.conta) contaDe[g.ad_id] = g.conta; });
    const criBtn = x => level === 'anuncio' && window.CRIA ? `<button type="button" class="cri-btn" data-cri="${esc(x.id)}" data-conta="${esc(contaDe[x.id] || '')}" data-nome="${esc(x.nome || '')}">🎬 Analisar criativo</button>` : '';
    const body = srt.map(x => {
      const so = x.id === '(sem origem)';
      const go = so ? 'Ver vendas →' : level === 'campanha' ? 'Ver conjuntos →' : level === 'conjunto' ? 'Ver anúncios →' : '';
      const nome = so ? 'Sem origem' : (x.nome || x.id);
      return `<tr class="${go ? 'click' : ''} ${so ? 'muted-row' : ''}" data-lv="${level}" data-id="${esc(x.id)}" data-camp="${esc(x.campId)}">
        <td class="nm" data-nome="${esc(nome)}" title="${esc(nome)}"><b>${so ? 'Sem origem' : esc(x.nome || x.id)}</b><small>${so ? 'vendas sem src (orgânico, link direto…)' : sub(x)}</small>${so || !window.GER ? '' : window.GER.ctrl(level, x)}${so ? '' : criBtn(x)}${go ? `<span class="go">${go}</span>` : ''}</td>
        ${tds(x, so)}</tr>`;
    }).join('');
    const totLbl = soAt ? 'Total (só ativas · ' + nVis + ' de ' + nTodos + ')' : 'Total';
    const foot = `<tr><td>${totLbl}</td>${tds(tot, false)}</tr>`;
    const best = rows.filter(x => x.id !== '(sem origem)' && x.gasto > 0);
    const bw = best.slice().sort((a, b) => b.lucro - a.lucro);
    const ins = best.length ? `<div class="insights">
      <div class="insight"><span>Melhor lucro</span><b class="pos">${money(bw[0].lucro)}</b><small>${esc(bw[0].nome)}</small></div>
      <div class="insight"><span>Pior resultado</span><b class="${cls(bw[bw.length - 1].lucro)}">${money(bw[bw.length - 1].lucro)}</b><small>${esc(bw[bw.length - 1].nome)}</small></div>
      <div class="insight"><span>No prejuízo</span><b>${bw.filter(x => x.lucro < 0).length} de ${bw.length}</b></div></div>` : '';
    const ico = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M5 4h3v16H5zM10.5 4h3v16h-3zM16 4h3v16h-3z" fill="currentColor"/></svg>';
    if (window.GER) window.GER.precisa();                    // status e orçamento do Meta (pausar/ativar e mudar orçamento)
    const atalho = level === 'campanha' ? '<a href="#/subir" class="sb-atalho">🚀 <b>Subir campanhas</b><span>crie várias campanhas iguais, só mudando o criativo</span><i>›</i></a>'
      : level === 'anuncio' ? '<a href="#/criativos" class="sb-atalho">🏆 <b>Ranking de criativos</b><span>quais criativos vendem mais, com miniatura e alerta de fadiga</span><i>›</i></a>' : '';
    const w = nmLargura(level);
    const estilo = w ? ' style="--nm-w:' + w + 'px"' : '';
    const avisoFiltro = soAt ? '<p class="so-ativas-aviso">Filtro <b>Só ativas</b> ligado · totais e insights só do que está visível (' + nVis + ' de ' + nTodos + ').</p>' : '';
    const swAt = '<label class="so-ativas"><input type="checkbox" id="soAtivas" data-so-ativas="1"' + (soAt ? ' checked' : '') + '><span>Só ativas</span></label>';
    return atalho + ins + `<div class="card tbl-card"><div class="tbl-head">
      <h3>${title}</h3><span class="hint">${hint}</span>
      ${swAt}
      <button type="button" class="met-btn ${S.metAberto ? 'on' : ''}" data-met="abrir" data-lv="${level}" aria-expanded="${S.metAberto ? 'true' : 'false'}" title="Métricas">${ico}<span>Métricas</span></button>
      ${S.metAberto ? metPainel(level, cfg) : ''}
    </div>${avisoFiltro}${window.GER ? window.GER.info() : ''}
      ${rows.length ? `<div class="tbl-wrap"><table data-lv="${level}"${estilo}><thead>${thead(level, cols, st)}</thead><tbody>${body}</tbody><tfoot>${foot}</tfoot></table></div>` : '<div class="empty">Sem dados neste período/filtro.</div>'}</div>`;
  }

  const STATUS = { APPROVED: ['Aprovada', 'ok'], COMPLETE: ['Concluída', 'ok'], REFUNDED: ['Reembolsada', 'bad'], CHARGEBACK: ['Chargeback', 'bad'], CANCELLED: ['Cancelada', 'gray'], PROTESTED: ['Em disputa', 'warn'], DELAYED: ['Atrasada', 'warn'] };
  const PAG = { PIX: 'Pix', CREDIT_CARD: 'Cartão', BOLETO: 'Boleto', PAYPAL: 'PayPal' };
  function pVendas() {
    const r = rng(), f = flt(r); let rows = f.vendas.slice();
    const all = rows.length, ap = rows.filter(v => v.valida === 1), es = rows.filter(v => v.valida === -1), so = rows.filter(v => v.valida === 1 && C.semOrigem(v));
    const flt2 = S.vendasFiltro;
    if (flt2 === 'aprovadas') rows = ap; else if (flt2 === 'estornos') rows = es; else if (flt2 === 'semorigem') rows = so;
    const cols = [{ k: 'aprovada_em', t: 'Data/hora' }, { k: 'produto', t: 'Produto', cls: 'l' }, { k: 'comissao', t: 'Você recebe' }, { k: 'status', t: 'Status' }, { k: 'origem', t: 'Origem e jornada do comprador', cls: 'l' }, { k: 'capi', t: 'Meta CAPI' }];
    rows.forEach(v => v.origem = v.ad_id ? v.campanha + v.conjunto + v.anuncio : '');
    const { rows: srt0, st } = sortRows('vendas', rows, 'aprovada_em');
    const srt = srt0.slice(0, S.vendasLimit);
    const comTot = ap.reduce((s, v) => s + v.comissao, 0), est = es.reduce((s, v) => s + v.comissao, 0);
    const body = srt.map(v => {
      const stt = STATUS[v.status] || [v.status, 'gray'];
      const jor = window.PEDIDOS && window.PEDIDOS.jornadaHtml && (v.jor || v.bumps || v.pais) ? window.PEDIDOS.jornadaHtml(v.jor, v.bumps, v.pais, { compacto: true }) : '';   // v1.11: jornada do comprador
      const orig = (v.ad_id || v.campaign_id ? `<b>${esc(v.anuncio || '—')}</b><small>${esc(v.campanha)} › ${esc(v.conjunto)}</small>` : '<span class="badge warn">sem origem</span>') + (v.bump_de ? '<small class="jor-bumpde">order bump do pedido ' + esc(v.bump_de) + '</small>' : '') + jor;
      const capi = v.capi === 'ok' ? '<span class="badge ok">enviado</span>' : v.capi ? `<span class="badge warn" title="${esc(v.capi)}">sem dados</span>` : '<span class="muted">—</span>';
      return `<tr class="${v.valida < 0 ? 'muted-row' : ''}"><td><b>${dm(v.dia)}</b> <span class="muted">${v.aprovada_em.slice(11)}</span><small class="muted" style="display:block;font-size:11.5px">${esc(v.transacao)}</small></td>
        <td class="nm l"><b>${esc(v.produto)}</b><small>${money(v.preco)} · ${esc(PAG[v.pagamento] || v.pagamento || '—')}</small></td><td class="${v.valida < 0 ? 'neg' : 'pos'}">${v.valida < 0 ? '−' : ''}${money(v.comissao)}</td>
        <td><span class="badge ${stt[1]}">${esc(stt[0])}</span></td><td class="nm l">${orig}</td><td>${capi}</td></tr>`;
    }).join('');
    const mais = rows.length > srt.length ? `<div style="padding:14px;text-align:center"><button class="btn" data-more="1">Mostrar mais (${rows.length - srt.length} restantes)</button></div>` : '';
    const chip = (k, t, n) => `<button data-vf="${k}" class="${flt2 === k ? 'on' : ''}">${t} · ${n}</button>`;
    return `<div class="insights">
      <div class="insight"><span>Vendas aprovadas</span><b>${ap.length}</b></div><div class="insight"><span>Receita</span><b class="pos">${money(comTot)}</b></div>
      <div class="insight"><span>Estornos</span><b class="${es.length ? 'neg' : ''}">${es.length} · ${money(est)}</b></div><div class="insight"><span>Sem origem</span><b>${so.length}</b></div></div>
      <div class="card tbl-card"><div class="tbl-head"><h3>Vendas</h3><span class="hint">estornos ficam na lista mas não entram na receita</span></div>
      <div class="filters-row">${chip('todas', 'Todas', all)}${chip('aprovadas', 'Aprovadas', ap.length)}${chip('estornos', 'Estornos', es.length)}${chip('semorigem', 'Sem origem', so.length)}</div>
      ${rows.length ? `<div class="tbl-wrap"><table><thead>${thead('vendas', cols, st)}</thead><tbody>${body}</tbody></table></div>${mais}` : '<div class="empty">Nenhuma venda neste filtro.</div>'}</div>`;
  }

  function pHorarios() {
    const r = rng(), f = flt(r); const hrs = C.byHour(f.vendas), wd = C.byWeekday(f.vendas);
    const bh = hrs.reduce((a, b) => b.vendas > a.vendas ? b : a, hrs[0]), bd = wd.reduce((a, b) => b.vendas > a.vendas ? b : a, wd[0]);
    const grid = Array.from({ length: 7 }, () => Array(24).fill(0)); let mx = 0;
    f.vendas.forEach(v => { if (v.valida !== 1) return; const d = C.dayToDate(v.dia).getUTCDay(), h = +v.aprovada_em.slice(11, 13); mx = Math.max(mx, ++grid[d][h]); });
    const heat = '<div class="heat"><div class="hrow hh"><span></span>' + Array.from({ length: 24 }, (_, h) => `<i>${h % 3 === 0 ? h : ''}</i>`).join('') + '</div>' +
      [1, 2, 3, 4, 5, 6, 0].map(d => `<div class="hrow"><span>${DOW[d]}</span>${grid[d].map((n, h) => `<i class="cell" title="${DOW[d]} ${h}h: ${n} venda(s)" style="background:${n ? `rgba(124,131,255,${.22 + .78 * n / mx})` : 'rgba(255,255,255,.035)'}">${n || ''}</i>`).join('')}</div>`).join('') + '</div>';
    return `<div class="insights"><div class="insight"><span>Melhor horário</span><b>${bh.vendas ? bh.hora + 'h · ' + bh.vendas + ' vendas' : '—'}</b></div>
      <div class="insight"><span>Melhor dia da semana</span><b>${bd.vendas ? DOW[bd.dow] + ' · ' + bd.vendas + ' vendas' : '—'}</b></div>
      <div class="insight"><span>Top 3 horários</span><b>${hrs.filter(x => x.vendas).sort((a, b) => b.vendas - a.vendas || b.comissao - a.comissao).slice(0, 3).map(x => x.hora + 'h').join(' · ') || '—'}</b><small>horário de Brasília</small></div></div>
      <div class="grid two eq"><div class="card"><h3>Horários que mais vendem <span class="sub">horário de Brasília</span></h3><div class="chart-wrap sm"><canvas id="chHora"></canvas></div></div>
      <div class="card"><h3>Vendas por dia da semana</h3><div class="chart-wrap sm"><canvas id="chSem"></canvas></div></div></div>
      <div class="card"><h3>Mapa de calor <span class="sub">vendas por dia × hora</span></h3><div class="tbl-wrap">${heat}</div></div>`;
  }
  function chHorarios() {
    const r = rng(), f = flt(r); const hrs = C.byHour(f.vendas), wd = C.byWeekday(f.vendas);
    const opt = lab => ({ responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false }, tooltip: Object.assign({}, tip, { callbacks: { label: c => ' ' + c.parsed.y + ' venda(s)', afterLabel: c => ' Comissão: ' + money(c.dataset.com[c.dataIndex]) } }) },
      scales: { x: { grid: { display: false }, ticks: { maxRotation: 0, autoSkip: true } }, y: { beginAtZero: true, ticks: { precision: 0 }, grid: { color: '#1a2238' } } } });
    chart('chHora', { type: 'bar', data: { labels: hrs.map(h => h.hora + 'h'), datasets: [{ data: hrs.map(h => h.vendas), com: hrs.map(h => h.comissao), backgroundColor: '#7c83ff', borderRadius: 4 }] }, options: Object.assign(opt(), { }) });
    const wo = [1, 2, 3, 4, 5, 6, 0];
    chart('chSem', { type: 'bar', data: { labels: wo.map(d => DOW[d]), datasets: [{ data: wo.map(d => wd[d].vendas), com: wo.map(d => wd[d].comissao), backgroundColor: '#2ee6a0', borderRadius: 6 }] }, options: opt() });
  }

  // ---------- render ----------
  const TITLES = { campanhas: ['Campanhas', 'clique numa linha para ver os conjuntos'], conjuntos: ['Conjuntos de anúncios', 'clique numa linha para ver os anúncios'], anuncios: ['Anúncios', 'quais criativos dão lucro'] };
  // celular: a página rola dentro de .main (a barra de baixo fica fora da área rolável e não "flutua" no iPhone)
  const rolador = () => (window.matchMedia && matchMedia('(max-width:860px)').matches ? $('.main') : null);
  const getY = () => { const el = rolador(); return el ? el.scrollTop : window.scrollY; };
  const setY = y => { const el = rolador(); if (el) el.scrollTop = y; else window.scrollTo(0, y); };
  function render(keepScroll) {
    const y = getY(); setCharts(); const v = $('#view');
    if (!S.data) { v.innerHTML = '<div class="loading">Carregando…</div>'; return; }
    let html = '';
    if (S.error) html += `<div class="card" style="border-color:rgba(255,93,115,.5)"><b class="neg">Não foi possível carregar os dados ao vivo.</b><div class="muted" style="margin-top:4px">${esc(S.error)} Mostrando dados de exemplo por enquanto. <a href="#" id="lnkCfg" style="color:var(--acc)">Abrir configuração</a></div></div>`;
    const R = S.route;
    html += R === 'ajustes' ? (window.CONTAS ? window.CONTAS.html() : '') : R === 'subir' ? (window.SUBIR ? window.SUBIR.html() : '') : R === 'automacao' ? (window.AUTO ? window.AUTO.html() : '') : R === 'criativos' ? (window.CRIATIVOS ? window.CRIATIVOS.html() : '') : R === 'ia' ? (window.IA ? window.IA.html() : '') : R === 'visao' ? pVisao() : R === 'atencao' ? pAtencao() : R === 'vendas' ? pVendas() : R === 'pedidos' ? (window.PEDIDOS ? window.PEDIDOS.html() : '') : R === 'paises' ? (window.PAISES ? window.PAISES.html() : '') : R === 'quebras' ? (window.QUEBRAS ? window.QUEBRAS.html() : '') : R === 'horarios' ? pHorarios() : tabela({ campanhas: 'campanha', conjuntos: 'conjunto', anuncios: 'anuncio' }[R], TITLES[R][0], TITLES[R][1]);
    v.innerHTML = html;
    if (R === 'visao') chVisao(); if (R === 'horarios') chHorarios();
    if (R === 'ia' && window.IA) window.IA.mount();
    if (R === 'ajustes' && window.CONTAS) window.CONTAS.mount();
    if (R === 'subir' && window.SUBIR) window.SUBIR.mount();
    if (R === 'automacao' && window.AUTO) window.AUTO.mount();
    if (R === 'criativos' && window.CRIATIVOS) window.CRIATIVOS.mount();
    if (R === 'pedidos' && window.PEDIDOS) window.PEDIDOS.mount();
    if (R === 'quebras' && window.QUEBRAS) window.QUEBRAS.mount();
    if (R === 'paises' && window.PAISES) window.PAISES.mount(); else if (window.PAISES && window.PAISES.parar) window.PAISES.parar();
    if (keepScroll) setY(y);
  }

  // ---------- eventos ----------
  function route() { const h = (location.hash || '#/visao').replace('#/', ''); S.route = ROUTES.some(r => r[0] === h) ? h : 'visao'; S.metAberto = false; setY(0); if (S.data) { chrome(); render(); } }
  window.addEventListener('hashchange', route);
  document.addEventListener('click', e => {
    const t = e.target;
    if (t.closest('[data-ger]')) return;                     // botões de pausar/orçamento (js/gerenciar.js): não abrem a linha
    const mb = t.closest('#moedaSeg button'); if (mb && MO) { MO.set(mb.dataset.moeda); if (S.data && S.mode === 'live') S.data = MO.aplicar(S.data); chrome(); if (S.data) render(true); document.dispatchEvent(new Event('rhm:moeda')); return; }
    const pb = t.closest('#presetSeg button'); if (pb) { ui.preset = pb.dataset.p; if (ui.preset === 'custom' && !ui.ini) { const r = C.range('7d', hoje()); ui.ini = r.ini; ui.fim = r.fim; } saveUi(); chrome(); render(true); return; }
    const ma = t.closest('[data-ma]');
    if (ma) {
      const camp = ma.dataset.camp, adset = ma.dataset.adset, nivel = ma.dataset.nivel;
      if (camp) ui.camp = camp; else ui.camp = '';
      ui.adset = (nivel !== 'campanha' && adset) ? adset : '';
      saveUi();
      location.hash = (nivel === 'anuncio' || nivel === 'conjunto') ? '#/anuncios' : '#/conjuntos';
      return;
    }
        const met = t.closest('[data-met]');
    if (met) {
      const ac = met.dataset.met, lv = met.dataset.lv || (document.querySelector('[data-met="abrir"]') && document.querySelector('[data-met="abrir"]').dataset.lv) || 'campanha';
      const cfg = metCfg(lv), soAba = metEhAba(lv);
      if (ac === 'abrir') { S.metAberto = !S.metAberto; render(true); return; }
      if (ac === 'fechar') { S.metAberto = false; render(true); return; }
      if (ac === 'vis' || ac === 'aba') return;            // checkbox: o 'change' é que vale (o clique no label ainda não virou a caixa)
      if (ac === 'up' || ac === 'down') {
        const k = met.dataset.k, i = cfg.ordem.indexOf(k), j = ac === 'up' ? i - 1 : i + 1;
        if (i < 0 || j < 0 || j >= cfg.ordem.length) return;
        const tmp = cfg.ordem[i]; cfg.ordem[i] = cfg.ordem[j]; cfg.ordem[j] = tmp;
        metSalvar(lv, cfg, soAba); render(true); return;
      }
      if (ac === 'padrao') { metSalvar(lv, { vis: METRICAS_PADRAO.slice(), ordem: MET_ALL.slice() }, soAba); render(true); return; }
    }
    if (S.metAberto && !t.closest('.met-panel') && !t.closest('[data-met="abrir"]')) { S.metAberto = false; render(true); }
    const xb = t.closest('#chips button'); if (xb) { if (xb.dataset.x === 'camp') { ui.camp = ''; ui.adset = ''; } else ui.adset = ''; saveUi(); chrome(); render(true); return; }
    if (t.closest('.col-pux')) return;
    const th = t.closest('th[data-sk]'); if (th) { const k = th.dataset.sk, c = th.dataset.c, cur = S.sort[k]; S.sort[k] = cur && cur.col === c ? { col: c, dir: -cur.dir } : { col: c, dir: c === 'nome' || c === 'produto' || c === 'origem' ? 1 : -1 }; render(true); return; }
    const tr = t.closest('tr.click'); if (tr) {
      const lv = tr.dataset.lv, id = tr.dataset.id;
      if (id === '(sem origem)') { ui.camp = 'none'; ui.adset = ''; location.hash = '#/vendas'; }
      else if (lv === 'campanha') { ui.camp = id; ui.adset = ''; location.hash = '#/conjuntos'; }
      else if (lv === 'conjunto') { ui.camp = tr.dataset.camp; ui.adset = id; location.hash = '#/anuncios'; }
      saveUi(); chrome(); if (S.data) render(); return;
    }
    const vf = t.closest('[data-vf]'); if (vf) { S.vendasFiltro = vf.dataset.vf; S.vendasLimit = 40; render(true); return; }
    if (t.closest('[data-more]')) { S.vendasLimit += 60; render(true); return; }
    if (t.id === 'lnkCfg') { e.preventDefault(); openCfg(); }
  });
  document.addEventListener('change', e => {
    const met = e.target.closest('[data-met]'); if (!met) return;
    const ac = met.dataset.met, lv = met.dataset.lv || (document.querySelector('[data-met="abrir"]') && document.querySelector('[data-met="abrir"]').dataset.lv) || 'campanha';
    const cfg = metCfg(lv), soAba = metEhAba(lv);
    if (ac === 'vis') {
      const k = met.dataset.k, box = e.target, on = !!box.checked, vis = cfg.vis.filter(x => x !== k);
      if (on) vis.push(k);
      if (!vis.length) { box.checked = true; return; }
      cfg.vis = vis; metSalvar(lv, cfg, soAba); render(true); return;
    }
    if (ac === 'aba') { metSalvar(lv, cfg, !!e.target.checked); render(true); }
  });
  document.addEventListener('change', e => {
    const fx = e.target && e.target.dataset && e.target.dataset.fx; if (!fx) return;
    const o = fxLer(), v = Number(String(e.target.value).replace(',', '.'));
    if (isFinite(v) && v >= 0 && v <= 100) { o[fx] = v; LS.set(K_FX, JSON.stringify(o)); }
    render(true);
  });
  document.addEventListener('change', e => {
    if (e.target && e.target.id === 'soAtivas') { LS.set('rhm_so_ativas', e.target.checked ? '1' : '0'); if (S.data) render(true); }
  });
  $('#campSel').addEventListener('change', e => { ui.camp = e.target.value; ui.adset = ''; saveUi(); chrome(); render(true); });
  ['#dIni', '#dFim'].forEach(s => $(s).addEventListener('change', () => { if ($('#dIni').value && $('#dFim').value) { ui.ini = $('#dIni').value; ui.fim = $('#dFim').value; ui.preset = 'custom'; saveUi(); chrome(); render(true); } }));
  $('#btnRefresh').addEventListener('click', () => atualizarAgora());

  // configuração / modo ao vivo
  const dlg = $('#dlg'); const msg = (t, ok) => { const m = $('#dlgMsg'); m.hidden = !t; m.textContent = t || ''; m.className = 'dlg-msg' + (ok ? ' ok' : ''); };
  function openCfg() { $('#inEndpoint').value = endpoint(); $('#inKey').value = LS.get(K_KEY); msg(''); if (dlg.showModal) dlg.showModal(); else dlg.setAttribute('open', ''); document.dispatchEvent(new Event('rhm:dialog')); }
  function closeCfg() { if (dlg.close) dlg.close(); else dlg.removeAttribute('open'); }
  ['#btnConfig', '#btnConfigM'].forEach(s => $(s).addEventListener('click', openCfg));
  $('#dlgCancel').addEventListener('click', closeCfg);
  $('#lnkAjustes').addEventListener('click', e => { e.preventDefault(); closeCfg(); location.hash = '#/ajustes'; });
  $('#lnkSubir').addEventListener('click', e => { e.preventDefault(); closeCfg(); location.hash = '#/subir'; });
  ['#lnkAuto', '#lnkCriativos'].forEach(s => { const el = $(s); if (el) el.addEventListener('click', e => { e.preventDefault(); closeCfg(); location.hash = el.getAttribute('href'); }); });
  $('#dlgDemo').addEventListener('click', () => { LS.del(K_END); LS.del(K_KEY); closeCfg(); carregar(); });
  $('#dlgConnect').addEventListener('click', async () => {
    const ep = $('#inEndpoint').value.trim() || CFG.endpoint || '', key = $('#inKey').value.trim();
    if (!/^https:\/\/script\.google(usercontent)?\.com\/.+/.test(ep)) return msg('Cole a URL do App da Web (começa com https://script.google.com/ e termina em /exec).');
    if (!key) return msg('Cole a DASHBOARD_KEY.');
    msg('Testando conexão…', true);
    try { await loadLive(ep, key); } catch (e) { return msg(erroTexto(e.message)); }
    LS.set(K_END, ep); LS.set(K_KEY, key); msg('Conectado!', true); setTimeout(() => { closeCfg(); carregar(); }, 500);
  });

  // ponte para js/pwa.js
  window.RHM = { data: () => S.data, endpoint, key: () => LS.get(K_KEY), cfg: CFG, route: () => S.route, render: () => { if (S.data) render(true); },
    periodo: () => rng(), filtrado: (extra) => flt(rng(), extra), filtrar: (r, extra) => flt(r, extra), hoje: () => hoje(), live: () => isLive(),
    setY, getY, moeda: () => (MO ? MO.cod() : 'BRL'), money: v => money(v), quando: iso => quandoSp(iso), ui: () => ({ camp: ui.camp, adset: ui.adset }),
    post: (action, extra) => postAcao(action, extra), erroTexto: m => erroTexto(m), vidCls: (t, v) => vidCls(t, v) };

  // altura real da tela no iPhone (a barra de baixo fica presa no fim, mesmo depois do teclado / de voltar ao app)
  function ajustarAltura() {
    const h = window.innerHeight || document.documentElement.clientHeight;
    if (h) document.documentElement.style.setProperty('--app-h', h + 'px');
    if (rolador() && (window.scrollY || document.documentElement.scrollTop)) window.scrollTo(0, 0);   // iOS às vezes deixa a página "deslocada"
  }
  ajustarAltura();
  ['resize', 'orientationchange', 'pageshow', 'focusout'].forEach(ev => window.addEventListener(ev, () => setTimeout(ajustarAltura, 60)));
  if (window.visualViewport) window.visualViewport.addEventListener('resize', () => setTimeout(ajustarAltura, 60));
  document.addEventListener('visibilitychange', () => { if (!document.hidden) setTimeout(ajustarAltura, 60); });


  // puxador da coluna do nome + toque-e-segurar para ver o nome completo
  (function puxadorNome() {
    let drag = null, hold = null;
    function dica(mostrar, x, y, txt) {
      let el = document.getElementById('nomeDica');
      if (!el) { el = document.createElement('div'); el.id = 'nomeDica'; el.className = 'nome-dica'; document.body.appendChild(el); }
      if (!mostrar) { el.hidden = true; return; }
      el.hidden = false; el.textContent = txt || '';
      const w = el.offsetWidth || 200, h = el.offsetHeight || 40;
      el.style.left = Math.max(8, Math.min((x || 0) - w / 2, innerWidth - w - 8)) + 'px';
      el.style.top = Math.max(8, (y || 0) - h - 14) + 'px';
    }
    document.addEventListener('pointerdown', ev => {
      const pux = ev.target.closest && ev.target.closest('.col-pux');
      if (pux) {
        ev.preventDefault(); ev.stopPropagation();
        const lv = pux.dataset.pux, tbl = pux.closest('table');
        const start = ev.clientX, w0 = (tbl && parseFloat(getComputedStyle(tbl).getPropertyValue('--nm-w'))) || nmLargura(lv) || (innerWidth < 860 ? 160 : 220);
        drag = { lv, tbl, start, w0 };
        pux.classList.add('arrastando');
        document.body.classList.add('puxando-col');
        try { pux.setPointerCapture(ev.pointerId); } catch (e) { /* ok */ }
        return;
      }
      const cel = ev.target.closest && ev.target.closest('td.nm');
      if (cel && !ev.target.closest('.col-pux')) {
        const nome = cel.getAttribute('data-nome') || (cel.querySelector('b') && cel.querySelector('b').textContent) || '';
        hold = { t: setTimeout(() => { hold.ok = true; dica(true, ev.clientX, ev.clientY, nome); }, 450), x: ev.clientX, y: ev.clientY };
      }
    });
    document.addEventListener('pointermove', ev => {
      if (drag) {
        ev.preventDefault();
        const w = Math.max(120, Math.min(560, drag.w0 + (ev.clientX - drag.start)));
        drag.w = w;
        if (drag.tbl) drag.tbl.style.setProperty('--nm-w', w + 'px');
        return;
      }
      if (hold && (Math.abs(ev.clientX - hold.x) > 10 || Math.abs(ev.clientY - hold.y) > 10)) {
        clearTimeout(hold.t); if (hold.ok) dica(false); hold = null;
      }
    });
    function solta(ev) {
      if (drag) {
        const w = drag.w || drag.w0;
        LS.set('rhm_nm_w_' + drag.lv, String(Math.round(w)));
        const pux = ev && ev.target && ev.target.closest && ev.target.closest('.col-pux');
        if (pux) pux.classList.remove('arrastando');
        document.body.classList.remove('puxando-col');
        drag = null;
      }
      if (hold) { clearTimeout(hold.t); if (hold.ok) setTimeout(() => dica(false), 1200); hold = null; }
    }
    document.addEventListener('pointerup', solta);
    document.addEventListener('pointercancel', solta);
  })();

  // início: 1) último painel salvo na hora  2) uma requisição só ao servidor, por trás
  chartDefaults(); route();
  carregar(); abrirDoSalvo().catch(() => false);
  if (CFG.atualizarACadaMin > 0) setInterval(() => { if (isLive() && !document.hidden && S.route !== 'subir' && S.route !== 'automacao') carregar(true); }, CFG.atualizarACadaMin * 60000);
})();
