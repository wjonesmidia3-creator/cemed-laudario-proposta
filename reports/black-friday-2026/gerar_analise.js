#!/usr/bin/env node
// Análise especial de Black Friday (Fiorini e EGO): lê dados.json e gera o PDF direto.
// Usa a mesma identidade visual do report semanal (../lib/comum.js).
//
// Uso: node gerar_analise.js [caminho/dados.json]
// Saída: pdf/Analise_Black_Friday_<inicio>_a_<fim>.pdf

const fs = require('fs');
const path = require('path');
const { nf, int, brl, dataBR, esc, rich, pill, logo, FONTES, CSS_BASE, gerarPdf } = require('../lib/comum');

const ROOT = __dirname;
const dadosPath = process.argv[2] ? path.resolve(process.argv[2]) : path.join(ROOT, 'dados.json');
const D = JSON.parse(fs.readFileSync(dadosPath, 'utf8'));

const P = D.periodo;
const C = D.comparacao;
const ano = P.fim.slice(0, 4);
const janela = `${dataBR(P.inicio)} a ${dataBR(P.fim)}`;
const janelaComp = `${dataBR(C.inicio)} a ${dataBR(C.fim)}`;
const DIAS_SEMANA = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const diaSemana = (iso) => DIAS_SEMANA[new Date(iso + 'T12:00:00Z').getUTCDay()];

// cores das séries (validadas com o validador da skill dataviz: azul x laranja passa em todos os checks)
const COR_BF = '#f26522';
const COR_OUTRAS = '#3558c9';

let numPagina = 1;
const topo = () =>
  `<div class="topbar">${logo()}<div class="top-r"><strong>Análise Black Friday</strong><span>${janela}/${ano}</span></div></div>`;
const rodape = () => {
  numPagina += 1;
  return `<div class="footer"><span><strong>Grupo Opera.</strong> · Análise Black Friday · Fiorini e EGO · ${janela}/${ano}</span><span>${String(numPagina).padStart(2, '0')}</span></div>`;
};

// ---------- gráfico diário (colunas empilhadas em SVG, um eixo por gráfico) ----------
function niceMax(v) {
  if (v <= 0) return 1;
  const exp = Math.pow(10, Math.floor(Math.log10(v)));
  const m = v / exp;
  const nice = m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10;
  return nice * exp;
}

// coluna empilhada: segmento de baixo (bf) quadrado na base, segmento de cima com ponta arredondada de 4px,
// 2px de respiro na cor da superfície entre segmentos
function coluna(x, w, y0, hBf, hOut) {
  const r = 4;
  const gap = hBf > 0 && hOut > 0 ? 2 : 0;
  const partes = [];
  const topoRedondo = (yTop, h, cor) => {
    if (h <= 0) return '';
    const rr = Math.min(r, h, w / 2);
    return `<path d="M${x},${yTop + h} L${x},${yTop + rr} Q${x},${yTop} ${x + rr},${yTop} L${x + w - rr},${yTop} Q${x + w},${yTop} ${x + w},${yTop + rr} L${x + w},${yTop + h} Z" fill="${cor}"/>`;
  };
  const reto = (yTop, h, cor) => (h <= 0 ? '' : `<rect x="${x}" y="${yTop}" width="${w}" height="${h}" fill="${cor}"/>`);
  if (hOut > 0) {
    // bf embaixo (reto), outras em cima (ponta arredondada)
    partes.push(reto(y0 - hBf, hBf, COR_BF));
    partes.push(topoRedondo(y0 - hBf - gap - hOut, hOut, COR_OUTRAS));
  } else {
    partes.push(topoRedondo(y0 - hBf, hBf, COR_BF));
  }
  return partes.join('');
}

