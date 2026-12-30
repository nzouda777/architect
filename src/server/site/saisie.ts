import "server-only";
import { cookies } from "next/headers";
import { z } from "zod";
import { nettoyerCourriel } from "@/server/securite/courriel";

// Deux témoins courts pour qu'un courriel suive la personne d'une page à l'autre sans passer par l'adresse.
// Même forme que ceux de `src/server/acces/visite.ts` : ce site seulement, HTTPS, illisibles par un script.

const TEMOINS = { essai: { nom: "__Host-essai", duree: 30 * 60 }, soumission: { nom: "__Host-soumission", duree: 60 * 60 } } as const;
type Temoin = keyof typeof TEMOINS;

async function lire(t: Temoin): Promise<string | undefined> {
  return (await cookies()).getAll().find((c) => c.name === TEMOINS[t].nom)?.value;
}
async function poser(t: Temoin, valeur: string): Promise<void> {
  (await cookies()).set(TEMOINS[t].nom, valeur, { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: TEMOINS[t].duree });
}

/** Courriel tapé sur l'accueil, relu par l'inscription. Une adresse mal écrite n'est pas gardée. */
export async function garderCourriel(brut: string): Promise<void> {
  const net = nettoyerCourriel(brut);
  if (net) await poser("essai", net.courriel);
}
export const lireCourrielGarde = async (): Promise<string> => nettoyerCourriel((await lire("essai")) ?? "")?.courriel ?? "";

const formeSoumission = z.object({ courriel: z.string().max(254), demo: z.boolean() });
export type SoumissionEnvoyee = z.infer<typeof formeSoumission>;
export const garderSoumission = (s: SoumissionEnvoyee) => poser("soumission", JSON.stringify(s));
export async function lireSoumission(): Promise<SoumissionEnvoyee | null> {
  try {
    return formeSoumission.safeParse(JSON.parse((await lire("soumission")) ?? "null")).data ?? null;
  } catch {
    return null;
  }
}
