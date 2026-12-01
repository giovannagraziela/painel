/* Visão geral: "Meta do dia" (barra de progresso) e "Comparar períodos" (setas verdes/vermelhas por métrica). */
(function () {
  'use strict';
  const R = () => window.RHM || {};
  const C = () => window.Calc;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const brl = v => v == null ? '—' : (window.MOEDA ? window.MOEDA.fmt(Number(v)) : 'R$ ' + Number(v).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));   // R$ ou US$ (seletor)
  const n2 = v => v == null ? '—' : Number(v).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const LS = { get: k => { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} } };
  const K_CMP = 'rhm_comparar';
  const st = { modo: LS.get(K_CMP) || 'dia' };

  function metaDia() {
    const d = R().data ? R().data() : null; if (!d) return 0;
    if (d.meta_dia != null && R().live && R().live()) return Number(d.meta_dia) || 0;
    return Number(LS.get('rhm_meta_dia_demo')) || 0;                 // modo exemplo: a meta fica só neste aparelho
  }
  function hMeta() {
    const meta = metaDia(), h = R().hoje(), t = C().totals(R().filtrar({ ini: h, fim: h }, { camp: '', adset: '' }));
    if (!(meta > 0)) return '<a href="#/automacao" class="sb-atalho rs-meta-vazia">🎯 <b>Meta do dia</b><span>defina uma meta de receita e acompanhe aqui (com aviso no celular quando bater)</span><i>›</i></a>';
    const p = Math.max(0, t.comissao / meta), bat = p >= 1;
    return `<div class="card rs-meta ${bat ? 'ok' : ''}" id="rsMeta"><div class="rs-meta-top"><h3>🎯 Meta do dia</h3><span class="rs-meta-n"><b>${brl(t.comissao)}</b> de ${brl(meta)}</span></div>
      <div class="rs-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.min(100, Math.round(p * 100))}"><i style="width:${Math.min(100, p * 100).toFixed(1)}%"></i></div>
      <small class="muted">${bat ? '✅ Meta batida! ' + Math.round(p * 100) + '% da meta' : Math.round(p * 100) + '% · faltam ' + brl(meta - t.comissao)} · receita de hoje (todas as campanhas)</small></div>`;
  }
  // ---------- comparar períodos ----------
  const MET = [
    ['comissao', 'Receita', brl, 1], ['gasto', 'Gasto', brl, 0], ['lucro', 'Lucro', brl, 1], ['vendas', 'Vendas', v => v == null ? '—' : String(v), 1],
    ['roas', 'ROAS', v => v == null ? '—' : n2(v) + 'x', 1], ['cpa', 'CPA', brl, -1], ['ctr', 'CTR (link)', v => v == null ? '—' : n2(v) + '%', 1]
  ];
  function periodos(modo, h) {
    const Cc = C();
    if (modo === 'semana') {
      const dow = (Cc.dayToDate(h).getUTCDay() + 6) % 7;            // 0 = segunda
      const ini = Cc.addDays(h, -dow);
      return { a: { ini, fim: h }, b: { ini: Cc.addDays(ini, -7), fim: Cc.addDays(h, -7) }, la: 'Esta semana', lb: 'Semana passada', nota: 'de segunda até hoje × os mesmos dias da semana passada' };
    }
    if (modo === '7d') return { a: { ini: Cc.addDays(h, -6), fim: h }, b: { ini: Cc.addDays(h, -13), fim: Cc.addDays(h, -7) }, la: 'Últimos 7 dias', lb: '7 dias antes', nota: 'inclui hoje' };
    return { a: { ini: h, fim: h }, b: { ini: Cc.addDays(h, -1), fim: Cc.addDays(h, -1) }, la: 'Hoje', lb: 'Ontem', nota: 'hoje ainda não acabou: compare com cuidado antes do fim do dia' };
  }
  function seta(a, b, bom) {
    if (a == null || b == null) return '<span class="rs-var muted">—</span>';
    if (b === 0 && a === 0) return '<span class="rs-var muted">=</span>';
    const dif = b === 0 ? null : (a - b) / Math.abs(b);
    const sobe = a > b, cls = a === b ? 'muted' : bom === 0 ? 'neutro' : (sobe === (bom > 0) ? 'pos' : 'neg');
    if (a === b) return '<span class="rs-var muted">= igual</span>';
    return `<span class="rs-var ${cls}">${sobe ? '▲' : '▼'} ${dif == null ? 'novo' : Math.abs(Math.round(dif * 100)) + '%'}</span>`;
  }
  function hComparar() {
    const h = R().hoje(), p = periodos(st.modo, h);
    const ta = C().totals(R().filtrar(p.a)), tb = C().totals(R().filtrar(p.b));
    const seg = [['dia', 'Hoje × ontem'], ['semana', 'Semana'], ['7d', '7 dias']].map(x => `<button type="button" data-rs="${x[0]}" class="${st.modo === x[0] ? 'on' : ''}">${x[1]}</button>`).join('');
    const linhas = MET.map(m => `<div class="rs-linha"><span>${m[1]}</span><b>${m[2](ta[m[0]])}</b><span class="muted">${m[2](tb[m[0]])}</span>${seta(ta[m[0]], tb[m[0]], m[3])}</div>`).join('');
    return `<div class="card rs-cmp" id="rsCmp"><h3>Comparar períodos</h3><div class="seg rs-seg">${seg}</div>
      <div class="rs-linha rs-cab"><span></span><span>${esc(p.la)}</span><span>${esc(p.lb)}</span><span>Variação</span></div>${linhas}
      <small class="muted">${esc(p.nota)}. ▲ verde = melhorou · ▼ vermelho = piorou (no CPA, menor é melhor; o gasto fica neutro).</small></div>`;
  }
  function html() { try { return hMeta() + hComparar(); } catch (e) { return ''; } }
  document.addEventListener('click', e => {
    const b = e.target.closest ? e.target.closest('[data-rs]') : null; if (!b) return;
    st.modo = b.dataset.rs; LS.set(K_CMP, st.modo);
    const el = document.getElementById('rsCmp'); if (el) el.outerHTML = hComparar();
  });
  window.RESUMO = { html, _periodos: periodos };
})();
