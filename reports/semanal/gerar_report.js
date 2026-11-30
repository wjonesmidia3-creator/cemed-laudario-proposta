#!/usr/bin/env node
// Report semanal do Grupo Opera: lê o grupo salvo (grupo_opera.json) e os dados
// da semana (dados/AAAA-MM-DD_a_AAAA-MM-DD.json) e gera o PDF direto, sem passo manual.
//
// Uso:
//   node gerar_report.js                      -> usa o arquivo mais recente em dados/
//   node gerar_report.js dados/<semana>.json  -> usa um arquivo específico
//
// Saída: pdf/Report_Semanal_Grupo_Opera_<inicio>_a_<fim>.pdf

const fs = require('fs');
const path = require('path');
const {
  nf, int, brl, compacto, brlCompacto, dataBR, esc, rich, variacao, pill, linha, semR$, logo, FONTES, CSS_BASE, gerarPdf,
} = require('../lib/comum');

const ROOT = __dirname;
const grupo = JSON.parse(fs.readFileSync(path.join(ROOT, 'grupo_opera.json'), 'utf8'));

function arquivoMaisRecente() {
  const dir = path.join(ROOT, 'dados');
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort();
  if (!files.length) throw new Error('Nenhum arquivo de dados em ' + dir);
  return path.join(dir, files[files.length - 1]);
}
const dadosPath = process.argv[2] ? path.resolve(process.argv[2]) : arquivoMaisRecente();
const dados = JSON.parse(fs.readFileSync(dadosPath, 'utf8'));

// ---------- cálculo ----------
const v0 = (p) => (p == null ? null : p[0]);
const v1 = (p) => (p == null ? null : p[1]);
const somaPar = (lista, campo) => {
  let a = null;
  let b = null;
  for (const item of lista) {
    const p = item[campo];
    if (!p) continue;
    if (p[0] != null) a = (a || 0) + p[0];
    if (p[1] != null) b = (b || 0) + p[1];
  }
  return [a, b];
};
const div = (a, b) => (a == null || b == null || b === 0 ? null : a / b);
const razaoPar = (num, den, mult = 1) => [
  div(num[0], den[0]) == null ? null : div(num[0], den[0]) * mult,
  div(num[1], den[1]) == null ? null : div(num[1], den[1]) * mult,
];

function agregaMeta(contas) {
  if (!contas || !contas.length) return null;
  const spend = somaPar(contas, 'investimento');
  const conv = somaPar(contas, 'conversas');
  const cliques = somaPar(contas, 'cliques_link');
  const alcance = somaPar(contas, 'alcance');
  const impr = somaPar(contas, 'impressoes');
  const ativo = (spend[0] || 0) > 0 || (spend[1] || 0) > 0;
  const obs = contas.filter((c) => c.obs).map((c) => ({ conta: c.conta, obs: c.obs }));
  const notas = contas.filter((c) => c.nota).map((c) => c.nota);
  return {
    ativo,
    notas,
    spend,
    conv,
    cliques,
    alcance,
    impr,
    cpconv: razaoPar(spend, conv),
    cpm: razaoPar(spend, impr, 1000),
    obs,
  };
}

function agregaGoogle(contas) {
  if (!contas || !contas.length) return null;
  const spend = somaPar(contas, 'investimento');
  const conv = somaPar(contas, 'conversoes');
  const cliques = somaPar(contas, 'cliques');
  const impr = somaPar(contas, 'impressoes');
  const ativo = (impr[0] || 0) > 0 || (spend[0] || 0) > 0 || (impr[1] || 0) > 0;
  const obs = contas.filter((c) => c.obs).map((c) => ({ conta: c.conta, obs: c.obs }));
  const notas = contas.filter((c) => c.nota).map((c) => c.nota);
  return { ativo, spend, conv, cliques, impr, cpconv: razaoPar(spend, conv), obs, notas };
}

