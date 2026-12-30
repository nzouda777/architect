import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { autresEntetes, estPageStripe, PAGES_STRIPE, politique } from "@/entetes";
import { proxy } from "@/proxy";
import { ROUTES } from "@/routes";

const enLigne = { developpement: false, https: true };
const directive = (csp: string, nom: string) => csp.split("; ").find((d) => d.startsWith(`${nom} `)) ?? "";
afterEach(() => vi.unstubAllEnvs());

describe("politique de sécurité", () => {
  it("aucun script en ligne, nonce et strict-dynamic", () => {
    const s = directive(politique("abc", "/", enLigne), "script-src");
    expect(s).toBe("script-src 'self' 'nonce-abc' 'strict-dynamic'");
  });
  it("l'exception de style ne vaut que pour l'attribut", () => {
    const csp = politique("abc", "/", enLigne);
    expect(directive(csp, "style-src")).not.toContain("unsafe-inline");
    expect(directive(csp, "style-src-attr")).toBe("style-src-attr 'unsafe-inline'");
    expect(csp.match(/unsafe-/g)).toHaveLength(1);
    expect(csp).not.toContain("sha256");
  });
  it("Stripe seulement sur les pages de paiement, qui existent toutes", () => {
    const chemins: string[] = Object.values(ROUTES);
    for (const c of chemins) expect(politique("n", c, enLigne).includes("stripe"), c).toBe(estPageStripe(c));
    for (const p of PAGES_STRIPE) expect(chemins).toContain(p);
    expect(politique("n", "/famille/abonnement/paiement/autre", enLigne)).not.toContain("stripe");
  });
  it("personne n'encadre le site, aucun objet, aucune autre destination de formulaire", () => {
    const csp = politique("n", "/connexion", enLigne);
    for (const d of ["frame-ancestors 'none'", "object-src 'none'", "base-uri 'none'", "form-action 'self'"]) expect(csp).toContain(d);
  });
  it("en-têtes fixes", () => {
    const h = autresEntetes("/enseignant", true);
    expect(h["strict-transport-security"]).toMatch(/max-age=63072000; includeSubDomains; preload/);
    expect(h).toMatchObject({ "x-content-type-options": "nosniff", "x-frame-options": "DENY", "referrer-policy": "strict-origin-when-cross-origin" });
    expect(h["permissions-policy"]).toMatch(/camera=\(\).*microphone=\(\)/);
    expect(autresEntetes("/classe", true)["permissions-policy"]).toContain("camera=(self)");
  });
});

describe("proxy", () => {
  const passer = (chemin: string, o: { temoins?: string; entetes?: Record<string, string>; methode?: string } = {}) => proxy(new NextRequest(`https://architect.exemple.ca${chemin}`, { method: o.methode, headers: { ...(o.temoins ? { cookie: o.temoins } : {}), ...o.entetes } }));
  it("un nonce neuf à chaque réponse", () => expect(passer("/").headers.get("content-security-policy")).not.toBe(passer("/").headers.get("content-security-policy")));
  it("écrase le nonce et le chemin envoyés par un visiteur", () => {
    const r = passer("/connexion", { entetes: { "x-nonce": "pirate", "x-chemin": "/admin", "content-security-policy": "script-src *" } });
    expect(r.headers.get("x-middleware-request-x-nonce")).not.toBe("pirate");
    expect(r.headers.get("x-middleware-request-x-chemin")).toBe("/connexion");
    expect(r.headers.get("x-middleware-request-content-security-policy")).not.toContain("*");
  });
  it.each(["/enseignant", "/famille/abonnement", "/ecole", "/admin/journal", "/compte/supprimer"])("sans témoin, %s mène à la connexion", (c) => expect(passer(c).headers.get("location")).toBe(`https://architect.exemple.ca/connexion?suite=${encodeURIComponent(c)}`));
  it("un élève va à la porte des élèves", () => expect(passer("/eleve/boutique").headers.get("location")).toBe("https://architect.exemple.ca/classe"));
  it("ne redirige pas une action : elle répond elle-même", () => expect(passer("/enseignant", { methode: "POST" }).headers.get("location")).toBeNull());
  it("les pages publiques et « /enseignants » restent ouvertes", () => {
    for (const c of ["/", "/enseignants", "/familles", "/ecoles", "/connexion", "/compte/supprimer/confirme"]) expect(passer(c).headers.get("location"), c).toBeNull();
  });
  it("l'exception de /ref n'existe pas en production", () => {
    vi.stubEnv("FIDELITE", "1");
    vi.stubEnv("VERCEL_ENV", "production");
    expect(passer("/ref/Accueil").headers.get("content-security-policy")).not.toContain("sha256");
  });
  it("aucune page privée n'est gardée en cache", () => expect(passer("/connexion").headers.get("cache-control")).toBe("private, no-store"));
});
