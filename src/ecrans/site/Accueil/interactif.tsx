"use client";

import { useTranslations } from "next-intl";
import { useActionState, useId, useState } from "react";
import { route } from "@/routes";
import { commencerEssai } from "@/server/actions/site";
import { Aller, ChoixSegmente, cx } from "@/ui";
import css from "./Accueil.module.css";

const QUATRE = ["0", "1", "2", "3"] as const;

/** Le courriel part dans le corps de la demande et revient par un témoin : il n'est jamais dans une adresse. */
export function Essai() {
  const t = useTranslations("site.Accueil.heros");
  const [, envoyer, enCours] = useActionState(commencerEssai, null);
  return (
    <form action={envoyer} noValidate className={css.essai}>
      <input type="email" name="courriel" autoComplete="email" maxLength={254} aria-label={t("courriel")} placeholder={t("courriel")} className={css.essaiCourriel} />
      <button type="submit" disabled={enCours} aria-busy={enCours || undefined} className={cx(css.appel, css.essaiBouton)}>
        {t("bouton")}
      </button>
    </form>
  );
}

export function Comparaison() {
  const t = useTranslations("site.Accueil.comparer");
  const [choix, setChoix] = useState<"sans" | "avec">("sans");
  return (
    <>
      <h2 className={css.comparerTitre}>{t("titre")}</h2>
      <ChoixSegmente
        ton="vitrine"
        etiquette={t("etiquette")}
        options={[
          { valeur: "sans", texte: t("sans") },
          { valeur: "avec", texte: t("avec") },
        ]}
        valeur={choix}
        onChange={setChoix}
      />
      <div className={css.semaine} data-avec={choix === "avec" || undefined}>
        {QUATRE.map((i) => (
          <div key={i} className={css.jour}>
            <strong className={css.jourNom}>{t(`jours.${choix}.${i}.nom`)}</strong>
            {t(`jours.${choix}.${i}.texte`)}
          </div>
        ))}
      </div>
    </>
  );
}

const COULEURS_MODELES = ["#FFC21A", "#8FD3A5", "#CBD4FF"];
const RESULTATS = [
  { nom: "Aïcha", notes: [95, 90, 85] },
  { nom: "Félix", notes: [80, 55, 40] },
  { nom: "Jacob", notes: [75, 50, 35] },
];
const niveau = (note: number) => (note < 50 ? css.faible : note < 70 ? css.moyen : css.fort);

function EcranGeste({ geste }: { geste: (typeof QUATRE)[number] }) {
  const t = useTranslations("site.Accueil.gestes");
  switch (geste) {
    case "0":
      return (
        <>
          <div className={css.lecon}>
            <strong className={css.leconTitre}>{t("lecon.titre")}</strong>
            {t.rich("lecon.texte", { n: (mots) => <mark className={css.notion}>{mots}</mark> })}
          </div>
          <p className={css.leconNote}>{t("lecon.note")}</p>
        </>
      );
    case "1":
      return (["0", "1", "2"] as const).map((i) => (
        <div key={i} className={css.modele}>
          <span className={css.modeleIcone} style={{ background: COULEURS_MODELES[+i] }}>
            {t(`modeles.${i}.signe`)}
          </span>
          <span>
            <strong className={css.modeleNom}>{t(`modeles.${i}.nom`)}</strong>
            {t(`modeles.${i}.texte`)}
          </span>
        </div>
      ));
    case "2":
      return QUATRE.map((i) => (
        <div key={i} className={css.ligne}>
          <strong className={css.ligneNom}>{t(`lignes.${i}.nom`)}</strong>
          <span>{t(`lignes.${i}.reponse`)}</span>
          <span className={css.ligneEtat} data-valide={i !== "3" || undefined}>
            {t(i !== "3" ? "valide" : "valider")}
          </span>
        </div>
      ));
    case "3":
      return (
        <div className={css.suivi}>
          <strong className={css.suiviTitre}>{t("suivi.titre")}</strong>
          <div className={css.suiviGrille}>
            {QUATRE.map((i) => (
              <span key={i} className={css.suiviCase}>
                {t(`suivi.colonnes.${i}`)}
              </span>
            ))}
            {RESULTATS.flatMap((r) => [
              <span key={r.nom} className={css.suiviCase}>
                {r.nom}
              </span>,
              ...r.notes.map((n) => (
                <span key={`${r.nom}-${n}`} className={cx(css.suiviCase, niveau(n))}>
                  {`${n} %`}
                </span>
              )),
            ])}
          </div>
          <p className={css.suiviAlerte}>{t("suivi.alerte")}</p>
        </div>
      );
  }
}

export function Gestes() {
  const t = useTranslations("site.Accueil.gestes");
  const [geste, setGeste] = useState<(typeof QUATRE)[number]>("0");
  return (
    <>
      <h2 className={css.gestesTitre}>{t("titre")}</h2>
      <div className={css.gestes}>
        <div className={css.gestesListe}>
          {QUATRE.map((i) => (
            <button key={i} type="button" aria-pressed={i === geste} onClick={() => setGeste(i)} className={css.geste}>
              <strong className={css.gesteNom}>{t(`liste.${i}.nom`)}</strong>
              {t(`liste.${i}.texte`)}
            </button>
          ))}
        </div>
        <div className={css.gesteEcran}>
          <EcranGeste geste={geste} />
        </div>
      </div>
    </>
  );
}