function graficoDiario(diario, campoBf, campoTotal, titulo, fmtEixo, fmtRotulo) {
  const W = 640;
  const H = 118;
  const padL = 40;
  const padR = 8;
  const padT = 20;
  const padB = 26;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const n = diario.length;
  const slot = plotW / n;
  const bw = Math.min(22, slot * 0.55);
  const totals = diario.map((d) => d[campoTotal] || 0);
  const max = niceMax(Math.max(...totals, 1));
  const y = (v) => padT + plotH - (v / max) * plotH;
  const base = y(0);
  const ticks = [0, max / 2, max];
  const iIni = diario.findIndex((d) => d.data === P.inicio);
  const iFim = diario.findIndex((d) => d.data === P.fim);
  const iBF = diario.findIndex((d) => d.data === D.data_black_friday);
  const iMax = totals.indexOf(Math.max(...totals));

  let svg = `<svg viewBox="0 0 ${W} ${H}" width="100%" xmlns="http://www.w3.org/2000/svg" font-family="Inter, sans-serif">`;
  // janela analisada
  if (iIni >= 0 && iFim >= 0) {
    const x0 = padL + iIni * slot + 1;
    const x1 = padL + (iFim + 1) * slot - 1;
    svg += `<rect x="${x0}" y="${padT - 14}" width="${x1 - x0}" height="${plotH + 14}" fill="#fff4ec"/>`;
    svg += `<text x="${x0 + 4}" y="${padT - 4}" font-size="8.5" fill="#7a2a0f" font-weight="600">Janela analisada · ${janela}</text>`;
  }
  // grade e eixo
  for (const t of ticks) {
    svg += `<line x1="${padL}" x2="${W - padR}" y1="${y(t)}" y2="${y(t)}" stroke="#e3e8f4" stroke-width="1"/>`;
    svg += `<text x="${padL - 6}" y="${y(t) + 3}" font-size="8.5" fill="#5b6690" text-anchor="end">${fmtEixo(t)}</text>`;
  }
  diario.forEach((d, i) => {
    const cx = padL + i * slot + slot / 2;
    const tot = d[campoTotal] || 0;
    const bf = Math.min(d[campoBf] || 0, tot);
    const hTot = base - y(tot);
    const hBf = tot > 0 ? (bf / tot) * hTot : 0;
    const gap = bf > 0 && tot - bf > 0 ? 2 : 0;
    const hOut = Math.max(0, hTot - hBf - gap);
    svg += coluna(cx - bw / 2, bw, base, hBf, hOut);
    const fimSemana = ['sáb', 'dom'].includes(diaSemana(d.data));
    svg += `<text x="${cx}" y="${H - 13}" font-size="8.5" fill="${i === iBF ? '#0d1b4c' : '#5b6690'}" font-weight="${i === iBF ? 700 : 400}" text-anchor="middle">${dataBR(d.data)}</text>`;
    svg += `<text x="${cx}" y="${H - 3}" font-size="7.5" fill="${fimSemana ? '#a3abc8' : '#8a93b6'}" text-anchor="middle">${diaSemana(d.data)}</text>`;
    // rótulos seletivos: Black Friday e o pico
    if ((i === iBF || i === iMax) && tot > 0) {
      svg += `<text x="${cx}" y="${y(tot) - 4}" font-size="8.5" fill="#0d1b4c" font-weight="700" text-anchor="middle">${fmtRotulo(tot)}</text>`;
    }
  });
  svg += `<line x1="${padL}" x2="${W - padR}" y1="${base}" y2="${base}" stroke="#c9d1e6" stroke-width="1"/>`;
  svg += '</svg>';
  return `<div class="mini"><div class="mini-h">${titulo}</div>${svg}</div>`;
}

// ---------- capa ----------
function capa() {
  const c = D.capa;
  return `<div class="page cover">
    <div class="glow"></div>
    ${logo('lg')}
    <div class="cover-main">
      <div class="eyebrow"><span class="bar"></span>${esc(c.eyebrow)}</div>
      <h1>${c.manchete.map((l, i) => `<span class="${i ? 'l2' : 'l1'}">${rich(l)}</span>`).join('')}</h1>
      <p class="lead">${rich(c.subtitulo)}</p>
      <div class="chips">
        <span class="chip">Comparação · ${janelaComp}</span>
        <span class="chip on">Black Friday · ${janela}</span>
      </div>
      <div class="brand-list">${D.marcas.map((m) => `<span>${esc(m.nome)}</span>`).join('')}</div>
    </div>
    ${
      c.destaque
        ? `<div class="highlight">
      <div class="hl-num"><span>${esc(c.destaque.numero)}</span><small>${esc(c.destaque.rotulo)}</small></div>
      <div class="hl-txt"><div class="eyebrow sm">${esc(c.destaque.eyebrow || 'Destaque')}</div><h3>${rich(c.destaque.titulo)}</h3><p>${rich(c.destaque.texto)}</p></div>
    </div>`
        : ''
    }
    <div class="kpi-strip">${c.kpis.map((k) => `<div><b>${rich(k.valor)}</b><span>${esc(k.rotulo)}</span></div>`).join('')}</div>
  </div>`;
}

