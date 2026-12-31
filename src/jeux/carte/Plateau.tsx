import { useTranslations } from "next-intl";
import { useState, type KeyboardEvent } from "react";
import arcade from "../Arcade.module.css";
import type { PropsPlateau } from "../plateau";
import { CODES, LIEUX, nomSeul, type Lieu } from "./lieux";
import css from "./Plateau.module.css";
import type { VueCarte } from "./regles";
import { TRACE } from "./trace";

const COULEURS: Record<Lieu, string> = { BC: "#8FD3A5", QC: "#8FC7F0", NU: "#FFFFFF", AB: "#FFC21A", NL: "#F7A98A", MB: "#C9B6F2", ON: "#BFE8CB", SK: "#FFD98A", NT: "#CDEFF5", YT: "#E8B5D8", NB: "#8FD3A5", NS: "#C9B6F2", PE: "#FFC21A" };
const TOUT = "0 0 990 860";
/** Les provinces de l'Atlantique : assez grandes pour un doigt, même à 320 px. */
const EST = "740 480 260 280";

export default function PlateauCarte({ vue, envoyer, geste, retour, occupe, depart }: PropsPlateau) {
  const t = useTranslations("jeux.Plateaux.carte");
  const v = vue as VueCarte;
  const [pres, setPres] = useState(false);
  const faux = (depart as { faux: Lieu } | undefined)?.faux ?? (!occupe && retour?.ton === "faux" ? (geste?.lieu as Lieu) : null);
  /** Sans la vue de la carte, il faut savoir où l'on est. Le nom viendra avec la réponse du guide. */
  const region = (l: Lieu) => {
    const { x, y } = LIEUX[l];
    return t("region", { rang: CODES.indexOf(l) + 1, nordSud: y < 450 ? "nord" : y > 600 ? "sud" : "centre", estOuest: x < 330 ? "ouest" : x > 660 ? "est" : "milieu" });
  };
  const toucher = (lieu: Lieu) => (v.trouves.includes(lieu) ? undefined : envoyer({ lieu }));
  const clavier = (e: KeyboardEvent, lieu: Lieu) => {
    if (e.key !== "Enter" && e.key !== " ") return;
    e.preventDefault();
    toucher(lieu);
  };
  const dessin = (
    <svg viewBox={pres ? EST : TOUT} role="group" aria-label={t("carte")} className={css.carte}>
      {TRACE.map(({ lieu, d }) => {
        const trouve = v.trouves.includes(lieu);
        return (
          <path
            key={lieu}
            d={d}
            fill={trouve ? COULEURS[lieu] : faux === lieu ? "#F0764B" : "#FFE3B0"}
            stroke="#FFFFFF"
            strokeWidth="2.5"
            strokeLinejoin="round"
            role="button"
            tabIndex={0}
            aria-label={trouve ? t("trouvee", { lieu: nomSeul(lieu) }) : region(lieu)}
            aria-disabled={trouve || undefined}
            onClick={() => toucher(lieu)}
            onKeyDown={(e) => clavier(e, lieu)}
            data-lieu={lieu}
            className={css.lieu}
          />
        );
      })}
      {/* L'Île-du-Prince-Édouard reste petite de près : un rond invisible l'entoure. */}
      {pres ? <circle cx="879" cy="676" r="16" fill="transparent" onClick={() => toucher("PE")} className={css.lieu} /> : null}
      {TRACE.map(({ lieu, nom, taille }) => (
        <text key={lieu} x={LIEUX[lieu].x} y={LIEUX[lieu].y} textAnchor="middle" fontWeight="800" fontSize={pres ? taille / 2 : taille} fill="#141B3D" fillOpacity={v.trouves.includes(lieu) || faux === lieu ? 1 : 0} pointerEvents="none" aria-hidden="true" style={{ fontFamily: "var(--titre)" }}>
          {nom}
        </text>
      ))}
    </svg>
  );
  return (
    <div className={css.baie}>
      <div className={css.cote}>
        <div aria-live="polite" className={css.cible} data-lire="">
          <span className={css.trouve}>{t("trouve")}</span>
          <strong className={css.nom}>{v.cible}</strong>
          <p className={css.indice}>{v.indice}</p>
        </div>
        <div className={css.passeport}>
          <strong className={css.titre}>{t("passeport")}</strong>
          <div className={css.visas}>
            {Array.from({ length: v.total }, (_, k) => {
              const lieu = v.trouves[k];
              return (
                <span key={k} data-tampon={lieu ? "" : undefined} className={css.visa}>
                  {lieu ? nomSeul(lieu).replace("Terre-Neuve-et-Labrador", "Terre-Neuve") : ""}
                </span>
              );
            })}
          </div>
        </div>
      </div>
      {v.petits ? (
        <div className={css.cadre}>
          {dessin}
          <button type="button" onClick={() => setPres(!pres)} className={arcade.blanc}>
            {t(pres ? "reculer" : "approcher")}
          </button>
        </div>
      ) : (
        dessin
      )}
    </div>
  );
}
