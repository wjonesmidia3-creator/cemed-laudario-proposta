# Análise Black Friday 2026 · Fiorini e EGO

Análise separada das duas marcas com ação promocional em novembro:

- **Fiorini Odonto:** campanha `GO_BLACKFRIDAY_NOVEMBRO` (Meta Ads), no ar desde 03/11.
- **EGO Odontologia:** "Sorria para 2027", dia especial de avaliações em **25/11**. As campanhas do evento são `GO_CAMPANHA_SORRISSO2027_ClicktoWpp` (desde 13/11) e `GO_25/11_WPP_PROMO` (17 a 25/11). A EGO não teve campanha paga com o nome Black Friday.

Período analisado: **25 a 29/11/2026** (quarta a domingo, com a Black Friday em 27/11), comparado com os mesmos dias da semana anterior (18 a 22/11). Também mostra cada campanha do lançamento até 29/11.

## Arquivos

| Caminho | O que é |
| --- | --- |
| `dados.json` | Números (dia a dia, campanhas, criativos) e textos da análise. |
| `gerar_analise.js` | Gera o PDF a partir do `dados.json`. Usa o estilo compartilhado em `../lib/comum.js`. |
| `pdf/` | PDF gerado. |

```bash
node gerar_analise.js
```

## Como os números foram conferidos

Os dados vieram do Reportei em 30/11. Dois auditores independentes conferiram de novo cada número. Os textos foram escritos a partir dos números confirmados e depois revisados para corrigir afirmações sem base. As diferenças encontradas foram de centavos nos dados de 29/11, que a plataforma ainda estava atualizando.

As conversas da Meta usam atribuição de 7 dias. Os números de 28 e 29/11 ainda podem subir.
