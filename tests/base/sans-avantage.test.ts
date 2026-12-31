// Payer n'aide jamais à gagner : ni points, ni briques, ni classement, ni tournoi. Prouvé dans le code, dans la base, et en jouant.
import { readdirSync, readFileSync, statSync, existsSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { eq, like } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { EtatPartie } from "@/jeux/partie";
import { ajouterJours, jourIso } from "@/i18n/dates-prof";
import { depart, avancer, type Source } from "@/jeux/moteur";
import { reglesDe } from "@/jeux/regles";
import { jouer, ouvrir } from "@/server/actions/jeux";
import { trouverTournoi } from "@/server/actions/tournoi";
import { avecEleve, avecSysteme, t } from "@/server/db";
import { lireTournoi } from "@/server/eleve/tournois";
import { droits } from "@/server/paiement/droits";
import { outils } from "@/server/paiement/essai";
import { tournoi } from "../acces/tournois";
import { JOUEURS } from "../aide/joueurs";
import { creerMonde, dans, proprietaire, type Monde, type Proprietaire } from "./monde";
import { abonner, brancher } from "./paiement-aide";
import { eleveConnecte } from "./sessions";
import type { Visiteur } from "./visiteur";

const SRC = join(import.meta.dirname, "../../src");
const parcourir = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? parcourir(join(d, e.name)) : [join(d, e.name)]));
const trouver = (b: string) => [b, `${b}.ts`, `${b}.tsx`, join(b, "index.ts")].find((f) => existsSync(f) && statSync(f).isFile());

let p: Proprietaire;
let m: Monde;
beforeAll(async () => {
  p = await proprietaire();
  m = await creerMonde(p);
  outils.vider();
  brancher();
});
afterAll(async () => {
  await p.db.update(t.tournaments).set({ status: "termine", startsAt: dans(-100), finalAt: dans(-91), endsAt: dans(-90) }).where(like(t.tournaments.name, `%${m.marque}`));
  await p.fermer();
});

