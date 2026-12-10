/* v1.12 — Análise do criativo: retenção do vídeo (curva do Meta + maiores quedas) e análise com IA (Gemini) por trecho.
   Abre pelo botão "🎬 Analisar criativo" na aba Anúncios e no Ranking de criativos. A IA só roda no botão; a última análise
   fica guardada na planilha (aba Criativos_IA) e aparece na hora quando você abre de novo. */
(function () {
  'use strict';
  const R = () => window.RHM || {};
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const MO = () => window.MOEDA;
  const brl = v => v == null ? '—' : (MO() ? MO().fmt(MO().daBRL(v)) : 'R$ ' + Number(v).toLocaleString('pt-BR', { minimumFractionDigits: 2 }));
  const n0 = v => v == null ? '—' : Number(v).toLocaleString('pt-BR', { maximumFractionDigits: 0 });
  const n1 = v => v == null ? '—' : Number(v).toLocaleString('pt-BR', { maximumFractionDigits: 1 });
  const pc = v => v == null ? '—' : n1(v) + '%';
  const seg = s => { s = Number(s) || 0; return s >= 60 ? Math.floor(s / 60) + ':' + String(Math.round(s % 60)).padStart(2, '0') : n1(s) + ' s'; };
  const st = { aberto: null, dados: null, erro: '', analisando: false, erroIA: '', chart: null, memo: {} };
  const NOTA = { otimo: ['Ótimo', 'ok'], bom: ['Bom', 'ok'], atencao: ['Atenção', 'warn'], fraco: ['Fraco', 'bad'] };
  const AV = { manter: ['Manter', 'ok'], mudar: ['Mudar', 'bad'], observar: ['Observar', 'warn'] };
  const MIDIA = { video_inteiro: 'o vídeo inteiro', miniaturas: 'miniaturas do vídeo (o token não pôde baixar o arquivo)', capa: 'a capa do vídeo (o token não pôde baixar o arquivo)', imagem: 'a imagem do anúncio',
    sem_midia: 'só os números (não consegui baixar a mídia)', video_grande: '', sem_source: '', sem_permissao_video: '', midia_recusada: 'só os números (o Gemini recusou a mídia)' };

  // ---------- modo exemplo ----------
  const rnd = k => { let h = 2166136261; for (const c of k) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return ((h >>> 0) % 1000) / 1000; };
  function demoDados(ad) {
    const f = R().filtrado(), linhas = f.gasto.filter(g => g.ad_id === ad.id);
    const t = linhas.reduce((a, g) => { a.gasto += +g.gasto || 0; a.imp += +g.impressoes || 0; a.cl += +g.cliques_link || 0; a.v3 += +g.v3s || 0; a.th += +g.thru || 0; return a; }, { gasto: 0, imp: 0, cl: 0, v3: 0, th: 0 });
    const video = t.v3 > 0, dur = video ? 15 + Math.round(rnd(ad.id) * 30) : null;
    const plays = Math.round(t.v3 * 1.6), segs = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 20, 25, 30, 40, 50, 60].filter(s => !dur || s <= dur);
    let p = 100; const curva = segs.map((s, i) => { if (i) { const k = s <= 3 ? 0.74 + rnd(ad.id + s) * 0.12 : s === 8 ? 0.84 : 0.93 + rnd(ad.id + s) * 0.05; p = Math.max(1, p * k); } return { s, f: segs[i + 1] || dur || 60, pct: Math.round(p * 10) / 10 }; });
    const quedas = []; for (let i = 1; i < curva.length; i++) quedas.push({ ini: curva[i - 1].s, fim: curva[i].s, perda: Math.round((curva[i - 1].pct - curva[i].pct) * 10) / 10, de: curva[i - 1].pct, para: curva[i].pct });
    quedas.sort((a, b) => b.perda - a.perda);
    const pctAt = x => { const s = dur * x / 100; const pt = curva.filter(c => c.s <= s).slice(-1)[0]; return pt ? pt.pct : null; };
    return { ok: true, demo: true, ad: { id: ad.id, nome: ad.nome }, periodo: R().periodo(), midia: { tipo: video ? 'video' : 'imagem', thumb: '', duracao: dur },
      metricas: { gasto: Math.round(t.gasto * 100) / 100, imp: t.imp, cliques: t.cl, ctr: t.imp ? Math.round(t.cl / t.imp * 10000) / 100 : null, v3s: t.v3, thru: t.th, plays: video ? plays : 0,
        gancho: video && t.imp ? Math.round(t.v3 / t.imp * 1000) / 10 : null, retencao: video && t.v3 ? Math.round(t.th / t.v3 * 1000) / 10 : null, tempo_medio_s: video ? Math.round(dur * 0.31 * 10) / 10 : null,
        pcts: video ? [25, 50, 75, 95, 100].map(x => ({ p: x, pct: pctAt(x), s: Math.round(dur * x) / 100 })) : [] },
      curva: video ? curva : [], quedas: video ? quedas.slice(0, 3) : [], gemini: true, modelo: 'gemini-3.8-flash', analise: st.memo['demo' + ad.id] || null };
  }
  function demoAnalise(d) {
    const v = d.midia.tipo === 'video', q = d.quedas[0] || { ini: 0, fim: 3 };
    return { criado_em: (R().data().gerado_em || ''), modelo: 'gemini-3.8-flash (exemplo)', midia: v ? 'video_inteiro' : 'imagem', nota: v && d.metricas.gancho > 25 ? 'bom' : 'atencao',
      resumo: v ? 'Exemplo: o gancho segura bem quem para de rolar, mas a maior perda acontece entre ' + q.ini + ' e ' + q.fim + ' s, quando o vídeo sai da dor e entra na explicação. A oferta aparece tarde.' : 'Exemplo: imagem limpa, mas a promessa está pequena e o CTR abaixo da média da conta.',
      gancho: v ? 'Frase de abertura forte e rosto em close: manter. Teste colocar o texto da promessa na tela já no primeiro segundo.' : '—',
      cta: 'O convite para clicar só aparece no fim. Repita o CTA no meio do vídeo e na legenda.',
      manter: v ? ['Abertura com a dor (“conta no vermelho”) nos 2 primeiros segundos', 'Legenda grande e contrastante', 'Prova social com print aos 12 s'] : ['Cores da marca', 'Foto real do produto'],
      mudar: v ? ['Cortar a explicação longa entre ' + q.ini + ' e ' + q.fim + ' s', 'Mostrar o preço/oferta antes dos 15 s', 'Trocar a música de fundo por uma mais rápida'] : ['Aumentar a promessa no topo da imagem', 'Incluir um selo de garantia'],
      trechos: v ? [{ inicio_s: 0, fim_s: 3, titulo: 'Gancho', o_que_acontece: 'Close no rosto + frase da dor', avaliacao: 'manter', sugestao: 'Teste a mesma frase com texto na tela.' },
        { inicio_s: 3, fim_s: 8, titulo: 'Explicação', o_que_acontece: 'Fala longa sem corte', avaliacao: 'mudar', sugestao: 'Corte pela metade e use B-roll.' },
        { inicio_s: 8, fim_s: 15, titulo: 'Prova', o_que_acontece: 'Print de resultado de aluna', avaliacao: 'observar', sugestao: 'Traga a prova para antes dos 8 s em uma versão B.' }] : [],
      cliques_estimativa: 'Estimativa: pela queda suave depois da prova social, os cliques devem se concentrar entre 10 e 15 s. O Meta não informa cliques por segundo.',
      proximo_teste: 'Versão B com a oferta aos 6 s e o mesmo gancho.' };
  }

  // ---------- abrir / fechar ----------
  function caixa() {
    let ov = document.getElementById('criOv');
    if (!ov) {
      ov = document.createElement('div'); ov.id = 'criOv'; ov.className = 'cri-ov'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-label', 'Análise do criativo');
      ov.innerHTML = '<div class="cri-box"><div class="cri-head"><b id="criTit">Análise do criativo</b><button type="button" class="cri-x" data-cri-acao="fechar" aria-label="Fechar">✕</button></div><div class="cri-corpo" id="criCorpo"></div></div>';
      document.body.appendChild(ov);
      ov.addEventListener('click', e => { if (e.target === ov) fechar(); });
    }
    return ov;
  }
  function fechar() { const ov = document.getElementById('criOv'); if (st.chart) { try { st.chart.destroy(); } catch (e) {} st.chart = null; } if (ov) ov.remove(); st.aberto = null; document.documentElement.classList.remove('cri-aberto'); }
  async function abrir(ad) {
    st.aberto = ad; st.dados = null; st.erro = ''; st.erroIA = ''; st.analisando = false;
    caixa(); document.documentElement.classList.add('cri-aberto'); desenhar();
    try {
      let j;
      if (!(R().live && R().live())) { await new Promise(ok => setTimeout(ok, 200)); j = demoDados(ad); }
      else {
        const r = R().periodo();
        j = await R().post('cri_dados', { ad_id: ad.id, conta: ad.conta, ini: r.ini, fim: r.fim });
        if (!j || !j.ok) throw new Error((j && (j.mensagem || (j.erro === 'acao' ? R().erroTexto('acao') : j.erro))) || 'resposta');
      }
      if (st.aberto !== ad) return;
      st.dados = j;
    } catch (e) { if (st.aberto !== ad) return; st.erro = R().erroTexto ? R().erroTexto(e.message) : e.message; }
    desenhar();
  }
  async function analisar() {
    const d = st.dados; if (!d || st.analisando) return;
    st.analisando = true; st.erroIA = ''; desenhar();
    try {
      let an;
      if (d.demo) { await new Promise(ok => setTimeout(ok, 700)); an = demoAnalise(d); st.memo['demo' + d.ad.id] = an; }
      else {
        const j = await R().post('cri_analisar', { ad_id: d.ad.id, conta: st.aberto.conta || d.ad.conta, ini: d.periodo.ini, fim: d.periodo.fim });
        if (!j || !j.ok) throw new Error((j && (j.mensagem || j.erro)) || 'resposta');
        an = j.analise;
      }
      if (st.dados === d) d.analise = an;
    } catch (e) { st.erroIA = R().erroTexto ? R().erroTexto(e.message) : e.message; }
    st.analisando = false; desenhar();
  }

  // ---------- desenho ----------
  function chips(m, video) {
    const vc = (t, v) => R().vidCls ? R().vidCls(t, v) : '';
    const it = [['Gasto', brl(m.gasto), ''], ['Impressões', n0(m.imp), ''], ['CTR (link)', pc(m.ctr), '']];
    if (video) it.unshift(['Gancho', pc(m.gancho), vc('g', m.gancho), '3 s ÷ impressões'], ['Retenção', pc(m.retencao), vc('r', m.retencao), 'ThruPlay ÷ 3 s']);
    if (video) it.push(['Reproduções', n0(m.plays), ''], ['Tempo médio', m.tempo_medio_s ? seg(m.tempo_medio_s) : '—', '']);
    return '<div class="cri-chips">' + it.map(x => `<div class="cri-chip"><span>${x[0]}</span><b class="${x[2]}">${x[1]}</b>${x[3] ? `<small>${x[3]}</small>` : ''}</div>`).join('') + '</div>';
  }
  function rotSeg(p) { return p.f && p.f - p.s > 1 ? p.s + '–' + p.f + 's' : p.s + 's'; }
  function analiseHtml(an) {
    const nt = NOTA[an.nota] || NOTA.atencao;
    const lista = (t, l, c) => l && l.length ? `<div class="cri-l ${c}"><b>${t}</b><ul>${l.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>` : '';
    const tr = (an.trechos || []).map(x => { const a = AV[x.avaliacao] || AV.observar; return `<div class="cri-tr ${a[1]}"><div class="cri-tr-t"><span class="cri-tr-s">${x.fim_s ? seg(x.inicio_s) + ' – ' + seg(x.fim_s) : ''}</span><b>${esc(x.titulo)}</b><span class="badge ${a[1]}">${a[0]}</span></div>
      <p>${esc(x.o_que_acontece)}</p>${x.sugestao ? `<p class="cri-sug">👉 ${esc(x.sugestao)}</p>` : ''}</div>`; }).join('');
    const md = String(an.midia || '').split(',').map(k => MIDIA[k]).filter(Boolean)[0] || '';
    return `<div class="cri-an"><div class="cri-an-top"><span class="badge ${nt[1]}">${nt[0]}</span><p>${esc(an.resumo)}</p></div>
      ${an.gancho && an.gancho !== '—' ? `<p class="cri-p"><b>Gancho:</b> ${esc(an.gancho)}</p>` : ''}${an.cta ? `<p class="cri-p"><b>Chamada para ação:</b> ${esc(an.cta)}</p>` : ''}
      <div class="cri-ls">${lista('✅ Manter', an.manter, 'ok')}${lista('✏️ Mudar', an.mudar, 'bad')}</div>
      ${tr ? `<h4>Por trecho</h4><div class="cri-trs">${tr}</div>` : ''}
      ${an.cliques_estimativa ? `<div class="cri-est"><b>Onde as pessoas clicam <span class="badge warn">estimativa</span></b><p>${esc(an.cliques_estimativa)}</p><small>O Meta não informa cliques por segundo do vídeo; isto é uma estimativa da IA a partir da curva de retenção.</small></div>` : ''}
      ${an.proximo_teste ? `<p class="cri-p"><b>Próximo teste:</b> ${esc(an.proximo_teste)}</p>` : ''}
      <p class="muted cri-meta">Análise de ${esc(String(an.criado_em || '').replace(/^(\d{4})-(\d\d)-(\d\d) /, '$3/$2/$1 às '))} · ${esc(an.modelo || '')}${an.periodo ? ' · período ' + esc(String(an.periodo.ini).slice(8, 10) + '/' + String(an.periodo.ini).slice(5, 7)) + ' a ' + esc(String(an.periodo.fim).slice(8, 10) + '/' + String(an.periodo.fim).slice(5, 7)) : ''}${md ? ' · a IA viu ' + esc(md) : ''}</p></div>`;
  }
  function desenhar() {
    const corpo = document.getElementById('criCorpo'); if (!corpo) return;
    const ad = st.aberto || {}, d = st.dados;
    document.getElementById('criTit').textContent = 'Análise do criativo' + (ad.nome ? ' · ' + ad.nome : '');
    if (st.chart) { try { st.chart.destroy(); } catch (e) {} st.chart = null; }
    if (st.erro) { corpo.innerHTML = `<p class="neg"><b>Não consegui ler os dados deste anúncio.</b></p><p class="muted">${esc(st.erro)}</p>`; return; }
    if (!d) { corpo.innerHTML = '<div class="loading">Lendo a retenção do vídeo no Meta…</div>'; return; }
    const m = d.metricas || {}, video = d.midia && d.midia.tipo === 'video';
    const thumb = d.midia && d.midia.thumb ? `<img class="cri-thumb" src="${esc(d.midia.thumb)}" alt="" referrerpolicy="no-referrer" onerror="this.remove()">` : '';
    let ret = '';
    if (video) {
      const qd = (d.quedas || []).map((q, i) => `<li><b>${q.ini}–${q.fim} s</b>: perdeu <b class="neg">${n1(q.perda)} pontos</b> (${n1(q.de)}% → ${n1(q.para)}% das reproduções)${i === 0 ? ' · <span class="neg">maior queda</span>' : ''}</li>`).join('');
      const pcts = (m.pcts || []).filter(x => x.pct != null).map(x => `<span><i>${x.p}%${x.s ? ' (' + seg(x.s) + ')' : ''}</i><b>${pc(x.pct)}</b></span>`).join('');
      ret = `<div class="cri-sec"><h4>Retenção do vídeo${d.midia.duracao ? ' <span class="sub">' + seg(d.midia.duracao) + '</span>' : ''}</h4>
        ${(d.curva || []).length ? '<div class="cri-graf"><canvas id="criChart" aria-label="Curva de retenção"></canvas></div>' : '<p class="muted">O Meta ainda não tem a curva de retenção deste vídeo no período (poucas reproduções).</p>'}
        ${qd ? `<ul class="cri-quedas">${qd}</ul>` : ''}${pcts ? `<div class="cri-pcts"><small class="muted">Assistiram até:</small>${pcts}</div>` : ''}</div>`;
    } else ret = `<div class="cri-sec"><h4>Anúncio de imagem</h4><p class="muted">Sem curva de retenção (só vídeo tem). A IA olha a imagem junto com o CTR${m.ctr != null ? ' (' + pc(m.ctr) + ')' : ''}.</p></div>`;
    let ia;
    if (!d.gemini) ia = `<div class="cri-sec cri-ia"><h4>✨ Análise com IA</h4><p class="muted">Para a IA analisar o criativo, coloque a chave do Gemini (grátis em <b>aistudio.google.com/apikey</b>) no Apps Script → ⚙️ Configurações do projeto → Propriedades do script, com o nome <b>GEMINI_API_KEY</b>. Depois é só voltar aqui e tocar em Analisar.</p></div>`;
    else {
      const btn = `<button type="button" class="btn ${d.analise ? 'ghost' : ''} cri-analisar" data-cri-acao="analisar" ${st.analisando ? 'disabled' : ''}>${st.analisando ? 'Analisando… (até 1 min)' : d.analise ? 'Analisar de novo' : '✨ Analisar com IA (' + esc(d.modelo || 'Gemini') + ')'}</button>`;
      ia = `<div class="cri-sec cri-ia"><h4>✨ Análise com IA</h4>${st.erroIA ? `<p class="neg">${esc(st.erroIA)}</p>` : ''}${d.analise ? analiseHtml(d.analise) : `<p class="muted">A IA ${video ? 'assiste ao vídeo (ou às miniaturas, se o Meta não liberar o arquivo)' : 'olha a imagem'} junto com ${video ? 'as quedas de retenção' : 'o CTR'} e diz o que manter e o que mudar${video ? ', por trecho de tempo' : ''}. Só roda quando você toca no botão; o resultado fica guardado.</p>`}${btn}</div>`;
    }
    corpo.innerHTML = `<div class="cri-topo">${thumb}<div><b>${esc(d.ad.nome || ad.nome || '')}</b><small class="muted">${video ? 'Vídeo' : 'Imagem'} · ${esc(String(d.periodo.ini).slice(8, 10) + '/' + String(d.periodo.ini).slice(5, 7))} a ${esc(String(d.periodo.fim).slice(8, 10) + '/' + String(d.periodo.fim).slice(5, 7))}${d.demo ? ' · dados de exemplo' : ''}</small></div></div>${chips(m, video)}${ret}${ia}`;
    const cv = document.getElementById('criChart');
    if (cv && window.Chart) {
      const pts = d.curva, quedaIni = {}; (d.quedas || []).forEach(q => { quedaIni[q.fim] = true; });
      st.chart = new window.Chart(cv, { type: 'line', data: { labels: pts.map(rotSeg), datasets: [{ label: '% das reproduções', data: pts.map(p => p.pct), borderColor: '#7c83ff', backgroundColor: 'rgba(124,131,255,.15)', fill: true, tension: .3, borderWidth: 2,
        pointRadius: pts.map(p => quedaIni[p.s] ? 5 : 2), pointBackgroundColor: pts.map(p => quedaIni[p.s] ? '#ff5d73' : '#7c83ff'), pointBorderColor: pts.map(p => quedaIni[p.s] ? '#ff5d73' : '#7c83ff') }] },
        options: { responsive: true, maintainAspectRatio: false, animation: false, plugins: { legend: { display: false }, tooltip: { callbacks: { label: c => ' ' + n1(c.parsed.y) + '% ainda assistindo' + (quedaIni[pts[c.dataIndex].s] ? ' · queda forte' : '') } } },
          scales: { y: { min: 0, max: 100, ticks: { callback: v => v + '%' }, grid: { color: '#1a2238' } }, x: { grid: { display: false }, ticks: { maxTicksLimit: 12 } } } } });
    }
  }

  document.addEventListener('click', e => {
    const b = e.target.closest ? e.target.closest('[data-cri],[data-cri-acao]') : null; if (!b) return;
    if (b.dataset.cri) { e.preventDefault(); e.stopPropagation(); abrir({ id: b.dataset.cri, conta: b.dataset.conta || '', nome: b.dataset.nome || '' }); return; }
    if (b.dataset.criAcao === 'fechar') fechar();
    if (b.dataset.criAcao === 'analisar') analisar();
  }, true);
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && st.aberto) fechar(); });
  window.CRIA = { abrir, fechar, _st: st, _demoDados: demoDados };
})();
