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
    t.cpm = t.imp ? r2(t.gasto / t.imp * 1000) : null;
    t.conv = t.cliques ? r2(t.vendas / t.cliques * 100) : null;
    t.freq = t.freqPeso && t.imp ? r2(t.freqPeso / t.imp) : (t.alc ? r2(t.imp / t.alc) : null);
    t.taxa_lp = t.cliques && t.lp ? r2(t.lp / t.cliques * 100) : null;
    t.taxa_checkout = t.lp && t.ck ? r2(t.ck / t.lp * 100) : null;
    t.taxa_compra = t.ck ? r2(t.vendas / t.ck * 100) : null;
    t.gancho = t.impVid && t.v3s ? r2(t.v3s / t.impVid * 100) : null;       // v1.12: views de 3 s ÷ impressões (só anúncios de vídeo)
    t.retencao = t.v3s && t.thru ? r2(t.thru / t.v3s * 100) : (t.v3s ? 0 : null);   // ThruPlays ÷ views de 3 s
    t.gasto = r2(t.gasto); t.comissao = r2(t.comissao); t.fat = r2(t.fat || 0);
    return t;
  }
  const zero = () => ({ gasto: 0, imp: 0, cliques: 0, vendas: 0, comissao: 0, estornos: 0, semOrigem: 0, fat: 0, alc: 0, lp: 0, ck: 0, freqPeso: 0, v3s: 0, thru: 0, impVid: 0 });
  function addSpend(t, g) {
    t.gasto += +g.gasto || 0; t.imp += +g.impressoes || 0; t.cliques += +g.cliques_link || 0;
    t.alc += +g.alcance || 0; t.lp += +g.lp_views || 0; t.ck += +g.checkouts || 0;
    if (g.frequencia) t.freqPeso += (+g.frequencia) * (+g.impressoes || 0);
    if (+g.v3s > 0) { t.v3s += +g.v3s; t.thru += +g.thru || 0; t.impVid += +g.impressoes || 0; }
  }
  function addSale(t, v) {
    if (v.valida === 1) { t.vendas++; t.comissao += Number(v.comissao) || 0; t.fat += Number(v.preco) || 0; if (semOrigem(v)) t.semOrigem++; }
    else if (v.valida === -1) t.estornos++;
  }
  function totals(f) {
    const t = zero();
    f.gasto.forEach(g => addSpend(t, g));
    f.vendas.forEach(v => addSale(t, v));
    return derive(t);
  }
  /** Soma linhas já agregadas (para totais só do que está visível no filtro "Só ativas"). */
  function sumRows(rows) {
    const t = zero();
    (rows || []).forEach(r => {
      t.gasto += +r.gasto || 0; t.imp += +r.imp || 0; t.cliques += +r.cliques || 0;
      t.vendas += +r.vendas || 0; t.comissao += +r.comissao || 0; t.estornos += +r.estornos || 0;
      t.fat += +r.fat || 0; t.alc += +r.alc || 0; t.lp += +r.lp || 0; t.ck += +r.ck || 0;
      t.freqPeso += +r.freqPeso || ((+r.freq || 0) * (+r.imp || 0));
      t.v3s += +r.v3s || 0; t.thru += +r.thru || 0; t.impVid += +r.impVid || 0;
    });
    return derive(t);
  }
  /** level: campanha | conjunto | anuncio — mesma agregação das abas da planilha */
  function byLevel(f, level) {
    const key = { campanha: 'campaign_id', conjunto: 'adset_id', anuncio: 'ad_id' }[level];
    const nm = { campanha: 'campanha', conjunto: 'conjunto', anuncio: 'anuncio' }[level];
    const agg = {};
    const get = (id, g) => (agg[id] = agg[id] || Object.assign(zero(), { id, nome: '', camp: '', conj: '', campId: '', conjId: '' }, {}));
    const fill = (a, x) => { a.nome = a.nome || x[nm] || ''; a.camp = a.camp || x.campanha || ''; a.conj = a.conj || x.conjunto || ''; a.campId = a.campId || x.campaign_id || ''; a.conjId = a.conjId || x.adset_id || ''; };
    f.gasto.forEach(g => { const id = g[key]; if (!id) return; const a = get(id); fill(a, g); addSpend(a, g); });
    f.vendas.forEach(v => { const id = v[key] || '(sem origem)'; const a = get(id); if (id === '(sem origem)') a.nome = 'Sem origem'; else fill(a, v); addSale(a, v); });
    return Object.keys(agg).map(k => derive(agg[k]));
  }
  function byDay(f, ini, fim) {
    const days = {}; for (let d = ini; d <= fim; d = addDays(d, 1)) days[d] = Object.assign(zero(), { dia: d });
    f.gasto.forEach(g => { if (days[g.dia]) addSpend(days[g.dia], g); });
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

  // ---------- Merece atenção (alertas automáticos no período selecionado) ----------
  const ATENCAO_PADRAO = {
    gasto_min: 40, cpa_alvo: 0,
    sem_venda_am: 1, sem_venda_vm: 1.5,
    cpa_am: 1.3, cpa_vm: 1.6,
    ctr_am: 0.7, ctr_vm: 0.5,
    cpc_am: 1.4, cpc_vm: 1.8,
    cpm_am: 1.4, cpm_vm: 1.8,
    queda_am: 0.3, queda_vm: 0.5,
    freq_am: 3, freq_vm: 4.5,
    conv_ck_am: 0.7, conv_ck_vm: 0.45,
    compra_ck_am: 0.55, compra_ck_vm: 0.3,
    checkouts_min: 5, imp_min: 1000, cliques_min: 30,
    push: false, max: 8
  };
  const ATENCAO_CAMPOS = Object.keys(ATENCAO_PADRAO);
  function atencaoNum(v, def, mn, mx) {
    if (v === undefined || v === null || v === '') return def;
    if (typeof v === 'boolean') return v;
    const x = Number(String(v).replace(',', '.'));
    if (!isFinite(x)) return def;
    return Math.max(mn, Math.min(mx, x));
  }
  /** Mescla o que veio do servidor (e, se houver, o CPA máximo das regras da IA) com os padrões. */
  function atencaoCfg(raw, iaRegras) {
    const src = raw || {}, out = {};
    const lim = { gasto_min: [0, 100000], cpa_alvo: [0, 100000], sem_venda_am: [0.2, 10], sem_venda_vm: [0.2, 10],
      cpa_am: [1, 10], cpa_vm: [1, 10], ctr_am: [0.05, 1], ctr_vm: [0.05, 1], cpc_am: [1, 10], cpc_vm: [1, 10],
      cpm_am: [1, 10], cpm_vm: [1, 10], queda_am: [0.05, 0.95], queda_vm: [0.05, 0.95], freq_am: [1, 20], freq_vm: [1, 20],
      conv_ck_am: [0.05, 1], conv_ck_vm: [0.05, 1], compra_ck_am: [0.05, 1], compra_ck_vm: [0.05, 1],
      checkouts_min: [1, 100], imp_min: [0, 1e7], cliques_min: [0, 1e6], max: [1, 20] };
    ATENCAO_CAMPOS.forEach(k => {
      if (k === 'push') out.push = src.push === true || src.push === 'true';
      else { const d = ATENCAO_PADRAO[k], r = lim[k] || [0, 1e9]; out[k] = atencaoNum(src[k], d, r[0], r[1]); }
    });
    if (!out.cpa_alvo && iaRegras && iaRegras.cpa_max) out.cpa_alvo = atencaoNum(iaRegras.cpa_max, 0, 0, 100000);
    if (out.sem_venda_vm < out.sem_venda_am) out.sem_venda_vm = out.sem_venda_am;
    if (out.cpa_vm < out.cpa_am) out.cpa_vm = out.cpa_am;
    if (out.cpc_vm < out.cpc_am) out.cpc_vm = out.cpc_am;
    if (out.cpm_vm < out.cpm_am) out.cpm_vm = out.cpm_am;
    if (out.freq_vm < out.freq_am) out.freq_vm = out.freq_am;
    if (out.ctr_vm > out.ctr_am) out.ctr_vm = out.ctr_am;
    if (out.conv_ck_vm > out.conv_ck_am) out.conv_ck_vm = out.conv_ck_am;
    if (out.compra_ck_vm > out.compra_ck_am) out.compra_ck_vm = out.compra_ck_am;
    if (out.queda_vm < out.queda_am) out.queda_vm = out.queda_am;
    return out;
  }
  function atencaoBrl(v) {
    if (root.MOEDA && root.MOEDA.cod && root.MOEDA.cod() !== 'BRL') return (r2(v) < 0 ? '−' : '') + root.MOEDA.fmt(Math.abs(r2(v)));
    const n = r2(v), neg = n < 0, a = Math.abs(n).toFixed(2).split('.');
    a[0] = a[0].replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    return (neg ? '−' : '') + 'R$ ' + a[0] + ',' + a[1];
  }
  function atencaoPct(v) { return r2(v).toFixed(2).replace('.', ',') + '%'; }
  function atencaoNumFmt(v) { return r2(v).toFixed(2).replace('.', ','); }
  function atencaoAlvo(item, nivel) {
    return {
      nivel: nivel, nivel_label: nivel === 'anuncio' ? 'Anúncio' : nivel === 'conjunto' ? 'Conjunto' : 'Campanha',
      alvo_id: item.id, alvo_nome: item.nome || item.id,
      campanha_id: nivel === 'campanha' ? item.id : item.campId, campanha: nivel === 'campanha' ? item.nome : item.camp,
      conjunto_id: nivel === 'conjunto' ? item.id : item.conjId, conjunto: nivel === 'conjunto' ? item.nome : item.conj
    };
  }
  function atencaoItem(base, regra, sev, titulo, metrica, valor, valorFmt, ref, refFmt, refLabel, dica) {
    return Object.assign({}, base, {
      id: base.nivel + ':' + base.alvo_id + ':' + regra,
      regra: regra, severidade: sev, titulo: titulo, metrica: metrica,
      valor: valor, valor_fmt: valorFmt, ref: ref, ref_fmt: refFmt, ref_label: refLabel, dica: dica
    });
  }
  function atencaoSevAcima(ratio, am, vm) { return ratio >= vm ? 'vermelho' : ratio >= am ? 'amarelo' : null; }
  function atencaoSevAbaixo(ratio, am, vm) { return ratio <= vm ? 'vermelho' : ratio <= am ? 'amarelo' : null; }

  function julgarAtencao(item, ctx) {
    const { cfg, conta, cpaAlvo, prevMap } = ctx;
    const out = [], base = atencaoAlvo(item, ctx.nivel);
    const temCtr = item.imp >= cfg.imp_min && conta.ctr != null;
    const temCpc = item.cliques >= cfg.cliques_min && conta.cpc != null;
    const temCpm = item.imp >= cfg.imp_min && conta.cpm != null;

    if (item.vendas === 0 && cpaAlvo > 0) {
      const x = item.gasto / cpaAlvo, sev = atencaoSevAcima(x, cfg.sem_venda_am, cfg.sem_venda_vm);
      if (sev) out.push(atencaoItem(base, 'gasto_sem_venda', sev, 'Gastou sem vender', 'Gasto', item.gasto, atencaoBrl(item.gasto), cpaAlvo, atencaoBrl(cpaAlvo),
        (ctx.cpaAlvoOrigem || 'CPA de referência') + ' × ' + atencaoNumFmt(x),
        sev === 'vermelho'
          ? 'Considere pausar ou estreitar o público: já gastou o equivalente a ' + atencaoNumFmt(x) + ' vendas e nenhuma entrou.'
          : 'Fique de olho. Se chegar perto de ' + atencaoBrl(cpaAlvo * cfg.sem_venda_vm) + ' sem venda, pause ou troque o criativo/público.'));
    }
    if (item.vendas > 0 && item.cpa != null && cpaAlvo > 0) {
      const x = item.cpa / cpaAlvo, sev = atencaoSevAcima(x, cfg.cpa_am, cfg.cpa_vm);
      if (sev) out.push(atencaoItem(base, 'cpa_alto', sev, 'CPA caro', 'CPA', item.cpa, atencaoBrl(item.cpa), cpaAlvo, atencaoBrl(cpaAlvo),
        (ctx.cpaAlvoOrigem || 'referência') + ' × ' + atencaoNumFmt(x),
        'O custo por venda está acima da referência. Revise público e criativo antes de subir o orçamento.'));
    }
    if (item.vendas > 0 && item.ck >= cfg.checkouts_min && conta.taxa_compra != null && item.taxa_compra != null) {
      const x = item.taxa_compra / (conta.taxa_compra || 1), sev = atencaoSevAbaixo(x, cfg.compra_ck_am, cfg.compra_ck_vm);
      if (sev) out.push(atencaoItem(base, 'discrepancia', sev, 'Checkouts sem venda', 'Vendas / checkout', item.taxa_compra, atencaoPct(item.taxa_compra), conta.taxa_compra, atencaoPct(conta.taxa_compra),
        'média da conta × ' + atencaoNumFmt(x),
        'O Meta registra checkouts, mas a Hotmart confirma poucas vendas. Confira o checkout, o pixel e se as vendas estão ficando sem origem.'));
    }
    if (!(item.vendas === 0 && out.some(a => a.regra === 'gasto_sem_venda')) && item.lp >= 40 && item.ck >= 0 && conta.taxa_checkout != null && item.taxa_checkout != null) {
      const x = item.taxa_checkout / (conta.taxa_checkout || 1), sev = atencaoSevAbaixo(x, cfg.conv_ck_am, cfg.conv_ck_vm);
      if (sev) out.push(atencaoItem(base, 'conv_checkout', sev, 'Pouca gente no checkout', 'Página → checkout', item.taxa_checkout, atencaoPct(item.taxa_checkout), conta.taxa_checkout, atencaoPct(conta.taxa_checkout),
        'média da conta × ' + atencaoNumFmt(x),
        'A página recebe visitas, mas pouca gente inicia o pagamento. Revise a oferta, a velocidade e se o anúncio promete o que a página entrega.'));
    }
    if (temCtr && item.ctr != null) {
      const x = item.ctr / (conta.ctr || 1), sev = atencaoSevAbaixo(x, cfg.ctr_am, cfg.ctr_vm);
      if (sev) out.push(atencaoItem(base, 'ctr_baixo', sev, 'CTR baixo', 'CTR (link)', item.ctr, atencaoPct(item.ctr), conta.ctr, atencaoPct(conta.ctr),
        'média da conta × ' + atencaoNumFmt(x),
        'O anúncio está chamando pouca atenção. Teste um criativo ou gancho novo antes de aumentar o orçamento.'));
    }
    if (temCpc && item.cpc != null && !out.some(a => a.regra === 'ctr_baixo')) {
      const x = item.cpc / (conta.cpc || 1), sev = atencaoSevAcima(x, cfg.cpc_am, cfg.cpc_vm);
      if (sev) out.push(atencaoItem(base, 'cpc_alto', sev, 'CPC caro', 'CPC', item.cpc, atencaoBrl(item.cpc), conta.cpc, atencaoBrl(conta.cpc),
        'média da conta × ' + atencaoNumFmt(x),
        'Você está pagando caro no clique. Melhore o CTR (criativo) ou ajuste o lance e o público.'));
    }
    if (temCpm && item.cpm != null) {
      const x = item.cpm / (conta.cpm || 1), sev = atencaoSevAcima(x, cfg.cpm_am, cfg.cpm_vm);
      if (sev) out.push(atencaoItem(base, 'cpm_alto', sev, 'CPM caro', 'CPM', item.cpm, atencaoBrl(item.cpm), conta.cpm, atencaoBrl(conta.cpm),
        'média da conta × ' + atencaoNumFmt(x),
        'O leilão está caro. Tente um público um pouco mais amplo ou revise a relevância do anúncio.'));
    }
    if (item.freq != null && item.imp >= cfg.imp_min) {
      const sev = item.freq >= cfg.freq_vm ? 'vermelho' : item.freq >= cfg.freq_am ? 'amarelo' : null;
      if (sev) out.push(atencaoItem(base, 'frequencia_alta', sev, 'Frequência alta', 'Frequência', item.freq, atencaoNumFmt(item.freq), cfg.freq_am, atencaoNumFmt(cfg.freq_am),
        'limite de atenção',
        'O mesmo público está vendo o anúncio demais. Troque o criativo ou expanda o público.'));
    }
    const prev = prevMap[item.id];
    if (prev && prev.cliques >= cfg.cliques_min && item.cliques >= 0 && prev.gasto > 0) {
      const queda = (prev.cliques - item.cliques) / prev.cliques;
      const gastoEstavel = item.gasto >= prev.gasto * 0.8;
      const sev = gastoEstavel ? atencaoSevAcima(queda, cfg.queda_am, cfg.queda_vm) : null;
      if (sev) out.push(atencaoItem(base, 'queda_cliques', sev, 'Queda de cliques', 'Cliques (link)', item.cliques, String(item.cliques), prev.cliques, String(prev.cliques),
        'período anterior (' + atencaoPct(queda * 100) + ' a menos)',
        'Os cliques caíram mesmo com gasto parecido. Confira se o anúncio foi limitado, se a frequência subiu ou se o criativo cansou.'));
    }
    const peso = a => (a.severidade === 'vermelho' ? 2 : 1);
    out.sort((a, b) => peso(b) - peso(a));
    return out.slice(0, 2);
  }

  /**
   * Alertas do período (ini/fim), comparados com a média da conta no mesmo período e com o período anterior (queda).
   * extra: { camp, adset } para respeitar os filtros do painel; iaRegras para herdar cpa_max.
   */
  function atencao(data, r, rawCfg, extra) {
    extra = extra || {};
    const cfg = atencaoCfg(rawCfg, extra.iaRegras);
    const f = filter(data, { ini: r.ini, fim: r.fim, camp: extra.camp || '', adset: extra.adset || '' });
    const prevR = previous(r);
    const fp = filter(data, { ini: prevR.ini, fim: prevR.fim, camp: extra.camp || '', adset: extra.adset || '' });
    const conta = totals(f);
    let cpaAlvo = cfg.cpa_alvo, cpaAlvoOrigem = 'CPA definido por você';
    if (!cpaAlvo && conta.vendas) { cpaAlvo = conta.cpa; cpaAlvoOrigem = 'CPA médio da conta'; }
    if (!cpaAlvo && conta.vendas && conta.fat) { cpaAlvo = r2(conta.fat / conta.vendas); cpaAlvoOrigem = 'ticket médio da conta'; }
    if (!cpaAlvo) {
      const f7 = filter(data, { ini: addDays(r.fim, -6), fim: r.fim });
      const t7 = totals(f7);
      if (t7.vendas) { cpaAlvo = t7.cpa; cpaAlvoOrigem = 'CPA médio dos últimos 7 dias'; }
      if (!cpaAlvo && t7.fat && t7.vendas) { cpaAlvo = r2(t7.fat / t7.vendas); cpaAlvoOrigem = 'ticket médio dos últimos 7 dias'; }
    }
    const prevPor = {};
    ['campanha', 'conjunto', 'anuncio'].forEach(nivel => byLevel(fp, nivel).forEach(x => { prevPor[nivel + ':' + x.id] = x; }));
    const alertas = [];
    const analisar = (nivel, item) => {
      if (!item.id || item.id === '(sem origem)' || item.gasto < cfg.gasto_min) return;
      const ctx = { cfg, conta, cpaAlvo, cpaAlvoOrigem, nivel, prevMap: {} };
      const prev = prevPor[nivel + ':' + item.id]; if (prev) ctx.prevMap[item.id] = prev;
      julgarAtencao(item, ctx).forEach(a => alertas.push(a));
    };
    byLevel(f, 'campanha').forEach(x => analisar('campanha', x));
    byLevel(f, 'conjunto').forEach(x => analisar('conjunto', x));
    byLevel(f, 'anuncio').forEach(x => analisar('anuncio', x));
    const peso = a => (a.severidade === 'vermelho' ? 1000 : 0) + (a.valor && a.ref ? Math.abs(a.valor / a.ref) : 0);
    // Preferência: se campanha e anúncio/conjunto repetem a mesma regra, fica o mais específico (anúncio > conjunto > campanha) quando o gasto do filho explica o problema.
    // Campanha sempre entra (é o recado principal). Anúncio/conjunto entra se a regra for outra
    // ou se for o ponto exato do problema (gastou sem vender, frequência, ou a métrica bem pior).
    const uniq = [];
    const campRegra = {};
    alertas.filter(a => a.nivel === 'campanha').forEach(a => { campRegra[a.campanha_id + ':' + a.regra] = a; uniq.push(a); });
    alertas.filter(a => a.nivel !== 'campanha').forEach(a => {
      const k = (a.campanha_id || '') + ':' + a.regra;
      const pai = campRegra[k];
      if (pai && a.regra !== 'gasto_sem_venda' && a.regra !== 'frequencia_alta' && a.regra !== 'queda_cliques') {
        const perto = pai.valor ? Math.abs(a.valor - pai.valor) / Math.abs(pai.valor) : 0;
        if (a.severidade === pai.severidade && perto < 0.12) return; // conjunto/anúncio só ecoa a campanha
        const piora = a.ref ? Math.abs((a.valor / a.ref) - 1) : 0, pioraPai = pai.ref ? Math.abs((pai.valor / pai.ref) - 1) : 0;
        if (piora < pioraPai * 1.15) return;
      }
      uniq.push(a);
    });
    uniq.sort((a, b) => (b.severidade === 'vermelho') - (a.severidade === 'vermelho') || peso(b) - peso(a));
    const lista = uniq.slice(0, cfg.max);
    const candidatas = byLevel(f, 'campanha').filter(x => x.id !== '(sem origem)' && x.gasto >= cfg.gasto_min).length;
    return { alertas: lista, cfg: cfg, cpa_alvo: cpaAlvo || null, cpa_alvo_origem: cpaAlvo ? cpaAlvoOrigem : '',
      media: { cpa: conta.cpa, ctr: conta.ctr, cpc: conta.cpc, cpm: conta.cpm, taxa_checkout: conta.taxa_checkout, taxa_compra: conta.taxa_compra },
      analisadas: candidatas, periodo: r };
  }

  /** v1.9: o servidor manda o gasto compacto (colunas + nomes à parte, ~70% menor). Volta para a lista de objetos de sempre. */
  function decodificar(d) {
    if (!d || d.gasto_fmt !== 2 || !Array.isArray(d.gasto_cols)) return d;
    const cols = d.gasto_cols, nm = d.gasto_nomes || { c: {}, s: {}, a: {} };
    d.gasto = (d.gasto || []).map(row => {
      const o = {}; cols.forEach((k, i) => { o[k] = row[i]; });
      ['campaign_id', 'adset_id', 'ad_id'].forEach(k => { o[k] = String(o[k] == null ? '' : o[k]); });
      o.campanha = (nm.c || {})[o.campaign_id] || ''; o.conjunto = (nm.s || {})[o.adset_id] || ''; o.anuncio = (nm.a || {})[o.ad_id] || '';
      if (o.gasto_orig == null) delete o.gasto_orig; if (o.moeda == null) delete o.moeda;
      if (o.v3s == null) delete o.v3s; if (o.thru == null) delete o.thru;
      return o;
    });
    delete d.gasto_fmt; delete d.gasto_cols; delete d.gasto_nomes;
    return d;
  }

  // ---------- v1.12: nomes legíveis ----------
  const PLAT = { facebook: 'Facebook', fb: 'Facebook', instagram: 'Instagram', ig: 'Instagram', messenger: 'Messenger', audience_network: 'Audience Network', an: 'Audience Network', audience: 'Audience Network', threads: 'Threads', whatsapp: 'WhatsApp', oculus: 'Meta Quest' };
  const POS = [[/explore_grid|explore_home/, 'Explorar (grade)'], [/explore/, 'Explorar'], [/profile_reels/, 'Reels do perfil'], [/profile_feed|profile/, 'Feed do perfil'], [/reels_overlay|overlay/, 'Anúncios nos Reels'],
    [/reels/, 'Reels'], [/stor(y|ies)/, 'Stories'], [/marketplace/, 'Marketplace'], [/right_?(hand_)?column/, 'Coluna da direita'], [/instream|in_stream/, 'Vídeos in-stream'],
    [/video_feeds/, 'Feed de vídeos'], [/search/, 'Resultados da busca'], [/inbox/, 'Caixa de entrada'], [/notification/, 'Notificações'], [/rewarded/, 'Vídeo premiado'],
    [/classic|native|banner|interstitial/, 'Apps e sites'], [/status/, 'Status'], [/feed/, 'Feed']];
  /** posicionamento legível: (plataforma, posição) do Meta ou o valor do {{placement}} (ex.: "Instagram_Stories", "Facebook_Mobile_Feed") */
  function posicaoNome(plat, pos) {
    let p = String(plat || '').toLowerCase().trim(), q = String(pos || '').toLowerCase().trim();
    if (/\{\{|%7B/i.test(p + q)) return '';                                     // macro não preenchida ({{placement}})
    if (/^(others?|outros|unknown|desconhecido)$/.test(p) && !q) return 'Outros';
    if (!q && p) { const t = p.replace(/[\s-]+/g, '_'); const m = t.match(/^(facebook|fb|instagram|ig|messenger|audience_network|audience|an|threads|whatsapp)(?:_|$)(.*)$/); if (m) { p = m[1]; q = m[2]; } else { q = t; p = ''; } }
    q = q.replace(/[\s-]+/g, '_').replace(/^(facebook|instagram|messenger|threads|whatsapp)_/, '').replace(/(^|_)(mobile|desktop|app)(?=_|$)/g, '$1');
    const pl = PLAT[p.replace(/[\s-]+/g, '_')] || (p ? p.charAt(0).toUpperCase() + p.slice(1) : '');
    if (!q || q === 'unknown') return pl || 'Outros';
    const hit = POS.find(x => x[0].test(q));
    const ps = hit ? hit[1] : q.replace(/_+/g, ' ').trim().replace(/^./, c => c.toUpperCase());
    return pl ? pl + ' ' + ps : ps;
  }
  const UF_NOME = { ACRE: 'AC', ALAGOAS: 'AL', AMAPA: 'AP', AMAZONAS: 'AM', BAHIA: 'BA', CEARA: 'CE', 'DISTRITO FEDERAL': 'DF', 'FEDERAL DISTRICT': 'DF', 'ESPIRITO SANTO': 'ES', GOIAS: 'GO',
    MARANHAO: 'MA', 'MATO GROSSO': 'MT', 'MATO GROSSO DO SUL': 'MS', 'MINAS GERAIS': 'MG', PARA: 'PA', PARAIBA: 'PB', PARANA: 'PR', PERNAMBUCO: 'PE', PIAUI: 'PI', 'RIO DE JANEIRO': 'RJ',
    'RIO GRANDE DO NORTE': 'RN', 'RIO GRANDE DO SUL': 'RS', RONDONIA: 'RO', RORAIMA: 'RR', 'SANTA CATARINA': 'SC', 'SAO PAULO': 'SP', SERGIPE: 'SE', TOCANTINS: 'TO' };
  /** "São Paulo (state)" / "Federal District" / "SP" → "SP" (vazio se não for estado do Brasil) */
  function ufDeNome(v) {
    const t = String(v || '').trim(); if (/^[A-Za-z]{2}$/.test(t)) return Object.values(UF_NOME).indexOf(t.toUpperCase()) >= 0 ? t.toUpperCase() : '';
    const k = t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/\((STATE|ESTADO)\)/g, '').replace(/\s+/g, ' ').trim();
    return UF_NOME[k] || '';
  }

  root.Calc = { posicaoNome, ufDeNome, decodificar, r2, addDays, diffDays, dayToDate, range, previous, filter, totals, sumRows, byLevel, byDay, byHour, byWeekday, campaigns, semOrigem, atencao, atencaoCfg, ATENCAO_PADRAO, atencaoBrl, atencaoPct };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.Calc;
})(typeof window !== 'undefined' ? window : (typeof module !== 'undefined' ? module.exports = {} : this));