const marcas = grupo.marcas.map((cfg) => {
  const d = dados.marcas[cfg.slug] || {};
  const meta = agregaMeta(d.meta_ads);
  const google = agregaGoogle(d.google_ads);
  const spendMeta = meta ? meta.spend : [0, 0];
  const spendGoogle = google ? google.spend : [0, 0];
  const invest = [(spendMeta[0] || 0) + (spendGoogle[0] || 0), (spendMeta[1] || 0) + (spendGoogle[1] || 0)];
  const contatos = [
    (meta && meta.ativo ? meta.conv[0] || 0 : 0) + (google && google.ativo ? Math.round(google.conv[0] || 0) : 0),
    (meta && meta.ativo ? meta.conv[1] || 0 : 0) + (google && google.ativo ? Math.round(google.conv[1] || 0) : 0),
  ];
  return { cfg, d, meta, google, invest, contatos };
});

const tot = {
  invest: [0, 0],
  spendMeta: [0, 0],
  spendGoogle: [0, 0],
  convMeta: [0, 0],
  imprMeta: [0, 0],
  convGoogle: [0, 0],
};
for (const m of marcas) {
  for (const i of [0, 1]) {
    tot.invest[i] += m.invest[i];
    if (m.meta && m.meta.ativo) {
      tot.spendMeta[i] += m.meta.spend[i] || 0;
      tot.convMeta[i] += m.meta.conv[i] || 0;
      tot.imprMeta[i] += m.meta.impr[i] || 0;
    }
    if (m.google && m.google.ativo) {
      tot.spendGoogle[i] += m.google.spend[i] || 0;
      tot.convGoogle[i] += m.google.conv[i] || 0;
    }
  }
}
tot.cpconvMeta = razaoPar(tot.spendMeta, tot.convMeta);
tot.cpmMeta = razaoPar(tot.spendMeta, tot.imprMeta, 1000);
tot.convGoogle = tot.convGoogle.map((x) => Math.round(x));

// ---------- componentes ----------
// ---------- componentes ----------

function cardMeta(meta) {
  if (!meta) return null;
  if (!meta.ativo) {
    return `<div class="card off"><div class="card-h"><span class="ch-dot meta"></span>Meta Ads</div>
      <div class="off-msg">Sem veiculação na semana</div>
      ${meta.obs.map((o) => `<div class="off-obs">${esc(o.obs)}</div>`).join('')}</div>`;
  }
  return `<div class="card"><div class="card-h"><span class="ch-dot meta"></span>Meta Ads</div>
    ${linha('Investimento', meta.spend, brl, 'neutro', semR$(brl))}
    ${linha('Conversas', meta.conv, int, 'bom')}
    ${linha('Custo por conversa', meta.cpconv, brl, 'ruim', semR$(brl))}
    ${linha('Cliques no link', meta.cliques, int, 'bom')}
    ${linha('Alcance', meta.alcance, int, 'bom')}
    ${linha('CPM', meta.cpm, brl, 'ruim', semR$(brl))}
  </div>`;
}

function cardGoogle(g) {
  if (!g) return null;
  if (!g.ativo) {
    return `<div class="card off"><div class="card-h"><span class="ch-dot google"></span>Google Ads</div>
      <div class="off-msg">Sem campanha ativa</div>
      ${g.obs.map((o) => `<div class="off-obs">${esc(o.obs)}</div>`).join('')}</div>`;
  }
  return `<div class="card"><div class="card-h"><span class="ch-dot google"></span>Google Ads</div>
    ${linha('Investimento', g.spend, brl, 'neutro', semR$(brl))}
    ${linha('Conversões', g.conv.map((x) => (x == null ? x : Math.round(x))), int, 'bom')}
    ${linha('Custo por conversão', g.cpconv, brl, 'ruim', semR$(brl))}
    ${linha('Cliques', g.cliques, int, 'bom')}
    ${linha('Impressões', g.impr, int, 'bom')}
  </div>`;
}


