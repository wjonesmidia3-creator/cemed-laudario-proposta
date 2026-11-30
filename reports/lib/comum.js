// Peças compartilhadas pelos PDFs do Grupo Opera (report semanal e análises especiais):
// formatação pt-BR, componentes (pílulas de variação, linhas de métrica), estilo base e render.

const { chromium } = require('playwright');

// ---------- formatação pt-BR ----------
const nf = (n, min = 0, max = min) =>
  Number(n).toLocaleString('pt-BR', { minimumFractionDigits: min, maximumFractionDigits: max });
const int = (n) => (n == null ? '—' : nf(Math.round(n)));
const brl = (n, dec = 2) => (n == null ? '—' : 'R$ ' + nf(n, dec));
const compacto = (n) => {
  if (n == null) return '—';
  if (Math.abs(n) >= 1000) return nf(n / 1000, 0, 1) + ' mil';
  return int(n);
};
const brlCompacto = (n) => {
  if (n == null) return '—';
  if (Math.abs(n) >= 1000) return 'R$ ' + nf(n / 1000, 0, 1) + ' mil';
  return brl(n, 0);
};
const dataBR = (iso) => {
  const [, m, d] = iso.split('-');
  return `${d}/${m}`;
};
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
// *texto* -> destaque laranja, **texto** -> negrito
const rich = (s) =>
  esc(s)
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.+?)\*/g, '<em class="hl">$1</em>');

const variacao = (par) => {
  if (!par || par[0] == null || par[1] == null || par[1] === 0) return null;
  return ((par[0] - par[1]) / par[1]) * 100;
};

// direção: 'bom' = subir é bom; 'ruim' = subir é ruim (custos); 'neutro' = só informativo
function pill(par, direcao = 'bom') {
  const p = variacao(par);
  if (p == null) {
    if (par && par[0] != null && (par[1] === 0 || par[1] == null) && par[0] > 0) return '<span class="dl neutro">novo</span>';
    return '<span class="dl vazio">—</span>';
  }
  const sobe = p > 0;
  let cls = 'neutro';
  if (direcao === 'bom') cls = sobe ? 'bom' : 'ruim';
  if (direcao === 'ruim') cls = sobe ? 'ruim' : 'bom';
  // base pequena (contagens < 10): mostra a diferença absoluta, não o percentual
  if (Number.isInteger(par[0]) && Number.isInteger(par[1]) && Math.abs(par[1]) < 10) {
    const dif = par[0] - par[1];
    return `<span class="dl ${cls}">${sobe ? '▲' : '▼'} ${sobe ? '+' : '−'}${int(Math.abs(dif))}</span>`;
  }
  const r = Math.abs(p) < 10 ? nf(Math.abs(p), 0, 1) : nf(Math.abs(p), 0);
  if (r === '0') return '<span class="dl neutro">= 0%</span>';
  return `<span class="dl ${cls}">${sobe ? '▲' : '▼'} ${r}%</span>`;
}

function linha(rotulo, par, fmt, direcao, fmtAnt) {
  const ant = par && par[1] != null ? (fmtAnt || fmt)(par[1]) : '—';
  return `<div class="row">
    <div class="row-top"><span class="lbl">${rotulo}</span>${pill(par, direcao)}</div>
    <div class="row-val"><span class="val">${par && par[0] != null ? fmt(par[0]) : '—'}</span><span class="ant">ant. ${ant}</span></div>
  </div>`;
}

const semR$ = (fmt) => (n) => fmt(n).replace('R$ ', '');

const logo = (cls = '') => `<div class="logo ${cls}">Grupo Opera<span>.</span></div>`;

const FONTES = `<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Poppins:wght@600;700;800&family=Sora:wght@400;600;700&display=block" rel="stylesheet">`;

