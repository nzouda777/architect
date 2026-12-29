import { useId } from "react";
import css from "./Accueil.module.css";

// Dessins repris de reference/source/Accueil.dc.html.

export function DecorHeros() {
  const id = useId();
  return (
    <svg viewBox="0 0 1440 860" preserveAspectRatio="xMidYMax slice" aria-hidden="true" className={css.herosDecor}>
      <defs>
        <linearGradient id={`${id}acc`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#0D1B55" />
          <stop offset="1" stopColor="#2472C0" />
        </linearGradient>
        <linearGradient id={`${id}aca`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#45E0B0" stopOpacity="0" />
          <stop offset="1" stopColor="#45E0B0" stopOpacity=".42" />
        </linearGradient>
      </defs>
      <rect width="1440" height="860" fill={`url(#${id}acc)`} />
      <path d="M0 0H1440V210C1290 150 1160 270 980 220C800 170 640 280 450 230C280 190 130 250 0 210Z" fill={`url(#${id}aca)`} />
      <g className={css.cache} fill="#FFFFFF">
        <circle cx="90" cy="60" r="2" />
        <circle cx="320" cy="34" r="2.5" />
        <circle cx="610" cy="70" r="2" />
        <circle cx="860" cy="30" r="2" />
        <circle cx="1180" cy="54" r="2.5" />
        <circle cx="1370" cy="100" r="2" />
      </g>
      <path d="M0 700L180 520L330 640L520 610L720 660L900 540L1080 650L1260 480L1440 620V860H0Z" fill="#2B78C2" />
      <path d="M1260 480L1308 520L1280 512L1256 532L1232 510L1214 520Z" fill="#FFFFFF" />
      <path d="M0 760C240 690 480 720 720 760C960 700 1200 710 1440 750V860H0Z" fill="#1A5190" />
    </svg>
  );
}

export function MaisonBriques({ etiquette }: { etiquette: string }) {
  return (
    <svg viewBox="0 0 480 400" role="img" aria-label={etiquette} className={css.maison}>
      <ellipse cx="240" cy="368" rx="236" ry="30" fill="#E5A200" />
      <path d="M50 368H430L400 390H80Z" fill="#43A862" />
      <rect x="90" y="180" width="300" height="190" fill="#C8401A" />
      <path d="M90 204H390M90 228H390M90 252H390M90 276H390M90 300H390M90 324H390M90 348H390M150 180V204M230 180V204M310 180V204M120 204V228M200 204V228M280 204V228M360 204V228M150 228V252M230 228V252M310 228V252M120 252V276M200 252V276M280 252V276M360 252V276M230 276V300M310 324V348M230 324V348" stroke="#E8795A" strokeWidth="3" />
      <path d="M60 184L240 50L420 184Z" fill="#2340C8" />
      <path d="M240 50L420 184H240Z" fill="#16298A" />
      <rect x="130" y="270" width="64" height="100" fill="#16298A" />
      <circle cx="182" cy="324" r="5" fill="#FFC21A" />
      <rect x="240" y="286" width="110" height="60" fill="#FFFFFF" />
      <path d="M295 286V346M240 316H350" stroke="#16298A" strokeWidth="6" />
      <rect x="130" y="200" width="70" height="48" fill="#FFFFFF" />
      <rect x="280" y="200" width="70" height="48" fill="#FFFFFF" />
      <path d="M165 200V248M315 200V248" stroke="#16298A" strokeWidth="6" />
      <path d="M240 52V4" stroke="#141B3D" strokeWidth="6" />
      <path d="M243 4H310L292 21L310 38H243Z" fill="#C8401A" />
    </svg>
  );
}

export function VisageBrique() {
  return (
    <svg width="36" height="36" viewBox="0 0 36 36" aria-hidden="true">
      <circle cx="11" cy="14" r="6" fill="#FFFFFF" />
      <circle cx="25" cy="14" r="6" fill="#FFFFFF" />
      <circle cx="12" cy="15" r="3" fill="#141B3D" />
      <circle cx="24" cy="15" r="3" fill="#141B3D" />
      <path d="M11 26q7 6 14 0" fill="none" stroke="#141B3D" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

export function DecorFinal() {
  return (
    <svg viewBox="0 0 1440 360" preserveAspectRatio="xMaxYMax slice" aria-hidden="true" className={css.finalDecor}>
      <rect y="230" width="1440" height="130" fill="#174F9E" />
      <path d="M1250 70L700 10V120Z" fill="#FFE08A" fillOpacity=".28" />
      <path d="M1130 290C1160 236 1350 236 1390 290Z" fill="#A24A22" />
      <path d="M1228 94H1280L1296 262H1212Z" fill="#FFFFFF" />
      <path d="M1225 124H1283L1287 156H1221ZM1218 194H1290L1294 226H1215Z" fill="#C8401A" />
      <rect x="1232" y="52" width="44" height="42" fill="#FFC21A" />
      <path d="M1220 52L1254 24L1288 52Z" fill="#C8401A" />
      <path d="M170 272H350L320 312H200Z" fill="#C8401A" />
      <path d="M256 268V160L330 260ZM246 268V180L192 260Z" fill="#FFFFFF" />
    </svg>
  );
}
