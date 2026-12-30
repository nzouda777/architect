// Lance scripts/fidelite.mjs, copié octet pour octet, en plusieurs parts simultanées, puis réunit les bilans dans .fidelite/.
// Mêmes options que fidelite.mjs, plus --parts N (3 par défaut). Le seuil et les masques restent ceux du script officiel.
import { spawn } from 'node:child_process';
import { cp, mkdir, mkdtemp, readFile, readdir, rename, rm, symlink, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const RACINE = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const prendre = (n) => { const i = args.indexOf('--' + n); return i < 0 ? undefined : args.splice(i, 2)[1]; };
if (!args.includes("--app")) args.push("--app", process.env.APP_URL ?? "http://localhost:3100");
const parts = Number(prendre('parts') ?? 3);
const choix = (prendre('ecran') ?? '').split(',').filter(Boolean), groupe = prendre('groupe');
let liste = JSON.parse(await readFile(join(RACINE, 'reference/ecrans.json'), 'utf8'));
if (choix.length) liste = liste.filter((e) => choix.includes(e.ecran));
if (groupe) liste = liste.filter((e) => e.groupe === groupe);
if (!liste.length) { console.error('Aucun écran ne correspond.'); process.exit(2); }

const base = await mkdtemp(join(RACINE, '.fidelite-parts-'));
const lots = Array.from({ length: Math.min(parts, liste.length) }, () => []);
liste.forEach((e, i) => lots[i % lots.length].push(e.ecran));
const enfants = new Set();
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => { enfants.forEach((e) => e.kill()); process.exit(130); });
try {
  const codes = await Promise.all(lots.map(async (lot, i) => {
    const d = join(base, String(i));
    await mkdir(join(d, 'scripts'), { recursive: true });
    await cp(join(RACINE, 'scripts/fidelite.mjs'), join(d, 'scripts/fidelite.mjs'));
    for (const n of ['reference', 'node_modules']) await symlink(join(RACINE, n), join(d, n), 'dir');
    return new Promise((ok) => {
      const p = spawn(process.execPath, [join(d, 'scripts/fidelite.mjs'), '--ecran', lot.join(','), ...args], { stdio: 'inherit' });
      enfants.add(p);
      p.on('close', (c) => { enfants.delete(p); ok(c ?? 1); });
    });
  }));
  const sortie = join(RACINE, '.fidelite');
  await rm(sortie, { recursive: true, force: true });
  await mkdir(sortie, { recursive: true });
  const bilan = [], sections = [];
  for (const i of lots.keys()) {
    const d = join(base, String(i), '.fidelite');
    for (const f of await readdir(d)) {
      if (f === 'bilan.json') bilan.push(...JSON.parse(await readFile(join(d, f), 'utf8')));
      else if (f === 'index.html') sections.push(...(await readFile(join(d, f), 'utf8')).match(/<section>.*?<\/section>/gs) ?? []);
      else await rename(join(d, f), join(sortie, f));
    }
  }
  if (bilan.length) {
    const bons = bilan.filter((r) => r.ok).length;
    sections.sort((a, b) => a.startsWith('<section><h2>OK') - b.startsWith('<section><h2>OK'));
    await writeFile(join(sortie, 'bilan.json'), JSON.stringify(bilan, null, 1));
    await writeFile(join(sortie, 'index.html'), `<!doctype html><meta charset="utf-8"><title>Fidélité</title><style>body{font:16px system-ui;margin:24px}div{display:flex;gap:12px}img{width:32%;border:1px solid #ccc;align-self:flex-start}</style><h1>${bons} écrans fidèles sur ${bilan.length}</h1>${sections.join('')}`);
    console.log(`\nTOTAL : ${bons} fidèles sur ${bilan.length}. Rapport : .fidelite/index.html`);
  }
  process.exitCode = codes.some(Boolean) ? 1 : 0;
} finally { await rm(base, { recursive: true, force: true }); }
