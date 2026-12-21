# Coleta semanal no Reportei (procedimento validado)

Semana oficial: **domingo a sábado**. `CUR` = semana do report, `PREV` = semana anterior,
`DAILY` = 14 dias (início de PREV até o fim de CUR). As datas vêm no pedido de cada coleta.

Saída: um JSON por cliente em `reports-semanais/<pasta-da-semana>/data/<slug>.json`, no formato de
`reports-semanais/2026-11-16_22/data/ego-odontologia.json` (plataformas "other": ver
`trait-odontologia.json`; Google Ads com série diária: ver `cemed.json`).
Números como número JSON (strings convertidas, "" → 0). Plataforma que o cliente não tem → `[]`.

Ferramentas: `mcp__Reportei__*` (se não estiverem carregadas: ToolSearch "+Reportei", max_results 60).
**Somente leitura**: nunca chamar create_/update_/delete_/toggle_. Em todas as chamadas, `id` = `reference_key`.
Chamadas do MCP às vezes estouram 60 s: repetir uma vez antes de registrar erro.

## 1. Visão geral do projeto
`compare_periods(projectId, startDate=CUR0, endDate=CUR1, comparisonStartDate=PREV0, comparisonEndDate=PREV1)`
- Instagram: `reach` = `ig:reach`, `views` = `ig:views` (NUNCA ig:total_reach / ig:paid_reach: são janelas de 30 dias).
- Página do Facebook: `page_reach` = `fb:page_reach`, `media_views` = `fb:page_media_views`, `posts` = `fb:page_posts_count`.
  Com mais de uma página no projeto, o compare_periods soma as páginas: buscar cada página separadamente
  (list_metrics slug "facebook" + get_metrics_data) para ter uma entrada por página.
- Outras plataformas (google_my_business, youtube, chatgpt_ads…) → `other`:
  `{"platform": slug, "account_name": ..., "metrics": [{"label_pt": "...", "cur": n, "prev": n}]}` com 3 a 6
  métricas relevantes (GMB: visualizações do perfil, visualizações via pesquisa, rotas, ligações, cliques no site,
  novas avaliações; YouTube: visualizações, tempo assistido (min), inscritos ganhos; anúncios: rótulos de dinheiro
  devem conter "Investimento" ou "Custo"). Se o compare_periods não trouxer, usar list_metrics(slug, search=...) +
  get_metrics_data com comparação.

## 2. Meta Ads (cada conta de anúncios)
`get_metrics_data(integrationId, start=CUR0, end=CUR1, comparisonStart=PREV0, comparisonEnd=PREV1, metrics=`
```json
[{"id":"fb_ads:spend","reference_key":"fb_ads:spend","component":"number_v1","metrics":["spend"],"type":["spend","ads-cost_per_conversion"]},
 {"id":"fb_ads:reach","reference_key":"fb_ads:reach","component":"number_v1","metrics":["reach"]},
 {"id":"fb_ads:impressions","reference_key":"fb_ads:impressions","component":"number_v1","metrics":["impressions"]},
 {"id":"fb_ads:inline_link_clicks","reference_key":"fb_ads:inline_link_clicks","component":"number_v1","metrics":["inline_link_clicks"]},
 {"id":"fb_ads:actions_onsite_conversion.messaging_conversation_started_7d","reference_key":"fb_ads:actions_onsite_conversion.messaging_conversation_started_7d","component":"number_v1","metrics":["actions:onsite_conversion.messaging_conversation_started_7d"]},
 {"id":"fb_ads:actions_lead","reference_key":"fb_ads:actions_lead","component":"number_v1","metrics":["actions:lead"]}]
```
→ `cur` = "values", `prev` = "comparison.values".

Diário: `get_custom_table_data(integrationId, start=DAILY0, end=DAILY1, referenceKey="fb_ads:insights_by_campaign",
metrics=["spend","actions:onsite_conversion.messaging_conversation_started_7d","actions:lead","inline_link_clicks"],
dimensions=["date_start"], limit=20)` → `daily`: `[data, investimento, conversas, leads, cliques]`, 14 linhas
(dias faltantes = zeros).

