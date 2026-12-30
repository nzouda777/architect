"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { Souci } from "@/ecrans/cpt/Commun";
import commun from "@/ecrans/cpt/commun.module.css";
import { useEnvoi, useMessage } from "@/ecrans/cpt/useEnvoi";
import { soumettre } from "@/ecrans/prof-a/soumettre";
import { route } from "@/routes";
import { imprimerCartes } from "@/server/actions/prof-a";
import { Bouton, EntetePage, Formulaire, Grille, Icone, Lien, Note, Pile, Rang, Texte } from "@/ui";
import { CoqueProf, type Prof } from "../commun";
import partage from "../commun.module.css";
import { Code, Papier } from "../Impression";
import css from "./PrfCartes.module.css";

export type Carte = {
  id: string;
  nom: string;
  /** Maquette : cases noires d'un code qui ne mène nulle part. Absent : le code naît à l'impression. */
  exemple?: readonly (readonly [x: number, y: number])[];
};
export type CartesVue = {
  classe: { id: string; nom: string };
  code: string | null;
  /** Nombre de cartes, et `eleve` pour une seule carte réimprimée. */
  nombre: number;
  eleve?: string;
  dejaImprimees: number;
  sansAccord: number;
  cartes: readonly Carte[];
};

/** Les trois repères d'un code, pour l'exemple de la maquette. */
const COINS = [[0, 0], [9.5, 0], [0, 9.5]] as const;

export function PrfCartes({ prof, vue: v }: { prof: Prof; vue: CartesVue }) {
  const t = useTranslations("prof-a.PrfCartes");
  const c = useTranslations("prof-a.commun");
  const message = useMessage();
  const { envoyer, enCours, reponse, donnees } = useEnvoi(imprimerCartes);
  const [confirmer, setConfirmer] = useState(false);
  const neuves = donnees?.cartes ?? null;
  const exemple = v.cartes.some((x) => x.exemple);
  const possible = v.code !== null && v.nombre > 0;
  const libelle = (
    <>
      <Icone nom="imprimante" />
      {neuves ? t("encore") : t("imprimer", { n: v.nombre })}
    </>
  );
  const champs = (
    <>
      <input type="hidden" name="classe" value={v.classe.id} />
      {v.eleve ? <input type="hidden" name="eleve" value={v.eleve} /> : null}
      <input type="hidden" name="remplacer" value={v.dejaImprimees > 0 ? "oui" : "non"} />
    </>
  );
  return (
    <CoqueProf prof={prof} actif="Classe" className={partage.imprimable}>
      <EntetePage
        retour={<Lien href={route("Classe", { id: v.classe.id })}>{c("retourClasse", { classe: v.classe.nom })}</Lien>}
        titre={v.eleve ? t("titreEleve", { eleve: v.cartes[0]?.nom ?? "" }) : t("titre", { classe: v.classe.nom })}
        sousTitre={t("sousTitre", { n: v.nombre })}
      >
        {neuves ? (
          <Bouton onClick={() => window.print()}>{libelle}</Bouton>
        ) : v.dejaImprimees > 0 ? (
          <Bouton disabled={!possible || confirmer} onClick={() => setConfirmer(true)}>
            {libelle}
          </Bouton>
        ) : (
          <Formulaire noValidate onSubmit={soumettre(envoyer)} className={commun.form}>
            {champs}
            <Bouton type="submit" enCours={enCours} disabled={!possible}>
              {libelle}
            </Bouton>
          </Formulaire>
        )}
      </EntetePage>
      <Souci>{message(reponse)}</Souci>
      {v.nombre === 0 ? (
        <Note ton="attente">
          {c("rien")} <Lien href={route("PrfEleves", { id: v.classe.id })}>{c("ajouterDesEleves")}</Lien>
        </Note>
      ) : v.code === null ? (
        <Note ton="attente">
          {t("sansCode")} <Lien href={route("Classe", { id: v.classe.id })}>{c("retourClasse", { classe: v.classe.nom })}</Lien>
        </Note>
      ) : null}
      {neuves ? (
        <Note ton="reussite" annonce>
          {t("neuves")}
        </Note>
      ) : confirmer ? (
        <Formulaire noValidate onSubmit={soumettre(envoyer)}>
          {champs}
          <Note ton="attente" annonce>
            {t("remplace", { n: v.dejaImprimees })}
            <Rang className={css.choix}>
              <Bouton type="submit" enCours={enCours}>
                {t("confirmer")}
              </Bouton>
              <Bouton variante="s" onClick={() => setConfirmer(false)}>
                {c("annuler")}
              </Bouton>
            </Rang>
          </Note>
        </Formulaire>
      ) : null}
      {v.sansAccord > 0 ? (
        <Note ton="attente">
          {t("sansAccord", { n: v.sansAccord })} <Lien href={route("PrfEleves", { id: v.classe.id })}>{t("voirLesAccords")}</Lien>
        </Note>
      ) : null}
      <Grille min={280}>
        {v.cartes.map((x) => (
          <section key={x.id} className={css.carte}>
            <Rang uneLigne>
              {x.exemple ? (
                <svg viewBox="0 0 11 11" width="92" height="92" aria-hidden="true" shapeRendering="crispEdges">
                  <rect width="11" height="11" fill="#FFFFFF" />
                  {x.exemple.map(([a, b]) => (
                    <rect key={`${a}-${b}`} x={a} y={b} width="1" height="1" fill="#141B3D" />
                  ))}
                  {COINS.map(([a, b]) => (
                    <rect key={`${a}/${b}`} x={a} y={b} width="3" height="3" fill="none" stroke="#141B3D" strokeWidth="1" transform="translate(.5 .5) scale(.8)" />
                  ))}
                </svg>
              ) : (
                <span className={css.aVenir}>
                  <Icone nom="imprimante" taille={32} />
                </span>
              )}
              <Identite nom={x.nom} code={v.code} />
            </Rang>
          </section>
        ))}
      </Grille>
      <Note icone="cadenas">
        {t("note")} {exemple ? t("exemple") : t("aLImpression")}
      </Note>
      {neuves ? (
        <Papier de={neuves}>
          <div className={css.feuille}>
            {neuves.map((x) => (
              <section key={x.id} className={css.papier}>
                <Rang uneLigne>
                  <Code texte={x.texte} taille={150} nom={t("code", { eleve: x.nom })} />
                  <Identite nom={x.nom} code={v.code} />
                </Rang>
              </section>
            ))}
          </div>
        </Papier>
      ) : null}
    </CoqueProf>
  );
}

function Identite({ nom, code }: { nom: string; code: string | null }) {
  const t = useTranslations("prof-a.PrfCartes");
  return (
    <Pile ecart={2}>
      <strong className={css.nom}>{nom}</strong>
      {code ? <Texte taille={16}>{t("classe", { code })}</Texte> : null}
      <Texte taille={16}>{t("scanne")}</Texte>
    </Pile>
  );
}
