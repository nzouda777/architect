import "server-only";
import { and, eq, inArray, isNull } from "drizzle-orm";
import { createTranslator } from "next-intl";
import { menuPour, ROLES, type Role } from "@/ecrans/admin/roles";
import type { PropsCadre } from "@/ecrans/admin/types";
import { initiales } from "@/i18n/initiales";
import { messages } from "@/messages";
import type { Adulte } from "@/server/acces/identite";
import { t, type Tx } from "@/server/db";

export const texte = createTranslator({ locale: "fr-CA", messages, namespace: "admin" });
type Cle = Parameters<typeof texte>[0];

export const nomRole = (r: Role): string => texte(`roles.${r}`);
/** Le rôle le plus large d'abord. */
export const rolesTries = (roles: readonly Role[]): Role[] => ROLES.filter((r) => roles.includes(r));

/** Haut du menu : la personne connectée et les seules entrées qu'elle peut ouvrir. */
export const cadreAdmin = (qui: Adulte): PropsCadre => ({
  utilisateur: { nom: qui.nom, initiales: initiales(qui.nom), detail: rolesTries(qui.roles).map(nomRole).join(", ") },
  visibles: menuPour(qui.roles),
});

/** Nom d'une action du journal. Une action sans nom écrit garde son code : rien n'est caché. */
export function nomAction(action: string): string {
  const cle = `operations.${action}` as Cle;
  return texte.has(cle as never) ? texte(cle as never) : texte("operationInconnue", { code: action });
}

export async function nomsDe(tx: Tx, ids: readonly (string | null)[]): Promise<Map<string, string>> {
  const uniques = [...new Set(ids.filter((x): x is string => x !== null))];
  if (!uniques.length) return new Map();
  const l = await tx.select({ id: t.users.id, nom: t.users.name }).from(t.users).where(inArray(t.users.id, uniques));
  return new Map(l.map((x) => [x.id, x.nom]));
}

export const existe = {
  compte: async (tx: Tx, id: string) => (await tx.select({ id: t.users.id }).from(t.users).where(eq(t.users.id, id))).length > 0,
  ecole: async (tx: Tx, id: string) => (await tx.select({ id: t.schools.id }).from(t.schools).where(eq(t.schools.id, id))).length > 0,
  contenu: async (tx: Tx, id: string) => (await tx.select({ id: t.libraryItems.id }).from(t.libraryItems).where(eq(t.libraryItems.id, id))).length > 0,
  modele: async (tx: Tx, slug: string) => (await tx.select({ slug: t.gameTemplates.slug }).from(t.gameTemplates).where(eq(t.gameTemplates.slug, slug))).length > 0,
  /** Un tournoi public. Celui d'une classe appartient à son enseignant. */
  tournoi: async (tx: Tx, id: string) => (await tx.select({ id: t.tournaments.id }).from(t.tournaments).where(and(eq(t.tournaments.id, id), isNull(t.tournaments.classId)))).length > 0,
  demande: async (tx: Tx, id: string) => (await tx.select({ id: t.supportTickets.id }).from(t.supportTickets).where(eq(t.supportTickets.id, id))).length > 0,
  annonce: async (tx: Tx, id: string) => (await tx.select({ id: t.announcements.id }).from(t.announcements).where(eq(t.announcements.id, id))).length > 0,
  cadeau: async (tx: Tx, id: string) => (await tx.select({ id: t.offeredPlans.id }).from(t.offeredPlans).where(eq(t.offeredPlans.id, id))).length > 0,
  facture: async (tx: Tx, id: string) => (await tx.select({ id: t.invoices.id }).from(t.invoices).where(eq(t.invoices.id, id))).length > 0,
};

/** Recherche sans accents ni majuscules. Les jokers tapés sont pris au mot. */
export const motifRecherche = (q: string): string => `%${q.trim().replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
