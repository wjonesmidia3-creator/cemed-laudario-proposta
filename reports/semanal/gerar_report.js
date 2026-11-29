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
const { chromium } = require('playwright');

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
const variacao = (par) => {
  if (!par || par[0] == null || par[1] == null || par[1] === 0) return null;
  return ((par[0] - par[1]) / par[1]) * 100;
};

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

const logo = (cls = '') => `<div class="logo ${cls}">Grupo Opera<span>.</span></div>`;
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

const CSS = `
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

/* blocos de marca */
.brands{display:flex;flex-direction:column;gap:5mm;margin-top:5mm}
.brand{border:1px solid var(--line);border-radius:14px;padding:4.5mm 5.5mm 4mm;height:124mm;display:flex;flex-direction:column}
.sec-h.compact + .brands .brand{height:119mm}
.brand-foot{margin-top:auto;padding-top:2.5mm;display:flex;flex-direction:column;gap:1.8mm}
.notas{font-size:6.6pt;line-height:1.45;color:var(--muted)}
.nt-tag{font-family:'Sora',sans-serif;font-size:5.8pt;letter-spacing:.18em;text-transform:uppercase;font-weight:700;color:var(--navy);margin-right:6px}
.brand-h{display:flex;justify-content:space-between;align-items:flex-start}
.brand-h>div:first-child{display:flex;align-items:baseline;gap:3mm;flex-wrap:wrap}
.brand-idx{font-size:9pt;font-weight:800;color:var(--orange)}
.brand h2{font-size:15pt;font-weight:800;letter-spacing:-.02em;line-height:1.1}
.seg{font-family:'Sora',sans-serif;font-size:6.5pt;letter-spacing:.2em;text-transform:uppercase;color:var(--muted);width:100%;margin-left:calc(3mm + 9pt)}
.brand-kpis{display:flex;gap:6mm;text-align:right}
.brand-kpis>div{display:flex;flex-direction:column;align-items:flex-end}
.k-lbl{font-family:'Sora',sans-serif;font-size:6pt;letter-spacing:.2em;text-transform:uppercase;color:var(--muted)}
.k-val{font-size:13pt;font-weight:800;color:var(--navy);line-height:1.2}
.leitura{font-size:8.3pt;line-height:1.45;margin:2.5mm 0 3mm;padding-left:3mm;border-left:3px solid var(--orange);color:#26325e}
.cards{display:grid;gap:3mm;flex:none;align-items:stretch}
.cards.cols-1{grid-template-columns:1fr}
.cards.cols-2{grid-template-columns:repeat(2,1fr)}
.cards.cols-3{grid-template-columns:repeat(3,1fr)}
.cards.cols-4{grid-template-columns:repeat(4,1fr)}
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

const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8">
<title>Grupo Opera · Report semanal ${periodoAtual}/${ano}</title>
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Poppins:wght@600;700;800&family=Sora:wght@400;600;700&display=block" rel="stylesheet">
<style>${CSS}</style></head><body>
${capa()}
${panorama()}
${paginasMarcas()}
</body></html>`;

(async () => {
  const outDir = path.join(ROOT, 'pdf');
  fs.mkdirSync(outDir, { recursive: true });
  const base = `Report_Semanal_Grupo_Opera_${S.atual.inicio}_a_${S.atual.fim}`;
  const pdfPath = path.join(outDir, base + '.pdf');

  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.setContent(html, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  await page.pdf({ path: pdfPath, format: 'A4', printBackground: true, preferCSSPageSize: true });
  if (process.env.PREVIEW) {
    await page.setViewportSize({ width: 794, height: 1123 });
    await page.screenshot({ path: process.env.PREVIEW, fullPage: true });
  }
  await browser.close();
  console.log('PDF gerado:', path.relative(process.cwd(), pdfPath));
})();
