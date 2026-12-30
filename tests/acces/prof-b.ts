import { and, eq } from "drizzle-orm";
import { FABRIQUES } from "@/server/exports/fabrique";
import { t, uuidV7 } from "@/server/db";
import { jourIso } from "@/i18n/dates-prof";
import { dans, proprietaire, type Monde, type Proprietaire } from "../base/monde";
import type { CasDuLot } from "./types";

const soi = "Ne touche que la session";
const jour = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
async function ecrire<T>(faire: (p: Proprietaire) => Promise<T>): Promise<T> {
  const p = await proprietaire();
  try {
    return await faire(p);
  } finally {
    await p.fermer();
  }
}
/** Un jeu neuf et relu, à chaque appel. */
const jeu = (m: Monde, qui: "anne" | "bruno") =>
  ecrire(async ({ db }) => {
    const [id, version] = [uuidV7(), uuidV7()];
    await db.insert(t.games).values({ id, ownerId: m[qui], templateSlug: m.modele, title: "Essai", subject: "francais", grade: 4, status: "pret" });
    await db.insert(t.gameVersions).values({ id: version, gameId: id, version: 1, validatedBy: m[qui], validatedAt: new Date() });
    await db.insert(t.gameItems).values({ gameVersionId: version, position: 1, prompt: "Je bâtis des barrages.", answer: "castor" });
    return id;
  });
const exporte = async (m: Monde, qui: "anne" | "bruno") => {
  // Aucune fabrique n'est livrée avec ce lot : une fausse, pour jouer la porte du téléchargement.
  FABRIQUES.docx ??= async () => ({ contenu: new Uint8Array([1]), pages: 1 });
  const gameId = await jeu(m, qui);
  return ecrire(async ({ db }) => {
    const id = uuidV7();
    await db.insert(t.exports_).values({ id, userId: m[qui], gameId, kind: "fiche", format: "docx", fileName: "essai.docx", pages: 1, status: "pret", expiresAt: dans(3) });
    return id;
  });
};
const lecon = (m: Monde, qui: "anne" | "bruno") =>
  ecrire(async ({ db }) => {
    const id = uuidV7();
    await db.insert(t.lessons).values({ id, ownerId: m[qui], title: "L'arbre", subject: "sciences", pages: [["L'arbre a des racines."]] });
    return id;
  });
const prevu = (m: Monde, classId: string) =>
  ecrire(async ({ db }) => {
    const id = uuidV7();
    await db.insert(t.planItems).values({ id, classId, day: jour(1), position: Math.floor(Math.random() * 30_000), title: "Dictée", detail: "Hors plateforme" });
    return id;
  });
const fil = (m: Monde, qui: "anne" | "bruno") =>
  ecrire(async ({ db }) => {
    const l = qui === "anne" ? { classId: m.classeA, teacherId: m.anne, parentId: m.parentAna, studentId: m.ana } : { classId: m.classeB, teacherId: m.bruno, parentId: m.parentBen, studentId: m.ben };
    await db.insert(t.threads).values({ id: uuidV7(), kind: "prive", ...l }).onConflictDoNothing();
    return (await db.select({ id: t.threads.id }).from(t.threads).where(and(eq(t.threads.teacherId, l.teacherId), eq(t.threads.studentId, l.studentId))))[0]!.id;
  });
const paires = JSON.stringify(["maçon", "peintre", "plombier", "menuisier"].map((mot, i) => ({ mot, indice: `Indice ${i}` })));
const surJeu = (plus: Record<string, unknown> = {}) => ({ valide: async (m: Monde) => ({ jeu: await jeu(m, "anne"), ...plus }), autre: async (m: Monde) => ({ jeu: await jeu(m, "bruno"), ...plus }) });

