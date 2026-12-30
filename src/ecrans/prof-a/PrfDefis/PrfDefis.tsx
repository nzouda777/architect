"use client";

import { useTranslations } from "next-intl";
import { useState, type ReactNode } from "react";
import { route } from "@/routes";
import { Barre, BoutonLien, Carte, ChoixSegmente, EntetePage, Icone, Lien, Rang, Tableau, Texte, Titre } from "@/ui";
import { CoqueProf, type Prof } from "../commun";
import css from "./PrfDefis.module.css";

export type Defis = {
  enCours: { id: string; titre: string; classe: string; rendre: string | null; faits: number; total: number; travail: string | null }[];
  programmes: { id: string; titre: string; classe: string; ouvre: string | null; rendre: string | null }[];
  termines: { id: string; titre: string; classe: string; fini: string; moyenne: number | null; travail: string | null }[];
  tournois: { id: string; titre: string; classe: string; debut: string; fin: string; participants: number }[];
};
const STATUTS = ["enCours", "programmes", "termines"] as const;
type Statut = (typeof STATUTS)[number];

/** `apres` : le message « supprimé, Annuler », quand il y en a un. */
export function PrfDefis({ prof, defis: d, depart = "enCours", apres }: { prof: Prof; defis: Defis; depart?: Statut; apres?: ReactNode }) {
  const t = useTranslations("prof-a.PrfDefis");
  const c = useTranslations("prof-a.commun");
  const [statut, setStatut] = useState<Statut>(depart);
  const resultats = (x: { id: string; titre: string; travail: string | null }) =>
    x.travail ? (
      <Lien href={route("PrfCorrection", { id: x.travail })} aria-label={`${t("corriger")} : ${x.titre}`}>
        {t("corriger")}
      </Lien>
    ) : (
      <Lien href={route("PrfResultats", { id: x.id })} aria-label={t("resultatsDe", { titre: x.titre })}>
        {t("voirLesResultats")}
      </Lien>
    );
  return (
    <CoqueProf prof={prof} actif="PrfDefis">
      <EntetePage titre={t("titre")}>
        <Rang>
          <BoutonLien variante="s" href={route("PrfTournoi")}>
            {t("creerUnTournoi")}
          </BoutonLien>
          <BoutonLien variante="y" href={route("PrfDefi")}>
            <Icone nom="plus" />
            {t("donnerUnDefi")}
          </BoutonLien>
        </Rang>
      </EntetePage>
      <ChoixSegmente etiquette={t("statut")} options={STATUTS.map((valeur) => ({ valeur, texte: t(valeur) }))} valeur={statut} onChange={setStatut} />
      <Carte>
        {statut === "enCours" ? (
          d.enCours.length ? (
            <div className={css.large}>
              <Tableau min={600} legende={t("enCours")} entetes={[t("defi"), t("classe"), t("aRendre"), t("fait"), ""]}>
                {d.enCours.map((x) => (
                  <tr key={x.id}>
                    <th scope="row">{x.titre}</th>
                    <td>{x.classe}</td>
                    <td>{x.rendre ?? t("sansDate")}</td>
                    <td>
                      <Rang uneLigne>
                        <span className={css.barre}>
                          <Barre valeur={x.total ? Math.round((x.faits / x.total) * 100) : 0} />
                        </span>
                        {t("sur", { faits: x.faits, total: x.total })}
                      </Rang>
                    </td>
                    <td>{resultats(x)}</td>
                  </tr>
                ))}
              </Tableau>
            </div>
          ) : (
            <Texte>{t("aucunEnCours")}</Texte>
          )
        ) : statut === "programmes" ? (
          d.programmes.length ? (
            <Tableau min={600} legende={t("programmes")} entetes={[t("defi"), t("classe"), t("ouvreLe"), t("aRendre"), ""]}>
              {d.programmes.map((x) => (
                <tr key={x.id}>
                  <th scope="row">{x.titre}</th>
                  <td>{x.classe}</td>
                  <td>{x.ouvre ?? t("brouillon")}</td>
                  <td>{x.rendre ?? t("sansDate")}</td>
                  <td>
                    <Lien href={`${route("PrfDefi")}?defi=${x.id}`} aria-label={t("modifierDefi", { titre: x.titre })}>
                      {t("modifier")}
                    </Lien>
                  </td>
                </tr>
              ))}
            </Tableau>
          ) : (
            <Texte>{t("aucunProgramme")}</Texte>
          )
        ) : d.termines.length ? (
          <Tableau min={600} legende={t("termines")} entetes={[t("defi"), t("classe"), t("finiLe"), t("moyenne"), ""]}>
            {d.termines.map((x) => (
              <tr key={x.id}>
                <th scope="row">{x.titre}</th>
                <td>{x.classe}</td>
                <td>{x.fini}</td>
                <td>{x.moyenne === null ? t("sansMoyenne") : c("pourcent", { n: x.moyenne })}</td>
                <td>{resultats(x)}</td>
              </tr>
            ))}
          </Tableau>
        ) : (
          <Texte>{t("aucunTermine")}</Texte>
        )}
      </Carte>
      {d.tournois.length ? (
        <Carte>
          <Titre niveau={2}>{t("tournois")}</Titre>
          <Tableau min={600} legende={t("tournois")} entetes={[t("tournoi"), t("classe"), t("du"), t("au"), t("participants")]}>
            {d.tournois.map((x) => (
              <tr key={x.id}>
                <th scope="row">{x.titre}</th>
                <td>{x.classe}</td>
                <td>{x.debut}</td>
                <td>{x.fin}</td>
                <td>{x.participants}</td>
              </tr>
            ))}
          </Tableau>
        </Carte>
      ) : null}
      {apres}
    </CoqueProf>
  );
}