function cardInstagram(ig) {
  if (!ig) return null;
  const novos = ig.novos_seguidores;
  const fmtNovos = (n) => (n > 0 ? '+' : '') + int(n);
  const semInsights = !ig.alcance || ig.alcance[0] == null;
  return `<div class="card"><div class="card-h"><span class="ch-dot ig"></span>Instagram</div>
    ${semInsights ? '' : linha('Alcance', ig.alcance, int, 'bom')}
    ${semInsights ? '' : linha('Visualizações', ig.visualizacoes, int, 'bom')}
    ${semInsights ? '' : linha('Visitas ao perfil', ig.visitas_perfil, int, 'bom')}
    ${linha('Novos seguidores', novos, fmtNovos, 'bom')}
    ${semInsights ? linha('Seguidores', ig.seguidores, int, 'bom') : ''}
    ${semInsights ? '' : `<div class="card-note">${int(v0(ig.seguidores))} seguidores no total</div>`}
  </div>`;
}

function cardOrganicos(d) {
  const blocos = [];
  if (d.facebook) {
    blocos.push(`<div class="sub-h">Página do Facebook</div>
      ${linha('Alcance da página', d.facebook.alcance, int, 'bom')}
      ${linha('Visualizações', d.facebook.visualizacoes, int, 'bom')}`);
  }
  if (d.youtube) {
    blocos.push(`<div class="sub-h">YouTube</div>
      ${linha('Visualizações', d.youtube.visualizacoes, int, 'bom')}`);
  }
  if (d.google_meu_negocio) {
    const g = d.google_meu_negocio;
    blocos.push(`<div class="sub-h">Google Meu Negócio</div>
      ${linha('Novas avaliações', g.avaliacoes, int, 'bom')}
      ${linha('Nota média', g.nota_media, (n) => nf(n, 1), 'bom')}
      ${linha('Sem resposta', g.aguardando_resposta, int, 'ruim')}
      ${linha('Visualizações', g.visualizacoes, int, 'bom')}`);
  }
  if (!blocos.length) return null;
  return `<div class="card"><div class="card-h"><span class="ch-dot org"></span>Outros canais</div>${blocos.join('')}</div>`;
}

function blocoMarca(m, indice) {
  const cards = [cardMeta(m.meta), cardGoogle(m.google), cardInstagram(m.d.instagram), cardOrganicos(m.d)].filter(Boolean);
  const colunas = cards.map((c) => (c.startsWith('<div class="card off"') ? '0.72fr' : '1fr')).join(' ');
  const atencao = m.d.atencao || [];
  const ativos = (x) => x && x.ativo;
  const notas = [
    ...(ativos(m.meta) ? m.meta.notas.map((n) => `Meta: ${n}`) : []),
    ...(ativos(m.meta) ? m.meta.obs.map((o) => `Meta (${o.conta}): ${o.obs}`) : []),
    ...(ativos(m.google) ? m.google.notas.map((n) => `Google: ${n}`) : []),
    ...(ativos(m.google) ? m.google.obs.map((o) => `Google (${o.conta}): ${o.obs}`) : []),
    ...(m.d.instagram && m.d.instagram.obs ? [`Instagram: ${m.d.instagram.obs}`] : []),
    ...(m.d.facebook && m.d.facebook.obs ? [m.d.facebook.obs] : []),
    ...(m.d.youtube && m.d.youtube.obs ? [m.d.youtube.obs] : []),
    ...(m.d.google_meu_negocio && m.d.google_meu_negocio.obs ? [m.d.google_meu_negocio.obs] : []),
  ];
  return `<section class="brand">
    <div class="brand-h">
      <div>
        <div class="brand-idx">${String(indice).padStart(2, '0')}</div>
        <h2>${esc(m.cfg.nome)}</h2>
        <div class="seg">${esc(m.cfg.segmento || '')}</div>
      </div>
      <div class="brand-kpis">
        <div><span class="k-lbl">Investimento</span><span class="k-val">${brl(m.invest[0], 0)}</span></div>
        <div><span class="k-lbl">Contatos</span><span class="k-val">${int(m.contatos[0])}</span>${pill(m.contatos, 'bom')}</div>
      </div>
    </div>
    <p class="leitura">${rich(m.d.leitura || '')}</p>
    <div class="cards" style="grid-template-columns:${colunas}">${cards.join('')}</div>
    <div class="brand-foot">
      ${notas.length ? `<div class="notas"><span class="nt-tag">Notas</span>${notas.map(esc).join(' · ')}</div>` : ''}
      ${
        atencao.length
          ? `<div class="atencao"><span class="at-tag">Atenção</span>${atencao.map((a) => `<span class="at-item">${esc(a)}</span>`).join('')}</div>`
          : ''
      }
    </div>
  </section>`;
}

