import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { cx } from "@/ui";
import arcade from "../Arcade.module.css";
import { dire as message } from "../moteur";
import type { PropsPlateau } from "../plateau";
import css from "./Plateau.module.css";
import type { VueFrise } from "./regles";

/** État de départ d'une maquette. */
export interface DepartFrise {
  train: (string | null)[];
  choisi: string | null;
}

export default function PlateauFrise({ vue, envoyer, dire, depart }: PropsPlateau) {
  const t = useTranslations("jeux.Plateaux.frise");
  const v = vue as VueFrise;
  const o = depart as DepartFrise | undefined;
  const justes = v.wagons.map((w) => w?.texte ?? null);
  const [train, setTrain] = useState<(string | null)[]>(() => o?.train ?? justes);
  const [choisi, setChoisi] = useState<string | null>(o?.choisi ?? null);
  const [lue, setLue] = useState(vue);
  // Le train est parti : seuls les wagons justes restent pleins.
  if (lue !== vue) {
    setLue(vue);
    setTrain(justes);
    setChoisi(null);
  }
  // L'événement touché monte dans le train : le clavier passe au suivant, puis à « Faire partir le train ».
  const quai = useRef<HTMLDivElement>(null);
  const partir = useRef<HTMLButtonElement>(null);
  const bouge = useRef(false);
  useEffect(() => {
    if (!bouge.current) return;
    bouge.current = false;
    (quai.current?.querySelector("button") ?? partir.current)?.focus({ preventScroll: true });
  }, [train]);

  function wagon(k: number) {
    if (v.wagons[k]) return;
    if (choisi === null) {
      if (train[k] === null) return dire(message("friseDabord"));
      setTrain(train.map((x, i) => (i === k ? null : x)));
      return dire(message("friseDescend"));
    }
    bouge.current = true;
    setTrain(train.map((x, i) => (i === k ? choisi : x)));
    setChoisi(null);
    dire(message("frisePlace"));
  }
  const pret = train.every((x) => x !== null);
  return (
    <div className={css.gare}>
      <div ref={quai} role="group" aria-label={t("evenements")} className={css.evenements}>
        {v.evenements
          .filter((e) => !train.includes(e))
          .map((e) => (
            <button
              key={e}
              type="button"
              aria-pressed={choisi === e}
              onClick={() => {
                setChoisi(choisi === e ? null : e);
                dire(message("friseWagon"));
              }}
              className={css.evenement}
            >
              {e}
            </button>
          ))}
      </div>
      <button ref={partir} type="button" onClick={() => (pret ? envoyer({ train }) : undefined)} aria-disabled={!pret || undefined} data-pret={pret || undefined} className={cx(arcade.fort, arcade.partir)}>
        {t("partir")}
      </button>
      <div className={css.train}>
        {v.wagons.map((w, k) => {
          const texte = train[k];
          const date = w?.date ?? String(k + 1);
          return (
            <div key={k} className={css.place}>
              <button type="button" onClick={() => wagon(k)} aria-disabled={w !== null || undefined} aria-label={texte ? t("wagon", { rang: k + 1, texte: w ? `${texte}, ${w.date}` : texte }) : t("wagonVide", { rang: k + 1 })} data-plein={texte ? "" : undefined} data-juste={w ? "" : undefined} data-coupe={(texte && (v.total > 5 || /\S{12}/.test(texte))) ? "" : undefined} className={css.wagon}>
                <strong data-long={date.length > 5 || undefined} className={css.rang}>
                  {date}
                </strong>
                {texte ?? (k === 0 ? t("ancien") : k === v.wagons.length - 1 ? t("recent") : "")}
              </button>
              <div className={css.roues}>
                <span />
                <span />
              </div>
            </div>
          );
        })}
        <svg viewBox="0 0 220 210" width="190" height="182" aria-hidden="true" className={css.loco}>
          <path d="M20 40H100V170H20Z" fill="#16298A" />
          <path d="M10 26H110V44H10Z" fill="#0D1B55" />
          <path d="M36 60H84V104H36Z" fill="#FFE9A8" />
          <path d="M100 90H190Q206 90 206 112V170H100Z" fill="#C8401A" />
          <path d="M150 40H182L176 90H156Z" fill="#141B3D" />
          <path d="M206 150L220 178H196Z" fill="#FFC21A" />
          <circle cx="204" cy="112" r="10" fill="#FFE08A" />
          <circle cx="50" cy="180" r="24" fill="#141B3D" />
          <circle cx="50" cy="180" r="9" fill="#FFC21A" />
          <circle cx="118" cy="186" r="18" fill="#141B3D" />
          <circle cx="118" cy="186" r="7" fill="#FFC21A" />
          <circle cx="170" cy="186" r="18" fill="#141B3D" />
          <circle cx="170" cy="186" r="7" fill="#FFC21A" />
          <path d="M166 30q-22 -8 -10 -22t34 -4" fill="none" stroke="#FFFFFF" strokeWidth="12" strokeLinecap="round" />
        </svg>
      </div>
    </div>
  );
}