export const cas: CasDuLot = {
  "prof.chercherBiblio": { valide: () => ({ mots: "", annee: "", matiere: "", depuis: 0 }), sansObjet: "Ne rend que des jeux publiés" },
  "prof.partagerJeu": surJeu({ but: "Réviser avant la dictée.", droit: "oui", sansEleve: "oui", signature: "nom" }),
  "prof.chercherPartout": { valide: () => ({ mots: "fractions" }), sansObjet: "Ne cherche que dans ce que la session peut lire" },
  "prof.exporterJeu": surJeu({ format: "canva" }),
  "prof.lireFiche": surJeu(),
  "prof.garderCase": { valide: (m) => ({ classe: m.classeA, titre: "Dictée", genre: "hors", jour: jour(1) }), autre: (m) => ({ classe: m.classeB, titre: "Dictée", genre: "hors", jour: jour(1) }) },
  "prof.supprimerCase": { valide: async (m) => ({ classe: m.classeA, case: await prevu(m, m.classeA) }), autre: async (m) => ({ classe: m.classeB, case: await prevu(m, m.classeB) }) },
  "prof.garderJeu": { valide: () => ({ modele: "paires", titre: "Métiers", matiere: "francais", classe: "", jeu: "", lignes: paires }), sansObjet: "Un identifiant étranger est ignoré : un nouveau jeu est créé pour la session" },
  "prof.modifierLecon": { valide: async (m) => ({ lecon: await lecon(m, "anne"), quoi: "titre", texte: "Le tronc" }), autre: async (m) => ({ lecon: await lecon(m, "bruno"), quoi: "titre", texte: "Le tronc" }) },
  "prof.donnerLecon": { valide: async (m) => ({ classe: m.classeA, lecon: await lecon(m, "anne") }), autre: async (m) => ({ classe: m.classeB, lecon: await lecon(m, "anne") }) },
  "prof.ecrireAuParent": { valide: (m) => ({ eleve: m.ana, classe: m.classeA, parent: m.parentAna, texte: "Bonjour" }), autre: (m) => ({ eleve: m.ben, classe: m.classeB, parent: m.parentBen, texte: "Bonjour" }) },
  "prof.ecrireAClasse": { valide: (m) => ({ classe: m.classeA, texte: "Bonjour" }), autre: (m) => ({ classe: m.classeB, texte: "Bonjour" }) },
  "prof.lireFilParent": { valide: async (m) => ({ fil: await fil(m, "anne") }), autre: async (m) => ({ fil: await fil(m, "bruno") }) },
  "prof.signalerParent": { valide: async (m) => ({ fil: await fil(m, "anne"), raison: "Ce ton m'inquiète" }), autre: async (m) => ({ fil: await fil(m, "bruno"), raison: "Ce ton m'inquiète" }) },
  "prof.PrfMessages": { valide: () => ({}), sansObjet: "Le rang de l'adresse choisit parmi ses conversations" },
  "prof.modifierProfil": { valide: (m) => ({ nom: "Mme Anne", courriel: m.courriel("anne"), langue: "fr-CA" }), sansObjet: soi },
  "prof.confirmerCourriel": { valide: () => ({ jeton: "x".repeat(43) }), sansObjet: "Le jeton ne marche que dans le compte qui l'a demandé" },
  "prof.modifierAvis": { valide: () => ({ avis: "message", actif: true }), sansObjet: soi },
  "prof.quitterPartout": { valide: () => ({}), sansObjet: soi },

  "prof.telechargerExport": { valide: async (m) => ({ id: await exporte(m, "anne") }), autre: async (m) => ({ id: await exporte(m, "bruno") }) },
  "prof.PrfBiblio": { valide: () => ({}), sansObjet: "Ne montre que des jeux publiés" },
  "prof.PrfPartage": { valide: () => ({}), sansObjet: "Ne propose que les jeux de la session" },
  "prof.PrfExport": { valide: async (m) => ({ id: await jeu(m, "anne") }), autre: async (m) => ({ id: await jeu(m, "bruno") }) },
  "prof.PrfExportOk": { valide: async (m) => ({ id: await exporte(m, "anne") }), autre: async (m) => ({ id: await exporte(m, "bruno") }) },
  "prof.PrfPlan": { valide: () => ({}), sansObjet: "Ne propose que les classes de la session" },
  "prof.PrfMateriel": { valide: () => ({}), sansObjet: "Ne propose que les classes de la session" },
  "prof.PrfRecherche": { valide: () => ({}), sansObjet: "Une page vide" },
  "prof.PrfCompte": { valide: () => ({}), sansObjet: soi },
  "prof.PrfCourriel": { valide: () => ({}), sansObjet: "Un formulaire vide" },
  "prof.Studio": { valide: () => ({}), sansObjet: "Le jeu d'un autre est introuvable (tests/base/prof-b.test.ts)" },
  "prof.Ressource": { valide: async (m) => ({ id: await lecon(m, "anne") }), autre: async (m) => ({ id: await lecon(m, "bruno") }) },
  "prof.PrfLimite": {
    valide: async (m) => {
      await ecrire(({ db }) => db.insert(t.usageCounters).values({ userId: m.anne, counter: "jeu_ia", periodStart: `${jourIso(new Date()).slice(0, 7)}-01`, used: 5 }).onConflictDoNothing());
      return {};
    },
    sansObjet: "Les chiffres de la session",
  },
};
