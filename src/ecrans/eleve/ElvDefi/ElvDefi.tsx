import { useTranslations } from "next-intl";
import { route } from "@/routes";
import { BoutonLien, Carte, CoqueEleve, Note, Rang, Texte, type Eleve } from "@/ui";
import { Entete } from "../Entete";
import css from "./ElvDefi.module.css";

export interface DonneesDefi {
  eleve: Eleve;
  titre: string;
  /** « Mme Gagnon ». Vide si la personne a quitté la classe. */
  de: string | null;
  classe: string;
  /** Vide : pas de date. */
  quand: { jour: string; heure: string } | null;
  minutes: number | null;
  /** Vide : sans limite. */
  essais: { reste: number; total: number } | null;
  /** « Avant de jouer ». */
  resume: string | null;
  /** La demande de l'enseignant, montrée comme du texte. */
  consigne: string | null;
  /** Jeu fini au moins une fois. */
  resultat: { points: number; sur: number } | null;
  ferme: boolean;
  ecrit: { travail: string | null } | null;
  lecon: string | null;
  jeu: string | null;
  /** Le modèle du jeu est retiré par l'équipe : rien à jouer pour le moment. */
  enPause?: boolean;
}

export function ElvDefi({ eleve, titre, de, classe, quand, minutes, essais, resume, consigne, resultat, ferme, ecrit, lecon, jeu, enPause }: DonneesDefi) {
  const t = useTranslations("eleve.ElvDefi");
  const epuise = essais?.reste === 0;
  return (
    <CoqueEleve actif="ElvClasses" eleve={eleve}>
      <Entete titre={titre}>{de ? t("de", { de, classe }) : t("deClasse", { classe })}</Entete>
      <Carte marge={32} ecart={22}>
        <Rang>
          <Fait titre={quand ? quand.jour : t("sansDate")} detail={quand ? t("avant", { heure: quand.heure }) : t("aTonRythme")} />
          {minutes === null ? null : <Fait titre={t("minutes", { minutes })} detail={t("environ")} />}
          {ecrit ? null : (
            <Fait
              titre={essais ? t("essais", { nombre: essais.reste }) : t("sansLimite")}
              detail={essais && essais.reste < essais.total ? t("encore") : t("meilleur")}
            />
          )}
        </Rang>
        {consigne ? (
          <Note icone="livre">
            <div data-lire="">
              <strong>{t("consigne")}</strong>
              <br />
              <span className={css.libre}>{consigne}</span>
            </div>
          </Note>
        ) : null}
        {resume ? (
          <Note ton="attente" icone="livre">
            <div data-lire="">
              <strong>{t("avantDeJouer")}</strong>
              <br />
              {resume}
            </div>
          </Note>
        ) : null}
        {resultat ? <Note ton="reussite">{t("resultat", { points: resultat.points, sur: resultat.sur })}</Note> : null}
        {ferme ? <Texte taille={18}>{t("ferme")}</Texte> : epuise ? <Texte taille={18}>{t("epuise")}</Texte> : enPause ? <Texte taille={18}>{t("enPause")}</Texte> : null}
        {ecrit && !ecrit.travail && !ferme ? <Texte taille={18}>{de ? t("ecrire", { de }) : t("ecrireSansNom")}</Texte> : null}
        <Rang>
          {lecon ? (
            <BoutonLien variante="s" grand href={route("ElvLecon", { id: lecon })}>
              {t("relire")}
            </BoutonLien>
          ) : null}
          {ecrit?.travail ? (
            <BoutonLien variante="y" grand href={route("ElvRendu", { id: ecrit.travail })}>
              {t("monTravail")}
            </BoutonLien>
          ) : null}
          {jeu && !ferme && !epuise ? (
            <BoutonLien variante="y" grand href={jeu}>
              {t("jouer")}
            </BoutonLien>
          ) : ecrit?.travail ? null : (
            <BoutonLien variante="s" grand href={route("ElvClasses")}>
              {t("revenir")}
            </BoutonLien>
          )}
        </Rang>
      </Carte>
    </CoqueEleve>
  );
}

const Fait = ({ titre, detail }: { titre: string; detail: string }) => (
  <span className={css.fait}>
    <strong className={css.titre}>{titre}</strong>
    {detail}
  </span>
);