/** Quatre semaines, avec 10 minutes de relecture par jeu. */
function tempsGagne(jeux: number, minutes: number) {
  const total = jeux * 4 * Math.max(0, minutes - 10);
  const reste = total % 60;
  return `${Math.floor(total / 60)} h${reste ? ` ${String(reste).padStart(2, "0")}` : ""}`;
}

export function Heures() {
  const t = useTranslations("site.Accueil.heures");
  const id = useId();
  const [jeux, setJeux] = useState(3);
  const [minutes, setMinutes] = useState(45);
  return (
    <>
      <div className={css.heuresReglages}>
        <h2>{t("titre")}</h2>
        <p className={css.heuresTexte}>{t("texte")}</p>
        <label htmlFor={`${id}jeux`} className={css.curseurNom}>
          {t("jeux", { nombre: jeux })}
        </label>
        <input id={`${id}jeux`} type="range" min="1" max="10" value={jeux} onChange={(e) => setJeux(+e.target.value)} className={css.curseur} />
        <label htmlFor={`${id}minutes`} className={css.curseurNomSuivant}>
          {t("minutes", { minutes })}
        </label>
        <input id={`${id}minutes`} type="range" min="15" max="90" step="5" value={minutes} onChange={(e) => setMinutes(+e.target.value)} className={css.curseur} />
      </div>
      <div className={css.resultat}>
        <p>{t("environ")}</p>
        <strong aria-live="polite" className={css.resultatHeures}>
          {tempsGagne(jeux, minutes)}
        </strong>
        <p className={css.resultatTexte}>{t("parMois")}</p>
        <p className={css.resultatNote}>{t("note")}</p>
      </div>
    </>
  );
}

// Prix affichés, en cents par mois. Deux mois offerts à l'année. Le montant payé est toujours calculé par le serveur.
const OFFRES = [
  { cle: "enseignant", prix: 0, lien: route("Inscription") },
  { cle: "pro", prix: 899, lien: route("Tarifs") },
  { cle: "famille", prix: 699, lien: route("Tarifs") },
  { cle: "ecole", prix: 500, lien: route("Contact") },
] as const;

function prixAffiche(cle: (typeof OFFRES)[number]["cle"], cents: number, parAn: boolean) {
  if (cle === "enseignant" || cle === "ecole") return `${cents / 100} $`;
  const mensuel = parAn ? Math.round((cents * 10) / 12) : cents;
  return `${(mensuel / 100).toFixed(2).replace(".", ",")} $`;
}

export function Offres() {
  const t = useTranslations("site.Accueil.offres");
  const [periode, setPeriode] = useState<"mois" | "an">("mois");
  return (
    <>
      <h2 className={css.offresTitre}>{t("titre")}</h2>
      <ChoixSegmente
        ton="vitrine"
        petit
        etiquette={t("facturation")}
        options={[
          { valeur: "mois", texte: t("mois") },
          { valeur: "an", texte: t("an") },
        ]}
        valeur={periode}
        onChange={setPeriode}
      />
      <div className={css.offresGrille}>
        {OFFRES.map((o) => (
          <div key={o.cle} className={cx(css.offre, o.cle === "enseignant" && css.vedette)}>
            <h3>{t(`${o.cle}.nom`)}</h3>
            <strong className={css.prix}>{prixAffiche(o.cle, o.prix, periode === "an")}</strong>
            <span className={css.unite}>{t(`${o.cle}.unite`)}</span>
            <p className={css.offreTexte}>{t(`${o.cle}.texte`)}</p>
            <Aller href={o.lien} className={css.offreLien}>
              {t(`${o.cle}.bouton`)}
            </Aller>
          </div>
        ))}
      </div>
      <p className={css.offresNote}>{t("note")}</p>
    </>
  );
}

export function Questions() {
  const t = useTranslations("site.Accueil.questions");
  const [ouverte, setOuverte] = useState<string | null>("0");
  return (
    <div className={css.questionsListe}>
      {(["0", "1", "2", "3", "4", "5"] as const).map((i) => (
        <div key={i} className={css.question}>
          <button type="button" aria-expanded={ouverte === i} onClick={() => setOuverte(ouverte === i ? null : i)} className={css.questionBouton}>
            {t(`liste.${i}.question`)}
            <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="#2340C8" strokeWidth="3" strokeLinecap="round" aria-hidden="true" className={css.fixe}>
              <path d={ouverte === i ? "M3 10H17" : "M3 10H17M10 3V17"} />
            </svg>
          </button>
          {ouverte === i ? <p className={css.reponse}>{t(`liste.${i}.reponse`)}</p> : null}
        </div>
      ))}
    </div>
  );
}
