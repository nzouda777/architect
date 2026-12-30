import "server-only";
import { baseAuth, t } from "@/server/db";
import type { ESPACES, RAISONS_CONNEXION } from "@/server/db/schema";
import { surveiller } from "./alertes";
import { masquerCourriel, nettoyerCourriel } from "./courriel";
import { empreinte } from "./empreintes";
import type { Reseau } from "./reseau";

export type Raison = (typeof RAISONS_CONNEXION)[number];
export type EspaceJournal = (typeof ESPACES)[number];
export type Resultat = "reussi" | "echec" | "bloque" | "info";

/** Le résultat découle de la raison : personne ne peut noter un échec comme une réussite. */
const RESULTATS: Record<Raison, Resultat> = {
  lien_demande: "info",
  reussi: "reussi",
  jeton_expire: "echec",
  jeton_utilise: "echec",
  code_faux: "echec",
  image_fausse: "echec",
  "2fa_faux": "echec",
  trop_dessais: "bloque",
  domaine_refuse: "echec",
  robot: "bloque",
  compte_suspendu: "bloque",
  reseau_bloque: "bloque",
};

export interface EssaiConnexion {
  raison: Raison;
  espace: EspaceJournal;
  reseau: Reseau;
  appareil: string | null;
  requete: string | null;
  userId?: string | null;
  studentId?: string | null;
  /** Reçu en clair, gardé en empreinte et masqué. */
  courriel?: string | null;
  /** « FORET-28, 3 essais ». Jamais un prénom. */
  sujet?: string | null;
  /** Dernier essai avant un blocage. */
  bloque?: boolean;
}

export const empreinteCourriel = (canonique: string): string => empreinte("courriel", canonique);

/** Écrit un essai de connexion, puis regarde les seuils d'alerte. Une panne du journal n'empêche personne d'entrer, mais elle se voit. */
export async function journaliser(e: EssaiConnexion): Promise<void> {
  const net = e.courriel ? nettoyerCourriel(e.courriel) : null;
  const outcome = e.bloque ? "bloque" : RESULTATS[e.raison];
  const emailHmac = net ? empreinteCourriel(net.courriel) : null;
  try {
    // Sans `returning` : ce rôle ajoute, il ne lit pas.
    await baseAuth().insert(t.authEvents).values({
      space: e.espace,
      outcome,
      reason: e.raison,
      userId: e.userId ?? null,
      studentId: e.studentId ?? null,
      emailHmac,
      emailMasked: net ? masquerCourriel(net.courriel) : null,
      emailDomain: e.raison === "domaine_refuse" ? (net?.domaine ?? null) : null,
      subjectLabel: e.sujet?.slice(0, 60) ?? null,
      networkHmac: e.reseau.cle,
      networkPrefix: e.reseau.prefixe,
      country: e.reseau.pays,
      region: e.reseau.region,
      city: e.reseau.ville,
      deviceLabel: e.appareil?.slice(0, 80) ?? null,
      requestId: e.requete?.slice(0, 80) ?? null,
    });
    await surveiller({ reason: e.raison, outcome, reseau: e.reseau, userId: e.userId, emailHmac, espace: e.espace });
  } catch (erreur) {
    console.error("Journal des connexions : écriture impossible", erreur instanceof Error ? erreur.name : "");
  }
}
