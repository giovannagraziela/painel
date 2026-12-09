/* Aba Pedidos: todos os status da Hotmart + dados do comprador.
 * A lista completa (nome, e-mail, telefone) só fica na memória enquanto a chave estiver salva;
 * não vai para o cache do painel no aparelho. */
(function (root) {
  'use strict';
  const LS = { get: k => { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} } };
  const K_MSG = 'rhm_wa_msg';
  const MSG_PADRAO = 'Oi, {nome}! Vi que seu pedido do {produto} ficou pendente. Se quiser, posso te ajudar a concluir o pagamento.';
  const GRUPOS = {
    pago: 'Pago / aprovado', aguardando: 'Aguardando pagamento', boleto: 'Boleto / PIX impresso',
    recusado: 'Recusado / cancelado', reembolsado: 'Reembolsado', chargeback: 'Chargeback',
    abandono: 'Carrinho abandonado', outro: 'Outro'
  };
  const CLS = { pago: 'ok', aguardando: 'warn', boleto: 'warn', recusado: 'gray', reembolsado: 'bad', chargeback: 'bad', abandono: 'gray', outro: 'gray' };
  const FILTROS = [
    { k: 'todos', t: 'Todos' }, { k: 'nao_pagos', t: 'Não pagos' }, { k: 'pago', t: 'Pagos' },
    { k: 'boleto', t: 'Boleto / PIX' }, { k: 'recusado', t: 'Recusados' }, { k: 'reembolsado', t: 'Reembolsos' },
    { k: 'chargeback', t: 'Chargeback' }, { k: 'abandono', t: 'Abandono' }
  ];
  const PERIODOS = [{ k: 7, t: '7 dias' }, { k: 14, t: '14 dias' }, { k: 30, t: '30 dias' }, { k: 90, t: '90 dias' }];

  const st = { lista: null, erro: '', carregando: false, filtro: 'nao_pagos', dias: 30, busca: '', sync: false };

  function normalizarTel(t) {
    let d = String(t || '').replace(/\D/g, '');
    if (!d) return '';
    if (d.slice(0, 2) === '00') d = d.slice(2);
    if (d.length >= 12 && d.slice(0, 2) === '55') return d;
    if (d.length === 10 || d.length === 11) return '55' + d;
    if (d.length >= 12) return d;
    return '';
  }
  function mensagemDe(p, tpl) {
    const msg = (tpl == null || tpl === '') ? (LS.get(K_MSG) || MSG_PADRAO) : tpl;
    const link = p && (p.link_pagamento || p.pix_copia) || '';
    return msg.replace(/\{nome\}/gi, (p && p.nome) ? String(p.nome).split(' ')[0] : '')
      .replace(/\{produto\}/gi, (p && p.produto) || 'seu produto')
      .replace(/\{link\}/gi, link)
      .replace(/\s+/g, ' ').trim();
  }
  function waLink(p, tpl) {
    const tel = normalizarTel(p && p.telefone);
    if (!tel) return '';
    return 'https://wa.me/' + tel + '?text=' + encodeURIComponent(mensagemDe(p, tpl));
  }
  function ehNaoPago(p) { return p.grupo === 'aguardando' || p.grupo === 'boleto'; }
  function filtrar(lista, opt) {
    opt = opt || {};
    const dias = Number(opt.dias) || 0;
    const corte = dias ? Date.now() - dias * 864e5 : 0;
    const q = String(opt.busca || '').trim().toLowerCase();
    const f = opt.filtro || 'todos';
    return (lista || []).filter(p => {
      if (dias) {
        const em = String(p.pedido_em || p.aprovada_em || '');
        const t = Date.parse(em.replace(' ', 'T'));
        if (isFinite(t) && t < corte) return false;
      }
      if (f === 'nao_pagos' && !ehNaoPago(p)) return false;
      if (f !== 'todos' && f !== 'nao_pagos' && p.grupo !== f) return false;
      if (q) {
        const blob = ((p.nome || '') + ' ' + (p.email || '') + ' ' + (p.transacao || '') + ' ' + (p.produto || '')).toLowerCase();
        if (blob.indexOf(q) < 0) return false;
      }
      return true;
    });
  }
  function money(v, moeda) {
    const n = Number(v) || 0, m = (moeda || 'BRL').toUpperCase();
    try { return n.toLocaleString('pt-BR', { style: 'currency', currency: m === 'USD' ? 'USD' : m === 'EUR' ? 'EUR' : 'BRL' }); }
    catch (e) { return (m === 'USD' ? 'US$ ' : 'R$ ') + n.toFixed(2).replace('.', ','); }
  }
  function dataCurta(s) {
    if (!s) return '—';
    const m = String(s).match(/(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/);
    return m ? m[3] + '/' + m[2] + ' ' + m[4] + ':' + m[5] : s;
  }
  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }

  function demoLista() {
    const agora = Date.now();
    const dt = ms => {
      const d = new Date(agora - ms);
      const p = n => String(n).padStart(2, '0');
      return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
    };
    return [
      { transacao: 'HP123000001', status: 'WAITING_PAYMENT', grupo: 'aguardando', rotulo: 'Aguardando pagamento', pedido_em: dt(2 * 3600e3), aprovada_em: '', produto: 'Método Acelerado', preco: 197, moeda: 'BRL', pagamento: 'PIX', parcelas: 1, nome: 'Ana Souza', email: 'ana.souza@exemplo.com', telefone: '11987654321', src: 'campanha-pix', campaign_id: '1202', campanha: 'Lancto pix', ad_id: '', anuncio: '', click_id: 'abcdefghij', link_pagamento: 'https://pay.hotmart.com/exemplo-pix', pix_copia: '00020126EXEMPLOPIXCOPIA', evento: '' },
      { transacao: 'HP123000002', status: 'PRINTED_BILLET', grupo: 'boleto', rotulo: 'Boleto / PIX impresso', pedido_em: dt(26 * 3600e3), aprovada_em: '', produto: 'Método Acelerado', preco: 197, moeda: 'BRL', pagamento: 'BILLET', parcelas: 1, nome: 'Bruno Lima', email: 'bruno.lima@exemplo.com', telefone: '21988887777', src: 'stories', campaign_id: '', campanha: '', ad_id: '', anuncio: '', click_id: '', link_pagamento: 'https://boleto.hotmart.com/exemplo', pix_copia: '', evento: 'PURCHASE_BILLET_PRINTED' },
      { transacao: 'HP123000003', status: 'WAITING_PAYMENT', grupo: 'aguardando', rotulo: 'Aguardando pagamento', pedido_em: dt(5 * 3600e3), aprovada_em: '', produto: 'Mentoria VIP', preco: 997, moeda: 'BRL', pagamento: 'CREDIT_CARD', parcelas: 12, nome: 'Carla Dias', email: 'carla.dias@exemplo.com', telefone: '', src: '', campaign_id: '', campanha: '', ad_id: '', anuncio: '', click_id: '', link_pagamento: '', pix_copia: '', evento: '' },
      { transacao: 'HP123000004', status: 'APPROVED', grupo: 'pago', rotulo: 'Pago / aprovado', pedido_em: dt(8 * 3600e3), aprovada_em: dt(7.5 * 3600e3), produto: 'Método Acelerado', preco: 197, moeda: 'BRL', pagamento: 'PIX', parcelas: 1, nome: 'Diego Alves', email: 'diego.alves@exemplo.com', telefone: '31991112222', src: 'feed', campaign_id: '1202', campanha: 'Lancto pix', ad_id: '1209', anuncio: 'Criativo A', click_id: 'klmnopqrst', link_pagamento: '', pix_copia: '', evento: '', pais: 'BR', bumps: 1, jornada: { a: 5, d: 3, s: [['Vídeo 05 — Árvore de feltro', 1], ['Imagem 03 — Kit completo', 2], ['direto', 1], ['Criativo A', 1]] } },
      { transacao: 'HP123000014', status: 'APPROVED', grupo: 'pago', rotulo: 'Pago / aprovado', pedido_em: dt(8 * 3600e3), aprovada_em: dt(7.5 * 3600e3), produto: 'Moldes extras (order bump)', preco: 27, moeda: 'BRL', pagamento: 'PIX', parcelas: 1, nome: 'Diego Alves', email: 'diego.alves@exemplo.com', telefone: '31991112222', src: 'feed', campaign_id: '1202', campanha: 'Lancto pix', ad_id: '1209', anuncio: 'Criativo A', click_id: 'klmnopqrst', link_pagamento: '', pix_copia: '', evento: '', pais: 'BR', bump_de: 'HP123000004' },
      { transacao: 'HP123000005', status: 'CANCELLED', grupo: 'recusado', rotulo: 'Cancelado', pedido_em: dt(3 * 864e5), aprovada_em: '', produto: 'Método Acelerado', preco: 197, moeda: 'BRL', pagamento: 'CREDIT_CARD', parcelas: 3, nome: 'Elisa Martins', email: 'elisa.m@exemplo.com', telefone: '41981234567', src: '', campaign_id: '', campanha: '', ad_id: '', anuncio: '', click_id: '', link_pagamento: '', pix_copia: '', evento: 'PURCHASE_CANCELED' },
      { transacao: 'HP123000006', status: 'REFUNDED', grupo: 'reembolsado', rotulo: 'Reembolsado', pedido_em: dt(10 * 864e5), aprovada_em: dt(10 * 864e5 - 3600e3), produto: 'Mentoria VIP', preco: 997, moeda: 'BRL', pagamento: 'CREDIT_CARD', parcelas: 12, nome: 'Fábio Costa', email: 'fabio.costa@exemplo.com', telefone: '51999990000', src: 'remarketing', campaign_id: '', campanha: '', ad_id: '', anuncio: '', click_id: '', link_pagamento: '', pix_copia: '', evento: '' },
      { transacao: 'HP123000007', status: 'CHARGEBACK', grupo: 'chargeback', rotulo: 'Chargeback', pedido_em: dt(20 * 864e5), aprovada_em: dt(20 * 864e5 - 7200e3), produto: 'Método Acelerado', preco: 197, moeda: 'BRL', pagamento: 'CREDIT_CARD', parcelas: 1, nome: 'Gisele Rocha', email: 'gisele.r@exemplo.com', telefone: '61977776666', src: '', campaign_id: '', campanha: '', ad_id: '', anuncio: '', click_id: '', link_pagamento: '', pix_copia: '', evento: '' },
      { transacao: 'AB-exemplo', status: 'ABANDONED', grupo: 'abandono', rotulo: 'Carrinho abandonado', pedido_em: dt(4 * 3600e3), aprovada_em: '', produto: 'Método Acelerado', preco: 197, moeda: 'BRL', pagamento: '', parcelas: 0, nome: 'Hugo Nunes', email: 'hugo.nunes@exemplo.com', telefone: '71988554433', src: '', campaign_id: '', campanha: '', ad_id: '', anuncio: '', click_id: '', link_pagamento: 'https://pay.hotmart.com/exemplo-checkout', pix_copia: '', evento: 'PURCHASE_OUT_OF_SHOPPING_CART' }
    ];
  }

  function live() { return !!(root.RHM && root.RHM.live && root.RHM.live()); }
  function limparMemoria() { st.lista = null; st.erro = ''; }

  async function carregar(forcar) {
    if (!live()) { st.lista = demoLista(); st.erro = ''; return st.lista; }
    if (st.lista && !forcar) return st.lista;
    st.carregando = true;
    try {
      const ep = root.RHM.endpoint(), key = root.RHM.key();
      const u = ep + (ep.indexOf('?') >= 0 ? '&' : '?') + 'action=pedidos&days=' + encodeURIComponent(st.dias) + '&key=' + encodeURIComponent(key);
      const r = await fetch(u, { cache: 'no-store' });
      const j = await r.json();
      if (!j || j.ok === false) {
        if (j && j.erro === 'chave') { limparMemoria(); st.erro = 'chave'; }
        else st.erro = (j && (j.erro || j.mensagem)) || 'falha';
        st.lista = st.lista || [];
      } else {
        st.lista = j.pedidos || [];
        st.erro = '';
        st.webhook = j.webhook;
        st.abandono = j.abandono;
      }
    } catch (e) { st.erro = 'rede'; st.lista = st.lista || []; }
    st.carregando = false;
    return st.lista;
  }

  function html() {
    if (st.carregando && !st.lista) {
      return '<div class="card pd-card"><h3>Pedidos</h3><p class="muted">Carregando os pedidos…</p></div>';
    }
    const lista = st.lista || (live() ? [] : demoLista());
    if (!st.lista && !live()) st.lista = lista;
    const vis = filtrar(lista, { filtro: st.filtro, dias: st.dias, busca: st.busca });
    const nao = lista.filter(ehNaoPago).length;
    const chips = FILTROS.map(f => {
      const n = f.k === 'todos' ? lista.length : f.k === 'nao_pagos' ? nao : lista.filter(p => p.grupo === f.k).length;
      const on = st.filtro === f.k ? ' on' : '';
      const dest = f.k === 'nao_pagos' ? ' dest' : '';
      return '<button type="button" class="pd-chip' + on + dest + '" data-pd="filtro" data-k="' + f.k + '">' + esc(f.t) + (n ? ' <b>' + n + '</b>' : '') + '</button>';
    }).join('');
    const pers = PERIODOS.map(p => '<button type="button" class="pd-chip' + (st.dias === p.k ? ' on' : '') + '" data-pd="dias" data-k="' + p.k + '">' + p.t + '</button>').join('');
    const linhas = vis.map(itemMarkup).join('');
    const aviso = st.erro === 'rede' ? '<p class="muted">Não consegui atualizar agora. Mostrando o que já estava carregado, se houver.</p>'
      : st.erro === 'chave' ? '<p class="muted">A chave do painel não conferiu. Reconecte em Ajustes.</p>'
      : '';
    const demo = live() ? '' : '<p class="pd-demo">⚠ Dados de exemplo — no modo ao vivo vêm da sua planilha (aba Pedidos), atualizada a cada 5 min.</p>';
    const wh = st.webhook && st.webhook.configurado ? '' : (live() ? '<p class="muted pd-wh">Carrinho abandonado e o link do boleto/PIX só entram se a Hotmart enviar o webhook para o mesmo endereço do app. Veja o passo a passo no documento da versão.</p>' : '');
    const msg = LS.get(K_MSG) || MSG_PADRAO;
    return '<div class="pd-page">' +
      '<div class="card pd-card"><div class="pd-head"><h3>Pedidos</h3>' +
      '<button type="button" class="btn ghost" data-pd="sync" ' + (st.sync ? 'disabled' : '') + '>⟳ Atualizar</button></div>' +
      demo + aviso + wh +
      '<div class="pd-filtros" role="tablist">' + chips + '</div>' +
      '<div class="pd-periodo">' + pers + '</div>' +
      '<input type="search" id="pdBusca" class="pd-busca" placeholder="Buscar por nome, e-mail ou transação…" value="' + esc(st.busca) + '" autocomplete="off">' +
      '<details class="pd-msg"><summary>Mensagem do WhatsApp</summary>' +
      '<textarea id="pdMsg" rows="3">' + esc(msg) + '</textarea>' +
      '<p class="muted">Use {nome}, {produto} e {link}. O telefone é normalizado para o Brasil (+55).</p></details>' +
      '</div>' +
      (vis.length ? '<div class="pd-lista">' + linhas + '</div>' : '<div class="card empty">Nenhum pedido neste filtro.</div>') +
      '<p class="muted pd-foot">Mostrando ' + vis.length + ' de ' + lista.length + ' pedido(s) no período. Dados do comprador ficam só nesta tela (não são guardados no aparelho).</p>' +
      '</div>';
  }

  function toast(t) {
    let el = document.getElementById('pdToast');
    if (!el) { el = document.createElement('div'); el.id = 'pdToast'; el.className = 'toast'; document.body.appendChild(el); }
    el.hidden = false; el.textContent = t;
    clearTimeout(toast._t); toast._t = setTimeout(() => { el.hidden = true; }, 1800);
  }
  function copiar(txt) {
    const done = () => toast('Copiado');
    if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(txt).then(done).catch(() => fallback(txt));
    return fallback(txt);
    function fallback(s) {
      const ta = document.createElement('textarea'); ta.value = s; document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); done(); } catch (e) { toast('Não consegui copiar'); }
      ta.remove();
    }
  }

  // ---------- v1.11: jornada do comprador (anúncios vistos antes da compra) ----------
  function bandeira(iso) { iso = String(iso || '').toUpperCase(); return /^[A-Z]{2}$/.test(iso) ? String.fromCodePoint(127397 + iso.charCodeAt(0), 127397 + iso.charCodeAt(1)) : ''; }
  let nomesPais = null;
  function nomePais(iso) {
    iso = String(iso || '').toUpperCase(); if (!iso) return 'Não identificado';
    try { nomesPais = nomesPais || new Intl.DisplayNames(['pt-BR'], { type: 'region' }); return nomesPais.of(iso) || iso; } catch (e) { return iso; }
  }
  const curto = (t, n) => { t = String(t || ''); return t.length > n ? t.slice(0, n - 1) + '…' : t; };
  /** j = { a: acessos, d: dias até a compra, s: [[anúncio, vezes seguidas], ...] }; bumps = nº de order bumps pagos junto */
  function jornadaHtml(j, bumps, pais, opt) {
    opt = opt || {};
    const bump = bumps > 0 ? '<span class="jor-bump">+' + bumps + ' order bump</span>' : '';
    const flag = pais ? '<span class="jor-pais" title="' + esc(nomePais(pais)) + '">' + bandeira(pais) + ' ' + esc(opt.compacto ? pais : nomePais(pais)) + '</span>' : '';
    if (!j || !j.s || !j.s.length) return opt.semJornada ? '<div class="pd-jor vazio"><span class="muted">Jornada: sem visitas registradas (venda anterior ao script novo da página)</span>' + (bump || flag ? '<div class="jor-meta">' + bump + flag + '</div>' : '') + '</div>' : (bump || flag ? '<div class="pd-jor"><div class="jor-meta">' + bump + flag + '</div></div>' : '');
    const seq = j.s.map(x => x[0] === '…' ? '<span class="jor-ad mais">…</span>' : '<span class="jor-ad' + (x[0] === 'direto' ? ' dir' : '') + '" title="' + esc(x[0]) + '">' + esc(curto(x[0] === 'direto' ? 'acesso direto' : x[0], opt.compacto ? 20 : 32)) + (x[1] > 1 ? ' <b>×' + x[1] + '</b>' : '') + '</span>').join('<i class="jor-seta">→</i>');
    const dias = j.d == null ? '' : '<span>' + (j.d === 0 ? 'comprou no mesmo dia' : j.d + (j.d === 1 ? ' dia' : ' dias') + ' até a compra') + '</span>';
    return '<div class="pd-jor"><div class="jor-seq">' + seq + '</div><div class="jor-meta"><span>' + j.a + (j.a === 1 ? ' acesso' : ' acessos') + '</span>' + dias + bump + flag + '</div></div>';
  }
  function itemMarkup(p) {
    const acoes = ehNaoPago(p) ? (
      (waLink(p) ? '<a class="btn pd-wa" href="' + esc(waLink(p)) + '" target="_blank" rel="noopener" data-pd="wa">WhatsApp</a>' : '<span class="muted pd-sem-tel" title="A Hotmart não trouxe o telefone deste comprador">sem telefone</span>') +
      (p.email ? '<button type="button" class="btn ghost pd-cp" data-pd="email" data-v="' + esc(p.email) + '">Copiar e-mail</button>' : '') +
      (p.link_pagamento ? '<button type="button" class="btn ghost pd-cp" data-pd="link" data-v="' + esc(p.link_pagamento) + '">Copiar link</button>' : (p.pix_copia ? '<button type="button" class="btn ghost pd-cp" data-pd="pix" data-v="' + esc(p.pix_copia) + '">Copiar PIX</button>' : ''))
    ) : '';
    const origem = p.campanha || p.src ? '<small>' + esc(p.campanha || p.src) + (p.anuncio ? ' › ' + esc(p.anuncio) : '') + '</small>' : '<small class="muted">sem campanha</small>';
    const pag = (p.pagamento || '—') + (p.parcelas > 1 ? ' · ' + p.parcelas + 'x' : '');
    const bumpDe = p.bump_de ? '<small class="jor-bumpde">order bump do pedido ' + esc(p.bump_de) + '</small>' : '';
    return '<article class="pd-item grupo-' + esc(p.grupo) + '">' +
      '<div class="pd-top"><span class="badge ' + (CLS[p.grupo] || 'gray') + '">' + esc(p.rotulo || p.status) + '</span>' +
      '<b class="pd-valor">' + money(p.preco, p.moeda) + '</b></div>' +
      '<div class="pd-quem"><b>' + esc(p.nome || '—') + '</b><span>' + esc(p.email || 'sem e-mail') + (p.telefone ? ' · ' + esc(p.telefone) : '') + '</span></div>' +
      '<div class="pd-meta"><span>' + esc(p.produto || '—') + '</span><span>' + esc(pag) + '</span><span>' + dataCurta(p.pedido_em) + '</span></div>' +
      '<div class="pd-tr">' + esc(p.transacao || '') + origem + bumpDe + '</div>' +
      (p.bump_de ? '' : jornadaHtml(p.jornada, p.bumps, p.pais, { semJornada: p.grupo === 'pago' })) +
      (acoes ? '<div class="pd-acoes">' + acoes + '</div>' : '') +
      '</article>';
  }
  function listaMarkup(lista, vis) {
    if (!vis.length) return '<div class="card empty">Nenhum pedido neste filtro.</div>';
    return '<div class="pd-lista">' + vis.map(itemMarkup).join('') + '</div>';
  }
  function pintarLista() {
    const page = document.querySelector('.pd-page'); if (!page) return;
    const lista = st.lista || (live() ? [] : demoLista());
    const vis = filtrar(lista, { filtro: st.filtro, dias: st.dias, busca: st.busca });
    const velho = page.querySelector('.pd-lista') || page.querySelector('.empty');
    const novo = document.createElement('div');
    novo.innerHTML = listaMarkup(lista, vis);
    const el = novo.firstElementChild;
    if (velho && el) velho.replaceWith(el);
    const foot = page.querySelector('.pd-foot');
    if (foot) foot.textContent = 'Mostrando ' + vis.length + ' de ' + lista.length + ' pedido(s) no período. Dados do comprador ficam só nesta tela (não são guardados no aparelho).';
  }
  function mount() {
    const v = document.getElementById('view'); if (!v) return;
    if (!v._pdClick) {
      v.addEventListener('click', ev => {
        const t = ev.target.closest('[data-pd]'); if (!t || !document.getElementById('view').contains(t)) return;
        const a = t.dataset.pd;
        if (a === 'filtro') { st.filtro = t.dataset.k; if (root.RHM && root.RHM.render) root.RHM.render(); return; }
        if (a === 'dias') { st.dias = Number(t.dataset.k); if (live()) { st.lista = null; carregar(true).then(() => root.RHM && root.RHM.render && root.RHM.render()); } if (root.RHM && root.RHM.render) root.RHM.render(); return; }
        if (a === 'email' || a === 'link' || a === 'pix') { ev.preventDefault(); copiar(t.dataset.v || ''); return; }
        if (a === 'sync') {
          ev.preventDefault();
          if (st.sync) return;
          st.sync = true;
          const go = live() ? (async () => {
            try {
              const ep = root.RHM.endpoint(), key = root.RHM.key();
              await fetch(ep, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: 'pedidos_sync', key: key, days: st.dias }) });
            } catch (e) { /* ainda tenta o GET */ }
            await carregar(true);
          })() : carregar(true);
          Promise.resolve(go).finally(() => { st.sync = false; if (root.RHM && root.RHM.render) root.RHM.render(); });
          if (root.RHM && root.RHM.render) root.RHM.render();
        }
      });
      v.addEventListener('input', ev => {
        if (ev.target.id === 'pdBusca') { st.busca = ev.target.value; pintarLista(); }
        if (ev.target.id === 'pdMsg') LS.set(K_MSG, ev.target.value);
      });
      v._pdClick = true;
    }
    if (live() && st.lista == null && !st.carregando) {
      carregar(true).then(() => { if (root.RHM && root.RHM.render) root.RHM.render(); });
    }
  }

  if (typeof document !== 'undefined' && document.addEventListener) document.addEventListener('rhm:data', () => { if (!live()) { /* demo ok */ } else if (!root.RHM || !root.RHM.key || !root.RHM.key()) limparMemoria(); });

  const api = { html, mount, carregar, filtrar, normalizarTel, waLink, mensagemDe, demoLista, MSG_PADRAO, GRUPOS, _st: st, limparMemoria, jornadaHtml, bandeira, nomePais };
  root.PEDIDOS = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : (typeof global !== 'undefined' ? global : this));
