// pnpm exec tsx --tsconfig scripts/tsconfig.json scripts/exports-exemples.ts <dossier>
// Écrit un fichier par type de jeu et par format, avec du contenu inventé, pour les ouvrir et les regarder.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { FABRIQUES, type FormatFichier } from "../src/server/exports/fabrique";
import { FICHES } from "../tests/aide/fiches";

const dossier = process.argv[2];
if (!dossier) throw new Error("Donnez un dossier");
mkdirSync(dossier, { recursive: true });
for (const [nom, fiche] of Object.entries(FICHES))
  for (const format of Object.keys(FABRIQUES) as FormatFichier[]) {
    const { contenu, pages } = await FABRIQUES[format]!(fiche, { corrige: true, gros: false, niveaux: true });
    writeFileSync(join(dossier, `${nom}.${format}`), contenu);
    console.log(`${nom}.${format} : ${pages}`);
  }
