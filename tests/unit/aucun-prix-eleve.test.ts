// Un enfant ne voit aucun prix et n'atteint aucun écran de paiement.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const SRC = join(import.meta.dirname, "../../src");
const parcourir = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? parcourir(join(d, e.name)) : [join(d, e.name)]));
const trouver = (base: string) => [base, `${base}.ts`, `${base}.tsx`, join(base, "index.ts"), join(base, "index.tsx")].find((f) => existsSync(f) && statSync(f).isFile());
/** Tout le code que ces dossiers chargent, de proche en proche. Le serveur s'arrête à sa porte : il n'est pas envoyé au navigateur. */
function atteints(depart: string[]): Set<string> {
  const vus = new Set<string>();
  const suite = [...depart];
  while (suite.length) {
    const f = suite.pop()!;
    if (vus.has(f)) continue;
    vus.add(f);
    if (relative(SRC, f).startsWith("server/")) continue;
    for (const [, vers] of readFileSync(f, "utf8").matchAll(/(?:from|import)\s*\(?\s*["']([^"']+)["']/g)) {
      const cible = vers!.startsWith("@/") ? trouver(join(SRC, vers!.slice(2))) : vers!.startsWith(".") ? trouver(join(dirname(f), vers!)) : undefined;
      if (cible && /\.tsx?$/.test(cible)) suite.push(cible);
    }
  }
  return vus;
}
const depart = ["app/eleve", "app/classe", "ecrans/eleve", "ecrans/jeux"].flatMap((d) => parcourir(join(SRC, d))).filter((f) => /\.tsx?$/.test(f));
const PAIEMENT = /route\(\s*["'](?:Abo\w*|Pay\w*|Pro(?:Paiement|Ok)|Prf(?:Abonnement|Carte|Arret|Arrete)|Eco(?:Carte|Paye)\w*|Tarifs)["']/;
const ARGENT = /\d\s*(?:\$|dollars?\b)|\bprix (?:de|par|:)|\babonne|\bs'abonner|\bforfait|\bacheter\b|\bfacture/i;

describe("aucun prix dans un écran élève", () => {
  it("le contrôle voit bien les écrans élève, et reconnaît un prix", () => {
    expect(depart.length).toBeGreaterThan(20);
    for (const x of ["6,99 $", "8\u00a0$ par mois", "Abonne-toi", "Acheter"]) expect(x).toMatch(ARGENT);
  });
  it("aucun ne charge un écran, un geste ou une donnée de paiement", () => {
    const interdits = [...atteints(depart)].map((f) => relative(SRC, f)).filter((f) => /^ecrans\/pay\/|^server\/paiement\/|^server\/actions\/pay|^fixtures\/pay/.test(f));
    expect(interdits).toEqual([]);
  });
  it("aucun ne mène à une adresse de paiement ou de tarifs", () => {
    expect(depart.filter((f) => PAIEMENT.test(readFileSync(f, "utf8"))).map((f) => relative(SRC, f))).toEqual([]);
  });
  it.each(["eleve", "jeux"])("aucun texte de %s.json ne parle d'argent", (lot) => {
    const lignes = readFileSync(join(SRC, `messages/fr-CA/${lot}.json`), "utf8").split("\n");
    // La maquette dit à l'enfant que rien ne s'achète : cette phrase-là reste.
    expect(lignes.filter((l) => ARGENT.test(l.replace("On ne peut pas les acheter.", "")))).toEqual([]);
  });
});
