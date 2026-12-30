import { useTranslations } from "next-intl";
import { route } from "@/routes";
import { BoutonLien, Carte, CoqueEleve, cx, Pile, Portrait, Rang, RondIcone, Texte, Titre, type Eleve, type NomIcone, type Personnage, type TonRond } from "@/ui";
import css from "./ElvProfil.module.css";

export const BADGES = ["premiere-maison", "dix-lecons", "bon-coequipier", "champion-mots", "cinq-defis", "un-mois"] as const;
export type Badge = (typeof BADGES)[number];
const DESSINS: Record<Badge, { icone: NomIcone; ton: TonRond }> = {
  "premiere-maison": { icone: "etoile", ton: "jaune" },
  "dix-lecons": { icone: "livre", ton: "vert" },
  "bon-coequipier": { icone: "groupe", ton: "ciel" },
  "champion-mots": { icone: "trophee", ton: "saumon" },
  "cinq-defis": { icone: "drapeau", ton: "jaune" },
  "un-mois": { icone: "horloge", ton: "ciel" },
};
export const NOTIONS = ["vocabulaire", "phrases", "calcul", "fractions", "sciences", "lecture", "accord_verbe"] as const;
export type SlugNotion = (typeof NOTIONS)[number];

export interface DonneesProfil {
  eleve: Eleve & { personnage: Personnage };
  /** Nom de jeu. Vide : il ne l'a pas encore choisi. */
  pseudo: string | null;
  classe: string | null;
  niveau: { suivant: number; avance: number; encore: number };
  notions: { nom: string; taux: number }[];
  /** Un jeu sur la notion la moins sûre. */
  entrainement: { notion: SlugNotion | null; jeu: string } | null;
  badges: Record<Badge, boolean>;
}
const etape = (taux: number) => (taux >= 80 ? "maitrise" : taux >= 60 ? "avance" : "entraine");

export function ElvProfil({ eleve, pseudo, classe, niveau, notions, entrainement, badges }: DonneesProfil) {
  const t = useTranslations("eleve.ElvProfil");
  return (
    <CoqueEleve actif="ElvProfil" eleve={eleve}>
      <div className={css.colonnes}>
        <Carte className={css.moitie}>
          <Rang>
            <Portrait taille={110} personnage={eleve.personnage} />
            <Pile ecart={2}>
              <h1 className={css.nom}>{pseudo ?? eleve.prenom}</h1>
              <Texte taille={16}>{classe ? t("qui", { prenom: eleve.prenom, classe }) : eleve.prenom}</Texte>
            </Pile>
          </Rang>
          <Rang>
            <BoutonLien variante="s" href={route("ElvBienvenue")}>
              {t("avatar")}
            </BoutonLien>
            <BoutonLien variante="s" href={route("ElvReglages")}>
              {t("reglages")}
            </BoutonLien>
          </Rang>
          <Titre niveau={3}>{t("vers", { niveau: niveau.suivant })}</Titre>
          <span className={css.barreNiveau} aria-hidden="true">
            <span className={css.jaune} style={{ width: `${niveau.avance}%` }} />
          </span>
          <Texte taille={16}>{t("encore", { nombre: niveau.encore })}</Texte>
        </Carte>
        <Carte className={css.moitie}>
          <Titre niveau={2}>{t("sais")}</Titre>
          {notions.length ? (
            notions.map((n) => (
              <div key={n.nom}>
                <div className={css.notion}>
                  <span>{n.nom}</span>
                  <span>{t(`etapes.${etape(n.taux)}`)}</span>
                </div>
                <span className={css.barre} aria-hidden="true">
                  <span className={css[etape(n.taux)]} style={{ width: `${n.taux}%` }} />
                </span>
              </div>
            ))
          ) : (
            <Texte taille={18}>{t("pasEncore")}</Texte>
          )}
          {entrainement ? (
            <BoutonLien variante="y" href={entrainement.jeu}>
              {t(`entrainer.${entrainement.notion ?? "autre"}`)}
            </BoutonLien>
          ) : null}
        </Carte>
      </div>
      <Carte>
        <Titre niveau={2}>{t("badges")}</Titre>
        <div className={css.badges} role="list">
          {BADGES.map((b) => (
            <div key={b} role="listitem" aria-label={badges[b] ? undefined : t("aGagner", { nom: t(`noms.${b}`) })} className={cx(css.badge, !badges[b] && css.eteint)}>
              <RondIcone icone={DESSINS[b].icone} ton={badges[b] ? DESSINS[b].ton : "eteint"} taille={82} />
              <strong>{t(`noms.${b}`)}</strong>
            </div>
          ))}
        </div>
      </Carte>
    </CoqueEleve>
  );
}
