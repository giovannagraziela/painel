/* Ranking de criativos (vendas, CPA, ROAS, CTR) no período escolhido + alerta de fadiga de criativo.
   Miniaturas vêm do Meta pelo seu Apps Script (mesma leitura do pausar/orçamento); no modo exemplo aparece um ícone. */
(function () {
  'use strict';
  const R = () => window.RHM || {};
  const C = () => window.Calc;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const brl = v => v == null ? '—' : (window.MOEDA ? window.MOEDA.fmt(Number(v)) : 'R$ ' + Number(v).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));   // R$ ou US$ (seletor)
  const n2 = v => v == null ? '—' : Number(v).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const LS = { get: k => { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} } };
  const K = 'rhm_criativos';
  const salvo = (() => { try { return JSON.parse(LS.get(K) || '{}'); } catch (e) { return {}; } })();
  const st = { ordem: salvo.ordem || 'vendas', juntar: salvo.juntar !== false, limite: 30 };
  // fadiga: últimos 3 dias × os 7 dias antes deles (contando a partir do fim do período escolhido)
  const FADIGA = { dias_rec: 3, dias_ant: 7, imp_min: 1000, freq_min: 2, freq_sobe: 0.15, ctr_cai: 0.2, forte_ctr: 0.35, forte_freq: 3 };
  const ORDENS = {
    vendas: ['Vendas', (a, b) => b.vendas - a.vendas || b.comissao - a.comissao || a.gasto - b.gasto],
    cpa: ['CPA', (a, b) => (a.cpa == null) - (b.cpa == null) || (a.cpa || 0) - (b.cpa || 0) || b.vendas - a.vendas],
    roas: ['ROAS', (a, b) => (a.roas == null) - (b.roas == null) || (b.roas || 0) - (a.roas || 0) || b.vendas - a.vendas],
    ctr: ['CTR', (a, b) => (b.ctr || 0) - (a.ctr || 0) || b.imp - a.imp],
    lucro: ['Lucro', (a, b) => b.lucro - a.lucro]
  };
  const chave = (x) => st.juntar ? 'n:' + String(x.nome || x.id).trim().toLowerCase() : 'i:' + x.id;

  function agrupar(lista) {
    if (!st.juntar) return lista.map(x => Object.assign({ ids: [x.id], n: 1 }, x));
    const g = {};
    lista.forEach(x => {
      const k = chave(x);
      if (!g[k]) { g[k] = Object.assign({}, x, { ids: [x.id], n: 1 }); return; }
      const a = g[k];
      ['gasto', 'imp', 'cliques', 'vendas', 'comissao', 'freqPeso', 'alc', 'lp', 'ck', 'estornos', 'fat', 'v3s', 'thru', 'impVid'].forEach(f => { a[f] = (a[f] || 0) + (x[f] || 0); });
      a.ids.push(x.id); a.n++; if (a.camp !== x.camp) a.camp = 'várias campanhas';
    });
    return Object.keys(g).map(k => {
      const a = g[k], r = v => Math.round(v * 100) / 100;
      a.lucro = r(a.comissao - a.gasto); a.roas = a.gasto ? r(a.comissao / a.gasto) : null; a.cpa = a.vendas ? r(a.gasto / a.vendas) : null;
      a.ctr = a.imp ? r(a.cliques / a.imp * 100) : null; a.freq = a.freqPeso && a.imp ? r(a.freqPeso / a.imp) : null;
      a.gancho = a.impVid && a.v3s ? r(a.v3s / a.impVid * 100) : null; a.retencao = a.v3s ? r((a.thru || 0) / a.v3s * 100) : null;
      return a;
    });
  }
  function janela(ini, fim) {
    const m = {};
    agrupar(C().byLevel(R().filtrar({ ini, fim }), 'anuncio').filter(x => x.id !== '(sem origem)')).forEach(x => { m[chave(x)] = x; });
    return m;
  }
  function fadiga(fim) {
    const Cc = C(), F = FADIGA;
    const rec = janela(Cc.addDays(fim, -(F.dias_rec - 1)), fim), ant = janela(Cc.addDays(fim, -(F.dias_rec + F.dias_ant - 1)), Cc.addDays(fim, -F.dias_rec));
    const out = {};
    Object.keys(rec).forEach(k => {
      const a = rec[k], b = ant[k];
      if (!b || a.imp < F.imp_min || b.imp < F.imp_min || a.freq == null || b.freq == null || a.ctr == null || !b.ctr) return;
      const subiu = b.freq ? (a.freq - b.freq) / b.freq : 0, caiu = (b.ctr - a.ctr) / b.ctr;
      if (a.freq >= F.freq_min && subiu >= F.freq_sobe && caiu >= F.ctr_cai) {
        out[k] = { forte: caiu >= F.forte_ctr && a.freq >= F.forte_freq, freq_a: a.freq, freq_b: b.freq, ctr_a: a.ctr, ctr_b: b.ctr, subiu, caiu };
      }
    });
    return out;
  }
  const thumbDe = x => { if (!window.GER || !window.GER.thumb) return ''; for (const id of x.ids) { const t = window.GER.thumb(id); if (t) return t; } return ''; };
  // ---------- v1.13: Textos e títulos (variações de texto do mesmo anúncio, Insights body_asset / title_asset) ----------
  const MO = () => window.MOEDA;
  const brlSrv = v => v == null ? '—' : (MO() && MO().daBRL ? MO().fmt(MO().daBRL(v)) : 'R$ ' + Number(v).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));   // valores do servidor vêm em R$
  const n0 = v => v == null ? '—' : Number(v).toLocaleString('pt-BR', { maximumFractionDigits: 0 });
  const tx = { cache: {}, carregando: '', erro: '', erroChave: '', aba: 'textos' };
  const txChave = () => { const r = R().periodo(), u = R().ui ? R().ui() : {}; return [R().live && R().live() ? 'live' : 'demo', r.ini, r.fim, u.camp || '', u.adset || ''].join('|'); };
  function txDemo() {
    const mk = (texto, gasto, imp, cliques, compras, nomes) => ({ texto, gasto, imp, cliques, compras, anuncios: nomes.length, nomes });
    return { ok: true, demo: true, anuncios: 3, textos: [
      mk('Aprenda a fazer o Papai Noel de pano e 3 renas, passo a passo, mesmo sem experiência. Moldes inclusos!', 182.4, 21450, 512, 9, ['[14/12/26] NOEL AD1 - Bm2ca1', '[14/12/26] NOEL AD2 - Bm2ca1']),
      mk('Seu Natal com a sua cara: bonecos de pano feitos por você, para decorar ou vender.', 121.9, 16200, 301, 3, ['[14/12/26] NOEL AD1 - Bm2ca1', '[14/12/26] NOEL AD2 - Bm2ca1']),
      mk('Últimos dias com o preço de lançamento. Comece hoje e termine antes do Natal.', 64.3, 8120, 210, 2, ['[14/12/26] NOEL AD3 - Bm2ca1'])],
      titulos: [mk('Curso Natalino', 210.7, 26100, 610, 10, ['[14/12/26] NOEL AD1 - Bm2ca1']), mk('Papai Noel de pano + 3 renas', 157.9, 19670, 413, 4, ['[14/12/26] NOEL AD1 - Bm2ca1'])] };
  }
  async function txCarregar(fresco) {
    const k = txChave(); if (tx.carregando === k) return;
    tx.carregando = k; tx.erro = ''; if (R().render) R().render();
    try {
      let j;
      if (!(R().live && R().live())) { await new Promise(ok => setTimeout(ok, 250)); j = txDemo(); }
      else {
        const r = R().periodo(), u = R().ui ? R().ui() : {};
        j = await R().post('textos', { ini: r.ini, fim: r.fim, camp: u.camp === 'none' ? '' : (u.camp || ''), adset: u.adset || '', fresco: fresco ? '1' : '' });
        if (!j || !j.ok) throw new Error((j && (j.mensagem || (j.erro === 'acao' ? R().erroTexto('acao') : j.erro))) || 'resposta');
      }
      tx.cache[k] = j; tx.erroChave = '';
    } catch (e) { tx.erro = R().erroTexto ? R().erroTexto(e.message) : e.message; tx.erroChave = k; }
    tx.carregando = '';
    if (R().route && R().route() === 'criativos' && R().render) R().render();
  }
  function hTextos() {
    const k = txChave(), j = tx.cache[k];
    const topo = '<h3>✍️ Textos e títulos <span class="sub">qual versão vendeu mais</span></h3>';
    const fine = '<p class="ct-fine">Compras = pixel do Meta (o que o Meta registrou), não as vendas da Hotmart. Aparecem só anúncios com mais de um texto ou título (criados com “+ adicionar outro texto” em Subir campanhas).</p>';
    if (tx.carregando === k) return '<div class="card cr-tx">' + topo + '<p class="muted"><span class="spin-dot"></span> Buscando no Meta…</p></div>';
    if (!j) return '<div class="card cr-tx">' + topo + (tx.erro && tx.erroChave === k ? '<p class="neg">' + esc(tx.erro) + '</p>' : '<p class="muted">Veja gasto, CTR e compras de cada versão do texto principal e do título, no período e no filtro escolhidos.</p>') +
      '<div class="ct-actions"><button type="button" class="btn" data-cr="tx-carregar">' + (tx.erro && tx.erroChave === k ? 'Tentar de novo' : 'Ver textos e títulos') + '</button></div>' + fine + '</div>';
    const lista = tx.aba === 'titulos' ? (j.titulos || []) : (j.textos || []);
    const seg = '<div class="seg cr-seg"><button type="button" data-cr="tx-aba" data-v="textos" class="' + (tx.aba !== 'titulos' ? 'on' : '') + '">Textos (' + (j.textos || []).length + ')</button><button type="button" data-cr="tx-aba" data-v="titulos" class="' + (tx.aba === 'titulos' ? 'on' : '') + '">Títulos (' + (j.titulos || []).length + ')</button></div>';
    let corpo;
    if (!(j.textos || []).length && !(j.titulos || []).length) corpo = '<p class="muted">' + esc(j.aviso || 'Nenhum anúncio com mais de um texto ou título neste período.') + '</p>';
    else if (!lista.length) corpo = '<p class="muted">Nenhum anúncio com mais de um ' + (tx.aba === 'titulos' ? 'título' : 'texto') + ' neste período.</p>';
    else {
      const melhor = lista.filter(x => x.compras > 0).sort((a, b) => a.gasto / a.compras - b.gasto / b.compras)[0];
      corpo = '<div class="tbl-wrap"><table class="cr-txt"><thead><tr><th>' + (tx.aba === 'titulos' ? 'Título' : 'Texto') + '</th><th>Gasto</th><th>Impressões</th><th>Cliques</th><th>CTR</th><th>Compras</th><th>Custo/compra</th></tr></thead><tbody>' +
        lista.map(x => { const ctr = x.imp ? x.cliques / x.imp * 100 : null, cpc = x.compras ? x.gasto / x.compras : null;
          return '<tr' + (x === melhor ? ' class="cr-tx-top"' : '') + '><td class="cr-tx-t"><span>' + (x === melhor ? '🏆 ' : '') + esc(x.texto.length > 220 ? x.texto.slice(0, 220) + '…' : x.texto) + '</span>' + ((x.nomes || []).length ? '<small class="muted">' + esc(x.nomes.join(' · ')) + (x.anuncios > x.nomes.length ? ' +' + (x.anuncios - x.nomes.length) : '') + '</small>' : '') + '</td>' +
            '<td>' + brlSrv(x.gasto) + '</td><td>' + n0(x.imp) + '</td><td>' + n0(x.cliques) + '</td><td>' + (ctr == null ? '—' : n2(ctr) + '%') + '</td><td>' + n0(x.compras) + '</td><td>' + (cpc == null ? '—' : brlSrv(cpc)) + '</td></tr>'; }).join('') + '</tbody></table></div>';
    }
    const errs = (j.erros || []).length ? '<p class="ct-fine warn-txt">Algumas contas não responderam: ' + esc(j.erros.slice(0, 2).join(' · ')) + '</p>' : '';
    return '<div class="card cr-tx">' + topo + seg + corpo + errs + '<div class="ct-actions"><button type="button" class="btn ghost" data-cr="tx-fresco">Atualizar</button>' + (j.gerado_em ? '<small class="muted">' + (j.do_cache ? 'guardado' : 'buscado') + ' ' + esc(j.gerado_em) + '</small>' : '') + '</div>' + fine + '</div>';
  }
  const iniciais = s => String(s || '?').replace(/[^\p{L}\p{N} ]/gu, '').trim().split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase() || '🎬';

  function html() {
    const d = R().data ? R().data() : null; if (!d) return '';
    if (window.GER) window.GER.precisa();
    const r = R().periodo(), lista = agrupar(C().byLevel(R().filtrado(), 'anuncio').filter(x => x.id !== '(sem origem)' && (x.gasto > 0 || x.vendas > 0)));
    const fad = fadiga(r.fim);
    lista.sort(ORDENS[st.ordem][1]);
    const seg = Object.keys(ORDENS).map(k => `<button type="button" data-cr="ordem" data-v="${k}" class="${st.ordem === k ? 'on' : ''}">${ORDENS[k][0]}</button>`).join('');
    const contaDe = {}; (d.gasto || []).forEach(g => { if (g.ad_id && g.conta) contaDe[g.ad_id] = g.conta; });
    const vc = (t, v) => R().vidCls ? R().vidCls(t, v) : '';
    const itens = lista.slice(0, st.limite).map((x, i) => {
      const t = thumbDe(x), f = fad[chave(x)];
      const img = t ? `<img src="${esc(t)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.replaceWith(Object.assign(document.createElement('span'),{className:'cr-ph',textContent:'🎬'}))">` : `<span class="cr-ph">${esc(iniciais(x.nome))}</span>`;
      const med = i < 3 && (st.ordem !== 'cpa' || x.cpa != null) && (st.ordem !== 'roas' || x.roas != null) ? ['🥇', '🥈', '🥉'][i] : '<span class="cr-pos">' + (i + 1) + '</span>';
      const fb = f ? `<span class="badge ${f.forte ? 'bad' : 'warn'} cr-fad" title="Frequência ${n2(f.freq_b)} → ${n2(f.freq_a)} · CTR ${n2(f.ctr_b)}% → ${n2(f.ctr_a)}%">🥱 ${f.forte ? 'Fadiga forte' : 'Sinal de fadiga'}</span>` : '';
      return `<div class="cr-item ${f ? 'fad' : ''}"><div class="cr-rank">${med}</div><div class="cr-th">${img}</div>
        <div class="cr-info"><b class="cr-nome">${esc(x.nome || x.id)}</b><small class="muted">${esc(x.camp || '')}${x.n > 1 ? ' · ' + x.n + ' anúncios com este nome' : ''}</small>${fb}
        <div class="cr-mets"><span><i>Vendas</i><b>${x.vendas}</b></span><span><i>CPA</i><b>${brl(x.cpa)}</b></span><span><i>ROAS</i><b class="${x.roas == null ? '' : x.roas >= 1 ? 'pos' : 'neg'}">${x.roas == null ? '—' : n2(x.roas) + 'x'}</b></span><span><i>CTR</i><b>${x.ctr == null ? '—' : n2(x.ctr) + '%'}</b></span><span><i>Gasto</i><b>${brl(x.gasto)}</b></span>${x.gancho != null ? `<span><i>Gancho</i><b class="${vc('g', x.gancho)}">${n2(x.gancho)}%</b></span><span><i>Retenção</i><b class="${vc('r', x.retencao)}">${x.retencao == null ? '—' : n2(x.retencao) + '%'}</b></span>` : ''}</div>
        ${window.CRIA ? `<button type="button" class="cri-btn" data-cri="${esc(x.ids[0])}" data-conta="${esc(contaDe[x.ids[0]] || '')}" data-nome="${esc(x.nome || '')}">🎬 Analisar criativo</button>` : ''}</div></div>`;
    }).join('');
    const nf = Object.keys(fad).length;
    const fadLista = nf ? Object.keys(fad).map(k => {
      const f = fad[k], nome = k.replace(/^[ni]:/, '');
      const x = lista.find(y => chave(y) === k);
      return `<li><b>${esc(x ? x.nome : nome)}</b> — frequência ${n2(f.freq_b)} → <b>${n2(f.freq_a)}</b> (+${Math.round(f.subiu * 100)}%) · CTR ${n2(f.ctr_b)}% → <b>${n2(f.ctr_a)}%</b> (−${Math.round(f.caiu * 100)}%)</li>`;
    }).join('') : '';
    const fmt = s => s.slice(8, 10) + '/' + s.slice(5, 7);
    return `<div class="card cr-topo"><h3>🏆 Ranking de criativos <span class="sub">${fmt(r.ini)} a ${fmt(r.fim)}</span></h3>
      <div class="seg cr-seg">${seg}</div>
      <label class="cr-juntar"><input type="checkbox" data-cr="juntar" ${st.juntar ? 'checked' : ''}> Juntar anúncios com o mesmo nome (o mesmo criativo em várias campanhas)</label></div>
      ${nf ? `<div class="card cr-fadiga"><h3>🥱 Fadiga de criativo · ${nf}</h3><ul>${fadLista}</ul></div>` : ''}
      <div class="card cr-lista">${itens || '<p class="muted">Nenhum anúncio com gasto ou venda neste período.</p>'}${lista.length > st.limite ? `<button type="button" class="btn ghost cr-mais" data-cr="mais">Ver mais (${lista.length - st.limite})</button>` : ''}</div>
      ${hTextos()}
      <details class="card cr-ajuda"><summary>Como funciona o alerta de fadiga?</summary>
        <p>Comparo os <b>últimos ${FADIGA.dias_rec} dias</b> do período com os <b>${FADIGA.dias_ant} dias antes</b> deles. O criativo ganha <b>“Sinal de fadiga”</b> quando, ao mesmo tempo:</p>
        <ul><li>a frequência chegou a <b>${n2(FADIGA.freq_min)}</b> ou mais e subiu pelo menos <b>${Math.round(FADIGA.freq_sobe * 100)}%</b>;</li><li>o CTR (cliques no link) caiu pelo menos <b>${Math.round(FADIGA.ctr_cai * 100)}%</b>;</li><li>teve pelo menos <b>${FADIGA.imp_min.toLocaleString('pt-BR')} impressões</b> em cada parte (para não alarmar com pouco dado).</li></ul>
        <p><b>“Fadiga forte”</b>: CTR caiu ${Math.round(FADIGA.forte_ctr * 100)}% ou mais com frequência ${n2(FADIGA.forte_freq)}+. O público já viu demais: teste um criativo novo ou um gancho diferente. É só um sinal, não uma regra; olhe as vendas também.</p>
        <p class="muted">Miniaturas vêm do Meta e o link delas expira depois de algumas horas: o painel busca de novo sozinho.</p></details>`;
  }
  function mount() {}
  document.addEventListener('click', e => {
    const b = e.target.closest ? e.target.closest('[data-cr]') : null; if (!b) return;
    if (b.dataset.cr === 'ordem') { st.ordem = b.dataset.v; st.limite = 30; }
    else if (b.dataset.cr === 'mais') st.limite += 30;
    else if (b.dataset.cr === 'juntar') st.juntar = b.checked;
    else if (b.dataset.cr === 'tx-carregar') return txCarregar(false);
    else if (b.dataset.cr === 'tx-fresco') return txCarregar(true);
    else if (b.dataset.cr === 'tx-aba') { tx.aba = b.dataset.v === 'titulos' ? 'titulos' : 'textos'; if (R().render) R().render(); return; }
    else return;
    LS.set(K, JSON.stringify({ ordem: st.ordem, juntar: st.juntar }));
    if (R().render) R().render();
  });
  window.CRIATIVOS = { html, mount, _fadiga: fadiga, FADIGA, _st: st, _tx: tx, _txCarregar: txCarregar };
})();
