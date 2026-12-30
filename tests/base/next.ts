// Remplace, dans les tests, ce que Next.js et Vercel fournissent pendant une requête.
import { vi } from "vitest";

vi.mock("next/headers", async () => {
  const { courant } = await import("./visiteur");
  return {
    headers: async () => courant().entetes,
    cookies: async () => {
      const { pot } = courant();
      return {
        getAll: () => [...pot].map(([name, value]) => ({ name, value })),
        set: (nom: string, valeur: string, o: { maxAge: number }) => void (o.maxAge > 0 ? pot.set(nom, valeur) : pot.delete(nom)),
      };
    },
  };
});
vi.mock("next/server", async (original) => {
  const { courant } = await import("./visiteur");
  return { ...(await original<object>()), connection: async () => {}, after: (f: () => Promise<void>) => void courant().suites.push(f) };
});
// Sur Vercel, l'adresse vient d'un en-tête garanti. Ici on ne change que cette lecture : le reste se croit en local.
vi.mock("@/server/securite/reseau", async (original) => {
  const vrai = await original<typeof import("@/server/securite/reseau")>();
  return { ...vrai, lireReseau: (h: Headers) => vrai.lireReseau(h, { VERCEL: "1" }) };
});
vi.mock("@/server/courrier", async () => {
  const { boite } = await import("./visiteur");
  const vrai = await vi.importActual<typeof import("@/server/courrier")>("@/server/courrier");
  return { ...vrai, envoyer: async (c: (typeof boite)[number]) => void boite.push(c) };
});
