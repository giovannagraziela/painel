/* v1.12 — "Onde gasta e não vende": gasto, compras (pixel/API de Conversões no Meta) e CPA por posicionamento, idade, gênero,
   horário, aparelho e região, no período e no filtro de campanha/conjunto escolhidos. Os dados vêm do seu Apps Script (ação "quebras",
   em lotes e com cache no servidor); aqui ficam guardados por período/filtro enquanto o app está aberto (trocar de recorte não chama de novo).
   Regra do Meta: com "região" e "horário" ele não informa compras do pixel; nesses dois usamos as vendas da Hotmart com origem nos anúncios. */
(function () {
  'use strict';
  const R = () => window.RHM || {};
  const C = () => window.Calc;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const MO = () => window.MOEDA;
  const brl = v => v == null ? '—' : (MO() ? MO().fmt(MO().daBRL(v)) : 'R$ ' + Number(v).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
  const n0 = v => v == null ? '—' : Number(v).toLocaleString('pt-BR', { maximumFractionDigits: 0 });
  const p1 = v => v == null ? '—' : Number(v).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + '%';
  const LS = { get: k => { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} } };
  const RECORTES = [['posicao', 'Posicionamento'], ['idade', 'Idade'], ['genero', 'Gênero'], ['hora', 'Horário'], ['dispositivo', 'Aparelho'], ['regiao', 'Região']];
  const SEM_META = ['hora', 'regiao'];
  const CPA_ALTO = 1.5;                                  // CPA 50% acima da média do recorte = vermelho
  const st = { rec: RECORTES.some(r => r[0] === LS.get('rhm_quebras')) ? LS.get('rhm_quebras') : 'posicao', cache: {}, carregando: '', erro: '', erroChave: '' };

  function chave() { const r = R().periodo(), u = R().ui ? R().ui() : {}; return [R().live && R().live() ? 'live' : 'demo', r.ini, r.fim, u.camp || '', u.adset || ''].join('|'); }

  // ---------- modo exemplo: dados sintéticos e determinísticos a partir do gasto da demo ----------
  const rnd = k => { let h = 2166136261; for (const c of k) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return ((h >>> 0) % 1000) / 1000; };
  function demo() {
    const f = R().filtrado(), t = C().totals(f), G = t.gasto, V = Math.max(0, Math.round(t.vendas * 1.15)), I = t.imp, K = t.cliques;
    const rep = (lista, semCompra) => {
      const pesos = lista.map(x => x[1]), s = pesos.reduce((a, b) => a + b, 0) || 1;
      let vr = V;
      return lista.map((x, i) => {
        const g = Math.round(G * x[1] / s * 100) / 100, efic = x[2] == null ? 1 : x[2];
        let c = semCompra ? null : Math.round(V * x[1] / s * efic);
        if (c != null) { c = Math.min(c, vr); vr -= c; }
        return Object.assign({ k: x[0], gasto: g, imp: Math.round(I * x[1] / s), cliques: Math.round(K * x[1] / s * (0.6 + rnd(x[0]) * 0.8)), compras: c }, x[3] || {});
      });
    };
    return { ok: true, demo: true, gerado_em: (R().data().gerado_em || ''), sem_compra_meta: SEM_META, quebras: {
      posicao: rep([['instagram|instagram_stories', 30, 1.25, { plat: 'instagram', pos: 'instagram_stories' }], ['instagram|feed', 22, 1.1, { plat: 'instagram', pos: 'feed' }], ['instagram|instagram_reels', 18, 1, { plat: 'instagram', pos: 'instagram_reels' }],
        ['facebook|feed', 14, 0.9, { plat: 'facebook', pos: 'feed' }], ['facebook|facebook_reels', 6, 0.5, { plat: 'facebook', pos: 'facebook_reels' }], ['audience_network|an_classic', 5, 0, { plat: 'audience_network', pos: 'an_classic' }],
        ['facebook|right_hand_column', 3, 0, { plat: 'facebook', pos: 'right_hand_column' }], ['messenger|messenger_inbox', 2, 0, { plat: 'messenger', pos: 'messenger_inbox' }]]),
      idade: rep([['18-24', 9, 0.2], ['25-34', 27, 1.2], ['35-44', 31, 1.25], ['45-54', 20, 1], ['55-64', 9, 0.6], ['65+', 4, 0]]),
      genero: rep([['female', 78, 1.08], ['male', 19, 0.7], ['unknown', 3, 0]]),
      hora: rep(Array.from({ length: 24 }, (_, h) => [String(h), h < 6 ? 1 + h * 0.2 : h < 9 ? 3 : h < 12 ? 5 : h < 18 ? 6 : h < 23 ? 8 : 4]), true),
      dispositivo: rep([['mobile_app', 86, 1.05], ['mobile_web', 9, 0.6], ['desktop', 5, 0.4]]),
      regiao: rep([['São Paulo (state)', 32], ['Minas Gerais', 12], ['Rio de Janeiro (state)', 11], ['Paraná', 7], ['Rio Grande do Sul', 6], ['Bahia', 6], ['Santa Catarina', 5], ['Goiás', 4], ['Pernambuco', 4], ['Ceará', 3], ['Federal District', 3], ['Pará', 2]], true)
    } };
  }

  async function carregar(fresco) {
    const k = chave(); if (st.carregando === k) return;
    st.carregando = k; st.erro = '';
    try {
      let j;
      if (!(R().live && R().live())) { await new Promise(ok => setTimeout(ok, 250)); j = demo(); }
      else {
        const r = R().periodo(), u = R().ui ? R().ui() : {};
        j = await R().post('quebras', { ini: r.ini, fim: r.fim, camp: u.camp === 'none' ? '' : (u.camp || ''), adset: u.adset || '', fresco: fresco ? '1' : '' });
        if (!j || !j.ok) throw new Error((j && (j.mensagem || (j.erro === 'acao' ? R().erroTexto('acao') : j.erro))) || 'resposta');
      }
      st.cache[k] = j; st.erroChave = '';
    } catch (e) { st.erro = R().erroTexto ? R().erroTexto(e.message) : e.message; st.erroChave = k; }
    st.carregando = '';
    if (R().route && R().route() === 'quebras' && R().render) R().render();
  }

  const GEN = { female: 'Mulheres', male: 'Homens', unknown: 'Não informado' };
  const DISP = { mobile_app: 'Celular (app)', mobile_web: 'Celular (navegador)', desktop: 'Computador', unknown: 'Não informado' };
  function rotulo(rec, x) {
    if (rec === 'posicao') return C().posicaoNome(x.plat, x.pos) || 'Outros';
    if (rec === 'genero') return GEN[x.k] || x.k;
    if (rec === 'dispositivo') return DISP[x.k] || x.k;
    if (rec === 'idade') return x.k === 'Unknown' || x.k === 'unknown' ? 'Não informada' : x.k + ' anos';
    if (rec === 'hora') { const h = Number(x.k); return String(h).padStart(2, '0') + 'h–' + String((h + 1) % 24).padStart(2, '0') + 'h'; }
    if (rec === 'regiao') { const uf = C().ufDeNome(x.k); const nm = String(x.k).replace(/\s*\((state|estado)\)\s*/i, '').replace(/^Federal District$/, 'Distrito Federal'); return uf ? nm + ' (' + uf + ')' : nm; }
    return x.k;
  }
  /** horário e região: compras = vendas da Hotmart com origem nos anúncios (o Meta não informa) */
  function vendasProprias(rec) {
    const f = R().filtrado(), out = {}; let semDado = 0, total = 0;
    f.vendas.forEach(v => {
      if (v.valida !== 1 || !(v.ad_id || v.campaign_id)) return; total++;
      let k = '';
      if (rec === 'hora') { const h = parseInt(String(v.aprovada_em || '').slice(11, 13), 10); if (h >= 0 && h < 24) k = String(h); }
      else k = v.uf || '';
      if (!k) { semDado++; return; }
      out[k] = (out[k] || 0) + 1;
    });
    return { mapa: out, semDado, total };
  }

  function tabela(j) {
    const rec = st.rec, bruto = (j.quebras && j.quebras[rec]) || [], semMeta = (j.sem_compra_meta || SEM_META).indexOf(rec) >= 0;
    const prop = semMeta ? vendasProprias(rec) : null;
    const rows = bruto.map(x => {
      let compras = x.compras;
      if (semMeta) {
        if (rec === 'hora') compras = prop.mapa[x.k] || 0;
        else { const uf = C().ufDeNome(x.k); compras = uf ? (prop.mapa[uf] || 0) : null; }
      }
      return Object.assign({}, x, { nome: rotulo(rec, x), compras: compras });
    });
    if (rec === 'hora') rows.sort((a, b) => Number(a.k) - Number(b.k)); else rows.sort((a, b) => b.gasto - a.gasto);
    const totG = rows.reduce((s, x) => s + x.gasto, 0);
    const comC = rows.filter(x => x.compras != null), totC = comC.reduce((s, x) => s + x.compras, 0), gC = comC.reduce((s, x) => s + x.gasto, 0);
    const cpaMed = totC ? gC / totC : null;
    const regiaoSemUf = rec === 'regiao' && prop && prop.total && !Object.keys(prop.mapa).length;
    rows.forEach(x => {
      x.cpa = x.compras ? x.gasto / x.compras : null; x.ctr = x.imp ? x.cliques / x.imp * 100 : null; x.pct = totG ? x.gasto / totG * 100 : 0;
      x.sit = ''; x.sitTxt = '';
      if (x.compras === 0 && x.gasto > 0 && !regiaoSemUf) { x.sit = 'ruim'; x.sitTxt = 'gastou sem vender'; }
      else if (x.cpa != null && cpaMed && x.cpa >= cpaMed * CPA_ALTO) { x.sit = 'ruim'; x.sitTxt = 'CPA ' + (x.cpa / cpaMed).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + '× a média'; }
      else if (x.cpa != null && cpaMed && x.cpa <= cpaMed * 0.75 && x.compras >= 2) { x.sit = 'bom'; x.sitTxt = 'CPA abaixo da média'; }
    });
    const ruins = rows.filter(x => x.sit === 'ruim'), semVenda = rows.filter(x => x.sitTxt === 'gastou sem vender');
    const gSem = semVenda.reduce((s, x) => s + x.gasto, 0), pior = semVenda.slice().sort((a, b) => b.gasto - a.gasto)[0];
    const lblC = semMeta ? 'Vendas (Hotmart)' : 'Compras (Meta)';
    const ins = `<div class="insights qb-ins">
      <div class="insight"><span>Gasto sem venda</span><b class="${gSem ? 'neg' : 'pos'}">${brl(gSem)}</b><small>${totG ? p1(gSem / totG * 100) + ' do gasto' : '—'} · ${semVenda.length} recorte(s)</small></div>
      <div class="insight"><span>Maior desperdício</span><b>${pior ? esc(pior.nome) : '—'}</b><small>${pior ? brl(pior.gasto) + ' sem venda' : 'nenhum recorte gastou sem vender'}</small></div>
      <div class="insight"><span>CPA médio</span><b>${brl(cpaMed)}</b><small>${n0(totC)} ${semMeta ? 'venda(s) da Hotmart' : 'compra(s) no Meta'}</small></div></div>`;
    const notas = [];
    if (semMeta) notas.push(rec === 'hora' ? 'O Meta não informa compras por horário (regra dele desde 2021). A coluna de vendas usa a <b>hora da venda na Hotmart</b> (Brasília) das vendas com origem nos anúncios; o gasto é por hora no fuso da conta de anúncio.'
      : 'O Meta não informa compras por região (regra dele desde 2021). A coluna de vendas usa o <b>estado do visitante</b> (script da página v1.12) das vendas com origem nos anúncios.' + (regiaoSemUf ? ' Ainda não há vendas com estado registrado: isso começa com o script novo na página.' : prop && prop.semDado ? ' ' + prop.semDado + ' venda(s) sem estado registrado ficam de fora.' : ''));
    else if (!totC && totG) notas.push('O Meta não informou nenhuma compra neste recorte. Se a conta teve compras no período, o Meta pode estar escondendo esse detalhe por privacidade (acontece com idade e gênero).');
    const body = rows.map(x => `<tr class="${x.sit === 'ruim' ? 'qb-ruim' : x.sit === 'bom' ? 'qb-bom' : ''}"><td class="nm"><b>${esc(x.nome)}</b>${x.sitTxt ? `<small class="qb-sit">${esc(x.sitTxt)}</small>` : ''}</td>
      <td>${brl(x.gasto)}</td><td class="muted">${p1(x.pct)}</td><td>${x.compras == null ? '—' : n0(x.compras)}</td><td class="${x.sit === 'ruim' ? 'neg' : ''}">${x.compras ? brl(x.cpa) : x.compras === 0 && x.gasto > 0 ? '<span class="neg">sem venda</span>' : '—'}</td><td>${p1(x.ctr)}</td></tr>`).join('');
    return ins + `<div class="card tbl-card qb-card"><div class="tbl-head"><h3>${esc((RECORTES.find(r => r[0] === rec) || [])[1] || '')}</h3><span class="hint">${ruins.length ? ruins.length + ' em vermelho: gastou sem vender ou CPA bem acima da média' : 'nenhum recorte em vermelho'}</span></div>
      ${notas.map(n => `<p class="qb-nota">ℹ️ ${n}</p>`).join('')}
      ${rows.length ? `<div class="tbl-wrap"><table class="qb-tab"><thead><tr><th class="nm">Recorte</th><th>Gasto</th><th>% do gasto</th><th>${lblC}</th><th>CPA</th><th>CTR</th></tr></thead><tbody>${body}</tbody>
        <tfoot><tr><td>Total</td><td>${brl(totG)}</td><td></td><td>${n0(totC)}</td><td>${brl(cpaMed)}</td><td></td></tr></tfoot></table></div>` : '<div class="empty">Sem gasto neste período/filtro.</div>'}</div>`;
  }

  function html() {
    if (!R().data || !R().data()) return '';
    const u = R().ui ? R().ui() : {};
    const seg = RECORTES.map(r => `<button type="button" data-qb="${r[0]}" class="${st.rec === r[0] ? 'on' : ''}">${r[1]}</button>`).join('');
    const topo = `<div class="card qb-topo"><h3>Onde gasta e não vende <span class="sub">dados do Meta no período e filtro escolhidos</span></h3>
      <div class="seg qb-seg">${seg}</div>
      <p class="muted qb-exp">Em <b class="neg">vermelho</b>: gastou e não teve compra, ou o CPA ficou ${CPA_ALTO.toLocaleString('pt-BR')}× acima da média do recorte. Compras = o que o pixel/API de Conversões informou ao Meta.</p></div>`;
    if (u.camp === 'none') return topo + '<div class="card"><p class="muted">O filtro “sem origem” não tem gasto no Meta. Escolha “Todas as campanhas” ou uma campanha.</p></div>';
    const k = chave(), j = st.cache[k];
    if (st.erro && st.erroChave === k && !j) return topo + `<div class="card"><b class="neg">Não consegui ler os dados do Meta.</b><p class="muted">${esc(st.erro)}</p><button type="button" class="btn ghost" data-qb-acao="tentar">Tentar de novo</button></div>`;
    if (!j) return topo + '<div class="card qb-carregando"><div class="loading">Lendo gasto por posicionamento, idade, gênero, horário, aparelho e região…</div></div>';
    const rodape = `<p class="muted qb-rodape">${j.demo ? 'Dados de exemplo.' : 'Meta · lido em ' + esc(String(j.gerado_em || '').replace(/^(\d{4})-(\d\d)-(\d\d) /, '$3/$2 às ')) + (j.do_cache ? ' (guardado)' : '')}${j.erros && j.erros.length ? ' · ' + j.erros.length + ' leitura(s) com erro: ' + esc(j.erros[0]) : ''}
      ${!j.demo ? ' · <button type="button" class="lnk" data-qb-acao="atualizar">atualizar agora</button>' : ''}${st.carregando === k ? ' · atualizando…' : ''}</p>`;
    return topo + tabela(j) + rodape;
  }
  function mount() { const k = chave(); if (!st.cache[k] && st.carregando !== k && !(st.erro && st.erroChave === k)) carregar(false); }
  document.addEventListener('click', e => {
    const b = e.target.closest ? e.target.closest('[data-qb],[data-qb-acao]') : null; if (!b) return;
    if (b.dataset.qb) { st.rec = b.dataset.qb; LS.set('rhm_quebras', st.rec); if (R().render) R().render(); return; }
    if (b.dataset.qbAcao === 'tentar') { st.erro = ''; st.erroChave = ''; carregar(false); if (R().render) R().render(); }
    if (b.dataset.qbAcao === 'atualizar') { carregar(true); if (R().render) R().render(); }
  });
  window.QUEBRAS = { html, mount, _st: st, _demo: demo };
})();
