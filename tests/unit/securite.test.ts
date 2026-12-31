import { describe, expect, it, vi } from "vitest";
import { domaineEtParents, formeCanonique, masquerCourriel, nettoyerCourriel, recoitDesCourriels } from "@/server/securite/courriel";
import { examiner, lireReglages, modeLocal } from "@/server/securite/env";
import { lireReseau, normaliserAdresse } from "@/server/securite/reseau";
import { resumerAppareil } from "@/server/securite/appareil";
import { nettoyerListe } from "@/server/securite/liste-temporaire";
import { estRobot } from "@/server/securite/robots";

const S = (c: string) => c.repeat(40);
const enLigne = { NODE_ENV: "production", VERCEL: "1", VERCEL_ENV: "production", APP_URL: "https://architect.exemple.ca", AUTH_SECRET: S("a"), HMAC_SECRET: S("b"), RESEND_API_KEY: "cle-de-test", EMAIL_FROM: "a@exemple.ca", DATABASE_URL: "x", DATABASE_URL_AUTH: "x", CRON_SECRET: S("c") };

describe("variables", () => {
  it("accepte une configuration complète", () => expect(lireReglages(enLigne).APP_URL).toBe("https://architect.exemple.ca"));
  it.each([
    ["secret court", { AUTH_SECRET: "court" }, "AUTH_SECRET", "connexion"],
    ["secret absent", { AUTH_SECRET: "" }, "AUTH_SECRET", "connexion"],
    ["mêmes secrets", { HMAC_SECRET: S("a") }, "HMAC_SECRET", "connexion"],
    ["base absente", { DATABASE_URL: "" }, "DATABASE_URL", "connexion"],
    ["courriel absent", { RESEND_API_KEY: "" }, "RESEND_API_KEY", "courriels"],
    ["clé des tâches absente", { CRON_SECRET: "" }, "CRON_SECRET", "taches"],
    ["page de référence en production", { FIDELITE: "1" }, "FIDELITE", "essai"],
    ["date de démonstration", { DATE_DEMO: "2026-12-29" }, "DATE_DEMO", "essai"],
    ["Google à moitié", { GOOGLE_CLIENT_ID: "identifiant" }, "GOOGLE_CLIENT_SECRET", "google"],
  ])("démarre et signale : %s, sans montrer de valeur", (_, plus, nom, effet) => {
    const { reglages, soucis } = examiner({ ...enLigne, ...plus });
    expect(soucis).toContainEqual(expect.objectContaining({ nom, effet }));
    expect(JSON.stringify(soucis)).not.toContain(S("a"));
    // Un réglage faux n'est jamais utilisé, et rien ne le remplace.
    if (nom in reglages) expect(reglages[nom as "AUTH_SECRET"]).toBeUndefined();
    expect(reglages.GOOGLE_CLIENT_ID).toBeUndefined();
  });
  it("sans aucune clé, seule l'adresse vient de Vercel, jamais d'un visiteur", () => {
    const vide = { NODE_ENV: "production", VERCEL: "1", VERCEL_ENV: "production", VERCEL_PROJECT_PRODUCTION_URL: "essai.exemple.ca" };
    const { reglages, soucis } = examiner(vide);
    expect(Object.entries(reglages).filter(([, v]) => v !== undefined)).toEqual([["APP_URL", "https://essai.exemple.ca"]]);
    expect(soucis.map((s) => s.nom)).toEqual(expect.arrayContaining(["APP_URL", "AUTH_SECRET", "HMAC_SECRET", "DATABASE_URL", "DATABASE_URL_AUTH", "STRIPE_SECRET_KEY"]));
    expect(examiner({ ...enLigne, APP_URL: "http://architect.exemple.ca", VERCEL_URL: "essai.exemple.ca" }).reglages.APP_URL).toBe("https://essai.exemple.ca");
    expect(() => examiner({ NODE_ENV: "production", VERCEL: "1" })).toThrow("APP_URL");
  });
  it.each([
    ["double local en ligne", { BASE_LOCALE: "1" }, "BASE_LOCALE"],
    ["secret public", { NEXT_PUBLIC_STRIPE_SECRET: "x" }, "NEXT_PUBLIC_"],
  ])("refuse de démarrer : %s", (_, plus, mot) => expect(() => lireReglages({ ...enLigne, ...plus })).toThrow(mot));
  it("le double local ne s'ouvre jamais en ligne", () => {
    expect(modeLocal({ NODE_ENV: "development" })).toBe(true);
    expect(modeLocal({ NODE_ENV: "production" })).toBe(false);
    expect(modeLocal({ NODE_ENV: "production", BASE_LOCALE: "1", APP_URL: "http://localhost:3100" })).toBe(true);
    expect(modeLocal({ NODE_ENV: "production", BASE_LOCALE: "1", APP_URL: "https://architect.exemple.ca" })).toBe(false);
    expect(modeLocal({ NODE_ENV: "development", VERCEL: "1" })).toBe(false);
    expect(modeLocal({ NODE_ENV: "development", VERCEL_ENV: "preview" })).toBe(false);
  });
});

