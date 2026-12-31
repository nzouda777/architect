import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { cx } from "@/ui";
import arcade from "../Arcade.module.css";
import type { PropsPlateau } from "../plateau";
import css from "./Plateau.module.css";
import type { NoteCarte, VueCartes } from "./regles";

const NOTES = ["oublie", "hesite", "trouve"] as const satisfies readonly NoteCarte[];
/** Hauteur de la tige, feuilles et fleur d'une plante, selon la réponse. */
const PLANTES: Record<NoteCarte, { tige: number; feuilles: number; fleur: number }> = { oublie: { tige: 56, feuilles: 0, fleur: 0 }, hesite: { tige: 34, feuilles: 1, fleur: 0 }, trouve: { tige: 24, feuilles: 1, fleur: 1 } };
const GRAINE = { tige: 72, feuilles: 0, fleur: 0 };

export default function PlateauCartes({ vue, envoyer, occupe, architect }: PropsPlateau) {
  const t = useTranslations("jeux.Plateaux.cartes");
  const v = vue as VueCartes;
  // Une carte déjà retournée peut se regarder encore des deux côtés, sans rien demander au serveur.
  const [cote, setCote] = useState<{ rang: number; recto: boolean }>({ rang: v.fait, recto: false });
  const recto = v.verso === null || (cote.rang === v.fait && cote.recto);
  const retourner = () => (v.verso === null ? envoyer({ retourner: true }) : setCote({ rang: v.fait, recto: !recto }));
  const carte = useRef<HTMLButtonElement>(null);
  const avant = useRef(v.fait);
  // Les trois boutons disparaissent avec la réponse : le clavier repart de la nouvelle carte.
  useEffect(() => {
    if (avant.current !== v.fait) carte.current?.focus({ preventScroll: true });
    avant.current = v.fait;
  }, [v.fait]);
  const texte = (recto ? v.recto : v.verso) ?? "";
  return (
    <div className={css.serre}>
      <button ref={carte} type="button" onClick={retourner} data-verso={recto ? undefined : ""} data-lire="" className={css.carte}>
        <span>{t(recto ? (architect ? "recto" : "question") : architect ? "verso" : "reponse")}</span>
        <strong data-long={texte.length > 14 || undefined} className={css.texte}>
          {texte}
        </strong>
        <span>{recto ? v.exemple : v.recto}</span>
      </button>
      {recto ? (
        <button type="button" onClick={retourner} aria-disabled={occupe || undefined} className={cx(arcade.fort, css.retourner)}>
          {t("retourner")}
        </button>
      ) : (
        <div role="group" aria-label={t("souvenir")} className={css.notes}>
          {NOTES.map((n) => (
            <button key={n} type="button" onClick={() => envoyer({ note: n })} data-note={n} className={css.note}>
              <strong className={css.nom}>{t(n)}</strong>
              {t(`${n}${v.suivi ? "Suite" : "Seul"}`)}
            </button>
          ))}
        </div>
      )}
      <div role="img" aria-label={t("plantes")} data-serre={v.total > 6 || undefined} className={css.pots}>
        {Array.from({ length: v.total }, (_, k) => {
          const note = v.notes[k];
          const { tige, feuilles, fleur } = note ? PLANTES[note] : GRAINE;
          return (
            <svg key={k} width="66" height="104" viewBox="0 0 66 104">
              <path d={`M33 72V${tige}`} stroke="#1B6B3C" strokeWidth="5" />
              <g opacity={feuilles}>
                <path d="M33 62Q10 62 8 44Q30 44 33 62ZM33 56Q56 56 58 38Q36 38 33 56Z" fill="#247F47" />
              </g>
              <g opacity={fleur}>
                {[[33, 14], [21, 22], [45, 22], [26, 35], [40, 35]].map(([cx, cy]) => (
                  <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r="8" fill="#C8401A" />
                ))}
                <circle cx="33" cy="25" r="8" fill="#FFC21A" />
              </g>
              <path d="M10 70H56L50 104H16Z" fill={k === v.fait ? "#2340C8" : "#C8401A"} />
            </svg>
          );
        })}
      </div>
    </div>
  );
}