Campanhas (só CUR): `get_custom_table_data(..., start=CUR0, end=CUR1, referenceKey="fb_ads:insights_by_campaign",
metrics=["spend","actions:onsite_conversion.messaging_conversation_started_7d","actions:lead","inline_link_clicks","impressions"],
dimensions=["campaign"], sort=["-spend"], limit=8)` → `campaigns`: `[nome, investimento, conversas, leads, cliques, impressões]`,
ordenadas por investimento (ordenar à mão se precisar).

Conferência: soma do investimento diário de CUR ≈ `cur.spend` (anotar em `notes` se não bater).
Conta sem investimento nas duas semanas: incluir zerada, pular diário/campanhas, anotar em `notes`.
Se conversas e leads forem 0 com investimento > 0: verificar o resultado das campanhas
(get_custom_table_data com metrics ["results","cost_per_results","spend"] por campanha) e anotar em `notes`.

## 3. Google Ads
`get_metrics_data` com comparação, metrics=
```json
[{"id":"gads:cost_micros","reference_key":"gads:cost_micros","component":"number_v1","metrics":["metrics.cost_micros"],"type":["spend","ads-cost_per_conversion"]},
 {"id":"gads:clicks","reference_key":"gads:clicks","component":"number_v1","metrics":["metrics.clicks"]},
 {"id":"gads:impressions","reference_key":"gads:impressions","component":"number_v1","metrics":["metrics.impressions"]},
 {"id":"gads:conversions","reference_key":"gads:conversions","component":"number_v1","metrics":["metrics.conversions"]}]
```
→ `cost` (já em R$), `clicks`, `impressions`, `conversions`.
Se houver custo em alguma das semanas, buscar o diário (start=DAILY0, end=DAILY1):
```json
[{"id":"gads:conversion_conversion_rate_per_day","reference_key":"gads:conversion_conversion_rate_per_day","component":"chart_v1","metrics":["metrics.conversions","metrics.conversions_from_interactions_rate"],"dimensions":["date"]},
 {"id":"gads:clicks_ctr_per_day","reference_key":"gads:clicks_ctr_per_day","component":"chart_v1","metrics":["metrics.clicks","metrics.ctr"],"dimensions":["date"]}]
```
→ `daily`: `[data, cliques, conversões]` nos 14 dias (faltantes = 0) e `"daily_columns": ["date","clicks","conversions"]`.

## 4. Instagram (integrações ativas)
`get_metrics_data(integrationId, start=CUR0, end=CUR1, metrics=`
```json
[{"id":"ig:reels_datatable","reference_key":"ig:reels_datatable","component":"datatable_v1","metrics":["reach","views","total_interactions","post_interactions_rate","likes","saved","comments","shares","created_at"],"dimensions":["reels"],"sort":["-reach"],"custom":{"sendByWebhook":true}},
 {"id":"ig:media_datatable","reference_key":"ig:media_datatable","component":"datatable_v1","metrics":["reach","views","total_interactions","post_interactions_rate","likes","saved","comments","shares","created_at"],"dimensions":["media"],"sort":["-reach"],"custom":{"sendByWebhook":true}},
 {"id":"ig:new_followers_count","reference_key":"ig:new_followers_count","component":"number_v1","metrics":["new_followers"],"type":"new_followers"},
 {"id":"ig:current_followers_count","reference_key":"ig:current_followers_count","component":"number_v1","metrics":["current_followers"]}]
```
Linhas das tabelas: `[mídia, alcance, views, interações, taxa_eng, curtidas, salvos, comentários, compartilhamentos, criado_em]`.
Guardar cada item como `{"title","date","reach","views","interactions","eng_rate","likes","comments","shares","saved","url"}`;
`title` = título curto em português (até ~70 caracteres) da primeira frase da legenda, sem emojis/hashtags; sem URL de imagem.
Reels em `reels`; posts de feed/carrossel em `posts` (sem repetir reels). `followers_delta` nulo → `null`.
Se `ig:media_datatable` falhar: list_metrics(slug "instagram_business", search "featured posts") e repetir.

