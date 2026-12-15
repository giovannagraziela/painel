/* Aba "Subir campanhas": cria N campanhas iguais no Meta (1 campanha → 1 conjunto → 1 anúncio cada), mudando só o criativo.
   Tudo passa pelo SEU Apps Script (POST com a DASHBOARD_KEY); o token do Meta nunca vem para o app.
   Modo exemplo: tudo é simulado no navegador (nada é enviado ao Meta). */
(function () {
  'use strict';
  const R = () => window.RHM || {};
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const live = () => !!(R().endpoint && R().endpoint() && R().key && R().key());
  const redraw = () => { if (R().render) R().render(); };
  const LS = { get: k => { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} } };
  const K_CFG = 'rhm_subir_cfg', K_MOD = 'rhm_subir_modelos';
  const espera = ms => new Promise(r => setTimeout(r, ms));
  const brl = v => 'R$ ' + Number(v || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const tam = b => b >= 1048576 ? (b / 1048576).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB';
  const MAX_IMG = 20 * 1048576, MAX_VID = 1024 * 1048576, PARTE = 4 * 1048576;

  const URL_TAGS_PADRAO = 'utm_source=FB&utm_campaign={{campaign.name}}|{{campaign.id}}&utm_medium={{adset.name}}|{{adset.id}}&utm_content={{ad.name}}|{{ad.id}}&utm_term={{placement}}&xcod=FBhQwK21wXxR{{campaign.name}}|{{campaign.id}}hQwK21wXxR{{adset.name}}|{{adset.id}}hQwK21wXxR{{ad.name}}|{{ad.id}}hQwK21wXxR{{placement}}';
  const CTAS = [['SHOP_NOW', 'Comprar agora'], ['LEARN_MORE', 'Saiba mais'], ['BUY_NOW', 'Comprar'], ['ORDER_NOW', 'Peça agora'], ['GET_OFFER', 'Obter oferta'], ['SIGN_UP', 'Cadastre-se'],
    ['SUBSCRIBE', 'Assinar'], ['CONTACT_US', 'Fale conosco'], ['DOWNLOAD', 'Baixar'], ['APPLY_NOW', 'Inscreva-se'], ['WATCH_MORE', 'Assistir mais'], ['SEE_MORE', 'Ver mais']];
  const POS = [['fb_feed', 'Facebook — Feed'], ['fb_story', 'Facebook — Stories'], ['fb_reels', 'Facebook — Reels'], ['fb_marketplace', 'Facebook — Marketplace'], ['fb_video_feeds', 'Facebook — Feed de vídeos'],
    ['fb_search', 'Facebook — Resultados de busca'], ['ig_feed', 'Instagram — Feed'], ['ig_story', 'Instagram — Stories'], ['ig_reels', 'Instagram — Reels'], ['ig_explore', 'Instagram — Explorar'],
    ['ig_explore_home', 'Instagram — Página inicial do Explorar'], ['ig_profile_feed', 'Instagram — Feed do perfil'], ['an_classic', 'Audience Network'], ['msg_story', 'Messenger — Stories'], ['wa_status', 'WhatsApp — Status']];
  const POS_PADRAO = ['fb_feed', 'fb_story', 'fb_reels', 'ig_feed', 'ig_story', 'ig_reels'];
  // evento de conversão do conjunto (promoted_object.custom_event_type do Meta)
  const EVENTOS = [['PURCHASE', 'Compra (Purchase)'], ['INITIATED_CHECKOUT', 'Finalização de compra (InitiateCheckout)'], ['ADD_PAYMENT_INFO', 'Adicionar dados de pagamento (AddPaymentInfo)'],
    ['ADD_TO_CART', 'Adicionar ao carrinho (AddToCart)'], ['LEAD', 'Cadastro / lead (Lead)'], ['COMPLETE_REGISTRATION', 'Cadastro concluído (CompleteRegistration)'], ['CONTENT_VIEW', 'Visualização de conteúdo (ViewContent)']];
  const eventoNome = v => (EVENTOS.find(e => e[0] === v) || EVENTOS[0])[1];

  // v1.13: países (sigla ISO de 2 letras; nome em português e bandeira vêm do navegador)
  const ISO = ('AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ ' +
    'DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP ' +
    'KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ ' +
    'OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ ' +
    'UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS XK YE YT ZA ZM ZW').split(' ');
  let dnPais = null;
  const nomePais = iso => { if (iso === 'XK') return 'Kosovo'; try { dnPais = dnPais || new Intl.DisplayNames(['pt-BR'], { type: 'region' }); return dnPais.of(iso) || iso; } catch (e) { return iso; } };
  const bandeira = iso => /^[A-Z]{2}$/.test(String(iso || '')) ? String.fromCodePoint(127397 + iso.charCodeAt(0), 127397 + iso.charCodeAt(1)) : '🌐';
  const EUROPA = ['AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'GR', 'HU', 'IE', 'IT', 'LV', 'LT', 'LU', 'MT', 'NL', 'PL', 'PT', 'RO', 'SK', 'SI', 'ES', 'SE', 'IS', 'LI', 'NO', 'GB', 'CH'];   // UE + EEE + Reino Unido + Suíça
  const ATALHOS_PAIS = [['dach', 'Alemanha + Áustria + Suíça', ['DE', 'AT', 'CH']], ['europa', 'Europa', EUROPA], ['eua_ca', 'EUA + Canadá', ['US', 'CA']]];
  // v1.13: idiomas comuns (chaves de locale do Meta, as mesmas da busca type=adlocale); a lista completa vem do Meta pelo Apps Script
  const IDIOMAS_PADRAO = [{ id: 'de', name: 'Alemão', keys: [5] }, { id: 'en', name: 'Inglês (todos)', keys: [6, 24] }, { id: 'fr', name: 'Francês', keys: [9, 44] },
    { id: 'it', name: 'Italiano', keys: [10] }, { id: 'es', name: 'Espanhol', keys: [7, 23] }, { id: 'pt_BR', name: 'Português (Brasil)', keys: [16] },
    { id: 'pt_PT', name: 'Português (Portugal)', keys: [31] }, { id: 'nl', name: 'Holandês', keys: [14] }, { id: 'pl', name: 'Polonês', keys: [15] }];
  const K_IDIOMAS = 'rhm_subir_idiomas';
  const APARELHOS = [['todos', 'Todos os aparelhos'], ['ios', 'Só iPhone (iOS)'], ['android', 'Só Android']];
  const MAX_VAR = 5;                                          // até 5 textos e 5 títulos (limite do Meta)
  const semAcento = v => String(v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

  // data/hora de Brasília
  function agoraSp() {
    const p = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date());
    const g = t => (p.find(x => x.type === t) || {}).value; return { dia: g('year') + '-' + g('month') + '-' + g('day'), hora: g('hour') + ':' + g('minute') };
  }
  const addDia = (s, n) => { const d = new Date(s + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  const msSp = (dia, hora) => { const m = String(dia || '').match(/^(\d{4})-(\d\d)-(\d\d)$/), h = String(hora || '').match(/^(\d\d):(\d\d)$/); return m && h ? Date.UTC(+m[1], +m[2] - 1, +m[3], +h[1] + 3, +h[2]) : NaN; };
  const dmy = s => s ? s.slice(8, 10) + '/' + s.slice(5, 7) + '/' + s.slice(0, 4) : '';

  function cfgPadrao() {
    const a = agoraSp();
    return { conta: '', page_id: '', ig_id: '', pixel_id: '', evento: 'PURCHASE', extras: {}, orc_tipo: 'conjunto', orcamento: '', lance: 'auto', bid_cap: '', prefixo: '', prefixo_conjunto: '', prefixo_anuncio: '', multi_anunciantes: false,
      publico: { modo: 'advantage', paises: ['BR'], paises_excluir: [], idiomas: [], aparelho: 'todos', idade_min: 18, idade_max: 65, genero: 'todos', interesses: [], usar_bruto: false, bruto: null },
      posicionamentos: { modo: 'auto', lista: POS_PADRAO.slice() },
      texto: '', textos_extra: [], titulo: '', titulos_extra: [], descricao: '', cta: 'SHOP_NOW', url: 'https://agulhaepano.com.br/natal', url_tags: URL_TAGS_PADRAO,
      desligar_melhorias: true, nome_modelo: true, nome_curto: '',
      quando: 'agora', inicio_dia: addDia(a.dia, 1), inicio_hora: '00:00', tem_fim: false, fim_dia: addDia(a.dia, 8), fim_hora: '00:00', pausado: false };
  }
  function cfgCarregar() {
    let c = cfgPadrao();
    try { const o = JSON.parse(LS.get(K_CFG) || 'null'); if (o && typeof o === 'object') c = mesclar(c, o); } catch (e) {}
    const a = agoraSp();                                   // data de programação velha: volta para amanhã
    if (!(msSp(c.inicio_dia, c.inicio_hora) > Date.now())) { c.inicio_dia = addDia(a.dia, 1); c.inicio_hora = '00:00'; }
    return c;
  }
  function mesclar(base, o) {
    const c = Object.assign({}, base, o);
    c.publico = Object.assign({}, base.publico, o.publico || {});
    c.posicionamentos = Object.assign({}, base.posicionamentos, o.posicionamentos || {});
    c.extras = o.extras && typeof o.extras === 'object' ? JSON.parse(JSON.stringify(o.extras)) : {};
    ['paises', 'paises_excluir', 'idiomas', 'interesses'].forEach(k => { if (!Array.isArray(c.publico[k])) c.publico[k] = (base.publico[k] || []).slice(); });   // rascunho/modelo antigo
    ['textos_extra', 'titulos_extra'].forEach(k => { c[k] = Array.isArray(c[k]) ? c[k].map(x => String(x == null ? '' : x)).slice(0, MAX_VAR - 1) : []; });
    return c;
  }
  const salvarRascunho = () => LS.set(K_CFG, JSON.stringify(st.cfg));

  const st = { modo: '', carregando: false, erro: '', msg: null, inicio: null, contas: {}, carregandoConta: '', cfg: cfgCarregar(), carregandoLista: {}, itens: [], revisao: false, enviando: false, lote: '',
    intQ: '', intRes: null, intBuscando: false, copiarId: '', copiando: false, modeloSel: '', modeloNome: '', salvandoModelo: false, avisos: [], demo: null, seq: 0,
    msQ: { paises: '', excluir: '', idiomas: '' }, idiomas: null, idiomasLendo: false, link: null, linkP: null, linkForcar: '', dataLote: '' };
  const msg = (t, tipo) => { st.msg = t ? { t, tipo: tipo || 'info' } : null; };

  // ---------- dados de exemplo ----------
  const DEMO = {
    inicio: { ok: true, contas: [{ id: 'act_1048223310', nome: 'CA-Atelier Agulha e Pano', bm: 'BM Agulha e Pano', conexao: 'Perfil Dayane — BM Principal', ativa: true, moeda: 'BRL', sigla: 'Bm1ca1' }, { id: 'act_1048223311', nome: 'CA-Agulha e Pano 02', bm: 'BM Agulha e Pano', conexao: 'Perfil Dayane — BM Principal', ativa: true, moeda: 'USD', sigla: '' }],
      pixels_cadastrados: [{ pixel_id: '1234567890123456', nome: 'Agulha e Pano', padrao: true }],
      modelos: [{ id: 'mdemo1', nome: 'Natal — padrão', salvo_em: '2026-11-28 21:10', cfg: null }] },
    conta: { ok: true, conta: { id: 'act_1048223310', nome: 'Agulha e Pano — Conta 01', moeda: 'BRL', status: 'Ativa', ativa: true, fuso: 'America/Sao_Paulo' },
      paginas: [{ id: '104882231000001', nome: 'Agulha e Pano' }, { id: '104882231000002', nome: 'Dayane Persolen' }],
      instagram: [{ id: '178414000000001', nome: '@agulhaepano', page_id: '104882231000001' }],
      pixels: [{ id: '1234567890123456', nome: 'Agulha e Pano' }],
      campanhas: [{ id: '120210000000001', nome: '[NATAL] Vídeo 03 — Árvore de feltro', status: 'ACTIVE' }, { id: '120210000000002', nome: '[NATAL] Imagem 01 — Kit completo', status: 'ACTIVE' }, { id: '120210000000003', nome: '[NATAL] Carrossel antigo', status: 'PAUSED' }], avisos: [] },
    copia: { ok: true, nome: '[NATAL] Vídeo 03 — Árvore de feltro', avisos: [], cfg: { page_id: '104882231000001', ig_id: '178414000000001', pixel_id: '1234567890123456', orc_tipo: 'conjunto', multi_anunciantes: false, orcamento: 30,
      publico: { modo: 'advantage', paises: ['BR'], idade_min: 25, idade_max: 65, genero: 'm', interesses: [{ id: '6003107902433', name: 'Artesanato' }, { id: '6003384912200', name: 'Costura' }], usar_bruto: false },
      posicionamentos: { modo: 'auto', lista: [] }, texto: '🎄 Aprenda a fazer enfeites de Natal em feltro e costura criativa, mesmo que você nunca tenha costurado.\n\nAulas passo a passo, moldes prontos e acesso imediato.', titulo: 'Curso Natalino — Agulha e Pano', descricao: 'Moldes + aulas gravadas', cta: 'SHOP_NOW', url: 'https://agulhaepano.com.br/natal', url_tags: URL_TAGS_PADRAO } },
    interesses: [{ id: '6003107902433', name: 'Artesanato', publico_min: 180000000, publico_max: 212000000, caminho: 'Interesses › Hobbies e atividades' }, { id: '6003384912200', name: 'Costura', publico_min: 61000000, publico_max: 72000000, caminho: 'Interesses › Hobbies e atividades' },
      { id: '6003020834693', name: 'Patchwork', publico_min: 9800000, publico_max: 11500000, caminho: 'Interesses › Hobbies e atividades' }, { id: '6003139266461', name: 'Bordado', publico_min: 21000000, publico_max: 24700000, caminho: 'Interesses › Hobbies e atividades' }]
  };
  async function demoPost(action, d) {
    await espera(action === 'subir_video_parte' ? 180 : 260);
    if (action === 'subir_inicio') { const x = JSON.parse(JSON.stringify(DEMO.inicio)); x.modelos = x.modelos.concat(st.demo ? st.demo.modelos : []); x.modelos[0].cfg = DEMO.copia.cfg; return x; }
    if (action === 'subir_conta') { const x = JSON.parse(JSON.stringify(DEMO.conta)); x.conta.id = d.conta; x.conta.nome = (DEMO.inicio.contas.find(c => c.id === d.conta) || {}).nome || d.conta; return x; }
    if (action === 'subir_copiar') return JSON.parse(JSON.stringify(DEMO.copia));
    if (action === 'subir_interesses') return { ok: true, interesses: DEMO.interesses.filter(i => i.name.toLowerCase().indexOf(String(d.q).toLowerCase().slice(0, 3)) >= 0 || String(d.q).length < 3).concat(String(d.q).length >= 3 ? [] : []) };
    if (action === 'subir_validar') return { ok: true };
    if (action === 'subir_link') return /quebrad|404/i.test(d.url) ? { ok: true, link_ok: false, status: 404, mensagem: 'A página respondeu HTTP 404 (página não encontrada).' } : { ok: true, link_ok: true, status: 200, mensagem: 'Link ok' };
    if (action === 'subir_idiomas') return { ok: true, idiomas: [], padrao: IDIOMAS_PADRAO };
    if (action === 'subir_imagem') return { ok: true, hash: 'd3m0' + Math.random().toString(16).slice(2, 14).padEnd(12, '0') };
    if (action === 'subir_video_inicio') return { ok: true, sessao: '9' + Date.now(), video_id: '7' + Date.now(), ini: 0, fim: Math.min(d.tamanho, PARTE * 2), max_parte: PARTE };
    if (action === 'subir_video_parte') { const ini = Math.min(d.tamanho_total, d.ini + PARTE); return { ok: true, ini, fim: ini >= d.tamanho_total ? ini : Math.min(d.tamanho_total, ini + PARTE * 2) }; }
    if (action === 'subir_video_fim') return { ok: true };
    if (action === 'subir_video_status') { st.seq++; return st.seq % 3 ? { ok: true, pronto: false, progresso: (st.seq % 3) * 40 } : { ok: true, pronto: true, thumb: 'https://scontent.example/thumb.jpg' }; }
    if (action === 'subir_criar') {
      const it = d.item;
      if (/erro/i.test(it.nome)) return { ok: false, erro: 'meta', etapa: 'criativo', codigo: '100/1487194', mensagem: 'Texto do anúncio com mais de 20% de símbolos repetidos (exemplo de erro do modo de demonstração).', desfeito: true };
      const id = '1202' + String(Date.now()).slice(-9) + d.idx;
      return { ok: true, campaign_id: id, adset_id: id + '1', ad_id: id + '2', status: d.cfg.pausado ? 'pausada' : (d.cfg.inicio ? 'programada' : 'ativa'), inicio: d.cfg.inicio, link: 'https://adsmanager.facebook.com/adsmanager/manage/campaigns?act=' + d.conta.replace('act_', '') + '&selected_campaign_ids=' + id };
    }
    if (action === 'subir_modelo_salvar') { st.demo = st.demo || { modelos: [] }; const m = { id: 'mdemo' + Date.now(), nome: d.nome, salvo_em: agoraSp().dia + ' ' + agoraSp().hora, cfg: d.cfg }; st.demo.modelos.push(m); return { ok: true, id: m.id, modelos: DEMO.inicio.modelos.concat(st.demo.modelos) }; }
    if (action === 'subir_modelo_excluir') { if (st.demo) st.demo.modelos = st.demo.modelos.filter(m => m.id !== d.id); return { ok: true, modelos: DEMO.inicio.modelos.filter(m => m.id !== d.id).concat(st.demo ? st.demo.modelos : []) }; }
    return { ok: false, erro: 'acao' };
  }

  // ---------- servidor ----------
  async function post(action, extra) {
    if (!live()) return demoPost(action, extra || {});
    let r; try { r = await fetch(R().endpoint(), { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(Object.assign({ action, key: R().key() }, extra || {})), redirect: 'follow' }); }
    catch (e) { throw new Error('Não consegui falar com o seu Apps Script (sem internet ou URL incorreta).'); }
    let j; try { j = await r.json(); } catch (e) { throw new Error('O Apps Script respondeu algo inesperado. Confira se publicou a Nova versão da implantação.'); }
    return j;
  }
  const erroTxt = j => j && j.mensagem ? j.mensagem + (j.codigo ? ' (código ' + j.codigo + ')' : '')
    : j && j.erro === 'acao' ? 'O seu script ainda é a versão antiga. Cole o novo Code.gs no Apps Script e publique uma Nova versão da implantação.'
    : j && j.erro === 'chave' ? 'Chave do painel incorreta.' : 'Resposta inesperada do servidor.';
  async function postOk(action, extra, tentativas) {
    let ultimo;
    for (let i = 0; i < (tentativas || 1); i++) {
      try { const j = await post(action, extra); if (j && j.ok) return j; ultimo = new Error(erroTxt(j)); ultimo.resp = j; if (j && j.erro !== 'falha' && !(j.erro === 'meta' && /temporária|limitou/.test(j.mensagem || ''))) break; }
      catch (e) { ultimo = e; }
      if (i + 1 < (tentativas || 1)) await espera(1500 * (i + 1));
    }
    throw ultimo;
  }

  async function carregar() {
    if (st.carregando) return;
    st.carregando = true; st.erro = ''; st.modo = live() ? 'live' : 'demo'; redraw();
    try {
      st.inicio = await postOk('subir_inicio');
      const ids = st.inicio.contas.map(c => c.id);
      if (!ids.includes(st.cfg.conta)) st.cfg.conta = ids.length === 1 ? ids[0] : (st.inicio.contas.find(c => c.ativa) || {}).id || '';
      st.carregando = false;
      Object.keys(st.cfg.extras || {}).forEach(k => { if (!ids.includes(k) || k === st.cfg.conta) delete st.cfg.extras[k]; });
      if (st.cfg.conta) carregarConta(st.cfg.conta);
      Object.keys(st.cfg.extras || {}).forEach(k => carregarConta(k));
    } catch (e) { st.erro = e.message; st.carregando = false; }
    redraw();
  }
  async function carregarConta(conta, forcar) {
    if (!conta || (st.contas[conta] && !forcar) || st.carregandoLista[conta]) return;
    st.carregandoLista[conta] = true; if (conta === st.cfg.conta) st.carregandoConta = conta; redraw();
    try {
      const j = await postOk('subir_conta', { conta });
      st.contas[conta] = j;
      const ci = ((st.inicio || {}).contas || []).find(a => a.id === conta);     // o nome da conta veio agora: mostra no seletor
      if (ci && !ci.nome && j.conta && j.conta.nome && j.conta.nome !== conta) ci.nome = j.conta.nome;
      padroesConta(conta);
      if (j.avisos && j.avisos.length) msg(j.avisos.join(' '), 'warn');
    } catch (e) { msg('Não consegui ler a conta: ' + e.message, 'bad'); }
    delete st.carregandoLista[conta]; if (st.carregandoConta === conta) st.carregandoConta = ''; redraw();
  }

  /** preenche Página / Instagram / pixel / evento que faltam (ou que não existem mais) com os dados já lidos da conta */
  function padroesConta(conta) {
    const j = st.contas[conta], c0 = st.cfg, c = c0.conta === conta ? c0 : (c0.extras || {})[conta];   // cada conta tem a própria Página, Instagram, pixel e evento
    if (!j || !c) return;
    if (!j.paginas.some(p => p.id === c.page_id)) c.page_id = j.paginas.length ? j.paginas[0].id : '';
    if (c.ig_id && !j.instagram.some(i => i.id === c.ig_id)) c.ig_id = '';
    if (!c.ig_id) { const ig = j.instagram.find(i => i.page_id === c.page_id); if (ig) c.ig_id = ig.id; }
    if (!j.pixels.some(p => p.id === c.pixel_id)) {
      const pad = ((st.inicio || {}).pixels_cadastrados || []).filter(p => j.pixels.some(x => x.id === p.pixel_id)).sort((a, b) => b.padrao - a.padrao)[0];
      c.pixel_id = pad ? pad.pixel_id : (j.pixels[0] || {}).id || '';
    }
    if (!EVENTOS.some(e => e[0] === c.evento)) c.evento = 'PURCHASE';
    salvarRascunho();
  }
  /** a mídia já enviada fica no próprio item para a 1ª conta marcada e em it.pc[conta] para as outras: ao trocar a 1ª conta, troca de lugar */
  function trocarPrincipal(antiga, nova) {
    st.itens.forEach(it => {
      it.pc = it.pc || {};
      if (antiga) it.pc[antiga] = { image_hash: it.image_hash, video_id: it.video_id, thumb_url: it.thumb_url };
      const n = (nova && it.pc[nova]) || {};
      it.image_hash = n.image_hash; it.video_id = n.video_id; it.thumb_url = n.thumb_url;
      if (nova) delete it.pc[nova];
    });
  }
  /** marcar/desmarcar uma conta no passo 1 (a 1ª marcada guarda a identidade nos campos de cima, as outras em cfg.extras) */
  function marcarConta(id, on) {
    const c = st.cfg; c.extras = c.extras || {};
    if (on) {
      if (!c.conta) {
        const x = c.extras[id] || {}; delete c.extras[id];
        c.conta = id; c.page_id = x.page_id || ''; c.ig_id = x.ig_id || ''; c.pixel_id = x.pixel_id || ''; c.evento = x.evento || 'PURCHASE';
        trocarPrincipal('', id); st.copiarId = '';
      } else if (id !== c.conta && !c.extras[id]) c.extras[id] = { page_id: '', ig_id: '', pixel_id: '', evento: 'PURCHASE' };
      if (st.contas[id]) padroesConta(id); else carregarConta(id);
    } else if (id === c.conta) {
      const prox = Object.keys(c.extras)[0];
      if (prox) { const x = c.extras[prox]; delete c.extras[prox]; c.conta = prox; c.page_id = x.page_id || ''; c.ig_id = x.ig_id || ''; c.pixel_id = x.pixel_id || ''; c.evento = x.evento || 'PURCHASE'; }
      else { c.conta = ''; c.page_id = ''; c.ig_id = ''; c.pixel_id = ''; c.evento = 'PURCHASE'; }
      trocarPrincipal(id, prox || ''); st.copiarId = '';
      if (prox) { if (st.contas[prox]) padroesConta(prox); else carregarConta(prox); }
    } else delete c.extras[id];
    st.revisao = false; salvarRascunho();
  }
  function mudarIdentidade(conta, campo, valor) {
    const x = identidade(conta); if (!x || !(conta === st.cfg.conta || (st.cfg.extras || {})[conta])) return false;
    x[campo] = valor;
    if (campo === 'page_id') { const cd = st.contas[conta], ig = cd && cd.instagram.find(i => i.page_id === valor); if (ig) x.ig_id = ig.id; }
    st.revisao = false; salvarRascunho(); return campo === 'page_id';
  }

  // ---------- modelos ----------
  const modelosLocais = () => { try { return JSON.parse(LS.get(K_MOD) || '[]'); } catch (e) { return []; } };
  function todosModelos() {
    const srv = ((st.inicio || {}).modelos || []).map(m => Object.assign({ origem: live() ? 'planilha' : 'exemplo' }, m));
    const loc = modelosLocais().filter(m => !srv.some(s => s.nome === m.nome)).map(m => Object.assign({ origem: 'aparelho' }, m));
    return srv.concat(loc);
  }
  const cfgParaModelo = () => { const c = JSON.parse(JSON.stringify(st.cfg)); delete c.inicio_dia; delete c.inicio_hora; delete c.fim_dia; delete c.fim_hora; return c; };
  async function salvarModelo() {
    const nome = st.modeloNome.trim(); if (!nome) { msg('Dê um nome para o modelo.', 'warn'); return redraw(); }
    st.salvandoModelo = true; redraw();
    const cfg = cfgParaModelo();
    const loc = modelosLocais().filter(m => m.nome !== nome); loc.push({ id: 'l' + Date.now(), nome, cfg, salvo_em: agoraSp().dia + ' ' + agoraSp().hora }); LS.set(K_MOD, JSON.stringify(loc.slice(-30)));
    try {
      const j = await post('subir_modelo_salvar', { nome, cfg });
      if (j.ok) { st.inicio.modelos = j.modelos; msg('Modelo “' + nome + '” salvo' + (live() ? ' na planilha (aparece em todos os aparelhos).' : '.'), 'ok'); }
      else msg((j.mensagem || 'Não salvou na planilha.') + ' Ficou salvo neste aparelho.', 'warn');
    } catch (e) { msg('Salvo só neste aparelho (' + e.message + ').', 'warn'); }
    st.modeloNome = ''; st.salvandoModelo = false; redraw();
  }
  function aplicarModelo(id) {
    const m = todosModelos().find(x => x.id === id); if (!m || !m.cfg) { msg('Esse modelo está vazio.', 'warn'); return redraw(); }
    const datas = { inicio_dia: st.cfg.inicio_dia, inicio_hora: st.cfg.inicio_hora, fim_dia: st.cfg.fim_dia, fim_hora: st.cfg.fim_hora };
    st.cfg = mesclar(cfgPadrao(), Object.assign({}, m.cfg, datas, { conta: m.cfg.conta || st.cfg.conta }));
    salvarRascunho(); msg('Modelo “' + m.nome + '” aplicado. Confira os campos.', 'ok');
    const ids = ((st.inicio || {}).contas || []).map(a => a.id);
    if (ids.length) { if (st.cfg.conta && !ids.includes(st.cfg.conta)) marcarConta(st.cfg.conta, false); Object.keys(st.cfg.extras || {}).forEach(k => { if (!ids.includes(k)) delete st.cfg.extras[k]; }); }
    contasEnvio().forEach(k => { if (st.contas[k]) padroesConta(k); else carregarConta(k); });
    redraw();
  }
  async function excluirModelo(id) {
    const m = todosModelos().find(x => x.id === id); if (!m || !window.confirm('Apagar o modelo “' + m.nome + '”?')) return;
    LS.set(K_MOD, JSON.stringify(modelosLocais().filter(x => x.nome !== m.nome)));
    if (m.origem !== 'aparelho') { try { const j = await post('subir_modelo_excluir', { id: m.id }); if (j.ok) st.inicio.modelos = j.modelos; } catch (e) {} }
    st.modeloSel = ''; msg('Modelo apagado.', 'ok'); redraw();
  }

  // ---------- copiar de campanha existente ----------
  async function copiar() {
    if (!st.copiarId || st.copiando) return;
    st.copiando = true; msg(''); redraw();
    try {
      const j = await postOk('subir_copiar', { conta: st.cfg.conta, campaign_id: st.copiarId });
      const c = j.cfg || {}, atual = st.cfg;
      const novo = mesclar(atual, Object.assign({}, c, { url_tags: c.url_tags || atual.url_tags }));
      if (c.publico) novo.publico = Object.assign({}, cfgPadrao().publico, c.publico);
      st.cfg = novo; salvarRascunho();
      msg('Configurações copiadas de “' + j.nome + '”. Confira tudo antes de enviar.' + (j.avisos && j.avisos.length ? ' ⚠ ' + j.avisos.join(' ') : '') + (c.url_tags ? '' : ' A campanha copiada não tinha parâmetros de URL; mantive os seus.'), j.avisos && j.avisos.length ? 'warn' : 'ok');
    } catch (e) { msg('Não consegui copiar: ' + e.message, 'bad'); }
    st.copiando = false; redraw();
  }

  // ---------- v1.13: idiomas do Meta (guardados 7 dias no aparelho; sem isso, a lista comum) ----------
  function carregarIdiomas() {
    if (st.idiomas || st.idiomasLendo) return;
    try { const o = JSON.parse(LS.get(K_IDIOMAS) || 'null'); if (o && o.t > Date.now() - 7 * 864e5 && Array.isArray(o.lista) && o.lista.length) { st.idiomas = o.lista; return; } } catch (e) {}
    if (!live() || !st.cfg.conta) { st.idiomas = []; return; }
    st.idiomasLendo = true;
    postOk('subir_idiomas', { conta: st.cfg.conta }).then(j => {
      st.idiomas = (j.idiomas || []).filter(x => x && x.key > 0 && x.name).map(x => ({ key: Number(x.key), name: String(x.name) }));
      if (st.idiomas.length) LS.set(K_IDIOMAS, JSON.stringify({ t: Date.now(), lista: st.idiomas }));
    }).catch(() => { st.idiomas = []; }).then(() => { st.idiomasLendo = false; if (ativo() && !st.enviando) redraw(); });
  }
  /** opções do seletor de idioma: os comuns primeiro (com variantes juntas) + todos os do Meta */
  function opcoesIdioma() {
    const out = IDIOMAS_PADRAO.map(x => ({ v: 'p:' + x.id, t: x.name, keys: x.keys.slice() }));
    (st.idiomas || []).forEach(x => out.push({ v: 'k:' + x.key, t: x.name, keys: [x.key] }));
    return out;
  }
  const idiomaId = x => x.keys.slice().sort((a, b) => a - b).join('+');

  // ---------- interesses ----------
  async function buscarInteresses() {
    const q = st.intQ.trim(); if (q.length < 2 || st.intBuscando) return;
    if (!st.cfg.conta) { msg('Escolha a conta de anúncio primeiro.', 'warn'); return redraw(); }
    st.intBuscando = true; redraw();
    try { const j = await postOk('subir_interesses', { conta: st.cfg.conta, q }); st.intRes = j.interesses; }
    catch (e) { msg(e.message, 'bad'); st.intRes = []; }
    st.intBuscando = false; redraw();
  }

  // ---------- criativos ----------
  function nomeDoArquivo(n) { return String(n || '').replace(/\.[^.]+$/, '').replace(/[_]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 150) || 'Criativo'; }
  function adicionarArquivos(lista) {
    const rec = [];
    Array.from(lista || []).forEach(f => {
      const tipo = /^video\//.test(f.type) || /\.(mp4|mov|m4v|avi|webm)$/i.test(f.name) ? 'video' : (/^image\/(jpeg|png|gif|bmp|tiff)$/.test(f.type) || /\.(jpe?g|png|gif)$/i.test(f.name) ? 'imagem' : '');
      if (!tipo) return rec.push(f.name + ': formato não aceito (use JPG, PNG, MP4 ou MOV)');
      if (tipo === 'imagem' && f.size > MAX_IMG) return rec.push(f.name + ': imagem acima de 20 MB');
      if (tipo === 'video' && f.size > MAX_VID) return rec.push(f.name + ': vídeo acima de 1 GB');
      if (st.itens.length >= 50) return rec.push(f.name + ': máximo de 50 por envio');
      st.itens.push({ id: 'i' + (++st.seq) + Date.now(), file: f, nome: nomeDoArquivo(f.name), nome_conjunto: nomeDoArquivo(f.name), nome_anuncio: nomeDoArquivo(f.name), tipo, tamanho: f.size, url: URL.createObjectURL(f), estado: 'fila', progresso: 0 });
    });
    st.revisao = false;
    msg(rec.length ? 'Não adicionei: ' + rec.join('; ') + '.' : '', rec.length ? 'warn' : '');
    redraw();
  }
  function removerItem(id) { const i = st.itens.findIndex(x => x.id === id); if (i >= 0) { try { URL.revokeObjectURL(st.itens[i].url); } catch (e) {} st.itens.splice(i, 1); } st.revisao = false; redraw(); }
  // nomes por nível: campanha (prefixo), conjunto (prefixo_conjunto) e anúncio (prefixo_anuncio)
  const NIVEIS = [['campanha', 'nome', 'prefixo', 'Campanha'], ['conjunto', 'nome_conjunto', 'prefixo_conjunto', 'Conjunto'], ['anuncio', 'nome_anuncio', 'prefixo_anuncio', 'Anúncio']];
  // v1.13: modelo de nome "[dd/mm/aa] NOME AD<n> - SIGLA" (data de Brasília no dia do envio; AD<n> = ordem do criativo; sigla da conta)
  function siglaAuto(nome, id) {
    const w = semAcento(nome).toUpperCase().split(/[^A-Z0-9]+/).filter(Boolean);
    if (!w.length) return 'CA' + String(id || '').replace('act_', '').slice(-4);
    const j = w.map(x => x[0] + x.slice(1).toLowerCase()).join('');
    return j.length <= 10 ? j : w.map(x => /^\d+$/.test(x) ? x : x[0]).join('').slice(0, 12);
  }
  const contaInfo = conta => ((st.inicio || {}).contas || []).find(x => x.id === conta) || {};
  const siglaDe = conta => contaInfo(conta).sigla || siglaAuto(contaInfo(conta).nome, conta);
  const dataCurta = () => { const d = st.dataLote || agoraSp().dia; return d.slice(8, 10) + '/' + d.slice(5, 7) + '/' + d.slice(2, 4); };
  const nomeAuto = (it, conta) => ('[' + dataCurta() + '] ' + (String(st.cfg.nome_curto || '').trim() || 'PRODUTO') + ' AD' + (st.itens.indexOf(it) + 1) + ' - ' + siglaDe(conta || st.cfg.conta)).replace(/\s+/g, ' ');
  const usaModelo = (it, nivel) => !!st.cfg.nome_modelo && !((it.manual || {})[nivel]);
  const nomeFinal = (it, nivel, conta) => { const n = NIVEIS.find(x => x[0] === (nivel || 'campanha')); return ((st.cfg[n[2]] || '') + (usaModelo(it, n[0]) ? nomeAuto(it, conta) : (it[n[1]] || ''))).trim().slice(0, 200); };

  // ---------- validação + configuração para o servidor ----------
  /** contas que vão receber as campanhas: a principal + as marcadas em "Subir também em" */
  function contasEnvio() {
    const c = st.cfg, ids = ((st.inicio || {}).contas || []).map(a => a.id);
    return [c.conta].concat(Object.keys(c.extras || {}).filter(k => k !== c.conta && (!ids.length || ids.includes(k)))).filter(Boolean);
  }
  const moedaDe = conta => String((((st.inicio || {}).contas || []).find(x => x.id === conta) || {}).moeda || (st.contas[conta] && st.contas[conta].conta && st.contas[conta].conta.moeda) || 'BRL').toUpperCase();
  function rotMoedas() {                                    // o orçamento vai para o Meta na moeda de cada conta (conta em dólar: o valor é em US$)
    const ms = Array.from(new Set(contasEnvio().map(moedaDe)));
    if (!ms.length || (ms.length === 1 && ms[0] === 'BRL')) return 'R$';
    if (ms.length === 1) return (ms[0] === 'USD' ? 'US$' : ms[0] === 'EUR' ? '€' : ms[0]) + ' — moeda da conta';
    return 'na moeda de cada conta: ' + ms.map(m => (m === 'USD' ? 'US$' : m === 'EUR' ? '€' : m === 'BRL' ? 'R$' : m)).join(' / ');
  }
  const fmtOrc = v => { const r = rotMoedas(); if (r === 'R$') return brl(v); const ms = Array.from(new Set(contasEnvio().map(moedaDe))); return ms.length === 1 && window.MOEDA ? window.MOEDA.fmt(v, ms[0]) : Number(v || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' (' + r + ')'; };
  const identidade = conta => (conta === st.cfg.conta ? st.cfg : (st.cfg.extras || {})[conta]) || {};
  const nomeConta = conta => { const a = ((st.inicio || {}).contas || []).find(x => x.id === conta); return (a && a.nome) || 'Conta ' + String(conta).replace('act_', ''); };
  function cfgEnvio(conta) {
    const c = st.cfg, idt = identidade(conta || c.conta);
    const o = { page_id: idt.page_id, ig_id: idt.ig_id || '', pixel_id: idt.pixel_id, evento: idt.evento || 'PURCHASE', orc_tipo: c.orc_tipo, orcamento: c.orcamento,
      lance: c.lance === 'bid_cap' ? 'bid_cap' : 'auto', bid_cap: c.lance === 'bid_cap' ? c.bid_cap : '', publico: c.publico, posicionamentos: c.posicionamentos,
      texto: c.texto, titulo: c.titulo, descricao: c.descricao, cta: c.cta, url: c.url.trim(), url_tags: c.url_tags.trim(), pausado: !!c.pausado, multi_anunciantes: !!c.multi_anunciantes, inicio: '', fim: '',
      textos_extra: (c.textos_extra || []).filter(x => String(x).trim()), titulos_extra: (c.titulos_extra || []).filter(x => String(x).trim()), desligar_melhorias: c.desligar_melhorias !== false };
    if (c.quando === 'programar') o.inicio = c.inicio_dia + 'T' + c.inicio_hora;
    if (c.tem_fim) o.fim = c.fim_dia + 'T' + c.fim_hora;
    return o;
  }
  function validar() {
    const c = st.cfg, e = [];
    if (!c.conta) e.push('Marque pelo menos uma conta de anúncio.');
    contasEnvio().forEach(k => {
      const x = identidade(k), n = nomeConta(k);
      if (!st.contas[k]) e.push('Ainda lendo Páginas e pixels da conta “' + n + '”.');
      else { if (!x.page_id) e.push('Escolha a Página da conta “' + n + '”.'); if (!x.pixel_id) e.push('Escolha o pixel da conta “' + n + '”.'); }
    });
    const orc = Number(String(c.orcamento).replace(',', '.')); if (!(orc >= 1)) e.push('Informe o orçamento diário (valor por dia, na moeda da conta).');
    if (c.lance === 'bid_cap') {
      const lc = Number(String(c.bid_cap).replace(',', '.'));
      if (!(lc >= 0.01)) e.push('Informe o valor do bid cap (lance máximo, na moeda da conta).');
      else if (orc >= 1 && lc > orc) e.push('O bid cap não pode ser maior que o orçamento diário.');
    }
    if (!c.texto.trim()) e.push('Escreva o texto principal.');
    const txs = [c.texto].concat(c.textos_extra || []).map(x => String(x || '').trim()).filter(Boolean), tis = [c.titulo].concat(c.titulos_extra || []).map(x => String(x || '').trim()).filter(Boolean);
    if (txs.length > 1 || tis.length > 1) {
      if (!tis.length) e.push('Com mais de um texto, preencha pelo menos um título.');
      if (txs.some(x => x.length > 1024)) e.push('Com mais de um texto, cada texto pode ter no máximo 1.024 caracteres (limite do Meta).');
    }
    if (c.nome_modelo && !String(c.nome_curto || '').trim()) e.push('Preencha o “Nome curto do produto” do modelo de nome (passo 6), ou desmarque o modelo de nome.');
    if (c.publico.paises_excluir && c.publico.paises_excluir.length && !c.publico.usar_bruto && !c.publico.paises.some(x => !c.publico.paises_excluir.includes(x))) e.push('Você excluiu todos os países escolhidos.');
    if (!/^https:\/\/[^\s/?#]+\.[^\s]+$/i.test(c.url.trim())) e.push('A URL da página precisa começar com https://');
    if (/\s/.test(c.url_tags.trim())) e.push('Os parâmetros de URL não podem ter espaços.');
    if (c.publico.modo === 'manual' && !(Number(c.publico.idade_max) >= Number(c.publico.idade_min))) e.push('A idade máxima precisa ser maior que a mínima.');
    if (c.posicionamentos.modo === 'manual' && !c.posicionamentos.lista.length) e.push('Marque pelo menos um posicionamento.');
    const ini = c.quando === 'programar' ? msSp(c.inicio_dia, c.inicio_hora) : Date.now();
    if (c.quando === 'programar' && !(ini > Date.now() + 60000)) e.push('O horário de início precisa ser no futuro.');
    if (c.tem_fim && !(msSp(c.fim_dia, c.fim_hora) >= ini + 24 * 3600e3)) e.push('O término precisa ser pelo menos 24 horas depois do início.');
    const pend = st.itens.filter(i => i.estado !== 'ok');
    if (!pend.length) e.push(st.itens.length ? 'Todos os criativos já foram criados. Adicione novos arquivos.' : 'Adicione pelo menos um criativo (imagem ou vídeo).');
    if (pend.some(i => NIVEIS.some(n => !nomeFinal(i, n[0])))) e.push('Todo criativo precisa de nome de campanha, conjunto e anúncio.');
    if (!c.publico.paises.length && !c.publico.usar_bruto) e.push('Escolha pelo menos um país.');
    return e;
  }

  // ---------- envio ----------
  const b64 = blob => new Promise((ok, falha) => { const r = new FileReader(); r.onload = () => ok(String(r.result).replace(/^data:[^,]*,/, '')); r.onerror = () => falha(new Error('Não consegui ler o arquivo.')); r.readAsDataURL(blob); });
  function atualizarItem(it) {
    const el = document.querySelector('[data-sb-item="' + it.id + '"]');
    if (el) el.outerHTML = hItem(it, true); else redraw();
    const g = document.getElementById('sbGeral'); if (g) g.outerHTML = hGeral();
  }
  // a imagem/vídeo é enviada para CADA conta (o Meta não compartilha mídia entre contas). Conta principal: campos no próprio item (como sempre);
  // contas extras: it.pc[conta] = { image_hash, video_id, thumb_url }.
  const alvoDe = (it, conta) => (conta === st.cfg.conta ? it : (it.pc = it.pc || {}, it.pc[conta] = it.pc[conta] || {}));
  async function enviarImagem(it, conta, alvo) {
    conta = conta || st.cfg.conta; alvo = alvo || it;
    it.estado = 'enviando'; it.progresso = 10; atualizarItem(it);
    const bytes = await b64(it.file); it.progresso = 40; atualizarItem(it);
    const j = await postOk('subir_imagem', { conta, nome: it.file.name, bytes }, 2);
    alvo.image_hash = j.hash; it.progresso = 100;
  }
  async function enviarVideo(it, conta, alvo) {
    conta = conta || st.cfg.conta; alvo = alvo || it;
    if (!alvo.video_id) {
      it.estado = 'enviando'; it.progresso = 0; atualizarItem(it);
      const s = await postOk('subir_video_inicio', { conta, tamanho: it.tamanho }, 2);
      let ini = s.ini, fim = s.fim, parado = 0; const max = Math.min(s.max_parte || PARTE, PARTE);
      while (ini < fim) {
        const ate = Math.min(fim, ini + max);
        const bytes = await b64(it.file.slice(ini, ate));
        const p = await postOk('subir_video_parte', { conta, sessao: s.sessao, ini, bytes, tamanho_total: it.tamanho }, 3);
        if (p.ini <= ini && !p.reenviar) { if (++parado > 2) throw new Error('O envio do vídeo não avançou. Tente de novo.'); } else parado = 0;
        ini = p.ini; fim = p.fim;
        it.progresso = Math.min(99, Math.round(ini / it.tamanho * 100)); atualizarItem(it);
      }
      await postOk('subir_video_fim', { conta, sessao: s.sessao, nome: it.file.name }, 2);
      alvo.video_id = s.video_id;
    }
    it.estado = 'processando'; it.progresso = 0; atualizarItem(it);
    const limite = Date.now() + 20 * 60000;
    while (Date.now() < limite) {
      const j = await postOk('subir_video_status', { conta, video_id: alvo.video_id }, 3);
      if (j.erro_video) { alvo.video_id = ''; throw new Error(j.mensagem); }
      if (j.pronto) { alvo.thumb_url = j.thumb; return; }
      it.progresso = j.progresso || 0; atualizarItem(it);
      await espera(live() ? 6000 : 500);
    }
    throw new Error('O Meta está demorando para processar esse vídeo. Clique em “Tentar de novo as que falharam” daqui a alguns minutos (o vídeo não precisa subir de novo).');
  }
  // v1.13: confere se a página abre (o Apps Script busca a URL, seguindo redirecionamentos) antes de criar qualquer coisa
  function checarLink(forcar) {
    const url = st.cfg.url.trim();
    if (!forcar && st.link && st.link.url === url && st.link.estado !== 'checando') return Promise.resolve(st.link);
    if (!forcar && st.linkP && st.link && st.link.url === url) return st.linkP;
    st.link = { url, estado: 'checando' };
    const p = (async () => {
      let r;
      try {
        const j = await post('subir_link', { url, conta: st.cfg.conta });
        if (j && j.ok && 'link_ok' in j) r = { url, estado: j.link_ok ? 'ok' : 'ruim', status: j.status, mensagem: j.mensagem || '' };
        else r = { url, estado: 'sem', mensagem: j && j.erro === 'acao' ? 'Não conferido: publique a Nova versão do Apps Script (v1.13).' : 'Não conferido (' + erroTxt(j) + ').' };
      } catch (e) { r = { url, estado: 'sem', mensagem: 'Não conferido (' + e.message + ').' }; }
      if (st.linkP === p) { st.link = r; st.linkP = null; if (ativo() && !st.enviando && document.getElementById('sbRevisao')) redraw(); }
      return r;
    })();
    st.linkP = p; return p;
  }
  const ETAPA = { campanha: 'campanha', conjunto: 'conjunto', criativo: 'criativo', anuncio: 'anúncio' };
  const erroCriar = r => erroTxt(r) + (r && r.etapa ? ' — etapa: ' + (ETAPA[r.etapa] || r.etapa) + (r.desfeito ? ' (a campanha incompleta foi apagada)' : '') : '');
  async function enviarTudo() {
    if (st.enviando) return;
    const erros = validar(); if (erros.length) { msg(erros.join(' '), 'warn'); st.revisao = false; return redraw(); }
    // v1.13: link da página antes de tudo (bloqueia se não abrir; "Subir mesmo assim" libera)
    const urlEnvio = st.cfg.url.trim();
    if (st.linkForcar !== urlEnvio) {
      st.enviando = true; redraw();
      const lk = await checarLink(false);
      st.enviando = false;
      if (lk.estado === 'ruim') { st.revisao = true; msg('O link da página não abriu: ' + lk.mensagem + ' Confira a URL ou use “Subir mesmo assim”.', 'bad'); return redraw(); }
    }
    st.enviando = true; st.revisao = false; msg(''); if (!st.lote) { st.lote = 'L' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); st.dataLote = agoraSp().dia; }
    const contas = contasEnvio(), multi = contas.length > 1;
    redraw();
    // valida todas as contas antes de criar qualquer coisa
    for (let k = 0; k < contas.length; k++) {
      try { await postOk('subir_validar', { conta: contas[k], cfg: cfgEnvio(contas[k]) }); }
      catch (e) { msg('Antes de enviar' + (multi ? ' (conta “' + nomeConta(contas[k]) + '”)' : '') + ': ' + e.message, 'bad'); st.enviando = false; return redraw(); }
      if (multi && k + 1 < contas.length) await espera(live() ? 800 : 50);
    }
    // uma conta de cada vez (com pausa entre elas: o Meta limita pedidos seguidos); dentro da conta, um criativo de cada vez
    for (let k = 0; k < contas.length; k++) {
      const conta = contas[k], cfg = cfgEnvio(conta), lote = k === 0 ? st.lote : (st.lote + '-' + conta.replace('act_', '')).slice(0, 40);
      if (k > 0) await espera(live() ? 1500 : 50);
      for (let i = 0; i < st.itens.length; i++) {
        const it = st.itens[i]; if (it.estado === 'ok') continue;
        it.porConta = it.porConta || {};
        const pc = it.porConta[conta] || (it.porConta[conta] = {});
        if (pc.estado === 'ok') continue;                     // já criada nessa conta (tentar de novo só refaz o que falhou)
        const alvo = alvoDe(it, conta);
        it.erro = ''; if (!multi) it.res = null; pc.erro = ''; pc.estado = 'andando'; it.contaAtual = multi ? conta : '';
        try {
          if (it.tipo === 'imagem' && !alvo.image_hash) await enviarImagem(it, conta, alvo);
          if (it.tipo === 'video' && !alvo.thumb_url) await enviarVideo(it, conta, alvo);
          it.estado = 'criando'; atualizarItem(it);
          const r = await post('subir_criar', { conta, lote, idx: i, cfg, item: { tipo: it.tipo, nome: nomeFinal(it, 'campanha', conta), nome_conjunto: nomeFinal(it, 'conjunto', conta), nome_anuncio: nomeFinal(it, 'anuncio', conta), image_hash: alvo.image_hash, video_id: alvo.video_id, thumb_url: alvo.thumb_url } });
          pc.res = r;
          if (r && r.ok) pc.estado = 'ok'; else { pc.estado = 'erro'; pc.erro = erroCriar(r); }
        } catch (e) { pc.estado = 'erro'; pc.erro = e.message; }
        // estado geral do criativo: ok só quando criou em todas as contas
        if (!multi) { it.res = pc.res || null; it.estado = pc.estado; it.erro = pc.erro || ''; }
        else {
          const ests = contas.map(x => (it.porConta[x] || {}).estado), errs = contas.filter(x => (it.porConta[x] || {}).estado === 'erro');
          it.res = (it.porConta[contas[0]] || {}).res || null;
          it.estado = ests.every(x => x === 'ok') ? 'ok' : errs.length ? 'erro' : 'fila';
          it.erro = errs.map(x => nomeConta(x) + ': ' + it.porConta[x].erro).join(' · ');
        }
        it.contaAtual = '';
        atualizarItem(it);
      }
    }
    if (multi) st.itens.forEach(it => { if (it.estado === 'fila' && it.porConta) { const errs = contas.filter(x => (it.porConta[x] || {}).estado !== 'ok'); if (errs.length) { it.estado = 'erro'; it.erro = it.erro || 'Não terminou em: ' + errs.map(nomeConta).join(', '); } } });
    st.enviando = false;
    const ok = st.itens.filter(i => i.estado === 'ok').length, ruim = st.itens.filter(i => i.estado === 'erro').length;
    const nCamp = multi ? st.itens.reduce((n, it) => n + contas.filter(x => ((it.porConta || {})[x] || {}).estado === 'ok').length, 0) : ok;
    const porConta = multi ? ' Por conta: ' + contas.map(x => nomeConta(x) + ' ' + st.itens.filter(it => ((it.porConta || {})[x] || {}).estado === 'ok').length + '/' + st.itens.length).join(' · ') + '.' : '';
    msg((ruim ? nCamp + ' campanha(s) criada(s) e ' + ruim + ' criativo(s) com erro. Veja o motivo em cada um e use “Tentar de novo as que falharam”.' : 'Pronto! ' + nCamp + ' campanha(s) criada(s)' + (multi ? ' em ' + contas.length + ' contas' : '') + '. ' + (st.cfg.pausado ? 'Elas estão pausadas: ative no Gerenciador quando quiser.' : st.cfg.quando === 'programar' ? 'Elas começam sozinhas em ' + dmy(st.cfg.inicio_dia) + ' às ' + st.cfg.inicio_hora + ' (Brasília), depois da revisão do Meta.' : 'Elas começam assim que o Meta aprovar os anúncios.')) + porConta, ruim ? 'warn' : 'ok');
    redraw();
  }
  function novoEnvio() { st.itens.forEach(i => { try { URL.revokeObjectURL(i.url); } catch (e) {} }); st.itens = []; st.lote = ''; st.dataLote = ''; st.revisao = false; msg(''); redraw(); }

  // ---------- HTML ----------
  const opt = (v, txt, sel) => `<option value="${esc(v)}" ${sel ? 'selected' : ''}>${esc(txt)}</option>`;
  const chk = (attr, on, txt, sub) => `<label class="ct-chk sm"><input type="checkbox" ${attr} ${on ? 'checked' : ''}><span><b>${txt}</b>${sub ? `<small>${sub}</small>` : ''}</span></label>`;
  const rad = (nome, val, on, txt, sub) => `<label class="ct-chk sm"><input type="radio" name="${nome}" value="${esc(val)}" data-sb-in="${nome}" ${on ? 'checked' : ''}><span><b>${txt}</b>${sub ? `<small>${sub}</small>` : ''}</span></label>`;
  const ctaNome = v => (CTAS.find(c => c[0] === v) || [v, v])[1];
  const travado = () => st.enviando ? 'disabled' : '';
  function contaAtual() { return st.contas[st.cfg.conta] || null; }
  function nomePor(lista, id) { const x = (lista || []).find(i => i.id === id); return x ? x.nome : id; }
  function urlExemplo() {
    const c = st.cfg, tags = c.url_tags.trim().replace(/^[?&]+/, '');
    return c.url.trim() + (tags ? (c.url.includes('?') ? '&' : '?') + tags : '');
  }
  function resumoPublico() {
    const p = st.cfg.publico;
    if (p.usar_bruto) return 'Público exato da campanha copiada';
    const g = { todos: 'todos os gêneros', h: 'homens', m: 'mulheres' }[p.genero];
    const ints = p.interesses.length ? ' · interesses: ' + p.interesses.map(i => i.name).join(', ') : '';
    const paises = p.paises.length > 6 ? p.paises.length + ' países (' + p.paises.slice(0, 5).join(', ') + '…)' : p.paises.map(x => bandeira(x) + ' ' + nomePais(x)).join(', ');
    const excl = (p.paises_excluir || []).length ? ' · sem ' + p.paises_excluir.map(nomePais).join(', ') : '';
    const idi = (p.idiomas || []).length ? ' · idioma: ' + p.idiomas.map(x => x.name).join(', ') : '';
    const ap = p.aparelho && p.aparelho !== 'todos' ? ' · ' + (APARELHOS.find(a => a[0] === p.aparelho) || ['', ''])[1] : '';
    return (p.modo === 'advantage' ? 'Advantage+ (o Meta pode ampliar) · ' : 'Manual · ') + paises + excl + idi + ap + ' · ' + p.idade_min + '–' + p.idade_max + (p.idade_max >= 65 ? '+' : '') + ' anos · ' + g + ints + (p.modo === 'advantage' && (p.idade_min > 18 || p.idade_max < 65 || p.interesses.length) ? ' (como sugestão)' : '');
  }
  function resumoQuando() {
    const c = st.cfg;
    const ini = c.quando === 'programar' ? dmy(c.inicio_dia) + ' às ' + c.inicio_hora + ' (Brasília)' : 'assim que o Meta aprovar';
    return (c.pausado ? 'Criadas PAUSADAS (você ativa no Gerenciador) · início ' : 'Começam ') + ini + (c.tem_fim ? ' · terminam ' + dmy(c.fim_dia) + ' às ' + c.fim_hora : ' · sem data de término');
  }

  /** "Nome da conta - Nome da BM" */
  const tituloConta = a => (a.nome || 'Conta ' + a.id.replace('act_', '')) + (a.bm ? ' - ' + a.bm : '') + (a.ativa === false ? ' (inativa)' : '');
  /** passo 1: todas as contas conectadas em cartões; marcar abre Página / Instagram / Pixel / Evento só daquela conta */
  function hConta() {
    const contas = st.inicio.contas;
    if (!contas.length) return `<div class="card"><h3>1. Conta e identidade</h3><p class="muted">Nenhuma conta de anúncio cadastrada. Cadastre em <a href="#/ajustes">Contas Meta e pixels</a> primeiro.</p></div>`;
    const sel = contasEnvio();
    return `<div class="card"><h3>1. Conta e identidade</h3>
      <p class="ct-fine sb-cc-dica">Marque uma ou mais contas: as campanhas são criadas em todas as marcadas, cada uma com a própria Página, Instagram, pixel e evento.</p>
      <div class="sb-contas">${contas.map(a => hCartaoConta(a, sel.includes(a.id))).join('')}</div></div>`;
  }
  function hCartaoConta(a, on) {
    const id = a.id, x = identidade(id), cd = st.contas[id], lendo = !!st.carregandoLista[id] || !cd, aid = esc(id);
    const sub = 'ID ' + id.replace('act_', '') + (a.moeda && String(a.moeda).toUpperCase() !== 'BRL' ? ' · moeda ' + String(a.moeda).toUpperCase() : '');
    const sl = (campo, rot, opts) => `<label>${rot}<select data-sb-idt="${campo}" data-conta="${aid}" ${travado()}>${opts}</select></label>`;
    return `<div class="sb-cc${on ? ' on' : ''}" data-sb-cc="${aid}">
      <label class="sb-cc-top"><input type="checkbox" data-sb-conta="${aid}" ${on ? 'checked' : ''} ${travado()}><span class="sb-cc-txt"><b class="sb-cc-nome">${esc(tituloConta(a))}</b><small class="muted sb-idconta">${esc(sub)}</small></span></label>
      ${on ? (lendo ? '<div class="muted sb-cc-lendo"><span class="spin-dot"></span> Lendo Páginas, Instagram e pixels da conta…</div>' : `<div class="sb-cc-grid ct-form sb-form">
        ${sl('page_id', 'Página', (cd.paginas.length ? '' : opt('', 'nenhuma Página encontrada', true)) + cd.paginas.map(p => opt(p.id, p.nome, p.id === x.page_id)).join(''))}
        ${sl('ig_id', 'Instagram', opt('', 'Usar a Página (sem Instagram)', !x.ig_id) + cd.instagram.map(i => opt(i.id, i.nome, i.id === x.ig_id)).join(''))}
        ${sl('pixel_id', 'Pixel', (cd.pixels.length ? '' : opt('', 'nenhum pixel nessa conta', true)) + cd.pixels.map(p => opt(p.id, p.nome + ' · ' + p.id, p.id === x.pixel_id)).join(''))}
        ${sl('evento', 'Evento de conversão', EVENTOS.map(e => opt(e[0], e[1], e[0] === (x.evento || 'PURCHASE'))).join(''))}
      </div>`) : ''}</div>`;
  }
  function hAtalhos() {
    const cd = contaAtual(), mods = todosModelos();
    return `<div class="card"><h3>Atalhos <span class="sub">opcional</span></h3><div class="ct-form sb-form">
      <div class="ct-row"><label>Copiar de campanha existente<select data-sb-in="copiar" ${travado()}>${opt('', cd ? (cd.campanhas.length ? 'Escolha a campanha…' : 'nenhuma campanha ativa ou pausada') : 'marque uma conta no passo 1', !st.copiarId)}${(cd ? cd.campanhas : []).map(x => opt(x.id, x.nome + (x.status === 'PAUSED' ? ' (pausada)' : ''), x.id === st.copiarId)).join('')}</select></label>
        <button class="btn" data-sb="copiar" ${!st.copiarId || st.copiando || st.enviando ? 'disabled' : ''}>${st.copiando ? 'Copiando…' : '📋 Copiar configurações'}</button></div>
      <div class="ct-row"><label>Modelos salvos<select data-sb-in="modelo" ${travado()}>${opt('', mods.length ? 'Escolha um modelo…' : 'nenhum modelo salvo ainda', !st.modeloSel)}${mods.map(m => opt(m.id, m.nome + (m.origem === 'aparelho' ? ' (neste aparelho)' : ''), m.id === st.modeloSel)).join('')}</select></label>
        <button class="btn" data-sb="modelo-usar" ${!st.modeloSel || st.enviando ? 'disabled' : ''}>Usar modelo</button><button class="btn ghost" data-sb="modelo-del" ${!st.modeloSel || st.enviando ? 'disabled' : ''}>Apagar</button></div>
      <div class="ct-row"><label>Salvar a configuração atual como modelo<input data-sb-in="modelo_nome" value="${esc(st.modeloNome)}" placeholder="Ex.: Natal — Advantage+ R$ 30" maxlength="60" autocomplete="off"></label>
        <button class="btn" data-sb="modelo-salvar" ${st.salvandoModelo ? 'disabled' : ''}>💾 Salvar modelo</button></div>
    </div></div>`;
  }
  function hOrcamento() {
    const c = st.cfg;
    return `<div class="card"><h3>2. Orçamento</h3><div class="ct-form sb-form"><div class="sb-2">
      <label>Orçamento diário de cada campanha (${rotMoedas()})<input type="text" inputmode="decimal" data-sb-in="orcamento" value="${esc(c.orcamento)}" placeholder="Ex.: 30" ${travado()}></label>
      <div><div class="ct-label">Onde fica o orçamento</div>${rad('orc_tipo', 'conjunto', c.orc_tipo !== 'campanha', 'No conjunto (ABO)', 'padrão')}${rad('orc_tipo', 'campanha', c.orc_tipo === 'campanha', 'Na campanha (CBO / Advantage+ orçamento)', '')}</div>
    </div>
    <div class="sb-2"><div><div class="ct-label">Lance</div>${rad('lance', 'auto', c.lance !== 'bid_cap', 'Maior volume', 'sem limite de custo (padrão)')}${rad('lance', 'bid_cap', c.lance === 'bid_cap', 'Bid cap', 'limite de lance por leilão')}</div>
      ${c.lance === 'bid_cap' ? `<label>Bid cap — lance máximo (${rotMoedas()})<input type="text" inputmode="decimal" data-sb-in="bid_cap" value="${esc(c.bid_cap)}" placeholder="Ex.: 15" ${travado()}></label>` : '<div></div>'}</div>
    <p class="ct-fine">Cada criativo vira uma campanha separada com esse orçamento por dia. ${c.lance === 'bid_cap' ? 'Bid cap: o Meta não dá lance acima desse valor em nenhum leilão (pode gastar menos que o orçamento). ' + (c.orc_tipo === 'campanha' ? 'Com orçamento na campanha (CBO) a estratégia vai na campanha e o valor em cada conjunto.' : 'Com orçamento no conjunto (ABO) a estratégia e o valor vão no conjunto.') : 'Lance: maior volume (sem limite de custo).'}</p></div></div>`;
  }
  function hPublico() {
    const p = st.cfg.publico, adv = p.modo === 'advantage';
    const ints = p.interesses.map(i => `<span class="ct-chip">${esc(i.name)} <button class="sb-x" data-sb="int-del" data-id="${esc(i.id)}" title="Remover" ${travado()}>✕</button></span>`).join('');
    const res = st.intRes ? (st.intRes.length ? `<div class="ct-list sb-int-res">${st.intRes.map(i => `<div class="sb-int"><span><b>${esc(i.name)}</b><small>${esc(i.caminho || '')}${i.publico_min ? ' · ' + Math.round(i.publico_min / 1e6).toLocaleString('pt-BR') + '–' + Math.round(i.publico_max / 1e6).toLocaleString('pt-BR') + ' mi de pessoas' : ''}</small></span>${p.interesses.some(x => x.id === i.id) ? '<span class="badge ok">adicionado</span>' : `<button class="btn ghost" data-sb="int-add" data-id="${esc(i.id)}" ${travado()}>+ Adicionar</button>`}</div>`).join('')}</div>` : '<p class="muted">Nenhum interesse encontrado.</p>') : '';
    return `<div class="card"><h3>3. Público</h3><div class="ct-form sb-form">
      ${p.bruto ? chk('data-sb-in="usar_bruto" ' + travado(), p.usar_bruto, 'Manter o público exato da campanha copiada', 'inclui públicos personalizados, cidades/regiões e exclusões que esta tela não edita') : ''}
      ${p.usar_bruto ? '' : `<div><div class="ct-label">Tipo de público</div>${rad('pub_modo', 'advantage', adv, 'Advantage+ (recomendado pelo Meta)', 'idade e interesses viram sugestão; o Meta pode mostrar para mais gente')}${rad('pub_modo', 'manual', !adv, 'Manual', 'o Meta respeita exatamente idade, gênero e interesses')}</div>
      ${hMulti('paises', 'Países', p.paises.map(x => ({ v: x, t: bandeira(x) + ' ' + nomePais(x) })), 'Buscar país (ex.: Alemanha, Áustria)…',
        `<div class="sb-atalhos-pais">${ATALHOS_PAIS.map(a => `<button type="button" class="btn ghost sb-chipbtn" data-sb="pais-atalho" data-id="${a[0]}" ${travado()}>+ ${esc(a[1])}</button>`).join('')}${p.paises.length > 1 ? `<button type="button" class="btn ghost sb-chipbtn" data-sb="pais-limpar" ${travado()}>Limpar</button>` : ''}</div>`)}
      ${hMulti('excluir', 'Excluir países <span class="muted">(opcional)</span>', (p.paises_excluir || []).map(x => ({ v: x, t: bandeira(x) + ' ' + nomePais(x) })), 'Buscar país para excluir…', '')}
      <div class="sb-3 sb-3i">
        <label>Idade mínima<select data-sb-in="idade_min" ${travado()}>${Array.from({ length: 48 }, (_, k) => k + 18).map(n => opt(n, n, n === Number(p.idade_min))).join('')}</select></label>
        <label>Idade máxima<select data-sb-in="idade_max" ${travado()}>${Array.from({ length: 48 }, (_, k) => k + 18).map(n => opt(n, n === 65 ? '65+' : n, n === Number(p.idade_max))).join('')}</select></label>
        <label>Gênero<select data-sb-in="genero" ${travado()}>${opt('todos', 'Todos', p.genero === 'todos')}${opt('m', 'Mulheres', p.genero === 'm')}${opt('h', 'Homens', p.genero === 'h')}</select></label>
      </div>
      <div class="sb-2">
        <label>Aparelho<select data-sb-in="aparelho" ${travado()}>${APARELHOS.map(a => opt(a[0], a[1], a[0] === (p.aparelho || 'todos'))).join('')}</select></label>
        <div></div>
      </div>
      ${p.aparelho && p.aparelho !== 'todos' ? '<p class="ct-fine sb-fine-top">📱 Só celular com ' + (p.aparelho === 'ios' ? 'iPhone (iOS)' : 'Android') + ': o conjunto fica só em celular (vale com posicionamento manual ou Advantage+).</p>' : ''}
      ${hMulti('idiomas', 'Idioma de quem vê o anúncio <span class="muted">(opcional; vazio = todos)</span>', (p.idiomas || []).map(x => ({ v: idiomaId(x), t: x.name })), st.idiomasLendo ? 'Carregando idiomas do Meta…' : 'Buscar idioma (ex.: Alemão, Inglês)…', '')}
      ${(p.idiomas || []).length ? `<p class="ct-fine sb-fine-top">🗣 O anúncio só aparece para quem usa o Facebook/Instagram ${p.idiomas.length === 1 ? 'em ' + esc(p.idiomas[0].name.toLowerCase()) : 'nesses idiomas'}, mesmo morando fora do país.${adv ? ' No Advantage+ público, pela documentação atual do Meta, o idioma é um controle fixo (igual país e idade mínima) e não é ampliado; se o Meta mudar essa regra, ele pode passar a tratar o idioma como sugestão.' : ''}</p>` : ''}
      <div><div class="ct-label">Interesses ${adv ? '(sugestão)' : ''} <span class="muted">— opcional; vazio = público aberto</span></div>
        <div class="ct-chips">${ints || '<span class="muted">nenhum interesse (público aberto)</span>'}</div></div>
      <div class="ct-row"><label>Buscar interesse<input data-sb-in="int_q" value="${esc(st.intQ)}" placeholder="Ex.: artesanato, costura, patchwork" autocomplete="off" ${travado()}></label><button class="btn" data-sb="int-buscar" ${st.intBuscando || st.enviando ? 'disabled' : ''}>${st.intBuscando ? 'Buscando…' : '🔎 Buscar'}</button></div>
      ${res}
      ${adv ? '<p class="ct-fine">No Advantage+, o Meta só respeita de forma rígida a idade mínima até 25 anos; a faixa de idade e os interesses escolhidos viram sugestão.</p>' : ''}`}
    </div></div>`;
  }
  /** v1.13: seletor com busca (chips do que foi escolhido + campo de busca + lista de resultados que atualiza sem redesenhar a tela) */
  function hMulti(tipo, rotulo, sel, ph, depois) {
    const chips = sel.map(x => `<span class="ct-chip">${esc(x.t)} <button type="button" class="sb-x" data-sb="ms-del" data-tipo="${tipo}" data-v="${esc(x.v)}" title="Remover" ${travado()}>✕</button></span>`).join('');
    return `<div class="sb-ms" data-sb-ms-box="${tipo}"><div class="ct-label">${rotulo}</div>
      <div class="ct-chips sb-ms-chips">${chips || `<span class="muted">${tipo === 'excluir' ? 'nenhum país excluído' : tipo === 'idiomas' ? 'todos os idiomas' : 'nenhum país'}</span>`}</div>
      ${depois || ''}
      <input class="sb-ms-q" data-sb-ms="${tipo}" value="${esc(st.msQ[tipo] || '')}" placeholder="${esc(ph)}" autocomplete="off" ${travado()}>
      <div class="sb-ms-res" id="sbMsRes-${tipo}">${hMultiRes(tipo)}</div></div>`;
  }
  function opcoesMulti(tipo) {
    if (tipo === 'idiomas') return opcoesIdioma();
    return ISO.map(x => ({ v: x, t: bandeira(x) + ' ' + nomePais(x), busca: semAcento(nomePais(x)) + ' ' + x.toLowerCase() }));
  }
  function hMultiRes(tipo) {
    const q = semAcento(st.msQ[tipo] || '').trim(); if (!q) return '';
    const p = st.cfg.publico;
    const ja = tipo === 'paises' ? p.paises : tipo === 'excluir' ? (p.paises_excluir || []) : (p.idiomas || []).map(idiomaId);
    const vistos = {};
    const res = opcoesMulti(tipo).filter(o => {
      const id = tipo === 'idiomas' ? idiomaId(o) : o.v;
      if (vistos[id]) return false; vistos[id] = 1;
      return (o.busca || semAcento(o.t)).indexOf(q) >= 0;
    }).slice(0, 12);
    if (!res.length) return '<p class="muted sb-ms-vazio">Nada encontrado.</p>';
    return res.map(o => { const id = tipo === 'idiomas' ? idiomaId(o) : o.v, on = ja.includes(id);
      return `<button type="button" class="sb-ms-opt${on ? ' on' : ''}" data-sb="ms-add" data-tipo="${tipo}" data-v="${esc(o.v)}" ${on || st.enviando ? 'disabled' : ''}>${esc(o.t)}${on ? ' <small>✓ escolhido</small>' : ''}</button>`; }).join('');
  }
  function msAdd(tipo, v) {
    const p = st.cfg.publico;
    if (tipo === 'idiomas') {
      const o = opcoesIdioma().find(x => x.v === v); if (!o) return;
      p.idiomas = p.idiomas || [];
      if (!p.idiomas.some(x => idiomaId(x) === idiomaId(o)) && p.idiomas.length < 50) p.idiomas.push({ name: o.t, keys: o.keys.slice() });
    } else if (/^[A-Z]{2}$/.test(v)) {
      const k = tipo === 'paises' ? 'paises' : 'paises_excluir'; p[k] = p[k] || [];
      if (!p[k].includes(v)) p[k].push(v);
      const outro = tipo === 'paises' ? 'paises_excluir' : 'paises';                     // o mesmo país não fica incluído e excluído
      if ((p[outro] || []).includes(v)) p[outro] = p[outro].filter(x => x !== v);
    }
    st.msQ[tipo] = ''; st.revisao = false; salvarRascunho();
  }
  function msDel(tipo, v) {
    const p = st.cfg.publico;
    if (tipo === 'idiomas') p.idiomas = (p.idiomas || []).filter(x => idiomaId(x) !== v);
    else if (tipo === 'paises') p.paises = p.paises.filter(x => x !== v);
    else p.paises_excluir = (p.paises_excluir || []).filter(x => x !== v);
    st.revisao = false; salvarRascunho();
  }
  function hPosicionamentos() {
    const ps = st.cfg.posicionamentos, man = ps.modo === 'manual';
    return `<div class="card"><h3>4. Posicionamentos</h3><div class="ct-form sb-form">
      ${rad('pos_modo', 'auto', !man, 'Advantage+ posicionamentos (recomendado)', 'o Meta escolhe onde mostrar')}${rad('pos_modo', 'manual', man, 'Manual', 'você escolhe')}
      ${man ? `<div class="ct-checks">${POS.map(x => chk('data-sb-pos="' + x[0] + '" ' + travado(), ps.lista.includes(x[0]), esc(x[1]))).join('')}</div>
        ${ps.lista.includes('wa_status') ? '<p class="ct-fine">📱 <b>WhatsApp Status</b> só funciona junto com <b>Instagram Stories</b> (o Meta exige; por isso ele fica marcado). O Meta pode tirar o Status sozinho se não for elegível. Se o Meta recusar, a campanha é criada sem WhatsApp e o app avisa.</p>' : ''}` : '<p class="ct-fine">No Advantage+ o Meta já pode incluir o WhatsApp Status sozinho.</p>'}
    </div></div>`;
  }
  function hAnuncio() {
    const c = st.cfg;
    return `<div class="card"><h3>5. Anúncio (igual em todas)</h3><div class="ct-form sb-form">
      <div class="sb-var"><label>Texto principal<textarea data-sb-in="texto" rows="5" maxlength="3000" placeholder="O texto que aparece acima do criativo" ${travado()}>${esc(c.texto)}</textarea></label>
        ${(c.textos_extra || []).map((t, i) => `<div class="sb-var-x"><label>Texto ${i + 2}<textarea data-sb-ex="textos_extra" data-i="${i}" rows="3" maxlength="1024" placeholder="Outra versão do texto principal" ${travado()}>${esc(t)}</textarea></label><button type="button" class="sb-x sb-var-rm" data-sb="var-del" data-campo="textos_extra" data-i="${i}" title="Remover este texto" ${travado()}>✕</button></div>`).join('')}
        ${1 + (c.textos_extra || []).length < MAX_VAR ? `<button type="button" class="sb-add" data-sb="var-add" data-campo="textos_extra" ${travado()}>+ adicionar outro texto</button>` : '<small class="muted">Máximo de 5 textos.</small>'}</div>
      <div class="sb-var"><label>Título<input data-sb-in="titulo" value="${esc(c.titulo)}" maxlength="255" placeholder="Ex.: Curso Natalino" ${travado()}></label>
        ${(c.titulos_extra || []).map((t, i) => `<div class="sb-var-x"><label>Título ${i + 2}<input data-sb-ex="titulos_extra" data-i="${i}" value="${esc(t)}" maxlength="255" placeholder="Outra versão do título" ${travado()}></label><button type="button" class="sb-x sb-var-rm" data-sb="var-del" data-campo="titulos_extra" data-i="${i}" title="Remover este título" ${travado()}>✕</button></div>`).join('')}
        ${1 + (c.titulos_extra || []).length < MAX_VAR ? `<button type="button" class="sb-add" data-sb="var-add" data-campo="titulos_extra" ${travado()}>+ adicionar outro título</button>` : '<small class="muted">Máximo de 5 títulos.</small>'}</div>
      ${(c.textos_extra || []).length || (c.titulos_extra || []).length ? '<p class="ct-fine sb-fine-top">🔀 Com mais de um texto ou título, o Meta testa as versões no mesmo anúncio e mostra mais a que converte. Veja qual ganhou em <b>Criativos → Textos e títulos</b>.</p>' : ''}
      <label>Descrição <span class="muted">(opcional)</span><input data-sb-in="descricao" value="${esc(c.descricao)}" maxlength="255" ${travado()}></label>
      <div class="sb-2"><label>Botão (chamada para ação)<select data-sb-in="cta" ${travado()}>${CTAS.map(x => opt(x[0], x[1], x[0] === c.cta)).join('')}</select></label>
        <label>URL da página de vendas<input type="url" data-sb-in="url" value="${esc(c.url)}" placeholder="https://agulhaepano.com.br/natal" autocapitalize="off" spellcheck="false" ${travado()}></label></div>
      <label>Parâmetros de URL <span class="muted">(rastreio: não mude se não tiver certeza)</span><textarea data-sb-in="url_tags" rows="3" class="sb-mono" spellcheck="false" autocapitalize="off" ${travado()}>${esc(c.url_tags)}</textarea></label>
      <div class="ct-actions" style="margin-top:0">${c.url_tags.trim() === URL_TAGS_PADRAO ? '<span class="badge ok">✓ parâmetros padrão do rastreador</span>' : '<button class="btn ghost" data-sb="tags-padrao" ' + travado() + '>Restaurar parâmetros padrão</button>'}</div>
      ${chk('data-sb-in="multi_anunciantes" ' + travado(), c.multi_anunciantes, 'Anúncios com vários anunciantes', 'desmarcado = seu anúncio não aparece junto com anúncios de outras marcas. Só dá para escolher na criação.')}
      ${chk('data-sb-in="desligar_melhorias" ' + travado(), c.desligar_melhorias !== false, 'Desligar melhoramentos automáticos do Meta (música, filtros, recorte, etc.)', 'marcado = o Meta não mexe no seu vídeo/imagem nem no texto (Advantage+ criativo desligado). Se o Meta não aceitar algum item, o anúncio é criado assim mesmo e o app avisa.')}
    </div></div>`;
  }
  function hProgramacao() {
    const c = st.cfg, prog = c.quando === 'programar';
    return `<div class="card"><h3>7. Programação <span class="sub">horário de Brasília</span></h3><div class="ct-form sb-form">
      ${rad('quando', 'agora', !prog, 'Começar agora', 'assim que o Meta aprovar os anúncios')}${rad('quando', 'programar', prog, 'Programar início', 'as campanhas ficam programadas e começam sozinhas')}
      ${prog ? `<div class="sb-2"><label>Data de início<input type="date" data-sb-in="inicio_dia" value="${esc(c.inicio_dia)}" ${travado()}></label><label>Hora de início<input type="time" data-sb-in="inicio_hora" value="${esc(c.inicio_hora)}" ${travado()}></label></div>` : ''}
      ${chk('data-sb-in="tem_fim" ' + travado(), c.tem_fim, 'Definir data de término', 'opcional; pelo menos 24 h depois do início')}
      ${c.tem_fim ? `<div class="sb-2"><label>Data de término<input type="date" data-sb-in="fim_dia" value="${esc(c.fim_dia)}" ${travado()}></label><label>Hora de término<input type="time" data-sb-in="fim_hora" value="${esc(c.fim_hora)}" ${travado()}></label></div>` : ''}
      ${chk('data-sb-in="pausado" ' + travado(), c.pausado, 'Criar pausado', 'nada roda até você ativar a campanha no Gerenciador')}
    </div></div>`;
  }
  const ESTADO = { fila: ['Na fila', 'gray'], enviando: ['Enviando arquivo', 'warn'], processando: ['Meta processando o vídeo', 'warn'], criando: ['Criando campanha', 'warn'], ok: ['Criada', 'ok'], erro: ['Erro', 'bad'] };
  function hItem(it) {
    const e = ESTADO[it.estado] || ESTADO.fila, r = it.res || {};
    const prev = it.tipo === 'video' ? `<video src="${esc(it.url)}#t=0.5" muted playsinline preload="metadata"></video><span class="sb-tag">VÍDEO</span>` : `<img src="${esc(it.url)}" alt="">`;
    const andando = ['enviando', 'processando', 'criando'].includes(it.estado);
    const status = it.estado === 'ok' ? { programada: 'programada', pausada: 'pausada', ativa: 'ativa (em revisão no Meta)' }[r.status] || '' : '';
    return `<div class="sb-item ${esc(it.estado)}" data-sb-item="${esc(it.id)}">
      <div class="sb-prev">${prev}</div>
      <div class="sb-body">
        <div class="sb-nomes3">${NIVEIS.map(n => { const auto = usaModelo(it, n[0]); return `<label class="sb-nome"><span>Nome ${{ campanha: 'da campanha', conjunto: 'do conjunto', anuncio: 'do anúncio' }[n[0]]}</span><input data-sb-nome="${esc(it.id)}" data-sb-nivel="${n[0]}" value="${esc(auto ? '' : (it[n[1]] || ''))}" ${auto ? `placeholder="${esc(nomeAuto(it))}"` : ''} maxlength="150" ${st.enviando || it.estado === 'ok' ? 'disabled' : ''}>${st.cfg[n[2]] || st.cfg.nome_modelo ? '<i class="sb-fica">fica: ' + esc(nomeFinal(it, n[0])) + (st.cfg.nome_modelo && !auto ? ' <span class="muted">(nome seu)</span>' : '') + '</i>' : ''}</label>`; }).join('')}</div>
        <small class="muted">${esc(it.file.name)} · ${tam(it.tamanho)}</small>
        <div class="sb-st"><span class="badge ${e[1]}">${andando ? '<span class="spin-dot"></span> ' : ''}${e[0]}${status ? ' · ' + esc(status) : ''}</span>
          ${andando && it.estado !== 'criando' ? `<span class="sb-bar"><i style="width:${Math.max(3, it.progresso || 0)}%"></i></span><small class="muted">${it.progresso || 0}%</small>` : ''}
          ${it.contaAtual ? `<small class="muted">conta ${esc(nomeConta(it.contaAtual))}</small>` : ''}
          ${it.estado === 'ok' && r.link && !multiItem(it) ? `<a class="btn ghost sb-link" href="${esc(r.link)}" target="_blank" rel="noopener">Abrir no Gerenciador ↗</a>` : ''}</div>
        ${it.estado === 'erro' && !multiItem(it) ? `<div class="sb-erro">${esc(it.erro)}</div>` : ''}
        ${it.estado === 'ok' && r.avisos && r.avisos.length ? `<div class="sb-aviso">⚠️ ${esc(r.avisos.join(' '))}</div>` : ''}
        ${it.estado === 'ok' && !multiItem(it) ? `<small class="muted">Campanha ${esc(r.campaign_id)} · conjunto ${esc(r.adset_id)} · anúncio ${esc(r.ad_id)}</small>` : ''}
        ${hPorConta(it)}
      </div>
      ${st.enviando || it.estado === 'ok' ? '' : `<button class="sb-x sb-rm" data-sb="rm" data-id="${esc(it.id)}" title="Remover">✕</button>`}
    </div>`;
  }
  const multiItem = it => !!(it.porConta && Object.keys(it.porConta).length > 1);
  function hPorConta(it) {                                  // resultado de cada conta (só quando subiu em 2+ contas)
    if (!multiItem(it)) return '';
    return '<div class="sb-contas">' + Object.keys(it.porConta).map(k => {
      const pc = it.porConta[k], r = pc.res || {};
      const est = pc.estado === 'ok' ? '<span class="badge ok">✅ criada' + (r.status ? ' · ' + esc(r.status) : '') + '</span>' : pc.estado === 'erro' ? '<span class="badge bad">❌ erro</span>' : pc.estado === 'andando' ? '<span class="badge warn"><span class="spin-dot"></span> enviando</span>' : '<span class="badge gray">na fila</span>';
      return `<div class="sb-conta-res" data-sb-conta="${esc(k)}"><b>${esc(nomeConta(k))}</b> ${est}${pc.estado === 'ok' && r.link ? ` <a class="sb-link" href="${esc(r.link)}" target="_blank" rel="noopener">Abrir ↗</a>` : ''}${pc.estado === 'ok' && r.campaign_id ? ` <small class="muted">campanha ${esc(r.campaign_id)}</small>` : ''}${pc.estado === 'erro' ? `<div class="sb-erro">${esc(pc.erro)}</div>` : ''}</div>`;
    }).join('') + '</div>';
  }
  function hGeral() {
    const n = st.itens.length, ok = st.itens.filter(i => i.estado === 'ok').length, err = st.itens.filter(i => i.estado === 'erro').length;
    if (!st.enviando && !ok && !err) return '<div id="sbGeral"></div>';
    const feito = ok + err, pct = n ? Math.round(feito / n * 100) : 0;
    return `<div id="sbGeral" class="sb-geral"><b>${st.enviando ? 'Enviando… ' : ''}${ok} de ${n} criada(s)${err ? ' · ' + err + ' com erro' : ''}</b><span class="sb-bar big"><i style="width:${pct}%"></i></span>${st.enviando ? '<small class="muted">Não feche esta tela até terminar.</small>' : ''}</div>`;
  }
  function hCriativos() {
    const c = st.cfg;
    const semSigla = contasEnvio().filter(k => !contaInfo(k).sigla);
    const exNome = '[' + dataCurta() + '] ' + (String(c.nome_curto || '').trim() || 'PRODUTO') + ' AD1 - ' + siglaDe(c.conta);
    return `<div class="card"><h3>6. Criativos <span class="sub">${st.itens.length} arquivo(s) = ${st.itens.length} campanha(s)</span></h3><div class="ct-form sb-form">
      <div class="sb-modelo">${chk('data-sb-in="nome_modelo" ' + travado(), !!c.nome_modelo, 'Usar meu modelo de nome', '[data] NOME AD1, AD2… - sigla da conta, igual na campanha, no conjunto e no anúncio')}
        ${c.nome_modelo ? `<div class="sb-2"><label>Nome curto do produto<input data-sb-in="nome_curto" value="${esc(c.nome_curto || '')}" placeholder="Ex.: ROBO" maxlength="40" autocomplete="off" ${travado()}></label>
          <div class="sb-nome-ex"><span class="muted">Fica assim:</span><b id="sbNomeEx">${esc(exNome)}</b></div></div>
          <p class="ct-fine sb-fine-top">A data é a do dia do envio (Brasília). AD1, AD2… seguem a ordem dos criativos abaixo. ${contasEnvio().length > 1 ? 'Cada conta usa a própria sigla. ' : ''}Para mudar o nome de um criativo, é só digitar no campo dele (apague para voltar ao modelo).${semSigla.length ? ` <span class="sb-aviso-txt">⚠ ${semSigla.map(k => esc(nomeConta(k))).join(', ')} sem sigla: usei <b>${semSigla.map(k => esc(siglaDe(k))).join(', ')}</b>. Defina a sigla em <a href="#/ajustes">Contas Meta e pixels</a>.</span>` : ''}</p>` : ''}</div>
      <div><div class="ct-label">Prefixos <span class="muted">(opcionais, vão antes do nome em cada nível)</span></div>
        <div class="sb-3">
          <label>Campanha<input data-sb-in="prefixo" value="${esc(c.prefixo)}" placeholder="Ex.: [NATAL] " maxlength="60" ${travado()}></label>
          <label>Conjunto<input data-sb-in="prefixo_conjunto" value="${esc(c.prefixo_conjunto)}" placeholder="Ex.: [ABERTO] " maxlength="60" ${travado()}></label>
          <label>Anúncio<input data-sb-in="prefixo_anuncio" value="${esc(c.prefixo_anuncio)}" placeholder="Ex.: [AD] " maxlength="60" ${travado()}></label>
        </div></div>
      ${st.enviando ? '' : `<label id="sbDrop" class="sb-drop"><input type="file" id="sbArq" accept="image/jpeg,image/png,image/gif,video/mp4,video/quicktime,video/*,.mov,.mp4" multiple hidden>
        <b>⬆ Arraste as imagens e vídeos aqui</b><span>ou toque para escolher · JPG/PNG até 20 MB · MP4/MOV até 1 GB</span></label>`}
      ${hGeral()}
      <div class="sb-itens" id="sbItens">${st.itens.map(i => hItem(i)).join('') || '<p class="muted">Nenhum criativo ainda. Cada arquivo vira 1 campanha com 1 conjunto e 1 anúncio, com o nome do arquivo.</p>'}</div>
      <p class="ct-fine">Cada criativo tem 3 nomes (campanha, conjunto e anúncio); ${st.cfg.nome_modelo ? 'com o modelo de nome ligado eles seguem o modelo, e o que você digitar num campo vale só para aquele' : 'todos começam com o nome do arquivo e você pode mudar cada um'}. Vídeos sobem em pedaços de 4 MB pelo seu Apps Script e depois o Meta processa (alguns minutos). Pelo computador é mais rápido que pelo celular.</p>
    </div></div>`;
  }
  function hRevisao() {
    const c = st.cfg, cd = contaAtual() || { paginas: [], instagram: [], pixels: [] }, pend = st.itens.filter(i => i.estado !== 'ok');
    const orc = Number(String(c.orcamento).replace(',', '.')) || 0;
    const linha = (k, v) => `<div class="sb-rv"><span>${k}</span><b>${v}</b></div>`;
    const nExtra = a => (a || []).filter(x => String(x || '').trim()).length;
    const linkRuim = st.link && st.link.url === c.url.trim() && st.link.estado === 'ruim' && st.linkForcar !== c.url.trim();
    return `<div class="card sb-revisao" id="sbRevisao"><h3>Revise antes de criar</h3>
      ${linha(contasEnvio().length > 1 ? 'Contas (' + contasEnvio().length + ')' : 'Conta', contasEnvio().map(k => { const x = identidade(k), d = st.contas[k] || { paginas: [], instagram: [], pixels: [] }; return esc(nomeConta(k)) + ' <small class="muted">' + esc(k.replace('act_', '')) + ' · página ' + esc(nomePor(d.paginas, x.page_id)) + ' · Instagram ' + esc(x.ig_id ? nomePor(d.instagram, x.ig_id) : 'usar a Página') + ' · pixel ' + esc(nomePor(d.pixels, x.pixel_id)) + ' · evento ' + esc(eventoNome(x.evento)) + '</small>'; }).join('<br>'))}
      ${linha('Objetivo', 'Vendas (conversões no site)')}
      ${linha('Lance', c.lance === 'bid_cap' ? 'Bid cap de ' + fmtOrc(Number(String(c.bid_cap).replace(',', '.')) || 0) + (c.orc_tipo === 'campanha' ? ' (estratégia na campanha, valor em cada conjunto)' : ' (no conjunto)') : 'Maior volume (sem limite de custo)')}
      ${linha('Orçamento', fmtOrc(orc) + '/dia ' + (c.orc_tipo === 'campanha' ? 'na campanha (CBO)' : 'no conjunto (ABO)') + ' × ' + pend.length * contasEnvio().length + ' = <span class="neg">' + fmtOrc(orc * pend.length * contasEnvio().length) + '/dia no total</span>' + (contasEnvio().length > 1 ? ' <small class="muted">(' + pend.length + ' criativo(s) × ' + contasEnvio().length + ' contas · valor na moeda de cada conta)</small>' : ''))}
      ${linha('Público', esc(resumoPublico()))}
      ${linha('Posicionamentos', c.posicionamentos.modo === 'manual' ? esc(c.posicionamentos.lista.map(k => (POS.find(x => x[0] === k) || [k, k])[1]).join(', ')) : 'Advantage+ (automático)')}
      ${linha('Texto', esc(c.texto.length > 160 ? c.texto.slice(0, 160) + '…' : c.texto) + (nExtra(c.textos_extra) ? ' <small class="muted">(+ ' + nExtra(c.textos_extra) + ' outra(s) versão(ões): o Meta testa)</small>' : ''))}
      ${linha('Título / descrição', esc(c.titulo || '—') + (nExtra(c.titulos_extra) ? ' <small class="muted">(+ ' + nExtra(c.titulos_extra) + ' título(s))</small>' : '') + ' / ' + esc(c.descricao || '—'))}
      ${linha('Melhoramentos do Meta', c.desligar_melhorias !== false ? 'desligados (música, filtros, recorte, textos automáticos)' : 'padrão do Meta (ligados)')}
      ${linha('Botão', esc(ctaNome(c.cta)))}
      ${linha('Vários anunciantes', c.multi_anunciantes ? 'ligado' : 'desligado')}
      ${linha('Link da página', hLinkEstado())}
      ${linha('Link final (exemplo)', '<code class="sb-mono">' + esc(urlExemplo()) + '</code>')}
      ${linha('Quando', esc(resumoQuando()))}
      <div class="sb-rv"><span>${pend.length} campanha(s)${contasEnvio().length > 1 && c.nome_modelo ? '<br><small>nomes da 1ª conta; cada conta usa a própria sigla</small>' : ''}</span><b><ol class="sb-nomes">${pend.map(i => `<li>${esc(nomeFinal(i, 'campanha'))} <small class="muted">(${i.tipo === 'video' ? 'vídeo' : 'imagem'}, ${tam(i.tamanho)})</small><br><small class="muted">conjunto: ${esc(nomeFinal(i, 'conjunto'))} · anúncio: ${esc(nomeFinal(i, 'anuncio'))}</small></li>`).join('')}</ol></b></div>
      ${live() ? '' : '<p class="ct-fine"><b>Modo exemplo:</b> nada será enviado ao Meta; o resultado é simulado.</p>'}
      <div class="ct-actions">${linkRuim ? '<button class="btn" data-sb="confirmar-forcar">⚠ Subir mesmo assim</button>' : `<button class="btn primary" data-sb="confirmar">✅ Confirmar e criar ${pend.length * contasEnvio().length} campanha(s)${contasEnvio().length > 1 ? ' em ' + contasEnvio().length + ' contas' : ''}</button>`}<button class="btn ghost" data-sb="voltar">Voltar e editar</button></div>
    </div>`;
  }
  function hLinkEstado() {
    const l = st.link, url = st.cfg.url.trim();
    if (st.linkForcar === url) return '<span class="badge warn">⚠ não abriu, mas você escolheu subir mesmo assim</span>';
    if (!l || l.url !== url || l.estado === 'checando') return '<span class="muted"><span class="spin-dot"></span> conferindo se a página abre…</span>';
    if (l.estado === 'ok') return '<span class="badge ok">Link ok ✓</span> <small class="muted">HTTP ' + esc(l.status) + '</small>';
    if (l.estado === 'ruim') return '<span class="neg">❌ ' + esc(l.mensagem) + '</span><br><small class="muted">Nada foi criado. Confira a URL no passo 5. Se você sabe que a página está no ar (alguns sites bloqueiam robôs), use “Subir mesmo assim”.</small>';
    return '<span class="muted">' + esc(l.mensagem || 'não conferido') + '</span>';
  }
  function hAcoes() {
    const err = st.itens.filter(i => i.estado === 'erro').length, ok = st.itens.filter(i => i.estado === 'ok').length, pend = st.itens.filter(i => i.estado !== 'ok').length;
    if (st.enviando) return '<div class="card"><div class="muted"><span class="spin-dot"></span> Criando as campanhas… não feche esta tela.</div></div>';
    if (st.revisao) return hRevisao();
    return `<div class="card sb-acoes"><div class="ct-actions">
      ${err ? `<button class="btn primary" data-sb="revisar">🔁 Tentar de novo as que falharam (${err})</button>` : pend ? `<button class="btn primary" data-sb="revisar">Revisar e criar ${pend} campanha(s)</button>` : ''}
      ${ok ? '<button class="btn ghost" data-sb="novo">Começar um novo envio</button>' : ''}
      ${!st.itens.length ? '<span class="muted">Adicione os criativos no passo 6 para revisar.</span>' : ''}
    </div></div>`;
  }
  function html() {
    if (st.erro && !st.inicio) return `<div class="card" style="border-color:rgba(255,93,115,.5)"><b class="neg">Não consegui abrir a tela.</b><div class="muted" style="margin-top:4px">${esc(st.erro)}</div><div class="ia-actions"><button class="btn" data-sb="recarregar">Tentar de novo</button></div></div>`;
    if (!st.inicio) return '<div class="loading">Carregando…</div>';
    const demo = st.modo !== 'live';
    return `<div class="ct sb">
      <div class="card ia-head"><h2 style="font-size:20px">Subir campanhas</h2>
        <p class="muted">Monte a configuração uma vez, arraste os criativos e o app cria uma campanha separada para cada um (1 campanha → 1 conjunto → 1 anúncio), todas iguais, só mudando o criativo.</p>
        <p class="ct-fine">🔒 O app manda tudo para o <b>seu</b> Apps Script, que cria as campanhas com o token salvo lá (o token nunca vem para cá). O token precisa da permissão <b>ads_management</b> (guia, seção F). ${demo ? '<b>Modo exemplo:</b> nada é enviado ao Meta.' : ''}</p>
        ${st.msg ? `<div class="ia-msg ${esc(st.msg.tipo)}">${esc(st.msg.t)}</div>` : ''}</div>
      ${hConta()}${hAtalhos()}${hOrcamento()}${hPublico()}${hPosicionamentos()}${hAnuncio()}${hCriativos()}${hProgramacao()}${hAcoes()}
    </div>`;
  }

  // ---------- eventos ----------
  const ativo = () => R().route && R().route() === 'subir';
  document.addEventListener('input', e => {
    const t = e.target; if (!ativo() || !t || !t.dataset) return;
    if (t.dataset.sbNome) {
      const it = st.itens.find(x => x.id === t.dataset.sbNome), n = NIVEIS.find(x => x[0] === t.dataset.sbNivel); if (!it || !n) return;
      if (st.cfg.nome_modelo) { it.manual = it.manual || {}; it.manual[n[0]] = !!t.value.trim(); if (t.value.trim()) it[n[1]] = t.value; }   // apagou: volta ao modelo
      else it[n[1]] = t.value;
      return;
    }
    if (t.dataset.sbMs) { st.msQ[t.dataset.sbMs] = t.value; const r = document.getElementById('sbMsRes-' + t.dataset.sbMs); if (r) r.innerHTML = hMultiRes(t.dataset.sbMs); return; }
    if (t.dataset.sbEx) { const a = st.cfg[t.dataset.sbEx], i = Number(t.dataset.i); if (Array.isArray(a) && i >= 0 && i < a.length) { a[i] = t.value; salvarRascunho(); } if (st.revisao) { st.revisao = false; const rv = document.getElementById('sbRevisao'); if (rv) rv.outerHTML = hAcoes(); } return; }
    const k = t.dataset.sbIn; if (!k) return;
    const c = st.cfg;
    if (st.revisao && !['int_q', 'modelo_nome'].includes(k)) { st.revisao = false; const rv = document.getElementById('sbRevisao'); if (rv) rv.outerHTML = hAcoes(); }
    if (['texto', 'titulo', 'descricao', 'url', 'url_tags', 'orcamento', 'bid_cap', 'prefixo', 'prefixo_conjunto', 'prefixo_anuncio', 'nome_curto'].includes(k)) {
      c[k] = t.value; salvarRascunho();
      if (k === 'url') { st.link = null; st.linkForcar = ''; }
      if (k === 'nome_curto') {                    // atualiza o exemplo e os nomes dos criativos sem redesenhar a tela (o campo continua com o foco)
        const ex = document.getElementById('sbNomeEx'); if (ex) ex.textContent = '[' + dataCurta() + '] ' + (t.value.trim() || 'PRODUTO') + ' AD1 - ' + siglaDe(c.conta);
        const li = document.getElementById('sbItens'); if (li && st.itens.length && !li.contains(document.activeElement)) li.innerHTML = st.itens.map(i => hItem(i)).join('');
      }
    }
    else if (k === 'int_q') st.intQ = t.value;
    else if (k === 'modelo_nome') st.modeloNome = t.value;
  });
  document.addEventListener('keydown', e => {
    if (!ativo() || e.key !== 'Enter' || !e.target || !e.target.dataset) return;
    if (e.target.dataset.sbIn === 'int_q') { e.preventDefault(); buscarInteresses(); }
    else if (e.target.dataset.sbMs) {                       // Enter no seletor: escolhe o 1º resultado
      e.preventDefault(); const tipo = e.target.dataset.sbMs, b = document.querySelector('#sbMsRes-' + tipo + ' .sb-ms-opt:not([disabled])');
      if (b) { msAdd(b.dataset.tipo, b.dataset.v); redraw(); const q = document.querySelector('[data-sb-ms="' + tipo + '"]'); if (q) q.focus(); }
    }
  });
  document.addEventListener('change', e => {
    const t = e.target; if (!ativo() || !t || !t.dataset) return;
    if (t.id === 'sbArq') { adicionarArquivos(t.files); t.value = ''; return; }
    if (t.dataset.sbConta) { marcarConta(t.dataset.sbConta, t.checked); redraw(); return; }       // marcou/desmarcou uma conta (passo 1)
    if (t.dataset.sbIdt) { const refaz = mudarIdentidade(t.dataset.conta, t.dataset.sbIdt, t.value); if (refaz || document.getElementById('sbRevisao')) redraw(); return; }
    if (t.dataset.sbPos) {
      const l = st.cfg.posicionamentos.lista, k = t.dataset.sbPos, i = l.indexOf(k);
      if (t.checked && i < 0) l.push(k); if (!t.checked && i >= 0) l.splice(i, 1);
      let mudou = false;
      if (k === 'wa_status' && t.checked && !l.includes('ig_story')) { l.push('ig_story'); mudou = true; }                 // o Meta exige Instagram Stories junto
      if (k === 'ig_story' && !t.checked && l.includes('wa_status')) { l.splice(l.indexOf('wa_status'), 1); mudou = true; } // sem Stories, sem WhatsApp
      salvarRascunho();
      if (k === 'wa_status' || mudou || st.revisao) { st.revisao = false; redraw(); }
      return;
    }
    const k = t.dataset.sbIn; if (!k) return;
    const c = st.cfg; let refazer = false;
    if (['cta', 'inicio_dia', 'inicio_hora', 'fim_dia', 'fim_hora'].includes(k)) c[k] = t.value;
    else if (k === 'orc_tipo') { c.orc_tipo = t.value; refazer = c.lance === 'bid_cap'; }
    else if (k === 'lance') { c.lance = t.value === 'bid_cap' ? 'bid_cap' : 'auto'; refazer = true; }
    else if (k === 'pub_modo') { c.publico.modo = t.value; refazer = true; }
    else if (k === 'idade_min' || k === 'idade_max') c.publico[k] = Number(t.value);
    else if (k === 'genero') c.publico.genero = t.value;
    else if (k === 'aparelho') { c.publico.aparelho = APARELHOS.some(a => a[0] === t.value) ? t.value : 'todos'; refazer = true; }
    else if (k === 'desligar_melhorias') c.desligar_melhorias = t.checked;
    else if (k === 'nome_modelo') { c.nome_modelo = t.checked; refazer = true; }
    else if (k === 'usar_bruto') { c.publico.usar_bruto = t.checked; refazer = true; }
    else if (k === 'pos_modo') { c.posicionamentos.modo = t.value; refazer = true; }
    else if (k === 'quando') { c.quando = t.value; refazer = true; }
    else if (k === 'tem_fim' || k === 'pausado') { c[k] = t.checked; refazer = true; }
    else if (k === 'multi_anunciantes') c.multi_anunciantes = t.checked;
    else if (k === 'copiar') { st.copiarId = t.value; refazer = true; }
    else if (k === 'modelo') { st.modeloSel = t.value; refazer = true; }
    salvarRascunho();
    if (st.revisao) { st.revisao = false; refazer = true; }       // mudou algo: a revisão antiga não vale mais
    if (refazer) redraw();
  });
  document.addEventListener('click', e => {
    if (!ativo()) return;
    const b = e.target.closest('[data-sb]'); if (!b) return;
    const k = b.dataset.sb, c = st.cfg;
    if (k === 'recarregar') { st.erro = ''; carregar(); }
    else if (k === 'copiar') copiar();
    else if (k === 'modelo-usar') aplicarModelo(st.modeloSel);
    else if (k === 'modelo-del') excluirModelo(st.modeloSel);
    else if (k === 'modelo-salvar') salvarModelo();
    else if (k === 'int-buscar') buscarInteresses();
    else if (k === 'int-add') { const i = (st.intRes || []).find(x => x.id === b.dataset.id); if (i && !c.publico.interesses.some(x => x.id === i.id)) c.publico.interesses.push({ id: i.id, name: i.name }); salvarRascunho(); redraw(); }
    else if (k === 'int-del') { c.publico.interesses = c.publico.interesses.filter(x => x.id !== b.dataset.id); salvarRascunho(); redraw(); }
    else if (k === 'tags-padrao') { c.url_tags = URL_TAGS_PADRAO; salvarRascunho(); redraw(); }
    else if (k === 'ms-add') { msAdd(b.dataset.tipo, b.dataset.v); redraw(); const q = document.querySelector('[data-sb-ms="' + b.dataset.tipo + '"]'); if (q) q.focus(); }
    else if (k === 'ms-del') { msDel(b.dataset.tipo, b.dataset.v); redraw(); }
    else if (k === 'pais-atalho') { const a = ATALHOS_PAIS.find(x => x[0] === b.dataset.id); if (a) { const p = c.publico; if (p.paises.length === 1 && p.paises[0] === 'BR' && !a[2].includes('BR')) p.paises = []; a[2].forEach(x => { if (!p.paises.includes(x)) p.paises.push(x); }); p.paises_excluir = (p.paises_excluir || []).filter(x => !a[2].includes(x)); st.revisao = false; salvarRascunho(); redraw(); } }
    else if (k === 'pais-limpar') { c.publico.paises = []; st.revisao = false; salvarRascunho(); redraw(); }
    else if (k === 'var-add') { const a = c[b.dataset.campo] = c[b.dataset.campo] || []; if (a.length < MAX_VAR - 1) a.push(''); st.revisao = false; salvarRascunho(); redraw(); const els = document.querySelectorAll('[data-sb-ex="' + b.dataset.campo + '"]'); if (els.length) els[els.length - 1].focus(); }
    else if (k === 'var-del') { const a = c[b.dataset.campo] || []; a.splice(Number(b.dataset.i), 1); st.revisao = false; salvarRascunho(); redraw(); }
    else if (k === 'confirmar-forcar') { st.linkForcar = c.url.trim(); enviarTudo(); }
    else if (k === 'rm') removerItem(b.dataset.id);
    else if (k === 'revisar') {
      const erros = validar(); if (erros.length) { msg(erros.join(' '), 'warn'); redraw(); if (R().setY) R().setY(0); else window.scrollTo(0, 0); return; }
      st.revisao = true; msg(''); if (st.linkForcar !== c.url.trim()) checarLink(true); redraw();
      const el = document.getElementById('sbRevisao'); if (el && el.scrollIntoView) el.scrollIntoView({ block: 'start' });
    }
    else if (k === 'voltar') { st.revisao = false; redraw(); }
    else if (k === 'confirmar') enviarTudo();
    else if (k === 'novo') novoEnvio();
  });
  ['dragover', 'dragenter'].forEach(ev => document.addEventListener(ev, e => { const d = e.target.closest && e.target.closest('#sbDrop'); if (d) { e.preventDefault(); d.classList.add('on'); } }));
  document.addEventListener('dragleave', e => { const d = e.target.closest && e.target.closest('#sbDrop'); if (d) d.classList.remove('on'); });
  document.addEventListener('drop', e => { const d = e.target.closest && e.target.closest('#sbDrop'); if (d) { e.preventDefault(); d.classList.remove('on'); adicionarArquivos(e.dataTransfer && e.dataTransfer.files); } });
  window.addEventListener('beforeunload', e => { if (st.enviando) { e.preventDefault(); e.returnValue = ''; } });

  window.SUBIR = { html, ocupado: () => st.enviando, mount() {
    const modo = live() ? 'live' : 'demo';
    if (modo !== st.modo) { st.inicio = null; st.contas = {}; st.erro = ''; st.msg = null; }
    if (!st.inicio && !st.carregando && !st.erro) carregar();
    if (st.inicio && st.cfg.conta && !st.idiomas) carregarIdiomas();
  }, _st: st, _validar: validar, _cfgEnvio: cfgEnvio, _contasEnvio: contasEnvio, _adicionar: adicionarArquivos, _nomeFinal: nomeFinal, _siglaAuto: siglaAuto, _nomeAuto: nomeAuto };
})();
