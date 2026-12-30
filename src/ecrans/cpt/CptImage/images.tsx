import type { ReactNode } from "react";

/** Dessins des six images secrètes, recopiés de la maquette. */
export const DESSINS = {
  sapin: (
    <>
      <path d="M30 6L46 30H14ZM30 20L52 48H8Z" fill="#1B6B3C" />
      <rect x="26" y="48" width="8" height="8" fill="#5B2C13" />
    </>
  ),
  maison: (
    <>
      <path d="M6 28L30 8L54 28Z" fill="#FFC21A" />
      <rect x="12" y="28" width="36" height="24" fill="#C8401A" />
      <rect x="25" y="36" width="10" height="16" fill="#16298A" />
    </>
  ),
  bateau: (
    <>
      <path d="M28 8V38H8ZM32 14V38H50Z" fill="#2340C8" />
      <path d="M6 42H54L46 54H14Z" fill="#C8401A" />
    </>
  ),
  etoile: (
    <>
      <path d="M30 4L38 22L57 24L43 37L47 56L30 46L13 56L17 37L3 24L22 22Z" fill="#E5A200" />
    </>
  ),
  poisson: (
    <>
      <path d="M8 30Q26 8 44 30L56 18V42L44 30Q26 52 8 30Z" fill="#0F6E7C" />
      <circle cx="20" cy="27" r="3" fill="#FFFFFF" />
    </>
  ),
  fleur: (
    <>
      <circle cx="30" cy="14" r="10" fill="#7A2A5B" />
      <circle cx="16" cy="28" r="10" fill="#7A2A5B" />
      <circle cx="44" cy="28" r="10" fill="#7A2A5B" />
      <circle cx="22" cy="42" r="10" fill="#7A2A5B" />
      <circle cx="38" cy="42" r="10" fill="#7A2A5B" />
      <circle cx="30" cy="29" r="8" fill="#FFC21A" />
    </>
  ),
} as const satisfies Record<string, ReactNode>;
export type NomImage = keyof typeof DESSINS;
export const NOMS_IMAGES = Object.keys(DESSINS) as NomImage[];
