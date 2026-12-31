import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { acheterDecor, poserDecor } from "@/server/actions/maison";
import { avecAdulte, avecEleve, t } from "@/server/db";
import { lireMaison } from "@/server/eleve/maison";
import { moisCourant } from "@/server/eleve/titres";
import { creerMonde, dans, proprietaire, type Monde, type Proprietaire } from "./monde";
import { adulteConnecte, eleveConnecte } from "./sessions";
import type { Visiteur } from "./visiteur";

let p: Proprietaire;
let m: Monde;
let ana: Visiteur;
let ben: Visiteur;
beforeAll(async () => {
  p = await proprietaire();
  m = await creerMonde(p);
  [ana, ben] = [(await eleveConnecte(m.ana)).v, (await eleveConnecte(m.ben)).v];
});
afterAll(() => p.fermer());

const grandLivre = (id: string) => p.db.select().from(t.brickLedger).where(eq(t.brickLedger.studentId, id));
const decorsDe = (id: string) => p.db.select().from(t.houseItems).where(eq(t.houseItems.studentId, id));
const solde = async (id: string) => (await grandLivre(id)).reduce((n, l) => n + l.delta, 0);
/** Repart d'un solde choisi, sans décor. */
async function avoir(id: string, briques: number) {
  await p.db.delete(t.brickLedger).where(eq(t.brickLedger.studentId, id));
  await p.db.delete(t.houseItems).where(eq(t.houseItems.studentId, id));
  if (briques) await p.db.insert(t.brickLedger).values({ studentId: id, delta: briques, reason: "depart" });
}
beforeEach(() => avoir(m.ana, 45));
const lire = (id: string) => avecEleve(id, (tx) => lireMaison(tx, { eleveId: id }));

describe("maison : acheter", () => {
  it("dépense les briques, pose le décor et lie la dépense à ce décor ; le niveau ne baisse pas", async () => {
    await avoir(m.ana, 120);
    const r = await ana.action(acheterDecor, { decor: "chat" });
    expect(r.reponse).toEqual({ etat: "ok", donnees: { etat: "achete", briques: 90 } });
    const [d] = await decorsDe(m.ana);
    expect(d).toMatchObject({ itemSlug: "chat", placed: true });
    expect((await grandLivre(m.ana)).find((l) => l.delta < 0)).toMatchObject({ delta: -30, houseItemId: d!.id });
    const x = await lire(m.ana);
    expect(x).toMatchObject({ briques: 90, encore: 80, eleve: { niveau: 2 }, decors: { chat: true, erable: false } });
    expect(x.reel).toMatchObject({ aMoi: { chat: true, serre: false }, prix: { chat: 30, serre: 60 }, titre: null });
  });
  it("cinq décors demandés ensemble : le solde reste positif, et chaque dépense a son décor", async () => {
    // 45 briques, 135 briques de décors.
    const r = await Promise.all((["erable", "cloture", "drapeau", "chat", "serre"] as const).map((decor) => ana.copie().action(acheterDecor, { decor })));
    const etats = r.map((x) => (x.reponse?.etat === "ok" ? x.reponse.donnees.etat : "?"));
    expect(new Set(etats)).toEqual(new Set(["achete", "pas_assez"]));
    expect(await solde(m.ana)).toBeGreaterThanOrEqual(0);
    const [livre, decors] = [await grandLivre(m.ana), await decorsDe(m.ana)];
    expect(livre.filter((l) => l.delta < 0).map((l) => l.houseItemId).sort()).toEqual(decors.map((d) => d.id).sort());
    expect(etats.filter((e) => e === "achete")).toHaveLength(decors.length);
  });
  it("le même décor touché vingt fois ne se paie qu'une fois", async () => {
    const r = await Promise.all(Array.from({ length: 20 }, () => ana.copie().action(acheterDecor, { decor: "erable" })));
    expect(r.filter((x) => x.reponse?.etat === "ok" && x.reponse.donnees.etat === "achete")).toHaveLength(1);
    expect(await solde(m.ana)).toBe(25);
    expect(await decorsDe(m.ana)).toHaveLength(1);
  });
  it("pas assez de briques : rien ne change", async () => {
    expect((await ana.action(acheterDecor, { decor: "serre" })).reponse).toMatchObject({ donnees: { etat: "pas_assez", briques: 45 } });
    expect(await decorsDe(m.ana)).toHaveLength(0);
  });
  it("ni prix, ni solde, ni élève venus du navigateur", async () => {
    await avoir(m.ben, 0);
    const r = await ana.action(acheterDecor, { decor: "erable", bricks: 0, prix: 0, eleve: m.ben, studentId: m.ben });
    expect(r.reponse).toMatchObject({ donnees: { etat: "achete", briques: 25 } });
    expect(await decorsDe(m.ben)).toHaveLength(0);
    expect((await ana.action(acheterDecor, { decor: "chateau" })).reponse).toMatchObject({ etat: "invalide" });
  });
});

describe("maison : poser et retirer", () => {
  it("retirer puis reposer ne coûte rien, et reste après un retour", async () => {
    await ana.action(acheterDecor, { decor: "erable" });
    await ana.action(poserDecor, { decor: "erable", pose: false });
    expect((await lire(m.ana)).decors.erable).toBe(false);
    expect((await lire(m.ana)).reel!.aMoi.erable).toBe(true);
    await ana.action(poserDecor, { decor: "erable", pose: true });
    expect((await lire(m.ana)).decors.erable).toBe(true);
    expect(await solde(m.ana)).toBe(25);
  });
  it("un décor qu'on n'a pas ne se pose pas ; celui d'un autre ne bouge pas", async () => {
    await ana.action(acheterDecor, { decor: "erable" });
    expect((await ben.action(poserDecor, { decor: "erable", pose: false })).reponse).toMatchObject({ donnees: { etat: "inconnu" } });
    expect((await decorsDe(m.ana))[0]!.placed).toBe(true);
  });
  it("un adulte connecté n'achète pas à la place d'un enfant", async () => {
    const parent = await adulteConnecte(m.courriel("parentana"), "famille");
    expect((await parent.action(acheterDecor, { decor: "erable" })).reponse).toEqual({ etat: "refuse" });
    // Même en base : la fonction ne connaît que l'élève de la session.
    await avecAdulte({ userId: m.parentAna, espace: "famille" }, async (tx) => expect((await tx.execute("select * from app.acheter_decor('erable')")).rows).toHaveLength(0));
  });
});

it("le titre du mois se voit sur la maison, celui d'un autre mois ou d'un autre élève non", async () => {
  await p.db.insert(t.titles).values([
    { studentId: m.ana, label: "Médaille d'or : ancien", period: moisCourant(dans(-70)) },
    { studentId: m.ben, label: "Médaille d'or : Ben", period: moisCourant(new Date()) },
  ]);
  expect((await lire(m.ana)).reel!.titre).toBeNull();
  await p.db.insert(t.titles).values({ studentId: m.ana, label: "Médaille d'or : mots", period: moisCourant(new Date()) });
  expect((await lire(m.ana)).reel!.titre).toBe("Médaille d'or : mots");
});