const CSS_BASE = `
@page { size: A4; margin: 0; }
:root{
  --navy:#0b2a8f; --navy-2:#081f73; --navy-3:#06185c; --ink:#0d1b4c; --muted:#5b6690; --line:#e3e8f4; --soft:#f4f6fb;
  --orange:#f26522; --orange-2:#ff9a3c; --sky:#a9c4f5;
  --good:#0d6b4b; --good-bg:#e2f4ea; --bad:#b42a12; --bad-bg:#fde7e1; --neu:#4d5a86; --neu-bg:#eef1f8;
}
*{box-sizing:border-box;margin:0;padding:0}
html,body{background:#fff}
body{font-family:'Inter',sans-serif;color:var(--ink);-webkit-print-color-adjust:exact;print-color-adjust:exact;font-size:9pt;line-height:1.4}
.page{width:210mm;height:297mm;position:relative;overflow:hidden;page-break-after:always;break-after:page}
.page:last-child{page-break-after:auto;break-after:auto}
h1,h2,h3,h4,.logo,.k-val,.tv,.val,.hl-num span,.kpi-strip b,.brand-idx{font-family:'Poppins',sans-serif}
.eyebrow{font-family:'Sora',sans-serif;font-size:7pt;font-weight:600;letter-spacing:.28em;text-transform:uppercase;color:var(--orange-2);display:flex;align-items:center;gap:10px}
.eyebrow .bar{display:inline-block;width:28px;height:2px;background:var(--orange-2)}
.eyebrow.dark{color:var(--orange)}
.eyebrow .num{font-weight:700;color:var(--navy);letter-spacing:.1em}
.hl{color:var(--orange);font-style:normal}
em.hl{color:var(--orange-2);font-style:normal}
.logo{font-weight:700;font-size:15pt;color:#fff;letter-spacing:-.02em}
.logo span{color:var(--orange)}

/* capa */
.cover{background:linear-gradient(160deg,#0d2f9c 0%,var(--navy-2) 55%,var(--navy-3) 100%);color:#fff;padding:20mm 15mm 0}
.cover .glow{position:absolute;top:-60mm;right:-50mm;width:150mm;height:150mm;border-radius:50%;background:radial-gradient(circle,rgba(255,170,120,.22),rgba(255,170,120,0) 65%)}
.cover .logo.lg{font-size:17pt;position:relative}
.cover-main{margin-top:34mm;position:relative}
.cover h1{font-size:31pt;line-height:1.08;font-weight:800;letter-spacing:-.02em;margin:7mm 0 6mm}
.cover h1 span{display:block}
.cover h1 .l2{color:var(--sky)}
.cover .lead{font-size:11pt;line-height:1.55;max-width:150mm;color:#e7ecff}
.cover .lead strong{color:#fff}
.chips{display:flex;gap:8px;margin-top:7mm}
.chip{font-family:'Sora',sans-serif;font-size:8pt;font-weight:600;padding:7px 14px;border-radius:30px;border:1px solid rgba(255,255,255,.28)}
.chip.on{background:var(--orange);border-color:var(--orange)}
.brand-list{display:flex;flex-wrap:wrap;gap:6px;margin-top:9mm;max-width:170mm}
.brand-list span{font-size:7.5pt;color:#c9d4fb;padding:4px 10px;border-radius:4px;background:rgba(255,255,255,.07)}
.highlight{position:absolute;left:15mm;right:15mm;bottom:38mm;display:flex;gap:9mm;align-items:center;padding:8mm 9mm;border-radius:14px;background:linear-gradient(120deg,rgba(255,255,255,.10),rgba(255,255,255,.03));border:1px solid rgba(255,255,255,.16)}
.hl-num{display:flex;flex-direction:column;align-items:center;min-width:40mm}
.hl-num span{font-size:36pt;font-weight:800;line-height:1}
.hl-num small{font-family:'Sora',sans-serif;font-size:7pt;letter-spacing:.28em;text-transform:uppercase;color:var(--orange-2);margin-top:3mm;font-weight:600}
.hl-txt h3{font-size:14pt;line-height:1.25;margin:2mm 0 2mm;font-weight:700}
.hl-txt p{font-size:9pt;color:#dbe3ff;line-height:1.5}
.eyebrow.sm{font-size:6.5pt}
.kpi-strip{position:absolute;left:0;right:0;bottom:0;height:30mm;display:grid;grid-template-columns:repeat(4,1fr);border-top:1px solid rgba(255,255,255,.14);background:rgba(3,14,60,.35)}
.kpi-strip>div{padding:6mm 6mm;border-right:1px solid rgba(255,255,255,.12)}
.kpi-strip>div:last-child{border-right:0}
.kpi-strip b{display:block;font-size:15pt;font-weight:800;line-height:1.1}
.kpi-strip b em{font-style:normal;color:var(--orange-2);font-size:11pt}
.kpi-strip span{display:block;font-size:7pt;color:#c9d4fb;margin-top:2mm;line-height:1.35}

/* páginas internas */
.inner{padding:0 13mm}
.topbar{height:20mm;margin:0 -13mm;padding:0 13mm;background:var(--navy);display:flex;align-items:center;justify-content:space-between;color:#fff}
.topbar .logo{font-size:13pt}
.top-r{text-align:right;font-size:7.5pt;line-height:1.35}
.top-r strong{display:block;font-family:'Poppins',sans-serif;font-size:9pt}
.top-r span{color:#c9d4fb}
.sec-h{margin:6mm 0 4mm}
.sec-h.compact{margin:5mm 0 0}
.sec-h h2{font-size:19pt;font-weight:800;letter-spacing:-.02em;margin:2mm 0 2mm;color:var(--ink)}
.sec-h p{font-size:8.5pt;color:var(--muted);max-width:178mm}
.footer{position:absolute;left:13mm;right:13mm;bottom:7mm;display:flex;justify-content:space-between;font-size:7pt;color:var(--muted);border-top:1px solid var(--line);padding-top:2.5mm}
.footer strong{color:var(--navy)}
.fonte{font-size:6.5pt;color:var(--muted);line-height:1.45;margin-top:3mm}

/* pills */
.dl{display:inline-block;font-family:'Inter',sans-serif;font-size:6.5pt;font-weight:700;padding:1.5px 5px;border-radius:10px;white-space:nowrap;line-height:1.3}
.dl.bom{color:var(--good);background:var(--good-bg)}
.dl.ruim{color:var(--bad);background:var(--bad-bg)}
.dl.neutro{color:var(--neu);background:var(--neu-bg)}
.dl.vazio{color:#a3abc8;background:transparent;padding:1.5px 0}

/* blocos de marca */
.notas{font-size:6.6pt;line-height:1.45;color:var(--muted)}
.nt-tag{font-family:'Sora',sans-serif;font-size:5.8pt;letter-spacing:.18em;text-transform:uppercase;font-weight:700;color:var(--navy);margin-right:6px}
.k-lbl{font-family:'Sora',sans-serif;font-size:6pt;letter-spacing:.2em;text-transform:uppercase;color:var(--muted)}
.k-val{font-size:13pt;font-weight:800;color:var(--navy);line-height:1.2}
.cards{display:grid;gap:3mm;flex:none;align-items:stretch}
.card{background:var(--soft);border-radius:10px;padding:3mm 3mm 2mm;display:flex;flex-direction:column;overflow:hidden}
.card-h{font-family:'Sora',sans-serif;font-size:6.5pt;font-weight:700;letter-spacing:.16em;text-transform:uppercase;color:var(--navy);margin-bottom:1.5mm;display:flex;align-items:center;gap:5px}
.ch-dot{width:7px;height:7px;border-radius:50%}
.ch-dot.meta{background:var(--navy)}
.ch-dot.google{background:var(--orange)}
.ch-dot.ig{background:#c13584}
.ch-dot.org{background:#6b7bb8}
.sub-h{font-family:'Sora',sans-serif;font-size:6pt;letter-spacing:.14em;text-transform:uppercase;color:var(--orange);margin:1.4mm 0 .2mm;font-weight:600}
.row{padding:.75mm 0 .85mm;border-bottom:1px solid #e6eaf5}
.row:last-of-type{border-bottom:0}
.row-top{display:flex;justify-content:space-between;align-items:center;gap:4px}
.lbl{font-size:6.5pt;color:var(--muted);line-height:1.25}
.row-val{display:flex;justify-content:space-between;align-items:baseline;gap:4px;margin-top:0;line-height:1.25}
.val{font-size:9.5pt;font-weight:700;color:var(--ink);white-space:nowrap}
.ant{font-size:6.3pt;color:#8a93b6;white-space:nowrap}
.card-note{font-size:6.3pt;color:var(--muted);margin-top:auto;padding-top:1.5mm;line-height:1.35}
.card.off{background:#fff;border:1.5px dashed #d3d9ea}
.off-msg{font-family:'Poppins',sans-serif;font-weight:700;font-size:9.5pt;color:#8a93b6;margin-top:2mm}
.off-obs{font-size:7pt;color:var(--muted);margin-top:1.5mm;line-height:1.4}
.atencao{display:flex;flex-wrap:wrap;gap:4px;align-items:center}
.at-tag{font-family:'Sora',sans-serif;font-size:6pt;letter-spacing:.18em;text-transform:uppercase;font-weight:700;color:#fff;background:var(--orange);padding:2px 7px;border-radius:4px}
.at-item{font-size:6.8pt;color:#7a2a0f;background:#fff1e8;padding:1.5px 7px;border-radius:4px;line-height:1.4}
.at-note{font-size:6.5pt;color:var(--muted);background:var(--soft);padding:2px 7px;border-radius:4px}

/* próximos passos */
.next{height:124mm;border-radius:14px;background:linear-gradient(150deg,#0d2f9c,var(--navy-3));color:#fff;padding:6mm 6mm 5mm;display:flex;flex-direction:column}
.next .eyebrow .num{color:var(--orange-2)}
.next .eyebrow{color:#fff}
.next h2{font-size:15pt;font-weight:800;margin:2mm 0 4mm}
.next h2 .hl{color:var(--orange-2)}
.next-grid{display:grid;grid-template-columns:repeat(2,1fr);gap:3mm;flex:1}
.next-card{background:rgba(255,255,255,.07);border:1px solid rgba(255,255,255,.14);border-radius:10px;padding:3.5mm 4mm}
.nc-n{font-family:'Sora',sans-serif;font-size:6pt;letter-spacing:.2em;color:var(--orange-2);font-weight:600}
.next-card h4{font-size:10pt;font-weight:700;margin:1.5mm 0 1mm}
.next-card p{font-size:7.5pt;color:#d6defc;line-height:1.45}
.next .fonte{color:#aebbe8;margin-top:3mm}
`;

async function gerarPdf(html, pdfPath) {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.setContent(html, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  await page.pdf({ path: pdfPath, format: 'A4', printBackground: true, preferCSSPageSize: true });
  await browser.close();
}

module.exports = { nf, int, brl, compacto, brlCompacto, dataBR, esc, rich, variacao, pill, linha, semR$, logo, FONTES, CSS_BASE, gerarPdf };
