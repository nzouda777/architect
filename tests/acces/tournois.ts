import { and, eq, isNull, sql } from "drizzle-orm";
import { t, uuidV7 } from "@/server/db";
import { dans, proprietaire, type Monde } from "../base/monde";
import type { CasDuLot } from "./types";

type Tournoi = Partial<typeof t.tournaments.$inferInsert>;
type Inscription = Partial<typeof t.tournamentEntries.$inferInsert>;
/** Un tournoi ouvert de 4e année sur un jeu d'Architect. `inscrits` : qui y joue déjà. */
export async function tournoi(m: Monde, inscrits: Record<string, Inscription> = {}, plus: Tournoi = {}, modele = "quiz") {
  const p = await proprietaire();
  try {
    const [id, ligue] = [uuidV7(), uuidV7()];
    const [g] = await p.db.select({ id: t.games.id }).from(t.games).where(and(eq(t.games.templateSlug, modele), isNull(t.games.ownerId))).orderBy(sql`${t.games.createdAt}`, t.games.id).limit(1);
    await p.db.insert(t.tournaments).values({ id, name: `Coupe ${m.marque}`, gameId: g!.id, status: "ouvert", startsAt: dans(-5), endsAt: dans(5), finalAt: dans(4.9), ...plus });
    await p.db.insert(t.leagues).values({ id: ligue, tournamentId: id, grade: 4 });
    const l = Object.entries(inscrits).map(([studentId, x]) => ({ id: uuidV7(), leagueId: ligue, studentId, pseudo: `J${studentId.slice(-6)}`, ...x }));
    if (l.length) await p.db.insert(t.tournamentEntries).values(l);
    return { id, ligue, entree: Object.fromEntries(l.map((x) => [x.studentId, x.id])) };
  } finally {
    await p.fermer();
  }
}
const refusee = async (m: Monde, eleve: string) => (await tournoi(m, { [eleve]: { checkStatus: "refuse" } })).entree[eleve]!;

export const cas: CasDuLot = {
  "eleve.ElvTournoi": { valide: () => ({}), sansObjet: "Mes inscriptions seulement. Un `tournoi` qui n'est pas à moi est ignoré, comme s'il n'existait pas." },
  "eleve.ElvFinale": { valide: async (m) => (await tournoi(m, { [m.ana]: { finalist: true } }), {}), sansObjet: "La finale de mes tournois seulement. Un autre `tournoi` ramène à la page des tournois." },
  "eleve.ElvTitre": {
    valide: async (m) => {
      const p = await proprietaire();
      const mois = new Intl.DateTimeFormat("fr-CA", { month: "long", year: "numeric", timeZone: "America/Toronto" }).format(new Date());
      await p.db.insert(t.titles).values({ studentId: m.ana, label: "Titre d'essai", period: mois }).onConflictDoNothing();
      await p.fermer();
      return {};
    },
    sansObjet: "Mon titre du mois. La page ne reçoit aucun identifiant.",
  },
  "tournoi.trouver": { valide: () => ({}), sansObjet: "Inscrit l'élève de la session. Rien n'est lu dans la demande." },
  "tournoi.direPrete": { valide: async (m) => ({ tournoi: (await tournoi(m, { [m.ana]: { finalist: true } })).id }), autre: async (m) => ({ tournoi: (await tournoi(m, { [m.ben]: { finalist: true } })).id }) },
  "tournoi.contester": { valide: async (m) => ({ inscription: await refusee(m, m.ana), motif: "Elle joue vite, et souvent." }), autre: async (m) => ({ inscription: await refusee(m, m.ben), motif: "Elle joue vite, et souvent." }) },
  "fam.FamTournois": { valide: (m) => ({ id: m.ana }), autre: (m) => ({ id: m.ben }) },
};
