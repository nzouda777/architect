import { cx } from "./cx";
import { Icone, type NomIcone } from "./Icone";
import s from "./Personnes.module.css";

/** Initiales d'un adulte ou d'un élève. 38 jaune dans les menus, 42 bleu dans les listes, 52 jaune. `jaune` force le fond jaune. */
export function Avatar({ initiales, taille = 38, jaune }: { initiales: string; taille?: 38 | 42 | 52; jaune?: boolean }) {
  return (
    <span className={cx(s.avatar, s[`a${taille}`], jaune && s.fondJaune)} aria-hidden="true">
      {initiales}
    </span>
  );
}

/** Couleurs du personnage choisi par l'élève. */
export type Personnage = { fond: string; peau: string; cheveux: string; casque?: string };

export const PERSONNAGES = {
  soleil: { fond: "#FFC21A", peau: "#8A5230", cheveux: "#141B3D" },
  ciel: { fond: "#8FC7F0", peau: "#F2C9A5", cheveux: "#6B3417" },
  saumon: { fond: "#F7A98A", peau: "#D99A6C", cheveux: "#141B3D" },
  menthe: { fond: "#BFE8CB", peau: "#F2C9A5", cheveux: "#C8401A" },
  lavande: { fond: "#CBD4FF", peau: "#5B3420", cheveux: "#141B3D" },
  rose: { fond: "#F3DDEB", peau: "#F2C9A5", cheveux: "#E5A200" },
  azur: { fond: "#8FC7F0", peau: "#8A5230", cheveux: "#5B2C13" },
} as const satisfies Record<string, Personnage>;

/** Dessin d'un élève. Sans `etiquette`, il est décoratif : le prénom est écrit à côté. */
export function Portrait({ personnage, taille = 64, etiquette }: { personnage: Personnage; taille?: number; etiquette?: string }) {
  const { fond, peau, cheveux, casque } = personnage;
  const role = etiquette ? { role: "img", "aria-label": etiquette } : { "aria-hidden": true };
  return (
    <svg width={taille} height={taille} viewBox="0 0 64 64" className={s.portrait} {...role}>
      <circle cx="32" cy="32" r="32" fill={fond} />
      <path d="M12 62Q14 46 32 46T52 62A32 32 0 0 1 12 62Z" fill="#2340C8" />
      <circle cx="32" cy="31" r="15" fill={peau} />
      <path d="M16 31Q15 13 32 13T48 31Q42 21 32 22T16 31Z" fill={cheveux} />
      {casque ? <path d="M16 24A16 14 0 0 1 48 24L52 26H12Z" fill={casque} /> : null}
      <circle cx="26.5" cy="33" r="2" fill="#141B3D" />
      <circle cx="37.5" cy="33" r="2" fill="#141B3D" />
      <path d="M27 39q5 4 10 0" fill="none" stroke="#141B3D" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export type TonRond = "reussite" | "info" | "attente" | "alerte" | "lac" | "neutre" | "eteint" | "jaune" | "vert" | "ciel" | "cielBleu" | "saumon";

/** Icône dans un rond. L'icône fait la moitié du rond. */
export function RondIcone({ icone, ton = "info", taille = 84 }: { icone: NomIcone; ton?: TonRond; taille?: 48 | 56 | 64 | 72 | 82 | 84 | 86 | 96 | 104 | 110 | 150 }) {
  return (
    <span className={cx(s.rond, s[ton], s[`r${taille}`])}>
      <Icone nom={icone} taille={taille / 2} trait={2.6} />
    </span>
  );
}

/** Le guide de l'élève. */
export function Briko({ taille = 70, etiquette }: { taille?: number; etiquette: string }) {
  return (
    <svg width={taille} height={taille} viewBox="0 0 56 56" role="img" aria-label={etiquette} className={s.portrait}>
      <circle cx="28" cy="28" r="28" fill="#FFFFFF" />
      <rect x="12" y="20" width="32" height="28" rx="5" fill="#F0764B" />
      <path d="M12 34H44M23 20V34M34 34V48" stroke="#C8401A" strokeWidth="2" />
      <circle cx="21" cy="29" r="5" fill="#FFFFFF" />
      <circle cx="35" cy="29" r="5" fill="#FFFFFF" />
      <circle cx="22" cy="30" r="2.4" fill="#141B3D" />
      <circle cx="34" cy="30" r="2.4" fill="#141B3D" />
      <path d="M22 39q6 6 12 0" fill="none" stroke="#141B3D" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M14 20A14 13 0 0 1 42 20L47 22H11Z" fill="#FFC21A" />
    </svg>
  );
}