describe("réseau", () => {
  const h = (o: Record<string, string>) => new Headers(o);
  it("attaque : un en-tête d'adresse falsifié ne change rien", () => {
    const vrai = lireReseau(h({ "x-vercel-forwarded-for": "203.0.113.7" }), { VERCEL: "1" });
    const faux = lireReseau(h({ "x-vercel-forwarded-for": "203.0.113.7", "x-forwarded-for": "1.2.3.4", "x-real-ip": "5.6.7.8", "cf-connecting-ip": "9.9.9.9", forwarded: "for=1.1.1.1" }), { VERCEL: "1" });
    expect(faux).toEqual(vrai);
    expect(vrai.prefixe).toBe("203.0.113.x");
    // Hors de Vercel, même l'en-tête de Vercel est ignoré : personne ne l'a garanti.
    expect(lireReseau(h({ "x-vercel-forwarded-for": "203.0.113.7" }), {}).prefixe).toBe("local");
  });
  it("regroupe l'IPv6 par /64 et reconnaît une IPv4 déguisée", () => {
    expect(normaliserAdresse("2001:db8:1:2::1")?.reseau).toBe("2001:db8:1:2::/64");
    expect(normaliserAdresse("2001:db8:1:2:ffff:ffff:ffff:ffff")?.reseau).toBe("2001:db8:1:2::/64");
    expect(normaliserAdresse("2001:db8:1:3::1")?.reseau).toBe("2001:db8:1:3::/64");
    expect(normaliserAdresse("::1")?.reseau).toBe("0:0:0:0::/64");
    expect(normaliserAdresse("::ffff:203.0.113.7")?.reseau).toBe("203.0.113.7");
    expect(normaliserAdresse("203.0.113.7, 1.1.1.1")).toBeNull();
  });
  it("l'empreinte ne contient pas l'adresse", () => expect(lireReseau(h({ "x-vercel-forwarded-for": "203.0.113.7" }), { VERCEL: "1" }).cle).toMatch(/^[\w-]{43}$/));
});

describe("courriel", () => {
  it("nettoie", () => {
    expect(nettoyerCourriel("  Nadia@Exemple.CA ")?.courriel).toBe("nadia@exemple.ca");
    expect(nettoyerCourriel("a@école.ca")?.domaine).toBe("xn--cole-9oa.ca");
    for (const x of ["", "a", "a@b", "a@@b.ca", "a@b@c.ca", "a b@c.ca", "a\r\nBcc: x@y.ca", "a@exemple.ca\nx", ".a@b.ca", "a..b@c.ca", "a@-b.ca", "a@1.2.3.4", `${"a".repeat(65)}@b.ca`, `a@${"b".repeat(250)}.ca`, '"a"@b.ca', "a@[127.0.0.1]", "a@localhost"]) expect(nettoyerCourriel(x), x).toBeNull();
  });
  it("remonte aux domaines parents", () => expect(domaineEtParents("a.b.mailinator.com")).toEqual(["a.b.mailinator.com", "b.mailinator.com", "mailinator.com"]));
  it("calcule une forme unique", () => {
    expect(formeCanonique("n.a.dia+1", "googlemail.com")).toBe("nadia@gmail.com");
    expect(formeCanonique("n.adia+x", "exemple.ca")).toBe("n.adia@exemple.ca");
    expect(formeCanonique("nadia+x", "exemple.ca", false)).toBe("nadia+x@exemple.ca");
  });
  it("masque", () => expect(masquerCourriel("melanie@exemple.ca")).toBe("m•••@exemple.ca"));
  const err = (code: string) => Promise.reject(Object.assign(new Error(code), { code }));
  const dns = (mx: () => Promise<{ exchange: string; priority: number }[]>, a: () => Promise<string[]>) => ({ resolveMx: vi.fn(mx), resolve4: vi.fn(a), resolve6: vi.fn(() => err("ENODATA")) }) as unknown as Parameters<typeof recoitDesCourriels>[1];
  it("DNS : absence n'est pas panne", async () => {
    expect(await recoitDesCourriels("x.ca", dns(async () => [{ exchange: "mx.x.ca", priority: 1 }], async () => []))).toBe("recoit");
    expect(await recoitDesCourriels("x.ca", dns(async () => [{ exchange: "", priority: 0 }], async () => ["1.1.1.1"]))).toBe("sans_serveur");
    expect(await recoitDesCourriels("x.ca", dns(() => err("ENODATA"), async () => ["1.1.1.1"]))).toBe("recoit");
    expect(await recoitDesCourriels("x.ca", dns(() => err("ENOTFOUND"), () => err("ENOTFOUND")))).toBe("sans_serveur");
    expect(await recoitDesCourriels("x.ca", dns(() => err("ETIMEOUT"), () => err("ETIMEOUT")))).toBe("panne");
    expect(await recoitDesCourriels("x.ca", dns(() => err("ENODATA"), () => err("ESERVFAIL")))).toBe("panne");
  });
  it("la liste automatique ne touche jamais une vraie messagerie", () => expect(nettoyerListe(["Yopmail.com", "gmail.com", "privaterelay.appleid.com", "appleid.com", "# note", "com", "", "a b.ca"])).toEqual(["yopmail.com"]));
});

it("résume l'appareil sans version", () => {
  expect(resumerAppareil("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36")).toBe("Chrome sur Windows");
  expect(resumerAppareil("Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X) AppleWebKit/605 Version/18.0 Mobile Safari/604")).toBe("Safari sur iPad");
  expect(resumerAppareil(null)).toBe("Appareil inconnu");
});
it("le champ piège démasque un robot", () => {
  const f = new FormData();
  f.set("site_web", "");
  expect(estRobot(f)).toBe(false);
  f.set("site_web", "http://pub");
  expect(estRobot(f)).toBe(true);
});
