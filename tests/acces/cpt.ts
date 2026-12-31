import { eq } from "drizzle-orm";
import { t } from "@/server/db";
import { proprietaire, type Monde } from "../base/monde";
import { adulteConnecte } from "../base/sessions";
import type { CasDuLot } from "./types";

/** La dernière session ouverte par cette personne. */
async function sessionDe(m: Monde, qui: "anne" | "bruno") {
  await adulteConnecte(m.courriel(qui));
  const p = await proprietaire();
  const l = await p.db.select({ id: t.sessions.id, le: t.sessions.createdAt }).from(t.sessions).where(eq(t.sessions.userId, m[qui]));
  await p.fermer();
  return l.sort((a, b) => b.le.getTime() - a.le.getTime())[0]!.id;
}
const soi = "Ne touche que le compte de la session";

export const cas: CasDuLot = {
  "cpt.demanderCourriel": { valide: (m) => ({ courriel: m.courriel("anne"), espace: "enseignant" }), sansObjet: soi },
  "cpt.confirmerCourriel": { valide: () => ({ jeton: "x".repeat(43), espace: "enseignant" }), sansObjet: "Le jeton ne marche que dans le compte qui l'a demandé" },
  "cpt.ajouterEspace": { valide: () => ({ espace: "famille" }), sansObjet: soi },
  "cpt.ouvrirFamille": { valide: () => ({}), sansObjet: "Les enfants viennent des liens de parenté de la session" },
  "cpt.verifier": { valide: () => ({ code: "000000" }), sansObjet: soi },
  "cpt.verifierSecours": { valide: () => ({ code: "abcdef-ghijk" }), sansObjet: soi },
  "cpt.verifierMotDePasse": { valide: () => ({ motDePasse: "pas le bon mot" }), sansObjet: soi },
  "cpt.changerMotDePasse": { valide: () => ({ motDePasse: "aaaaaaaaaaaa" }), sansObjet: soi },
  "cpt.MotDePasse": { valide: () => ({}), sansObjet: soi },
  "cpt.preparerDouble": { valide: () => ({}), sansObjet: soi },
  "cpt.ajouterMonEnfant": { valide: () => ({ prenom: "Zia", annee: "2", naissance: "2019", code: "" }), sansObjet: "Crée un enfant rattaché à la session" },
  "cpt.modifierAccord": { valide: (m) => ({ eleve: m.ana, portee: "tournois", accorde: true }), autre: (m) => ({ eleve: m.ben, portee: "tournois", accorde: true }) },
  "cpt.deconnecterAppareil": { valide: async (m) => ({ session: await sessionDe(m, "anne"), espace: "enseignant" }), autre: async (m) => ({ session: await sessionDe(m, "bruno"), espace: "enseignant" }) },
  "cpt.deconnecterAutres": { valide: () => ({ espace: "enseignant" }), sansObjet: soi },
  "cpt.ChoixEspace": { valide: () => ({}), sansObjet: soi },
  "cpt.CptDouble": { valide: () => ({}), sansObjet: soi },
  "cpt.CptAppareils": { valide: () => ({ espace: "enseignant" }), sansObjet: "L'espace demandé est comparé à ceux de la session" },
};