// ---------- páginas ----------
const S = dados.semana;
const periodoAtual = `${dataBR(S.atual.inicio)} a ${dataBR(S.atual.fim)}`;
const periodoAnt = `${dataBR(S.anterior.inicio)} a ${dataBR(S.anterior.fim)}`;
const ano = S.atual.fim.slice(0, 4);
const R = dados.resumo || {};
let numPagina = 1;

const topo = () => `<div class="topbar">${logo()}<div class="top-r"><strong>Report semanal</strong><span>${periodoAtual}/${ano}</span></div></div>`;
const rodape = () => {
  numPagina += 1;
  return `<div class="footer"><span><strong>Grupo Opera.</strong> · Report semanal · ${periodoAtual}/${ano}</span><span>${String(numPagina).padStart(2, '0')}</span></div>`;
};

function capa() {
  const d = R.destaque || {};
  const deltaInvest = variacao(tot.invest);
  return `<div class="page cover">
    <div class="glow"></div>
    ${logo('lg')}
    <div class="cover-main">
      <div class="eyebrow"><span class="bar"></span>${esc(R.eyebrow || 'Report semanal')}</div>
      <h1>${(R.manchete || []).map((l, i) => `<span class="${i ? 'l2' : 'l1'}">${rich(l)}</span>`).join('')}</h1>
      <p class="lead">${rich(R.subtitulo || '')}</p>
      <div class="chips">
        <span class="chip">Semana anterior · ${periodoAnt}</span>
        <span class="chip on">Esta semana · ${periodoAtual}</span>
      </div>
      <div class="brand-list">${grupo.marcas.map((m) => `<span>${esc(m.nome)}</span>`).join('')}</div>
    </div>
    ${
      d.numero
        ? `<div class="highlight">
      <div class="hl-num"><span>${esc(d.numero)}</span><small>${esc(d.rotulo || '')}</small></div>
      <div class="hl-txt"><div class="eyebrow sm">Destaque da semana</div><h3>${rich(d.titulo || '')}</h3><p>${rich(d.texto || '')}</p></div>
    </div>`
        : ''
    }
    <div class="kpi-strip">
      <div><b>${brlCompacto(tot.invest[0])}</b><span>investidos em mídia na semana (${deltaInvest == null ? '' : (deltaInvest > 0 ? '+' : '−') + nf(Math.abs(deltaInvest), 0, 1) + '% vs. anterior'})</span></div>
      <div><b>${int(tot.convMeta[0])} <em>conversas</em></b><span>iniciadas pelos anúncios Meta (anterior: ${int(tot.convMeta[1])})</span></div>
      <div><b>${brl(tot.cpconvMeta[0])}</b><span>custo médio por conversa no Meta (anterior: ${brl(tot.cpconvMeta[1])})</span></div>
      <div><b>${int(tot.convGoogle[0])} <em>conversões</em></b><span>no Google Ads (anterior: ${int(tot.convGoogle[1])})</span></div>
    </div>
  </div>`;
}

