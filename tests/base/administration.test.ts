// La vue d'ensemble et les listes : ce que chaque rôle reçoit, et ce que l'écran dit quand un chiffre manque.
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Role } from "@/ecrans/admin/roles";
import type { Adulte } from "@/server/acces/identite";
import { lireAccueil } from "@/server/admin/accueil";
import { chercherPartout, lireListe, lireRangees, type VueListe } from "@/server/admin/listes";
import { chercher } from "@/server/actions/admin-listes";
import { avecEquipe, t } from "@/server/db";
import { uuidV7 } from "@/server/db/uuid";
import { decalerJour, momentLocal } from "@/server/temps-de-jeu";
import { creerMonde, dans, proprietaire, type Monde, type Proprietaire } from "./monde";
import { equipeConnectee } from "./sessions";

let m: Monde;
const ecrire = async (faire: (db: Proprietaire["db"]) => Promise<unknown>) => {
  const p = await proprietaire();
  try {
    await faire(p.db);
  } finally {
    await p.fermer();
  }
};
const ROLE = { admin: "administration", support: "support", finance: "finance", relecture: "relecture" } as const satisfies Record<string, Role>;
type Membre = keyof typeof ROLE;
const qui = (n: Membre): Adulte => ({ userId: m[n], nom: "Camille Tremblay", courriel: "", sessionId: "", jeton: "", espaces: [], roles: [ROLE[n]], mfaLe: new Date(), doubleActive: true });
const accueil = (n: Membre) => avecEquipe({ userId: m[n] }, (tx) => lireAccueil(tx, qui(n)));
const liste = (n: Membre, vue: VueListe) => avecEquipe({ userId: m[n] }, (tx) => lireListe(tx, qui(n), vue));
const rangees = (n: Membre, vue: VueListe, q: string) => avecEquipe({ userId: m[n] }, (tx) => lireRangees(tx, qui(n), vue, q));
const partout = (n: Membre, q: string) => avecEquipe({ userId: m[n] }, (tx) => chercherPartout(tx, qui(n), q));
const mesurer = (jour: string, l: [string, number, string?][]) => ecrire((db) => db.insert(t.metricsDaily).values(l.map(([metric, value, dimension = ""]) => ({ day: jour, metric, value, dimension }))));
const aujourdhui = momentLocal(new Date()).jour;

beforeAll(async () => {
  const p = await proprietaire();
  m = await creerMonde(p);
  const client = uuidV7();
  await p.db.insert(t.users).values({ id: uuidV7(), name: "Zoé Hélène 100%", email: `zz.${m.marque}@exemple.ca`, emailVerified: true });
  await p.db.insert(t.billingCustomers).values({ id: client, userId: m.parentAna, billingEmail: "a@exemple.ca", province: "QC" });
  await p.db.insert(t.subscriptions).values({ customerId: client, plan: "famille", interval: "mois", priceCents: 699, status: "echec", nextRetryAt: dans(-2) });
  await p.db.insert(t.invoices).values({ number: `ADM-${m.marque}`, customerId: client, description: "Abonnement", subtotalCents: 699, totalCents: 699, province: "QC", status: "echec" });
  await p.db.insert(t.auditLog).values({ actorKind: "equipe", actorId: m.admin, action: "licence_prolongee", reason: "Demande de la direction" });
  await p.fermer();
});
beforeEach(() => ecrire(async (db) => { await db.delete(t.metricsDaily); await db.delete(t.serviceChecks); }));

