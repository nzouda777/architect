import { useTranslations } from "next-intl";
import { heure } from "@/i18n/dates";
import { Carte, Etiquette, Ligne, Rang, RondIcone, Texte, Titre, TitreDetail, type Ton } from "@/ui";
import { PageSite, Section } from "../Vitrine";
import css from "./SitStatut.module.css";

export type EtatService = "en_service" | "ralenti" | "en_panne" | "inconnu";
export type NomService = "jeux" | "ia" | "connexion" | "paiements" | "exports";
export interface Incident {
  titre: string;
  debut: Date;
  fin: Date | null;
}
export interface Statut {
  verifieLe: Date;
  services: { nom: NomService; etat: EtatService }[];
  /** `null` : la liste n'a pas pu être lue. */
  incidents: Incident[] | null;
}

const TONS: Record<EtatService, Ton> = { en_service: "reussite", ralenti: "attente", en_panne: "alerte", inconnu: "neutre" };
const FUSEAU = "America/Toronto";
const dateLongue = (d: Date, annee: boolean) => new Intl.DateTimeFormat("fr-CA", { timeZone: FUSEAU, day: "numeric", month: "long", ...(annee ? { year: "numeric" } : {}) }).format(d);

/** Le titre ne dit « tout » que si chaque service a été mesuré et répond. */
export function titreStatut(services: Statut["services"]): "tout" | "mesure" | "ralenti" | "panne" | "inconnu" {
  const a = (e: EtatService) => services.some((s) => s.etat === e);
  if (a("en_panne")) return "panne";
  if (a("ralenti")) return "ralenti";
  if (!a("en_service")) return "inconnu";
  return a("inconnu") ? "mesure" : "tout";
}
const ROND = { tout: ["coche", "reussite"], mesure: ["coche", "reussite"], ralenti: ["attention", "jaune"], panne: ["attention", "alerte"], inconnu: ["question", "neutre"] } as const;

export function SitStatut({ statut, exemple }: { statut: Statut; exemple?: boolean }) {
  const t = useTranslations("site.SitStatut");
  const titre = titreStatut(statut.services);
  const [icone, ton] = ROND[titre];
  const duree = (i: Incident) => {
    if (!i.fin) return undefined;
    const minutes = Math.max(1, Math.round((i.fin.getTime() - i.debut.getTime()) / 60_000));
    return minutes < 120 ? t("duree", { minutes }) : t("dureeHeures", { heures: Math.round(minutes / 60) });
  };
  return (
    <PageSite>
      <Section pile="serre">
        <Rang>
          <RondIcone icone={icone} ton={ton} />
          <Titre aspect="vitrine" className={css.titre}>
            {t(`titres.${titre}`)}
          </Titre>
        </Rang>
        <Texte taille={17} gris>
          {t(exemple ? "verifieExemple" : "verifie", { date: dateLongue(statut.verifieLe, true), heure: heure(statut.verifieLe) })}
        </Texte>
        <Carte fond="gris">
          <div>
            {statut.services.map((s, i) => (
              <Ligne key={s.nom} premiere={i === 0} droite={<Etiquette ton={TONS[s.etat]}>{t(`etats.${s.etat}`)}</Etiquette>}>
                <TitreDetail titre={t(`services.${s.nom}`)} />
              </Ligne>
            ))}
          </div>
        </Carte>
        <h2 className={css.incidents}>{t("incidents")}</h2>
        <div>
          {statut.incidents?.length ? null : <Texte>{t(statut.incidents ? "aucun" : "illisibles")}</Texte>}
          {statut.incidents?.map((i, n) => (
            <Ligne key={i.debut.getTime()} premiere={n === 0} droite={<Etiquette ton={i.fin ? "neutre" : "attente"}>{t(i.fin ? "resolu" : "enCours")}</Etiquette>}>
              <TitreDetail titre={t("incident", { date: dateLongue(i.debut, false), titre: i.titre.charAt(0).toLowerCase() + i.titre.slice(1) })} detail={duree(i)} />
            </Ligne>
          ))}
        </div>
      </Section>
    </PageSite>
  );
}
