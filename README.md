# Painel web — Rastreador Hotmart + Meta Ads

Site estático (HTML + CSS + JavaScript puro, Chart.js incluído em `vendor/`). Não precisa de build nem de servidor.

- `index.html` — página única (hash routing: `#/visao`, `#/campanhas`, `#/conjuntos`, `#/anuncios`, `#/vendas`, `#/horarios`, `#/ia`)
- `js/calc.js` — cálculos (mesma lógica do painel da planilha: ROAS = receita ÷ gasto, CPA = gasto ÷ vendas, lucro = receita − gasto (receita = o que a produtora recebe), ROI = lucro ÷ gasto)
- `js/contas.js` — tela **Contas Meta e pixels** (conexões com token, Buscar contas/pixels, regras de pixel; tokens só por POST e nunca voltam)
- `js/ia.js` — aba **Análise IA** (cartões, feedback, regras, Copiar para IA); `data/demo-ia.json` — análise de exemplo (gerada por `testes/gerar-demo-ia.js` com o mesmo código do Code.gs)
- `js/app.js` — interface, filtros, tabelas, gráficos, modo demo/ao vivo
- `data/demo.json` — dados de exemplo (gerados por `testes/gerar-site-demo.js`)
- `config.js` — `endpoint` opcional e intervalo de atualização. **Nunca coloque a DASHBOARD_KEY aqui.**

## Modo ao vivo
O site pede ao Apps Script: `GET <URL /exec>?action=dashboard&days=90&key=<DASHBOARD_KEY>` e recebe JSON com `vendas[]` e `gasto[]` (sem dados pessoais). A chave só é conferida no servidor (Propriedade do script `DASHBOARD_KEY`) e fica guardada no `localStorage` do seu navegador.

## Rodar localmente
`cd site && python3 -m http.server 8000` e abra http://localhost:8000

## App no iPhone (PWA) e notificações
- `manifest.webmanifest`, `icons/` (ícones 180/192/512 + maskable + telas de abertura do iPhone), `sw.js` (cache offline + push) e `js/pwa.js`.
- `sw.js` tem uma `VERSION`: **sempre que mudar qualquer arquivo do site, rode `node testes/bump-sw.js`** (na raiz do projeto) para o app instalado baixar a versão nova.
- Notificações: `push-relay/worker.js` (Cloudflare Worker grátis) + `chaves.html` (gera as chaves VAPID no navegador). Passo a passo no guia (seção D).
