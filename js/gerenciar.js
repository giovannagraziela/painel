/* Orçamento e pausar/ativar nas abas Campanhas, Conjuntos e Anúncios.
   Lê status e orçamento pelo SEU Apps Script (POST com a DASHBOARD_KEY) e muda só depois de você confirmar.
   O token do Meta nunca vem para o app. Modo exemplo: tudo é simulado no navegador (nada vai para o Meta). */
(function () {
  'use strict';
  const R = () => window.RHM || {};
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const live = () => !!(R().endpoint && R().endpoint() && R().key && R().key());
  const redraw = () => { if (R().render) R().render(); };
  const brl = v => 'R$ ' + Number(v || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  // orçamento é SEMPRE na moeda da conta de anúncios (é o que o Meta usa e o que é enviado). Se a exibição for outra, mostra "≈" ao lado.
  const MO = () => window.MOEDA;
  const moedaConta = it => { const c = it && st.estr && st.estr.contas && st.estr.contas[it.conta]; return String((c && c.moeda) || 'BRL').toUpperCase(); };
  const simbConta = it => (MO() ? MO().simb(moedaConta(it)) : (moedaConta(it) === 'BRL' ? 'R$' : moedaConta(it)));
  const orcFmt = (v, it) => (MO() ? MO().fmt(Number(v || 0), moedaConta(it)) : brl(v));
  function orcAprox(v, it) {
    const m = MO(); if (!m || !(v > 0)) return '';
    const mc = moedaConta(it), exib = m.cod(); if (mc === exib || !(m.taxa() > 0) || ['BRL', 'USD', 'EUR'].indexOf(mc) < 0 || !(m.taxaDe ? m.taxaDe(mc) > 0 || mc === 'BRL' : true)) return '';
    return ' ≈ ' + m.fmt(m.daConta(v, mc));
  }
  const espera = ms => new Promise(r => setTimeout(r, ms));
  const VALIDADE = 12 * 60000;                // o servidor relê status/orçamento a cada 5 min e já manda junto com o painel; só pede à parte se passou de 12 min (gatilho parado)
  const MAPA = { campanha: 'campanhas', conjunto: 'conjuntos', anuncio: 'anuncios' };
  const NOME = { campanha: 'campanha', conjunto: 'conjunto', anuncio: 'anúncio' };
  const ART = { campanha: 'a', conjunto: 'o', anuncio: 'o' };
  const EFETIVO = {
    ACTIVE: ['Ativ{a}', 'ok'], PAUSED: ['Pausad{a}', 'gray'], CAMPAIGN_PAUSED: ['Campanha pausada', 'gray'], ADSET_PAUSED: ['Conjunto pausado', 'gray'],
    IN_PROCESS: ['Processando', 'warn'], WITH_ISSUES: ['Com problemas', 'bad'], PENDING_REVIEW: ['Em análise', 'warn'], DISAPPROVED: ['Reprovad{a}', 'bad'],
    PREAPPROVED: ['Pré-aprovad{a}', 'warn'], PENDING_BILLING_INFO: ['Pagamento pendente', 'bad'], ARCHIVED: ['Arquivad{a}', 'gray'], DELETED: ['Excluíd{a}', 'gray']
  };
  const st = { estr: null, lidoEm: 0, carregando: false, erro: '', aviso: '', modo: '', modal: null, toastT: 0, deCache: false, pendentes: 0, ultServ: null };
  const LS_ESTR = 'rhm_ger_estrutura';

  // cache por conta (dentro de cada planilha/URL): os botões aparecem na hora, depois atualizam com o Meta
  function chaveConexao() { return (R().endpoint && R().endpoint()) || ''; }
  function lerTodoCache() { try { return JSON.parse(localStorage.getItem(LS_ESTR) || '{}'); } catch (e) { return {}; } }
  function praCache(j) {
    const o = { ok: true, contas: j.contas || {}, campanhas: {}, conjuntos: {}, anuncios: {}, erros: j.erros || [] };
    ['campanhas', 'conjuntos', 'anuncios'].forEach(k => {
      Object.keys(j[k] || {}).forEach(id => { const it = Object.assign({}, j[k][id]); delete it.__real; o[k][id] = it; });
    });
    return o;
  }
  function gravarCache(j) {
    if (!live() || !j) return;
    try {
      const all = lerTodoCache(), ep = chaveConexao();
      if (!ep) return;
      const limpo = praCache(j), slot = { em: Date.now(), contas: limpo.contas, erros: limpo.erros || [], porConta: {} };
      const acts = Object.keys(limpo.contas || {});
      (acts.length ? acts : ['_']).forEach(act => {
        const pedaco = { campanhas: {}, conjuntos: {}, anuncios: {} };
        ['campanhas', 'conjuntos', 'anuncios'].forEach(k => {
          Object.keys(limpo[k] || {}).forEach(id => {
            const it = limpo[k][id];
            if (!it.conta || it.conta === act || act === '_') pedaco[k][id] = it;
          });
        });
        slot.porConta[act] = pedaco;
      });
      all[ep] = slot;
      localStorage.setItem(LS_ESTR, JSON.stringify(all));
    } catch (e) {}
  }
  function lerCache() {
    if (!live()) return null;
    try {
      const slot = lerTodoCache()[chaveConexao()];
      if (!slot || !slot.porConta) return null;
      const dados = { ok: true, contas: slot.contas || {}, campanhas: {}, conjuntos: {}, anuncios: {}, erros: slot.erros || [] };
      Object.keys(slot.porConta).forEach(act => {
        const p = slot.porConta[act] || {};
        ['campanhas', 'conjuntos', 'anuncios'].forEach(k => Object.assign(dados[k], p[k] || {}));
      });
      if (!Object.keys(dados.campanhas).length && !Object.keys(dados.conjuntos).length && !Object.keys(dados.anuncios).length) return null;
      return { em: slot.em || 0, dados };
    } catch (e) { return null; }
  }
  function marcarReal(j) { ['campanhas', 'conjuntos', 'anuncios'].forEach(k => Object.keys((j && j[k]) || {}).forEach(id => { j[k][id].__real = true; })); }
  // v1.8.2: a resposta do painel (action=dashboard) já traz o status/orçamento guardado no servidor → aparece junto com gasto e vendas
  function adotarServidor() {
    const d = R().data ? R().data() : null, e = d && d.estrutura;
    if (!e || e === st.ultServ || !live()) return false;
    st.ultServ = e;
    if (!e.ok || st.pendentes) return false;
    const t = Date.parse(e.lido_em) || 0;
    if (st.estr && st.modo === 'live' && !st.deCache && st.lidoEm >= t) return false;   // o que já está na tela é mais novo
    const j = praCache(e);
    st.estr = j; st.modo = 'live'; st.deCache = false; st.lidoEm = t || Date.now(); st.erro = ''; marcarReal(j); gravarCache(j);
    return true;
  }
  function hidratarCache() {
    adotarServidor();
    if (st.estr || !live()) return false;
    const c = lerCache(); if (!c || !c.dados) return false;
    st.estr = c.dados; st.modo = 'live'; st.deCache = true; st.lidoEm = c.em || 0; marcarReal(st.estr);
    return true;
  }

  // ---------- servidor ----------
  async function post(action, extra) {
    let j;
    if (!live()) j = await demoPost(action, extra || {});
    else {
      let r; try { r = await fetch(R().endpoint(), { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(Object.assign({ action, key: R().key() }, extra || {})), redirect: 'follow' }); }
      catch (e) { throw new Error('Não consegui falar com o seu Apps Script (sem internet?).'); }
      try { j = await r.json(); } catch (e) { throw new Error('O Apps Script respondeu algo inesperado. Confira se publicou a Nova versão da implantação.'); }
    }
    if (!j || !j.ok) {
      throw new Error(j && j.mensagem ? j.mensagem + (j.codigo ? ' (código ' + j.codigo + ')' : '')
        : j && j.erro === 'acao' ? 'O seu Apps Script ainda é a versão antiga. Cole o novo Code.gs e publique uma Nova versão da implantação.'
        : j && j.erro === 'chave' ? 'Chave do painel incorreta.' : 'Resposta inesperada do servidor.');
    }
    return j;
  }

  // ---------- modo exemplo (simulado) ----------
  const hash = s => { let h = 0; for (const ch of String(s)) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return h; };
  function demoEstrutura() {
    const d = R().data ? R().data() : null, out = { ok: true, contas: { act_demo: { nome: 'Conta exemplo', moeda: 'BRL', orc_min_dia: 5.88, ativa: true } }, campanhas: {}, conjuntos: {}, anuncios: {}, erros: [] };
    const VAL = [30, 50, 80, 120, 200];
    ((d && d.gasto) || []).forEach(g => {
      const hc = hash(g.campaign_id), nm = String(g.campanha || ''), cbo = /\bCBO\b/i.test(nm) ? true : /\bABO\b/i.test(nm) ? false : hc % 2 === 0;
      if (g.campaign_id && !out.campanhas[g.campaign_id]) out.campanhas[g.campaign_id] = { conta: 'act_demo', nome: g.campanha, status: hc % 5 === 3 ? 'PAUSED' : 'ACTIVE', orc_tipo: cbo ? 'diario' : '', orc: cbo ? VAL[hc % 5] : null };
      const c = out.campanhas[g.campaign_id];
      if (g.adset_id && !out.conjuntos[g.adset_id]) { const ha = hash(g.adset_id); out.conjuntos[g.adset_id] = { conta: 'act_demo', nome: g.conjunto, campanha: g.campaign_id, status: ha % 6 === 4 ? 'PAUSED' : 'ACTIVE', orc_tipo: cbo ? '' : 'diario', orc: cbo ? null : VAL[ha % 5] }; }
      if (g.ad_id && !out.anuncios[g.ad_id]) { const hd = hash(g.ad_id); out.anuncios[g.ad_id] = { conta: 'act_demo', nome: g.anuncio, conjunto: g.adset_id, campanha: g.campaign_id, status: hd % 7 === 5 ? 'PAUSED' : 'ACTIVE', efetivo: hd % 11 === 2 ? 'PENDING_REVIEW' : '' }; }
      void c;
    });
    Object.keys(out.campanhas).forEach(id => recalcula(out, 'campanha', id));
    return out;
  }
  async function demoPost(action, d) {
    await espera(450);
    if (action === 'ger_estrutura') return demoEstrutura();
    if (action === 'ger_duplicar') return demoDuplicar(d);
    const it = st.estr && st.estr[MAPA[d.nivel]][d.id];
    if (!it) return { ok: false, erro: 'id', mensagem: 'Não achei esse item.' };
    if (action === 'ger_status') return { ok: true, id: d.id, nivel: d.nivel, status: d.status };
    if (action === 'ger_orcamento') {
      const v = Number(String(d.valor).replace(/\s|R\$/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.'));
      if (!(v > 0)) return { ok: false, erro: 'valor', mensagem: 'Digite um valor maior que zero.' };
      if (it.orc_tipo === 'diario' && v < 5.88) return { ok: false, erro: 'meta', codigo: '100/1885272', mensagem: 'Orçamento muito baixo: o orçamento diário mínimo desta conta é R$ 5,88 (exemplo de erro do modo de demonstração).' };
      return { ok: true, id: d.id, nivel: d.nivel, orc_tipo: it.orc_tipo, orc: Math.round(v * 100) / 100, antes: it.orc };
    }
    return { ok: false, erro: 'acao' };
  }

  function demoDuplicar(d) {
    const e = st.estr, c = e && e.campanhas[d.id];
    if (!c) return { ok: false, erro: 'id', mensagem: 'Não achei essa campanha.' };
    let v = null;
    if (String(d.orcamento || '').trim()) { v = num(d.orcamento); if (!(v > 0)) return { ok: false, erro: 'valor', mensagem: 'Digite um orçamento maior que zero (ou deixe em branco para manter o mesmo).' }; }
    const novo = 'demo' + Date.now(), nome = String(d.nome || '').trim() || c.nome + ' - Cópia';
    const conjs = Object.keys(e.conjuntos).filter(k => e.conjuntos[k].campanha === d.id), anuns = Object.keys(e.anuncios).filter(k => e.anuncios[k].campanha === d.id);
    e.campanhas[novo] = Object.assign({}, c, { nome, status: d.ativa ? 'ACTIVE' : 'PAUSED', efetivo: d.ativa ? 'ACTIVE' : 'PAUSED', orc: v && c.orc_tipo ? v : c.orc });
    return { ok: true, campaign_id: novo, nome, status: d.ativa ? 'ACTIVE' : 'PAUSED', conjuntos: conjs.length, anuncios: anuns.length, orcamento: v, orcamento_em: v ? (c.orc_tipo ? 'campanha' : 'conjuntos') : null, link: '' };
  }

  // status efetivo: o Meta só devolve de verdade ao vivo; no exemplo, deriva do status dos níveis de cima
  function recalcula(e, nivel, id) {
    const it = e[MAPA[nivel]][id]; if (!it) return;
    if (st.modo === 'live' && it.__real) return;
    const camp = nivel === 'campanha' ? it : e.campanhas[it.campanha], conj = nivel === 'anuncio' ? e.conjuntos[it.conjunto] : null;
    it.efetivo = it.status === 'PAUSED' ? 'PAUSED' : camp && camp !== it && camp.status === 'PAUSED' ? 'CAMPAIGN_PAUSED' : conj && conj.status === 'PAUSED' ? 'ADSET_PAUSED' : (it.efetivo === 'PENDING_REVIEW' && it.status === 'ACTIVE' ? 'PENDING_REVIEW' : 'ACTIVE');
    if (nivel === 'campanha') { Object.keys(e.conjuntos).forEach(k => { if (e.conjuntos[k].campanha === id) recalcula(e, 'conjunto', k); }); }
    if (nivel !== 'anuncio') { Object.keys(e.anuncios).forEach(k => { const a = e.anuncios[k]; if ((nivel === 'campanha' && a.campanha === id) || (nivel === 'conjunto' && a.conjunto === id)) recalcula(e, 'anuncio', k); }); }
  }

  // ---------- leitura ----------
  async function carregar(forcar) {
    if (st.carregando) return;
    const modo = live() ? 'live' : 'demo';
    hidratarCache();
    if (!forcar && !st.deCache && st.estr && Date.now() - st.lidoEm < VALIDADE && st.modo === modo) return;
    if (!st.estr && hidratarCache()) redraw();          // botões na hora, do último uso
    st.carregando = true; st.erro = '';
    if (st.estr) redraw();                               // mostra "atualizando…"
    try {
      const j = await post('ger_estrutura', forcar ? { ao_vivo: true } : {});   // sem forçar: o servidor devolve o que guardou (na hora)
      st.aviso = j.aviso || '';                            // Meta ocupado/limite: o servidor devolve o último status salvo + um aviso
      if (!st.pendentes) {                                 // uma mudança sua ainda indo pro Meta: não sobrescreve com dado velho
        st.modo = modo; st.estr = j; st.lidoEm = (modo === 'live' && Date.parse(j.lido_em)) || Date.now(); st.deCache = false;
        if (modo === 'live') { marcarReal(j); gravarCache(j); }
      }
    } catch (e) {
      if (st.estr) { st.aviso = 'Não consegui atualizar agora; mostrando o último status salvo.'; st.erro = ''; }   // sem vermelho: os botões continuam valendo
      else { st.erro = e.message; st.lidoEm = Date.now(); }
    }
    st.carregando = false; redraw();
  }
  function precisa() {
    hidratarCache();                                     // servidor (resposta do painel) → localStorage → só então o Meta, em segundo plano
    const modo = live() ? 'live' : 'demo';
    if (!st.carregando && (st.deCache || !st.estr || Date.now() - st.lidoEm > VALIDADE || st.modo !== modo)) carregar();
  }
  const item = (nivel, id) => st.estr && st.estr[MAPA[nivel]] ? st.estr[MAPA[nivel]][id] : null;
  function rotulo(nivel, it) {
    const e = EFETIVO[it.efetivo || it.status] || [it.efetivo || it.status || '—', 'gray'];
    return [e[0].replace('{a}', ART[nivel]), e[1]];
  }

  // ---------- HTML dentro da célula do nome ----------
  function ctrl(nivel, row) {
    if (!row || !row.id || row.id === '(sem origem)') return '';
    hidratarCache();
    const it = item(nivel, row.id);
    if (!it) return st.carregando && !st.estr ? '<div class="ger"><span class="ger-load">lendo status…</span></div>' : '';
    const ligado = it.status === 'ACTIVE', mudavel = ['ACTIVE', 'PAUSED'].indexOf(it.status) >= 0;
    const r = rotulo(nivel, it);
    const sw = mudavel ? `<button type="button" class="ger-sw ${ligado ? 'on' : ''}" role="switch" aria-checked="${ligado}" data-ger="status" data-lv="${nivel}" data-id="${esc(row.id)}" title="${ligado ? 'Pausar' : 'Ativar'} ${NOME[nivel]}" aria-label="${ligado ? 'Pausar' : 'Ativar'} ${NOME[nivel]}"><i></i></button>` : '';
    let orc = '';
    if (nivel !== 'anuncio') {
      if (it.orc_tipo) orc = `<button type="button" class="ger-orc" data-ger="orc" data-lv="${nivel}" data-id="${esc(row.id)}" title="Mudar orçamento (na moeda da conta: ${moedaConta(it)})${esc(orcAprox(it.orc, it))}">${orcFmt(it.orc, it)}<small>${it.orc_tipo === 'total' ? ' total' : '/dia'}</small> <span aria-hidden="true">✎</span></button>`;
      else if (nivel === 'campanha') orc = '<span class="ger-nota">orçamento nos conjuntos</span>';
      else orc = '<span class="ger-nota">orçamento na campanha</span>';
    }
    const dup = nivel === 'campanha' ? `<button type="button" class="ger-dup" data-ger="dup" data-lv="campanha" data-id="${esc(row.id)}" title="Duplicar campanha (nasce pausada)" aria-label="Duplicar campanha">📋 Duplicar</button>` : '';
    return `<div class="ger" data-ger="wrap">${sw}<span class="badge ${r[1]} ger-st">${esc(r[0])}</span>${orc}${dup}</div>`;
  }
  function info() {
    hidratarCache();
    if (st.erro && !st.estr) return `<div class="ger-info bad" data-ger="wrap">Não consegui ler status e orçamento do Meta: ${esc(st.erro)} <button type="button" class="ger-link" data-ger="recarregar">Tentar de novo</button></div>`;
    if (!st.estr) return st.carregando ? '<div class="ger-info">Lendo status e orçamentos no Meta…</div>' : '';
    const min = st.lidoEm ? Math.round((Date.now() - st.lidoEm) / 60000) : null;
    const erros = (st.estr.erros || []).length ? ' · ⚠ ' + esc(st.estr.erros.join(' · ')) : '';
    const quando = st.carregando ? '' : (min == null ? 'do último uso' : (min < 1 ? 'agora há pouco' : 'há ' + min + ' min'));
    const acao = st.carregando ? '<span class="ger-atz">atualizando…</span>' : '<button type="button" class="ger-link" data-ger="recarregar">⟳ reler</button>';
    const errLinha = st.erro ? ` <span class="ger-info-err">Não atualizei: ${esc(st.erro)} <button type="button" class="ger-link" data-ger="recarregar">Tentar de novo</button></span>`
      : st.aviso && !st.carregando ? ` <span class="aviso-discreto">· ${esc(st.aviso)}</span>` : '';
    return `<div class="ger-info" data-ger="wrap">${st.modo === 'live' ? '' : '<b>Exemplo:</b> pausar e mudar orçamento são simulados. '}Status e orçamento do Meta ${quando} ${acao}${erros}${errLinha}</div>`;
  }

  // ---------- janela de confirmação ----------
  function abrir(m) { st.modal = m; desenhaModal(); setTimeout(() => { const i = document.querySelector('#gerModal input'); if (i) { i.focus(); i.select(); } else { const b = document.querySelector('#gerModal [data-ger="ok"]'); if (b) b.focus(); } }, 30); }
  function fechar() { st.modal = null; const el = document.getElementById('gerModal'); if (el) el.remove(); document.documentElement.classList.remove('ger-travado'); }
  function desenhaModal() {
    const m = st.modal; if (!m) return fechar();
    let el = document.getElementById('gerModal');
    if (!el) { el = document.createElement('div'); el.id = 'gerModal'; el.className = 'ger-modal'; document.body.appendChild(el); document.documentElement.classList.add('ger-travado'); }
    const it = item(m.nivel, m.id) || {}, nome = esc(it.nome || m.nomeLinha || m.id);
    let corpo = '';
    if (m.tipo === 'status') {
      const pausar = m.novo === 'PAUSED';
      const efeito = pausar ? (m.nivel === 'campanha' ? 'Todos os conjuntos e anúncios dela param de rodar.' : m.nivel === 'conjunto' ? 'Todos os anúncios dele param de rodar.' : 'Só este anúncio para de rodar.')
        : (m.nivel !== 'campanha' ? 'Ele só roda se ' + (m.nivel === 'conjunto' ? 'a campanha também estiver ativa.' : 'o conjunto e a campanha também estiverem ativos.') : 'Volta a gastar o orçamento a partir de agora (se os conjuntos e anúncios estiverem ativos).');
      corpo = `<h3>${pausar ? '⏸ Pausar' : '▶️ Ativar'} ${NOME[m.nivel]}?</h3><p class="ger-nome">${nome}</p><p class="muted">${efeito}</p>`;
    } else if (m.tipo === 'dup') {
      if (m.feito) {
        const f = m.feito;
        corpo = `<h3>✅ Cópia criada${f.status === 'PAUSED' ? ' (pausada)' : ' e ATIVA'}</h3><p class="ger-nome">${esc(f.nome)}</p>
          <p class="muted">${f.conjuntos} conjunto(s) e ${f.anuncios} anúncio(s) copiados${f.orcamento ? ' · orçamento ' + orcFmt(f.orcamento, it) + (f.orcamento_em === 'conjuntos' ? ' em cada conjunto' : ' na campanha') : ' · mesmo orçamento da original'}.</p>
          ${f.status === 'PAUSED' ? '<p class="muted">Confira no Gerenciador de Anúncios e ative quando quiser (ou pelo botão aqui no painel, quando ela aparecer na tabela).</p>' : ''}
          ${f.link ? `<p><a class="btn" href="${esc(f.link)}" target="_blank" rel="noopener">Abrir no Gerenciador de Anúncios ↗</a></p>` : ''}
          <p class="ct-fine">A campanha nova só aparece nas tabelas do painel depois que começar a gastar.</p>`;
      } else {
        corpo = `<h3>📋 Duplicar campanha</h3><p class="ger-nome">${nome}</p>
          <p class="muted">Cria uma cópia com <b>todos os conjuntos e anúncios</b>. Ela nasce <b>pausada</b> para você conferir antes de gastar.</p>
          <label class="ger-campo">Nome da cópia<input id="gerNome" type="text" autocomplete="off" maxlength="200" value="${esc(m.nome)}" ${m.enviando ? 'disabled' : ''}></label>
          <label class="ger-campo">Novo orçamento ${it.orc_tipo === 'total' ? 'total' : 'diário'} (${simbConta(it)}${moedaConta(it) !== 'BRL' ? ' — moeda da conta' : ''}) <small class="muted">opcional</small><input id="gerValor" type="text" inputmode="decimal" autocomplete="off" placeholder="em branco = mesmo da original" value="${esc(m.valor)}" ${m.enviando ? 'disabled' : ''}></label>
          <p class="ct-fine">${it.orc_tipo ? 'O orçamento vale para a campanha (atual: ' + orcFmt(it.orc, it) + (it.orc_tipo === 'total' ? ' total' : '/dia') + ').' : 'O orçamento está nos conjuntos: o valor novo vale para <b>cada</b> conjunto copiado.'}</p>
          <label class="ger-check"><input id="gerAtiva" type="checkbox" ${m.ativa ? 'checked' : ''} ${m.enviando ? 'disabled' : ''}> Criar já <b>ativa</b> (começa a gastar na hora)</label>
          <div id="gerPrev">${prevDup(m)}</div>`;
      }
    } else {
      const min = minConta(it), ant = it.orc || 0;
      corpo = `<h3>💰 Orçamento ${it.orc_tipo === 'total' ? 'total' : 'diário'} d${ART[m.nivel]} ${NOME[m.nivel]}</h3><p class="ger-nome">${nome}</p>
        <p class="muted">Atual: <b>${orcFmt(ant, it)}${it.orc_tipo === 'total' ? ' (total)' : '/dia'}</b>${esc(orcAprox(ant, it))}${min && it.orc_tipo === 'diario' ? ' · mínimo da conta: ' + orcFmt(min, it) + '/dia' : ''}</p>
        <label class="ger-campo">Novo valor (${simbConta(it)}${moedaConta(it) !== 'BRL' ? ' — <span class="moeda-conta">moeda da conta, ' + moedaConta(it) + '</span>' : ''})<input id="gerValor" type="text" inputmode="decimal" autocomplete="off" value="${esc(m.valor)}" ${m.enviando ? 'disabled' : ''}></label>
        <div id="gerPrev">${prevOrc(m, it)}</div>`;
    }
    const pode = m.tipo === 'status' || (m.tipo === 'dup' ? podeDup(m) : num(m.valor) > 0);
    const rotOk = m.enviando ? (m.tipo === 'dup' ? 'Copiando… (pode levar 1 min)' : 'Enviando…') : m.tipo === 'status' ? (m.novo === 'PAUSED' ? 'Sim, pausar' : 'Sim, ativar') : m.tipo === 'dup' ? (m.ativa ? 'Duplicar e ativar' : 'Duplicar (pausada)') : 'Confirmar novo orçamento';
    const botoes = m.tipo === 'dup' && m.feito ? '<button type="button" class="btn primary" data-ger="cancelar">Fechar</button>'
      : `<button type="button" class="btn ghost" data-ger="cancelar" ${m.enviando ? 'disabled' : ''}>Cancelar</button><button type="button" class="btn primary ${m.tipo === 'status' && m.novo === 'PAUSED' ? 'ger-pausar' : ''}" data-ger="ok" ${m.enviando || !pode ? 'disabled' : ''}>${rotOk}</button>`;
    el.innerHTML = `<div class="ger-caixa" role="dialog" aria-modal="true" aria-labelledby="gerTit">${corpo.replace('<h3>', '<h3 id="gerTit">')}
      ${m.erro ? `<div class="ger-erro">${esc(m.erro)}</div>` : ''}
      ${st.modo === 'live' ? '' : '<p class="ct-fine">Modo exemplo: nada é enviado ao Meta.</p>'}
      <div class="ger-botoes">${botoes}</div></div>`;
  }
  const podeDup = m => !!String(m.nome || '').trim() && (!String(m.valor || '').trim() || num(m.valor) > 0);
  const prevDup = m => (String(m.valor || '').trim() && !(num(m.valor) > 0) ? '<p class="ger-alerta bad">Valor inválido. Deixe em branco para manter o orçamento.</p>' : '')
    + (m.ativa ? '<p class="ger-alerta">⚠ A cópia vai começar a gastar assim que for criada.</p>' : '');
  const minConta = it => { const c = st.estr && st.estr.contas && st.estr.contas[it.conta]; return c && c.orc_min_dia; };
  function prevOrc(m, it) {
    const v = num(m.valor), ant = it.orc || 0, dif = ant ? (v - ant) / ant : 0, min = minConta(it);
    const alerta = v > 0 && ant && Math.abs(dif) >= 0.2 ? `<p class="ger-alerta">⚠ Mudança de ${dif > 0 ? '+' : ''}${Math.round(dif * 100)}%. Mudanças grandes no orçamento podem fazer o Meta voltar para a <b>fase de aprendizado</b>. O ideal é mudar até ~20% por vez.</p>` : '';
    const baixo = v > 0 && it.orc_tipo === 'diario' && min && v < min ? `<p class="ger-alerta bad">O mínimo diário desta conta é ${orcFmt(min, it)}. O Meta deve recusar.</p>` : '';
    return (v > 0 && ant ? `<p class="muted">De ${orcFmt(ant, it)} para <b>${orcFmt(v, it)}</b>${it.orc_tipo === 'total' ? ' no total.' : ' por dia.'}${esc(orcAprox(v, it))}</p>` : '') + alerta + baixo;
  }
  const num = s => { const v = Number(String(s == null ? '' : s).replace(/\s|[A-Za-z]*\$/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.')); return isFinite(v) ? v : 0; };
  function toast(t, tipo, ms) {
    let el = document.getElementById('gerToast');
    if (!el) { el = document.createElement('div'); el.id = 'gerToast'; el.setAttribute('role', 'status'); document.body.appendChild(el); }
    el.className = 'ger-toast ' + (tipo || 'ok'); el.textContent = t; el.hidden = false;
    clearTimeout(st.toastT); st.toastT = setTimeout(() => { el.hidden = true; }, ms || 3500);
  }
  async function confirmar() {
    const m = st.modal; if (!m || m.enviando) return;
    const it = item(m.nivel, m.id); if (!it) return fechar();
    if (m.tipo !== 'dup') return confirmarOtimista(m, it);
    m.enviando = true; m.erro = ''; desenhaModal();
    try {
      if (m.tipo === 'dup') {
        const j = await post('ger_duplicar', { conta: it.conta, id: m.id, nome: String(m.nome || '').trim(), orcamento: String(m.valor || '').trim(), ativa: !!m.ativa });
        m.enviando = false; m.feito = j; desenhaModal();
        toast('Campanha duplicada ✓');
        if (st.modo === 'live') setTimeout(() => carregar(true), 4000);
        return;
      }
    } catch (e) { m.enviando = false; m.erro = e.message; desenhaModal(); }
  }
  // pausar/ativar e orçamento: muda na tela NA HORA, confirma com o Meta por trás; se o Meta recusar, volta como estava e reabre a janela com o erro
  async function confirmarOtimista(m, it) {
    if (m.tipo === 'orc' && !(num(m.valor) > 0)) { m.erro = 'Digite um valor maior que zero.'; desenhaModal(); return; }
    const antes = JSON.parse(JSON.stringify(st.estr)), nomeNivel = NOME[m.nivel][0].toUpperCase() + NOME[m.nivel].slice(1);
    if (m.tipo === 'status') {
      it.status = m.novo; it.efetivo = m.novo;
      if (st.modo !== 'live') recalcula(st.estr, m.nivel, m.id); else if (m.nivel !== 'anuncio') recalculaFilhosAoVivo(m.nivel, m.id);
    } else { it.orc = Math.round(num(m.valor) * 100) / 100; }
    st.pendentes++;
    fechar(); redraw();
    toast(m.tipo === 'status' ? (m.novo === 'PAUSED' ? 'Pausando…' : 'Ativando…') : 'Mudando orçamento…', 'ok', 8000);
    try {
      if (m.tipo === 'status') {
        const j = await post('ger_status', { conta: it.conta, nivel: m.nivel, id: m.id, status: m.novo });
        const atual = item(m.nivel, m.id) || it;
        atual.status = j.status || m.novo;
        if (j.efetivo) atual.efetivo = j.efetivo;
        toast(nomeNivel + ' ' + (atual.status === 'PAUSED' ? 'pausad' : 'ativad') + ART[m.nivel] + ' ✓');
      } else {
        const j = await post('ger_orcamento', { conta: it.conta, nivel: m.nivel, id: m.id, valor: m.valor });
        const atual = item(m.nivel, m.id) || it;
        atual.orc = j.orc; if (j.orc_tipo) atual.orc_tipo = j.orc_tipo;
        toast('Orçamento atualizado: ' + orcFmt(j.orc, atual) + (atual.orc_tipo === 'total' ? ' (total)' : '/dia') + ' ✓');
      }
      st.pendentes = Math.max(0, st.pendentes - 1);
      if (st.modo === 'live') { gravarCache(st.estr); if (m.tipo === 'status' && m.nivel !== 'anuncio') setTimeout(() => carregar(true), 8000); }
      redraw();
    } catch (e) {
      st.pendentes = Math.max(0, st.pendentes - 1);
      st.estr = antes; if (st.modo === 'live') marcarReal(st.estr);
      redraw();
      toast('Não deu certo, voltei como estava: ' + e.message, 'bad', 7000);
      if (!st.modal) abrir(Object.assign({}, m, { enviando: false, erro: e.message }));
    }
  }
  // ao vivo: pausar/ativar campanha ou conjunto muda o status efetivo dos filhos; mostra na hora (a releitura do Meta vem depois)
  function recalculaFilhosAoVivo(nivel, id) {
    const e = st.estr, pausado = e[MAPA[nivel]][id].status === 'PAUSED', marca = nivel === 'campanha' ? 'CAMPAIGN_PAUSED' : 'ADSET_PAUSED';
    const filhos = [];
    if (nivel === 'campanha') Object.keys(e.conjuntos).forEach(k => { if (e.conjuntos[k].campanha === id) filhos.push(e.conjuntos[k]); });
    Object.keys(e.anuncios).forEach(k => { const a = e.anuncios[k]; if ((nivel === 'campanha' && a.campanha === id) || (nivel === 'conjunto' && a.conjunto === id)) filhos.push(a); });
    filhos.forEach(f => { if (f.status !== 'ACTIVE') return; if (pausado) f.efetivo = marca; else if (f.efetivo === marca) f.efetivo = 'ACTIVE'; });
  }

  // ---------- eventos ----------
  document.addEventListener('click', e => {
    const t = e.target.closest ? e.target.closest('[data-ger]') : null; if (!t) return;
    const ac = t.dataset.ger;
    if (ac === 'wrap') return;
    e.preventDefault();
    if (ac === 'recarregar') { carregar(true); redraw(); return; }
    if (ac === 'cancelar') { fechar(); return; }
    if (ac === 'ok') { confirmar(); return; }
    const it = item(t.dataset.lv, t.dataset.id); if (!it) return;
    if (ac === 'status') abrir({ tipo: 'status', nivel: t.dataset.lv, id: t.dataset.id, novo: it.status === 'ACTIVE' ? 'PAUSED' : 'ACTIVE' });
    if (ac === 'dup') abrir({ tipo: 'dup', nivel: 'campanha', id: t.dataset.id, nome: (it.nome || 'Campanha') + ' - Cópia', valor: '', ativa: false });
    if (ac === 'orc') abrir({ tipo: 'orc', nivel: t.dataset.lv, id: t.dataset.id, valor: String(it.orc || '').replace('.', ',') });
  });
  document.addEventListener('click', e => { if (st.modal && !st.modal.enviando && e.target && e.target.id === 'gerModal') fechar(); });   // toque fora da caixa fecha
  document.addEventListener('input', e => {
    if (!st.modal || !e.target) return;
    if (st.modal.tipo === 'dup' && ['gerNome', 'gerValor', 'gerAtiva'].indexOf(e.target.id) >= 0) {
      const m = st.modal;
      if (e.target.id === 'gerNome') m.nome = e.target.value; else if (e.target.id === 'gerValor') m.valor = e.target.value; else m.ativa = e.target.checked;
      const pv = document.getElementById('gerPrev'); if (pv) pv.innerHTML = prevDup(m);
      const b = document.querySelector('#gerModal [data-ger="ok"]'); if (b) { b.disabled = !podeDup(m); b.textContent = m.ativa ? 'Duplicar e ativar' : 'Duplicar (pausada)'; }
      return;
    }
    if (e.target.id !== 'gerValor') return;
    st.modal.valor = e.target.value;                             // não redesenha o campo (no iPhone o teclado fecharia): só a prévia e o botão
    const pv = document.getElementById('gerPrev'), it = item(st.modal.nivel, st.modal.id);
    if (pv && it) pv.innerHTML = prevOrc(st.modal, it);
    const b = document.querySelector('#gerModal [data-ger="ok"]'); if (b) b.disabled = !(num(st.modal.valor) > 0);
  });
  document.addEventListener('keydown', e => {
    if (!st.modal) return;
    if (e.key === 'Escape' && !st.modal.enviando) fechar();
    if (e.key === 'Enter' && e.target && (e.target.id === 'gerValor' || e.target.id === 'gerNome')) { e.preventDefault(); if (st.modal.tipo !== 'dup' || podeDup(st.modal)) confirmar(); }
  });
  document.addEventListener('rhm:data', () => {   // dados novos do painel: já trazem o status guardado no servidor; só busca se não veio nada ou está velho
    const novo = adotarServidor();
    if (novo) redraw();
    if (live() && !st.carregando && (st.deCache || !st.estr || Date.now() - st.lidoEm > VALIDADE)) { hidratarCache(); carregar(); }
  });

  window.GER = { ctrl, info, precisa, carregar, item, adotarServidor, thumb: id => { const a = item('anuncio', id); return (a && a.thumb) || ''; }, _st: st, _fechar: fechar };
})();
