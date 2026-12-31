import "server-only";
import { and, eq, inArray, sql } from "drizzle-orm";
import { ecrireJour } from "@/i18n/dates-prof";
import { dateLongue } from "@/i18n/echeance";
import type { CompteVue, OffreVue } from "@/ecrans/prof-b/PrfCompte/PrfCompte";
import { calculerTaxes, ecrireCents, PROVINCES_CODES, type Province } from "@/ecrans/site/licence";
import { lireAppareils } from "@/server/acces/appareils";
import type { QuiAdulte } from "@/server/acces/cadre";
import { t, type Tx } from "@/server/db";
import { EXPORTS_GRATUITS, lireOffre, type Offre } from "./offre";

const estProvince = (p: string | null): p is Province => p !== null && (PROVINCES_CODES as string[]).includes(p);

function offreVue(o: Offre): OffreVue {
  const a = o.abonnement;
  if (o.offert) return { genre: "offert", date: dateLongue(o.offert) };
  if (!a) return o.genre === "ecole" ? { genre: "ecole" } : { genre: "gratuite", jeux: o.jeux.max, exports: EXPORTS_GRATUITS };
  if (a.echec) return { genre: "echec" };
  if (a.arret) return { genre: "fin", date: ecrireJour(a.arret) };
  if (!a.fin) return { genre: "echec" };
  return { genre: a.interval, montant: ecrireCents(a.cents + (estProvince(a.province) ? calculerTaxes(a.cents, a.province) : 0)), date: ecrireJour(a.fin) };
}

export async function lireCompte(tx: Tx, qui: QuiAdulte, maintenant: Date): Promise<CompteVue> {
  const [u] = await tx.select({ nom: t.users.name, affiche: t.users.displayName, langue: t.users.locale }).from(t.users).where(eq(t.users.id, qui.userId));
  const [r] = await tx.select({ avis: t.userSettings.emailPreferences }).from(t.userSettings).where(eq(t.userSettings.userId, qui.userId));
  const relies = new Set((await tx.select({ p: t.integrations.provider }).from(t.integrations).where(and(eq(t.integrations.userId, qui.userId), inArray(t.integrations.provider, ["google_drive", "canva"])))).map((x) => x.p));
  const offre = await lireOffre(tx, qui, maintenant);
  return {
    nom: u?.affiche ?? u?.nom ?? qui.nom,
    courriel: qui.courriel,
    langue: u?.langue ?? "fr-CA",
    // Un message de parent prévient par défaut ; le résumé du lundi se demande.
    avis: { message: r?.avis.message ?? true, jeu_ia: r?.avis.jeu_ia ?? true, resume_lundi: r?.avis.resume_lundi ?? false },
    offre: offreVue(offre),
    utilise: { jeux: offre.jeux.utilises, max: offre.jeux.max },
    drive: relies.has("google_drive"),
    canva: relies.has("canva"),
    peutRelier: false,
    appareils: (await lireAppareils(tx, qui)).sessions.length,
  };
}

export async function garderAvis(tx: Tx, qui: Pick<QuiAdulte, "userId">, avis: string, actif: boolean): Promise<void> {
  const s = t.userSettings;
  await tx.insert(s).values({ userId: qui.userId, emailPreferences: { [avis]: actif } }).onConflictDoUpdate({ target: s.userId, set: { emailPreferences: sql`${s.emailPreferences} || ${JSON.stringify({ [avis]: actif })}::jsonb`, updatedAt: new Date() } });
}
