/* Aba "Análise IA": cartões de recomendação, feedback (Funcionou / Não funcionou), regras, histórico e "Copiar para IA".
   Modo exemplo: lê data/demo-ia.json. Modo ao vivo: fala com o Apps Script (ia_dados, ia_analisar, ia_feedback, ia_regras, ia_prompt). */
(function () {
  'use strict';
  const R = () => window.RHM || {};
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
  const n0 = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 });
  const n2 = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const money = v => v == null ? '—' : brl.format(v).replace(/\u00a0/g, ' ');
  const num = v => v == null ? '—' : n0.format(v);

  const NOTAS = { otima: ['Ótima', 'ok'], boa: ['Boa', 'ok'], atencao: ['Atenção', 'warn'], critica: ['Crítica', 'bad'] };
  const SEV = { critica: 'Crítica', alta: 'Alta', media: 'Média', baixa: 'Baixa', positiva: 'Oportunidade' };
  const ACAO = { pausar: ['⏸', 'Pausar'], escalar: ['📈', 'Escalar'], testar: ['🧪', 'Testar'], otimizar: ['🔧', 'Otimizar'], manter: ['✅', 'Manter'], aguardar: ['⏳', 'Aguardar'], corrigir_rastreamento: ['🛠', 'Corrigir rastreamento'] };
  const NIVEL = { campanha: 'Campanha', conjunto: 'Conjunto', anuncio: 'Anúncio', geral: 'Conta' };
  const ETAPA = { entrega: 'imp', criativo: 'cli', clique_pagina: 'lp', pagina_oferta: 'ck', checkout: 'venda' };
  const ETAPA_NOME = { entrega: 'Entrega (leilão)', criativo: 'Criativo', clique_pagina: 'Clique → página', pagina_oferta: 'Página / oferta', checkout: 'Checkout', rastreamento: 'Rastreamento', dados_insuficientes: 'Dados insuficientes', nenhuma: 'Nenhuma etapa crítica' };
  const FILTROS = [['todas', 'Todas'], ['pausar', 'Pausar'], ['escalar', 'Escalar'], ['testar', 'Testar'], ['outras', 'Outras']];
  const REGRAS = [
    ['cpa_max', 'CPA máximo por venda (R$)', 'Quanto você aceita pagar por venda. Ex.: 80', 'num'],
    ['roas_min', 'ROAS mínimo (receita ÷ gasto)', 'Ex.: 1.5', 'num'],
    ['orcamento_diario_max', 'Orçamento diário máximo (R$)', 'Ex.: 300', 'num'],
    ['meta_lucro_mensal', 'Meta de lucro por mês (R$)', 'Ex.: 3000', 'num'],
    ['pausar_apos_x_cpa', 'Sugerir pausa após gastar X × o CPA máximo sem vender', 'Ex.: 2', 'num'],
    ['observacoes', 'Observações para a IA (produto, público, o que já testou…)', 'Ex.: Vendo meu Método X (recebo ~R$ 88 por venda). Público: mulheres 25–45.', 'txt']
  ];

  const st = { dados: null, modo: '', loading: false, erro: '', analisando: false, msg: null, filtro: 'todas', fb: null, regrasAberto: false, regrasForm: null,
    promptTxt: '', promptAberto: false, selId: '', salvando: false };
  const live = () => !!(R().endpoint && R().endpoint() && R().key && R().key());
  const redraw = () => { if (R().render) R().render(); };
  const msg = (t, tipo) => { st.msg = t ? { t, tipo: tipo || 'info' } : null; };

  // ---------- servidor ----------
  async function apiGet(action, extra) {
    const ep = R().endpoint(), q = new URLSearchParams({ action, key: R().key() });
    Object.keys(extra || {}).forEach(k => q.set(k, extra[k]));
    const r = await fetch(ep + (ep.includes('?') ? '&' : '?') + q.toString(), { redirect: 'follow', cache: 'no-store' });
    return r.json();
  }
  async function apiPost(action, extra) {
    const ep = R().endpoint(), key = R().key();
    try {
      const r = await fetch(ep, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(Object.assign({ action, key }, extra || {})), redirect: 'follow' });
      return await r.json();
    } catch (e) {                                           // plano B: GET (o servidor aceita as mesmas ações)
      const q = new URLSearchParams({ action, key }); q.set('payload', JSON.stringify(extra || {}));
      const r2 = await fetch(ep + (ep.includes('?') ? '&' : '?') + q.toString(), { redirect: 'follow', cache: 'no-store' });
      return r2.json();
    }
  }
  const erroServidor = j => j && j.mensagem ? j.mensagem
    : j && j.erro === 'acao' ? 'O seu script ainda é a versão antiga. Cole o novo Code.gs no Apps Script e publique uma nova versão da implantação (veja o guia).'
    : j && j.erro === 'chave' ? 'Chave do painel incorreta.' : j && j.erro === 'rode_setup' ? 'Rode o Setup no Apps Script para criar as abas da IA.' : 'Resposta inesperada do servidor.';

  async function carregar(id) {
    if (st.loading) return;
    st.loading = true; st.erro = ''; st.modo = live() ? 'live' : 'demo'; redraw();
    try {
      if (!live()) {
        if (!st.demoBase) { const r = await fetch('data/demo-ia.json', { cache: 'no-store' }); if (!r.ok) throw new Error('Não achei data/demo-ia.json'); st.demoBase = await r.json(); }
        const d = st.demoBase; st.dados = d;
        if (id && d.analises && d.analises[id]) { d.analise = d.analises[id]; delete d.__fbBase; }
        else if (!d.analise && d.analises && d.historico && d.historico[0]) d.analise = d.analises[d.historico[0].id];
      } else {
        const j = await apiGet('ia_dados', id ? { id } : {});
        if (!j.ok) throw new Error(erroServidor(j));
        st.dados = j;
      }
      delete st.dados.__fbBase; iniciarBase(st.dados);
      st.selId = st.dados.analise ? st.dados.analise.id : '';
      st.regrasForm = Object.assign({}, st.dados.regras || {});
    } catch (e) { st.erro = /Failed to fetch|NetworkError|Load failed/i.test(e.message) ? 'Não consegui falar com o App da Web. Confira a conexão.' : e.message; }
    st.loading = false; redraw();
  }

  // ---------- ações ----------
  async function analisar() {
    if (st.analisando) return;
    if (!live()) { msg('No modo de exemplo a análise é fictícia. Conecte a sua planilha (⚙) para analisar de verdade.', 'warn'); return redraw(); }
    st.analisando = true; msg(''); redraw();
    try {
      const j = await apiPost('ia_analisar', {});
      if (j.ok) { msg('Análise pronta!', 'ok'); await carregarSilencioso(); }
      else { msg(erroServidor(j), j.erro === 'limite' || j.erro === 'limite_dia' || j.erro === 'ocupado' ? 'warn' : 'bad'); await carregarSilencioso(); }
    } catch (e) { msg('A análise demorou ou a conexão caiu. Aguarde um instante e atualize: se ela terminou no servidor, aparece aqui.', 'warn'); }
    st.analisando = false; redraw();
  }
  async function carregarSilencioso() { st.loading = false; try { const j = await apiGet('ia_dados', {}); if (j.ok) { st.dados = j; iniciarBase(j); st.selId = j.analise ? j.analise.id : ''; st.regrasForm = Object.assign({}, j.regras || {}); } } catch (e) { /* mantém */ } }

  function copiarTexto(texto) {
    if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(texto);
    return new Promise((ok, no) => { const ta = document.createElement('textarea'); ta.value = texto; ta.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy') ? ok() : no(new Error('x')); } catch (e) { no(e); } ta.remove(); });
  }
  async function copiarParaIA() {
    msg('');
    try {
      let texto;
      if (!live()) texto = (st.dados && st.dados.prompt) || '';
      else {
        const pronto = apiPost('ia_prompt', {}).then(j => { if (!j.ok) throw new Error(erroServidor(j)); return j.prompt; });
        if (window.ClipboardItem && navigator.clipboard && navigator.clipboard.write) {    // Safari/iOS: precisa começar dentro do toque
          try { await navigator.clipboard.write([new ClipboardItem({ 'text/plain': pronto.then(t => new Blob([t], { type: 'text/plain' })) })]); st.promptTxt = await pronto; msg('Copiado! Cole no ChatGPT ou no SuperGrok.', 'ok'); return redraw(); } catch (e) { /* cai no plano B */ }
        }
        texto = await pronto;
      }
      st.promptTxt = texto;
      try { await copiarTexto(texto); msg('Copiado! Cole no ChatGPT ou no SuperGrok.', 'ok'); }
      catch (e) { st.promptAberto = true; msg('Não consegui copiar sozinho. Toque no texto abaixo, selecione tudo e copie.', 'warn'); }
    } catch (e) { msg(e.message || 'Não consegui montar o texto.', 'bad'); }
    redraw();
  }
  async function salvarFeedback(rec, valor, nota) {
    const it = (st.dados && st.dados.analise ? st.dados.analise.itens : []).find(x => x.rec_id === rec); if (!it) return;
    const anterior = { feedback: it.feedback, nota: it.nota };
    it.feedback = valor; it.nota = nota; st.fb = null; atualizarContagem(); redraw();
    if (!live()) return;
    try {
      const j = await apiPost('ia_feedback', { rec_id: rec, feedback: valor, nota: nota });
      if (!j.ok) throw new Error(erroServidor(j));
    } catch (e) { it.feedback = anterior.feedback; it.nota = anterior.nota; atualizarContagem(); msg('Não consegui salvar o seu feedback: ' + e.message, 'bad'); redraw(); }
  }
  function iniciarBase(d) {                                  // foto dos números do servidor, para ajustar a contagem na tela quando ela marca feedback
    if (d && d.analise && d.aprendizado) d.__fbBase = { f: d.aprendizado.funcionou, n: d.aprendizado.nao_funcionou, itens: d.analise.itens.map(i => i.feedback || '') };
    return d && d.__fbBase;
  }
  function atualizarContagem() {                              // contagem aproximada na tela até a próxima leitura do servidor
    const d = st.dados; if (!d || !d.analise || !d.aprendizado) return;
    const base = d.__fbBase || iniciarBase(d);
    const itens = d.analise.itens;
    let f = base.f, n = base.n;
    itens.forEach((i, k) => { const antes = base.itens[k], agora = i.feedback || ''; if (antes === agora) return; if (antes === 'Funcionou') f--; if (antes === 'Não funcionou') n--; if (agora === 'Funcionou') f++; if (agora === 'Não funcionou') n++; });
    d.aprendizado.funcionou = f; d.aprendizado.nao_funcionou = n; d.aprendizado.avaliadas = f + n;
  }
  async function salvarRegras() {
    const form = {}; REGRAS.forEach(r => { const el = document.getElementById('rg_' + r[0]); if (el) form[r[0]] = el.value.trim(); });
    st.regrasForm = form;
    if (!live()) { st.dados.regras = Object.assign({}, form); msg('Regras de exemplo atualizadas só nesta tela (nada é salvo no modo de exemplo).', 'warn'); st.regrasAberto = false; return redraw(); }
    st.salvando = true; redraw();
    try {
      const j = await apiPost('ia_regras', { regras: form });
      if (!j.ok) throw new Error(erroServidor(j));
      st.dados.regras = j.regras; st.regrasForm = Object.assign({}, j.regras); msg('Regras salvas na aba IA_Regras. A próxima análise já usa elas.', 'ok'); st.regrasAberto = false;
    } catch (e) { msg('Não consegui salvar as regras: ' + e.message, 'bad'); }
    st.salvando = false; redraw();
  }

  // ---------- visual ----------
  const quando = iso => { try { return new Date(iso).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).replace(', ', ' às ').replace(' ', ' '); } catch (e) { return iso; } };
  const dm = s => s ? s.slice(8, 10) + '/' + s.slice(5, 7) : '';
  const pill = (cur, prev, inv, neutro) => {
    if (prev == null || cur == null || prev === 0) return '<span class="muted">sem semana anterior</span>';
    const d = (cur - prev) / Math.abs(prev) * 100, up = d > 0.5, down = d < -0.5, good = inv ? down : up, bad = inv ? up : down;
    return `<span class="pill ${neutro || (!up && !down) ? 'flat' : good ? 'up' : bad ? 'down' : 'flat'}">${up ? '▲' : down ? '▼' : '•'} ${n2.format(Math.abs(d))}%</span><span>vs semana anterior</span>`;
  };
  function hHead(d) {
    const c = d.config || {}, a = d.analise, demo = st.modo === 'demo';
    const rest = c.manuais_restantes_hoje;
    const tag = a ? `<span class="badge gray">${a.tipo === 'diaria' ? '⏰ Automática das 7h' : '👆 Manual'}</span><span class="badge gray">${esc(a.provedor || c.provedor)} · ${esc(a.modelo || c.modelo)}</span>` : `<span class="badge gray">${esc(c.provedor || 'gemini')} · ${esc(c.modelo || '')}</span>`;
    const per = a && a.contexto ? `Dados de ${dm(a.contexto.janelas.d7.slice(0, 10))} a ${dm(a.contexto.janelas.dia)}` : '';
    return `<div class="card ia-head">
      <div class="ia-title"><div><h2>🧠 Análise IA <span class="badge ${demo ? 'warn' : 'ok'}">${demo ? 'EXEMPLO' : 'AO VIVO'}</span></h2>
        <p class="muted">Um gestor de tráfego virtual: cruza suas <b>vendas reais da Hotmart</b> com o <b>gasto e as métricas do Meta</b> e diz o que pausar, escalar e testar.</p></div></div>
      <div class="ia-meta">${tag}${a ? `<span class="muted">Gerada em ${esc(quando(a.criado_em))}${per ? ' · ' + esc(per) : ''}</span>` : ''}</div>
      <div class="ia-actions">
        <button type="button" class="btn primary" data-ia="analisar" ${st.analisando || (!demo && c.chave_ok === false) || rest === 0 ? 'disabled' : ''}>${st.analisando ? '<span class="spin-dot"></span> Analisando…' : '✨ Analisar agora'}</button>
        <button type="button" class="btn" data-ia="copiar">📋 Copiar para IA</button>
        <button type="button" class="btn ${st.regrasAberto ? 'on' : ''}" data-ia="regras">⚙ Minhas regras</button>
      </div>
      ${st.analisando ? '<div class="ia-msg info">A IA está lendo seus números… isso pode levar até 1 minuto. Pode deixar a tela aberta.</div>' : ''}
      ${st.msg ? `<div class="ia-msg ${st.msg.tipo}">${esc(st.msg.t)}</div>` : ''}
      <div class="ia-fine">
        <span>🔁 <b>Como ela aprende:</b> a cada análise a IA lê as suas regras e o histórico do que você marcou como <i>Funcionou</i> / <i>Não funcionou</i>. Não é treinamento do modelo: quanto mais feedback você der, melhor ela se ajusta ao seu caso.</span>
        <span>🔒 Só números agregados são enviados (nenhum dado de comprador). No plano grátis do Gemini, o Google pode usar o conteúdo para melhorar os produtos dele.</span>
        <span>⏰ Análise automática todo dia às 7h${typeof rest === 'number' ? ` · restam ${rest} análises manuais hoje (mín. ${c.minutos_entre_manuais || 10} min entre elas, para respeitar a cota grátis)` : ''}.</span>
      </div></div>`;
  }
  function hSetup(c) {
    return `<div class="card ia-setup"><h3>🔑 Falta ligar a IA (leva 1 minuto)</h3>
      <ol><li>Abra <b>aistudio.google.com</b> → <b>Get API key</b> e crie uma chave grátis.</li>
      <li>Na planilha: <b>Extensões → Apps Script → Configurações do projeto → Propriedades do script</b> e crie <code>GEMINI_API_KEY</code> com a chave.</li>
      <li>Volte aqui e toque em <b>Analisar agora</b>. (Pode trocar de IA depois com <code>AI_PROVIDER</code>.)</li></ol>
      <p class="muted">Enquanto isso, <b>Copiar para IA</b> já funciona sem chave: copia o texto pronto para você colar no ChatGPT ou no SuperGrok. Provedor atual: ${esc(c.provedor)}.</p></div>`;
  }
  function hFunil(a) {
    const x = a.contexto && a.contexto.funil_d7; if (!x) return '';
    const crit = ETAPA[a.resumo.etapa_critica];
    const passos = [['imp', 'Impressões', x.impressoes], ['cli', 'Cliques no link', x.cliques_link], ['lp', 'Views da página', x.lp_views], ['ck', 'Checkouts', x.checkouts], ['venda', 'Vendas', x.vendas]];
    const taxa = (a1, b1) => a1 > 0 && b1 != null ? n2.format(b1 / a1 * 100) + '%' : '—';
    let h = '<div class="funil">';
    passos.forEach((p, i) => {
      if (i) h += `<div class="f-seta ${crit === p[0] ? 'crit' : ''}"><span>${taxa(passos[i - 1][2], p[2])}</span></div>`;
      h += `<div class="f-passo ${crit === p[0] ? 'crit' : ''}"><b>${num(p[2])}</b><span>${p[1]}</span></div>`;
    });
    h += '</div>';
    if (x.lp_views == null || x.checkouts == null) h += '<p class="muted" style="margin-top:8px">O Meta ainda não trouxe views da página/checkouts: rode a sincronização do Meta atualizada para ver o funil completo.</p>';
    return h;
  }
  function hResumo(a) {
    const nota = NOTAS[a.resumo.nota_geral] || NOTAS.atencao, c = a.contexto || {}, d7 = c.d7 || {}, ant = c.semana_anterior || {};
    const kp = (l, v, d) => `<div class="ia-kpi"><span>${l}</span><b>${v}</b><div class="delta">${d}</div></div>`;
    return `<div class="card ia-resumo"><div class="ia-resumo-top"><span class="badge ${nota[1]} big">Saúde da conta: ${nota[0]}</span></div>
      <h3 class="ia-h">${esc(a.resumo.titulo)}</h3><p class="ia-diag">${esc(a.resumo.diagnostico)}</p>
      ${c.d7 ? `<div class="ia-kpis">${kp('Gasto (7 dias)', money(d7.gasto), pill(d7.gasto, ant.gasto, false, true))}${kp('Receita', money(d7.receita), pill(d7.receita, ant.receita))}${kp('Lucro', `<span class="${d7.lucro >= 0 ? 'pos' : 'neg'}">${money(d7.lucro)}</span>`, pill(d7.lucro, ant.lucro))}${kp('ROAS', d7.roas == null ? '—' : n2.format(d7.roas) + 'x', pill(d7.roas, ant.roas))}${kp('CPA', money(d7.cpa), pill(d7.cpa, ant.cpa, true))}</div>` : ''}
      <h3 class="ia-sub">Onde o funil quebra</h3>${hFunil(a)}
      <p class="ia-etapa"><span class="badge warn">${esc(ETAPA_NOME[a.resumo.etapa_critica] || '')}</span> ${esc(a.resumo.etapa_explicacao)}</p></div>`;
  }
  function hRec(it) {
    const ac = ACAO[it.acao] || ACAO.aguardar, fb = st.fb && st.fb.rec === it.rec_id ? st.fb : null;
    const mets = (it.metricas || []).map(m => `<span class="m"><b>${esc(m.valor)}</b>${esc(m.nome)}</span>`).join('');
    let rodape;
    if (fb) {
      rodape = `<div class="fb-form"><div class="fb-q">${fb.valor === 'Funcionou' ? '👍 Funcionou' : '👎 Não funcionou'} — quer contar o que aconteceu? <span class="muted">(ajuda a IA a aprender com você)</span></div>
        <textarea id="fbNota" rows="2" maxlength="300" placeholder="Ex.: Pausei e o CPA do conjunto caiu de R$ 120 para R$ 70">${esc(fb.nota || '')}</textarea>
        <div class="fb-btns"><button type="button" class="btn primary" data-ia="fb-salvar" data-rec="${esc(it.rec_id)}" data-v="${esc(fb.valor)}">Salvar</button><button type="button" class="btn ghost" data-ia="fb-cancelar">Cancelar</button></div></div>`;
    } else if (it.feedback) {
      rodape = `<div class="fb-done ${it.feedback === 'Funcionou' ? 'ok' : 'bad'}"><span>${it.feedback === 'Funcionou' ? '👍 Você marcou: Funcionou' : '👎 Você marcou: Não funcionou'}${it.nota ? ` — “${esc(it.nota)}”` : ''}</span><button type="button" class="btn ghost" data-ia="fb-abrir" data-rec="${esc(it.rec_id)}" data-v="${esc(it.feedback)}">alterar</button></div>`;
    } else {
      rodape = `<div class="fb-row"><span class="muted">Você seguiu essa dica? Deu certo?</span><button type="button" class="btn" data-ia="fb-abrir" data-rec="${esc(it.rec_id)}" data-v="Funcionou">👍 Funcionou</button><button type="button" class="btn" data-ia="fb-abrir" data-rec="${esc(it.rec_id)}" data-v="Não funcionou">👎 Não funcionou</button></div>`;
    }
    return `<article class="rec sev-${esc(it.severidade)}"><div class="rec-top"><span class="prio">${it.prioridade}</span><span class="act act-${esc(it.acao)}">${ac[0]} ${ac[1]}</span><span class="lvl">${NIVEL[it.nivel] || ''}</span><span class="sev">${SEV[it.severidade] || ''}</span></div>
      <h4>${esc(it.titulo)}</h4><div class="rec-alvo">${esc(it.nome)}</div><p>${esc(it.raciocinio)}</p>
      ${mets ? `<div class="rec-m">${mets}</div>` : ''}
      <div class="rec-next"><b>Próximo passo:</b> ${esc(it.proximo_passo)}</div>${rodape}</article>`;
  }
  function hLista(a) {
    const itens = a.itens || [];
    const grupo = it => ['pausar', 'escalar', 'testar'].includes(it.acao) ? it.acao : 'outras';
    const cont = k => k === 'todas' ? itens.length : itens.filter(i => grupo(i) === k).length;
    const lista = itens.filter(i => st.filtro === 'todas' || grupo(i) === st.filtro);
    return `<div class="ia-lista-head"><h3 class="ia-sub" style="margin:0">Prioridades</h3><div class="seg ia-seg">${FILTROS.map(f => `<button type="button" data-ia="filtro" data-f="${f[0]}" class="${st.filtro === f[0] ? 'on' : ''}">${f[1]} ${cont(f[0])}</button>`).join('')}</div></div>
      <div class="rec-grid">${lista.length ? lista.map(hRec).join('') : '<div class="card muted">Nenhuma recomendação neste filtro.</div>'}</div>`;
  }
  function hListas(a) {
    const li = (t, arr, ic) => arr && arr.length ? `<div class="card"><h3>${ic} ${t}</h3><ul class="ia-ul">${arr.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>` : '';
    const x = li('Testes sugeridos', a.testes_sugeridos, '🧪') + li('Atenção com os dados', a.alertas_dados, '⚠️');
    return x ? `<div class="ia-2col">${x}</div>` : '';
  }
  function hAprende(d) {
    const ap = d.aprendizado || {}, h = d.historico || [];
    const hist = h.length ? `<div class="hist">${h.map(x => `<button type="button" class="hist-i ${x.id === st.selId ? 'on' : ''}" data-ia="hist" data-id="${esc(x.id)}"><b>${esc(quando(x.criado_em))}</b><span>${x.tipo === 'diaria' ? '⏰ 7h' : '👆 manual'}</span><small>${esc(x.titulo)}</small></button>`).join('')}</div>` : '<p class="muted">Ainda não há análises anteriores.</p>';
    return `<div class="ia-2col"><div class="card"><h3>🔁 O que a IA já aprendeu com você</h3>
      <div class="ia-ap"><div><b>${num(ap.recomendacoes)}</b><span>recomendações</span></div><div><b>${num(ap.avaliadas)}</b><span>avaliadas por você</span></div><div><b class="pos">${num(ap.funcionou)}</b><span>funcionaram</span></div><div><b class="neg">${num(ap.nao_funcionou)}</b><span>não funcionaram</span></div></div>
      <p class="muted" style="margin-top:10px">Cada vez que você toca em <i>Funcionou</i> ou <i>Não funcionou</i>, isso vai para a aba <code>IA_Memoria</code> da planilha e entra no pedido da próxima análise. Sem feedback, a IA trabalha só com os seus números e regras.</p></div>
      <div class="card"><h3>🗂 Análises anteriores</h3>${hist}</div></div>`;
  }
  function hRegras(d) {
    if (!st.regrasAberto) return '';
    const f = st.regrasForm || d.regras || {};
    return `<div class="card ia-regras"><h3>⚙ Minhas regras e metas <span class="sub">entram em toda análise · aba IA_Regras</span></h3>
      <div class="rg-grid">${REGRAS.map(r => r[3] === 'num'
        ? `<label>${r[1]}<input id="rg_${r[0]}" inputmode="decimal" placeholder="${esc(r[2])}" value="${esc(f[r[0]] || '')}"></label>`
        : `<label class="wide">${r[1]}<textarea id="rg_${r[0]}" rows="3" maxlength="800" placeholder="${esc(r[2])}">${esc(f[r[0]] || '')}</textarea></label>`).join('')}</div>
      <div class="fb-btns"><button type="button" class="btn primary" data-ia="regras-salvar" ${st.salvando ? 'disabled' : ''}>${st.salvando ? 'Salvando…' : 'Salvar regras'}</button><button type="button" class="btn ghost" data-ia="regras">Fechar</button></div></div>`;
  }
  function hPrompt() {
    if (!st.promptAberto || !st.promptTxt) return '';
    return `<div class="card"><h3>📋 Texto para colar na sua IA <span class="sub"><button type="button" class="btn ghost" data-ia="prompt-fechar">fechar</button></span></h3><textarea id="promptTxt" class="prompt-txt" readonly rows="10">${esc(st.promptTxt)}</textarea></div>`;
  }
  function html() {
    const d = st.dados;
    if (st.erro && !d) return `<div class="card" style="border-color:rgba(255,93,115,.5)"><b class="neg">Não consegui abrir a Análise IA.</b><div class="muted" style="margin-top:4px">${esc(st.erro)}</div><div style="margin-top:10px"><button type="button" class="btn" data-ia="recarregar">Tentar de novo</button></div></div>`;
    if (!d) return '<div class="loading">Carregando a análise…</div>';
    let h = '<div class="ia">' + hHead(d) + hPrompt() + hRegras(d);
    if (st.erro) h += `<div class="ia-msg bad">${esc(st.erro)}</div>`;
    const a = d.analise;
    if (!a) {
      if (st.modo === 'live' && d.config && d.config.chave_ok === false) h += hSetup(d.config);
      else h += '<div class="card ia-vazio"><h3>Ainda não há nenhuma análise</h3><p class="muted">A primeira roda sozinha amanhã às 7h. Se quiser agora, toque em <b>Analisar agora</b>.</p></div>';
    } else {
      if (st.modo === 'live' && d.config && d.config.chave_ok === false) h += hSetup(d.config);
      h += hResumo(a) + hLista(a) + hListas(a);
    }
    return h + hAprende(d) + '</div>';
  }

  // ---------- eventos ----------
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-ia]'); if (!b) return;
    const k = b.dataset.ia;
    if (k === 'analisar') analisar();
    else if (k === 'copiar') copiarParaIA();
    else if (k === 'regras') { st.regrasAberto = !st.regrasAberto; if (st.regrasAberto) st.regrasForm = Object.assign({}, st.dados && st.dados.regras); redraw(); }
    else if (k === 'regras-salvar') salvarRegras();
    else if (k === 'filtro') { st.filtro = b.dataset.f; redraw(); }
    else if (k === 'hist') carregar(b.dataset.id);
    else if (k === 'fb-abrir') { const it = ((st.dados.analise || {}).itens || []).find(x => x.rec_id === b.dataset.rec); st.fb = { rec: b.dataset.rec, valor: b.dataset.v, nota: it && it.feedback === b.dataset.v ? it.nota : '' }; redraw(); const t = document.getElementById('fbNota'); if (t) t.focus(); }
    else if (k === 'fb-cancelar') { st.fb = null; redraw(); }
    else if (k === 'fb-salvar') { const t = document.getElementById('fbNota'); salvarFeedback(b.dataset.rec, b.dataset.v, t ? t.value.trim() : ''); }
    else if (k === 'prompt-fechar') { st.promptAberto = false; redraw(); }
    else if (k === 'recarregar') { st.erro = ''; carregar(); }
  });
  document.addEventListener('rhm:data', () => {               // dados do painel atualizados: se a aba está aberta (ao vivo), relê a IA sem piscar
    if (R().route && R().route() === 'ia' && live() && st.dados && !st.analisando && !st.fb) carregarSilencioso().then(redraw);
  });

  window.IA = { html, mount() {
    const modo = live() ? 'live' : 'demo';
    if (modo !== st.modo) { st.dados = null; st.promptTxt = ''; st.promptAberto = false; st.msg = null; st.erro = ''; }
    if (!st.dados && !st.loading && !st.erro) carregar();
  } };
})();
