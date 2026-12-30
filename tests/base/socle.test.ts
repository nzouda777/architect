// Les données livrées avec le projet : elles suffisent, se relancent, et n'écrasent rien.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { SCHEMAS } from "@/jeux/contenu/schemas";
import { texteAccord } from "@/server/acces/textes-accord";
import { t } from "@/server/db";
import { JEUX } from "@/server/db/demo/contenu";
import { JEUX_ARCHITECT, MODELES, semerSocle, VERSIONS_ACCORD, versionModele } from "@/server/db/socle";
import { proprietaire, type Proprietaire } from "./monde";

let p: Proprietaire;
beforeAll(async () => {
  p = await proprietaire();
});
afterAll(() => p.fermer());
const semer = (accords?: typeof VERSIONS_ACCORD) => p.db.transaction((tx) => semerSocle(tx, accords));
const une = async <T extends object>(requete: string) => (await p.client.query<T>(requete)).rows;

describe("socle", () => {
  it("remplit chaque table de référence, sans aucune personne", async () => {
    // Le recensement vient de la base : une nouvelle table lisible par tous doit être remplie ici, ou mesurée par une tâche.
    const tables = (await une<{ nom: string }>("select tablename as nom from pg_policies where policyname = 'reference_lit' order by 1")).map((x) => x.nom);
    expect(tables).toEqual(["badges", "consent_versions", "game_template_versions", "game_templates", "house_catalog", "service_checks", "service_incidents", "skills", "team_phrases"]);
    const vides: string[] = [];
    for (const nom of [...tables, "platform_settings", "games", "game_versions", "game_items"]) if (!(await une(`select 1 from "${nom}" limit 1`)).length) vides.push(nom);
    expect(vides).toEqual(["service_checks", "service_incidents"]);
    for (const nom of ["users", "students", "schools", "classes"]) expect(await une(`select 1 from "${nom}" limit 1`), nom).toEqual([]);
    expect(await une("select g.slug from game_templates g where not exists (select 1 from game_template_versions v where v.template_slug = g.slug and v.status = 'en_service')")).toEqual([]);
  });

  it("se relance sans rien doubler, et garde ce que l'équipe a changé", async () => {
    await p.db.update(t.platformSettings).set({ value: 9 }).where(eq(t.platformSettings.key, "ia.quota_gratuit"));
    await p.db.update(t.gameTemplates).set({ status: "desactive", name: "Quiz de l'équipe" }).where(eq(t.gameTemplates.slug, "quiz"));
    await p.db.update(t.houseCatalog).set({ bricks: 25, active: false }).where(eq(t.houseCatalog.slug, "erable"));
    await p.db.update(t.gameTemplateVersions).set({ status: "retiree" }).where(eq(t.gameTemplateVersions.id, versionModele("tri")));
    await p.db.insert(t.gameTemplateVersions).values({ templateSlug: "tri", version: 2, status: "en_service" });
    const lire = async () => {
      const r: Record<string, string> = {};
      for (const { nom } of await une<{ nom: string }>("select relname as nom from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r'")) r[nom] = (await une<{ h: string }>(`select md5(coalesce(string_agg(x::text, '|' order by x::text), '')) as h from "${nom}" x`))[0]!.h;
      return r;
    };
    const avant = await lire();
    await semer();
    await semer();
    expect(await lire()).toEqual(avant);
  });
});

describe("textes d'accord", () => {
  it("sont ceux de la maquette, mot pour mot", () => {
    const page = readFileSync(join(import.meta.dirname, "../../reference/html/CptAccord.html"), "utf8").replace(/<[^>]+>/g, "\n").replace(/&#39;|&apos;/g, "'");
    const lignes = new Set(page.split("\n").map((x) => x.trim()));
    for (const texte of Object.values(VERSIONS_ACCORD.at(-1)!.textes)) for (const morceau of texteAccord(texte, "4e A").split(". ")) expect(lignes.has(morceau), morceau).toBe(true);
    expect(texteAccord(VERSIONS_ACCORD[0]!.textes.partage, null)).toBe("Partager ses progrès avec son enseignante. Uniquement pour sa classe");
  });
  it("ne changent plus une fois publiés", async () => {
    // Une empreinte par version publiée. Ne corrigez jamais une empreinte : ajoutez une version et sa ligne.
    const empreintes = VERSIONS_ACCORD.map((v) => [v.version, createHash("sha256").update(JSON.stringify([v.textes.compte, v.textes.tournois, v.textes.partage])).digest("hex").slice(0, 16)]);
    expect(empreintes).toEqual([[1, "74a8a5a577f16c55"]]);
    const un = VERSIONS_ACCORD[0]!;
    const change = { ...un, textes: { ...un.textes, tournois: "Autre texte" } };
    await expect(semer([change])).rejects.toThrow("version 1 est déjà publié");
    await semer([un, { ...change, version: 2 }]);
    expect((await p.db.select({ v: t.consentVersions.version, tournois: sql<string>`${t.consentVersions.texts} ->> 'tournois'` }).from(t.consentVersions).orderBy(t.consentVersions.version))).toEqual([{ v: 1, tournois: un.textes.tournois }, { v: 2, tournois: "Autre texte" }]);
    await expect(p.db.update(t.consentVersions).set({ version: 7 })).rejects.toThrow();
  });
});

describe("contenus des jeux", () => {
  const tous = [...JEUX_ARCHITECT, ...JEUX];
  const avecSchema = (m: string): m is keyof typeof SCHEMAS => m in SCHEMAS;
  it("les modèles sans schéma sont connus : l'agent `jeux` les ajoute, et ce test suit", () => {
    expect(MODELES.map((m) => m[0]).filter((m) => !avecSchema(m))).toEqual(["tri", "phrase", "trous", "frise", "carte", "enquete", "calcul"]);
    expect(new Set(JEUX_ARCHITECT.map((x) => x.modele))).toEqual(new Set(MODELES.map((m) => m[0])));
  });
  it.each(tous.filter((x) => avecSchema(x.modele)).map((x) => [x.cle, x] as const))("%s suit le schéma de son modèle", (_, x) => {
    const r = SCHEMAS[x.modele as keyof typeof SCHEMAS].safeParse({ contenu: x.contenu ?? {}, lignes: x.lignes.map(([prompt, answer, explanation, choices]) => ({ prompt, answer, ...(choices ? { choices } : {}), ...(explanation ? { explanation } : {}) })) });
    expect(r.success ? [] : r.error.issues.map((i) => `${i.path.join(".")} : ${i.message}`)).toEqual([]);
  });
  it("une réponse à choix est toujours dans ses choix, quel que soit le modèle", () => {
    expect(tous.flatMap((x) => x.lignes.filter((l) => l[3] && !l[3].includes(l[1])).map((l) => `${x.cle} : ${l[0]}`))).toEqual([]);
  });
});
