// usage: node render.js <html> <pdf>
const { chromium } = require('playwright');
(async () => {
  const [html, pdf] = process.argv.slice(2);
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 794, height: 1123 } });
  await p.goto('file://' + require('path').resolve(html), { waitUntil: 'networkidle' });
  await p.evaluate(() => document.fonts.ready);
  const report = await p.evaluate(() => {
    const out = [];
    document.querySelectorAll('.page').forEach((pg, i) => {
      const body = pg.querySelector('.body');
      if (!body) { out.push(`p${i + 1}: cover`); return; }
      const over = () => {
        const ftr = pg.querySelector('.ftr');
        const limit = ftr.getBoundingClientRect().top - 3;
        let maxB = 0;
        body.querySelectorAll(':scope > *').forEach(el => { maxB = Math.max(maxB, el.getBoundingClientRect().bottom); });
        return maxB - limit;
      };
      const removed = [];
      const opts = [...body.querySelectorAll('.opt')].sort((a, b) => (+b.dataset.opt) - (+a.dataset.opt));
      let z = 1;
      const tryZoom = () => { z = 1; body.style.zoom = 1; while (over() > 0 && z > 0.92) { z = +(z - 0.02).toFixed(2); body.style.zoom = z; } return over() <= 0; };
      if (!tryZoom()) {
        for (const o of opts) { removed.push((o.querySelector('h3,h4')||o).textContent.trim().slice(0, 28)); o.remove(); if (tryZoom()) break; }
      }
      while (over() > 0 && z > 0.8) { z = +(z - 0.02).toFixed(2); body.style.zoom = z; }
      const o = over();
      out.push(`p${i + 1}: ${o > 0 ? 'OVERFLOW ' + Math.round(o) : 'free ' + Math.round(-o)}px` + (removed.length ? ` | removed: ${removed.join(' / ')}` : '') + (z < 1 ? ` | zoom ${z}` : ''));
    });
    return out;
  });
  console.log(report.join('\n'));
  await p.pdf({ path: pdf, format: 'A4', printBackground: true, margin: { top: 0, right: 0, bottom: 0, left: 0 } });
  await b.close();
})();
