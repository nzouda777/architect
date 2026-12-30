import type { ReactNode } from "react";
import css from "./Jeu.module.css";

// Décors et îles de l'archipel du savoir, repris de reference/source/Arcade.dc.html. Un jeu de cet archipel ajoute les siens ici.

const Decor = ({ children }: { children: ReactNode }) => (
  <svg viewBox="0 0 1280 800" preserveAspectRatio="xMidYMax slice" aria-hidden="true" className={css.decor}>
    {children}
  </svg>
);
const Vignette = ({ children }: { children: ReactNode }) => (
  <svg viewBox="0 0 200 172" aria-hidden="true" className={css.dessin}>
    {children}
  </svg>
);
const VAGUES = Array.from({ length: 30 }, (_, i) => [(i * 257) % 1280, (60 + i * 113) % 780] as const);

export const SceneFrise = () => <Decor><defs><linearGradient id="soir" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#7A2A5B" /><stop offset=".5" stopColor="#E8643C" /><stop offset="1" stopColor="#FFC861" /></linearGradient></defs><rect x="0" y="0" width="1280" height="800" fill="url(#soir)" /><circle cx="960" cy="520" r="90" fill="#FFE9A8" /><path d="M0 600L200 470L330 560L520 420L700 580L900 500L1090 590L1280 480V800H0Z" fill="#A33E45" /><path d="M520 420L566 458L540 450L520 468L498 446L478 456ZM200 470L236 500L212 494L194 504L176 486Z" fill="#FFFFFF" /><path d="M0 600Q320 560 640 604T1280 590V800H0Z" fill="#C98A12" /><rect x="90" y="470" width="64" height="140" fill="#C8401A" /><path d="M82 470L122 430L162 470Z" fill="#6E1C08" /><rect x="154" y="530" width="60" height="80" fill="#A8350F" /><path d="M0 690H1280V800H0Z" fill="#8A5A0A" />{Array.from({ length: 14 }, (_, i) => (<rect key={i} x={i * 96 - 10} y="716" width="60" height="12" fill="#5B2C13" />))}<rect x="0" y="706" width="1280" height="8" fill="#DDE1F3" /><rect x="0" y="730" width="1280" height="8" fill="#DDE1F3" /></Decor>;
export const SceneCarte = () => <Decor><rect x="0" y="0" width="1280" height="800" fill="#1D6E8F" />{VAGUES.map(([x, y]) => (<path key={`${x}-${y}`} d={`M${x} ${y}q14 -9 28 0t28 0`} fill="none" stroke="#5FB4CF" strokeWidth="4" strokeLinecap="round" />))}<g transform="translate(104 730) scale(.85)"><circle cx="0" cy="0" r="64" fill="#FFF8E8" /><path d="M0 -56L13 0L0 56L-13 0Z" fill="#C8401A" /><path d="M-56 0L0 -13L56 0L0 13Z" fill="#16298A" /><circle cx="0" cy="0" r="8" fill="#FFC21A" /></g></Decor>;
export const IleFrise = () => <Vignette><path d="M20 112C40 126 50 130 62 146S88 168 100 168S126 160 138 146S160 126 180 112Z" fill="#6B2A1E" /><ellipse cx="100" cy="110" rx="82" ry="20" fill="#F2B632" /><rect x="30" y="92" width="140" height="6" fill="#5B2C13" /><rect x="104" y="50" width="46" height="36" fill="#C8401A" /><rect x="62" y="60" width="44" height="26" fill="#16298A" /><rect x="70" y="34" width="34" height="28" fill="#16298A" /><rect x="76" y="40" width="20" height="14" fill="#FFE08A" /><rect x="128" y="30" width="12" height="22" fill="#141B3D" /><circle cx="74" cy="90" r="9" fill="#141B3D" /><circle cx="74" cy="90" r="4" fill="#FFC21A" /><circle cx="98" cy="90" r="9" fill="#141B3D" /><circle cx="98" cy="90" r="4" fill="#FFC21A" /><circle cx="122" cy="90" r="9" fill="#141B3D" /><circle cx="122" cy="90" r="4" fill="#FFC21A" /><circle cx="142" cy="90" r="9" fill="#141B3D" /><circle cx="142" cy="90" r="4" fill="#FFC21A" /><path d="M134 24q-12 -8 -4 -16t18 -2" fill="none" stroke="#FFFFFF" strokeWidth="7" strokeLinecap="round" /></Vignette>;
export const IleCarte = () => <Vignette><path d="M20 112C40 126 50 130 62 146S88 168 100 168S126 160 138 146S160 126 180 112Z" fill="#6B2A1E" /><ellipse cx="100" cy="110" rx="82" ry="20" fill="#43A862" /><path d="M34 50L78 34L122 50L166 34V92L122 108L78 92L34 108Z" fill="#FFF8E8" /><path d="M78 34V92M122 50V108" fill="none" stroke="#D8C79A" strokeWidth="4" /><path d="M48 74Q70 56 92 74T150 62" fill="none" stroke="#1D6E8F" strokeWidth="5" strokeDasharray="8 7" /><path d="M140 70Q120 44 140 30Q160 44 140 70Z" fill="#C8401A" /><circle cx="140" cy="44" r="6" fill="#FFFFFF" /></Vignette>;
