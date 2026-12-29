import { useId } from "react";
import css from "./Admin.module.css";

export function DecorAdmin() {
  const id = useId();
  return (
    <svg viewBox="0 0 1040 230" preserveAspectRatio="xMaxYMax slice" aria-hidden="true" className={css.decor}>
      <defs>
        <linearGradient id={`${id}adc`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#122364" />
          <stop offset="1" stopColor="#2A83CC" />
        </linearGradient>
        <linearGradient id={`${id}ada`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#45E0B0" stopOpacity="0" />
          <stop offset="1" stopColor="#45E0B0" stopOpacity=".5" />
        </linearGradient>
      </defs>
      <rect width="1040" height="230" fill={`url(#${id}adc)`} />
      <path d="M0 0H1040V96C940 70 860 118 740 92C620 68 520 110 400 84C260 56 130 96 0 70Z" fill={`url(#${id}ada)`} />
      <path d="M480 230L610 110L690 178L790 84L890 178L960 122L1040 190V230Z" fill="#2B74BC" />
      <path className={css.neige} d="M790 84L822 114L800 108L786 120L768 106ZM610 110L640 137L618 132L604 143L588 131Z" fill="#FFFFFF" />
      <path d="M380 230C520 176 640 186 760 210C880 180 980 186 1040 200V230Z" fill="#1A5190" />
      <path d="M940 214L960 176L980 214ZM946 194L960 164L974 194ZM1000 220L1016 188L1032 220ZM1004 202L1016 176L1028 202Z" fill="#14685A" />
    </svg>
  );
}

/**
 * Courbe de la maquette, dessinée en dur : elle sert aux données d'exemple.
 * L'écran réel devra calculer le tracé, l'échelle et les dates.
 */
export function CourbeParties({ description, sommet }: { description: string; sommet: string }) {
  return (
    <svg viewBox="0 0 640 250" role="img" aria-label={description} className={css.courbe}>
      <g stroke="#E4E8F7">
        <path d="M44 20H630M44 70H630M44 120H630M44 170H630M44 220H630" />
      </g>
      <g fill="#4A5275" fontSize="13" className={css.police}>
        <text x="0" y="24">
          5 000
        </text>
        <text x="0" y="74">
          3 750
        </text>
        <text x="0" y="124">
          2 500
        </text>
        <text x="0" y="174">
          1 250
        </text>
        <text x="34" y="224" textAnchor="end">
          0
        </text>
        <text x="44" y="244">
          1 déc.
        </text>
        <text x="230" y="244">
          10 déc.
        </text>
        <text x="416" y="244">
          19 déc.
        </text>
        <text x="630" y="244" textAnchor="end">
          27 déc.
        </text>
      </g>
      <path d="M44 220V136L112 128L180 116L248 122L316 98L384 92L452 76L520 58L588 36L630 52V220Z" fill="#2340C8" opacity=".12" />
      <path d="M44 160L112 156L180 150L248 154L316 140L384 138L452 130L520 124L588 118L630 120" fill="none" stroke="#9AA3CC" strokeWidth="3" strokeDasharray="6 6" />
      <path d="M44 136L112 128L180 116L248 122L316 98L384 92L452 76L520 58L588 36L630 52" fill="none" stroke="#2340C8" strokeWidth="4" strokeLinejoin="round" />
      <circle cx="588" cy="36" r="7" fill="#C8401A" stroke="#FFFFFF" strokeWidth="3" />
      <text x="576" y="26" textAnchor="end" fill="#C8401A" fontSize="14" fontWeight="700" className={css.police}>
        {sommet}
      </text>
    </svg>
  );
}
