"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { Souci } from "@/ecrans/cpt/Commun";
import commun from "@/ecrans/cpt/commun.module.css";
import { useEnvoi, useMessage } from "@/ecrans/cpt/useEnvoi";
import { soumettre } from "@/ecrans/prof-a/soumettre";
import { echeancePhrase, lireDate } from "@/i18n/dates-prof";
import { route } from "@/routes";
import { donnerDefi, supprimerDefi } from "@/server/actions/prof-a";
import { Bouton, BoutonLien, Carte, Case, Champ, ChoixCartes, Colonnes, EntetePage, Formulaire, Grille, Interrupteur, Lien, Liste, Note, Rang, Texte, Titre } from "@/ui";
import { ChoixClasse, CoqueProf, type ClasseCourte, type Prof } from "../commun";
import css from "./PrfDefi.module.css";

type Pour = "classe" | "groupe" | "eleves";
export type DefiVue = {
  classes: readonly ClasseCourte[];
  classe: { id: string; nom: string; nombre: number; eleves: readonly { id: string; nom: string }[] };
  groupes: readonly { id: string; nom: string; nombre: number }[];
  lecons: readonly { id: string; titre: string }[];
  /** `nom` : dans la liste. `titre` : ce que lisent les élèves. */
  jeux: readonly { id: string; nom: string; titre: string; minutes: number }[];
  depart: { jeu: string; pour: Pour; groupe: string; eleves: readonly string[]; ouvre: string; rendre: string; troisEssais: boolean; lecon: string | null; rappel: boolean };
  /** Défi qu'on modifie. `ouvert` : les élèves l'ont déjà, le jeu et le groupe ne bougent plus. */
  defi?: { id: string; ouvert: boolean };
  maintenant: string;
};
const ERREURS = ["erreurOuvre", "erreurRendre", "erreurPasse", "erreurOrdre", "erreurEleves", "erreurGroupe", "erreurJeu"] as const;

