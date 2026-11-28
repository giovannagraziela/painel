/* Cálculos do painel — mesma lógica de atualizarPainel() do Code.gs. Funciona no navegador e no Node. */
(function (root) {
  'use strict';
  const r2 = n => Math.round((Number(n) || 0) * 100) / 100;
  const pad = n => String(n).padStart(2, '0');
  function dayToDate(s) { const [y, m, d] = s.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)); }
  function dateToDay(dt) { return `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}-${pad(dt.getUTCDate())}`; }
  function addDays(s, n) { const d = dayToDate(s); d.setUTCDate(d.getUTCDate() + n); return dateToDay(d); }
  function diffDays(a, b) { return Math.round((dayToDate(b) - dayToDate(a)) / 864e5); }
  function weekday(s) { return dayToDate(s).getUTCDay(); }

  /** preset: hoje | ontem | 7d | 30d | custom */
  function range(preset, hoje, custom) {
    if (preset === 'hoje') return { ini: hoje, fim: hoje };
    if (preset === 'ontem') { const o = addDays(hoje, -1); return { ini: o, fim: o }; }
    if (preset === '30d') return { ini: addDays(hoje, -29), fim: hoje };
    if (preset === 'custom' && custom && custom.ini && custom.fim) return custom.ini <= custom.fim ? { ini: custom.ini, fim: custom.fim } : { ini: custom.fim, fim: custom.ini };
    return { ini: addDays(hoje, -6), fim: hoje };
  }
  function previous(r) { const n = diffDays(r.ini, r.fim) + 1; return { ini: addDays(r.ini, -n), fim: addDays(r.ini, -1) }; }

  /** f: {ini, fim, camp ('' | id | 'none'), adset ('' | id)} */
  function filter(data, f) {
    const okSale = v => v.dia >= f.ini && v.dia <= f.fim && match(v);
    const okSpend = g => g.dia >= f.ini && g.dia <= f.fim && match(g);
    function match(x) {
      if (f.camp === 'none') { if (x.campaign_id || x.ad_id || x.adset_id) return false; }
      else if (f.camp && x.campaign_id !== f.camp) return false;
      if (f.adset && x.adset_id !== f.adset) return false;
      return true;
    }
    return { gasto: (data.gasto || []).filter(okSpend), vendas: (data.vendas || []).filter(okSale) };
  }
  const semOrigem = v => !v.ad_id && !v.campaign_id;

  function derive(t) {
    t.lucro = r2(t.comissao - t.gasto);
    t.roas = t.gasto ? r2(t.comissao / t.gasto) : null;
    t.cpa = t.vendas ? r2(t.gasto / t.vendas) : null;
    t.roi = t.gasto ? r2((t.comissao - t.gasto) / t.gasto * 100) : null;
    t.ctr = t.imp ? r2(t.cliques / t.imp * 100) : null;
    t.cpc = t.cliques ? r2(t.gasto / t.cliques) : null;
    t.conv = t.cliques ? r2(t.vendas / t.cliques * 100) : null;
    t.gasto = r2(t.gasto); t.comissao = r2(t.comissao); t.fat = r2(t.fat || 0);
    return t;
  }
  const zero = () => ({ gasto: 0, imp: 0, cliques: 0, vendas: 0, comissao: 0, estornos: 0, semOrigem: 0, fat: 0 });
  function addSale(t, v) {
    if (v.valida === 1) { t.vendas++; t.comissao += Number(v.comissao) || 0; t.fat += Number(v.preco) || 0; if (semOrigem(v)) t.semOrigem++; }
    else if (v.valida === -1) t.estornos++;
  }
  function totals(f) {
    const t = zero();
    f.gasto.forEach(g => { t.gasto += +g.gasto || 0; t.imp += +g.impressoes || 0; t.cliques += +g.cliques_link || 0; });
    f.vendas.forEach(v => addSale(t, v));
    return derive(t);
  }
  /** level: campanha | conjunto | anuncio — mesma agregação das abas da planilha */
  function byLevel(f, level) {
    const key = { campanha: 'campaign_id', conjunto: 'adset_id', anuncio: 'ad_id' }[level];
    const nm = { campanha: 'campanha', conjunto: 'conjunto', anuncio: 'anuncio' }[level];
    const agg = {};
    const get = (id, g) => (agg[id] = agg[id] || Object.assign(zero(), { id, nome: '', camp: '', conj: '', campId: '', conjId: '' }, {}));
    const fill = (a, x) => { a.nome = a.nome || x[nm] || ''; a.camp = a.camp || x.campanha || ''; a.conj = a.conj || x.conjunto || ''; a.campId = a.campId || x.campaign_id || ''; a.conjId = a.conjId || x.adset_id || ''; };
    f.gasto.forEach(g => { const id = g[key]; if (!id) return; const a = get(id); fill(a, g); a.gasto += +g.gasto || 0; a.imp += +g.impressoes || 0; a.cliques += +g.cliques_link || 0; });
    f.vendas.forEach(v => { const id = v[key] || '(sem origem)'; const a = get(id); if (id === '(sem origem)') a.nome = 'Sem origem'; else fill(a, v); addSale(a, v); });
    return Object.keys(agg).map(k => derive(agg[k]));
  }
  function byDay(f, ini, fim) {
    const days = {}; for (let d = ini; d <= fim; d = addDays(d, 1)) days[d] = Object.assign(zero(), { dia: d });
    f.gasto.forEach(g => { if (days[g.dia]) days[g.dia].gasto += +g.gasto || 0; });
    f.vendas.forEach(v => { if (days[v.dia]) addSale(days[v.dia], v); });
    return Object.keys(days).sort().map(k => derive(days[k]));
  }
  function byHour(vendas) {
    const h = Array.from({ length: 24 }, (_, i) => ({ hora: i, vendas: 0, comissao: 0 }));
    vendas.forEach(v => { if (v.valida !== 1) return; const hh = +String(v.aprovada_em).slice(11, 13); if (hh >= 0 && hh < 24) { h[hh].vendas++; h[hh].comissao += +v.comissao || 0; } });
    h.forEach(x => x.comissao = r2(x.comissao)); return h;
  }
  function byWeekday(vendas) {
    const w = Array.from({ length: 7 }, (_, i) => ({ dow: i, vendas: 0, comissao: 0 }));
    vendas.forEach(v => { if (v.valida !== 1) return; const x = w[weekday(v.dia)]; x.vendas++; x.comissao += +v.comissao || 0; });
    w.forEach(x => x.comissao = r2(x.comissao)); return w;
  }
  function campaigns(data) {
    const m = {}; (data.gasto || []).forEach(g => { if (g.campaign_id) m[g.campaign_id] = g.campanha; });
    (data.vendas || []).forEach(v => { if (v.campaign_id && !m[v.campaign_id]) m[v.campaign_id] = v.campanha; });
    return Object.keys(m).map(id => ({ id, nome: m[id] })).sort((a, b) => a.nome.localeCompare(b.nome));
  }
  root.Calc = { r2, addDays, diffDays, dayToDate, range, previous, filter, totals, byLevel, byDay, byHour, byWeekday, campaigns, semOrigem };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.Calc;
})(typeof window !== 'undefined' ? window : (typeof module !== 'undefined' ? module.exports = {} : this));
