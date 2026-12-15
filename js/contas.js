/* Tela "Contas Meta e pixels": cadastra conexões (token + contas de anúncio) e pixels (+ token da API de Conversões) direto no app.
   Os tokens vão só por POST para o seu Apps Script (ficam nas Propriedades do script) e NUNCA voltam para cá: aparece só uma versão mascarada.
   Modo exemplo: tudo é simulado no navegador (nada é enviado nem salvo). */
(function () {
  'use strict';
  const R = () => window.RHM || {};
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const live = () => !!(R().endpoint && R().endpoint() && R().key && R().key());
  const redraw = () => { if (R().render) R().render(); };

  const DEMO = () => ({
    ok: true,
    conexoes: [
      { id: 'c1a2b3c4', nome: 'Perfil Dayane — BM Principal', origem: 'app', ativo: true, tem_token: true, token_mascarado: '••••••••k9Qz', contas: ['act_1048223310', 'act_1048223311'], siglas: { act_1048223310: 'Bm2ca1' } },
      { id: 'c5d6e7f8', nome: 'Perfil 2 — BM Loja B', origem: 'app', ativo: true, tem_token: true, token_mascarado: '••••••••Tm4A', contas: ['act_2230099841'], siglas: {} }
    ],
    pixels: [
      { id: 'p1111111', nome: 'Pixel Método Você no Azul', origem: 'app', pixel_id: '1234567890123456', tem_token: true, token_mascarado: '••••••••AA11', dominios: ['dayane.com.br/metodo-azul'], produtos: ['3851201'], padrao: false },
      { id: 'p2222222', nome: 'Pixel Mentoria', origem: 'app', pixel_id: '6543210987654321', tem_token: true, token_mascarado: '••••••••BB22', dominios: ['dayane.com.br/mentoria'], produtos: ['3914482'], padrao: false },
      { id: 'p3333333', nome: 'Pixel geral (padrão)', origem: 'app', pixel_id: '1122334455667788', tem_token: true, token_mascarado: '••••••••CC33', dominios: [], produtos: [], padrao: true }
    ],
    produtos: [{ id: '3851201', nome: 'Método Você no Azul' }, { id: '3914482', nome: 'Mentoria Finanças na Prática' }, { id: '4021190', nome: 'Combo Você no Azul + Planilhas' }],
    paginas: ['dayane.com.br/metodo-azul', 'dayane.com.br/mentoria', 'lojab.com.br/combo'],
    alerta: { ligado: true, min: 60, hora_ini: 7, hora_fim: 23, aberto: false },
    atencao: { gasto_min: 40, cpa_alvo: 0, sem_venda_am: 1, sem_venda_vm: 1.5, push: false }
  });
  const DEMO_CONTAS = [
    { id: 'act_1048223310', nome: 'Dayane — Conta 01', status: 'Ativa', ativa: true, business: 'BM Principal' },
    { id: 'act_1048223311', nome: 'Dayane — Conta 02', status: 'Ativa', ativa: true, business: 'BM Principal' },
    { id: 'act_1048299001', nome: 'Dayane — Teste', status: 'Ativa', ativa: true, business: 'BM Principal' },
    { id: 'act_1048200555', nome: 'Conta antiga', status: 'Desativada', ativa: false, business: 'BM Principal' }
  ];

  const SIGLA_RE = /[^\p{L}\p{N}._-]/gu;
  const siglaLimpa = v => String(v == null ? '' : v).trim().replace(/\s+/g, '').replace(SIGLA_RE, '').slice(0, 20);
  const siglasLimpas = (o, contas) => { const r = {}; (contas || []).forEach(id => { const x = siglaLimpa((o || {})[id]); if (x) r[id] = x; }); return r; };
  const st = { sg: null, dados: null, modo: '', loading: false, erro: '', msg: null, cx: null, px: null, ocupado: '', al: null, alSalvando: false, at: null, atSalvando: false };
  const msg = (t, tipo) => { st.msg = t ? { t, tipo: tipo || 'info' } : null; };
  const lista = v => String(v || '').split(/[\n,;]+/).map(x => x.trim()).filter(Boolean);

  // ---------- servidor (somente POST: o token nunca vai na URL) ----------
  async function post(action, extra) {
    const ep = R().endpoint();
    const r = await fetch(ep, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(Object.assign({ action, key: R().key() }, extra || {})), redirect: 'follow' });
    return r.json();
  }
  const erroTxt = j => j && j.mensagem ? j.mensagem
    : j && j.erro === 'acao' ? 'O seu script ainda é a versão antiga. Cole o novo Code.gs no Apps Script e publique uma nova versão da implantação (veja o guia).'
    : j && j.erro === 'chave' ? 'Chave do painel incorreta.' : j && j.erro === 'ocupado' ? 'O script está sincronizando; tente de novo em alguns segundos.' : 'Resposta inesperada do servidor.';
  const aplicar = j => { st.dados = Object.assign({}, st.dados || {}, { conexoes: j.conexoes, pixels: j.pixels, produtos: j.produtos || (st.dados && st.dados.produtos) || [], paginas: j.paginas || (st.dados && st.dados.paginas) || [], alerta: j.alerta || (st.dados && st.dados.alerta), atencao: j.atencao || (st.dados && st.dados.atencao) }); };

  async function carregar() {
    if (st.loading) return;
    st.loading = true; st.erro = ''; st.modo = live() ? 'live' : 'demo'; redraw();
    try {
      if (!live()) { if (!st.demo) st.demo = DEMO(); st.dados = st.demo; }
      else { const j = await post('meta_estado'); if (!j.ok) throw new Error(erroTxt(j)); st.dados = j; }
    } catch (e) { st.erro = e.message === 'Failed to fetch' ? 'Não consegui falar com o seu Apps Script (sem internet ou URL incorreta).' : e.message; }
    st.loading = false; redraw();
  }

  async function salvarAtencao() {
    const a = st.at; if (!a || st.atSalvando) return;
    const gasto_min = Math.round(Number(String(a.gasto_min).replace(',', '.')) * 100) / 100;
    const cpa_alvo = String(a.cpa_alvo).trim() === '' ? 0 : Math.round(Number(String(a.cpa_alvo).replace(',', '.')) * 100) / 100;
    const sem_venda_am = Number(String(a.sem_venda_am).replace(',', '.'));
    const sem_venda_vm = Number(String(a.sem_venda_vm).replace(',', '.'));
    if (!(gasto_min >= 0 && gasto_min <= 100000)) { msg('Gasto mínimo: use um valor de 0 a 100000.', 'warn'); return redraw(); }
    if (!(cpa_alvo >= 0 && cpa_alvo <= 100000)) { msg('CPA alvo: deixe vazio (automático) ou um valor em reais.', 'warn'); return redraw(); }
    if (!(sem_venda_am >= 0.2 && sem_venda_vm >= sem_venda_am && sem_venda_vm <= 10)) { msg('Sem venda: o amarelo e o vermelho devem ser multiplicadores de 0,2 a 10, com o vermelho maior ou igual ao amarelo.', 'warn'); return redraw(); }
    st.atSalvando = true; msg(''); redraw();
    const payload = { gasto_min, cpa_alvo, sem_venda_am, sem_venda_vm, push: !!a.push };
    try {
      if (!live()) st.demo.atencao = Object.assign({}, st.demo.atencao, payload);
      else { const j = await post('atencao_salvar', payload); if (!j.ok) throw new Error(erroTxt(j)); st.dados.atencao = j.atencao; }
      if (!live()) st.dados.atencao = st.demo.atencao;
      msg('Limites de “Merece atenção” salvos.' + (payload.push ? ' Você receberá um aviso quando surgir um alerta vermelho novo.' : ''), 'ok');
    } catch (e) { msg(e.message, 'bad'); }
    st.atSalvando = false; redraw();
  }

  // ---------- alerta de cliques parados ----------
  async function salvarAlerta() {
    const a = st.al; if (!a || st.alSalvando) return;
    const min = Math.round(Number(a.min)), ini = Number(a.ini), fim = Number(a.fim);
    if (!(min === 0 || (min >= 15 && min <= 1440))) { msg('Minutos sem clique: use 0 (desligado) ou um valor de 15 a 1440.', 'warn'); return redraw(); }
    st.alSalvando = true; msg(''); redraw();
    try {
      if (!live()) st.demo.alerta = { ligado: min > 0, min: min, hora_ini: ini, hora_fim: fim, aberto: false };
      else { const j = await post('alerta_salvar', { min, hora_ini: ini, hora_fim: fim }); if (!j.ok) throw new Error(erroTxt(j)); st.dados.alerta = j.alerta; }
      if (!live()) st.dados.alerta = st.demo.alerta;
      msg(min === 0 ? 'Alerta desligado.' : 'Alerta salvo: avisa após ' + min + ' min sem clique, entre ' + ini + 'h e ' + fim + 'h.', 'ok');
    } catch (e) { msg(e.message, 'bad'); }
    st.alSalvando = false; redraw();
  }

  // ---------- conexões ----------
  const novoCx = c => ({ id: c ? c.id : '', nome: c ? c.nome : '', token: '', contas: c ? c.contas.slice() : [], siglas: Object.assign({}, (c && c.siglas) || {}), achadas: null, buscando: false, salvando: false, maskTok: c ? c.token_mascarado : '', editando: !!c });
  async function buscarContas() {
    const f = st.cx; if (!f || f.buscando) return;
    if (!f.token.trim() && !f.id) { msg('Cole o token de acesso primeiro.', 'warn'); return redraw(); }
    f.buscando = true; msg(''); redraw();
    try {
      if (!live()) { await new Promise(r => setTimeout(r, 350)); f.achadas = DEMO_CONTAS.slice(); }
      else {
        const j = await post('meta_buscar_contas', f.token.trim() ? { token: f.token.trim() } : { conexao_id: f.id });
        if (!j.ok) throw new Error(erroTxt(j));
        f.achadas = j.contas;
      }
      if (!f.achadas.length) msg('Esse token não enxerga nenhuma conta de anúncio. Confira as permissões (ads_read) e o acesso do perfil às contas.', 'warn');
      else msg(f.achadas.length + ' conta(s) encontrada(s). Marque as que quer acompanhar e salve.', 'ok');
    } catch (e) { msg(e.message, 'bad'); }
    f.buscando = false; redraw();
  }
  async function salvarCx() {
    const f = st.cx; if (!f || f.salvando) return;
    if (!f.nome.trim()) { msg('Dê um nome para a conexão (ex.: perfil ou BM).', 'warn'); return redraw(); }
    if (!f.token.trim() && !f.id) { msg('Cole o token de acesso.', 'warn'); return redraw(); }
    f.salvando = true; msg(''); redraw();
    try {
      if (!live()) {
        const d = st.demo, o = { id: f.id || ('cdemo' + Date.now()), nome: f.nome.trim(), origem: 'app', ativo: true, tem_token: true, token_mascarado: f.id ? f.maskTok : '••••••••demo', contas: f.contas.slice(), siglas: siglasLimpas(f.siglas, f.contas) };
        const i = d.conexoes.findIndex(x => x.id === o.id); if (i >= 0) d.conexoes[i] = o; else d.conexoes.push(o);
      } else {
        const j = await post('meta_salvar_conexao', { id: f.id || undefined, nome: f.nome.trim(), token: f.token.trim() || undefined, contas: f.contas, siglas: siglasLimpas(f.siglas, f.contas) });
        if (!j.ok) throw new Error(erroTxt(j));
        aplicar(j);
      }
      st.cx = null; msg('Conexão salva. O gasto dessas contas entra na próxima sincronização (de hora em hora) — ou rode "Sincronizar gasto" no menu da planilha.', 'ok');
    } catch (e) { msg(e.message, 'bad'); f.salvando = false; }
    redraw();
  }
  // v1.13: só as siglas (serve também para a conexão que vem das Propriedades do script)
  async function salvarSiglas() {
    const f = st.sg; if (!f || f.salvando) return;
    const cx = ((st.dados || {}).conexoes || []).find(x => x.id === f.id); if (!cx) { st.sg = null; return redraw(); }
    const siglas = siglasLimpas(f.siglas, cx.contas);
    f.salvando = true; msg(''); redraw();
    try {
      if (live()) { const j = await post('meta_salvar_siglas', { id: f.id, siglas }); if (!j.ok) throw new Error(erroTxt(j)); }
      cx.siglas = siglas;
      st.sg = null; msg('Siglas salvas. Elas entram no nome das campanhas em “Subir campanhas”.', 'ok');
    } catch (e) { msg(e.message, 'bad'); f.salvando = false; }
    redraw();
  }
  async function excluirCx(id) {
    const c = ((st.dados || {}).conexoes || []).find(x => x.id === id); if (!c) return;
    if (!window.confirm('Remover a conexão "' + c.nome + '"? O gasto antigo continua na planilha; só para de atualizar.')) return;
    try {
      if (!live()) st.demo.conexoes = st.demo.conexoes.filter(x => x.id !== id);
      else { const j = await post('meta_excluir_conexao', { id }); if (!j.ok) throw new Error(erroTxt(j)); aplicar(j); }
      msg('Conexão removida.', 'ok');
    } catch (e) { msg(e.message, 'bad'); }
    redraw();
  }

  // ---------- pixels ----------
  const novoPx = p => ({ id: p ? p.id : '', nome: p ? p.nome : '', pixel_id: p ? p.pixel_id : '', token: '', maskTok: p ? p.token_mascarado : '', paginas: p ? p.dominios.join('\n') : '', produtos: p ? p.produtos.slice() : [], outros: '', padrao: p ? !!p.padrao : !(((st.dados || {}).pixels) || []).length, conexao: '', opcoes: null, buscando: false, salvando: false });
  async function buscarPixels() {
    const f = st.px; if (!f || f.buscando) return;
    const cx = ((st.dados || {}).conexoes || []).find(x => x.id === f.conexao);
    if (!cx) { msg('Escolha uma conexão para buscar os pixels.', 'warn'); return redraw(); }
    f.buscando = true; msg(''); redraw();
    try {
      if (!live()) { await new Promise(r => setTimeout(r, 300)); f.opcoes = [{ pixel_id: '1234567890123456', nome: 'Pixel Método Você no Azul' }, { pixel_id: '9988776655443322', nome: 'Pixel Loja B' }]; }
      else { const j = await post('meta_buscar_pixels', { conexao_id: cx.id, contas: cx.contas }); if (!j.ok) throw new Error(erroTxt(j)); f.opcoes = j.pixels; if (j.avisos && j.avisos.length) msg('Algumas contas não responderam: ' + j.avisos.join('; '), 'warn'); }
      if (!f.opcoes.length) msg('Nenhum pixel encontrado nessas contas. Cole o ID do pixel manualmente (Gerenciador de Eventos).', 'warn');
    } catch (e) { msg(e.message, 'bad'); }
    f.buscando = false; redraw();
  }
  async function salvarPx() {
    const f = st.px; if (!f || f.salvando) return;
    if (!/^\d{5,20}$/.test(f.pixel_id.trim())) { msg('O ID do pixel tem só números.', 'warn'); return redraw(); }
    if (!f.token.trim() && !f.id) { msg('Cole o token da API de Conversões deste pixel (Gerenciador de Eventos → Configurações → Gerar token).', 'warn'); return redraw(); }
    const produtos = f.produtos.concat(lista(f.outros).filter(x => /^\d{1,12}$/.test(x))).filter((x, i, a) => a.indexOf(x) === i);
    f.salvando = true; msg(''); redraw();
    try {
      if (!live()) {
        const d = st.demo, o = { id: f.id || ('pdemo' + Date.now()), nome: f.nome.trim() || ('Pixel ' + f.pixel_id.slice(-4)), origem: 'app', pixel_id: f.pixel_id.trim(), tem_token: true, token_mascarado: f.id ? f.maskTok : '••••••••demo', dominios: lista(f.paginas), produtos, padrao: f.padrao };
        if (o.padrao) d.pixels.forEach(x => { x.padrao = false; });
        const i = d.pixels.findIndex(x => x.id === o.id); if (i >= 0) d.pixels[i] = o; else d.pixels.push(o);
      } else {
        const j = await post('meta_salvar_pixel', { id: f.id || undefined, nome: f.nome.trim(), pixel_id: f.pixel_id.trim(), capi_token: f.token.trim() || undefined, dominios: lista(f.paginas), produtos, padrao: f.padrao });
        if (!j.ok) throw new Error(erroTxt(j));
        aplicar(j);
      }
      st.px = null; msg('Pixel salvo. As próximas vendas já usam esta regra.', 'ok');
    } catch (e) { msg(e.message, 'bad'); f.salvando = false; }
    redraw();
  }
  async function excluirPx(id) {
    const p = ((st.dados || {}).pixels || []).find(x => x.id === id); if (!p) return;
    if (!window.confirm('Remover o pixel "' + p.nome + '"?')) return;
    try {
      if (!live()) st.demo.pixels = st.demo.pixels.filter(x => x.id !== id);
      else { const j = await post('meta_excluir_pixel', { id }); if (!j.ok) throw new Error(erroTxt(j)); aplicar(j); }
      msg('Pixel removido.', 'ok');
    } catch (e) { msg(e.message, 'bad'); }
    redraw();
  }

  // ---------- HTML ----------
  const chips = (arr, vazio) => arr && arr.length ? arr.map(x => `<span class="ct-chip">${esc(x)}</span>`).join('') : `<span class="muted">${esc(vazio)}</span>`;
  function hCx(c) {
    const ro = c.origem !== 'app';
    return `<div class="ct-item" data-id="${esc(c.id)}"><div class="ct-top"><div><b>${esc(c.nome)}</b>${ro ? ' <span class="badge gray">vem das Propriedades do script</span>' : ''}${c.ativo ? '' : ' <span class="badge warn">pausada</span>'}
      <div class="ct-sub">Token: <code>${esc(c.token_mascarado || '—')}</code></div></div>
      <div class="ct-btns"><button class="btn ghost" data-ct="sg-edit" data-id="${esc(c.id)}">Siglas</button>${ro ? '' : `<button class="btn" data-ct="cx-edit" data-id="${esc(c.id)}">Editar</button><button class="btn ghost" data-ct="cx-del" data-id="${esc(c.id)}">Remover</button>`}</div></div>
      <div class="ct-chips"><small>${c.contas.length} conta(s) de anúncio:</small> ${c.contas.length ? c.contas.map(x => `<span class="ct-chip">${esc(x)}${(c.siglas || {})[x] ? ' · <b>' + esc(c.siglas[x]) + '</b>' : ''}</span>`).join('') : '<span class="muted">nenhuma conta marcada</span>'}</div>
      ${st.sg && st.sg.id === c.id ? hSgForm(c) : ''}</div>`;
  }
  function hSgForm(c) {
    const f = st.sg;
    return `<div class="ct-form ct-sg"><h4>Sigla curta de cada conta</h4>
      <p class="ct-fine">Vai no fim do nome das campanhas quando você usa o modelo de nome (ex.: <code>[14/12/26] ROBO AD2 - Bm2ca1</code>). Só letras, números, ponto, hífen e _ (até 20). Vazio = o app cria uma a partir do nome da conta.</p>
      ${c.contas.map(id => `<label class="ct-sg-l"><span>${esc(id)}</span><input data-ct-sg="${esc(id)}" value="${esc(f.siglas[id] || '')}" placeholder="Ex.: Bm2ca1" maxlength="20" autocomplete="off" autocapitalize="off" spellcheck="false"></label>`).join('')}
      <div class="ct-actions"><button class="btn primary" data-ct="sg-salvar" ${f.salvando ? 'disabled' : ''}>${f.salvando ? 'Salvando…' : 'Salvar siglas'}</button><button class="btn ghost" data-ct="sg-cancelar">Cancelar</button></div></div>`;
  }
  function hCxForm() {
    const f = st.cx; if (!f) return '';
    const achadas = f.achadas, sel = f.contas;
    const lst = achadas ? `<div class="ct-list"><div class="ct-list-h"><b>${achadas.length} conta(s) neste token</b><span><button class="btn ghost" data-ct="cx-todas">Marcar ativas</button><button class="btn ghost" data-ct="cx-nenhuma">Limpar</button></span></div>` +
      achadas.map(a => `<label class="ct-chk"><input type="checkbox" data-ct-conta="${esc(a.id)}" ${sel.indexOf(a.id) >= 0 ? 'checked' : ''}><span><b>${esc(a.nome || a.id)}</b><small>${esc(a.id)}${a.business ? ' · ' + esc(a.business) : ''} · ${esc(a.status)}</small></span></label>`).join('') + '</div>'
      : (sel.length ? `<div class="ct-chips"><small>Contas já marcadas:</small> ${chips(sel, '')}</div>` : '');
    const sgs = sel.length ? `<div class="ct-sg"><div class="ct-label">Sigla curta de cada conta <span class="muted">(opcional; usada no nome das campanhas, ex.: Bm2ca1)</span></div>${sel.map(id => { const a = (achadas || []).find(x => x.id === id); return `<label class="ct-sg-l"><span>${esc(a && a.nome ? a.nome : id)}</span><input data-ct-sg="${esc(id)}" value="${esc(f.siglas[id] || '')}" placeholder="Ex.: Bm2ca1" maxlength="20" autocomplete="off" autocapitalize="off" spellcheck="false"></label>`; }).join('')}</div>` : '';
    return `<div class="ct-form"><h4>${f.editando ? 'Editar conexão' : 'Nova conexão (perfil / BM)'}</h4>
      <label>Nome<input data-ct-in="cx-nome" value="${esc(f.nome)}" placeholder="Ex.: Perfil Dayane — BM Principal" maxlength="60" autocomplete="off"></label>
      <label>Token de acesso do Meta<input type="password" data-ct-in="cx-token" value="${esc(f.token)}" placeholder="${f.editando ? 'deixe vazio para manter o token ' + esc(f.maskTok) : 'cole o token (ele não é mostrado de novo)'}" autocomplete="off" autocapitalize="off" spellcheck="false"></label>
      <div class="ct-actions"><button class="btn primary" data-ct="cx-buscar" ${f.buscando ? 'disabled' : ''}>${f.buscando ? 'Buscando…' : '🔎 Buscar contas'}</button></div>
      ${lst}
      ${sgs}
      <div class="ct-actions"><button class="btn primary" data-ct="cx-salvar" ${f.salvando ? 'disabled' : ''}>${f.salvando ? 'Salvando…' : 'Salvar conexão'}</button><button class="btn ghost" data-ct="cx-cancelar">Cancelar</button></div></div>`;
  }
  function hPx(p) {
    const ro = p.origem !== 'app', prod = (st.dados.produtos || []);
    const nomeProd = id => (prod.find(x => x.id === id) || {}).nome || id;
    return `<div class="ct-item" data-id="${esc(p.id)}"><div class="ct-top"><div><b>${esc(p.nome)}</b> ${p.padrao ? '<span class="badge ok">padrão</span>' : ''}${ro ? ' <span class="badge gray">vem das Propriedades do script</span>' : ''}
      <div class="ct-sub">Pixel <code>${esc(p.pixel_id)}</code> · token da API <code>${esc(p.token_mascarado || '—')}</code></div></div>
      ${ro ? '' : `<div class="ct-btns"><button class="btn" data-ct="px-edit" data-id="${esc(p.id)}">Editar</button><button class="btn ghost" data-ct="px-del" data-id="${esc(p.id)}">Remover</button></div>`}</div>
      <div class="ct-chips"><small>Produtos:</small> ${chips(p.produtos.map(nomeProd), 'nenhum específico')}</div>
      <div class="ct-chips"><small>Páginas:</small> ${chips(p.dominios, 'nenhuma específica')}</div></div>`;
  }
  function hPxForm() {
    const f = st.px; if (!f) return '';
    const d = st.dados, prod = d.produtos || [], pags = d.paginas || [], cxs = (d.conexoes || []).filter(x => x.tem_token);
    const sugest = pags.filter(x => lista(f.paginas).indexOf(x) < 0);
    return `<div class="ct-form"><h4>${f.id ? 'Editar pixel' : 'Novo pixel'}</h4>
      <label>Nome<input data-ct-in="px-nome" value="${esc(f.nome)}" placeholder="Ex.: Pixel Método Você no Azul" maxlength="60" autocomplete="off"></label>
      <div class="ct-row"><label>Buscar pixels pela conexão<select data-ct-in="px-conexao"><option value="">— escolha —</option>${cxs.map(x => `<option value="${esc(x.id)}" ${f.conexao === x.id ? 'selected' : ''}>${esc(x.nome)}</option>`).join('')}</select></label>
        <button class="btn" data-ct="px-buscar" ${f.buscando ? 'disabled' : ''}>${f.buscando ? 'Buscando…' : '🔎 Buscar pixels'}</button></div>
      ${f.opcoes && f.opcoes.length ? `<div class="ct-chips"><small>Toque para usar:</small> ${f.opcoes.map(o => `<button class="ct-chip btn-chip ${o.pixel_id === f.pixel_id ? 'on' : ''}" data-ct="px-usar" data-pid="${esc(o.pixel_id)}" data-nome="${esc(o.nome)}">${esc(o.nome || o.pixel_id)} · ${esc(o.pixel_id)}</button>`).join('')}</div>` : ''}
      <label>ID do pixel<input data-ct-in="px-id" inputmode="numeric" value="${esc(f.pixel_id)}" placeholder="só números" autocomplete="off"></label>
      <label>Token da API de Conversões deste pixel<input type="password" data-ct-in="px-token" value="${esc(f.token)}" placeholder="${f.id ? 'deixe vazio para manter o token ' + esc(f.maskTok) : 'cole o token (ele não é mostrado de novo)'}" autocomplete="off" autocapitalize="off" spellcheck="false"></label>
      <div class="ct-sub2"><b>Quando usar este pixel?</b> A venda procura o pixel assim: <b>1º pelo produto</b>, <b>2º pela página do clique</b>, <b>3º o pixel padrão</b>.</div>
      <div class="ct-label">Produtos da Hotmart que usam este pixel</div>
      <div class="ct-checks">${prod.length ? prod.map(x => `<label class="ct-chk sm"><input type="checkbox" data-ct-prod="${esc(x.id)}" ${f.produtos.indexOf(x.id) >= 0 ? 'checked' : ''}><span><b>${esc(x.nome)}</b><small>${esc(x.id)}</small></span></label>`).join('') : '<span class="muted">Os produtos aparecem aqui depois da primeira venda sincronizada. Você também pode digitar os IDs abaixo.</span>'}</div>
      <label>Outros IDs de produto (separe por vírgula)<input data-ct-in="px-outros" value="${esc(f.outros)}" placeholder="Ex.: 3851201, 3914482" autocomplete="off"></label>
      <label>Páginas (uma por linha): <code>dominio.com</code> ou <code>dominio.com/slug</code><textarea data-ct-in="px-paginas" rows="3" placeholder="dayane.com.br/metodo-azul">${esc(f.paginas)}</textarea></label>
      ${sugest.length ? `<div class="ct-chips"><small>Páginas que já recebi cliques:</small> ${sugest.map(x => `<button class="ct-chip btn-chip" data-ct="px-pagina" data-pg="${esc(x)}">+ ${esc(x)}</button>`).join('')}</div>` : ''}
      <label class="ct-chk"><input type="checkbox" data-ct-in="px-padrao" ${f.padrao ? 'checked' : ''}><span><b>Pixel padrão</b><small>usado quando nenhum produto ou página casa</small></span></label>
      <div class="ct-actions"><button class="btn primary" data-ct="px-salvar" ${f.salvando ? 'disabled' : ''}>${f.salvando ? 'Salvando…' : 'Salvar pixel'}</button><button class="btn ghost" data-ct="px-cancelar">Cancelar</button></div></div>`;
  }
  const horas = (sel, de, ate) => { let o = ''; for (let h = de; h <= ate; h++) o += `<option value="${h}" ${h === sel ? 'selected' : ''}>${String(h).padStart(2, '0')}h</option>`; return o; };
  function hAlerta(d) {
    const al = d.alerta; if (!al) return '';
    if (!st.al) st.al = { min: al.min, ini: al.hora_ini, fim: al.hora_fim };
    const a = st.al;
    return `<div class="card"><h3>3. Alerta de cliques parados <span class="sub">${al.ligado ? 'ligado' : 'desligado'}</span></h3>
      <p class="muted">Se os anúncios estão gastando hoje e nenhum clique chega na sua página por muito tempo, você recebe <b>uma</b> notificação (e no Telegram, se configurado). Quando os cliques voltam, vem um aviso de "voltou". Cliques de teste (utm_content começando com <code>teste</code>) não contam.</p>
      <div class="ct-form"><div class="al-row">
        <label>Avisar após quantos minutos sem clique? (0 = desligado)<input data-ct-in="al-min" inputmode="numeric" value="${esc(a.min)}" maxlength="4" autocomplete="off"></label>
        <label>Só a partir de<select data-ct-in="al-ini">${horas(Number(a.ini), 0, 23)}</select></label>
        <label>Até<select data-ct-in="al-fim">${horas(Number(a.fim), 1, 24)}</select></label></div>
        <div class="ct-sub2">Horário de Brasília (America/Sao_Paulo). Fora dele ou com gasto zerado hoje, nada é enviado. O script confere a cada 15 minutos.${al.aberto ? ' <b>Há um alerta aberto agora</b> (será encerrado quando chegar um clique).' : ''}</div>
        <div class="ct-actions"><button class="btn primary" data-ct="al-salvar" ${st.alSalvando ? 'disabled' : ''}>${st.alSalvando ? 'Salvando…' : 'Salvar alerta'}</button></div></div></div>`;
  }
  function hAtencao(d) {
    const at = d.atencao; if (!at) return '';
    if (!st.at) st.at = { gasto_min: at.gasto_min, cpa_alvo: at.cpa_alvo || '', sem_venda_am: at.sem_venda_am, sem_venda_vm: at.sem_venda_vm, push: !!at.push };
    const a = st.at;
    return `<div class="card"><h3>4. Merece atenção <span class="sub">alertas na aba Atenção</span></h3>
      <p class="muted">Na página inicial aparece uma faixa compacta com o resumo (vermelho/amarelo). Toque nela — ou na aba <b>Atenção</b> — para ver a lista de campanhas (e anúncios, quando for o caso) com CPA caro, gasto sem venda, CTR baixo, CPC/CPM alto, queda de cliques, frequência alta ou checkouts sem venda na Hotmart. Os números são do período que você selecionou, comparados com a média da conta.</p>
      <div class="ct-form"><div class="al-row">
        <label>Gasto mínimo para analisar (R$)<input data-ct-in="at-min" inputmode="decimal" value="${esc(a.gasto_min)}" maxlength="8" autocomplete="off"></label>
        <label>CPA alvo (R$), vazio = automático<input data-ct-in="at-cpa" inputmode="decimal" value="${esc(a.cpa_alvo)}" placeholder="média da conta" maxlength="8" autocomplete="off"></label>
      </div>
      <div class="al-row">
        <label>Sem venda, alerta amarelo ao gastar X vezes o CPA<input data-ct-in="at-am" inputmode="decimal" value="${esc(a.sem_venda_am)}" maxlength="5" autocomplete="off"></label>
        <label>Sem venda, alerta vermelho ao gastar X vezes o CPA<input data-ct-in="at-vm" inputmode="decimal" value="${esc(a.sem_venda_vm)}" maxlength="5" autocomplete="off"></label>
      </div>
      <label class="ct-chk"><input type="checkbox" data-ct-in="at-push" ${a.push ? 'checked' : ''}><span><b>Avisar no celular (e no Telegram) quando surgir um alerta vermelho novo</b><small>No máximo um aviso por campanha e métrica por dia. Desligado por padrão.</small></span></label>
      <div class="ct-sub2">Outros limites (CTR, CPC, CPM, frequência, queda de cliques) usam padrões de gestor de tráfego e também podem ser ajustados nas Propriedades do script (<code>ATENCAO_REGRAS</code>).</div>
      <div class="ct-actions"><button class="btn primary" data-ct="at-salvar" ${st.atSalvando ? 'disabled' : ''}>${st.atSalvando ? 'Salvando…' : 'Salvar limites'}</button></div></div></div>`;
  }
  function html() {
    const d = st.dados;
    if (st.erro && !d) return `<div class="card" style="border-color:rgba(255,93,115,.5)"><b class="neg">Não consegui abrir a tela.</b><div class="muted" style="margin-top:4px">${esc(st.erro)}</div><div class="ia-actions"><button class="btn" data-ct="recarregar">Tentar de novo</button></div></div>`;
    if (!d) return '<div class="loading">Carregando…</div>';
    const demo = st.modo !== 'live';
    return `<div class="ct">
      <div class="card ia-head"><h2 style="font-size:20px">Contas Meta e pixels</h2>
        <p class="muted">Cadastre aqui todos os seus perfis/BMs (um token cada) e os pixels de cada produto ou página. O gasto de todas as contas entra no painel e cada venda vai para o pixel certo na API de Conversões.</p>
        <p class="ct-fine">🔒 Os tokens vão direto para o <b>seu</b> Apps Script (Propriedades do script) e nunca voltam para este app: aqui aparece só o final deles. ${demo ? '<b>Modo exemplo:</b> nada é enviado nem salvo.' : ''}</p>
        ${st.msg ? `<div class="ia-msg ${esc(st.msg.tipo)}">${esc(st.msg.t)}</div>` : ''}${st.erro ? `<div class="ia-msg bad">${esc(st.erro)}</div>` : ''}</div>
      <div class="card"><h3>1. Conexões Meta (perfis / BMs) <span class="sub">${d.conexoes.length}</span></h3>
        ${d.conexoes.length ? d.conexoes.map(hCx).join('') : '<p class="muted">Nenhuma conexão ainda. Adicione a primeira abaixo.</p>'}
        ${st.cx ? hCxForm() : '<div class="ct-actions"><button class="btn primary" data-ct="cx-novo">+ Adicionar conexão</button></div>'}</div>
      <div class="card"><h3>2. Pixels e API de Conversões <span class="sub">${d.pixels.length}</span></h3>
        ${d.pixels.length ? d.pixels.map(hPx).join('') : '<p class="muted">Nenhum pixel ainda. Adicione abaixo.</p>'}
        ${st.px ? hPxForm() : '<div class="ct-actions"><button class="btn primary" data-ct="px-novo">+ Adicionar pixel</button></div>'}</div>
      ${hAlerta(d)}
      ${hAtencao(d)}
      <div class="card"><h3>Como a venda escolhe o pixel</h3><ol class="ia-ul"><li><b>Produto:</b> se o produto da venda está marcado em algum pixel, usa esse.</li><li><b>Página:</b> senão, olha a página onde a pessoa clicou (<code>dominio/slug</code> mais específico vence).</li><li><b>Padrão:</b> senão, usa o pixel marcado como padrão.</li></ol></div></div>`;
  }

  // ---------- eventos ----------
  const FORM = { 'cx-nome': ['cx', 'nome'], 'cx-token': ['cx', 'token'], 'px-nome': ['px', 'nome'], 'px-id': ['px', 'pixel_id'], 'px-token': ['px', 'token'], 'px-outros': ['px', 'outros'], 'px-paginas': ['px', 'paginas'] };
  document.addEventListener('input', e => {
    const sg = e.target && e.target.dataset && e.target.dataset.ctSg;
    if (sg) { const alvo = st.sg || st.cx; if (alvo) alvo.siglas[sg] = e.target.value; return; }
    const k = e.target && e.target.dataset && e.target.dataset.ctIn; if (!k) return;
    if (FORM[k]) st[FORM[k][0]][FORM[k][1]] = e.target.value;
    else if (k === 'al-min' && st.al) st.al.min = e.target.value;
    else if (k === 'at-min' && st.at) st.at.gasto_min = e.target.value;
    else if (k === 'at-cpa' && st.at) st.at.cpa_alvo = e.target.value;
    else if (k === 'at-am' && st.at) st.at.sem_venda_am = e.target.value;
    else if (k === 'at-vm' && st.at) st.at.sem_venda_vm = e.target.value;
  });
  document.addEventListener('change', e => {
    const t = e.target; if (!t || !t.dataset) return;
    if (t.dataset.ctConta !== undefined && st.cx) { const i = st.cx.contas.indexOf(t.dataset.ctConta); if (t.checked && i < 0) st.cx.contas.push(t.dataset.ctConta); if (!t.checked && i >= 0) st.cx.contas.splice(i, 1); redraw(); }
    else if (t.dataset.ctProd !== undefined && st.px) { const i = st.px.produtos.indexOf(t.dataset.ctProd); if (t.checked && i < 0) st.px.produtos.push(t.dataset.ctProd); if (!t.checked && i >= 0) st.px.produtos.splice(i, 1); }
    else if (t.dataset.ctIn === 'px-padrao' && st.px) st.px.padrao = t.checked;
    else if (t.dataset.ctIn === 'px-conexao' && st.px) st.px.conexao = t.value;
    else if (t.dataset.ctIn === 'al-ini' && st.al) st.al.ini = t.value;
    else if (t.dataset.ctIn === 'al-fim' && st.al) st.al.fim = t.value;
    else if (t.dataset.ctIn === 'at-push' && st.at) st.at.push = t.checked;
  });
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-ct]'); if (!b) return;
    const k = b.dataset.ct, d = st.dados || {};
    if (k === 'sg-edit') { const c = (d.conexoes || []).find(x => x.id === b.dataset.id); st.sg = c ? { id: c.id, siglas: Object.assign({}, c.siglas || {}), salvando: false } : null; msg(''); redraw(); }
    else if (k === 'sg-cancelar') { st.sg = null; redraw(); }
    else if (k === 'sg-salvar') salvarSiglas();
    else if (k === 'cx-novo') { st.cx = novoCx(); msg(''); redraw(); }
    else if (k === 'cx-edit') { st.cx = novoCx((d.conexoes || []).find(x => x.id === b.dataset.id)); msg(''); redraw(); }
    else if (k === 'cx-cancelar') { st.cx = null; msg(''); redraw(); }
    else if (k === 'cx-buscar') buscarContas();
    else if (k === 'cx-salvar') salvarCx();
    else if (k === 'cx-del') excluirCx(b.dataset.id);
    else if (k === 'cx-todas') { st.cx.contas = (st.cx.achadas || []).filter(a => a.ativa).map(a => a.id); redraw(); }
    else if (k === 'cx-nenhuma') { st.cx.contas = []; redraw(); }
    else if (k === 'px-novo') { st.px = novoPx(); msg(''); redraw(); }
    else if (k === 'px-edit') { st.px = novoPx((d.pixels || []).find(x => x.id === b.dataset.id)); msg(''); redraw(); }
    else if (k === 'px-cancelar') { st.px = null; msg(''); redraw(); }
    else if (k === 'px-buscar') buscarPixels();
    else if (k === 'px-usar') { st.px.pixel_id = b.dataset.pid; if (!st.px.nome.trim()) st.px.nome = b.dataset.nome; redraw(); }
    else if (k === 'px-pagina') { st.px.paginas = (st.px.paginas.trim() ? st.px.paginas.trim() + '\n' : '') + b.dataset.pg; redraw(); }
    else if (k === 'px-salvar') salvarPx();
    else if (k === 'px-del') excluirPx(b.dataset.id);
    else if (k === 'al-salvar') salvarAlerta();
    else if (k === 'at-salvar') salvarAtencao();
    else if (k === 'recarregar') { st.erro = ''; carregar(); }
  });

  window.CONTAS = { html, mount() {
    const modo = live() ? 'live' : 'demo';
    if (modo !== st.modo) { st.dados = null; st.al = null; st.at = null; st.cx = st.px = st.sg = null; st.msg = null; st.erro = ''; }
    if (!st.dados && !st.loading && !st.erro) carregar();
  } };
})();
