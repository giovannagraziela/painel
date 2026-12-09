/* Globo 3D neon (estilo Utmify) para a aba Países — canvas 2D, projeção ortográfica, sem bibliotecas.
   Carregado só quando a aba Países abre (js/paises.js). Mapa: Natural Earth 1:110m (domínio público), em data/mundo.json.
   Leve para o iPhone: até 30 quadros/s, gira sozinho por 40 s e para (economiza bateria); pausa fora da tela/aba. */
(function () {
  'use strict';
  const D2R = Math.PI / 180;
  let MUNDO = null, carregando = null;
  function versao() { const s = document.querySelector('script[src*="js/globo.js"]'); const m = s && s.src.match(/[?&]v=([^&]+)/); return m ? '?v=' + m[1] : ''; }
  function carregarMundo() {
    if (MUNDO) return Promise.resolve(MUNDO);
    if (carregando) return carregando;
    carregando = fetch('data/mundo.json' + versao()).then(r => { if (!r.ok) throw new Error('mapa ' + r.status); return r.json(); }).then(j => {
      const p = {}; let maior = 0;
      Object.keys(j.p).forEach(k => {
        if (k === 'AQ') return;                                 // Antártida: só atrapalha a leitura
        p[k] = j.p[k].map(ring => { const a = new Float32Array(ring.length); for (let i = 0; i < ring.length; i++) a[i] = ring[i] / 10 * D2R; maior = Math.max(maior, a.length); return a; });
      });
      MUNDO = { p, c: j.c, maior };
      return MUNDO;
    }).catch(e => { carregando = null; throw e; });
    return carregando;
  }

  function montar(canvas, opt) {
    opt = opt || {};
    const ctx = canvas.getContext('2d');
    const reduz = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
    let W = 0, H = 0, R = 0, cx = 0, cy = 0, dpr = 1;
    let lam = (opt.centro ? opt.centro[0] : -42) * D2R, phi = (opt.centro ? opt.centro[1] : 8) * D2R;
    let vivo = true, raf = 0, tAnt = 0, tDesenho = 0, giraAte = performance.now() + 40000, alvo = null, arrasto = null;
    let valores = {}, rotulo = opt.rotulo || 'visitas', maxV = 1, buf = null;
    const nome = opt.nome || (iso => iso);
    const pat = (() => {                                        // textura de pontinhos dos países com visitas (como no vídeo)
      const c = document.createElement('canvas'); c.width = c.height = 4; const x = c.getContext('2d');
      x.fillStyle = 'rgba(210,255,235,.55)'; x.fillRect(1, 1, 1.2, 1.2); return ctx.createPattern(c, 'repeat');
    })();
    function setValores(v, rot) {
      valores = v || {}; if (rot) rotulo = rot;
      maxV = Math.max(1, ...Object.keys(valores).map(k => valores[k] || 0));
      giraAte = Math.max(giraAte, performance.now() + 8000); pedir();
    }
    function tamanho() {
      const r = canvas.getBoundingClientRect(); if (!r.width) return;
      dpr = Math.min(2, window.devicePixelRatio || 1); W = r.width; H = r.height;
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      R = Math.max(40, Math.min(W, H) / 2 - 16); cx = W / 2; cy = H / 2; desenhar();
    }
    // projeção ortográfica; ponto atrás do globo vai para a borda (recorte simples, bom o bastante no 1:110m)
    let sP0 = 0, cP0 = 1;
    function proj(l, p, out, i) {
      const cp = Math.cos(p), dl = l - lam, cd = Math.cos(dl);
      let x = cp * Math.sin(dl), y = cP0 * Math.sin(p) - sP0 * cp * cd;
      const z = sP0 * Math.sin(p) + cP0 * cp * cd;
      if (z < 0) { const n = Math.hypot(x, y) || 1; x /= n; y /= n; }
      out[i] = cx + R * x; out[i + 1] = cy - R * y; return z >= 0;
    }
    function anel(path, a) {
      let vis = false; const n = a.length;
      for (let i = 0; i < n; i += 2) if (proj(a[i], a[i + 1], buf, i)) vis = true;
      if (!vis) return;
      path.moveTo(buf[0], buf[1]); for (let i = 2; i < n; i += 2) path.lineTo(buf[i], buf[i + 1]); path.closePath();
    }
    function desenhar() {
      if (!W) return;
      sP0 = Math.sin(phi); cP0 = Math.cos(phi);
      ctx.clearRect(0, 0, W, H);
      // brilho em volta
      const halo = ctx.createRadialGradient(cx, cy, R * 0.85, cx, cy, R * 1.22);
      halo.addColorStop(0, 'rgba(46,230,160,.32)'); halo.addColorStop(1, 'rgba(46,230,160,0)');
      ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(cx, cy, R * 1.22, 0, 7); ctx.fill();
      // oceano
      const mar = ctx.createRadialGradient(cx - R * 0.35, cy - R * 0.4, R * 0.1, cx, cy, R);
      mar.addColorStop(0, '#0b2a22'); mar.addColorStop(1, '#03100c');
      ctx.fillStyle = mar; ctx.beginPath(); ctx.arc(cx, cy, R, 0, 7); ctx.fill();
      // grade (meridianos/paralelos)
      ctx.strokeStyle = 'rgba(46,230,160,.10)'; ctx.lineWidth = 0.6; ctx.beginPath();
      const seg = (l1, p1, l2, p2) => { const o = [0, 0, 0, 0]; if (proj(l1, p1, o, 0) && proj(l2, p2, o, 2)) { ctx.moveTo(o[0], o[1]); ctx.lineTo(o[2], o[3]); } };
      for (let lo = -180; lo < 180; lo += 20) for (let la = -80; la < 80; la += 5) seg(lo * D2R, la * D2R, lo * D2R, (la + 5) * D2R);
      for (let la = -60; la <= 60; la += 20) for (let lo = -180; lo < 180; lo += 5) seg(lo * D2R, la * D2R, (lo + 5) * D2R, la * D2R);
      ctx.stroke();
      if (MUNDO) {
        if (!buf || buf.length < MUNDO.maior) buf = new Float32Array(MUNDO.maior);
        const base = new Path2D(), faixas = [new Path2D(), new Path2D(), new Path2D(), new Path2D()], todos = new Path2D(); let temAlgum = false;
        Object.keys(MUNDO.p).forEach(k => {
          const v = valores[k] || 0, alvoP = v > 0 ? faixas[Math.min(3, Math.floor(Math.sqrt(v / maxV) * 4))] : base;
          MUNDO.p[k].forEach(a => { anel(alvoP, a); if (v > 0) { anel(todos, a); temAlgum = true; } });
        });
        ctx.fillStyle = 'rgba(30,80,62,.55)'; ctx.fill(base);
        ['rgba(46,230,160,.38)', 'rgba(46,230,160,.55)', 'rgba(57,255,176,.72)', 'rgba(110,255,200,.9)'].forEach((cor, i) => { ctx.fillStyle = cor; ctx.fill(faixas[i]); });
        if (temAlgum) { ctx.fillStyle = pat; ctx.fill(todos); }
        ctx.strokeStyle = 'rgba(170,255,220,.42)'; ctx.lineWidth = 0.55; ctx.stroke(base);
        ctx.strokeStyle = 'rgba(220,255,240,.85)'; ctx.lineWidth = 0.8; faixas.forEach(f => ctx.stroke(f));
      }
      // borda neon
      ctx.save(); ctx.shadowColor = '#2ee6a0'; ctx.shadowBlur = 16; ctx.strokeStyle = 'rgba(80,255,190,.9)'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(cx, cy, R, 0, 7); ctx.stroke(); ctx.restore();
      if (MUNDO) rotulos();
    }
    function rotulos() {
      const lista = Object.keys(valores).filter(k => valores[k] > 0 && MUNDO.c[k]).sort((a, b) => valores[b] - valores[a]).slice(0, 10);
      const feitos = [], o = [0, 0];
      ctx.font = '600 10.5px ui-monospace,SFMono-Regular,Menlo,monospace'; ctx.textBaseline = 'top';
      lista.forEach(k => {
        const c = MUNDO.c[k], l = c[0] * D2R, p = c[1] * D2R;
        const z = sP0 * Math.sin(p) + cP0 * Math.cos(p) * Math.cos(l - lam); if (z < 0.25) return;
        proj(l, p, o, 0);
        const t1 = nome(k), t2 = valores[k].toLocaleString('pt-BR') + ' ' + (valores[k] === 1 ? rotulo.replace(/s$/, '') : rotulo);
        const w = Math.max(ctx.measureText(t1).width, ctx.measureText(t2).width) + 12, h = 30;
        let x = o[0] + 8, y = o[1] - h - 6; if (x + w > W - 4) x = o[0] - w - 8; if (y < 4) y = o[1] + 8;
        if (feitos.some(r => x < r[0] + r[2] && x + w > r[0] && y < r[1] + r[3] && y + h > r[1])) return;
        feitos.push([x, y, w, h]);
        ctx.globalAlpha = Math.min(1, (z - 0.25) * 4);
        ctx.fillStyle = '#6dffc8'; ctx.beginPath(); ctx.arc(o[0], o[1], 2.2, 0, 7); ctx.fill();
        ctx.fillStyle = 'rgba(4,16,12,.88)'; ctx.strokeStyle = 'rgba(46,230,160,.85)'; ctx.lineWidth = 1;
        ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x, y, w, h, 5); else ctx.rect(x, y, w, h); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#e9fff6'; ctx.fillText(t1, x + 6, y + 4); ctx.fillStyle = '#6dffc8'; ctx.fillText(t2, x + 6, y + 16);
        ctx.globalAlpha = 1;
      });
    }
    function quadro(t) {
      raf = 0; if (!vivo) return;
      if (!canvas.isConnected) return destruir();
      const dt = tAnt ? Math.min(100, t - tAnt) : 16; tAnt = t;
      let mexeu = false;
      if (alvo) {
        const dl = ((alvo[0] - lam + Math.PI * 3) % (Math.PI * 2)) - Math.PI, dp = alvo[1] - phi;
        lam += dl * 0.12; phi += dp * 0.12; mexeu = true;
        if (Math.abs(dl) < 0.002 && Math.abs(dp) < 0.002) alvo = null;
      } else if (!arrasto && !reduz && t < giraAte) { lam += 0.00012 * dt * 0.6; mexeu = true; }
      if (mexeu && t - tDesenho >= 33) { tDesenho = t; desenhar(); }
      if (mexeu || arrasto) pedir();
    }
    function pedir() { if (!raf && vivo) raf = requestAnimationFrame(quadro); if (!mexendo()) desenhar(); }
    const mexendo = () => !!(alvo || arrasto || (!reduz && performance.now() < giraAte));
    // arrastar para girar (no celular, arrastar na vertical rola a página)
    function down(e) { arrasto = { x: e.clientX, y: e.clientY, l: lam, p: phi, tipo: e.pointerType }; alvo = null; try { canvas.setPointerCapture(e.pointerId); } catch (x) {} pedir(); }
    function move(e) {
      if (!arrasto) return;
      lam = arrasto.l - (e.clientX - arrasto.x) / R;
      if (arrasto.tipo !== 'touch') phi = Math.max(-1.3, Math.min(1.3, arrasto.p + (e.clientY - arrasto.y) / R));
      const t = performance.now(); if (t - tDesenho >= 33) { tDesenho = t; desenhar(); }
    }
    function up() { if (arrasto) { arrasto = null; giraAte = performance.now() + 20000; pedir(); } }
    canvas.addEventListener('pointerdown', down); canvas.addEventListener('pointermove', move);
    canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
    const ro = window.ResizeObserver ? new ResizeObserver(tamanho) : null; if (ro) ro.observe(canvas); else window.addEventListener('resize', tamanho);
    function visib() { if (!document.hidden) { tAnt = 0; pedir(); } }
    document.addEventListener('visibilitychange', visib);
    function destruir() {
      vivo = false; if (raf) cancelAnimationFrame(raf); raf = 0;
      if (ro) ro.disconnect(); else window.removeEventListener('resize', tamanho);
      document.removeEventListener('visibilitychange', visib);
      canvas.removeEventListener('pointerdown', down); canvas.removeEventListener('pointermove', move);
      canvas.removeEventListener('pointerup', up); canvas.removeEventListener('pointercancel', up);
    }
    function focar(iso) { const c = MUNDO && MUNDO.c[String(iso || '').toUpperCase()]; if (!c) return false; alvo = [c[0] * D2R, Math.max(-1.1, Math.min(1.1, c[1] * D2R))]; pedir(); return true; }
    setValores(opt.valores, opt.rotulo); tamanho();
    const pronto = carregarMundo().then(() => { if (vivo) { tamanho(); if (opt.foco) focar(opt.foco); pedir(); } return true; });
    return { setValores, focar, destruir, pronto, _desenhar: () => desenhar(), _estado: () => ({ lam: lam / D2R, phi: phi / D2R, vivo, girando: mexendo(), W, H, R }) };
  }
  window.GLOBO = { montar, carregarMundo };
})();
