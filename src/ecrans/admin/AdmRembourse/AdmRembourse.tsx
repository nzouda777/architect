import { useTranslations } from "next-intl";
import { route } from "@/routes";
import { BoutonLien, Carte, CoqueEspace, EntetePage, Pile, Rang, RondIcone, Texte, Titre } from "@/ui";
import type { PropsCadre } from "../types";

export interface DonneesRembourse {
  montant: string;
  client: string;
  fin: string | null;
  /** `attente` : écrit chez nous, pas encore pris par Stripe. Une tâche le reprend. */
  etat: "attente" | "transmis" | "refuse";
}

export function AdmRembourse({ utilisateur, visibles, montant, client, fin, etat }: PropsCadre & DonneesRembourse) {
  const t = useTranslations("admin.AdmRembourse");
  return (
    <CoqueEspace espace="administration" actif="AdminPaiements" utilisateur={utilisateur} visibles={visibles}>
      <EntetePage titre={t(etat === "refuse" ? "titreRefuse" : etat === "attente" ? "titreAttente" : "titre", { montant })} sousTitre={fin ? t("sousTitre", { nom: client, fin }) : t("sousTitreSans", { nom: client })} />
      <Carte>
        <Rang>
          <RondIcone icone={etat === "transmis" ? "coche" : "horloge"} ton={etat === "transmis" ? "reussite" : etat === "refuse" ? "alerte" : "attente"} />
          <Pile ecart={4}>
            <Titre niveau={2}>{t(etat)}</Titre>
            <Texte taille={16}>{t("delai")}</Texte>
          </Pile>
        </Rang>
        <BoutonLien href={route("AdminPaiements")}>{t("retour")}</BoutonLien>
      </Carte>
    </CoqueEspace>
  );
}
