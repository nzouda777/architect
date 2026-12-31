import { and, eq, isNull, sql } from "drizzle-orm";
import { t, uuidV7 } from "@/server/db";
import { proprietaire, type Monde } from "../base/monde";
import type { CasDuLot } from "./types";

/** Une équipe d'enquête dans la classe d'Ana (avec Cléo) ou dans celle de Ben, où Ana n'est pas. */
export const equipe = async (m: Monde, a: "ana" | "ben"): Promise<string> => {
  const p = await proprietaire();
  try {
    const id = uuidV7();
    const classId = a === "ana" ? m.classeA : m.classeB;
    const [g] = await p.db.select({ id: t.games.id }).from(t.games).where(and(eq(t.games.templateSlug, "enquete"), isNull(t.games.ownerId))).orderBy(sql`(select count(*) from game_items i join game_versions v on v.id = i.game_version_id where v.game_id = ${t.games.id}) desc`, t.games.id).limit(1);
    await p.db.insert(t.teams).values({ id, classId, gameId: g!.id });
    await p.db.insert(t.teamMembers).values((a === "ana" ? [m.ana, m.cleo] : [m.ben]).map((studentId) => ({ teamId: id, classId, studentId })));
    return id;
  } finally {
    await p.fermer();
  }
};

export const cas: CasDuLot = {
  "eleve.ElvEquipe": { valide: async (m) => ({ id: await equipe(m, "ana") }), autre: async (m) => ({ id: await equipe(m, "ben") }) },
  "equipe.presence": { methode: "POST", valide: async (m) => ({ id: await equipe(m, "ana") }), autre: async (m) => ({ id: await equipe(m, "ben") }) },
  "equipe.dire": { valide: async (m) => ({ equipe: await equipe(m, "ana"), phrase: "idee" }), autre: async (m) => ({ equipe: await equipe(m, "ben"), phrase: "idee" }) },
  "prof.PrfEquipes": { valide: (m) => ({ id: m.classeA }), autre: (m) => ({ id: m.classeB }) },
  "prof.enregistrerEquipes": { valide: (m) => ({ classe: m.classeA, jeu: m.jeu, places: [] }), autre: (m) => ({ classe: m.classeB, jeu: m.jeu, places: [] }) },
};
