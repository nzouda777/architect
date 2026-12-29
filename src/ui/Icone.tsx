import type { SVGProps } from "react";
import { cx } from "./cx";
import s from "./Icone.module.css";

// Tracés relevés dans reference/source, sans retouche.
export const TRACES = {
  maison: "M4 11L12 4L20 11V20H14V14H10V20H4Z",
  tableauDeBord: "M3 11L12 3L21 11V21H14V15H10V21H3Z",
  graphique: "M4 20V10M10 20V4M16 20V13M21 20H2",
  manette: "M7 8H17A5 5 0 0 1 17 18C15 18 15 16 12 16S9 18 7 18A5 5 0 0 1 7 8ZM8 11V15M6 13H10M16 12V12.1",
  groupe: "M9 11A4 4 0 1 0 9 3A4 4 0 0 0 9 11ZM2 21C2 16 5 14 9 14S16 16 16 21M16 4A4 4 0 0 1 16 11M19 15C21 16 22 18 22 21",
  enveloppe: "M3 6H21V19H3ZM3 7L12 14L21 7",
  etincelle: "M12 3L14 10L21 12L14 14L12 21L10 14L3 12L10 10Z",
  bouclier: "M12 3L20 6V12C20 17 16 20 12 21C8 20 4 17 4 12V6ZM9 12L11 14L15 10",
  carteBancaire: "M3 6H21V19H3ZM3 10H21M7 15H11",
  drapeau: "M5 21V4H18L15 8.5L18 13H5",
  coche: "M5 12L10 17L19 7",
  cocheCase: "M4 12L10 18L20 6",
  caseCochee: "M4 4H20V20H4ZM8 12L11 15L16 9",
  livre: "M4 5C7 4 10 4 12 6C14 4 17 4 20 5V19C17 18 14 18 12 20C10 18 7 18 4 19ZM12 6V20",
  calendrier: "M4 6H20V20H4ZM4 10H20M8 3V7M16 3V7",
  ecole: "M4 21V9L12 4L20 9V21ZM10 21V15H14V21",
  ecoleDrapeau: "M4 21V9L12 4L20 9V21ZM10 21V15H14V21M12 4V1",
  trophee: "M7 4H17V10A5 5 0 0 1 7 10ZM7 6H3C3 10 5 11 7 11M17 6H21C21 10 19 11 17 11M12 15V20M8 20H16",
  cloche: "M6 17V11A6 6 0 0 1 18 11V17L20 19H4ZM10 21H14",
  horloge: "M12 21A9 9 0 1 0 12 3A9 9 0 0 0 12 21ZM12 7V12L16 14",
  personne: "M12 12A4 4 0 1 0 12 4A4 4 0 0 0 12 12ZM4 21C4 16 8 15 12 15S20 16 20 21",
  loupe: "M11 18A7 7 0 1 0 11 4A7 7 0 0 0 11 18ZM16.5 16.5L21 21",
  question: "M12 21A9 9 0 1 0 12 3A9 9 0 0 0 12 21ZM9.5 9.5A2.5 2.5 0 1 1 12 12.5V14M12 17V17.1",
  engrenage: "M12 15A3 3 0 1 0 12 9A3 3 0 0 0 12 15ZM12 3V6M12 18V21M3 12H6M18 12H21M5.6 5.6L7.7 7.7M16.3 16.3L18.4 18.4M18.4 5.6L16.3 7.7M7.7 16.3L5.6 18.4",
  croix: "M6 6L18 18M18 6L6 18",
  croixLarge: "M5 5L19 19M19 5L5 19",
  attention: "M12 4L21 20H3ZM12 10V14M12 17V17.1",
  cadenas: "M6 11H18V21H6ZM8 11V8A4 4 0 0 1 16 8V11",
  telecharger: "M12 4V15M7 11L12 16L17 11M4 20H20",
  etoile: "M12 3L15 9L21 10L16.5 14.5L17.5 21L12 18L6.5 21L7.5 14.5L3 10L9 9Z",
  plus: "M12 5V19M5 12H19",
  imprimante: "M7 9V3H17V9M5 9H19V17H5ZM8 14H16V21H8Z",
  horsLigne: "M3 9A13 13 0 0 1 21 9M6 13A9 9 0 0 1 18 13M9 17A4 4 0 0 1 15 17M4 3L20 21",
  son: "M4 9H8L13 5V19L8 15H4ZM16 9Q18 12 16 15",
} as const;

export type NomIcone = keyof typeof TRACES;

type Props = Omit<SVGProps<SVGSVGElement>, "name"> & {
  nom: NomIcone;
  /** Côté en pixels. 20 dans les menus, 22 dans les notes. */
  taille?: number;
  /** Épaisseur du trait. 2,2 partout, 2,6 dans les ronds, 3 dans les listes cochées. */
  trait?: number;
  couleur?: string;
};

/** Icône décorative. Le sens est toujours donné par un texte ou par l'étiquette du bouton. */
export function Icone({ nom, taille = 20, trait = 2.2, couleur = "currentColor", className, ...reste }: Props) {
  return (
    <svg
      width={taille}
      height={taille}
      viewBox="0 0 24 24"
      fill="none"
      stroke={couleur}
      strokeWidth={trait}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={cx(s.icone, className)}
      {...reste}
    >
      <path d={TRACES[nom]} />
    </svg>
  );
}
