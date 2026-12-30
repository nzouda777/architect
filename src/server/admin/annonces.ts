import "server-only";
import { and, asc, eq, gt } from "drizzle-orm";
import type { DonneesAnnonces } from "@/ecrans/admin/AdmAnnonces/AdmAnnonces";
import { parleDeVente, PUBLICS, type Public } from "@/ecrans/admin/AdmAnnonces/publics";
import { jourMois } from "@/i18n/dates-admin";
import { ajouterJours, aToronto, ecrireJour, jourIso } from "@/i18n/dates-prof";
import type { Adulte } from "@/server/acces/identite";
import { t, type Tx } from "@/server/db";
import { maintenant } from "@/server/horloge";

const a = t.announcements;
const DUREE_JOURS = 3;

export async function lireAnnonces(tx: Tx): Promise<DonneesAnnonces> {
  const ici = maintenant();
  const l = await tx.select({ id: a.id, message: a.message, publics: a.audiences, debut: a.startsAt, fin: a.endsAt, commerciale: a.commercial }).from(a).where(and(eq(a.status, "programmee"), gt(a.endsAt, ici))).orderBy(asc(a.startsAt), asc(a.id)).limit(50);
  const jour = jourIso(ici);
  return {
    depart: { message: "", publics: ["enseignants", "parents", "ecoles"], du: ecrireJour(aToronto(jour, 12)), au: ecrireJour(aToronto(ajouterJours(jour, DUREE_JOURS), 12)) },
    annonces: l.map((x) => ({ id: x.id, message: x.message, publics: PUBLICS.filter((p) => x.publics.includes(p)), du: jourMois(x.debut, ici), au: jourMois(x.fin, ici), commerciale: x.commerciale })),
  };
}

export async function programmerAnnonce(tx: Tx, qui: Adulte, d: { message: string; publics: Public[]; commerciale: boolean; du: Date; au: Date }) {
  // Jamais de vente devant un enfant, même si la case « commerciale » a été oubliée. La base refuse aussi une annonce marquée commerciale.
  if (d.publics.includes("eleves") && (d.commerciale || parleDeVente(d.message))) return { etat: "commerciale" as const };
  const [r] = await tx.insert(a).values({ message: d.message, audiences: d.publics, commercial: d.commerciale, status: "programmee", startsAt: d.du, endsAt: d.au, createdBy: qui.userId }).returning({ id: a.id });
  return { etat: "programmee" as const, id: r!.id };
}
export async function retirerAnnonce(tx: Tx, id: string) {
  const r = await tx.update(a).set({ status: "retiree" }).where(and(eq(a.id, id), eq(a.status, "programmee"))).returning({ id: a.id });
  return { etat: r.length ? ("retiree" as const) : ("deja" as const) };
}