export function PrfDefi({ prof, vue: v }: { prof: Prof; vue: DefiVue }) {
  const t = useTranslations("prof-a.PrfDefi");
  const c = useTranslations("prof-a.commun");
  const message = useMessage();
  const { envoyer, enCours, reponse, donnees } = useEnvoi(donnerDefi);
  const suppression = useEnvoi(supprimerDefi);
  const [d, setD] = useState(v.depart);
  const poser = (plus: Partial<typeof d>) => setD({ ...d, ...plus });
  const jeu = v.jeux.find((j) => j.id === d.jeu);
  const groupe = v.groupes.find((g) => g.id === d.groupe) ?? v.groupes[0];
  const fige = v.defi?.ouvert ?? false;
  const maintenant = new Date(v.maintenant);
  const ouvre = lireDate(d.ouvre, maintenant, { h: 8 });
  const rendre = lireDate(d.rendre, maintenant, { h: 16 });
  const champs: Record<string, string> = reponse?.etat === "invalide" ? reponse.champs : (donnees?.champs ?? {});
  const erreur = (nom: string) => {
    const cle = ERREURS.find((e) => e === champs[nom]);
    return cle ? t(cle) : undefined;
  };
  const connue = Object.keys(champs).some((n) => erreur(n));
  return (
    <CoqueProf prof={prof} actif="PrfDefis">
      <EntetePage retour={<Lien href={route("PrfDefis")}>{c("retourLesDefis")}</Lien>} titre={v.defi ? t("modifier") : t("donner")} />
      {v.defi ? null : <ChoixClasse classes={v.classes} actuelle={v.classe.id} vers={(id) => `${route("PrfDefi")}?classe=${id}`} />}
      <Formulaire noValidate onSubmit={soumettre(envoyer)} className={commun.form}>
        <input type="hidden" name="classe" value={v.classe.id} />
        {v.defi ? <input type="hidden" name="defi" value={v.defi.id} /> : null}
        <input type="hidden" name="jeu" value={d.jeu} />
        <input type="hidden" name="pour" value={d.pour} />
        <input type="hidden" name="groupe" value={d.pour === "groupe" ? (groupe?.id ?? "") : ""} />
        <input type="hidden" name="eleves" value={JSON.stringify(d.pour === "eleves" ? d.eleves : [])} />
        <input type="hidden" name="lecon" value={d.lecon ?? ""} />
        <Colonnes
          large={
            <Carte>
              {fige ? <Note>{t("ouvert")}</Note> : null}
              {v.jeux.length ? (
                <Liste etiquette={t("leJeu")} value={d.jeu} disabled={fige} onChange={(e) => poser({ jeu: e.target.value })} erreur={erreur("jeu")}>
                  {v.jeux.map((j) => (
                    <option key={j.id} value={j.id}>
                      {j.nom}
                    </option>
                  ))}
                </Liste>
              ) : (
                <Note ton="attente">
                  {t("aucunJeu")} <Lien href={route("PrfBiblio")}>{t("voirLaBibliotheque")}</Lien>
                </Note>
              )}
              <Titre niveau={3}>{t("pourQui")}</Titre>
              <ChoixCartes
                min={180}
                etiquette={t("groupe")}
                options={[
                  { valeur: "classe", texte: t("touteLaClasse"), detail: c("eleves", { n: v.classe.nombre }), disabled: fige },
                  { valeur: "groupe", texte: t("unGroupe"), detail: groupe ? t("groupeDetail", { nom: groupe.nom, n: groupe.nombre }) : t("aucunGroupe"), disabled: fige || !groupe },
                  { valeur: "eleves", texte: t("quelquesEleves"), detail: d.pour === "eleves" && d.eleves.length ? t("choisis", { n: d.eleves.length }) : t("vousChoisissez"), disabled: fige },
                ]}
                valeur={d.pour}
                onChange={(pour) => poser({ pour })}
              />
              {v.classe.nombre === 0 ? (
                <Note ton="attente">
                  {t("aucunEleve")} <Lien href={route("PrfEleves", { id: v.classe.id })}>{c("ajouterDesEleves")}</Lien>
                </Note>
              ) : null}
              {d.pour === "groupe" && v.groupes.length > 1 ? (
                <Liste etiquette={t("choisirLeGroupe")} value={groupe?.id} disabled={fige} onChange={(e) => poser({ groupe: e.target.value })}>
                  {v.groupes.map((g) => (
                    <option key={g.id} value={g.id}>
                      {t("groupeDetail", { nom: g.nom, n: g.nombre })}
                    </option>
                  ))}
                </Liste>
              ) : null}
              {d.pour === "eleves" ? (
                <div role="group" aria-label={t("choisirLesEleves")}>
                  <Grille min={180} ecart={12}>
                    {v.classe.eleves.map((e) => (
                      <Case key={e.id} disabled={fige} actif={d.eleves.includes(e.id)} onChange={(oui) => poser({ eleves: oui ? [...d.eleves, e.id] : d.eleves.filter((x) => x !== e.id) })}>
                        {e.nom}
                      </Case>
                    ))}
                  </Grille>
                </div>
              ) : null}
              <Souci>{erreur("eleves") ?? erreur("groupe") ?? null}</Souci>
              <Rang aligner="bas">
                <Champ etiquette={t("ouvreLe")} className={css.date} name="ouvre" autoComplete="off" maxLength={60} required readOnly={fige} value={d.ouvre} onChange={(e) => poser({ ouvre: e.target.value })} erreur={erreur("ouvre")} />
                <Champ etiquette={t("aRendreAvantLe")} className={css.date} name="rendre" autoComplete="off" maxLength={60} value={d.rendre} onChange={(e) => poser({ rendre: e.target.value })} erreur={erreur("rendre")} />
              </Rang>
              <Interrupteur nom="troisEssais" titre={t("troisEssais")} actif={d.troisEssais} onChange={(troisEssais) => poser({ troisEssais })} />
              <Interrupteur titre={t("leconAvant")} detail={v.lecons.length ? undefined : t("sansLecon")} disabled={v.lecons.length === 0} actif={d.lecon !== null} onChange={(oui) => poser({ lecon: oui ? (v.lecons[0]?.id ?? null) : null })} />
              {d.lecon !== null && v.lecons.length > 1 ? (
                <Liste etiquette={t("quelleLecon")} value={d.lecon} onChange={(e) => poser({ lecon: e.target.value })}>
                  {v.lecons.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.titre}
                    </option>
                  ))}
                </Liste>
              ) : null}
              <Interrupteur nom="rappel" titre={t("rappel")} actif={d.rappel} onChange={(rappel) => poser({ rappel })} />
            </Carte>
          }
          etroite={
            <Carte fond="creme">
              <Titre niveau={2}>{t("apercu")}</Titre>
              {jeu ? (
                <>
                  <p className={css.apercu}>{jeu.titre}</p>
                  <Texte taille={16}>{rendre ? t("resumeCourt", { minutes: jeu.minutes, quand: echeancePhrase(rendre, ouvre && ouvre > maintenant ? ouvre : maintenant) }) : d.rendre.trim() ? "" : t("sansDate")}</Texte>
                  <BoutonLien variante="s" bloc href={route("PrfDirect", { id: jeu.id })}>
                    {t("essayer")}
                  </BoutonLien>
                </>
              ) : null}
              <Bouton type="submit" variante="y" grand bloc enCours={enCours} disabled={!jeu || v.classe.nombre === 0}>
                {v.defi ? t("enregistrer") : t("donnerCeDefi")}
              </Bouton>
              <Souci>{connue ? null : message(reponse)}</Souci>
            </Carte>
          }
        />
      </Formulaire>
      {v.defi ? (
        <Formulaire noValidate onSubmit={soumettre(suppression.envoyer)}>
          <input type="hidden" name="defi" value={v.defi.id} />
          <Bouton type="submit" variante="r" enCours={suppression.enCours}>
            {t("supprimer")}
          </Bouton>
          <Souci>{message(suppression.reponse)}</Souci>
        </Formulaire>
      ) : null}
    </CoqueProf>
  );
}