Métricas extras com comparação (mesma chamada com comparisonStart/comparisonEnd):
```json
[{"id":"ig:profile_views","reference_key":"ig:profile_views","component":"number_v1","metrics":["profile_views"]},
 {"id":"ig:reels_count","reference_key":"ig:reels_count","component":"number_v1","metrics":["count"],"dimensions":["media","reels"]},
 {"id":"ig:new_followers_count","reference_key":"ig:new_followers_count","component":"number_v1","metrics":["new_followers"],"type":"new_followers"}]
```
→ guardar no item do Instagram como `"extra": [{"label_pt": "Visitas ao perfil", "cur": n, "prev": n},
{"label_pt": "Novos seguidores", "cur": n, "prev": n}, {"label_pt": "Reels publicados", "cur": n, "prev": n}]`
(omitir a métrica que não vier com os dois valores).

## 5. Pixel de reservas (All Star Concept)
O report da All Star é só de social (Instagram) **mais** as evidências do Pixel de reservas; não mostrar
investimento nem métricas de anúncio. Conta Meta "CTA ALL STAR" (integração 3876438):
`get_custom_table_data(3876438, start=DAILY0, end=DAILY1, referenceKey="fb_ads:insights_by_campaign",
metrics=["actions:schedule_website","actions:landing_page_view","actions:offsite_conversion.fb_pixel_lead","inline_link_clicks","spend"],
dimensions=["date_start"], limit=20)` → no JSON do cliente:
`"pixel": {"account_name": ..., "cur": {"bookings", "lp_views", "leads"}, "prev": {...}, "daily": [[data, reservas, visitas, leads], ...]}`
(somas por semana a partir do diário; conferir com `fb_ads:actions_by_type` → "schedule website").
Na narrativa: `"hide_data": ["meta_ads","google_ads","other","facebook_page"]` e `"chart": {"source": "pixel", "metric": "bookings"}`.

## 6. Google Ads completo (Instituto Sanrire)
O report do Sanrire é focado em Google (análise completa da semana + resumo do mês) e traz a Meta só como visão geral.
Conta Google Ads "Dra. Ingrid Aquino" (3672498). Além dos itens 1 a 3, coletar e gravar em `"google_detail"` no JSON:
- `campaigns_cur` e `campaigns_prev`: `get_custom_table_data(3672498, start, end, referenceKey="gads:top_campaigns",
  metrics=["campaign.advertising_channel_type","metrics.cost_micros","metrics.clicks","metrics.impressions","metrics.conversions"],
  dimensions=["campaign"], sort=["-metrics.cost_micros"], limit=12)` para CUR e para PREV →
  `[nome, tipo, investimento, cliques, impressões, conversões]`.
- `actions_cur`, `actions_prev`, `actions_month`, `actions_month_prev`: `referenceKey="gads:custom_conversion_actions"`,
  metrics=["metrics.all_conversions","metrics.conversions"], dimensions=["conversion_action_name"]` para CUR, PREV,
  mês até o fim de CUR (dia 1 a CUR1) e mesmos dias do mês anterior → `[ação, todas, conversões]`
  (ações "[Whats] …" = contato pelo WhatsApp; "Vis. Pág. …" = visita à página).
- `keywords_cur`: `referenceKey="gads:summary_per_keywords"`, metrics clicks, cost_micros, impressions, conversions,
  dimensions ["keyword_view"], sort ["-metrics.cost_micros"], limit 8 → `[palavra, cliques, investimento, impressões, conversões]`.
- `devices_cur`: `referenceKey="gads:top_campaigns"`, metrics cost_micros, clicks, conversions, dimensions ["device"]
  → `[dispositivo, investimento, cliques, conversões]`.
- `month`: get_metrics_data (cost, clicks, impressions, conversions) do dia 1 do mês a CUR1, com comparação nos mesmos
  dias do mês anterior → `{"cur_period", "prev_period", "cur": {...}, "prev": {...}}`.
Conferir: soma das campanhas = totais da semana; soma das ações (coluna conversões) = conversões totais.

## Integrações inativas
Tentar buscar mesmo assim (somente leitura). Se não vier dado, registrar em `errors`, p. ex.
"Instagram <nome> desconectado no Reportei (integração inativa)", e deixar a plataforma vazia.

## Validação e retorno
`python3 -c "import json;json.load(open(PATH))"` em cada arquivo. Não imprimir payloads grandes.
Resposta final por cliente (3 a 5 linhas): caminho do arquivo, plataformas com dados, números principais
(CUR × PREV), erros/observações. Sem inventar números.
