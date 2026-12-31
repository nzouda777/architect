import { sql } from "drizzle-orm";
import { t, uuidV7 } from "@/server/db";
import { decalerJour, lundiDe } from "@/server/temps-de-jeu";
import { proprietaire, type Monde } from "../base/monde";
import type { CasDuLot } from "./types";

const soi = "Ne touche que le compte de la session";
const mien = (m: Monde) => ({ id: m.ana });
const autre = (m: Monde) => ({ id: m.ben });
const ecrire = async <T>(faire: (p: Awaited<ReturnType<typeof proprietaire>>) => Promise<T>) => {
  const p = await proprietaire();
  try {
    return await faire(p);
  } finally {
    await p.fermer();
  }
};
/** Un fil privé entre un parent et l'enseignant de son enfant. */
const fil = (m: Monde, a: "ana" | "ben") =>
  ecrire(async ({ db }) => {
    const de = a === "ana" ? { classId: m.classeA, teacherId: m.anne, parentId: m.parentAna, studentId: m.ana } : { classId: m.classeB, teacherId: m.bruno, parentId: m.parentBen, studentId: m.ben };
    await db.insert(t.threads).values({ id: uuidV7(), kind: "prive", ...de }).onConflictDoNothing();
    const r = await db.execute<{ id: string }>(sql`select id from threads where kind = 'prive' and student_id = ${de.studentId}::uuid and parent_id = ${de.parentId}::uuid`);
    return r.rows[0]!.id;
  });
/** Un enfant de plus pour ce parent : les cas qui ferment un compte ne touchent pas celui des autres cas. */
const enfantNeuf = (m: Monde) =>
  ecrire(async ({ db }) => {
    const id = uuidV7();
    await db.insert(t.students).values({ id, firstName: "Lou", grade: 3, origin: "famille", createdBy: m.parentAna });
    await db.insert(t.guardianships).values({ userId: m.parentAna, studentId: id });
    return id;
  });
const copieOuverte = (m: Monde) => ecrire(async ({ db }) => void (await db.insert(t.dataRequests).values({ kind: "copie", requestedBy: m.parentAna, studentId: m.ana, status: "faite", dueAt: sql`now() + interval '30 days'`, doneAt: new Date() })));
/** Une semaine finie avec du jeu : sans elle, il n'y a pas de bilan à remettre. */
const semaine = (m: Monde) => ecrire(async ({ db }) => void (await db.insert(t.playTime).values({ studentId: m.ana, day: decalerJour(lundiDe(new Date()), -7), classId: null, activity: "jeu", minutes: 12 }).onConflictDoNothing()));
const temps = { ecole: "30", fin: "60", avant: "07:00", apres: "19:30" };

export const cas: CasDuLot = {
  // Ben, et non Ana : ces heures fermeraient les jeux d'Ana, que les cas de `jeux.ts` ouvrent ensuite.
  "fam.reglerTemps": { qui: "parentBen", valide: (m) => ({ eleve: m.ben, ...temps }), autre: (m) => ({ eleve: m.ana, ...temps }) },
  "fam.ajouterMinutes": { valide: (m) => ({ eleve: m.ana }), autre: (m) => ({ eleve: m.ben }) },
  "fam.ecrireALEnseignant": { valide: (m) => ({ eleve: m.ana, classe: m.classeA, enseignant: m.anne, texte: "Bonjour" }), autre: (m) => ({ eleve: m.ben, classe: m.classeB, enseignant: m.bruno, texte: "Bonjour" }) },
  "fam.lireFil": { valide: async (m) => ({ fil: await fil(m, "ana") }), autre: async (m) => ({ fil: await fil(m, "ben") }) },
  "fam.signalerConversation": { valide: async (m) => ({ fil: await fil(m, "ana"), raison: "Ce message m'inquiète" }), autre: async (m) => ({ fil: await fil(m, "ben"), raison: "Ce message m'inquiète" }) },
  "fam.ajouterUnEnfant": { valide: () => ({ prenom: "Mia", annee: "2", code: "" }), sansObjet: "Crée un enfant rattaché à la session" },
  "fam.corrigerEnfant": { valide: (m) => ({ eleve: m.ana, prenom: "Ana", initiale: "K.", annee: "4" }), autre: (m) => ({ eleve: m.ben, prenom: "Pris", initiale: "K.", annee: "4" }) },
  "fam.supprimerEnfant": { valide: async (m) => ({ eleve: await enfantNeuf(m), mot: "SUPPRIMER" }), autre: (m) => ({ eleve: m.ben, mot: "SUPPRIMER" }) },
  "fam.demanderCopie": { valide: (m) => ({ eleve: m.ana }), autre: (m) => ({ eleve: m.ben }) },
  "fam.modifierCompte": { valide: (m) => ({ nom: "parentAna", courriel: m.courriel("parentana"), langue: "fr-CA" }), sansObjet: soi },
  "fam.modifierAvis": { valide: () => ({ avis: "nouvelles", actif: false }), sansObjet: soi },
  "fam.inviterParent": { valide: (m) => ({ eleve: m.ana, courriel: `autre.${m.marque}@exemple.ca` }), autre: (m) => ({ eleve: m.ben, courriel: `autre.${m.marque}@exemple.ca` }) },
  "fam.FamAccueil": { valide: () => ({}), sansObjet: soi },
  "fam.FamMessages": { valide: () => ({}), sansObjet: "Le rang de l'adresse choisit parmi ses conversations" },
  "fam.FamEnfant": { valide: () => ({}), sansObjet: "L'enfant de l'adresse est cherché parmi les siens" },
  "fam.FamCourriel": { valide: () => ({}), sansObjet: "Un formulaire vide" },
  "fam.FamCompte": { valide: () => ({}), sansObjet: soi },
  "fam.FamBilan": { valide: mien, autre },
  "fam.FamTemps": { valide: mien, autre },
  "fam.FamDonnees": { valide: mien, autre },
  "fam.FamCopie": { valide: mien, autre },
  "fam.FamSuppr": { valide: mien, autre },
  "fam.bilanPdf": { valide: async (m) => (await semaine(m), mien(m)), autre },
  "fam.copieFichier": { valide: async (m) => (await copieOuverte(m), mien(m)), autre },
};
