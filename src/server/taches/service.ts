import "server-only";
import { eq, sql } from "drizzle-orm";
import { verifierCourrier } from "@/server/courrier";
import { avecSysteme, sansIdentite, t } from "@/server/db";
import { essayerExports } from "@/server/exports/fabrique";
import { passerelle } from "@/server/paiement/passerelle";
import { reseauBloque } from "@/server/securite/limiter";
import { mesurer } from "@/server/site/statut";

// Toutes les quinze minutes : l'état des services, mesuré pour vrai. Une sonde fait travailler le service et regarde sa réponse.
// Un service sans sonde n'a pas de ligne neuve : `/statut` dit alors « Non mesuré ». On n'écrit jamais « en service » par supposition.
// L'IA et la sauvegarde ajoutent leur sonde ici quand elles existent.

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
  // Un petit fichier de chaque format, fabriqué pour vrai puis jeté. Aucun jeu d'enseignant n'est lu.
  exports: { nom: "Exports Word et PowerPoint", position: 4, public: true, sondes: [essayerExports] },
};
/** Stripe répond-il, avec un prix que l'application connaît ? Sans clé, pas de sonde : la page dit « Non mesuré ». */
async function toutesLesSondes(): Promise<Record<string, Sonde>> {
  const p = await passerelle();
  return p ? { ...SONDES, paiements: { nom: "Paiements (Stripe)", position: 3, public: true, sondes: [() => p.verifier()] } } : SONDES;
}
const GRAVITE = ["en_service", "ralenti", "en_panne"] as const;

export async function mesurerServices(choisies?: Record<string, Sonde>) {
  const sondes = choisies ?? (await toutesLesSondes());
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
