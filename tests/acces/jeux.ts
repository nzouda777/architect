import { eq } from "drizzle-orm";
import { avecEleve, t, uuidV7 } from "@/server/db";
import { ouvrirPartie } from "@/server/jeux/parties";
import { proprietaire, type Monde } from "../base/monde";
import type { CasDuLot } from "./types";

/** Une partie de tri en cours, ouverte par le vrai moteur. */
const partie = async (m: Monde, a: "ana" | "ben") => {
  // Le cas de `fam` pose une heure limite de 19 h 30 : sans ceci, la suite échoue le soir.
  const p = await proprietaire();
  await p.db.delete(t.playLimits).where(eq(t.playLimits.studentId, m[a])).finally(() => p.fermer());
  const r = await avecEleve(m[a], (tx) => ouvrirPartie(tx, { eleveId: m[a] }, { modele: "tri" }, true));
  if (r.etat !== "en_cours") throw new Error(`Partie non ouverte : ${r.etat}`);
  return r.partie;
};
/** Un devoir donné à la classe de cet élève. */
const devoir = async (m: Monde, a: "ana" | "ben") => {
  const p = await proprietaire();
  try {
    const [id, classe, prof] = [uuidV7(), a === "ana" ? m.classeA : m.classeB, a === "ana" ? m.anne : m.bruno];
    const jeu = (await p.db.query.games.findFirst({ where: (g, { and, eq, isNull }) => and(isNull(g.ownerId), eq(g.templateSlug, "tri")) }))!;
    await p.db.insert(t.assignments).values({ id, classId: classe, createdBy: prof, title: "Trier", gameId: jeu.id, status: "ouvert" });
    await p.db.insert(t.assignmentTargets).values({ assignmentId: id, classId: classe, studentId: m[a] });
    return id;
  } finally {
    await p.fermer();
  }
};

export const cas: CasDuLot = {
  "jeux.ouvrir": { valide: async (m) => ({ modele: "tri", defi: await devoir(m, "ana") }), sansObjet: "Le devoir d'un autre élève répond « absent », vérifié dans tests/base/jeux.test.ts ; la partie ouverte est toujours celle de la session" },
  "jeux.jouer": { valide: async (m) => ({ partie: await partie(m, "ana"), seq: 0, geste: { etal: "Fruits" } }), autre: async (m) => ({ partie: await partie(m, "ben"), seq: 0, geste: { etal: "Fruits" } }) },
  "jeux.abandonner": { valide: async (m) => ({ partie: await partie(m, "ana") }), autre: async (m) => ({ partie: await partie(m, "ben") }) },
  "jeux.Arcade": { valide: () => ({}), sansObjet: "Page sans adresse à deviner : elle montre les jeux ouverts à tous et les briques de l'élève de la session" },
  "jeux.Jeu": { valide: () => ({ jeu: "marche-du-tri" }), sansObjet: "Un devoir ou un jeu interdit montre « Ce jeu n'est pas ici », sans rien dire de lui" },
};
