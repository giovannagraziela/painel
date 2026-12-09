/* Aba "Países" (v1.11): visitas por país (script da página) + vendas e receita por país (país do checkout da Hotmart).
   O globo (js/globo.js + data/mundo.json) só é baixado quando esta aba abre. Nada de dados do comprador aqui: só contagens. */
(function () {
  'use strict';
  const R = () => window.RHM || {};
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const LS = { get: k => { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} } };
  const K = 'rhm_paises';
  const salvo = (() => { try { return JSON.parse(LS.get(K) || '{}'); } catch (e) { return {}; } })();
  const st = { ordem: salvo.ordem || 'visitas', metrica: salvo.metrica || 'visitas', ctrl: null, carregando: null, erro: '' };
  const guardar = () => LS.set(K, JSON.stringify({ ordem: st.ordem, metrica: st.metrica }));
  const money = v => window.MOEDA ? window.MOEDA.fmt(Number(v) || 0) : 'R$ ' + (Number(v) || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const n0 = v => (Number(v) || 0).toLocaleString('pt-BR');
  let dn = null;
  function nomePais(iso) {
    iso = String(iso || '').toUpperCase(); if (!iso) return 'Não identificado';
    if (iso === 'XK') return 'Kosovo';
    try { dn = dn || new Intl.DisplayNames(['pt-BR'], { type: 'region' }); return dn.of(iso) || iso; } catch (e) { return iso; }
  }
  const bandeira = iso => /^[A-Z]{2}$/.test(String(iso || '')) ? String.fromCodePoint(127397 + iso.charCodeAt(0), 127397 + iso.charCodeAt(1)) : '🌐';

  /** soma visitas (por dia, do período escolhido) e vendas aprovadas/receita por país */
  function dados() {
    const d = (R().data && R().data()) || {}, r = (R().periodo && R().periodo()) || {}, f = (R().filtrado && R().filtrado()) || { vendas: [] };
    const agg = {}, get = c => (agg[c] = agg[c] || { iso: c, visitas: 0, vendas: 0, receita: 0 });
    (d.visitas_pais || []).forEach(x => { if ((!r.ini || x[0] >= r.ini) && (!r.fim || x[0] <= r.fim)) get(String(x[1] || '').toUpperCase()).visitas += Number(x[2]) || 0; });
    (f.vendas || []).forEach(v => { if (v.valida !== 1) return; const g = get(String(v.pais || '').toUpperCase()); g.vendas++; g.receita += Number(v.comissao) || 0; });
    const lista = Object.keys(agg).map(k => agg[k]).filter(x => x.visitas || x.vendas);
    lista.forEach(x => { x.conv = x.visitas ? x.vendas / x.visitas * 100 : null; });
    const tot = lista.reduce((t, x) => ({ visitas: t.visitas + x.visitas, vendas: t.vendas + x.vendas, receita: t.receita + x.receita }), { visitas: 0, vendas: 0, receita: 0 });
    return { lista, tot, desde: d.visitas_desde || '', temVisitas: (d.visitas_pais || []).length > 0 };
  }
  const ORD = { visitas: ['Visitas', (a, b) => b.visitas - a.visitas || b.vendas - a.vendas], vendas: ['Vendas', (a, b) => b.vendas - a.vendas || b.receita - a.receita], receita: ['Receita', (a, b) => b.receita - a.receita || b.vendas - a.vendas] };

  function html() {
    const D = dados(), lista = D.lista.slice().sort(ORD[st.ordem][1]);
    const conhecidos = lista.filter(x => x.iso);
    const topV = conhecidos.slice().sort(ORD.vendas[1])[0];
    const dm = s => s ? s.slice(8, 10) + '/' + s.slice(5, 7) + '/' + s.slice(0, 4) : '';
    const aviso = !D.temVisitas ? '<div class="card ps-aviso"><b>Ainda não há visitas por país.</b><p class="muted">As visitas por país e a jornada do comprador começam a ser registradas quando o script novo (v1.11) estiver colado na página de vendas. As vendas por país já aparecem pelo país do checkout da Hotmart.</p></div>'
      : (D.desde ? '<p class="ct-fine ps-desde">Visitas registradas desde ' + dm(D.desde) + ' (script v1.11 da página).</p>' : '');
    const seg = (k, t) => `<button data-ps-met="${k}" class="${st.metrica === k ? 'on' : ''}">${t}</button>`;
    const chip = k => `<button data-ps-ord="${k}" class="${st.ordem === k ? 'on' : ''}">${ORD[k][0]}</button>`;
    const linhas = lista.map(x => `<tr data-ps-iso="${esc(x.iso)}" class="${x.iso ? 'ps-tr' : 'muted-row'}"><td class="l nm"><span class="ps-flag">${bandeira(x.iso)}</span><b>${esc(nomePais(x.iso))}</b></td>
      <td>${n0(x.visitas)}</td><td>${n0(x.vendas)}</td><td>${x.conv == null ? '—' : x.conv.toLocaleString('pt-BR', { maximumFractionDigits: 2 }) + '%'}</td><td class="pos">${money(x.receita)}</td></tr>`).join('');
    return `<div class="ps-page">
      <div class="insights"><div class="insight"><span>Visitas</span><b>${n0(D.tot.visitas)}</b></div><div class="insight"><span>Países com visitas</span><b>${conhecidos.filter(x => x.visitas).length}</b></div>
        <div class="insight"><span>Vendas</span><b>${n0(D.tot.vendas)}</b></div><div class="insight"><span>País que mais vende</span><b>${topV && topV.vendas ? bandeira(topV.iso) + ' ' + esc(nomePais(topV.iso)) : '—'}</b></div></div>
      ${aviso}
      <div class="grid two ps-grid">
        <div class="card ps-globo-card"><div class="tbl-head"><h3>Mapa</h3><div class="seg ps-seg">${seg('visitas', 'Visitas')}${seg('vendas', 'Vendas')}</div></div>
          <div class="ps-globo-wrap"><canvas id="psGlobo" aria-label="Globo com ${st.metrica} por país"></canvas><div class="ps-globo-load" id="psGloboLoad">${st.erro ? 'Não consegui carregar o globo.' : 'Carregando o globo…'}</div></div>
          <p class="hint ps-hint">Arraste para girar · toque num país da lista para ir até ele</p></div>
        <div class="card tbl-card ps-lista-card"><div class="tbl-head"><h3>Por país</h3><span class="hint">vendas = país do checkout da Hotmart</span></div>
          <div class="filters-row">${chip('visitas')}${chip('vendas')}${chip('receita')}</div>
          ${lista.length ? `<div class="tbl-wrap"><table class="ps-tab"><thead><tr><th class="l">País</th><th>Visitas</th><th>Vendas</th><th>Conv.</th><th>Receita</th></tr></thead><tbody>${linhas}</tbody>
          <tfoot><tr><td class="l">Total</td><td>${n0(D.tot.visitas)}</td><td>${n0(D.tot.vendas)}</td><td>${D.tot.visitas ? (D.tot.vendas / D.tot.visitas * 100).toLocaleString('pt-BR', { maximumFractionDigits: 2 }) + '%' : '—'}</td><td class="pos">${money(D.tot.receita)}</td></tr></tfoot></table></div>` : '<div class="empty">Nenhuma visita ou venda no período.</div>'}
        </div></div></div>`;
  }
  function versao() { const s = document.querySelector('script[src*="js/paises.js"]'); const m = s && s.src.match(/[?&]v=([^&]+)/); return m ? '?v=' + m[1] : ''; }
  function carregarGlobo() {
    if (window.GLOBO) return Promise.resolve(window.GLOBO);
    if (st.carregando) return st.carregando;
    st.carregando = new Promise((ok, falha) => {
      const s = document.createElement('script'); s.src = 'js/globo.js' + versao(); s.async = true;
      s.onload = () => window.GLOBO ? ok(window.GLOBO) : falha(new Error('globo'));
      s.onerror = () => { st.carregando = null; s.remove(); falha(new Error('globo')); };
      document.head.appendChild(s);
    });
    return st.carregando;
  }
  function valoresGlobo() { const v = {}; dados().lista.forEach(x => { if (x.iso) v[x.iso] = st.metrica === 'vendas' ? x.vendas : x.visitas; }); return v; }
  function parar() { if (st.ctrl) { st.ctrl.destruir(); st.ctrl = null; } }
  function mount() {
    const cv = document.getElementById('psGlobo'); if (!cv) return;
    parar();
    carregarGlobo().then(G => G.carregarMundo().then(() => G)).then(G => {
      if (!cv.isConnected) return;
      const v = valoresGlobo();
      st.ctrl = G.montar(cv, { valores: v, rotulo: st.metrica, nome: nomePais, centro: [-42, 8] });
      st.erro = ''; const ld = document.getElementById('psGloboLoad'); if (ld) ld.hidden = true;
    }).catch(() => { st.erro = 'globo'; const ld = document.getElementById('psGloboLoad'); if (ld) ld.textContent = 'Não consegui carregar o globo (sem internet?). A lista ao lado continua valendo.'; });
  }
  document.addEventListener('click', e => {
    if (!(R().route && R().route() === 'paises')) return;
    const m = e.target.closest('[data-ps-met]');
    if (m) { st.metrica = m.dataset.psMet; guardar(); document.querySelectorAll('[data-ps-met]').forEach(b => b.classList.toggle('on', b === m)); if (st.ctrl) st.ctrl.setValores(valoresGlobo(), st.metrica); return; }
    const o = e.target.closest('[data-ps-ord]');
    if (o) { st.ordem = o.dataset.psOrd; guardar(); if (R().render) R().render(); return; }
    const tr = e.target.closest('[data-ps-iso]');
    if (tr && tr.dataset.psIso && st.ctrl) { st.ctrl.focar(tr.dataset.psIso); const w = document.querySelector('.ps-globo-card'); if (w && w.getBoundingClientRect().top < 0 && w.scrollIntoView) w.scrollIntoView({ block: 'start', behavior: 'smooth' }); }
  });
  window.PAISES = { html, mount, parar, _st: st, _dados: dados, nomePais, bandeira };
})();
