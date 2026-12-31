import { useTranslations } from "next-intl";
import { useState } from "react";
import { cx } from "@/ui";
import arcade from "../Arcade.module.css";
import { ouvrable, porteur } from "../equipe";
import { dire as message } from "../moteur";
import type { PropsPlateau } from "../plateau";
import css from "./Plateau.module.css";
import type { VueEnquete } from "./regles";

/** État de départ de la maquette : une équipe de quatre. En vrai, `equipe` vient du serveur, et personne n'invente de camarades. */
export interface DepartEnquete {
  equipe: string[];
  ecartes: string[];
}
const PORTEURS = [
  { peau: "#8A5230", cheveux: "#141B3D", fond: "#FFC21A" },
  { peau: "#F2C9A5", cheveux: "#6B3417", fond: "#8FC7F0" },
  { peau: "#D99A6C", cheveux: "#141B3D", fond: "#F0764B" },
  { peau: "#F2C9A5", cheveux: "#C8401A", fond: "#BFE8CB" },
];
const VISAGES = [
  { peau: "#F2C9A5", cheveux: "#6B3417", habit: "#C8401A", coiffure: "M30 52Q28 18 60 18T90 52Q78 32 60 34T30 52Z" },
  { peau: "#8A5230", cheveux: "#141B3D", habit: "#2340C8", coiffure: "M32 44Q34 20 60 20T88 44Q60 30 32 44Z" },
  { peau: "#D99A6C", cheveux: "#141B3D", habit: "#1B6B3C", coiffure: "M28 66Q24 16 60 16T92 66Q86 36 60 32T28 66Z" },
  { peau: "#F2C9A5", cheveux: "#C8401A", habit: "#FFC21A", coiffure: "M34 42L40 20L50 28L60 14L70 28L82 20L87 42Q60 30 34 42Z" },
  { peau: "#8A5230", cheveux: "#5B2C13", habit: "#7A2A5B", coiffure: "M32 44Q34 24 60 24T88 44Q60 32 32 44ZM60 24A13 13 0 1 1 60 23Z" },
  { peau: "#D99A6C", cheveux: "#6A7194", habit: "#0F6E7C", coiffure: "M30 40H94L88 34Q84 18 60 18T32 34Z" },
];

export default function PlateauEnquete({ vue, envoyer, dire, retour, depart, equipe }: PropsPlateau) {
  const t = useTranslations("jeux.Plateaux.enquete");
  const v = vue as VueEnquete;
  const o = depart as DepartEnquete | undefined;
  const [ecartes, setEcartes] = useState<string[]>(o?.ecartes ?? []);
  const [lue, setLue] = useState(vue);
  // Une mauvaise accusation remet tous les suspects en jeu, comme dans la maquette.
  if (lue !== vue) {
    setLue(vue);
    if (retour?.ton === "faux") setEcartes([]);
  }
  const reste = v.suspects.filter((s) => !ecartes.includes(s.nom));
  const ouverts = v.fait === v.total;
  const pret = ouverts && reste.length === 1;
  return (
    <div className={css.musee}>
      <div className={css.equipe}>
        <h2 className={css.titre}>{t(o || equipe ? "equipe" : "indices")}</h2>
        {v.indices.map((texte, k) => {
          const de = equipe ? porteur(equipe, k) : null;
          const p = PORTEURS[(de && equipe ? equipe.indexOf(de) : k) % PORTEURS.length]!;
          const attend = texte === null && equipe !== undefined && !ouvrable(equipe, k);
          const nom = de ? t(de.moi ? "tonIndice" : "indiceDe", { nom: de.prenom, rang: k + 1 }) : (o?.equipe[k] ?? t("indice", { rang: k + 1 }));
          const invite = !equipe ? t(o ? "ouvrir" : "ouvrirSeul") : attend ? t("attends", { nom: de?.prenom ?? "" }) : t(de?.moi ? "lireATous" : "ouvrir");
          return (
            <button key={k} type="button" onClick={() => (texte !== null ? dire(message("dit", { texte })) : attend ? undefined : envoyer({ indice: k }))} aria-disabled={attend || undefined} aria-expanded={texte !== null} data-ouvert={texte === null ? undefined : ""} className={css.indice}>
              <svg width="48" height="48" viewBox="0 0 44 44" aria-hidden="true">
                <circle cx="22" cy="22" r="22" fill={p.fond} />
                <circle cx="22" cy="24" r="12" fill={p.peau} />
                <path d="M9 23A13 14 0 0 1 35 23Q22 12 9 23Z" fill={p.cheveux} />
                <circle cx="18" cy="26" r="1.7" fill="#141B3D" />
                <circle cx="26" cy="26" r="1.7" fill="#141B3D" />
              </svg>
              <span>
                <strong className={css.nom}>{nom}</strong>
                {texte ?? invite}
              </span>
            </button>
          );
        })}
      </div>
      <div className={css.suspects}>
        <h2 className={css.titre}>{t("ecarter")}</h2>
        <div className={css.grille}>
          {v.suspects.map(({ nom, numero }, k) => {
            const ecarte = ecartes.includes(nom);
            const p = VISAGES[k % VISAGES.length]!;
            return (
              <button
                key={nom}
                type="button"
                onClick={() => {
                  setEcartes(ecarte ? ecartes.filter((x) => x !== nom) : [...ecartes, nom]);
                  dire(message(ecarte ? "suspectRevient" : "suspectEcarte", { nom }));
                }}
                aria-pressed={ecarte}
                aria-label={t(numero === null ? "suspectSeul" : "suspect", { nom, numero: numero ?? 0, ecarte: ecarte ? "oui" : "non" })}
                className={css.suspect}
              >
                <svg viewBox="0 0 120 112" aria-hidden="true">
                  <path d="M20 112Q22 80 60 80T100 112Z" fill={p.habit} />
                  <circle cx="60" cy="50" r="28" fill={p.peau} />
                  <path d={p.coiffure} fill={p.cheveux} />
                  <circle cx="50" cy="54" r="3.4" fill="#141B3D" />
                  <circle cx="70" cy="54" r="3.4" fill="#141B3D" />
                  <path d="M51 65q9 6 18 0" fill="none" stroke="#141B3D" strokeWidth="3" strokeLinecap="round" />
                </svg>
                {nom}
                {numero === null ? null : <span className={css.numero}>{numero}</span>}
              </button>
            );
          })}
        </div>
        <button type="button" onClick={() => (pret ? envoyer({ accuser: reste[0]!.nom }) : undefined)} aria-disabled={!pret || undefined} data-pret={pret || undefined} className={cx(arcade.fort, arcade.partir)}>
          {!ouverts ? t(o ? "ouvrez" : "ouvre") : reste.length === 1 ? t("accuser", { nom: reste[0]!.nom }) : t("encore", { nombre: reste.length })}
        </button>
      </div>
    </div>
  );
}