function panorama() {
  const linhas = marcas
    .map((m) => {
      const meta = m.meta && m.meta.ativo ? m.meta : null;
      const g = m.google && m.google.ativo ? m.google : null;
      const ig = m.d.instagram;
      const cel = (val, p) => `<td><div class="tv">${val}</div>${p || ''}</td>`;
      return `<tr>
        <td class="tn"><strong>${esc(m.cfg.nome)}</strong><span>${esc(m.cfg.segmento || '')}</span></td>
        ${cel(m.invest[0] ? brl(m.invest[0], 0) : '<span class="na">sem mídia</span>', m.invest[0] ? pill(m.invest, 'neutro') : '')}
        ${cel(meta ? int(meta.conv[0]) : '<span class="na">—</span>', meta ? pill(meta.conv, 'bom') : '')}
        ${cel(meta ? brl(meta.cpconv[0]) : '<span class="na">—</span>', meta ? pill(meta.cpconv, 'ruim') : '')}
        ${cel(g ? int(g.conv[0]) : '<span class="na">—</span>', g && g.conv[0] ? pill(g.conv, 'bom') : '')}
        ${cel(ig && ig.alcance && ig.alcance[0] != null ? int(ig.alcance[0]) : '<span class="na">—</span>', ig && ig.alcance ? pill(ig.alcance, 'bom') : '')}
      </tr>`;
    })
    .join('');

  const totalRow = `<tr class="total">
    <td class="tn"><strong>Grupo Opera</strong><span>${marcas.length} marcas</span></td>
    <td><div class="tv">${brl(tot.invest[0], 0)}</div>${pill(tot.invest, 'neutro')}</td>
    <td><div class="tv">${int(tot.convMeta[0])}</div>${pill(tot.convMeta, 'bom')}</td>
    <td><div class="tv">${brl(tot.cpconvMeta[0])}</div>${pill(tot.cpconvMeta, 'ruim')}</td>
    <td><div class="tv">${int(tot.convGoogle[0])}</div>${pill(tot.convGoogle, 'bom')}</td>
    <td><div class="tv">—</div></td>
  </tr>`;

  // gráfico: contatos (conversas Meta + conversões Google) por marca
  const ordenadas = [...marcas].sort((a, b) => b.contatos[0] - a.contatos[0]);
  const maxV = Math.max(...marcas.map((m) => Math.max(m.contatos[0], m.contatos[1])), 1);
  const escala = (n) => (n / maxV) * 100;
  const barras = ordenadas
    .map((m) => {
      const cm = m.meta && m.meta.ativo ? m.meta.conv[0] || 0 : 0;
      const cg = m.google && m.google.ativo ? Math.round(m.google.conv[0] || 0) : 0;
      return `<div class="bar-row">
        <div class="bar-lbl">${esc(m.cfg.nome)}</div>
        <div class="bar-track">
          <div class="bar-seg meta" style="width:${escala(cm)}%"></div><div class="bar-seg google" style="width:${escala(cg)}%"></div>
          ${m.contatos[1] ? `<div class="bar-prev" style="left:${escala(m.contatos[1])}%"></div>` : ''}
        </div>
        <div class="bar-val"><strong>${int(m.contatos[0])}</strong><span>ant. ${int(m.contatos[1])}</span></div>
      </div>`;
    })
    .join('');

  const cpm = variacao(tot.cpmMeta);
  return `<div class="page inner">
    ${topo()}
    <div class="sec-h"><div class="eyebrow dark"><span class="num">01</span>Panorama do grupo</div>
      <h2>Todas as marcas, <span class="hl">lado a lado</span></h2>
      <p>Semana de ${periodoAtual} comparada com ${periodoAnt}. ${esc(S.contexto || '')} O CPM médio no Meta foi de ${brl(tot.cpmMeta[1])} para ${brl(tot.cpmMeta[0])} (${cpm > 0 ? '+' : '−'}${nf(Math.abs(cpm), 0, 1)}%). ${rich(R.panorama || '')}</p>
    </div>
    <table class="pan">
      <thead><tr><th>Marca</th><th>Investimento<br><small>Meta + Google</small></th><th>Conversas<br><small>Meta Ads</small></th><th>Custo por<br><small>conversa</small></th><th>Conversões<br><small>Google Ads</small></th><th>Alcance<br><small>Instagram</small></th></tr></thead>
      <tbody>${linhas}${totalRow}</tbody>
    </table>
    <div class="chart">
      <div class="chart-h"><h3>Contatos gerados por marca</h3><p>Conversas iniciadas pelos anúncios Meta + conversões do Google Ads, nesta semana. O traço marca a semana anterior.</p>
        <div class="legend"><span><i class="meta"></i>Meta Ads (conversas)</span><span><i class="google"></i>Google Ads (conversões)</span><span><i class="prev"></i>Semana anterior</span></div>
      </div>
      ${barras}
    </div>
    <div class="fonte">Fonte: ${esc(dados.fonte)}. Coletado em ${dataBR(dados.coletado_em)}/${dados.coletado_em.slice(0, 4)}${dados.nota_coleta ? ` (${esc(dados.nota_coleta)})` : ''}. Setas verdes indicam melhora e vermelhas, piora (em custos, cair é melhora). Investimento sem cor: variação apenas informativa.${R.nota_panorama ? ' ' + esc(R.nota_panorama) : ''}</div>
    ${rodape()}
  </div>`;
}

