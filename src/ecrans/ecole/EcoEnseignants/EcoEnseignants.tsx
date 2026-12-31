"use client";

import { useTranslations } from "next-intl";
import { Souci } from "@/ecrans/cpt/Commun";
import commun from "@/ecrans/cpt/commun.module.css";
import { useEnvoi, useMessage } from "@/ecrans/cpt/useEnvoi";
import { route } from "@/routes";
import { relancerInvitation } from "@/server/actions/ecole";
import { BoutonLien, Carte, CoqueEspace, EntetePage, Etiquette, Icone, Lien, Tableau, Texte } from "@/ui";
import type { CadreEcole } from "../types";
import css from "./EcoEnseignants.module.css";

export interface DonneesEnseignants extends CadreEcole {
  places: number;
  lignes: { id: string; nom: string; classes: string; visite: string; statut: "actif" | "invite"; genre: "f" | "m" | "x"; invitation: string | null }[];
}

export function EcoEnseignants({ utilisateur, places, lignes }: DonneesEnseignants) {
  const t = useTranslations("ecole.EcoEnseignants");
  return (
    <CoqueEspace espace="ecole" actif="EcoEnseignants" utilisateur={utilisateur}>
      <EntetePage titre={t("titre")} sousTitre={t("places", { nombre: places })}>
        <BoutonLien variante="y" href={route("EcoInviter")}>
          <Icone nom="plus" />
          {t("inviter")}
        </BoutonLien>
      </EntetePage>
      <Carte>
        {lignes.length ? (
          <div className={css.large}>
            <Tableau min={600} legende={t("titre")} entetes={[t("nom"), t("classes"), t("visite"), t("statut"), ""]}>
              {lignes.map((l) => (
                <tr key={l.id}>
                  <th scope="row">{l.nom}</th>
                  <td>{l.classes}</td>
                  <td>{l.visite}</td>
                  <td>
                    <Etiquette ton={l.statut === "actif" ? "reussite" : "attente"}>{t(l.statut, { genre: l.genre })}</Etiquette>
                  </td>
                  <td>
                    {l.statut === "invite" && l.invitation ? (
                      <Relancer invitation={l.invitation} nom={l.nom} />
                    ) : (
                      <Lien href={`${route("EcoInviter")}?membre=${l.id}`} aria-label={t("changerNom", { nom: l.nom })}>
                        {t("changer")}
                      </Lien>
                    )}
                  </td>
                </tr>
              ))}
            </Tableau>
          </div>
        ) : (
          <Texte taille={16}>{t("vide")}</Texte>
        )}
      </Carte>
    </CoqueEspace>
  );
}

function Relancer({ invitation, nom }: { invitation: string; nom: string }) {
  const t = useTranslations("ecole.EcoEnseignants");
  const message = useMessage();
  const { envoyer, enCours, reponse, donnees } = useEnvoi(relancerInvitation);
  return (
    <form action={envoyer} className={css.relance}>
      <input type="hidden" name="invitation" value={invitation} />
      {donnees ? (
        <span role="status">{t(donnees.etat)}</span>
      ) : (
        <button type="submit" className={commun.lien} disabled={enCours} aria-busy={enCours || undefined} aria-label={t("relancerNom", { nom })}>
          {t("relancer")}
        </button>
      )}
      <Souci>{message(reponse)}</Souci>
    </form>
  );
}
