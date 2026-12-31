import { useTranslations } from "next-intl";
import { useState } from "react";
import type { PropsPlateau } from "../plateau";
import css from "./Plateau.module.css";
import type { VueTrous } from "./regles";

export default function PlateauTrous({ vue, envoyer, geste, occupe, architect, titre }: PropsPlateau) {
  const t = useTranslations("jeux.Plateaux.trous");
  const v = vue as VueTrous;
  const [choisi, setChoisi] = useState(0);
  // Un trou rempli laisse la place au premier trou vide.
  const ici = v.phrases[choisi]?.mot === null ? choisi : v.phrases.findIndex((p) => p.mot === null);
  return (
    <div className={css.livre}>
      <div className={css.pages}>
        <div className={css.gauche}>
          <strong className={css.titre}>{architect ? t("beluga") : titre}</strong>
          <svg viewBox="0 0 420 300" role="img" aria-label={t("dessin")} className={css.dessin}>
            <rect width="420" height="300" rx="14" fill="#CDEBF4" />
            <path d="M0 80Q52 62 105 80T210 80T315 80T420 80V286Q420 300 406 300H14Q0 300 0 286Z" fill="#3E9CC4" />
            <g opacity={0.15 + (0.85 * v.fait) / v.total} className={css.beluga}>
              <path d="M86 176C96 124 150 102 214 110C278 116 322 146 344 172C356 160 372 148 392 148C388 166 378 178 366 184C378 192 388 206 388 222C368 220 352 208 344 196C312 222 256 236 196 232C132 228 82 214 86 176Z" fill="#FFFFFF" />
              <path d="M196 228C190 254 206 270 230 272C230 254 226 240 222 230Z" fill="#DCE7F2" />
              <path d="M88 190Q112 204 138 196" fill="none" stroke="#7F8AC4" strokeWidth="4" strokeLinecap="round" />
              <circle cx="132" cy="164" r="6" fill="#141B3D" />
            </g>
            <g fill="none" stroke="#FFFFFF" strokeWidth="4" strokeLinecap="round" opacity={v.phrases.at(-1)?.mot ? 1 : 0}>
              <path d="M62 150q-16 24 0 48M42 138q-24 36 0 72" />
            </g>
            <circle cx="150" cy="60" r="7" fill="#3E9CC4" />
            <circle cx="166" cy="40" r="5" fill="#3E9CC4" />
          </svg>
        </div>
        <div className={css.droite} data-lire="">
          {v.phrases.map((p, k) => (
              <span key={k}>
                {p.avant}
                <button type="button" onClick={() => (p.mot === null ? setChoisi(k) : undefined)} aria-pressed={p.mot === null ? k === ici : undefined} aria-label={p.mot ?? t("trou", { rang: k + 1 })} aria-disabled={p.mot !== null || undefined} data-fait={p.mot === null ? undefined : ""} className={css.trou}>
                  {p.mot ?? (k === ici ? "?" : "")}
                </button>
                {p.apres}{" "}
              </span>
          ))}
        </div>
      </div>
      <div role="group" aria-label={t("mots")} className={css.mots}>
        {v.banque.map(({ mot, place }) => (
          <button key={mot} type="button" onClick={() => (place ? undefined : envoyer({ trou: ici, mot }))} aria-disabled={place || undefined} data-envoi={(occupe && geste?.mot === mot) || undefined} className={css.mot}>
            {mot}
          </button>
        ))}
      </div>
    </div>
  );
}
