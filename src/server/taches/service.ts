import "server-only";
import { eq, sql } from "drizzle-orm";
import { verifierCourrier } from "@/server/courrier";
import { avecSysteme, sansIdentite, t } from "@/server/db";
import { reseauBloque } from "@/server/securite/limiter";
import { mesurer } from "@/server/site/statut";

// Toutes les quinze minutes : l'état des services, mesuré pour vrai. Une sonde fait travailler le service et regarde sa réponse.
// Un service sans sonde n'a pas de ligne neuve : `/statut` dit alors « Non mesuré ». On n'écrit jamais « en service » par supposition.
// L'IA, les paiements, les exports et la sauvegarde ajoutent leur sonde ici quand ils existent.

interface Sonde {
  nom: string;
  position: number;
  public: boolean;
  sondes: (() => Promise<unknown>)[];
}
const SONDES: Record<string, Sonde> = {
  // Un jeu publié, sa version et ses questions : ce que charge une partie.
  jeux: {
    nom: "Jeux et classes",
    position: 0,
    public: true,
    sondes: [() => sansIdentite((tx) => tx.select({ jeu: t.gameTemplates.slug }).from(t.gameTemplates).limit(1)), () => avecSysteme("mesure du service", (tx) => tx.select({ id: t.gameItems.id }).from(t.gameItems).innerJoin(t.gameVersions, eq(t.gameVersions.id, t.gameItems.gameVersionId)).limit(1))],
  },
  // La base des connexions, et le service qui envoie les liens. Les deux, sinon personne n'entre.
  connexion: { nom: "Connexion et courriels", position: 2, public: true, sondes: [() => reseauBloque("mesure du service"), verifierCourrier] },
};
const GRAVITE = ["en_service", "ralenti", "en_panne"] as const;

export async function mesurerServices(sondes: Record<string, Sonde> = SONDES) {
  const releves = await Promise.all(
    Object.entries(sondes).map(async ([service, s]) => {
      const etats = await Promise.all(s.sondes.map(mesurer));
      return { service, name: s.nom, position: s.position, public: s.public, detail: null, checkedAt: new Date(), status: GRAVITE.findLast((g) => etats.includes(g))! };
    }),
  );
  const c = t.serviceChecks;
  await avecSysteme("relevé de l'état du service", (tx) =>
    tx.insert(c).values(releves).onConflictDoUpdate({ target: c.service, set: { status: sql`excluded.status`, detail: null, checkedAt: sql`excluded.checked_at` }, setWhere: sql`${c.checkedAt} <= excluded.checked_at` }),
  );
  return { mesures: releves.length, pannes: releves.filter((r) => r.status === "en_panne").length, lents: releves.filter((r) => r.status === "ralenti").length };
}
