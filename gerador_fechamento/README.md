# Gerador do fechamento mensal (Grupo Opera)

Gera um PDF por cliente, no padrão visual Grupo Opera, comparando o mês fechado com o mês anterior.
Clientes que fizeram Black Friday (ou outra ação especial marcada nos dados) ganham uma página preta própria.

## Como funciona

1. **Coleta** (Reportei): para cada cliente, um JSON em `meses/AAAA-MM/dados/<slug>.json`.
   O roteiro do que coletar e o formato do JSON estão em [`COLETA.md`](COLETA.md).
2. **Análise**: um arquivo de texto por cliente em `meses/AAAA-MM/narr/n_<cliente>.py`
   (título da capa, destaque, leitura de cada seção, insights e próximos passos).
   Use os de `meses/2026-11/narr/` como modelo.
3. **PDF**: `./gerar.sh AAAA-MM` monta o HTML e imprime com o Chromium, cada cliente na sua pasta
   (`../Fechamento_AAAA-MM/<Cliente>/`). Páginas que passarem do tamanho são ajustadas sozinhas
   (blocos opcionais saem primeiro e o texto reduz no máximo até 92%).

```bash
./gerar.sh 2026-12
```

Requisitos: `python3` com `jinja2` e `markupsafe`; `node` com `playwright` (Chromium).
Para conferir visualmente: `python3 sheet.py <arquivo.pdf> 1-4 70` gera uma prévia em `previas/`.

## Arquivos

| Arquivo | O que é |
|---|---|
| `build.py` | Monta as páginas a partir do JSON + narrativa |
| `fmt.py` | Formatação pt-BR (R$, %, mil) e gráficos em SVG |
| `template.html.j2`, `style.css`, `fonts/` | Layout (Sora, Poppins, Inter) |
| `render.js` | Impressão em PDF e ajuste automático de página |
| `clientes.txt` | Slug de cada cliente e nome da pasta de saída |
| `meses/2026-11/` | Dados e textos do fechamento de novembro/2026 |