describe("aucun avantage payant", () => {
  it("le code des parties, des points, des briques et des tournois ne lit jamais une offre", () => {
    const depart = [...["server/jeux", "server/eleve", "jeux"].flatMap((d) => parcourir(join(SRC, d))), ...["server/actions/jeux.ts", "server/actions/tournoi.ts", "server/taches/ligues.ts", "server/prof-a/tournoi.ts"].map((f) => join(SRC, f))].filter((f) => /\.tsx?$/.test(f));
    expect(depart.length).toBeGreaterThan(15);
    const fautes = depart.filter((f) => {
      const code = readFileSync(f, "utf8");
      const vers = [...code.matchAll(/from\s*["']([^"']+)["']/g)].map(([, x]) => (x!.startsWith("@/") ? trouver(join(SRC, x!.slice(2))) : x!.startsWith(".") ? trouver(join(dirname(f), x!)) : undefined));
      return vers.some((x) => x && relative(SRC, x).startsWith("server/paiement/")) || /\bt\.(?:subscriptions|offeredPlans|licences|billingCustomers|invoices)\b|\b(?:from|join) (?:subscriptions|offered_plans|licences|billing_customers|invoices)\b/.test(code);
    });
    expect(fautes.map((f) => relative(SRC, f))).toEqual([]);
  });
  it("aucune fonction, règle ou déclencheur de la base ne relie une offre aux points, aux briques ou aux tournois", async () => {
    const OFFRE = /\b(?:subscriptions|offered_plans|licences|billing_customers)\b/;
    const JEU = /\b(?:attempts|attempt_events|brick_ledger|tournaments|tournament_\w+|leagues)\b/;
    const fonctions = await p.client.query<{ nom: string; code: string }>("select p.proname as nom, p.prosrc as code from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('app', 'public')");
    expect(fonctions.rows.length).toBeGreaterThan(5);
    // Une seule touche aux deux : elle efface un compte, et n'écrit aucun point.
    expect(fonctions.rows.find((f) => f.nom === "effacer_compte")!.code).not.toMatch(/insert into (?:brick_ledger|attempts|tournament)|set points/i);
    expect(fonctions.rows.filter((f) => OFFRE.test(f.code) && JEU.test(f.code)).map((f) => f.nom)).toEqual(["effacer_compte"]);
    const regles = await p.client.query<{ table: string; code: string }>(`select tablename as table, coalesce(qual, '') || coalesce(with_check, '') as code from pg_policies`);
    expect(regles.rows.filter((r) => JEU.test(r.table) && OFFRE.test(r.code))).toEqual([]);
  });

  type Etat = EtatPartie & { attendre?: number };
  async function parfaite(v: Visiteur) {
    const lire = (r: { reponse: unknown }) => {
      const x = (r.reponse as { donnees?: Etat }).donnees;
      if (!x) throw new Error(JSON.stringify(r));
      return x;
    };
    await p.db.delete(t.rateLimits);
    let e = lire(await v.action(ouvrir, { modele: "quiz" }));
    const [a] = await p.db.select().from(t.attempts).where(eq(t.attempts.id, e.partie));
    const lignes = await p.db.select().from(t.gameItems).where(eq(t.gameItems.gameVersionId, a!.gameVersionId)).orderBy(t.gameItems.position);
    const [version] = await p.db.select().from(t.gameVersions).where(eq(t.gameVersions.id, a!.gameVersionId));
    const r = reglesDe("quiz")!;
    const j = r.lire({ contenu: version!.content, lignes: lignes.map((l) => ({ id: l.id, prompt: l.prompt, answer: String(l.answer), ...(l.choices ? { choices: l.choices } : {}), ...(l.explanation ? { explanation: l.explanation } : {}) })) } as Source, e.partie)!;
    let q = depart(r, j);
    while (e.etat === "en_cours") {
      const g = JOUEURS.quiz!.juste(j as never, q.etat as never);
      q = avancer(r, j, q, g)!.partie;
      for (;;) {
        await p.db.delete(t.rateLimits);
        const x = lire(await v.action(jouer, { partie: e.partie, seq: e.seq, geste: g }));
        if ((x.etat as string) !== "trop_vite") {
          e = x;
          break;
        }
        await new Promise((s) => setTimeout(s, x.attendre! + 5));
      }
    }
    const [fin] = await p.db.select({ points: t.attempts.points, max: t.attempts.maxPoints }).from(t.attempts).where(eq(t.attempts.id, e.partie));
    const briques = await p.db.select({ n: t.brickLedger.delta }).from(t.brickLedger).where(eq(t.brickLedger.attemptId, e.partie));
    return { ...fin!, briques: briques.map((b) => b.n) };
  }
  it("même partie, même résultat : avant et après l'abonnement, et comme un enfant sans abonnement", async () => {
    const [ana, ben] = [(await eleveConnecte(m.ana)).v, (await eleveConnecte(m.ben)).v];
    const offre = async (u: string) => (await avecSysteme("droits d'essai", (tx) => droits(tx, { userId: u }, new Date()))).famille;
    const avant = await parfaite(ana);
    // Offert par l'équipe, puis payé par-dessus : la même partie donne la même chose.
    const jour = jourIso(new Date());
    await p.db.insert(t.offeredPlans).values({ userId: m.parentAna, plan: "famille", startsOn: jour, endsOn: ajouterJours(jour, 30), reason: "Essai", offeredBy: m.admin });
    expect([await offre(m.parentAna), await offre(m.parentBen)]).toEqual(["famille", "gratuite"]);
    expect(await parfaite(ana)).toEqual(avant);
    await abonner(m.parentAna);
    const [paye, gratuit] = [await parfaite(ana), await parfaite(ben)];
    expect(avant.points).toBeGreaterThan(0);
    expect(paye).toEqual(avant);
    expect(gratuit).toEqual(paye);
    // Même tournoi, même départ, même vue.
    const x = await tournoi(m);
    for (const v of [ana, ben]) expect((await v.action(trouverTournoi)).reponse).toMatchObject({ donnees: { etat: "inscrit" } });
    const inscrits = await p.db.select().from(t.tournamentEntries).where(eq(t.tournamentEntries.leagueId, x.ligue));
    expect(inscrits).toHaveLength(2);
    const sansNom = inscrits.map((x) => ({ ...x, id: null, studentId: null, pseudo: null, createdAt: null, updatedAt: null, joinedAt: null }));
    expect(sansNom[0]).toEqual(sansNom[1]);
    const vue = (e: string) => avecEleve(e, (tx) => lireTournoi(tx, { eleveId: e }));
    expect(Object.keys((await vue(m.ana)).tournoi ?? {}).sort()).toEqual(Object.keys((await vue(m.ben)).tournoi ?? {}).sort());
  });
});