function paginasMarcas() {
  const paginas = [];
  for (let i = 0; i < marcas.length; i += 2) paginas.push(marcas.slice(i, i + 2));
  return paginas
    .map((par, pi) => {
      const blocos = par.map((m, j) => blocoMarca(m, pi * 2 + j + 1)).join('');
      const ultima = pi === paginas.length - 1;
      const sec =
        pi === 0
          ? `<div class="sec-h compact"><div class="eyebrow dark"><span class="num">02</span>Marca a marca</div></div>`
          : '';
      return `<div class="page inner">
      ${topo()}
      ${sec}
      <div class="brands">${blocos}${ultima && par.length === 1 ? proximosPassos() : ''}</div>
      ${rodape()}
    </div>`;
    })
    .join('');
}

function proximosPassos() {
  const itens = R.proximos || [];
  if (!itens.length) return '';
  return `<section class="next">
    <div class="eyebrow dark"><span class="num">03</span>Próximos passos</div>
    <h2>O que fazer <span class="hl">nesta semana</span></h2>
    <div class="next-grid">${itens
      .map(
        (p, i) => `<div class="next-card"><div class="nc-n">PRÓXIMO ${String(i + 1).padStart(2, '0')}</div><h4>${esc(p.titulo)}</h4><p>${esc(p.texto)}</p></div>`
      )
      .join('')}</div>
    <div class="fonte">Conversas = conversas por mensagem (WhatsApp, Direct, Messenger) iniciadas a partir dos anúncios Meta. Conversões Google = ações configuradas como conversão na conta. Contatos = conversas Meta + conversões Google. CPM = investimento ÷ impressões × 1.000.</div>
  </section>`;
}

