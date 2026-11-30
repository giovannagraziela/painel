/* Automação e alertas: regras automáticas (pausar / mudar orçamento), resumo diário, meta do dia e alerta de anúncio reprovado.
   Quem confere e age é o SEU Apps Script (a cada 15 min, no gatilho que já existe). Aqui você só cria e ajusta.
   Tudo vai por POST com a DASHBOARD_KEY; o token do Meta nunca vem para o app. Modo exemplo: simulado e salvo só neste aparelho. */
(function () {
  'use strict';
  const R = () => window.RHM || {};
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const live = () => !!(R().endpoint && R().endpoint() && R().key && R().key());
  const brl = v => v == null ? '—' : 'R$ ' + Number(v).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const n2 = v => Number(v).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const num = s => { if (s == null || String(s).trim() === '') return null; const v = Number(String(s).replace(/\s|R\$|%|x$/gi, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.')); return isFinite(v) ? v : NaN; };
  const LS = { get: k => { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} } };
  const K_DEMO = 'rhm_auto_demo';

  const METRICAS = { gasto: 'Gasto', vendas: 'Vendas', receita: 'Receita', lucro: 'Lucro', roas: 'ROAS', cpa: 'CPA', ctr: 'CTR', cpc: 'CPC', cpm: 'CPM', freq: 'Frequência' };
  const UNID = { gasto: 'R$', receita: 'R$', lucro: 'R$', cpa: 'R$', cpc: 'R$', cpm: 'R$', roas: 'x', ctr: '%', freq: '', vendas: '' };
  const OPS = { '>=': '≥ (maior ou igual)', '<=': '≤ (menor ou igual)', '>': '> (maior que)', '<': '< (menor que)' };
  const JANELAS = { hoje: 'hoje', ontem: 'ontem', '3d': 'últimos 3 dias', '7d': 'últimos 7 dias' };
  const ACOES = { pausar: 'Pausar', aumentar_orc: 'Aumentar orçamento', diminuir_orc: 'Diminuir orçamento' };
  const NIVEIS = { campanha: 'Campanhas', conjunto: 'Conjuntos', anuncio: 'Anúncios' };
  const NIVEL1 = { campanha: 'campanha', conjunto: 'conjunto', anuncio: 'anúncio' };
  const MODELOS = {
    sem_venda: { rot: '🛑 Pausar se gastar sem vender', r: { nome: 'Pausar se gastar sem vender', nivel: 'conjunto', janela: 'hoje', conta: 'todas', condicoes: [{ metrica: 'gasto', op: '>=', valor: '50' }, { metrica: 'vendas', op: '<=', valor: '0' }], acao: 'pausar', modo: 'avisar', intervalo_h: 24 } },
    escalar: { rot: '🚀 Escalar se o ROAS estiver bom', r: { nome: 'Escalar se ROAS alto', nivel: 'campanha', janela: '3d', conta: 'todas', condicoes: [{ metrica: 'roas', op: '>=', valor: '2' }, { metrica: 'vendas', op: '>=', valor: '3' }], acao: 'aumentar_orc', pct: '20', limite: '300', modo: 'avisar', intervalo_h: 24 } },
    cpa_alto: { rot: '💸 Pausar se o CPA estiver alto', r: { nome: 'Pausar se CPA alto', nivel: 'conjunto', janela: '3d', conta: 'todas', condicoes: [{ metrica: 'cpa', op: '>', valor: '80' }, { metrica: 'gasto', op: '>=', valor: '100' }], acao: 'pausar', modo: 'avisar', intervalo_h: 24 } },
    zero: { rot: '✏️ Começar do zero', r: { nome: '', nivel: 'campanha', janela: 'hoje', conta: 'todas', condicoes: [{ metrica: 'gasto', op: '>=', valor: '' }], acao: 'pausar', modo: 'avisar', intervalo_h: 24 } }
  };
  const st = { carregado: '', carregando: false, erro: '', cfg: null, cfgEd: null, regras: [], historico: [], contas: [], ed: null, escolhendo: false, testes: {}, ocupado: '', aviso: '' };

  // ---------- servidor ----------
  async function post(action, extra) {
    let j;
    if (!live()) j = await demoPost(action, extra || {});
    else {
      let r; try { r = await fetch(R().endpoint(), { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(Object.assign({ action, key: R().key() }, extra || {})), redirect: 'follow' }); }
      catch (e) { throw new Error('Não consegui falar com o seu Apps Script (sem internet?).'); }
      try { j = await r.json(); } catch (e) { throw new Error('O Apps Script respondeu algo inesperado. Confira se publicou a Nova versão da implantação.'); }
    }
    if (!j || !j.ok) throw new Error(j && j.mensagem ? j.mensagem : j && j.erro === 'acao' ? 'O seu Apps Script ainda é a versão antiga. Cole o novo Code.gs e publique uma Nova versão da implantação.' : j && j.erro === 'chave' ? 'Chave do painel incorreta.' : 'Resposta inesperada do servidor.');
    return j;
  }

  // ---------- modo exemplo ----------
  const demoLer = () => { let o = {}; try { o = JSON.parse(LS.get(K_DEMO) || '{}'); } catch (e) { o = {}; } return { cfg: Object.assign({ resumo: true, resumo_hora: 8, meta_dia: 0, alerta_reprovado: true, regras_ligadas: true }, o.cfg || {}), regras: o.regras || [], historico: o.historico || [] }; };
  const demoGravar = o => LS.set(K_DEMO, JSON.stringify(o));
  const agoraTxt = () => { const d = new Date(); const p = n => String(n).padStart(2, '0'); return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes()); };
  function demoValidar(r) {
    if (!String(r.nome || '').trim()) throw new Error('Dê um nome para a regra.');
    if (!(r.condicoes || []).length) throw new Error('Coloque pelo menos uma condição.');
    r.condicoes.forEach(x => { const v = num(x.valor); if (v == null || isNaN(v) || v < 0) throw new Error('Valor inválido em "' + METRICAS[x.metrica] + '".'); });
    if (r.acao !== 'pausar' && r.nivel === 'anuncio') throw new Error('Anúncio não tem orçamento: use a regra em campanha ou conjunto.');
    if (r.acao !== 'pausar') { const p = num(r.pct); if (!(p > 0 && p <= 100)) throw new Error('Porcentagem do orçamento: entre 1% e 100%.'); if (r.acao === 'aumentar_orc' && !(num(r.limite) > 0)) throw new Error('Defina o orçamento máximo (teto) da regra.'); }
    return { id: r.id || 'R' + Math.random().toString(36).slice(2, 10), ativa: r.ativa !== false, nome: String(r.nome).trim().slice(0, 80), nivel: r.nivel, janela: r.janela, conta: r.conta || 'todas',
      condicoes: r.condicoes.map(x => ({ metrica: x.metrica, op: x.op, valor: num(x.valor) })), acao: r.acao, modo: r.modo === 'agir' ? 'agir' : 'avisar', intervalo_h: Math.min(168, Math.max(1, Math.round(Number(r.intervalo_h) || 24))),
      pct: r.acao !== 'pausar' ? num(r.pct) : undefined, limite: r.acao !== 'pausar' ? (num(r.limite) > 0 ? num(r.limite) : null) : undefined };
  }
  function demoSimular(id) {
    const o = demoLer(), r = o.regras.find(x => x.id === id); if (!r) return [];
    const C = window.Calc, d = R().data ? R().data() : null; if (!C || !d) return [];
    const h = R().hoje(), jan = { hoje: [h, h], ontem: [C.addDays(h, -1), C.addDays(h, -1)], '3d': [C.addDays(h, -2), h], '7d': [C.addDays(h, -6), h] }[r.janela] || [h, h];
    const est = window.GER && window.GER._st.estr, mapa = { campanha: 'campanhas', conjunto: 'conjuntos', anuncio: 'anuncios' };
    return C.byLevel(R().filtrar({ ini: jan[0], fim: jan[1] }, { camp: '', adset: '' }), r.nivel).filter(x => x.id !== '(sem origem)').map(x => {
      const m = { gasto: x.gasto, vendas: x.vendas, receita: x.comissao, lucro: x.lucro, roas: x.roas, cpa: x.cpa, ctr: x.ctr, cpc: x.cpc, cpm: x.cpm, freq: x.freq };
      const it = est && est[mapa[r.nivel]] ? est[mapa[r.nivel]][x.id] : null;
      if (it && it.status !== 'ACTIVE') return null;
      const bate = r.condicoes.every(c => { const v = m[c.metrica]; if (v == null) return false; return c.op === '>=' ? v >= c.valor : c.op === '<=' ? v <= c.valor : c.op === '>' ? v > c.valor : v < c.valor; });
      if (!bate) return null;
      const mets = r.condicoes.map(c => METRICAS[c.metrica] + ' ' + fmtM(c.metrica, m[c.metrica])).join(' · ');
      let oQue = 'pausar';
      if (r.acao !== 'pausar') {
        if (!it || !it.orc_tipo) return { texto: 'não deu para mudar o orçamento (' + (r.nivel === 'conjunto' ? 'o orçamento fica na campanha' : 'o orçamento fica nos conjuntos') + ') — ' + NIVEL1[r.nivel] + ' "' + x.nome + '" · ' + mets };
        const a = it.orc, f = r.acao === 'aumentar_orc' ? 1 + r.pct / 100 : 1 - r.pct / 100; let nv = Math.round(a * f * 100) / 100;
        if (r.acao === 'aumentar_orc') { if (a >= r.limite) return null; nv = Math.min(nv, r.limite); } else nv = Math.max(nv, r.limite || 0);
        oQue = (r.acao === 'aumentar_orc' ? 'aumentar' : 'diminuir') + ' orçamento ' + brl(a) + ' → ' + brl(nv);
      }
      return { texto: 'sugere ' + oQue + ' — ' + NIVEL1[r.nivel] + ' "' + x.nome + '" · ' + mets };
    }).filter(Boolean);
  }
  async function demoPost(action, d) {
    await new Promise(r => setTimeout(r, 300));
    const o = demoLer();
    if (action === 'auto_ler') return { ok: true, cfg: o.cfg, regras: o.regras, historico: o.historico, contas: ['act_demo'] };
    if (action === 'auto_cfg_salvar') {
      const m = num(d.cfg.meta_dia); if (m != null && (isNaN(m) || m < 0)) return { ok: false, mensagem: 'Meta do dia inválida.' };
      o.cfg = Object.assign(o.cfg, d.cfg, { meta_dia: m || 0 }); LS.set('rhm_meta_dia_demo', String(o.cfg.meta_dia || ''));
      o.historico.unshift({ quando: agoraTxt(), nivel: 'INFO', msg: 'Automação: configurações salvas (exemplo).' }); demoGravar(o); return { ok: true, cfg: o.cfg };
    }
    if (action === 'auto_regra_salvar') {
      let r; try { r = demoValidar(d.regra); } catch (e) { return { ok: false, mensagem: e.message }; }
      const i = o.regras.findIndex(x => x.id === r.id); if (i >= 0) o.regras[i] = r; else { if (o.regras.length >= 30) return { ok: false, mensagem: 'Máximo de 30 regras.' }; o.regras.push(r); }
      o.historico.unshift({ quando: agoraTxt(), nivel: 'INFO', msg: 'Automação: regra "' + r.nome + '" ' + (i >= 0 ? 'alterada' : 'criada') + ' · ' + (r.ativa ? 'ligada' : 'desligada') }); demoGravar(o); return { ok: true, regras: o.regras };
    }
    if (action === 'auto_regra_excluir') { const r = o.regras.find(x => x.id === d.id); o.regras = o.regras.filter(x => x.id !== d.id); if (r) o.historico.unshift({ quando: agoraTxt(), nivel: 'INFO', msg: 'Automação: regra "' + r.nome + '" excluída.' }); demoGravar(o); return { ok: true, regras: o.regras }; }
    if (action === 'auto_simular') return { ok: true, eventos: demoSimular(d.id) };
    if (action === 'auto_resumo_teste') return { ok: true, titulo: '☀️ Resumo de ontem', corpo: 'No modo exemplo nada é enviado. Ao vivo, chega uma notificação com gasto, receita, ROAS, vendas e o melhor e o pior anúncio de ontem.', enviados: 0 };
    return { ok: false, erro: 'acao' };
  }

  // ---------- textos ----------
  function fmtM(m, v) { if (v == null) return '—'; if (UNID[m] === 'R$') return brl(v); if (m === 'roas') return n2(v) + 'x'; if (m === 'ctr') return n2(v) + '%'; if (m === 'freq') return n2(v); return String(Math.round(v)); }
  function descrever(r) {
    const se = (r.condicoes || []).map(x => METRICAS[x.metrica] + ' ' + String(x.op).replace('>=', '≥').replace('<=', '≤') + ' ' + fmtM(x.metrica, num(x.valor))).join(' e ');
    const ac = r.acao === 'pausar' ? 'pausar' : (r.acao === 'aumentar_orc' ? 'aumentar' : 'diminuir') + ' o orçamento em ' + n2(num(r.pct) || 0).replace(',00', '') + '%' + (num(r.limite) > 0 ? (r.acao === 'aumentar_orc' ? ' (até ' : ' (no mínimo ') + brl(num(r.limite)) + ')' : '');
    return 'Se ' + se + ' (' + (JANELAS[r.janela] || r.janela) + ') → ' + ac + ' o' + (r.nivel === 'campanha' ? 'a ' : ' ') + NIVEL1[r.nivel];
  }
  const fmtQuando = s => { const m = String(s).match(/(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/); return m ? m[3] + '/' + m[2] + ' ' + m[4] + ':' + m[5] : esc(s); };

  // ---------- HTML ----------
  const sw = (on, attrs, rot) => `<button type="button" class="ger-sw ${on ? 'on' : ''}" role="switch" aria-checked="${!!on}" aria-label="${esc(rot)}" ${attrs}><i></i></button>`;
  function hCfg() {
    const c = st.cfgEd; if (!c) return '';
    const horas = [5, 6, 7, 8, 9, 10, 11, 12].map(h => `<option value="${h}" ${Number(c.resumo_hora) === h ? 'selected' : ''}>${h}h</option>`).join('');
    return `<div class="card au-cfg"><h3>🔔 Avisos no celular</h3>
      <div class="au-lin">${sw(c.resumo, 'data-au="cfg" data-k="resumo"', 'Resumo diário')}<div><b>Resumo diário</b><small>gasto, receita, ROAS, vendas e o melhor e o pior anúncio de ontem</small></div>
        <select class="au-sel au-hora" data-auf="cfg" data-k="resumo_hora" aria-label="Hora do resumo" ${c.resumo ? '' : 'disabled'}>${horas}</select></div>
      <div class="au-lin">${sw(c.alerta_reprovado, 'data-au="cfg" data-k="alerta_reprovado"', 'Alerta de anúncio reprovado')}<div><b>Anúncio reprovado ou com problema</b><small>avisa uma vez quando um anúncio for reprovado, ficar com problema ou com entrega limitada</small></div></div>
      <div class="au-lin">${sw(c.regras_ligadas, 'data-au="cfg" data-k="regras_ligadas"', 'Regras automáticas')}<div><b>Regras automáticas</b><small>chave geral: desligada, nenhuma regra roda</small></div></div>
      <label class="au-lin au-meta"><span class="au-ico">🎯</span><div><b>Meta do dia (receita)</b><small>barra de progresso na Visão geral e um aviso quando bater · 0 = sem meta</small></div>
        <span class="au-rs"><i>R$</i><input id="auMeta" data-auf="cfg" data-k="meta_dia" type="text" inputmode="decimal" autocomplete="off" value="${esc(c.meta_dia === 0 ? '' : String(c.meta_dia).replace('.', ','))}" placeholder="0"></span></label>
      <div class="au-botoes"><button type="button" class="btn primary" data-au="cfg-salvar" ${st.ocupado ? 'disabled' : ''}>${st.ocupado === 'cfg' ? 'Salvando…' : 'Salvar avisos'}</button>
        <button type="button" class="btn ghost" data-au="resumo-teste" ${st.ocupado ? 'disabled' : ''}>${st.ocupado === 'resumo' ? 'Enviando…' : 'Enviar resumo de ontem agora'}</button></div>
      <p class="ct-fine">As notificações chegam no app instalado com os avisos ligados (⚙ → Notificações). Mudou algo? Toque em <b>Salvar avisos</b>.</p></div>`;
  }
  function hRegra(r) {
    const t = st.testes[r.id];
    const teste = !t ? '' : t.carregando ? '<div class="au-teste muted">Conferindo agora…</div>'
      : t.erro ? `<div class="au-teste bad">${esc(t.erro)}</div>`
      : `<div class="au-teste"><b>${t.eventos.length ? 'Agora ela ' + (r.modo === 'agir' ? 'agiria' : 'avisaria') + ' em ' + t.eventos.length + ' item(ns):' : 'Agora nada bate com esta regra.'}</b>${t.eventos.length ? '<ul>' + t.eventos.slice(0, 15).map(e => '<li>' + esc(e.texto) + '</li>').join('') + '</ul>' : ''}<small class="muted">Teste: nada foi mudado e nenhum aviso foi enviado. Só olha o que está ativo agora.</small></div>`;
    return `<div class="au-regra ${r.ativa ? '' : 'off'}">
      <div class="au-regra-top">${sw(r.ativa, `data-au="ligar" data-id="${esc(r.id)}"`, (r.ativa ? 'Desligar' : 'Ligar') + ' regra')}
        <div class="au-regra-t"><b>${esc(r.nome)}</b><span class="badge ${r.modo === 'agir' ? 'warn' : 'gray'}">${r.modo === 'agir' ? '⚡ Age sozinha' : '🔔 Só avisa'}</span></div></div>
      <p class="au-desc">${esc(descrever(r))}</p>
      <small class="muted">${esc(NIVEIS[r.nivel])}${r.conta && r.conta !== 'todas' ? ' · conta ' + esc(r.conta.replace('act_', '')) : ' · todas as contas'} · no máximo 1 vez a cada ${r.intervalo_h || 24}h por item</small>
      <div class="au-regra-bt"><button type="button" class="btn ghost sm" data-au="testar" data-id="${esc(r.id)}">▶ Testar agora</button><button type="button" class="btn ghost sm" data-au="editar" data-id="${esc(r.id)}">✎ Editar</button><button type="button" class="btn ghost sm au-del" data-au="excluir" data-id="${esc(r.id)}">Excluir</button></div>
      ${teste}</div>`;
  }
  function hEditor() {
    const r = st.ed; if (!r) return '';
    const sel = (k, opts, v, extra) => `<select class="au-sel" data-auf="ed" data-k="${k}" ${extra || ''}>${Object.keys(opts).map(o => `<option value="${esc(o)}" ${String(v) === o ? 'selected' : ''}>${esc(opts[o])}</option>`).join('')}</select>`;
    const contas = { todas: 'Todas as contas' }; (st.contas || []).forEach(c => { contas[c] = 'Conta ' + c.replace('act_', ''); });
    const acoes = r.nivel === 'anuncio' ? { pausar: ACOES.pausar } : ACOES;
    const conds = r.condicoes.map((c, i) => `<div class="au-cond"><span class="au-se">${i ? 'e' : 'Se'}</span>
      <select class="au-sel" data-auf="cond" data-i="${i}" data-k="metrica">${Object.keys(METRICAS).map(m => `<option value="${m}" ${c.metrica === m ? 'selected' : ''}>${METRICAS[m]}</option>`).join('')}</select>
      <select class="au-sel au-op" data-auf="cond" data-i="${i}" data-k="op">${Object.keys(OPS).map(o => `<option value="${esc(o)}" ${c.op === o ? 'selected' : ''}>${esc(OPS[o])}</option>`).join('')}</select>
      <span class="au-rs au-val">${UNID[c.metrica] === 'R$' ? '<i>R$</i>' : ''}<input type="text" inputmode="decimal" autocomplete="off" data-auf="cond" data-i="${i}" data-k="valor" value="${esc(c.valor)}" placeholder="0" aria-label="Valor">${UNID[c.metrica] && UNID[c.metrica] !== 'R$' ? '<i>' + UNID[c.metrica] + '</i>' : ''}</span>
      ${r.condicoes.length > 1 ? `<button type="button" class="au-x" data-au="cond-del" data-i="${i}" aria-label="Tirar condição">✕</button>` : ''}</div>`).join('');
    const orc = r.acao === 'pausar' ? '' : `<div class="au-grid2"><label class="au-campo">${r.acao === 'aumentar_orc' ? 'Aumentar' : 'Diminuir'} em (%)<span class="au-rs"><input type="text" inputmode="decimal" data-auf="ed" data-k="pct" value="${esc(r.pct)}" placeholder="20"><i>%</i></span></label>
      <label class="au-campo">${r.acao === 'aumentar_orc' ? 'Teto: no máximo (R$/dia)' : 'Piso: no mínimo (R$/dia) · opcional'}<span class="au-rs"><i>R$</i><input type="text" inputmode="decimal" data-auf="ed" data-k="limite" value="${esc(r.limite == null ? '' : r.limite)}" placeholder="${r.acao === 'aumentar_orc' ? '300' : ''}"></span></label></div>
      <p class="ct-fine">Dica: mudar mais de ~20% de uma vez pode voltar o Meta para a fase de aprendizado. A regra só muda onde o orçamento está (campanha CBO ou conjunto ABO).</p>`;
    return `<div class="card au-ed" id="auEd"><h3>${r.id ? '✎ Editar regra' : '➕ Nova regra'}</h3>
      <label class="au-campo">Nome da regra<input type="text" data-auf="ed" data-k="nome" value="${esc(r.nome)}" maxlength="80" placeholder="Ex.: Pausar se gastar sem vender" autocomplete="off"></label>
      <div class="au-grid2"><label class="au-campo">Olhar para${sel('nivel', NIVEIS, r.nivel)}</label><label class="au-campo">Período dos números${sel('janela', JANELAS, r.janela)}</label></div>
      ${(st.contas || []).length > 1 ? `<label class="au-campo">Conta${sel('conta', contas, r.conta)}</label>` : ''}
      <div class="au-campo">Condições (todas precisam bater)</div>${conds}
      ${r.condicoes.length < 4 ? '<button type="button" class="btn ghost sm" data-au="cond-add">+ condição</button>' : ''}
      <label class="au-campo">Então${sel('acao', acoes, r.acao)}</label>${orc}
      <div class="au-campo">Quando bater</div>
      <div class="au-modos"><label class="au-modo ${r.modo !== 'agir' ? 'on' : ''}"><input type="radio" name="auModo" data-auf="ed" data-k="modo" value="avisar" ${r.modo !== 'agir' ? 'checked' : ''}><b>🔔 Só avisar</b><small>manda uma notificação; você decide</small></label>
        <label class="au-modo ${r.modo === 'agir' ? 'on' : ''}"><input type="radio" name="auModo" data-auf="ed" data-k="modo" value="agir" ${r.modo === 'agir' ? 'checked' : ''}><b>⚡ Agir sozinho</b><small>faz a ação na hora e avisa</small></label></div>
      ${r.modo === 'agir' ? '<p class="ger-alerta">⚠ Com “Agir sozinho”, a regra muda a sua conta real do Meta sem perguntar (pausa ou muda orçamento). Comece com “Só avisar” e use “Testar agora” antes.</p>' : ''}
      <label class="au-campo">Repetir no mesmo item no máximo a cada<select class="au-sel" data-auf="ed" data-k="intervalo_h">${[[1, '1 hora'], [3, '3 horas'], [6, '6 horas'], [12, '12 horas'], [24, '24 horas'], [48, '2 dias'], [72, '3 dias'], [168, '7 dias']].map(x => `<option value="${x[0]}" ${Number(r.intervalo_h) === x[0] ? 'selected' : ''}>${x[1]}</option>`).join('')}</select></label>
      <p class="au-prev" id="auPrev">${esc(descrever(r))}</p>
      ${st.erroEd ? `<div class="ger-erro">${esc(st.erroEd)}</div>` : ''}
      <div class="au-botoes"><button type="button" class="btn ghost" data-au="ed-cancelar" ${st.ocupado ? 'disabled' : ''}>Cancelar</button><button type="button" class="btn primary" data-au="ed-salvar" ${st.ocupado ? 'disabled' : ''}>${st.ocupado === 'ed' ? 'Salvando…' : 'Salvar regra'}</button></div></div>`;
  }
  function hRegras() {
    if (st.ed) return hEditor();
    const modelos = st.escolhendo ? `<div class="au-modelos">${Object.keys(MODELOS).map(k => `<button type="button" class="au-modelo" data-au="modelo" data-k="${k}">${esc(MODELOS[k].rot)}</button>`).join('')}<button type="button" class="ger-link" data-au="nova-cancelar">cancelar</button></div>` : '';
    return `<div class="card au-regras"><div class="au-cab"><h3>⚙️ Regras automáticas</h3>${st.escolhendo ? '' : '<button type="button" class="btn primary sm" data-au="nova">+ Nova regra</button>'}</div>
      ${modelos}
      ${st.cfg && !st.cfg.regras_ligadas ? '<p class="ger-alerta">A chave geral das regras está desligada (em Avisos no celular). Nenhuma regra roda.</p>' : ''}
      ${st.regras.length ? st.regras.map(hRegra).join('') : (st.escolhendo ? '' : '<p class="muted">Nenhuma regra ainda. Toque em <b>+ Nova regra</b> e escolha um modelo pronto.</p>')}
      <p class="ct-fine">O Apps Script confere as regras a cada 15 min com os números da planilha (atrasam alguns minutos) e só mexe no que está <b>ativo</b>. No máximo 10 ações por rodada.</p></div>`;
  }
  function hHist() {
    const h = st.historico || [];
    return `<div class="card au-hist"><h3>🧾 Histórico</h3>${h.length ? '<ul>' + h.slice(0, 40).map(x => `<li class="${x.nivel === 'ERRO' ? 'bad' : x.nivel === 'WARN' ? 'warn' : ''}"><time>${fmtQuando(x.quando)}</time><span>${esc(x.msg)}</span></li>`).join('') + '</ul>' : '<p class="muted">Ainda nada. Ações das regras, avisos e mudanças feitas pelo painel aparecem aqui (e na aba Log da planilha).</p>'}</div>`;
  }
  function corpo() {
    if (st.erro && !st.cfg) return `<div class="card"><p class="ger-erro">${esc(st.erro)}</p><button type="button" class="btn" data-au="recarregar">Tentar de novo</button></div>`;
    if (!st.cfg) return '<div class="card"><p class="muted">Carregando automação…</p></div>';
    return (st.aviso ? `<div class="au-aviso" role="status">${esc(st.aviso)}</div>` : '') + (st.erro ? `<div class="ger-erro">${esc(st.erro)}</div>` : '') + hRegras() + hCfg() + hHist();
  }
  function html() {
    return `<div class="card au-topo"><h3>🤖 Automação e alertas</h3><p class="muted">Regras que pausam ou mudam orçamento sozinhas (ou só avisam), resumo de ontem toda manhã, meta do dia e alerta de anúncio reprovado.${live() ? '' : ' <b>Modo exemplo:</b> tudo é simulado e fica só neste aparelho.'}</p></div><div id="autoRoot">${corpo()}</div>`;
  }
  function desenha() { const el = document.getElementById('autoRoot'); if (el) el.innerHTML = corpo(); }
  async function carregar(forcar) {
    const modo = live() ? 'live' : 'demo';
    if (st.carregando || (!forcar && st.carregado === modo && st.cfg)) return;
    st.carregando = true; st.erro = '';
    try {
      const j = await post('auto_ler');
      st.cfg = j.cfg; st.cfgEd = Object.assign({}, j.cfg); st.regras = j.regras || []; st.historico = j.historico || []; st.contas = j.contas || []; st.carregado = modo;
    } catch (e) { st.erro = e.message; }
    st.carregando = false; desenha();
  }
  function mount() { carregar(false); }
  const avisar = t => { st.aviso = t; desenha(); clearTimeout(st.avisoT); st.avisoT = setTimeout(() => { st.aviso = ''; const a = document.querySelector('.au-aviso'); if (a) a.remove(); }, 4000); };

  // ---------- ações ----------
  async function salvarCfg() {
    const c = st.cfgEd, m = num(c.meta_dia);
    if (m != null && (isNaN(m) || m < 0)) { st.erro = 'Meta do dia inválida.'; desenha(); return; }
    st.ocupado = 'cfg'; st.erro = ''; desenha();
    try {
      const j = await post('auto_cfg_salvar', { cfg: { resumo: !!c.resumo, resumo_hora: Number(c.resumo_hora), meta_dia: m || 0, alerta_reprovado: !!c.alerta_reprovado, regras_ligadas: !!c.regras_ligadas } });
      st.cfg = j.cfg; st.cfgEd = Object.assign({}, j.cfg);
      const d = R().data ? R().data() : null; if (d && live()) d.meta_dia = j.cfg.meta_dia;
      st.ocupado = ''; avisar('Avisos salvos ✓'); carregarHist();
    } catch (e) { st.ocupado = ''; st.erro = e.message; desenha(); }
  }
  async function carregarHist() { try { const j = await post('auto_ler'); st.historico = j.historico || []; st.regras = j.regras || st.regras; desenha(); } catch (e) { /* tudo bem */ } }
  async function salvarRegra(r, msg) {
    try { const j = await post('auto_regra_salvar', { regra: r }); st.regras = j.regras || []; return true; }
    catch (e) { if (msg) throw e; st.erro = e.message; return false; }
  }
  function abrirEd(r) { st.ed = JSON.parse(JSON.stringify(r)); st.ed.condicoes.forEach(c => { c.valor = c.valor == null ? '' : String(c.valor).replace('.', ','); }); ['pct', 'limite'].forEach(k => { if (st.ed[k] != null) st.ed[k] = String(st.ed[k]).replace('.', ','); }); st.erroEd = ''; st.escolhendo = false; desenha(); const el = document.getElementById('auEd'); if (el && el.scrollIntoView) el.scrollIntoView({ block: 'start', behavior: 'smooth' }); }

  document.addEventListener('click', async e => {
    const b = e.target.closest ? e.target.closest('[data-au]') : null; if (!b) return;
    const ac = b.dataset.au, id = b.dataset.id;
    e.preventDefault();
    if (ac === 'recarregar') { st.cfg = null; desenha(); carregar(true); return; }
    if (ac === 'cfg') { st.cfgEd[b.dataset.k] = !st.cfgEd[b.dataset.k]; desenha(); return; }
    if (ac === 'cfg-salvar') { salvarCfg(); return; }
    if (ac === 'resumo-teste') {
      st.ocupado = 'resumo'; desenha();
      try { const j = await post('auto_resumo_teste'); st.ocupado = ''; avisar(live() ? (j.enviados ? 'Resumo enviado para ' + j.enviados + ' aparelho(s) ✓' : 'Resumo montado, mas nenhum aparelho com notificações ligadas (⚙ → Notificações).') : j.corpo); }
      catch (err) { st.ocupado = ''; st.erro = err.message; desenha(); }
      return;
    }
    if (ac === 'nova') { st.escolhendo = true; desenha(); return; }
    if (ac === 'nova-cancelar') { st.escolhendo = false; desenha(); return; }
    if (ac === 'modelo') { abrirEd(Object.assign({ id: '', ativa: true }, MODELOS[b.dataset.k].r)); return; }
    if (ac === 'editar') { const r = st.regras.find(x => x.id === id); if (r) abrirEd(r); return; }
    if (ac === 'ed-cancelar') { st.ed = null; st.erroEd = ''; desenha(); return; }
    if (ac === 'cond-add') { st.ed.condicoes.push({ metrica: 'vendas', op: '>=', valor: '' }); desenha(); return; }
    if (ac === 'cond-del') { st.ed.condicoes.splice(Number(b.dataset.i), 1); desenha(); return; }
    if (ac === 'ed-salvar') {
      const r = st.ed;
      if (r.modo === 'agir' && !window.confirm('Esta regra vai mexer sozinha na sua conta do Meta (' + (r.acao === 'pausar' ? 'pausar' : 'mudar orçamento') + '). Salvar assim?')) return;
      st.ocupado = 'ed'; st.erroEd = ''; desenha();
      try { await salvarRegra(Object.assign({}, r, { id: r.id || undefined }), true); st.ocupado = ''; st.ed = null; avisar('Regra salva ✓'); carregarHist(); }
      catch (err) { st.ocupado = ''; st.erroEd = err.message; desenha(); }
      return;
    }
    if (ac === 'ligar') {
      const r = st.regras.find(x => x.id === id); if (!r) return;
      const novo = !r.ativa; r.ativa = novo; desenha();
      if (!(await salvarRegra(Object.assign({}, r, { ativa: novo })))) { r.ativa = !novo; desenha(); } else { avisar('Regra ' + (novo ? 'ligada' : 'desligada') + ' ✓'); }
      return;
    }
    if (ac === 'excluir') {
      const r = st.regras.find(x => x.id === id); if (!r || !window.confirm('Excluir a regra "' + r.nome + '"?')) return;
      try { const j = await post('auto_regra_excluir', { id }); st.regras = j.regras || []; delete st.testes[id]; avisar('Regra excluída'); carregarHist(); } catch (err) { st.erro = err.message; desenha(); }
      return;
    }
    if (ac === 'testar') {
      st.testes[id] = { carregando: true }; desenha();
      try { const j = await post('auto_simular', { id }); st.testes[id] = { eventos: j.eventos || [] }; } catch (err) { st.testes[id] = { erro: err.message }; }
      desenha();
    }
  });
  function aoMudar(e) {
    const t = e.target; if (!t || !t.dataset || !t.dataset.auf) return;
    const k = t.dataset.k, tipo = t.dataset.auf;
    if (tipo === 'cfg') { st.cfgEd[k] = k === 'resumo_hora' ? Number(t.value) : t.value; return; }
    if (!st.ed) return;
    if (tipo === 'cond') {
      const c = st.ed.condicoes[Number(t.dataset.i)]; c[k] = t.value;
      if (k !== 'valor' && e.type === 'change') { desenha(); return; }
    } else {
      st.ed[k] = k === 'intervalo_h' ? Number(t.value) : t.value;
      if (k === 'nivel' && st.ed.nivel === 'anuncio') st.ed.acao = 'pausar';
      if (k === 'acao' && st.ed.acao !== 'pausar' && !st.ed.pct) { st.ed.pct = '20'; }
      if (['nivel', 'acao', 'modo'].indexOf(k) >= 0 && e.type === 'change') { desenha(); return; }
    }
    const p = document.getElementById('auPrev'); if (p) p.textContent = descrever(st.ed);      // não redesenha campos de texto (no iPhone o teclado fecharia)
  }
  document.addEventListener('input', aoMudar);
  document.addEventListener('change', aoMudar);
  window.AUTO = { html, mount, _st: st, _descrever: descrever, _demoSimular: demoSimular };
})();
