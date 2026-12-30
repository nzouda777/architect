// Aucune action, aucune route, aucune page privée n'échappe au cadre d'accès. Un lot = un fichier dans `tests/acces/`.
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { t } from "@/server/db";
import { RECENSEMENT, type ActionServeur, type Fiche, type PropsPage } from "@/server/acces/cadre";
import { lireAdulte, lireEleve } from "@/server/acces/identite";
import { visiteCourante } from "@/server/acces/visite";
import type { Cas, CasDuLot, Personne } from "../acces/types";
import { creerMonde, proprietaire, type Monde } from "./monde";
import { adulteConnecte, eleveConnecte, equipeConnectee } from "./sessions";
import { Visiteur } from "./visiteur";

const RACINE = join(import.meta.dirname, "../..");
const parcourir = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? parcourir(join(d, e.name)) : /\.tsx?$/.test(e.name) ? [join(d, e.name)] : []));
const FICHIERS = parcourir(join(RACINE, "src"));
const VERBES = ["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"];
/** Préfixes où une page doit toujours reconnaître une personne. */
const PRIVE = /^\/(?:enseignant|famille|ecole|admin|eleve|compte|\[espace\])(?:\/|$)/;
/** Pages privées ouvertes à tous, avec leur raison. */
const EXCEPTIONS: Record<string, string> = { "/compte/supprimer/confirme": "Le compte vient d'être fermé : il n'y a plus de session" };

type Porteur = { [RECENSEMENT]?: Fiche };
interface Entree {
  fiche: Fiche;
  f: unknown;
  lieu: string;
}
const trouves: Entree[] = [];
const manques: string[] = [];
const cas: CasDuLot = {};
let m: Monde;

const cheminDe = (f: string) => `/${relative(join(RACINE, "src/app"), f).replace(/(?:^|\/)(?:page|route)\.tsx?$/, "").split("/").filter((s) => s && !/^\(.*\)$/.test(s)).join("/")}`;

