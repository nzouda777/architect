import { unstable_rethrow } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { EtatCharge } from "@/ecrans/sys/EtatCharge/EtatCharge";
import { EtatErreur } from "@/ecrans/sys/EtatErreur/EtatErreur";
import { Textes } from "@/i18n/Textes";
import { initiales } from "@/i18n/initiales";
import { messages } from "@/messages";
import type { EntreeEnseignant } from "@/ui";

const textes = messages["prof-a"];

/**
 * Une page de l'espace enseignant : l'écran d'attente d'abord, puis le contenu, ou « n'a pas pu être chargé » avec « Réessayer ».
 * Le droit est déjà contrôlé par `definirPage` quand `contenu` commence.
 */
export function PageProf({ qui, classe, ecran, actif, quoi, contenu }: { qui: { nom: string }; classe?: string; ecran: keyof typeof textes; actif: EntreeEnseignant; quoi?: keyof (typeof textes)["erreurs"]; contenu: () => Promise<ReactNode> }) {
  const lu = textes[ecran];
  // Les défis ont leurs propres états dans les maquettes.
  const etat = { utilisateur: { nom: qui.nom, initiales: initiales(qui.nom) }, classe, actif, ...(quoi ? { titre: "ongletTitre" in lu ? lu.ongletTitre : undefined } : {}) };
  return (
    <Textes lots={["prof-a", "cpt", "sys"]}>
      <Suspense fallback={<EtatCharge {...etat} />}>
        <Contenu lire={contenu} ecran={ecran} erreur={<EtatErreur {...etat} quoi={quoi ? textes.erreurs[quoi] : undefined} />} />
      </Suspense>
    </Textes>
  );
}

async function Contenu({ lire, ecran, erreur }: { lire: () => Promise<ReactNode>; ecran: string; erreur: ReactNode }) {
  try {
    return await lire();
  } catch (e) {
    unstable_rethrow(e);
    // Ni message ni valeurs : une erreur de Postgres contient les données.
    console.error(`${ecran} : lecture impossible`, e instanceof Error ? e.name : "");
    return erreur;
  }
}