// ---------- página 1 da marca: visão geral ----------
function paginaVisao(m, idx) {
  const legenda = `<div class="legend"><span><i style="background:${COR_BF}"></i>${esc(m.rotulo_bf || 'Campanha de Black Friday')}</span><span><i style="background:${COR_OUTRAS}"></i>Outras campanhas</span></div>`;
  const bf = m.campanhas_bf
    .map(
      (c) => `<tr class="bf-main"><td class="tn"><strong>${esc(c.nome)}</strong><span>${esc(c.tipo || '')}</span></td>
      <td>${dataBR(c.inicio)} a ${dataBR(c.fim)}</td><td>${brl(c.investimento)}</td><td>${int(c.resultados)}</td><td>${c.custo_resultado == null ? '—' : brl(c.custo_resultado)}</td></tr>
      ${
        c.fases && c.fases.length
          ? `<tr class="fases"><td colspan="5">${c.fases
              .map(
                (f) =>
                  `<span class="fase${f.resultados ? '' : ' zero'}"><b>${esc(f.periodo)}</b> ${brl(f.investimento)} · ${int(f.resultados)} ${f.resultados === 1 ? 'conversa' : 'conversas'}${f.resultados ? ` · ${brl(f.investimento / f.resultados)} cada` : ''}</span>`
              )
              .join('')}</td></tr>`
          : ''
      }`
    )
    .join('');
  return `<div class="page inner">
    ${topo()}
    <div class="sec-h"><div class="eyebrow dark"><span class="num">${String(idx).padStart(2, '0')}</span>${esc(m.nome)}</div>
      <h2>${rich(m.titulo)}</h2>
      <p>${rich(m.resumo)}</p>
    </div>
    <div class="tiles">${m.kpis
      .map((k) => `<div class="tile"><div class="t-val">${rich(k.valor)}</div><div class="t-lbl">${esc(k.rotulo)}</div><div class="t-ctx">${esc(k.contexto)}</div></div>`)
      .join('')}</div>
    <div class="chart-card">
      <div class="cc-h"><h3>Dia a dia, de ${dataBR(m.diario[0].data)} a ${dataBR(m.diario[m.diario.length - 1].data)}</h3>${legenda}</div>
      ${graficoDiario(m.diario, 'gasto_bf', 'gasto_conta', 'Investimento por dia (R$)', (v) => nf(v, 0), (v) => brl(v, 0))}
      ${graficoDiario(m.diario, 'resultados_bf', 'conversas_conta', 'Conversas por dia', (v) => nf(v, 0), (v) => int(v))}
      <div class="cc-note">${esc(m.nota_grafico || '')}</div>
    </div>
    <div class="bf-box">
      <div class="bfb-h">${esc(m.rotulo_bf || 'Campanhas de Black Friday')}, do início ao fim</div>
      <table class="tb"><thead><tr><th>Campanha</th><th>No ar</th><th>Investimento</th><th>Resultados</th><th>Custo por resultado</th></tr></thead><tbody>${bf}</tbody></table>
    </div>
    ${rodape()}
  </div>`;
}

