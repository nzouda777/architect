import { unstable_rethrow } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { EtatCharge } from "@/ecrans/sys/EtatCharge/EtatCharge";
import { EtatErreur } from "@/ecrans/sys/EtatErreur/EtatErreur";
import { Textes } from "@/i18n/Textes";
import { initiales } from "@/i18n/initiales";
import { messages, type Lot } from "@/messages";
import type { EntreeEnseignant } from "@/ui";

const textes = messages["prof-a"];

type Cadre = { qui: { nom: string }; classe?: string; /** `null` : une page qui n'est pas dans le menu. */ actif: EntreeEnseignant | null; contenu: () => Promise<ReactNode> };

/**
 * Une page de l'espace enseignant : l'écran d'attente d'abord, puis le contenu, ou « n'a pas pu être chargé » avec « Réessayer ».
 * Le droit est déjà contrôlé par `definirPage` quand `contenu` commence. Sans `quoi`, les états gardent les textes des maquettes des défis.
 */
export function CadrePage({ qui, classe, actif, contenu, lots, ecran, titre, quoi }: Cadre & { lots: readonly Lot[]; ecran: string; titre?: string; quoi?: string }) {
  const etat = { utilisateur: { nom: qui.nom, initiales: initiales(qui.nom) }, classe, actif, ...(quoi ? { titre } : {}) };
  return (
    <Textes lots={lots}>
      <Suspense fallback={<EtatCharge {...etat} />}>
        <Contenu lire={contenu} ecran={ecran} erreur={<EtatErreur {...etat} quoi={quoi} />} />
      </Suspense>
    </Textes>
  );
}

export function PageProf({ ecran, quoi, ...cadre }: Cadre & { ecran: keyof typeof textes; quoi?: keyof (typeof textes)["erreurs"] }) {
  const lu = textes[ecran];
  return <CadrePage {...cadre} lots={["prof-a", "cpt", "sys"]} ecran={ecran} titre={"ongletTitre" in lu ? lu.ongletTitre : undefined} quoi={quoi ? textes.erreurs[quoi] : undefined} />;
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