beforeAll(async () => {
  for (const f of FICHIERS) {
    const texte = readFileSync(f, "utf8");
    const lieu = relative(RACINE, f);
    const noter = (nom: string, v: unknown, sorte: Fiche["sorte"]) => {
      const fiche = (v as Porteur | undefined)?.[RECENSEMENT];
      if (fiche?.sorte === sorte) trouves.push({ fiche, f: v, lieu });
      else manques.push(`${lieu} : ${nom} n'utilise pas definir${sorte[0]!.toUpperCase()}${sorte.slice(1)}`);
    };
    if (/^\s*(?:(?:\/\/.*|\/\*[\s\S]*?\*\/)\s*)*["']use server["']/.test(texte)) for (const [nom, v] of Object.entries((await import(f)) as object)) noter(nom, v, "action");
    else if (/["']use server["']/.test(texte)) manques.push(`${lieu} : une action écrite dans un composant n'est pas contrôlée`);
    if (/\/app\/(?:.*\/)?route\.ts$/.test(f)) for (const [nom, v] of Object.entries((await import(f)) as object)) if (VERBES.includes(nom)) noter(nom, v, "route");
    if (/\/app\/(?:.*\/)?page\.tsx$/.test(f)) {
      const chemin = cheminDe(f);
      const page = ((await import(f)) as { default: unknown }).default;
      const fiche = (page as Porteur)[RECENSEMENT];
      if (fiche) {
        noter("page", page, "page");
        if (PRIVE.test(chemin) && fiche.acces.genre === "public" && !EXCEPTIONS[chemin]) manques.push(`${lieu} : page privée ouverte à tous`);
      } else if (PRIVE.test(chemin)) manques.push(`${lieu} : une page privée passe par definirPage`);
      else if (/from "@\/server\//.test(texte)) manques.push(`${lieu} : une page qui lit le serveur passe par definirPage`);
    }
  }
  for (const f of parcourir(join(RACINE, "tests/acces"))) if (!f.endsWith("types.ts")) Object.assign(cas, ((await import(f)) as { cas: CasDuLot }).cas);
  const p = await proprietaire();
  m = await creerMonde(p);
  // Le Studio enregistre un jeu « paires » : ce fichier prépare son modèle lui-même, sans compter sur l'ordre des autres.
  await p.db.insert(t.gameTemplates).values({ slug: "paires", name: "paires", islandName: "paires", subjectsLabel: "Toutes", archipelago: 1, position: 90 }).onConflictDoNothing();
  await p.db.update(t.users).set({ spaces: ["enseignant"] }).where(eq(t.users.id, m.bruno));
  await p.fermer();
}, 120_000);

describe("recensement", () => {
  it("chaque action, route et page privée passe par le cadre", () => expect(manques).toEqual([]));
  it("chaque nom est unique, et suit « lot.verbe »", () => {
    const noms = trouves.map((x) => x.fiche.nom);
    expect(noms.filter((n, i) => noms.indexOf(n) !== i)).toEqual([]);
    expect(noms.filter((n) => !/^[a-z]+\.[A-Za-z0-9]+$/.test(n))).toEqual([]);
  });
  it("chaque porte privée a ses cas dans tests/acces/<lot>.ts", () => {
    const prives = trouves.filter((x) => x.fiche.acces.genre !== "public");
    expect(prives.filter((x) => !cas[x.fiche.nom]).map((x) => `cas manquant : ${x.fiche.nom} (${x.lieu})`)).toEqual([]);
    expect(prives.filter((x) => x.fiche.ligne !== "autre" in (cas[x.fiche.nom] ?? {}) && x.fiche.ligne).map((x) => `« autre » manque : ${x.fiche.nom}`)).toEqual([]);
    const noms = new Set(prives.map((x) => x.fiche.nom));
    expect(Object.keys(cas).filter((n) => !noms.has(n)).map((n) => `cas sans porte : ${n}`)).toEqual([]);
  });
  it("chaque porte publique dit sa raison ; chaque action et chaque route a une limite", () => {
    for (const { fiche } of trouves) {
      if (fiche.acces.genre === "public") expect(fiche.acces.raison.length, fiche.nom).toBeGreaterThan(5);
      if (fiche.sorte !== "page") expect(fiche.limite, fiche.nom).toBeTruthy();
    }
  });
});

// ---------------------------------------------------------------- Attaques jouées sur chaque porte

const COMPTES: Record<Personne, "enseignant" | "famille" | "ecole" | "equipe" | "eleve"> = { anne: "enseignant", bruno: "enseignant", direction: "ecole", autreDirection: "ecole", parentAna: "famille", parentBen: "famille", admin: "equipe", support: "equipe", finance: "equipe", relecture: "equipe", ana: "eleve", ben: "eleve" };
const ouverts = new Map<Personne, Visiteur>();
async function connecter(qui: Personne): Promise<Visiteur> {
  const deja = ouverts.get(qui);
  if (deja) {
    const vivant = await deja.lire(async () => (COMPTES[qui] === "eleve" ? (await lireEleve(await visiteCourante())) !== null : (await lireAdulte(await visiteCourante())).etat === "ouverte"));
    if (vivant) return deja;
  }
  const genre = COMPTES[qui];
  const v = genre === "eleve" ? (await eleveConnecte(m[qui])).v : genre === "equipe" ? (await equipeConnectee(m.courriel(qui))).v : await adulteConnecte(m.courriel(qui.toLowerCase()), genre);
  ouverts.set(qui, v);
  return v;
}

type Issue = "passe" | "session" | "refus" | "verification" | "autre";
async function jouer(x: Entree, v: Visiteur, donnees: Record<string, unknown>, c?: Cas, entetes?: Record<string, string>): Promise<{ issue: Issue; detail: unknown }> {
  const parChemin = (vers: string): Issue => (/^\/connexion(?:\?|$|\/session-fermee)|^\/classe$/.test(vers) ? "session" : vers === "/acces-refuse" ? "refus" : vers.startsWith("/admin/verification") ? "verification" : "passe");
  if (x.fiche.sorte === "action") {
    const r = await v.action(x.f as ActionServeur<unknown>, donnees, entetes);
    if (r.vers) return { issue: parChemin(r.vers), detail: r.vers };
    const e = r.reponse!.etat;
    return { issue: e === "ok" ? "passe" : e === "session" ? "session" : e === "refuse" ? "refus" : e === "verification" || e === "confirmation" ? "verification" : "autre", detail: r.reponse };
  }
  if (x.fiche.sorte === "page") {
    const r = await v.page(x.f as (p: PropsPage) => Promise<never>, donnees as Record<string, string>, {}, entetes);
    if (r.introuvable) return { issue: "refus", detail: "introuvable" };
    return r.vers ? { issue: parChemin(r.vers), detail: r.vers } : { issue: "passe", detail: "page" };
  }
  const methode = c?.methode ?? "GET";
  const r = await v.route(x.f as never, { methode, params: donnees as Record<string, string>, ...(methode === "GET" ? {} : { corps: donnees }), entetes });
  return { issue: r.status < 400 ? "passe" : r.status === 404 || r.status === 403 ? "refus" : r.status === 401 ? "session" : "autre", detail: r.status };
}

/** Qui n'a rien à faire là, d'après la règle d'accès elle-même. */
function intrus({ acces }: Fiche): Personne[] {
  switch (acces.genre) {
    case "public":
      return [];
    case "eleve":
      return ["anne", "parentAna"];
    case "adulte":
      return acces.espace === "enseignant" ? ["ana", "parentAna", "direction"] : acces.espace === "famille" ? ["ana", "bruno", "direction"] : acces.espace === "ecole" ? ["ana", "bruno", "parentAna"] : ["ana", "parentAna"];
    case "equipe":
      return ["ana", "bruno", "direction", ...(["admin", "support", "finance", "relecture"] as const).filter((r) => !acces.roles.includes(r === "admin" ? "administration" : r))];
    case "verification":
      return ["ana", "bruno"];
    case "connecte":
      return ["ana"];
  }
}
const permis = ({ acces }: Fiche): Personne => {
  if (acces.genre === "eleve") return "ana";
  if (acces.genre === "adulte") return ({ enseignant: "anne", famille: "parentAna", ecole: "direction", choisi: "anne" } as const)[acces.espace];
  if (acces.genre === "equipe") return acces.roles.includes("administration") ? "admin" : (acces.roles[0] as Personne);
  return acces.genre === "verification" ? "admin" : "parentBen";
};
const prives = () => trouves.filter((x) => x.fiche.acces.genre !== "public" && cas[x.fiche.nom]);

describe("attaques sur chaque porte", () => {
  it("sans session", async () => {
    for (const x of prives()) {
      const c = cas[x.fiche.nom]!;
      const r = await jouer(x, new Visiteur(), await c.valide(m), c);
      expect(r, x.fiche.nom).toMatchObject({ issue: "session" });
    }
  }, 300_000);
  it("mauvais rôle", async () => {
    for (const x of prives()) {
      const c = cas[x.fiche.nom]!;
      for (const qui of intrus(x.fiche)) expect(await jouer(x, await connecter(qui), await c.valide(m), c), `${x.fiche.nom} par ${qui}`).toMatchObject({ issue: "refus" });
    }
  }, 300_000);
  it("bon rôle, objet d'un autre", async () => {
    for (const x of prives()) {
      const c = cas[x.fiche.nom]!;
      if ("autre" in c) expect(await jouer(x, await connecter(c.qui ?? permis(x.fiche)), await c.autre(m), c), x.fiche.nom).toMatchObject({ issue: "refus" });
    }
  }, 300_000);
  it("demande venue d'un autre site", async () => {
    for (const x of trouves) if (x.fiche.sorte === "action") expect(await jouer(x, new Visiteur(), {}, undefined, { origin: "https://pirate.ca" }), x.fiche.nom).toMatchObject({ issue: "refus" });
  }, 300_000);
  it("route de machine sans sa clé", async () => {
    for (const x of trouves) {
      if (!x.fiche.machine) continue;
      const methode = x.fiche.machine === "signature" ? "POST" : "GET";
      for (const entetes of [{}, { authorization: "Bearer undefined" }, { authorization: "Bearer " }] as Record<string, string>[]) {
        const r = await new Visiteur().route(x.f as never, { methode, entetes, ...(methode === "POST" ? { corps: {} } : {}) });
        expect(r.status, x.fiche.nom).toBeGreaterThanOrEqual(400);
      }
    }
  });
  it("la demande permise passe : les refus ci-dessus prouvent donc quelque chose", async () => {
    for (const x of prives()) {
      const c = cas[x.fiche.nom]!;
      expect(await jouer(x, await connecter(c.qui ?? permis(x.fiche)), await c.valide(m), c), x.fiche.nom).toMatchObject({ issue: "passe" });
    }
  }, 300_000);
  it("une porte publique répond proprement à une demande absurde", async () => {
    const absurde = { jeton: "x".repeat(5000), courriel: "\u0000", code: "'; drop table users; --", eleve: "1", image: "autre", suite: "//pirate.ca", all: ["callback", "../admin"] };
    for (const x of trouves) {
      if (x.fiche.acces.genre !== "public" || x.fiche.machine) continue;
      for (const d of [{}, absurde]) {
        const r = await jouer(x, new Visiteur(), x.fiche.sorte === "page" ? {} : d);
        expect(JSON.stringify(r.detail), x.fiche.nom).not.toMatch(/"erreur"|^5\d\d$|pirate/);
      }
    }
  }, 300_000);
});
