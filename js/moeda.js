/* Moeda de exibição (R$ ou US$). O servidor manda tudo em R$ (gasto de conta em dólar já convertido pela cotação do dia)
   e a cotação usada (cambio.usd_brl). Aqui só troca a exibição: US$ = R$ ÷ cotação. Orçamento é sempre enviado na moeda da conta. */
(function (root) {
  'use strict';
  const K = 'rhm_moeda';
  const ls = { get: k => { try { return root.localStorage ? root.localStorage.getItem(k) || '' : ''; } catch (e) { return ''; } }, set: (k, v) => { try { root.localStorage.setItem(k, v); } catch (e) {} } };
  const st = { cod: ls.get(K) === 'USD' ? 'USD' : 'BRL', cambio: null };
  const fmts = {};
  const nf = cod => fmts[cod] || (fmts[cod] = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: cod, currencyDisplay: 'symbol' }));
  const n0 = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 }), n2 = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const SIMB = { BRL: 'R$', USD: 'US$', EUR: '€', GBP: '£' };
  const M = {
    cod: () => (st.cod === 'USD' && M.taxa() > 0 ? 'USD' : 'BRL'),
    escolhida: () => st.cod,
    set(c) { st.cod = c === 'USD' ? 'USD' : 'BRL'; ls.set(K, st.cod); },
    setCambio(c) { if (c && Number(c.usd_brl) > 0) st.cambio = c; },
    cambio: () => st.cambio,
    taxa: () => (st.cambio && Number(st.cambio.usd_brl)) || 0,
    simb: (cod) => SIMB[cod || M.cod()] || (cod || M.cod()),
    /** valor em R$ → moeda de exibição */
    daBRL(v) { if (v == null || !isFinite(v)) return v; return M.cod() === 'USD' ? v / M.taxa() : v; },
    /** valor numa moeda qualquer (BRL/USD) → R$ */
    paraBRL(v, moeda) { const m = String(moeda || 'BRL').toUpperCase(); if (m === 'BRL') return v; if (m === 'USD' && M.taxa() > 0) return v * M.taxa(); return v; },
    /** valor na moeda da conta → moeda de exibição */
    daConta(v, moeda) { return M.daBRL(M.paraBRL(v, moeda)); },
    fmt(v, cod) { if (v == null || !isFinite(v)) return '—'; return nf(cod || M.cod()).format(v).replace(/\u00a0/g, ' '); },
    fmtCurto(v) { const s = M.simb(), a = Math.abs(v); return a >= 1000 ? s + ' ' + n2.format(v / 1000).replace(',00', '') + ' mil' : s + ' ' + n0.format(v); },
    /** copia os dados com gasto/receita/preço na moeda de exibição (os originais em R$ ficam em data.__brl) */
    aplicar(d) {
      if (!d) return d;
      if (d.cambio) M.setCambio(d.cambio);
      const base = d.__brl || d;
      if (M.cod() === 'BRL') return base;
      const f = v => (typeof v === 'number' ? v / M.taxa() : v);
      const out = Object.assign({}, base, { __brl: base, moeda_exibida: 'USD' });
      out.gasto = (base.gasto || []).map(g => Object.assign({}, g, { gasto: f(g.gasto) }));
      out.vendas = (base.vendas || []).map(v => Object.assign({}, v, { preco: f(v.preco), comissao: f(v.comissao) }));
      if (typeof base.meta_dia === 'number') out.meta_dia = f(base.meta_dia);
      return out;
    },
    /** texto curto da cotação usada */
    rotulo() {
      const c = st.cambio; if (!c || !(c.usd_brl > 0)) return 'Cotação do dólar indisponível';
      return 'US$ 1 = R$ ' + n2.format(c.usd_brl) + (c.fonte ? ' · ' + c.fonte : '') + (c.em ? ' · ' + String(c.em).replace(/^(\d{4})-(\d\d)-(\d\d)/, '$3/$2') : '') + (c.antiga ? ' (última disponível)' : '');
    }
  };
  root.MOEDA = M;
  if (typeof module !== 'undefined' && module.exports) module.exports = M;
})(typeof window !== 'undefined' ? window : globalThis);
