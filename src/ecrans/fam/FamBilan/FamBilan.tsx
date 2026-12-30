import { useTranslations } from "next-intl";
import { Barre, BoutonLien, Carte, CoqueEspace, EntetePage, Etiquette, Grille, Icone, Ligne, Texte, Titre, TitreDetail } from "@/ui";
import type { CadreFamille } from "../types";
import css from "./FamBilan.module.css";

type Jour = "1" | "2" | "3" | "4" | "5" | "6" | "7";
export interface DonneesBilan extends Required<CadreFamille> {
  /** Lien du fichier. `null` : rien à télécharger encore. */
  pdf: string | null;
  bilan: {
    semaine: string;
    bien: { texte: string; taux: number | null } | null;
    resiste: { texte: string; taux: number | null } | null;
    jours: { jour: Jour; minutes: number }[];
    jeux: { id: string; titre: string; bonnes: number; total: number; reussi: boolean; detail?: string }[];
  } | null;
}

/** Quatre pixels par minute, comme la maquette. Une grosse journée reste dans le cadre. */
const HAUT = 140;

export function FamBilan({ utilisateur, enfant, bilan: b, pdf }: DonneesBilan) {
  const t = useTranslations("fam.FamBilan");
  const echelle = Math.min(4, HAUT / Math.max(1, ...(b?.jours.map((j) => j.minutes) ?? [])));
  return (
    <CoqueEspace espace="famille" actif="FamBilan" enfant={enfant} utilisateur={utilisateur}>
      <EntetePage titre={t("titre", { prenom: enfant.prenom })} sousTitre={b ? t("semaine", { date: b.semaine }) : undefined}>
        {pdf ? (
          <BoutonLien variante="s" href={pdf} download>
            <Icone nom="telecharger" />
            {t("pdf")}
          </BoutonLien>
        ) : null}
      </EntetePage>
      {b ? (
        <>
          <Grille min={280}>
            {(["bien", "resiste"] as const).map((k) => (
              <Carte key={k} fond={k === "bien" ? "vert" : "creme"}>
                <Titre niveau={2}>{t(k)}</Titre>
                <Texte taille={18}>{b[k]?.texte ?? t("bienVide")}</Texte>
                {b[k]?.taux == null ? null : <Barre epaisse valeur={b[k].taux} couleur={k === "bien" ? "vert" : "ambre"} />}
              </Carte>
            ))}
          </Grille>
          <Carte>
            <Titre niveau={2}>{t("temps")}</Titre>
            <div role="img" aria-label={t("tempsTexte", { jours: b.jours.map((j) => `${t(`joursLongs.${j.jour}`)} ${j.minutes}`).join(", ") })} className={css.jours} style={{ "--n": b.jours.length }}>
              {b.jours.map((j) => (
                <div key={j.jour}>
                  <strong>{j.minutes}</strong>
                  <div className={css.barre} style={{ height: Math.round(j.minutes * echelle) }} />
                  {t(`jours.${j.jour}`)}
                </div>
              ))}
            </div>
          </Carte>
          <Carte>
            <Titre niveau={2}>{t("derniers")}</Titre>
            {b.jeux.length ? (
              <div>
                {b.jeux.map((j, i) => (
                  <Ligne key={j.id} premiere={i === 0} droite={<Etiquette ton={j.reussi ? "reussite" : "attente"}>{t(j.reussi ? "reussi" : "reprendre")}</Etiquette>}>
                    <TitreDetail titre={j.titre} detail={j.detail ?? (j.bonnes === j.total ? t("tout") : t("sur", { bonnes: j.bonnes, total: j.total }))} />
                  </Ligne>
                ))}
              </div>
            ) : (
              <Texte taille={16}>{t("aucunJeu")}</Texte>
            )}
          </Carte>
        </>
      ) : (
        <Carte fond="lac">
          <Titre niveau={2}>{t("vide", { prenom: enfant.prenom })}</Titre>
          <Texte taille={18}>{t("videTexte")}</Texte>
        </Carte>
      )}
    </CoqueEspace>
  );
}
