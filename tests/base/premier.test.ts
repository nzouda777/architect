// Le premier compte d'administration : une seule fois, sans secret, et jamais sans double vérification.
import { spawnSync } from "node:child_process";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, expect, it } from "vitest";
import { creerPremier } from "../../scripts/premier-administrateur";
import admin from "@/app/admin/journal/connexions/page";
import { presenterLien } from "@/server/actions/cpt";
import { t } from "@/server/db";
import { adresse } from "@/server/db/adresses";
import { proprietaire, type Proprietaire } from "./monde";
import { adulteConnecte, demander } from "./sessions";
import { Visiteur } from "./visiteur";

let p: Proprietaire;
const direct = () => adresse("DATABASE_URL_DIRECT");
beforeAll(async () => {
  p = await proprietaire();
});
afterAll(() => p.fermer());
const vider = () => p.db.delete(t.staffRoles);

it("refuse une adresse fausse, un nom vide, un compte fermé et une adresse très proche", async () => {
  await p.db.insert(t.users).values([
    { name: "Ferme", email: "ferme@exemple.ca", emailCanonical: "ferme@exemple.ca", status: "suspendu" },
    { name: "Proche", email: "proche@exemple.ca", emailCanonical: "proche@exemple.ca" },
  ]);
  expect(await creerPremier(direct(), "pas une adresse", "Alex Essai")).toBe("adresse");
  expect(await creerPremier(direct(), "a@exemple.ca", " ")).toBe("nom");
  expect(await creerPremier(direct(), "ferme@exemple.ca", "Alex Essai")).toBe("ferme");
  expect(await creerPremier(direct(), "proche+admin@exemple.ca", "Alex Essai")).toBe("proche");
  expect(await p.db.select().from(t.staffRoles)).toEqual([]);
});

it("deux lancements en même temps ne font qu'un administrateur, et le suivant est refusé", async () => {
  const r = await Promise.all([creerPremier(direct(), "un@exemple.ca", "Un Essai"), creerPremier(direct(), "deux@exemple.ca", "Deux Essai")]);
  expect(r.sort()).toEqual(["cree", "existe"]);
  expect(await creerPremier(direct(), "trois@exemple.ca", "Trois Essai")).toBe("existe");
  expect(await p.db.select().from(t.staffRoles)).toHaveLength(1);
  const journal = await p.db.select().from(t.auditLog).where(eq(t.auditLog.action, "premier_administrateur"));
  expect(journal).toHaveLength(1);
  expect(journal[0]).toMatchObject({ actorKind: "systeme", actorId: null, targetKind: "compte" });
  expect(JSON.stringify(journal)).not.toContain("@");
});

it("la première entrée passe par le lien, puis par la double vérification", async () => {
  await vider();
  expect(await creerPremier(direct(), "Premier@Exemple.ca", "Premier Essai")).toBe("cree");
  const v = new Visiteur();
  const { jeton } = await demander(v, "premier@exemple.ca");
  expect((await v.action(presenterLien, { jeton })).vers).toBe("/admin/verification");
  expect((await v.page(admin)).vers).toMatch(/^\/admin\/verification/);
});

it("un compte existant perd ses sessions et son ancienne application", async () => {
  await vider();
  const v = await adulteConnecte("proche@exemple.ca");
  const [u] = await p.db.select({ id: t.users.id }).from(t.users).where(eq(t.users.email, "proche@exemple.ca"));
  await p.db.insert(t.twoFactor).values({ userId: u!.id, secret: "ancien", backupCodes: "anciens" });
  await p.db.update(t.users).set({ twoFactorEnabled: true }).where(eq(t.users.id, u!.id));
  expect(await creerPremier(direct(), "proche@exemple.ca", "Proche Essai")).toBe("promu");
  expect(await p.db.select().from(t.sessions).where(eq(t.sessions.userId, u!.id))).toEqual([]);
  expect(await p.db.select().from(t.twoFactor).where(eq(t.twoFactor.userId, u!.id))).toEqual([]);
  expect((await v.page(admin)).vers).toBe("/connexion/session-fermee");
});

it("la commande ne montre aucun secret, même quand elle échoue", async () => {
  await vider();
  const lancer = (url: string, entree: string, options = ["--dev"]) => {
    const r = spawnSync("pnpm", ["exec", "tsx", "--conditions=react-server", "scripts/premier-administrateur.ts", ...options], { input: entree, encoding: "utf8", env: { ...process.env, DATABASE_URL_DIRECT: url }, timeout: 60_000 });
    return { code: r.status, sortie: r.stdout + r.stderr };
  };
  const passe = new URL(direct()).password;
  const non = lancer(direct(), "commande@exemple.ca\nCommande Essai\ntrois mots faciles\ntrois mots faciles\nnon\n");
  expect([non.code, /Rien n'est fait/.test(non.sortie)]).toEqual([0, true]);
  const oui = lancer(direct(), "commande@exemple.ca\nCommande Essai\ntrois mots faciles\ntrois mots faciles\nOUI\n");
  expect(oui.sortie).toContain("Compte créé");
  const faux = new URL(direct());
  faux.password = "mot-de-passe-invente-1234";
  const echec = lancer(faux.href, "autre@exemple.ca\nAutre Essai\ntrois mots faciles\ntrois mots faciles\nOUI\n");
  expect(echec.code).toBe(1);
  // Sans --dev, la commande vise Neon : une adresse locale ou absente l'arrête, et rien n'est écrit.
  const perdu = lancer(direct(), "ailleurs@exemple.ca\nAilleurs Essai\ntrois mots faciles\ntrois mots faciles\nOUI\n", []);
  expect([perdu.code, /ne vise pas Neon/.test(perdu.sortie)]).toEqual([1, true]);
  expect(await p.db.select().from(t.users).where(eq(t.users.email, "ailleurs@exemple.ca"))).toEqual([]);
  for (const { sortie } of [non, oui, echec, perdu]) for (const secret of [passe, faux.password, "commande@exemple.ca", "trois mots faciles", "postgres://"]) expect(sortie.includes(secret)).toBe(false);
}, 90_000);
