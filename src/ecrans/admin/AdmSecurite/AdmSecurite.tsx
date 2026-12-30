"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { Souci } from "@/ecrans/cpt/Commun";
import { FormAction } from "@/ecrans/cpt/FormAction";
import { useEnvoi, useMessage } from "@/ecrans/cpt/useEnvoi";
import commun from "@/ecrans/cpt/commun.module.css";
import { route } from "@/routes";
import { debloquerCompte, reglerAlerte } from "@/server/actions/admin";
import type { GenreAlerte } from "@/server/securite/alertes";
import type { EspaceJournal, Raison } from "@/server/securite/journal";
import { Bouton, BoutonLien, Carte, ChoixSegmente, CoqueEspace, EntetePage, Etiquette, Grille, Icone, Lien, Note, Pile, Rang, RondIcone, Statistique, Tableau, Texte, Titre, type Utilisateur } from "@/ui";
import css from "./AdmSecurite.module.css";

const TONS = { reussi: "reussite", echec: "attente", bloque: "alerte" } as const;
export interface LigneTentative {
  id: string;
  moment: string;
  compte: string | null;
  espace: EspaceJournal;
  lieu: string | null;
  prefixe: string | null;
  raison: Raison;
  sorte: keyof typeof TONS;
}
export interface Alerte {
  id: string;
  genre: GenreAlerte;
  prefixe: string | null;
  essais: number;
  comptes: number;
  minutes: number;
}
const FILTRES = ["toutes", "echecs", "bloquees"] as const;
type Filtre = (typeof FILTRES)[number];
export interface PropsAdmSecurite {
  utilisateur: Utilisateur;
  resume: { reussies: string; echecs: string; part: string; bloques: string; temporaires: string };
  alertes: Alerte[];
  lignes: Record<Filtre, LigneTentative[]>;
  /** Phrase « chiffres d'exemple » de la maquette, sur /ref seulement. */
  exemple?: boolean;
}

export function AdmSecurite({ utilisateur, resume, alertes, lignes, exemple }: PropsAdmSecurite) {
  const t = useTranslations("admin.AdmSecurite");
  const [filtre, setFiltre] = useState<Filtre>("toutes");
  const liste = lignes[filtre];
  return (
    <CoqueEspace espace="administration" actif="AdminJournal" utilisateur={utilisateur}>
      <EntetePage retour={<Lien href={route("AdminJournal")}>{t("retour")}</Lien>} titre={t("titre")} sousTitre={t(exemple ? "sousTitreExemple" : "sousTitre")}>
        <BoutonLien variante="s" href={route("AdmDomaines")}>
          {t("domaines")}
        </BoutonLien>
      </EntetePage>
      <Grille min={190}>
        <Statistique nom={t("reussies")} valeur={resume.reussies} />
        <Statistique nom={t("echecs")} valeur={resume.echecs} detail={t("part", { part: resume.part })} />
        <Statistique nom={t("bloques")} valeur={resume.bloques} attention />
        <Statistique nom={t("temporaires")} valeur={resume.temporaires} detail={t("refusees")} />
      </Grille>
      {alertes.map((a) => (
        <CarteAlerte key={a.id} alerte={a} />
      ))}
      <Carte>
        <Rang repartir="entre">
          <ChoixSegmente etiquette={t("filtre")} options={FILTRES.map((f) => ({ valeur: f, texte: t(f) }))} valeur={filtre} onChange={setFiltre} />
          <form action="/admin/journal/connexions/export" method="get" className={commun.form}>
            <Bouton type="submit" variante="s">
              <Icone nom="telecharger" />
              {t("exporter")}
            </Bouton>
          </form>
        </Rang>
        {liste.length ? (
          <Tableau min={820} legende={t("legende")} entetes={[t("moment"), t("compte"), t("espace"), t("reseau"), t(filtre === "bloquees" ? "action" : "resultat")]}>
            {liste.map((l) => (
              <tr key={l.id}>
                <th scope="row">{l.moment}</th>
                <td>{l.compte ?? t("compteInconnu")}</td>
                <td>{t(`espaces.${l.espace}`)}</td>
                <td>{l.prefixe ? t("lieu", { lieu: l.lieu ?? t("inconnu"), prefixe: l.prefixe }) : t("inconnu")}</td>
                <td>{filtre === "bloquees" ? <Geste ligne={l} /> : <Resultat ligne={l} />}</td>
              </tr>
            ))}
          </Tableau>
        ) : (
          <Texte>{t("aucune")}</Texte>
        )}
      </Carte>
      <Note icone="bouclier">{t("note")}</Note>
    </CoqueEspace>
  );
}

function Resultat({ ligne }: { ligne: LigneTentative }) {
  const t = useTranslations("admin.AdmSecurite");
  const raison = t(`raisons.${ligne.raison}`);
  const suffixe = ligne.sorte === "bloque" && (ligne.raison === "2fa_faux" || ligne.raison === "image_fausse");
  return <Etiquette ton={TONS[ligne.sorte]}>{suffixe ? t("bloqueSuffixe", { raison }) : raison}</Etiquette>;
}

/** Une adresse temporaire se règle dans les domaines ; le reste se débloque ici. */
function Geste({ ligne }: { ligne: LigneTentative }) {
  const t = useTranslations("admin.AdmSecurite");
  const message = useMessage();
  const { envoyer, enCours, reponse } = useEnvoi(debloquerCompte);
  if (ligne.raison === "domaine_refuse") return <Lien href={route("AdmDomaines")}>{t("voirDomaines")}</Lien>;
  if (reponse?.etat === "ok") return <Etiquette ton="reussite">{t("debloque")}</Etiquette>;
  return (
    <form action={envoyer} className={commun.form}>
      <input type="hidden" name="tentative" value={ligne.id} />
      <Bouton type="submit" variante="s" enCours={enCours}>
        {t("debloquer")}
      </Bouton>
      <Souci>{message(reponse)}</Souci>
    </form>
  );
}

function CarteAlerte({ alerte }: { alerte: Alerte }) {
  const t = useTranslations("admin.AdmSecurite");
  const message = useMessage();
  const { envoyer, enCours, reponse, donnees } = useEnvoi(reglerAlerte);
  return (
    <Carte fond="creme">
      <Rang repartir="entre">
        <RondIcone icone="attention" ton="alerte" taille={56} />
        <Pile ecart={2} className={css.alerte}>
          <Titre niveau={2}>{t(`alerte.${alerte.genre}`, { essais: alerte.essais, comptes: alerte.comptes, minutes: alerte.minutes })}</Titre>
          <Texte taille={16}>{alerte.prefixe ? t("memeReseau", { prefixe: alerte.prefixe }) : t("sansReseau")}</Texte>
        </Pile>
        {alerte.prefixe ? (
          <form action={envoyer} className={commun.form}>
            <input type="hidden" name="alerte" value={alerte.id} />
            <Bouton type="submit" name="choix" value="bloquer" variante="r" disabled={enCours}>
              {t("bloquer")}
            </Bouton>
            <Bouton type="submit" name="choix" value="ecole" variante="s" disabled={enCours}>
              {t("ecole")}
            </Bouton>
          </form>
        ) : (
          <FormAction action={reglerAlerte} champs={{ alerte: alerte.id, choix: "classer" }} variante="s">
            {t("classer")}
          </FormAction>
        )}
      </Rang>
      <Souci>{donnees?.etat === "ecole_connue" ? t("ecoleConnue") : message(reponse)}</Souci>
    </Carte>
  );
}