// ---------- página 2 da marca: campanhas, criativos, achados ----------
function paginaDetalhe(m, idx) {
  const linhasCamp = m.campanhas
    .map((c) => {
      const cpr = [
        c.resultados[0] ? c.investimento[0] / c.resultados[0] : null,
        c.resultados[1] ? c.investimento[1] / c.resultados[1] : null,
      ];
      const cel = (v, p) => `<td><div class="tv">${v}</div>${p || ''}</td>`;
      return `<tr class="${c.bf ? 'is-bf' : ''}">
        <td class="tn"><strong>${c.bf ? `<span class="bf-tag">${esc(m.tag_bf || 'BF')}</span>` : ''}${esc(c.nome)}</strong><span>${esc(c.tipo || '')}</span></td>
        ${cel(c.investimento[0] == null ? '—' : brl(c.investimento[0], 0), pill(c.investimento, 'neutro'))}
        ${cel(c.resultados[0] == null ? '—' : int(c.resultados[0]), pill(c.resultados, 'bom'))}
        ${cel(cpr[0] == null ? '—' : brl(cpr[0]), pill(cpr, 'ruim'))}
        ${cel(c.ctr[0] == null ? '—' : nf(c.ctr[0], 2, 2) + '%', '')}
        ${cel(c.cpm[0] == null ? '—' : brl(c.cpm[0]), '')}
        ${cel(c.frequencia[0] == null ? '—' : nf(c.frequencia[0], 2, 2), '')}
      </tr>`;
    })
    .join('');
  const k = m.conta;
  const cprConta = [k.investimento[0] / k.conversas[0], k.investimento[1] / k.conversas[1]];
  const totalConta = `<tr class="total"><td class="tn"><strong>Conta toda</strong><span>${int(k.conversas[0])} conversas</span></td>
    <td><div class="tv">${brl(k.investimento[0], 0)}</div>${pill(k.investimento, 'neutro')}</td>
    <td><div class="tv">${int(k.conversas[0])}</div>${pill(k.conversas, 'bom')}</td>
    <td><div class="tv">${brl(cprConta[0])}</div>${pill(cprConta, 'ruim')}</td><td></td><td></td><td></td></tr>`;

  const v = (x, f) => (x == null ? '<span class="na">—</span>' : f(x));
  const criativos = (m.criativos || [])
    .map(
      (c) => `<tr><td class="tn"><strong>${esc(c.anuncio)}</strong><span>${esc(c.descricao || '')}</span></td>
      <td>${v(c.investimento, brl)}</td><td>${v(c.resultados, int)}</td><td>${v(c.custo_resultado, brl)}</td><td>${v(c.ctr, (x) => nf(x, 2, 2) + '%')}</td><td>${v(c.cpm, brl)}</td>
      <td class="acc">${brl(c.acum_investimento)}</td><td class="acc">${int(c.acum_resultados)}</td><td class="acc">${c.acum_resultados ? brl(c.acum_investimento / c.acum_resultados) : '—'}</td></tr>`
    )
    .join('');

  return `<div class="page inner">
    ${topo()}
    <div class="sec-h compact2"><div class="eyebrow dark"><span class="num">${String(idx).padStart(2, '0')}</span>${esc(m.nome)} · Campanhas e criativos</div></div>
    <div class="blk-h">${esc(m.titulo_comparacao || 'Black Friday x demais campanhas')} <small>${janela} comparado com ${janelaComp} (mesmos dias da semana)</small></div>
    <table class="pan camp">
      <thead><tr><th>Campanha</th><th>Investimento</th><th>Resultados</th><th>Custo por<br><small>resultado</small></th><th>CTR</th><th>CPM</th><th>Frequência</th></tr></thead>
      <tbody>${linhasCamp}${totalConta}</tbody>
    </table>
    ${
      criativos
        ? `<div class="blk-h">${esc(m.titulo_criativos || 'Criativos da campanha de Black Friday')} <small>${esc(m.criativos_periodo || janela)}</small></div>
    <table class="tb criat"><thead><tr><th rowspan="2">Anúncio</th><th colspan="5" class="grp">${janela}</th><th colspan="3" class="grp acc">Desde o lançamento</th></tr>
      <tr><th>Invest.</th><th>Result.</th><th>Custo/res.</th><th>CTR</th><th>CPM</th><th class="acc">Invest.</th><th class="acc">Result.</th><th class="acc">Custo/res.</th></tr></thead><tbody>${criativos}</tbody></table>`
        : ''
    }
    ${m.contexto ? `<div class="ctx"><strong>Contexto:</strong> ${esc(m.contexto)}</div>` : ''}
    ${rodape()}
  </div>`;
}

// ---------- página 3 da marca: achados ----------
function paginaAchados(m, idx) {
  return `<div class="page inner">
    ${topo()}
    <div class="sec-h compact2"><div class="eyebrow dark"><span class="num">${String(idx).padStart(2, '0')}</span>${esc(m.nome)} · O que os dados mostram</div></div>
    <div class="achados">${m.achados
      .map((a, i) => `<div class="ach"><div class="ach-n">ACHADO ${String(i + 1).padStart(2, '0')}</div><h4>${esc(a.titulo)}</h4><p>${rich(a.texto)}</p></div>`)
      .join('')}</div>
    ${rodape()}
  </div>`;
}

// ---------- página 4 da marca: recomendações e ressalvas ----------
function paginaRecs(m, idx) {
  return `<div class="page inner">
    ${topo()}
    <div class="sec-h compact2"><div class="eyebrow dark"><span class="num">${String(idx).padStart(2, '0')}</span>${esc(m.nome)} · Próximos passos</div></div>
    <div class="recs">
      <div class="eyebrow"><span class="num">→</span>Recomendações</div>
      <div class="rec-list">${m.recomendacoes
        .map((r, i) => `<div class="rec"><div class="rec-n">${String(i + 1).padStart(2, '0')}</div><div><h4>${esc(r.titulo)}</h4><p>${rich(r.texto)}</p></div></div>`)
        .join('')}</div>
    </div>
    <div class="ressalvas"><div class="rs-h">Ressalvas sobre os dados</div><ul>${m.ressalvas.map((r) => `<li>${esc(r)}</li>`).join('')}</ul>
      <div class="rs-f">Fonte: ${esc(D.fonte)}, coletado em ${dataBR(D.coletado_em)}/${ano}.</div></div>
    ${rodape()}
  </div>`;
}

