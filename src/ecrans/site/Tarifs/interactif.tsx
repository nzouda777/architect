"use client";

import { useTranslations } from "next-intl";
import { useId, useState } from "react";
import { route } from "@/routes";
import { Aller, ChoixSegmente, cx } from "@/ui";
import { ecrireDollars, PRIX_ELEVE_CENTS } from "../licence";
import vitrine from "../Vitrine.module.css";
import css from "./Tarifs.module.css";

// Prix affichés, en cents par mois. Deux mois offerts à l'année. Le montant payé est toujours calculé par le serveur.
const OFFRES = [
  { cle: "enseignant", prix: 0, lien: route("Inscription") },
  { cle: "pro", prix: 899, lien: route("ProPaiement") },
  { cle: "famille", prix: 699, lien: route("AboOffre") },
  { cle: "ecole", prix: PRIX_ELEVE_CENTS, lien: route("EcoDevis") },
] as const;

function prixAffiche(cle: (typeof OFFRES)[number]["cle"], cents: number, parAn: boolean) {
  if (cle === "enseignant" || cle === "ecole") return ecrireDollars(cents);
  return `${((parAn ? Math.round((cents * 10) / 12) : cents) / 100).toFixed(2).replace(".", ",")} $`;
}

export function Offres() {
  const t = useTranslations("site.Tarifs");
  const [periode, setPeriode] = useState<"mois" | "an">("mois");
  return (
    <>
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
        className={css.periode}
      />
      <div className={css.offres} aria-live="polite">
        {OFFRES.map((o) => (
          <div key={o.cle} className={cx(css.offre, o.cle === "enseignant" && css.vedette)}>
            <h3>{t(`offres.${o.cle}.nom`)}</h3>
            <strong className={css.prix}>{prixAffiche(o.cle, o.prix, periode === "an")}</strong>
            <span className={css.unite}>{t(`offres.${o.cle}.unite`)}</span>
            <p className={css.offreTexte}>{t(`offres.${o.cle}.texte`)}</p>
            <Aller href={o.lien} className={css.offreLien}>
              {t(`offres.${o.cle}.bouton`)}
            </Aller>
          </div>
        ))}
      </div>
    </>
  );
}

export function Estimateur() {
  const t = useTranslations("site.Tarifs");
  const id = useId();
  const [eleves, setEleves] = useState(300);
  return (
    <>
      <div className={css.reglage}>
        <h2>{t("estimateur.titre")}</h2>
        <label htmlFor={id} className={css.curseurNom}>
          {t("estimateur.eleves", { nombre: String(eleves) })}
        </label>
        <input id={id} type="range" min="50" max="800" step="10" value={eleves} onChange={(e) => setEleves(+e.target.value)} className={css.curseur} />
      </div>
      <div className={css.resultat}>
        <p>{t("estimateur.licence")}</p>
        <strong aria-live="polite" className={css.total}>
          {ecrireDollars(eleves * PRIX_ELEVE_CENTS)}
        </strong>
        <p className={css.resultatNote}>{t("estimateur.note")}</p>
        {/* Un nombre d'élèves n'identifie personne : il peut suivre dans l'adresse. */}
        <Aller href={`${route("EcoDevis")}?eleves=${eleves}`} className={cx(vitrine.appel, css.soumission)}>
          {t("estimateur.bouton")}
        </Aller>
      </div>
    </>
  );
}