describe("vue d'ensemble", () => {
  it("sans mesure, elle le dit : ni zéro, ni « tout fonctionne »", async () => {
    const a = await accueil("admin");
    expect(a.contenu.chiffres.map((x) => [x?.valeur, x?.detail])).toEqual(Array(4).fill(["–", "Pas encore mesuré"]));
    expect(a.phrases.titre).toBe("Bonjour Camille");
    expect(a.accueil).toMatchObject({ parcours: [], graphique: { trace: null } });
  });
  it("compare au mois d'avant, et date une mesure vieille", async () => {
    const hier = decalerJour(aujourdhui, -1);
    await mesurer(hier, [["eleves_actifs_7j", 118], ["enseignants_actifs_7j", 7], ["ecoles_abonnees", 4], ["revenu_mensuel_cents", 949_000]]);
    await mesurer(decalerJour(hier, -30), [["eleves_actifs_7j", 100], ["enseignants_actifs_7j", 10], ["ecoles_abonnees", 4]]);
    const a = await accueil("admin");
    expect(a.contenu.chiffres.map((x) => x?.detail)).toEqual(["+18 % en un mois", "−3 en un mois", "comme il y a un mois", "Pas encore de comparaison"]);
    expect(a.phrases.sousTitre).toContain("dépasse celle du mois dernier");
    await ecrire((db) => db.delete(t.metricsDaily));
    await mesurer(decalerJour(aujourdhui, -9), [["eleves_actifs_7j", 118]]);
    expect((await accueil("admin")).contenu.chiffres[0]?.detail).toMatch(/^mesuré le /);
  });
  it("« tout fonctionne » demande des relevés frais ; un vieux relevé ne prouve rien", async () => {
    const poser = (status: "en_service" | "en_panne", age: number) => ecrire(async (db) => { await db.delete(t.serviceChecks); await db.insert(t.serviceChecks).values({ service: "jeux", name: "Jeux", position: 0, status, checkedAt: new Date(Date.now() - age * 60_000) }); });
    await poser("en_service", 1);
    expect((await accueil("admin")).phrases.titre).toBe("Bonjour Camille, tout fonctionne");
    await poser("en_service", 60);
    expect(await accueil("admin")).toMatchObject({ phrases: { titre: "Bonjour Camille" }, accueil: { services: [{ etat: "Non mesuré", enService: false }] } });
    await poser("en_panne", 1);
    expect((await accueil("admin")).phrases.titre).toBe("Bonjour Camille, un service est à vérifier");
  });
  it("chaque rôle reçoit ses seules tâches, et la relecture ne reçoit pas le revenu", async () => {
    const vues = async (n: Membre) => (await accueil(n)).accueil.aTraiter.map((x) => x.vue);
    expect(await vues("admin")).toContain("pay");
    expect(await vues("finance")).toContain("pay");
    expect(await vues("relecture")).not.toContain("pay");
    expect((await accueil("relecture")).pastilles).not.toHaveProperty("pay");
    expect((await accueil("relecture")).contenu.chiffres[3]).toBeNull();
    expect((await accueil("finance")).pastilles).not.toHaveProperty("review");
  });
});

describe("listes", () => {
  it("cherche sans accents, et un joker est pris au mot", async () => {
    const noms = async (q: string) => (await rangees("admin", "users", q)).rangees.map((r) => r.cellules[0]!.texte);
    expect(await noms("helene")).toEqual(["Zoé Hélène 100%"]);
    expect(await noms("100%")).toEqual(["Zoé Hélène 100%"]);
    expect(await noms("Z%0")).toEqual([]);
    expect(await noms("_")).toEqual([]);
  });
  it("propose de suspendre un compte, jamais soi-même ni un collègue ; le support ne le propose à personne", async () => {
    const action = async (n: Membre, q: string) => (await rangees(n, "users", q)).rangees[0]?.action;
    expect(await action("admin", m.courriel("parentana"))).toBe("Suspendre");
    expect(await action("admin", m.courriel("admin"))).toBe("Ouvrir");
    expect(await action("admin", m.courriel("support"))).toBe("Ouvrir");
    expect(await action("support", m.courriel("parentana"))).toBe("Ouvrir");
  });
  it("un paiement en échec se vérifie, sans promettre un essai déjà passé", async () => {
    const d = await liste("finance", "pay");
    expect(d.contenu.rangees.find((r) => r.action === "Vérifier")?.cellules.map((c) => c.texte)).toEqual(["parentAna", "École", "Facture", "Échec"]);
    expect(d.contenu.chiffres[2]).toEqual({ valeur: "1", detail: "aucun essai prévu" });
  });
  it("le journal se cherche par le nom écrit de l'opération", async () => {
    expect((await rangees("admin", "log", "licence prolongee")).rangees.map((r) => r.cellules[3]!.texte)).toEqual(["Demande de la direction"]);
    expect((await liste("admin", "log")).contenu.chiffres[1]).toEqual({ valeur: "4", detail: "4 sans double vérification" });
  });
  it("aucune liste ne montre un élève", async () => {
    for (const n of ["admin", "support", "finance"] as const) expect(await partout(n, "Ana K.")).toEqual([]);
  });
  it("« chercher partout » suit le rôle", async () => {
    const vues = async (n: Membre, q: string) => [...new Set((await partout(n, q)).map((r) => r.vue))];
    expect(await vues("support", "parentAna")).toEqual(["users", "pay"]);
    expect(await vues("finance", "parentAna")).toEqual(["pay"]);
    expect(await partout("relecture", "parentAna")).toEqual([]);
  });
});

it("par la vraie action, une liste fermée au rôle ne répond pas", async () => {
  const { v } = await equipeConnectee(m.courriel("relecture"));
  for (const vue of ["users", "schools", "games", "chal", "pay", "log"]) expect((await v.action(chercher, { vue, q: "essai" })).reponse).toEqual({ etat: "ok", donnees: { etat: "ferme" } });
  expect((await v.action(chercher, { vue: "ai", q: "essai" })).reponse).toMatchObject({ etat: "invalide" });
});
