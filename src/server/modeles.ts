import "server-only";
import { and, eq, exists, sql } from "drizzle-orm";
import { t, type Tx } from "@/server/db";

// Un modèle désactivé par l'équipe disparaît partout où l'on propose ou ouvre un jeu. Rien n'est effacé : le réactiver suffit.

/** À mettre dans le `where` de toute lecture de `games` qui propose ou ouvre un jeu. */
export const modeleActif = (tx: Tx) => exists(tx.select({ n: sql`1` }).from(t.gameTemplates).where(and(sql`${t.gameTemplates.slug} = "games"."template_slug"`, eq(t.gameTemplates.status, "actif"))));
export const estActif = async (tx: Tx, slug: string): Promise<boolean> => (await tx.select({ slug: t.gameTemplates.slug }).from(t.gameTemplates).where(and(eq(t.gameTemplates.slug, slug), eq(t.gameTemplates.status, "actif")))).length > 0;
export const modelesActifs = async (tx: Tx): Promise<string[]> => (await tx.select({ slug: t.gameTemplates.slug }).from(t.gameTemplates).where(eq(t.gameTemplates.status, "actif"))).map((x) => x.slug);