// estilo específico do report semanal (o estilo base vem de ../lib/comum.js)
const CSS = `
/* tabela panorama */
table.pan{width:100%;border-collapse:collapse;font-size:8pt}
.pan th{font-family:'Sora',sans-serif;font-size:6.5pt;letter-spacing:.06em;text-transform:uppercase;color:#fff;background:var(--navy);text-align:right;padding:2.5mm 2.5mm;font-weight:600;line-height:1.3}
.pan th small{font-size:6pt;color:#c9d4fb;text-transform:none;letter-spacing:0;font-weight:400}
.pan th:first-child{text-align:left;border-radius:8px 0 0 0}
.pan th:last-child{border-radius:0 8px 0 0}
.pan td{padding:1.35mm 2.5mm;border-bottom:1px solid var(--line);text-align:right;vertical-align:middle}
.pan td .tv{font-weight:700;font-size:9pt;color:var(--ink)}
.pan td .dl{margin-top:.3mm}
.pan td.tn{text-align:left}
.pan td.tn strong{display:block;font-size:8.5pt}
.pan td.tn span{font-size:6.5pt;color:var(--muted)}
.pan .na{color:#a3abc8;font-weight:500;font-family:'Inter',sans-serif;font-size:7.5pt}
.pan tr:nth-child(even) td{background:#fafbfe}
.pan tr.total td{background:var(--soft);border-top:2px solid var(--navy);border-bottom:0}
.pan tr.total td .tv{color:var(--navy)}

/* gráfico */
.chart{margin-top:4.5mm;border:1px solid var(--line);border-radius:12px;padding:4mm 6mm 3mm}
.chart-h h3{font-size:11pt;font-weight:700}
.chart-h p{font-size:7.5pt;color:var(--muted);margin:1mm 0 2mm}
.legend{display:flex;gap:12px;font-size:7pt;color:var(--muted);margin-bottom:3mm}
.legend i{display:inline-block;width:9px;height:9px;border-radius:2px;margin-right:4px;vertical-align:-1px}
.legend i.meta,.bar-seg.meta{background:var(--navy)}
.legend i.google,.bar-seg.google{background:var(--orange)}
.legend i.prev{width:2px;height:11px;background:var(--ink);border-radius:0}
.bar-row{display:grid;grid-template-columns:36mm 1fr 18mm;align-items:center;gap:3mm;height:5.6mm}
.bar-lbl{font-size:7.5pt;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.bar-track{position:relative;height:3.6mm;background:var(--soft);border-radius:3px;display:flex}
.bar-seg{height:100%}
.bar-seg.meta{border-radius:3px 0 0 3px}
.bar-seg:last-of-type{border-radius:0 3px 3px 0}
.bar-prev{position:absolute;top:-1mm;bottom:-1mm;width:2px;background:var(--ink);margin-left:-1px}
.bar-val{font-size:7pt;color:var(--muted);display:flex;gap:4px;align-items:baseline}
.bar-val strong{font-family:'Poppins',sans-serif;font-size:9pt;color:var(--ink)}

.brands{display:flex;flex-direction:column;gap:5mm;margin-top:5mm}
.brand{border:1px solid var(--line);border-radius:14px;padding:4.5mm 5.5mm 4mm;height:124mm;display:flex;flex-direction:column}
.sec-h.compact + .brands .brand{height:119mm}
.brand-foot{margin-top:auto;padding-top:2.5mm;display:flex;flex-direction:column;gap:1.8mm}
.brand-h{display:flex;justify-content:space-between;align-items:flex-start}
.brand-h>div:first-child{display:flex;align-items:baseline;gap:3mm;flex-wrap:wrap}
.brand-idx{font-size:9pt;font-weight:800;color:var(--orange)}
.brand h2{font-size:15pt;font-weight:800;letter-spacing:-.02em;line-height:1.1}
.seg{font-family:'Sora',sans-serif;font-size:6.5pt;letter-spacing:.2em;text-transform:uppercase;color:var(--muted);width:100%;margin-left:calc(3mm + 9pt)}
.brand-kpis{display:flex;gap:6mm;text-align:right}
.brand-kpis>div{display:flex;flex-direction:column;align-items:flex-end}
.leitura{font-size:8.3pt;line-height:1.45;margin:2.5mm 0 3mm;padding-left:3mm;border-left:3px solid var(--orange);color:#26325e}
.cards.cols-1{grid-template-columns:1fr}
.cards.cols-2{grid-template-columns:repeat(2,1fr)}
.cards.cols-3{grid-template-columns:repeat(3,1fr)}
.cards.cols-4{grid-template-columns:repeat(4,1fr)}
`;

const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8">
<title>Grupo Opera · Report semanal ${periodoAtual}/${ano}</title>
${FONTES}
<style>${CSS_BASE}${CSS}</style></head><body>
${capa()}
${panorama()}
${paginasMarcas()}
</body></html>`;

(async () => {
  const outDir = path.join(ROOT, 'pdf');
  fs.mkdirSync(outDir, { recursive: true });
  const pdfPath = path.join(outDir, `Report_Semanal_Grupo_Opera_${S.atual.inicio}_a_${S.atual.fim}.pdf`);
  await gerarPdf(html, pdfPath);
  console.log('PDF gerado:', path.relative(process.cwd(), pdfPath));
})();
