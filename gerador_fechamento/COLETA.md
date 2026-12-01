# Coleta de dados — Fechamento mensal Novembro/2026 (Grupo Opera)

Você está coletando dados de marketing no Reportei (MCP tools `mcp__Reportei__*`; carregue-as com
ToolSearch, ex. `select:mcp__Reportei__get_metrics_data,mcp__Reportei__list_metrics,...`) para um
relatório PDF de fechamento mensal MUITO detalhado por cliente. Você NÃO escreve o PDF: só coleta e grava JSON.

Períodos: **nov = 2026-11-01 a 2026-11-30**, **oct = 2026-10-01 a 2026-10-31** (comparação).
Black Friday 2026 = sexta 27/11. "Janela BF" = 2026-11-20 a 2026-11-30.

## Ferramentas úteis (já testadas)
- `get_performance_summary(projectId, startDate, endDate)` — KPIs de todas as integrações, com trend diário (30 valores) em alguns (ig:reach, fb:page_reach...). Bom ponto de partida.
- `compare_periods(projectId, nov, oct)` — deltas entre os períodos.
- `get_campaign_summary`, `get_top_content(limit)`, `get_audience_insights`.
- `list_metrics(integrationSlug, search="...")` — SEMPRE use `search` curto (ex. "spend", "clicks", "followers", "keyword"); busca ampla pode dar timeout de 60s → tente de novo com termo mais estreito.
- `get_metrics_data(integrationId, start, end, metrics=[...])` — passe os objetos de list_metrics como vieram. list_metrics NÃO retorna `id`: invente um id único curto (ex. "camp"). Datatables não trazem comparação — rode de novo com o período de outubro.
  Exemplo testado (Meta Ads, campanhas):
  `{"id":"camp","reference_key":"fb_ads:insights_by_campaign","component":"datatable_v1","metrics":["results","cost_per_results","spend","reach","impressions","ctr","cpc","cpm","frequency"],"dimensions":[{"field":"campaign"}],"sort":["-results"]}`
  → linhas `[nome, {value, title(tipo de resultado)}, {value custo/resultado}, spend, reach, impressions, ctr, cpc, cpm, frequency]`.
  Conversas Meta: `fb_ads:actions_onsite_conversion.messaging_conversation_started_7d` e custo `fb_ads:spend-actions_onsite_conversion.messaging_conversation_started_7d` (number_v1).
- Valores vêm às vezes como string ("1494.23") — grave como número. Se uma integração der `expired_token`/`no_data_in_period`/inativa, registre em `warnings` e siga.

## O que coletar (para cada integração que o cliente tiver; nov E oct)
- **Meta Ads** (some contas do mesmo cliente no total, mas mantenha campanhas com o nome da conta): investimento, alcance, impressões, cliques (todos e no link), CTR, CPC, CPM, frequência, conversas iniciadas + custo por conversa, leads + custo por lead (se houver), resultados totais. Tabela de campanhas nov e oct. Tabela de campanhas da janela BF (20–30/11). Série diária de nov de investimento e conversas/resultados, se houver métrica chart. Top anúncios/criativos de nov se houver métrica (busque "ad" / "creative").
- **Google Ads**: custo, cliques, impressões, CTR, CPC médio, conversões, custo/conversão, valor de conversão; campanhas nov e oct; top 10 palavras-chave e/ou termos de pesquisa de nov; série diária se houver.
- **Instagram**: seguidores (total no fim do período e ganhos), alcance, visualizações, visitas ao perfil, cliques no site/link, interações, curtidas, comentários, compartilhamentos, salvamentos, nº de posts/reels/stories, alcance orgânico vs pago; alcance diário de nov (30 valores); top 8 posts de nov (data, tipo, legenda resumida até 160 caracteres, views, alcance, curtidas, comentários, compartilhamentos, salvamentos, interações, taxa de engajamento, permalink); público (gênero, idade, top cidades) se disponível.
- **Facebook (página)**: alcance, visualizações, seguidores, novos seguidores, nº de posts, mensagens novas, engajamento; alcance diário de nov.
- **Google Meu Negócio**: visualizações na busca e no Maps, ligações, cliques no site, rotas, conversas, avaliações (nota/qtd), termos de busca.
- **YouTube**: inscritos (total/ganhos), visualizações, tempo assistido, likes, comentários, vídeos publicados, top vídeos.
- **ChatGPT Ads**: o que estiver disponível (gasto, impressões, cliques, conversões, campanhas).

