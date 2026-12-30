import { t, uuidV7 } from "@/server/db";
import { proprietaire, type Monde } from "../base/monde";
import type { CasDuLot } from "./types";

const soi = "Ne touche que l'élève de la session";
type Qui = "ana" | "ben";
const ecrire = async <T>(faire: (p: Awaited<ReturnType<typeof proprietaire>>) => Promise<T>) => {
  const p = await proprietaire();
  try {
    return await faire(p);
  } finally {
    await p.fermer();
  }
};
const chez = (m: Monde, a: Qui) => (a === "ana" ? { classe: m.classeA, prof: m.anne, eleve: m.ana } : { classe: m.classeB, prof: m.bruno, eleve: m.ben });

const lecon = (m: Monde, a: Qui) =>
  ecrire(async ({ db }) => {
    const [id, c] = [uuidV7(), chez(m, a)];
    await db.insert(t.lessons).values({ id, ownerId: c.prof, classId: c.classe, title: "Les arbres", subject: "sciences", status: "visible", pages: [["Le tronc porte l'arbre."]] });
    return id;
  });
const defi = (m: Monde, a: Qui) =>
  ecrire(async ({ db }) => {
    const [id, c] = [uuidV7(), chez(m, a)];
    await db.insert(t.assignments).values({ id, classId: c.classe, createdBy: c.prof, kind: "texte", title: "Écrire", instructions: "Décris un arbre.", status: "ouvert" });
    await db.insert(t.assignmentTargets).values({ assignmentId: id, classId: c.classe, studentId: c.eleve });
    return id;
  });
/** Un texte déjà lu par l'enseignant. */
const travail = async (m: Monde, a: Qui) => {
  const assignmentId = await defi(m, a);
  return ecrire(async ({ db }) => {
    const [id, c] = [uuidV7(), chez(m, a)];
    await db.insert(t.submissions).values({ id, assignmentId, classId: c.classe, studentId: c.eleve, body: "Un arbre.", status: "corrige" });
    await db.insert(t.feedback).values({ submissionId: id, authorId: c.prof, ideas: "bien", sentences: "bien", message: "Continue.", sentAt: new Date() });
    return id;
  });
};
const nouvelle = (m: Monde, a: Qui) =>
  ecrire(async ({ db }) => {
    const id = uuidV7();
    await db.insert(t.notifications).values({ id, studentId: m[a], kind: "badge", title: "Un badge", screen: "ElvProfil" });
    return id;
  });
const reglages = { voix: false, lettres: true, contraste: false, calme: true, temps: false, sons: true, taille: "grande" };

export const cas: CasDuLot = {
  "eleve.choisirPersonnage": { valide: () => ({ style: "2", casque: "bleu", pseudo: "Castor-malin" }), sansObjet: soi },
  "eleve.regler": { valide: () => reglages, sansObjet: soi },
  "eleve.rejoindreClasse": { valide: (m) => ({ code: m.codeA }), sansObjet: "Le code est vérifié par la base, et l'élève inscrit est celui de la session" },
  "eleve.finirLecon": { valide: async (m) => ({ lecon: await lecon(m, "ana") }), autre: async (m) => ({ lecon: await lecon(m, "ben") }) },
  "eleve.ameliorerTexte": { valide: async (m) => ({ travail: await travail(m, "ana"), texte: "Un grand arbre." }), autre: async (m) => ({ travail: await travail(m, "ben"), texte: "Un grand arbre." }) },
  "eleve.chercher": { valide: () => ({ mot: "eau" }), sansObjet: "Ne rend que ce que l'élève peut déjà ouvrir" },
  "eleve.ouvrirNouvelle": { valide: async (m) => ({ nouvelle: await nouvelle(m, "ana") }), autre: async (m) => ({ nouvelle: await nouvelle(m, "ben") }) },
  "eleve.Monde": { valide: () => ({}), sansObjet: soi },
  "eleve.Ailleurs": { valide: () => ({}), sansObjet: "Ne lit que les réglages de la session" },
  "eleve.ElvPause": { valide: () => ({}), sansObjet: soi },
  "eleve.ElvBienvenue": { valide: () => ({}), sansObjet: soi },
  "eleve.ElvClasses": { valide: () => ({}), sansObjet: soi },
  "eleve.ElvProfil": { valide: () => ({}), sansObjet: soi },
  "eleve.ElvRecherche": { valide: () => ({}), sansObjet: soi },
  "eleve.ElvReglages": { valide: () => ({}), sansObjet: soi },
  "eleve.ElvMessages": { valide: () => ({}), sansObjet: soi },
  "eleve.ElvDefi": { valide: async (m) => ({ id: await defi(m, "ana") }), autre: async (m) => ({ id: await defi(m, "ben") }) },
  "eleve.ElvLecon": { valide: async (m) => ({ id: await lecon(m, "ana") }), autre: async (m) => ({ id: await lecon(m, "ben") }) },
  "eleve.ElvRendu": { valide: async (m) => ({ id: await travail(m, "ana") }), autre: async (m) => ({ id: await travail(m, "ben") }) },
  "fam.ElvPause": { valide: (m) => ({ id: m.ana }), autre: (m) => ({ id: m.ben }) },
};
