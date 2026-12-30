import { t, uuidV7 } from "@/server/db";
import { dans, proprietaire, type Monde } from "../base/monde";
import type { CasDuLot } from "./types";

const soi = "Ne touche que les réglages de la session";
const jour = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);

/** Un défi neuf, à chaque appel : aucun cas ne dépend de l'ordre des autres. */
async function defi(m: Monde, qui: "anne" | "bruno", plus: Partial<typeof t.assignments.$inferInsert> = {}) {
  const p = await proprietaire();
  const id = uuidV7();
  const [classId, studentId] = qui === "anne" ? [m.classeA, m.ana] : [m.classeB, m.ben];
  await p.db.insert(t.assignments).values({ id, classId, createdBy: m[qui], title: "Essai", gameId: m.jeu, status: "ouvert", opensAt: dans(-1), dueAt: dans(3), ...plus });
  await p.db.insert(t.assignmentTargets).values({ assignmentId: id, classId, studentId });
  await p.fermer();
  return id;
}
async function travail(m: Monde, qui: "anne" | "bruno") {
  const assignmentId = await defi(m, qui, { kind: "texte", gameId: null, instructions: "Écris." });
  const p = await proprietaire();
  const id = uuidV7();
  const [classId, studentId] = qui === "anne" ? [m.classeA, m.ana] : [m.classeB, m.ben];
  await p.db.insert(t.submissions).values({ id, assignmentId, classId, studentId, body: "La forêt est verte." });
  await p.fermer();
  return id;
}
const donner = (m: Monde, classe: string) => ({ classe, jeu: m.jeu, pour: "classe", groupe: "", eleves: "[]", ouvre: jour(1), rendre: jour(5), troisEssais: "oui", lecon: "", rappel: "oui" });
const tournoi = (m: Monde, classe: string) => ({ classe, jeu: m.jeu, debut: jour(2), fin: jour(6), affichage: "aucun" });
const eleves = JSON.stringify([{ prenom: "Zoé", initiale: "B.", annee: 4 }]);
const maClasse = { valide: (m: Monde) => ({ id: m.classeA }), autre: (m: Monde) => ({ id: m.classeB }) };
const maClasseChamp = (plus: Record<string, unknown> = {}) => ({ valide: (m: Monde) => ({ classe: m.classeA, ...plus }), autre: (m: Monde) => ({ classe: m.classeB, ...plus }) });

export const cas: CasDuLot = {
  "prof.organiserAccueil": { valide: () => ({ aVoir: "oui", defis: "oui", classes: "oui", planification: "non", nouveautes: "non" }), sansObjet: soi },
  "prof.creerClasse": { valide: () => ({ nom: "5e B", annee: "5", francais: "oui", mathematique: "oui", sciences: "non", univers_social: "non", programme: "QC" }), sansObjet: "Crée une classe pour la session" },
  "prof.creerCode": maClasseChamp(),
  "prof.creerGroupe": { valide: (m) => ({ classe: m.classeA, notion: m.notion }), autre: (m) => ({ classe: m.classeB, notion: m.notion }) },
  "prof.lireEleves": maClasseChamp({ methode: "liste", texte: "Aïcha B.", annee: "" }),
  "prof.ajouterEleves": maClasseChamp({ eleves }),
  "prof.demanderAccord": { valide: (m) => ({ classe: m.classeA, eleve: m.ana, courriel: "parent@exemple.ca" }), autre: (m) => ({ classe: m.classeA, eleve: m.ben, courriel: "parent@exemple.ca" }) },
  "prof.relancerParents": maClasseChamp(),
  "prof.imprimerDemandes": maClasseChamp(),
  "prof.imprimerCartes": maClasseChamp({ remplacer: "oui" }),
  "prof.noterEleve": { valide: (m) => ({ eleve: m.ana, note: "Aime lire." }), autre: (m) => ({ eleve: m.ben, note: "Aime lire." }) },
  "prof.donnerAdapte": { valide: (m) => ({ classe: m.classeA, notion: m.notion }), autre: (m) => ({ classe: m.classeB, notion: m.notion }) },
  "prof.donnerDefi": { valide: (m) => donner(m, m.classeA), autre: (m) => donner(m, m.classeB) },
  "prof.supprimerDefi": { valide: async (m) => ({ defi: await defi(m, "anne") }), autre: async (m) => ({ defi: await defi(m, "bruno") }) },
  "prof.restaurerDefi": { valide: async (m) => ({ defi: await defi(m, "anne", { deletedAt: new Date() }) }), autre: async (m) => ({ defi: await defi(m, "bruno", { deletedAt: new Date() }) }) },
  "prof.relancerDefi": { valide: async (m) => ({ defi: await defi(m, "anne") }), autre: async (m) => ({ defi: await defi(m, "bruno") }) },
  "prof.compterAuTableau": { valide: async (m) => ({ partie: await defi(m, "anne"), question: 0, estimation: "moitie", terminer: false }), autre: async (m) => ({ partie: await defi(m, "bruno"), question: 0, estimation: "moitie", terminer: false }) },
  "prof.corrigerTravail": { valide: async (m) => ({ travail: await travail(m, "anne"), idees: "bien", phrases: "bien", mot: "Bravo", geste: "envoyer" }), autre: async (m) => ({ travail: await travail(m, "bruno"), idees: "bien", phrases: "bien", mot: "Bravo", geste: "envoyer" }) },
  "prof.lancerTournoi": { valide: (m) => tournoi(m, m.classeA), autre: (m) => tournoi(m, m.classeB) },

  "prof.PrfAccueil": { valide: () => ({}), sansObjet: soi },
  "prof.PrfOrganiser": { valide: () => ({}), sansObjet: soi },
  "prof.PrfNouvelle": { valide: () => ({}), sansObjet: "Un formulaire vide" },
  "prof.PrfDefis": { valide: () => ({}), sansObjet: "Ne liste que les classes de la session" },
  "prof.PrfDefi": { valide: () => ({}), sansObjet: "Ne propose que les classes de la session ; un identifiant étranger dans l'adresse est ignoré ou introuvable" },
  "prof.PrfTournoi": { valide: () => ({}), sansObjet: "Ne propose que les classes de la session" },
  "prof.Suivi": { valide: () => ({}), sansObjet: "Ne propose que les classes de la session" },
  "prof.Classe": maClasse,
  "prof.PrfEleves": maClasse,
  "prof.PrfCartes": maClasse,
  "prof.PrfFiche": { valide: (m) => ({ id: m.ana }), autre: (m) => ({ id: m.ben }) },
  "prof.PrfDefiOk": { valide: async (m) => ({ id: await defi(m, "anne") }), autre: async (m) => ({ id: await defi(m, "bruno") }) },
  "prof.PrfResultats": { valide: async (m) => ({ id: await defi(m, "anne") }), autre: async (m) => ({ id: await defi(m, "bruno") }) },
  "prof.PrfDirect": { valide: async (m) => ({ id: await defi(m, "anne") }), autre: async (m) => ({ id: await defi(m, "bruno") }) },
  "prof.PrfCorrection": { valide: async (m) => ({ id: await travail(m, "anne") }), autre: async (m) => ({ id: await travail(m, "bruno") }) },
};