const CSS = `
.cover h1{font-size:30pt}
.sec-h.compact2{margin:5mm 0 2mm}
.tiles{display:grid;grid-template-columns:repeat(4,1fr);gap:3mm;margin-bottom:3mm}
.tile{background:var(--soft);border-radius:10px;padding:3mm 3.5mm}
.t-val{font-family:'Poppins',sans-serif;font-weight:800;font-size:15pt;color:var(--navy);line-height:1.15}
.t-val em.hl{color:var(--orange)}
.t-lbl{font-size:7.5pt;font-weight:600;color:var(--ink);margin-top:1mm}
.t-ctx{font-size:6.8pt;color:var(--muted);margin-top:.6mm;line-height:1.35}
.chart-card{border:1px solid var(--line);border-radius:12px;padding:3mm 5mm 2.5mm;margin-bottom:3mm}
.cc-h{display:flex;justify-content:space-between;align-items:baseline;margin-bottom:1mm}
.cc-h h3{font-size:10.5pt;font-weight:700}
.legend{display:flex;gap:12px;font-size:7pt;color:var(--muted)}
.legend i{display:inline-block;width:9px;height:9px;border-radius:2px;margin-right:4px;vertical-align:-1px}
.mini{margin-top:1.5mm}
.mini-h{font-family:'Sora',sans-serif;font-size:6.5pt;letter-spacing:.14em;text-transform:uppercase;color:var(--navy);font-weight:700}
.cc-note{font-size:6.6pt;color:var(--muted);margin-top:1mm;line-height:1.4}
.bf-box{border-radius:12px;background:var(--soft);padding:3.5mm 4.5mm}
.bfb-h{font-family:'Sora',sans-serif;font-size:6.5pt;letter-spacing:.14em;text-transform:uppercase;color:var(--orange);font-weight:700;margin-bottom:2mm}
table.tb{width:100%;border-collapse:collapse;font-size:7.8pt}
.tb th{font-family:'Sora',sans-serif;font-size:6pt;letter-spacing:.06em;text-transform:uppercase;color:var(--muted);text-align:right;padding:1.2mm 2mm;font-weight:600;border-bottom:1px solid #d9dfee}
.tb th:first-child{text-align:left}
.tb td{padding:1.4mm 2mm;text-align:right;border-bottom:1px solid #e6eaf5;font-weight:600;white-space:nowrap}
.tb td.tn{text-align:left;white-space:normal}
.tb td.tn strong{display:block;font-size:7.8pt}
.tb td.tn span{font-size:6.4pt;color:var(--muted);font-weight:400}
.tb tr:last-child td{border-bottom:0}
table.pan{width:100%;border-collapse:collapse;font-size:8pt}
.pan th{font-family:'Sora',sans-serif;font-size:6.2pt;letter-spacing:.06em;text-transform:uppercase;color:#fff;background:var(--navy);text-align:right;padding:2mm 2.2mm;font-weight:600;line-height:1.3}
.pan th small{font-size:5.8pt;color:#c9d4fb;text-transform:none;letter-spacing:0;font-weight:400}
.pan th:first-child{text-align:left;border-radius:8px 0 0 0}
.pan th:last-child{border-radius:0 8px 0 0}
.pan td{padding:1.2mm 2.2mm;border-bottom:1px solid var(--line);text-align:right;vertical-align:middle}
.pan td .tv{font-weight:700;font-size:8.3pt;color:var(--ink);white-space:nowrap}
.pan th{white-space:nowrap}
.pan td.tn{text-align:left}
.pan td.tn strong{display:block;font-size:7.6pt}
.pan td.tn span{font-size:6.2pt;color:var(--muted)}
.pan tr.is-bf td{background:#fff4ec}
.pan tr.total td{background:var(--soft);border-top:2px solid var(--navy);border-bottom:0}
.bf-tag{display:inline-block;font-family:'Sora',sans-serif;font-size:5.8pt;font-weight:700;letter-spacing:.1em;color:#fff;background:var(--orange);border-radius:3px;padding:0 4px;margin-right:5px;vertical-align:1px}
.blk-h{font-family:'Poppins',sans-serif;font-size:10.5pt;font-weight:700;margin:4mm 0 2mm;color:var(--ink)}
.blk-h small{font-family:'Inter',sans-serif;font-size:7pt;font-weight:400;color:var(--muted);margin-left:6px}
.criat{background:var(--soft);border-radius:10px}
.tb th.grp{text-align:center;color:var(--navy);border-bottom:1px solid #d9dfee}
.tb th.acc,.tb td.acc{background:#eef1f8}
.tb .na{color:#a3abc8;font-weight:500}
.tb tr.bf-main td{border-bottom:1px solid #d9dfee}
.tb tr.fases td{text-align:left;white-space:normal;padding:1mm 2mm 2.2mm;font-weight:400}
.fase{display:inline-block;font-size:6.7pt;color:var(--ink);background:#fff;border:1px solid #dfe4f1;border-radius:4px;padding:.5mm 1.8mm;margin:0 1.2mm .8mm 0}
.fase b{font-weight:700;color:var(--navy);margin-right:3px}
.fase.zero{background:#fff1e8;border-color:#fbd5bd;color:#7a2a0f}
.fase.zero b{color:#7a2a0f}
.ctx{font-size:7pt;color:var(--muted);line-height:1.45;margin-top:3mm;padding:2.5mm 3.5mm;border-left:3px solid var(--orange);background:var(--soft);border-radius:0 8px 8px 0}
.ctx strong{color:var(--ink)}
.achados{display:grid;grid-template-columns:1fr;gap:3mm;margin-top:3mm}
.ach{border:1px solid var(--line);border-left:3px solid var(--orange);border-radius:10px;padding:3.5mm 4.5mm}
.ach-n{font-family:'Sora',sans-serif;font-size:5.8pt;letter-spacing:.2em;color:var(--orange);font-weight:700}
.ach h4{font-size:10pt;font-weight:700;margin:1mm 0 1mm}
.ach p{font-size:8.3pt;color:#26325e;line-height:1.55}
.recs{margin-top:3mm;border-radius:12px;background:linear-gradient(150deg,#0d2f9c,var(--navy-3));color:#fff;padding:5mm 6mm}
.recs .eyebrow{color:#fff}
.recs .eyebrow .num{color:var(--orange-2)}
.rec-list{display:flex;flex-direction:column;gap:3.5mm;margin-top:3mm}
.rec{display:grid;grid-template-columns:9mm 1fr;gap:2mm;padding-top:3mm;border-top:1px solid rgba(255,255,255,.14)}
.rec-n{font-family:'Poppins',sans-serif;font-weight:800;font-size:14pt;color:var(--orange-2);line-height:1}
.ressalvas{margin-top:4mm;border:1px solid var(--line);border-radius:12px;padding:3.5mm 4.5mm}
.rs-h{font-family:'Sora',sans-serif;font-size:6.5pt;letter-spacing:.14em;text-transform:uppercase;color:var(--navy);font-weight:700;margin-bottom:1.5mm}
.ressalvas ul{padding-left:4mm}
.ressalvas li{font-size:7.3pt;color:var(--muted);line-height:1.5;margin-bottom:.8mm}
.rs-f{font-size:6.8pt;color:var(--muted);margin-top:1.5mm}
.rec h4{font-size:10pt;font-weight:700;margin-bottom:1mm}
.rec p{font-size:8.2pt;color:#d6defc;line-height:1.55}
.rec p em.hl{color:var(--orange-2)}
`;

const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8">
<title>Grupo Opera · Análise Black Friday · ${janela}/${ano}</title>
${FONTES}
<style>${CSS_BASE}${CSS}</style></head><body>
${capa()}
${D.marcas.map((m, i) => paginaVisao(m, i + 1) + paginaDetalhe(m, i + 1) + paginaAchados(m, i + 1) + paginaRecs(m, i + 1)).join('')}
</body></html>`;

(async () => {
  const outDir = path.join(ROOT, 'pdf');
  fs.mkdirSync(outDir, { recursive: true });
  const pdfPath = path.join(outDir, `Analise_Black_Friday_Fiorini_EGO_${P.inicio}_a_${P.fim}.pdf`);
  await gerarPdf(html, pdfPath);
  console.log('PDF gerado:', path.relative(process.cwd(), pdfPath));
})();
