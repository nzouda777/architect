// Compare chaque écran de l'application à sa référence, au pixel près et au mot près.
// npm i -D @playwright/test pixelmatch pngjs && npx playwright install chromium
// node scripts/fidelite.mjs --app http://localhost:3000 [--ecran AboPaiement,PayRefus] [--groupe pay] [--largeur 390] [--seuil 0.001]
// node scripts/fidelite.mjs --captures     (images de référence seulement, dans .fidelite/)
import { createServer } from 'node:http';
import { readFile, writeFile, mkdir, rm } from 'node:fs/promises';
import { join, dirname, extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import pixelmatch from 'pixelmatch';
import { PNG } from 'pngjs';

const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i < 0 ? d : process.argv[i + 1]; };
const RACINE = join(dirname(fileURLToPath(import.meta.url)), '..');
const REF = join(RACINE, 'reference');
const SORTIE = join(RACINE, '.fidelite');
const APP = arg('app', 'http://localhost:3000').replace(/\/$/, '');
const SEUIL = Number(arg('seuil', '0.001')); // part de pixels différents admise : 0,1 %
const CAPTURES = process.argv.includes('--captures');
const choix = arg('ecran', '').split(',').filter(Boolean), groupe = arg('groupe', ''), largeur = Number(arg('largeur', 0));

let liste = JSON.parse(await readFile(join(REF, 'ecrans.json'), 'utf8'));
if (choix.length) liste = liste.filter((e) => choix.includes(e.ecran));
if (groupe) liste = liste.filter((e) => e.groupe === groupe);
if (!liste.length) { console.error('Aucun écran ne correspond.'); process.exit(2); }

const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.woff2': 'font/woff2' };
const serveur = createServer(async (q, r) => {
  const f = resolve(join(REF, decodeURIComponent(new URL(q.url, 'http://x').pathname)));
  if (!f.startsWith(REF + sep)) { r.writeHead(403).end(); return; }
  try { const d = await readFile(f); r.writeHead(200, { 'content-type': TYPES[extname(f)] ?? 'application/octet-stream' }).end(d); }
  catch { r.writeHead(404).end(); }
});
await new Promise((ok) => serveur.listen(0, '127.0.0.1', ok));
const BASE = `http://127.0.0.1:${serveur.address().port}`;

const FIGE = '*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important;scroll-behavior:auto!important}';
await rm(SORTIE, { recursive: true, force: true });
await mkdir(SORTIE, { recursive: true });
const nav = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});

async function photo(url, w) {
  const page = await nav.newPage({ viewport: { width: w, height: 800 }, deviceScaleFactor: 1, reducedMotion: 'reduce', locale: 'fr-CA', timezoneId: 'America/Toronto' });
  try {
    const rep = await page.goto(url, { waitUntil: 'load' });
    if (!rep || rep.status() >= 400) throw new Error(`réponse ${rep?.status()} pour ${url}`);
    await page.addStyleTag({ content: FIGE });
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(150);
    const image = await page.screenshot({ fullPage: true, mask: [page.locator('[data-fidelite-ignore]')], maskColor: '#FF00FF' });
    const texte = await page.evaluate(() => {
      document.querySelectorAll('[data-fidelite-ignore],nextjs-portal').forEach((e) => e.remove());
      return document.body.innerText.replace(/[\u00a0\u202f]/g, ' ').split('\n').map((x) => x.trim()).filter(Boolean);
    });
    const debord = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    return { image, texte, debord };
  } finally { await page.close(); }
}
const cadre = (src, w, h) => { const d = new PNG({ width: w, height: h }); d.data.fill(255); PNG.bitblt(src, d, 0, 0, src.width, src.height, 0, 0); return d; };

const bilan = [];
for (const e of liste) for (const w of e.largeurs) {
  if (largeur && w !== largeur) continue;
  const cle = `${e.ecran}-${w}`;
  try {
    const ref = await photo(`${BASE}/html/${e.ecran}.html`, w);
    await writeFile(join(SORTIE, `${cle}.ref.png`), ref.image);
    if (CAPTURES) continue;
    const app = await photo(`${APP}/ref/${e.ecran}`, w);
    await writeFile(join(SORTIE, `${cle}.app.png`), app.image);
    const a = PNG.sync.read(ref.image), b = PNG.sync.read(app.image);
    const L = Math.max(a.width, b.width), H = Math.max(a.height, b.height), d = new PNG({ width: L, height: H });
    const n = pixelmatch(cadre(a, L, H).data, cadre(b, L, H).data, d.data, L, H, { threshold: 0.1 });
    await writeFile(join(SORTIE, `${cle}.diff.png`), PNG.sync.write(d));
    const manque = ref.texte.filter((t) => !app.texte.includes(t)), ajout = app.texte.filter((t) => !ref.texte.includes(t));
    const part = n / (L * H), ok = part <= SEUIL && Math.abs(a.height - b.height) <= 1 && !manque.length && !ajout.length && app.debord <= 0;
    bilan.push({ cle, titre: e.titre, ok, part, hauteurs: [a.height, b.height], manque, ajout, debord: app.debord });
  } catch (err) { bilan.push({ cle, titre: e.titre, ok: false, erreur: String(err.message ?? err) }); }
  const r = bilan.at(-1);
  if (!CAPTURES || r?.cle === cle) console.log(r.ok ? 'OK    ' : 'ÉCART ', cle, r.erreur ?? `${(r.part * 100).toFixed(3)} %, hauteur ${r.hauteurs.join(' / ')}${r.manque.length ? `, texte absent : ${r.manque.slice(0, 3).join(' | ')}` : ''}${r.ajout.length ? `, texte en trop : ${r.ajout.slice(0, 3).join(' | ')}` : ''}`);
}
await nav.close(); serveur.close();

if (CAPTURES && !bilan.length) { console.log(`Images de référence dans ${SORTIE}`); process.exit(0); }
const h = (s) => String(s).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
bilan.sort((x, y) => x.ok - y.ok || (y.part ?? 1) - (x.part ?? 1));
await writeFile(join(SORTIE, 'bilan.json'), JSON.stringify(bilan, null, 1));
await writeFile(join(SORTIE, 'index.html'), `<!doctype html><meta charset="utf-8"><title>Fidélité</title><style>body{font:16px system-ui;margin:24px}section{margin:0 0 40px}div{display:flex;gap:12px}img{width:32%;border:1px solid #ccc;align-self:flex-start}</style><h1>${bilan.filter((r) => r.ok).length} écrans fidèles sur ${bilan.length}</h1>${bilan.map((r) => `<section><h2>${r.ok ? 'OK' : 'Écart'} : ${h(r.cle)}</h2><p>${h(r.erreur ?? `${(r.part * 100).toFixed(3)} %. Absent : ${r.manque.join(' | ') || 'rien'}. En trop : ${r.ajout.join(' | ') || 'rien'}.`)}</p><div>${r.erreur ? '' : ['ref', 'app', 'diff'].map((k) => `<img loading="lazy" alt="${k}" src="${r.cle}.${k}.png">`).join('')}</div></section>`).join('')}`);
const ko = bilan.filter((r) => !r.ok).length;
console.log(`\n${bilan.length - ko} écrans fidèles sur ${bilan.length}. Rapport : .fidelite/index.html`);
process.exit(ko ? 1 : 0);
