import { useTranslations } from "next-intl";
import { ecrireNombre } from "@/ecrans/site/licence";
import { route } from "@/routes";
import { BoutonLien, Carte, Colonnes, CoqueEspace, EntetePage, Grille, Lien, Ligne, Note, Statistique, Texte, Titre, TitreDetail } from "@/ui";
import { Mesure } from "../Mesure";
import type { CadreEcole } from "../types";

export interface DonneesAccueilEcole extends CadreEcole {
  ecole: string;
  eleves: number;
  licence: { fin: string; jours: number; alerte: boolean } | null;
  enseignants: { actifs: number; total: number };
  accords: number;
  minutes: number | null;
  notions: { nom: string; taux: number }[];
  invites: number;
  manquent: number;
}

export function EcoAccueil({ utilisateur, ecole, eleves, licence: l, enseignants: e, accords, minutes, notions, invites, manquent }: DonneesAccueilEcole) {
  const t = useTranslations("ecole.EcoAccueil");
  const nombre = ecrireNombre(eleves);
  return (
    <CoqueEspace espace="ecole" actif="EcoAccueil" utilisateur={utilisateur}>
      <EntetePage titre={ecole} sousTitre={l ? t("licence", { nombre, fin: l.fin }) : t("sansLicence", { nombre })} />
      {!l || l.alerte ? (
        <Note ton="attente" icone="attention">
          <strong>{l ? t(l.jours < 0 ? "finie" : "finit", { jours: Math.max(0, l.jours) }) : t("aucuneLicence")}</strong> <Lien href={route("EcoLicence")}>{t(l ? "renouveler" : "commencer")}</Lien>
        </Note>
      ) : null}
      <Grille min={190}>
        <Statistique nom={t("actifs")} valeur={t("sur", { n: e.actifs, total: e.total })} />
        <Statistique nom={t("accords")} valeur={ecrireNombre(accords)} detail={t("surEleves", { nombre })} />
        <Statistique nom={t("temps")} valeur={minutes === null ? t("tropPeu") : t("minutes", { minutes })} detail={t(minutes === null ? "dixEleves" : "semaine")} />
      </Grille>
      <Colonnes
        large={
          <Carte>
            <Titre niveau={2}>{t("notions")}</Titre>
            {notions.length ? notions.map((n) => <Mesure key={n.nom} {...n} forte="vert" />) : <Texte taille={16}>{t("pasEncore")}</Texte>}
            <BoutonLien variante="s" href={route("EcoRapport")}>
              {t("rapport")}
            </BoutonLien>
          </Carte>
        }
        etroite={
          <Carte>
            <Titre niveau={2}>{t("regler")}</Titre>
            {invites || manquent ? (
              <div>
                {invites ? (
                  <Ligne
                    premiere
                    droite={
                      <BoutonLien variante="s" href={route("EcoEnseignants")}>
                        {t("relancer")}
                      </BoutonLien>
                    }
                  >
                    <TitreDetail titre={t("invites", { nombre: invites })} />
                  </Ligne>
                ) : null}
                {manquent ? (
                  <Ligne
                    premiere={!invites}
                    droite={
                      <BoutonLien variante="s" href={route("EcoDonnees")}>
                        {t("voir")}
                      </BoutonLien>
                    }
                  >
                    <TitreDetail titre={t("manquent", { nombre: manquent })} />
                  </Ligne>
                ) : null}
              </div>
            ) : (
              <Texte taille={16}>{t("enOrdre")}</Texte>
            )}
          </Carte>
        }
      />
    </CoqueEspace>
  );
}
