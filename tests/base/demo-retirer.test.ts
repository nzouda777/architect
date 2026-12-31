// `pnpm demo:retirer` : la base revient à l'état d'une base neuve, sans toucher aux vraies personnes.
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, expect, it } from "vitest";
import { preparer } from "../../scripts/comptes-essai";
import { retirerDemo } from "../../scripts/demo-retirer";
import { creerPremier } from "../../scripts/premier-administrateur";
import { adresse } from "@/server/db/adresses";
import { t } from "@/server/db";
import { versionModele } from "@/server/db/socle";
import { ec, u } from "@/server/db/demo/personnes";
import { proprietaire, type Proprietaire } from "./monde";

let p: Proprietaire;
const direct = () => adresse("DATABASE_URL_DIRECT");
const comptes = async () => {
  const r: Record<string, number> = {};
  for (const { relname } of (await p.client.query<{ relname: string }>("select relname from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' order by 1")).rows) r[relname] = (await p.client.query<{ n: number }>(`select count(*)::int as n from "${relname}"`)).rows[0]!.n;
  return r;
};
let neuve: Record<string, number>;
beforeAll(async () => {
  p = await proprietaire();
  neuve = await comptes();
});
afterAll(() => p.fermer());

it("compte sans rien enlever, puis enlève tout, et garde l'administrateur et ses gestes", async () => {
  await preparer(direct(), "http://localhost:3100", { neuf: true });
  expect(await creerPremier(direct(), "proprio@ecole-vraie.ca", "Vraie Personne", { mot: "sapin rouge matin", ajouter: true })).toBe("cree");
  const [admin] = await p.db.select({ id: t.users.id }).from(t.users).where(sql`email = 'proprio@ecole-vraie.ca'`);
  await p.db.insert(t.auditLog).values({ actorKind: "equipe", actorId: admin!.id, action: "vrai_geste", targetKind: "plateforme" });
  await p.db.insert(t.auditLog).values({ actorKind: "equipe", actorId: u("camille.tremblay"), action: "faux_geste", targetKind: "plateforme" });
  // Un compte d'essai a inscrit une école et une classe : elles partent aussi, et leur nom est montré.
  const [essai] = await p.db.insert(t.schools).values({ name: "École tapée pour voir", province: "QC", status: "active" }).returning({ id: t.schools.id });
  await p.db.insert(t.memberships).values({ userId: u("karim.haddad"), schoolId: essai!.id, role: "direction", status: "actif" });
  const pleine = await comptes();
  const vu = await retirerDemo(direct(), { pourVrai: false });
  expect([vu.retire, vu.liens]).toEqual([false, {}]);
  expect(vu.ecoles).toEqual(["École tapée pour voir"]);
  expect(vu.lignes.students).toBe(pleine.students);
  expect(await comptes()).toEqual(pleine);

  expect(await retirerDemo(direct(), { pourVrai: true })).toMatchObject({ retire: true });
  const apres = await comptes();
  // Reste en plus : le compte, son rôle, son mot de passe, et trois lignes au journal.
  expect(apres).toEqual({ ...neuve, users: 1, accounts: 1, staff_roles: 1, audit_log: apres.audit_log });
  const journal = (await p.client.query<{ action: string }>("select action from audit_log order by created_at")).rows.map((x) => x.action);
  expect(journal).toEqual(expect.arrayContaining(["premier_administrateur", "vrai_geste", "demonstration_retiree"]));
  expect((await p.client.query("select status from game_template_versions where id = $1", [versionModele("mots")])).rows).toEqual([{ status: "en_service" }]);
  // Le journal est de nouveau figé.
  await expect(p.client.query("delete from audit_log")).rejects.toThrow(/ajout seulement/);
  await expect(p.client.query("delete from consent_versions")).rejects.toThrow();
  expect((await retirerDemo(direct(), { pourVrai: true })).retire).toBe(false);
}, 60_000);

it("une vraie école, créée par l'équipe, avec un seul membre d'essai et une licence : refuse", async () => {
  await preparer(direct(), "http://localhost:3100");
  const [vraie] = await p.db.insert(t.schools).values({ name: "Vraie école", province: "QC", status: "active" }).returning({ id: t.schools.id });
  await p.db.insert(t.memberships).values({ userId: u("karim.haddad"), schoolId: vraie!.id, role: "direction", status: "actif" });
  await p.db.insert(t.licences).values({ schoolId: vraie!.id, seats: 50, pricePerSeatCents: 0, startsOn: "2027-01-01", endsOn: "2027-12-31", status: "active" });
  const avant = await comptes();
  const r = await retirerDemo(direct(), { pourVrai: true });
  expect([r.retire, r.ecoles, r.liens]).toEqual([false, [], { "memberships.school_id": 1 }]);
  expect(await comptes()).toEqual(avant);
  expect(r.ecolesLicence).toEqual(["Vraie école"]);
  // Seule la réponse du propriétaire l'enlève.
  const dit = await retirerDemo(direct(), { pourVrai: false, avecLicence: true });
  expect([dit.ecoles, dit.liens]).toEqual([["Vraie école"], {}]);
  await p.client.query("delete from licences where school_id = $1", [vraie!.id]);
  await p.client.query("delete from schools where id = $1", [vraie!.id]);
}, 60_000);

it("une vraie enseignante dans l'école inventée : refuse, et ne touche à rien", async () => {
  await preparer(direct(), "http://localhost:3100");
  const [prof] = await p.db.insert(t.users).values({ name: "Vraie Prof", email: "prof@ecole-vraie.ca", emailCanonical: "prof@ecole-vraie.ca", emailVerified: true, status: "actif", spaces: ["enseignant"] }).returning({ id: t.users.id });
  await p.db.insert(t.memberships).values({ userId: prof!.id, schoolId: ec("erables"), role: "enseignant", status: "actif" });
  const avant = await comptes();
  const r = await retirerDemo(direct(), { pourVrai: true });
  expect(r.retire).toBe(false);
  expect(Object.keys(r.liens)).toContain("memberships.user_id");
  expect(await comptes()).toEqual(avant);
}, 60_000);
