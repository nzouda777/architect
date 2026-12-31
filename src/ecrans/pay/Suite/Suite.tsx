import type { ReactNode } from "react";
import { route } from "@/routes";
import { Carte, EntetePage, Lien, Pile, Rang, RondIcone, Texte, Titre } from "@/ui";
import { CoqueAbo, type CadreAbo } from "../Coque";

/** Une page qui dit ce qui vient d'être fait : AboChange, AboArrete, AboRegle, AboRembOk, PrfArrete. */
export function Suite({ cadre, retour, titre, sousTitre, attente, fait, detail, children }: { cadre: CadreAbo; retour?: string; titre: string; sousTitre: string; attente?: boolean; fait: string; detail: string; children: ReactNode }) {
  return (
    <CoqueAbo cadre={cadre}>
      <EntetePage retour={retour ? <Lien href={route(cadre.espace === "famille" ? "AboGestion" : "PrfAbonnement")}>{retour}</Lien> : undefined} titre={titre} sousTitre={sousTitre} />
      <Carte>
        <Rang>
          <RondIcone icone={attente ? "horloge" : "coche"} ton={attente ? "attente" : "reussite"} />
          <Pile ecart={4}>
            <Titre niveau={2}>{fait}</Titre>
            <Texte taille={16}>{detail}</Texte>
          </Pile>
        </Rang>
        {children}
      </Carte>
    </CoqueAbo>
  );
}
