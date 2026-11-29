# Report semanal · Grupo Opera

Report semanal de todas as marcas do Grupo Opera, gerado direto em PDF a partir dos dados do Reportei.

## Estrutura

| Caminho | O que é |
| --- | --- |
| `grupo_opera.json` | **Grupo salvo**: as 9 marcas, o ID de cada projeto no Reportei, as contas conectadas (Meta Ads, Google Ads, Instagram, Facebook, YouTube, Google Meu Negócio) e as métricas padrão de cada canal. É a lista fixa que o report consulta toda semana. |
| `dados/<inicio>_a_<fim>.json` | Números da semana e da semana anterior, por marca, no formato `[atual, anterior]`. Também guarda os textos de leitura, os pontos de atenção e os próximos passos. Um arquivo por semana, para manter o histórico. |
| `gerar_report.js` | Lê o grupo salvo e o arquivo da semana e gera o PDF. |
| `pdf/` | PDFs gerados. |

## Como gerar

```bash
node gerar_report.js
```

Sem argumento, o script usa o arquivo mais recente em `dados/`. Para gerar uma semana específica:

```bash
node gerar_report.js dados/2026-11-22_a_2026-11-28.json
```

Requer Node 18+ e Playwright com Chromium. As fontes (Poppins, Inter, Sora) são carregadas do Google Fonts.

## Rotina semanal

1. Copiar o último arquivo de `dados/` com o nome da nova semana (domingo a sábado).
2. Atualizar os números de cada marca no Reportei, usando as contas listadas em `grupo_opera.json`.
3. Reescrever `leitura`, `atencao` e `resumo` com base nos novos números.
4. Rodar `node gerar_report.js`.

Ao entrar uma marca nova ou conectar uma conta, atualizar só o `grupo_opera.json`. O PDF passa a incluir a marca automaticamente.

## Campos do arquivo da semana

- Cada métrica é `[semana atual, semana anterior]`; `null` = sem dado.
- `leitura`: texto curto da marca. `atencao`: alertas (fundo laranja).
- `obs` numa conta de anúncios: status da conta (ex.: "Sem veiculação desde 02/11"). Aparece no card quando a conta não rodou, ou na linha "Notas" quando é uma conta secundária.
- `nota` numa conta de anúncios e `obs` em `instagram`, `facebook`, `youtube`: contexto que aparece na linha "Notas" da marca.
- Instagram com integração inativa: deixe `alcance`, `visualizacoes` e `visitas_perfil` como `null`; o card mostra só seguidores.
- `resumo`: capa (`manchete`, `subtitulo`, `destaque`), texto do panorama (`panorama`, `nota_panorama`) e `proximos`.

## Checklist antes de enviar

Itens que a auditoria da semana de 22 a 28/11 mostrou que fazem diferença:

1. Puxar cada conta pelo ID da integração (`get_metrics_data`). O `compare_periods` por projeto lê só uma conta quando há duas do mesmo tipo (aconteceu na Luisa).
2. Conferir se a semana atual está completa em cada canal. O YouTube costuma chegar com 2 dias de atraso; nesse caso, comparar os mesmos dias.
3. O alcance do Instagram inclui anúncios. Em perfis com campanha rodando, dizer isso na nota e não tratar a alta como orgânica.
4. Custo por conversa usa o investimento total da conta. Se houver campanha que não é de mensagem (tráfego, seguidores), registrar na `nota` o custo só das campanhas de mensagem.
5. Para quedas grandes, abrir a tabela por campanha e citar a campanha que puxou a variação.
6. Contas paradas: buscar a data do último gasto (`spend_by_date` ou custo diário) e escrever "sem veiculação desde dd/mm".
7. Conferir o que conta como conversão no Google Ads (`gads:custom_conversion_actions`), porque varia entre as contas.
8. Toda afirmação de ranking ("menor custo do grupo") ou de causa precisa de número que a sustente.

## Como ler as métricas

- **Conversas**: conversas por mensagem (WhatsApp, Direct, Messenger) iniciadas a partir dos anúncios Meta (janela de 7 dias).
- **Conversões Google**: ações configuradas como conversão na conta do Google Ads.
- **Contatos**: conversas Meta + conversões Google.
- **CPM**: investimento ÷ impressões × 1.000.
- Setas verdes indicam melhora e vermelhas, piora. Em custos, cair é melhora. Variação de investimento aparece sem cor. Quando a semana anterior tem menos de 10 em uma contagem, o report mostra a diferença absoluta (+21) em vez do percentual.
