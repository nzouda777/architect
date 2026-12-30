import { and, eq, inArray, sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { fermerBases, t } from "@/server/db";
import { alerter } from "@/server/securite/alertes";
import { verifierCourriel } from "@/server/securite/courriel";
import { estArrete } from "@/server/securite/drapeaux";
import { nouveauJeton } from "@/server/securite/empreintes";
import { empreinteCourriel, journaliser } from "@/server/securite/journal";
import { compteursDe, limiter, oublierEssais } from "@/server/securite/limiter";
import { mettreAJourListe } from "@/server/securite/liste-temporaire";
import { lireReseau } from "@/server/securite/reseau";
import { proprietaire, type Proprietaire } from "./monde";

let p: Proprietaire;
let n = 0;
const nouveauReseau = () => lireReseau(new Headers({ "x-vercel-forwarded-for": `10.${(n >> 8) & 255}.${n++ & 255}.7`, "x-vercel-ip-country": "CA" }), { VERCEL: "1" });
const dns = { resolveMx: async () => [{ exchange: "mx", priority: 1 }], resolve4: async () => [], resolve6: async () => [] } as unknown as NonNullable<Parameters<typeof verifierCourriel>[1]>["dns"];
/** Fait vieillir ces compteurs seulement, au lieu d'attendre : les autres suites partagent la base. */
const vieillir = (secondes: number, cles: string[]) => p.client.query("update rate_limits set window_start = window_start - make_interval(secs => $1), blocked_until = blocked_until - make_interval(secs => $1) where key = any($2)", [secondes, cles]);

beforeAll(async () => {
  p = await proprietaire();
});
afterAll(async () => {
  await p.fermer();
  await fermerBases();
});

describe("limiter", () => {
  const demande = (courriel: string, reseau = nouveauReseau().cle, connu = "") => limiter("lien.demande", { courriel, reseau, connu });

  it("laisse 3 demandes, puis attend 15 minutes, puis 30", async () => {
    const c = nouveauJeton();
    for (let i = 0; i < 3; i++) expect((await demande(c)).autorise).toBe(true);
    const r = await demande(c);
    expect(r).toMatchObject({ autorise: false, cause: "essais" });
    if (!r.autorise) expect(r.attendreSecondes).toBeGreaterThan(890);
    await vieillir(901, compteursDe("lien.demande", { courriel: c, connu: "", reseau: "" }).map((x) => x.cle));
    for (let i = 0; i < 3; i++) expect((await demande(c)).autorise).toBe(true);
    const s = await demande(c);
    if (!s.autorise) expect(s.attendreSecondes).toBeGreaterThan(1790);
    expect(s.autorise).toBe(false);
  });
  it("attaque : un inconnu épuise les demandes d'un courriel, la personne reçoit encore son lien depuis son appareil", async () => {
    const victime = nouveauJeton();
    for (let i = 0; i < 30; i++) await demande(victime);
    expect((await demande(victime)).autorise).toBe(false);
    expect((await demande(victime, nouveauReseau().cle, "appareil-connu")).autorise).toBe(true);
  });
  it("attaque : 60 demandes simultanées ne passent pas la limite", async () => {
    const c = nouveauJeton();
    const r = await Promise.all(Array.from({ length: 60 }, () => demande(c)));
    expect(r.filter((x) => x.autorise)).toHaveLength(3);
  });
  it("attaque : 200 essais de code de classe depuis un appareil", async () => {
    const cles = { appareil: nouveauJeton(), reseau: nouveauReseau().cle };
    let passes = 0;
    for (let i = 0; i < 200; i++) if ((await limiter("classe.code", cles)).autorise) passes++;
    expect(passes).toBe(10);
  });
  it("trois classes de 28 élèves sur le même réseau entrent sans blocage", async () => {
    const reseau = nouveauReseau().cle;
    const eleves = Array.from({ length: 84 }, () => nouveauJeton());
    // Chacun tape son code deux fois, une fois mal.
    const r = await Promise.all(eleves.flatMap((appareil) => [limiter("classe.code", { appareil, reseau }), limiter("classe.code", { appareil, reseau })]));
    expect(r.every((x) => x.autorise)).toBe(true);
  });
  it("un antivirus qui rouvre un lien sans cesse ne bloque pas la personne sur un autre réseau", async () => {
    const jeton = nouveauJeton();
    const antivirus = nouveauReseau().cle;
    for (let i = 0; i < 20; i++) await limiter("lien.ouverture", { jeton, reseau: antivirus });
    expect((await limiter("lien.ouverture", { jeton, reseau: antivirus })).autorise).toBe(false);
    expect((await limiter("lien.ouverture", { jeton, reseau: nouveauReseau().cle })).autorise).toBe(true);
  });
  it("après une réussite, le compteur repart de zéro", async () => {
    const cles = { compte: nouveauJeton() };
    for (let i = 0; i < 6; i++) await limiter("double.verification", cles);
    expect((await limiter("double.verification", cles)).autorise).toBe(false);
    await oublierEssais("double.verification", cles);
    expect((await limiter("double.verification", cles)).autorise).toBe(true);
  });
  it("respecte un réseau bloqué, sauf celui d'une école connue", async () => {
    const r = nouveauReseau();
    await p.db.insert(t.networkBlocks).values({ networkHmac: r.cle, networkPrefix: r.prefixe, reason: "essai", endsAt: new Date(Date.now() + 3_600_000) });
    expect(await demande(nouveauJeton(), r.cle)).toMatchObject({ autorise: false, cause: "reseau_bloque" });
    await p.db.insert(t.trustedNetworks).values({ networkHmac: r.cle, label: "École d'essai" });
    expect((await demande(nouveauJeton(), r.cle)).autorise).toBe(true);
  });
  it("n'écrit aucune valeur en clair", async () => {
    await demande("personne@exemple.ca");
    const { rows } = await p.client.query("select count(*)::int as n from rate_limits where key like '%exemple%' or key like '10.%'");
    expect(rows[0].n).toBe(0);
  });
});

describe("verifierCourriel", () => {
  beforeEach(() => vi.spyOn(console, "warn").mockImplementation(() => {}));

  it("attaque : sous-domaine d'un service temporaire", async () => {
    for (const c of ["x@yopmail.com", "x@mailinator.com", "x@a.b.mailinator.com", "X@A.Mailinator.COM."]) expect(await verifierCourriel(c, { dns }), c).toMatchObject({ accepte: false, raison: "temporaire" });
  });
  it("accepte Gmail, Outlook et les relais d'Apple, et rend l'adresse tapée", async () => {
    expect(await verifierCourriel("Na.dia+ecole@gmail.com", { dns })).toEqual({ accepte: true, courriel: "na.dia+ecole@gmail.com", canonique: "nadia@gmail.com", domaine: "gmail.com" });
    for (const c of ["a@outlook.com", "a@privaterelay.appleid.com", "a@icloud.com"]) expect((await verifierCourriel(c, { dns })).accepte, c).toBe(true);
  });
  it("suit les règles de l'équipe et les écoles sous licence, la plus précise d'abord", async () => {
    await p.db.insert(t.emailDomainRules).values([
      { domain: "yopmail.net", rule: "autorise", origin: "equipe" },
      { domain: "refuse-essai.ca", rule: "refuse", origin: "equipe" },
      { domain: "ecole.refuse-essai.ca", rule: "autorise", origin: "equipe" },
    ]).onConflictDoNothing();
    expect((await verifierCourriel("a@yopmail.net", { dns })).accepte).toBe(true);
    expect((await verifierCourriel("a@refuse-essai.ca", { dns })).accepte).toBe(false);
    expect((await verifierCourriel("a@ecole.refuse-essai.ca", { dns })).accepte).toBe(true);
  });
  it("refuse un domaine sans serveur, laisse passer une panne", async () => {
    const code = (c: string) => () => Promise.reject(Object.assign(new Error(), { code: c }));
    const faux = (c: string) => ({ resolveMx: code(c), resolve4: code(c), resolve6: code(c) }) as unknown as typeof dns;
    expect(await verifierCourriel("a@inexistant-essai.ca", { dns: faux("ENOTFOUND") })).toMatchObject({ raison: "sans_serveur" });
    expect((await verifierCourriel("a@inexistant-essai.ca", { dns: faux("ETIMEOUT") })).accepte).toBe(true);
  });
  it("garde l'ancienne liste si la nouvelle est vide, injoignable ou trop différente, et prévient l'équipe", async () => {
    expect(await mettreAJourListe(async () => [])).toEqual({ etat: "gardee", raison: "vide" });
    expect(await mettreAJourListe(async () => ["une-seule-ligne.com"])).toEqual({ etat: "gardee", raison: "changement" });
    expect(await mettreAJourListe(async () => Promise.reject(new Error("réseau")))).toEqual({ etat: "gardee", raison: "panne" });
    expect((await verifierCourriel("x@yopmail.com", { dns })).accepte).toBe(false);
    const alertes = await p.db.select().from(t.securityAlerts).where(and(eq(t.securityAlerts.kind, "incident"), sql`details->>'sujet' = 'liste_temporaire'`));
    expect(alertes.length).toBeGreaterThan(0);
  });
  it("applique une vraie mise à jour sans toucher aux règles de l'équipe", async () => {
    const { disposableEmailBlocklist } = await import("disposable-email-domains-js");
    const suite = [...disposableEmailBlocklist().filter((d) => d !== "yopmail.com"), "nouveau-jetable-essai.com"];
    expect(await mettreAJourListe(async () => suite)).toMatchObject({ etat: "faite", ajouts: 1, retraits: 1 });
    expect((await verifierCourriel("x@sous.nouveau-jetable-essai.com", { dns })).accepte).toBe(false);
    expect((await verifierCourriel("x@yopmail.com", { dns })).accepte).toBe(true);
    expect((await verifierCourriel("a@yopmail.net", { dns })).accepte).toBe(true);
    await p.db.delete(t.platformSettings).where(eq(t.platformSettings.key, "courriel.liste_temporaire"));
    await p.db.delete(t.emailDomainRules).where(eq(t.emailDomainRules.origin, "automatique"));
  });
});

describe("journaliser", () => {
  const base = { espace: "famille" as const, appareil: "Chrome sur Windows", requete: "req-1" };

  it("garde une empreinte et un masque, jamais le courriel", async () => {
    const reseau = nouveauReseau();
    await journaliser({ ...base, raison: "lien_demande", reseau, courriel: "personne.secrete@exemple.ca" });
    const [l] = await p.db.select().from(t.authEvents).where(eq(t.authEvents.networkHmac, reseau.cle));
    expect(l).toMatchObject({ outcome: "info", emailMasked: "p•••@exemple.ca", emailDomain: null, networkPrefix: expect.stringMatching(/\.x$/) });
    expect(JSON.stringify(l)).not.toContain("secrete");
  });
  it("alerte : 10 comptes essayés depuis un réseau en 5 minutes, une seule fois", async () => {
    const reseau = nouveauReseau();
    for (let i = 0; i < 12; i++) await journaliser({ ...base, raison: "jeton_expire", reseau, courriel: `vise${i}@exemple.ca` });
    const a = await p.db.select().from(t.securityAlerts).where(and(eq(t.securityAlerts.kind, "reseau_plusieurs_comptes"), eq(t.securityAlerts.networkHmac, reseau.cle)));
    expect(a).toHaveLength(1);
    expect(a[0]!.details).toMatchObject({ comptes: 10 });
  });
  it("bloque seul un réseau qui essaie 25 comptes, jamais celui d'où des élèves entrent", async () => {
    const [pirate, ecole] = [nouveauReseau(), nouveauReseau()];
    await journaliser({ ...base, espace: "eleve", raison: "reussi", reseau: ecole });
    for (const reseau of [pirate, ecole]) for (let i = 0; i < 26; i++) await journaliser({ ...base, raison: "jeton_expire", reseau, courriel: `cible${i}@exemple.ca` });
    const b = await p.db.select().from(t.networkBlocks).where(inArray(t.networkBlocks.networkHmac, [pirate.cle, ecole.cle]));
    expect(b.map((x) => x.networkHmac)).toEqual([pirate.cle]);
  });
  it("alerte : 20 échecs sur un compte en une heure", async () => {
    const courriel = `vingt-${nouveauJeton().slice(0, 8).toLowerCase()}@exemple.ca`;
    for (let i = 0; i < 20; i++) await journaliser({ ...base, raison: "2fa_faux", reseau: nouveauReseau(), courriel });
    const l = await p.db.select({ d: t.securityAlerts.details }).from(t.securityAlerts).where(eq(t.securityAlerts.kind, "compte_echecs"));
    expect(l.filter((a) => a.d.sujet === empreinteCourriel(courriel))).toHaveLength(1);
  });
  it("alerte : administration depuis un nouveau pays", async () => {
    const userId = "01900000-0000-7000-8000-00000000abcd";
    const depuis = (pays: string) => ({ ...nouveauReseau(), pays });
    await journaliser({ ...base, espace: "admin", raison: "reussi", reseau: depuis("CA"), userId });
    const lire = () => p.db.select().from(t.securityAlerts).where(and(eq(t.securityAlerts.kind, "admin_nouveau_pays"), sql`details->>'pays' = 'FR'`));
    expect(await lire()).toHaveLength(0);
    await journaliser({ ...base, espace: "admin", raison: "reussi", reseau: depuis("FR"), userId });
    expect(await lire()).toHaveLength(1);
  });
  it("alerte : plus de 50 domaines temporaires en une heure", async () => {
    for (let i = 0; i < 51; i++) await journaliser({ ...base, raison: "domaine_refuse", reseau: nouveauReseau(), courriel: `a@jetable${i}.com` });
    expect((await p.db.select().from(t.securityAlerts).where(eq(t.securityAlerts.kind, "domaines_temporaires"))).length).toBe(1);
  });
  it("deux alertes identiques en même temps n'en font qu'une", async () => {
    const reseau = nouveauReseau();
    const r = await Promise.all(Array.from({ length: 5 }, () => alerter({ genre: "incident", reseau, details: {} })));
    expect(r.filter(Boolean)).toHaveLength(1);
  });
});

it("arrêt rapide : l'équipe ferme un service sans déployer", async () => {
  expect(await estArrete("inscription")).toBe(false);
  await p.db.insert(t.platformSettings).values({ key: "arret.inscription", value: true }).onConflictDoUpdate({ target: t.platformSettings.key, set: { value: true } });
  expect(await estArrete("inscription")).toBe(true);
  await p.db.delete(t.platformSettings).where(eq(t.platformSettings.key, "arret.inscription"));
});

