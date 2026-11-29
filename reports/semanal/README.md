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

## Como ler as métricas

- **Conversas**: conversas por mensagem (WhatsApp, Direct, Messenger) iniciadas a partir dos anúncios Meta (janela de 7 dias).
- **Conversões Google**: ações configuradas como conversão na conta do Google Ads.
- **Contatos**: conversas Meta + conversões Google.
- **CPM**: investimento ÷ impressões × 1.000.
- Setas verdes indicam melhora e vermelhas, piora. Em custos, cair é melhora. Variação de investimento aparece sem cor. Quando a semana anterior tem menos de 10 em uma contagem, o report mostra a diferença absoluta (+21) em vez do percentual.