## Black Friday — investigue com cuidado
Marque `did_black_friday=true` se houver evidência como: campanha (Meta/Google/ChatGPT) com nome contendo black, bf, blackfriday, black week, blackweek, cyber, esquenta, promo/promoção/oferta/desconto rodando no fim de novembro; OU post/reel/story com legenda citando Black Friday/Black Week/promoção/desconto/condição especial no fim de nov. Liste cada evidência em texto, com a força (`"forte"` = cita black/BF explicitamente; `"provavel"` = promo/oferta no período BF). Para as campanhas BF, traga métricas completas. Calcule também a "janela BF" (20–30/11) vs o resto do mês (01–19/11) em média diária para Meta (investimento, conversas/resultados) e alcance IG, quando possível.

## Saída
Grave UM arquivo JSON por cliente em `gerador_fechamento/meses/<AAAA-MM>/dados/<slug>.json` (use Write ou python). Estrutura (omita blocos que o cliente não tem; use null para valores indisponíveis — NUNCA invente números):
```json
{
  "client": "", "project_id": 0, "slug": "",
  "integrations": [{"id":0,"slug":"","name":"","status":"","data_ok":true,"note":""}],
  "meta_ads": {"accounts":[{"id":0,"name":""}],
    "nov": {"spend":0,"reach":0,"impressions":0,"clicks":0,"link_clicks":0,"ctr":0,"cpc":0,"cpm":0,"frequency":0,"conversations":0,"cost_per_conversation":0,"leads":null,"cost_per_lead":null,"results":0},
    "oct": {"...":"mesmas chaves"},
    "daily_nov": {"spend":[],"conversations":[]},
    "campaigns_nov": [{"account":"","name":"","result_type":"","results":0,"cost_per_result":0,"spend":0,"reach":0,"impressions":0,"ctr":0,"cpc":0,"cpm":0,"frequency":0}],
    "campaigns_oct": [], "campaigns_bf_window": [], "top_ads_nov": []},
  "google_ads": {"accounts":[], "nov": {"spend":0,"clicks":0,"impressions":0,"ctr":0,"cpc":0,"conversions":0,"cost_per_conversion":0,"conversion_value":0}, "oct": {}, "campaigns_nov": [{"name":"","spend":0,"clicks":0,"impressions":0,"ctr":0,"cpc":0,"conversions":0,"cost_per_conversion":0}], "campaigns_oct": [], "keywords_nov": [{"keyword":"","clicks":0,"impressions":0,"cost":0,"conversions":0}], "daily_nov": {}},
  "instagram": {"handle":"", "nov": {"followers_total":0,"followers_gained":0,"reach":0,"views":0,"profile_visits":0,"website_clicks":0,"interactions":0,"likes":0,"comments":0,"shares":0,"saves":0,"posts_count":0,"reels_count":0,"stories_count":0,"organic_reach":0,"paid_reach":0}, "oct": {}, "daily_reach_nov": [], "top_posts_nov": [{"date":"","type":"","caption":"","views":0,"reach":0,"likes":0,"comments":0,"shares":0,"saves":0,"interactions":0,"engagement_rate":0,"permalink":""}], "audience": {"gender":{},"age":{},"top_cities":[]}},
  "facebook": [{"page":"", "nov": {"page_reach":0,"views":0,"followers_total":0,"new_followers":0,"posts_count":0,"messages_new":0,"engagement":0}, "oct": {}, "daily_reach_nov": []}],
  "google_my_business": {"nov": {}, "oct": {}, "reviews": {}, "search_keywords_nov": []},
  "youtube": {"nov": {}, "oct": {}, "top_videos_nov": []},
  "chatgpt_ads": {"nov": {}, "oct": {}, "campaigns_nov": []},
  "black_friday": {"did_black_friday": false, "evidence": [{"text":"","strength":"forte|provavel"}], "campaigns": [{"platform":"","name":"","spend":0,"results":0,"result_type":"","cost_per_result":0,"reach":0,"impressions":0,"ctr":0,"cpc":0}], "posts": [{"platform":"","date":"","type":"","caption":"","views":0,"reach":0,"interactions":0}], "window": {"bf_days":"20-30/11","rest_days":"01-19/11","meta_spend_per_day_bf":null,"meta_spend_per_day_rest":null,"meta_results_per_day_bf":null,"meta_results_per_day_rest":null,"ig_reach_per_day_bf":null,"ig_reach_per_day_rest":null}},
  "warnings": []
}
```
Use chaves extras se encontrar dados relevantes que não cabem (ex. `"extras": {...}`), mas mantenha as chaves acima.
Moeda BRL. Taxas (CTR, engajamento) em porcentagem (ex. 2.08 = 2,08%).

Ao final, responda em no máximo 15 linhas: arquivo(s) gravado(s), principais números de nov vs out, conclusão sobre Black Friday (com as evidências) e lacunas de dados.
