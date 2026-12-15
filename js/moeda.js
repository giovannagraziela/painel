/* Moeda de exibição (R$, US$ ou €). O servidor manda tudo em R$ (gasto de conta em dólar/euro e venda em euro já convertidos pela cotação do dia)
   e a cotação usada (cambio.usd_brl e, desde a v1.13, cambio.eur_brl — mesma fonte e mesmo cache). Aqui só troca a exibição: US$ = R$ ÷ usd_brl, € = R$ ÷ eur_brl.
   Valor que já veio na moeda escolhida (preco_orig/gasto_orig com a mesma moeda) é usado direto: sem conversão dupla. Orçamento é sempre enviado na moeda da conta. */
(function (root) {
  'use strict';
  const K = 'rhm_moeda';
  const ls = { get: k => { try { return root.localStorage ? root.localStorage.getItem(k) || '' : ''; } catch (e) { return ''; } }, set: (k, v) => { try { root.localStorage.setItem(k, v); } catch (e) {} } };
  const OPCOES = ['BRL', 'USD', 'EUR'];
  const norm = c => (OPCOES.indexOf(String(c || '').toUpperCase()) >= 0 ? String(c).toUpperCase() : 'BRL');
  const st = { cod: norm(ls.get(K)), cambio: null };
  const fmts = {};
  const nf = cod => fmts[cod] || (fmts[cod] = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: cod, currencyDisplay: 'symbol' }));
  const n0 = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 }), n2 = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const SIMB = { BRL: 'R$', USD: 'US$', EUR: '€', GBP: '£' };
  const NOME = { USD: 'dólar', EUR: 'euro' };
  /** quantos R$ vale 1 unidade (0 = sem cotação) */
  const taxaDe = cod => { const c = st.cambio; if (!c) return 0; if (cod === 'USD') return Number(c.usd_brl) || 0; if (cod === 'EUR') return Number(c.eur_brl) || 0; return cod === 'BRL' ? 1 : 0; };
  const M = {
    OPCOES: OPCOES.slice(),
    cod: () => (st.cod !== 'BRL' && taxaDe(st.cod) > 0 ? st.cod : 'BRL'),
    escolhida: () => st.cod,
    set(c) { st.cod = norm(c); ls.set(K, st.cod); },
    setCambio(c) { if (c && (Number(c.usd_brl) > 0 || Number(c.eur_brl) > 0)) st.cambio = c; },
    cambio: () => st.cambio,
    /** cotação da moeda pedida (padrão: a de exibição; em R$ devolve a do dólar, como antes) */
    taxa: (cod) => taxaDe(cod || (M.cod() === 'BRL' ? 'USD' : M.cod())),
    taxaDe: cod => taxaDe(norm(cod)),
    disponivel: cod => norm(cod) === 'BRL' || taxaDe(norm(cod)) > 0,
    simb: (cod) => SIMB[cod || M.cod()] || (cod || M.cod()),
    /** valor em R$ → moeda de exibição */
    daBRL(v) { if (v == null || !isFinite(v)) return v; const c = M.cod(); return c === 'BRL' ? v : v / taxaDe(c); },
    /** valor numa moeda qualquer (BRL/USD/EUR) → R$ */
    paraBRL(v, moeda) { const m = String(moeda || 'BRL').toUpperCase(); if (m === 'BRL') return v; const t = taxaDe(m); return t > 0 ? v * t : v; },
    /** valor na moeda da conta → moeda de exibição (mesma moeda: sem conversão) */
    daConta(v, moeda) { const m = String(moeda || 'BRL').toUpperCase(); if (m === M.cod()) return v; return M.daBRL(M.paraBRL(v, m)); },
    fmt(v, cod) { if (v == null || !isFinite(v)) return '—'; return nf(cod || M.cod()).format(v).replace(/\u00a0/g, ' '); },
    fmtCurto(v) { const s = M.simb(), a = Math.abs(v); return a >= 1000 ? s + ' ' + n2.format(v / 1000).replace(',00', '') + ' mil' : s + ' ' + n0.format(v); },
    /** copia os dados com gasto/receita/preço na moeda de exibição (os originais em R$ ficam em data.__brl) */
    aplicar(d) {
      if (!d) return d;
      if (d.cambio) M.setCambio(d.cambio);
      const base = d.__brl || d;
      const cod = M.cod();
      if (cod === 'BRL') return base;
      const t = taxaDe(cod), f = v => (typeof v === 'number' ? v / t : v);
      const mesma = x => String(x && x.moeda || '').toUpperCase() === cod;     // já veio nessa moeda: usa o valor original (sem converter 2 vezes)
      const out = Object.assign({}, base, { __brl: base, moeda_exibida: cod });
      out.gasto = (base.gasto || []).map(g => Object.assign({}, g, { gasto: mesma(g) && typeof g.gasto_orig === 'number' ? g.gasto_orig : f(g.gasto) }));
      out.vendas = (base.vendas || []).map(v => Object.assign({}, v, {
        preco: mesma(v) && typeof v.preco_orig === 'number' ? v.preco_orig : f(v.preco),
        comissao: mesma(v) && typeof v.comissao_orig === 'number' ? v.comissao_orig : f(v.comissao) }));
      if (typeof base.meta_dia === 'number') out.meta_dia = f(base.meta_dia);
      return out;
    },
    /** texto curto da cotação usada (da moeda de exibição; em R$, a do dólar) */
    rotulo(codPedido) {
      const c = st.cambio, cod = codPedido || (M.cod() === 'BRL' ? 'USD' : M.cod()), t = taxaDe(cod);
      if (!c || !(t > 0)) return 'Cotação do ' + (NOME[cod] || cod) + ' indisponível';
      return SIMB[cod] + ' 1 = R$ ' + n2.format(t) + (c.fonte ? ' · ' + c.fonte : '') + (c.em ? ' · ' + String(c.em).replace(/^(\d{4})-(\d\d)-(\d\d)/, '$3/$2') : '') + (c.antiga ? ' (última disponível)' : '');
    }
  };
  root.MOEDA = M;
  if (typeof module !== 'undefined' && module.exports) module.exports = M;
})(typeof window !== 'undefined' ? window : globalThis);
