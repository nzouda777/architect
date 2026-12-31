import { useTranslations } from "next-intl";
import { personnageDe } from "@/ecrans/cpt/personnages";
import { duree } from "@/i18n/duree";
import { route } from "@/routes";
import { BoutonLien, Carte, Colonnes, CoqueEspace, EntetePage, Grille, Lien, Ligne, Note, Pile, Portrait, Rang, Statistique, Texte, Titre, TitreDetail, type Personnage } from "@/ui";
import { cheminTournois, type CadreFamille } from "../types";
import css from "./FamAccueil.module.css";

export interface SemaineFamille {
  minutes: number;
  /** Minutes permises par le parent pour la semaine. `null` : aucune limite. */
  prevues: number | null;
  defis: { faits: number; total: number; aRendre: { nombre: number; quand: string } | null } | null;
  notion: { nom: string; taux: number } | null;
  activite: string | null;
}
export interface DonneesAccueil extends CadreFamille {
  prenom: string;
  semaine: SemaineFamille | null;
  enfants: { id: string; prenom: string; annee: number; personnage?: Personnage }[];
  message: { de: string; reponse: boolean; detail: string } | null;
  /** Un score de tournoi refusé, encore contestable. */
  refus?: { id: string; prenom: string } | null;
}

export function FamAccueil({ utilisateur, enfant, prenom, semaine: s, enfants, message, refus }: DonneesAccueil) {
  const t = useTranslations("fam.FamAccueil");
  const commun = useTranslations("fam");
  const mesEnfants = (
    <Carte>
      <Titre niveau={2}>{t("enfants")}</Titre>
      {enfants.length ? (
        <div>
          {enfants.map((e, i) => (
            <Ligne
              key={e.id}
              premiere={i === 0}
              droite={
                <BoutonLien variante="g" href={route("FamBilan", { id: e.id })} aria-label={t("ouvrirNom", { prenom: e.prenom })}>
                  {t("ouvrir")}
                </BoutonLien>
              }
            >
              <Rang uneLigne>
                <Portrait taille={46} personnage={e.personnage ?? personnageDe(e.id)} />
                <TitreDetail titre={e.prenom} detail={commun("annee", { annee: e.annee })} />
              </Rang>
            </Ligne>
          ))}
        </div>
      ) : null}
      <BoutonLien variante="s" bloc href={route("FamEnfant")}>
        {t("ajouter")}
      </BoutonLien>
    </Carte>
  );
  return (
    <CoqueEspace espace="famille" actif="FamAccueil" enfant={enfant} utilisateur={utilisateur}>
      <EntetePage titre={t("titre", { prenom })} sousTitre={enfant ? t("semaine", { prenom: enfant.prenom }) : t("bienvenue")} />
      {refus ? (
        <Note ton="attente">
          {t("refus", { prenom: refus.prenom })} <Lien href={cheminTournois(refus.id)}>{t("voir")}</Lien>
        </Note>
      ) : null}
      {s ? (
        <Grille min={200}>
          <Statistique nom={t("temps")} valeur={duree(s.minutes)} detail={s.prevues === null ? undefined : t("prevues", { duree: duree(s.prevues) })} />
          {s.defis ? <Statistique nom={t("defis")} valeur={t("sur", { faits: s.defis.faits, total: s.defis.total })} detail={s.defis.aRendre ? t("aRendre", s.defis.aRendre) : undefined} /> : null}
          {s.notion ? <Statistique nom={t("travailler")} valeur={s.notion.nom} detail={t("reussite", { taux: s.notion.taux })} attention /> : null}
        </Grille>
      ) : null}
      {enfant ? (
        <Colonnes
          large={
            <Carte fond="lac">
              <Titre niveau={2}>{t("ensemble")}</Titre>
              <Texte taille={19}>{s?.activite ?? t("pasEncore", { prenom: enfant.prenom })}</Texte>
              <BoutonLien href={route("FamBilan", { id: enfant.id })}>{t("bilan")}</BoutonLien>
            </Carte>
          }
          etroite={mesEnfants}
        />
      ) : (
        <div className={css.seul}>{mesEnfants}</div>
      )}
      {message ? (
        <Carte>
          <Rang repartir="entre">
            <Pile ecart={2} className={css.message}>
              <Titre niveau={3}>{t(message.reponse ? "aRepondu" : "aEcrit", { nom: message.de })}</Titre>
              <Texte taille={16}>{message.detail}</Texte>
            </Pile>
            <BoutonLien variante="s" href={route("FamMessages")}>
              {t("lire")}
            </BoutonLien>
          </Rang>
        </Carte>
      ) : null}
    </CoqueEspace>
  );
}
