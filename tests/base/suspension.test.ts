// Suspendre un compte, attaqué : par le support, contre un collègue, contre soi, et avec une session déjà ouverte.
import { and, eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { lireAdulte } from "@/server/acces/identite";
import { visiteCourante } from "@/server/acces/visite";
import { changerSuspension } from "@/server/acces/suspension";
import { suspendreCompte } from "@/server/actions/suspension";
import { avecAdulte, avecEquipe, avecSysteme, t } from "@/server/db";
import { creerMonde, proprietaire, type Monde, type Proprietaire } from "./monde";
import { adulteConnecte, demander, equipeConnectee } from "./sessions";
import { courrielsDe, Visiteur } from "./visiteur";

let p: Proprietaire;
let m: Monde;
let admin: Visiteur;
beforeAll(async () => {
  p = await proprietaire();
  m = await creerMonde(p);
  admin = (await equipeConnectee(m.courriel("admin"))).v;
});
afterAll(() => p.fermer());
const code = async (f: Promise<unknown>): Promise<string | undefined> => {
  try {
    await f;
  } catch (e) {
    for (let x: unknown = e; x && typeof x === "object"; x = "cause" in x ? x.cause : undefined) if ("code" in x && typeof x.code === "string") return x.code;
  }
  return undefined;
};
const etat = async (id: string) => (await p.db.select({ s: t.users.status }).from(t.users).where(eq(t.users.id, id)))[0]!.s;
const session = (v: Visiteur) => v.lire(async () => (await lireAdulte(await visiteCourante())).etat);
const motif = "Compte signalé trois fois";

describe("la base", () => {
  it("personne n'écrit l'état ni la date d'effacement d'un compte à la main", async () => {
    for (const f of [
      () => avecEquipe({ userId: m.support }, (tx) => tx.update(t.users).set({ status: "suspendu" }).where(eq(t.users.id, m.bruno))),
      () => avecEquipe({ userId: m.support }, (tx) => tx.update(t.users).set({ status: "suspendu" }).where(eq(t.users.id, m.admin))),
      () => avecEquipe({ userId: m.admin }, (tx) => tx.update(t.users).set({ status: "suspendu" }).where(eq(t.users.id, m.support))),
      () => avecEquipe({ userId: m.support }, (tx) => tx.update(t.users).set({ eraseBy: new Date() }).where(eq(t.users.id, m.bruno))),
    ]) expect(await code(f())).toBe("42501");
    expect([await etat(m.bruno), await etat(m.admin), await etat(m.support)]).toEqual(["actif", "actif", "actif"]);
  });
  it("la fonction refuse tout autre rôle, soi-même et un collègue", async () => {
    for (const userId of [m.support, m.finance, m.relecture, m.anne]) expect(await avecEquipe({ userId }, (tx) => changerSuspension(tx, m.bruno, true))).toBe("refuse");
    expect(await avecAdulte({ userId: m.admin, espace: "enseignant" }, (tx) => changerSuspension(tx, m.bruno, true))).toBe("refuse");
    expect(await avecSysteme("essai", (tx) => changerSuspension(tx, m.bruno, true))).toBe("refuse");
    expect(await avecEquipe({ userId: m.admin }, (tx) => changerSuspension(tx, m.admin, true))).toBe("refuse");
    expect(await avecEquipe({ userId: m.admin }, (tx) => changerSuspension(tx, m.support, true))).toBe("equipe");
    expect([await etat(m.bruno), await etat(m.support)]).toEqual(["actif", "actif"]);
  });
});

describe("l'action", () => {
  it("suspend, ferme les sessions aussitôt, bloque les liens, écrit au journal, puis rétablit", async () => {
    const bruno = await adulteConnecte(m.courriel("bruno"));
    const volee = bruno.copie();
    expect((await admin.action(suspendreCompte, { compte: m.bruno, suspendre: true })).reponse).toMatchObject({ etat: "invalide" });
    expect((await admin.action(suspendreCompte, { compte: m.bruno, suspendre: true, motif })).reponse).toEqual({ etat: "ok", donnees: { etat: "fait" } });
    expect(await p.db.select().from(t.sessions).where(eq(t.sessions.userId, m.bruno))).toEqual([]);
    expect([await session(bruno), await session(volee)]).toEqual(["fermee", "fermee"]);
    // La demande répond comme pour tout le monde ; seule sa boîte de courriel apprend la vérité.
    const v = new Visiteur();
    const d = await demander(v, m.courriel("bruno"));
    expect([d.vers, d.jeton]).toEqual(["/connexion/lien-envoye", ""]);
    expect(courrielsDe(m.courriel("bruno")).at(-1)!.texte).toContain("/contact");
    expect((await admin.action(suspendreCompte, { compte: m.bruno, suspendre: true, motif })).reponse).toMatchObject({ donnees: { etat: "deja" } });
    expect((await admin.action(suspendreCompte, { compte: m.bruno, suspendre: false, motif: "Erreur de notre part" })).reponse).toMatchObject({ donnees: { etat: "fait" } });
    expect(await session(await adulteConnecte(m.courriel("bruno")))).toBe("ouverte");
    const journal = await p.db.select({ a: t.auditLog.action, r: t.auditLog.reason, apres: t.auditLog.after }).from(t.auditLog).where(and(eq(t.auditLog.actorId, m.admin), eq(t.auditLog.targetId, m.bruno)));
    expect(journal).toEqual([{ a: "compte_suspendu", r: motif, apres: { suspendu: true } }, { a: "compte_retabli", r: "Erreur de notre part", apres: { suspendu: false } }]);
  });
  it("un collègue garde son compte tant qu'il garde son rôle", async () => {
    expect((await admin.action(suspendreCompte, { compte: m.finance, suspendre: true, motif })).reponse).toMatchObject({ donnees: { etat: "equipe" } });
    await p.db.update(t.staffRoles).set({ revokedAt: new Date() }).where(eq(t.staffRoles.userId, m.finance));
    expect((await admin.action(suspendreCompte, { compte: m.finance, suspendre: true, motif })).reponse).toMatchObject({ donnees: { etat: "fait" } });
  });
  it("un rôle donné au même moment ne laisse jamais un collègue suspendu", async () => {
    const c = p.client;
    await c.query("begin");
    await c.query("insert into staff_roles (user_id, role) values ($1, 'relecture')", [m.autreDirection]);
    const course = avecEquipe({ userId: m.admin }, (tx) => changerSuspension(tx, m.autreDirection, true));
    await new Promise((ok) => setTimeout(ok, 200));
    await c.query("commit");
    expect(await course).toBe("equipe");
    expect(await etat(m.autreDirection)).toBe("actif");
  });
  it("un compte en cours d'effacement ne revient pas par là", async () => {
    await p.db.update(t.users).set({ status: "ferme" }).where(eq(t.users.id, m.parentBen));
    for (const suspendre of [true, false]) expect((await admin.action(suspendreCompte, { compte: m.parentBen, suspendre, motif })).reponse).toMatchObject({ donnees: { etat: "ferme" } });
    expect(await etat(m.parentBen)).toBe("ferme");
  });
});
